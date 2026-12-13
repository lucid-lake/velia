// Air mode's canopy map (render/canopyMap.js) never steps the ground's shade in one frame: when a new map is packed (a new window,
// a finer texel on the way down, a moved sun) the terrain's record keeps the old map's window and fades from it to the new one over
// CANOPY_MAP.fade frames, a share a frame; the next rebuild waits for the fade. Run on a stand-in GPU (its calls recorded, none drawn):
// the map's own update and encode, frame by frame, as the forest calls them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanopyMap, CANOPY_MAP } from '../render/canopyMap.js';

globalThis.GPUTextureUsage ??= { RENDER_ATTACHMENT: 16, TEXTURE_BINDING: 4, COPY_SRC: 1, COPY_DST: 2 };
globalThis.GPUBufferUsage ??= { STORAGE: 128, UNIFORM: 64, COPY_DST: 8, COPY_SRC: 4, MAP_READ: 1 };
globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 };
const stub = () => new Proxy(function () {}, { get: (t, k) => (k === 'then' ? undefined : stub()), apply: () => stub() });
const device = { createTexture: () => ({ createView: () => ({}) }), createBuffer: () => ({}), createBindGroupLayout: () => ({}), createBindGroup: () => ({}),
  createPipelineLayout: () => ({}), queue: { writeBuffer() {} } };
const reg = { shader: () => ({}), add() {}, get: () => ({}) };

test('a new map fades in over CANOPY_MAP.fade frames from the old one, in the old one\'s window; the first map shows at once', () => {
  const M = createCanopyMap({ device, reg, inst: {}, tier: 'full' });
  const enc = stub(), sun = [0.3, 0.6, -0.5];
  const frame = (agl, x = 0) => { const changed = M.update({ eye: [x, agl, 0], fwd: [0, -1, 0.01], sun, agl, ranges: () => [[0, 100]], version: 1 }); M.encode(enc); return changed; };
  // the first map: drawn over its slices, packed, then shown whole (nothing to fade from)
  let n = 0; while (M.U[4] !== 1 && n++ < 100) frame(500);
  assert.equal(M.U[4], 1, 'the first map is in'); assert.equal(M.U[5], 0, 'the first map shows at once');
  const first = M.U.slice(0, 3), half = M.U[6];
  // down to 150 m: a finer texel, a new map; from its swap the old map's weight falls by 1 / fade a frame to 0
  n = 0; while (M.U[2] === first[2] && n++ < 100) frame(150);
  assert.ok(M.U[2] < first[2], `a finer texel at 150 m (${M.U[2]} m)`);
  assert.deepEqual(M.U.slice(8, 11), first, 'the old map\'s window is the first map\'s');
  assert.equal(M.U[6], 1 - half, 'the new map is in the other half');
  const w = [M.U[5]];
  while (M.U[5] > 0 && w.length < 100) { assert.equal(frame(150), true, 'the record changes each frame of the fade'); w.push(M.U[5]); }
  assert.equal(w[0], 1, 'the swap shows the old map whole');
  assert.equal(w.length, CANOPY_MAP.fade + 1, `the fade lasts ${CANOPY_MAP.fade} frames`);
  for (let i = 1; i < w.length; i++) assert.ok(Math.abs(w[i - 1] - w[i] - 1 / CANOPY_MAP.fade) < 1e-9, `frame ${i}: the weight stepped ${w[i - 1] - w[i]}`);
  // a sideways move far enough for a new window: it waits for no fade now, and fades in the same way
  n = 0; while (M.U[5] === 0 && n++ < 100) frame(150, 400);
  assert.equal(M.U[5], 1, 'the moved window fades in from the last one');
});
