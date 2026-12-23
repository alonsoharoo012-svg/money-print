import { egress } from './rotate.mjs';
import { WARP_PROXY } from './warp.mjs';
const e = await egress(WARP_PROXY);
console.log(e.ip, e.country);
console.log(e.country === 'US' ? 'OK' : 'NO es US');
