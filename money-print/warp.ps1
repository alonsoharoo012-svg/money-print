$ErrorActionPreference = 'Stop'
if (-not ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
  Start-Process powershell "-NoProfile -ExecutionPolicy Bypass -File `"$PSCommandPath`"" -Verb RunAs
  exit
}
Set-Location $PSScriptRoot
Write-Host "1/6 Instalando Cloudflare WARP..." -ForegroundColor Cyan
winget install --id Cloudflare.Warp -e --accept-package-agreements --accept-source-agreements 2>$null | Out-Null

$warp = "C:\Program Files\Cloudflare\Cloudflare WARP\warp-cli.exe"
if (-not (Test-Path $warp)) {
  $warp = (Get-ChildItem "C:\Program Files*\Cloudflare" -Recurse -Filter warp-cli.exe -ErrorAction SilentlyContinue | Select-Object -First 1).FullName
}
if (-not $warp) { Write-Host "No encuentro warp-cli. Abre la app WARP una vez y vuelve a lanzar." -ForegroundColor Red; pause; exit }

Write-Host "2/6 Registrando y poniendo modo proxy..." -ForegroundColor Cyan
& $warp --accept-tos registration new 2>$null | Out-Null
Start-Sleep 3
& $warp mode proxy 2>$null | Out-Null
& $warp proxy port 40000 2>$null | Out-Null
& $warp connect 2>$null | Out-Null
Start-Sleep 6

Write-Host "3/6 Escribiendo ficheros..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path bot | Out-Null

@'
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
export const WARP_PROXY = process.env.WARP_PROXY ?? 'socks5://127.0.0.1:40000';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export async function warpCycle() {
  await run('warp-cli', ['disconnect']).catch(() => {});
  await sleep(900 + Math.random() * 900);
  await run('warp-cli', ['connect']).catch(() => {});
  await sleep(1800 + Math.random() * 1400);
}
'@ | Set-Content -Path bot\warp.mjs -Encoding UTF8

@'
import { egress } from './rotate.mjs';
import { WARP_PROXY } from './warp.mjs';
const e = await egress(WARP_PROXY);
console.log(e.ip, e.country);
console.log(e.country === 'US' ? 'OK' : 'NO es US');
'@ | Set-Content -Path bot\warpcheck.mjs -Encoding UTF8

@'
import { open } from './db.mjs';
const [video] = process.argv.slice(2);
const html = await fetch('https://www.youtube.com/watch?v=' + video).then(r => r.text());
const views = +(html.match(/"viewCount":"(\d+)"/)?.[1] ?? 0);
const db = open();
const ok = db.prepare("SELECT count(*) c FROM sessions WHERE video_id=? AND status='ok'").get(video).c;
console.log({ views, entregadas: ok, tasa: ok ? (100 * views / ok).toFixed(1) + '%' : 'n/a' });
'@ | Set-Content -Path bot\checkrate.mjs -Encoding UTF8

@'
import { rotate, egress } from './rotate.mjs';
import { ipViews } from './db.mjs';
import { warpCycle, WARP_PROXY } from './warp.mjs';
export const SOURCE = process.env.IP_SOURCE ?? 'warp';
export const MAX_PER_IP = +(process.env.MAX_VIEWS_PER_IP_24H ?? 8);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export async function reserve(db, videoId, { country = 'US', tries = 10 } = {}) {
  if (SOURCE === 'warp' || SOURCE === 'both') {
    for (let i = 0; i < tries; i++) {
      try { await warpCycle(); } catch { continue; }
      let e;
      try { e = await egress(WARP_PROXY); } catch { continue; }
      if (e.country !== country) continue;
      if (ipViews(db, e.ip) >= MAX_PER_IP) continue;
      return { proxy: WARP_PROXY, ip: e.ip };
    }
    return null;
  }
  const rows = db.prepare(
    'SELECT * FROM proxies WHERE cooldown_until < ? AND fails < 5 ORDER BY RANDOM() LIMIT ?'
  ).all(Date.now(), tries);
  for (const p of rows) {
    const same = db.prepare(
      'SELECT count(*) c FROM sessions WHERE proxy=? AND video_id=? AND ts > ?'
    ).get(p.url, videoId, Date.now() - 86400000).c;
    if (same > 0) continue;
    let ip;
    try { ip = await rotate(p.url, country); }
    catch { db.prepare('UPDATE proxies SET fails=fails+1, cooldown_until=? WHERE url=?')
      .run(Date.now() + 300000, p.url); continue; }
    if (ipViews(db, ip) >= MAX_PER_IP) { await sleep(200); continue; }
    return { proxy: p.url, ip };
  }
  return null;
}
export const release = (db, proxy, ok) => {
  if (SOURCE === 'warp' || SOURCE === 'both') return;
  if (ok) db.prepare('UPDATE proxies SET ok=ok+1, fails=0, cooldown_until=? WHERE url=?')
    .run(Date.now() + 30000 + Math.random() * 270000, proxy);
  else db.prepare('UPDATE proxies SET fails=fails+1, cooldown_until=? WHERE url=?')
    .run(Date.now() + 120000, proxy);
};
'@ | Set-Content -Path bot\pool.mjs -Encoding UTF8

@'
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { open, addIp, logSession } from './db.mjs';
import { reserve, release } from './pool.mjs';
import { runSession } from './session.mjs';

const { values: A } = parseArgs({ options: {
  video: { type: 'string' }, target: { type: 'string', default: '0' },
  counted: { type: 'string', default: '0' }, rate: { type: 'string', default: '0.25' },
  'proxy-file': { type: 'string', default: 'proxies.txt' },
  concurrency: { type: 'string', default: '8' },
  'like-rate': { type: 'string', default: '0.10' },
  'sub-rate': { type: 'string', default: '0.03' },
  'min-watch': { type: 'string', default: '45' },
  db: { type: 'string', default: 'bot.db' } } });
if (!A.video) { console.error('falta --video ID'); process.exit(1); }

const TARGET = +A.target || Math.ceil(+A.counted / +A.rate);
console.log('entregas objetivo', TARGET, 'para', +A.counted, 'contadas al', (+A.rate * 100) + '%');

const db = open(A.db);
if (fs.existsSync(A['proxy-file']))
  for (const l of fs.readFileSync(A['proxy-file'], 'utf8').split('\n')) {
    const u = l.trim(); if (u && !u.startsWith('#'))
      db.prepare('INSERT OR IGNORE INTO proxies(url) VALUES(?)').run(u);
  }
const CONC = +A.concurrency;
let ok = 0, err = 0, stop = false;
process.on('SIGINT', () => { stop = true; });

async function one() {
  if (ok >= TARGET || stop) return;
  const res = await reserve(db, A.video);
  if (!res) { await new Promise(r => setTimeout(r, 5000)); return; }
  const r = await runSession({ videoId: A.video, proxyUrl: res.proxy,
    doLike: Math.random() < +A['like-rate'], doSub: Math.random() < +A['sub-rate'],
    minWatchS: +A['min-watch'] });
  if (r.ok) { addIp(db, res.ip); ok++; } else err++;
  release(db, res.proxy, r.ok);
  logSession(db, { video_id: A.video, proxy: res.proxy, ip: res.ip,
    status: r.ok ? 'ok' : 'err', watch_ms: r.watchMs ?? 0 });
  console.log(r.ok ? 'ok' : 'err', res.ip, ok + '/' + TARGET, r.err ?? '');
}

await Promise.all(Array.from({ length: CONC }, async () => {
  while (ok < TARGET && !stop) {
    await one();
    if (err > TARGET * 4 && ok === 0) break;
  }
}));
console.log('fin', { ok, err });
db.close();
'@ | Set-Content -Path bot\run.mjs -Encoding UTF8

@'
IP_SOURCE=warp
WARP_PROXY=socks5://127.0.0.1:40000
MAX_VIEWS_PER_IP_24H=8
QUALITY=144p
'@ | Set-Content -Path bot\.env -Encoding UTF8

Write-Host "4/6 Instalando dependencias del bot..." -ForegroundColor Cyan
Set-Location bot
if (-not (Test-Path node_modules)) { npm i 2>$null | Out-Null }
Write-Host "5/6 Instalando Chromium..." -ForegroundColor Cyan
npx playwright install chromium 2>$null | Out-Null

Write-Host "6/6 Comprobando salida por WARP..." -ForegroundColor Cyan
$env:PATH += ";C:\Program Files\Cloudflare\Cloudflare WARP"
node warpcheck.mjs
Write-Host ""
Write-Host "Hecho. Si arriba sale una IP de Cloudflare y 'OK', ya puedes:" -ForegroundColor Green
Write-Host "  node run.mjs --video ID_DEL_VIDEO --counted 20 --rate 0.25 --concurrency 4"
pause