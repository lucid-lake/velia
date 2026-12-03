// A shore start (Off Tahoe City, Zephyr Cove, Sand Harbor): born on a beam reach along its shore, the scene beside her; when the wind
// runs along the shore, a reach off it. The approved starts keep main's reach rule bit for bit. The opening yields its camera to any
// input at once. The sweeps over every wind in Sail's own wind: birth-along-<start>.test.mjs (fast), v2/tests/slow/birth-along.slow.mjs (every speed).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { steadyWind } from '../../src/sim/boat.js';
import { birthPose, alongHeading, createBirthplaces, BIRTH } from '../sim/birthplace.js';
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
  const KEYS = new Set(['id', 'x', 'z', 'headingDeg', 'speed', 'tack', 'offWindDeg', 'blocked', 'camYawDeg', 'rule', 'camHoldS', 'camShot']);
  for (const [id, rows] of Object.entries(MAIN)) {
    const r = ROWS.find((q) => q.id === id);
    WINDS.forEach((w, i) => {
      const p = birthPose(r, { windDeg: w, depthAt: base.depthAt });
      assert.deepEqual([p.headingDeg, p.tack, p.camYawDeg, p.blocked, p.rule], rows[i], `${id} in ${w}°`);
      for (const k of Object.keys(p)) assert.ok(KEYS.has(k), `${id} in ${w}°: a new field ${k}`);
    });
  }
});

test('a shore start: a beam reach (75 to 110° off the wind) along the shore, else the away reach; the shore on the camera side', () => {
  const seen = {};
  for (const id of SHORE) for (const w of WINDS) {
    const row = ROWS.find((r) => r.id === id), p = birthPose(row, { windDeg: w, depthAt: depthOf[id] }), toLook = bearing(row.x, row.z, row.look[0], row.look[1]);
    seen[id] ??= { along: 0, away: 0 }; seen[id][p.rule]++;
    assert.ok(['along', 'away'].includes(p.rule), `${id} ${w}°: rule ${p.rule}`);
    assert.ok(off(p.headingDeg, w) >= BIRTH.along.minOffDeg - 1e-6 && off(p.headingDeg, w) <= BIRTH.along.maxOffDeg + 1e-6, `${id} ${w}°: ${off(p.headingDeg, w).toFixed(0)}° off`);
    const line = Math.min(off(p.headingDeg, row.along.shoreDeg), off(p.headingDeg, row.along.shoreDeg + 180));
    if (p.rule === 'along') assert.ok(line <= BIRTH.along.alongDeg + 1e-6, `${id} ${w}°: ${line.toFixed(0)}° off the shore's line`);
    // the shore is where the scene is: the camera turns to it, whichever side; never a heading at the shore
    const d = wrap180(toLook - p.headingDeg);
    if (p.rule === 'along') assert.ok(Math.abs(d) >= 45, `${id} ${w}°: the scene ${d.toFixed(0)}° off the bow`);
    if (Math.abs(d) > (row.camOffDeg ?? BIRTH.camOffDeg)) assert.equal(Math.sign(p.camYawDeg), Math.sign(d), `${id} ${w}°: the camera turns to the shore`);
    else assert.equal(p.camYawDeg, 0);
    assert.ok(Math.abs(d) >= 25, `${id} ${w}°: the bow ${d.toFixed(0)}° from the scene`);   // never at the shore
    assert.equal(p.blocked, false);
  }
  for (const id of SHORE) assert.ok(seen[id].along >= 20 && seen[id].away >= 20, `${id}: ${JSON.stringify(seen[id])}`);
});

test('alongHeading: the shore\'s line nearest a beam reach; the wind along the shore gives the away reach; never toward the shore', () => {
  // a shore running north-south (line 0°), the scene to the east (bearing 90)
  const at = (w) => alongHeading(w, 0, 90);
  for (const w of [90, 270]) { const a = at(w); assert.equal(a.rule, 'along'); assert.ok([0, 180].includes(a.headingDeg), `wind ${w}: ${a.headingDeg}°, a beam reach on the shore's line`); }
  assert.deepEqual(at(60), { headingDeg: 345, rule: 'along' }, 'wind from 60°: north is only 60° off; 345° is 75° off, 15° from the line and off the shore');
  assert.equal(at(0).rule, 'away'); assert.equal(at(180).rule, 'away');
  for (const w of [0, 180]) { const h = at(w).headingDeg; assert.ok(Math.cos((h - 90) * Math.PI / 180) <= -0.5, `wind ${w}: ${h}° points away from the east shore`); }
  for (let w = 0; w < 360; w += 5) { const a = at(w); assert.ok(off(a.headingDeg, w) >= 75 - 1e-6 && off(a.headingDeg, w) <= 110 + 1e-6, `wind ${w}`); assert.ok(Math.cos((a.headingDeg - 90) * Math.PI / 180) <= Math.sin(BIRTH.along.towardDeg * Math.PI / 180) + 1e-9, `wind ${w}: toward the shore`); }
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
  assert.equal(r.O.stale(), false, 'a hand: she is the player\'s, never put back');
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -20, wind: { sample: (x, z, t) => steadyWind(4, 200)(x, z, t) }, start: pose });
  const cam = stubCam(), O = createOpening({ B, cam }); O.set(pose);
  assert.equal(O.stale(), true, 'under the home card she sails on unseen: the entry puts her back');
  assert.equal(O.step({ orbit: [0.2, 0] }), null);
  assert.equal(cam.yields, 1, 'a drag yields the camera');
  assert.equal(O.active, true, 'and leaves her sailing');
  const cam2 = stubCam(), O2 = createOpening({ B, cam: cam2, viewK: () => 1 }); O2.set(pose); O2.step({});
  assert.equal(cam2.yields, 1, 'another view yields the camera');
  const cam3 = stubCam(), O3 = createOpening({ B, cam: cam3 }); O3.set(pose); O3.step({ zoom: 1.2 });
  assert.equal(cam3.yields, 1, 'a zoom yields the camera');
  const O4 = createOpening({ B, cam: stubCam() }); O4.set({ ...pose, rule: 'reach' });
  assert.equal(O4.stale(), false, 'a start that is not a shore start is never put back');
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

test('the opening camera yields to input at once: the follow chase on, a framed shot handed over within 0.35 s', () => {
  const row = ROWS.find((r) => r.id === 'sand-harbor'), pose = birthPose(row, { windDeg: 15, depthAt: depthOf['sand-harbor'] });
  assert.ok(pose.camYawDeg && pose.camShot, 'Sand Harbor frames its shot');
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
