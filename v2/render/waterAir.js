// The lake from above: the scales an eye at height reads on the water, faded in with the eye's height over the lake and gone at a
// boat's (so Sail's water is the same). Read by render/water.js (the full water only; the phone's lite water has none of it).
//   1. The wind's lanes and slicks (50 m to 2 km): a field along the local wind (the one wind texture, render/windWater.js) that
//      scales the short waves' roughness: rough lanes, glassy slicks between them, broad cat's-paw patches. Each lane set lies on a
//      fixed direction (SPUME.binDeg apart) and the local wind cross-fades the nearest two, as the near lanes do (render/spume.js),
//      so a wind shift fades one set into the next where it lies; the whole field drifts downwind with the near lanes' drift
//      (F.spume.zw: the frame's integral of 3 % of the wind). The roughness is the water's own: a slick's facets mirror the sky and
//      the sun as one smooth sheet, a lane's scatter them (and its mirror leans to the sky's mean: airSheen), so the glitter path
//      narrows in the slicks and the lanes read across it, and the short tiles' repeat (12 m and 85 m) is broken at every 100 m. Past
//      the footprint at which the lanes resolve, their mean. The lanes' meander, the patches and the tone are noises of 900 m and
//      longer: the water's vertex stage draws them (awVertex), the pixel only the lanes themselves.
//   2. The depth past the shelf: the body brightens to cobalt over 15 to 45 m of water (laid over the bed's column there, so the
//      shelf's edge reads as a band of colour, not a step to navy), then darkens toward ink over the deep basin (90 to 450 m),
//      with a slow tone at 2.3 km (a few per cent) so mid-lake is never one flat blue.
//   AIR_WATER          the numbers
//   airEyeK(h)         the layers' share at an eye h m over the lake (0 under eye[0], 1 over eye[1])
//   airField(x, z, travelRad, drift, fp)   the signed field (−1 slick .. 1 lane) at a rest point; fp the pixel's footprint (m)
//   airSheen(sky, eSky, m, k)   the mirror over a lane or a slick (m the roughness multiplier, k the eye's share)
//   airRough(field)    the roughness (slope variance) multiplier the field gives
//   airTint(depth)     the body's tint at a depth (m of water), before the tone
//   AIR_WATER_WGSL     the same in WGSL (needs the frame F and the surface uniform's suOn)
import { SPUME } from './spume.js';
import { smooth } from '../../src/sim/core/math.js';

export const AIR_WATER = Object.freeze({
  eye: Object.freeze([40, 160]),                  // m of eye over the lake: the layers fade in between
  alongM: 700, acrossM: 110,                      // a lane's scale along and across the wind (m)
  warpM: 900, warpAmp: 140,                       // the lanes' meander: a 900 m noise, ± 140 m across
  patchM: 1700,                                   // the cat's-paw patches (m)
  lane: 0.55, patch: 0.45,                        // their shares of the field
  gain: 2.2,                                      // the roughness's doubling per unit of field (log2)
  slick: Object.freeze([0.35, 0.65]), slickM: 0.3, // a slick: where the field falls under −0.35 .. −0.65, the roughness × this as well
  fpLane: Object.freeze([35, 90]),                // m of footprint: the lanes fade to their mean (the patches at 4 ×)
  cobalt: Object.freeze([15, 45]), cover: 0.55,   // m of water: the cobalt body laid over the bed's column, and its share
  cobaltTint: Object.freeze([0.55, 1.3, 1.35]),   // the body's tint over the drop-off (from v2's navy toward cobalt)
  ink: Object.freeze([90, 450]), inkTint: Object.freeze([0.72, 0.8, 0.86]),   // the deep basin's tint
  toneM: 2300, tone: 0.06,                        // the slow tone: its scale (m) and its swing (±)
  sheen: 0.7,                                     // a lane's mirror toward the sky's mean, a slick's away from it (its share at full swing)
});
const A = AIR_WATER, BIN = SPUME.binDeg * Math.PI / 180;
// the field's noise: value noise on a short integer hash (cheaper a tap than the near lanes' Perlin: its taps run on every pixel of
// the water from above), scaled to a spread like the Perlin's
const NOISE_K = 0.85;   // the value noise's spread (0.38: the field's lanes and slicks as wide as with the near lanes' Perlin)
const hash = (x, y) => {
  let h = (Math.imul(x, 0x8da6b343) ^ Math.imul(y, 0xd8163841)) >>> 0;
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d) >>> 0; h = (h ^ (h >>> 12)) >>> 0;
  return (h >>> 8) * (2 / 16777215) - 1;
};
const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
function airNoise(px, py) {
  const X = Math.floor(px), Y = Math.floor(py), u = fade(px - X), v = fade(py - Y);
  const a = hash(X, Y), b = hash(X + 1, Y), c = hash(X, Y + 1), d = hash(X + 1, Y + 1);
  return ((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v) * NOISE_K;
}

export const airEyeK = (h) => smooth(A.eye[0], A.eye[1], h);
function bin(rx, rz, a, drift) {
  const wx = Math.cos(a), wz = Math.sin(a), qx = rx - drift[0], qz = rz - drift[1];
  const along = qx * wx + qz * wz, across = -qx * wz + qz * wx;
  const ac = across + airNoise(qx / A.warpM, qz / A.warpM + 4.1) * A.warpAmp;   // the meander: in the world's frame (a wind shift never turns it)
  return airNoise(ac / A.acrossM, along / A.alongM) * 1.4 + airNoise(ac / (A.acrossM * 0.45) + 7.3, along / (A.alongM * 0.5) + 2.1) * 0.6;
}
export function airField(x, z, travelRad, drift = [0, 0], fp = 0) {
  const b = travelRad / BIN, k = Math.floor(b), w1 = smooth(SPUME.binFade[0], SPUME.binFade[1], b - k), w0 = 1 - w1;
  const rx = x - SPUME.anchor[0], rz = z - SPUME.anchor[1];
  const lk = 1 - smooth(A.fpLane[0], A.fpLane[1], fp), pk = 1 - smooth(4 * A.fpLane[0], 4 * A.fpLane[1], fp);
  const lanes = lk > 0 ? ((w0 > 0 ? bin(rx, rz, k * BIN, drift) * w0 : 0) + (w1 > 0 ? bin(rx, rz, (k + 1) * BIN, drift) * w1 : 0)) / Math.hypot(w0, w1) : 0;
  const paws = pk > 0 ? airNoise((rx - drift[0]) / A.patchM + 11.3, (rz - drift[1]) / A.patchM + 5.9) * 1.5 : 0;
  return Math.min(1, Math.max(-1, lanes * A.lane * lk + paws * A.patch * pk));
}
export const airRough = (f) => 2 ** (A.gain * f) * (1 - (1 - A.slickM) * smooth(A.slick[0], A.slick[1], -f));
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
export const airSheen = (sky, eSky, m, k) => { const t = (m - 1) / (m + 1) * k * A.sheen; return sky.map((v, i) => Math.max(v + (eSky[i] / Math.PI - v) * t, v * 0.5)); };
export const airTint = (d) => mix3(mix3([1, 1, 1], A.cobaltTint, smooth(A.cobalt[0], A.cobalt[1], d)), A.inkTint, smooth(A.ink[0], A.ink[1], d));

const f = (v) => (Number.isInteger(v) ? `${v}.0` : String(v));
const v3 = (a) => `vec3f(${a.map(f).join(', ')})`;
export const AIR_WATER_WGSL = (bit) => `
// the lake from above (render/waterAir.js): the eye's share, the wind's lanes and slicks, the depth past the shelf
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
// per vertex (the water's vertex stage): the lanes' meander (m across), the cat's-paw patches and the slow tone; their noises are 900 m
// and longer, so interpolated over the mesh's cells they are the same, at a fiftieth of the cost a pixel would pay
fn awVertex(xz: vec2f, drift: vec2f) -> vec3f {
  let r = xz - vec2f(${f(SPUME.anchor[0])}, ${f(SPUME.anchor[1])}); let q = r - drift;
  return vec3f(awNoise(q / ${f(A.warpM)} + vec2f(0.0, 4.1)) * ${f(A.warpAmp)}, awNoise(q / ${f(A.patchM)} + vec2f(11.3, 5.9)) * 1.5, awNoise(r / ${f(A.toneM)} + vec2f(2.7, 8.2)) * 1.5);
}
fn awBin(r: vec2f, a: f32, drift: vec2f, meander: f32) -> f32 {
  let wd = vec2f(cos(a), sin(a)); let q = r - drift;
  let along = dot(q, wd); let across = dot(q, vec2f(-wd.y, wd.x));
  let ac = across + meander;
  return awNoise(vec2f(ac / ${f(A.acrossM)}, along / ${f(A.alongM)})) * 1.4 + awNoise(vec2f(ac / ${f(A.acrossM * 0.45)} + 7.3, along / ${f(A.alongM * 0.5)} + 2.1)) * 0.6;
}
fn awField(xz: vec2f, travel: f32, drift: vec2f, fp: f32, vx: vec3f) -> f32 {
  let step = ${(BIN).toFixed(8)};
  let b = travel / step; let k = floor(b); let w1 = smoothstep(${SPUME.binFade[0]}, ${SPUME.binFade[1]}, b - k); let w0 = 1.0 - w1;
  let r = xz - vec2f(${f(SPUME.anchor[0])}, ${f(SPUME.anchor[1])});
  let lk = 1.0 - smoothstep(${f(A.fpLane[0])}, ${f(A.fpLane[1])}, fp); let pk = 1.0 - smoothstep(${f(4 * A.fpLane[0])}, ${f(4 * A.fpLane[1])}, fp);
  var lanes = 0.0;
  if (lk > 0.0) {
    if (w0 > 0.0) { lanes += awBin(r, k * step, drift, vx.x) * w0; }
    if (w1 > 0.0) { lanes += awBin(r, (k + 1.0) * step, drift, vx.x) * w1; }
    lanes /= sqrt(w0 * w0 + w1 * w1);
  }
  let paws = vx.y;
  return clamp(lanes * ${f(A.lane)} * lk + paws * ${f(A.patch)} * pk, -1.0, 1.0);
}
fn awRough(fl: f32) -> f32 { return exp2(${f(A.gain)} * fl) * (1.0 - ${f(1 - A.slickM)} * smoothstep(${f(A.slick[0])}, ${f(A.slick[1])}, -fl)); }
fn awTint(d: f32) -> vec3f { return mix(mix(vec3f(1.0), ${v3(A.cobaltTint)}, smoothstep(${f(A.cobalt[0])}, ${f(A.cobalt[1])}, d)), ${v3(A.inkTint)}, smoothstep(${f(A.ink[0])}, ${f(A.ink[1])}, d)); }
fn awTone(vx: vec3f) -> f32 { return 1.0 + ${f(A.tone)} * vx.z; }
// the mirror over a lane or a slick: a rough lane's facets see a wide cone of the sky (toward its mean, eSky / π), a slick's the
// mirror's own ray (away from the mean); so from a steep eye a lane reads lighter than the zenith in a slick, toward the horizon darker
fn awSheen(sky: vec3f, eSky: vec3f, m: f32, k: f32) -> vec3f { let f = (m - 1.0) / (m + 1.0) * k * ${f(A.sheen)}; return max(sky + (eSky / 3.14159265 - sky) * f, sky * 0.5); }
// the body's cover over the bed's column at a depth (the cobalt laid over the drop-off)
fn awCover(d: f32) -> f32 { return ${f(A.cover)} * smoothstep(${f(A.cobalt[0])}, ${f(A.cobalt[1])}, d); }
`;
