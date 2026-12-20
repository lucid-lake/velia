// Compare the aerial water layer with the same view without it. Check the
// summer palette, sparkle, shelf transition and wake independently, plus
// unchanged sailing water and a stripe-free distant lake at golden hour.
// Run by `npm run test:pages:v2 -- waterAir` (LAKESHORE_BASE set), or node v2/tests/pages/waterAir.page.mjs --base http://127.0.0.1:<port>
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { LAYERS } from '../../../tools/lib/airBudget.mjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 1280, H = 720;
const A = 'weather=fair&wind=2&wlook=clear&seed=1&attract=0&hud=0&headless=1';
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });

// the frame with the layer on and the same frame with it off: two pages on the same pinned scene, each drawing the air budget's
// layers (?layers=: all of them, or all but this one); 150 frames each (the sea's first fill lands in the first 30: frames before it
// show a rougher sea), the same run to run
async function shot(q, layers) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}&${A}&layers=${layers.join(',')}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  await page.evaluate(async () => { for (let i = 0; i < 150; i++) { await new Promise((r) => requestAnimationFrame(r)); await window.__velia.renderOnce(); } });
  const png = PNG.sync.read(await page.screenshot({ type: 'png' }));
  await page.close();
  return { png, errors };
}
async function pair(q) {
  const a = await shot(q, LAYERS), b = await shot(q, LAYERS.filter((l) => l !== 'airwater'));
  return { on: a.png, off: b.png, errors: [...a.errors, ...b.errors] };
}
const px = (p, x, y) => { const i = (y * W + x) * 4; return [p.data[i], p.data[i + 1], p.data[i + 2]]; };
const lum = (p, x, y) => { const [r, g, b] = px(p, x, y); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const differing = (a, b) => { let n = 0; for (let i = 0; i < a.data.length; i += 4) if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) n++; return n; };
const mean = (p, [x0, y0, x1, y1]) => { const s = [0, 0, 0]; let n = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++, n++) px(p, x, y).forEach((v, c) => { s[c] += v; }); return s.map((v) => v / n); };
// the speckle over a box: each pixel's luminance against its 9 × 9 neighbourhood's mean (the facets a pixel or two across), its spread
function speckle(p, [x0, y0, x1, y1]) {
  let s = 0, n = 0;
  for (let y = y0 + 4; y < y1 - 4; y += 2) for (let x = x0 + 4; x < x1 - 4; x += 2) {
    let m = 0; for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) m += lum(p, x + i, y + j);
    s += (lum(p, x, y) - m / 81) ** 2; n++;
  }
  return Math.sqrt(s / n);
}
// stripes across a band of rows: the rows' mean luminance against a 15-row running mean (bands a few rows tall), its spread
function stripes(p, [x0, y0, x1, y1]) {
  const row = []; for (let y = y0; y < y1; y++) { let s = 0; for (let x = x0; x < x1; x++) s += lum(p, x, y); row.push(s / (x1 - x0)); }
  let s = 0, n = 0;
  for (let k = 7; k < row.length - 7; k++) { let m = 0; for (let j = -7; j <= 7; j++) m += row[k + j]; s += (row[k] - m / 15) ** 2; n++; }
  return Math.sqrt(s / n);
}
// the open water's swing at the 30 to 500 m scale: the means of b × b blocks over a box, less the plane through them (the view's own
// gradient), their spread (levels)
function blockSpread(p, [x0, y0, x1, y1], b) {
  const pts = [];
  for (let y = y0; y + b <= y1; y += b) {
    for (let x = x0; x + b <= x1; x += b) { let s = 0; for (let j = 0; j < b; j++) for (let i = 0; i < b; i++) s += lum(p, x + i, y + j); pts.push([x, y, s / (b * b)]); }
  }
  const n = pts.length, m = (f) => pts.reduce((s, q) => s + f(q), 0) / n;
  const mx = m((q) => q[0]), my = m((q) => q[1]), mz = m((q) => q[2]);
  const cxx = m((q) => (q[0] - mx) ** 2), cyy = m((q) => (q[1] - my) ** 2), cxy = m((q) => (q[0] - mx) * (q[1] - my));
  const cxz = m((q) => (q[0] - mx) * (q[2] - mz)), cyz = m((q) => (q[1] - my) * (q[2] - mz));
  const det = cxx * cyy - cxy * cxy, a = (cxz * cyy - cyz * cxy) / det, c = (cyz * cxx - cxz * cxy) / det;
  return Math.sqrt(m((q) => (q[2] - mz - a * (q[0] - mx) - c * (q[1] - my)) ** 2));
}
// a row's luminance from x0 to x1 at y, each the mean of a 5-row by 7-column window (the waves' own texture averaged out)
const rowLum = (p, y, x0, x1) => {
  const r = [];
  for (let x = x0 + 3; x <= x1 - 3; x++) { let s = 0; for (let j = -2; j <= 2; j++) for (let i = -3; i <= 3; i++) s += lum(p, x + i, y + j); r.push(s / 35); }
  return r;
};
// the pixels over a box lighter than its median by more than d levels (a wake's white and its V on the water)
function lighter(p, [x0, y0, x1, y1], d) {
  const l = []; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) l.push(lum(p, x, y));
  const med = l.slice().sort((a, b) => a - b)[l.length >> 1];
  return l.filter((v) => v > med + d).length / l.length;
}

try {
  // a boat's eye: the follow camera at 13:00 (the Sail golden's pose)
  const sail = await pair('hour=13&start=1200,-1050&heading=251');
  const nSail = differing(sail.on, sail.off);
  check(nSail === 0, `at a boat's eye the layer changes no pixel (${nSail} differ)`);
  check(sail.errors.length === 0, `Sail: no page errors (${sail.errors[0] ?? 'none'})`);

  // 300 m straight down over the west shelf at noon: the deep water left of the drop-off, the sun's glitter over it
  const down = await pair('birth=fannette&hour=12.5&campos=-1180,300,-8700&camlook=-1180,0,-8699.5&camfov=55');
  const [r, g, b] = mean(down.on, [40, 460, 400, 700]), off = mean(down.off, [40, 460, 400, 700]);
  const rgb = (c) => c.map((v) => v.toFixed(0)).join(', ');
  // The pinned summer view measures 97, 192, 207 in display RGB. Bound
  // each channel as well as the hue and the gain over the layer-off view.
  const turquoise = Math.abs(r - 97) <= 12 && Math.abs(g - 192) <= 12 && Math.abs(b - 207) <= 12;
  check(turquoise && b > g + 5 && off[1] < 0.7 * g,
    `300 m summer water RGB ${rgb([r, g, b])} (target 97, 192, 207 ±12, off ${rgb(off)})`);
  const spOn = speckle(down.on, [220, 20, 640, 300]), spOff = speckle(down.off, [220, 20, 640, 300]);
  // The approved light gives 5.7 levels of local contrast against 27.2 without the aerial layer.
  check(spOn > 4 && spOn < 8 && spOn > 0.15 * spOff && spOn < 0.30 * spOff,
    `300 m glint contrast ${spOn.toFixed(1)} levels (target 4–8 and 15–30% of ${spOff.toFixed(1)})`);
  check(down.errors.length === 0, `300 m: no page errors (${down.errors[0] ?? 'none'})`);

  // 800 m down the west shelf at noon (the air scene 'lake'): a row from the shelf across the drop-off to the open water, and the open water
  const lake = await pair('airscene=lake&birth=fannette&hour=12.5');
  // Sample the same transect in the approved frame. Average across
  // several wavelets so one dark facet at the first sample cannot decide it.
  const reference = PNG.sync.read(readFileSync(new URL('../../golden/v2-air-lake.png', import.meta.url)));
  const profile = (row) => {
    const blocks = [];
    for (let i = 0; i < row.length; i += 20) {
      const block = row.slice(i, i + 20);
      blocks.push(block.reduce((sum, v) => sum + v, 0) / block.length);
    }
    return blocks;
  };
  const shelf = (p) => rowLum(p, 550, 700, 860);
  const targetRow = shelf(reference), liveRow = shelf(lake.on);
  const target = profile(targetRow), actual = profile(liveRow);
  const drift = Math.max(...actual.map((value, i) => Math.abs(value - target[i])));
  // Also guard narrow dark bands that averaging could conceal.
  check(Math.min(...liveRow) >= Math.min(...targetRow) - 2,
    `shelf minimum ${Math.min(...liveRow).toFixed(1)} (reference ${Math.min(...targetRow).toFixed(1)}, tolerance 2)`);
  check(drift < 6,
    `800 m shelf to open water stays within 6 luminance levels of the approved profile (max ${drift.toFixed(1)})`);
  const bs = blockSpread(lake.on, [850, 230, 1270, 560], 16);
  check(bs > 1.8, `from 800 m the open water carries the wind's slicks and lanes (its 16 px blocks swing ${bs.toFixed(2)} levels; one flat blue under 1.5)`);
  check(lake.errors.length === 0, `800 m: no page errors (${lake.errors[0] ?? 'none'})`);

  // 1500 m up at golden hour looking to the far shore: the open water between the near shelf and the far shore stays calm
  const hor = await pair('birth=fannette&hour=18.75&campos=-2600,1500,-9000&camlook=-1800,1310,-8400&camfov=55');
  const stOn = stripes(hor.on, [80, 330, 900, 600]), stOff = stripes(hor.off, [80, 330, 900, 600]);
  check(stOn < 1.5 * stOff + 0.3, `from 1500 m the lake has no stripes across it (the rows' spread ${stOn.toFixed(2)} levels, off ${stOff.toFixed(2)})`);
  check(hor.errors.length === 0, `1500 m: no page errors (${hor.errors[0] ?? 'none'})`);

  // 300 m over a runabout at speed off Ski Run at noon (behind it, looking ahead): its V and its wash behind it
  const run = await pair('birth=ski-run&hour=12.5&campos=6690,300,-350&camlook=6830,0,-430&camfov=40');
  // Glare also brightens the layer-off view. Measure excess bright pixels
  // in the trail against two strips of adjacent water in each exposure.
  const wakeContrast = (p) => {
    const strip = (x) => lighter(p, [x, 450, x + 40, 640], 18);
    return strip(620) - (strip(500) + strip(740)) / 2;
  };
  const wash = lighter(run.on, [500, 450, 780, 640], 18);
  const trail = wakeContrast(run.on), control = wakeContrast(run.off);
  check(wash > 0.04 && trail > 0.10 && trail > control,
    `300 m wake coverage ${(100 * wash).toFixed(1)}%, trail contrast ${(100 * trail).toFixed(1)} points (off ${(100 * control).toFixed(1)})`);
  check(run.errors.length === 0, `wake: no page errors (${run.errors[0] ?? 'none'})`);
} catch (e) { check(false, `${e?.stack ?? e}`); }
await browser.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
