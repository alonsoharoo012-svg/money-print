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
