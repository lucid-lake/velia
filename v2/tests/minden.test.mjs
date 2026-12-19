import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTerrain } from '../../src/sim/terrain.js';
import { STRIPS, mindenParts } from '../render/minden.js';
import { airQuery, airScene, airPose } from '../living/airScene.js';

test('KMEV thresholds project onto the valley floor within 10 cm of published positions', () => {
  const { geo, heightAt } = makeTerrain();
  const minutes = [[0.688603,45.118780],[-0.529983,45.113030],[0.32932,45.51261],
    [-0.285553,44.718975],[-0.005477,44.915485],[-0.243385,44.60849]];
  assert.deepEqual(STRIPS.map(s => s[6]), [30.5, 22.9, 18.3]);
  for (const [, , x, z, X, Z] of STRIPS) for (const [a,b] of [[x,z],[X,Z]]) {
    const [lat,lon] = minutes.shift();
    const [u,v] = geo.lonLatToWorld(-119-lon/60,39+lat/60);
    assert.ok(Math.hypot(u-a,v-b) < 0.1);
    assert.ok(Math.abs(heightAt(a,b) - 0.05) < 0.01);
  }
});

test('airport geometry fits the landmark buffers', () => {
  let bytes = 0;
  const parts = mindenParts();
  assert.ok(parts.some(p => p.kind === 13));
  for (const {pos,nrm,idx} of parts) {
    assert.equal(pos.length, nrm.length);
    assert.ok(pos.every(Number.isFinite) && nrm.every(Number.isFinite));
    assert.ok(idx.every(i => Number.isInteger(i) && i >= 0 && i < pos.length/3));
    bytes += pos.length/3 * 64 + idx.length * 4;
  }
  assert.ok(bytes < 700000);
});

test('the Minden sailplane holds a continuous coordinated turn', () => {
  const s = airScene(new URLSearchParams(airQuery('minden')).get('airscene'));
  assert.equal(s.craft, 'sailplane');
  const at = t => airPose(s, t, () => 0.05).craft;
  const a = at(0), b = at(0.01), end = at(2*Math.PI*s.speedMs/Math.abs(9.81*Math.tan(a.bank)));
  assert.ok(Math.abs(Math.hypot(b.x-a.x,b.z-a.z)*100 - s.speedMs) < 0.001);
  assert.ok(Math.hypot(end.x-a.x,end.z-a.z) < 0.001);
  assert.ok(Math.abs(Math.sin(a.heading) - (b.x-a.x)/0.26) < 0.001);
});
