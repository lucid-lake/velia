// The sun's rays through the cloud deck (desktop and tablet: src/core/features.js sunRays; ?rays= scales them): crepuscular
// rays in the haze over the lake where the low sun shines through gaps in the deck, at dawn, at dusk and as a storm clears.
//   the march   half resolution, RAYS.steps samples along each view ray (quadratic spacing: more near the eye), to the scene's depth,
//               to the deck's base (above it the haze is the deck's own) and to RAYS.maxM. At each sample the sun's light that
//               reaches it: the sun's ray from the sample up to the deck's base meets the deck at q, and the cloud key's
//               transmittance toward q from the eye (cloudAtLod, a blurred tap) stands for the deck's shade there; times the
//               haze's density (RAYS.sigma at the lake, falling with RAYS.scaleH), its fade to the eye, and a forward
//               Henyey-Greenstein phase (RAYS.g). The beam's light is the sun's own (the sky's scale, the air's transmittance to the
//               sun: warm and dim at a low sun). The start of each ray is jittered by interleaved gradient noise fixed in time.
//   the low sun  under RAYS.low[1]° the sun's ray from the low air meets the deck's base beyond the cloud key's reach (its
//               clouds fade out from 15 km: sim/clouds.js KEY.maxDistance), where every sample would read a clear sky and
//               light the haze evenly, with no rays. There the deck point is held within RAYS.lowReachM of the eye along the sun's
//               azimuth (a far cloud's shadow fans on across the deck it stands over) and read sharp (the key's level 0);
//               the beam, dimmed by the long air path, takes RAYS.lowGain. Faded in from RAYS.low[1]° to RAYS.low[0]°.
//   from the air  the held deck point is a view from under the deck: seen from over the lake it fans each far cloud's shade into
//               hard wedges across the water and a bright wall toward the sun, and without it the low sun's haze has no rays at all,
//               only an even veil. So the low sun's rays fade out with the eye's height over the lake (RAYS.airM); the sun
//               higher than RAYS.low[1]° keeps its rays at any height.
//   the storm   a clearing's washed air: the rays in front of land fade out between RAYS.stormLandM[0] and [1] m, so the
//               far mountains stay clear; the sky and the near water keep them.
//   the blur and the upsample   the underwater shafts' depth-aware 3 × 3 blur and 4-tap upsample (render/underLight.js), added
//               onto the frame's resolved colour before the bloom.
// Only light is added (no shadowed haze is darkened), so the strength is held low and gated to a deck with gaps (raysGaps, on the
// coverage the frame draws; a storm's clearing is not gated). Wired as a row of the plug-in list (living/plugins/sunRays.js).
import { ATMO_WGSL, SKY_READ } from './sky.js';
import { FULLSCREEN } from './shaders.js';
import { SHAFT_BLUR_WGSL, SHAFT_UP_WGSL } from './underLight.js';
import { smooth } from '../../src/sim/core/math.js';

// steps: samples a ray; maxM: the march's reach (m); sigma: the haze's scattering at the lake (1/m: about 100 km of visibility);
// scaleH: its scale height (m); g: the forward phase's asymmetry; gain: the strength's scale; lowSun: the sun's elevation (deg)
// where the rays come in (0 to 1 over [0] → [1]) and go (1 to 0 over [2] → [3]); cover: the deck's coverage with gaps to shine
// through (in over [0] → [1], out over [2] → [3]: an overcast has none; the shader's gaps(), raysGaps its twin)
// low: the low sun's deck read (1 at or under [0]°, 0 at or over [1]°); lowReachM: how far along the sun's azimuth it reads the
// deck (m); lowGain: the low sun's beam's scale; stormLandM: in a storm the rays in front of land fade out
// over this distance (m); farM: the scene's distance kept with the half-size rays for the depth-aware blur and upsample (m: past the
// far shore, so a far ridge does not blend with the sky behind it; under the half float's limit, 65504)
// airM: the eye's height over the lake (m) across which the low sun's rays fade out (whole under [0], none over [1])
export const RAYS = Object.freeze({ steps: 32, maxM: 30000, sigma: 4e-5, scaleH: 1500, g: 0.72, gain: 1.25, lowSun: Object.freeze([-1, 2, 18, 32]), cover: Object.freeze([0.12, 0.3, 0.9, 1.0]),
  low: Object.freeze([3, 6]), lowReachM: 10000, lowGain: 1.1, airM: Object.freeze([30, 200]), stormLandM: Object.freeze([1000, 5000]), farM: 60000 });

// the low sun's share of the deck read held near the eye (raysLow, 0 to 1 by the sun's elevation in degrees)
export const raysLow = (elevDeg, R = RAYS) => 1 - smooth(R.low[0], R.low[1], elevDeg);
// the low sun's rays' share kept at an eye height over the lake (m): 1 from a boat, 0 from the air
export const raysNearWater = (eyeM, R = RAYS) => 1 - smooth(R.airM[0], R.airM[1], eyeM);
// the rays' strength for a frame: the sun's height, the deck drawn or not and the storm (on, its rain, the clearing's gold). In a
// storm only the clearing shows them (the gold, less while it still rains); otherwise a low sun (the deck's gaps gate it on the GPU).
// The low sun's beam takes lowGain (raysLow) and fades out as the eye climbs off the water (raysNearWater)
export function raysStrength({ elevDeg = 90, deckOn = true, storm = 0, rain = 0, gold = 0, k = 1, eyeM = 0 } = {}, R = RAYS) {
  if (!deckOn || !(k > 0)) return 0;
  const low = raysLow(elevDeg, R), near = raysNearWater(eyeM, R);
  const up = smooth(R.lowSun[0], R.lowSun[1], elevDeg) * (1 + (R.lowGain - 1) * low) * (1 - low * (1 - near));
  if (storm > 0.5) return R.gain * k * up * Math.min(1, Math.max(0, gold)) * (1 - Math.min(1, Math.max(0, rain)));
  return R.gain * k * up * (1 - smooth(R.lowSun[2], R.lowSun[3], elevDeg));
}
// the deck's gaps for its coverage (gaps() in the shader): none in a clear sky or an overcast
export const raysGaps = (cover, R = RAYS) => smooth(R.cover[0], R.cover[1], cover) * (1 - smooth(R.cover[2], R.cover[3], cover));
const ss = (a, b, x) => `smoothstep(${a.toFixed(3)}, ${b.toFixed(3)}, ${x})`;

const RAY_WGSL = (frameStruct, ms) => `diagnostic(off, derivative_uniformity);
${frameStruct}
@group(0) @binding(0) var<uniform> F: Frame;
${FULLSCREEN}
${ATMO_WGSL}
${SKY_READ}
struct RayU { a: vec4f, b: vec4f }   // a: steps, max m, strength, sigma (1/m); b: scale height (m), g, the low sun's share (raysLow), 0
@group(2) @binding(0) var tDepth: ${ms ? 'texture_depth_multisampled_2d' : 'texture_depth_2d'};
@group(2) @binding(1) var<uniform> RU: RayU;
fn gaps(c: f32) -> f32 { return ${ss(RAYS.cover[0], RAYS.cover[1], 'c')} * (1.0 - ${ss(RAYS.cover[2], RAYS.cover[3], 'c')}); }
fn rayIgn(p: vec2f) -> f32 { return fract(52.9829189 * fract(dot(p, vec2f(0.06711056, 0.00583715)))); }
// the deck's shade of the sun at p: the cloud key's transmittance toward the point where p's sun ray meets the deck's base; at a
// low sun (lo) that point is held within RAYS.lowReachM of the eye along the sun's azimuth and read at the key's level 0
fn deckVis(p: vec3f, s: vec3f, hb: f32, lo: f32) -> f32 {
  if (p.y >= hb) { return 1.0; }
  let q = p + s * ((hb - p.y) / max(s.y, 0.02));
  let sh = s.xz / max(length(s.xz), 1e-4);
  var rel = q.xz - F.cam.xz;
  rel -= sh * (max(dot(rel, sh) - ${RAYS.lowReachM.toFixed(1)}, 0.0) * lo);
  let d = normalize(vec3f(rel.x, q.y - F.cam.y, rel.y));
  if (d.y <= 0.001) { return 1.0; }
  return cloudAtLod(d, 1.0 - lo).a;
}
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let px = vec2i(v.pos.xy) * 2;
  let dims = vec2i(textureDimensions(tDepth));
  let pc = min(px, dims - 1);
  let dz = textureLoad(tDepth, pc, 0);
  let ndc = vec2f((f32(pc.x) + 0.5) * F.res.z * 2.0 - 1.0, 1.0 - (f32(pc.y) + 0.5) * F.res.w * 2.0);
  let rd = viewDir(ndc);
  var tS = 1e9;
  if (dz > 0.0) { let h = F.invViewProj * vec4f(ndc, dz, 1.0); tS = distance(h.xyz / h.w, F.cam.xyz); }
  let s = normalize(F.sun.xyz);
  let hb = CL.b.z;
  var tm = min(tS, RU.a.y);
  if (rd.y > 1e-4 && F.cam.y < hb) { tm = min(tm, (hb - F.cam.y) / rd.y); }
  let gate = select(gaps(CL.b.x), 1.0, F.storm.x > 0.5);   // a storm's clearing shines through the cell's own breaks
  if (s.y < -0.02 || tm <= 1.0 || gate <= 0.0) { return vec4f(0.0, 0.0, 0.0, min(tS, ${RAYS.farM.toFixed(1)})); }
  let n = i32(RU.a.x);
  let j = rayIgn(v.pos.xy);
  let sig = RU.a.w; let H = RU.b.x;
  var acc = 0.0; var t0 = 0.0;
  for (var k = 0; k < n; k++) {
    let u = (f32(k) + j) / f32(n);
    let t = tm * u * u;
    let dt = t - t0; t0 = t;
    let p = F.cam.xyz + rd * t;
    acc += sig * exp(-max(p.y, 0.0) / H) * exp(-sig * t) * deckVis(p, s, hb, RU.b.z) * dt;
  }
  var land = 1.0;
  if (F.storm.x > 0.5 && dz > 0.0) { land = 1.0 - ${ss(RAYS.stormLandM[0], RAYS.stormLandM[1], 'tS')}; }
  let g = RU.b.y; let mu = dot(rd, s);
  let ph = (1.0 - g * g) / (4.0 * PI * pow(1.0 + g * g - 2.0 * g * mu, 1.5));
  let beam = F.sky.x * transAt(Rg + F.sky.z, max(s.y, 0.0));
  return vec4f(min(beam * ph * acc * RU.a.z * gate * land, vec3f(64.0)), min(tS, ${RAYS.farM.toFixed(1)}));
}`;

// createSunRays({ device, reg, frameBGL, sky, frameStruct, hdrFormat }): the three pipelines (in the caller's pipeline group), a
// half-size pair of textures. update({ strength, low }) once a frame (low: raysLow); wantsDepth() asks the scene to keep its depth; encode(enc, { targets, msaa, ts,
// frameBG }) records the march, the blur and the add (false: nothing to draw)
export function createSunRays({ device, reg, frameBGL, sky, frameStruct, hdrFormat, steps = RAYS.steps }) {
  const FR = GPUShaderStage.FRAGMENT;
  const rayBGL = (ms) => device.createBindGroupLayout({ label: `sun-rays${ms ? '-ms' : ''}`, entries: [
    { binding: 0, visibility: FR, texture: { sampleType: 'depth', multisampled: ms } }, { binding: 1, visibility: FR, buffer: { type: 'uniform' } }] });
  const upBGL = (ms) => device.createBindGroupLayout({ label: `sun-rays-up${ms ? '-ms' : ''}`, entries: [
    { binding: 0, visibility: FR, texture: { sampleType: 'unfilterable-float' } }, { binding: 1, visibility: FR, texture: { sampleType: 'depth', multisampled: ms } }] });
  const blurBGL = device.createBindGroupLayout({ label: 'sun-rays-blur', entries: [{ binding: 0, visibility: FR, texture: { sampleType: 'unfilterable-float' } }] });
  const L = { ray: [rayBGL(false), rayBGL(true)], up: [upBGL(false), upBGL(true)] };
  const half = { format: 'rgba16float' };
  // the light is added scaled by the frame's alpha: 1 everywhere but under the wingtip smoke, which leaves the share of the frame it does not cover there (render/wingSmoke.js), so the haze
  // behind a thread of smoke is not lit over it
  const add = { color: { srcFactor: 'dst-alpha', dstFactor: 'one', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };
  reg.add('sun-rays', (c) => { const ms = c > 1, m = reg.shader(`sun-rays${ms ? '-ms' : ''}`, RAY_WGSL(frameStruct, ms));
    return { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, L.ray[ms ? 1 : 0]] }), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [half] }, primitive: { topology: 'triangle-list' } }; });
  const bm = reg.shader('sun-rays-blur', SHAFT_BLUR_WGSL);
  reg.add('sun-rays-blur', { layout: device.createPipelineLayout({ bindGroupLayouts: [blurBGL] }), vertex: { module: bm, entryPoint: 'vs' }, fragment: { module: bm, entryPoint: 'fs', targets: [half] }, primitive: { topology: 'triangle-list' }, fixedSamples: true });
  reg.add('sun-rays-up', (c) => { const ms = c > 1, m = reg.shader(`sun-rays-up${ms ? '-ms' : ''}`, SHAFT_UP_WGSL(frameStruct, ms, RAYS.farM));
    return { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, L.up[ms ? 1 : 0]] }), vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format: hdrFormat, blend: add }] }, primitive: { topology: 'triangle-list' } }; });
  const ubuf = device.createBuffer({ label: 'sun-rays-u', size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const u = new Float32Array(8);
  const T = { w: 0, h: 0, a: null, b: null, av: null, bv: null, blurBG: null };
  const bg = { key: null, dv: null, ray: null, up: null };
  const stats = { strength: 0, frames: 0 };
  let strength = 0;
  const ready = () => !!(reg.has?.('sun-rays') && reg.has?.('sun-rays-blur') && reg.has?.('sun-rays-up'));
  function ensure(w, h) {
    const hw = Math.max(1, Math.ceil(w / 2)), hh = Math.max(1, Math.ceil(h / 2));
    if (T.w === hw && T.h === hh && T.a) return;
    T.a?.destroy(); T.b?.destroy();
    T.w = hw; T.h = hh;
    const mk = (l) => device.createTexture({ label: l, size: [hw, hh], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    T.a = mk('sun-rays-a'); T.b = mk('sun-rays-b'); T.av = T.a.createView(); T.bv = T.b.createView();
    T.blurBG = device.createBindGroup({ layout: blurBGL, entries: [{ binding: 0, resource: T.av }] });
    bg.key = null;
  }
  return {
    stats,
    update({ strength: s = 0, low = 0 } = {}) {
      strength = s > 0 ? s : 0;
      if (strength > 0) {
        u[0] = steps; u[1] = RAYS.maxM; u[2] = strength; u[3] = RAYS.sigma; u[4] = RAYS.scaleH; u[5] = RAYS.g; u[6] = low; u[7] = 0;
        device.queue.writeBuffer(ubuf, 0, u);
      }
      stats.strength = +strength.toFixed(3);
    },
    wantsDepth: () => strength > 0 && ready(),
    encode(enc, { targets, msaa: n, ts, frameBG }) {
      if (!(strength > 0) || !ready()) return false;
      ensure(targets.w, targets.h);
      const ms = n > 1 ? 1 : 0, key = `${ms}|${targets.w}x${targets.h}`;
      if (bg.key !== key || bg.dv !== targets.depthView) {
        bg.ray = device.createBindGroup({ layout: L.ray[ms], entries: [{ binding: 0, resource: targets.depthView }, { binding: 1, resource: { buffer: ubuf } }] });
        bg.up = device.createBindGroup({ layout: L.up[ms], entries: [{ binding: 0, resource: T.bv }, { binding: 1, resource: targets.depthView }] });
        bg.key = key; bg.dv = targets.depthView;
      }
      const d1 = { label: 'sun-rays', colorAttachments: [{ view: T.av, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] };
      if (ts) d1.timestampWrites = { querySet: ts.querySet, beginningOfPassWriteIndex: ts.beginningOfPassWriteIndex };
      const p1 = enc.beginRenderPass(d1);
      p1.setBindGroup(0, frameBG.bg, [frameBG.offset]); p1.setBindGroup(1, sky.skyBG); p1.setBindGroup(2, bg.ray); p1.setPipeline(reg.get('sun-rays')); p1.draw(3); p1.end();
      const p2 = enc.beginRenderPass({ label: 'sun-rays-blur', colorAttachments: [{ view: T.bv, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
      p2.setBindGroup(0, T.blurBG); p2.setPipeline(reg.get('sun-rays-blur')); p2.draw(3); p2.end();
      const d3 = { label: 'sun-rays-up', colorAttachments: [{ view: targets.resolveView, loadOp: 'load', storeOp: 'store' }] };
      if (ts) d3.timestampWrites = { querySet: ts.querySet, endOfPassWriteIndex: ts.endOfPassWriteIndex };
      const p3 = enc.beginRenderPass(d3);
      p3.setBindGroup(0, frameBG.bg, [frameBG.offset]); p3.setBindGroup(1, bg.up); p3.setPipeline(reg.get('sun-rays-up')); p3.draw(3); p3.end();
      stats.frames++;
      return true;
    },
  };
}
