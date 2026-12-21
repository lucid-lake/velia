import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodeBuildings, instanceArray } from '../towns/buildings.js';
import { liftLine, liftMesh } from '../render/heavenly.js';

const data = decodeBuildings(gunzipSync(readFileSync(new URL('../assets/towns/buildings-lake.vbd.gz', import.meta.url))));
const wire = new Float32Array(instanceArray(data).buffer);
const line = liftLine(data, wire);
function at(t) {
  const p = [];
  line.sample(0, t, p);
  return p;
}
const gap = (a, b) => Math.hypot(a[0]-b[0], a[1]-b[1], a[2]-b[2]);

test('Heavenly uses the surveyed cable pair and replaces only the baked cabins', () => {
  assert.equal(line.cars.size, 68);
  assert.equal(line.heads.length, 16);
  for (const i of line.cars) assert.equal(data.rec(i).len, 2.4);
  assert.ok(line.total > 3800 && line.total < 4000);
  const half = line.total / 5.1;
  for (let sec=2; sec<half-2; sec+=2) {
    const left = at(sec), right = at(-sec);
    assert.ok(Math.abs(gap(left, right)-6)<.04);
    assert.ok(Math.abs(left[1]-right[1])<.03);
    assert.ok(Math.abs(gap(left, at(sec+.01))-.051)<.001);
  }
  for (const t of [0, half, 2*half]) assert.ok(gap(at(t-.01), at(t+.01))<.15);
});

test('near, distant and tower meshes have complete finite triangle records', () => {
  const m = liftMesh();
  for (const size of [m.near,m.far,m.head]) assert.ok(size>0 && size%3===0);
  assert.equal(m.data.length, 8*(m.near+m.far+m.head));
  assert.ok(m.data.every(Number.isFinite));
  assert.ok(m.far < m.near/5);
});

test('the opposing cabin can vary clothing without shifting skin tones', () => {
  const { data, near } = liftMesh();
  const swatches = new Map();
  for (let i = 0; i < near * 8; i += 8) swatches.set(data[i + 3], data[i + 7]);
  assert.equal(swatches.get(0x9d513a), 2);
  assert.equal(swatches.get(0xbb876a), 5);
  assert.equal(swatches.get(0x473227), 5);
});
