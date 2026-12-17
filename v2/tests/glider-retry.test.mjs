// The fast retry (v2/sim/glider/retry.js) on the real flight model: the point 5 s back on five scripted crashes (a long low pass
// retries the pass, not the launch; a young flight 4 s back or its launch; a second crash within 10 s goes 10 s back at 50 m), the
// restore exact where it can be (position, velocity, heading, bank), lifted to 30 m over the crowns or the lake, the controls neutral,
// no stall, never under trim (the arcade's craft: its brake, flow and landing let go, never under its cruise); the ring keeps 20 s at
// 4 Hz and a retried line goes on from its point.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRetryRing, restore, RETRY } from '../sim/glider/retry.js';
import { createCraft, stepFrame, rho, airspeed } from '../sim/glider/flight.js';
import { POLARS, steadyGlide } from '../sim/glider/polars.js';
import * as A from '../sim/glider/arcade.js';

const P = POLARS.hang, DT = 1 / 60, STILL = { wx: 0, wy: 0, wz: 0, dw: 0 };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} ± ${tol}`);
const craft = (y, polar = P) => createCraft(polar, { p: { x: 0, y, z: 0 }, heading: 0, speedMs: steadyGlide(polar, polar.clTrim, rho(y)).speedMs, w: { x: 0, y: 0, z: 0 } });
// fly s seconds with ctl(t), pushing the ring every frame on the flight's clock from t0; → the clock at the end
function fly(c, ring, s, ctl, t0 = 0) {
  let t = t0;
  for (let i = 0; i < Math.round(s / DT); i++) { stepFrame(c, typeof ctl === 'function' ? ctl(t) : ctl, STILL, () => -1e9, DT); t += DT; ring.push(c, t); }
  return t;
}

test('the ring: four snapshots a second, the last 20 s, nothing more', () => {
  const ring = createRetryRing(), c = craft(500);
  ring.push(c, 0);
  const t = fly(c, ring, 40, { pitch: 0, roll: 0 });
  assert.equal(ring.count, RETRY.hz * RETRY.keepS);
  near(ring.pick(t).tFlight, t - RETRY.backS, 1 / RETRY.hz, 'the point');
  const oldest = ring.pick(t, { sinceRetryS: 0 });
  assert.ok(oldest.tFlight >= t - RETRY.keepS - 1e-9);
});

test('five crashes: the point 5 s back on the same line (a 30 s low pass retries the pass), a young flight 4 s back or its launch', () => {
  const cases = [
    { what: 'a dive into the trees after 60 s', s: 60, ctl: (t) => ({ pitch: t > 55 ? 1 : 0, roll: 0 }), back: 5 },
    { what: 'a 30 s low pass at W full', s: 40, ctl: (t) => ({ pitch: t > 10 ? 1 : 0, roll: 0 }), back: 5, pass: 10 },
    { what: 'a turn into the slope after 25 s', s: 25, ctl: (t) => ({ pitch: 0, roll: t > 20 ? 1 : 0 }), back: 5 },
    { what: 'a crash 5 s into the flight', s: 5, ctl: { pitch: 1, roll: 0 }, back: 4 },
    { what: 'a crash 3 s into the flight', s: 3, ctl: { pitch: 1, roll: 0 }, back: 3 },   // under 4 s kept: the launch
  ];
  for (const k of cases) {
    const ring = createRetryRing(), c = craft(400);
    ring.push(c, 0);
    const t = fly(c, ring, k.s, k.ctl), snap = ring.pick(t);
    near(snap.tFlight, Math.max(0, t - k.back), 1 / RETRY.hz + 1e-9, k.what);
    if (k.pass) assert.ok(snap.tFlight > k.pass, `${k.what}: on the pass (${snap.tFlight.toFixed(2)} s), not the launch`);
    assert.equal(snap.lift, RETRY.liftM);
  }
});

test('the restore: exact where it was, lifted to 30 m over the surface if lower, the controls neutral, at least trim', () => {
  const ring = createRetryRing(), c = craft(300);
  ring.push(c, 0);
  let t = fly(c, ring, 12, (q) => ({ pitch: 0, roll: q < 6 ? 1 : 0 }));
  const snap = ring.pick(t), want = { p: { ...snap.p }, v: { ...snap.v }, heading: snap.heading, bank: snap.bank };
  t = fly(c, ring, 3, { pitch: -1, roll: -1 }, t);   // flown on into a pull and the other bank
  restore(c, snap, () => 0);
  for (const k of ['x', 'y', 'z']) { near(c.p[k], want.p[k], 1e-9, `p.${k}`); near(c.v[k], want.v[k], 1e-9, `v.${k}`); }
  near(c.heading, want.heading, 1e-12, 'heading'); near(c.bank, want.bank, 1e-12, 'bank');
  assert.equal(c.stall, 0); assert.equal(c.flare, 0); assert.equal(c.latched, false); assert.equal(c.brkT, Infinity); assert.equal(c.ground, false);
  assert.equal(c.held, Math.abs(want.bank) > 10 * Math.PI / 180 ? want.bank : null, 'a bank past 10° held, as a let-go bar holds it');
  // the same point under crowns 290 m up: the feet lifted to 30 m over them, the velocity kept
  restore(c, snap, () => 290);
  near(c.p.y - P.footM, 320, 1e-9, 'lifted'); near(c.v.x, want.v.x, 1e-9, 'v kept');
  // a point slower than trim comes back at trim, on its own direction
  const slow = { ...snap, v: { x: 0, y: -1, z: -8 } };
  restore(c, slow, () => 0);
  near(airspeed(c), steadyGlide(P, P.clTrim, rho(c.p.y)).speedMs, 1e-9, 'trim'); near(c.v.z / c.v.y, 8, 1e-9, 'its direction');
});

test('a second crash within 10 s of a retry goes 10 s back and lifts to 50 m; the retried line goes on from its point', () => {
  const ring = createRetryRing(), c = craft(400);
  ring.push(c, 0);
  let t = fly(c, ring, 30, { pitch: 0, roll: 0 });
  const first = ring.pick(t);
  near(first.tFlight, t - 5, 0.25, 'the first retry');
  ring.cut(first);
  restore(c, first, () => 0);
  t = fly(c, ring, 6, { pitch: 1, roll: 0 }, first.tFlight);   // 6 s on the retried line, then a second crash
  const second = ring.pick(t, { sinceRetryS: 6 });
  near(second.tFlight, t - RETRY.againBackS, 0.25, 'the second: 10 s back on the line as flown');
  assert.ok(second.tFlight < first.tFlight, 'before the first point: none of the failed attempt kept');
  assert.equal(second.lift, RETRY.againLiftM);
  assert.equal(ring.pick(t, { sinceRetryS: 11 }).lift, RETRY.liftM, 'after 10 s, the usual 5 s and 30 m');
});

test('the cut: a retried line keeps its own snapshots from its point on, none of the failed attempt', () => {
  const ring = createRetryRing(), c = craft(400);
  ring.push(c, 0);
  let t = fly(c, ring, 20, { pitch: 0, roll: 0 });
  t = fly(c, ring, 8, { pitch: 1, roll: 1 }, t);   // the failed attempt: a diving turn
  const snap = ring.pick(t), kept = ring.count;
  ring.cut(snap);
  assert.ok(ring.count < kept, `the failed seconds dropped (${kept} → ${ring.count})`);
  restore(c, snap, () => 0);
  // the retried line: straight on; its positions by flight time
  const seen = new Map();
  let tr = snap.tFlight;
  for (let i = 0; i < 7 * 60; i++) { stepFrame(c, { pitch: 0, roll: 0 }, STILL, () => -1e9, DT); tr += DT; ring.push(c, tr); seen.set(Math.round(tr * 60), { ...c.p }); }
  const next = ring.pick(tr), want = seen.get(Math.round(next.tFlight * 60));
  near(next.tFlight, tr - RETRY.backS, 1 / RETRY.hz + 1e-9, 'the point on the retried line');
  assert.ok(want && Math.hypot(next.p.x - want.x, next.p.y - want.y, next.p.z - want.z) < 1e-6, `the retried line's own position (${JSON.stringify(next.p)} vs ${JSON.stringify(want)})`);
});

test('the arcade\'s craft: a retry from a braked drop lets the brake, the flow and the landing go and keeps the path\'s own velocity', () => {
  const S = A.arcadeSpeeds('hang'), c = A.createCraft('hang', { p: { x: 0, y: 400, z: 0 }, heading: 0, speedMs: S.cruiseMs, w: { x: 0, y: 0, z: 0 } });
  const ring = createRetryRing();
  const under = () => c.p.y - c.polar.footM - 7;   // ground kept 7 m under the craft: the brake held there arms the landing
  for (let i = 0; i < 600; i++) { A.stepFrame(c, { pitch: 0, roll: 0, brake: 1 }, { ...STILL, near: 5 }, under, DT); ring.push(c, i * DT); }
  assert.ok(c.drop < -5 && c.brake > 0.9 && c.flow > 0.1 && c.settle, `braked low: drop ${c.drop}, brake ${c.brake}, flow ${c.flow}, landing ${c.settle}`);
  const snap = ring.pick(10), path = Math.hypot(snap.v.x, snap.v.y - snap.drop, snap.v.z);
  restore(c, snap, () => 0);
  assert.equal(c.drop, 0); assert.equal(c.brake, 0); assert.equal(c.flow, 0); assert.equal(c.settle, false);
  assert.ok(path < S.cruiseMs, `braked to ${path} m/s`);
  near(A.airspeed(c), S.cruiseMs, 1e-9, 'the path\'s speed, never under cruise');
});

test('a non-finite tick just after a retry falls back to the restored place, never to the crash', () => {
  const ring = createRetryRing(), c = craft(400);
  ring.push(c, 0);
  const t = fly(c, ring, 30, { pitch: 1, roll: 0 });
  const crash = { ...c.p }, snap = ring.pick(t);
  restore(c, snap, () => 0);
  const back = { ...c.p }, v = { ...c.v };
  stepFrame(c, { pitch: 0, roll: 0 }, { wx: NaN, wy: 0, wz: 0, dw: 0 }, () => -1e9, DT);
  assert.equal(c.guards.nan, 1, 'the guard fired');
  for (const k of ['x', 'y', 'z']) { near(c.p[k], back[k], 1e-9, `p.${k}`); near(c.v[k], v[k], 1e-9, `v.${k}`); }
  assert.ok(Math.hypot(c.p.x - crash.x, c.p.y - crash.y, c.p.z - crash.z) > 50, 'not at the crash');
});
