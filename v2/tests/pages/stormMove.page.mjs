// The Storm pick's move (fix, 2026-11-27): picked in Emerald Bay (short fetch) the boat is placed on the open lake
// (sim/stormSea.js STORM_PLACE) and the whole storm builds around where she ends up: its cell (the arc's reference), the
// shade of the sun at the eye, the sky's darkening, the rain, the waves and the lightning together, on the storm's own
// timeline. A storm picked on open water (no move) is the reference. Before the fix the cell started at the eye's last
// position, in the bay 22 km away: the waves and the bolts came (they read the arc's time) under a clear sky.
// Run by `npm run test:pages:v2` (LAKESHORE_BASE set), or node v2/tests/pages/stormMove.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 640, H = 360;
const SKY = [0.05, 0.02, 0.95, 0.25];   // the sky band over the boat's mast (fractions of the frame)
const lumOf = (png, [x0, y0, x1, y1]) => { let s = 0, n = 0; for (let y = Math.floor(y0 * H); y < y1 * H; y++) for (let x = Math.floor(x0 * W); x < x1 * W; x++) { const i = (y * W + x) * 4; s += 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2]; n++; } return s / n; };
// the steps after the pick: the Storm lands at arc 97 s (8 s before the gust front), eased in over 1.5 s; Sail's clock runs
// the arc at 2x, so 25 s of scene time (3000 fixed steps of 1/120 s) takes it to about 122 s: the front past, the rain in
const STEPS = 3000;
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function run(start, label) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?hour=15&wind=3&start=${start}&heading=290&seed=1&hud=0&birds=0&kayaks=0&weather=fair&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  const clear = PNG.sync.read(await page.screenshot({ type: 'png' }));
  const r = await page.evaluate(async (n) => {
    const V = window.__velia;
    for (let i = 0; i < 10; i++) await V.renderOnce();
    const at0 = { x: V.boat.state.x, z: V.boat.state.z };
    V.weatherMenu.pick('storm');
    for (let i = 0; i < n; i++) await V.renderOnce();
    const s = V.boat.state, st = V.storm.state, w = V.storm.weather;
    return { at0, x: s.x, z: s.z, ref: st?.ref ? [...st.ref] : null, on: w.on, rain: w.rain, dark: V.storm.info.dark, front: w.front[3], hs: V.water.significantHeight };
  }, STEPS);
  const png = PNG.sync.read(await page.screenshot({ type: 'png' }));
  await page.close();
  const out = { ...r, skyClear: lumOf(clear, SKY), sky: lumOf(png, SKY), errors };
  console.log(`${label}: ${JSON.stringify({ ...out, errors: errors.length })}`);
  return out;
}
try {
  const bay = await run('1200,-1050', 'picked in Emerald Bay');
  const open = await run('9000,-21000', 'picked on open water');
  check(!bay.errors.length && !open.errors.length, `no page errors (${[...bay.errors, ...open.errors].slice(0, 2).join(' | ')})`);
  check(Math.hypot(bay.x - bay.at0.x, bay.z - bay.at0.z) > 5000, `the bay pick moved her to the open lake (${bay.at0.x.toFixed(0)}, ${bay.at0.z.toFixed(0)} → ${bay.x.toFixed(0)}, ${bay.z.toFixed(0)})`);
  check(Math.hypot(open.x - open.at0.x, open.z - open.at0.z) < 500, 'the open-water pick did not move her');
  for (const [r, name] of [[bay, 'moved'], [open, 'no move']]) {
    const d = r.ref ? Math.hypot(r.ref[0] - r.x, r.ref[1] - r.z) : Infinity;
    check(d < 500, `${name}: the storm's cell started where she is (${d.toFixed(0)} m off at the check: her ${STEPS / 120} s of sailing)`);
    check(r.on === 1 && r.rain > 0.3, `${name}: the storm runs over her, the rain on (rain ${r.rain.toFixed(2)})`);
    const ref = open.skyClear;   // the clear sky on the open lake (the bay's own frame before the move looks at the mountains)
    check(r.sky < 0.8 * ref, `${name}: the sky over her darkened (luma ${ref.toFixed(1)} clear on the open lake → ${r.sky.toFixed(1)})`);
  }
  check(Math.abs(bay.sky - open.sky) < 0.15 * open.sky && Math.abs(bay.rain - open.rain) < 0.15, `the moved storm's sky and rain match the open-water pick's (luma ${bay.sky.toFixed(1)} vs ${open.sky.toFixed(1)}, rain ${bay.rain.toFixed(2)} vs ${open.rain.toFixed(2)})`);
} finally { await browser.close(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log('all PASS');
