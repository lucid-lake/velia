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

test('a curved wake leads to either turn after the history wraps, without following the live bow', () => {
  for (const side of [-1, 1]) {
    const t = createWakeTrack({ trailN: 24 }), append = createUnderWake();
    const out = new Float32Array(4096);
    for (let i = 0; i < 32; i++) {
      const turn = Math.max(0, i - 20) * Math.PI / 22;
      const x = side * 7 * (1 - Math.cos(turn)), z = Math.max(0, 20 - i) - 7 * Math.sin(turn);
      t.update(null, { x, z, heading: side * turn, u: 4 }, 0.25);
    }
    const count = append(t, eye, out);
    let fresh = 0, old = 0, nf = 0, no = 0;
    for (let i = 0; i < count * 8; i += 8) {
      if (out[i + 6] < 0.5) { fresh += out[i]; nf++; }
      if (out[i + 6] > 3) { old += out[i]; no++; }
    }
    assert.ok(side * fresh / nf > 1.5);
    assert.ok(Math.abs(old / no) < 0.2);
  }
});

test('fast water draws a deeper, stronger core than a slow drift', () => {
  const append = createUnderWake();
  function profile(speed) {
    const data = new Float32Array(4096);
    const count = append(trail(speed), eye, data);
    let ink = 0, depth = 0;
    for (let i = 0; i < count * 8; i += 8) {
      ink += data[i + 5];
      depth = Math.max(depth, -data[i + 1]);
    }
    return { ink, depth };
  }
  const slow = profile(1), fast = profile(4);
  assert.ok(slow.ink > 0 && fast.ink > slow.ink);
  assert.ok(fast.depth > slow.depth);
});
