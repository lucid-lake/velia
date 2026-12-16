// The lake from above: what an eye at height reads on the water, faded in with the eye's height over the lake and gone at a boat's
// (so Sail's water is the same). Read by render/water.js (the full water only; the phone's lite water has none of it).
//   1. The wind's slicks and lanes (100 m to 2 km): a field that scales the short waves' roughness, low in contrast so the lake stays
//      calm. Its body is irregular slicks and cat's paws (a 1.1 km noise warped by a 2.6 km one, so no patch is round or repeats);
//      over it faint lanes along the local wind (the one wind texture, render/windWater.js). Each lane set lies on a fixed direction
//      (SPUME.binDeg apart) and the local wind cross-fades the nearest two, as the near lanes do (render/spume.js), so a wind shift
//      fades one set into the next where it lies; the whole field drifts downwind with the near lanes' drift (F.spume.zw: the
//      frame's integral of 3 % of the wind). The lanes fade past the footprint at which they resolve and toward a grazing view (where
//      foreshortening packs them into stripes), and so do the patches, a little higher (packed there they read as soft dark blobs). The roughness does the drawing: the Fresnel,
//      the mirror's blur and the glint lobe follow it, the mirror leans a little toward the sky's mean over rough water, and the
//      water's tone follows it as a sailor reads it from above (rough water darker, a slick silvery; the boats' wakes too). A gust
//      patch's edge (render/windWater.js) eases over gustEdgeM m, not one pixel.
//   2. The body seen from above: the column's light as Tahoe's clear water sends it up (a bright cobalt, not the navy a grazing eye
//      sees most of) and a deeper cobalt over the basin. The bed's own column (render/bed.js: the shelf's teal turning to v2's navy by
//      19 m) is lifted to the cobalt wherever it is darker (render/water.js colLift, over the light's path down and up as the bed's),
//      so the shelf turns into the cobalt with no dark band at the drop-off; the body is laid over the bed there (cover).
//   3. The sun's glitter from above: its facets are millimetres to centimetres and a pixel is half a metre, so the facet gathering
//      (made for an eye near the water) reads a smooth disc there. A pixel's share of the lobe is drawn instead from the few wave
//      faces its cell holds: a cell a little over the pixel (glitCell), lit by a heavy-tailed hash (its mean a little over 1, so the path's
//      mean light on screen holds) that twinkles (glitRate), so the sun's footprint reads as a field of small sparks over the blue body.
// Every noise runs on the pixel (a value noise on a short integer hash): the water's far vertex cells are hundreds of metres, too
// coarse to carry a kilometre noise without facets.
//   AIR_WATER          the numbers
//   airEyeK(h)         the layers' share at an eye h m over the lake (0 under eye[0], 1 over eye[1])
//   airNoise(x, y)     the value noise (about ±0.85), the WGSL's awNoise
//   airField(x, z, travelRad, drift, fp, vy) → field (−1 slick .. 1 lane)   at a rest point; fp the pixel's footprint (m), vy the
//                      view's height (1 straight down, 0 at the horizon)
//   airRough(field)    the roughness (slope variance) multiplier the field gives
//   airToneOf(m)       the water's tone from above at a roughness multiplier m
//   airSheen(sky, eSky, m, k)   the mirror over rough or glassy water (m the roughness multiplier, k the eye's share)
//   airTint(depth)     the column's tint from above at a depth (m of water)
//   airBedTint(depth, keep), airColumn(depth, keep)   the bed's own column tint, and the column from above (the larger)
//   airGustSoft(fp)    a gust contour's widening from above at a footprint fp m (render/windWater.js gustAirWeight)
//   AIR_WATER_WGSL     the same in WGSL (needs the frame F and the surface uniform's suOn)
import { SPUME } from './spume.js';
import { smooth } from '../../src/sim/core/math.js';
import { PHOTO_LOOK, TINT_SHELF, N_WATER } from './bed.js';

export const AIR_WATER = Object.freeze({
  eye: Object.freeze([40, 160]),                  // m of eye over the lake: the layers fade in between
  patchM: 1100, warpM: 2600, warpAmp: 600,        // the slicks and cat's paws (m), warped by a slower noise (± m)
  alongM: 650, acrossM: 170, meander: 220,        // a lane's scale along and across the wind (m), its meander across (± m)
  lane: 0.3, patch: 0.7,                          // their shares of the field
  graze: Object.freeze([0.08, 0.4]), pawGraze: Object.freeze([0.15, 0.5]),   // the view's height over which the lanes fade in, and the patches (packed toward the horizon they read as dark blobs)
  gain: 1.0,                                      // the roughness's doubling per unit of field (log2)
  slick: Object.freeze([0.4, 0.85]), slickM: 0.5, // a slick: where the field falls under −0.4 .. −0.85, the roughness × this as well
  fpLane: Object.freeze([30, 80]),                // m of footprint: the lanes fade to their mean (the patches at 4 ×)
  drop: Object.freeze([PHOTO_LOOK.shelfM, PHOTO_LOOK.deepM]), cover: 0.6,   // m of water: the bed's turn to the body (render/bed.js), the body's share laid over the bed past it
  dropTint: Object.freeze([2.6, 14, 4.2]),       // the column's tint from above to the basin (v2's navy to Tahoe's cobalt)
  deep: Object.freeze([60, 300]), deepTint: Object.freeze([2.0, 11, 3.6]),   // over the basin: a deeper cobalt
  tone: 0.2,                                      // the water's brightness from above at full roughness swing (±; rough water darker)
  sheen: 0.3,                                     // rough water's mirror toward the sky's mean, glassy water's away from it (at full swing)
  gustEdgeM: 60,                                  // m: a gust patch's edge from above eases over this (a pixel's contour at a boat's eye)
  // the glitter: its cell (× the footprint, at least m), its rows' turn off the world's axes (rad), its tail and floor (gain f + (1 − f)(k + 1) u^k), its twinkles a second
  glitCell: Object.freeze([1.0, 0.3]), glitTurn: 0.47, glitK: 3, glitFloor: 0.5, glitRate: 2.5,
  glitLift: 1.2,                                  // the sparks' mean over the lobe's: the frame's tone curve clips the brightest, so the path's mean on screen holds
});
const A = AIR_WATER, BIN = SPUME.binDeg * Math.PI / 180;
const NOISE_K = 0.85;   // the value noise's spread (as wide a field as a Perlin's)
const hash = (x, y) => {
  let h = (Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h = (h ^ (h >>> 12)) >>> 0;
  return (h >>> 8) * (2 / 16777215) - 1;
};
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
export function airNoise(px, py) {
  const X = Math.floor(px), Y = Math.floor(py), u = fade(px - X), v = fade(py - Y);
  const a = hash(X, Y), b = hash(X + 1, Y), c = hash(X, Y + 1), d = hash(X + 1, Y + 1);
  return ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) * NOISE_K;
}

export const airEyeK = (h) => smooth(A.eye[0], A.eye[1], h);
function bin(qx, qz, a, mw) {
  const wx = Math.cos(a), wz = Math.sin(a);
  const along = qx * wx + qz * wz, across = -qx * wz + qz * wx + mw * A.meander;   // the meander in the world's frame
  return airNoise(across / A.acrossM, along / A.alongM) * 1.6;
}
const paws = (qx, qz, mw) => airNoise((qx + mw * A.warpAmp) / A.patchM + 11.3, (qz - mw * A.warpAmp) / A.patchM + 5.9) * 1.5;
const warp = (qx, qz) => airNoise(qx / A.warpM, qz / A.warpM + 4.1);
export function airField(x, z, travelRad, drift = [0, 0], fp = 0, vy = 1) {
  const qx = x - SPUME.anchor[0] - drift[0], qz = z - SPUME.anchor[1] - drift[1];
  const g = smooth(A.graze[0], A.graze[1], vy);
  const lk = (1 - smooth(A.fpLane[0], A.fpLane[1], fp)) * g, pk = (1 - smooth(4 * A.fpLane[0], 4 * A.fpLane[1], fp)) * smooth(A.pawGraze[0], A.pawGraze[1], vy);
  const mw = warp(qx, qz), patch = paws(qx, qz, mw);
  let lanes = 0;
  if (lk > 0) {
    const b = travelRad / BIN, k = Math.floor(b), w1 = smooth(SPUME.binFade[0], SPUME.binFade[1], b - k), w0 = 1 - w1;
    lanes = ((w0 > 0 ? bin(qx, qz, k * BIN, mw) * w0 : 0) + (w1 > 0 ? bin(qx, qz, (k + 1) * BIN, mw) * w1 : 0)) / Math.hypot(w0, w1);
  }
  return Math.min(1, Math.max(-1, lanes * A.lane * lk + patch * A.patch * pk));
}
export const airRough = (f) => 2 ** (A.gain * f) * (1 - (1 - A.slickM) * smooth(A.slick[0], A.slick[1], -f));
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const airSheen = (sky, eSky, m, k) => { const t = (m - 1) / (m + 1) * k * A.sheen; return sky.map((v, i) => Math.max(v + (eSky[i] / Math.PI - v) * t, v * 0.5)); };
export const airTint = (d) => mix3(A.dropTint, A.deepTint, smooth(A.deep[0], A.deep[1], d));
// the gust contour's widening from above (× the pixel's) at a footprint fp m (the WGSL's awGustSoft)
export const airGustSoft = (fp) => Math.max(A.gustEdgeM / Math.max(fp, 0.05), 1);
// the glint's gain from above at a rest point for a footprint fp m at time t s: a cell's hash u, f + (1 − f)(k + 1) u^k (mean 1) × glitLift, redrawn at
// glitRate a second at each cell's own phase; the cells laid in rows turned glitTurn rad off the world's axes, each row slid along by
// its own hash, so no square grid lines up across the sparks at 2x
const GL_C = Math.cos(A.glitTurn), GL_S = Math.sin(A.glitTurn);
export function airGlitter(x, z, fp, t) {
  const c = Math.max(A.glitCell[0] * fp, A.glitCell[1]), Y = Math.floor((-x * GL_S + z * GL_C) / c);
  const X = Math.floor((x * GL_C + z * GL_S) / c + 0.5 * (hash(Y, 7919) + 1));
  const it = Math.floor(t * A.glitRate + 32 * (hash(X, Y) + 1));
  const u = 0.5 + 0.5 * hash(X ^ Math.imul(it, 0x3c6ef372), Y + it);
  return A.glitLift * (A.glitFloor + (1 - A.glitFloor) * (A.glitK + 1) * u ** A.glitK);
}
export const airToneOf = (m) => 1 - A.tone * Math.min(1, Math.max(-1, Math.log2(m) / A.gain));
// the bed's own column tint at a depth (render/bed.js: the shelf's teal × the column, turning to the body by its deepM), keep the frame's
export const airBedTint = (d, keep = 1) => mix3(TINT_SHELF.map((c) => c / keep), [1, 1, 1], smooth(PHOTO_LOOK.shelfM, PHOTO_LOOK.deepM, d));
// the column from above at a depth (× the body's light × 1 − e^(−2Kd)): the bed's column lifted to the cobalt (render/water.js colLift),
// never under the bed's own (the shelf's teal stays)
export const airColumn = (d, keep = 1) => airTint(d).map((t, i) => Math.max(t, airBedTint(d, keep)[i]));

const f = (v) => (Number.isInteger(v) ? `${v}.0` : String(v));
const v3 = (a) => `vec3f(${a.map(f).join(', ')})`;
export const AIR_WATER_WGSL = (bit) => `
// the lake from above (render/waterAir.js): the eye's share, the wind's slicks and lanes, the body seen from above
fn awHash(x: i32, y: i32) -> f32 {
  var h = (bitcast<u32>(x) * 0x8da6b343u) ^ (bitcast<u32>(y) * 0xd8163841u);
  h = (h ^ (h >> 15u)) * 0x2c1b3c6du; h = h ^ (h >> 12u);
  return f32(h >> 8u) * ${(2 / 16777215).toPrecision(9)} - 1.0;
}
fn awNoise(p: vec2f) -> f32 {
  let fl = floor(p); let X = i32(fl.x); let Y = i32(fl.y); let t = p - fl;
  let u = t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  return mix(mix(awHash(X, Y), awHash(X + 1, Y), u.x), mix(awHash(X, Y + 1), awHash(X + 1, Y + 1), u.x), u.y) * ${f(NOISE_K)};
}
fn awEye() -> f32 { return select(0.0, smoothstep(${f(A.eye[0])}, ${f(A.eye[1])}, F.cam.y), suOn(${bit}u)); }
fn awBin(q: vec2f, a: f32, mw: f32) -> f32 {
  let wd = vec2f(cos(a), sin(a));
  let along = dot(q, wd); let across = dot(q, vec2f(-wd.y, wd.x)) + mw * ${f(A.meander)};
  return awNoise(vec2f(across / ${f(A.acrossM)}, along / ${f(A.alongM)})) * 1.6;
}
// the field: −1 slick .. 1 lane ('patch' is a WGSL keyword)
fn awField(xz: vec2f, travel: f32, drift: vec2f, fp: f32, vy: f32) -> f32 {
  let q = xz - vec2f(${f(SPUME.anchor[0])}, ${f(SPUME.anchor[1])}) - drift;
  let g = smoothstep(${f(A.graze[0])}, ${f(A.graze[1])}, vy);
  let lk = (1.0 - smoothstep(${f(A.fpLane[0])}, ${f(A.fpLane[1])}, fp)) * g;
  let pk = (1.0 - smoothstep(${f(4 * A.fpLane[0])}, ${f(4 * A.fpLane[1])}, fp)) * smoothstep(${f(A.pawGraze[0])}, ${f(A.pawGraze[1])}, vy);
  let mw = awNoise(q / ${f(A.warpM)} + vec2f(0.0, 4.1));
  let paws = awNoise((q + vec2f(mw, -mw) * ${f(A.warpAmp)}) / ${f(A.patchM)} + vec2f(11.3, 5.9)) * 1.5;
  var lanes = 0.0;
  if (lk > 0.0) {
    let step = ${(BIN).toFixed(8)};
    let b = travel / step; let k = floor(b); let w1 = smoothstep(${SPUME.binFade[0]}, ${SPUME.binFade[1]}, b - k); let w0 = 1.0 - w1;
    if (w0 > 0.0) { lanes += awBin(q, k * step, mw) * w0; }
    if (w1 > 0.0) { lanes += awBin(q, (k + 1.0) * step, mw) * w1; }
    lanes /= sqrt(w0 * w0 + w1 * w1);
  }
  return clamp(lanes * ${f(A.lane)} * lk + paws * ${f(A.patch)} * pk, -1.0, 1.0);
}
fn awRough(fl: f32) -> f32 { return exp2(${f(A.gain)} * fl) * (1.0 - ${f(1 - A.slickM)} * smoothstep(${f(A.slick[0])}, ${f(A.slick[1])}, -fl)); }
fn awTint(d: f32) -> vec3f { return mix(${v3(A.dropTint)}, ${v3(A.deepTint)}, smoothstep(${f(A.deep[0])}, ${f(A.deep[1])}, d)); }
// the tone of a roughness multiplier m (the field's own and the wakes'): rough water darker from above, a slick silvery (airToneOf)
fn awToneOf(m: f32) -> f32 { return 1.0 - ${f(A.tone)} * clamp(log2(m) / ${f(A.gain)}, -1.0, 1.0); }
// the mirror over rough or glassy water: rough water's facets see a wide cone of the sky (toward its mean, eSky / π), glassy water's
// the mirror's own ray (away from the mean)
fn awSheen(sky: vec3f, eSky: vec3f, m: f32, k: f32) -> vec3f { let f = (m - 1.0) / (m + 1.0) * k * ${f(A.sheen)}; return max(sky + (eSky / 3.14159265 - sky) * f, sky * 0.5); }
// the gust contour's widening from above (× the pixel's) at a footprint fp m: the edge eases over gustEdgeM m (airGustSoft)
fn awGustSoft(fp: f32) -> f32 { return max(${f(A.gustEdgeM)} / max(fp, 0.05), 1.0); }
// the glint's gain from above (airGlitter): a cell's spark, mean glitLift
fn awGlitter(xz: vec2f, fp: f32, t: f32) -> f32 {
  let c = max(${f(A.glitCell[0])} * fp, ${f(A.glitCell[1])}); let Y = i32(floor(dot(xz, vec2f(${f(-+Math.sin(A.glitTurn).toFixed(6))}, ${f(+Math.cos(A.glitTurn).toFixed(6))})) / c));
  let X = i32(floor(dot(xz, vec2f(${f(+Math.cos(A.glitTurn).toFixed(6))}, ${f(+Math.sin(A.glitTurn).toFixed(6))})) / c + 0.5 * (awHash(Y, 7919) + 1.0)));
  let it = i32(floor(t * ${f(A.glitRate)} + 32.0 * (awHash(X, Y) + 1.0)));
  let u = 0.5 + 0.5 * awHash(X ^ (it * 0x3c6ef372), Y + it);
  return ${f(A.glitLift * A.glitFloor)} + ${f(+(A.glitLift * (1 - A.glitFloor) * (A.glitK + 1)).toFixed(6))} * pow(u, ${f(A.glitK)});
}
// the bed's own column tint at a depth (airBedTint), in the water's units (the bed's column takes the frame's keep past the shelf,
// the water's colour takes it at the end)
fn awBedTint(d: f32, keep: f32) -> vec3f { return mix(${v3(TINT_SHELF.map((c) => +c.toFixed(4)))} / keep, vec3f(1.0), smoothstep(${f(PHOTO_LOOK.shelfM)}, ${f(PHOTO_LOOK.deepM)}, d)); }
// the light's path per metre of depth down the refracted sun and up the refracted view (render/bed.js: the bed's column, 1 − e^(−K path))
fn awPath(vy: f32, sy: f32) -> f32 {
  let n2 = ${f(+(N_WATER * N_WATER).toFixed(6))};
  return 1.0 / max(sqrt(1.0 - (1.0 - vy * vy) / n2), 0.05) + 1.0 / max(sqrt(1.0 - (1.0 - sy * sy) / n2), 0.1);
}
// the body's cover over the bed's column at a depth (laid over the drop-off)
fn awCover(d: f32) -> f32 { return ${f(A.cover)} * smoothstep(${f(A.drop[0])}, ${f(A.drop[1])}, d); }
`;
