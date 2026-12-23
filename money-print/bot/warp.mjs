import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run = promisify(execFile);
export const WARP_PROXY = process.env.WARP_PROXY ?? 'socks5://127.0.0.1:40000';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export async function warpCycle() {
  await run('warp-cli', ['disconnect']).catch(() => {});
  await sleep(900 + Math.random() * 900);
  await run('warp-cli', ['connect']).catch(() => {});
  await sleep(1800 + Math.random() * 1400);
}
