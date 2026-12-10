// The other starts' places, drawn in the harbour's detail (render/placeMesh.js builds them; render/harbour.js owns the pipelines,
// the bind group layouts and the frame's calls and hands them in): Zephyr Cove's beach, pier and resort buildings; Tahoe City's
// marina and Commons Beach; Emerald Bay's piers. Each place is one static mesh in the harbour's pipeline with its own origin uniform: all of it within
// PLACE.propsM, its first farCount indices (buildings, decks, piles, rails) out to RANGE, nothing beyond. Its buildings and decks
// cast into the terrain's sun map; its rental craft leave the harbour's contact shade; its beach gear casts its own shadows: each
// outline vertex slides down the sun's way onto its group's ground plane (one draw, multiplied into the sand; the depth it writes
// stops two outlines darkening the same sand twice).
//   const PL = createPlaces({ device, reg, frameBGL, frameStruct, sky, shadow, drawBGL, shBGL, hdrTarget, msaa, depthFormat, tier, ready, errors })
//   PL.update(eye, viewProj, t); PL.draw(pass, c); PL.shadowDraw(pass, c, shPlanes); await PL.prime(eye); PL.settled(eye)
import { SHADOW_STRUCT, SHADOW_READ } from './shadow-read.js';
import { frustumPlanes, boxInFrustum } from '../terrain/quadtree.js';
import { buildPlace, PLACE, CAST_FLOATS } from './placeMesh.js';
import { STRIDE } from './harbourMesh.js';
import { CRAFT } from './rentalCraft.js';

// each place's box (world x0, z0, x1, z1: the range tests before its plan is in) and its plan
export const PLACES = Object.freeze([
  Object.freeze({ id: 'zephyr', box: Object.freeze([12960, -6400, 13240, -5560]), plan: () => import('../assets/towns/place-zephyr.json') }),
  Object.freeze({ id: 'tahoecity', box: Object.freeze([-3660, -24370, -2950, -23700]), plan: () => import('../assets/towns/place-tahoecity.json') }),
  Object.freeze({ id: 'emerald', box: Object.freeze([-560, -640, 2420, 990]), plan: () => import('../assets/towns/place-emerald.json') }),
]);
export const PLACE_RANGE = Object.freeze({ draw: 6000, load: 6500, lift: 0.08, slideMax: 12, dark: 0.66 });

export const PLACE_CAST_WGSL = (fs) => `diagnostic(off, derivative_uniformity);
${fs}
@group(0) @binding(0) var<uniform> F: Frame;
@group(2) @binding(0) var tShadowT: texture_depth_2d;
@group(2) @binding(1) var sShadowT: sampler_comparison;
${SHADOW_STRUCT}
@group(2) @binding(2) var<uniform> SH: Shadow;
struct HarbourU { t: vec4f, origin: vec4f }
@group(2) @binding(3) var<uniform> HU: HarbourU;
${SHADOW_READ('tShadowT', 'sShadowT')}
struct CVO { @builtin(position) pos: vec4f, @location(0) world: vec3f, @location(1) w: f32 }
// p: (x, the height over the plane, z) from the origin; g: the plane a + gx x + gz z; w: the share of the sun this vertex stops
@vertex fn vs(@location(0) p: vec3f, @location(1) g: vec3f, @location(2) w: f32) -> CVO {
  let s = normalize(F.sun.xyz);
  let t = min(p.y / max(s.y - g.y * s.x - g.z * s.z, 0.12), ${PLACE_RANGE.slideMax.toFixed(1)});
  let x = p.x - s.x * t; let z = p.z - s.z * t;
  var o: CVO; o.w = w; o.world = vec3f(x, g.x + g.y * x + g.z * z + ${PLACE_RANGE.lift.toFixed(3)}, z) + HU.origin.xyz;
  o.pos = F.viewProj * vec4f(o.world, 1.0); return o;
}
@fragment fn fs(v: CVO) -> @location(0) vec4f {
  let s = normalize(F.sun.xyz);
  var sunK = smoothstep(0.02, 0.1, s.y) * clamp(F.storm.y, 0.0, 1.0);
  if (sunK > 0.001) { sunK *= shadowAt(v.world, max(s.y, 0.05)); }
  return vec4f(vec3f(1.0 - ${PLACE_RANGE.dark.toFixed(2)} * sunK * smoothstep(0.0, 1.0, v.w)), 1.0);
}`;

const near = (eye, b, r) => Math.hypot(Math.max(b[0] - eye[0], 0, eye[0] - b[2]), Math.max(b[1] - eye[2], 0, eye[2] - b[3])) < r;

export function createPlaces({ device, reg, frameBGL, frameStruct, sky, shadow, drawBGL, shBGL, hdrTarget, msaa = 1, depthFormat = 'depth32float', tier = 'full', ready = () => true, errors = [] }) {
  const stats = { places: {}, draws: 0 };
  const mod = reg.shader('place-cast', PLACE_CAST_WGSL(frameStruct));
  reg.add('place-cast', { layout: device.createPipelineLayout({ bindGroupLayouts: [frameBGL, sky.skyBGL, drawBGL] }),
    vertex: { module: mod, entryPoint: 'vs', buffers: [{ arrayStride: CAST_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32' }] }] },
    fragment: { module: mod, entryPoint: 'fs', targets: [{ format: hdrTarget.format, blend: { color: { operation: 'add', srcFactor: 'zero', dstFactor: 'src' }, alpha: { operation: 'add', srcFactor: 'zero', dstFactor: 'one' } } }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' }, depthStencil: { format: depthFormat, depthWriteEnabled: true, depthCompare: 'greater' }, multisample: { count: msaa } });
  const mk = (a, usage, label) => { const bytes = a instanceof ArrayBuffer ? new Uint8Array(a) : new Uint8Array(a.buffer, a.byteOffset, a.byteLength); const b = device.createBuffer({ label, size: Math.max(16, Math.ceil(bytes.byteLength / 4) * 4), usage: usage | GPUBufferUsage.COPY_DST }); device.queue.writeBuffer(b, 0, bytes); return b; };
  const planes = new Float64Array(20);
  const rows = PLACES.map((P) => ({ P, loadP: null, plan: null, failed: false, mesh: null, drawn: false, props: false }));
  const load = (R) => (R.loadP ??= R.P.plan().then((m) => { R.plan = m.default ?? m; }).catch((e) => { R.failed = true; errors.push(`place ${R.P.id}: ${e?.message ?? e}`); }));
  function build(R) {
    const t0 = performance.now(), M = buildPlace(R.plan, { tier });
    R.mesh = M;
    R.vbuf = mk(M.V, GPUBufferUsage.VERTEX, `place-verts-${R.P.id}`); R.ibuf = mk(M.I, GPUBufferUsage.INDEX, `place-index-${R.P.id}`);
    R.ubuf = device.createBuffer({ label: `place-u-${R.P.id}`, size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    R.U4 = new Float32Array(8); R.U4[4] = M.origin[0]; R.U4[6] = M.origin[1]; device.queue.writeBuffer(R.ubuf, 0, R.U4);
    R.shadeU = device.createBuffer({ label: `place-shade-u-${R.P.id}`, size: 16 + CRAFT.shadeMax * 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    if (M.shade) {
      R.svbuf = mk(M.shade.P, GPUBufferUsage.VERTEX, `place-shade-verts-${R.P.id}`); R.sibuf = mk(M.shade.I, GPUBufferUsage.INDEX, `place-shade-index-${R.P.id}`); R.shadeN = M.shade.I.length;
      const u = new Float32Array(4 + CRAFT.shadeMax * 8); u[0] = M.shade.count; u.set(M.shade.records, 4); device.queue.writeBuffer(R.shadeU, 0, u);
    }
    if (M.cast.count) R.cbuf = mk(M.cast.V, GPUBufferUsage.VERTEX, `place-cast-${R.P.id}`);
    R.drawBG = device.createBindGroup({ label: `place-${R.P.id}`, layout: drawBGL, entries: [{ binding: 0, resource: shadow.view }, { binding: 1, resource: shadow.sampler }, { binding: 2, resource: { buffer: shadow.buffer } }, { binding: 3, resource: { buffer: R.ubuf } }, { binding: 4, resource: { buffer: R.shadeU } }] });
    R.shBG = device.createBindGroup({ label: `place-shadow-${R.P.id}`, layout: shBGL, entries: [{ binding: 0, resource: { buffer: shadow.buffer } }, { binding: 1, resource: { buffer: R.ubuf } }] });
    stats.places[R.P.id] = { triangles: M.I.length / 3, farTriangles: M.farCount / 3, shadowTris: M.shadowCount / 3, castTris: M.cast.count / 3, verts: M.verts, buildMs: +(performance.now() - t0).toFixed(1), counts: M.counts, bytes: M.V.byteLength + M.I.byteLength };
  }
  let on = true;   // the in-page A/B (setDraw): the places' update, draw and shadows off and on in place
  return {
    stats, rows, setDraw(v) { on = !!v; },
    async prime(eye) { for (const R of rows) if (near(eye, R.P.box, PLACE_RANGE.load)) { await load(R); if (R.plan && !R.mesh) build(R); } },
    settled(eye) { return rows.every((R) => R.failed || !near(eye, R.P.box, PLACE_RANGE.draw) || (!!R.mesh && ready())); },
    update(eye, viewProj, t = 0) {
      stats.draws = 0;
      frustumPlanes(viewProj, planes);
      for (const R of rows) {
        R.drawn = false;
        if (!on) continue;
        if (R.failed || !near(eye, R.P.box, PLACE_RANGE.load)) continue;
        if (!R.loadP) load(R);
        if (R.plan && !R.mesh) { build(R); continue; }   // built this frame, drawn from the next
        if (!R.mesh || !ready() || !near(eye, R.P.box, PLACE_RANGE.draw)) continue;
        const b = R.mesh.box;
        if (!boxInFrustum(planes, b[0], b[1], b[2], b[3], b[4], b[5])) continue;
        R.drawn = true; R.props = near(eye, R.P.box, PLACE.propsM);
        R.U4[0] = t % 1000; device.queue.writeBuffer(R.ubuf, 0, R.U4);
        stats.draws += 1 + (R.props ? (R.cbuf ? 1 : 0) + (R.shadeN ? 1 : 0) : 0);
      }
    },
    draw(pass, c) {
      for (const R of rows) {
        if (!R.drawn) continue;
        const n = R.props ? R.mesh.I.length : R.mesh.farCount;
        pass.setBindGroup(1, sky.skyBG); pass.setBindGroup(2, R.drawBG);
        pass.setPipeline(reg.get('harbour'));
        pass.setVertexBuffer(0, R.vbuf); pass.setIndexBuffer(R.ibuf, 'uint32'); pass.drawIndexed(n); c.calls++; c.triangles += n / 3;
        if (!R.props) continue;
        if (R.cbuf) { pass.setPipeline(reg.get('place-cast')); pass.setVertexBuffer(0, R.cbuf); pass.draw(R.mesh.cast.count); c.calls++; c.triangles += R.mesh.cast.count / 3; }
        if (R.shadeN) { pass.setPipeline(reg.get('harbour-shade')); pass.setVertexBuffer(0, R.svbuf); pass.setIndexBuffer(R.sibuf, 'uint32'); pass.drawIndexed(R.shadeN); c.calls++; c.triangles += R.shadeN / 3; }
      }
    },
    // the buildings and the decks into the terrain's sun map (the first shadowCount indices)
    shadowDraw(pass, c, shPlanes) {
      if (!ready()) return;
      for (const R of rows) {
        if (!R.mesh?.shadowCount || !R.drawn) continue;
        const b = R.mesh.box;
        if (!boxInFrustum(shPlanes, b[0], b[1], b[2], b[3], b[4], b[5])) continue;
        pass.setBindGroup(1, R.shBG); pass.setPipeline(reg.get('harbour-shadow'));
        pass.setVertexBuffer(0, R.vbuf); pass.setIndexBuffer(R.ibuf, 'uint32'); pass.drawIndexed(R.mesh.shadowCount); c.calls++;
      }
    },
  };
}
export { STRIDE as PLACE_STRIDE };
