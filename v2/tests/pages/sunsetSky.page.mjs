// The sunset on the map's day (4 July, the sun down at 20:29) from the glider, 600 m over the open lake (living/airScene.js sunset
// and alpenglow), at 1280 × 720:
//   20:15 into the sun   the horizon beside the sun is orange and saturated (it was a pale cream), the sky overhead blue; from the
//                        air the low sun draws no rays (they fanned into wedges across the lake)
//   20:30 away from it   the last sun on the clouds: their lit sides coral (red over green over blue, never the bare crimson of the
//                        horizon's air), their bodies darker
//                        and behind them the Belt of Venus: pink over the east shore's ridges, the sky above it blue
//   20:35 into the sun   the afterglow: the evening's high deck (altocumulus and cirrus over the cumulus) stands in the upper sky,
//                        lit coral and rose from below over cooler bodies; the lake away from the sun's path takes a little of
//                        its colour (redder than under a bare sky) and keeps its blue; at 13:00 the upper sky has no deck
//   20:22 away from it   the alpenglow: the east shore's upper slopes stand in the last warm light, lighter and warmer than its
//                        foot, which the west crest's shadow has reached
// Run by `npm run test:pages:v2 -- sunsetSky` (LAKESHORE_BASE set), or node v2/tests/pages/sunsetSky.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { regionMedian } from '../../../tools/v2-storm.mjs';
import { airQuery } from '../../living/airScene.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 1280, H = 720;
const HORIZON = [[0.1, 0.40, 0.3, 0.45]];   // into the sun: the sky just over the far shore, 20–30° left of the sun
const OVERHEAD = [[0.1, 0.01, 0.9, 0.06]];
const BELT = [[0.3, 0.36, 0.7, 0.41]];          // away from the sun: the sky just over the east shore's ridges
const ABOVE = [[0.3, 0.02, 0.7, 0.08]];
const CLOUDS = [0.0, 0.26, 1.0, 0.44];           // the band of sky the cumulus stand in
const HIGH = [0.0, 0.0, 1.0, 0.24];              // the upper sky, over the cumulus: the high deck's
const LAKE = [[0.04, 0.62, 0.3, 0.92]];          // into the sun: the lake left of the sun's path
const SLOPE_TOP = [[0.42, 0.455, 0.6, 0.475]], SLOPE_FOOT = [[0.42, 0.515, 0.6, 0.535]];   // away from the sun: the east shore's upper slopes and its foot
const sat = ([r, g, b]) => (Math.max(r, g, b) - Math.min(r, g, b)) / Math.max(r, g, b, 1);
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function shot(id, hour, extra = '') {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${airQuery(id).replace(/hour=[\d.]+/, `hour=${hour}`)}${extra}&birds=0&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  const rays = await page.evaluate(async () => { for (let i = 0; i < 40; i++) await window.__velia.renderOnce(); return window.__velia.sunRays?.() ?? null; });
  const png = PNG.sync.read(await page.screenshot({ type: 'png' }));
  await page.close();
  return { rays, png, errors };
}
// the median colours of the cloud pixels' brightest and darkest quarters: the pixels of a (with the deck) over 14 levels off b (without)
function cloudQuarters(a, b, [x0, y0, x1, y1]) {
  const px = [];
  for (let y = Math.round(y0 * H); y < Math.round(y1 * H); y++) for (let x = Math.round(x0 * W); x < Math.round(x1 * W); x++) {
    const i = (y * W + x) * 4, c = [a.data[i], a.data[i + 1], a.data[i + 2]];
    if (Math.abs(c[0] - b.data[i]) + Math.abs(c[1] - b.data[i + 1]) + Math.abs(c[2] - b.data[i + 2]) > 42) px.push(c);
  }
  px.sort((p, q) => lum(p) - lum(q));
  const med = (list) => [0, 1, 2].map((k) => list.map((p) => p[k]).sort((p, q) => p - q)[list.length >> 1]);
  const n = px.length >> 2;
  return { count: px.length, lit: n ? med(px.slice(-n)) : null, body: n ? med(px.slice(0, n)) : null };
}
try {
  const west = await shot('sunset', 20.25, '&clouds=0');
  const hz = regionMedian(west.png, HORIZON), top = regionMedian(west.png, OVERHEAD);
  check(west.errors.length === 0, `no page errors${west.errors.length ? `: ${west.errors[0]}` : ''}`);
  check(hz[0] > hz[1] + 25 && hz[1] > hz[2] + 20, `20:15 into the sun: the horizon is orange (red over green over blue: ${hz})`);
  check(sat(hz) > 0.36 && hz[0] < 240, `and saturated, under the tone curve's pale shoulder (saturation ${sat(hz).toFixed(2)}, red ${hz[0]})`);
  check(top[2] > top[1] && top[1] > top[0] + 6, `the sky overhead is blue (${top})`);
  const rayed = await shot('sunset', 20.25);
  check(rayed.rays == null || rayed.rays.strength === 0, `from the air the low sun draws no rays (${JSON.stringify(rayed.rays)})`);

  const east = await shot('alpenglow', 20.5), bare = await shot('alpenglow', 20.5, '&clouds=0');
  const q = cloudQuarters(east.png, bare.png, CLOUDS);
  check(q.count > 500, `20:30 away from the sun: the cumulus are in the frame (${q.count} px)`);
  if (q.lit) {
    check(q.lit[0] > q.lit[1] + 12 && q.lit[0] > q.lit[2] + 12, `their lit sides are warm: red over green and blue (${q.lit})`);
    check(q.lit[1] > q.lit[0] * 0.6, `coral, not crimson (green ${q.lit[1]} of red ${q.lit[0]})`);
    check(lum(q.body) < lum(q.lit) * 0.9, `their bodies are darker (${q.body}: ${(lum(q.body) / lum(q.lit)).toFixed(2)} of the lit sides)`);
  }
  const belt = regionMedian(bare.png, BELT), above = regionMedian(bare.png, ABOVE);
  check(belt[0] > belt[2] + 4 && belt[2] > belt[1] + 4, `the Belt of Venus over the ridges is pink (red over blue over green: ${belt})`);
  check(above[2] > above[0] + 20 && above[2] > above[1], `the sky above it is blue (${above})`);

  const glow = await shot('sunset', 20.58), glowBare = await shot('sunset', 20.58, '&clouds=0');
  const hq = cloudQuarters(glow.png, glowBare.png, HIGH);
  check(hq.count > 0.15 * W * H * 0.24 && hq.count < 0.95 * W * H * 0.24, `20:35 into the sun: the high deck stands in the upper sky, with sky between (${hq.count} px)`);
  if (hq.lit) {
    check(hq.lit[0] > hq.lit[1] + 20 && hq.lit[0] > hq.lit[2] + 8, `its lit undersides are coral to rose (red over blue over green: ${hq.lit})`);
    check(hq.lit[1] > hq.lit[0] * 0.45 && sat(hq.lit) < 0.6, `never neon (green ${hq.lit[1]} of red ${hq.lit[0]}, saturation ${sat(hq.lit).toFixed(2)})`);
    check(lum(hq.body) < lum(hq.lit) * 0.88 && hq.body[2] > hq.body[1], `over cooler, darker bodies (${hq.body})`);
  }
  const lake = regionMedian(glow.png, LAKE), lakeBare = regionMedian(glowBare.png, LAKE);
  const rb = lake[0] / Math.max(lake[2], 1), rbBare = lakeBare[0] / Math.max(lakeBare[2], 1);
  check(rb > rbBare * 1.03 && rb < 1, `the lake takes a little of the deck's colour and keeps its blue (red over blue ${rb.toFixed(2)}, under a bare sky ${rbBare.toFixed(2)})`);
  const noon = await shot('sunset', 13), noonBare = await shot('sunset', 13, '&clouds=0');
  const nq = cloudQuarters(noon.png, noonBare.png, [0.0, 0.0, 1.0, 0.1]);
  check(nq.count < 200, `13:00: no high deck in the upper sky (${nq.count} px differ from the bare sky)`);

  const alp = await shot('alpenglow', 20.36, '&clouds=0');
  const topS = regionMedian(alp.png, SLOPE_TOP), foot = regionMedian(alp.png, SLOPE_FOOT);
  check(lum(topS) > lum(foot) * 1.12, `20:22 away from the sun: the east shore's upper slopes are lighter than its foot (${topS} over ${foot})`);
  check(topS[0] - topS[2] > foot[0] - foot[2] + 6, `and warmer (red over blue by ${topS[0] - topS[2]}, the foot by ${foot[0] - foot[2]})`);
} finally {
  await browser.close();
}
console.log(fails ? `\n${fails} FAILED` : '\nsunsetSky: ok');
process.exit(fails ? 1 : 0);
