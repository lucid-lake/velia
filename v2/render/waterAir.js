// The lake from above: what an eye at height reads on the water, faded in with the eye's height over the lake and gone at a boat's
// (so Sail's water is the same). Read by render/water.js (the full water only; the phone's lite water has none of it).
//   1. The wind's slicks and lanes (100 m to 2 km): a field that scales the short waves' roughness, low in contrast so the lake stays
//      calm. Its body is irregular slicks and cat's paws (a 1.1 km noise warped by a 2.6 km one, so no patch is round or repeats);
//      over it faint lanes along the local wind (the one wind texture, render/windWater.js). Each lane set lies on a fixed direction
//      (SPUME.binDeg apart) and the local wind cross-fades the nearest two, as the near lanes do (render/spume.js), so a wind shift
//      fades one set into the next where it lies; the whole field drifts downwind with the near lanes' drift (F.spume.zw: the
//      frame's integral of 3 % of the wind). The lanes fade past the footprint at which they resolve and toward a grazing view (where
//      foreshortening packs them into stripes); the patches keep half their swing there. The roughness does the drawing: the Fresnel,
//      the mirror's blur and the glint lobe follow it, and the mirror leans a little toward the sky's mean over rough water.
//   2. The body seen from above: the column's light as Tahoe's clear water sends it up (a bright cobalt, not the navy a grazing eye
//      sees most of), lighter over the drop-off (8 to 30 m of water; the bed's own column there takes the same tint, render/water.js colLift,
//      so the shelf's edge reads as a band of colour, not a dark step) and a deeper cobalt over the basin; the slicks' noise moves its tone by a few per cent.
//   3. The sun's glitter from above: its facets are millimetres to centimetres and a pixel is half a metre, so the sun's light is the
//      lobe's own (the facet gathering is for an eye near the water), faded with the eye's share (render/water.js).
// Every noise runs on the pixel (a value noise on a short integer hash): the water's far vertex cells are hundreds of metres, too
// coarse to carry a kilometre noise without facets.
//   AIR_WATER          the numbers
//   airEyeK(h)         the layers' share at an eye h m over the lake (0 under eye[0], 1 over eye[1])
//   airNoise(x, y)     the value noise (about ±0.85), the WGSL's awNoise
//   airField(x, z, travelRad, drift, fp, vy) → [field (−1 slick .. 1 lane), patch]   at a rest point; fp the pixel's footprint (m), vy
//                      the view's height (1 straight down, 0 at the horizon)
//   airRough(field)    the roughness (slope variance) multiplier the field gives
//   airSheen(sky, eSky, m, k)   the mirror over rough or glassy water (m the roughness multiplier, k the eye's share)
//   airTint(depth)     the body's tint at a depth (m of water)
//   AIR_WATER_WGSL     the same in WGSL (needs the frame F and the surface uniform's suOn)
import { SPUME } from './spume.js';
import { smooth } from '../../src/sim/core/math.js';

export const AIR_WATER = Object.freeze({
  eye: Object.freeze([40, 160]),                  // m of eye over the lake: the layers fade in between
  patchM: 1100, warpM: 2600, warpAmp: 600,        // the slicks and cat's paws (m), warped by a slower noise (± m)
  alongM: 650, acrossM: 170, meander: 220,        // a lane's scale along and across the wind (m), its meander across (± m)
  lane: 0.3, patch: 0.7,                          // their shares of the field
  graze: Object.freeze([0.08, 0.4]),              // the view's height over which the lanes fade in (the patches from half)
  gain: 1.0,                                      // the roughness's doubling per unit of field (log2)
  slick: Object.freeze([0.4, 0.85]), slickM: 0.5, // a slick: where the field falls under −0.4 .. −0.85, the roughness × this as well
  fpLane: Object.freeze([30, 80]),                // m of footprint: the lanes fade to their mean (the patches at 4 ×)
  drop: Object.freeze([8, 30]), cover: 0.6,      // m of water: the tint's rise over the drop-off, and the body's share laid over the bed there
  dropTint: Object.freeze([2.6, 14, 4.2]),       // the body's tint over the drop-off (v2's navy to Tahoe's cobalt from above)
  deep: Object.freeze([60, 300]), deepTint: Object.freeze([2.0, 11, 3.6]),   // over the basin: a deeper cobalt
  tone: 0.05,                                     // the patches' swing of the body's brightness (±)
  sheen: 0.3,                                     // rough water's mirror toward the sky's mean, glassy water's away from it (at full swing)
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
export function airField(x, z, travelRad, drift = [0, 0], fp = 0, vy = 1) {
  const qx = x - SPUME.anchor[0] - drift[0], qz = z - SPUME.anchor[1] - drift[1];
  const g = smooth(A.graze[0], A.graze[1], vy);
  const lk = (1 - smooth(A.fpLane[0], A.fpLane[1], fp)) * g, pk = (1 - smooth(4 * A.fpLane[0], 4 * A.fpLane[1], fp)) * (0.5 + 0.5 * g);
  const mw = airNoise(qx / A.warpM, qz / A.warpM + 4.1);
  const patch = airNoise((qx + mw * A.warpAmp) / A.patchM + 11.3, (qz - mw * A.warpAmp) / A.patchM + 5.9) * 1.5;
  let lanes = 0;
  if (lk > 0) {
    const b = travelRad / BIN, k = Math.floor(b), w1 = smooth(SPUME.binFade[0], SPUME.binFade[1], b - k), w0 = 1 - w1;
    lanes = ((w0 > 0 ? bin(qx, qz, k * BIN, mw) * w0 : 0) + (w1 > 0 ? bin(qx, qz, (k + 1) * BIN, mw) * w1 : 0)) / Math.hypot(w0, w1);
  }
  return [Math.min(1, Math.max(-1, lanes * A.lane * lk + patch * A.patch * pk)), patch];
}
export const airRough = (f) => 2 ** (A.gain * f) * (1 - (1 - A.slickM) * smooth(A.slick[0], A.slick[1], -f));
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const airSheen = (sky, eSky, m, k) => { const t = (m - 1) / (m + 1) * k * A.sheen; return sky.map((v, i) => Math.max(v + (eSky[i] / Math.PI - v) * t, v * 0.5)); };
export const airTint = (d) => mix3(mix3([1, 1, 1], A.dropTint, smooth(A.drop[0], A.drop[1], d)), A.deepTint, smooth(A.deep[0], A.deep[1], d));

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
// the field (x: −1 slick .. 1 lane) and the patches' noise (y: the body's tone; 'patch' is a WGSL keyword)
fn awField(xz: vec2f, travel: f32, drift: vec2f, fp: f32, vy: f32) -> vec2f {
  let q = xz - vec2f(${f(SPUME.anchor[0])}, ${f(SPUME.anchor[1])}) - drift;
  let g = smoothstep(${f(A.graze[0])}, ${f(A.graze[1])}, vy);
  let lk = (1.0 - smoothstep(${f(A.fpLane[0])}, ${f(A.fpLane[1])}, fp)) * g; let pk = (1.0 - smoothstep(${f(4 * A.fpLane[0])}, ${f(4 * A.fpLane[1])}, fp)) * (0.5 + 0.5 * g);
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
  return vec2f(clamp(lanes * ${f(A.lane)} * lk + paws * ${f(A.patch)} * pk, -1.0, 1.0), paws);
}
fn awRough(fl: f32) -> f32 { return exp2(${f(A.gain)} * fl) * (1.0 - ${f(1 - A.slickM)} * smoothstep(${f(A.slick[0])}, ${f(A.slick[1])}, -fl)); }
fn awTint(d: f32) -> vec3f { return mix(mix(vec3f(1.0), ${v3(A.dropTint)}, smoothstep(${f(A.drop[0])}, ${f(A.drop[1])}, d)), ${v3(A.deepTint)}, smoothstep(${f(A.deep[0])}, ${f(A.deep[1])}, d)); }
fn awTone(paws: f32) -> f32 { return 1.0 + ${f(A.tone)} * paws; }
// the mirror over rough or glassy water: rough water's facets see a wide cone of the sky (toward its mean, eSky / π), glassy water's
// the mirror's own ray (away from the mean)
fn awSheen(sky: vec3f, eSky: vec3f, m: f32, k: f32) -> vec3f { let f = (m - 1.0) / (m + 1.0) * k * ${f(A.sheen)}; return max(sky + (eSky / 3.14159265 - sky) * f, sky * 0.5); }
// the body's cover over the bed's column at a depth (laid over the drop-off)
fn awCover(d: f32) -> f32 { return ${f(A.cover)} * smoothstep(${f(A.drop[0])}, ${f(A.drop[1])}, d); }
`;
