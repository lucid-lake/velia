// A start's approach (the shore starts: Off Tahoe City, Zephyr Cove, Sand Harbor): with the shallow-water assist on she is born
// heading in toward the row's scene on a sailing angle (a heading whose bear-away is clean), keeps it until the assist (or the
// opening's own guard) bears her away, and the opening watches her course after the turn; with the assist off she starts on the
// reach rule, watched the same way. The opening yields at once to any input. Behaviour: the real boat sim on each start's own level.
// The sweep over every wind, speed and assist setting: birth-approach-sweep-*.test.mjs (one file a start, run side by side).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { steadyWind } from '../../src/sim/boat.js';
import { birthPose, createBirthplaces, BIRTH } from '../sim/birthplace.js';
import { bearAwayHeading, sweptTurn, assistOn } from '../sim/birthApproach.js';
import { createBirthCam } from '../sim/birthCam.js';
import { W, ROWS, SHORE, base, depthOf, bearing, wrap180, WINDS, roomAhead, sail, poseFor } from './helpers/birthSweep.mjs';

test('the three shore starts carry `approach`; the other starts keep the reach rule, unchanged', () => {
  for (const r of ROWS) assert.equal(!!r.approach, SHORE.includes(r.id), r.id);
  for (const r of ROWS.filter((x) => !SHORE.includes(x.id) && !x.berth)) for (const w of WINDS) assert.notEqual(birthPose(r, { windDeg: w, depthAt: base.depthAt }).rule, 'approach', r.id);
});

test('at birth she heads in toward the scene, on a sailing angle, with keel-safe water ahead', () => {
  for (const id of SHORE) for (const w of WINDS) {
    const row = ROWS.find((r) => r.id === id), p = birthPose(row, { windDeg: w, depthAt: depthOf[id] });
    const toLook = bearing(row.x, row.z, row.look[0], row.look[1]);
    assert.equal(p.rule, 'approach', `${id} ${w}°`);
    assert.ok(Math.abs(wrap180(p.headingDeg - toLook)) <= 20, `${id} ${w}°: heading ${p.headingDeg.toFixed(0)}, the scene at ${toLook.toFixed(0)}`);
    assert.ok(p.offWindDeg >= BIRTH.approach.minOffDeg && p.offWindDeg <= BIRTH.approach.maxOffDeg, `${id} ${w}°: ${p.offWindDeg.toFixed(0)}° off the wind`);
    assert.ok(roomAhead(depthOf[id], p.x, p.z, p.headingDeg) >= BIRTH.approach.roomM, `${id} ${w}°: room ahead`);
    assert.ok(Number.isFinite(p.awayDeg), `${id} ${w}°: the reach rule's clear heading kept for the guard`);
  }
});

test('she keeps heading in, then the shallow-water assist (or the guard) bears her away in keel-safe water (simulated, both winds)', () => {
  for (const id of SHORE) for (const w of WINDS) {
    const r = sail(id, w);
    assert.equal(r.pose.rule, 'approach', `${id} ${w}°`);
    assert.equal(r.aground, false, `${id} ${w}°: aground`);
    assert.ok(r.minDepth >= BIRTH.keelM, `${id} ${w}°: least depth ${r.minDepth.toFixed(1)} m`);
    assert.ok(r.endWhy === 'assist' || r.endWhy === 'guard', `${id} ${w}°: ended by ${r.endWhy}`);
    assert.ok(r.endAt >= 2, `${id} ${w}°: held the approach ${r.endAt?.toFixed(1)} s before the bear-away`);
    console.log(`# ${id} wind ${w}°: heading ${r.pose.headingDeg.toFixed(0)}°, borne away (${r.endWhy}) after ${r.endAt.toFixed(1)} s and ${r.endDist.toFixed(0)} m, watched to ${r.freeAt?.toFixed(0)} s, least depth ${r.minDepth.toFixed(1)} m, nearest moored boat or ball ${r.minMark.toFixed(0)} m, nearest boulder ${r.minRock.toFixed(0)} m`);
  }
});

test('the swept turn: a heading whose arc crosses a moored boat loses to one whose arc is clear', () => {
  // heading east (90°) at a shoal 40 m ahead, the wind from the north: the shortest clean bear-away turns right (south, then west);
  // a boat 20 m off her starboard bow sits on that arc, so she turns left instead
  const depthAt = (x) => (x > 40 ? 1 : 30), wind = 0, boat = [[25, 20]];
  assert.equal(sweptTurn(0, 0, 90, 210, { depthAt, marks: boat }), null, 'the right turn sweeps the boat');
  assert.ok(sweptTurn(0, 0, 90, 300, { depthAt, marks: boat }), 'the left turn is clear');
  const free = bearAwayHeading({ x: 0, z: 0, headingDeg: 90, windFrom: wind, depthAt, marks: [] });
  const kept = bearAwayHeading({ x: 0, z: 0, headingDeg: 90, windFrom: wind, depthAt, marks: boat });
  assert.ok(wrap180(free - 90) > 0, `with nothing abeam she turns right (${free}°)`);
  assert.ok(wrap180(kept - 90) < 0, `with the boat on her starboard bow she turns left (${kept}°)`);
});

test('a steep shore ahead: the near-straight heading does not win on its short arc; she turns away', () => {
  // water under the floor 22 m ahead: every big turn's 30 m arc reaches it, and so does the straight line within the guard's 30 m
  const depthAt = (x) => (x > 22 ? 1 : 30);
  const h = bearAwayHeading({ x: 0, z: 0, headingDeg: 90, windFrom: 0, depthAt, marks: [] });
  assert.ok(Math.abs(wrap180(h - 90)) >= 90, `she turns away from the shore (${h}°)`);
});

test('the page\'s own re-place of a start is silent: its moved event says so (main.js leaves the logbook alone)', async () => {
  const seen = [];
  const bp = createBirthplaces({ waters: W, windAt: () => 200, depthAt: base.depthAt, place: () => {} });
  bp.on('moved', (e) => seen.push(e));
  await bp.moveTo('sand-harbor', { instant: true, silent: true });
  await bp.moveTo('sand-harbor', { instant: true });
  assert.equal(seen.length, 2);
  assert.equal(seen[0].silent, true);
  assert.equal(!!seen[1].silent, false);
});

test('the assist\'s state for the start rule: Sail\'s switch once mounted, else ?shoal=, else Setup\'s row (on by default)', () => {
  const set = (v) => ({ get: (k) => (k === 'shoalAssist' ? v : undefined) });
  assert.equal(assistOn(null, {}, null), true);
  assert.equal(assistOn(null, {}, set(false)), false);
  assert.equal(assistOn(null, { shoal: '0' }, set(true)), false);
  assert.equal(assistOn(null, { shoal: '1' }, set(false)), true);
  assert.equal(assistOn({ on: false }, { shoal: '1' }, set(true)), false);
  assert.equal(assistOn({ on: true }, { shoal: '0' }, set(false)), true);
  for (const id of SHORE) assert.notEqual(poseFor(id, 15, false).rule, 'approach', `${id}: the assist off keeps the reach rule`);
});

test('a hand on the helm during the approach ends it at once: she is the player\'s', () => {
  const r = sail('sand-harbor', 15, { steerAt: 0.5, secs: 3 });
  assert.equal(r.endWhy, 'hand');
  assert.ok(r.endAt <= 0.6, `ended at ${r.endAt.toFixed(2)} s`);
});

test('the opening camera yields to input at once: the follow chase on, a framed shot handed over within 0.35 s', () => {
  const row = ROWS.find((r) => r.id === 'sand-harbor'), pose = birthPose(row, { windDeg: 15, depthAt: depthOf['sand-harbor'] });
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -20, wind: { sample: (x, z, t) => steadyWind(4, 15)(x, z, t) }, start: pose });
  const cam = createBirthCam({ B, holdS: 3, headless: true });
  cam.set(pose);
  const c = { pos: [0, 5, 0], target: [0, 0, -10], fov: 50 };
  for (let i = 0; i < 60; i++) { B.step(1 / 60, { steer: 0, pull: 0 }); cam.step(null); }
  assert.ok(cam.active && !B.follow.chase, 'the glance holds with no input');
  assert.notDeepEqual(cam.frame(c).pos, c.pos, 'the framed shot is on screen');
  assert.equal(cam.yieldTo(), true);
  assert.equal(B.follow.chase, true, 'the chase is on the frame of the input');
  for (let i = 0; i < 22; i++) { B.step(1 / 60, { steer: 0, pull: 0 }); cam.step(null); }
  assert.equal(cam.active, false, 'the shot gone within 0.37 s');
  assert.deepEqual(cam.frame(c), c, 'the follow view untouched');
  // a glance without a shot: gone on the input's frame
  const B2 = createBoatSim({ water: waterFor(() => 0), heightAt: () => -20, wind: { sample: (x, z, t) => steadyWind(4, 15)(x, z, t) }, start: pose });
  const cam2 = createBirthCam({ B: B2, holdS: 30, headless: true });
  cam2.set({ ...pose, camShot: undefined, camYawDeg: 40, camHoldS: 30 });
  assert.ok(cam2.active); cam2.yieldTo(); assert.equal(cam2.active, false); assert.equal(B2.follow.chase, true);
});
