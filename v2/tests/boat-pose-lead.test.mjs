// The drawn boat moves evenly along her track (fix: seen from the side she shook, a blur): the physics ticks at a fixed 1/60 s and
// a frame owes a different share of a tick each time, so the pose leads by the sim time owed (v2/sim/boat.js leadPose). The probe
// sails her at about 5 kn under the page's clock (1/120 s steps, the game's 2 ×), turns the follow camera 90° off her stern, and
// reads her screen position each frame against the smooth path through its neighbours (time-weighted): 60 Hz with the rAF's
// spread, an uneven 50/16 ms and 144 Hz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { steadyWind } from '../../src/sim/boat.js';
import { createSimClock } from '../engine/clock.js';

const DEG = Math.PI / 180;
export function sideJitterPx(nextMs, { frames = 600, speed = 2, H = 1080 } = {}) {
  const clock = createSimClock({ step: 1 / 120, maxSteps: 10 });
  const w = steadyWind(7, 90), wind = { sample: (x, z, t) => { const v = w(x, z, t); return { vx: v.vx, vz: v.vz }; } };
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -40, wind, flags: {}, start: { x: 0, z: 0, headingDeg: 0, speed: 3.1 }, lead: () => clock.acc });
  const xs = [], ts = []; let T = 0;
  for (let i = 0; i < frames; i++) {
    const dt = nextMs(i) / 1000, n = clock.advance(dt * speed); T += dt;
    B.step(n * clock.dt, { steer: 0, pull: 0 }, dt);
    B.follow.chase = false; B.follow.yaw = B.phys.state.heading + 90 * DEG;   // the player's orbit: abeam
    const c = B.camera(dt), p = B.pose;
    if (i < frames / 2) continue;
    const f = [c.target[0] - c.pos[0], c.target[1] - c.pos[1], c.target[2] - c.pos[2]], fl = Math.hypot(...f);
    const d = [p.x - c.pos[0], (p.heave ?? 0) - c.pos[1], p.z - c.pos[2]];
    const depth = (d[0] * f[0] + d[1] * f[1] + d[2] * f[2]) / fl, lat = (-d[0] * f[2] + d[2] * f[0]) / Math.hypot(f[0], f[2]);
    xs.push((0.5 * H / Math.tan(0.5 * c.fov * DEG)) * lat / depth); ts.push(T);
  }
  let max = 0;
  for (let i = 1; i < xs.length - 1; i++) { const u = (ts[i] - ts[i - 1]) / (ts[i + 1] - ts[i - 1]); max = Math.max(max, Math.abs(xs[i] - (xs[i - 1] + u * (xs[i + 1] - xs[i - 1])))); }
  return max;
}
const spread = (base, half, seed = 7) => { let s = seed; return () => { s = (s * 1664525 + 1013904223) >>> 0; return base + half * (2 * s / 2 ** 32 - 1); }; };

test('seen from the side the boat moves evenly: under 1 px of jitter at 60 Hz (±0.6 ms) and 144 Hz, under 2 px at 50/16 ms', () => {
  // before the fix: 5.3, 3.1 and 3.1 px. The 50/16 rest (1.7 px) is the follow camera's spring on uneven steps, not the boat
  const cases = [['60 Hz ±0.6 ms', spread(1000 / 60, 0.6), 1], ['144 Hz ±0.3 ms', spread(1000 / 144, 0.3), 1], ['50/16 ms', (i) => (i % 2 ? 16 : 50), 2]];
  for (const [k, f, lim] of cases) {
    const px = sideJitterPx(f);
    assert.ok(px < lim, `${k}: ${px.toFixed(2)} px (limit ${lim})`);
  }
});
