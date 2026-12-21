import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shelfMesh } from '../render/fannetteShelf.js';

test('Fannette habitat is a single bounded, submerged patch', () => {
  const height = (x, z) => -5 + 0.15 * (x - 59) + 0.08 * (z);
  const { vertices: v, plantVertices } = shelfMesh(height);
  assert.ok(plantVertices > 0 && plantVertices * 12 < v.length);
  assert.ok(v.byteLength < 3 * 1024 * 1024);
  assert.equal(v.length % 36, 0);
  const fish = new Set();
  for (let i = 0; i < v.length; i += 12) {
    const x = v[i], y = v[i + 1], z = v[i + 2];
    assert.ok(Math.hypot(x - 59, z) < 20);
    assert.ok(y < -0.5);
    if (i < plantVertices * 12) {
      assert.equal(v[i + 3], -1);
      if (v[i + 5] === 0) assert.ok(y < height(x, z) && y > height(x, z) - 0.15);
    } else {
      assert.ok(v[i + 3] > 0 && v[i + 3] < 0.6);
      fish.add(v[i + 7]);
    }
  }
  assert.ok(fish.size > 10 && fish.size <= 27);
});

test('Fannette habitat skips dry terrain and repeats the same placement on return', () => {
  assert.equal(shelfMesh(() => 1).vertices.length, 0);
  const h = () => -6;
  assert.deepEqual(shelfMesh(h).vertices, shelfMesh(h).vertices);
});
