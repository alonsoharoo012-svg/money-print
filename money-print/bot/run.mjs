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
