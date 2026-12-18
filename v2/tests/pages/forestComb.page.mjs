// No comb of shadows at golden hour (render/canopyMap.js cmapShadow): in air mode over the forest scene's slope (living/airScene.js
// forest) at 19:00, 300 m and 800 m up, looking 32 deg down and away from the low sun (the scene's heading: the shadows run up the
// screen), the floor's light is not a set of strips along the sun. Under a sun this low every tree's shadow is as long (the map's cap),
// and the lit gaps between their rows ran hundreds of metres along the sun across the whole slope: brush strokes, not a forest.
// Read with the cards off (the floor and its shade alone: the cards' own crowns are not what combs), on 2 × 2 px blocks, high-passed
// (a block less its 33 × 33 block mean: the slope's own shading and the stands' edges out): the brightness's change across the sun
// (along the screen's rows) over its change along the sun (down the columns), each a mean square of a 2-block step. A comb is many
// times brighter across than along; a floor with no strips is under COMB_MAX (the slope seen at 32 deg shortens the along-sun steps,
// so an even floor reads under 1).
// Run by `npm run test:pages:v2 -- forestComb` (LAKESHORE_BASE set), or node v2/tests/pages/forestComb.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { SEEN } from './lib/harness.mjs';
import { AIR_SCENES } from '../../living/airScene.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 1280, H = 720, B = 2, HP = 16, STEP = 2, COMB_MAX = 1.3, HOUR = 19, PITCH = 32;
const S = AIR_SCENES.forest;
// the high-passed brightness's mean square steps across (along x) and along (along y) the sun, over the ground's rows
function comb(buf) {
  const p = PNG.sync.read(buf), bw = W / B, bh = H / B, L = new Float32Array(bw * bh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4;
    L[Math.floor(y / B) * bw + Math.floor(x / B)] += (0.2126 * p.data[i] + 0.7152 * p.data[i + 1] + 0.0722 * p.data[i + 2]) / (B * B);
  }
  // the block mean over (2 HP + 1)², by a summed-area table
  const I = new Float64Array((bw + 1) * (bh + 1));
  const at = (x, y) => y * (bw + 1) + x;
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) I[at(x + 1, y + 1)] = L[y * bw + x] + I[at(x + 1, y)] + I[at(x, y + 1)] - I[at(x, y)];
  const box = (x, y) => { const x0 = Math.max(0, x - HP), x1 = Math.min(bw, x + HP + 1), y0 = Math.max(0, y - HP), y1 = Math.min(bh, y + HP + 1);
    return (I[at(x1, y1)] - I[at(x1, y0)] - I[at(x0, y1)] + I[at(x0, y0)]) / ((x1 - x0) * (y1 - y0)); };
  const hp = new Float32Array(bw * bh);
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) hp[y * bw + x] = L[y * bw + x] - box(x, y);
  let ex = 0, ey = 0, n = 0;
  const y0 = Math.round(0.4 * bh), y1 = Math.round(0.95 * bh) - STEP, x0 = Math.round(0.1 * bw), x1 = Math.round(0.9 * bw) - STEP;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    const v = hp[y * bw + x]; ex += (hp[y * bw + x + STEP] - v) ** 2; ey += (hp[(y + STEP) * bw + x] - v) ** 2; n++;
  }
  return { across: ex / n, along: ey / n };
}
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  // the first-visit cards seen and Free flight picked: the glider flies free air here at the page's hour (a course reloads the page to
  // its start, at its own hour)
  const seen = SEEN;
  await page.addInitScript((v) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(v)); } catch { /* blocked */ } }, seen);
  await page.goto(`${BASE}/?birth=${S.birth}&hour=${HOUR}&weather=fair&wind=2&wlook=clear&seed=1&birds=0&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  // into air mode (the glider flying), then its camera pinned over the scene's ground
  const ok = await page.evaluate(async ([x, z, hd]) => {
    const V = window.__velia;
    for (let i = 0; i < 20; i++) await V.renderOnce();
    await V.gliderLoad(); for (let k = 0; k < 600; k++) { const r = await V.activities.enter('glider', { entry: 'swap' }); if (r?.ok) break; await V.renderOnce(); }
    const G = V.played.get('glider');
    for (let i = 0; i < 2000 && !G.stats().active; i++) await V.renderOnce();
    const g = Math.max(0, V.terrain.field.height(x, z)), cam0 = G.camera.bind(G);
    const h = hd * Math.PI / 180, f = [Math.sin(h), 0, -Math.cos(h)];
    window.__shot = { agl: 300, pitch: 32 };
    G.camera = (dt, c, orbit) => { const out = cam0(dt, c, orbit); const y = g + window.__shot.agl, pt = window.__shot.pitch * Math.PI / 180;
      G.place({ x, y: y + 6, z, heading: h });
      const target = [x + f[0] * Math.cos(pt) * 100, y - Math.sin(pt) * 100, z + f[2] * Math.cos(pt) * 100];
      return { ...out, pos: [x, y, z], target, up: [0, 1, 0], fov: 55, near: 0.5 }; };
    V.setForestDraw(false);
    for (let i = 0; i < 120; i++) await V.renderOnce();
    return { as: V.played.as, map: V.forest?.canopyMap?.U[4] === 1, sun: V._stats?.().sunElevationDeg ?? null };
  }, [S.at[0], S.at[1], S.headingDeg]);
  check(ok.as === 'glider' && ok.map, `air mode with its canopy map: ${ok.as}, map ${ok.map ? 'on' : 'off'}, the sun ${ok.sun} deg up`);
  await page.addStyleTag({ content: '* { visibility: hidden !important } canvas { visibility: visible !important }' });   // the frame alone
  for (const agl of [300, 800]) {
    await page.evaluate(async ([a, p]) => { window.__shot = { agl: a, pitch: p }; for (let i = 0; i < 90; i++) await window.__velia.renderOnce(); }, [agl, PITCH]);
    const shot = await page.screenshot({ type: 'png' });
    if (SHOTS) (await import('node:fs')).writeFileSync(`${SHOTS}-${agl}.png`, shot);
    const c = comb(shot), r = c.across / Math.max(c.along, 1e-6);
    check(c.along > 0.5 && r < COMB_MAX, `${agl} m up, ${PITCH} deg down at ${HOUR}:00: the floor's light ${r.toFixed(2)} × as strong across the sun `
      + `as along it (under ${COMB_MAX}; across ${c.across.toFixed(1)}, along ${c.along.toFixed(1)})`);
  }
  check(errors.length === 0, `no page errors (${errors[0] ?? 'none'})`);
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
