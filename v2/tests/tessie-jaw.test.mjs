import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseGlb, meshPrimitives, sceneNodes } from '../engine/gltf.js';
import { POSE } from '../render/tessie.js';
import { JAW, articulateHead } from '../render/tessie-jaw.js';

const file = readFileSync(new URL('../assets/tessie/tessie.glb', import.meta.url));
const g = parseGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength));
const near = sceneNodes(g).find(nd => nd.name === 'lod0');
const [original] = meshPrimitives(g, near.mesh);
const mesh = articulateHead(original, POSE);
const p = mesh.attributes.POSITION.array, c = mesh.attributes.COLOR_0.array;
const tag = i => c[i * 4 + 3];

test('the near jaw keeps the original silhouette and eyes, adding less than 8% triangles', () => {
  assert.ok(mesh.indices.count > original.indices.count && mesh.indices.count < original.indices.count * 1.08);
  assert.ok(mesh.attributes.POSITION.count < 65536);
  for (const i of mesh.indices.array) assert.ok(Number.isInteger(i) && i >= 0 && i < mesh.attributes.POSITION.count);
  for (let i = 0; i < original.attributes.POSITION.count; i++) {
    for (let j = 0; j < 3; j++) assert.equal(p[3 * i + j], original.attributes.POSITION.array[3 * i + j]);
    if (c[4 * i + 2] !== 0) assert.equal(tag(i), 1);
  }
});

test('both linings face the opening and seal to the split skin at the lip', () => {
  const edges = new Map();
  for (let i = original.attributes.POSITION.count; i < p.length / 3; i++) {
    if (tag(i) < JAW.chin && c[4 * i]) continue;
    const key = p.slice(3 * i, 3 * i + 3).join(',');
    if (!edges.has(key)) edges.set(key, []);
    edges.get(key).push(tag(i));
  }
  assert.ok(edges.size > 50);
  for (const tags of edges.values()) assert.deepEqual(tags.sort(), Object.values(JAW).sort());
  const idx = mesh.indices.array;
  for (let i = 0; i < idx.length; i += 3) {
    const [a, b, d] = idx.slice(i, i + 3);
    if (tag(a) >= JAW.chin) continue;
    assert.equal(tag(a), tag(b));
    assert.equal(tag(a), tag(d));
    const normalY = (p[3*b+2] - p[3*a+2]) * (p[3*d] - p[3*a]) - (p[3*b] - p[3*a]) * (p[3*d+2] - p[3*a+2]);
    assert.ok(tag(a) === JAW.floor ? normalY > 0 : normalY < 0, 'inverted oral face ' + i);
  }
});
