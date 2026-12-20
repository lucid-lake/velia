// Four pinned daylight views over Zephyr Cove and South Lake. Check the
// summer exposure separately from snow-like highlights and neutral ground.
// The approved band means are 90 (south), 77 (wing) and 87 (ridge) in sRGB.
// Keep the original area budgets for pale patches and the grey floor.
// Run by `npm run test:pages:v2 -- forestAbove` (LAKESHORE_BASE set), or node v2/tests/pages/forestAbove.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
const SHOT = argv.includes('--shot') ? argv[argv.indexOf('--shot') + 1] : null;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 1280, H = 720, PALE_MAX = 0.015, RIDGE_PALE_MAX = 0.01, SOUTH_COOL_MAX = 0.006, WING_GREY_MAX = 0.35;
const luma = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const exposure = (name, mean, target) => check(Math.abs(mean - target) <= 8,
  `${name} summer luminance ${mean.toFixed(1)} (expected ${target} ±8)`);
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
  // the far ridge: its band of rows under the sky (the sky's own blue pixels skipped), pale and warm (granite, dry grass) or grey
  const ridgePage = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  ridgePage.on('pageerror', (e) => errors.push(String(e)));
  await ridgePage.goto(`${BASE}/?birth=zephyr-cove&campos=15405,595,-6901&camlook=15801,475,-6926&hour=15&seed=1&weather=clear&birds=0&headless=1`, { waitUntil: 'load' });
  await ridgePage.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  await ridgePage.evaluate(async () => { for (let i = 0; i < 40; i++) await window.__velia.renderOnce(); });
  const rp = PNG.sync.read(await ridgePage.screenshot({ type: 'png' }));
  await ridgePage.close();
  const southPage = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  southPage.on('pageerror', (e) => errors.push(String(e)));
  await southPage.goto(`${BASE}/?birth=harbour&campos=15241,795,-177&camlook=16116,525,-662&hour=15&seed=1&weather=clear&birds=0&headless=1`, { waitUntil: 'load' });
  await southPage.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  await southPage.evaluate(async () => { for (let i = 0; i < 40; i++) await window.__velia.renderOnce(); });
  const sp = PNG.sync.read(await southPage.screenshot({ type: 'png' }));
  if (SHOT) (await import('node:fs')).writeFileSync(SHOT.replace(/\.png$/, '-south.png'), PNG.sync.write(sp));
  await southPage.close();
  // At summer exposure 95–100 includes ordinary ground. Look for bright
  // patches 30 levels above the sunlit slopes in both terrain samples.
  // the near slopes (the rows under the far valley's haze; the sky's blue skipped): cool and pale is old snow's colour, not a hillside's
  let sCool = 0, sn = 0, southLight = 0;
  for (let y = 300; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4, R = sp.data[i], G = sp.data[i + 1], B = sp.data[i + 2];
    if (B > R + 40 && B > 150) continue;
    const light = luma(R, G, B);
    sn++; southLight += light;
    if (light > 120 && B >= R) sCool++;
  }
  const wingPage = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  wingPage.on('pageerror', (e) => errors.push(String(e)));
  await wingPage.goto(`${BASE}/?birth=zephyr-cove&campos=14370,700,-7200&camlook=15370,560,-7200&hour=15&seed=1&weather=clear&birds=0&headless=1`, { waitUntil: 'load' });
  await wingPage.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  await wingPage.evaluate(async () => { for (let i = 0; i < 40; i++) await window.__velia.renderOnce(); });
  const wp = PNG.sync.read(await wingPage.screenshot({ type: 'png' }));
  await wingPage.close();
  // The canopy has about 24% channel spread. Count neutral pixels below
  // 15% so ordinary green trees in haze do not count as bare grey ground.
  let wGrey = 0, wn = 0, wingLight = 0;
  for (let y = 290; y < 450; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4, R = wp.data[i], G = wp.data[i + 1], B = wp.data[i + 2], mx = Math.max(R, G, B);
    const light = luma(R, G, B);
    wn++; wingLight += light;
    if (light > 50 && mx - Math.min(R, G, B) < 0.15 * mx) wGrey++;
  }
  console.log(`wing view: grey ${(100 * wGrey / wn).toFixed(1)} % of the band 1 to 4 km off`);
  console.log(`south slopes: pale and cool ${(100 * sCool / Math.max(sn, 1)).toFixed(2)} % of ${sn} ground pixels`);
  let rPale = 0, rn = 0, ridgeLight = 0;
  for (let y = 60; y < 200; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4, R = rp.data[i], G = rp.data[i + 1], B = rp.data[i + 2];
    if (B > R + 40 && B > 150) continue;
    const light = luma(R, G, B);
    rn++; ridgeLight += light;
    if (light > 120 && R >= B) rPale++;
  }
  console.log(`far ridge: pale ${(100 * rPale / Math.max(rn, 1)).toFixed(1)} % of ${rn} ground pixels`);
  let pale = 0, n = 0, r = 0, g = 0, b = 0;
  for (let y = H / 2; y < H; y += 2) for (let x = 0; x < W; x += 2) {
    const i = (y * W + x) * 4, R = png.data[i], G = png.data[i + 1], B = png.data[i + 2], l = 0.2126 * R + 0.7152 * G + 0.0722 * B;
    if (l > 105 && Math.max(R, G, B) - Math.min(R, G, B) < 0.22 * Math.max(R, G, B)) pale++;
    r += R; g += G; b += B; n++;
  }
  console.log(`pale ${(100 * pale / n).toFixed(1)} %, mean ${(r / n).toFixed(0)} ${(g / n).toFixed(0)} ${(b / n).toFixed(0)}`);
  check(errors.length === 0, `no page errors (${errors[0] ?? 'none'})`);
  exposure('South Lake', southLight / sn, 90);
  exposure('wing', wingLight / wn, 77);
  exposure('far ridge', ridgeLight / rn, 87);
  check(pale / n < PALE_MAX, `few pale grey pixels on the hillside: ${(100 * pale / n).toFixed(1)} % (under ${100 * PALE_MAX} %)`);
  check(g / n > 1.4 * (b / n), `the hillside green-brown, not grey: mean green ${(g / n).toFixed(0)} over blue ${(b / n).toFixed(0)}`);
  check(sn > 2000 && sCool / sn < SOUTH_COOL_MAX, `the slopes east of South Lake without snow-like patches: ${(100 * sCool / Math.max(sn, 1)).toFixed(2)} % (under ${100 * SOUTH_COOL_MAX} %)`);
  check(wGrey / wn < WING_GREY_MAX, `the wing's view 1 to 4 km off a forest, not specks on a grey floor: ${(100 * wGrey / wn).toFixed(1)} % grey (under ${100 * WING_GREY_MAX} %)`);
  check(rn > 2000 && rPale / rn < RIDGE_PALE_MAX, `the far ridge a canopy, few pale patches: ${(100 * rPale / Math.max(rn, 1)).toFixed(1)} % (under ${100 * RIDGE_PALE_MAX} %)`);
} finally {
  await browser.close();
}
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
