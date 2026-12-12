// The terrain's manifests on the real v2 page (engine/bootFetch.js through main.js), the browser's network stubbed per request:
//   two drops, then the file: the page reaches its home card, the manifest asked for three times, no load_fail
//   a drop on every try: one load_fail at stage start:manifests, its err naming the retries, after the bounded tries
//   a 404: one load_fail at once, one request, no retry count
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/bootFetch.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { BOOT_RETRY_MS } from '../../engine/bootFetch.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const PERSON = () => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false });
const MANIFEST = /\/terrain\/tahoe\.json(\?|$)/;

const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
// one load with the manifest's answers scripted: answer(n) for its n-th request → 'drop' | a status | null (the real file)
async function load(answer, until) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const sent = [];
  let asked = 0;
  await ctx.route('**/api/e', async (r) => { try { sent.push(...JSON.parse(r.request().postData() ?? '{}').e); } catch {} await r.fulfill({ status: 204 }); });
  await ctx.route(MANIFEST, async (r) => {
    const a = answer(asked++);
    if (a === 'drop') await r.abort('internetdisconnected');
    else if (a) await r.fulfill({ status: a, contentType: 'text/plain', body: 'no' });
    else await r.continue();
  });
  const page = await ctx.newPage(); await page.addInitScript(PERSON);
  const t0 = Date.now();
  await page.goto(`${BASE}/?hour=15&seed=1&metrics=1`, { waitUntil: 'load' });
  const reached = await page.waitForFunction(until, null, { timeout: 240000 }).then(() => true, () => false);
  const ms = Date.now() - t0;
  await page.waitForTimeout(800);
  await ctx.close();
  return { reached, ms, asked, fails: sent.filter((e) => e.n === 'load_fail').map((e) => e.p) };
}
const home = () => window.__veliaLoading?.state === 'home' && !!window.__velia?.m4?.front;
const failed = () => !document.getElementById('nogpu')?.hidden;

try {
  {
    const r = await load((n) => (n < 2 ? 'drop' : null), home);
    check(r.reached && r.asked === 3 && r.fails.length === 0,
      `two drops, then the file: the home card, 3 requests, no load_fail (${JSON.stringify({ reached: r.reached, asked: r.asked, fails: r.fails })})`);
  }
  {
    const r = await load(() => 'drop', failed);
    const lf = r.fails[0];
    check(r.reached && r.asked === BOOT_RETRY_MS.length + 1 && r.fails.length === 1 && lf.stage === 'start:manifests' && lf.why === 'error'
      && lf.err === `TypeError: terrain manifest tahoe.json: Failed to fetch (${BOOT_RETRY_MS.length} retries)`,
      `a drop every time: ${BOOT_RETRY_MS.length + 1} tries, then one load_fail with the retries (${JSON.stringify({ asked: r.asked, fails: r.fails })})`);
  }
  {
    const r = await load(() => 404, failed);
    const lf = r.fails[0];
    check(r.reached && r.asked === 1 && r.fails.length === 1 && lf.stage === 'start:manifests' && lf.err === 'Error: terrain manifest tahoe.json: 404',
      `a 404: one request, load_fail at once, no retry count (${JSON.stringify({ asked: r.asked, ms: r.ms, fails: r.fails })})`);
  }
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all pass');
process.exit(fails ? 1 : 0);
