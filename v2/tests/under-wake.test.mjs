import test from 'node:test';
import assert from 'node:assert/strict';
import { createWakeTrack } from '../sim/wake.js';
import { createUnderWake } from '../sim/underWake.js';

const eye = [0, -4, 0];
function trail(u = 4) {
  const track = createWakeTrack();
  for (let i = 0; i < 8; i++) track.update(null, { x: 0, z: -i * u / 4, u }, 0.25);
  return track;
}

test('wake follows completed stamps and stays put through a turn', () => {
  const t = trail(), append = createUnderWake();
  const a = new Float32Array(4096), b = a.slice();
  const n = append(t, eye, a);
  assert.ok(n > 0);
  assert.equal(append(t, eye, b), n);
  assert.deepEqual(a, b);
  t.update(null, { x: 4, z: -5, heading: Math.PI / 2, u: 4 }, 0.25);
  const extra = append(t, eye, b) - n;
  assert.ok(extra > 0);
  for (let i = 0; i < n; i++) {
    const k = i * 8, j = k + extra * 8;
    assert.equal(b[j], a[k]);
    assert.equal(b[j + 2], a[k + 2]);
    assert.ok(b[j + 1] > a[k + 1] && b[j + 1] < 0);
  }
});

test('no air at rest, beyond visibility, after jumps, expiry or reset', () => {
  const t = trail(), append = createUnderWake(), out = new Float32Array(4096);
  assert.equal(append(trail(0), eye, out), 0);
  assert.equal(append(t, [100, -3, 0], out), 0);
  assert.equal(append(t, [0, -40, 0], out), 0);
  t.update(null, { x: 60, z: 0, u: 4 }, 0.25);
  assert.equal(append(t, eye, out), 0);
  const old = trail();
  for (let i = 0; i < 40; i++) old.update(null, { x: 0, z: -7, u: 0 }, 0.25);
  assert.equal(append(old, eye, out), 0);
  old.reset();
  assert.equal(append(old, eye, out), 0);
});

test('player bubbles retain priority in the shared instance buffer', () => {
  const t = trail(), append = createUnderWake(), out = new Float32Array(24).fill(-1);
  assert.equal(append(t, eye, out, 3), 0);
  assert.equal(append(t, eye, out, 2), 1);
  assert.ok(out.subarray(0, 16).every(x => x === -1));
  assert.ok(out[19] > 0 && out[21] > 0);
});
