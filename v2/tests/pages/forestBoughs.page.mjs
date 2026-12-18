// The forest from above reads as a forest (render/forest.js ABOVE, TOP_CROWN_WGSL; scatter.js AIR_FILL; render/terrain.js the stand's floor):
// over the dense pines above South Lake Tahoe (living/airScene.js forest) in air mode,
//   100 m straight down at noon: a crown carries its needle tufts, lit on their tops and dark between, not a smooth blur: the mean step
//     of the brightness between neighbouring pixels inside the crowns (the trees' own dark green pixels: where the frame differs from
//     the same frame without the forest) is over BOUGH_MIN (the photo under them 1.6: the whole frame's dark greens are the photo's);
//     and each crown has a sun side and a shade side: the trees' own pixels (where the frame differs from the same frame drawn without
//     the forest, ?layers) spread in brightness (a standard deviation) over SPREAD_OVER of that frame's dark greens (the aerial photo as
//     the game draws it: its soft crowns; flat crowns or pale ghosts over them would not add their lit and shaded sides);
//     and the floor between them is duff in shade, not a pale tan: the pale share of that frame is under PALE_NEAR;
//   30 m straight down at noon: no near meshes (seen from above a mesh's crown is its boughs' star; the cards' crowns are rounded);
//   300 m straight down at noon: the forest is the terrain's canopy surface, not cards (from that high the cards draw only near the eye,
//     forest/lod.js AIR_CARDS): under CARDS_300 cards drawn (main drew about 3,500 rounded crowns there, a field of broccoli), while 100 m
//     straight down the cards stand round the eye (over CARDS_100);
//   300 m straight down at noon: the stand reads closed, as the orthomosaic of Emerald Point does (0.94 of it canopy):
//     the canopy (green over red: the crowns and the understory between them) is over CLOSED_MIN of the frame;
//     and it is as bright as the aerial photo was flown: over the frame's middle (LIT_R pixels round its centre) the canopy's mean
//     brightness is within LIT_MATCH of the photo's own there (the drape's tiles at the frame's scale and heading, with the slope's
//     shading the build took out of them put back at the photo's sun: the manifest's sun and strength, the slope from the height
//     field). The game's noon sun stands where the photo's did, so the two frames are one view (a draped slope turned from the sun
//     read 0.68 of its photo; level ground 0.83);
//     and the crowns stand as a forest's do, never in a lattice of dots or a weave: the brightness's radial power spectrum has no ring
//     at one spacing over its neighbours (the bump, a frequency's power over the geometric mean of its power at RING × below and above
//     it, the mean of four 256-pixel patches) under LATTICE_MAX. RING is narrow: a lattice's ring is one spacing wide, while a photo
//     magnified past its texel loses its power above that texel all at once, and a wide ratio (1.6) read that edge as a ring (3.8 on
//     the raw 1.25 m photo of this slope). At 1.25 the raw photo here reads 1.8, the west shore's 0.6 m photo 1.6, the orthomosaic of
//     Emerald Point 1.6; the ground detail's tile repeating over this slope read 3.7;
//   300 m straight down at noon with no aerial photo (the drape dropped: the look before a tile lands, and a device's without one):
//     the canopy surface is a calm tone, no crown drawn on it: inside the canopy (green over red) the brightness's mean step from a
//     pixel to the mean of the 31 px (13 m) round it is under CALM_MAX levels;
//   800 m straight down at noon: the stand closes (the fill reaches that far, the crowns widen, the floor between them is the stand's
//     shade): the pale bare floor is under PALE_MAX of the frame, where it was a third;
//     and the forest adds no lime or yellow patches to the aerial photo's own: the lime share of the frame is under the same frame's
//     without the forest plus LIME_MAX (the photo's sunlit tops are its own: 8.6 % here as the game draws it);
//   100 m, 32 deg down, at 19:00: the stand sits in the aerial photo's own value under the low sun, never pale over it nor near black:
//     the green pixels' mean brightness is GOLD of the same frame's without the forest (the pines read 1.17 of it with their light
//     lifted 5.4 x: pale sage crowns over the photo's dark stand);
//     and no pale pole: the bright grey pixels (a bleached snag, a sunlit bare stem) are under STEMS_MAX of the frame.
// Run by `npm run test:pages:v2 -- forestBoughs` (LAKESHORE_BASE set), or node v2/tests/pages/forestBoughs.page.mjs --base http://127.0.0.1:<port>
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import { SEEN } from './lib/harness.mjs';
import { AIR_SCENES } from '../../living/airScene.js';
import { DRAPE } from '../../terrain/photo.js';

const argv = process.argv.slice(2);
const BASE = argv.includes('--base') ? argv[argv.indexOf('--base') + 1] : process.env.LAKESHORE_BASE;
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
if (!BASE) { console.error('no server: run `npm run test:pages:v2`, or pass --base'); process.exit(2); }
let fails = 0;
const check = (ok, what) => { console.log(`${ok ? 'PASS' : 'FAIL'}  ${what}`); if (!ok) fails++; };
const W = 1280, H = 720, LATTICE_MAX = 2.3, RING = 1.25, CALM_MAX = 2.0, CARDS_300 = 50, CARDS_100 = 200, CLOSED_MIN = 0.85, LIT_MATCH = [0.85, 1.1], LIT_R = 250, BOUGH_MIN = 3.1, PALE_MAX = 0.2, GOLD = [0.75, 1.05], STEMS_MAX = 0.0005, LIME_MAX = 0.005, SPREAD_OVER = 1.1, PALE_NEAR = 0.06;
const S = AIR_SCENES.forest;
const luma = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
// the crowns' detail: the mean step of the brightness between horizontal neighbours, over the pixels of the crowns (dark and green)
function boughs(p, only = null) {
  let sum = 0, n = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W - 1; x++) {
    const i = (y * W + x) * 4, j = i + 4;
    if (only && !(only[i >> 2] && only[j >> 2])) continue;
    if (luma(p.data, i) > 90 || luma(p.data, j) > 90 || p.data[i + 1] < p.data[i]) continue;
    sum += Math.abs(luma(p.data, i) - luma(p.data, j)); n++;
  }
  return { step: sum / Math.max(n, 1), n };
}
// the bare floor: a pale, warm pixel (the tan of decomposed granite and dry duff in the sun), as a share of the frame
function pale(p) {
  let n = 0;
  for (let y = 0; y < H; y += 2) for (let x = 0; x < W; x += 2) { const i = (y * W + x) * 4; if (luma(p.data, i) > 70 && p.data[i] > p.data[i + 1]) n++; }
  return n / (H * W / 4);
}
// a lime or yellow-green pixel (red near green, little blue): cabbage, not conifer, as a share of the frame
function lime(p) {
  let n = 0;
  for (let i = 0; i < p.data.length; i += 4) { const r = p.data[i], g = p.data[i + 1], b = p.data[i + 2]; if (g > r && r > 0.8 * g && g > 70 && b < 0.6 * g) n++; }
  return n / (H * W);
}
// a pale stem or snag: a bright pixel with little colour (a bleached pole among the dark crowns), as a share of the frame
function paleStems(p) {
  let n = 0;
  for (let i = 0; i < p.data.length; i += 4) { const r = p.data[i], g = p.data[i + 1], b = p.data[i + 2]; if (luma(p.data, i) > 140 && Math.max(r, g, b) - Math.min(r, g, b) < 70) n++; }
  return n / (H * W);
}
// the trees' own pixels: where the frame differs from the same frame without the forest by 24 levels or more (a flag a pixel)
function treeMask(a, b) {
  const m = new Uint8Array(W * H);
  for (let i = 0; i < a.data.length; i += 4) m[i >> 2] = Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) >= 24 ? 1 : 0;
  return m;
}
// the trees' own pixels' spread: where the frame differs from the same frame without the forest, the standard deviation of their brightness
function treeSpread(a, b) {
  let n = 0, s = 0, s2 = 0;
  for (let i = 0; i < a.data.length; i += 4) {
    if (Math.abs(a.data[i] - b.data[i]) + Math.abs(a.data[i + 1] - b.data[i + 1]) + Math.abs(a.data[i + 2] - b.data[i + 2]) < 24) continue;
    const L = luma(a.data, i); n++; s += L; s2 += L * L;
  }
  return Math.sqrt(s2 / Math.max(n, 1) - (s / Math.max(n, 1)) ** 2);
}
// the crowns' (dark green pixels') spread: the standard deviation of their brightness (a lit side and a shaded one)
function spread(p) {
  let n = 0, s = 0, s2 = 0;
  for (let i = 0; i < p.data.length; i += 4) { const L = luma(p.data, i); if (p.data[i + 1] > p.data[i] && p.data[i + 1] >= 0.9 * p.data[i + 2] && L < 110) { n++; s += L; s2 += L * L; } }
  return Math.sqrt(s2 / n - (s / n) ** 2);
}
// the canopy (a pixel green over red) as a share of the frame (or of its middle: within r pixels of the centre), and its mean brightness
function canopy(p, r = Infinity) {
  let n = 0, s = 0, all = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (Math.hypot(x - W / 2, y - H / 2) > r) continue;
    const i = (y * W + x) * 4; all++;
    if (p.data[i + 1] >= p.data[i]) { n++; s += luma(p.data, i); }
  }
  return { share: n / all, mean: s / Math.max(n, 1) };
}
// the lattice's bump (above): a radix-2 FFT of each Hann-windowed patch's brightness, its radial power, the largest bump over the
// crowns' frequencies (spacings of 3 × RING to 40 pixels), averaged over four patches of the frame
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) {
      const u = i + k, v = u + len / 2, tr = re[v] * cr - im[v] * ci, ti = re[v] * ci + im[v] * cr;
      re[v] = re[u] - tr; im[v] = im[u] - ti; re[u] += tr; im[u] += ti; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } }
  }
}
function lattice(p) {
  const N = 256, hann = Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)));
  let sum = 0;
  for (const [x0, y0] of [[160, 80], [864, 80], [160, 384], [864, 384]]) {
    const re = Array.from({ length: N }, () => new Float64Array(N)), im = Array.from({ length: N }, () => new Float64Array(N));
    let mean = 0;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const v = luma(p.data, ((y0 + y) * W + x0 + x) * 4); re[y][x] = v; mean += v; }
    mean /= N * N;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) re[y][x] = (re[y][x] - mean) * hann[x] * hann[y];
    for (let y = 0; y < N; y++) fft(re[y], im[y]);
    const cr = new Float64Array(N), ci = new Float64Array(N);
    for (let x = 0; x < N; x++) { for (let y = 0; y < N; y++) { cr[y] = re[y][x]; ci[y] = im[y][x]; } fft(cr, ci); for (let y = 0; y < N; y++) { re[y][x] = cr[y]; im[y][x] = ci[y]; } }
    const pw = new Float64Array(N), cnt = new Float64Array(N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const fy = y < N / 2 ? y : y - N, fx = x < N / 2 ? x : x - N, r = Math.round(Math.hypot(fx, fy));
      if (r < N / 2) { pw[r] += re[y][x] ** 2 + im[y][x] ** 2; cnt[r]++; }
    }
    for (let r = 0; r < N / 2; r++) pw[r] /= Math.max(cnt[r], 1);
    let best = 0;
    for (let k = Math.ceil(N / 40); k <= Math.floor(N / 3 / RING); k++) best = Math.max(best, pw[k] / Math.sqrt(pw[Math.floor(k / RING)] * pw[Math.floor(k * RING)]));
    sum += best;
  }
  return sum / 4;
}
// the canopy's structure at a crown's scale: the mean step of a canopy pixel's brightness from the mean of the K × K px round it (a
// summed-area table), over the frame's inner pixels
function crownScale(p, K = 31) {
  const sat = new Float64Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) { let row = 0; for (let x = 0; x < W; x++) { row += luma(p.data, (y * W + x) * 4); sat[(y + 1) * (W + 1) + x + 1] = sat[y * (W + 1) + x + 1] + row; } }
  const h = K >> 1; let sum = 0, n = 0;
  for (let y = h; y < H - h; y++) for (let x = h; x < W - h; x++) {
    const i = (y * W + x) * 4; if (p.data[i + 1] < p.data[i]) continue;
    const box = sat[(y + h + 1) * (W + 1) + x + h + 1] - sat[(y - h) * (W + 1) + x + h + 1] - sat[(y + h + 1) * (W + 1) + x - h] + sat[(y - h) * (W + 1) + x - h];
    sum += Math.abs(luma(p.data, i) - box / (K * K)); n++;
  }
  return { step: sum / Math.max(n, 1), share: n / ((W - 2 * h) * (H - 2 * h)) };
}
const greens = (p) => { let s = 0, n = 0; for (let i = 0; i < p.data.length; i += 4) if (p.data[i + 1] > p.data[i] && p.data[i + 1] >= p.data[i + 2]) { s += luma(p.data, i); n++; } return s / Math.max(n, 1); };
const browser = await chromium.launch({ executablePath: process.env.LAKESHORE_CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run'] });
const meshes = {}, cards = {}, photos = {};   // the near meshes and the cards drawn in each view, and its aerial photo, by its name
// the aerial photo of a straight-down view's ground: the drape's tiles (the finest tier that holds the frame whole) drawn as the frame is,
// agl m up with the scene's heading up; flown: the slope's shading at the photo's sun, which the build took out of the tiles, as a
// factor on their brightness (tools/ground/build_drape.py: the manifest's sun and strength; the slope from the height field)
async function photoOf(page, agl) {
  const o = await page.evaluate(async ([x, z, hd, agl, W, H, dir, manifest]) => {
    const url = (f) => new URL(f, document.baseURI).href, man = await fetch(url(manifest)).then((r) => r.json());
    const s = 2 * agl * Math.tan(27.5 * Math.PI / 180) / H, R = Math.hypot(W, H) / 2 * s, T = man.tile;
    const span = (l) => [Math.floor((x - R - man.x0) / l.texel / T), Math.floor((x + R - man.x0) / l.texel / T), Math.floor((z - R - man.z0) / l.texel / T), Math.floor((z + R - man.z0) / l.texel / T)];
    const whole = (l) => { const [a, b, c, d] = span(l); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) if (l.files[`${i}-${j}`] == null) return false; return true; };
    const L = { ...man.tiers.find(whole), x0: man.x0, z0: man.z0 }, t = L.texel, [i0, i1, j0, j1] = span(L);
    const src = new OffscreenCanvas((i1 - i0 + 1) * T, (j1 - j0 + 1) * T), sc = src.getContext('2d');
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) sc.drawImage(await createImageBitmap(await fetch(url(`${dir}${L.name}/${i}-${j}.webp`)).then((r) => r.blob())), (i - i0) * T, (j - j0) * T);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d'), h = hd * Math.PI / 180, up = [Math.sin(h), -Math.cos(h)], rt = [Math.cos(h), Math.sin(h)], X0 = L.x0 + i0 * T * t - x, Z0 = L.z0 + j0 * T * t - z;
    c.setTransform(t * rt[0] / s, -t * up[0] / s, t * rt[1] / s, -t * up[1] / s, W / 2 + (X0 * rt[0] + Z0 * rt[1]) / s, H / 2 - (X0 * up[0] + Z0 * up[1]) / s);
    c.drawImage(src, 0, 0);
    const fh = (a, b) => window.__velia.terrain.field.height(a, b), d = 60;
    return { png: cv.toDataURL('image/png').split(',')[1], gx: (fh(x + d, z) - fh(x - d, z)) / (2 * d), gz: (fh(x, z + d) - fh(x, z - d)) / (2 * d), sun: man.sun, strength: man.strength };
  }, [S.at[0], S.at[1], S.headingDeg, agl, W, H, DRAPE.dir, DRAPE.manifest]);
  const a = o.sun.az * Math.PI / 180, e = o.sun.el * Math.PI / 180, sun = [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
  const lam = Math.max((-o.gx * sun[0] + sun[1] - o.gz * sun[2]) / Math.hypot(o.gx, 1, o.gz), 0.05) / sun[1];
  return { ...PNG.sync.read(Buffer.from(o.png, 'base64')), flown: 1 / Math.min(1.6, Math.max(0.6, 1 / (1 + o.strength * (lam - 1)))) };
}
// the scene in air mode at the hour, then the camera pinned: agl m over the scene, pitch deg down (90: straight down), a frame each
async function views(hour, list, { drape = true, layers = '' } = {}) {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  // the first-visit cards seen and Free flight picked: the glider flies free air here at the page's hour (a course reloads the page to
  // its start, at its own hour)
  const seen = SEEN;
  await page.addInitScript((v) => { try { localStorage.setItem('lakeshore.settings.v1', JSON.stringify(v)); } catch { /* blocked */ } }, seen);
  await page.goto(`${BASE}/?birth=${S.birth}&hour=${hour}&weather=fair&wind=2&wlook=clear&seed=1&birds=0${layers ? `&layers=${layers}` : ''}&headless=1`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 240000 });
  await page.evaluate(async ([x, z, hd, keep]) => {
    const V = window.__velia;
    for (let i = 0; i < 20; i++) await V.renderOnce();
    await V.gliderLoad(); for (let k = 0; k < 600; k++) { const r = await V.activities.enter('glider', { entry: 'swap' }); if (r?.ok) break; await V.renderOnce(); }
    const G = V.played.get('glider');
    for (let i = 0; i < 2000 && !G.stats().active; i++) await V.renderOnce();
    const g = Math.max(0, V.terrain.field.height(x, z)), cam0 = G.camera.bind(G), h = hd * Math.PI / 180, f = [Math.sin(h), 0, -Math.cos(h)];
    window.__shot = { agl: 100, pitch: 90 };
    G.camera = (dt, c, orbit) => { const out = cam0(dt, c, orbit); const y = g + window.__shot.agl, pt = window.__shot.pitch * Math.PI / 180;
      G.place({ x, y: y + 6, z, heading: h });
      const target = [x + f[0] * Math.cos(pt) * 100, y - Math.sin(pt) * 100, z + f[2] * Math.cos(pt) * 100];
      return { ...out, pos: [x, y, z], target, up: pt > 1.5 ? f : [0, 1, 0], fov: 55, near: 0.5 }; };
    if (!keep) V.ground.dropDrape();   // (the plug-in asks for it only as air mode is entered)
    for (let i = 0; i < 60; i++) await V.renderOnce();
    // the drape's windows whole round the eye before a frame is read
    const st = () => V.ground.stats.drape;
    for (let i = 0; i < 6000 && keep && st()?.on && (st().loadMs == null || V.ground.queued); i++) { await V.renderOnce(); await new Promise((r) => setTimeout(r, 4)); }
  }, [S.at[0], S.at[1], S.headingDeg, drape]);
  await page.addStyleTag({ content: '* { visibility: hidden !important } canvas { visibility: visible !important }' });
  const out = [];
  for (const [agl, pitch, name, photo] of list) {
    await page.evaluate(async ([a, p]) => {
      const V = window.__velia; window.__shot = { agl: a, pitch: p };
      for (let i = 0; i < 90; i++) await V.renderOnce();
      await new Promise((r) => setTimeout(r, 800));
      for (let i = 0; i < 30; i++) await V.renderOnce();
    }, [agl, pitch]);
    meshes[name] = await page.evaluate(() => window.__velia.stats?.()?.forest?.near?.trees ?? -1);
    cards[name] = await page.evaluate(() => window.__velia.stats?.()?.forest?.visible ?? -1);
    const shot = await page.screenshot({ type: 'png' });
    if (SHOTS) (await import('node:fs')).writeFileSync(`${SHOTS}-${name}.png`, shot);
    out.push(PNG.sync.read(shot));
    if (photo) photos[name] = await photoOf(page, agl);
  }
  check(errors.length === 0, `no page errors at ${hour}:00 (${errors[0] ?? 'none'})`);
  await page.close();
  return out;
}
try {
  const [d100, d300, d800] = await views(12, [[30, 90, 'd30'], [100, 90, 'd100', true], [300, 90, 'd300', true], [800, 90, 'd800']]).then((v) => v.slice(1));
  check(meshes.d30 === 0, `30 m straight down: the crowns are the rounded cards, no near mesh's star of boughs (${meshes.d30} near meshes)`);
  check(cards.d300 >= 0 && cards.d300 < CARDS_300, `300 m straight down: the canopy surface is the forest, ${cards.d300} cards drawn (under ${CARDS_300})`);
  check(cards.d100 > CARDS_100, `100 m straight down: the cards stand round the eye, ${cards.d100} drawn (over ${CARDS_100})`);
  const c3 = canopy(d300);
  check(c3.share > CLOSED_MIN, `300 m straight down: the canopy is ${(100 * c3.share).toFixed(1)} % of the frame (over ${100 * CLOSED_MIN} %)`);
  const lat = lattice(d300);
  check(lat < LATTICE_MAX, `300 m straight down: no lattice of crowns, the spectrum's bump ${lat.toFixed(2)} (under ${LATTICE_MAX})`);
  // (the factor is on linear light: on the tiles' sRGB brightness its 1 / 2.2 power)
  const lit = canopy(d300, LIT_R).mean, flown = canopy(photos.d300, LIT_R).mean * photos.d300.flown ** (1 / 2.2);
  check(lit > LIT_MATCH[0] * flown && lit < LIT_MATCH[1] * flown, `300 m straight down: the canopy's mean brightness ${lit.toFixed(1)}, the aerial photo's as flown ${flown.toFixed(1)} (${LIT_MATCH[0]} to ${LIT_MATCH[1]} of it)`);
  const pl = pale(d800);
  check(pl < PALE_MAX, `800 m straight down: the bare pale floor is ${(100 * pl).toFixed(1)} % of the frame (under ${100 * PALE_MAX} %)`);
  const pn = pale(d100);
  check(pn < PALE_NEAR, `100 m straight down: the pale floor is ${(100 * pn).toFixed(1)} % of the frame (under ${100 * PALE_NEAR} %)`);
  // the same frames without the forest: the aerial photo as the game draws it
  const [n100, n800] = await views(12, [[100, 90, 'n100'], [800, 90, 'n800']], { layers: 'terrain,sky,water' });
  const crowns = treeMask(d100, n100), b = boughs(d100, crowns);
  check(b.n > 20000 && b.step > BOUGH_MIN, `100 m straight down: the crowns' boughs step ${b.step.toFixed(2)} levels between pixels over ${b.n} crown pixels (over ${BOUGH_MIN})`);
  const sp = treeSpread(d100, n100), sp0 = spread(n100);
  check(sp > SPREAD_OVER * sp0, `100 m straight down: the crowns' brightness spreads ${sp.toFixed(1)} levels, the aerial photo's ${sp0.toFixed(1)} (over ${SPREAD_OVER} of it): a sun side and a shade side`);
  const li = lime(d800), li0 = lime(n800);
  check(li < li0 + LIME_MAX, `800 m straight down: lime and yellow patches are ${(100 * li).toFixed(1)} % of the frame, the aerial photo's own ${(100 * li0).toFixed(1)} % (the forest adds under ${100 * LIME_MAX} %)`);
  const [bare] = await views(12, [[300, 90, 'bare300']], { drape: false });
  const cs = crownScale(bare);
  check(cs.share > 0.5 && cs.step < CALM_MAX, `300 m straight down, no aerial photo: a calm tone over the canopy (${(100 * cs.share).toFixed(0)} % of the frame), ${cs.step.toFixed(2)} levels at a crown's scale (under ${CALM_MAX})`);
  const [g100] = await views(19, [[100, 32, 'g100']]);
  const [o100] = await views(19, [[100, 32, 'o100']], { layers: 'terrain,sky,water' });
  const m = greens(g100), mo = greens(o100), ps = paleStems(g100);
  check(m > GOLD[0] * mo && m < GOLD[1] * mo, `100 m, 32 deg down at 19:00: the crowns' mean brightness ${m.toFixed(1)}, the aerial photo's own ${mo.toFixed(1)} (${GOLD[0]} to ${GOLD[1]} of it)`);
  check(ps < STEMS_MAX, `100 m, 32 deg down at 19:00: pale stems and snags are ${(100 * ps).toFixed(3)} % of the frame (under ${100 * STEMS_MAX} %)`);
} finally { await browser.close(); }
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
