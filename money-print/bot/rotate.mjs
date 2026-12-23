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
