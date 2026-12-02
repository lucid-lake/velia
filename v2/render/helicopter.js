// The sightseeing helicopters' drawing (v2/sim/helicopter.js, v2/render/helicopterMesh.js): two pipelines,
//   'heli-solid'  lit, opaque: the body (one draw a helicopter: the LOD for its distance), white paint with a deep-red belly and cheat
//                 line (the second helicopter navy), dark bubble glass with the sky in it and the door frames, the skids, the fins
//   'heli-rotor'  premultiplied blend, depth-tested, no depth written: the main and the tail rotor's discs, each cut into two blades
//                 (a sharp leading edge and a motion-blur trail behind it, turning by the sim's angle at 408 and 2,550 rpm); their
//                 width kept to at least a pixel's worth (fwidth), so far off they fade into a faint disc instead of flickering
// Lit as the kayaks and the boats (render/kayaks.js COMMON: the sun, the sky light, the sky in the paint); aerial perspective as
// every far thing (finish), so a helicopter 5 km off sits in the haze.
//   const HR = createHeliRender({ device, reg, frameBGL, frameStruct, sky, shadow, hdrTarget, msaa, depthFormat, tier })
//   HR.update(helis, { eye, sunElevDeg })   once a frame (helis: the sim's; poses with on = false are not drawn)
//   HR.draw(pass, c)       the bodies (opaque)            HR.drawRotors(pass, c)   the discs (blended, after the sky)
import { COMMON } from './kayaks.js';
import { buildHeliMeshes, VF, SLOT, DRAW_M, lodFor, HUB, TAIL_HUB } from './helicopterMesh.js';
import { poseRows } from '../sim/kayak-clip.js';
import { navLevel } from '../sim/night.js';

const REC = 4, MAX = 4;   // vec4 per record (three pose rows; rotor angle, tail angle, night, livery); records
const f = (x) => x.toFixed(4);

const HELI_WGSL = (fs) => `${COMMON(fs)}
@group(2) @binding(0) var<storage, read> HI: array<vec4f>;
struct HV { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) n: vec3f, @location(2) lp: vec3f, @location(3) @interpolate(flat) slot: u32, @location(4) @interpolate(flat) inst: u32 }
@vertex fn vs(@location(0) p: vec3f, @location(1) n: vec3f, @location(2) slot: f32, @builtin(instance_index) ii: u32) -> HV {
  let r0 = HI[ii * ${REC}u]; let r1 = HI[ii * ${REC}u + 1u]; let r2 = HI[ii * ${REC}u + 2u];
  let p4 = vec4f(p, 1.0); let n4 = vec4f(n, 0.0);
  let wp = vec3f(dot(r0, p4), dot(r1, p4), dot(r2, p4)); let wn = vec3f(dot(r0, n4), dot(r1, n4), dot(r2, n4));
  var o: HV; o.pos = F.viewProj * vec4f(wp, 1.0); o.world = wp; o.n = wn; o.lp = p; o.slot = u32(slot + 0.5); o.inst = ii; return o;
}
fn hh3(p: vec3f) -> f32 { var q = fract(p * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn hn3(p: vec3f) -> f32 {
  let i = floor(p); let fr = fract(p); let u = fr * fr * (3.0 - 2.0 * fr);
  return mix(mix(mix(hh3(i), hh3(i + vec3f(1, 0, 0)), u.x), mix(hh3(i + vec3f(0, 1, 0)), hh3(i + vec3f(1, 1, 0)), u.x), u.y),
             mix(mix(hh3(i + vec3f(0, 0, 1)), hh3(i + vec3f(1, 0, 1)), u.x), mix(hh3(i + vec3f(0, 1, 1)), hh3(i + vec3f(1, 1, 1)), u.x), u.y), u.z);
}
// a band [a, b] in t, antialiased by w
fn band(t: f32, a: f32, b: f32, w: f32) -> f32 { return smoothstep(a - w, a + w, t) * (1.0 - smoothstep(b - w, b + w, t)); }
@fragment fn fsSolid(v: HV) -> @location(0) vec4f {
  let lp = v.lp; let p3 = HI[v.inst * ${REC}u + 3u];
  let aaY = max(fwidth(lp.y), 1e-4); let aaZ = max(fwidth(lp.z), 1e-4);
  let V = normalize(F.cam.xyz - v.world);
  var n = normalize(v.n); if (dot(n, V) < 0.0) { n = -n; }
  let lo = hn3(lp * 2.1); let hi = hn3(lp * 23.0);
  let trim = select(vec3f(0.36, 0.04, 0.035), vec3f(0.035, 0.07, 0.18), p3.w > 0.5);   // deep red (the second: navy)
  var alb = vec3f(0.74, 0.74, 0.72) * (0.96 + 0.04 * hi); var rough = 0.3 + 0.08 * lo; var metal = 0.0;
  switch (v.slot) {
    case ${SLOT.body}u: {
      // the cheat line and the belly in the trim colour, along the cabin and the engine bay (not the boom)
      let cab = 1.0 - smoothstep(2.9 - aaZ, 2.9 + aaZ, lp.z);
      let belly = band(lp.y, 0.6, 0.82, aaY) * smoothstep(0.3, 0.42, abs(lp.x)) * cab;
      let line = band(lp.y, 0.98, 1.1, aaY) * cab * step(-2.25, lp.z);
      alb = mix(alb, trim * (0.94 + 0.06 * hi), max(belly, line));
      // panel seams (the doors' and the cowl's) and a little exhaust soot aft
      let seam = 1.0 - smoothstep(0.0, aaZ * 1.2 + 0.006, min(abs(lp.z - 0.12), min(abs(lp.z - 1.02), abs(lp.z + 0.72))));
      alb *= 1.0 - 0.2 * seam * step(0.6, lp.y) * cab;
      alb = mix(alb, vec3f(0.08, 0.075, 0.07), smoothstep(2.4, 3.1, lp.z) * smoothstep(1.35, 1.0, lp.y) * 0.5 * cab);
      // the bubble: the windscreen over the nose and the roof's front (a centre post), the four doors' windows (their frames)
      let side = abs(lp.x);
      let front = step(lp.z, -0.7) * smoothstep(0.93 - aaY, 0.93 + aaY, lp.y + 0.12 * smoothstep(-1.2, -2.3, lp.z)) * (1.0 - band(lp.x, -0.02, 0.02, max(fwidth(lp.x), 1e-4)));
      let door = band(lp.z, -0.66, 0.98, aaZ) * band(lp.y, 1.13, 2.06, aaY) * step(0.3, side) * (1.0 - band(lp.z, 0.06, 0.18, aaZ));
      let glass = max(front * step(lp.y, 2.4), door);
      if (glass > 0.5) { alb = vec3f(0.02, 0.026, 0.03); rough = 0.03; }
    }
    case ${SLOT.dark}u: { alb = vec3f(0.06, 0.062, 0.066) * (0.9 + 0.2 * lo); rough = 0.45; }
    case ${SLOT.metal}u: { alb = vec3f(0.62, 0.63, 0.64) * (0.9 + 0.1 * lo); rough = 0.32; metal = 0.85; }
    case ${SLOT.red}u: { alb = mix(vec3f(0.74, 0.74, 0.72), trim, smoothstep(2.35, 2.45, lp.y) + (1.0 - smoothstep(1.55, 1.65, lp.y))); }
    default: {}
  }
  return finish(shade(v.world, n, alb, rough, metal, 0.0), v.pos.xy, v.world);
}
fn finishClear(rgb: vec3f, a: f32, px: vec2f, world: vec3f) -> vec4f { var Tair = vec3f(1.0); let inS = aerialParts(px, world, &Tair); return vec4f(rgb * Tair + inS * a, a); }
// the rotors: two blades each, angle ang (rad) turning counter-clockwise from above (the main; the tail its own way); in the disc
// at radius r and angle th, delta = how far the nearest blade has already passed (rad); the blade a sharp edge chord / r wide, a blur
// trail behind it (the shutter's sweep), the faint disc between; all widened to at least a pixel (fwidth) so a far disc reads smooth
fn blades(th: f32, ang: f32, r: f32, chord: f32, trail: f32, px: f32) -> f32 {
  let d = fract((th - ang) / ${f(Math.PI)}) * ${f(Math.PI)};
  let cw = max(chord / max(r, 0.05), px);
  let edge = (chord / max(r, 0.05)) / cw * (1.0 - smoothstep(0.0, cw, d));
  let blur = 0.32 * exp(-d / trail) * min(1.0, trail / (px * 3.0));
  return clamp(max(edge * 0.9, blur), 0.0, 0.92);
}
@fragment fn fsRotor(v: HV) -> @location(0) vec4f {
  let lp = v.lp; let p3 = HI[v.inst * ${REC}u + 3u];
  var a = 0.0; var r = 0.0;
  if (v.slot == ${SLOT.rotor}u) {
    r = length(lp.xz);
    let th = atan2(lp.x, -lp.z);
    a = blades(th, -p3.x, r, 0.26, 0.55, max(length(fwidth(lp.xz)) / max(r, 0.05), 1e-4)) * smoothstep(0.18, 0.3, r) * (1.0 - smoothstep(5.0, 5.03, r));
    a = max(a, 0.07 * smoothstep(0.3, 1.2, r));
  } else {
    let q = lp.yz - vec2f(${f(TAIL_HUB[1])}, ${f(TAIL_HUB[2])});
    r = length(q);
    a = blades(atan2(q.x, q.y), p3.y, r, 0.12, 0.9, max(length(fwidth(q)) / max(r, 0.02), 1e-4)) * (1.0 - smoothstep(0.71, 0.735, r));
    a = max(a, 0.07);
  }
  if (a < 0.003) { discard; }
  // the blades' dark paint in the sky's and the sun's light (no mirror: a blur has no sharp reflection)
  let up = select(-1.0, 1.0, F.cam.y > v.world.y);
  let n = vec3f(0.0, up, 0.0);
  let col = vec3f(0.03, 0.031, 0.034) / PI * (ambientAt(n) + sunPerp() * max(dot(n, normalize(F.sun.xyz)), 0.0));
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
  const mod = reg.shader('heli', HELI_WGSL(frameStruct));
  const vbuf = { arrayStride: VF * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }] };
  const layout = device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, bgl] });
  const blend = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' } };
  reg.add('heli-solid', { layout, vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsSolid', targets: [hdrTarget] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  reg.add('heli-rotor', { layout, vertex: { module: mod, entryPoint: 'vs', buffers: [vbuf] }, fragment: { module: mod, entryPoint: 'fsRotor', targets: [{ ...hdrTarget, blend }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: false, depthCompare: 'greater' }, multisample: { count: msaa } });
  const lite = tier !== 'full', drawM = lite ? DRAW_M.lite : DRAW_M.full;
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
      inst[k + 12] = p.rotor; inst[k + 13] = p.tail; inst[k + 14] = night; inst[k + 15] = H.def?.livery ?? 0;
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
