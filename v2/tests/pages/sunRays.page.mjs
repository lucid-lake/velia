// The sun's rays (render/sunRays.js; on by default on a desktop and a tablet, ?rays=0 off) at the South Lake start under a broken
// deck, the boat's camera into the low sun, at 1280 × 720, each scene with and without them:
//   dusk     the pass runs (its strength over 0, its frames counted), the haze toward the sun over the far shore is lighter, and
//            the near water (a short path through the haze) is all but unchanged
//   dawn     the sun 2.5° up: distinct rays over the far shore, light and shade side by side across it (the rays' added light,
//            column by column over the shore's band, less its own 64-px running mean: its RMS), not one even veil
//   storm    the clearing at sunset: the far mountains stay clear (their median all but unchanged), with no bright rim along their
//            ridges from the sky's rays behind them (the added light's 98th percentile on the land in the ridges' band)
//   air      20:12 from 150 m over the open lake into the sun, the far shore's lights on: the rays' added light has no columns over
//            the water under them (column by column, less its running mean: its RMS, as at dawn). The lights' quads added 1 each to
//            the frame's alpha, which scales the rays' light: blocks over the lights and cones over their streaks on the water
//   midday   built, but no pass drawn (a high sun)
//   phone    ?profile=form:phone builds none
// Run by `npm run test:pages:v2 -- sunRays` (LAKESHORE_BASE set), or node v2/tests/pages/sunRays.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { regionMedian } from '../../../tools/v2-storm.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 1280, H = 720;
const DUSK = 'hour=19.7&birth=ski-run&heading=290&weather=fair&cloudcov=0.55';
const DAWN = 'hour=6.0&birth=ski-run&heading=55&weather=fair&cloudcov=0.55';
const STORM = 'hour=19.5&birth=ski-run&heading=312&weather=storm&stormt=228';
const AIR = 'hour=20.2&birth=ski-run&cloudcov=0.3&campos=7945,150,-1581&camlook=7857,125,-1628';
const FAR = [[0.02, 0.35, 0.45, 0.41]];        // dusk: the far shore under the deck, toward the sun
const NEAR = [[0.02, 0.80, 0.30, 0.95]];       // dusk: the open water by the boat
// The far tree line ends at y ≈ 0.33 in this view. The band below it
// contains reflected light on the water, which cancels the shore signal.
const SHORE = [0.02, 0.28, 0.48, 0.33];
const PEAKS = [[0.0, 0.365, 0.22, 0.41]];      // storm: the far mountains on the left
const RIDGES = [0.0, 0.30, 0.5, 0.42];         // storm: the ridges' band left of the mast (land: under 100 levels without the rays)
const LIT = [0.7, 0.25, 0.98, 0.32];           // air: the far water under the far shore's lights, right of the sun's path
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function shot(q) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}&seed=1&birds=0&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  const rays = await page.evaluate(async () => { for (let i = 0; i < 30; i++) await window.__velia.renderOnce(); return window.__velia.sunRays(); });
  const png = PNG.sync.read(await page.screenshot({ type: 'png' }));
  await page.close();
  return { rays, png, errors };
}
const lum = (m) => 0.2126 * m[0] + 0.7152 * m[1] + 0.0722 * m[2];
// the added light's column profile over a band, less its running mean (the rays' light and shade across it): its RMS in levels
function streakRms(on, off, [x0f, y0f, x1f, y1f], win = 64) {
  const x0 = Math.floor(x0f * W), x1 = Math.floor(x1f * W), y0 = Math.floor(y0f * H), y1 = Math.floor(y1f * H);
  const col = [];
  for (let x = x0; x < x1; x++) {
    let s = 0;
    for (let y = y0; y < y1; y++) { const i = (y * W + x) * 4; s += lum([on.data[i], on.data[i + 1], on.data[i + 2]]) - lum([off.data[i], off.data[i + 1], off.data[i + 2]]); }
    col.push(s / (y1 - y0));
  }
  let e = 0, n = 0;
  for (let i = win / 2; i < col.length - win / 2; i++) {
    let m = 0; for (let j = i - win / 2; j < i + win / 2; j++) m += col[j];
    e += (col[i] - m / win) ** 2; n++;
  }
  return Math.sqrt(e / n);
}
// the added light's 98th percentile over the pixels of a band darker than dark levels without the rays (the land, not the sky)
function landP98(on, off, [x0f, y0f, x1f, y1f], dark = 100) {
  const d = [];
  for (let y = Math.floor(y0f * H); y < Math.floor(y1f * H); y++) for (let x = Math.floor(x0f * W); x < Math.floor(x1f * W); x++) {
    const i = (y * W + x) * 4, o = lum([off.data[i], off.data[i + 1], off.data[i + 2]]);
    if (o < dark) d.push(lum([on.data[i], on.data[i + 1], on.data[i + 2]]) - o);
  }
  d.sort((p, q) => p - q);
  return d.length ? d[Math.floor(d.length * 0.98)] : NaN;
}
try {
  const all = [];
  const duskOff = await shot(`${DUSK}&rays=0`), duskOn = await shot(DUSK), noon = await shot('hour=13&birth=ski-run&weather=fair&cloudcov=0.55');
  all.push(duskOff, duskOn, noon);
  check(duskOff.rays === null, '?rays=0 builds none');
  check(duskOn.rays?.strength > 0 && duskOn.rays.frames > 0, `the dusk draws the pass by default (strength ${duskOn.rays?.strength}, frames ${duskOn.rays?.frames})`);
  check(noon.rays?.strength === 0 && noon.rays.frames === 0, `midday draws none (strength ${noon.rays?.strength}, frames ${noon.rays?.frames})`);
  const far = lum(regionMedian(duskOn.png, FAR)) - lum(regionMedian(duskOff.png, FAR));
  const near = Math.abs(lum(regionMedian(duskOn.png, NEAR)) - lum(regionMedian(duskOff.png, NEAR)));
  check(far >= 3, `dusk: the far haze toward the sun is lighter with the rays: +${far.toFixed(1)} levels (at least 3)`);
  check(near <= 2, `dusk: the near water is all but unchanged: ${near.toFixed(1)} levels (at most 2)`);
  const dawnOff = await shot(`${DAWN}&rays=0`), dawnOn = await shot(DAWN);
  all.push(dawnOff, dawnOn);
  const rms = streakRms(dawnOn.png, dawnOff.png, SHORE);
  check(dawnOn.rays?.frames > 0 && rms >= 0.8, `dawn: distinct rays over the far shore: their light and shade across it ${rms.toFixed(2)} levels RMS (at least 0.8)`);
  const stormOff = await shot(`${STORM}&rays=0`), stormOn = await shot(STORM);
  all.push(stormOff, stormOn);
  const peaks = lum(regionMedian(stormOn.png, PEAKS)) - lum(regionMedian(stormOff.png, PEAKS));
  const rim = landP98(stormOn.png, stormOff.png, RIDGES);
  check(rim <= 50, `storm clearing: no bright rim along the ridges: the land's 98th percentile +${rim.toFixed(1)} levels (at most 50)`);
  check(stormOn.rays?.frames > 0 && peaks <= 6, `storm clearing: the far mountains stay clear: +${peaks.toFixed(1)} levels (at most 6; the pass drew ${stormOn.rays?.frames} frames)`);
  const airOff = await shot(`${AIR}&rays=0`), airOn = await shot(AIR);
  all.push(airOff, airOn);
  const cones = streakRms(airOn.png, airOff.png, LIT);
  check(airOn.rays?.frames > 0 && cones <= 0.5, `air: no cones of light on the water under the far shore's lights: the added light's columns ${cones.toFixed(2)} levels RMS (at most 0.5; the pass drew ${airOn.rays?.frames} frames)`);
  const phone = await shot(`${DUSK}&profile=form:phone`);
  all.push(phone);
  check(phone.rays === null, 'a phone builds none');
  const errs = all.flatMap((s) => s.errors);
  check(!errs.length, `no page errors (${errs.slice(0, 2).join(' | ')})`);
} finally { await browser.close(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log('all PASS');
