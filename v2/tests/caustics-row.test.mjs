import test from 'node:test';
import assert from 'node:assert/strict';
import { CAUSTICS, spanOf, splatRow } from '../render/caustics.js';

test('each caustic slice reproduces the ordered grid triangles with one shared indexed row', () => {
  const row = splatRow();
  const corners = [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]];
  for (const layer of CAUSTICS.layers) for (const slice of layer.slices) {
    const span = spanOf(slice);
    const indices = row.subarray(0, 6 * span);
    assert.equal(indices.length, span * 6);
    assert.equal(new Set(indices).size, 2 * (span + 1));
    for (let i = 0; i < indices.length; i++) {
      const [dx, dy] = corners[i % 6];
      assert.equal(indices[i] >>> 1, Math.floor(i / 6) + dx);
      assert.equal(indices[i] & 1, dy);
    }
  }
});
