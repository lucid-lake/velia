// The post anti-aliasing (render/resolve.js, render/smaa.js, engine/frame.js): the tone resolve's weight and its frame-size
// rule, the frame graph's targets and pass descriptors with it on and off (a fake device), the composite's 'ldr' target for
// SMAA, and SMAA's two tables (their sizes and values).
import test from 'node:test';
import assert from 'node:assert/strict';
import { karisWeight, toneResolveAt, TONE_RESOLVE } from '../render/resolve.js';
import { createFrameGraph, PIXEL_PASSES } from '../engine/frame.js';
import { AREA_B64, SEARCH_B64 } from '../render/smaaTex.js';
import { SMAA } from '../render/smaa.js';

globalThis.GPUTextureUsage ??= { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 };

test('the Karis weight: 1 / (1 + the brightest channel x the exposure); a bright sample counts less, black counts 1', () => {
  assert.equal(karisWeight([0, 0, 0], 1), 1);
  assert.equal(karisWeight([1, 0.2, 0.1], 1), 0.5);
  assert.equal(karisWeight([0.1, 3, 0.2], 2), 1 / 7);
  // an edge pixel: 2 samples of a bright sky (exposed 8), 2 of a dark mast (0.02): the weighted mean sits near the mast's side
  const sky = [8, 8, 8], mast = [0.02, 0.02, 0.02], s = [sky, sky, mast, mast];
  const w = s.map((c) => karisWeight(c, 1)), mean = s.reduce((a, c, i) => a + c[0] * w[i], 0) / w.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(mean - (2 * 8 / 9 + 2 * 0.02 / 1.02) / (2 / 9 + 2 / 1.02)) < 1e-12);
  assert.ok(mean < 1.5 && mean > 0.5, `the tone-weighted edge ${mean.toFixed(3)}; the plain average would be 4.01`);
});

test('the tone resolve\'s rule: a multisampled scene at or under 3.4 Mpx; one sample or a larger frame keeps the hardware resolve', () => {
  assert.equal(TONE_RESOLVE.maxPx, 3.4e6);
  assert.equal(toneResolveAt(4, 1920, 1080), true);
  assert.equal(toneResolveAt(4, 1280, 720), true);
  assert.equal(toneResolveAt(4, 2560, 1328), true);
  assert.equal(toneResolveAt(4, 2560, 1600), false, '4.1 Mpx');
  assert.equal(toneResolveAt(1, 1280, 720), false);
});

// a fake device that keeps every texture and render pass descriptor it was given
const fake = () => {
  const textures = [], passes = [];
  const device = {
    createTexture: (d) => { const t = { ...d, createView: () => ({ of: d.label }), destroy() { t.gone = true; } }; textures.push(t); return t; },
    createCommandEncoder: () => ({ beginRenderPass: (d) => { passes.push(d); return { end() {} }; }, finish: () => ({}) }),
    queue: { submit() {} },
  };
  return { device, textures, passes, live: (label) => textures.filter((t) => t.label === label && !t.gone) };
};
const context = { getCurrentTexture: () => ({ createView: () => ({ of: 'swap' }) }) };
const scenePass = (graph) => graph.addPass({ name: 'scene', target: 'hdr', clear: [0, 0, 0, 1], depth: true, draw() {} });

test('the frame graph with the tone resolve: the 4x colour stored and bindable, no hardware resolve; without it, the hardware resolve', () => {
  for (const [rule, w, h, tone] of [[toneResolveAt, 1280, 720, true], [toneResolveAt, 2560, 1600, false], [null, 1280, 720, false], [false, 1280, 720, false]]) {
    const f = fake();
    const graph = createFrameGraph({ device: f.device, context, format: 'bgra8unorm', msaa: 4, toneResolve: rule });
    graph.resize(w, h); scenePass(graph); graph.render({});
    const hdr = f.live('hdr')[0], color = f.passes[0].colorAttachments[0];
    assert.equal(graph.targets.toneResolve, tone, `${w} x ${h} ${rule ? 'rule' : String(rule)}`);
    assert.equal(!!(hdr.usage & GPUTextureUsage.TEXTURE_BINDING), tone, 'the resolve pass reads the samples');
    assert.equal(color.storeOp, tone ? 'store' : 'discard');
    assert.equal(color.resolveTarget === undefined, tone);
    assert.ok(graph.targets.resolveView, 'every later pass still reads the resolve target');
  }
});

test('a live MSAA switch to 1 drops the tone resolve (the scene stores its one sample); back at 4 it returns', () => {
  const f = fake();
  const graph = createFrameGraph({ device: f.device, context, format: 'bgra8unorm', msaa: 4, toneResolve: toneResolveAt });
  graph.resize(1280, 720);
  graph.setMsaa(1); assert.equal(graph.targets.toneResolve, false);
  graph.setMsaa(4); assert.equal(graph.targets.toneResolve, true);
});

test('the ldr target: made only where ldr(n) says (at one sample), in the swap chain\'s format; the composite\'s target follows its pass', () => {
  const f = fake();
  const graph = createFrameGraph({ device: f.device, context, format: 'bgra8unorm', msaa: 1, ldr: (n) => n === 1 });
  graph.resize(640, 360);
  assert.equal(f.live('ldr').length, 1); assert.equal(f.live('ldr')[0].format, 'bgra8unorm');
  let to = 'ldr';
  graph.addPass({ name: 'composite', target: () => to, clear: [0, 0, 0, 1], draw() {} });
  graph.render({}); to = 'swap'; graph.render({});
  assert.deepEqual(f.passes.map((d) => d.colorAttachments[0].view.of), ['ldr', 'swap']);
  graph.setMsaa(4); assert.equal(f.live('ldr').length, 0, 'no ldr target at MSAA 4');
  assert.equal(graph.targets.ldrView, null);
});

test('the pixel passes the governor reads and the diag sweep never skips', () => {
  assert.deepEqual([...PIXEL_PASSES].sort(), ['composite', 'resolve', 'scene', 'smaa']);
});

test('SMAA\'s tables: the 1x orthogonal area table 80 x 80 RG8, the search table 66 x 33 R8 of lengths 0-2', () => {
  const area = Buffer.from(AREA_B64, 'base64'), search = Buffer.from(SEARCH_B64, 'base64');
  assert.equal(area.length, SMAA.area * SMAA.area * 2);
  assert.equal(search.length, SMAA.search[0] * SMAA.search[1]);
  assert.deepEqual([...new Set(search)].sort(), [0, 1, 2]);
  // the area table's 5 x 5 patterns of 16 x 16: round(4e) is never 2, so the middle row and column of patterns are empty
  const block = (bx, by) => { let s = 0; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const i = ((by * 16 + y) * 80 + bx * 16 + x) * 2; s += area[i] + area[i + 1]; } return s; };
  for (let k = 0; k < 5; k++) { assert.equal(block(2, k), 0); assert.equal(block(k, 2), 0); }
  assert.equal(block(0, 0), 0, 'no crossing edges: no area');
  assert.ok(block(1, 1) > 0 && block(3, 0) > 0);
});
