// The camera during the marina exit belongs to the player: the scripted views (the opening overview, v2/ui/marinaIntro.js; the marina
// crane, v2/sim/camTilt.js) are the default, but a drag or a zoom takes the camera at once, the scripts do not take it back, and the
// harbour pilot goes on motoring her out (camera input is not a hand on the helm).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { createSeamanship, piersOf } from '../sim/seamanship.js';
import { steadyWind } from '../../src/sim/boat.js';
import { listBirthplaces, birthPose } from '../sim/birthplace.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { createSailOut } from '../sim/sailOut.js';
import { createMarinaIntro, MARINA_INTRO as I } from '../ui/marinaIntro.js';

const PIERS = piersOf(JSON.parse(readFileSync(new URL('../assets/towns/piers.json', import.meta.url), 'utf8')));
const ROW = listBirthplaces(CURRENT_WATERS).find((r) => r.id === 'harbour');
const DT = 1 / 60;

// the slip at Lakeside Marina, the pilot and the camera stepped together as the page does (the camera reads the hands' look each frame)
function exit({ drag = null } = {}) {
  const pose = birthPose(ROW, { windDeg: 200 });
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -7, wind: { sample: (x, z, t) => steadyWind(4, 200)(x, z, t) }, start: pose });
  B.viewOf = () => 'follow';
  const sea = createSeamanship({ B, depthAt: () => 7, piers: PIERS, say: () => {}, timeScale: 1 });
  B.sea = sea; sea.berth(pose.berth);
  const P = createSailOut({ B, sea, windDeg: () => 200, depthAt: () => 7, say: () => {} });
  const log = []; let t = 0;
  const frame = (look = null) => {
    P.tick(DT, { ready: true }); B.step(DT, { steer: 0, pull: 0 });
    B.input({ orbit: look?.orbit ?? null, zoom: look?.zoom ?? 0 });   // a camera hand: never the helm, a sheet or the lever
    const c = B.camera(DT); t += DT;
    const s = B.state, d = [c.pos[0] - s.x, c.pos[1], c.pos[2] - s.z], flat = Math.hypot(d[0], d[2]);
    log.push({ t, az: Math.atan2(d[0], -d[2]), flat, dist: Math.hypot(flat, d[1]), pos: c.pos, state: P.state, free: B.marinaFree, k: B.marinaK });
  };
  return { B, P, sea, frame, log, get t() { return t; } };
}
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

test('a drag during the exit takes the camera, the marina view does not take it back, the pilot keeps running', () => {
  const free = exit(), base = exit();
  // her back-out under way (the pilot past the cast-off), the view settled
  for (const h of [free, base]) for (let i = 0; i < 12 * 60; i++) h.frame();
  assert.ok(free.P.running && free.P.state !== 'armed', `the pilot is running (${free.P.state})`);
  assert.ok(free.B.marinaK > 0.9 && !free.B.marinaFree, 'the marina view has the camera');
  const az0 = free.log.at(-1).az, handsBefore = free.B.handCount ?? 0;
  for (let i = 0; i < 20; i++) { free.frame({ orbit: [0.04, 0] }); base.frame(); }   // 20 frames of drag: 0.8 rad of bearing
  assert.ok(free.B.marinaFree, 'a drag latches the camera to the player');
  const turned = Math.abs(wrap(free.log.at(-1).az - az0)), baseTurn = Math.abs(wrap(base.log.at(-1).az - az0));
  assert.ok(turned > baseTurn + 0.4, `the eye follows the hand (${turned.toFixed(2)} rad against ${baseTurn.toFixed(2)} undragged)`);
  const afterDrag = free.log.at(-1);
  // let go for 6 s: no snap, no jump back to the crane's bearing
  let maxStep = 0;
  for (let i = 0; i < 6 * 60; i++) { const p = free.log.at(-1).pos; free.frame(); base.frame(); const q = free.log.at(-1).pos; maxStep = Math.max(maxStep, Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2])); }
  assert.ok(maxStep < 0.6, `the view moves smoothly after the hand lets go (largest step ${maxStep.toFixed(2)} m a frame)`);
  assert.ok(free.log.at(-1).k === 0 && free.B.marinaFree || !free.P.running, 'the marina view stays off while she is still in the basin');
  const here = free.log.at(-1), there = base.log.at(-1);
  assert.ok(Math.hypot(here.pos[0] - there.pos[0], here.pos[2] - there.pos[2]) > 3, 'the player\'s view is not the crane\'s');
  assert.ok(Math.abs(wrap(here.az - afterDrag.az)) < 1.2, `after letting go the view eases like the follow chase (0.15 rad/s at most): ${Math.abs(wrap(here.az - afterDrag.az)).toFixed(2)} rad in 6 s`);
  // the pilot is untouched: still running, no hand on the helm counted, the hoist not cancelled
  assert.ok(free.P.running && free.P.state !== 'taken' && free.P.state !== 'off', `the pilot still has her (${free.P.state})`);
  assert.equal(free.B.handCount ?? 0, handsBefore, 'no hand on the helm');
  assert.equal(free.P.state, base.P.state, 'the same stage as the run with no camera input');
});

test('a zoom during the exit takes the camera as well', () => {
  const h = exit();
  for (let i = 0; i < 12 * 60; i++) h.frame();
  const d0 = h.log.at(-1).dist;
  for (let i = 0; i < 40; i++) h.frame({ zoom: 1.02 });   // the wheel, out
  assert.ok(h.B.marinaFree, 'a zoom latches the camera to the player');
  for (let i = 0; i < 60; i++) h.frame();
  const d1 = h.log.at(-1).dist;
  assert.ok(d1 > d0 + 3, `the eye is further out (${d0.toFixed(1)} to ${d1.toFixed(1)} m)`);
  assert.ok(h.P.running, 'the pilot goes on');
});

test('with no camera input the marina view keeps the camera (the scripted default)', () => {
  const h = exit();
  for (let i = 0; i < 15 * 60; i++) h.frame();
  assert.ok(!h.B.marinaFree && h.B.marinaK > 0.9, 'the crane has it');
});

test('a drag or a zoom during the overview ends it: its last pose eases into the live view, the pilot is released', () => {
  const m = createMarinaIntro({ enabled: true, win: { addEventListener() {} } });
  const live = { pos: [12897, 12, -540], target: [12897, 1, -552], fov: 40, near: 0.2 };
  m.arm(); assert.equal(m.cancel(), false, 'nothing to cancel before it plays');
  m.start();
  for (let i = 0; i < 4 * 60; i++) { m.camera(live); m.step(DT); }
  assert.ok(m.holding === false && m.playing, 'past the pilot\'s mark');
  const before = m.camera(live);
  assert.equal(m.cancel(), true); assert.ok(!m.playing && m.active && !m.holding && m.state.phase === 'hand');
  const first = m.camera(live);
  assert.ok(Math.hypot(...first.pos.map((v, i) => v - before.pos[i])) < 1e-6, 'no jump on the frame after the hand');
  let prev = first, maxStep = 0, n = 0;
  while (m.active && n++ < 600) { m.step(DT); const c = m.camera(live); maxStep = Math.max(maxStep, Math.hypot(...c.pos.map((v, i) => v - prev.pos[i]))); prev = c; }
  assert.ok(!m.active && m.state.endedBy === 'camera' && n * DT < I.handS + 0.1, `done in ${(n * DT).toFixed(2)} s`);
  assert.deepEqual(m.camera(live), live, 'then the live view, untouched');
  const span = Math.hypot(...before.pos.map((v, i) => v - live.pos[i]));
  assert.ok(maxStep < 1.6 * span / (I.handS * 60), `eased: a smoothstep's peak, not a cut (largest step ${maxStep.toFixed(2)} m of ${span.toFixed(0)} m)`);
});
