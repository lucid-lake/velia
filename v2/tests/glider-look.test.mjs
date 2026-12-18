// The gliders' shared look (v2/render/gliderLook.js, render/glider.js landShare, SAIL_MARK): what a gloss surface mirrors under the
// horizon (the land's share under the craft, the skyline round it), the white held under the boats' cap, the sailplane's contest letters on its fin.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOK, COAT, RIDGE, HZ_N, SHORE, GLIDER_LOOK_WGSL } from '../render/gliderLook.js';
import { landShare, LAND_RING, SAIL_MARK, horizonRing, HORIZON, GLIDER_WGSL } from '../render/glider.js';
import { pilotSkinWgsl } from '../render/gliderPilot.js';
import { crestLit } from '../sim/crestShade.js';
import { wgslScope } from './helpers/wgslEval.mjs';
import { TAIL } from '../render/sailplaneMesh.js';
import { BOAT_LOOK } from '../render/boatLook.js';

test('the land under a craft: none over open water, all over land, a share on the shore by its ring of samples', () => {
  assert.equal(landShare(() => -30, 0, 0), 0);
  assert.equal(landShare(() => 40, 0, 0), 1);
  const shore = landShare((x) => x, 0, 0);   // land east of x = 0: the ring's eastern half (and not the point itself, at 0)
  assert.ok(shore > 0.3 && shore < 0.5, `the shore's share ${shore}`);
  assert.ok(LAND_RING.r >= 100, 'the ring reaches what a gloss mirrors under the craft');
});

test('never toy white: the gelcoat at or under the boats\' new cap; the lake mirrored darker than the land, both far under the white', () => {
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(lum(LOOK.gelcoat) <= BOAT_LOOK.gelcoatMax[0] + 1e-9, `gelcoat ${lum(LOOK.gelcoat).toFixed(3)}`);
  assert.ok(lum(LOOK.lake) < lum(LOOK.land) && lum(LOOK.land) < 0.2, 'the lake under the land, both dark');
  assert.ok(lum(LOOK.anodised) < 0.4 && lum(LOOK.steel) < 0.5, 'dull metal, never chrome');
  assert.ok(lum(LOOK.podBack) >= 0.012 && lum(LOOK.podBack) < 0.03 && LOOK.podBack[2] < 1.8 * LOOK.podBack[0], `the pod's back a navy black, never a pale cloth nor a saturated blue: ${LOOK.podBack}`);
});

test('the contest letters sit on the fin\'s side with a margin: behind its leading edge, ahead of its trailing edge, over the boom, under the stabiliser', () => {
  const half = (SAIL_MARK.pitch + SAIL_MARK.w) / 2, y0 = SAIL_MARK.y - SAIL_MARK.h / 2, y1 = SAIL_MARK.y + SAIL_MARK.h / 2, m = 0.03;
  const at = (y) => { const t = (y - TAIL.finRoot.y) / (TAIL.finTop.y - TAIL.finRoot.y), le = TAIL.finRoot.z0 + (TAIL.finTop.z0 - TAIL.finRoot.z0) * t;
    return [le, le + TAIL.finRoot.c + (TAIL.finTop.c - TAIL.finRoot.c) * t]; };
  for (const y of [y0, y1]) { const [le, te] = at(y); assert.ok(SAIL_MARK.z - half > le + m && SAIL_MARK.z + half < te - m, `at ${y.toFixed(2)} m: ${le.toFixed(2)} … ${te.toFixed(2)}`); }
  assert.ok(y0 > TAIL.finRoot.y + m && y1 < TAIL.finTop.y - m, 'between the boom and the stabiliser');
  assert.ok(SAIL_MARK.stroke >= SAIL_MARK.h / 8, 'a bold stroke, readable on a pass');
});

test('the shore round a craft: a hill to the east stands up on the east bearing only, its waterline at the hill\'s foot; open water dips under the level to its far edge', () => {
  const y = 70, out = new Float32Array(2 * HZ_N), far = Math.atan2(-y, HORIZON.distM.at(-1));   // the lake at its farthest sample
  horizonRing(() => -20, 0, y, 0, out);
  for (let i = 0; i < HZ_N; i++) assert.ok(Math.abs(out[i] - far) < 1e-6 && Math.abs(out[HZ_N + i] - far) < 1e-6, `open water ${out[i]}, ${out[HZ_N + i]}`);
  const hill = (x, z) => (x > 500 && x < 900 && Math.abs(z) < 400 ? 330 : -20);   // 330 m high, 500 to 900 m east
  horizonRing(hill, 0, y, 0, out);
  const east = Math.atan2(330 - y, 600);   // its nearest sample over the hill on the east bearing
  assert.ok(Math.abs(out[0] - east) < 1e-6, `east ${out[0].toFixed(3)} vs ${east.toFixed(3)}`);
  // the waterline found between the samples (400 and 600 m) by halving, within a few metres of the hill's foot at 500 m
  const foot = Math.atan2(-y, 500);
  assert.ok(Math.abs(out[HZ_N] - foot) < 0.002 && out[HZ_N] < far, `the waterline ${out[HZ_N].toFixed(4)} vs ${foot.toFixed(4)}`);
  for (let i = 2; i < HZ_N - 1; i++) assert.ok(Math.abs(out[i] - far) < 1e-6, `bearing ${i}: ${out[i]}`);
  assert.ok(HZ_N >= 16 && HORIZON.distM.length >= 8, 'a hill a few hundred metres wide stands on a bearing of its own');
});

test('a polished skin mirrors the shore: over the skyline the sky, under it the forest down to its waterline, under that the lake mirroring the shore at its depth', () => {
  const env = (ry, ridge = 0.2, sh = -0.1) => wgslScope(GLIDER_LOOK_WGSL, 'fn envSkyline(').lets(['ridge', 'sh', 'soft', 'hills', 'm', 'hillsM', 'down'],
    { R: { x: 1, y: ry, z: 0 }, skylineAt: () => ridge, gn: () => 0, r: { i: 0, w: 0, t: 0 }, ringAt: () => sh, shoreLand: () => 0, fw: 1e-5, blur: 0 });
  const sky = env(0.3), slope = env(0.05), lake = env(-0.15), deep = env(-0.5);
  assert.ok(sky.hills === 0 && sky.down === 0, 'over the skyline: the sky');
  assert.ok(slope.hills === 1 && slope.down === 0, 'between the waterline and the skyline: the shore\'s slope');
  assert.ok(lake.down === 1 && lake.hillsM === 1, 'just under the waterline: the lake with the shore mirrored in it');
  assert.ok(deep.down === 1 && deep.hillsM === 0, 'far under it: the lake mirroring the sky');
  const edge = env(-0.1);
  assert.ok(edge.down > 0.4 && edge.down < 0.6, 'the waterline itself half way');
  assert.ok(RIDGE.soft <= 0.01 && RIDGE.base > 0 && RIDGE.base + RIDGE.amp < 0.06, 'a crisp line; the far ridges a degree or three over open water');
  const lum = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  assert.ok(lum(LOOK.land) < lum(SHORE.granite) && lum(SHORE.granite) < lum(SHORE.sand) && lum(LOOK.land) < 0.04, 'dark conifer forest, paler granite through it, the sand palest');
  assert.ok(SHORE.beach > 0.001 && SHORE.beach < 0.01 && SHORE.trees > 0 && SHORE.trees < RIDGE.amp, 'a thin sand band at the water, a fine tree line on the ridge');
  const sand = (y, sh = -0.1) => wgslScope(GLIDER_LOOK_WGSL, 'fn shoreLand(').lets(['up', 'kK', 'rK', 'k', 'rock', 'land', 'sandK'], { y, sh, fw: 0, r: { t: 0 }, gn: () => 0.5, vec2f: (x) => x, vec3f: (x) => x, mix: (a, b, t) => a + (b - a) * t }).sandK;
  assert.ok(sand(-0.1) === 1 && sand(-0.1 + SHORE.beach / 2) > 0.3 && sand(-0.1 + 2 * SHORE.beach) === 0, 'the sand at the waterline, the forest over it');
});

test('the mirrored shore\'s noises run along the bearing, barely up the slope: a wing seen at grazing spreads a small turn of its mirror\'s angle over the whole skin, and a noise up the slope grew into a camouflage there', () => {
  // the noises' inputs up the slope for two mirror angles a hundredth of a radian apart, and along the bearing for a step of one
  const args = (y, t) => { const at = []; wgslScope(GLIDER_LOOK_WGSL, 'fn shoreLand(').lets(['up', 'kK', 'rK', 'k', 'rock'], { y, sh: -0.1, fw: 0, r: { t }, gn: (p) => { at.push(p); return 0.5; }, vec2f: (a, b) => [a, b], smoothstep: () => 0, clamp: (x, a, b) => Math.min(Math.max(x, a), b) }); return at; };
  const a = args(-0.05, 3), b = args(-0.04, 3), c = args(-0.05, 4);
  for (let i = 0; i < a.length; i++) {
    assert.ok(Math.abs(b[i][1] - a[i][1]) <= 0.05, `noise ${i}: ${Math.abs(b[i][1] - a[i][1]).toFixed(3)} of its cell up the slope for a hundredth of a radian`);
    assert.ok(Math.abs(c[i][0] - a[i][0]) >= 4, `noise ${i}: several cells along one bearing step`);
  }
});

test('the mirror is prefiltered by its own footprint: where R turns fast over a pixel (a curved fuselage, a grazing wing) the crowns\' serration and the slope\'s noises fade to their means and the skyline and waterline widen to a pixel, so no crinkled band or specks', () => {
  const env = (fw) => wgslScope(GLIDER_LOOK_WGSL, 'fn envSkyline(').lets(['fw', 'ridge', 'sh', 'haze', 'land', 'soft'], {
    R: { x: 1, y: 0, z: 0 }, fwidth: () => 0, length: () => fw, skylineAt: () => 0.1, gn: () => 1, r: { i: 0, w: 0, t: 0 }, ringAt: () => -0.1, shoreLand: () => 0, sky: 0, lit: 1, LIGHT: { sky: { rgb: 0 }, sun: { rgb: 0 } }, PI: Math.PI, skyMirror: () => 0, normalize: (x) => x, vec3f: (x) => x, max: Math.max, ringOf: () => ({ i: 0, w: 0, t: 0 }), mix: (a, b, t) => a + (b - a) * t, vec2f: (x) => x, blur: 0 });
  const sharp = env(1e-5), wide = env(0.05);
  assert.ok(Math.abs(sharp.ridge - 0.1 - SHORE.trees) < 1e-9 && Math.abs(wide.ridge - 0.1) < 1e-9, `the crowns: ${sharp.ridge} sharp, ${wide.ridge} over a wide pixel`);
  assert.ok(sharp.soft === RIDGE.soft && wide.soft === 0.05, `the edges' half width: ${sharp.soft}, ${wide.soft}`);
  const k = (fw, g) => wgslScope(GLIDER_LOOK_WGSL, 'fn shoreLand(').lets(['up', 'kK', 'rK', 'k', 'rock'], { y: 0, sh: -0.1, fw, r: { t: 3 }, gn: () => g, vec2f: (x) => x });
  assert.ok(k(1e-5, 0.9).k !== k(1e-5, 0.1).k, 'the slope\'s noise up close');
  assert.ok(k(0.05, 0.9).k === k(0.05, 0.1).k && k(0.05, 0.9).rock === k(0.05, 0.1).rock, 'its mean over a wide pixel');
  // and the gelcoat mirrors along the laminate's long waves only: the orange peel's bumps never reach its mirror
  const G = wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(');
  const { R } = G.lets(['R'], { V: 2, n: 3, nm: 7, levelView: (v) => v + 3, reflect: (a, b) => [a, b] });
  assert.deepEqual(R, [-5, 7], 'the mirror along nm, seen from the level view (render/gliderLook.js levelView)');
});

test('the gelcoat\'s polish: the world takes half or more of a skin turned 70° away, a fifth head on (a waxed polish the shore reads in), never chrome', () => {
  const fc = (nv) => wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').lets(['fc'], { n: 0, nm: 0, V: 0, cc: 1, dot: () => nv }).fc;
  assert.ok(fc(1) >= 0.2 && fc(Math.cos(70 * Math.PI / 180)) >= 0.5, `at 70°: ${fc(Math.cos(70 * Math.PI / 180)).toFixed(3)}`);
  assert.ok(fc(1) <= 0.25, `head on: ${fc(1)}`);   // a polished white, never a chrome's half or more
  assert.ok(COAT.f0 >= 0.04 && COAT.pow < 5, 'over the plain Schlick curve');
});

// the gelcoat's land band (fn gelcoat's `land`) for a mirror direction of height ry, the shore's skyline and waterline round it
const landBand = (ry, sky = 0.03, wl = -0.004) => wgslScope(GLIDER_LOOK_WGSL, 'fn gelcoat(').lets(['V', 's', 'nl', 'eSun', 'eSky0', 'eSky', 'fc', 'diff', 'satin', 'R', 'below', 'rg', 'wl', 'land'], {
  F: { cam: { xyz: 0 }, sun: { xyz: 0 } }, world: 0, n: 0, nm: 0, alb: 0, cc: 1, ao: 1, PI: Math.PI, normalize: (x) => x, dot: () => 0.5, sunPerp: () => 1,
  ambientAt: () => 1, worldShare: () => 1, ggxSpec: () => 0, KAYAK_SKY_DESAT: 0, skyDesat: 0, boatDay: () => 1, skyMul: 1, skyAdd: 0,
  reflect: () => ({ y: ry }), levelView: () => 0, skylineAt: () => sky, ringOf: () => ({ i: 0, w: 0, t: 0 }), ringAt: () => wl, landStands: () => 1 }).land;

test('the shore\'s dark band in the white runs from the skyline down to the waterline only: a face whose mirror looks down at the lake or the ground under the craft (a wing\'s underside, the belly from below) keeps its white, never the forest stands\' streaks', () => {
  const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
  for (const ry of [-0.004, 0.01, 0.025]) assert.ok(Math.abs(landBand(ry) - ss(-COAT.blur, COAT.blur, 0.03 - ry)) < 1e-9, `the shore's slope as before (${ry}): ${landBand(ry)}`);
  assert.equal(landBand(0.2), 0, 'over the skyline: the sky');
  for (const ry of [-0.1, -0.4, -0.9]) assert.equal(landBand(ry), 0, `the lake under the craft (${ry})`);
});

test('the crafts and their pilots take the west crest\'s shadow at sunset: a sun behind the Sierra crest lights no craft low over the lake (the near shadow map holds only the ground round the eye)', () => {
  const dir = (el, az) => { const e = el * Math.PI / 180, a = az * Math.PI / 180; return [Math.cos(e) * Math.sin(a), Math.sin(e), -Math.cos(e) * Math.cos(a)]; };
  // the film's pass over the east lake at 20:27 (the sun 0.4 deg under the level): in the crest's shadow 12 m up, in the light 1,000 m up
  assert.equal(crestLit([8100, 12, -1450], dir(-0.4, 302)), 0);
  assert.equal(crestLit([8100, 1000, -1450], dir(-0.4, 302)), 1);
  const env = { v: { world: 0 }, n: 0, nF: 0, sun: 0, s: 0, F: { sun: { xyz: 0 } }, normalize: (x) => x, dot: () => 0.5, shadowAt: () => 1, crestLit: () => 0, cloudSunAt: () => 1 };
  const W = GLIDER_WGSL('');
  const shaded = { ...env, crestLit: () => 0.5, cloudSunAt: () => 0.4 };
  for (const fs of ['@fragment fn fsSolid(', '@fragment fn fsWire(', '@fragment fn fsGlass(']) {
    assert.equal(wgslScope(W, fs).expr('sunVis = ', shaded), 0.2, 'cloud and crest attenuate direct sun together');
    assert.equal(wgslScope(W, fs).expr('sunVis = ', env), 0, `${fs} reads the crest's shadow`);
  }
  assert.equal(wgslScope(pilotSkinWgsl(''), 'sunVis = shadowAt').expr('', env), 0, 'the pilot too');
});
