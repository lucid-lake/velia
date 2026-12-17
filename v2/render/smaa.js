// SMAA 1x (Jimenez et al., the reference v2.8, MIT; ATTRIBUTION.md) on the frames the scene draws at one sample (an iPad at
// Battery, a desk whose GPU shades every sample, any level at MSAA 1): the composite writes its 8-bit picture to the 'ldr'
// target (engine/frame.js), then three passes put it on the swap chain:
//   edges    luma edge detection on the tonemapped, encoded picture (threshold SMAA.threshold, local contrast adaptation x 2)
//   weights  for each edge, the search along it (SMAA.steps steps of 2 pixels, bilinear fetches of 4 edges at once), the
//            crossing edges at both ends, the area table's coverage for that pattern, and the corner rounding (SMAA.corner)
//   blend    each pixel mixed with the neighbour across its strongest edge by that coverage; a highlight (every channel at or
//            over SMAA.highlight: the glint's sparks on the water, a crest) is never darkened by it, only its dark side is
//            blended toward it, so the sparks keep their size and the edge keeps its step
// No diagonal search (the orthogonal patterns carry the mast's and the leech's steps at the 1x cost). Not FXAA, which blurs
// the texture inside a surface (the drape, the terrain's detail); SMAA moves only pixels on a found edge's staircase.
//   createSmaa({ device, reg, graph, context, format }) → { target, ready }: target() is the composite's target this frame
//   ('ldr' while the chain runs, else 'swap'); the chain's pass ('smaa', after the composite) encodes only on those frames
import { AREA_B64, SEARCH_B64 } from './smaaTex.js';

export const SMAA = Object.freeze({ threshold: 0.1, steps: 16, corner: 0.25, area: 80, search: [66, 33], highlight: 0.8 });

const VS = `struct VOut { @builtin(position) pos: vec4f }
@vertex fn vs(@builtin(vertex_index) i: u32) -> VOut {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var o: VOut; o.pos = vec4f(p[i], 0.0, 1.0); return o;
}
`;

export const SMAA_EDGES_WGSL = `${VS}
@group(0) @binding(0) var tColor: texture_2d<f32>;
fn luma(p: vec2i) -> f32 { let hi = vec2i(textureDimensions(tColor)) - vec2i(1); return dot(textureLoad(tColor, clamp(p, vec2i(0), hi), 0).rgb, vec3f(0.2126, 0.7152, 0.0722)); }
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let p = vec2i(v.pos.xy);
  let L = luma(p); let Ll = luma(p + vec2i(-1, 0)); let Lt = luma(p + vec2i(0, -1));
  let d = abs(vec2f(L) - vec2f(Ll, Lt));
  var e = step(vec2f(${SMAA.threshold}), d);
  if (e.x + e.y == 0.0) { return vec4f(0.0); }
  var m = max(d, abs(vec2f(L) - vec2f(luma(p + vec2i(1, 0)), luma(p + vec2i(0, 1)))));
  m = max(m, abs(vec2f(Ll, Lt) - vec2f(luma(p + vec2i(-2, 0)), luma(p + vec2i(0, -2)))));
  e *= step(vec2f(max(m.x, m.y)), 2.0 * d);
  return vec4f(e, 0.0, 0.0);
}`;

export const SMAA_WEIGHTS_WGSL = `${VS}
@group(0) @binding(0) var tEdges: texture_2d<f32>;
@group(0) @binding(1) var tArea: texture_2d<f32>;
@group(0) @binding(2) var tSearch: texture_2d<f32>;
@group(0) @binding(3) var sLin: sampler;
const STEPS = ${SMAA.steps};
fn ed(t: vec2f) -> vec2f { return textureSampleLevel(tEdges, sLin, t, 0.0).rg; }
// the search table: the pixels the last step overshot, by the 4 edges the last fetch saw (e on a 1/32 lattice); right: + 33
fn slen(e: vec2f, right: i32) -> f32 { let c = vec2i(round(e * 32.0)); return textureLoad(tSearch, vec2i(c.x + right, c.y), 0).r * 255.0; }
fn xLeft(t0: vec2f, end: f32, rt: vec2f) -> f32 {
  var t = t0; var e = vec2f(0.0, 1.0);
  for (var i = 0; i < STEPS; i++) { if (!(t.x > end && e.g > 0.8281 && e.r == 0.0)) { break; } e = ed(t); t.x -= 2.0 * rt.x; }
  return t.x + rt.x * (3.25 - slen(e, 0));
}
fn xRight(t0: vec2f, end: f32, rt: vec2f) -> f32 {
  var t = t0; var e = vec2f(0.0, 1.0);
  for (var i = 0; i < STEPS; i++) { if (!(t.x < end && e.g > 0.8281 && e.r == 0.0)) { break; } e = ed(t); t.x += 2.0 * rt.x; }
  return t.x - rt.x * (3.25 - slen(e, 33));
}
fn yUp(t0: vec2f, end: f32, rt: vec2f) -> f32 {
  var t = t0; var e = vec2f(1.0, 0.0);
  for (var i = 0; i < STEPS; i++) { if (!(t.y > end && e.r > 0.8281 && e.g == 0.0)) { break; } e = ed(t); t.y -= 2.0 * rt.y; }
  return t.y + rt.y * (3.25 - slen(e.gr, 0));
}
fn yDown(t0: vec2f, end: f32, rt: vec2f) -> f32 {
  var t = t0; var e = vec2f(1.0, 0.0);
  for (var i = 0; i < STEPS; i++) { if (!(t.y < end && e.r > 0.8281 && e.g == 0.0)) { break; } e = ed(t); t.y += 2.0 * rt.y; }
  return t.y - rt.y * (3.25 - slen(e.gr, 33));
}
// the area table (the square root of the distances, the crossing edges' pattern) → the coverage on each side of the edge
fn area(d: vec2f, e1: f32, e2: f32) -> vec2f {
  return textureSampleLevel(tArea, sLin, (16.0 * round(4.0 * vec2f(e1, e2)) + sqrt(d) + 0.5) / ${SMAA.area}.0, 0.0).rg;
}
fn rounding(d: vec2f) -> vec2f { let lr = step(d, d.yx); return ${(1 - SMAA.corner).toFixed(2)} * lr / (lr.x + lr.y); }
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(tEdges)); let rt = 1.0 / size;
  let px = v.pos.xy; let uv = px * rt;
  let e = textureLoad(tEdges, vec2i(px), 0).rg;
  if (e.x + e.y == 0.0) { return vec4f(0.0); }
  let o0 = uv.xyxy + rt.xyxy * vec4f(-0.25, -0.125, 1.25, -0.125);
  let o1 = uv.xyxy + rt.xyxy * vec4f(-0.125, -0.25, -0.125, 1.25);
  let o2 = vec4f(o0.xz, o1.yw) + vec4f(-2.0, 2.0, -2.0, 2.0) * rt.xxyy * f32(STEPS);
  var w = vec4f(0.0);
  if (e.g > 0.0) {   // an edge at the north
    let l = vec2f(xLeft(o0.xy, o2.x, rt), o1.y); let r = vec2f(xRight(o0.zw, o2.y, rt), o1.y);
    let d = abs(round(vec2f(l.x, r.x) * size.x - px.x));
    let e1 = ed(l).r; let e2 = textureSampleLevel(tEdges, sLin, r, 0.0, vec2i(1, 0)).r;
    let k = rounding(d); var f = vec2f(1.0);
    let a = vec2f(l.x, uv.y); let b = vec2f(r.x, uv.y);
    f.x -= k.x * textureSampleLevel(tEdges, sLin, a, 0.0, vec2i(0, 1)).r + k.y * textureSampleLevel(tEdges, sLin, b, 0.0, vec2i(1, 1)).r;
    f.y -= k.x * textureSampleLevel(tEdges, sLin, a, 0.0, vec2i(0, -2)).r + k.y * textureSampleLevel(tEdges, sLin, b, 0.0, vec2i(1, -2)).r;
    let ar = area(d, e1, e2) * clamp(f, vec2f(0.0), vec2f(1.0)); w.x = ar.x; w.y = ar.y;
  }
  if (e.r > 0.0) {   // an edge at the west
    let u = vec2f(o0.x, yUp(o1.xy, o2.z, rt)); let dn = vec2f(o0.x, yDown(o1.zw, o2.w, rt));
    let d = abs(round(vec2f(u.y, dn.y) * size.y - px.y));
    let e1 = ed(u).g; let e2 = textureSampleLevel(tEdges, sLin, dn, 0.0, vec2i(0, 1)).g;
    let k = rounding(d); var f = vec2f(1.0);
    let a = vec2f(uv.x, u.y); let b = vec2f(uv.x, dn.y);
    f.x -= k.x * textureSampleLevel(tEdges, sLin, a, 0.0, vec2i(1, 0)).g + k.y * textureSampleLevel(tEdges, sLin, b, 0.0, vec2i(1, 1)).g;
    f.y -= k.x * textureSampleLevel(tEdges, sLin, a, 0.0, vec2i(-2, 0)).g + k.y * textureSampleLevel(tEdges, sLin, b, 0.0, vec2i(-2, 1)).g;
    let ar = area(d, e1, e2) * clamp(f, vec2f(0.0), vec2f(1.0)); w.z = ar.x; w.w = ar.y;
  }
  return w;
}`;

export const SMAA_BLEND_WGSL = `${VS}
@group(0) @binding(0) var tColor: texture_2d<f32>;
@group(0) @binding(1) var tW: texture_2d<f32>;
@group(0) @binding(2) var sLin: sampler;
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(tColor)); let rt = 1.0 / size; let hi = vec2i(size) - vec2i(1);
  let p = vec2i(v.pos.xy); let uv = v.pos.xy * rt;
  let here = textureLoad(tW, p, 0);
  // the weights on this pixel's four sides: right (its right neighbour's west edge), bottom (the pixel below's north edge), left, top
  let a = vec4f(textureLoad(tW, min(p + vec2i(1, 0), hi), 0).a, textureLoad(tW, min(p + vec2i(0, 1), hi), 0).g, here.z, here.x);
  let mine = textureLoad(tColor, p, 0).rgb;
  if (dot(a, vec4f(1.0)) < 1e-5) { return vec4f(mine, 1.0); }
  let h = max(a.x, a.z) > max(a.y, a.w);
  let off = select(vec4f(0.0, a.y, 0.0, a.w), vec4f(a.x, 0.0, a.z, 0.0), h);
  var bw = select(a.yw, a.xz, h); bw /= bw.x + bw.y;
  let c = uv.xyxy + off * vec4f(rt, -rt);
  let mixed = bw.x * textureSampleLevel(tColor, sLin, c.xy, 0.0).rgb + bw.y * textureSampleLevel(tColor, sLin, c.zw, 0.0).rgb;
  return vec4f(select(mixed, max(mixed, mine), min(min(mine.r, mine.g), mine.b) >= ${SMAA.highlight}), 1.0);
}`;

const bytes = (b64) => Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0));

export function createSmaa({ device, reg, graph, context, format }) {
  const F = GPUShaderStage.FRAGMENT, tex = { texture: { sampleType: 'float' } }, smp = { sampler: { type: 'filtering' } };
  const layout = (label, kinds) => { const bgl = device.createBindGroupLayout({ label, entries: kinds.map((k, binding) => ({ binding, visibility: F, ...k })) }); return [bgl, device.createPipelineLayout({ label, bindGroupLayouts: [bgl] })]; };
  const [edgeBGL, edgeL] = layout('smaa-edges', [tex]), [wBGL, wL] = layout('smaa-weights', [tex, tex, tex, smp]), [bBGL, bL] = layout('smaa-blend', [tex, tex, smp]);
  const pipe = (name, code, lay, fmt) => { const mod = reg.shader(name, code); reg.add(name, { layout: lay, vertex: { module: mod, entryPoint: 'vs' }, fragment: { module: mod, entryPoint: 'fs', targets: [{ format: fmt }] }, primitive: { topology: 'triangle-list' } }); };
  const prev = reg.group('post');
  try { pipe('smaa-edges', SMAA_EDGES_WGSL, edgeL, 'rg8unorm'); pipe('smaa-weights', SMAA_WEIGHTS_WGSL, wL, 'rgba8unorm'); pipe('smaa-blend', SMAA_BLEND_WGSL, bL, format); } finally { reg.group(prev); }
  const N = SMAA.area, [sw, sh] = SMAA.search;
  const area = device.createTexture({ label: 'smaa-area', size: [N, N], format: 'rg8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture: area }, bytes(AREA_B64), { bytesPerRow: N * 2 }, [N, N]);
  const search = device.createTexture({ label: 'smaa-search', size: [sw, sh], format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture: search }, bytes(SEARCH_B64), { bytesPerRow: sw }, [sw, sh]);
  const sampler = device.createSampler({ label: 'smaa', magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' });
  let edges = null, weights = null, bgs = null, on = false;
  function resize(t) {
    edges?.destroy(); weights?.destroy(); edges = weights = bgs = null;
    if (!t.ldr) return;
    const make = (label, fmt) => device.createTexture({ label, size: [t.w, t.h], format: fmt, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    edges = make('smaa-edges', 'rg8unorm'); weights = make('smaa-weights', 'rgba8unorm');
    const ev = edges.createView(), wv = weights.createView(), bg = (layout, list) => device.createBindGroup({ layout, entries: list.map((resource, binding) => ({ binding, resource })) });
    bgs = { edges: bg(edgeBGL, [t.ldrView]), weights: bg(wBGL, [ev, area.createView(), search.createView(), sampler]), blend: bg(bBGL, [t.ldrView, wv, sampler]), ev, wv };
  }
  graph.onResize(resize);
  if (graph.targets.hdr) resize(graph.targets);
  const ready = () => !!bgs && reg.ready('post');
  const run = (enc, label, view, pipeline, bg, ts, first, last) => {
    const p = enc.beginRenderPass({ label, colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }],
      ...(ts && (first || last) ? { timestampWrites: { querySet: ts.querySet, ...(first ? { beginningOfPassWriteIndex: ts.beginningOfPassWriteIndex } : {}), ...(last ? { endOfPassWriteIndex: ts.endOfPassWriteIndex } : {}) } } : {}) });
    p.setPipeline(reg.get(pipeline)); p.setBindGroup(0, bg); p.draw(3); p.end();
  };
  graph.addPass({ name: 'smaa', kind: 'custom', encode(enc, ctx, c, ts) {
    if (!on) return false;   // the composite drew to the swap chain this frame
    run(enc, 'smaa-edges', bgs.ev, 'smaa-edges', bgs.edges, ts, true, false);
    run(enc, 'smaa-weights', bgs.wv, 'smaa-weights', bgs.weights, ts, false, false);
    run(enc, 'smaa-blend', context.getCurrentTexture().createView(), 'smaa-blend', bgs.blend, ts, false, true);
    c.calls += 3;
    return true;
  } });
  // the composite's target, read once a frame as its pass begins: the chain's pass then follows the same choice
  const target = () => ((on = ready()) ? 'ldr' : 'swap');
  return { target, get on() { return on; } };
}
