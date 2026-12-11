// A storm's crest spray (v2/render/crestSpray.js) on the real v2 page, at Zephyr Cove under the default storm (wind level 3, its
// full outflow), 15:00, from 6 s of the capture clock (the foam map filled):
//   run     the pass is on: one toss and one draw a frame, the grid's slots drawn; none while it is off (the in-page A/B)
//   where   each frame drawn again with the spray off (drawOnce: the same frozen frame): the spray (the pixels it lifts by over
//           6 levels) covers at least 0.05 % of the water, and at least 0.75 of it lies within 24 px of a cap the water draws
//           (lifted over 55 levels in the frame with no spray), never spray over bare water
//   lasts   of the spray in one frame, at least 0.6 is spray again 0.1 s later (the camera's motion taken out tile by tile):
//           puffs that fly for a second or more, never glitter that flashes frame to frame
//   fair    the same start on a fair afternoon: nothing run or drawn
// Run by `npm run test:pages:v2 -- crestSpray`, or node v2/tests/pages/crestSpray.page.mjs --base <url>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
const W = 1280, H = 720, Y0 = 300;
const Q = 'birth=zephyr-cove&stormref=12735,-6125&stormt=150&seed=1&hud=0&birds=0&fireworks=0&headless=1&hour=15';
const STEPS = 720, SHOTS = 3, EVERY = 120, LATER = 12;   // 3 frames 1 s apart, each again 0.1 s on
const SPRAY = 6, CAP = 55, NEAR = 24;
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const lum = (p, i) => 0.2126 * p.data[i] + 0.7152 * p.data[i + 1] + 0.0722 * p.data[i + 2];
// the spray's mask (on over off) and the caps' (bright in the frame with no spray), over the water below Y0
function masks(a, b) {
  const spray = new Uint8Array(W * H), cap = new Uint8Array(W * H);
  for (let y = Y0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, lb = lum(b, i);
    if (lb > CAP) cap[y * W + x] = 1;
    if (lum(a, i) - lb > SPRAY) spray[y * W + x] = 1;
  }
  return { spray, cap };
}
// m grown by r px (a square: one pass along each axis); a line of n cells, its k-th at idx(k)
function growLine(src, dst, n, idx, r) {
  let last = -1e9;
  for (let k = 0; k < n; k++) { if (src[idx(k)]) last = k; if (k - last <= r) dst[idx(k)] = 1; }
  last = 1e9;
  for (let k = n - 1; k >= 0; k--) { if (src[idx(k)]) last = k; if (last - k <= r) dst[idx(k)] = 1; }
}
function grow(m, r) {
  const h = new Uint8Array(W * H), v = new Uint8Array(W * H);
  for (let y = Y0; y < H; y++) growLine(m, h, W, (x) => y * W + x, r);
  for (let x = 0; x < W; x++) growLine(h, v, H - Y0, (k) => (Y0 + k) * W + x, r);
  return v;
}
const count = (m) => { let n = 0; for (let k = Y0 * W; k < W * H; k++) n += m[k]; return n; };
// the share of mask a still in mask b (within 1 px), each eighth of the band (4 × 2 tiles) after its own best shift (±24 px x,
// ±8 px y, step 2: the camera's motion and the waves' rise and fall)
function kept(a, b) {
  const at = (m, x, y) => x >= 0 && y >= 0 && x < W && y < H && m[y * W + x];
  let c = 0, n = 0;
  for (let j = 0; j < 2; j++) for (let i = 0; i < 4; i++) {
    const x0 = i * W / 4, x1 = (i + 1) * W / 4, y0 = Y0 + j * (H - Y0) / 2, y1 = Y0 + (j + 1) * (H - Y0) / 2;
    let best = -1, bs = [0, 0];
    for (let sy = -8; sy <= 8; sy += 2) for (let sx = -24; sx <= 24; sx += 2) {
      let k = 0; for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (a[y * W + x] && at(b, x + sx, y + sy)) k++;
      if (k > best) { best = k; bs = [sx, sy]; }
    }
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (!a[y * W + x]) continue;
      let hit = 0; for (let dy = -1; dy <= 1 && !hit; dy++) for (let dx = -1; dx <= 1 && !hit; dx++) hit = at(b, x + bs[0] + dx, y + bs[1] + dy) ? 1 : 0;
      c += hit; n++;
    }
  }
  return n ? c / n : 1;
}
const CHROME = process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const browser = await chromium.launch({ executablePath: CHROME, headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
try {
  const open = async (q) => {
    const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${BASE}/?${q}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__velia?.renderOnce && window.__velia?.drawOnce, null, { timeout: 240000 });
    // n frames: the spray's tosses and draws over them, its slots drawn after
    const run = (n) => page.evaluate(async (k) => {
      const S = window.__velia.crestSpray; const t0 = S?.stats.tosses ?? 0, d0 = S?.stats.draws ?? 0;
      for (let i = 0; i < k; i++) await window.__velia.renderOnce();
      return { tosses: (S?.stats.tosses ?? 0) - t0, draws: (S?.stats.draws ?? 0) - d0, instances: S?.stats.instances ?? 0 };
    }, n);
    return { page, errors, run };
  };
  {
    const { page, errors, run } = await open(`${Q}&weather=storm`);
    await run(STEPS);
    const st = await page.evaluate(() => { const w = window.__velia.storm.weather; return { on: w.on, front: w.front[3], U: window.__velia.water.sea.speedMs, has: !!window.__velia.crestSpray }; });
    check(st.has && st.on === 1 && st.front > 0.99, `the default storm over her at its full outflow, the spray built (${JSON.stringify(st)})`);
    const r = await run(10);
    check(r.tosses === 10 && r.draws === 10 && r.instances > 0, `one toss and one draw a frame over ${r.instances} slots (${JSON.stringify(r)})`);
    const shot = async () => {
      const a = PNG.sync.read(await page.screenshot({ type: 'png' }));
      await page.evaluate(async () => { window.__velia.crestSpray.on = false; await window.__velia.drawOnce(); });
      const b = PNG.sync.read(await page.screenshot({ type: 'png' }));
      await page.evaluate(() => { window.__velia.crestSpray.on = true; });
      return masks(a, b);
    };
    let share = 0, near = 0, n = 0, keep = 0;
    const band = W * (H - Y0);
    for (let k = 0; k < SHOTS; k++) {
      if (k) await run(EVERY - LATER);
      const m0 = await shot(); await run(LATER); const m1 = await shot();
      const capN = grow(m0.cap, NEAR);
      let s = 0, sn = 0; for (let q = Y0 * W; q < W * H; q++) if (m0.spray[q]) { s++; sn += capN[q]; }
      share += s / band / SHOTS; near += sn; n += s; keep += kept(m0.spray, m1.spray) / SHOTS;
    }
    const off = await page.evaluate(async () => {
      const S = window.__velia.crestSpray; S.on = false; const d0 = S.stats.draws, t0 = S.stats.tosses;
      for (let i = 0; i < 5; i++) await window.__velia.renderOnce();
      const o = { draws: S.stats.draws - d0, tosses: S.stats.tosses - t0 }; S.on = true; return o;
    });
    check(off.draws === 0 && off.tosses === 0, `off (the A/B): nothing run or drawn (${JSON.stringify(off)})`);
    check(share >= 0.0005, `the spray covers ${(100 * share).toFixed(2)} % of the water (at least 0.05 %)`);
    check(n && near / n >= 0.75, `${(near / Math.max(n, 1)).toFixed(3)} of the spray within ${NEAR} px of a drawn cap (at least 0.75)`);
    check(keep >= 0.6, `${keep.toFixed(2)} of the spray still there 0.1 s on (at least 0.6: puffs, never glitter)`);
    check(!errors.length, `the storm: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await page.close();
  }
  {
    const { page, errors, run } = await open(Q);
    await run(240);
    const r = await run(10);
    check(r.tosses === 0 && r.draws === 0 && r.instances === 0, `a fair afternoon: nothing run or drawn (${JSON.stringify(r)})`);
    check(!errors.length, `the fair afternoon: no page errors (${errors.slice(0, 2).join(' | ')})`);
    await page.close();
  }
} finally { await browser.close(); }
if (fails) { console.log(`${fails} FAIL`); process.exit(1); }
console.log('all PASS');
