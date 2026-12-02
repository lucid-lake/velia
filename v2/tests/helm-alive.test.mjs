// The helmsman lives (v2/render/boat/crew.js helm, HELM_MIND): his head steadier than the hull (a vestibular head), his hands on
// the rim where the rudder turns the wheel (4 × the rudder, a regrip on a big turn), his eyes going where a skipper's go (a gust on
// the water, a look round) with the head first and the shoulders after, small business in calm water that never repeats back to
// back on a fixed beat, his hips where the roll counts his weight (sim/crewWeight.js helmHipX). Read from the rig's targets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoatCrew, worldUpInHull, HALCYON } from '../render/boat/crew.js';
import { helmHipX } from '../sim/crewWeight.js';

const DEG = Math.PI / 180, H = 1 / 60;
const tilt = (u, heel, pitch) => { const w = worldUpInHull(heel, pitch); return Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / Math.hypot(...u)))); };

test('his head is steadier than the hull: rolling ±10° and pitching ±3°, the head tilts under a third of it', () => {
  const C = createBoatCrew({ idle: false }); let hull = 0, head = 0, chest = 0;
  for (let t = 0; t < 24; t += H) {
    const heel = 10 * DEG * Math.sin(2 * Math.PI * t / 4), pitch = 3 * DEG * Math.sin(2 * Math.PI * t / 2.7);
    C.step(H, { heel, pitch, boom: 0.4, rudder: 0, heave: 0.1 * Math.sin(2 * Math.PI * t / 3) }); const T = C.targets('helm', 1);
    if (t > 6) { hull = Math.max(hull, Math.hypot(heel, pitch)); head = Math.max(head, tilt(T.headUp, heel, pitch)); chest = Math.max(chest, tilt(T.up, heel, pitch)); }
  }
  console.log(`hull ${(hull / DEG).toFixed(1)}°, chest ${(chest / DEG).toFixed(1)}°, head ${(head / DEG).toFixed(1)}° off the world's up`);
  assert.ok(head < hull / 3, `the head tilted ${(head / DEG).toFixed(1)}° (the hull ${(hull / DEG).toFixed(1)}°)`);
  assert.ok(head < chest, 'the head steadier than the chest');
});

test('his hands follow the wheel the rudder turns: small corrections ride with it, a big turn regrips one hand at a time', () => {
  const C = createBoatCrew({ idle: false }), W = HALCYON.wheel.at; let worst = 0, n = 0, regrips = 0, both = 0, prevQ = [-1, -1];
  for (let t = 0; t < 30; t += H) {
    const rudder = t < 15 ? 0.06 * Math.sin(2 * Math.PI * t / 5) : 0.5 * Math.sin(2 * Math.PI * (t - 15) / 12);
    C.step(H, { heel: 0.1, pitch: 0, boom: 0.4, rudder }); const T = C.targets('helm', 1), g = C.state.grips;
    if (t > 3 && t < 15 && g[0].q < 0 && g[1].q < 0) for (let h = 0; h < 2; h++) {   // gripped: the hand's angle round the axle is the wheel's plus its own offset
      const a = Math.atan2(T.hands[h][1] - W[1], T.hands[h][0] - W[0]), want = -4 * rudder + g[h].off, d = Math.atan2(Math.sin(a - want), Math.cos(a - want));
      worst = Math.max(worst, Math.abs(d)); n++;
    }
    for (let h = 0; h < 2; h++) { if (g[h].q >= 0 && prevQ[h] < 0) regrips++; prevQ[h] = g[h].q; }
    if (g[0].q >= 0 && g[1].q >= 0) both++;
  }
  console.log(`small corrections: the hands within ${(worst / DEG).toFixed(1)}° of their place on the turning rim (${n} samples); big turn: ${regrips} regrips`);
  assert.ok(worst < 8 * DEG, `a hand ${(worst / DEG).toFixed(1)}° off the rim's own turn`);
  assert.ok(regrips >= 2, `${regrips} regrips on the big turn`); assert.equal(both, 0, 'never both hands off at once');
});

test('his eyes: a gust on the water to starboard turns his head first, his shoulders after, toward it', () => {
  const C = createBoatCrew(); const dir = [0.8, 0, -0.6]; let headAt = null, twistAt = null;
  for (let t = 0; t < 14; t += H) {
    const gust = t > 8 ? { dir, ratio: 1.3, inS: 6 } : null;
    C.step(H, { heel: 0.08, pitch: 0, boom: 0.4, rudder: 0, awa: -0.8, aws: 6, jibSheet: 0.4, gust }); const T = C.targets('helm', 1);
    if (t > 8 && C.state.helmMind.gaze.k === 'gust') { if (headAt == null && T.headYaw > 0.3) headAt = t; const tw = Math.atan2(T.across[2], T.across[0]); if (twistAt == null && tw > 0.15) twistAt = t; }
  }
  assert.ok(headAt != null && headAt < 10.5, `the head turned to starboard by ${headAt?.toFixed(2)} s`);
  assert.ok(twistAt != null && twistAt > headAt, `the shoulders after the head (${twistAt?.toFixed(2)} s)`);
});

test('his small business in calm water: several kinds, never the same twice running, at irregular gaps; his hips where the roll counts them', () => {
  const C = createBoatCrew(); const starts = []; let last = null, hipErr = 0;
  for (let t = 0; t < 180; t += H) {
    const heel = 6 * DEG + 2 * DEG * Math.sin(t / 7);
    C.step(H, { heel, pitch: 0, boom: -0.4, rudder: 0.02 * Math.sin(t), awa: 0.8, aws: 5, jibSheet: 0.4 }); const T = C.targets('helm', 1), I = C.state.helmMind.idle;
    if (I.act && I.act !== last) starts.push([t, I.act]); last = I.act;
    if (!I.act) hipErr = Math.max(hipErr, Math.abs(T.hip[0] - helmHipX(heel)));
  }
  const kinds = new Set(starts.map((s) => s[1])), gaps = starts.slice(1).map((s, i) => s[0] - starts[i][0]);
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length, sd = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) ** 2, 0) / gaps.length);
  console.log(`${starts.length} acts (${[...kinds].join(', ')}), gaps ${mean.toFixed(1)} ± ${sd.toFixed(1)} s; his hips within ${(hipErr * 100).toFixed(1)} cm of the roll's place`);
  assert.ok(kinds.size >= 3 && starts.length >= 6, `${starts.length} acts of ${kinds.size} kinds`);
  assert.ok(starts.every((s, i) => i === 0 || s[1] !== starts[i - 1][1]), 'never the same twice running');
  assert.ok(sd > 1.5, `gaps ${mean.toFixed(1)} ± ${sd.toFixed(1)} s: not a fixed beat`);
  assert.ok(hipErr < 0.03, `his hips ${(hipErr * 100).toFixed(1)} cm off where the roll counts them`);
});
