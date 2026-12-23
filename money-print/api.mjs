import { execFile, spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'

const ROOT = process.cwd()
const BOT_DIR = path.join(ROOT, 'bot')
const PROXIES_FILE = path.join(BOT_DIR, 'proxies.txt')
const DB_FILE = path.join(BOT_DIR, 'bot.db')
const CONCURRENCY = 4

const state = {
  run: null,
  // run: { child, pid, videoId, target, views, rate, rpm, startedAt, exitCode, running }
}

function ensureProxiesFile() {
  if (!existsSync(PROXIES_FILE)) writeFileSync(PROXIES_FILE, '')
}

function proxiesInfo() {
  if (!existsSync(PROXIES_FILE)) return { exists: false, count: 0 }
  let count = 0
  try {
    for (const line of readFileSync(PROXIES_FILE, 'utf8').split('\n')) {
      const entry = line.trim()
      if (entry && !entry.startsWith('#')) count += 1
    }
  } catch {
    /* archivo ilegible: se trata como vacío */
  }
  return { exists: true, count }
}

function readStats(videoId) {
  const out = { entregadas: 0, errores: 0, total: 0, recent: [] }
  if (!videoId || !existsSync(DB_FILE)) return out
  let db
  try {
    db = new DatabaseSync(DB_FILE, { readOnly: true })
  } catch {
    try {
      db = new DatabaseSync(DB_FILE)
    } catch {
      return out
    }
  }
  try {
    const ok = db.prepare("SELECT count(*) AS c FROM sessions WHERE video_id = ? AND status = 'ok'").get(videoId)?.c ?? 0
    const err = db.prepare("SELECT count(*) AS c FROM sessions WHERE video_id = ? AND status = 'err'").get(videoId)?.c ?? 0
    const recent = db
      .prepare('SELECT status, ip, watch_ms, ts FROM sessions WHERE video_id = ? ORDER BY id DESC LIMIT 6')
      .all(videoId)
    out.entregadas = ok
    out.errores = err
    out.total = ok + err
    out.recent = recent
  } catch {
    /* db ocupada o esquema no listo: se devuelven ceros */
  } finally {
    try {
      db.close()
    } catch {
      /* noop */
    }
  }
  return out
}

function warpActive() {
  return new Promise((resolve) => {
    execFile('sc', ['query', 'CloudflareWARP'], { timeout: 4000, windowsHide: true }, (error, stdout) => {
      if (!error && /RUNNING/i.test(stdout ?? '')) {
        resolve(true)
        return
      }
      let cliExists = false
      let envWarp = false
      try {
        cliExists = existsSync('C:\\Program Files\\Cloudflare\\Cloudflare WARP\\warp-cli.exe')
      } catch {
        /* noop */
      }
      try {
        envWarp = /IP_SOURCE\s*=\s*warp/i.test(readFileSync(path.join(BOT_DIR, '.env'), 'utf8'))
      } catch {
        /* noop */
      }
      resolve(cliExists || envWarp)
    })
  })
}

async function statusPayload() {
  const run = state.run
  const videoId = run?.videoId ?? ''
  const stats = readStats(videoId)
  const proxies = proxiesInfo()
  const warp = await warpActive()
  const running = run?.running === true
  const target = run?.target ?? 0
  const done = Boolean(run) && !running && target > 0 && stats.entregadas >= target
  return {
    running,
    done,
    pid: run?.pid ?? null,
    videoId,
    target,
    views: run?.views ?? 0,
    rate: run?.rate ?? 0,
    rpm: run?.rpm ?? 0,
    entregadas: stats.entregadas,
    errores: stats.errores,
    total: stats.total,
    tasa: stats.total > 0 ? stats.entregadas / stats.total : 0,
    proxies,
    warp,
    warning: proxies.count === 0 && !warp,
    recent: stats.recent,
    exitCode: run?.exitCode ?? null,
    startedAt: run?.startedAt ?? null,
  }
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.setEncoding('utf8')
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 64 * 1024) {
        reject(new Error('body demasiado grande'))
        req.destroy()
      }
    })
    req.on('end', () => {
      if (!raw) return resolve({})
      try {
        resolve(JSON.parse(raw))
      } catch {
        reject(new Error('json inválido'))
      }
    })
    req.on('error', reject)
  })
}

async function handleRun(req, res) {
  let body
  try {
    body = await readJson(req)
  } catch {
    return sendJson(res, 400, { error: 'body JSON inválido' })
  }
  const videoId = String(body?.videoId ?? '').trim()
  const views = Number(body?.views)
  const rate = Number(body?.rate)
  const rpm = Number(body?.rpm)
  if (!videoId) return sendJson(res, 400, { error: 'falta videoId' })
  if (!Number.isFinite(views) || views <= 0) return sendJson(res, 400, { error: 'views inválidas' })
  if (!Number.isFinite(rate) || rate <= 0 || rate > 1) return sendJson(res, 400, { error: 'rate inválido (0..1]' })
  if (state.run?.running) return sendJson(res, 409, { error: 'ya hay un proceso en marcha' })

  const stats = readStats(videoId)
  const sameVideo = state.run?.videoId === videoId
  let target
  if (sameVideo) {
    target = Math.max(1, state.run.target - stats.entregadas)
    if (state.run.target > 0 && stats.entregadas >= state.run.target) {
      return sendJson(res, 200, await statusPayload())
    }
  } else {
    target = Math.max(1, Math.ceil(views / rate))
  }

  ensureProxiesFile()
  const child = spawn(
    'node',
    [
      'bot/run.mjs',
      '--video', videoId,
      '--target', String(target),
      '--concurrency', String(CONCURRENCY),
      '--proxy-file', 'bot/proxies.txt',
      '--db', 'bot/bot.db',
    ],
    { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
  )
  let log = ''
  child.stdout?.on('data', (chunk) => {
    log += chunk
  })
  child.stderr?.on('data', (chunk) => {
    log += chunk
  })
  state.run = {
    child,
    pid: child.pid,
    videoId,
    target,
    views,
    rate,
    rpm,
    startedAt: Date.now(),
    exitCode: null,
    running: true,
  }
  child.on('exit', (code) => {
    const run = state.run
    if (run?.pid === child.pid) {
      run.running = false
      run.exitCode = code
    }
    if (log.trim()) console.log(`[bot ${videoId}] ${log.trim().slice(-500)}`)
  })
  return sendJson(res, 200, await statusPayload())
}

async function handleStop(req, res) {
  const run = state.run
  if (run?.running && run.pid) {
    await new Promise((resolve) => {
      execFile('taskkill', ['/pid', String(run.pid), '/T', '/F'], { windowsHide: true }, () => resolve())
    })
    run.running = false
  }
  return sendJson(res, 200, await statusPayload())
}

function sendJson(res, code, payload) {
  const body = JSON.stringify(payload)
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Length': Buffer.byteLength(body),
  })
  res.end(body)
}

export async function apiMiddleware(req, res) {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (req.method === 'GET' && url.pathname === '/api/status') {
      return sendJson(res, 200, await statusPayload())
    }
    if (req.method === 'POST' && url.pathname === '/api/run') {
      return await handleRun(req, res)
    }
    if (req.method === 'POST' && url.pathname === '/api/stop') {
      return await handleStop(req, res)
    }
    return sendJson(res, 404, { error: 'ruta API desconocida' })
  } catch (error) {
    return sendJson(res, 500, { error: String(error?.message ?? error) })
  }
}
