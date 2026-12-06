// The player's sails seen close (src/core/features.js sloopDetail: a desktop or a tablet; a phone compiles none of it):
//   1. the LEECH's flutter: the unsupported cloth aft of the leech line buzzes when the leech is slack, as on a real main. The amount
//      comes from the physics (leechFlutter below): the apparent wind drives it, a hard-sheeted main (a high angle of attack, the
//      leech loaded) holds it still, an eased or twisted main (a low angle, the leech unloaded) lets it go, and a luffing main
//      flaps it hard. The wave runs up the leech between the battens (a batten stiffens the cloth beside it).
//   2. the CLOTH's age: a laminate that has been sailed. Fold lines across the sail where it is flaked on the boom, the film's
//      crinkles (short dark creases in every direction, the scrim showing through), stretch lines fanning from the clew and the
//      head, grime along the foot and the luff (the slides, the hands), dirt in the seams' stitching, and a duller, rougher film.
//      All procedural in the cloth's own metres (no texture), coverage-true: a line under a pixel fades to its mean, never widens.
// The sails' record carries it in w[0] (render/boat.js writeSlot): (wear 0-1, leech amplitude m, leech Hz, 0). The rivals' records
// leave w at zero, so their cloth is untouched even where the code is compiled. Pure JS here; the WGSL is spliced into
// render/boat.js CLOTH_WGSL only when the feature is on. Tests: v2/tests/sail-wear.test.mjs.
import { smooth, clampT as clamp } from '../../../src/sim/core/math.js';

const DEG = Math.PI / 180;
// the leech: amplitude in metres at full drive (amp), extra when luffing (flap), cap; the wind's ramp (apparent, m/s); the trim's
// angle-of-attack ramp (deg: under aoa[0] the leech is slack, past aoa[1] loaded) and what a loaded leech still moves (held: a sailed
// main's stretched leech still buzzes sheeted hard);
// the buzz's frequency: hz[0] + hz[1] per m/s of apparent wind, capped at hz[2]; the share of the chord from the leech that moves (band)
export const LEECH = Object.freeze({ amp: 0.07, flap: 0.04, cap: 0.1, wind: [2.5, 9], aoa: [6, 17], held: 0.55, hz: [2.5, 0.35, 7], band: 0.14 });
// the wear: one amount (1 on, the feature's tier); the looks' strengths are in the WGSL below
export const WEAR = Object.freeze({ on: 1 });

// the leech's flutter from the physics' main: aws the apparent wind (m/s), aoa the main's angle of attack (rad, signed as the
// physics'), fill 0 luffing … 1 drawing. Returns { amp (m), hz } (out reused)
export function leechFlutter({ aws = 0, aoa = 0, fill = 1 } = {}, out = { amp: 0, hz: 0 }) {
  const L = LEECH, w = smooth(L.wind[0], L.wind[1], Math.max(0, aws));
  const loaded = smooth(L.aoa[0], L.aoa[1], Math.abs(aoa) / DEG);
  const trim = 1 - (1 - L.held) * loaded;
  const luffing = 1 - clamp(fill, 0, 1);
  out.amp = Math.min(L.cap, w * (L.amp * trim + L.flap * luffing));
  out.hz = Math.min(L.hz[2], L.hz[0] + L.hz[1] * Math.max(0, aws));
  return out;
}

// the sail record's w[0] for the player's main or jib (wear, leech amplitude, its Hz, 0); the jib's leech is short and held by its
// sheet's lead: a third of the main's. A zero record (feature off) is never written: the slot keeps its zeros
export function sailW(pose, isMain, out = new Float32Array(20)) {
  const lf = leechFlutter({ aws: pose?.apparentWind?.speed ?? 0, aoa: isMain ? (pose?.mainTopAoA ?? pose?.mainAoA ?? 0) : (pose?.jibTopAoA ?? pose?.jibAoA ?? 0), fill: isMain ? (pose?.mainTopFill ?? pose?.mainFill ?? 1) : (pose?.jibFill ?? 1) });
  out[0] = WEAR.on; out[1] = lf.amp * (isMain ? 1 : 0.35); out[2] = lf.hz; out[3] = 0;
  return out;
}

// the WGSL (module scope): the leech's displacement for clothVs, and the wear's look for clothCol. battens: the main's batten heights
// as fractions of the hoist (RIG.battens)
export const SAIL_WEAR_WGSL = (battens) => `
const LEECH_BAND = ${LEECH.band.toFixed(3)};
// the leech's flutter at the grid point (u from the luff, v up the hoist; hoistM the sail's luff, t the sim time): the offset along the
// normal (m) and its slope along the chord; w = (wear, amp, hz, 0)
fn leechWave(u: f32, v: f32, hoistM: f32, t: f32, w: vec4f, isMain: bool) -> vec2f {
  if (w.y <= 0.0) { return vec2f(0.0); }
  let k = smoothstep(1.0 - LEECH_BAND, 1.0, u);
  var held = 0.0;
  if (isMain) { ${battens.map((b) => `held = max(held, exp(-pow((v - ${b.toFixed(4)}) * 18.0, 2.0)));`).join(' ')} }
  let up = v * hoistM;
  let ph = 6.28318530718 * (up / 0.9 - t * w.z);
  let ph2 = 6.28318530718 * (up / 0.37 - t * w.z * 1.7) + 1.9;
  let s = sin(ph) * 0.7 + sin(ph2) * 0.3;
  let a = w.y * k * k * (1.0 - 0.8 * held) * smoothstep(0.02, 0.15, v) * (1.0 - smoothstep(0.93, 1.0, v));
  let dk = 2.0 * k * smoothstep(1.0 - LEECH_BAND, 1.0, u) / max(LEECH_BAND, 1e-3);   // ≈ d(k²)/du, enough for the shading's tilt
  return vec2f(a * s, w.y * dk * s * (1.0 - 0.8 * held));
}
fn wHash(p: vec2f) -> vec2f { let q = vec2u(bitcast<u32>(p.x), bitcast<u32>(p.y)); var h = q.x * 1664525u + q.y * 1013904223u; h ^= h >> 16u; h *= 2246822519u; h ^= h >> 13u; let g = h * 3266489917u; return vec2f(f32(h & 0xffffu), f32(g >> 16u)) / 65535.0; }
fn wHash1(c: vec2f) -> f32 { return wHash(c + vec2f(17.0, 59.0)).x; }
fn wNoise(p: vec2f) -> f32 {
  let i = floor(p); let f = p - i; let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(wHash1(i), wHash1(i + vec2f(1.0, 0.0)), u.x), mix(wHash1(i + vec2f(0.0, 1.0)), wHash1(i + vec2f(1.0, 1.0)), u.x), u.y);
}
// a field of short straight creases: in each cell of size cs one crease of random angle and length through a random point; the
// nearest within the 3 x 3 cells, as a coverage-true line of half-width hw (m). fw the pixel's footprint (m)
fn wCreases(p: vec2f, cs: f32, hw: f32, fw: f32, lenK: f32) -> f32 {
  let g = p / cs; let ci = floor(g); var best = 0.0;
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
    let c = ci + vec2f(f32(i), f32(j)); let r = wHash(c); let r2 = wHash(c + vec2f(91.0, 7.0));
    let o = (c + r) * cs; let ang = r2.x * 3.14159265; let d = vec2f(cos(ang), sin(ang)); let L = cs * (0.35 + 0.65 * r2.y) * lenK;
    let q = p - o; let along = clamp(dot(q, d), -L, L); let dist = length(q - d * along);
    let tip = 1.0 - smoothstep(0.6 * L, L, abs(dot(q, d)));
    let cov = clamp((hw + 0.5 * fw - dist) / max(fw, 1e-4), 0.0, 1.0) * min(1.0, 2.0 * hw / max(fw, 1e-4));
    best = max(best, cov * tip * (0.55 + 0.45 * r.x));
  } }
  return best;
}
struct Wear { tint: f32, line: f32, grime: f32, rough: f32, kink: vec2f }
// the cloth's age at (sx, h) m: chordHere the chord at this height, hoist and chordFoot the sail's; fw the footprint (m)
fn sailWear(sx: f32, h: f32, chordHere: f32, hoist: f32, chordFoot: f32, fw: f32, isMain: bool) -> Wear {
  var o: Wear;
  let p = vec2f(sx, h);
  // the fold lines where it is flaked on the boom: every 0.55-0.75 m up the main, near level, a little wavy; soft and a little dark
  let fy = h + sin(sx * 1.3 + h * 0.7) * 0.06;
  let fold = select(0.0, 1.0, isMain) * (1.0 - smoothstep(0.0, 0.012 + fw, abs(fract(fy / 0.64 + wNoise(vec2f(sx * 0.4, 3.0)) * 0.3) - 0.5) * 0.64)) * (1.0 - smoothstep(0.02, 0.06, fw));
  // the film's crinkles: two sizes, the small faded once a crease is far under a pixel
  let cr1 = wCreases(p, 0.34, 0.006, fw, 1.8);
  let cr2 = wCreases(p * vec2f(1.0, 1.3) + vec2f(3.1, 0.7), 0.21, 0.0045, fw, 1.2) * (1.0 - smoothstep(0.012, 0.035, fw));
  // the stretch lines: from the clew up into the sail and from the head down, a few long faint radials
  let aC = atan2(h, max(chordFoot - sx, 0.01)); let rC = length(vec2f(chordFoot - sx, h));
  let aH = atan2(hoist - h, max(sx, 0.01)); let rH = length(vec2f(sx, hoist - h));
  let wl = 0.004 + 0.5 * fw;
  let stC = (1.0 - smoothstep(0.0, wl / max(rC, 0.3), abs(fract(aC / 0.19 + wNoise(vec2f(rC * 0.5, 1.0)) * 0.4) - 0.5) * 0.19)) * smoothstep(0.4, 1.2, rC) * (1.0 - smoothstep(2.5, 4.5, rC));
  let stH = (1.0 - smoothstep(0.0, wl / max(rH, 0.3), abs(fract(aH / 0.23 + wNoise(vec2f(rH * 0.5, 5.0)) * 0.4) - 0.5) * 0.23)) * smoothstep(0.3, 0.9, rH) * (1.0 - smoothstep(1.8, 3.2, rH));
  let fade = 1.0 - smoothstep(0.015, 0.05, fw);   // past 5 cm a pixel the lines are their mean tone
  o.line = max(max(cr1, cr2 * 0.7), max(max(stC, stH) * 0.6 * fade, fold * 0.45));
  // the grime: soft stains at two scales, heavier along the foot (the boom, the hands), the luff's slides and the lower leech
  let n1 = wNoise(p * 0.9); let n2 = wNoise(p * 3.1 + vec2f(7.0, 2.0));
  let foot = 1.0 - smoothstep(0.0, 0.9, h); let luffE = 1.0 - smoothstep(0.0, 0.25, sx); let leechE = (1.0 - smoothstep(0.0, 0.3, chordHere - sx)) * (1.0 - smoothstep(1.0, 3.5, h));
  let slides = luffE * (1.0 - smoothstep(0.01, 0.025, abs(fract(h / 0.7) - 0.5) * 0.7)) * 0.6;
  o.grime = clamp(smoothstep(0.5, 0.85, n1 * 0.7 + n2 * 0.3) * 0.55 + foot * (0.35 + 0.5 * n2) + luffE * 0.35 + leechE * 0.45 + slides, 0.0, 1.0);
  o.tint = 0.5 + 0.5 * n1;   // the film's age varies across the panels
  o.rough = 0.16 + 0.10 * o.grime;
  // a crease is a kink in the film: tilt the shading normal across it (its sign from the crease field's gradient, cheap: the stain noise)
  o.kink = vec2f(n2 - 0.5, n1 - 0.5) * (cr1 + 0.6 * fold) * 0.5;
  return o;
}`;

// the splices into render/boat.js CLOTH_WGSL (on: the feature compiled in; off: the cloth's own lines, unchanged)
export const WEAR_WGSL = Object.freeze({
  // clothVs: the leech's offset along the normal (the player's main or jib: q.z 1 or 0; w[0] zero on a rival's record)
  pl: (on) => (on ? `  let lw = leechWave(uv.x, uv.y, M.q.x, M.p.y, M.w[0], M.q.z > 0.5 && M.q.z < 1.5);
  let pl = p + n * (a * FLUTTER * chord * w.x + lw.x);` : '  let pl = p + n * (a * FLUTTER * chord * w.x);'),
  slope: (on) => (on ? ' + lw.y / chord' : ''),
  // clothCol: the age at this point and its creases' kink in the shading normal
  n: (on) => (on ? `  let wearK = M.w[0].x; var wr: Wear; if (wearK > 0.0) { wr = sailWear(sx, h, chordHere, hoist, chordFoot, fw, isMain); }
  let n = normalize(nc + tl - tU * v.slope + (tU * wr.kink.x + tV * wr.kink.y) * wearK) * fd;` : '  let n = normalize(nc + tl - tU * v.slope) * fd;'),
  // the sailed film: dirt in the seams' stitching (rad), the creases and crinkles, the grime, a warmer duller grey, rougher; a crease
  // or a stain blocks the light through
  alb: (on) => (on ? `    a2 = a2 * (1.0 - wearK * min(rad * 0.35 + wr.line * 0.85 + wr.grime * 0.45, 0.8));
    a2 = mix(a2, a2 * vec3f(1.03, 0.99, 0.92), wearK * (0.35 + 0.4 * wr.tint));
    cr = cr + wearK * wr.rough; ct = ct * (1.0 - wearK * min(wr.line * 0.75 + wr.grime * 0.3, 0.85));
` : ''),
  // a sailed film is matte: the sky's mirror broken by the crinkles and the dirt
  mirror: (on) => (on ? ' * (1.0 - wearK * min(0.5 + 0.5 * wr.line + 0.3 * wr.grime, 0.9))' : ''),
});
