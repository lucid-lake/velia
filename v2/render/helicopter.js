// The sightseeing helicopters' drawing (v2/sim/helicopter.js, v2/render/helicopterMesh.js): two pipelines,
//   'heli-solid'  lit, opaque: the body (one draw a helicopter: the LOD for its distance). White paint under a clear coat (the sky's
//                 mirror at a grazing view, the sun's sharp highlight), the livery's swept stripe (deep red and navy; the second
//                 helicopter the reverse), the doors' seams and handles, the cowl's louvres, the engine bay's open underside, the tail
//                 cone's rivet rows, the belly's grime and the exhaust's soot, the recesses' occlusion; the glass a real pane (Fresnel:
//                 the sky above and the lit ground below in it, a light tint) over the cabin seen through it (seats, the console, the
//                 pilot and a passenger, the far windows: ray-cast in the local frame within 260 m); the skids' dull aluminium in the
//                 cabin's shadow; the rotor head turned with the blades; the lamps' lenses (lit at night, the beacon flashing)
//   'heli-rotor'  premultiplied blend, depth-tested, no depth written: the main and the tail rotor's discs, each cut into two blades
//                 (a sharp black blade with a light tip stripe and a short blur behind it, turning by the sim's angle at 408 and 2,550
//                 rpm); their width kept to at least a pixel's worth (fwidth), so far off they fade into a faint disc
// Lit as the kayaks and the boats (render/kayaks.js COMMON: the sun, the sky light, the sky in the paint); aerial perspective as
// every far thing (finish), so a helicopter 5 km off sits in the haze.
//   const HR = createHeliRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, tier })
//   HR.update(helis, { eye, sunElevDeg })   once a frame (helis: the sim's; poses with on = false are not drawn)
//   HR.draw(pass, c)       the bodies (opaque)            HR.drawRotors(pass, c)   the discs (blended, after the sky)
import { COMMON } from './kayaks.js';
import { buildHeliMeshes, VF, SLOT, DRAW_M, lodFor, HUB, TAIL_HUB, prof } from './helicopterMesh.js';
import { poseRows } from '../sim/kayak-clip.js';
import { navLevel } from '../sim/night.js';

const REC = 4, MAX = 4;   // vec4 per record (three pose rows; rotor angle, tail angle, night, livery + 2 × the beacon's flash); records
const f = (x) => x.toFixed(4);

// the cabin's profile as a table for the shader (helicopterMesh.js prof): top, bottom, half-width, the widest line's height
const PZ0 = -2.43, PZ1 = 3.1, PN = 48;
const PROF_WGSL = `const PROF = array<vec4f, ${PN}>(${Array.from({ length: PN }, (_, i) => { const z = PZ0 + (PZ1 - PZ0) * i / (PN - 1); return `vec4f(${f(prof.top(z))}, ${f(prof.bot(z))}, ${f(prof.hw(z))}, ${f(prof.sh(z))})`; }).join(', ')});
fn profAt(z: f32) -> vec4f { let u = clamp((z - ${f(PZ0)}) / ${f(PZ1 - PZ0)}, 0.0, 1.0) * ${PN - 1}.0; let i = min(u32(u), ${PN - 2}u); return mix(PROF[i], PROF[i + 1u], u - f32(i)); }`;

const HELI_WGSL = (fs, lite = false) => `${COMMON(fs)}
const CABIN_M = ${lite ? '0.0' : '260.0'};   // m: the cabin ray-cast behind the glass within this (lite: none, the average)
@group(2) @binding(0) var<storage, read> HI: array<vec4f>;
${PROF_WGSL}
struct HV { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) lp: vec3f, @location(3) @interpolate(flat) slot: u32, @location(4) @interpolate(flat) inst: u32 }
@vertex fn vs(@location(0) pIn: vec3f, @location(1) nIn: vec3f, @location(2) slot: f32, @builtin(instance_index) ii: u32) -> HV {
  let r0 = HI[ii * ${REC}u]; let r1 = HI[ii * ${REC}u + 1u]; let r2 = HI[ii * ${REC}u + 2u];
  let sl = u32(slot + 0.5);
  var p = pIn; var n = nIn;
  if (sl == ${SLOT.head}u) {   // the rotor head turns with the blades (the disc's angle: a blade at th = -rotor)
    let a = -HI[ii * ${REC}u + 3u].x; let c = cos(a); let s = sin(a);
    p = vec3f(pIn.x * c - pIn.z * s, pIn.y, pIn.x * s + pIn.z * c); n = vec3f(nIn.x * c - nIn.z * s, nIn.y, nIn.x * s + nIn.z * c);
  }
  let p4 = vec4f(p, 1.0); let n4 = vec4f(n, 0.0);
  let wp = vec3f(dot(r0, p4), dot(r1, p4), dot(r2, p4)); let wn = vec3f(dot(r0, n4), dot(r1, n4), dot(r2, n4));
  var o: HV; o.pos = F.viewProj * vec4f(wp, 1.0); o.world = wp; o.n = wn; o.lp = p; o.slot = sl; o.inst = ii; return o;
}
fn hh3(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn hn3(p: vec3f) -> f32 {
  let i = floor(p); let fr = fract(p); let u = fr * fr * (3.0 - 2.0 * fr);
  return mix(mix(mix(hh3(i), hh3(i + vec3f(1, 0, 0)), u.x), mix(hh3(i + vec3f(0, 1, 0)), hh3(i + vec3f(1, 1, 0)), u.x), u.y),
             mix(mix(hh3(i + vec3f(0, 0, 1)), hh3(i + vec3f(1, 0, 1)), u.x), mix(hh3(i + vec3f(0, 1, 1)), hh3(i + vec3f(1, 1, 1)), u.x), u.y), u.z);
}
// a band [a, b] in t, antialiased by w
fn band(t: f32, a: f32, b: f32, w: f32) -> f32 { return smoothstep(a - w, a + w, t) * (1.0 - smoothstep(b - w, b + w, t)); }
// a thin dark line at distance d (m) of width wd, kept to its energy when under a pixel (aa: the pixel's size in m)
fn line(d: f32, wd: f32, aa: f32) -> f32 { let w = max(wd, aa); return (1.0 - smoothstep(0.0, w, abs(d))) * min(1.0, wd / aa); }
// a rounded rectangle's depth inside (m; < 0 outside) in a plane: centre c, half-size h, corner radius r
fn rrIn(p: vec2f, c: vec2f, h: vec2f, r: f32) -> f32 { let q = abs(p - c) - h + vec2f(r); return -(length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - r); }
// the environment a mirror sees: the sky above, the lit ground and lake below (the photographed glass's horizon line)
fn envAt(R: vec3f) -> vec3f {
  let sky = skyMirror(normalize(vec3f(R.x, max(R.y, 0.015), R.z)));
  let gnd = ambientAt(vec3f(0.0, 1.0, 0.0)) * vec3f(0.055, 0.07, 0.065) / PI + sunPerp() * max(normalize(F.sun.xyz).y, 0.0) * vec3f(0.05, 0.06, 0.055) / PI;
  return mix(gnd, sky, smoothstep(-0.06, 0.02, R.y));
}
// the panes (m inside the glass; < 0 on the paint): the windscreen in two halves (a centre post), the chin windows under it, the four
// doors' windows (rounded corners); P the profile at lp.z
fn zPost(y: f32) -> f32 { return -0.98 - 0.30 * smoothstep(1.55, 2.26, y); }   // the door's front edge, curving forward over the windscreen
fn yScreen(z: f32) -> f32 { return 1.13 - 0.06 * (1.0 - smoothstep(-2.3, -1.2, z)); }   // the windscreen's foot
fn paneIn(lp: vec3f, P: vec4f) -> f32 {
  let ax = abs(lp.x); let tip = length(lp.yz - vec2f(1.06, -2.43));
  var d = min(min(zPost(lp.y) - lp.z, lp.y - yScreen(lp.z)), min(ax - 0.018, tip - 0.10));
  d = max(d, min(min(-1.62 - lp.z, yScreen(lp.z) - 0.085 - lp.y), min(min(lp.y - (P.y + 0.11), ax - 0.085), tip - 0.13)));
  let side = smoothstep(0.42, 0.5, ax / max(P.z, 0.05));
  let yz = vec2f(lp.z, lp.y); let topW = P.x - 0.12;
  let fd = min(rrIn(yz, vec2f(-0.5, (0.98 + topW) * 0.5), vec2f(0.42, (topW - 0.98) * 0.5), 0.07), lp.z - (zPost(lp.y) + 0.07));
  let rd = rrIn(yz, vec2f(0.45, (1.0 + topW - 0.01) * 0.5), vec2f(0.39, (topW - 0.01 - 1.0) * 0.5), 0.14);
  d = max(d, mix(-1.0, max(fd, rd), side));
  return d;
}
// the cabin's inside, seen through the glass (local frame): boxes (centre, half-size, colour), the two torsos and the two heads
const NB = 12u;   // boxes; then the two torsos (ellipsoids)
const BX = array<vec4f, 42>(
  vec4f(0.0, 0.6, -0.75, 0.0), vec4f(0.62, 0.04, 1.75, 0.0), vec4f(0.05, 0.05, 0.055, 0.0),        // the floor (the pedals' well forward)
  vec4f(0.0, 1.45, 1.0, 0.0), vec4f(0.62, 0.85, 0.03, 0.0), vec4f(0.11, 0.11, 0.115, 0.0),         // the bulkhead behind the rear seats
  vec4f(0.32, 1.25, -0.10, 0.0), vec4f(0.21, 0.42, 0.06, 0.0), vec4f(0.27, 0.22, 0.17, 0.0),      // the front seats' backs (tan leather)
  vec4f(-0.32, 1.25, -0.10, 0.0), vec4f(0.21, 0.42, 0.06, 0.0), vec4f(0.27, 0.22, 0.17, 0.0),
  vec4f(0.32, 0.92, -0.38, 0.0), vec4f(0.21, 0.06, 0.26, 0.0), vec4f(0.27, 0.22, 0.17, 0.0),
  vec4f(-0.32, 0.92, -0.38, 0.0), vec4f(0.21, 0.06, 0.26, 0.0), vec4f(0.27, 0.22, 0.17, 0.0),
  vec4f(0.32, 1.22, 0.90, 0.0), vec4f(0.22, 0.45, 0.06, 0.0), vec4f(0.27, 0.22, 0.17, 0.0),       // the rear seats' backs
  vec4f(-0.32, 1.22, 0.90, 0.0), vec4f(0.22, 0.45, 0.06, 0.0), vec4f(0.27, 0.22, 0.17, 0.0),
  vec4f(0.0, 0.86, -1.32, 0.0), vec4f(0.12, 0.26, 0.30, 0.0), vec4f(0.025, 0.025, 0.028, 0.0),    // the centre console
  vec4f(0.0, 1.08, -1.55, 0.0), vec4f(0.36, 0.07, 0.17, 0.0), vec4f(0.02, 0.02, 0.022, 0.0),      // the instrument panel and its glare shield
  vec4f(0.32, 1.02, -0.58, 0.0), vec4f(0.15, 0.07, 0.22, 0.0), vec4f(0.10, 0.10, 0.11, 0.0),      // his legs
  vec4f(-0.32, 1.02, -0.58, 0.0), vec4f(0.15, 0.07, 0.22, 0.0), vec4f(0.16, 0.15, 0.14, 0.0),
  vec4f(0.32, 1.36, -0.27, 0.0), vec4f(0.20, 0.30, 0.13, 0.0), vec4f(0.05, 0.065, 0.11, 0.0),     // the pilot's torso (right seat, an ellipsoid): navy shirt
  vec4f(-0.32, 1.34, -0.28, 0.0), vec4f(0.19, 0.29, 0.13, 0.0), vec4f(0.42, 0.13, 0.08, 0.0),    // the passenger's (left seat): a red jacket
);
fn boxHit(o: vec3f, d: vec3f, c: vec3f, h: vec3f, nOut: ptr<function, vec3f>) -> f32 {
  let inv = 1.0 / select(d, vec3f(1e-5), abs(d) < vec3f(1e-5));
  let t0 = (c - h - o) * inv; let t1 = (c + h - o) * inv;
  let tmin = min(t0, t1); let tmax = max(t0, t1);
  let tn = max(max(tmin.x, tmin.y), tmin.z); let tf = min(min(tmax.x, tmax.y), tmax.z);
  if (tf < max(tn, 0.0)) { return 1e9; }
  if (tn == tmin.x) { *nOut = vec3f(-sign(d.x), 0.0, 0.0); } else if (tn == tmin.y) { *nOut = vec3f(0.0, -sign(d.y), 0.0); } else { *nOut = vec3f(0.0, 0.0, -sign(d.z)); }
  return select(1e9, tn, tn > 0.0);
}
fn ballHit(o: vec3f, d: vec3f, c: vec3f, r: f32) -> f32 { let oc = o - c; let b = dot(oc, d); let q = b * b - dot(oc, oc) + r * r; if (q < 0.0) { return 1e9; } let t = -b - sqrt(q); return select(1e9, t, t > 0.0); }
// the light inside: the sky through the bubble, the sun through it (the roof shades a high sun); dW the view ray (world), dL its local
fn cabin(lp: vec3f, dL: vec3f, dW: vec3f, sL: vec3f) -> vec3f {
  var t = 1e9; var nh = vec3f(0.0, 1.0, 0.0); var alb = vec3f(0.0); var hit = false;
  let o = lp + dL * 0.01;
  for (var i = 0u; i < NB; i++) { var nn = vec3f(0.0); let th = boxHit(o, dL, BX[i * 3u].xyz, BX[i * 3u + 1u].xyz, &nn); if (th < t) { t = th; nh = nn; alb = BX[i * 3u + 2u].xyz; hit = true; } }
  for (var k = 0u; k < 2u; k++) {   // the torsos: ellipsoids (shoulders, not boxes)
    let c = BX[(NB + k) * 3u].xyz; let er = BX[(NB + k) * 3u + 1u].xyz;
    let oe = (o - c) / er; let de = dL / er; let a = dot(de, de); let b = dot(oe, de); let q = b * b - a * (dot(oe, oe) - 1.0);
    if (q > 0.0) { let th = (-b - sqrt(q)) / a; if (th > 0.0 && th < t) { t = th; nh = normalize((o + dL * th - c) / (er * er)); alb = BX[(NB + k) * 3u + 2u].xyz; hit = true; } }
  }
  for (var k = 0u; k < 2u; k++) {
    let c = select(vec3f(-0.33, 1.74, -0.33), vec3f(0.32, 1.77, -0.31), k == 0u); let r = select(0.095, 0.10, k == 0u);
    let th = ballHit(o, dL, c, r);
    if (th < t) { t = th; nh = normalize(o + dL * th - c); hit = true; alb = select(vec3f(0.42, 0.29, 0.21), vec3f(0.03, 0.03, 0.032), nh.y > 0.35 || (k == 0u && abs(nh.x) > 0.8)); }   // skin; the hair and the pilot's headset
  }
  // out the far side: the far glass (the sky or the ground behind, through two panes) or the roof's lining
  let ec = vec3f(0.0, 1.40, -0.45); let er = vec3f(0.62, 0.88, 1.9);
  let oe = (o - ec) / er; let de = dL / er; let a = dot(de, de); let b = dot(oe, de); let cc = dot(oe, oe) - 1.0;
  let tex = (-b + sqrt(max(b * b - a * cc, 0.0))) / a;
  let eSky = ambientAt(vec3f(0.0, 1.0, 0.0)); let eSun = sunPerp() * (1.0 - 0.75 * smoothstep(0.55, 0.85, sL.y));
  if (!hit || t > tex) {
    let pe = o + dL * tex;
    let glass = pe.z < -1.0 || (pe.y > 1.08 && pe.y < 2.1 && pe.z < 0.86);
    // the far glass: what lies behind is mostly the shore and the hills low down (the scene is not sampled), the sky higher up
    if (glass) { let far = mix(envAt(vec3f(dW.x, -0.2, dW.z)), envAt(dW), smoothstep(0.08, 0.35, dW.y)); return far * vec3f(0.42, 0.47, 0.45); }
    return vec3f(0.10, 0.10, 0.105) / PI * (eSky * 0.35 + eSun * 0.15);
  }
  return alb / PI * (eSky * (0.16 + 0.12 * nh.y) + eSun * max(dot(nh, sL), 0.0) * 0.45);
}
// the paint: a matte base with a clear coat over it (the sky's mirror at a grazing view, the sun's sharp highlight); ao the recesses'
// sky light, sh the sun's share (self-shadow)
fn paint(world: vec3f, n: vec3f, alb: vec3f, rough: f32, cc: f32, ao: f32, sh: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * sh; let eSky0 = ambientAt(n); let eSky = mix(eSky0, vec3f(dot(eSky0, vec3f(0.2126, 0.7152, 0.0722))), KAYAK_SKY_DESAT * boatDay()) * ao;
  let diff = alb / PI * (eSun * nl + eSky);
  let nv = max(dot(n, V), 0.0); let fc = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
  let R = reflect(-V, n);
  let base = ggxSpec(n, V, s, rough, vec3f(0.04)) * eSun * (1.0 - cc);
  let coat = (envAt(R) * fc * mix(0.35, 1.0, ao) + ggxSpec(n, V, s, 0.07, vec3f(0.04)) * eSun) * cc;
  return diff * (1.0 - fc * cc) + base + coat;
}
// metal: the skids' dull aluminium, the head's steel
fn metalShade(world: vec3f, n: vec3f, alb: vec3f, rough: f32, ao: f32, sh: f32) -> vec3f {
  let V = normalize(F.cam.xyz - world); let s = normalize(F.sun.xyz); let nl = max(dot(n, s), 0.0);
  let eSun = sunPerp() * sh; let eSky = ambientAt(n) * ao;
  let R = reflect(-V, n); let fr = alb + (1.0 - alb) * pow(1.0 - max(dot(n, V), 0.0), 5.0);
  return alb * 0.25 / PI * (eSun * nl + eSky) + envAt(R) * fr * (1.0 - 0.75 * rough) * ao + ggxSpec(n, V, s, rough, alb) * eSun;
}
// the cabin's shadow on the skids and the tubes (an ellipsoid round the cabin, the sun's ray from the point)
fn cabinShadow(lp: vec3f, sL: vec3f) -> f32 {
  let ec = vec3f(0.0, 1.42, -0.5); let er = vec3f(0.64, 0.86, 1.95);
  let o = (lp - ec) / er; let d = sL / er; let a = dot(d, d); let b = dot(o, d); let c = dot(o, o) - 1.0; let q = b * b - a * c;
  if (q < 0.0) { return 1.0; }
  let t = (-b + sqrt(q)) / a; return select(1.0, 1.0 - smoothstep(-0.2, 0.25, q / a) * 0.92, t > 0.0);
}
@fragment fn fsSolid(v: HV) -> @location(0) vec4f {
  let lp = v.lp; let ib = v.inst * ${REC}u; let p3 = HI[ib + 3u];
  let r0 = HI[ib].xyz; let r1 = HI[ib + 1u].xyz; let r2 = HI[ib + 2u].xyz;
  let liv = (p3.w % 2.0) > 0.5; let beacon = p3.w > 1.5;
  let V = normalize(F.cam.xyz - v.world); let dist = length(F.cam.xyz - v.world);
  var n = normalize(v.n); if (dot(n, V) < 0.0) { n = -n; }
  let sW = normalize(F.sun.xyz); let sL = normalize(sW.x * r0 + sW.y * r1 + sW.z * r2);
  let aa = max(length(fwidth(lp)), 1e-4);   // a pixel's size on the skin (m)
  let kD = 1.0 - smoothstep(60.0, 180.0, dist);   // the fine detail (rivets, handles) up close only
  let lo = hn3(lp * 2.1); let hi = hn3(lp * 23.0);
  let trim = select(vec3f(0.36, 0.03, 0.028), vec3f(0.022, 0.05, 0.15), liv);   // the main stripe: deep red (the second: navy)
  let trim2 = select(vec3f(0.022, 0.05, 0.15), vec3f(0.36, 0.03, 0.028), liv);  // the pinstripe: navy (red)
  let white = vec3f(0.80, 0.80, 0.78);
  var col = vec3f(0.0);
  switch (v.slot) {
    case ${SLOT.body}u, ${SLOT.red}u: {
      var alb = white * (0.985 + 0.015 * hi); var ao = 1.0;
      let P = profAt(lp.z); let ax = abs(lp.x);
      let onBoom = lp.z > 2.95; let boomY = mix(1.83, 1.985, clamp((lp.z - 2.95) / 3.17, 0.0, 1.0));
      if (v.slot == ${SLOT.red}u) {
        // the fins: white, the livery's colour on their tips and their leading edges' roots
        alb = mix(alb, trim, max(smoothstep(2.50, 2.53, lp.y), 1.0 - smoothstep(1.40, 1.43, lp.y)));
      } else {
        // the livery: a broad stripe low along the cabin that sweeps up the engine bay onto the tail cone and runs along it, a
        // pinstripe over it; its nose end cut on a slant behind the chin windows
        let rise = smoothstep(0.7, 2.95, lp.z);
        let yc = mix(0.86, select(1.83, boomY, onBoom), rise); let w = mix(0.24, 0.085, smoothstep(0.7, 3.4, lp.z));
        let hwz = select(P.z, mix(0.195, 0.072, clamp((lp.z - 2.95) / 3.17, 0.0, 1.0)), onBoom);
        let sideK = smoothstep(0.5, 0.7, ax / max(hwz, 0.03));
        let front = smoothstep(-1.55, -1.45, lp.z + (lp.y - 0.74) * 0.6) * (1.0 - smoothstep(5.0, 5.15, lp.z));
        let stripe = band(lp.y, yc - w * 0.5, yc + w * 0.5, aa) * sideK * front;
        let pin = band(lp.y, yc + w * 0.5 + 0.02, yc + w * 0.5 + 0.045, aa) * sideK * front * (1.0 - smoothstep(3.6, 3.8, lp.z));
        alb = mix(alb, trim * (0.97 + 0.03 * hi), stripe); alb = mix(alb, trim2, pin);
        if (!onBoom) {
          let side = smoothstep(0.42, 0.5, ax / max(P.z, 0.05));
          // the doors' outlines (the front door's edge on the post), the aft bulkhead's seam, the engine cowl's door, the belly's seam
          let top = P.x - 0.045;
          var seam = 0.0;
          let inDoorY = band(lp.y, 0.68, top, aa);
          seam = max(seam, line(lp.z - (zPost(lp.y) - 0.01), 0.005, aa) * inDoorY * step(1.12, lp.y));
          seam = max(seam, line(lp.z + 0.02, 0.005, aa) * inDoorY);
          seam = max(seam, line(lp.z - 0.02, 0.005, aa) * inDoorY);
          seam = max(seam, line(lp.z - 0.93, 0.005, aa) * inDoorY);
          seam = max(seam, line(lp.y - 0.68, 0.005, aa) * band(lp.z, -0.98, 0.93, aa));
          seam = max(seam, line(lp.y - top, 0.005, aa) * band(lp.z, -0.98, 0.93, aa));
          let cowl = rrIn(vec2f(lp.z, lp.y), vec2f(1.75, 1.74), vec2f(0.6, 0.2), 0.06);
          seam = max(seam, line(cowl, 0.005, aa) * step(1.0, lp.z));
          seam *= side;
          seam = max(seam, line(lp.x, 0.005, aa) * step(lp.y, P.y + 0.05) * step(-1.6, lp.z));   // the belly's keel seam
          alb *= 1.0 - 0.55 * seam; ao *= 1.0 - 0.35 * seam;
          // the door handles: a dark recess with a chrome bar, aft on each door under the window
          let hd = max(rrIn(vec2f(lp.z, lp.y), vec2f(-0.17, 0.98), vec2f(0.065, 0.018), 0.012), rrIn(vec2f(lp.z, lp.y), vec2f(0.78, 0.99), vec2f(0.065, 0.018), 0.012));
          let hk = smoothstep(-aa, aa, hd) * side * kD;
          alb = mix(alb, mix(vec3f(0.03), vec3f(0.45), smoothstep(0.004, 0.009, hd)), hk);
          // the engine bay's louvres: dark slats in the cowl's door
          let lv = rrIn(vec2f(lp.z, lp.y), vec2f(1.78, 1.74), vec2f(0.3, 0.1), 0.03);
          if (lv > 0.0 && lp.z > 1.0) { let sl = 0.5 + 0.5 * sin(lp.y * 140.0); alb = mix(alb, vec3f(0.035) * (0.6 + 0.8 * sl * kD + 0.4 * (1.0 - kD)), smoothstep(0.0, 0.01, lv)); ao *= 0.8; }
          // the engine bay's open underside (the frame's steel tubes, the engine's sump in the shade): dark below the cowl's line
          let bayTop = mix(1.08, 1.40, smoothstep(1.2, 2.45, lp.z));
          let bay = rrIn(vec2f(lp.z, lp.y), vec2f(1.82, 0.9), vec2f(0.62, 1.0), 0.25) * smoothstep(bayTop + aa, bayTop - aa, lp.y) * side;
          let bayK = smoothstep(0.0, aa * 2.0, bay);
          if (bayK > 0.0) {
            let tube = max(line(lp.y - (bayTop - 0.07) + (lp.z - 1.2) * 0.1, 0.014, aa), line((lp.z - 1.4) - (bayTop - lp.y) * 0.8, 0.014, aa));
            let eng = 0.5 + 0.5 * sin(lp.z * 38.0) * smoothstep(bayTop - 0.1, bayTop - 0.25, lp.y);   // the engine's cooling fins in the shade
            alb = mix(alb, mix(vec3f(0.075, 0.075, 0.08) * (0.75 + 0.25 * eng * kD + 0.3 * lo), vec3f(0.34, 0.34, 0.35), tube * 0.7 * kD), bayK); ao *= 1.0 - 0.45 * bayK;
          }
          // the recess where the mast fairing meets the roof
          ao *= 1.0 - 0.35 * exp(-((lp.y - P.x + 0.01) / 0.03) * ((lp.y - P.x + 0.01) / 0.03)) * step(ax, 0.42) * band(lp.z, -0.75, 2.7, 0.05);
          // the belly's grime
          alb *= 1.0 - 0.18 * smoothstep(P.y + 0.16, P.y + 0.02, lp.y) * (0.6 + 0.4 * lo);
          ao *= 1.0 - 0.25 * smoothstep(P.y + 0.25, P.y, lp.y);
        } else {
          // the tail cone's rivet rows (ring frames every 0.55 m) and its seam underneath; the exhaust's soot on the right
          let fz = fract((lp.z - 3.0) / 0.55 + 0.5) - 0.5; let dz = fz * 0.55;
          let arc = atan2(lp.y - boomY, lp.x) * 0.14;
          let riv = (1.0 - smoothstep(0.004, 0.0075, length(vec2f(dz, (fract(arc / 0.03 + 0.5) - 0.5) * 0.03)))) * kD;
          alb *= 1.0 - 0.25 * max(line(dz, 0.003, aa), riv * 0.8);
          alb *= 1.0 - 0.25 * line(lp.y - (boomY - mix(0.195, 0.072, clamp((lp.z - 2.95) / 3.17, 0.0, 1.0))), 0.004, aa);
          ao *= 1.0 - 0.3 * (1.0 - smoothstep(2.95, 3.3, lp.z)) * (1.0 - smoothstep(boomY - 0.2, boomY - 0.05, lp.y));
        }
        // the exhaust's soot, from the tailpipe aft along the right side
        let soot = smoothstep(2.1, 2.5, lp.z) * (1.0 - smoothstep(2.6, 4.2, lp.z)) * smoothstep(0.1, 0.3, lp.x) * (1.0 - smoothstep(1.35, 1.85, lp.y));
        alb = mix(alb, vec3f(0.10, 0.09, 0.08), soot * (0.45 + 0.35 * lo));
        // the fin roots' recesses
        ao *= 1.0 - 0.3 * smoothstep(5.3, 5.5, lp.z) * exp(-(ax / 0.1) * (ax / 0.1)) * (1.0 - smoothstep(0.0, 0.24, abs(lp.y - boomY) - 0.04));
      }
      // the glass: the windscreen, the chin windows, the doors' windows; their black seals
      var pane = -1.0;
      if (v.slot == ${SLOT.body}u && !onBoom && lp.z < 0.95) { pane = paneIn(lp, P); }
      let pw = max(fwidth(pane), 1e-4);
      let gK = smoothstep(-pw, pw, pane);
      let sealK = smoothstep(-0.03 - pw, -0.03 + pw, pane) * (1.0 - gK);
      alb = mix(alb, vec3f(0.025, 0.025, 0.027), sealK);
      col = paint(v.world, n, alb, mix(0.42, 0.6, sealK), mix(0.75, 0.1, sealK), ao, 1.0);
      if (gK > 0.0) {
        let dW = -V; let dL = normalize(dW.x * r0 + dW.y * r1 + dW.z * r2);
        let nv = max(dot(n, V), 0.0); let fr = 0.04 + 0.96 * pow(1.0 - nv, 5.0);
        var inside = vec3f(0.02, 0.022, 0.024) * (ambientAt(vec3f(0.0, 1.0, 0.0)) / PI) * 2.0;   // far off: the cabin's average
        if (dist < CABIN_M) { inside = cabin(lp, dL, dW, sL); }
        let tint = vec3f(0.70, 0.77, 0.75);   // a light grey-green tint
        let gl = envAt(reflect(-V, n)) * fr + inside * tint * (1.0 - fr) + ggxSpec(n, V, sW, 0.03, vec3f(0.04)) * sunPerp();
        col = mix(col, gl, gK);
      }
    }
    case ${SLOT.dark}u: {   // the gearbox, the mast, the tail rotor's hub, the antenna
      col = metalShade(v.world, n, vec3f(0.06, 0.062, 0.065), 0.5, 0.8, 1.0);
    }
    case ${SLOT.head}u: {   // the rotor head: steel and black paint
      let a = select(vec3f(0.07, 0.07, 0.075), vec3f(0.42, 0.42, 0.43), lp.y > ${f(HUB.y + 0.03)} || lp.y < 2.8);
      col = metalShade(v.world, n, a, 0.38, 0.85, 1.0);
    }
    case ${SLOT.metal}u, ${SLOT.shoe}u: {   // the skids and tubes: dull aluminium (a polished strip on top); the wear shoes darker
      let sh = cabinShadow(lp + n * 0.01, sL);
      let a = select(vec3f(0.62, 0.63, 0.64) * (0.85 + 0.15 * lo), vec3f(0.18, 0.18, 0.19), v.slot == ${SLOT.shoe}u);
      col = metalShade(v.world, n, a, select(0.42, 0.6, v.slot == ${SLOT.shoe}u), mix(0.75, 1.0, smoothstep(0.2, 0.5, lp.y)), sh);
    }
    case ${SLOT.lamp}u: {   // the lamps' lenses: red, green, white; lit at night, the beacon flashing
      let red = (lp.z > 3.0 && lp.z < 4.0) || (lp.x < -0.2 && lp.z > -1.0 && lp.z < 1.0);
      let green = lp.x > 0.2 && lp.z > -1.0 && lp.z < 1.0;
      let c = select(select(vec3f(1.0, 0.95, 0.85), vec3f(0.2, 1.0, 0.45), green), vec3f(1.0, 0.12, 0.08), red);
      let on = select(1.0, select(0.0, 1.0, beacon), lp.z > 3.0 && lp.z < 4.0) * p3.z;
      col = paint(v.world, n, c * 0.35, 0.1, 1.0, 1.0, 1.0) + c * on * 40.0;
    }
    default: {}
  }
  return finish(col, v.pos.xy, v.world);
}
fn finishClear(rgb: vec3f, a: f32, px: vec2f, world: vec3f) -> vec4f { var Tair = vec3f(1.0); let inS = aerialParts(px, world, &Tair); return vec4f(rgb * Tair + inS * a, a); }
// the rotors: two blades each, angle ang (rad) turning counter-clockwise from above (the main; the tail its own way); in the disc
// at radius r and angle th, delta = how far the nearest blade has already passed (rad); the blade a sharp edge chord / r wide, a short
// blur trail behind it (a fast shutter's sweep), the faint disc between; all widened to at least a pixel (fwidth) so a far disc reads
// smooth. Returns (coverage, the sharp blade's share)
fn blades(th: f32, ang: f32, r: f32, chord: f32, trail: f32, px: f32) -> vec2f {
  let d = fract((th - ang) / ${f(Math.PI)}) * ${f(Math.PI)};
  let cw = max(chord / max(r, 0.05), px);
  let e = (chord / max(r, 0.05)) / cw * (1.0 - smoothstep(cw * 0.7, cw, d));
  let blur = 0.30 * exp(-d / trail) * min(1.0, trail / (px * 3.0));
  return vec2f(clamp(max(e * 0.97, blur), 0.0, 0.97), e);
}
@fragment fn fsRotor(v: HV) -> @location(0) vec4f {
  let lp = v.lp; let p3 = HI[v.inst * ${REC}u + 3u];
  var a = 0.0; var r = 0.0; var tipK = 0.0;
  if (v.slot == ${SLOT.rotor}u) {
    r = length(lp.xz);
    let th = atan2(lp.x, -lp.z);
    let b = blades(th, -p3.x, r, 0.262, 0.16, max(length(fwidth(lp.xz)) / max(r, 0.05), 1e-4));
    a = b.x * smoothstep(0.55, 0.62, r) * (1.0 - smoothstep(5.0, 5.03, r));
    tipK = b.y * band(r, 4.62, 4.86, 0.01);   // the tip's light stripe
    a = max(a, 0.05 * smoothstep(0.6, 1.4, r) * (1.0 - smoothstep(4.95, 5.03, r)));
  } else {
    let q = lp.yz - vec2f(${f(TAIL_HUB[1])}, ${f(TAIL_HUB[2])});
    r = length(q);
    let b = blades(atan2(q.x, q.y), p3.y, r, 0.13, 0.5, max(length(fwidth(q)) / max(r, 0.02), 1e-4));
    a = b.x * smoothstep(0.05, 0.07, r) * (1.0 - smoothstep(0.71, 0.735, r));
    tipK = b.y * band(r, 0.62, 0.70, 0.01);
    a = max(a, 0.06 * (1.0 - smoothstep(0.71, 0.735, r)));
  }
  if (a < 0.003) { discard; }
  // the blades' black paint in the sky's and the sun's light, a soft sheen off their tops; the tip stripes light grey
  let up = select(-1.0, 1.0, F.cam.y > v.world.y);
  let n = vec3f(0.0, up, 0.0); let V = normalize(F.cam.xyz - v.world); let s = normalize(F.sun.xyz);
  let alb = mix(vec3f(0.025, 0.026, 0.028), vec3f(0.55, 0.55, 0.53), tipK);
  let col = alb / PI * (ambientAt(n) + sunPerp() * max(dot(n, s), 0.0)) + ggxSpec(n, V, s, 0.35, vec3f(0.04)) * sunPerp() * 0.5;
  return finishClear(col * a, a, v.pos.xy, v.world);
}`;

export function createHeliRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa = 1, depthFormat = 'depth32float', tier = 'full' }) {
  const VX = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT;
  const mesh = buildHeliMeshes();
  const vb = device.createBuffer({ label: 'heli-mesh', size: mesh.data.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(vb, 0, mesh.data);
  const inst = new Float32Array(MAX * REC * 4);
  const ibuf = device.createBuffer({ label: 'heli-instance', size: inst.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const bgl = device.createBindGroupLayout({ label: 'heli', entries: [{ binding: 0, visibility: VX | FR, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: FR, texture: { sampleType: 'depth' } }, { binding: 3, visibility: FR, sampler: { type: 'comparison' } }, { binding: 4, visibility: FR, buffer: { type: 'uniform' } }] });
  const bg = device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: { buffer: ibuf } }, { binding: 2, resource: shadow.view }, { binding: 3, resource: shadow.sampler }, { binding: 4, resource: { buffer: shadow.buffer } }] });
  const lite = tier !== 'full', drawM = lite ? DRAW_M.lite : DRAW_M.full;
  const mod = reg.shader('heli', HELI_WGSL(frameStruct, lite));
  const vbuf = { arrayStride: VF * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }] };
  const layout = device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] });
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  reg.add('heli-solid', { layout, vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsSolid', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  reg.add('heli-rotor', { layout, vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsRotor', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  const stats = { shown: 0, lods: [], dists: [], calls: 0, triangles: 0, tier, bytes: mesh.data.byteLength };
  const shown = [], lodOf = new Map(), rows = new Float32Array(12);
  function update(helis, { eye, sunElevDeg = 90 } = {}) {
    shown.length = 0; stats.lods = []; stats.dists = [];
    if (!helis) { stats.shown = 0; return; }
    const night = navLevel(sunElevDeg);
    for (const H of helis) {
      const p = H.pose;
      if (!p?.on || shown.length >= MAX) continue;
      const d = Math.hypot(p.x - eye[0], p.y - eye[1], p.z - eye[2]);
      stats.dists.push(Math.round(d));
      if (d > drawM) { lodOf.delete(H.id); continue; }
      const lod = lodFor(d, lodOf.get(H.id) ?? null, { lite }); lodOf.set(H.id, lod);
      // the pose: yaw by the heading, pitch nose-down negative (the bow at −z rises with + pitch), bank right wing down
      poseRows({ x: p.x, y: p.y, z: p.z, yaw: -p.heading, pitch: p.pitch, roll: -p.bank }, rows);
      const k = shown.length * REC * 4;
      inst.set(rows, k);
      inst[k + 12] = p.rotor; inst[k + 13] = p.tail; inst[k + 14] = night; inst[k + 15] = (H.def?.livery ?? 0) + (p.beacon ? 2 : 0);   // the livery, the beacon's flash
      shown.push(lod); stats.lods.push(lod);
    }
    stats.shown = shown.length;
    if (shown.length) device.queue.writeBuffer(ibuf, 0, inst, 0, shown.length * REC * 4);
  }
  function draw(pass, c) {
    stats.calls = 0; stats.triangles = 0;
    if (!shown.length) return;
    pass.setPipeline(reg.get('heli-solid')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, vb);
    for (let i = 0; i < shown.length; i++) { const r = mesh.runs[shown[i]]; pass.draw(r.count, 1, r.first, i); c.calls++; c.triangles += r.count / 3; stats.calls++; stats.triangles += r.count / 3; }
  }
  function drawRotors(pass, c) {
    if (!shown.length) return;
    pass.setPipeline(reg.get('heli-rotor')); pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bg); pass.setVertexBuffer(0, vb);
    for (let i = 0; i < shown.length; i++) { const r = mesh.discRuns[shown[i]]; pass.draw(r.count, 1, r.first, i); c.calls++; c.triangles += r.count / 3; stats.calls++; stats.triangles += r.count / 3; }
  }
  return { update, draw, drawRotors, stats, mesh, HUB };
}
