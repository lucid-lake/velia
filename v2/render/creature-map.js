// The creature map's maths (render/wake.js WAKEU.cr: a small map in the wake's own buffer, after its two maps, that the water
// reads as it reads the boat's wake): rings, a V, the foam at a waterline, the slick. Tessie's (render/tessie.js, a desktop
// page: 128² over 64 m centred on her) and the osprey's strike (living/birds-splash.js: its rings and foam patch, on every
// form) write it with this one compute; one writer at a time (wake.creature.writer). Pure strings: no GPU here.
//   sources (CrU.src): the V's impulses [x, z, tau, amp] (maxK), the rings [x, z, age, amp] (maxR), the waterline's
//   cross-sections [x, z, radius, 0] (maxC), the skill waves [x, z, age, kind] [p0, p1, p2, p3] (maxS = 2 × SKILL_WAVE_MAX vec4;
//   their count in box.w: sim/tessieWaves.js). A moving body's cross-section (Tessie's) carries its heading and pace in w
//   (sim/tessie.js bodyCode: w > 0.25), and a negative radius there is her back just under the surface (−depth): the water's bulge over it
import { MX_NOISE_WGSL } from './wake.js';
import { SKILL_WAVE_MAX } from '../sim/tessieWaves.js';   // the RPG's skill waves (the swell, the inward ripples, the churn)

export const CREATURE = Object.freeze({ size: 128, extent: 64, maxK: 24, maxR: 16, maxC: 24, maxS: SKILL_WAVE_MAX * 2, rc: 0.45, r0: 0.5, dtK: 1 / 3 });
export const CREATURE_VEC4 = 2 + CREATURE.maxK + CREATURE.maxR + CREATURE.maxC + CREATURE.maxS;   // the uniform's vec4 (box, cnt, the sources)

// the creature map: rings, the V, the waterline's foam, the slick (the wake's impulse maths: render/wake.js WAKE_COMPUTE_WGSL)
export const WATER_COMPUTE_WGSL = ({ size, offset }) => `
struct CrU { box: vec4f, cnt: vec4f, src: array<vec4f, ${CREATURE.maxK + CREATURE.maxR + CREATURE.maxC + CREATURE.maxS}> }
@group(0) @binding(0) var<uniform> C: CrU;
@group(0) @binding(1) var<storage, read_write> M: array<vec2u>;
const S = ${size}u; const OFF = ${offset}u; const G = 9.81;
const NK = ${CREATURE.maxK}u; const NR = ${CREATURE.maxR}u; const NC = ${CREATURE.maxC}u;
${MX_NOISE_WGSL}
fn source(p: vec2f, at: vec2f, amp: f32, g4: f32, r02: f32, rc: f32, acc: ptr<function, vec3f>) {
  let rv = p - at; let r2 = dot(rv, rv) + r02; let r = sqrt(r2);
  let k = g4 / r2; let ph = k * r;
  let env = amp / r2 * exp(-k * rc);
  let ds = env * sin(ph) * k / r;
  *acc += vec3f(env * cos(ph), ds * rv.x, ds * rv.y);
}
fn cell0() -> f32 { return C.box.z / f32(S); }
fn bodyDec(w: f32) -> vec3f { let qi = floor(w / 8.0); let a = w - qi * 8.0 - 3.14159265 - 0.5; return vec3f(cos(a), sin(a), qi / 16.0); }
// the water a moving body shoves aside at p: (height m, foam, stir 0–1)
fn bodyH(p: vec2f, nc: u32, t: f32) -> vec3f {
  var dm = 1e9; var bi = 0u; var bb = 0.0;
  for (var i = 0u; i < nc; i++) {
    let e = C.src[NK + NR + i];
    if (e.w <= 0.25) { continue; }
    if (e.z < 0.0) {
      // her back just under the surface: the water rises over it in a low, broad boil
      let dd = -e.z; let r2 = dot(p - e.xy, p - e.xy);
      bb = max(bb, exp(-r2 / 1.1) * (1.0 - smoothstep(0.05, 0.75, dd)) * bodyDec(e.w).z);
      continue;
    }
    let d = length(p - e.xy) - e.z;
    if (d < dm) { dm = d; bi = i; }
  }
  var h = 0.06 * bb; var fo = 0.0; var st = 0.7 * bb;
  if (dm < 1e8) {
    let e = C.src[NK + NR + bi]; let fq = bodyDec(e.w); let f = fq.xy; let q = min(fq.z, 1.4);
    let rv = p - e.xy; let a = dot(rv, f); let c = dot(rv, vec2f(-f.y, f.x)); let r = max(e.z, 0.2);
    let front = smoothstep(-0.35, 0.85, a / r);
    // the bow: piled against her front face, round her flanks lower; the lee: the hole behind her, closing
    let bw = 0.3 + 0.3 * q;
    let bow = exp(-(dm / bw) * (dm / bw)) * (0.3 + 0.7 * front) * smoothstep(-0.25, 0.0, dm);
    let lee = exp(-pow((a + r + 0.5) / 0.8, 2.0)) * exp(-pow(c / max(0.9 * r, 0.35), 2.0));
    h += q * (0.175 * bow - 0.075 * lee);
    // the wash: a strip trailing back from her flanks, widening, broken into streaks fixed in the water
    let along = -a;
    let wide = r + 0.3 + 0.2 * max(along, 0.0);
    let wash = smoothstep(-0.9 * r, 0.0, along) * (1.0 - smoothstep(1.5, 4.0 + 2.0 * q, along)) * (1.0 - smoothstep(0.5, 1.0, abs(c) / wide)) * clamp(q * 1.4, 0.0, 1.0);
    let wp = vec2f(dot(p, f), dot(p, vec2f(-f.y, f.x)));
    let sn = mxNoise(vec2f(wp.x * 0.55, wp.y * 2.4) + vec2f(0.0, t * 0.05)) * 0.7 + mxNoise(p * 3.1 + vec2f(t * 0.4, 0.0)) * 0.45;
    let fade = 1.0 - smoothstep(0.0, 4.0 + 2.0 * q, max(along, 0.0));
    // (foam values under about 0.8: the water's own foam threshold then tears them into lace and flecks, never a flat white plate)
    // (torn hard: either lace (0.8 and over) or open water; a soft low value read as a smooth tinted band, salmon in the dusk light)
    fo = max(fo, wash * smoothstep(0.6, 0.85, sn + 0.3 * fade) * 0.82);
    // the collar: ragged white hard against her skin, thickest on the bow, lace farther out
    let cw = 0.4 + 0.4 * front * q + 0.3 * sn;
    let cl = (1.0 - smoothstep(0.0, cw, dm)) * smoothstep(-0.45, -0.1, dm);
    // (the map's 0.5 m cells cannot draw a thin collar: a whole one read as a flat band, salmon at dusk; only its torn patches here,
    // the froth hard against her is drawn on her skin)
    fo = max(fo, cl * smoothstep(.62, .88, sn + .12 * front) * .83 * clamp(q, .15, 1.));
    st = max(st, max(wash, 1.0 - smoothstep(0.2, 1.6, dm)));
  }
  // the boil's foam: a few bubbles welling up where she is shallow
  fo = max(fo, bb * smoothstep(0.55, 0.9, mxNoise(p * 2.3 + vec2f(-t * 0.3, t * 0.2))) * 0.8);
  return vec3f(h, fo, clamp(st, 0.0, 1.0));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= S || g.y >= S) { return; }
  let p = C.box.xy + (vec2f(g.xy) + 0.5) / f32(S) * C.box.z;
  let nk = u32(C.cnt.x); let nr = u32(C.cnt.y); let nc = u32(C.cnt.z); let t = C.cnt.w;
  let r02 = ${(CREATURE.r0 * CREATURE.r0).toFixed(3)}; let rc = ${CREATURE.rc.toFixed(3)};
  var acc = vec3f(0.0); var foam = 0.0; var rough = 0.0;
  // the V: a pressure point's impulses along her neck's path (the boat's wake, one source each)
  for (var i = 0u; i < nk; i++) {
    let e = C.src[i]; let tau = e.z;
    source(p, e.xy, e.w * tau * ${CREATURE.dtK.toFixed(4)}, tau * tau * G * 0.25, r02, rc, &acc);
    rough = max(rough, e.w * 1.6 * exp(-tau / 8.0) * (1.0 - smoothstep(0.6, 2.6, length(p - e.xy))));
  }
  // the rings: one impulse each, where she broke or left the surface; young ones carry a broken ring of foam
  for (var i = 0u; i < nr; i++) {
    let e = C.src[NK + i]; let age = max(e.z, 0.05);
    source(p, e.xy, e.w * age * 0.55, age * age * G * 0.25, r02, rc, &acc);
    let d = length(p - e.xy); let rr = 0.9 + 0.9 * age;
    let ring = (1.0 - smoothstep(0.0, 0.35 + 0.25 * age, abs(d - rr))) * (1.0 - smoothstep(0.4, 2.8, age)) * e.w;
    foam = max(foam, ring * (0.75 + 0.45 * mxNoise(p * 2.2 + vec2f(t * 0.3, 0.0))));
    rough = max(rough, e.w * exp(-age / 5.0) * (1.0 - smoothstep(rr * 0.6, rr + 1.5, d)));
  }
  // her waterline: foam where the water meets her (the union of her cross-sections at the surface), broken by the noise
  var dmin = 1e9;
  for (var i = 0u; i < nc; i++) { let e = C.src[NK + NR + i]; if (e.w > 0.25 && e.z < 0.0) { continue; } dmin = min(dmin, length(p - e.xy) - e.z); }
  // a moving body (Tessie's sources carry her heading and pace): the water she shoves aside. Each texel takes the nearest
  // crossing: a bow wave piled on its front face, the water wrapping round its flanks, the lee's hole behind it, a turbulent wash
  // trailing back (broken white streaks fixed in the water, so she swims out of them), and over her back just under the surface a
  // low boil; all of it roughens the water (no glassy calm hard against her: the slick only forms well behind)
  var stir = 0.0;
  if (nc > 0u && C.src[NK + NR].w > 0.25) {
    let e = 0.25 * cell0();
    let h0 = bodyH(p, nc, t); let hx = bodyH(p + vec2f(e, 0.0), nc, t); let hz = bodyH(p + vec2f(0.0, e), nc, t);
    acc += vec3f(h0.x, -(hx.x - h0.x) / e, -(hz.x - h0.x) / e);
    foam = max(foam, h0.y);
    stir = h0.z;
    // the stirred water's own chop: two octaves of the noise's gradient, riding a slow boil
    let pp = p * 0.85 + vec2f(t * 0.35, -t * 0.27); let n0 = mxNoise(pp);
    let gx = mxNoise(pp + vec2f(0.3, 0.0)) - n0; let gz = mxNoise(pp + vec2f(0.0, 0.3)) - n0;
    let pq = p * 1.7 - vec2f(t * 0.5, t * 0.42); let m0 = mxNoise(pq);
    let qx = mxNoise(pq + vec2f(0.2, 0.0)) - m0; let qz = mxNoise(pq + vec2f(0.0, 0.2)) - m0;
    acc += vec3f(0.0, (gx * 0.9 + qx * 0.8) * stir, (gz * 0.9 + qz * 0.8) * stir);
  }
  if (nc > 0u) {
    // broken, irregular patches that thin out away from her skin (a churned rim, never a solid collar with a hard edge)
    let n1 = mxNoise(p * 1.6 + vec2f(t * 0.25, -t * 0.4)); let n2 = mxNoise(p * 4.7 - vec2f(t * 0.6, t * 0.2));
    let edge = (1.0 - smoothstep(-0.2, 0.6 + 1.1 * n1, dmin)) * smoothstep(-0.55, -0.05, dmin);
    foam = max(foam, edge * smoothstep(0.32, 0.9, 0.55 * n1 + 0.55 * n2) * select(0.9, 0.0, C.src[NK + NR].w > 0.25));
    // the wash hard against her skin (objects round 2: without it a hump stood in clear glass): a thin, nearly whole lace of white
    // (a moving body's own collar replaces it: bodyH)
    if (C.src[NK + NR].w <= 0.25) { foam = max(foam, (1.0 - smoothstep(0.0, 0.5 + 0.35 * n2, dmin)) * smoothstep(-0.45, -0.1, dmin) * (0.55 + 0.45 * n1)); }
    rough = max(rough, (1.0 - smoothstep(0.0, 3.0, dmin)) * select(1.0, 0.0, stir > 0.0 || C.src[NK + NR].w > 0.25));
  }
  // a moving body: no calm where she churns it (the slick waits behind the wash)
  if (nc > 0u && C.src[NK + NR].w > 0.25) { rough = rough * (1.0 - smoothstep(0.05, 0.4, stir)) * smoothstep(0.5, 2.5, dmin); }
  // the RPG's skill waves (sim/tessieWaves.js): a source is two vec4, [x, z, age, kind] [p0 … p3]; acc.yz is the slope as the
  // impulses write it (minus the height's gradient)
  let ns = u32(C.box.w); let cell = C.box.z / f32(S);
  for (var i = 0u; i < ns; i++) {
    let a = C.src[NK + NR + NC + 2u * i]; let q = C.src[NK + NR + NC + 2u * i + 1u];
    let rv = p - a.xy; let d = length(rv) + 1e-4; let dir = rv / d; let age = a.z; let kind = u32(a.w + 0.5);
    if (kind == 1u) {
      // the swell: one raised crest (a hump, a shallow trough behind it) rolling out; foam torn along its top and front face
      let w = max(q.w, cell * 1.8); let rr = min(q.y, q.x * age);
      let fade = select(1.0, max(0.0, 1.0 - (q.x * age - q.y) / (q.x * 0.6)), q.x * age >= q.y);
      let A = q.z * sqrt(4.0 / max(4.0, rr)) * fade;
      let x = (d - rr) / w; let x2 = x + 1.6;
      if (abs(x) > 4.5 && abs(x2) > 3.0) { continue; }
      let e1 = exp(-x * x); let e2 = exp(-x2 * x2);
      let dh = A * (-2.0 * x * e1 + 0.7 * x2 * e2) / w;
      acc += vec3f(A * (e1 - 0.35 * e2), -dh * dir.x, -dh * dir.y);
      let n = mxNoise(p * 0.9 + dir * age * 3.0) * 0.6 + mxNoise(p * 2.6 - vec2f(age * 1.7, 0.0)) * 0.5;
      let lip = smoothstep(0.35, 0.95, e1) * (0.55 + 0.45 * smoothstep(-0.6, 0.4, x));
      let thin = fade * (1.0 - 0.4 * smoothstep(0.0, q.y, rr));
      foam = max(foam, lip * smoothstep(-0.3, 0.3, n) * thin);
      rough = max(rough, e1 * 0.3 * fade);   // a little calm on its back only: a wide slick would read as a flat pale band
    } else if (kind == 2u) {
      // the inward ripples: a short train closing in on her, no foam but a glint of specks on its crests
      let rr = max(0.0, q.x - q.y * age); let w = max(q.w, cell * 2.2);
      let x = (d - rr) / w;
      if (abs(x) > 3.5) { continue; }
      let env = exp(-0.35 * x * x) * smoothstep(0.0, 0.4, age) * smoothstep(1.0, 4.0, rr);
      let k = 6.2832 / w; let ph = (d - rr) * k;
      let dh = q.z * env * cos(ph) * k;
      acc += vec3f(q.z * env * sin(ph), -dh * dir.x, -dh * dir.y);
      foam = max(foam, env * smoothstep(0.55, 1.0, sin(ph)) * smoothstep(0.25, 0.6, mxNoise(p * 3.1 + vec2f(age, -age))) * 0.5);
      rough = max(rough, env * 0.6);
    } else if (kind == 3u) {
      // the churn: a white, boiling disc that fades over its life
      let r = q.x + q.z * age;
      if (d > r * 1.2) { continue; }
      let life = clamp(1.0 - age / max(q.w, 0.1), 0.0, 1.0);
      let m = (1.0 - smoothstep(0.5 * r, 1.15 * r, d)) * q.y * life;
      let pp = p * 1.4 + vec2f(age * 0.8, -age * 1.1);
      let n0 = mxNoise(pp); let nx = mxNoise(pp + vec2f(0.35, 0.0)) - n0; let nz = mxNoise(pp + vec2f(0.0, 0.35)) - n0;
      acc += vec3f(0.0, nx * m * 0.9, nz * m * 0.9);
      foam = max(foam, m * smoothstep(-0.25, 0.35, n0 * 0.7 + mxNoise(p * 4.3 - vec2f(age * 2.0, 0.0)) * 0.5));
      rough = max(rough, m);
    }
  }
  M[OFF + g.y * S + g.x] = vec2u(pack2x16float(acc.yz), pack2x16float(vec2f(clamp(foam, 0.0, 1.0), clamp(rough, 0.0, 1.0))));
}`;
