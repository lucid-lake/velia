// No pop on a slow descent (render/forest.js, render/canopyMap.js, render/airFloor.js): in air mode, straight down over the forest
// scene's slope (living/airScene.js forest) from 800 m to 20 m over the stand's crowns, 1.5 % lower each step, nothing appears or goes at
// once: between two frames, once the earlier one is zoomed about the point under the eye as the descent moves things (the ground by
// the heights' ratio, the crowns nearer the eye by more: up to ZOOMS steps of it, each block taking the zoom and the neighbour that
// explain it best), no frame has more than 0.3 % of its area change by a pop. Read at 1,280 × 720 on 2 × 2 px blocks (a block's mean, so the
// sub-pixel shimmer of a moving view is not a pop), a pop being a block whose brightness moves by more than POP of 255; the cards,
// the near meshes, the canopy map's rebuilds (its texel grows with the height), the fill and the far blanket all hand over in it.
// A live page (a capture's hand-overs snap, a player's dissolve): the descent at the frames' own pace, two frames a step.
// Run by `npm run test:pages:v2 -- forestDescent` (LAKESHORE_BASE set), or node v2/tests/pages/forestDescent.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { AIR_SCENES } from '../../living/airScene.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 1280, H = 720, B = 2, POP = 24, MAX_SHARE = 0.003, TOP = 800, BOTTOM = 20, STEP = 0.985, ZOOMS = 4;
const DEBUG = argv.includes('--debug');
const S = AIR_SCENES.forest, SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
// a frame's brightness on B × B blocks
const blocks = (buf) => {
  const p = PNG.sync.read(buf), bw = W / B, bh = H / B, out = new Float32Array(bw * bh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; out[Math.floor(y / B) * bw + Math.floor(x / B)] += (0.2126 * p.data[i] + 0.7152 * p.data[i + 1] + 0.0722 * p.data[i + 2]) / (B * B); }
  return out;
};
// the earlier frame zoomed about the screen's middle by k (> 1: nearer), bilinear on the blocks
function zoom(a, k) {
  const bw = W / B, bh = H / B, out = new Float32Array(bw * bh), cx = bw / 2, cy = bh / 2;
  for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
    const sx = cx + (x + 0.5 - cx) / k - 0.5, sy = cy + (y + 0.5 - cy) / k - 0.5, i = Math.floor(sx), j = Math.floor(sy), u = sx - i, v = sy - j;
    const g = (a_, b_) => a[Math.min(bh - 1, Math.max(0, b_)) * bw + Math.min(bw - 1, Math.max(0, a_))];
    out[y * bw + x] = (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v;
  }
  return out;
}
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '' })); } catch { /* blocked */ } });
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  // Keep the terrain visible. At Fair the top of this route crosses a drifting cloud between 800 m and 788 m.
  // airNearClouds and airCloudInside exercise the cloud layers independently.
  await page.goto(`${BASE}/?birth=${S.birth}&hour=12&weather=clear&wind=2&wlook=clear&seed=1&attract=0&birds=0&mute=1&stage=off&cinema=0`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  // into air mode (the glider flying), then its camera pinned straight down over the scene's ground at the asked height
  // the menu card's go, as a player's click (the air budget's harness does the same), then the glider
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.evaluate(() => document.querySelector('#lk-load .lk-links .lk-go')?.click());
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state !== 'home', null, { timeout: 60000 });
  const ok = await page.evaluate(async ([x, z]) => {
    const V = window.__velia;
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    window.__frame = frame;
    await V.gliderLoad(); for (let k = 0; k < 600; k++) { const r = await V.activities.enter('glider', { entry: 'swap' }); if (r?.ok) break; await frame(); }
    const G = V.played.get('glider');
    for (let i = 0; i < 2000 && !G.stats().active; i++) await frame();
    // the heights are over the stand's top (its tallest crown within 40 m: what a wing that low would touch)
    let g = Math.max(0, V.terrain.field.height(x, z));
    for (let j = -40; j <= 40; j += 4) for (let i = -40; i <= 40; i += 4) g = Math.max(g, G.surface(x + i, z + j));
    const cam0 = G.camera.bind(G);
    window.__agl = 800;
    G.camera = (dt, c, orbit) => { const out = cam0(dt, c, orbit); const y = g + window.__agl; G.place({ x, y: y + 400, z, heading: 0 });
      return { ...out, pos: [x, y, z], target: [x, y - 100, z], up: [0, 0, -1], fov: 55, near: 0.5 }; };
    for (let i = 0; i < 240 && !(V.forest?.stats.ready && V.forest.canopyMap?.U[4]); i++) await frame();
    for (let i = 0; i < 60; i++) await frame();
    return { as: V.played.as, map: V.forest?.canopyMap?.U[4] === 1, fills: V.forest?.stats.fills ?? 0 };
  }, S.at);
  await page.addStyleTag({ content: '* { visibility: hidden !important } canvas { visibility: visible !important }' });   // the frame alone
  check(ok.as === 'glider' && ok.map && ok.fills > 0, `air mode, its layers in: ${ok.as}, the canopy map ${ok.map ? 'on' : 'off'}, ${ok.fills} fills`);
  let prev = null, prevAgl = TOP, worst = { share: 0, agl: 0 }, frames = 0, flat = 0, moved = 0;
  for (let agl = TOP; agl >= BOTTOM; agl *= STEP) {
    await page.evaluate(async (a) => { window.__agl = a; await window.__frame(); await window.__frame(); }, agl);
    const shot = await page.screenshot({ type: 'png' }), cur = blocks(shot);
    if (SHOTS && frames % 40 === 0) (await import('node:fs')).writeFileSync(`${SHOTS}-${frames}.png`, shot);
    // a real frame of the ground (not a veil or a blank): its blocks' spread
    let m = 0, m2 = 0; for (const v of cur) { m += v; m2 += v * v; } m /= cur.length; if (Math.sqrt(Math.max(0, m2 / cur.length - m * m)) < 8) flat++;
    if (prev) {
      const preds = Array.from({ length: ZOOMS + 1 }, (_, n) => zoom(prev, (prevAgl / agl) ** n)), bw = W / B, bh = H / B;
      let pops = 0;
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
        let best = Infinity, c = cur[y * bw + x];
        for (const pr of preds) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const yy = Math.min(bh - 1, Math.max(0, y + j)), xx = Math.min(bw - 1, Math.max(0, x + i));
          best = Math.min(best, Math.abs(c - pr[yy * bw + xx]));
        }
        if (best > POP) pops++;
      }
      const share = pops / cur.length;
      if (share > worst.share) worst = { share, agl };
      if (DEBUG && share > 0.002) console.log(`  ${agl.toFixed(1)} m: ${(100 * share).toFixed(2)} %`);
      let raw = 0; for (let i = 0; i < cur.length; i++) raw += Math.abs(cur[i] - prev[i]); if (raw / cur.length > 1) moved++;
    }
    prev = cur; prevAgl = agl; frames++;
  }
  console.log(`${frames} frames from ${TOP} to ${BOTTOM} m: the worst ${(100 * worst.share).toFixed(2)} % of the frame popped, at ${worst.agl.toFixed(0)} m`);
  check(flat === 0 && moved > 0.9 * (frames - 1), `every frame shows the ground (${flat} blank) and the view moves (${moved} of ${frames - 1} steps)`);
  check(worst.share <= MAX_SHARE, `no pop on the descent: at most ${(100 * worst.share).toFixed(2)} % of the frame changed at once (under ${100 * MAX_SHARE} %)`);
  check(errors.length === 0, `no page errors (${errors[0] ?? 'none'})`);
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
