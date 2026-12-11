// The hang glider's drawing (render/gliderMesh.js: the wing, the frame, the wires, the harness and the helmet; render/gliderPilot.js:
// the pilot, the kayakers' figure): two pipelines in the 'glider' group, built when the activity is first picked (or with the load in a
// capture that asks for it), and the figure on the kayaks' skin pipeline.
//   'glider-solid'  lit, opaque, both faces: the sail's top surface in three panels by chord (PANELS: the muted lake-blue Dacron
//                   leading-edge panel, narrower toward the tips; the near-white film laminate over a diamond scrim; the white Dacron
//                   trailing-edge panel), the cloth sagging a little between the battens' ridges so each bay catches the light on one
//                   side and falls off on the other, a soft gloss with the sky in it, translucent against the sun (the battens, the
//                   seams and the blue panel dark through it); the navy lower surface, satin anodised tubes, the carbon basetube with
//                   its grip tape, black-coated wires, steel fittings; the harness's matte charcoal nylon with its lighter webbing and
//                   seams, the reserve's container, the full-face helmet (matte off-white, a smoked visor) on the figure's head. Worn,
//                   not new: sun fade at the nose, dust under the root, scuffed tubes. No maker's mark, no red or green
//   'glider-motes'  premultiplied, no depth written: a few pollen and dust motes lifting in a slow spiral at working thermals' bases
//                   near the eye, forward-scattering toward the sun, each at least 1.5 px with its energy kept
// The wing flexes in the vertex shader (the frame never moves): the tips rise with the load, the trailing edge twists with the weight
// shift (the low wing's edge up), the sail between the battens flattens with speed, and a small flutter at the trailing edge above
// 14 m/s. Lit as the kayaks and the boats (render/kayaks.js COMMON); aerial perspective as every far thing.
//   const R = createGliderRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, kayakRender })
//   R.update(pose, motes, count, eye, focal)   once a frame: pose { x, y, z, heading, pitch, bank, n, shift, V, t, flutter, upright } or
//                           null (nothing drawn); motes: Float32Array of (x, y, z, alpha) × count; eye and focal (px) for the figure's detail
//   R.drawSolid(pass, c)  scene.solid2      R.drawMotes(pass, c)  scene.clear      R.stats
import { COMMON } from './kayaks.js';
import { buildHangMesh, VF, SLOT, HANG, PILOT, GRIP, chordAt } from './gliderMesh.js';
import { createGliderPilotRender, proneHead } from './gliderPilot.js';
import { poseRows } from '../sim/kayak-clip.js';

export const MOTES_MAX = 160;
export const FLEX = Object.freeze({ rise: 0.10, twist: 0.06, scallop: 0.012, flutter: 0.004, flutterHz: 9, vTrim: 12.0, maxM: 0.25 });
// the top surface's panels by chord c: the leading-edge Dacron to le0 at the root and le0 − leTip at the tip, the trailing-edge Dacron
// from te; the cloth's sag between the battens (m) and the share of the sun through each cloth
export const PANELS = Object.freeze({ le0: 0.30, leTip: 0.12, te: 0.84, sagM: 0.03, transmit: Object.freeze({ film: 0.24, le: 0.16, te: 0.22, under: 0.05 }) });
const f = (x) => x.toFixed(4);
const REC = 8;   // vec4 a glider: three pose rows; (n, shift, V, t); (flutter, upright, 0, 0); the helmet's three rows in the wing frame

const GLIDER_WGSL = (fs) => `${COMMON(fs)}
@group(2) @binding(0) var<storage, read> GI: array<vec4f>;
struct GV { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) lp: vec3f, @location(3) @interpolate(flat) slot: u32, @location(4) uc: vec2f }
// the flex (m, up) at span u (−1 … 1) and chord c (0 … 1); the frame, wires and pilot (u = 0, c = 0) never move
fn flexY(u: f32, c: f32, lpx: f32) -> f32 {
  let r1 = GI[3]; let r2 = GI[4];
  let au = abs(u); let n = clamp(r1.x, 0.0, 2.2); let V = max(r1.z, 1.0);
  let rise = ${f(FLEX.rise)} * (n - 1.0) * au * au;
  let twist = ${f(FLEX.twist)} * r1.y * sign(u) * au * c;
  let bt = fract(au * ${HANG.battens}.0);
  let scal = ${f(FLEX.scallop)} * min(1.0, (${f(FLEX.vTrim)} / V) * (${f(FLEX.vTrim)} / V)) * sin(3.14159 * bt) * c;
  let flut = ${f(FLEX.flutter)} * r2.x * c * c * c * c * sin(6.28318 * (${f(FLEX.flutterHz)} * r1.w + 3.0 * u));
  return clamp(rise + twist - scal + flut, -${f(FLEX.maxM)}, ${f(FLEX.maxM)}) * step(0.0005, au + c);
}
// the pilot swings upright for a landing about the hips (k: 0 prone … 1 upright): the body turns nose-up by k × 80°, the pod's leg bag
// folds up behind the hips (the legs come out), the arms bend from the hands (fixed on the uprights) to the shoulders (with the body)
const HIPS = vec3f(${f(PILOT.hips[0])}, ${f(PILOT.hips[1])}, ${f(PILOT.hips[2])});
const SHOULDER = vec3f(${f(PILOT.shoulder[0])}, ${f(PILOT.shoulder[1])}, ${f(PILOT.shoulder[2])});
fn pilotW(p: vec3f, sl: u32) -> f32 {
  if (sl == ${SLOT.glove}u) { return 0.0; }
  if (sl == ${SLOT.strap}u) { return clamp((${f(HANG.keelY)} - p.y) / ${f(HANG.keelY - 0.07)}, 0.0, 1.0); }
  if (sl == ${SLOT.sleeve}u) {
    let sh = vec3f(sign(p.x) * SHOULDER.x, SHOULDER.y, SHOULDER.z); let hand = vec3f(sign(p.x) * ${f(GRIP[0])}, ${f(GRIP[1])}, ${f(GRIP[2])});
    let ax = sh - hand; return clamp(dot(p - hand, ax) / dot(ax, ax), 0.0, 1.0);
  }
  return 1.0;
}
fn pilotRot(q: vec3f, a: f32) -> vec3f {   // nose-up by a about the hips (x axis)
  let d = q - HIPS; let c = cos(a); let s = sin(a);
  return HIPS + vec3f(d.x, d.y * c - d.z * s, d.y * s + d.z * c);
}
fn pilotAt(p: vec3f, sl: u32) -> vec3f {
  let k = clamp(GI[4].y, 0.0, 1.0); if (k <= 0.0) { return p; }
  var q = p;
  if ((sl == ${SLOT.pod}u || sl == ${SLOT.chute}u) && q.z > HIPS.z) { q.z = HIPS.z + (q.z - HIPS.z) * (1.0 - ${f(PILOT.podFold)} * k); q.y += 0.05 * k * smoothstep(HIPS.z, HIPS.z + 0.6, p.z); }
  return pilotRot(q, k * ${f(PILOT.uprightDeg * Math.PI / 180)} * pilotW(p, sl));
}
fn pilotN(n: vec3f, p: vec3f, sl: u32) -> vec3f {
  let a = clamp(GI[4].y, 0.0, 1.0) * ${f(PILOT.uprightDeg * Math.PI / 180)} * pilotW(p, sl); let c = cos(a); let s = sin(a);
  return vec3f(n.x, n.y * c - n.z * s, n.y * s + n.z * c);
}
@vertex fn vs(@location(0) pIn: vec3f, @location(1) nIn: vec3f, @location(2) slot: f32, @location(3) uc: vec2f) -> GV {
  let r0 = GI[0]; let r1 = GI[1]; let r2 = GI[2];
  var p = pIn; var n = nIn;
  let sl = u32(slot + 0.5);
  if (sl == ${SLOT.helmet}u || sl == ${SLOT.visor}u) {   // the helmet in the head's frame, carried by the figure's head
    let p4h = vec4f(pIn, 1.0); let n4h = vec4f(nIn, 0.0);
    p = vec3f(dot(GI[5], p4h), dot(GI[6], p4h), dot(GI[7], p4h)); n = vec3f(dot(GI[5], n4h), dot(GI[6], n4h), dot(GI[7], n4h));
  } else if (sl >= ${SLOT.pod}u) { p = pilotAt(p, sl); n = pilotN(nIn, pIn, sl); }
  if (sl <= ${SLOT.under}u) {
    p.y += flexY(uc.x, uc.y, pIn.x);
    let du = 2.0 * ${f(FLEX.rise)} * (clamp(GI[3].x, 0.0, 2.2) - 1.0) * uc.x / ${f(HANG.spanM / 2)};   // the tip rise's slope across the span
    n = normalize(vec3f(n.x - du * n.y, n.y, n.z));
  }
  let p4 = vec4f(p, 1.0); let n4 = vec4f(n, 0.0);
  let wp = vec3f(dot(r0, p4), dot(r1, p4), dot(r2, p4)); let wn = vec3f(dot(r0, n4), dot(r1, n4), dot(r2, n4));
  var o: GV; o.pos = F.viewProj * vec4f(wp, 1.0); o.world = wp; o.n = wn; o.lp = p; o.slot = sl; o.uc = uc; return o;
}
fn gh(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn gn(p: vec2f) -> f32 { let i = floor(p); let fr = fract(p); let u = fr * fr * (3.0 - 2.0 * fr);
  return mix(mix(gh(i), gh(i + vec2f(1.0, 0.0)), u.x), mix(gh(i + vec2f(0.0, 1.0)), gh(i + vec2f(1.0, 1.0)), u.x), u.y); }
// a thin line at distance d of width w, kept to its energy under a pixel (aa: the pixel's size in the same units)
fn gline(d: f32, w: f32, aa: f32) -> f32 { let ww = max(w, aa); return (1.0 - smoothstep(0.0, ww, abs(d))) * min(1.0, w / max(aa, 1e-5)); }
// cloth: shadeM's fabric terms, plus the sun through it when it is lit from the other side (transmit: its share)
fn cloth(world: vec3f, n: vec3f, alb: vec3f, rough: f32, fabric: f32, transmit: f32, back: vec3f) -> vec3f {
  var col = shadeM(world, n, alb, rough, 0.0, 0.5, fabric, 0.0);
  let s = normalize(F.sun.xyz); let through = max(-dot(n, s), 0.0);
  col += back * transmit * through * sunPerp() / 3.14159;
  return col;
}
@fragment fn fsSolid(v: GV, @builtin(front_facing) ff: bool) -> @location(0) vec4f {
  var n = normalize(v.n); if (!ff) { n = -n; }
  let lp = v.lp; let au = abs(v.uc.x); let c = v.uc.y;
  let aa = max(length(fwidth(lp)), 1e-4);
  var col = vec3f(0.0);
  switch (v.slot) {
    case ${SLOT.film}u, ${SLOT.dacronLE}u, ${SLOT.dacronTE}u, ${SLOT.under}u: {
      // the battens: chordwise lines at their stations (a ridge lit, dark against the light); the seams along the panels; the scrim
      let ch = max(${f(chordAt(0))} * (1.0 - au) + ${f(HANG.tipChordM)} * au, 0.3);
      let bu = au * ${HANG.battens}.0; let bd = (fract(bu + 0.5) - 0.5) / ${HANG.battens}.0 * ${f(HANG.spanM / 2)};
      let top = v.slot == ${SLOT.film}u;
      let batten = gline(bd, 0.022, aa) * smoothstep(0.02, 0.08, c) * select(1.0, smoothstep(0.98, 0.9, c), top);   // the batten's pocket, 22 mm
      // the top surface's panel by chord, its seams where the panels meet
      let le = ${f(PANELS.le0)} - ${f(PANELS.leTip)} * au;
      var kind = v.slot;
      if (top) { kind = select(select(${SLOT.film}u, ${SLOT.dacronTE}u, c > ${f(PANELS.te)}), ${SLOT.dacronLE}u, c < le); }
      let seam = select(0.0, max(gline((c - le) * ch, 0.006, aa), gline((c - ${f(PANELS.te)}) * ch, 0.006, aa)), top);
      let sx = lp.x * 9.0 + lp.z * 9.0; let sz = lp.x * 9.0 - lp.z * 9.0;
      let scrim = (gline(fract(sx) - 0.5, 0.012, aa * 9.0) + gline(fract(sz) - 0.5, 0.012, aa * 9.0)) * 0.5 * smoothstep(12.0, 4.0, length(F.cam.xyz - v.world));
      let wearN = smoothstep(0.35, 0.0, au) * (1.0 - smoothstep(0.0, 0.25, c));   // sun fade and scuffs toward the nose
      let crinkle = 0.03 * (gn(vec2f(lp.x * 3.0, lp.z * 22.0)) - 0.5);
      // the sag between the battens: each bay a shallow trough under its two ridges, deepest aft of the camber's peak; its spanwise
      // slope tilts the normal along the wing's span (the world's way of the wing's x). Only on the sail's sunlit side: the side away
      // from the sun takes no direct light whatever its slope, so it glows evenly with the sun through it, the battens dark
      if (top) {
        let ax = normalize(vec3f(GI[0].x, GI[1].x, GI[2].x));
        let lit = smoothstep(-0.02, 0.12, dot(n, normalize(F.sun.xyz)));
        let slope = ${f(PANELS.sagM)} * 3.14159 * ${HANG.battens}.0 / ${f(HANG.spanM / 2)} * cos(3.14159 * fract(bu)) * smoothstep(0.08, 0.45, c) * (1.0 - smoothstep(0.92, 1.0, c)) * lit;
        n = normalize(n + ax * sign(v.uc.x) * slope);
      }
      var alb = vec3f(0.0); var rough = 0.4; var fabric = 0.3; var tr = 0.12;
      // the film a cool, faintly grey laminate with a gloss; the Dacron panels matte woven: the blue, and a warm white at the trailing edge
      if (kind == ${SLOT.film}u) { alb = vec3f(0.46, 0.48, 0.51) * (1.0 + crinkle) * (1.0 - 0.10 * scrim); rough = 0.16; fabric = 0.04; tr = ${f(PANELS.transmit.film)}; }
      else if (kind == ${SLOT.dacronLE}u) { alb = mix(vec3f(0.022, 0.078, 0.21), vec3f(0.06, 0.12, 0.25), 0.6 * wearN) * (1.0 + 0.5 * crinkle); rough = 0.75; fabric = 0.9; tr = ${f(PANELS.transmit.le)}; }
      else if (kind == ${SLOT.dacronTE}u) { alb = vec3f(0.68, 0.66, 0.61) * (1.0 - 0.12 * smoothstep(0.97, 1.0, c)) * (1.0 + crinkle); rough = 0.75; fabric = 0.9; tr = ${f(PANELS.transmit.te)}; }
      else { alb = vec3f(0.011, 0.014, 0.032) * (1.0 + 0.6 * smoothstep(0.25, 0.0, au) * (1.0 - c)); rough = 0.75; fabric = 0.9; tr = ${f(PANELS.transmit.under)}; }
      alb *= (1.0 - 0.15 * seam) * (1.0 - select(0.0, 0.22, top) * batten);   // the batten pockets a shade darker on the top surface
      let back = alb * (1.0 - 0.85 * batten) * (1.0 - 0.6 * seam);
      col = cloth(v.world, n, alb, rough, fabric, tr, back);
    }
    case ${SLOT.tube}u: {   // 7075 aluminium, satin anodised; worn near the corners and the hang point
      let scr = gn(vec2f(lp.y * 40.0, lp.x * 40.0 + lp.z * 40.0));
      col = metalShade(v.world, n, vec3f(0.52, 0.53, 0.55) * (0.9 + 0.15 * scr), 0.45, 1.0, 1.0);
    }
    case ${SLOT.carbon}u: {   // the carbon basetube under a clear coat; lighter matte grip tape at the hands
      let grip = smoothstep(0.30, 0.34, abs(lp.x)) * (1.0 - smoothstep(0.5, 0.54, abs(lp.x)));
      col = paint(v.world, n, mix(vec3f(0.025, 0.026, 0.028), vec3f(0.05, 0.05, 0.05), grip), mix(0.4, 0.85, grip), mix(0.6, 0.0, grip), 1.0, 1.0);
    }
    case ${SLOT.wire}u: { col = paint(v.world, n, vec3f(0.02), 0.5, 0.3, 1.0, 1.0); }
    case ${SLOT.fitting}u: { col = metalShade(v.world, n, vec3f(0.62, 0.62, 0.63), 0.3, 0.9, 1.0); }
    case ${SLOT.pod}u, ${SLOT.chute}u: {
      // matte charcoal nylon, the reserve's container a shade apart; creases along the body; the webbing: two shoulder straps down the
      // back to the hang loop, the chest strap and the leg bag's seam, a lighter grey; the zip along the side
      let crease = gn(vec2f(lp.z * 9.0, atan2(lp.y + 0.1, lp.x) * 3.0));
      let backSide = smoothstep(0.0, 0.06, lp.y + 0.09);
      let strap = gline(abs(lp.x) - 0.085, 0.022, aa) * backSide * step(lp.z, 0.22) * step(-0.40, lp.z);
      let band = max(gline(lp.z + 0.24, 0.02, aa), gline(lp.z - 0.30, 0.008, aa));
      let zip = gline(abs(lp.x) - 0.17, 0.006, aa) * (1.0 - backSide);
      var alb = select(vec3f(0.034, 0.036, 0.040), vec3f(0.050, 0.052, 0.056), v.slot == ${SLOT.chute}u) * (0.85 + 0.3 * crease);
      alb = mix(alb, vec3f(0.11, 0.115, 0.12), max(strap, band));
      alb = mix(alb, vec3f(0.015), zip);
      col = shadeM(v.world, n, alb, 0.85, 0.0, 0.15, 0.9, 0.0);
    }
    case ${SLOT.helmet}u: {   // a matte off-white shell, small scuffs low at the chin
      let scuff = gn(vec2f(lp.x * 60.0, lp.y * 60.0)) * smoothstep(0.03, -0.02, lp.y);
      col = paint(v.world, n, vec3f(0.60, 0.60, 0.58) * (1.0 - 0.12 * scuff), 0.6, 0.15, 1.0, 1.0);
    }
    case ${SLOT.visor}u: { col = paint(v.world, n, vec3f(0.01, 0.011, 0.013), 0.1, 1.0, 1.0, 1.0); }
    case ${SLOT.sleeve}u: { col = shadeM(v.world, n, vec3f(0.06, 0.09, 0.14), 0.7, 0.0, 0.6, 0.9, 0.0); }
    case ${SLOT.glove}u: { col = shadeM(v.world, n, vec3f(0.03, 0.03, 0.032), 0.65, 0.0, 0.5, 0.8, 0.0); }
    case ${SLOT.strap}u: { col = shadeM(v.world, n, vec3f(0.05, 0.05, 0.055), 0.7, 0.0, 0.4, 0.9, 0.0); }
    case ${SLOT.trouser}u: { col = shadeM(v.world, n, vec3f(0.035, 0.037, 0.04), 0.75, 0.0, 0.6, 0.9, 0.0); }
    case ${SLOT.shoe}u: { col = shadeM(v.world, n, vec3f(0.06, 0.05, 0.045), 0.6, 0.0, 0.4, 0.5, 0.0); }
    default: {}
  }
  return finish(col, v.pos.xy, v.world);
}
// the helpers the solid shader reads (the R44's paint and metal, the same terms)
fn envAt(R: vec3f) -> vec3f { return skyMirror(normalize(vec3f(R.x, max(R.y, 0.02), R.z))); }
fn paint(world: vec3f, n: vec3f, alb: vec3f, rough: f32, cc: f32, ao: f32, sh: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * sh; let eSky0 = ambientAt(n); let eSky = mix(eSky0, vec3f(dot(eSky0, vec3f(0.2126, 0.7152, 0.0722))), KAYAK_SKY_DESAT * boatDay()) * ao;
  let diff = alb / PI * (eSun * nl + eSky);
  let nv = max(dot(n, V), 0.0); let fc = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  let base = ggxSpec(n, V, s, rough, vec3f(0.04)) * eSun * (1.0 - cc);
  let coat = (envAt(reflect(-V, n)) * fc * mix(0.35, 1.0, ao) + ggxSpec(n, V, s, 0.07, vec3f(0.04)) * eSun) * cc;
  return diff * (1.0 - fc * cc) + base + coat;
}
fn metalShade(world: vec3f, n: vec3f, alb: vec3f, rough: f32, ao: f32, sh: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * sh; let eSky = ambientAt(n) * ao;
  let fr = alb + (1.0 - alb) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  return alb * 0.25 / PI * (eSun * nl + eSky) + envAt(reflect(-V, n)) * fr * (1.0 - 0.75 * rough) * ao + ggxSpec(n, V, s, rough, alb) * eSun;
}
// the motes: camera-facing quads, at least 1.5 px across with the alpha scaled to keep their energy
@group(2) @binding(1) var<storage, read> MO: array<vec4f>;
struct MV { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) a: f32, @location(2) world: vec3f }
@vertex fn vsMote(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> MV {
  let m = MO[ii]; let corner = vec2f(f32(vi & 1u) * 2.0 - 1.0, f32((vi >> 1u) & 1u) * 2.0 - 1.0);
  var cp = F.viewProj * vec4f(m.xyz, 1.0);
  let sizeM = 0.006; let rN = sizeM * 2.1445 / max(cp.w, 0.1);   // its radius on the screen (NDC, the 50° lens), at least 1.5 px
  let rMin = 3.0 * F.res.w; let r = max(rN, rMin);
  cp = vec4f(cp.xy + corner * r * cp.w * vec2f(F.res.y * F.res.z, 1.0), cp.zw);
  var o: MV; o.pos = cp; o.q = corner; o.a = m.w * min(1.0, (rN / r) * (rN / r)) * 40.0; o.world = m.xyz; return o;
}
@fragment fn fsMote(v: MV) -> @location(0) vec4f {
  let r2 = dot(v.q, v.q); if (r2 > 1.0) { discard; }
  let s = normalize(F.sun.xyz); let V = normalize(v.world - F.cam.xyz);
  let g = 0.6; let mu = dot(V, s); let hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * mu, 1.5) / 12.566;
  let a = clamp(v.a * (1.0 - r2), 0.0, 0.6);
  let rgb = vec3f(0.9, 0.82, 0.62) * sunPerp() * hg * 0.8 + ambientAt(vec3f(0.0, 1.0, 0.0)) * 0.05;
  var Tair = vec3f(1.0); let inS = aerialParts(v.pos.xy, v.world, &Tair);
  return vec4f(rgb * a * Tair + inS * a * 0.2, a);
}`;

export function createGliderRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', kayakRender = null }) {
  const VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT;
  const mesh = buildHangMesh();
  const vb = device.createBuffer({ label: 'glider-mesh', size: mesh.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vb, 0, mesh.data);
  const inst = new Float32Array(REC * 4);
  const ibuf = device.createBuffer({ label: 'glider-instance', size: inst.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const mbuf = device.createBuffer({ label: 'glider-motes', size: MOTES_MAX * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const bgl = device.createBindGroupLayout({ label: 'glider', entries: [{ binding: 0, visibility: VX | FR, buffer: { type: 'read-only-storage' } }, { binding: 1, visibility: VX, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 3, visibility: FR, sampler: { type: 'comparison' } }, { binding: 4, visibility: FR, buffer: { type: 'uniform' } }] });
  const bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: ibuf } }, { binding: 1, resource: { buffer: mbuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }] });
  const mod = reg.shader('glider', GLIDER_WGSL(frameStruct));
  const vbuf = { arrayStride: VF * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }, { shaderLocation: 3, offset: 28, format: 'float32x2' }] };
  const layout = device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] });
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  reg.add('glider-solid', { layout, vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsSolid', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  reg.add('glider-motes', { layout, vertex: { module: mod, entryPoint: 'vsMote' }, fragment: { module: mod, entryPoint: 'fsMote', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-strip' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  const pilot = createGliderPilotRender({ device, reg, sky, shadow, kayakRender });
  const stats = { shown: false, calls: 0, triangles: mesh.tris, motes: 0, bytes: mesh.data.byteLength, pilot: pilot.stats };
  const rows = new Float32Array(12), helmet = new Float32Array(12);
  let shown = false, motes = 0, figure = false;
  function update(pose, moteData = null, moteCount = 0, eye = [0, 0, 0], focal = 1000) {
    shown = !!pose && [pose.x, pose.y, pose.z, pose.heading, pose.pitch, pose.bank].every(Number.isFinite);
    stats.shown = shown;
    if (shown) {
      poseRows({ x: pose.x, y: pose.y, z: pose.z, yaw: -pose.heading, pitch: pose.pitch, roll: -pose.bank }, rows);
      inst.set(rows, 0);
      inst[12] = pose.n ?? 1; inst[13] = pose.shift ?? 0; inst[14] = pose.V ?? FLEX.vTrim; inst[15] = pose.t ?? 0;
      inst[16] = pose.flutter ?? 0; inst[17] = pose.upright ?? 0;
      const head = pilot.update(rows, pose.upright ?? 0, { eye, focal });
      figure = !!head;
      inst.set(head ?? proneHead(pose.upright ?? 0, helmet), 20);
      device.queue.writeBuffer(ibuf, 0, inst);
    } else { pilot.update(null); figure = false; }
    motes = shown && moteData ? Math.min(MOTES_MAX, moteCount) : 0;
    stats.motes = motes;
    if (motes) device.queue.writeBuffer(mbuf, 0, moteData, 0, motes * 4);
  }
  function drawSolid(pass, c) {
    stats.calls = 0;
    if (!shown) return;
    pass.setPipeline(reg.get('glider-solid')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, vb);
    const n = figure ? mesh.proxyFrom : mesh.count;   // the pilot's stand-in only while the figure is not drawn
    pass.draw(n, 1, 0, 0); c.calls++; c.triangles += n / 3; stats.calls++;
    pilot.draw(pass, c);
  }
  function drawMotes(pass, c) {
    if (!motes) return;
    pass.setPipeline(reg.get('glider-motes')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg);
    pass.draw(4, motes, 0, 0); c.calls++; c.triangles += motes * 2; stats.calls++;
  }
  return { update, drawSolid, drawMotes, stats, mesh };
}
