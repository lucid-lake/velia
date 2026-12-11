// A storm's breaking crests (render/water-surface.js capJ0Crest): at Zephyr Cove under the default storm (the Weather menu's
// storm built over her, wind level 3, its full outflow), the whitecaps cover about the share of the water Monahan &
// O'Muircheartaigh's W = 3.84e-6 U^3.41 gives for the sea's wind, and the storm's marbled residue of the big breakers about as
// much again: by day 1.5 to 3 × W in all (the caps alone, 1.07 × W), by night at least 0.2 × W (lit by the sky alone). The share is the
// water whose luma the foam lifts by over 30 levels: each frame drawn again with the foam's bit off (water.m1bits, drawOnce: the
// same frozen frame), the boat's box left out. Run by `npm run test:pages:v2`, or node v2/tests/pages/stormCrests.page.mjs --base <url>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { monahan, SURF_BITS } from '../../render/water-surface.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
const W = 1280, H = 720;
const Q = 'birth=zephyr-cove&weather=storm&stormref=12735,-6125&stormt=150&seed=1&hud=0&birds=0&fireworks=0&headless=1';
const STEPS = 600, SHOTS = 4, EVERY = 120;   // from 5 s of the capture clock (the storm's exposure settled), 4 frames 1 s apart: the mean share
const BOAT = [320, 300, 880, 630];   // x0, y0, x1, y1: the hull and crew in the follow frame
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const lum = (p, i) => 0.2126 * p.data[i] + 0.7152 * p.data[i + 1] + 0.0722 * p.data[i + 2];
function whiteShare(a, b) {
  let n = 0, w = 0;
  for (let y = 330; y < H; y++) for (let x = 0; x < W; x++) {
    if (x >= BOAT[0] && x < BOAT[2] && y >= BOAT[1] && y < BOAT[3]) continue;
    const i = (y * W + x) * 4; n++;
    if (lum(a, i) - lum(b, i) > 30) w++;
  }
  return w / n;
}
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  for (const [hour, lo, hi] of [[15, 1.5, 3], [22, 0.2, 2]]) {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${BASE}/?${Q}&hour=${hour}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__velia?.renderOnce && window.__velia?.drawOnce, null, { timeout: 240000 });
    const st = await page.evaluate(async (n) => {
      for (let i = 0; i < n; i++) await window.__velia.renderOnce();
      const w = window.__velia.storm.weather; return { on: w.on, front: w.front[3], flash: w.flash, U: window.__velia.water.sea.speedMs };
    }, STEPS);
    let share = 0;
    for (let k = 0; k < SHOTS; k++) {
      if (k) await page.evaluate(async (n) => { for (let i = 0; i < n; i++) await window.__velia.renderOnce(); }, EVERY);
      const a = PNG.sync.read(await page.screenshot({ type: 'png' }));
      const bits = await page.evaluate(async (bit) => { const w = window.__velia.water; const was = w.m1bits; w.m1bits = was & ~bit; await window.__velia.drawOnce(); return was; }, SURF_BITS.foam);
      const b = PNG.sync.read(await page.screenshot({ type: 'png' }));
      await page.evaluate((was) => { window.__velia.water.m1bits = was; }, bits);
      share += whiteShare(a, b) / SHOTS;
    }
    await page.close();
    const law = monahan(st.U);
    check(!errors.length, `${hour}:00 no page errors (${errors.slice(0, 2).join(' | ')})`);
    check(st.on === 1 && st.front > 0.99 && st.flash === 0, `${hour}:00 the storm over her at its full outflow, no flash (${JSON.stringify(st)})`);
    const pc = (v) => (100 * v).toFixed(2);
    check(share >= lo * law && share <= hi * law,
      `${hour}:00 the whitecaps cover ${pc(share)} % of the water: ${lo}-${hi} × Monahan's ${pc(law)} % at the sea's ${st.U.toFixed(1)} m/s`);
  }
} finally { await browser.close(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log('all PASS');
