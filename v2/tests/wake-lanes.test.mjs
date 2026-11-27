// The strip's lanes (v2/sim/wake.js createLaneFrame, read by render/wake.js wakeLanes): the noise along and across the track
// turns about the boat, not the world origin. Far from the origin (South Lake is 11.8 km out) the old frame, dot(xz, heading),
// moved the lanes 0.4 m for a heading wobble of 0.002 degrees, a lane's width every two frames, and the strip behind the
// stern flashed on a phone. A fixed point of water keeps its lane coordinates while she sails straight; a wobble moves a
// point near her only by its distance from her; a jump starts the frame again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createLaneFrame, WAKE } from '../sim/wake.js';

const DEG = Math.PI / 180;
const fwd = (h) => [Math.sin(h), -Math.cos(h)];   // heading (rad, compass) → (fx, fz) with x east, z south
const worldFrame = (px, pz, h) => { const [fx, fz] = fwd(h); return [px * fx + pz * fz, -px * fz + pz * fx]; };   // the old frame

test('sailing straight, a fixed point of water keeps its lane coordinates (the foam stays in the water)', () => {
  const lf = createLaneFrame(), h = 340 * DEG, [fx, fz] = fwd(h);
  let x = 11800, z = -1800;
  lf.step(x, z, fx, fz);
  const p = [x - fx * 6, z - fz * 6];   // 6 m astern
  const a = lf.at(...p);
  for (let i = 0; i < 90; i++) { x += fx * 0.25; z += fz * 0.25; lf.step(x, z, fx, fz); }   // 3 s at 7.3 kn, 30 fps
  const b = lf.at(...p);
  assert.ok(Math.abs(b[0] - a[0]) < 1e-6 && Math.abs(b[1] - a[1]) < 1e-6, `moved ${(b[0] - a[0]).toExponential(2)}, ${(b[1] - a[1]).toExponential(2)} m`);
});

test('a heading wobble moves a point astern by its distance from her, not from the world origin', () => {
  const lf = createLaneFrame(), h = 340 * DEG, x = 11800, z = -1800;
  const [fx, fz] = fwd(h);
  lf.step(x, z, fx, fz);
  const p = [x - fx * 6, z - fz * 6];
  const a = lf.at(...p);
  const h2 = h + 0.02 * DEG, [gx, gz] = fwd(h2);   // ten frames of the wobble measured at the Sail start
  lf.step(x, z, gx, gz);
  const b = lf.at(...p);
  const moved = Math.hypot(b[0] - a[0], b[1] - a[1]);
  assert.ok(moved < 6 * 0.02 * DEG * 1.01, `boat-centred: ${moved.toFixed(4)} m`);
  // the world frame's leverage (the cause): the same wobble 11.8 km out moves the point by ≈ 4 m, several lanes (0.6 m)
  const o1 = worldFrame(...p, h), o2 = worldFrame(...p, h2);
  assert.ok(Math.hypot(o2[0] - o1[0], o2[1] - o1[1]) > 3, 'the old frame swung the lanes by metres');
});

test('the first step matches the world frame; a jump (a teleport, a settle) starts it again', () => {
  const lf = createLaneFrame(), h = 30 * DEG, [fx, fz] = fwd(h);
  lf.step(500, -300, fx, fz);
  const p = [497, -296], w = worldFrame(...p, h), a = lf.at(...p);
  assert.ok(Math.abs(a[0] - w[0]) < 1e-9 && Math.abs(a[1] - w[1]) < 1e-9, 'as the world frame at the start');
  // a turn on a moving boat drifts the origin; a jump past WAKE.maxSegM puts it back on the world frame at the new place
  const [gx, gz] = fwd(h + 5 * DEG);
  lf.step(500 + gx * 2, -300 + gz * 2, gx, gz);
  const q = [9000, -4000], j = lf.step(9000, -4000, gx, gz).slice(), wq = worldFrame(...q, h + 5 * DEG);
  assert.ok(Math.hypot(9000 - 500, -4000 + 300) > WAKE.maxSegM);
  assert.ok(Math.abs(j[0] - wq[0]) < 1e-9 && Math.abs(j[1] - wq[1]) < 1e-9, 'restarted on the world frame');
});
