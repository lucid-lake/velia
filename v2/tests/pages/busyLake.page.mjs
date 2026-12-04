// The runabouts under way on a live headless page (v2/living/powerTraffic.js through render/smallCraft.js and render/runaboutMesh.js).
//   South Lake   at the Ski Run start at 13:00 the runabouts draw as the runabout's kits and levels, the jet ski as its own; no old
//                runabout mesh; no page error
//   Tahoe City   the region's wake boat (its row's kit) draws as the wake kit
//   a phone      ?profile=form:phone: never L0
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/busyLake.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const open = async (q) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}&hour=13&seed=1&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  for (let i = 0; i < 4; i++) await page.evaluate(() => window.__velia.renderOnce());
  const p = await page.evaluate(() => ({ s: window.__velia.power?.stats?.() ?? null, errors: window.__velia.errors.slice(0, 3) }));
  return { page, errors: errors.concat(p.errors), s: p.s };
};
try {
  {
    const { page, errors, s } = await open('birth=ski-run&power=full');
    check(!errors.length, `no page errors (${errors.slice(0, 2).join(' | ')})`);
    const keys = Object.keys(s?.render?.groups ?? {});
    check(keys.some((k) => /^power:bowrider-L[0-3]$/.test(k)), `South Lake's runabouts draw as the runabout's kit and levels (${keys.join(' ')})`);
    check(keys.every((k) => /^power:(bowrider|wake)-L[0-3]$|^jetski-(near|far)$/.test(k)), 'no old runabout mesh');
    check((s?.live ?? 0) >= 2, `the traffic out at 13:00 (${s?.live} live)`);
    await page.close();
  }
  {
    const { page, s } = await open('birth=tahoe-city&power=full');
    const keys = Object.keys(s?.render?.groups ?? {});
    check(keys.some((k) => /^power:wake-L[0-3]$/.test(k)), `Tahoe City's wake boat draws as the wake kit (${keys.join(' ')})`);
    await page.close();
  }
  {
    const { page, s } = await open('birth=ski-run&power=phone&profile=form:phone');
    const keys = Object.keys(s?.render?.groups ?? {});
    check(!keys.some((k) => /-L0$/.test(k)), `a phone: never L0 (${keys.join(' ') || 'none drawn'})`);
    await page.close();
  }
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
