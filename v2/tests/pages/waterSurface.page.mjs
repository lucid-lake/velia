// #56 M1, the water's surface (render/water-surface.js): Ultra's foam reaches the wind-4 whitecaps (bright foam pixels), with
// no page errors; the glint's glitter draws no tiles in the broad morning glint by the marina. (The colour check against the
// water before went with its flag.)
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/waterSurface.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 1280, H = 720;
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function shot(q) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}&seed=1&hud=0&birds=0&kayaks=0&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  await page.addStyleTag({ content: '#label { display: none !important; }' });
  const m1 = await page.evaluate(async () => { for (let i = 0; i < 40; i++) await window.__velia.renderOnce(); return window.__velia.water.m1; });
  const png = PNG.sync.read(await page.screenshot({ type: 'png' }));
  await page.close();
  return { png, m1, errors };
}
try {
  // Ultra's foam on the wind-4 whitecaps: bright foam pixels in the open water round the boat (none of the glint: noon, the
  // sun high behind the camera's side). The marina's start (?birth=harbour): from the default start, Off Fannette, this frame
  // reads 0.00-0.02 % foam, from the marina 4.86 %
  const w4 = await shot('hour=13&wind=4&settle=20&birth=harbour');
  let bright = 0, n = 0;
  for (let y = Math.floor(0.55 * H); y < Math.floor(0.95 * H); y++) for (let x = 0; x < W; x++) { if (x > 0.3 * W && x < 0.7 * W) continue; const i = (y * W + x) * 4; n++; if (Math.min(w4.png.data[i], w4.png.data[i + 1], w4.png.data[i + 2]) > 150) bright++; }
  check(!w4.errors.length, `wind 4: no page errors (${w4.errors.slice(0, 2).join(' | ')})`);
  check(bright / n > 0.001, `wind 4: whitecap foam drawn (${(100 * bright / n).toFixed(2)} % of the open water's pixels white)`);
  // the glitter in a sparse lobe (SURF.glitterFull): the 09:00 glint off the marina's shallows, one frozen frame drawn with the
  // glitter and without it. Its cells (8 to 16 footprints) expect under a facet there; drawn at their counts they made a
  // patchwork of pale (1.7x) and dim (0.65x) tiles: 1.6 % of the frame moved over 6 levels.
  // Now each cell's count shows in proportion to its mean: the glitter barely moves a pixel there
  const g = await (async () => {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${BASE}/?hour=9&birth=harbour&windspeed=4.1&winddir=100&seed=1&hud=0&birds=0&kayaks=0&headless=1`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
    await page.addStyleTag({ content: '#label { display: none !important; }' });
    await page.evaluate(async () => { for (let i = 0; i < 40; i++) await window.__velia.renderOnce(); });
    const on = PNG.sync.read(await page.screenshot({ type: 'png' }));
    await page.evaluate(async () => { const w = window.__velia.water; w.m1bits = w.m1bits & ~32; await window.__velia.drawOnce(); });
    const off = PNG.sync.read(await page.screenshot({ type: 'png' }));
    await page.close();
    const lum = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    let changed = 0, moved = 0;
    for (let i = 0; i < W * H * 4; i += 4) { const d = lum(on.data, i) - lum(off.data, i); if (d !== 0) changed++; if (Math.abs(d) > 6) moved++; }
    return { changed: changed / (W * H), moved: moved / (W * H), errors };
  })();
  check(!g.errors.length, `09:00 marina: no page errors (${g.errors.slice(0, 2).join(' | ')})`);
  check(g.changed > 0.002, `09:00 marina: the glint's glitter is drawn (${(100 * g.changed).toFixed(2)} % of the pixels change without it)`);
  check(g.moved < 0.001, `09:00 marina: the glitter draws no tiles (${(100 * g.moved).toFixed(3)} % of the pixels move over 6 levels; whole sparse cells moved 1.6 %)`);
} finally { await browser.close(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log('all PASS');
