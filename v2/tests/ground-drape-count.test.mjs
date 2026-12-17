// The ground's upload pump (render/ground.js) with the air drape bound: every base tile that lands is also copied into the drape's
// array. Those copies are not detail layers: the ground's grain turns on only when the detail strips themselves have landed. Run on a
// stand-in device and worker: the base tiles answer, the detail strips never do.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createGround, detailLayers } from '../render/ground.js';
import { PHOTO_SETS, streamOrder, tileUrl } from '../terrain/photo.js';

test('the drape\'s copies of the base tiles do not count as detail layers', async (t) => {
  const BASE = 'http://velia.test/';
  const saved = {};
  const globals = {
    GPUTextureUsage: { TEXTURE_BINDING: 4, COPY_DST: 2, STORAGE_BINDING: 8, COPY_SRC: 1 }, GPUShaderStage: { COMPUTE: 4 }, GPUBufferUsage: { UNIFORM: 64, COPY_DST: 8 },
    document: { baseURI: BASE },
    fetch: async () => ({ ok: true, json: async () => ({ tile: 512, x0: 0, z0: 0, tiers: [] }) }),   // the drape's manifest: its array and the base's copies, no tile of its own
  };
  const set = PHOTO_SETS.full, tiles = new Map(streamOrder(set, 0, 0).map((q) => [new URL(tileUrl('full', set[q.level], q), BASE).href, q]));
  const asked = { strips: 0 };
  globals.Worker = class {
    postMessage({ id, url }) {
      const q = tiles.get(url);
      if (!q) { asked.strips++; return; }   // a detail strip: still on the wire
      queueMicrotask(() => this.onmessage({ data: { id, w: q.w, h: q.h, data: new Uint8ClampedArray(4), bytes: 1, ms: 0 } }));
    }
    terminate() {}
  };
  for (const [k, v] of Object.entries(globals)) { saved[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); }
  t.after(() => { for (const k of Object.keys(globals)) { if (saved[k]) Object.defineProperty(globalThis, k, saved[k]); else delete globalThis[k]; } });
  const pass = { setPipeline() {}, setBindGroup() {}, dispatchWorkgroups() {}, end() {} };
  const writes = [];
  const device = {
    createTexture: (d) => ({ label: d.label, createView: () => ({}), destroy() {} }), createBuffer: () => ({}), createBindGroupLayout: () => ({}), createBindGroup: () => ({}), createPipelineLayout: () => ({}),
    createCommandEncoder: () => ({ beginComputePass: () => pass, copyTextureToTexture() {}, finish: () => ({}) }),
    queue: { writeTexture: (dst) => writes.push(dst.texture.label), writeBuffer() {}, submit() {}, onSubmittedWorkDone: async () => {} },
  };
  const looks = [];
  const terrain = { setPhotoLevel() {}, setDrapeTier() {}, setLook: (o) => looks.push({ ...o }), attach() {} };
  const errors = [];
  const g = createGround({ device, reg: { shader: () => ({}), add() {}, get: () => ({}) }, terrain, errors });
  await g.loadDrape([0, 0, 0]);
  assert.ok(g.stats.drape?.on, 'the drape is bound');
  g.load([0, 0, 0]);   // (never settles: the strips stay on the wire)
  for (let i = 0; i < 2000 && g.stats.files < tiles.size; i++) await new Promise((r) => setImmediate(r));
  assert.equal(g.stats.files, tiles.size, 'every base tile landed');
  while (g.queued) g.pump(Infinity);
  assert.deepEqual(errors, []);
  assert.equal(asked.strips, 2, 'both detail strips were asked for and have not landed');
  assert.equal(g.stats.tiles, tiles.size);
  assert.equal(writes.filter((l) => l === 'ground-photo-drape').length, tiles.size, 'each base tile copied into the drape\'s array');
  assert.ok(tiles.size >= detailLayers(false), 'more copies than detail layers: the count would have been reached');
  assert.equal(g.stats.detailReady, false, 'the detail is not ready: no strip has landed');
  assert.ok(!looks.some((o) => o.detail === 1), 'the ground\'s grain was never turned on');
  g.stop();
});
