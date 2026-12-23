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
