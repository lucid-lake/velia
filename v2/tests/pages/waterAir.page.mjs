// The lake from above (v2/render/waterAir.js) on the GPU: at a boat's eye the layer changes no pixel (Sail's water is the same); from
// 300 m over the west shelf its lanes and slicks vary the deep water block by block and break up the sun's glitter path; from 800 m
// (the air scene) the open water carries the pattern; no page errors. The switch is the air budget's (?layers=, water.setAirParts).
// Run by `npm run test:pages:v2 -- waterAir` (LAKESHORE_BASE set), or node v2/tests/pages/waterAir.page.mjs --base http://127.0.0.1:<port>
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
// layers (?layers=: all of them, or all but this one), 30 frames each (a headless page's frames are the same run to run)
async function shot(q, layers) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}&${A}&layers=${layers.join(',')}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  await page.evaluate(async () => { for (let i = 0; i < 30; i++) { await new Promise((r) => requestAnimationFrame(r)); await window.__velia.renderOnce(); } });
  const png = PNG.sync.read(await page.screenshot({ type: 'png' }));
  await page.close();
  return { png, errors };
}
async function pair(q) {
  const a = await shot(q, LAYERS), b = await shot(q, LAYERS.filter((l) => l !== 'airwater'));
  return { on: a.png, off: b.png, errors: [...a.errors, ...b.errors] };
}
const lum = (p, x, y) => { const i = (y * W + x) * 4; return 0.2126 * p.data[i] + 0.7152 * p.data[i + 1] + 0.0722 * p.data[i + 2]; };
const differing = (a, b) => { let n = 0; for (let i = 0; i < a.data.length; i += 4) if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) n++; return n; };
// the layer's change over a box of the frame, block by block (b px; 32 px is about 14 m at 300 m): the blocks' mean luminance on less
// off. Its spread is the pattern the layer draws (lanes lighter, slicks darker), apart from any even shift (the depth's tone)
function blockChange(on, off, [x0, y0, x1, y1], b = 32) {
  const d = [];
  for (let y = y0; y + b <= y1; y += b) for (let x = x0; x + b <= x1; x += b) {
    let s = 0;
    for (let j = 0; j < b; j++) for (let i = 0; i < b; i++) s += lum(on, x + i, y + j) - lum(off, x + i, y + j);
    d.push(s / (b * b));
  }
  const mu = d.reduce((a, c) => a + c, 0) / d.length;
  return { std: Math.sqrt(d.reduce((a, c) => a + (c - mu) ** 2, 0) / d.length), lighter: d.filter((v) => v > 1).length / d.length, darker: d.filter((v) => v < -1).length / d.length };
}

try {
  // a boat's eye: the follow camera at 13:00 (the Sail golden's pose)
  const sail = await pair('hour=13&start=1200,-1050&heading=251');
  const nSail = differing(sail.on, sail.off);
  check(nSail === 0, `at a boat's eye the layer changes no pixel (${nSail} differ)`);
  check(sail.errors.length === 0, `Sail: no page errors (${sail.errors[0] ?? 'none'})`);

  // 300 m straight down over the west shelf at noon: the deep water left of the drop-off, and the sun's glitter over it
  const down = await pair('birth=fannette&hour=12.5&campos=-1180,300,-8700&camlook=-1180,0,-8699.5&camfov=55');
  const deep = blockChange(down.on, down.off, [0, 400, 576, 720]);
  const glit = blockChange(down.on, down.off, [150, 0, 700, 400]);
  check(deep.std > 1.5, `from 300 m the lanes and slicks vary the deep water (the change's spread ${deep.std.toFixed(2)} levels over 14 m blocks)`);
  const share = (v) => `${(100 * v).toFixed(0)} %`;
  check(glit.std > 5, `the glitter path broken by them (the change's spread ${glit.std.toFixed(1)} levels; ${share(glit.lighter)} of blocks lighter, ${share(glit.darker)} darker)`);
  check(down.errors.length === 0, `300 m: no page errors (${down.errors[0] ?? 'none'})`);

  // the air scene: the lake from 800 m on the west shelf at noon (the glider flying its path)
  const lake = await pair('airscene=lake&birth=fannette&hour=12.5');
  const open = blockChange(lake.on, lake.off, [800, 150, 1280, 450], 24);
  check(open.std > 1, `from 800 m the open water carries the wind's pattern (the change's spread ${open.std.toFixed(2)} levels)`);
  check(lake.errors.length === 0, `800 m: no page errors (${lake.errors[0] ?? 'none'})`);
} catch (e) { check(false, `${e?.stack ?? e}`); }
await browser.close();
console.log(fails ? `${fails} failed` : 'all passed');
process.exit(fails ? 1 : 0);
