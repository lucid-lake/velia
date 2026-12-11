// The spray blown off a storm's breaking crests (v2/sim/crestSpray.js: the numbers and the JS twins). Two steps a frame:
//   toss (compute, in the water-sim pass after the water's foam map): one thread an emitter, a cell of a fixed world grid round
//     the eye. Each of its slots whose time has come picks its own random point of the cell and reads the foam map there (the
//     memory the water draws a storm's caps from: render/web-ocean/foamMap.js); where a cap is breaking now (fresh, dense,
//     the chop not damped by the bed) the slot is thrown from the point's displaced place on the water. Emitters live in a
//     ring indexed by the cell modulo the grid's side, so a cell keeps its puffs in flight as the eye moves.
//   draw (after the water, blended, no depth written, as the shore's breaker spray): each thrown slot is a soft white puff that
//     grows off its cap, lifts, drifts a few metres downwind and falls back onto the water under it now (the waves move on
//     under a puff in flight).
//   The weight is the plug-in's (sim/crestSpray.js crestSprayWeight on the sea's wind under the outflow). Made and driven by
//   its plug-in row (living/plugins/crestSpray.js).
//   S = createCrestSpray({ device, reg, frameBGL, frameStruct, sky, terrainBGL, hdrTarget, msaa, depthFormat, disp, foamMap })
//   S.update({ weight, level }) a frame (either 0: nothing run or drawn); S.toss(pass, c, bindFrame, terrainBG); S.draw(pass, c)
import { ATMO_WGSL, SKY_READ, AP_READ } from './sky.js';
import { TERRAIN_BIND, TERRAIN_HEIGHT } from './terrain.js';
import { WARP_WGSL } from './water.js';
import { FOAM_MAP_READ_WGSL } from './web-ocean/foamMap.js';
import { DAMP } from '../sim/surface.js';
import { CREST_SPRAY, emitterGrid } from '../sim/crestSpray.js';

const f = (x) => x.toFixed(6);
const WG = 64;   // the toss's workgroup

// the slot: a = (its point's displaced place x, y, z at the throw, the throw's clock time), b = (its period index, the cap's
// strength then (0: nothing thrown), cell x, cell z)
const SHARED = (C) => `struct Slot { a: vec4f, b: vec4f }
struct CrestU { a: vec4f }   // the grid's side, the level, the weight, 0
const CELL = ${f(C.cell)}; const SLOTS = ${C.slots}u; const PERIOD = ${f(C.period)};
fn csHash(p: vec2f) -> f32 { var p3 = fract(vec3f(p.x, p.y, p.x) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// the water's height (m) at the rest-frame point p: the three long tiles' displacement (the 2.1 m tile moves millimetres)
fn csDisp(p: vec2f) -> vec3f {
  let w = warpOf(p.x, p.y);
  return textureSampleLevel(tDisp, sRep, p / F.water[0], 0, 0.0).xyz + textureSampleLevel(tDisp, sRep, (p + w) / F.water[1], 1, 0.0).xyz
       + textureSampleLevel(tDisp, sRep, (p + w) / F.water[2], 2, 0.0).xyz;
}`;

export const CREST_TOSS_WGSL = (fs, C = CREST_SPRAY) => `${fs}
@group(0) @binding(0) var<uniform> F: Frame;
${TERRAIN_BIND(1)}
${TERRAIN_HEIGHT}
${WARP_WGSL}
@group(2) @binding(0) var tDisp: texture_2d_array<f32>;
@group(2) @binding(1) var sRep: sampler;
@group(2) @binding(2) var<uniform> CS: CrestU;
@group(2) @binding(3) var<storage, read_write> D: array<Slot>;
${FOAM_MAP_READ_WGSL(4)}
${SHARED(C)}
const RANGE = ${f(C.range)}; const CATCH = ${f(C.catchUp)};
const FRESH = vec2f(${f(C.fresh[0])}, ${f(C.fresh[1])}); const FOAM = vec2f(${f(C.foam[0])}, ${f(C.foam[1])});
const CHOP = vec2f(${f(DAMP.chop[0])}, ${f(DAMP.chop[1])});
@compute @workgroup_size(${WG}) fn toss(@builtin(global_invocation_id) gid: vec3u) {
  let side = u32(CS.a.x); let i = gid.x;
  if (i >= side * side) { return; }
  // the cell this emitter holds now: the one in the grid round the eye that is congruent to i modulo the side
  let sz = f32(side); let slot = vec2f(f32(i % side), f32(i / side));
  let base = floor(F.cam.xz / CELL) - vec2f(f32(side / 2u));
  let dd = slot - base; let cellIx = base + dd - sz * floor(dd / sz);
  let live = length((cellIx + 0.5) * CELL - F.cam.xz) <= RANGE;
  let phase = csHash(cellIx * 0.731 + 1.7);
  for (var j = 0u; j < SLOTS; j++) {
    let off = (f32(j) / f32(SLOTS) + phase) * PERIOD;   // sim/crestSpray.js throwOf
    let kj = floor((F.cam.w - off) / PERIOD);
    let di = i * SLOTS + j;
    let r = D[di];
    if (all(r.b.zw == cellIx) && r.b.x == kj) { continue; }   // this period's throw is made
    let t0 = kj * PERIOD + off;
    var s = 0.0; var place = vec3f(0.0);
    // a slot just come into range throws on its next period; else from its own point of the cell (sim/crestSpray.js capSource)
    if (live && all(r.b.zw == cellIx) && F.cam.w - t0 <= CATCH && j < u32(CS.a.y)) {
      let q = vec2f(csHash(cellIx + vec2f(f32(j) * 1.37, kj * 0.113)), csHash(cellIx * 1.91 + vec2f(kj * 0.071, f32(j) * 2.29)));
      let p = (cellIx + q) * CELL;
      let fm = fmAt(p);
      s = smoothstep(FRESH.x, FRESH.y, fm.y) * smoothstep(FOAM.x, FOAM.y, fm.x);
      if (s > 0.0) {
        s *= smoothstep(CHOP.x, CHOP.y, -terrainHeight(p.x, p.y)) * CS.a.z;   // the chop the bed damps carries no cap (render/water.js)
        let d = csDisp(p);
        place = vec3f(p.x + d.x, d.y, p.y + d.z);
      }
    }
    D[di] = Slot(vec4f(place, t0), vec4f(kj, s, cellIx));
  }
}`;

export const CREST_SPRAY_WGSL = (fs, C = CREST_SPRAY) => `${fs}
@group(0) @binding(0) var<uniform> F: Frame;
${ATMO_WGSL}
${SKY_READ}
${AP_READ}
${WARP_WGSL}
@group(2) @binding(0) var<uniform> CS: CrestU;
@group(2) @binding(1) var<storage, read> D: array<Slot>;
@group(2) @binding(2) var tDisp: texture_2d_array<f32>;
@group(2) @binding(3) var sRep: sampler;
${SHARED(C)}
const RANGE = ${f(C.range)}; const FAR = ${f(C.far)}; const NEAR = vec2f(${f(C.near[0])}, ${f(C.near[1])}); const FADE_IN = ${f(C.fadeIn)};
const LIFE = vec2f(${f(C.life[0])}, ${f(C.life[1])}); const TOP = vec2f(${f(C.top[0])}, ${f(C.top[1])}); const PEAK = ${f(C.peak)};
const CARRY = ${f(C.carry)}; const DRAG = ${f(C.drag)}; const CRESTC = ${f(C.crestC)}; const SPREAD = ${f(C.spread)}; const STRETCH = ${f(C.stretch)};
const SIZE = vec2f(${f(C.size[0])}, ${f(C.size[1])}); const ALPHA = ${f(C.alpha)}; const YOUNG = ${f(C.alphaYoung)}; const WHITE = ${f(C.white)};
fn csNoise(p: vec2f) -> f32 {
  let i = floor(p); let u = p - i; let w = u * u * (3.0 - 2.0 * u);
  return mix(mix(csHash(i), csHash(i + vec2f(1.0, 0.0)), w.x), mix(csHash(i + vec2f(0.0, 1.0)), csHash(i + vec2f(1.0, 1.0)), w.x), w.y);
}
struct PV { @builtin(position) pos: vec4f, @location(0) uv: vec2f, @location(1) alpha: f32, @location(2) light: vec3f, @location(3) seed: f32 }
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> PV {
  var o: PV; o.pos = vec4f(2.0, 2.0, 2.0, 1.0); o.alpha = 0.0;
  let rec = D[ii];
  let s = rec.b.y;
  if (s <= 0.01) { return o; }   // nothing thrown from this slot
  let j = f32(ii % SLOTS); let k = rec.b.x;
  let r1 = csHash(vec2f(j * 7.13 + k * 0.37, rec.b.z * 0.913 + rec.b.w * 1.37));
  let r2 = csHash(vec2f(rec.b.w * 0.53 + k * 1.91, j * 3.7 + rec.b.z * 0.29));
  let r3 = csHash(vec2f(r1 * 17.3 + k * 0.11, r2 * 29.1 + j * 0.7));
  let age = F.cam.w - rec.a.w;
  let life = mix(LIFE.x, LIFE.y, r1);
  if (age < 0.0 || age > life) { return o; }
  // the flight (sim/crestSpray.js puffAt): carried downwind toward CARRY of the wind at the drag's rate, lifted and back down
  let u = age / life;
  let dir = vec2f(cos(F.wind.y), sin(F.wind.y)); let across = vec2f(-dir.y, dir.x);
  let x = CRESTC * age + CARRY * F.wind.x * (age - (1.0 - exp(-DRAG * age)) / DRAG);
  let y = mix(TOP.x, TOP.y, r1) * s * sin(3.14159265 * pow(u, PEAK));
  let xz = rec.a.xz + dir * (x + (r3 - 0.5) * SPREAD) + across * (r2 - 0.5) * 2.0 * SPREAD;
  // over the water under it now, eased from the crest it left (the waves move on under a puff in flight)
  let under = csDisp(xz).y;
  let p = vec3f(xz.x, mix(rec.a.y, under, smoothstep(0.0, 1.0, u)) + y, xz.y);
  let toP = p - F.cam.xyz; let dist = length(toP); let vd = toP / max(dist, 1e-3);
  var cs = array<vec2f, 4>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(1.0, 1.0));   // a quad facing the eye
  let q = cs[vi];
  // drawn out along the wind as the eye sees it (foreshortened: seen down the wind it stays round)
  let w3 = vec3f(dir.x, 0.0, dir.y); let wa = w3 - vd * dot(w3, vd); let wl = length(wa);
  let side = select(normalize(cross(vec3f(0.0, 1.0, 0.0), vd) + vec3f(1e-4, 0.0, 0.0)), wa / max(wl, 1e-4), wl > 0.05);
  let up = normalize(cross(vd, side));
  let wdt = mix(SIZE.x, SIZE.y, sqrt(u)) * (0.75 + 0.5 * r2);
  o.pos = F.viewProj * vec4f(p + (side * q.x * (1.0 + (STRETCH - 1.0) * wl) + up * q.y) * 0.5 * wdt, 1.0);
  o.uv = q;
  // lit as the shore's spray: the sky and a forward lobe of the sun through the air; under a storm white in the overcast's light
  let mu = dot(vd, normalize(F.sun.xyz)); let gp = 0.6;
  let phase = (1.0 - gp * gp) / (4.0 * PI * pow(1.0 + gp * gp - 2.0 * gp * mu, 1.5));
  var Tair = vec3f(1.0); let inS = aerialParts(o.pos.xy, p, &Tair);
  let lit = 1.1 * (LIGHT.sun.rgb * (0.25 + 1.6 * phase) + LIGHT.sky.rgb * 1.1) / PI;
  o.light = mix(lit, stormMurkColour() * WHITE, F.storm.x) * Tair;
  o.seed = r1 * 31.0 + r2 * 7.0;
  o.alpha = s * ALPHA * mix(YOUNG, 1.0, smoothstep(0.0, 0.35, u)) * smoothstep(0.0, FADE_IN, age) * pow(1.0 - u, 1.3)
          * (1.0 - smoothstep(RANGE * FAR, RANGE, dist)) * smoothstep(NEAR.x, NEAR.y, dist);
  return o;
}
@fragment fn fs(v: PV) -> @location(0) vec4f {
  // a soft envelope torn at its rim and grained inside: a cloud of fine drops, not a ball
  let r = length(v.uv);
  let n = csNoise(v.uv * 2.0 + v.seed) * 0.6 + csNoise(v.uv * 4.5 + v.seed * 0.7) * 0.4;
  let grain = csNoise(v.uv * 11.0 + v.seed * 1.9);
  let al = clamp(exp(-2.6 * r * r) * smoothstep(0.2, 0.65, n + 0.3 * (1.0 - r)) * (0.5 + 0.7 * grain), 0.0, 1.0) * v.alpha;
  return vec4f(v.light * al, al);
}`;

export function createCrestSpray({ device, reg, frameBGL, frameStruct, sky, terrainBGL, hdrTarget, msaa = 1, depthFormat = 'depth32float', disp, foamMap }) {
  const { side, count } = emitterGrid();
  const slots = count * CREST_SPRAY.slots;
  const u = new Float32Array(4);
  const ubuf = device.createBuffer({ label: 'crest-spray', size: u.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const slotBytes = slots * 32;
  const dbuf = device.createBuffer({ label: 'crest-spray-slots', size: slotBytes, usage: GPUBufferUsage.STORAGE, mappedAtCreation: true });
  new Float32Array(dbuf.getMappedRange()).fill(-1);   // no slot thrown yet (a period index is never −1 on the scene clock)
  dbuf.unmap();
  const CU = GPUShaderStage.COMPUTE, VX = GPUShaderStage.VERTEX, VF = VX | GPUShaderStage.FRAGMENT;
  const tex = { sampleType: 'float', viewDimension: '2d-array' };
  const bglT = device.createBindGroupLayout({ label: 'crest-toss', entries: [
    { binding: 0, visibility: CU, texture: tex }, { binding: 1, visibility: CU, sampler: {} },
    { binding: 2, visibility: CU, buffer: { type: 'uniform' } }, { binding: 3, visibility: CU, buffer: { type: 'storage' } },
    { binding: 4, visibility: CU, buffer: { type: 'read-only-storage' } }, { binding: 5, visibility: CU, buffer: { type: 'uniform' } }] });
  const bglD = device.createBindGroupLayout({ label: 'crest-spray', entries: [
    { binding: 0, visibility: VF, buffer: { type: 'uniform' } }, { binding: 1, visibility: VX, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: VX, texture: tex }, { binding: 3, visibility: VX, sampler: {} }] });
  const sampler = device.createSampler({ label: 'crest-spray', addressModeU: 'repeat', addressModeV: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const dispView = disp.createView({ dimension: '2d-array' });
  // one toss group per foam map parity: the toss reads the buffer the map's last run wrote
  const bgT = [0, 1].map((p) => device.createBindGroup({ layout: bglT, entries: [{ binding: 0, resource: dispView }, { binding: 1, resource: sampler },
    { binding: 2, resource: { buffer: ubuf } }, { binding: 3, resource: { buffer: dbuf } }, ...foamMap.entries(4, p)] }));
  const bgD = device.createBindGroup({ layout: bglD, entries: [{ binding: 0, resource: { buffer: ubuf } }, { binding: 1, resource: { buffer: dbuf } },
    { binding: 2, resource: dispView }, { binding: 3, resource: sampler }] });
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  reg.add('crest-toss', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, terrainBGL, bglT] }),
    compute: { module: reg.shader('crest-toss', CREST_TOSS_WGSL(frameStruct)), entryPoint: 'toss' } });
  const m = reg.shader('crest-spray', CREST_SPRAY_WGSL(frameStruct));
  reg.add('crest-spray', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bglD] }), vertex: { module: m, entryPoint: 'vs' },
    fragment: { module: m, entryPoint: 'fs', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-strip', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  const stats = { instances: 0, draws: 0, tosses: 0 };   // draws, tosses: the draw calls and dispatches made so far
  let enabled = true;
  return {
    stats,
    // the in-page A/B: off runs and draws nothing
    get on() { return enabled; }, set on(v) { enabled = !!v; if (!enabled) stats.instances = 0; },
    // a frame: weight (sim/crestSpray.js crestSprayWeight now) and level (crestSprayLevel); either 0 skips both steps
    update({ weight, level }) {
      stats.instances = enabled && weight > 0.01 && level > 0 ? slots : 0;
      if (!stats.instances) return;
      u[0] = side; u[1] = Math.round(CREST_SPRAY.slots * Math.min(1, level)); u[2] = weight; u[3] = 0;
      device.queue.writeBuffer(ubuf, 0, u);
    },
    // in the water-sim pass after the water's foam map: bindFrame(pass) binds the frame's group 0 (render/water.js bindFrame)
    toss(pass, c, bindFrame, terrainBG) {
      if (!stats.instances) return;
      pass.setPipeline(reg.get('crest-toss')); bindFrame(pass); pass.setBindGroup(1, terrainBG); pass.setBindGroup(2, bgT[foamMap.parity]);
      pass.dispatchWorkgroups(Math.ceil(count / WG)); c.dispatches++; stats.tosses++;
    },
    // in the scene pass after the water, the frame's group already bound (group 0)
    draw(pass, c) {
      if (!stats.instances) return;
      pass.setPipeline(reg.get('crest-spray'));
      pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, bgD);
      pass.draw(4, stats.instances); c.calls++; stats.draws++;
    },
  };
}
