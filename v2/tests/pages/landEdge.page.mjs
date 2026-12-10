// Where the land ends: past the coarsest held grid (the ring, 49 km round the bay) the terrain draws nothing, and the water grid
// (40 km round the eye) must not draw there either, or the sky never fills the gap and a black band lies along the horizon.
// From 1,800 m over Sand Harbor looking north-north-east (the far edge in view at 12:00, Clear), and from 1,500 m over the
// Carson Range looking east at the edge itself: no near-black pixel in the horizon's band, and the band is sky-bright.
// Run by `npm run test:pages:v2 -- landEdge` (LAKESHORE_BASE set), or node v2/tests/pages/landEdge.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 1280, H = 720;
const VIEWS = [
  { name: 'Sand Harbor, 1,800 m, north-north-east', q: 'birth=sand-harbor&campos=15323,1787,-27946&camlook=15323,0,-27947&camyaw=17&campitch=-10', band: [240, 300] },
  { name: 'the Carson Range, 1,500 m, east at the edge', q: 'birth=sand-harbor&campos=40000,1500,-28000&camlook=52000,0,-28000', band: [290, 350] },
];
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  for (const v of VIEWS) {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${BASE}/?${v.q}&hour=12&seed=1&weather=clear&birds=0&headless=1`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
    await page.evaluate(async () => { for (let i = 0; i < 30; i++) await window.__velia.renderOnce(); });
    const png = PNG.sync.read(await page.screenshot({ type: 'png' }));
    await page.close();
    let dark = 0, sum = 0, n = 0;
    for (let y = v.band[0]; y < v.band[1]; y++) for (let x = 0; x < W; x += 2) {
      const i = (y * W + x) * 4, l = 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2];
      if (l < 20) dark++;
      sum += l; n++;
    }
    check(errors.length === 0, `${v.name}: no page errors (${errors[0] ?? 'none'})`);
    check(dark === 0, `${v.name}: no near-black pixel in rows ${v.band[0]}–${v.band[1]} (${dark} of ${n})`);
    check(sum / n > 80, `${v.name}: the horizon's band is sky-bright (mean ${(sum / n).toFixed(0)} levels)`);
  }
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
