// A start's approach (the shore starts: Off Tahoe City, Zephyr Cove, Sand Harbor): she is born heading in toward the row's scene on
// a sailing angle, keeps that heading until the shallow-water assist (or, with it off, the approach's own guard) bears her away in
// keel-safe water, and the opening yields at once to any input. Behaviour: the real boat sim on each start's own level, no browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { steadyWind } from '../../src/sim/boat.js';
import { attachGrounding } from '../../src/sail/grounding.js';
import { CURRENT_WATERS as W } from '../../src/sim/waters/current.js';
import { listBirthplaces, birthPose, BIRTH } from '../sim/birthplace.js';
import { createBirthApproach } from '../sim/birthApproach.js';
import { createBirthCam } from '../sim/birthCam.js';
import { levelOfBirth } from '../terrain/region.js';
import { regionDepth, bakedDepth } from '../../tools/birthplace-check.mjs';
import { readFileSync } from 'node:fs';
import { BOULDERS } from '../render/places/sandHarborBoulders.js';

const DEG = Math.PI / 180;
const ROWS = listBirthplaces(W, { all: true });
const SHORE = ['tahoe-city', 'zephyr-cove', 'sand-harbor'];
const base = bakedDepth();
const depthOf = {};
for (const id of SHORE) depthOf[id] = (await regionDepth(levelOfBirth(W, id), base)).depthAt;
const bearing = (x0, z0, x1, z1) => ((Math.atan2(x1 - x0, -(z1 - z0)) * 180) / Math.PI + 360) % 360;
const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const WINDS = [15, 200];
// the moored boats and the mooring balls (v2/assets/towns/moored.json, v2/sim/moorings.json): her track keeps clear of them
const MOORED = JSON.parse(readFileSync(new URL('../assets/towns/moored.json', import.meta.url), 'utf8')).boats.map((b) => [b[0], b[1]]);
const BALLS = Object.values(JSON.parse(readFileSync(new URL('../sim/moorings.json', import.meta.url), 'utf8'))).filter((v) => v && typeof v === 'object').flatMap((w) => Object.values(w)).flat().filter((b) => Array.isArray(b?.at)).map((b) => b.at);
const MARKS = [...MOORED, ...BALLS];
// Sand Harbor's boulders whose tops reach the keel's depth (y + r over −2.6 m): her hull keeps off them
const ROCKS = BOULDERS.filter((b) => b[1] + b[3] > -BIRTH.keelM).map((b) => [b[0], b[2], b[3]]);
const nearestRock = (x, z) => { let m = Infinity; for (const [bx, bz, r] of ROCKS) { const d = Math.hypot(bx - x, bz - z) - r; if (d < m) m = d; } return m; };
const nearestMark = (x, z) => { let m = Infinity; for (const [bx, bz] of MARKS) { const d = Math.hypot(bx - x, bz - z); if (d < m) m = d; } return m; };   // the day's: from the north at night and in the morning, from the south-south-west in the afternoon

// her bow's keel-safe water ahead (m, to 300): the start rule's own reading
const roomAhead = (depthAt, x, z, deg) => { const h = deg * DEG; for (let d = 5; d <= 300; d += 5) if (!(depthAt(x + Math.sin(h) * d, z - Math.cos(h) * d) >= BIRTH.keelM)) return d; return 300; };

function sail(id, windFrom, { assist = true, secs = 240, steerAt = null, afterS = 30 } = {}) {
  const row = ROWS.find((r) => r.id === id), depthAt = depthOf[id];
  const pose = birthPose(row, { windDeg: windFrom, depthAt });
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: (x, z) => -depthAt(x, z), wind: { sample: (x, z, t) => steadyWind(4, windFrom)(x, z, t) }, start: pose });
  if (assist) { const g = attachGrounding({ flags: {} }, { phys: B.phys, ground: B.ground, groundTerrain: B.groundTerrain }, {}); B.assists.shoal = (dt, o) => g.update(dt, o); }
  const A = createBirthApproach({ B, depthAt, marks: MARKS }); A.set(pose);
  let minDepth = Infinity, minMark = Infinity, minRock = Infinity, endAt = null, endWhy = null, endDist = null, aground = false, n0 = B.handCount;
  for (let i = 0; i < secs * 60; i++) {
    const steer = steerAt != null && i / 60 >= steerAt && i / 60 < steerAt + 2 ? 1 : 0;
    const why = A.step({ hand: B.handCount !== n0, shoal: B.shoalEngaged }); n0 = B.handCount;
    if (why && endAt == null) { endAt = i / 60; endWhy = why; endDist = Math.hypot(B.state.x - pose.x, B.state.z - pose.z); }
    B.step(1 / 60, { steer, pull: 0 });
    if (endAt != null && i / 60 > endAt + afterS) break;   // the opening and the turn after it; later she is the player's
    minDepth = Math.min(minDepth, depthAt(B.state.x, B.state.z));
    if (i % 15 === 0) { minMark = Math.min(minMark, nearestMark(B.state.x, B.state.z)); minRock = Math.min(minRock, nearestRock(B.state.x, B.state.z)); }
    if (B.ground?.state?.mode && B.ground.state.mode !== 'afloat') aground = true;
  }
  return { row, pose, B, minDepth, minMark, minRock, endAt, endWhy, endDist, aground };
}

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

test('she keeps heading in, then the shallow-water assist bears her away in keel-safe water: never aground (simulated, both winds)', () => {
  for (const id of SHORE) for (const w of WINDS) {
    const r = sail(id, w);
    assert.equal(r.aground, false, `${id} ${w}°: aground`);
    assert.ok(r.minDepth >= BIRTH.keelM, `${id} ${w}°: least depth ${r.minDepth.toFixed(1)} m`);
    assert.ok(r.endWhy === 'assist' || r.endWhy === 'guard', `${id} ${w}°: ended by ${r.endWhy}`);
    assert.ok(r.endAt >= 2, `${id} ${w}°: held the approach ${r.endAt?.toFixed(1)} s before the bear-away`);
    console.log(`# ${id} wind ${w}°: heading ${r.pose.headingDeg.toFixed(0)}°, borne away (${r.endWhy}) after ${r.endAt.toFixed(1)} s and ${r.endDist.toFixed(0)} m, least depth ${r.minDepth.toFixed(1)} m, nearest moored boat or ball ${r.minMark.toFixed(0)} m, nearest boulder ${r.minRock.toFixed(0)} m`);
    assert.ok(r.minRock >= 20, `${id} ${w}°: ${r.minRock.toFixed(0)} m off a boulder`);
    assert.ok(r.minMark >= 15, `${id} ${w}°: ${r.minMark.toFixed(0)} m off a moored boat or ball`);
  }
});

test('with the assist off, the approach\'s own guard bears her away before the shore (simulated)', () => {
  for (const id of SHORE) for (const w of WINDS) {
    const r = sail(id, w, { assist: false });
    assert.equal(r.endWhy, 'guard', `${id} ${w}°: ended by ${r.endWhy}`);
    assert.equal(r.aground, false, `${id} ${w}°: aground`);
    assert.ok(r.minDepth >= BIRTH.keelM, `${id} ${w}°: least depth ${r.minDepth.toFixed(1)} m`);
    console.log(`# ${id} wind ${w}° (assist off): the guard turned her after ${r.endAt.toFixed(1)} s and ${r.endDist.toFixed(0)} m, least depth ${r.minDepth.toFixed(1)} m`);
  }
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
