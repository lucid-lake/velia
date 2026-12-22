import { CONTACT_LIGHT } from './contactLight.js';
// The shared WGSL pieces and the tonemap/composite pass. Every shader starts with the shared Frame struct
// (v2/engine/uniforms.js) at group 0 and `diagnostic(off, derivative_uniformity)` (Cold Smoke's habit).
// HDR radiance is in a scale where a noon zenith sky is about 1 and the tonemap's exposure factor is 1 at the URL's
// exposure=6. The sky lives in render/sky.js, the water in render/water.js (M1); M0's analytic sky and plane are gone.
import { wgslStruct } from '../engine/uniforms.js';
import { AGX_WGSL } from './grade.js';
import { POST_WGSL, DITHER_WGSL } from './bloom.js';
import { PURKINJE_WGSL } from './purkinje.js';   // feat/v2-look-ponlai: the night's Purkinje shift
import { ACTION_CAM } from '../sim/actionCam.js';   // the Action camera's lens numbers (its fringe, vignette, grade)
import { WLOOK_WGSL, GRADE_WGSL, LENS_RAIN_WGSL, LENS as LENS_RAIN } from './weatherLook.js';   // the weather's look (v2/sim/weatherLook.js) and the rain on the lens

export const HEAD = `diagnostic(off, derivative_uniformity);
${wgslStruct()}
@group(0) @binding(0) var<uniform> F: Frame;
`;

// a fullscreen triangle at the far plane (M2: reversed z, so the far plane is z = 0, and the depth buffer is cleared to
// 0); the view ray is unprojected through invViewProj from the near plane (z = 1) to the far plane (z = 0). Not z = 0.5:
// that point sits only 2 near-planes out, and its world xyz in f32 (km from the origin, ulp ~1 mm) left the ray ~1° off
// at the helm's 0.08 m near plane, a per-pixel error that moved with the camera (the clouds and the sun smeared and shook)
export const FULLSCREEN = `
struct VOut { @builtin(position) pos: vec4f, @location(0) ndc: vec2f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> VOut {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var o: VOut; o.pos = vec4f(p[i], 0.0, 1.0); o.ndc = p[i]; return o;
}
fn viewDir(ndc: vec2f) -> vec3f {
  let a = F.invViewProj * vec4f(ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(ndc, 0.0, 1.0);
  return normalize(b.xyz / b.w - a.xyz / a.w);
}`;

// M5e: the clearing's rainbow (v1's src/weather/rainbow.js): the primary bow 40.7–42.4° from the antisolar point, a
// faint secondary at 50.2–53.5° with its colours reversed, a little light inside the primary, Alexander's dark band
// between; only toward the departing rain and above the horizon. light: 0–1 a channel before the strength
export const RAINBOW_WGSL = `
fn bowBand(a: f32, b: f32, x: f32) -> f32 { return smoothstep(a - 0.9, a + 0.4, x) * (1.0 - smoothstep(b - 0.4, b + 0.9, x)); }
fn bowHue(x: f32, a: f32, b: f32) -> f32 { return clamp((x - a) / (b - a), 0.0, 1.0); }
fn bowSpectrum(h: f32) -> vec3f {
  return mix(vec3f(smoothstep(0.35, 0.85, h) + smoothstep(0.0, 0.12, h) * (1.0 - smoothstep(0.12, 0.3, h)) * 0.35,
    smoothstep(0.1, 0.45, h) * (1.0 - smoothstep(0.62, 0.95, h)), (1.0 - smoothstep(0.2, 0.55, h)) * 0.9), vec3f(0.55), 0.3);
}
struct Bow { light: vec3f, alex: f32 }
fn rainbowLight(dir: vec3f, sunDir: vec3f, toRain: vec2f) -> Bow {
  let th = acos(clamp(dot(dir, -sunDir), -1.0, 1.0)) * 57.29578;   // degrees from the antisolar point
  let p = bowSpectrum(bowHue(th, 40.7, 42.4)) * bowBand(40.7, 42.4, th);
  let s2 = bowSpectrum(1.0 - bowHue(th, 50.2, 53.5)) * bowBand(50.2, 53.5, th) * 0.33;
  let inside = (1.0 - smoothstep(36.0, 41.0, th)) * smoothstep(18.0, 32.0, th) * 0.1;
  let toward = smoothstep(0.15, 0.75, dot(dir.xz / max(length(dir.xz), 1e-4), toRain / max(length(toRain), 1e-4)));
  let above = smoothstep(-0.005, 0.03, dir.y) * (1.0 - smoothstep(0.55, 0.85, dir.y));
  let w = toward * above;
  var o: Bow; o.light = (p + s2 + vec3f(inside)) * w; o.alex = smoothstep(42.4, 43.6, th) * (1.0 - smoothstep(49.0, 50.4, th)) * w; return o;
}`;

// tonemap + sRGB encode to the swap chain; exposure factor = F.params.x. The post chain (2026-11-18, render/bloom.js): the
// bloom's mip 0 added to the exposed colour before the tone curve, the dither after the grade (group 2 bindings 2 and 3). fix(v2) frame look: v1's AgX then v1's noon LUT (group 2, render/grade.js) (F.look). M5e: under a storm
// (F.storm.x) the scene is graded first, in HDR before the exposure (v1's post grade): the rainbow on what lies past
// ≈ 900 m (the scene's depth, loaded once a pixel), the storm's steel (flattened, cooler, darker), a vignette that
// closes in, the clearing's warm lift, the lightning's flash (the whole scene lit blue-white; its lift in scene light,
// scaled back at night by the exposure: F.bow.z). The depth is the scene's own target (multisampled with the scene)
export const BOW_K = 0.4;        // the bow's HDR strength per unit amount in full sun (v1: 0.45 × the hand-set sunlit level)
// feat/v2-sky-v1-grade (owner 2026-11-18: "use v1's rainbow as reference"): v1's bow stood about 1.8 × v2's over the same sky at the
// same arc second (renders/sky-v1-grade: red +55 / 255 over the deck at 262 s, v2 +38), so the bow's strength is BOW_K × BOW_V1;
// and the bow in the water (v1 had none; a real one shows on calm water under the bow): the far open water (past BOW_WATER.near m,
// the hit point on the lake's plane) takes the bow along its mirrored ray at BOW_WATER.k (the water's reflectance at a grazing look, gone by a
// look BOW_WATER.fresnel[1] (sine) down: the Fresnel term, so the near water under the boat keeps none)
export const BOW_V1 = 1.8;
export const BOW_WATER = Object.freeze({ k: 0.3, near: [40, 90], plane: 1.5, fresnel: [0.02, 0.2] });
export const FLASH_ADD = 0.27;   // the flash's lift in HDR per unit flashAdd (v1: 0.03 of its scene unit, 0.3 of a sunlit white)
// perf(v2) phone round 2: three variants, the pass picks one a frame from the same storm rows it writes (main.js):
//   'plain' (no storm: the clear days, the night) the tonemap alone, no depth bound, no grade code in the module;
//   'storm' (a storm, no bow) the grade without the rainbow's terms (with F.rain.w = 0 each was a multiply by 1 or an add
//           of 0: the same pixels) and no depth bound;
//   'bow'   (a storm while the bow shows) the full grade, the scene's depth read for the bow's distance (round 1's shader).
// The owner's iPhone read 5.1 ms for this pass at 0.62 Mpx: the Mac reads 0.017 ms for the same pass at that size, so the
// shader was never the cost (frame.js now books each pass's own share; see v2/notes/phone.md, the speed pass round 2)
export const TONEMAP_MODES = Object.freeze(['plain', 'storm', 'bow']);
// Full desktop adds paired contact samples in the same pass. Lower tiers keep the color-only path.
export const TONEMAP = (msaa = 4, mode = 'bow', { spray = false, contact = false } = {}) => `${HEAD}${FULLSCREEN}   // spray: the plain variant carries the lens's water too (the Action camera's spray drops: src/core/features.js lensSpray)
@group(1) @binding(0) var hdr: texture_2d<f32>;
@group(2) @binding(0) var tLut: texture_3d<f32>;   // fix(v2) frame look: v1's noon grade (render/grade.js), 17³, sRGB in and out
@group(2) @binding(1) var sLut: sampler;
${POST_WGSL}
@group(2) @binding(2) var tBloom: texture_2d<f32>;   // the post chain (render/bloom.js): the bloom's mip 0 (a 1 × 1 black texture where it is off)
@group(2) @binding(3) var<uniform> PO: Post;          // b.x the bloom's factor (0: none), b.y the dither in 8-bit steps (0: none), b.z the Purkinje amount (0: none), b.w its scale
${AGX_WGSL}
${DITHER_WGSL}
${PURKINJE_WGSL}
${WLOOK_WGSL}
${GRADE_WGSL}
${mode === 'plain' && !spray ? '' : LENS_RAIN_WGSL}
${mode === 'bow' || contact ? `@group(1) @binding(1) var tDepth: ${msaa > 1 ? 'texture_depth_multisampled_2d' : 'texture_depth_2d'};` : ''}
${contact ? CONTACT_LIGHT : ''}
${mode === 'bow' ? RAINBOW_WGSL : ''}
const LUMA = vec3f(0.2126, 0.7152, 0.0722);
${mode === 'plain' ? '' : `fn stormGrade(c0: vec3f, px: vec2i, ndc: vec2f) -> vec3f {
  var c = c0;
${mode === 'bow' ? `  // the depth is read only for the bow (its distance mask and direction): with no bow (F.rain.w = 0) every bow term is 0
  // and the scene pass did not store the depth (the speed pass: main.js depthStore), so it is not read at all
  var z = 0.0; if (F.rain.w > 0.0) { z = textureLoad(tDepth, px, 0); }   // reversed: 0 at the far plane (the sky)
  var far = 1.0; var dir = viewDir(ndc); var wet = 0.0;
  if (z > 0.0) {
    let w = F.invViewProj * vec4f(ndc, z, 1.0); let p = w.xyz / w.w; let dv = p - F.cam.xyz; let dl = length(dv);
    far = smoothstep(700.0, 1100.0, dl); dir = normalize(dv);
    // the far open water: a hit on the lake's plane, below the eye, past the near band (the boat and the near shore keep none)
    wet = smoothstep(${BOW_WATER.near[0].toFixed(1)}, ${BOW_WATER.near[1].toFixed(1)}, dl) * (1.0 - step(${BOW_WATER.plane.toFixed(2)}, abs(p.y))) * step(dir.y, 0.0);
  }
  let bowK = F.rain.w * ${(BOW_K * BOW_V1).toFixed(3)} * clamp(F.sun.y / 0.15, 0.0, 1.0);
  let bow = rainbowLight(dir, normalize(F.sun.xyz), F.bow.xy);
  c *= 1.0 - bow.alex * F.rain.w * 0.18 * far;
  c += bow.light * bowK * far;
  if (wet > 0.0) {   // the bow in the water: the mirrored ray's bow (its arc under the horizon, the colours in the same order)
    let wb = rainbowLight(vec3f(dir.x, -dir.y, dir.z), normalize(F.sun.xyz), F.bow.xy);
    wet *= 1.0 - smoothstep(${BOW_WATER.fresnel[0].toFixed(3)}, ${BOW_WATER.fresnel[1].toFixed(3)}, -dir.y);   // the water's reflectance: most at a grazing look, little looking down
    c *= 1.0 - wb.alex * F.rain.w * 0.18 * ${BOW_WATER.k.toFixed(2)} * wet;
    c += wb.light * bowK * ${BOW_WATER.k.toFixed(2)} * wet;
  }
` : ''}  // the storm's grade (its steel, vignette, the clearing's warmth) is the weather look's (render/weatherLook.js: the storm, rain and
  // clearing rows, after the exposure); here only the flash: the whole scene lit blue-white, its lift held at the day's level
  // Sheet lightning still fills the whole sky. A resolved channel spends
  // most of that energy in the rain and cloud instead of bleaching the view.
  let fill = select(1.0, 0.32, any(F.skyNoon.zw != vec2f(0.0)));
  return c * (vec3f(0.85, 0.92, 1.12) * (F.rain.y * 3.0 * fill) + 1.0) + vec3f(0.6, 0.68, 0.9) * (F.bow.z * ${FLASH_ADD} * fill);
}`}
fn srgb(c: vec3f) -> vec3f {
  let lo = c * 12.92;
  let hi = 1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055;
  return select(hi, lo, c <= vec3f(0.0031308));
}
// the Action camera's mild fisheye (PO.c.x = k; 0: none): a pixel at radius r (1 at the corner) shows the scene at
// r (1 + k r²) / (1 + k), so the corners stay the corners, the middle is a little larger and straight lines bow out (lensUv's twin: fisheyeAt)
fn lensUv(p: vec2f, dim: vec2f, k: f32) -> vec2f {
  if (k <= 0.0) { return p; }
  let c = dim * 0.5; let d = p - c; let r2 = dot(d, d) / dot(c, c);
  return c + d * (1.0 + k * r2) / (1.0 + k);
}
// a bilinear read of the scene (it is unfilterable): the Action lens magnifies the middle about 3x, and a nearest read there is blocks
fn bil(p: vec2f, dim: vec2f) -> vec3f {
  let f = p - 0.5; let i = vec2i(floor(f)); let t = fract(f); let hi = vec2i(dim) - vec2i(1);
  let a = textureLoad(hdr, clamp(i, vec2i(0), hi), 0).rgb; let b = textureLoad(hdr, clamp(i + vec2i(1, 0), vec2i(0), hi), 0).rgb;
  let c = textureLoad(hdr, clamp(i + vec2i(0, 1), vec2i(0), hi), 0).rgb; let d = textureLoad(hdr, clamp(i + vec2i(1, 1), vec2i(0), hi), 0).rgb;
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let dim = vec2f(textureDimensions(hdr));
  let lp = lensUv(v.pos.xy, dim, PO.c.x);
  let px = clamp(vec2i(lp), vec2i(0), vec2i(dim) - vec2i(1));
  var c = textureLoad(hdr, px, 0).rgb;
  if (PO.c.x > 0.0) { c = bil(lp, dim); }
  let ks = PO.c.y;   // the Action camera's share (0: none; PO.c.x its fisheye): its fringe, vignette and grade, all behind this one uniform branch
  let rr = dot(lp - dim * 0.5, lp - dim * 0.5) / dot(dim * 0.5, dim * 0.5);   // the fisheye's own r^2: 1 at the frame's corner
  if (ks > 0.0) {   // the faint chromatic fringe: red and blue pulled apart along the radius, more toward the edge
    let o = (lp - dim * 0.5) * (${ACTION_CAM.fx.fringe.toFixed(5)} * rr * ks); 
    c = vec3f(bil(lp + o, dim).r, c.g, bil(lp - o, dim).b);
  }
  ${mode === 'plain' && !spray ? '' : `if (WL.l0.x > 0.001) {   // rain on the lens (render/weatherLook.js): the drop's image from a displaced place, its glint and dark rim
    let lr = lensRain(v.pos.xy, dim);
    if (lr.z > 0.002) { let hi = vec2i(dim) - vec2i(1); c = mix(c, textureLoad(hdr, clamp(px + vec2i(round(lr.xy)), vec2i(0), hi), 0).rgb, lr.z); }
    c = c * (1.0 + min(lr.w, 0.0)) + vec3f(max(lr.w, 0.0) * ${LENS_RAIN.glintHdr} / max(F.params.x, 1e-6));
  }`}
  ${mode === 'plain' ? '' : mode === 'storm' ? 'c = stormGrade(c, px, v.ndc);' : 'if (F.storm.x > 0.5) { c = stormGrade(c, px, v.ndc); }'}
  // fix(v2) frame look: v1's camera (AgX, then v1's LUT at F.look.y on the encoded picture)
  // the post chain: the bloom (exposed HDR, thresholded and blurred) added before the tone curve, so a glow rolls off as the light does
  // feat/v2-look-ponlai: the night's Purkinje shift on the exposed colour, before the bloom's glow (render/purkinje.js; 0 by day)
  var e = c * F.params.x;
  ${contact ? 'e = lensResponse(e * contactLight(px,dim), rr * (1.-ks));' : ''}
  if (ks > 0.0) { e *= 1.0 - ${ACTION_CAM.fx.vignette.toFixed(3)} * ks * smoothstep(0.2, 1.0, rr); }   // the slight corner vignette (rr is 1 at the frame's corner)
  if (WL.g2.w > 0.5) { e = weatherGrade(e, v.ndc); }   // the weather's look (v2/sim/weatherLook.js): skipped at the identity (Fair)
  if (PO.b.z > 0.0) { e = purkinje(e, PO.b.w, PO.b.z); }
  var x = e + textureSampleLevel(tBloom, sLut, lp / dim, 0.0).rgb * PO.b.x;
  // Balance the sunlight before the highlights roll off. Share the same
  // weight with the lake surface, including the phone path.
  x *= mix(vec3f(1.0), vec3f(1.14, 1.045, 0.93), F.sky.y);
  var o = srgb(agx(x));
  if (F.look.y > 0.0) { o = mix(o, textureSampleLevel(tLut, sLut, clamp(o, vec3f(0.0), vec3f(1.0)) * (16.0 / 17.0) + 0.5 / 17.0, 0.0).rgb, F.look.y); }
  if (ks > 0.0) {   // the punchier, lifted grade: an S curve, more colour, the shadows a little up
    let s = o * o * (3.0 - 2.0 * o);
    o = mix(o, s, ${ACTION_CAM.fx.contrast.toFixed(3)} * ks);
    o = mix(vec3f(dot(o, LUMA)), o, 1.0 + ${ACTION_CAM.fx.sat.toFixed(3)} * ks);
    o = o * (1.0 - ${ACTION_CAM.fx.lift.toFixed(3)} * ks) + ${ACTION_CAM.fx.lift.toFixed(3)} * ks;
  }
  if (F.sky.y > 0.0) {
    let blue = smoothstep(0.026, 0.16, o.b - o.r) * (1.0 - smoothstep(0.24, 0.69, o.g));
    o += F.sky.y * blue * (1.0 - o) * vec3f(0.011, 0.103, 0.124);
    o += F.sky.y * (1.0 - o) * o * vec3f(0.125, 0.092, 0.022);
  }
  o += vec3f(dither(v.pos.xy, PO.b.y));   // the 8-bit swap chain's bands broken by a fixed ±1 LSB triangular pattern (render/bloom.js)
  return vec4f(o, 1.0);
}`;
// which variant a frame draws, from the storm rows the frame writes (sim/storm.js fillFrame: storm.x = on, rain.w = bowAmt)
// lensUv's JS twin (px in, the scene's px out): the tests read the distortion here
export function fisheyeAt(x, y, w, h, k) { if (!(k > 0)) return [x, y]; const cx = w / 2, cy = h / 2, dx = x - cx, dy = y - cy, r2 = (dx * dx + dy * dy) / (cx * cx + cy * cy), f = (1 + k * r2) / (1 + k); return [cx + dx * f, cy + dy * f]; }
export const tonemapMode = (on, bowAmt) => (!(on > 0.5) ? 'plain' : bowAmt > 0 ? 'bow' : 'storm');
