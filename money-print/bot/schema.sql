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
