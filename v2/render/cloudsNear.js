// The near cloud march (air mode, a laptop's tier): the clouds within 4 km of the glider marched per pixel, so it flies past, under and
// through a cumulus. Four steps a frame, after the scene (render/clouds.js keeps the far clouds in the sky key):
//   depth    the scene's depth to a grid of texels (s × s pixels each, at most NEAR.pxCap texels): the farthest of the block's samples,
//            as a distance from the eye (a 4× multisampled depth has no resolve in WebGPU, so a pass reads every sample)
//   march    one texel in four a frame (a 2 × 2 pattern): a ray from the eye to the nearer of the scene and the hand-over, through the
//            ONE density the key reads (clouds.js CLOUD_SHARED_WGSL), the near march's share 1 − handW(t); empty air at 48 m steps
//            on the thermal map's coverage, 30 m steps in it, both short within NEAR.inside.rangeM of the eye; a base made ragged
//            with hanging scud (NEAR.scud); round an eye inside a cloud, veils with lanes of clear air and the light scattered many
//            times (NEAR.inside: bright white, brighter toward the sun, the sky and the lake through the gaps); a sun-ward light march of NEAR.light's taps (the first ones through the
//            eroded density, so each lobe shades the next), three scattering octaves (Wrenninge 2015), a three-lobe Henyey-Greenstein
//            phase, the sky above and the ground below by height in the cloud (a dark flat base, a lit crown)
//   resolve  the other three texels reprojected from the last frame by the cloud's distance (a ray's mean depth), clamped to the
//            range of the fresh samples round them (no ghost behind the wing), the marched texels folded into their history
//   composite a full-size pass onto the frame's resolved colour before the bloom and the tone map: the 3 × 3 nearest texels weighted
//            by a tent (NEAR.upsampleR texels wide) × depth likeness to the pixel's own depth, hidden where the cloud lies behind the scene
//   createCloudsNear({ device, reg, frameBGL, frameBG, U, frameStruct, sky, clouds, graph, counts }) → { frame, update, encode, stats, active }
import { STORM_BASE_WGSL } from './stormBase.js';
import { STORM_COLOUR_WGSL, ATMO_WGSL, TRANS_READ, NIGHT_SKY_WGSL } from './sky.js';
import { CLOUD_STRUCT } from './cloud-read.js';
import { CLOUD_SHARED_WGSL, NOISE_WGSL } from './clouds.js';
import { nightFloor } from './sky.js';
import { BANK_LIMIT, cloudBanks } from '../sim/cloudBanks.js';
import { BANK_WGSL } from './cloudBanks.js';
import { cloudHistoryCut, NEAR, nearSize, phaseTexel, jitter, noiseShift, lightTaps, insideTaps } from '../sim/cloudsNear.js';

const TEX = globalThis.GPUTextureUsage ?? { COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 };
const BUF = globalThis.GPUBufferUsage ?? { COPY_DST: 8, UNIFORM: 64 };
const STAGE = globalThis.GPUShaderStage ?? { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
const FINE = NEAR.fine, IN = NEAR.inside;

// the grid's uniform: last frame's view-projection, a: the grid (qw, qh) and the frame (fw, fh), b: the texel drawn this frame (x, y),
// the ray's offset, the texel's size in pixels s, c: 1 once a history exists, the frame's shift of the offsets' noise pattern (texels), zw: wind displacement since the preceding frame (m)
// banks.xy hold the local bank count and thermal march flag. centres are xyz plus opacity.
const NEAR_STRUCT = `struct NearU { prevVP: mat4x4f, a: vec4f, b: vec4f, c: vec4f, banks: vec4f, centres: array<vec4f, ${BANK_LIMIT}> }`;
const NEAR_FLOATS = 32 + BANK_LIMIT * 4;

// the frame pixel p (its centre) to clip space, and the eye's ray through it (render/shaders.js viewDir: the far plane's point, f32-safe)
const RAY_WGSL = `
fn pxNdc(p: vec2f, fw: vec2f) -> vec2f { return vec2f(p.x / fw.x * 2.0 - 1.0, 1.0 - p.y / fw.y * 2.0); }
fn rayOf(ndc: vec2f) -> vec3f {
  let a = F.invViewProj * vec4f(ndc, 1.0, 1.0);
  let b = F.invViewProj * vec4f(ndc, 0.0, 1.0);
  return normalize(b.xyz / b.w - a.xyz / a.w);
}
fn distAt(ndc: vec2f, z: f32) -> f32 { let w = F.invViewProj * vec4f(ndc, z, 1.0); return distance(w.xyz / w.w, F.cam.xyz); }`;
const FAR_M = 1e5;   // the distance of a pixel with no scene: the sky

// --- the finer shape tile, once at load: four Worley octaves (the same inverted Worley as the 64³ tile's detail), one a channel ---
export const FINE_BAKE_WGSL = `${CLOUD_STRUCT}
@group(0) @binding(0) var<uniform> CL: CloudU;
@group(0) @binding(1) var outF: texture_storage_3d<rgba8unorm, write>;
${NOISE_WGSL}
@compute @workgroup_size(4, 4, 4) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (any(g >= vec3u(${FINE.side}u))) { return; }
  let q = vec3f(g) / ${FINE.side}.0; let seed = u32(CL.f.x) + 61u;
  textureStore(outF, vec3i(g), vec4f(
    worley(q * ${FINE.periods[0]}.0, ${FINE.periods[0]}, seed), worley(q * ${FINE.periods[1]}.0, ${FINE.periods[1]}, seed + 1u),
    worley(q * ${FINE.periods[2]}.0, ${FINE.periods[2]}, seed + 2u), worley(q * ${FINE.periods[3]}.0, ${FINE.periods[3]}, seed + 3u)));
}`;

// --- the depth to the grid: one thread a texel ---
export const DEPTH_WGSL = (frameStruct, msaa) => `${frameStruct}
@group(0) @binding(0) var<uniform> F: Frame;
${NEAR_STRUCT}
@group(1) @binding(0) var tDepth: ${msaa > 1 ? 'texture_depth_multisampled_2d' : 'texture_depth_2d'};
@group(1) @binding(1) var<uniform> NU: NearU;
@group(1) @binding(2) var outQ: texture_storage_2d<r32float, write>;
${RAY_WGSL}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy);
  if (q.x >= i32(NU.a.x) || q.y >= i32(NU.a.y)) { return; }
  let s = i32(NU.b.w); let top = vec2i(NU.a.zw) - vec2i(1);
  var zMin = 1.0; var at = q * s;
  // reversed depth: 0 is the far plane, so the farthest sample is the smallest value
  for (var j = 0; j < s; j++) { for (var i = 0; i < s; i++) {
    let p = min(q * s + vec2i(i, j), top);
    for (var k = 0; k < ${msaa}; k++) {
      let z = textureLoad(tDepth, p, ${msaa > 1 ? 'k' : '0'});
      if (z < zMin) { zMin = z; at = p; }
    }
  } }
  var d = ${FAR_M}.0;
  if (zMin > 0.0) { d = distAt(pxNdc(vec2f(at) + 0.5, NU.a.zw), zMin); }
  textureStore(outQ, q, vec4f(d, 0.0, 0.0, 0.0));
}`;

// Keep just one density call in the light loop. Shader compilers inline that
// whole storm profile and thermal spline for every statically expanded tap.
const outside = lightTaps(), inside = insideTaps();
const lightSamples = [...outside, ...inside.taps].map(({ at, len, fine }) =>
  `vec3f(${at.toFixed(2)}, ${len.toFixed(2)}, ${fine ? '1.0' : '0.0'})`).join(',\n    ');

// --- the march: one thread a texel, only the frame's one in four draw ---
export const MARCH_WGSL = (frameStruct) => `${frameStruct}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${CLOUD_STRUCT}
${NEAR_STRUCT}
@group(1) @binding(0) var<uniform> CL: CloudU;
@group(1) @binding(1) var tNoise: texture_3d<f32>;
@group(1) @binding(2) var tWeather: texture_2d<f32>;
@group(1) @binding(3) var sRep: sampler;
@group(1) @binding(4) var tT: texture_2d<f32>;
@group(1) @binding(5) var tV: texture_2d<f32>;
@group(1) @binding(6) var sLin: sampler;
@group(1) @binding(7) var sView: sampler;
struct Light { sky: vec4f, sun: vec4f }
@group(1) @binding(8) var<storage, read> LIGHT: Light;
@group(1) @binding(9) var tTherm: texture_2d<f32>;
@group(1) @binding(10) var tFine: texture_3d<f32>;
@group(1) @binding(11) var<uniform> NU: NearU;
@group(1) @binding(12) var tQD: texture_2d<f32>;
@group(1) @binding(13) var outL: texture_storage_2d<rgba16float, write>;
@group(1) @binding(14) var outD: texture_storage_2d<r32float, write>;
${TRANS_READ}
${NIGHT_SKY_WGSL}
${CLOUD_SHARED_WGSL}
${RAY_WGSL}
const EMPTY_STEP = ${NEAR.emptyStepM}.0; const STEP0 = ${NEAR.cloudStepM}.0; const STEPK = ${NEAR.cloudStepGrow};
const MAX_IT = ${NEAR.maxIter}; const MAX_CLOUD = ${NEAR.maxCloudSteps}; const FINE_M = ${FINE.spanM}.0;
const FINE_FADE = vec2f(${FINE.fadeM[0]}.0, ${FINE.fadeM[1]}.0);
const WARP_M = ${NEAR.wisp.warpM}.0; const CROWN = vec2f(${NEAR.wisp.crownFrom}, ${NEAR.wisp.crownTo});
const AMB = vec3f(${NEAR.ambient.base}, ${NEAR.ambient.crown}, ${NEAR.ambient.curve});
const IN_EYE = vec2f(${IN.eyeD[0]}, ${IN.eyeD[1]}); const IN_R = vec2f(${IN.rangeM[0]}.0, ${IN.rangeM[1]}.0); const IN_VEIL = vec2f(${IN.veil[0]}, ${IN.veil[1]});
const IN_THIN = ${IN.thin}; const IN_CLEAR = vec2f(${IN.clearM[0]}.0, ${IN.clearM[1]}.0); const IN_STEP = ${IN.stepM}.0; const IN_FIRST = vec2f(${IN.firstM}.0, ${IN.stepGrow});
const GLOW = vec4f(${IN.glow.sun}, ${IN.glow.toSun}, ${IN.glow.depth}, ${IN.glow.sky}); const GLOW_POW = ${IN.glow.lobe}.0; const GLOW_W = vec2f(${IN.glow.far}, ${IN.glow.out});
const SCUD = vec3f(${NEAR.scud.dropM}.0, ${NEAR.scud.bandM}.0, ${NEAR.scud.cellM}.0);
// the veil noise of the last erodeNear call (0 a lane of clear air .. 1 a veil): the march cuts the cloud round an eye inside it by this
var<private> veilN: f32;
// the ragged base: a sample low in the cloud reads the density a little above or below itself (sim scudLift), so the flat base
// undulates and scud hangs under it; gone with the fine tile's fade, so the far key's flat base meets it at the hand-over
fn scudLift(p: vec3f, t: f32) -> f32 {
  let k = (1.0 - smoothstep(FINE_FADE.x, FINE_FADE.y, t)) * (1.0 - smoothstep(0.0, SCUD.y, p.y - CL.b.z));
  if (k <= 0.0) { return 0.0; }
  let q = (p.xz - vec2f(CL.c.x, CL.c.y)) / SCUD.z;
  let n = textureSampleLevel(tFine, sRep, vec3f(q.x, 0.31, q.y) / ${FINE.periods[0]}.0, 0.0);
  let v = n.r * 0.6 + n.g * 0.4;
  return (smoothstep(${NEAR.scud.bias}, ${NEAR.scud.bias + 0.3}, v) - ${NEAR.scud.up} * (1.0 - smoothstep(${NEAR.scud.bias - 0.3}, ${NEAR.scud.bias}, v))) * SCUD.x * k;
}
// coverage under p: a thermal cloud's, the storm cell's, or the weather map's far deck (faded in past THERM_FADE); empty air takes the long step
fn occupied(p: vec3f) -> bool {
  let tc = textureSampleLevel(tTherm, sLin, (p.xz - CL.i.yz) / THERM_M + 0.5, 0.0).r * CL.i.w;
  let far = smoothstep(THERM_FADE.x, THERM_FADE.y, length(p.xz - CL.i.yz));
  return tc > 0.0 || far > 0.0 || shelfAt(p) > 0.0 || cellAt(p) * step(0.001, CL.d.w + CL.e.x) > 0.0;
}
// the key's erosion and, within the fine tile's fade, the finer Worley octaves: wisps the wing passes, not a blur. The fine tile is read
// at a spot swirled by its own coarsest octaves (a domain warp), so the rim frays into curls rather than cells; the edge rule (sim
// wispEdge) keeps the rim soft low in the cloud and firm on the crown
fn erodeNear(b: Base, t: f32) -> f32 {
  let e = erode(b);
  let k = 1.0 - smoothstep(FINE_FADE.x, FINE_FADE.y, t);
  veilN = 1.0;
  if (k <= 0.0 || e <= 0.0) { return e; }
  let uq = (b.q + vec3f(0.0, CL.c.z * 2.0, 0.0)) / FINE_M;
  let w = textureSampleLevel(tFine, sRep, uq * 0.37, 0.0);
  let f = textureSampleLevel(tFine, sRep, uq + (w.rgb - 0.5) * (WARP_M / FINE_M), 0.0);
  let fd = f.r * 0.4 + f.g * 0.3 + f.b * 0.2 + f.a * 0.1;
  veilN = f.r * 0.45 + f.g * 0.55;
  let fm = mix(fd, 1.0 - fd, clamp(b.he * 4.0, 0.0, 1.0));
  let low = 1.0 - smoothstep(0.0, SCUD.y / CL.b.w, b.h);   // the base's band frays harder: scud and hanging wisps, not a slab
  let r0 = clamp(e - (fm - 0.4) * ${NEAR.fine.amp} * k * (1.0 + ${NEAR.scud.fray} * low), 0.0, 1.0);
  let r = mix(r0, smoothstep(${NEAR.scud.firm[0]}, ${NEAR.scud.firm[1]}, r0), low * k * ${NEAR.scud.firmK});
  let crown = smoothstep(CROWN.x, CROWN.y, b.he);
  return mix(r, clamp((r - 0.14) / 0.5, 0.0, 1.0), crown * ${NEAR.fine.edge} * k);
}
// the optical depth toward the sun from p (sim/cloudsNear.js lightTaps, sunOd): each tap longer than the last (Schneider and Vos 2015),
// the first through the eroded density, so a lobe shades its neighbour and the cloud's dark side is modelled, not flat
// Inside the cloud, the first span uses local density followed by two
// coarse taps. Outside, march the full set. Each row is distance, span, erosion.
fn sunOdNear(p: vec3f, s: vec3f, t: f32, d0: f32, immersed: bool) -> f32 {
  let taps = array(
    ${lightSamples});
  let first = select(0, ${outside.length}, immersed);
  let end = select(${outside.length}, ${outside.length + inside.taps.length}, immersed);
  var od = select(0.0, d0 * ${inside.own.toFixed(2)}, immersed);
  for (var i = first; i < end; i++) {
    let tap = taps[i];
    let b = baseDensity(p + s * tap.x);
    var density = b.d;
    if (tap.z > 0.0) { density = erodeNear(b, t); }
    od += density * tap.y;
  }
  return od;
}
fn ign(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy);
  if (q.x >= i32(NU.a.x) || q.y >= i32(NU.a.y)) { return; }
  if ((q.x & 1) != i32(NU.b.x) || (q.y & 1) != i32(NU.b.y)) { return; }
  let ndc = pxNdc((vec2f(q) + 0.5) * NU.b.w, NU.a.zw);
  let dir = rayOf(ndc);
  let ro = F.cam.xyz;
  let sceneD = textureLoad(tQD, q, 0).r;
  var L = vec3f(0.0); var T = 1.0; var tSum = 0.0;
  let th0 = CL.b.w; let base = CL.b.z; let top = base + th0 + CL.e.x;
  // the slab along the ray, up or down (the key's own rule), its floor lowered by the scud's drop
  let dy = select(max(dir.y, 1e-5), dir.y, dir.y < -1e-5);
  let tBase = (base - CL.j.y - SCUD.x - ro.y) / dy; let tTop = (top - ro.y) / dy;
  var tNear = max(min(tBase, tTop), 0.0); var tFar = max(tBase, tTop);
  if (ro.y > base - CL.j.y - SCUD.x && ro.y < top) { tNear = 0.0; }
  // the eye's own immersion (sim immersion): 0 in clear air, 1 in the cloud
  let eyeIn = smoothstep(IN_EYE.x, IN_EYE.y, baseDensity(ro).d);
  let tEnd = min(min(tFar, sceneD), CL.h.z + ${NEAR.blendM}.0);
  if (tEnd > tNear) {
    var li = litBase(ro, cellAt(ro + dir * tNear));
    let s = li.s; let c = dot(dir, s);
    let dens = CL.e.z;
    // within the inside range of the eye the steps are short, in a cloud and in the air before it: a ray that crosses a few tens of
    // metres of a veil takes several samples of it, not one or none by its start's luck (a weave at the veil's edge in a moving view)
    // (the noise's own pattern moves each frame, NU.c.y: one fixed pattern, only shifted in value, showed through a thin veil as a weave)
    var t = tNear + fract(ign(vec2f(q) + NU.c.y) + NU.b.z) * mix(max(IN_FIRST.x, min(tNear * IN_FIRST.y, IN_STEP)), EMPTY_STEP, smoothstep(IN_R.x, IN_R.y, tNear));
    let clear = mix(vec2f(0.0, 20.0), IN_CLEAR, eyeIn);
    var nC = 0;
    var refined = false;
    var nextHalf = 0.0;
    for (var it = 0; it < MAX_IT; it++) {
      if (t >= tEnd || T < 0.01 || nC >= MAX_CLOUD) { break; }
      let p = ro + dir * t;
      let far = smoothstep(IN_R.x, IN_R.y, t);
      let inStep = max(IN_FIRST.x, min(t * IN_FIRST.y, IN_STEP));   // from the eye the steps grow with the distance: the first veils weigh most
      if (!occupied(p)) { nextHalf = 0.0; t += mix(2.0 * inStep, EMPTY_STEP, far); continue; }
      nC++;
      // round an eye inside the cloud it is cut to veils with lanes of clearer air between (sim veilCut)
      let inK = eyeIn * (1.0 - far);
      let dt = mix(inStep, STEP0, far) + t * STEPK;
      var segment = min(select(dt, nextHalf, nextHalf > 0.0), tEnd - t);
      nextHalf = 0.0;
      let b = baseDensity(p + vec3f(0.0, scudLift(p, t), 0.0));
      var d = 0.0;
      if (b.d > 0.0) {
        d = erodeNear(b, t) * smoothstep(clear.x, clear.y, t) * (1.0 - handW(t)) * (1.0 + 1.6 * cellAt(p) * CL.d.w);
        d *= mix(1.0, smoothstep(IN_VEIL.x, IN_VEIL.y, veilN) * IN_THIN, inK);
      }
      if (d > 0.002) {
        // Split the first long extinction interval at the rim. The second
        // sample spends one of the existing steps and cannot cross scene depth.
        if (!refined && segment > IN_STEP && nC < MAX_CLOUD && it + 1 < MAX_IT) {
          segment *= 0.5;
          nextHalf = segment;
          refined = true;
        }
        let od = sunOdNear(p, s, t, b.d, inK > 0.0);
        let sigma = d * dens;
        let ms = sunScatter(od, dens, c);   // multiple scattering as octaves (clouds.js: the key reads the same in air mode)
        let powder = 1.0 - exp(-sigma * 120.0);
        let sunL = li.sun * ms * mix(0.5, 1.0, powder);
        // the sky above and the ground below by height in the cloud: bases stay dark and modelled
        // (in the veils round an eye inside, the sky's light is the glow's share: no taps upward)
        var skyVis = CL.d.w * 0.3;
        if (inK <= 0.0) { skyVis = max(exp(-(baseDensity(p + vec3f(0.0, th0 * 0.06, 0.0)).d + baseDensity(p + vec3f(0.0, th0 * 0.18, 0.0)).d) * th0 * 0.125 * dens), skyVis); }
        let amb = max(li.top * skyVis * mix(AMB.x, AMB.y, pow(b.h, AMB.z)), li.top * 0.8 * cellAt(p) * CL.d.w * F.rain.x) + li.bot * (1.0 - smoothstep(0.0, ${NEAR.ambient.underH}, b.h)) * ${NEAR.ambient.under};
        // the light scattered many times through the cloud: it falls off slowly with the depth toward the sun, not as Beer's law
        // (Bouthors et al. 2008), and is brightest toward the sun; whole round an eye inside (bright white, not a grey wash), a share
        // of it on a cloud seen from outside (sim insideGlow)
        let gw = max(eyeIn * mix(GLOW_W.x, 1.0, 1.0 - smoothstep(IN_R.x, IN_R.y * 2.0, t)), GLOW_W.y * (1.0 - smoothstep(FINE_FADE.x, FINE_FADE.y, t)));
        let glow = (li.sun * (GLOW.x + GLOW.y * pow(max(c, 0.0), GLOW_POW)) / (1.0 + GLOW.z * od * dens) + li.top * GLOW.w) * gw;
        let Tstep = exp(-sigma * segment);
        let a = T * (1.0 - Tstep);
        L += (sunL + amb + glow) * a; tSum += a * t;
        T *= Tstep;
      }
      t += segment;
    }
    // the air between the eye and the cloud: the key's own mix (its medium at the deck's height, the horizon's sky in this azimuth)
    let op = 1.0 - T;
    var tMean = tNear; if (op > 1e-4) { tMean = tSum / op; }
    let ext = medium(Rg + F.sky.z - F.cam.y * 0.001 + (base + 0.5 * th0) * 0.001).ext;
    let Tair = exp(-ext * tMean * 0.001);
    L = L * Tair + op * cloudHazeSky(normalize(vec3f(dir.x, 0.02, dir.z)), dir) * (vec3f(1.0) - Tair);
    textureStore(outD, q, vec4f(select(${FAR_M}.0, tMean, T < 0.999), 0.0, 0.0, 0.0));
  } else {
    textureStore(outD, q, vec4f(${FAR_M}.0, 0.0, 0.0, 0.0));
  }
  textureStore(outL, q, vec4f(L, T));
}`;

// --- the resolve: every texel into the new history ---
export const RESOLVE_WGSL = (frameStruct) => `${frameStruct}
@group(0) @binding(0) var<uniform> F: Frame;
${NEAR_STRUCT}
@group(1) @binding(0) var<uniform> NU: NearU;
@group(1) @binding(1) var tFresh: texture_2d<f32>;
@group(1) @binding(2) var tFreshD: texture_2d<f32>;
@group(1) @binding(3) var tHist: texture_2d<f32>;
@group(1) @binding(4) var tHistD: texture_2d<f32>;
@group(1) @binding(5) var sLin: sampler;
@group(1) @binding(6) var outH: texture_storage_2d<rgba16float, write>;
@group(1) @binding(7) var outHD: texture_storage_2d<r32float, write>;
${RAY_WGSL}
const NEW = vec2f(${NEAR.history[0]}, ${NEAR.history[1]});
const STILL = vec2f(${NEAR.still[0]}, ${NEAR.still[1]}); const FAST = vec3f(${NEAR.fast[0]}.0, ${NEAR.fast[1]}.0, ${NEAR.fast[2]});
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy);
  let qd = vec2i(NU.a.xy);
  if (q.x >= qd.x || q.y >= qd.y) { return; }
  let ph = vec2i(i32(NU.b.x), i32(NU.b.y));
  let drawn = (q.x & 1) == ph.x && (q.y & 1) == ph.y;
  // the fresh samples in the 3 × 3 round the texel (at least one: the pattern has one in every 2 × 2): their mean and nearest cloud;
  // their range over the 5 × 5 (four to nine samples, whichever texel of the pattern this is: over the 3 × 3 a drawn texel's range was
  // its own sample alone and its diagonal's four samples wide, and a fast-moving veil showed that as a weave in the pattern)
  var lo = vec4f(1e9); var hi = vec4f(-1e9); var sum = vec4f(0.0); var n = 0.0; var dMin = ${FAR_M}.0; var wide = vec4f(0.0); var wn = 0.0;
  for (var j = -2; j <= 2; j++) { for (var i = -2; i <= 2; i++) {
    let p = clamp(q + vec2i(i, j), vec2i(0), qd - vec2i(1));
    if ((p.x & 1) != ph.x || (p.y & 1) != ph.y) { continue; }
    let f = textureLoad(tFresh, p, 0);
    let w = (1.0 - abs(f32(i)) / 3.0) * (1.0 - abs(f32(j)) / 3.0);
    lo = min(lo, f); hi = max(hi, f); wide += f * w; wn += w;
    if (abs(i) > 1 || abs(j) > 1) { continue; }
    sum += f; n += 1.0;
    dMin = min(dMin, textureLoad(tFreshD, p, 0).r);
  } }
  let mean = sum / n;
  let fresh = textureLoad(tFresh, q, 0);
  var col = select(mean, fresh, drawn);
  var dist = select(dMin, textureLoad(tFreshD, q, 0).r, drawn);
  var hd = ${FAR_M}.0;   // the history's distance where this texel's cloud was
  if (NU.c.x > 0.5) {
    // the history where this texel's cloud was: the eye's ray at the cloud's distance (the far sky at a long one), through last frame's matrix
    let ndc = pxNdc((vec2f(q) + 0.5) * NU.b.w, NU.a.zw);
    // The noise moves with the wind, while the thermal footprint stays
    // anchored. Track only near wisps and taper to the fixed tower.
    let wisp = 1.0 - smoothstep(${IN.rangeM[0]}.0, ${IN.rangeM[1]}.0, dMin);
    let P = F.cam.xyz + rayOf(ndc) * min(dMin, 8000.0) - vec3f(NU.c.z, 0.0, NU.c.w) * wisp;
    let pc = NU.prevVP * vec4f(P, 1.0);
    if (pc.w > 0.0) {
      let uv = vec2f(pc.x / pc.w * 0.5 + 0.5, 0.5 - pc.y / pc.w * 0.5);
      if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) {
        // the clamp guards against ghosts where the view moved; where the history lies within a fraction of a texel of its own spot it
        // holds as it is (a rim texel keeps its own value between its draws) and takes a smaller share of each new sample, so a thin
        // veil's hit-or-miss rays average out instead of a dither
        let slack = (hi - lo) * 0.15 + vec4f(0.001);
        let raw = textureSampleLevel(tHist, sLin, uv, 0.0);
        let moved = length(uv * vec2f(qd) - (vec2f(q) + 0.5));
        let mv = smoothstep(STILL.x, STILL.y, moved);
        // A lighting change can invalidate even stationary history. Reject
        // only a coherent shift outside the whole sampled neighbourhood.
        let bounded = clamp(raw, max(lo - slack, vec4f(0.0)), hi + slack);
        let delta = abs(raw - bounded);
        let change = smoothstep(0.04, 0.24, max(max(delta.r, delta.g), max(delta.b, delta.a)));
        let h = mix(raw, bounded, max(mv, change));
        // a drawn texel takes its new sample's share; in a moving view the others take the fresh samples' mean round them at half
        // that, so a veil's edge crossing the grid shows no row of the pattern ahead of the rest
        // A grazing ray can alternate between empty sky and a bright
        // lobe. Average those samples longer only at a stable silhouette.
        // Keep fast veils, disocclusions and lightning responsive.
        let rim = smoothstep(0.08, 0.55, hi.a - lo.a) * (1.0 - change) * (1.0 - mv);
        let freshWeight = select(NEW.y * 0.5 * mv, mix(NEW.x, NEW.y, mv), drawn);
        col = mix(h, col, freshWeight * (1.0 - 0.42 * rim));
        // a veil streaming past the eye crosses many texels a frame, and each texel of the 2 × 2 pattern would show it as it stood
        // at its own draw, up to three frames apart (a weave): there every texel takes this frame's samples round it, by a tent
        col = mix(col, wide / wn, FAST.z * smoothstep(FAST.x, FAST.y, moved));
        hd = textureLoad(tHistD, vec2i(uv * vec2f(qd)), 0).r;
        dist = select(hd, dist, drawn);
      }
    }
  }
  // a texel that holds cloud never carries "no cloud" as its distance (a clear new sample, or a clear spot of the history, under a veil
  // the history still shows): the composite would take the veil for one behind the scene and cut it out, a stipple in the grid's pattern
  if (dist >= ${FAR_M}.0 && col.a < 0.999) { dist = min(dMin, hd); }
  textureStore(outH, q, vec4f(col.rgb, clamp(col.a, 0.0, 1.0)));
  textureStore(outHD, q, vec4f(dist, 0.0, 0.0, 0.0));
}`;

// --- the composite: onto the frame's colour, premultiplied: out = L + T · frame ---
export const COMP_WGSL = (frameStruct, msaa) => `${frameStruct}
@group(0) @binding(0) var<uniform> F: Frame;
${NEAR_STRUCT}
@group(1) @binding(0) var<uniform> NU: NearU;
@group(1) @binding(1) var tHist: texture_2d<f32>;
@group(1) @binding(2) var tHistD: texture_2d<f32>;
@group(1) @binding(3) var tQD: texture_2d<f32>;
@group(1) @binding(4) var tDepth: ${msaa > 1 ? 'texture_depth_multisampled_2d' : 'texture_depth_2d'};
${RAY_WGSL}
${STORM_COLOUR_WGSL}
${STORM_BASE_WGSL}
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  return vec4f(p[i], 0.0, 1.0);
}
${BANK_WGSL}
const UP_R = ${NEAR.upsampleR};
@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let px = vec2i(pos.xy);
  let z = textureLoad(tDepth, px, 0);
  let sd = select(${FAR_M}.0, distAt(pxNdc(pos.xy, NU.a.zw), z), z > 0.0);
  let dir = rayOf(pxNdc(pos.xy, NU.a.zw));
  var cloud = vec4f(0.0,0.0,0.0,1.0);
  if (NU.banks.y > 0.0) {
    cloud = resolvedCloud(pos.xy, sd);
  }
  if (NU.banks.x > 0.0 && sd > 2.5) { cloud = throughBanks(dir, sd, cloud); }
  // Light the visible cloud after temporal resolve so a flash leaves no trail.
  let opacity = 1.0 - cloud.a;
  if (F.storm.x > 0.5 && (F.rain.x > 0.03 || F.track.z > 0.0) && opacity > 0.001) {
    return vec4f(rainBase(cloud.rgb / opacity, dir, stormFogColour()) * opacity, cloud.a);
  }
  return cloud;
}
fn resolvedCloud(pixel: vec2f, sd: f32) -> vec4f {
  let qp = pixel / NU.b.w - 0.5;
  let qc = vec2i(round(qp)); let qd = vec2i(NU.a.xy);
  // If all nine clouds lie behind the scene, each tap contributes exactly
  // (0, 0, 0, 1) regardless of its weight. Keep the banks composited afterwards.
  var nearest = 1e10;
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
    let p = clamp(qc + vec2i(i, j), vec2i(0), qd - vec2i(1));
    nearest = min(nearest, textureLoad(tHistD, p, 0).r);
  } }
  if (nearest >= max(sd, 1.0)) { return vec4f(0.0, 0.0, 0.0, 1.0); }
  var col = vec4f(0.0); var wSum = 0.0;
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
    let p = clamp(qc + vec2i(i, j), vec2i(0), qd - vec2i(1));
    let o = abs(vec2f(qc + vec2i(i, j)) - qp);
    let tent = max(1.0 - o.x / UP_R, 0.0) * max(1.0 - o.y / UP_R, 0.0);
    let qdist = textureLoad(tQD, p, 0).r;
    let w = tent * exp2(-2.0 * abs(log2(max(qdist, 1.0) / max(sd, 1.0)))) + 1e-5 * tent;
    // each texel's cloud counts where its own mean distance lies before the scene's (a clear texel adds no light and full
    // transmittance either way), so a rim pixel next to a clear texel keeps its share of the cloud: no block-wide stair
    let h = textureLoad(tHist, p, 0);
    let vis = 1.0 - smoothstep(0.9, 1.0, textureLoad(tHistD, p, 0).r / max(sd, 1.0));
    col += vec4f(h.rgb * vis, 1.0 - vis * (1.0 - h.a)) * w; wSum += w;
  } }
  return col / wSum;
}`;

// Resolve the near hand-over before updating the far sky. Course gates must
// stay visible even when a detached bank drifts across the route.
export function updateCloudLayers(clouds, cloudsNear, {
  airPlayer, airSky, layer, seed, coverNow, day, wind, weather, hand, eye, viewProj, drift, clock, sunElevDeg,
}) {
  const view = airSky && airPlayer.view?.()?.view;
  const near = cloudsNear?.frame({
    layer, air: airSky, seed, cover: airPlayer?.inCourse ? undefined : coverNow,
    clouds, storm: weather, hand, eye, viewProj, drift, cut: clock.cuts, view,
  }) ?? 0;
  clouds.update({
    wind, t: clock.t, eye, night: nightFloor(sunElevDeg), weather, deck: { coverage: coverNow, day },
    drift, sunElevDeg, cut: clock.cuts + (clock.gliding ? 0.5 : 0), air: airSky, near,
  });
  return view;
}

export function createCloudsNear({ device, reg, frameBGL, frameBG, U, frameStruct, sky, clouds, graph, counts = [1] }) {
  const C = STAGE.COMPUTE, FR = STAGE.FRAGMENT;
  const fine = device.createTexture({ label: 'cloud-fine', size: [FINE.side, FINE.side, FINE.side], dimension: '3d', format: 'rgba8unorm', usage: TEX.STORAGE_BINDING | TEX.TEXTURE_BINDING });
  const nbuf = device.createBuffer({ label: 'cloud-near', size: NEAR_FLOATS * 4, usage: BUF.UNIFORM | BUF.COPY_DST });
  const nu = new Float32Array(NEAR_FLOATS);
  const sLin = device.createSampler({ label: 'cloud-near', magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
  const entry = (binding, visibility, o) => ({ binding, visibility, ...o });
  const tex = (sampleType = 'float', multisampled = false) => ({ texture: { sampleType, multisampled } });
  const store = (format) => ({ storageTexture: { access: 'write-only', format } });
  const prevGroup = reg.group('cloudsnear');   // the near march's pipelines build together
  const bglBake = device.createBindGroupLayout({ label: 'cloud-fine', entries: [entry(0, C, { buffer: { type: 'uniform' } }), entry(1, C, { storageTexture: { access: 'write-only', format: 'rgba8unorm', viewDimension: '3d' } })] });
  const bgBake = device.createBindGroup({ layout: bglBake, entries: [{ binding: 0, resource: { buffer: clouds.paramsBuf } }, { binding: 1, resource: fine.createView({ dimension: '3d' }) }] });
  const bglMarch = device.createBindGroupLayout({ label: 'cloud-near-march', entries: [
    entry(0, C, { buffer: { type: 'uniform' } }), entry(1, C, { texture: { viewDimension: '3d' } }), entry(2, C, tex()), entry(3, C, { sampler: {} }),
    entry(4, C, tex()), entry(5, C, tex()), entry(6, C, { sampler: {} }), entry(7, C, { sampler: {} }), entry(8, C, { buffer: { type: 'read-only-storage' } }),
    entry(9, C, tex()), entry(10, C, { texture: { viewDimension: '3d' } }), entry(11, C, { buffer: { type: 'uniform' } }), entry(12, C, tex('unfilterable-float')),
    entry(13, C, store('rgba16float')), entry(14, C, store('r32float'))] });
  const bglResolve = device.createBindGroupLayout({ label: 'cloud-near-resolve', entries: [
    entry(0, C, { buffer: { type: 'uniform' } }), entry(1, C, tex('unfilterable-float')), entry(2, C, tex('unfilterable-float')), entry(3, C, tex()), entry(4, C, tex('unfilterable-float')),
    entry(5, C, { sampler: {} }), entry(6, C, store('rgba16float')), entry(7, C, store('r32float'))] });
  const bglDepth = (n) => device.createBindGroupLayout({ label: `cloud-near-depth@${n}x`, entries: [entry(0, C, tex('depth', n > 1)), entry(1, C, { buffer: { type: 'uniform' } }), entry(2, C, store('r32float'))] });
  const bglComp = (n) => device.createBindGroupLayout({ label: `cloud-near-comp@${n}x`, entries: [
    entry(0, FR, { buffer: { type: 'uniform' } }), entry(1, FR, tex('unfilterable-float')), entry(2, FR, tex('unfilterable-float')),
    entry(3, FR, tex('unfilterable-float')), entry(4, FR, tex('depth', n > 1)),
    entry(5, FR, { texture: { viewDimension: '3d' } }), entry(6, FR, { sampler: {} })] });
  const layouts = new Map(counts.map((n) => [n, { depth: bglDepth(n), comp: bglComp(n) }]));
  const pl = (...b) => device.createPipelineLayout({ bindGroupLayouts: b });
  reg.add('cloud-fine', { layout: pl(bglBake), compute: { module: reg.shader('cloud-fine', FINE_BAKE_WGSL), entryPoint: 'main' } });
  reg.add('cloud-near-march', { layout: pl(frameBGL, bglMarch), compute: { module: reg.shader('cloud-near-march', MARCH_WGSL(frameStruct)), entryPoint: 'main' } });
  reg.add('cloud-near-resolve', { layout: pl(frameBGL, bglResolve), compute: { module: reg.shader('cloud-near-resolve', RESOLVE_WGSL(frameStruct)), entryPoint: 'main' } });
  for (const n of counts) {
    reg.add(`cloud-near-depth@${n}x`, { layout: pl(frameBGL, layouts.get(n).depth), compute: { module: reg.shader(`cloud-near-depth@${n}x`, DEPTH_WGSL(frameStruct, n)), entryPoint: 'main' } });
    const mod = reg.shader(`cloud-near-comp@${n}x`, COMP_WGSL(frameStruct, n));
    reg.add(`cloud-near-comp@${n}x`, { layout: pl(frameBGL, layouts.get(n).comp), vertex: { module: mod, entryPoint: 'vs' },
      fragment: { module: mod, entryPoint: 'fs', targets: [{ format: graph.hdrFormat, blend: { color: { srcFactor: 'one', dstFactor: 'src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'src-alpha', operation: 'add' } } }] },
      primitive: { topology: 'triangle-list' } });
  }
  reg.group(prevGroup);

  // the grid's textures: the fresh texels, and the history in two (this frame's and last frame's), made on each target change
  let size = null, fresh = null, freshD = null, hist = [], histD = [], qd = null, bgMarch = null, bgResolve = [], bgDepth = null, bgComp = [], flip = 0, depthFor = null;
  const own = [];
  const mk = (label, w, h, format) => { const t = device.createTexture({ label, size: [w, h], format, usage: TEX.STORAGE_BINDING | TEX.TEXTURE_BINDING }); own.push(t); return t; };
  const prevVP = new Float32Array(16);
  let lastDriftX = 0, lastDriftZ = 0, lastCut, lastView;
  const state = { active: false, frame: 0, haveHist: 0, lastEye: null, pending: false };
  const centres = nu.subarray(32);
  const stats = { banks: 0, on: false, grid: null, scale: 0, rays: 0, frames: 0, texBytes: 0, resets: 0, finePx: FINE.side ** 3 };

  function resize(t) {
    for (const o of own.splice(0)) o.destroy();
    const [qw, qh, s] = nearSize(t.w, t.h);
    size = { w: t.w, h: t.h, qw, qh, s };
    fresh = mk('cloud-near-fresh', qw, qh, 'rgba16float'); freshD = mk('cloud-near-fresh-d', qw, qh, 'r32float');
    hist = [mk('cloud-near-hist0', qw, qh, 'rgba16float'), mk('cloud-near-hist1', qw, qh, 'rgba16float')];
    histD = [mk('cloud-near-hist0-d', qw, qh, 'r32float'), mk('cloud-near-hist1-d', qw, qh, 'r32float')];
    qd = mk('cloud-near-depth', qw, qh, 'r32float');
    const v = (x) => x.createView();
    bgMarch = device.createBindGroup({ layout: bglMarch, entries: [
      { binding: 0, resource: { buffer: clouds.paramsBuf } }, { binding: 1, resource: clouds.textures.noise.createView({ dimension: '3d' }) }, { binding: 2, resource: clouds.textures.weather.createView() },
      { binding: 3, resource: clouds.sRep }, { binding: 4, resource: sky.textures.tT.createView() }, { binding: 5, resource: sky.textures.tV.createView() }, { binding: 6, resource: sky.samplers.sLin },
      { binding: 7, resource: sky.samplers.sView }, { binding: 8, resource: { buffer: sky.lightBuf } }, { binding: 9, resource: clouds.therm.createView() }, { binding: 10, resource: fine.createView({ dimension: '3d' }) },
      { binding: 11, resource: { buffer: nbuf } }, { binding: 12, resource: v(qd) }, { binding: 13, resource: v(fresh) }, { binding: 14, resource: v(freshD) }] });
    bgResolve = [0, 1].map((k) => device.createBindGroup({ layout: bglResolve, entries: [
      { binding: 0, resource: { buffer: nbuf } }, { binding: 1, resource: v(fresh) }, { binding: 2, resource: v(freshD) }, { binding: 3, resource: v(hist[k]) }, { binding: 4, resource: v(histD[k]) },
      { binding: 5, resource: sLin }, { binding: 6, resource: v(hist[1 - k]) }, { binding: 7, resource: v(histD[1 - k]) }] }));
    depthFor = null; state.haveHist = 0;
    stats.grid = [qw, qh]; stats.scale = s;
    stats.texBytes = qw * qh * (8 + 4 + 2 * 8 + 2 * 4 + 4) + FINE.side ** 3 * 4;
  }
  // the depth-reading groups are made for the count the targets hold now (a live MSAA change remakes the targets)
  function bindDepth(t) {
    const n = graph.msaa, L = layouts.get(n);
    if (!L) return false;
    bgDepth = device.createBindGroup({ layout: L.depth, entries: [{ binding: 0, resource: t.depthView }, { binding: 1, resource: { buffer: nbuf } }, { binding: 2, resource: qd.createView() }] });
    bgComp = [0, 1].map((k) => device.createBindGroup({ layout: L.comp, entries: [{ binding: 0, resource: { buffer: nbuf } }, { binding: 1, resource: hist[k].createView() }, { binding: 2, resource: histD[k].createView() },
      { binding: 3, resource: qd.createView() }, { binding: 4, resource: t.depthView },
      { binding: 5, resource: fine.createView({ dimension: '3d' }) }, { binding: 6, resource: clouds.sRep }] }));
    depthFor = n;
    return true;
  }
  // the finer shape tile, once the pipeline is built (a deferred build may be after the first frames)
  let baked = false;
  function bakeFine() {
    const enc = device.createCommandEncoder({ label: 'cloud-fine' });
    const pass = enc.beginComputePass({ label: 'cloud-fine' });
    pass.setPipeline(reg.get('cloud-fine')); pass.setBindGroup(0, bgBake); pass.dispatchWorkgroups(FINE.side / 4, FINE.side / 4, FINE.side / 4);
    pass.end();
    device.queue.submit([enc.finish()]);
    baked = true;
  }
  graph.onResize(resize);
  if (graph.targets.hdr) resize(graph.targets);

  const api = {
    stats, textures: { fine },
    get active() { return state.active; },
    // each frame, before the clouds' own update: whether the march runs (air mode, a cloud to draw, the layer on), its state updated; returns
    // the hand-over distance for the key (m; 0: the march is off and the key holds the whole ray). hand: ?nearhand= (0: NEAR.handM)
    frame({ layer, air, seed, cover, clouds: key, storm, hand, eye, viewProj, drift, cut, view }) {
      const enabled = layer !== false && !!air && key.on;
      const count = enabled && cover != null ? cloudBanks(centres, { eye, seed, drift, cover, storm: storm.on ? storm.rainCore : 0 }) : 0;
      stats.banks = count;
      nu[28] = count;
      const march = enabled && ((air.n > 0 && (key.stats.air?.weight ?? 1) > 0.001) || storm.on > 0.5);
      if (nu[29] !== Number(march)) state.haveHist = 0;
      nu[29] = Number(march);
      const on = march || count > 0;
      this.update({ on, eye, viewProj, drift, cut, view });
      return march ? (hand > 0 ? hand : NEAR.handM) : 0;
    },
    // each frame, before the passes: on (air mode, the policy, the layer, some cloud to draw), the eye and this frame's matrix. The frame's uniform is
    // written here; the matrix kept for the next frame's reprojection. A camera jump or an inactive frame drops the history
    update({ on, eye, viewProj, drift, cut, view }) {
      if (on && !baked && reg.ready('cloudsnear')) bakeFine();   // the finer tile, once, when its pipeline is built
      state.active = !!on && !!size && baked;
      stats.on = state.active;
      if (!state.active) { stats.rays = 0; state.haveHist = 0; state.lastEye = null; state.pending = false; return; }
      const dx = (drift?.[0] ?? 0) - lastDriftX;
      const dz = (drift?.[1] ?? 0) - lastDriftZ;
      if (state.haveHist && (view !== lastView || cut !== lastCut || cloudHistoryCut(prevVP, viewProj, state.lastEye, eye, dx, dz))) {
        state.haveHist = 0;
        stats.resets++;
      }
      lastView = view;
      lastCut = cut;
      lastDriftX = drift?.[0] ?? 0;
      lastDriftZ = drift?.[1] ?? 0;
      nu[26] = dx;
      nu[27] = dz;
      state.lastEye = [eye[0], eye[1], eye[2]];
      const [px, py] = phaseTexel(state.frame);
      nu.set(prevVP, 0);
      nu[16] = size.qw; nu[17] = size.qh; nu[18] = size.w; nu[19] = size.h;
      nu[20] = px; nu[21] = py; nu[22] = jitter(state.frame); nu[23] = size.s;
      nu[24] = state.haveHist ? 1 : 0; nu[25] = noiseShift(state.frame);
      device.queue.writeBuffer(nbuf, 0, nu);
      prevVP.set(viewProj);
      stats.rays = nu[29] ? Math.ceil(size.qw / 2) * Math.ceil(size.qh / 2) : 0;
      stats.frames++;
      state.pending = true;
    },
    // the frame graph's own pass: the compute steps, then the composite onto the resolved colour; false when there is nothing to draw
    encode(enc, c, ts, targets, frameOffset) {
      if (!state.pending || !reg.ready('cloudsnear') || (depthFor !== graph.msaa && !bindDepth(targets))) return false;
      state.pending = false;
      const n = graph.msaa, k = flip, gx = Math.ceil(size.qw / 8), gy = Math.ceil(size.qh / 8);
      const march = nu[29] > 0;
      if (march) {
        const cp = enc.beginComputePass({ label: 'cloud-near', ...(ts ? { timestampWrites: { querySet: ts.querySet, beginningOfPassWriteIndex: ts.beginningOfPassWriteIndex } } : {}) });
        cp.setBindGroup(0, frameBG, [frameOffset]);
        cp.setPipeline(reg.get(`cloud-near-depth@${n}x`)); cp.setBindGroup(1, bgDepth); cp.dispatchWorkgroups(gx, gy);
        cp.setPipeline(reg.get('cloud-near-march')); cp.setBindGroup(1, bgMarch); cp.dispatchWorkgroups(gx, gy);
        cp.setPipeline(reg.get('cloud-near-resolve')); cp.setBindGroup(1, bgResolve[k]); cp.dispatchWorkgroups(gx, gy);
        cp.end();
        c.dispatches += 3;
      }
      const rp = enc.beginRenderPass({ label: 'cloud-near-comp', colorAttachments: [{ view: targets.resolveView, loadOp: 'load', storeOp: 'store' }],
        ...(ts ? { timestampWrites: { querySet: ts.querySet, ...(!march && { beginningOfPassWriteIndex: ts.beginningOfPassWriteIndex }), endOfPassWriteIndex: ts.endOfPassWriteIndex } } : {}) });
      rp.setBindGroup(0, frameBG, [frameOffset]); rp.setPipeline(reg.get(`cloud-near-comp@${n}x`)); rp.setBindGroup(1, bgComp[1 - k]); rp.draw(3);
      rp.end();
      c.calls += 1; c.triangles += 1;
      if (march) { flip = 1 - flip; state.frame++; state.haveHist = 1; }
      return true;
    },
  };
  graph.addPass({ name: 'cloud-near', kind: 'custom', encode: (enc, ctx, c, ts) => api.encode(enc, c, ts, graph.targets, U.byteOffset) });   // after the scene, before the peek, the bloom and the tone map
  return api;
}
