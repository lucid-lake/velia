// The wooded hills seen from a wing: 400 m over the slope above Zephyr Cove at 15:00, looking east and down at the forest. The ground
// between the trees is the understory (duff and decomposed granite under manzanita), not the photo's pale open ground in blotches,
// and the open ground and the start's outcrops take no cool granite lift (it read as old snow): few pale, grey pixels in the lower half, and the hillside reads green-brown, not grey.
// Run by `npm run test:pages:v2 -- forestAbove` (LAKESHORE_BASE set), or node v2/tests/pages/forestAbove.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
const SHOT = argv.includes('--shot') ? argv[argv.indexOf('--shot') + 1] : null;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 1280, H = 720, PALE_MAX = 0.045;
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?birth=zephyr-cove&campos=14300,560,-6700&camlook=15300,180,-6900&hour=15&seed=1&weather=clear&birds=0&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  await page.evaluate(async () => { for (let i = 0; i < 40; i++) await window.__velia.renderOnce(); });
  const buf = await page.screenshot({ type: 'png' });
  if (SHOT) (await import('node:fs')).writeFileSync(SHOT, buf);
  const png = PNG.sync.read(buf);
  await page.close();
  let pale = 0, n = 0, r = 0, g = 0, b = 0;
  for (let y = H / 2; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4, R = png.data[i], G = png.data[i + 1], B = png.data[i + 2], l = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    if (l > 105 && Math.max(R, G, B) - Math.min(R, G, B) < 0.22 * Math.max(R, G, B)) pale++;
    r += R; g += G; b += B; n++;
  }
  console.log(`pale ${(100 * pale / n).toFixed(1)} %, mean ${(r / n).toFixed(0)} ${(g / n).toFixed(0)} ${(b / n).toFixed(0)}`);
  check(errors.length === 0, `no page errors (${errors[0] ?? 'none'})`);
  check(pale / n < PALE_MAX, `few pale grey pixels on the hillside: ${(100 * pale / n).toFixed(1)} % (under ${100 * PALE_MAX} %)`);
  check(g / n > 1.4 * (b / n), `the hillside green-brown, not grey: mean green ${(g / n).toFixed(0)} over blue ${(b / n).toFixed(0)}`);
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
