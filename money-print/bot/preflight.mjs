import fs from 'node:fs';
import { chromium } from 'playwright';
import { egress } from './rotate.mjs';
const file = process.argv[2] ?? 'proxies.txt';
const list = fs.readFileSync(file, 'utf8').split('\n').map(s => s.trim())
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
