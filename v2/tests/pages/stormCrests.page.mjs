// A storm's breaking crests (render/web-ocean/foamMap.js injects them, render/water.js draws them from that memory alone): at
// Zephyr Cove under the default storm (the Weather menu's storm built over her, wind level 3, its full outflow) the foam on
// the water (the caps and the storm's marbled residue of the big breakers) covers 1.3 to 2.2 × the share Monahan &
// O'Muircheartaigh's W = 3.84e-6 U^3.41 gives for the sea's wind by day, and at least 0.2 × W by night (lit by the sky alone).
// The foam: the water whose luma the foam lifts by over 30 levels (by night, over water of luma about 1, over 10), each frame
// drawn again with the foam's bit off (water.m1bits, drawOnce: the same frozen frame), the boat's box left out. The caps live
// for seconds, never flecks that move each frame: of the water lifted by over 70 levels (the caps) in one frame, at least 0.7
// is lifted so 0.1 s later (the camera's motion taken out tile by tile).
// Run by `npm run test:pages:v2`, or node v2/tests/pages/stormCrests.page.mjs --base <url>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { monahan, SURF_BITS } from '../../render/water-surface.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
const W = 1280, H = 720, Y0 = 330;
const Q = 'birth=zephyr-cove&weather=storm&stormref=12735,-6125&stormt=150&seed=1&hud=0&birds=0&fireworks=0&headless=1';
const STEPS = 720, SHOTS = 3, EVERY = 120, LATER = 12;   // from 6 s of the capture clock (the foam map filled), 3 frames 1 s apart, each again 0.1 s on
const CAP = 70;   // the caps' lift (the residue's is about 35 levels on average, and under 70)
const BOAT = [320, 300, 880, 630];   // x0, y0, x1, y1: the hull and crew in the follow frame
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const lum = (p, i) => 0.2126 * p.data[i] + 0.7152 * p.data[i + 1] + 0.0722 * p.data[i + 2];
const inBoat = (x, y) => x >= BOAT[0] && x < BOAT[2] && y >= BOAT[1] && y < BOAT[3];
// the foam's mask over the water below Y0: lifted over 30 levels by the foam's bit
function foamMask(a, b, over = 30) {
  const m = new Uint8Array(W * H);
  for (let y = Y0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (!inBoat(x, y) && lum(a, i) - lum(b, i) > over) m[y * W + x] = 1; }
  return m;
}
const share = (m) => { let n = 0, w = 0; for (let y = Y0; y < H; y++) for (let x = 0; x < W; x++) { if (inBoat(x, y)) continue; n++; w += m[y * W + x]; } return w / n; };
// the share of mask a still in mask b (within 1 px), each eighth of the band (4 × 2 tiles) after its own best shift (±24 px x,
// ±8 px y, step 2: the camera's motion and the waves' rise and fall)
function kept(a, b) {
  const at = (m, x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x];
  let c = 0, n = 0;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) {
    const x0 = i * W / 4, x1 = (i + 1) * W / 4, y0 = Y0 + j * (H - Y0) / 2, y1 = Y0 + (j + 1) * (H - Y0) / 2;
    let best = -1, bs = [0, 0];
    for (let sy = -8; sy <= 8; sy += 2) for (let sx = -24; sx <= 24; sx += 2) {
      let k = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (a[y * W + x] && at(b, x + sx, y + sy)) k++;
      if (k > best) { best = k; bs = [sx, sy]; }
    }
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (!a[y * W + x]) continue;
      let hit = 0; for (let dy = -1; dy <= 1 && !hit; dy++) for (let dx = -1; dx <= 1 && !hit; dx++) hit = at(b, x + bs[0] + dx, y + bs[1] + dy) ? 1 : 0;
      c += hit; n++;
    }
  }
  return n ? c / n : 1;
}
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  for (const [hour, lo, hi, over] of [[15, 1.3, 2.2, 30], [22, 0.2, 2, 10]]) {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${BASE}/?${Q}&hour=${hour}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__velia?.renderOnce && window.__velia?.drawOnce, null, { timeout: 240000 });
    const run = (n) => page.evaluate(async (k) => { for (let i = 0; i < k; i++) await window.__velia.renderOnce(); }, n);
    await run(STEPS);
    const st = await page.evaluate(() => { const w = window.__velia.storm.weather; return { on: w.on, front: w.front[3], flash: w.flash, U: window.__velia.water.sea.speedMs }; });
    const mask = async () => {
      const a = PNG.sync.read(await page.screenshot({ type: 'png' }));
      const bits = await page.evaluate(async (bit) => { const w = window.__velia.water; const was = w.m1bits; w.m1bits = was & ~bit; await window.__velia.drawOnce(); return was; }, SURF_BITS.foam);
      const b = PNG.sync.read(await page.screenshot({ type: 'png' }));
      await page.evaluate((was) => { window.__velia.water.m1bits = was; }, bits);
      return [foamMask(a, b, over), foamMask(a, b, CAP)];
    };
    let sh = 0, keep = 0;
    for (let k = 0; k < SHOTS; k++) {
      if (k) await run(EVERY - LATER);
      const m0 = await mask(); await run(LATER); const m1 = await mask();
      sh += share(m0[0]) / SHOTS; keep += kept(m0[1], m1[1]) / SHOTS;
    }
    await page.close();
    const law = monahan(st.U);
    check(!errors.length, `${hour}:00 no page errors (${errors.slice(0, 2).join(' | ')})`);
    check(st.on === 1 && st.front > 0.99 && st.flash === 0, `${hour}:00 the storm over her at its full outflow, no flash (${JSON.stringify(st)})`);
    const pc = (v) => (100 * v).toFixed(2);
    check(sh >= lo * law && sh <= hi * law, `${hour}:00 the foam covers ${pc(sh)} % of the water: ${lo}-${hi} × Monahan's ${pc(law)} % at the sea's ${st.U.toFixed(1)} m/s`);
    if (hour === 15) check(keep >= 0.7, `${hour}:00 ${keep.toFixed(2)} of the caps still there 0.1 s on (at least 0.7: caps that live for seconds)`);
  }
} finally { await browser.close(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log('all PASS');
