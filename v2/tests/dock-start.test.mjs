// The harbour start (docking phase 1: v2/sim/birthplace.js berth rows, v2/sim/seamanship.js berth, v2/sim/boat.js place): Lakeside
// Marina's row starts tied up alongside its north dock on the real pier file (v2/assets/towns/piers.json), no way on, the engine off and the
// sails down. She stays at the slip under wind until the first throttle touch, which casts off ("Lines off.") and she motors out
// astern on the real engine, prop walk and windage; held at the slip before the pier file is in; a reset there (B.place with the
// berth: Start again, a move to the pin, the first card's pick) puts her back in the same slip, tied up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { createSeamanship, piersOf, BERTH, loadCrewModule } from '../sim/seamanship.js';
await loadCrewModule();   // the crew's module (ANCHOR's and MOOR's look round), as a first press loads it on the page
import { steadyWind } from '../../src/sim/boat.js';
import { createTackle } from '../../src/sim/boat/tackle.js';
import { listBirthplaces, birthPose, isBerth } from '../sim/birthplace.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { DOCK_NOTES } from '../ui/seamanship.js';
import { classOf } from '../ui/leanSkipper.js';

const DEG = Math.PI / 180;
const PIERS = piersOf(JSON.parse(readFileSync(new URL('../assets/towns/piers.json', import.meta.url), 'utf8')));
const ROW = listBirthplaces(CURRENT_WATERS).find((r) => r.id === 'harbour');
const POSE = birthPose(ROW, { windDeg: 200 });
const wrap = (d) => ((d % 360) + 540) % 360 - 180;

function harbour({ windMs = 4, windFrom = 200, piers = PIERS } = {}) {
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -7, wind: { sample: (x, z, t) => steadyWind(windMs, windFrom)(x, z, t) }, start: POSE });
  const said = [];
  const sea = createSeamanship({ B, depthAt: () => 7, piers, say: (id) => said.push(id), timeScale: 1 });
  B.sea = sea;
  sea.berth(POSE.berth);
  const run = (secs) => { for (let i = 0; i < Math.round(secs * 60); i++) B.step(1 / 60, { steer: 0, pull: 0 }); return B.state; };
  const off = () => Math.hypot(B.state.x - POSE.x, B.state.z - POSE.z);
  const turn = () => Math.abs(wrap(B.state.heading / DEG - POSE.headingDeg));
  return { B, sea, said, run, off, turn };
}

test('the berth: alongside the north dock, bow into the basin, 0.2 m off the dock on the port side; clear of every pier, within the tie-up\'s 1 m', () => {
  assert.ok(isBerth(POSE) && POSE.rule === 'berth' && POSE.speed === 0, 'a berth pose, no way on');
  const tk = createTackle({ piers: PIERS });
  const s = { x: POSE.x, z: POSE.z, heading: POSE.headingDeg * DEG, u: 0, v: 0, yawRate: 0, sog: 0 };
  const gap = tk.hullGap(s);
  assert.ok(gap > 0.14 && gap < 0.3, `the hull's nearest gap ${gap.toFixed(3)} m: outside the tackle's 0.14 m contact spacing, inside 0.3 m`);
  assert.ok(tk.canTie(s).ok, 'the crew can make her fast there');
  // the pin and the berth are the same spot (the chart's mark is the boat's place, to the metre)
  assert.ok(Math.hypot(ROW.x - POSE.x, ROW.z - POSE.z) < 1);
  // inside the harbour's breakwaters (the basin the skipper's "Slow." reads)
  const B = ROW.berth.basin; let inside = false;
  for (let i = 0, j = B.length - 1; i < B.length; j = i++) if ((B[i][1] > POSE.z) !== (B[j][1] > POSE.z) && POSE.x < ((B[j][0] - B[i][0]) * (POSE.z - B[i][1])) / (B[j][1] - B[i][1]) + B[i][0]) inside = !inside;
  assert.ok(inside, 'the slip lies inside the basin');
});

test('tied up: she stays at the slip under wind from any side until cast off (60 s of 8 m/s: within 0.6 m and 2 deg on her lines), engine off, sails down', () => {
  for (const windFrom of [15, 100, 200, 290]) {
    const h = harbour({ windMs: 8, windFrom });
    for (let k = 0; k < 6; k++) {
      h.run(10);
      assert.equal(h.sea.tackle.mode, 'docked', `${windFrom}: still tied at ${(k + 1) * 10} s`);
      assert.ok(h.off() < 0.6, `${windFrom}: ${h.off().toFixed(3)} m off the berth at ${(k + 1) * 10} s`);
      assert.ok(h.turn() < 2, `${windFrom}: ${h.turn().toFixed(2)} deg off the berth's heading`);
    }
    assert.equal(h.sea.engine.on, false, 'the engine off'); assert.equal(h.B.ctl.furl, 1, 'the sails down');
    assert.ok(h.B.state.sog < 0.05, `no way on (${h.B.state.sog.toFixed(3)} m/s)`);
    assert.equal(h.sea.berthed, true);
    assert.ok(Math.abs(h.sea.tackle.hullGap(h.B.state)) < 1 && h.sea.tackle.hullGap(h.B.state) > -0.005, 'never inside a pier');
  }
});

test('the first throttle touch casts off: "Lines off.", the engine starts, she backs out of the slip with the sails down; prop walk taught once', () => {
  const h = harbour({ windMs: 4, windFrom: 200 });
  h.run(5);
  h.sea.actions.lever(0.03);   // a touch inside N's detent is not a throttle move: still tied
  h.run(1);
  assert.equal(h.sea.tackle.mode, 'docked'); assert.equal(h.sea.berthed, true); assert.equal(h.sea.engine.on, false);
  h.sea.actions.step(-1);      // the first notch astern (the − key, the lever, the ring)
  assert.equal(h.sea.tackle.mode, 'free', 'the lines let go at once'); assert.equal(h.sea.berthed, false);
  assert.equal(h.sea.engine.on, true, 'the engine starts as it always does out of N');
  assert.deepEqual(h.said, ['castOff'], 'the crew\'s word first, alone');
  const s0 = { x: h.B.state.x, z: h.B.state.z }, back = [Math.sin(POSE.headingDeg * DEG), -Math.cos(POSE.headingDeg * DEG)];   // the bow's way
  h.run(25);
  const along = (h.B.state.x - s0.x) * back[0] + (h.B.state.z - s0.z) * back[1];
  assert.ok(along < -9, `astern out of the 8.5 m finger: ${along.toFixed(1)} m along the bow's line`);
  assert.ok(h.B.state.u < -0.3, `sternway (${h.B.state.u.toFixed(2)} m/s)`);
  assert.ok((h.B.state.furl ?? h.B.ctl.furl) > 0.9, 'the sails stay down: she motors out');
  assert.equal(h.said[0], 'castOff'); assert.ok(h.said.indexOf('propWalk') > 0, `then the prop walk, once she has sternway (${h.said.join(', ')})`);
  assert.equal(h.said.filter((id) => id === 'castOff').length, 1);
  assert.equal(h.said.filter((id) => id === 'propWalk').length, 1);
  // she stays free: no tie-up again by itself
  h.sea.actions.neutral(); h.run(10);
  assert.equal(h.sea.tackle.mode, 'free');
});

test('ahead casts off too; U (the lines) casts off; the lines are the player\'s from then on', () => {
  const a = harbour();
  a.run(2); a.sea.actions.lever(0.3);
  assert.equal(a.sea.tackle.mode, 'free'); assert.deepEqual(a.said, ['castOff']);
  const u = harbour();
  u.run(2); assert.equal(u.sea.actions.lines(), 'lines');
  assert.equal(u.sea.tackle.mode, 'free'); assert.equal(u.sea.berthed, false); assert.equal(u.sea.engine.on, false, 'U alone leaves the engine off');
  u.run(5); assert.equal(u.sea.tackle.mode, 'free', 'not tied again by itself');
});

test('held at the slip before the pier file is in, then made fast on it; the cast-off works either way', () => {
  const h = harbour({ windMs: 8, windFrom: 100, piers: [] });
  h.run(20);
  assert.ok(h.off() < 1e-6 && h.turn() < 1e-6, `pinned to the berth (${h.off()} m)`);
  assert.equal(h.sea.tackle.mode, 'free');
  assert.equal(h.sea.setPiers(PIERS), true, 'the piers come in');
  h.run(1);
  assert.equal(h.sea.tackle.mode, 'docked', 'made fast on the first tick with the piers');
  h.run(20); assert.ok(h.off() < 0.6);
  const early = harbour({ piers: [] });
  early.run(1); early.sea.actions.step(-1);
  assert.equal(early.sea.berthed, false); early.run(10);
  assert.ok(early.off() > 0.3, 'free to move before the piers too');
});

test('a reset at the harbour returns to the slip, tied up: B.place with the berth (Start again, the pin\'s move, the first card\'s pick)', () => {
  const h = harbour();
  h.sea.actions.step(-1); h.run(30);
  assert.ok(h.off() > 8, 'she left the slip');
  h.B.place({ x: POSE.x, z: POSE.z, headingDeg: POSE.headingDeg, speed: 0, berth: POSE.berth });
  assert.equal(h.sea.berthed, true); assert.equal(h.sea.tackle.mode, 'docked');
  assert.ok(h.off() < 1e-6 && h.turn() < 1e-6, 'in the same slip');
  assert.equal(h.sea.engine.on, false); assert.equal(h.B.ctl.furl, 1);
  assert.equal(h.B.phys.furlPos, 1, 'the sails already down and bagged at the place, not lowered in front of the player');
  h.run(20);
  assert.equal(h.sea.tackle.mode, 'docked'); assert.ok(h.off() < 0.6);
  // and the first touch casts off again, the line said again
  const n = h.said.filter((id) => id === 'castOff').length;
  h.sea.actions.step(1);
  assert.equal(h.sea.tackle.mode, 'free'); assert.equal(h.said.filter((id) => id === 'castOff').length, n + 1);
  // a place elsewhere (another pin) is a plain start: not tied
  h.B.place({ x: 210, z: 50, headingDeg: 90, speed: 2.75 });
  assert.equal(h.sea.berthed, false); assert.equal(h.sea.tackle.mode, 'free');
});

test('"Slow." inside the breakwaters over 1.5 m/s, once until she slows; never outside the basin', () => {
  const h = harbour({ windMs: 2 });
  h.sea.actions.step(-1);
  for (let k = 0; k < 4; k++) h.sea.actions.step(-1);   // full astern
  let n = 0;
  for (let i = 0; i < 30 * 60 && n === 0; i++) { h.B.step(1 / 60, { steer: 0, pull: 0 }); n = h.said.filter((id) => id === 'slow').length; if (n) assert.ok(h.B.state.sog > BERTH.slowMs); }
  assert.equal(n, 1, 'said once she passed 1.5 m/s inside');
  h.run(5); assert.equal(h.said.filter((id) => id === 'slow').length, 1, 'not again while she keeps it up');
  // the lines' classes: "Slow." at once, the crew's word quiet, the prop walk taught once ever
  assert.equal(classOf('sea.slow'), 'must'); assert.equal(classOf('sea.castOff'), 'crew'); assert.equal(classOf('sea.propWalk'), 'tip');
  assert.deepEqual(Object.keys(DOCK_NOTES).sort(), ['castOff', 'docked', 'pilotHome', 'pilotHomeMiss', 'pilotOut', 'pilotStuck', 'pilotWait', 'propWalk', 'slow']);   // pilotOut: the harbour pilot's one line (v2/sim/sailOut.js)
  // the open lake: no basin, no line
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -40, wind: { sample: (x, z, t) => steadyWind(2, 0)(x, z, t) }, start: { x: 0, z: 0, headingDeg: 90, speed: 3 } });
  const said = [];
  const sea = createSeamanship({ B, depthAt: () => 40, say: (id) => said.push(id), timeScale: 1 });
  B.sea = sea;
  for (let i = 0; i < 600; i++) B.step(1 / 60, { steer: 0, pull: 0 });
  assert.equal(said.includes('slow'), false);
});
