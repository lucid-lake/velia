// The scene's MSAA resolve, weighted by tone (Karis): where the scene draws at 4x MSAA, its samples are averaged after each
// is weighted by w = 1 / (1 + max(r, g, b) x exposure), then divided by the weights' sum. The hardware's plain average lets
// one bright sample (the low sun on a sail's leech, a backlit wing tip, the glare on a mast) dominate a pixel, so a thin
// dark edge against a bright sky lost its anti-aliasing after the tone curve: the pixel's mean sat on the bright side of the
// curve and the edge stepped. Weighting by the exposed brightness averages the samples nearer to how the tone curve
// will show them, so those edges keep their 4 coverage steps.
//   toneResolveAt(n, w, h)   the frame graph's rule: a 4x scene at or under TONE_RESOLVE.maxPx (larger frames keep the
//                            hardware resolve: the samples stored and read back cost more than the edge gains)
//   karisWeight(c, exposure) the weight's JS twin (the tests check the WGSL's maths here)
//   createToneResolve({ device, reg, graph, frameBGL, frameBG, offset })   its pipeline (group 'core': the frame needs it
//                            from the first frame) and its pass; the pass reads the multisampled 'hdr' target and writes the
//                            'resolve' target every later pass reads. It encodes nothing while the graph resolves in hardware
import { HEAD, FULLSCREEN } from './shaders.js';

export const TONE_RESOLVE = Object.freeze({ maxPx: 3.4e6 });
export const toneResolveAt = (n, w, h, R = TONE_RESOLVE) => n > 1 && w * h <= R.maxPx;
export const karisWeight = (c, exposure) => 1 / (1 + Math.max(c[0], c[1], c[2], 0) * exposure);

export const RESOLVE_WGSL = `${HEAD}${FULLSCREEN}
@group(1) @binding(0) var tMs: texture_multisampled_2d<f32>;
@fragment fn fs(v: VOut) -> @location(0) vec4f {
  let px = vec2i(v.pos.xy); let n = i32(textureNumSamples(tMs));
  var sum = vec4f(0.0); var ws = 0.0;
  for (var i = 0; i < n; i++) {
    let c = textureLoad(tMs, px, i);
    let w = 1.0 / (1.0 + max(max(c.r, c.g), max(c.b, 0.0)) * F.params.x);
    sum += c * w; ws += w;
  }
  return sum / ws;
}`;

export function createToneResolve({ device, reg, graph, frameBGL, frameBG, offset }) {
  const bgl = device.createBindGroupLayout({ label: 'tone-resolve', entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'unfilterable-float', multisampled: true } }] });
  const layout = device.createPipelineLayout({ label: 'tone-resolve', bindGroupLayouts: [frameBGL, bgl] });
  const mod = reg.shader('tone-resolve', RESOLVE_WGSL);
  const prev = reg.group('core');
  try { reg.add('tone-resolve', { layout, vertex: { module: mod, entryPoint: 'vs' }, fragment: { module: mod, entryPoint: 'fs', targets: [{ format: graph.hdrFormat }] }, primitive: { topology: 'triangle-list' } }); } finally { reg.group(prev); }
  let bg = null;
  const bind = (t) => { bg = t.toneResolve ? device.createBindGroup({ layout: bgl, entries: [{ binding: 0, resource: t.hdrView }] }) : null; };
  graph.onResize(bind);
  if (graph.targets.hdr) bind(graph.targets);
  graph.addPass({ name: 'resolve', kind: 'custom', encode(enc, ctx, c, ts) {
    if (!bg) return false;
    const p = enc.beginRenderPass({ label: 'tone-resolve', colorAttachments: [{ view: graph.targets.resolveView, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }], ...(ts ? { timestampWrites: ts } : {}) });
    p.setPipeline(reg.get('tone-resolve')); p.setBindGroup(0, frameBG, [offset()]); p.setBindGroup(1, bg); p.draw(3); p.end();
    c.calls++;
    return true;
  } });
}
