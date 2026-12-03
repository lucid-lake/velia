// The frame graph (v2/engine/frame.js) on a fake device: any number of passes boots and renders (the timer's query set
// and the pass mask are sized from the passes), and the pass-time arithmetic (passTimes) on hand-made timestamps.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrameGraph, passTimes } from '../engine/frame.js';

globalThis.GPUTextureUsage ??= { COPY_SRC: 1, COPY_DST: 2, TEXTURE_BINDING: 4, STORAGE_BINDING: 8, RENDER_ATTACHMENT: 16 };
globalThis.GPUBufferUsage ??= { MAP_READ: 1, MAP_WRITE: 2, COPY_SRC: 4, COPY_DST: 8, QUERY_RESOLVE: 512 };
globalThis.GPUMapMode ??= { READ: 1, WRITE: 2 };

// stamp(i) → the ns value the fake GPU writes into query i
const fakeDevice = (stamp = (i) => BigInt(i) * 1_000_000n) => {
  const log = { querySets: [], resolves: [], submits: 0 };
  const view = () => ({});
  const pass = () => ({ end() {} });
  const device = {
    log,
    createTexture: (d) => ({ ...d, createView: view, destroy() {} }),
    createQuerySet: (d) => { log.querySets.push(d.count); return { ...d }; },
    createBuffer: (d) => ({ ...d, data: new ArrayBuffer(d.size), mapAsync: async () => {}, getMappedRange() { return this.data; }, unmap() {} }),
    createCommandEncoder: () => ({
      beginRenderPass: (d) => { if (d.timestampWrites) assert.ok(d.timestampWrites.endOfPassWriteIndex < d.timestampWrites.querySet.count); return pass(); },
      beginComputePass: (d) => { if (d.timestampWrites) assert.ok(d.timestampWrites.endOfPassWriteIndex < d.timestampWrites.querySet.count); return pass(); },
      resolveQuerySet: (set, first, n, buf) => { assert.ok(n <= set.count); log.resolves.push(n); const a = new BigInt64Array(buf.data); for (let i = 0; i < n; i++) a[first + i] = stamp(i); },
      copyBufferToBuffer: (src, so, dst, doff, size) => { new Uint8Array(dst.data, doff, size).set(new Uint8Array(src.data, so, size)); },
      finish: () => ({}),
    }),
    queue: { submit() { log.submits++; }, onSubmittedWorkDone: async () => {} },
  };
  return device;
};
const context = { getCurrentTexture: () => ({ createView: () => ({}) }) };

const addPasses = (graph, n, seen) => {
  for (let i = 0; i < n; i++) {
    const name = `p${i}`;
    if (i % 3 === 0) graph.addPass({ name, kind: 'compute', run() { seen.push(name); } });
    else if (i % 3 === 1) graph.addPass({ name, kind: 'custom', encode(enc, ctx, c, ts) { if (ts) assert.ok(ts.endOfPassWriteIndex < ts.querySet.count); seen.push(name); } });
    else graph.addPass({ name, target: i === n - 1 ? 'swap' : 'hdr', clear: [0, 0, 0, 1], depth: true, draw() { seen.push(name); } });
  }
};

test('20 passes boot and render with timestamps; the query set holds 2 a pass', async () => {
  const device = fakeDevice();
  const graph = createFrameGraph({ device, context, format: 'bgra8unorm', timestamps: true });
  graph.resize(8, 8);
  const seen = [];
  addPasses(graph, 20, seen);
  assert.equal(graph.hasTimestamps, true);
  graph.render({});
  await graph.settle();
  assert.equal(seen.length, 20);
  assert.deepEqual(device.log.querySets, [40]);
  assert.deepEqual(device.log.resolves, [40]);
  const t = graph.gpuMs();
  assert.equal(t.passes.length, 20);
  assert.equal(t.own.length, 20);
  assert.ok(t.passes.every((ms) => Math.abs(ms - 1) < 1e-9), 'each pass: 1 ms (stamps 1 ms apart)');
});

test('a pass added after the first render makes the timer again, larger', async () => {
  const device = fakeDevice();
  const graph = createFrameGraph({ device, context, format: 'bgra8unorm', timestamps: true });
  graph.resize(8, 8);
  const seen = [];
  addPasses(graph, 3, seen);
  graph.render({}); await graph.settle();
  graph.addPass({ name: 'late', kind: 'compute', run() { seen.push('late'); } });
  graph.render({}); await graph.settle();
  assert.deepEqual(device.log.querySets, [6, 8]);
  assert.equal(graph.gpuMs().passes.length, 4);
  // no new timer while the pass count holds
  graph.render({}); await graph.settle();
  assert.deepEqual(device.log.querySets, [6, 8]);
});

test('without timestamps: no query set, 20 passes still render', () => {
  const device = fakeDevice();
  const graph = createFrameGraph({ device, context, format: 'bgra8unorm' });
  graph.resize(8, 8);
  const seen = [];
  addPasses(graph, 20, seen);
  graph.render({});
  assert.equal(seen.length, 20);
  assert.deepEqual(device.log.querySets, []);
  assert.equal(graph.gpuMs(), null);
  assert.equal(graph.hasTimestamps, false);
});

test('a skipped pass is masked out of the next resolve', async () => {
  const device = fakeDevice();
  const graph = createFrameGraph({ device, context, format: 'bgra8unorm', timestamps: true });
  graph.resize(8, 8);
  const seen = [];
  addPasses(graph, 18, seen);
  graph.skip.add('p17');
  graph.render({}); await graph.settle();
  const t = graph.gpuMs();
  assert.equal(t.passes[17], 0); assert.equal(t.own[17], 0);
  assert.equal(t.passes[16], 1);
});

const ns = (ms) => BigInt(Math.round(ms * 1e6));
const stamps = (pairs) => BigInt64Array.from(pairs.flat().map(ns));

test('passTimes: back-to-back passes; the span, own shares and work agree', () => {
  const t = passTimes(stamps([[0, 2], [2, 5], [5, 6]]), 6, [1, 1, 1]);
  assert.deepEqual(t.passes, [2, 3, 1]);
  assert.deepEqual(t.own, [2, 3, 1]);
  assert.equal(t.total, 6); assert.equal(t.span, 6); assert.equal(t.work, 6); assert.equal(t.gap, 0);
});

test('passTimes: an overlapping pass owns only its time after the earlier ends; a gap is idle', () => {
  // pass 1 starts 1 ms before pass 0 ends (a tile GPU's vertex stage); pass 2 starts after a 2 ms idle gap
  const t = passTimes(stamps([[0, 4], [3, 5], [7, 8]]), 6, [1, 1, 1]);
  assert.deepEqual(t.passes, [4, 2, 1]);
  assert.deepEqual(t.own, [4, 1, 1]);
  assert.equal(t.total, 7);
  assert.equal(t.span, 7);   // min(8 − 0, the sum 7)
  assert.equal(t.work, 6);
  assert.equal(t.gap, 1);
  // a pass wholly inside an earlier one owns nothing
  const u = passTimes(stamps([[0, 10], [2, 4]]), 4, [1, 1]);
  assert.deepEqual(u.own, [10, 0]);
  assert.equal(u.span, 10); assert.equal(u.work, 10);
});

test('passTimes: a masked pass reads 0 and its stamps are ignored', () => {
  // the masked pass holds stale stamps far outside the frame
  const t = passTimes(stamps([[0, 2], [100, 900], [2, 3]]), 6, Uint8Array.from([1, 0, 1]));
  assert.deepEqual(t.passes, [2, 0, 1]);
  assert.deepEqual(t.own, [2, 0, 1]);
  assert.equal(t.total, 3); assert.equal(t.span, 3); assert.equal(t.work, 3);
});

test('passTimes: overlap and masking together, 20 passes', () => {
  const pairs = Array.from({ length: 20 }, (_, i) => [i, i + 1.5]);   // each pass overlaps the next by 0.5 ms
  const mask = Uint8Array.from({ length: 20 }, (_, i) => (i === 7 ? 0 : 1));
  const t = passTimes(stamps(pairs), 40, mask);
  assert.equal(t.passes.length, 20);
  assert.equal(t.passes[7], 0);
  assert.ok(Math.abs(t.passes[0] - 1.5) < 1e-9);
  // pass 8 follows the masked pass 7, so it overlaps pass 6 (ends at 7.5) not at all: it owns its whole 1.5 ms
  assert.ok(Math.abs(t.own[8] - 1.5) < 1e-9);
  assert.ok(Math.abs(t.own[1] - 1) < 1e-9);
  assert.ok(Math.abs(t.span - 20.5) < 1e-9);
  assert.ok(Math.abs(t.work - t.own.reduce((x, y) => x + y, 0)) < 1e-9);
});

test('passTimes: no time written, or a counter reset, gives null', () => {
  assert.equal(passTimes(new BigInt64Array(4), 4, [1, 1]), null);
  assert.equal(passTimes(stamps([[0, 20000]]), 2, [1]), null);
});
