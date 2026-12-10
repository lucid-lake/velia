// The water at Halcyon's hull: one plan of her waterline and one height law, read by every draw that meets her waterline, so the
// water, the hull's livery and her contact quad agree on where the water is (a hull and a decal that each guess the water part
// from it). The water's vertex stage lifts the surface into a soft rim against her side and pushes it down under her middle (it
// is hidden there; a cell that crosses her side sees the plateau on both ends, so the line where the water cuts her hull stays on
// the plateau's height); its fragment adds a narrow lip as slope only (finer than the mesh near her), a darker band in the water's
// own light and a broken lace by her side (render/water.js); the hull reads the same height through waterAt
// (render/boat/waterline.js); her contact quad rides the rim's top (render/boatContact.js hero).
//   Her record in the frame (F.hero): her plan's centre x, z (her waterline's centre shifted to lee by her heel), her heading (the
//   contact shader's convention: starboard (cos h, sin h), the bow (sin h, -cos h)), on (1) or off (0: no rim, no band anywhere).
//   planDist(x, z, rec, halfL)   signed distance to her plan (m; < 0 under her): the contact shader's plan
//   rimAt(d)                     the water's lift over the drawn sea at distance d from her plan (m)
//   lipSlope(d)                  the narrow lip's slope along d (fragment only; dh/dd)
//   rimDer(d)                    the rim's slope along d (the shader's analytic twin; the plan's gradient: planDist's)
//   HULL_RIM_WGSL                fn heroPlanG(xz) -> (d, gradient), heroPlanD, heroNear, heroRim(xz) (0 when off or far), heroRimSlope(g)
import { DEFAULT_DIMS } from '../../../src/sim/boat/dims.js';

// her plan (render/heroContact.js reads it): halfB her waterline's half beam (m, fitted to the drawn hull's edge from a low Chase
// view); endM: m it stops short of her published waterline at each end (the counter clears the water at the transom); heelShift: m
// it moves to lee per unit sin(heel) (her flare widens the lee waterline); stern: its half beam at the transom as a share of halfB,
// drawn in from fromT of her length (the hull mesh's waterline: 1.35 m at its widest, 1.11-1.16 m at the transom)
export const HERO_PLAN = Object.freeze({ halfB: 1.25, endM: 0.15, heelShift: 0.45, stern: 0.85, fromT: 0.64 });
export const heroHalfL = (dims = DEFAULT_DIMS) => dims.HULL.lwl / 2 - HERO_PLAN.endM;
// lift: m the water climbs against her side (a soft meniscus, so the line where it meets her hull curves up to her, never a ruler
// edge on flat water); flat: m either side of her plan's edge where it holds that height (the plan sits within 0.15 m of the drawn
// hull everywhere: the cut where the water meets her stays at one height); out: m off her side where it is back on the sea; dip and
// dipD: m the water sinks under her middle, from dipD[0] to dipD[1] m inside her plan (hidden by her hull); lip: the narrow lip's
// height and fall-off (m), slope only, in the fragment; reach: m round her plan past which nothing is read (the bound)
export const HULL_RIM = Object.freeze({ lift: 0.04, flat: 0.15, out: 1.4, dip: 0.04, dipD: Object.freeze([0.6, 1.0]), lip: Object.freeze([0.02, 0.12]), reach: 2.5 });

const ss = (e0, e1, x) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return k * k * (3 - 2 * k); };
// her plan's half beam as a share of halfB at t (0 the stem, 1 the transom), for a stern share
export const planHalfBeam = (t, stern = 1) => (0.12 + 0.88 * Math.sqrt(ss(0, 0.6, t))) * (1 + (stern - 1) * ss(HERO_PLAN.fromT, 1, t));
// rec: { x, z, heading }; halfL: half her plan's length; halfB, stern: her plan's (HERO_PLAN's by default)
export function planDist(px, pz, rec, halfL, halfB = HERO_PLAN.halfB, stern = HERO_PLAN.stern) {
  const h = rec.heading, dx = px - rec.x, dz = pz - rec.z;
  const x = dx * Math.cos(h) + dz * Math.sin(h), z = -(dx * Math.sin(h) - dz * Math.cos(h));
  const t = Math.min(1, Math.max(0, (z / halfL + 1) * 0.5)), w = halfB * planHalfBeam(t, stern);
  const ez = Math.abs(z) - halfL;
  return ez > 0 ? Math.hypot(Math.max(Math.abs(x) - w, 0), ez) : Math.abs(x) - w;
}
export function rimAt(d, R = HULL_RIM) {
  if (d >= 0) return R.lift * (1 - ss(R.flat, R.out, d));
  return R.lift - (R.lift + R.dip) * ss(R.dipD[0], R.dipD[1], -d);
}
const ssd = (e0, e1, x) => { const k = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return 6 * k * (1 - k) / (e1 - e0); };
export const rimDer = (d, R = HULL_RIM) => (d >= 0 ? -R.lift * ssd(R.flat, R.out, d) : (R.lift + R.dip) * ssd(R.dipD[0], R.dipD[1], -d));
export const lipSlope = (d, R = HULL_RIM) => (d > 0 ? -(R.lip[0] / R.lip[1]) * Math.exp(-d / R.lip[1]) : 0);
// the plan's centre in the frame from the sim's pose (x, z, heading, heel)
export function heroCentre(out, pose) {
  const h = pose.heading ?? 0, sh = HERO_PLAN.heelShift * Math.sin(pose.heel ?? 0);
  out.x = pose.x + Math.cos(h) * sh; out.z = pose.z + Math.sin(h) * sh; out.heading = h;
  return out;
}

const f = (x) => x.toFixed(4);
// needs F: Frame with hero: vec4f
export const HULL_RIM_WGSL = (dims = DEFAULT_DIMS) => {
  const R = HULL_RIM, hl = heroHalfL(dims), P = HERO_PLAN;
  return `
// her plan's half beam at t (0 the stem, 1 the transom: planHalfBeam × halfB)
fn heroW(t: f32) -> f32 { return ${f(P.halfB)} * mix(0.12, 1.0, sqrt(smoothstep(0.0, 0.6, t))) * mix(1.0, ${f(P.stern)}, smoothstep(${f(P.fromT)}, 1.0, t)); }
// her plan (render/boat/hullRim.js planDist): the signed m from her waterline's plan (< 0 under her) and its gradient in the world
// (x, z): her starboard axis (cos h, sin h), her aft axis (-sin h, cos h); along her sides (sign x, -dw/dz), the taper by a difference
fn heroPlanG(xz: vec2f) -> vec3f {
  let h = F.hero.z; let c = cos(h); let s = sin(h); let d = xz - F.hero.xy;
  let x = d.x * c + d.y * s; let z = d.y * c - d.x * s;
  let t = clamp((z / ${f(hl)} + 1.0) * 0.5, 0.0, 1.0);
  let w = heroW(t);
  let ez = abs(z) - ${f(hl)};
  var gx = sign(x); var gz = 0.0; var dd = abs(x) - w;
  if (ez > 0.0) {
    let q = vec2f(max(abs(x) - w, 0.0), ez); dd = max(length(q), 1e-5);
    gx = sign(x) * q.x / dd; gz = sign(z) * q.y / dd;
  } else {
    gz = -(heroW(min(t + 0.01, 1.0)) - heroW(max(t - 0.01, 0.0))) / ((min(t + 0.01, 1.0) - max(t - 0.01, 0.0)) * ${f(2 * hl)});
  }
  return vec3f(dd, gx * c - gz * s, gx * s + gz * c);
}
fn heroPlanD(xz: vec2f) -> f32 { return heroPlanG(xz).x; }
// is xz within reach of her (the bound every read tests first; off: never)
fn heroNear(xz: vec2f) -> bool { return F.hero.w > 0.5 && dot(xz - F.hero.xy, xz - F.hero.xy) < ${f((hl + R.reach) * (hl + R.reach))}; }
// the water's lift at distance d from her plan (rimAt) and its slope along d (rimDer)
fn heroRimOf(d: f32) -> f32 {
  if (d >= 0.0) { return ${f(R.lift)} * (1.0 - smoothstep(${f(R.flat)}, ${f(R.out)}, d)); }
  return ${f(R.lift)} - ${f(R.lift + R.dip)} * smoothstep(${f(R.dipD[0])}, ${f(R.dipD[1])}, -d);
}
fn heroSsd(e0: f32, e1: f32, x: f32) -> f32 { let k = clamp((x - e0) / (e1 - e0), 0.0, 1.0); return 6.0 * k * (1.0 - k) / (e1 - e0); }
fn heroRimDer(d: f32) -> f32 {
  if (d >= 0.0) { return -${f(R.lift)} * heroSsd(${f(R.flat)}, ${f(R.out)}, d); }
  return ${f(R.lift + R.dip)} * heroSsd(${f(R.dipD[0])}, ${f(R.dipD[1])}, -d);
}
fn heroRim(xz: vec2f) -> f32 { if (!heroNear(xz)) { return 0.0; } return heroRimOf(heroPlanD(xz)); }
// the rim's and the narrow lip's slope (dh/dx, dh/dz) from heroPlanG's (d, gradient): (rimDer + lipSlope) along the gradient
fn heroRimSlope(g: vec3f) -> vec2f {
  let dl = select(0.0, -${f(R.lip[0] / R.lip[1])} * exp(-g.x / ${f(R.lip[1])}), g.x > 0.0);
  return g.yz * (heroRimDer(g.x) + dl);
}`;
};

// The water's own contact band at her side (render/water.js fs, in its light: never a sprite over it). dark: how much darker the
// water is against her (its mirror and body together), falling off over m; lace: a broken foam lace by her side, the water's noise
// against the distance (gasgiant's foam - distance, saturated), width m, at the wind's gate (calm: faint and grey, never a white
// collar; never off, as a hull always stirs the water a little; full by windM m/s); grain: the lace's noise scales (1/m) and drift;
// albedo: the lace's own grey (lit by the sky and the sun, render/water.js)
export const HULL_BAND = Object.freeze({ dark: 0.28, m: 0.45, lace: Object.freeze([0.16, 0.55]), windM: Object.freeze([1, 6]), width: 0.35, grain: Object.freeze([5.5, 13.0]), albedo: 0.6 });
export const bandAt = (d, B = HULL_BAND) => B.dark * Math.exp(-Math.max(d, 0) / B.m);
export const laceGate = (windMs, B = HULL_BAND) => B.lace[0] + (B.lace[1] - B.lace[0]) * ss(B.windM[0], B.windM[1], Math.max(0, windMs || 0));
// the lace's share at distance d (m) for a noise value n (0-1) and gate g: the noise has to clear the distance, so it breaks up
// into tufts outward and holds as a ragged edge at her side
export const laceAt = (d, n, g, B = HULL_BAND) => (d < 0 ? 0 : g * ss(0.45, 0.7, n + 0.3 - d / B.width) * (1 - ss(0.6 * B.width, 1.6 * B.width, d)));
export const HULL_BAND_WGSL = () => {
  const B = HULL_BAND;
  return `
// her contact band in the water's light (render/boat/hullRim.js bandAt, laceAt): the darkening and the lace at distance d
fn heroBand(d: f32) -> f32 { return ${f(B.dark)} * exp(-max(d, 0.0) / ${f(B.m)}); }
fn heroHash(p: vec3f) -> f32 { return fract(sin(dot(p, vec3f(127.1, 311.7, 74.7))) * 43758.5453); }
fn heroNoise(p: vec3f) -> f32 {
  let i = floor(p); let u = fract(p); let w = u * u * (3.0 - 2.0 * u);
  let a = mix(mix(heroHash(i), heroHash(i + vec3f(1.0, 0.0, 0.0)), w.x), mix(heroHash(i + vec3f(0.0, 1.0, 0.0)), heroHash(i + vec3f(1.0, 1.0, 0.0)), w.x), w.y);
  let b = mix(mix(heroHash(i + vec3f(0.0, 0.0, 1.0)), heroHash(i + vec3f(1.0, 0.0, 1.0)), w.x), mix(heroHash(i + vec3f(0.0, 1.0, 1.0)), heroHash(i + vec3f(1.0, 1.0, 1.0)), w.x), w.y);
  return mix(a, b, w.z);
}
fn heroLaceGate(w: f32) -> f32 { return ${f(B.lace[0])} + ${f(B.lace[1] - B.lace[0])} * smoothstep(${f(B.windM[0])}, ${f(B.windM[1])}, max(w, 0.0)); }
fn heroLace(xz: vec2f, d: f32, t: f32, g: f32) -> f32 {
  if (d < 0.0 || d > ${f(1.6 * B.width)}) { return 0.0; }
  let n = 0.65 * heroNoise(vec3f(xz * ${f(B.grain[0])}, t * 0.35)) + 0.35 * heroNoise(vec3f(xz * ${f(B.grain[1])} + 7.3, t * 0.8));
  return g * smoothstep(0.45, 0.7, n + 0.3 - d / ${f(B.width)}) * (1.0 - smoothstep(${f(0.6 * B.width)}, ${f(1.6 * B.width)}, d));
}`;
};
