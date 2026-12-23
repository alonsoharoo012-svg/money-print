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
