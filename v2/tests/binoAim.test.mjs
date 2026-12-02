// The binoculars' hands (v2/ui/binoAim.js): the zoom's steps and clamps, the aim ray and point, the rangefinder's line, the names
// and their dwell, and the clicks (left: Sail here, or a stop on a route; right: the stop or mark under the aim, else the last one).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fmtBearingRange } from '../../src/ui/binocularsHud.js';
import { ZOOM, fovFor, zoomStep, wheelZoom, pinchZoom, easeZoom, reticleRay, aimAt, pickTarget, dwellStep, DWELL_S, stopUnder, binoClick, RETICLE_NDC_X } from '../ui/binoAim.js';

test('zoom: 2× … 12× in steps, clamped at both ends; 7× keeps the glasses\' 6.5° field; eased toward the step', () => {
  assert.equal(fovFor(7), 6.5);
  assert.ok(Math.abs(fovFor(12) - 6.5 * 7 / 12) < 1e-9 && fovFor(2) > fovFor(12));
  assert.equal(zoomStep(7, 1), 8); assert.equal(zoomStep(8, 1), 10); assert.equal(zoomStep(12, 1), 12, 'clamped in');
  assert.equal(zoomStep(3, -1), 2); assert.equal(zoomStep(2, -1), 2, 'clamped out'); assert.equal(zoomStep(7.4, -1), 7);
  const s = { target: 7, acc: 0 };
  assert.equal(wheelZoom(s, -100), 8, 'a mouse notch up zooms in');
  assert.equal(wheelZoom(s, -20), 8, 'a trackpad\'s small delta waits');
  assert.equal(wheelZoom(s, -40), 10, '…then steps');
  for (let i = 0; i < 20; i++) wheelZoom(s, -100);
  assert.equal(s.target, 12); assert.equal(s.acc, 0, 'no store past the end');
  assert.equal(wheelZoom(s, 3, 1), 10, 'lines (deltaMode 1): down zooms out');
  for (let i = 0; i < 20; i++) wheelZoom(s, 100);
  assert.equal(s.target, 2);
  assert.equal(pinchZoom(7, 100, 200), 12, 'a pinch spread clamps at 12×'); assert.equal(pinchZoom(7, 100, 50), 3.5); assert.equal(pinchZoom(4, 100, 10), 2);
  let m = 7; for (let i = 0; i < 6; i++) m = easeZoom(m, 12, 1 / 60);
  assert.ok(m > 7 && m < 12, `eased, not a jump (${m.toFixed(2)})`);
  for (let i = 0; i < 120; i++) m = easeZoom(m, 12, 1 / 60);
  assert.equal(m, 12, 'settles on the step');
});

// a camera at the origin looking north (−z), level: matrixWorld columns right (+x), up (+y), back (+z)
const camLooking = (yaw = 0, pitch = 0) => {
  const f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch)], r = [Math.cos(yaw), 0, Math.sin(yaw)];
  const e = new Float64Array(16); e[0] = r[0]; e[1] = r[1]; e[2] = r[2]; e[8] = -f[0]; e[9] = -f[1]; e[10] = -f[2]; return e;
};

test('aim: the ray through the left eyepiece\'s cross; the point on the water; land flagged; the plate reads bearing and range', () => {
  const d0 = reticleRay(camLooking(), 6.5, 0);
  assert.ok(Math.abs(d0.x) < 1e-12 && Math.abs(d0.z + 1) < 1e-12, 'no offset: straight ahead');
  const d = reticleRay(camLooking(), 6.5);
  assert.ok(RETICLE_NDC_X < 0 && d.x < 0, 'the cross sits left of the centre: the ray leans west of north');
  const off = Math.atan2(-d.x, -d.z) * 180 / Math.PI;
  assert.ok(off > 0.8 && off < 1.3, `about 1° left at 7× (${off.toFixed(2)}°)`);
  // 3 m up, looking down 0.5°: the water about 344 m north
  const o = { x: 0, y: 3, z: 0 }, dir = reticleRay(camLooking(0, -0.5 * Math.PI / 180), 6.5, 0);
  const water = aimAt(o, dir, () => -20);
  assert.ok(Math.abs(water.dist - 3 / Math.sin(0.5 * Math.PI / 180)) < 2, `the water at ${water.dist.toFixed(1)} m`);
  assert.ok(Math.round(water.bearing) % 360 === 0 && !water.land, 'north, on water');
  const shore = aimAt(o, dir, (x, z) => (z < -200 ? 5 : -20));
  assert.ok(shore.land && shore.dist > 199 && shore.dist < 215, `a bank at 200 m is land (${shore.dist.toFixed(1)} m)`);
  assert.equal(aimAt(o, reticleRay(camLooking(0, 0.2), 6.5, 0), () => -20), null, 'the sky: nothing');
  assert.equal(fmtBearingRange(229.3, 1574.6), '229°T · 1,575 m', 'the RNG plate: the bearing and the range of the same point');
  assert.equal(fmtBearingRange(359.7, 463), '000°T · 463 m');
  assert.equal(fmtBearingRange(null, null), '– – –°T · – – – m');
});

test('names: the nearest named thing inside the reticle\'s ring; a 0.4 s dwell names it; moving off clears it', () => {
  const o = { x: 0, y: 3, z: 0 }, d = { x: 0, y: 0, z: -1 };
  const T = [{ id: 'a', name: 'Fannette Island', x: 30, z: -1000, r: 120 }, { id: 'k', name: 'A kayaker', x: 200, z: -1000, r: 4 }, { id: 'far', name: 'Far', x: 0, z: -9000, r: 100 }];
  assert.equal(pickTarget(T, o, d, 6.5)?.id, 'a');
  assert.equal(pickTarget(T, o, { x: 0.196, y: 0, z: -0.9806 }, 6.5)?.id, 'k', 'aimed at the kayaker');
  assert.equal(pickTarget(T, o, { x: 0.447, y: 0, z: -0.894 }, 6.5), null, 'nothing near');
  assert.equal(pickTarget([T[2]], o, d, 6.5), null, 'past 6 km: no name');
  const s = { id: null, t: 0, named: null };
  let n = null; for (let i = 0; i < 3; i++) n = dwellStep(s, T[0], DWELL_S / 4);
  assert.equal(n, null, 'not yet');
  assert.equal(dwellStep(s, T[0], DWELL_S / 4 + 1e-6)?.name, 'Fannette Island', 'named after the dwell');
  assert.equal(dwellStep(s, T[1], 0.1), null, 'a new target restarts the clock');
  assert.equal(dwellStep(s, null, 0.1), null);
});

const fakeCt = (log, refuse = null) => ({
  sailHere: (p) => (log.push(['sailHere', p]), refuse ? { ok: false, text: refuse } : { ok: true }),
  addStop: async (p) => (log.push(['addStop', p]), refuse ? { ok: false, text: refuse } : { ok: true }),
  removeStop: (i) => (log.push(['removeStop', i]), { ok: true }),
  clearTarget: () => (log.push(['clearTarget']), { ok: true }),
});

test('left click: Sail here with the aimed point; a stop when a route exists; a named place by its name; land refused', async () => {
  const aim = { x: 120, z: -900, dist: 905, bearing: 7.6, land: false };
  let log = [];
  assert.equal((await binoClick({ button: 0, aim, ct: fakeCt(log) })).op, 'sailHere');
  assert.deepEqual(log, [['sailHere', { x: 120, z: -900 }]]);
  log = [];
  await binoClick({ button: 0, aim, route: [{ x: 0, z: -2000 }], ct: fakeCt(log) });
  assert.deepEqual(log, [['addStop', { x: 120, z: -900 }]], 'a route: the click adds a stop');
  log = [];
  await binoClick({ button: 0, aim, target: { id: 'p', name: 'Vikingsholm', x: -549, z: 217, go: { x: -500, z: 150 } }, ct: fakeCt(log) });
  assert.deepEqual(log, [['sailHere', { x: -500, z: 150, name: 'Vikingsholm' }]], 'a named place: its water spot, by name');
  log = [];
  await binoClick({ button: 0, aim, target: { id: 'k', name: 'A kayaker', x: 130, z: -910 }, ct: fakeCt(log) });
  assert.deepEqual(log, [['sailHere', { x: 120, z: -900, name: 'A kayaker' }]], 'a boat on the water: the aim, by name');
  log = [];
  const r = await binoClick({ button: 0, aim: { ...aim, land: true }, ct: fakeCt(log, 'That is dry land. Pick open water.') });
  assert.equal(r.ok, false); assert.equal(r.text, 'That is dry land. Pick open water.', 'chartTarget\'s own refusal comes back to be said');
  assert.equal((await binoClick({ button: 0, aim: null, ct: fakeCt([]) })).ok, false, 'the sky: nothing asked');
});

test('right click: the stop under the aim, else the mark under it, else the last stop, else the mark', async () => {
  const route = [{ x: 0, z: -500 }, [400, -800], { x: 900, z: -1200 }];
  let log = [];
  await binoClick({ button: 2, aim: { x: 410, z: -790, dist: 900 }, route, ct: fakeCt(log) });
  assert.deepEqual(log, [['removeStop', 1]], 'the stop under the aim (an [x, z] stop too)');
  assert.equal(stopUnder(route, { x: 0, z: -560, dist: 600 }), -1, '60 m off at 600 m: not under');
  assert.equal(stopUnder(route, { x: 0, z: -560, dist: 1400 }), 0, 'the ring grows with the range (5 %)');
  log = [];
  await binoClick({ button: 2, aim: { x: -2000, z: 0, dist: 2000 }, route, ct: fakeCt(log) });
  assert.deepEqual(log, [['removeStop', 2]], 'nothing under: the last stop');
  log = [];
  await binoClick({ button: 2, aim: { x: 105, z: -300, dist: 300 }, mark: { x: 100, z: -300 }, ct: fakeCt(log) });
  assert.deepEqual(log, [['clearTarget']], 'the lone mark under the aim');
  log = [];
  await binoClick({ button: 2, aim: null, mark: { x: 100, z: -300 }, ct: fakeCt(log) });
  assert.deepEqual(log, [['clearTarget']], 'nothing under (the sky): the mark');
  assert.equal((await binoClick({ button: 2, aim: null, ct: fakeCt([]) })).ok, false, 'nothing to remove');
});
