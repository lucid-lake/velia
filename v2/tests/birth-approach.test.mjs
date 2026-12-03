// A start's approach (the shore starts: Off Tahoe City, Zephyr Cove, Sand Harbor): with the shallow-water assist on she is born
// heading in toward the row's scene, on a heading whose straight run in and whose bear-away (the assist's own, replayed) are clear
// in the boat's worst case; the assist alone bears her away. No heading passes, or the assist off: the reach rule, exactly main's.
// The opening yields its camera to any input at once. The sweep over every wind and speed: birth-approach-sweep-*.test.mjs; the
// worst-case table against the physics: birth-approach-turns.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { steadyWind } from '../../src/sim/boat.js';
import { birthPose, createBirthplaces, BIRTH } from '../sim/birthplace.js';
import { approachClear, assistOn, createOpening, worstCase, TURNS } from '../sim/birthApproach.js';
import { createBirthCam } from '../sim/birthCam.js';
import { W, ROWS, SHORE, base, depthOf, bearing, wrap180, poseFor, sail, stubCam } from './helpers/birthSweep.mjs';

const MAIN = JSON.parse(readFileSync(new URL('./fixtures/birth-reach-main.json', import.meta.url), 'utf8')).poses;
const KEYS = new Set(['id', 'x', 'z', 'headingDeg', 'speed', 'tack', 'offWindDeg', 'blocked', 'camYawDeg', 'rule', 'camHoldS', 'camShot']);

test('the three shore starts carry `approach`; no other start ever heads in', () => {
  for (const r of ROWS) assert.equal(!!r.approach, SHORE.includes(r.id), r.id);
  for (const r of ROWS.filter((x) => !SHORE.includes(x.id) && !x.berth)) for (let w = 0; w < 360; w += 5) assert.notEqual(birthPose(r, { windDeg: w, depthAt: base.depthAt, approachOk: () => true }).rule, 'approach', r.id);
});

test('the assist off: every start\'s pose is main\'s reach rule, every wind (5° steps)', () => {
  for (const r of ROWS.filter((q) => !q.berth)) {
    const depthAt = SHORE.includes(r.id) ? depthOf[r.id] : base.depthAt;
    for (let i = 0, w = 0; w < 360; w += 5, i++) {
      const p = SHORE.includes(r.id) ? poseFor(r.id, w, false) : birthPose(r, { windDeg: w, depthAt });
      assert.deepEqual([p.headingDeg, p.tack, p.camYawDeg, p.blocked, p.rule], MAIN[r.id][i], `${r.id} in ${w}°`);
      for (const k of Object.keys(p)) assert.ok(KEYS.has(k), `${r.id} in ${w}°: a new field ${k}`);
    }
  }
  // the service with the assist off (main.js: approachOk → null) gives the same pose
  const bp = createBirthplaces({ waters: W, windAt: () => 200, depthAt: depthOf['sand-harbor'], place: () => {}, approachOk: () => null });
  assert.equal(bp.pose('sand-harbor').headingDeg, MAIN['sand-harbor'][200 / 5][0]);
});

test('an approach heads toward the scene: within 40° of its bearing, 60 to 150° off the wind, its run vetted clear', () => {
  let n = 0;
  for (const id of SHORE) for (const ws of [3, 6, 12]) for (let w = 0; w < 360; w += 5) {
    const row = ROWS.find((r) => r.id === id), p = poseFor(id, w, true, ws);
    if (p.rule !== 'approach') { assert.deepEqual([p.headingDeg, p.rule], [MAIN[id][w / 5][0], MAIN[id][w / 5][4]], `${id} ${w}°: no approach, main's reach`); continue; }
    n++;
    const toLook = bearing(row.x, row.z, row.look[0], row.look[1]);
    assert.ok(Math.abs(wrap180(p.headingDeg - toLook)) <= BIRTH.approach.maxTurnDeg + 1e-6, `${id} ${w}°: heading ${p.headingDeg.toFixed(0)}, the scene at ${toLook.toFixed(0)}`);
    assert.ok(p.offWindDeg >= BIRTH.approach.minOffDeg - 1e-6 && p.offWindDeg <= BIRTH.approach.maxOffDeg + 1e-6, `${id} ${w}°: ${p.offWindDeg.toFixed(0)}° off`);
  }
  assert.ok(n > 0, 'some wind gives an approach');
});

test('the vet: a clear run in passes; a mark on the line, a mark where she turns, the shore too near, light air or a heading she cannot turn from fail', () => {
  // a straight shore 400 m east (2 m of water past it, 30 m short of it), the wind from 30° west of north: heading east is 120° off
  const depthAt = (x) => (x > 400 ? 2 : 30), at = { x: 0, z: 0, headingDeg: 90, windFrom: -30, windMs: 6, depthAt };
  assert.equal(approachClear({ ...at, marks: [] }), true, 'clear');
  assert.equal(approachClear({ ...at, marks: [[150, 10]] }), false, 'a ball 10 m off her line');
  assert.equal(approachClear({ ...at, marks: [[150, 30]] }), true, 'a ball 30 m off her line, far from where she turns');
  assert.equal(approachClear({ ...at, marks: [[340, 40]] }), false, 'a boat 40 m off where the assist turns her');
  assert.equal(approachClear({ ...at, depthAt: (x) => (x > 50 ? 2 : 30), marks: [] }), false, 'the shore inside the assist\'s reach and her turning circle');
  assert.equal(approachClear({ ...at, windMs: 1, marks: [] }), false, 'too light for the assist\'s look');
  assert.equal(worstCase(105).turnM, null);
  assert.equal(approachClear({ ...at, windFrom: -15, marks: [] }), false, '105° off: in a blow she cannot finish the turn (TURNS)');
  assert.equal(approachClear({ ...at, windFrom: 0, marks: [] }), false, '90° off: her turn\'s 9 s lag in a blow carries her onto the steep shore');
});

test('the worst-case table: every row in the approach\'s range and the assist\'s new headings, top speed and turning circle from the physics', () => {
  assert.deepEqual(TURNS.rows.map((r) => r[0]), Array.from({ length: 25 }, (_, i) => 60 + i * 5));
  for (const r of TURNS.rows) { assert.ok(r[1] > 0); if (r[2] != null) assert.ok(r[2] > 0 && r[3] > 0 && r[4] > 0, `${r[0]}°`); }
  assert.equal(Math.max(...TURNS.winds), 12, 'up to 12 m/s');
});

test('each shore start heads in and the assist bears her away in keel-safe water (simulated, a wind that gives an approach)', () => {
  for (const id of ['zephyr-cove', 'sand-harbor']) {
    const w = Array.from({ length: 72 }, (_, i) => i * 5).find((x) => poseFor(id, x, true, 6).rule === 'approach');
    const r = sail(id, w, { ws: 6 });
    assert.equal(r.pose.rule, 'approach', `${id} ${w}°`);
    assert.equal(r.endWhy, 'assist', `${id} ${w}°: ended by ${r.endWhy}`);
    assert.ok(r.endAt >= 2, `${id} ${w}°: held the approach ${r.endAt?.toFixed(1)} s`);
    assert.ok(!r.aground && r.minDepth >= BIRTH.keelM, `${id} ${w}°: least depth ${r.minDepth.toFixed(1)} m`);
    assert.equal(r.O.stale(), true, 'borne away: a bear-away under the home card is stale (the entry puts her back)');
    console.log(`# ${id} wind ${w}° at 6 m/s: heading ${r.pose.headingDeg.toFixed(0)}°, borne away after ${r.endAt.toFixed(1)} s and ${r.endDist.toFixed(0)} m, least depth ${r.minDepth.toFixed(1)} m, nearest moored boat or ball ${r.minMark.toFixed(0)} m, boulder ${r.minRock < 1e4 ? r.minRock.toFixed(0) + ' m' : '-'}`);
  }
});

test('input yields at once: a hand ends the approach and yields the camera; a drag yields the camera and leaves the approach', () => {
  const id = 'sand-harbor', w = Array.from({ length: 72 }, (_, i) => i * 5).find((x) => poseFor(id, x, true, 4).rule === 'approach');
  const r = sail(id, w, { steerAt: 0.5, secs: 3 });
  assert.equal(r.endWhy, 'hand');
  assert.ok(r.endAt <= 0.5 + 1.5 / 60, `ended at ${r.endAt.toFixed(2)} s`);
  assert.ok(r.cam.yields >= 1, 'the camera yielded');
  assert.equal(r.O.stale(), false, 'a hand: she is the player\'s, never put back');
  const pose = poseFor(id, w, true, 4);
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -20, wind: { sample: (x, z, t) => steadyWind(4, w)(x, z, t) }, start: pose });
  const cam = stubCam(), O = createOpening({ B, cam }); O.set(pose);
  assert.equal(O.step({ orbit: [0.2, 0] }), null);
  assert.equal(cam.yields, 1, 'a drag yields the camera');
  assert.equal(O.approaching, true, 'the approach goes on');
  const cam2 = stubCam(), O2 = createOpening({ B, cam: cam2, viewK: () => 1 }); O2.set(pose); O2.step({});
  assert.equal(cam2.yields, 1, 'another view yields the camera');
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
  const B2 = createBoatSim({ water: waterFor(() => 0), heightAt: () => -20, wind: { sample: (x, z, t) => steadyWind(4, 15)(x, z, t) }, start: pose });
  const cam2 = createBirthCam({ B: B2, holdS: 30, headless: true });
  cam2.set({ ...pose, camShot: undefined, camYawDeg: 40, camHoldS: 30 });
  assert.ok(cam2.active); cam2.yieldTo(); assert.equal(cam2.active, false); assert.equal(B2.follow.chase, true);
});
