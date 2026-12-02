// The look up at a passing helicopter (v2/sim/heliGlance.js, wired as living/helicopters.js look on the 'camera.sail' anchor): it
// starts when a close pass becomes audible, turns like a head (eased, ≈ 1 s, trailing the target), follows for a few seconds, drifts
// back (≈ 1.5 s), stays within a cockpit's look-up; never while the player steers hard, trims, turns the camera, sits at the helm,
// races, plays Tessie, or within 3 min of the last look; any camera input hands the camera back at once; off by flag and reduced motion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHeliGlance, glanceBlocked, glanceTarget, GLANCE } from '../sim/heliGlance.js';
import { parseV2Flags } from '../engine/flags.js';

const DEG = Math.PI / 180, KN = 0.514444;
// a boat at the origin looking north (the follow camera's eye 2.8 m up, its aim 10 m ahead); a helicopter on a straight pass at 50 m,
// crossing from the north-east, closest 200 m off, at 75 kn
const pose = () => ({ pos: [0, 2.8, 8], target: [0, 2.0, -2], fov: 45 });
function heliAt(t, { closest = 200, v = 75 * KN, y = 50, t0 = 25 } = {}) {
  const h = -100 * DEG, s = (t - t0) * v;   // heading west-north-west, at its closest at t0
  return { id: 'B', pose: { on: true, x: Math.sin(h) * s, y, z: -closest - Math.cos(h) * s, heading: h, v } };
}
const yawOf = (p) => Math.atan2(p.target[0] - p.pos[0], -(p.target[2] - p.pos[2]));
const pitchOf = (p) => Math.atan2(p.target[1] - p.pos[1], Math.hypot(p.target[0] - p.pos[0], p.target[2] - p.pos[2]));
function run(G, { span = 40, dt = 1 / 60, input = () => ({}), heli = heliAt } = {}) {
  const rows = [];
  const base = pose(), y0 = yawOf(base), p0 = pitchOf(base);
  for (let t = 0; t < span; t += dt) {
    const out = G.step(dt, pose(), { helis: [heli(t)], input: input(t) });
    rows.push({ t, state: G.state, yaw: (yawOf(out) - y0) / DEG, pitch: (pitchOf(out) - p0) / DEG });
  }
  return rows;
}

test('a close pass you can hear: the head turns up toward it (≈ 1 s, eased, trailing), follows it, drifts back in ≈ 1.5 s', () => {
  const G = createHeliGlance();
  const r = run(G);
  const start = r.find((q) => q.state === 'look'), back = r.find((q) => q.state === 'back'), end = r.findLast((q) => q.state !== 'idle');
  assert.ok(start, 'it looked');
  const H = heliAt(start.t).pose, slant = Math.hypot(H.x, H.z - 8, H.y - 2.8);
  assert.ok(slant <= GLANCE.hearM + 5 && slant > 300, `starts as the sound becomes noticeable (${slant.toFixed(0)} m)`);
  // the turn: 90 % of the way to its aim in 0.8-1.4 s, no faster than a head (peak ≤ 120°/s), smooth (no step between frames)
  const i0 = r.indexOf(start); let peak = 0, maxStep = 0;
  for (let i = i0 + 1; i < r.length; i++) { const w = Math.hypot(r[i].yaw - r[i - 1].yaw, r[i].pitch - r[i - 1].pitch) * 60; peak = Math.max(peak, w); maxStep = Math.max(maxStep, Math.abs(w - Math.hypot(r[i - 1].yaw - (r[i - 2]?.yaw ?? r[i - 1].yaw), r[i - 1].pitch - (r[i - 2]?.pitch ?? r[i - 1].pitch)) * 60)); }
  assert.ok(peak < 120, `peak turn ${peak.toFixed(0)}°/s`);
  assert.ok(maxStep < 16, `no jerk: ${maxStep.toFixed(1)}°/s change in a frame`);
  const at1 = r.find((q) => q.t >= start.t + 1.0);
  assert.ok(at1.pitch > 4 && Math.abs(at1.yaw) > 5, `looking up and toward it after 1 s (${at1.yaw.toFixed(1)}°, ${at1.pitch.toFixed(1)}°)`);
  // following: a few seconds, then back; back home in about 1.5 s (within 0.5° by 2.2 s)
  assert.ok(back && back.t - start.t >= 3.5 && back.t - start.t <= GLANCE.maxLookS + 0.05, `looked ${(back?.t - start.t).toFixed(1)} s`);
  const home = r.find((q) => q.t > back.t && Math.abs(q.yaw) < 1 && Math.abs(q.pitch) < 1);
  assert.ok(home && home.t - back.t <= 2.2 && home.t - back.t >= 0.8, `back in ${(home?.t - back.t).toFixed(2)} s`);
  assert.ok(end.t - start.t < GLANCE.maxLookS + 3, `the whole look ${(end.t - start.t).toFixed(1)} s`);
  // a cockpit's look-up, not a spin
  for (const q of r) { assert.ok(Math.abs(q.yaw) <= GLANCE.maxYawDeg + 3 && q.pitch <= GLANCE.maxPitchDeg + 3, `${q.yaw.toFixed(1)} ${q.pitch.toFixed(1)}`); }
});

test('it trails the helicopter a little: the head lags the bearing while it follows (no lock-on)', () => {
  const G = createHeliGlance();
  const r = run(G);
  const start = r.find((q) => q.state === 'look');
  const mid = r.find((q) => q.t >= start.t + 2.5 && q.state === 'look');
  const H = heliAt(mid.t).pose, eye = pose().pos, want = Math.atan2(H.x - eye[0], -(H.z - eye[2])) / DEG;
  const lag = want - mid.yaw;
  assert.ok(Math.abs(lag) > 0.3 && Math.abs(lag) < 15, `lag ${lag.toFixed(1)}°`);
});

test('no look for a far or quiet helicopter, one going away, or one under the horizon', () => {
  assert.equal(glanceTarget([heliAt(25, { closest: 900 }).pose].map((pose) => ({ pose })), [0, 2.8, 0]), null, 'far');
  const away = { pose: { on: true, x: 400, y: 50, z: -150, heading: 70 * DEG, v: 40 } };
  assert.equal(glanceTarget([away], [0, 2.8, 0]), null, 'going away');
  const low = { pose: { on: true, x: 100, y: 1, z: -500, heading: Math.PI, v: 40 } };
  assert.equal(glanceTarget([low], [0, 2.8, 0]), null, 'at the horizon');
  const G = createHeliGlance(); const r = run(G, { heli: (t) => heliAt(t, { closest: 900 }) });
  assert.ok(r.every((q) => q.state === 'idle'));
});

test('never while the player is busy or the camera is theirs; at the helm, in a race, as Tessie; off by flag and reduced motion', () => {
  const cases = { steer: { steer: 0.8 }, trim: { trim: { jib: 1, trav: 0 } }, pull: { pull: 1 }, orbit: { orbit: [3, 0] }, zoom: { zoom: 1 }, helm: { helm: 1 }, race: { race: true }, played: { played: true }, turn: { turnRate: 10 * DEG }, reduced: { reduced: true }, off: { off: true }, quiet: { quiet: true } };
  for (const [k, input] of Object.entries(cases)) {
    assert.ok(glanceBlocked(input), k);
    const G = createHeliGlance(); assert.ok(run(G, { input: () => input }).every((q) => q.state === 'idle'), `${k}: no look`);
  }
  assert.equal(glanceBlocked({ steer: 0.2, trim: { jib: 0, trav: 0 }, helm: 0 }), null, 'a light hand on the helm: free');
  const G = createHeliGlance({ on: false }); assert.ok(run(G).every((q) => q.state === 'idle'), '?heliglance=0');
  assert.equal(parseV2Flags('?heliglance=0').heliglance, '0');
});

test('any camera input hands the camera back at once (within ≈ 0.3 s), and it does not come back for that pass', () => {
  const G = createHeliGlance();
  let grab = null;
  const r = run(G, { input: (t) => { if (G.state === 'look' && grab == null && G.offsets.pitch > 5 * DEG) grab = t; return grab != null && t < grab + 0.2 ? { orbit: [4, 0] } : {}; } });
  assert.ok(grab != null, 'it was looking');
  const home = r.find((q) => q.t > grab && Math.abs(q.yaw) < 1 && Math.abs(q.pitch) < 1);
  assert.ok(home.t - grab <= 0.35, `back in ${(home.t - grab).toFixed(2)} s`);
  assert.equal(r.filter((q, i) => i && q.state === 'look' && r[i - 1].state !== 'look').length, 1, 'one look only');
  assert.equal(G.stats.cancels, 1);
});

test('3 min between looks: a second pass a minute later gets none, one 4 min later gets one', () => {
  const G = createHeliGlance();
  const passes = (t) => heliAt(t % 120, { t0: 25 });   // a pass every 2 min
  const r = run(G, { span: 400, dt: 1 / 30, heli: passes });
  const starts = r.filter((q, i) => i && q.state === 'look' && r[i - 1].state !== 'look').map((q) => q.t);
  assert.ok(starts.length >= 2, JSON.stringify(starts));
  for (let i = 1; i < starts.length; i++) assert.ok(starts[i] - starts[i - 1] >= GLANCE.cooldownS, `${starts[i - 1].toFixed(0)} → ${starts[i].toFixed(0)}`);
});
