// The runabout's parts in the two pipelines that draw it (render/mooredCraft.js moored, render/smallCraft.js under way): one WGSL for
// the per-instance parts (shown or folded away) and the drive's tilt, and one for the materials only the runabout carries (fenders,
// rope, the outboard's paint, the stainless prop, the navigation lenses, the bimini's frame). The shared hull, deck, vinyl and canvas
// stay each pipeline's own (the moored fleet's wear).
//   instance vec4 m: (the drive's pivot y, z; its tilt in rad; flags): RB_FLAG
import { BOAT_SLOT as S } from './loft.js';
import { COWL } from './runaboutMesh.js';

// slip: fenders and dock lines; ball: the pennant; bimini up; bimini folded in its boot; tilt: the drive tilted (moored)
export const RB_FLAG = Object.freeze({ slip: 1, ball: 2, up: 4, folded: 8, tilt: 16 });
// a moored runabout's flags from her row (pure; the hash is her own number): a slip boat or a buoy boat, her bimini up, folded or off
export function rbFlags(kind, { slip, phase }) {
  const h = (phase * 13.7) % 1, up = kind === 'cruiser' ? h < 0.55 : h < 0.38, folded = !up && (kind === 'cruiser' || h < 0.78);
  return (slip ? RB_FLAG.slip : RB_FLAG.ball) | (kind === 'covered' ? 0 : up ? RB_FLAG.up : folded ? RB_FLAG.folded : 0) | RB_FLAG.tilt;
}

// what the drawn water covers (the hulls' bottoms, a sloop's fin and rudder, the drive's leg, the pontoon's tubes): drawn, not cut at
// the waterline, so a boat sits IN the clear lake, not on it. Under the surface the light runs down to the part and back up to the eye
// through Tahoe's water: the red goes first (k, 1/m), the water's own blue-green in-scatter (body, an albedo lit by the sun and the
// sky) takes its place, and nothing glints (the surface's Fresnel is the water's, drawn over it). keep: the parts drawn under the
// line; every other part is cut 4 cm under it as before.
export const SUBMERGED = Object.freeze({ k: Object.freeze([0.42, 0.075, 0.05]), body: Object.freeze([0.012, 0.085, 0.115]), cut: -0.04,
  keep: Object.freeze([S.hull, S.tube, S.leg, S.prop]) });
// m: the bimini frame's tube radius (render/runaboutMesh.js, render/boatShapes.js: 13-18 mm), the floor's reference
export const RB_TUBE_R = 0.014;
export const RB_WGSL = `
fn rbKeepUnder(sl: u32) -> bool { return ${SUBMERGED.keep.map((k) => `sl == ${k}u`).join(' || ')}; }
// the apparent depth's share for a point under the surface at w0 (the surface over it) seen from the eye: d cos(view) / (n cos(the
// refracted ray)), Snell's law at a flat surface (n 1.333): 0.75 looking straight down, falling toward 0 at a grazing view
fn apparentK(w0: vec3f) -> f32 {
  let e = F.cam.xyz - w0; let c = clamp(e.y / max(length(e), 1e-3), 0.0, 1.0);
  let sw = sqrt(1.0 - c * c) / 1.333;
  return clamp(c / (1.333 * sqrt(1.0 - sw * sw)), 0.12, 0.75);
}
// the colour col of a part dw m under the drawn water, seen along V (to the eye)
fn rbUnderwater(col: vec3f, dw: f32, V: vec3f) -> vec3f {
  if (dw <= 0.0) { return col; }
  let s = normalize(F.sun.xyz);
  let cw = sqrt(1.0 - (1.0 - V.y * V.y) / 1.777);   // the view's ray in the water (refracted: never flatter than 48.6°)
  let path = dw * (1.0 / max(s.y, 0.2) + 1.0 / max(cw, 0.66));
  let T = exp(-vec3f(${SUBMERGED.k.join(', ')}) * path);
  let body = vec3f(${SUBMERGED.body.join(', ')}) * (sunPerp() * max(s.y, 0.0) + ambientAt(vec3f(0.0, 1.0, 0.0))) / PI;
  return col * T + body * (1.0 - T);
}
struct RbV { q: vec3f, n: vec3f }
fn rbHidden(sl: u32, fl: u32) -> bool {
  if (sl == ${S.fender}u || sl == ${S.line}u) { return (fl & ${RB_FLAG.slip}u) == 0u; }
  if (sl == ${S.pennant}u) { return (fl & ${RB_FLAG.ball}u) == 0u; }
  if (sl == ${S.bimini}u || sl == ${S.biminiTube}u) { return (fl & ${RB_FLAG.up}u) == 0u; }
  if (sl == ${S.boot}u || sl == ${S.bootTube}u) { return (fl & ${RB_FLAG.folded}u) == 0u; }
  return false;
}
// a bimini's frame never thinner than a pixel and a half across: a 26-36 mm tube is under two pixels from about 15 m out, where its
// lit and shaded sides, a pixel each, trade places step by step up the slanted post and read as a striped pole. Each vertex is pushed
// out along its own normal (a tube's is radial) to that floor, and a tube two or three pixels across is shaded as one tone, its normal
// turned to the eye (the furled genoa's fix, render/mooredCraft.js). r0-r2: her pose's rows (mesh to world, × her scale)
fn rbThin(p: vec3f, n: vec3f, sl: u32, r0: vec4f, r1: vec4f, r2: vec4f) -> RbV {
  var o: RbV; o.q = p; o.n = n;
  if (sl != ${S.biminiTube}u && sl != ${S.bootTube}u) { return o; }
  let w0 = vec3f(dot(r0, vec4f(p, 1.0)), dot(r1, vec4f(p, 1.0)), dot(r2, vec4f(p, 1.0)));
  let cw = (F.viewProj * vec4f(w0, 1.0)).w; let fy = length(vec3f(F.viewProj[0][1], F.viewProj[1][1], F.viewProj[2][1]));
  let rmin = 0.75 * 2.0 * cw / (fy * F.res.y) / length(r0.xyz);
  o.q = p + n * max(rmin - ${RB_TUBE_R.toFixed(3)}, 0.0);
  let vw = normalize(F.cam.xyz - w0); let vl = vw.x * r0.xyz + vw.y * r1.xyz + vw.z * r2.xyz;
  let fl = 1.0 - smoothstep(1.5 * rmin, 3.0 * rmin, ${RB_TUBE_R.toFixed(3)});
  if (dot(vl, vl) > 1e-8) { o.n = normalize(mix(n, normalize(vl), fl)); }
  return o;
}
// the drive about its pivot (x axis), the leg swung aft and up clear of the water; a hidden part folds to a point under the hull
fn rbPose(p: vec3f, n: vec3f, sl: u32, m: vec4f) -> RbV {
  var o: RbV; o.q = p; o.n = n;
  let fl = u32(m.w + 0.5);
  if (rbHidden(sl, fl)) { o.q = vec3f(0.0, -9.0, 0.0); return o; }
  if ((fl & ${RB_FLAG.tilt}u) != 0u && (sl == ${S.cowl}u || sl == ${S.leg}u || sl == ${S.prop}u)) {
    let c = cos(m.z); let s = sin(m.z); let d = p.yz - m.xy;
    o.q = vec3f(p.x, m.x + d.x * c - d.y * s, m.y + d.x * s + d.y * c);
    o.n = vec3f(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
  }
  return o;
}
struct RbS { alb: vec3f, rough: f32, metal: f32, spK: f32 }
// an outboard's paint by the boat's own number: the cowl, its graphic band, the band's pin line, the lower cowl and leg (a black
// motor's all black and charcoal; a white or a grey one's leg a mid grey)
struct RbCowl { paint: vec3f, band: vec3f, pin: vec3f, leg: vec3f }
fn rbCowl(own: f32) -> RbCowl {
  var c: RbCowl; let k = fract(own * 7.9);
  if (k < 0.3) { c.paint = vec3f(0.016, 0.017, 0.019); c.band = vec3f(0.3, 0.31, 0.32); c.pin = vec3f(0.36, 0.05, 0.03); c.leg = vec3f(0.04, 0.041, 0.044); }
  else if (k < 0.4) { c.paint = vec3f(0.05, 0.052, 0.058); c.band = vec3f(0.018, 0.018, 0.02); c.pin = vec3f(0.3, 0.3, 0.31); c.leg = vec3f(0.03, 0.031, 0.034); }
  else if (k < 0.8) { c.paint = vec3f(0.6, 0.6, 0.58); c.band = vec3f(0.05, 0.055, 0.065); c.pin = vec3f(0.03, 0.1, 0.3); c.leg = vec3f(0.2, 0.205, 0.21); }
  else { c.paint = vec3f(0.24, 0.245, 0.25); c.band = vec3f(0.55, 0.55, 0.54); c.pin = vec3f(0.02, 0.022, 0.025); c.leg = vec3f(0.11, 0.112, 0.118); }
  return c;
}
fn rbH(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn rbN(p: vec3f) -> f32 { let i = floor(p); let u = fract(p); let s = u * u * (3.0 - 2.0 * u);
  return mix(mix(mix(rbH(i), rbH(i + vec3f(1.0, 0.0, 0.0)), s.x), mix(rbH(i + vec3f(0.0, 1.0, 0.0)), rbH(i + vec3f(1.0, 1.0, 0.0)), s.x), s.y),
             mix(mix(rbH(i + vec3f(0.0, 0.0, 1.0)), rbH(i + vec3f(1.0, 0.0, 1.0)), s.x), mix(rbH(i + vec3f(0.0, 1.0, 1.0)), rbH(i + vec3f(1.0, 1.0, 1.0)), s.x), s.y), s.z); }
// lp: the part's mesh place (the drive's before its tilt: oy its height then), wear 0..1, own: the boat's own number
fn rbSurf(sl: u32, lp: vec3f, oy: f32, wear: f32, own: f32) -> RbS {
  var r: RbS; r.alb = vec3f(0.5); r.rough = 0.5; r.metal = 0.0; r.spK = 0.6;
  switch (sl) {
    case ${S.fender}u: {   // navy marine vinyl, the moulded rib round each end, scuffed grey where it rubs the dock
      r.alb = vec3f(0.018, 0.03, 0.075) * (0.9 + 0.2 * rbN(lp * 30.0)); r.rough = 0.42; r.spK = 0.7;
      r.alb = mix(r.alb, vec3f(0.16, 0.16, 0.17), wear * 0.5 * smoothstep(0.55, 0.85, rbN(lp * vec3f(9.0, 3.0, 9.0) + vec3f(own * 11.0))));
    }
    case ${S.line}u, ${S.pennant}u: {   // double-braid nylon: sun-greyed white (the pennant navy-flecked), the braid's twill, green slime toward the ball
      let braid = abs(fract((lp.x + lp.z) * 70.0 + lp.y * 70.0) - 0.5);
      r.alb = select(vec3f(0.66, 0.64, 0.58), vec3f(0.5, 0.5, 0.48), sl == ${S.pennant}u) * (0.82 + 0.3 * braid);
      if (sl == ${S.pennant}u) { r.alb = mix(r.alb, vec3f(0.12, 0.13, 0.08), (1.0 - smoothstep(0.45, 0.75, lp.y)) * 0.7); }
      r.rough = 0.88; r.spK = 0.18;
    }
    case ${S.cowl}u: {   // the cowling's clear-coated paint (rbCowl: black, charcoal, a maker's white or grey), the wrap-round graphic band under
                         // its crown (a pale or dark band and a thin coloured pin line, no lettering), the split line's shadow at its foot; the
                         // clear coat still glossy, chalked in patches by the sun
      let c = rbCowl(own); let hs = (oy - ${COWL.y0.toFixed(3)}) / ${COWL.h.toFixed(3)};
      r.alb = c.paint * (0.95 + 0.08 * rbN(lp * 14.0));
      let band = smoothstep(0.52, 0.535, hs) * (1.0 - smoothstep(0.68, 0.695, hs));
      let pin = smoothstep(0.495, 0.505, hs) * (1.0 - smoothstep(0.515, 0.525, hs));
      r.alb = mix(mix(r.alb, c.band, band), c.pin, pin);
      r.alb *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.06, hs));   // the split line onto the lower cowl
      r.rough = mix(0.16, 0.42, wear * smoothstep(0.35, 0.8, rbN(lp * 4.0 + vec3f(own * 9.0)))); r.spK = mix(1.1, 0.7, wear);
      r.alb = mix(r.alb, r.alb * 0.85 + vec3f(0.04), wear * 0.5 * smoothstep(0.6, 1.0, rbN(lp * 2.5)));
    }
    case ${S.leg}u: {   // the lower cowl, the midsection and the gearcase in the motor's second colour (rbCowl), scaled white and slimed where
                        // the lake has sat on it
      r.alb = rbCowl(own).leg * (0.9 + 0.2 * rbN(lp * 20.0)); r.rough = 0.45; r.spK = 0.6;
      let wet = 1.0 - smoothstep(-0.02, 0.12, oy);
      r.alb = mix(r.alb, vec3f(0.17, 0.16, 0.12), wet * (0.35 + 0.4 * wear) * (0.6 + 0.4 * rbN(lp * 18.0)));
      r.alb = mix(r.alb, vec3f(0.34, 0.33, 0.3), (1.0 - smoothstep(0.0, 0.035, abs(oy - 0.04))) * 0.6 * (0.3 + wear));
    }
    case ${S.prop}u: { r.alb = vec3f(0.62, 0.62, 0.63); r.metal = 0.95; r.rough = 0.24 + 0.2 * wear; r.spK = 1.0; }   // brushed stainless, dulled
    case ${S.biminiTube}u, ${S.bootTube}u: { r.alb = vec3f(0.74, 0.75, 0.76); r.metal = 0.95; r.rough = 0.18 + 0.12 * wear; r.spK = 1.0; }
    case ${S.lensR}u: { r.alb = vec3f(0.45, 0.02, 0.015); r.rough = 0.08; r.spK = 1.2; }   // the sidelights' lenses, dark by day
    case ${S.lensG}u: { r.alb = vec3f(0.01, 0.3, 0.09); r.rough = 0.08; r.spK = 1.2; }
    case ${S.lensW}u: { r.alb = vec3f(0.8, 0.8, 0.77); r.rough = 0.1; r.spK = 1.1; }
    default: {}
  }
  return r;
}`;
