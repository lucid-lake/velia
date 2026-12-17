// The glider film's sunset, frame by frame against the photos (4 July, the sun down at 20:29), at 1280 × 720:
//   20:00 into the sun   the film's opening light: the high deck's lit undersides gold (red over green over blue, the blue well
//                        under), not a grey cream
//   20:20 into the sun   the deck's coral-orange stage: lit undersides orange (blue far under red), thick cores darker than the
//                        thin lit edges (the light through the deck by its thickness: a cloud, not a flat patch of colour); the lake
//                        left of the sun's path keeps a deep cool colour, not a milky pink
//   20:20 away from it   the east shore's foot in a blue shade (blue over red), not a plum
//   20:45 into the sun   the west shore a dark silhouette under the afterglow (not a lit tan band)
//   20:45 from the boat  into the afterglow the crew keep their colour: the low sky's rim and fill on the helmsman's red shirt
// Run by `npm run test:pages:v2 -- sunsetFilm` (LAKESHORE_BASE set), or node v2/tests/pages/sunsetFilm.page.mjs --base http://127.0.0.1:<port>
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
const HIGH = [0.0, 0.0, 1.0, 0.24];                  // the upper sky, over the cumulus: the high deck's
const LAKE = [[0.04, 0.66, 0.3, 0.95]];              // into the sun: the lake left of the sun's path
const FOOT = [[0.42, 0.515, 0.6, 0.535]];            // away from the sun: the east shore's foot
const SHORE = [[0.05, 0.47, 0.95, 0.485]], OVER = [[0.05, 0.40, 0.95, 0.43]];   // into the sun: the west shore and the sky just over it
const HELM = [[0.495, 0.49, 0.545, 0.56]];          // from the boat, heading 300°: the helmsman's back and shoulders
const lum = ([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
async function shot(query, hour, extra = '') {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${query.replace(/hour=[\d.]+/, `hour=${hour}`)}${extra}&birds=0&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  await page.evaluate(async () => { for (let i = 0; i < 40; i++) await window.__velia.renderOnce(); });
  const png = PNG.sync.read(await page.screenshot({ type: 'png' }));
  await page.close();
  return { png, errors };
}
// the median colours of the deck pixels' brightest and darkest quarters: the pixels of a (with clouds) over 14 levels off b (without)
function deckQuarters(a, b, [x0, y0, x1, y1]) {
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
const WEST = airQuery('sunset'), EAST = airQuery('alpenglow');
try {
  const open = await shot(WEST, 20), openBare = await shot(WEST, 20, '&clouds=0');
  check(open.errors.length === 0, `no page errors${open.errors.length ? `: ${open.errors[0]}` : ''}`);
  const g = deckQuarters(open.png, openBare.png, HIGH);
  check(g.count > 0.1 * W * H * 0.24, `20:00 into the sun: the high deck stands in the upper sky (${g.count} px)`);
  if (g.lit) check(g.lit[0] > g.lit[1] + 15 && g.lit[1] > g.lit[2] + 30, `its lit undersides are gold, not a grey cream (red over green over blue: ${g.lit})`);

  const mid = await shot(WEST, 20.33), midBare = await shot(WEST, 20.33, '&clouds=0');
  const c = deckQuarters(mid.png, midBare.png, HIGH);
  if (c.lit) {
    check(c.lit[0] - c.lit[2] > 60 && c.lit[1] < c.lit[0] * 0.85, `20:20 into the sun: the deck's lit undersides are coral-orange (${c.lit})`);
    check(lum(c.body) < lum(c.lit) * 0.6, `its thick cores stand darker than its thin lit edges (${c.body}: ${(lum(c.body) / lum(c.lit)).toFixed(2)} of them)`);
  }
  const lake = regionMedian(mid.png, LAKE);
  check(lake[2] >= lake[0] * 0.8 && lum(lake) < 90, `the lake left of the sun's path keeps a deep cool colour, not a milky pink (${lake})`);

  const east = await shot(EAST, 20.33, '&clouds=0');
  const foot = regionMedian(east.png, FOOT);
  check(foot[2] >= foot[0], `20:20 away from the sun: the east shore's foot is in a blue shade, not a plum (${foot})`);

  const late = await shot(WEST, 20.75, '&clouds=0');
  const shore = regionMedian(late.png, SHORE), over = regionMedian(late.png, OVER);
  check(lum(shore) < lum(over) * 0.75 && shore[2] >= shore[0] * 0.85, `20:45 into the sun: the west shore is a dark silhouette under the afterglow (${shore} under ${over})`);

  const boat = await shot('birth=lake&heading=300&weather=fair&wind=2&seed=1&hour=20.75', 20.75);
  const helm = regionMedian(boat.png, HELM);
  check(helm[0] > 36, `20:45 from the boat into the afterglow: the helmsman's red shirt reads red, not a black cut-out (${helm})`);
} finally {
  await browser.close();
}
console.log(fails ? `\n${fails} FAILED` : '\nsunsetFilm: ok');
process.exit(fails ? 1 : 0);
