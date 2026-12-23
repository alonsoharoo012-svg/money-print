import { open } from './db.mjs';
const [video] = process.argv.slice(2);
const html = await fetch('https://www.youtube.com/watch?v=' + video).then(r => r.text());
const views = +(html.match(/"viewCount":"(\d+)"/)?.[1] ?? 0);
const db = open();
const ok = db.prepare("SELECT count(*) c FROM sessions WHERE video_id=? AND status='ok'").get(video).c;
console.log({ views, entregadas: ok, tasa: ok ? (100 * views / ok).toFixed(1) + '%' : 'n/a' });
