// A shore start (Off Tahoe City, Zephyr Cove, Sand Harbor): born sailing along its shore's line in every wind, a reach or a run (the
// direction 50° or more off the wind nearest a reach), never close-hauled or in irons; the opening camera off her water-side quarter,
// the shore beyond her, the same angle at every shore start. The approved starts keep main's reach rule bit for bit. The opening yields its camera to any
// input at once. The sweeps over every wind in Sail's own wind: birth-along-<start>.test.mjs (a sample, fast), v2/tests/slow/birth-along-<start>.slow.mjs (every wind and speed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { steadyWind } from '../../src/sim/boat.js';
import { birthPose, alongHeading, BIRTH } from '../sim/birthplace.js';
import { createBirthCam, createOpening } from '../sim/birthCam.js';
import { W, ROWS, SHORE, base, depthOf, bearing, wrap180, sail, stubCam, windFor, poseIn } from './helpers/shoreStarts.mjs';

const MAIN = JSON.parse(readFileSync(new URL('./fixtures/birth-reach-main.json', import.meta.url), 'utf8')).poses;
const WINDS = Array.from({ length: 72 }, (_, i) => i * 5);
const off = (h, w) => Math.abs(wrap180(h - w));

test('the three shore starts carry `along` with their shore line and stand-off; no other start ever sails along a shore', () => {
  for (const r of ROWS) assert.equal(!!r.along, SHORE.includes(r.id), r.id);
  for (const r of ROWS.filter((q) => q.along)) { assert.ok(r.along.shoreDeg >= 0 && r.along.shoreDeg < 180, r.id); assert.ok(r.along.standoffM > 0, r.id); }
  for (const r of ROWS.filter((x) => !x.along && !x.berth)) for (const w of WINDS) assert.ok(!['along', 'away'].includes(birthPose(r, { windDeg: w, depthAt: base.depthAt }).rule), r.id);
});

test('the approved starts: main\'s reach rule, every wind (5° steps), and no new field in the pose', () => {
  const KEYS = new Set(['id', 'x', 'z', 'headingDeg', 'speed', 'tack', 'offWindDeg', 'blocked', 'camYawDeg', 'rule', 'camHoldS']);
  for (const [id, rows] of Object.entries(MAIN)) {
    const r = ROWS.find((q) => q.id === id);
    WINDS.forEach((w, i) => {
      const p = birthPose(r, { windDeg: w, depthAt: base.depthAt });
      assert.deepEqual([p.headingDeg, p.tack, p.camYawDeg, p.blocked, p.rule], rows[i], `${id} in ${w}°`);
      for (const k of Object.keys(p)) assert.ok(KEYS.has(k), `${id} in ${w}°: a new field ${k}`);
    });
  }
});

test('a shore start: along the shore\'s line in every wind, 90° or more off it (a reach or a run); the camera off her water-side quarter', () => {
  const seen = {};
  for (const id of SHORE) for (const w of WINDS) {
    const row = ROWS.find((r) => r.id === id), p = birthPose(row, { windDeg: w, depthAt: depthOf[id] }), toLook = bearing(row.x, row.z, row.look[0], row.look[1]);
    assert.equal(p.rule, 'along', `${id} ${w}°`);
    const o = off(p.headingDeg, w); seen[id] ??= { reach: 0, run: 0 }; seen[id][o <= 130 ? 'reach' : 'run']++;
    assert.ok(o >= 90 - 1e-6 && o >= BIRTH.along.minOffDeg, `${id} ${w}°: ${o.toFixed(0)}° off the wind`);
    const line = Math.min(off(p.headingDeg, row.along.shoreDeg), off(p.headingDeg, row.along.shoreDeg + 180));
    assert.ok(line < 1e-6, `${id} ${w}°: ${line.toFixed(0)}° off the shore's line`);
    // the shore beside her, the camera turned camDeg toward it: off her water-side quarter, she in front of the shore
    const d = wrap180(toLook - p.headingDeg);
    assert.ok(Math.abs(d) >= 45, `${id} ${w}°: the scene ${d.toFixed(0)}° off the bow`);
    assert.equal(p.camYawDeg, Math.sign(d) * BIRTH.along.camDeg, `${id} ${w}°: the camera ${p.camYawDeg}° toward the shore (${d.toFixed(0)}°)`);
    assert.equal(p.blocked, false);
  }
  for (const id of SHORE) assert.ok(seen[id].reach >= 20 && seen[id].run >= 10, `${id}: ${JSON.stringify(seen[id])}`);
});

test('alongHeading: of the shore\'s two directions the one 50° or more off the wind nearest a reach; one always exists', () => {
  const at = (w) => alongHeading(w, 0);   // a shore running north-south (line 0°)
  assert.deepEqual(at(90), { headingDeg: 0, rule: 'along' }, 'the wind across the shore, from the east: both 90° off; the first of the line');
  assert.deepEqual(at(60), { headingDeg: 180, rule: 'along' }, 'wind from 60°: south is 120° off (a reach), north only 60°');
  assert.deepEqual(at(180), { headingDeg: 0, rule: 'along' }, 'the wind along the shore from the south: a run north, never into it');
  assert.deepEqual(at(0), { headingDeg: 180, rule: 'along' });
  assert.deepEqual(at(130), { headingDeg: 0, rule: 'along' }, 'wind from 130°: north 130° off, south only 50°');
  for (let w = 0; w < 360; w += 1) { const a = at(w); assert.ok([0, 180].includes(a.headingDeg) && off(a.headingDeg, w) >= 90, `wind ${w}: ${a.headingDeg}°`); }
});

test('the stand-off each start records is its distance to the 2.6 m line, to the nearest 10 m', () => {
  for (const id of SHORE) {
    const r = ROWS.find((q) => q.id === id), d = depthOf[id]; let near = Infinity;
    for (let a = 0; a < 360; a += 2) { const h = a * Math.PI / 180; for (let s = 0; s < 3000; s += 5) if (!(d(r.x + Math.sin(h) * s, r.z - Math.cos(h) * s) >= BIRTH.keelM)) { near = Math.min(near, s); break; } }
    assert.ok(Math.abs(near - r.along.standoffM) <= 10, `${id}: ${near} m, recorded ${r.along.standoffM}`);
  }
});

test('input yields at once: a hand ends the opening and yields the camera; a drag or another view only yields the camera', () => {
  const id = 'sand-harbor', wind = windFor('real', 200, 4), pose = poseIn(id, wind);
  const r = sail(id, 200, 4, { steerAt: 0.5, secs: 3 });
  assert.equal(r.endWhy, 'hand');
  assert.ok(r.endAt <= 0.5 + 1.5 / 60, `ended at ${r.endAt.toFixed(2)} s`);
  assert.ok(r.cam.yields >= 1, 'the camera yielded');
  assert.equal(r.O.active, false, 'a hand: the opening is over');
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -20, wind: { sample: (x, z, t) => steadyWind(4, 200)(x, z, t) }, start: pose });
  const cam = stubCam(), O = createOpening({ B, cam }); O.set(pose);
  assert.equal(O.step({ orbit: [0.2, 0] }), null);
  assert.equal(cam.yields, 1, 'a drag yields the camera');
  assert.equal(O.active, true, 'and leaves her sailing');
  const cam2 = stubCam(), O2 = createOpening({ B, cam: cam2, viewK: () => 1 }); O2.set(pose); O2.step({});
  assert.equal(cam2.yields, 1, 'another view yields the camera');
  const cam3 = stubCam(), O3 = createOpening({ B, cam: cam3 }); O3.set(pose); O3.step({ zoom: 1.2 });
  assert.equal(cam3.yields, 1, 'a zoom yields the camera');
  const O4 = createOpening({ B, cam: stubCam() }); O4.set({ ...pose, rule: 'reach' });
  assert.equal(O4.active, false, 'a start that is not a shore start has no opening to end');
});

test('the opening holds her on her spot until the entry: the entry shows the pose the card showed, and her run starts there', () => {
  const id = 'sand-harbor', wind = windFor('real', 200, 4), pose = poseIn(id, wind);
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -20, wind, start: pose });
  const O = createOpening({ B, cam: stubCam() }); O.set(pose);
  B.settle(5);   // a capture's settle: under way on her spot
  for (let i = 0; i < 600; i++) { O.step({}); B.step(1 / 60, { steer: 0, pull: 0 }); }   // 10 s under the home card
  assert.ok(B.state.x === pose.x && B.state.z === pose.z, `on her spot at the entry (${(B.state.x - pose.x).toFixed(2)}, ${(B.state.z - pose.z).toFixed(2)} m off)`);
  assert.ok(B.state.sog > 1, `under way on it (${B.state.sog.toFixed(2)} m/s)`);
  assert.ok(Math.abs(wrap180(B.state.heading * 180 / Math.PI - pose.headingDeg)) < 3, 'on the start heading');
  O.enter();
  for (let i = 0; i < 300; i++) { O.step({}); B.step(1 / 60, { steer: 0, pull: 0 }); }
  const run = Math.hypot(B.state.x - pose.x, B.state.z - pose.z), along = Math.abs(wrap180(bearing(pose.x, pose.z, B.state.x, B.state.z) - pose.headingDeg));
  assert.ok(run > 5 && along < 10, `from the entry she sails on along her line (${run.toFixed(1)} m, ${along.toFixed(0)}° off it)`);
  O.set(pose);
  for (let i = 0; i < 60; i++) B.step(1 / 60, { steer: 0, pull: 0 });
  assert.ok(Math.hypot(B.state.x - pose.x, B.state.z - pose.z) > 0.5, 'a start set after the entry (a move while sailing) is never held');
});

test('a hand under the home card frees her at once; a start that is not a shore start is never held', () => {
  const id = 'zephyr-cove', wind = windFor('real', 200, 4), pose = poseIn(id, wind);
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -20, wind, start: pose });
  const O = createOpening({ B, cam: stubCam() }); O.set(pose);
  for (let i = 0; i < 60; i++) B.step(1 / 60, { steer: 0, pull: 0 });
  assert.ok(B.state.x === pose.x && B.state.z === pose.z, 'held');
  assert.equal(O.step({ steer: 1 }), 'hand');
  for (let i = 0; i < 60; i++) B.step(1 / 60, { steer: 1, pull: 0 });
  assert.ok(Math.hypot(B.state.x - pose.x, B.state.z - pose.z) > 0.5, 'the hand has her: she sails');
  const B2 = createBoatSim({ water: waterFor(() => 0), heightAt: () => -20, wind, start: pose });
  createOpening({ B: B2, cam: stubCam() }).set({ ...pose, rule: 'reach' });
  for (let i = 0; i < 60; i++) B2.step(1 / 60, { steer: 0, pull: 0 });
  assert.ok(Math.hypot(B2.state.x - pose.x, B2.state.z - pose.z) > 0.5, 'a reach start sails from birth');
});

test('the opening camera yields to input at once: the follow chase on, the glance ended, on the frame of the input', () => {
  const row = ROWS.find((r) => r.id === 'sand-harbor'), pose = birthPose(row, { windDeg: 15, depthAt: depthOf['sand-harbor'] });
  assert.equal(Math.abs(pose.camYawDeg), BIRTH.along.camDeg, 'Sand Harbor opens off her water-side quarter');
  assert.equal(pose.camShot, undefined, 'one framing at every shore start: no row of its own');
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -20, wind: { sample: (x, z, t) => steadyWind(4, 15)(x, z, t) }, start: pose });
  const cam = createBirthCam({ B, holdS: 3, headless: true });
  cam.set(pose);
  for (let i = 0; i < 60; i++) { B.step(1 / 60, { steer: 0, pull: 0 }); cam.step(null); }
  assert.ok(cam.active && !B.follow.chase, 'the glance holds with no input');
  assert.ok(Math.abs(wrap180(B.follow.yaw * 180 / Math.PI - pose.headingDeg - pose.camYawDeg)) < 2, 'the camera off her quarter');
  assert.equal(cam.yieldTo(), true);
  assert.equal(B.follow.chase, true, 'the chase is on the frame of the input');
  assert.equal(cam.active, false, 'the glance ended at once');
});
