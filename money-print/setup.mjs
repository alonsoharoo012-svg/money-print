import fs from 'node:fs';
import path from 'node:path';

const F = {};

F['bot/package.json'] = `
{ "name": "bot", "private": true, "type": "module",
  "scripts": { "sim": "node run.mjs", "preflight": "node preflight.mjs" },
  "dependencies": { "playwright": "^1.48.0", "playwright-extra": "^4.3.6",
    "puppeteer-extra-plugin-stealth": "^2.11.2", "ghost-cursor": "^1.2.0",
    "fingerprint-generator": "^2.1.1", "fingerprint-injector": "^2.1.1",
    "better-sqlite3": "^11.5.0", "undici": "^6.20.0" } }
`;

F['bot/db.mjs'] = `
import Database from 'better-sqlite3';
export function open(file = 'bot.db') {
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.exec([
    'CREATE TABLE IF NOT EXISTS proxies(url TEXT PRIMARY KEY, fails INTEGER DEFAULT 0, cooldown_until INTEGER DEFAULT 0, sessions INTEGER DEFAULT 0, ok INTEGER DEFAULT 0)',
    'CREATE TABLE IF NOT EXISTS ip_usage(ip TEXT, day TEXT, views INTEGER DEFAULT 0, PRIMARY KEY(ip, day))',
    'CREATE TABLE IF NOT EXISTS sessions(id INTEGER PRIMARY KEY, video_id TEXT, proxy TEXT, ip TEXT, status TEXT, watch_ms INTEGER, ts INTEGER)'
  ].join(';'));
  return db;
}
export const day = () => new Date().toISOString().slice(0, 10);
export const ipViews = (db, ip) =>
  db.prepare('SELECT views FROM ip_usage WHERE ip=? AND day=?').get(ip, day())?.views ?? 0;
export const addIp = (db, ip) => db.prepare(
  'INSERT INTO ip_usage(ip,day,views) VALUES(?,?,1) ON CONFLICT(ip,day) DO UPDATE SET views=views+1'
).run(ip, day());
export const logSession = (db, s) => db.prepare(
  'INSERT INTO sessions(video_id,proxy,ip,status,watch_ms,ts) VALUES(?,?,?,?,?,?)'
).run(s.video_id, s.proxy, s.ip, s.status, s.watch_ms ?? 0, Date.now());
`;

F['bot/pool.mjs'] = `
import { rotate } from './rotate.mjs';
import { ipViews } from './db.mjs';
export const MAX_PER_IP = +(process.env.MAX_VIEWS_PER_IP_24H ?? 2);
export const MAX_PER_PROXY_DAY = +(process.env.MAX_PER_PROXY_DAY ?? 60);
const sleep = (ms) => new Promise(r => setTimeout(r, ms));

export async function reserve(db, videoId, { country = 'US', tries = 12 } = {}) {
  const rows = db.prepare(
    'SELECT * FROM proxies WHERE cooldown_until < ? AND fails < 5 ORDER BY RANDOM() LIMIT ?'
  ).all(Date.now(), tries);
  for (const p of rows) {
    const used = db.prepare(
      'SELECT count(*) c FROM sessions WHERE proxy=? AND ts > ?'
    ).get(p.url, Date.now() - 86400000).c;
    if (used >= MAX_PER_PROXY_DAY) continue;
    const same = db.prepare(
      'SELECT count(*) c FROM sessions WHERE proxy=? AND video_id=? AND ts > ?'
    ).get(p.url, videoId, Date.now() - 86400000).c;
    if (same > 0) continue;
    let ip;
    try { ip = await rotate(p.url, country); }
    catch { db.prepare('UPDATE proxies SET fails=fails+1, cooldown_until=? WHERE url=?')
      .run(Date.now() + 300000, p.url); continue; }
    if (ipViews(db, ip) >= MAX_PER_IP) { await sleep(300); continue; }
    db.prepare('UPDATE proxies SET sessions=sessions+1 WHERE url=?').run(p.url);
    return { proxy: p.url, ip };
  }
  return null;
}
export const release = (db, proxy, ok) => {
  if (ok) {
    db.prepare('UPDATE proxies SET ok=ok+1, fails=0, cooldown_until=? WHERE url=?')
      .run(Date.now() + 30000 + Math.random() * 270000, proxy);
  } else {
    db.prepare('UPDATE proxies SET fails=fails+1, cooldown_until=? WHERE url=?')
      .run(Date.now() + 120000, proxy);
  }
};
`;

F['bot/session.mjs'] = `
import { chromium } from 'playwright-extra';
import stealth from 'puppeteer-extra-plugin-stealth';
import { createCursor } from 'ghost-cursor';
import { FingerprintGenerator } from 'fingerprint-generator';
import { FingerprintInjector } from 'fingerprint-injector';
import fs from 'node:fs';
import path from 'node:path';
chromium.use(stealth());

const METROS = [['America/New_York',40.71,-74],['America/Chicago',41.88,-87.63],
  ['America/Denver',39.74,-104.99],['America/Los_Angeles',34.05,-118.24],
  ['America/New_York',25.76,-80.19],['America/Chicago',32.78,-96.8]];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const rnd = (a, b) => a + Math.random() * (b - a);

function profileFor(proxyUrl) {
  const dir = path.join(process.env.PROFILE_DIR ?? 'profiles',
    Buffer.from(proxyUrl).toString('hex').slice(0, 16));
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}
function fingerprintFor(dir) {
  const f = path.join(dir, 'fp.json');
  if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8'));
  const fp = new FingerprintGenerator().getFingerprint({
    devices: ['desktop'], operatingSystems: ['windows', 'macos'], locales: ['en-US'] });
  fs.writeFileSync(f, JSON.stringify(fp));
  return fp;
}
function profileAgeDays(dir) {
  const m = path.join(dir, '.born');
  if (!fs.existsSync(m)) { fs.writeFileSync(m, ''); return 0; }
  return (Date.now() - fs.statSync(m).mtimeMs) / 86400000;
}
async function human(page, n = 6) {
  for (let i = 0; i < n; i++) {
    await page.mouse.move(rnd(150, 1150), rnd(120, 720), { steps: Math.floor(rnd(10, 26)) })
      .catch(() => {});
    await sleep(rnd(180, 900));
  }
}
async function playing(page) {
  for (let i = 0; i < 12; i++) {
    await sleep(1000);
    const t = await page.evaluate(() => {
      const v = document.querySelector('video');
      return v ? v.currentTime : 0;
    }).catch(() => 0);
    if (t > 0.6) return true;
  }
  return false;
}
async function quality(page, q) {
  await page.evaluate((qq) => {
    const p = document.querySelector('#movie_player');
    p?.setPlaybackQualityRange?.(qq, qq);
    p?.setPlaybackQuality?.(qq);
  }, q).catch(() => {});
  await page.locator('.ytp-settings-button').click({ timeout: 2000 }).catch(() => {});
  await page.getByRole('menuitem', { name: /quality|calidad/i })
    .click({ timeout: 1500 }).catch(() => {});
  await page.getByRole('menuitem', { name: new RegExp(q.replace('p', '')) })
    .click({ timeout: 1500 }).catch(() => {});
}

export async function runSession({ videoId, proxyUrl, doLike = false, doSub = false,
  minWatchS = 30, quality: q = '144p' }) {
  const [tz, lat, lon] = METROS[Math.floor(Math.random() * METROS.length)];
  const dir = profileFor(proxyUrl);
  const { fingerprint } = fingerprintFor(dir);
  const age = profileAgeDays(dir);
  const u = new URL(proxyUrl.includes('://') ? proxyUrl : 'http://' + proxyUrl);
  const ctx = await chromium.launchPersistentContext(dir, {
    headless: true,
    proxy: { server: u.protocol + '//' + u.hostname + ':' + u.port,
      username: decodeURIComponent(u.username), password: decodeURIComponent(u.password) },
    locale: 'en-US', timezoneId: tz, viewport: { width: 1366, height: 768 },
    userAgent: fingerprint.navigator.userAgent,
    geolocation: { latitude: lat, longitude: lon }, permissions: ['geolocation'],
    extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
    args: ['--disable-blink-features=AutomationControlled',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      '--mute-audio-fallback'] });
  await new FingerprintInjector().attachFingerprintToPlaywright(ctx, { fingerprint });
  const page = ctx.pages()[0] ?? await ctx.newPage();
  await page.bringToFront();
  const cur = await createCursor(page).catch(() => null);
  const click = (s) => cur ? cur.click(s) : page.click(s);
  const killer = setTimeout(() => ctx.close().catch(() => {}), 240000);

  try {
    await page.goto('https://www.youtube.com/', { waitUntil: 'domcontentloaded' });
    for (const t of ['Accept all', 'Aceptar todo']) {
      const b = page.getByRole('button', { name: t });
      if (await b.count().catch(() => 0)) { await b.first().click().catch(() => {}); break; }
    }
    if (age < 1) {
      await human(page, 10); await sleep(rnd(8000, 16000));
      const rel = page.locator('a[href*="/watch?v="]').nth(Math.floor(rnd(1, 12)));
      if (await rel.count().catch(() => 0)) {
        await rel.first().click().catch(() => {});
        await playing(page); await sleep(rnd(12000, 26000));
        await page.goBack({ waitUntil: 'domcontentloaded' }).catch(() => {});
      }
    } else if (age < 3) {
      await human(page, 6); await sleep(rnd(4000, 9000));
    } else {
      await human(page, 3); await sleep(rnd(2000, 5000));
    }

    const r = Math.random();
    const direct = 'https://www.youtube.com/watch?v=' + videoId;
    if (r < 0.35) {
      await page.goto('https://www.youtube.com/results?search_query=' + videoId,
        { waitUntil: 'domcontentloaded' });
      await human(page, 2); await sleep(rnd(1800, 3500));
      const l = page.locator('a[href*="' + videoId + '"]');
      if (await l.count().catch(() => 0)) await l.first().click();
      else await page.goto(direct, { waitUntil: 'domcontentloaded' });
    } else if (r < 0.6) {
      await sleep(rnd(1500, 4000));
      const l = page.locator('a[href*="' + videoId + '"]');
      if (await l.count().catch(() => 0)) await l.first().click();
      else await page.goto(direct, { waitUntil: 'domcontentloaded' });
    } else await page.goto(direct, { waitUntil: 'domcontentloaded' });

    await sleep(rnd(1200, 2400));
    await page.evaluate(() => {
      const v = document.querySelector('video');
      if (v) { v.muted = false; v.volume = rnd(0.35, 0.8); v.play?.(); }
    }).catch(() => {});
    await page.locator('button.ytp-large-play-button').click({ timeout: 3000 }).catch(() => {});

    if (!(await playing(page))) {
      await page.keyboard.press('k').catch(() => {});
      await click('button.ytp-play-button').catch(() => {});
      if (!(await playing(page))) {
        await page.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
        await sleep(2000);
        if (!(await playing(page))) throw new Error('no arranca la reproduccion');
      }
    }
    await quality(page, q).catch(() => {});
    await sleep(3000);
    await quality(page, q).catch(() => {});

    const dur = await page.evaluate(() => document.querySelector('video')?.duration ?? 0)
      .catch(() => 0);
    const short = dur > 0 && dur < 61;
    let watchMs;
    if (short) watchMs = Math.min(dur * 1000 || 15000, rnd(6000, 16000));
    else {
      const base = Math.max(minWatchS, rnd(35, 75));
      watchMs = Math.min(base, dur ? dur * 1000 * 0.9 : base) * 1000;
    }

    const t0 = Date.now();
    let last = 0, stalls = 0;
    while (Date.now() - t0 < watchMs) {
      await sleep(rnd(2200, 5200));
      await human(page, 1);
      if (Math.random() < 0.12) await page.mouse.wheel(0, rnd(180, 520)).catch(() => {});
      const t = await page.evaluate(() => document.querySelector('video')?.currentTime ?? 0)
        .catch(() => 0);
      if (t <= last + 0.05) { stalls++; await page.keyboard.press('k').catch(() => {}); }
      else stalls = 0;
      last = t;
      if (stalls >= 3) throw new Error('reproduccion estancada');
    }

    if (Math.random() < 0.10) await page.mouse.wheel(0, rnd(400, 900)).catch(() => {});
    await sleep(rnd(800, 2000));
    if (doLike) {
      await click('#segmented-like-button button, like-button-view-model button, button[aria-label*="like" i]')
        .catch(() => {});
      await sleep(rnd(400, 1200));
    }
    if (doSub) {
      await click('#subscribe-button button, ytd-subscribe-button-renderer button').catch(() => {});
      await sleep(rnd(400, 1200));
    }
    return { ok: true, watchMs: Math.round(Date.now() - t0) };
  } catch (e) {
    return { ok: false, err: String(e).slice(0, 300) };
  } finally {
    clearTimeout(killer);
    await ctx.close().catch(() => {});
  }
}
`;

F['bot/rotate.mjs'] = `
import { ProxyAgent, fetch as uf } from 'undici';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const rndSleep = () => 3500 + Math.random() * 4000;
function agent(p) {
  const u = new URL(p.includes('://') ? p : 'http://' + p);
  const a = u.username ? decodeURIComponent(u.username) + ':' + decodeURIComponent(u.password) + '@' : '';
  return new ProxyAgent(u.protocol + '//' + a + u.hostname + ':' + u.port);
}
export async function egress(proxy) {
  const r = await uf('https://ipinfo.io/json', {
    dispatcher: agent(proxy), signal: AbortSignal.timeout(15000) });
  if (!r.ok) throw new Error('egress ' + r.status);
  return await r.json();
}
export async function rotate(proxy, country = 'US') {
  const before = await egress(proxy);
  for (let i = 0; i < 3; i++) {
    if (process.env.ROTATE_URL)
      await uf(process.env.ROTATE_URL.replace('{{session}}', crypto.randomUUID()))
        .catch(() => {});
    await sleep(rndSleep());
    const now = await egress(proxy);
    if (now.ip !== before.ip && now.country === country) return now.ip;
  }
  throw new Error('rotacion fallida');
}
`;

F['bot/distribute.mjs'] = `
export function weights(n, curve) {
  return Array.from({ length: n }, (_, i) => curve === 'uniform' ? 1
    : curve === 'recency' ? Math.exp(-i / 7) : 1 / Math.pow(i + 1, 1.1));
}
export function quotas(total, w) {
  const s = w.reduce((a, b) => a + b, 0);
  const raw = w.map(x => (x / s) * total);
  const out = raw.map(Math.floor);
  let rest = total - out.reduce((a, b) => a + b, 0);
  const ord = raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]);
  for (let k = 0; rest > 0; k++, rest--) out[ord[k % out.length][1]]++;
  return out;
}
export const DIURNAL = [0.4,0.3,0.25,0.2,0.2,0.3,0.5,0.7,0.9,1,1,1.1,1.2,1.3,1.4,1.5,1.7,1.9,2.1,2.3,2.2,1.9,1.4,0.9];
export function ratePerHour(views, startMs, endMs) {
  const hours = Math.max(1, (endMs - startMs) / 3600000);
  const norm = DIURNAL.reduce((a, b) => a + b, 0) * (hours / 24);
  return (h) => (views / norm) * DIURNAL[h];
}
`;

F['bot/moneyprint.mjs'] = `
export const RPM_PRESET = { bots: 1.5, tech: 6, shorts: 0.1 };
export const YPP = { subs: 1000, hours: 4000 };
export function monetizePlan(avgWatchS = 40) {
  const views = Math.ceil((YPP.hours * 3600) / avgWatchS);
  return { views, likes: Math.round(views * 0.04), subs: YPP.subs };
}
export function planFor(usd, rpm, costPer1k) {
  const views = Math.round((usd / rpm) * 1000);
  const cost = (views * costPer1k) / 1000;
  return { views, likes: Math.round(views * 0.04), subs: Math.round(views * 0.01),
    cost: +cost.toFixed(2), net: +(usd - cost).toFixed(2) };
}
`;

F['bot/run.mjs'] = `
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { open, addIp, logSession } from './db.mjs';
import { reserve, release } from './pool.mjs';
import { runSession } from './session.mjs';

const { values: A } = parseArgs({ options: {
  video: { type: 'string' }, target: { type: 'string', default: '5' },
  'proxy-file': { type: 'string', default: 'proxies.txt' },
  concurrency: { type: 'string', default: '2' },
  'like-rate': { type: 'string', default: '0.10' },
  'sub-rate': { type: 'string', default: '0.03' },
  'min-watch': { type: 'string', default: '30' },
  db: { type: 'string', default: 'bot.db' } } });
if (!A.video) { console.error('falta --video ID'); process.exit(1); }

const db = open(A.db);
for (const l of fs.readFileSync(A['proxy-file'], 'utf8').split('\\n')) {
  const u = l.trim(); if (u && !u.startsWith('#'))
    db.prepare('INSERT OR IGNORE INTO proxies(url) VALUES(?)').run(u);
}
const TARGET = +A.target, CONC = +A.concurrency;
let ok = 0, err = 0, stop = false;
process.on('SIGINT', () => { stop = true; });

async function one() {
  if (ok >= TARGET || stop) return;
  const res = await reserve(db, A.video);
  if (!res) { await new Promise(r => setTimeout(r, 6000)); return; }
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
const rate = db.prepare('SELECT round(100.0*sum(ok)/count(*),1) r FROM proxies').get().r;
console.log('fin', { ok, err, tasa_proxy: rate + '%' });
db.close();
`;

F['bot/preflight.mjs'] = `
import fs from 'node:fs';
import { chromium } from 'playwright';
import { egress } from './rotate.mjs';
const file = process.argv[2] ?? 'proxies.txt';
const list = fs.readFileSync(file, 'utf8').split('\\n').map(s => s.trim())
  .filter(s => s && !s.startsWith('#'));
let good = 0;
for (const p of list) {
  try {
    const e = await egress(p);
    const ok = e.country === 'US';
    if (ok) good++;
    console.log(ok ? 'OK ' : 'NO ', e.ip, e.country, p.split('@')[1] ?? p);
  } catch { console.log('NO  ---   ---', p.split('@')[1] ?? p); }
}
console.log('');
console.log(good + '/' + list.length + ' proxies US validos');
const b = await chromium.launch(); await b.close();
console.log('playwright OK');
`;

F['bot/schema.sql'] = `
CREATE TABLE channels(id bigserial PRIMARY KEY, url text NOT NULL, channel_id text UNIQUE NOT NULL,
  title text, thumb text, is_own bool DEFAULT false, enabled bool DEFAULT true, created_at timestamptz DEFAULT now());
CREATE TABLE videos(id bigserial PRIMARY KEY, channel_id bigint REFERENCES channels(id) ON DELETE CASCADE,
  video_id text UNIQUE NOT NULL, title text, published_at timestamptz, is_short bool DEFAULT false,
  duration_s int, delivered int DEFAULT 0, likes_delivered int DEFAULT 0, subs_delivered int DEFAULT 0,
  last_synced_at timestamptz);
CREATE TYPE mode_t AS ENUM('free','monetize','moneyprint');
CREATE TYPE status_t AS ENUM('draft','armed','running','paused','done','killed');
CREATE TABLE campaigns(id bigserial PRIMARY KEY, channel_id bigint REFERENCES channels(id),
  mode mode_t NOT NULL, target_views bigint, target_likes int, target_subs int, daily_usd numeric,
  rpm numeric, weight_curve text DEFAULT 'zipf', drip text DEFAULT 'diurnal', status status_t DEFAULT 'draft',
  window_start timestamptz, window_end timestamptz, created_at timestamptz DEFAULT now());
CREATE TABLE proxies(id bigserial PRIMARY KEY, url text UNIQUE NOT NULL, kind text DEFAULT 'mobile',
  country text DEFAULT 'US', healthy bool DEFAULT true, fails int DEFAULT 0, count_rate numeric,
  sessions_total int DEFAULT 0, cooldown_until timestamptz, last_used_at timestamptz);
CREATE TABLE sessions(id bigserial PRIMARY KEY, campaign_id bigint REFERENCES campaigns(id),
  video_id text, worker_id text, proxy_id bigint, egress_ip text, kind text DEFAULT 'view', status text,
  watch_ms int, err text, started_at timestamptz DEFAULT now(), ended_at timestamptz);
CREATE TABLE ip_usage(ip text, day date, views int DEFAULT 0, PRIMARY KEY(ip, day));
CREATE TABLE workers(id text PRIMARY KEY, hostname text, concurrency int, last_heartbeat timestamptz, status text DEFAULT 'up');
CREATE TABLE view_snapshots(video_id text, views bigint, taken_at timestamptz DEFAULT now());
CREATE TABLE settings(k text PRIMARY KEY, v text);
INSERT INTO settings VALUES ('kill_switch','0'), ('global_cap','200');
CREATE INDEX ON sessions(video_id, started_at);
CREATE INDEX ON sessions(egress_ip, started_at);
`;

F['bot/CONTRATO.md'] = `
MOTOR CONGELADO. No reescribir, no migrar a TS, no refactorizar, no auditar.
runSession({ videoId, proxyUrl, doLike, doSub, minWatchS, quality }) -> { ok, watchMs } | { ok:false, err }
egress(proxyUrl) -> { ip, country }
rotate(proxyUrl, country='US') -> nuevo ip
reserve(db, videoId) -> { proxy, ip } | null
release(db, proxy, ok)
weights / quotas / DIURNAL / ratePerHour
monetizePlan / planFor / RPM_PRESET / YPP
schema.sql -> esquema Postgres para la app
`;

F['bot/README.md'] = `
Motor de sesiones.
npm i
npx playwright install chromium
cp proxies.example.txt proxies.txt
node preflight.mjs proxies.txt
node run.mjs --video ID --target 5
`;

F['bot/proxies.example.txt'] = `
# user:pass@host:port
`;

F['bot/.env.example'] = `
ROTATE_URL=
QUALITY=144p
PROFILE_DIR=profiles
MAX_VIEWS_PER_IP_24H=2
MAX_PER_PROXY_DAY=60
`;

F['bot/.gitignore'] = `
node_modules
profiles
bot.db
bot.db-wal
bot.db-shm
`;

for (const [f, c] of Object.entries(F)) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, c.replace(/^\n/, ''));
  console.log('creado', f);
}
console.log('');
console.log('LISTO. Ahora escribe:');
console.log('  cd bot');
console.log('  npm i');
console.log('  npx playwright install chromium');