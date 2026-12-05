// #56 M1, the water's surface (render/water-surface.js): Ultra's foam reaches the wind-4 whitecaps (bright foam pixels), with
// no page errors. (The colour check against the water before went with its flag.)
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
  // sun high behind the camera's side). The marina's start (?birth=harbour): the first visit's default moved to Off Fannette
  // on 2026-12-02 (feat(start) 7c422c87); from there this frame read 0.00-0.02 % foam, the marina reach 4.86 %
  const w4 = await shot('hour=13&wind=4&settle=20&birth=harbour');
  let bright = 0, n = 0;
  for (let y = Math.floor(0.55 * H); y < Math.floor(0.95 * H); y++) for (let x = 0; x < W; x++) { if (x > 0.3 * W && x < 0.7 * W) continue; const i = (y * W + x) * 4; n++; if (Math.min(w4.png.data[i], w4.png.data[i + 1], w4.png.data[i + 2]) > 150) bright++; }
  check(!w4.errors.length, `wind 4: no page errors (${w4.errors.slice(0, 2).join(' | ')})`);
  check(bright / n > 0.001, `wind 4: whitecap foam drawn (${(100 * bright / n).toFixed(2)} % of the open water's pixels white)`);
} finally { await browser.close(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log('all PASS');
