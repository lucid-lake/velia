// #56 M1, the water's surface (render/water-surface.js): Ultra's foam reaches the wind-4 whitecaps (bright foam pixels), with
// no page errors; the glint's glitter draws no tiles in the broad morning glint by the marina; no white slabs on the water (the
// whitecaps at Sand Harbor, the dusk path Off Fannette); in the afterglow the near wave crests take the rose sky's hue, not the
// day's teal (blue flecks). (The colour check against the water before went with its flag.)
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
// the 4-neighbour pieces of a mask (1 = in) from row y0 down: n pieces, max the largest (px), small those of 2 to 60 px
function pieces(m, y0 = 0) {
  const stack = []; let n = 0, max = 0, small = 0;
  for (let k = y0 * W; k < W * H; k++) {
    if (m[k] !== 1) continue;
    let size = 0; m[k] = 2; stack.push(k);
    while (stack.length) {
      const c = stack.pop(); size++; const x = c % W;
      for (const d of [c - W, c + W, x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1]) if (d >= y0 * W && d < W * H && m[d] === 1) { m[d] = 2; stack.push(d); }
    }
    n++; max = Math.max(max, size); if (size >= 2 && size <= 60) small++;
  }
  return { n, max, small };
}
// the white pieces in the water (rows 46 % to 100 %: under the horizon of these frames): every channel over 200 (sparks, caps)
function whiteBlobs(png) {
  const y0 = Math.floor(0.46 * H), m = new Uint8Array(W * H);
  for (let y = y0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (Math.min(png.data[i], png.data[i + 1], png.data[i + 2]) > 200) m[y * W + x] = 1; }
  return pieces(m, y0);
}
// a frame with the page's own UI hidden; place: [x, z, headingDeg] puts the boat there and the camera 22 m astern, 3.2 m up
async function slabShot(q, place = null) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${BASE}/?${q}&seed=1&music=0&windlines=0&mode=sail&tessie=0&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  await page.evaluate(() => { const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0]; c?.setAttribute('data-film', '1'); });
  await page.addStyleTag({ content: 'body *:not(:has(canvas[data-film])):not(canvas[data-film]){visibility:hidden !important}' });
  await page.evaluate(async (pl) => {
    const V = window.__velia;
    if (pl) V.boat.sim.place({ x: pl[0], z: pl[1], headingDeg: pl[2], speed: 2.5 });
    for (let i = 0; i < 240; i++) await V.drawOnce();
    const aim = () => {
      if (!pl) return;
      const st = V.boat.sim.phys.state, s = Math.sin(st.heading), c = Math.cos(st.heading), cam = V.camera;
      const eye = [st.x - s * 22, 3.2, st.z + c * 22], at = [st.x + s * 30, 0.5, st.z - c * 30];
      const d = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]], l = Math.hypot(...d);
      for (let k = 0; k < 3; k++) cam.eye[k] = eye[k];
      for (let k = 0; k < 3; k++) cam.fwd[k] = d[k] / l;
      cam.fov = 55;
    };
    for (let i = 0; i < 44; i++) { aim(); await V.renderOnce(); }
    aim(); await V.drawOnce();
  }, place);
  const png = PNG.sync.read(await page.screenshot({ type: 'png' }));
  await page.close();
  return { blobs: whiteBlobs(png), errors };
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
  // the sun's facets in a sparse lobe: the 09:00 glint off the marina's shallows, one frozen frame drawn with the facets and
  // without them (bit 32). The old glitter's cells (8 to 16 footprints) drawn at their counts made a patchwork of pale and dim
  // tiles, metres wide; the facets (render/water-surface.js sunSpark) gather the light into round spots a few pixels wide, so
  // what they brighten is small pieces, never a tile (between them the water is darker than the mean: one piece, not counted)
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
    let changed = 0; const mv = new Uint8Array(W * H);
    for (let i = 0; i < W * H * 4; i += 4) { const d = lum(on.data, i) - lum(off.data, i); if (d !== 0) changed++; if (d > 6) mv[i / 4] = 1; }
    return { changed: changed / (W * H), moved: pieces(mv), errors };
  })();
  check(!g.errors.length, `09:00 marina: no page errors (${g.errors.slice(0, 2).join(' | ')})`);
  check(g.changed > 0.002, `09:00 marina: the sun's facets are drawn (${(100 * g.changed).toFixed(2)} % of the pixels change without them)`);
  check(g.moved.max < 200, `09:00 marina: the facets draw no tiles (the largest piece they brighten over 6 levels: ${g.moved.max} px, of ${g.moved.n})`);
  // white slabs on the water: the sun's glint and the whitecaps break into small pieces, never a flat white sheet. The low chase
  // at Sand Harbor, 13:18, 16 kn: the long waves' folds capped by themselves (10 m solid white slabs with holes, 2,100 px);
  // Off Fannette at 18:45 looking up the dusk path, High and Battery: the glint rolled off as a mean (one 55,000 px sheet)
  const low = await slabShot('birth=sand-harbor&hour=13.3&wind=3&weather=clear&quality=0', [14694, -26118, 225]);
  check(!low.errors.length, `13:18 Sand Harbor low chase: no page errors (${low.errors.slice(0, 2).join(' | ')})`);
  check(low.blobs.max < 500, `13:18 Sand Harbor low chase: no white slab on the water (largest white piece ${low.blobs.max} px; ${low.blobs.n} pieces)`);
  for (const [q, name] of [[0, 'High'], [2, 'Battery']]) {
    // The ridge shades this view. Isolate the original highlight test with
    // the terrain caster off, then verify the same view with real occlusion.
    const shot = `birth=fannette&hour=18.75&weather=clear&quality=${q}`;
    const d = await slabShot(shot);
    const open = await slabShot(shot + '&tshadow=0');
    const label = `18:45 Off Fannette ${name}`;
    for (const [mode, frame] of [['shaded', d], ['unobstructed', open]]) {
      check(!frame.errors.length, `${label} ${mode}: no page errors (${frame.errors.slice(0, 2).join(' | ')})`);
      check(frame.blobs.max < 25000, `${label} ${mode}: no flat white sheet (${frame.blobs.max} px)`);
    }
    check(open.blobs.small >= 250, `${label}: unobstructed dusk path sparkles (${open.blobs.small} sparks)`);
    check(d.blobs.small < open.blobs.small * 0.5, `${label}: ridge suppresses glint (${d.blobs.small} vs ${open.blobs.small})`);
  }
  // the afterglow, 20:35, 15 m over the open lake off Ski Run, toward the set sun: the crests' blend (render/water-surface.js SURF.jelly)
  // goes to the sky's hue through the thin water at a low sun; in the day's teal under the rose sky it read as blue flecks over the near
  // water (7.1 % of its pixels cyan-blue: blue over red by 30 levels and green over red; the navy troughs are not)
  const glow = await shot('birth=ski-run&hour=20.58&cloudcov=0.3&quality=high&campos=7257,15,-2095&camlook=7170,8,-2145');
  let cyan = 0, nw = 0;
  for (let y = Math.floor(0.6 * H); y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, [r, gg, b] = [glow.png.data[i], glow.png.data[i + 1], glow.png.data[i + 2]]; nw++; if (b - r > 30 && gg > r) cyan++; }
  check(!glow.errors.length, `20:35 afterglow low over the lake: no page errors (${glow.errors.slice(0, 2).join(' | ')})`);
  check(cyan / nw < 0.02, `20:35 afterglow low over the lake: no blue flecks on the rose water (${(100 * cyan / nw).toFixed(2)} % of the near water cyan-blue, under 2 %)`);
} finally { await browser.close(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log('all PASS');
