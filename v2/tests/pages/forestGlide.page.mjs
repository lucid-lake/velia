// No trees switch on a glide down over the water (render/forest.js, render/terrain.js; forest/lod.js airViewK): in air mode over
// Emerald Bay, looking up the bay at the west wall and the Narrows (the ring take's descent), the eye comes down from 160 m to 15 m over
// the lake, 1.5 % lower each step; between two frames, once the earlier one is moved up by up to SHIFT blocks (the near water and
// shore rise in the view as the eye comes down; the far wall barely moves) and each block takes the neighbour that explains it best,
// no frame has more than 0.3 % of its area change by a pop, and the forest's share of the land (its dark pixels) moves by at most 0.1
// over a quarter of the height. An eye-height reach (main) switched the wall's forest from the aerial
// photo to cards in a few steps under 80 m. Read at 1,280 × 720 on 2 × 2 px blocks, a pop a block whose brightness moves by more
// than POP of 255. A live page, two frames a step.
// Run by `npm run test:pages:v2 -- forestGlide` (LAKESHORE_BASE set), or node v2/tests/pages/forestGlide.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 1280, H = 720, B = 2, POP = 24, MAX_SHARE = 0.003, TOP = 160, BOTTOM = 15, STEP = 0.985, SHIFT = 6;
const DEBUG = argv.includes('--debug');
// the forest's share of the land in a frame: the land is what is not blue (the lake, the sky), the forest its dark pixels (the cards'
// crowns and their shade; the aerial photo's stand from above is lighter). WINDOW steps (a quarter of the height) may move it by MAX_SWING
const WINDOW = 20, MAX_SWING = 0.1;
const darkShare = (buf) => {
  const p = PNG.sync.read(buf); let land = 0, dark = 0;
  for (let i = 0; i < p.data.length; i += 4) {
    const r = p.data[i], g = p.data[i + 1], b = p.data[i + 2];
    if (b > r + 25 && b > g) continue;
    land++; if (0.2126 * r + 0.7152 * g + 0.0722 * b < 60) dark++;
  }
  return land ? dark / land : 0;
};
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
// a frame's brightness on B × B blocks
const blocks = (buf) => {
  const p = PNG.sync.read(buf), bw = W / B, bh = H / B, out = new Float32Array(bw * bh);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; out[Math.floor(y / B) * bw + Math.floor(x / B)] += (0.2126 * p.data[i] + 0.7152 * p.data[i + 1] + 0.0722 * p.data[i + 2]) / (B * B); }
  return out;
};
// the earlier frame moved up by s blocks (the ground and a near shore rise in the view as the eye comes down; the far wall barely)
const shiftUp = (a, s) => { const bw = W / B, bh = H / B, out = new Float32Array(bw * bh); for (let y = 0; y < bh; y++) { const sy = Math.min(bh - 1, y + s); out.set(a.subarray(sy * bw, sy * bw + bw), y * bw); } return out; };
// the take's eye: over Emerald Bay's water 300 m off Fannette's south shore, looking north-north-east up the bay at the west wall and
// the Narrows (the ring take's 16 to 21 s: the descent that switched the wall's forest on in 2 s)
const AT = [-316, -115], LOOK = [0.23, -0.1, 0.97];
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify({ _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '' })); } catch { /* blocked */ } });
  await page.addInitScript(() => Object.defineProperty(Navigator.prototype, 'webdriver', { get: () => false }));
  await page.goto(`${BASE}/?birth=fannette&hour=12&weather=fair&wind=2&wlook=clear&seed=1&attract=0&birds=0&mute=1&stage=off&cinema=0&clouds=0`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.ready, null, { timeout: 240000 });
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state === 'home', null, { timeout: 120000 });
  await page.evaluate(() => document.querySelector('#lk-load .lk-links .lk-go')?.click());
  await page.waitForFunction(() => document.getElementById('lk-load')?.dataset.state !== 'home', null, { timeout: 60000 });
  const ok = await page.evaluate(async ([x, z, L]) => {
    const V = window.__velia;
    const frame = () => new Promise((r) => requestAnimationFrame(() => r()));
    window.__frame = frame;
    await V.gliderLoad(); for (let k = 0; k < 600; k++) { const r = await V.activities.enter('glider', { entry: 'swap' }); if (r?.ok) break; await frame(); }
    const G = V.played.get('glider');
    for (let i = 0; i < 2000 && !G.stats().active; i++) await frame();
    const cam0 = G.camera.bind(G);
    window.__agl = 160;
    G.camera = (dt, c, orbit) => { const out = cam0(dt, c, orbit); const y = window.__agl; G.place({ x, y: y + 400, z, heading: 0 });
      return { ...out, pos: [x, y, z], target: [x + 100 * L[0], y + 100 * L[1], z + 100 * L[2]], up: [0, 1, 0], fov: 55, near: 0.5 }; };
    for (let i = 0; i < 240 && !V.forest?.stats.ready; i++) await frame();
    for (let i = 0; i < 90; i++) await frame();
    return { as: V.played.as, ready: !!V.forest?.stats.ready, ground: V.terrain.field.height(x, z) };
  }, [...AT, LOOK]);
  await page.addStyleTag({ content: '* { visibility: hidden !important } canvas { visibility: visible !important }' });   // the frame alone
  check(ok.as === 'glider' && ok.ready && ok.ground < 0, `air mode over the bay's water: ${ok.as}, the forest ${ok.ready ? 'in' : 'not in'}, ground ${ok.ground?.toFixed(1)} m`);
  let prev = null, worst = { share: 0, agl: 0 }, frames = 0, moved = 0; const series = [];
  for (let agl = TOP; agl >= BOTTOM; agl *= STEP) {
    await page.evaluate(async (a) => { window.__agl = a; await window.__frame(); await window.__frame(); }, agl);
    const shot = await page.screenshot({ type: 'png' }), cur = blocks(shot);
    series.push({ agl, d: darkShare(shot) });
    if (SHOTS && frames % 20 === 0) (await import('node:fs')).writeFileSync(`${SHOTS}-${frames}.png`, shot);
    if (prev) {
      const preds = Array.from({ length: SHIFT + 1 }, (_, s) => shiftUp(prev, s)), bw = W / B, bh = H / B;
      let pops = 0;
      for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
        let best = Infinity; const c = cur[y * bw + x];
        for (const pr of preds) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
          const yy = Math.min(bh - 1, Math.max(0, y + j)), xx = Math.min(bw - 1, Math.max(0, x + i));
          best = Math.min(best, Math.abs(c - pr[yy * bw + xx]));
        }
        if (best > POP) pops++;
      }
      const share = pops / cur.length;
      if (share > worst.share) worst = { share, agl };
      if (DEBUG && share > 0.001) console.log(`  ${agl.toFixed(1)} m: ${(100 * share).toFixed(2)} %`);
      let raw = 0; for (let i = 0; i < cur.length; i++) raw += Math.abs(cur[i] - prev[i]); if (raw / cur.length > 0.2) moved++;
    }
    prev = cur; frames++;
  }
  console.log(`${frames} frames from ${TOP} to ${BOTTOM} m: the worst ${(100 * worst.share).toFixed(2)} % of the frame popped, at ${worst.agl.toFixed(0)} m`);
  let swing = { d: 0, agl: 0 };
  for (let i = 0; i + WINDOW < series.length; i++) { const d = Math.abs(series[i + WINDOW].d - series[i].d); if (d > swing.d) swing = { d, agl: series[i].agl }; }
  if (DEBUG) console.log(series.filter((_, i) => i % 10 === 0).map((x) => `${x.agl.toFixed(0)} m ${x.d.toFixed(3)}`).join(', '));
  check(swing.d <= MAX_SWING, `the wall's forest does not switch as the eye comes down: its share of the land moved by at most ${swing.d.toFixed(3)} over ${WINDOW} steps (from ${swing.agl.toFixed(0)} m; under ${MAX_SWING})`);
  check(moved > 0.5 * (frames - 1), `the view moves (${moved} of ${frames - 1} steps)`);
  check(worst.share <= MAX_SHARE, `no trees switched on the glide down: at most ${(100 * worst.share).toFixed(2)} % of the frame changed at once (under ${100 * MAX_SHARE} %)`);
  check(errors.length === 0, `no page errors (${errors[0] ?? 'none'})`);
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
