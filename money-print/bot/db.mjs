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
