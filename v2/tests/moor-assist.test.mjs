// The assisted moor (v2/sim/moorAssist.js) on v2's boat in node, driven as the page does through MOOR's press (sea.actions.lines: the
// crew's look round, v2/sim/seaCrew.js): by a free ball or a pier the crew brings her in on the engine and the helm, from a crawl or from
// sailing speed (rounded up and her way backed off first), then the tackle's own moor() or tieUp() makes her fast; again lets go. It
// refuses in a race, under another hand and while held, with the skipper's reason; it never grounds or passes another hull; a hand on
// the helm or the lever stops it; the moored fleet's empty balls (Zephyr Cove's) are laid in the world's registry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBoatSim, waterFor, KN } from '../sim/boat.js';
import { createSeamanship, loadCrewModule } from '../sim/seamanship.js';
import { MOOR_ASSIST } from '../sim/moorAssist.js';
import { MOOR_V2, DOCK_V2, layBalls, worldHulls } from '../sim/moorings.js';
import { rowsOf } from '../sim/mooredFleet.js';
import { seaKey, MOOR_NOTES } from '../ui/seamanship.js';
import { LEAN_CLASS } from '../ui/leanSkipper.js';
import { keeps } from '../../src/ui/phoneQuiet.js';
import { steadyWind } from '../../src/sim/boat.js';
await loadCrewModule();   // the crew's module, as a first press loads it on the page

// a boat on flat water at the origin; balls, piers, hulls ({ x, z, r }) and a depth function
function rig({ x = 0, z = 0, heading = 0, speed = 0.5, kn = 8, from = 0, balls = [], piers = [], others = [], depthAt = () => 8, race = false } = {}) {
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: (x, z) => -depthAt(x, z), wind: { sample: (x, z, t) => steadyWind(kn * KN, from)(x, z, t) }, start: { x, z, headingDeg: heading, speed } });
  const said = [], R = { race };
  const sea = createSeamanship({ B, depthAt, timeScale: 1, balls: layBalls(balls), piers, M: MOOR_V2, D: DOCK_V2, say: (id) => said.push(id),
    world: { hulls: (x, z, r) => others.filter((o) => Math.hypot(o.x - x, o.z - z) < r + o.r), race: () => R.race } });
  B.sea = sea;
  const track = { minDepth: Infinity, minOther: Infinity };
  const A = () => sea.moorAssist;
  const run = (secs, inp = { steer: 0, pull: 0 }, untilDone = true) => {
    for (let i = 0; i < Math.round(secs * 60); i++) {
      B.step(1 / 60, inp);
      const s = B.phys.state;
      if (A()?.running) {
        track.minDepth = Math.min(track.minDepth, depthAt(s.x, s.z));
        for (const o of others) track.minOther = Math.min(track.minOther, Math.hypot(o.x - s.x, o.z - s.z) - o.r);
      }
      if (untilDone && A() && !A().running && A().state !== 'idle') return true;
    }
    return false;
  };
  B.step(1 / 60, { steer: 0, pull: 0 });
  return { B, sea, A, said, run, track, R };
}

test('M is the moor key: by a free ball the crew brings her up to it and picks it up; M again lets go', () => {
  assert.deepEqual(seaKey({ code: 'KeyM' }), { moor: true });
  for (const heading of [0, 90, 180]) {
    const { sea, A, said, run } = rig({ heading, balls: [{ x: 0, z: -20 }] });
    assert.equal(sea.actions.lines(), 'assist');
    assert.ok(said.includes('moorGo'), 'the crew says what it does');
    run(MOOR_ASSIST.timeoutS);
    assert.equal(sea.tackle.mode, 'moored', `${heading}°: on the ball (${A().state} ${A().why})`);
    assert.equal(A().state, 'done');
    assert.equal(sea.actions.lines(), 'mooring', 'again: let go');
    assert.equal(sea.tackle.mode, 'free');
  }
});

test('from sailing speed: the sails come down, she rounds up and backs her way off, then comes in and picks it up (no speed gate)', () => {
  for (const [heading, dist] of [[0, 45], [90, 40], [30, 55]]) {
    const { B, sea, A, said, run } = rig({ heading, speed: 3, kn: 12, balls: [{ x: 0, z: -dist }] });
    assert.ok(B.phys.state.sog > 2.5, `she sails at ${(B.phys.state.sog / KN).toFixed(1)} kn`);
    assert.equal(sea.actions.lines(), 'assist');
    assert.equal(A().state, 'slow', 'her way off first');
    assert.ok(said.includes('moorGo'));
    run(MOOR_ASSIST.timeoutS + MOOR_ASSIST.slowS);
    assert.equal(sea.tackle.mode, 'moored', `${heading}°, ${dist} m: on the ball (${A().state} ${A().why})`);
  }
});

test('it refuses in a race, under another hand and while held, with the skipper\'s reason; every line has words, a lean class and a phone\'s place', () => {
  {
    const { sea, said } = rig({ balls: [{ x: 0, z: -20 }], race: true });
    assert.equal(sea.actions.lines(), 'race'); assert.ok(said.includes('moorRace'));
  }
  {
    const { sea, said } = rig({ balls: [{ x: 0, z: -90 }], depthAt: () => 8 });
    assert.equal(sea.actions.anchor(), 'drop');   // the anchor down (the ball outside her swing)
    assert.equal(sea.actions.lines(), 'held'); assert.ok(said.includes('moorHeld'));
  }
  for (const id of Object.keys(MOOR_NOTES)) {
    assert.ok(MOOR_NOTES[id]?.text, id);
    assert.ok(LEAN_CLASS[`sea.${id}`], `${id}: a lean class`);
    assert.ok(keeps(`sea.${id}`, true), `${id}: a phone keeps it`);
  }
});

test('the creep never grounds or passes another hull: a boat beside the way is kept clear, one on it and shallows refuse', () => {
  {
    const others = [{ x: 8, z: -10, r: 3.5 }, { x: -9, z: -22, r: 3.5 }];
    const { sea, A, run, track } = rig({ balls: [{ x: 0, z: -22 }], others });
    assert.equal(sea.actions.lines(), 'assist');
    run(MOOR_ASSIST.timeoutS);
    assert.equal(sea.tackle.mode, 'moored', `${A().state} ${A().why}`);
    assert.ok(track.minOther > 1.5, `her centre stays ${track.minOther.toFixed(1)} m outside the other hulls`);
  }
  {
    const { sea, said } = rig({ balls: [{ x: 0, z: -22 }], others: [{ x: 0, z: -11, r: 3.5 }] });
    assert.notEqual(sea.actions.lines(), 'assist', 'a boat on the way: the ball is out of sight behind it, or no way in'); assert.ok(said.some((id) => id === 'moorBlocked' || id === 'moorNone'), said.join());
  }
  {
    const depthAt = (x, z) => (z < -8 && z > -14 ? 1.2 : 8);   // a bar across the way, 1.2 m: under her 1.6 m keel
    const { sea } = rig({ balls: [{ x: 0, z: -22 }], depthAt });
    assert.equal(sea.actions.lines(), 'blocked', 'the shallows on the way');
  }
  {
    // the bottom comes up after the start (a shoal the plan could not see): she stops short of it, never on it
    let shoal = false;
    const depthAt = (x, z) => (shoal && z < -6 && z > -12 ? 1.0 : 8);
    const { sea, A, run, track } = rig({ balls: [{ x: 0, z: -22 }], depthAt });
    assert.equal(sea.actions.lines(), 'assist'); shoal = true;
    run(MOOR_ASSIST.timeoutS);
    assert.equal(A().state, 'gave'); assert.ok(track.minDepth >= 8 - 1e-9, `she never crossed the shoal (min ${track.minDepth} m)`);
  }
});

test('a hand on the helm or the lever stops it at once; MOOR again stops it too; so does a race', () => {
  {
    const { sea, A, run } = rig({ balls: [{ x: 0, z: -20 }] });
    sea.actions.lines(); run(3);
    assert.ok(A().running);
    run(0.1, { steer: 1, pull: 0 });
    assert.equal(A().state, 'taken'); assert.equal(A().why, 'hand');
  }
  {
    const { sea, A, run } = rig({ balls: [{ x: 0, z: -20 }] });
    sea.actions.lines(); run(3);
    sea.actions.lever(-0.5); run(0.1);
    assert.equal(A().state, 'taken');
  }
  {
    const { sea, A, run } = rig({ balls: [{ x: 0, z: -20 }] });
    sea.actions.lines(); run(3);
    assert.equal(sea.actions.lines(), 'cancel'); assert.equal(A().state, 'taken');
  }
  {
    const { sea, A, run, R } = rig({ balls: [{ x: 0, z: -20 }] });
    sea.actions.lines(); run(3); R.race = true; run(0.1);
    assert.equal(A().state, 'taken', 'a race stops it');
  }
});

test('alongside a pier: she joins the face\'s line and stops on it; the crew\'s lines make her fast', () => {
  const piers = [{ a: [0, -20], b: [60, -20], half: 1, kind: 'pier' }];
  for (const [x, z, heading] of [[10, -5, 90], [30, -40, 270], [-8, -10, 90]]) {
    const { B, sea, A, run, said } = rig({ x, z, heading, piers, speed: 0.4 });
    assert.equal(sea.actions.lines(), 'assist', `(${x}, ${z}): alongside offered`);
    assert.equal(A().kind, 'pier'); assert.ok(said.includes('moorPier'));
    run(MOOR_ASSIST.timeoutS);
    assert.equal(sea.tackle.mode, 'docked', `(${x}, ${z}) ${heading}°: made fast (${A().state} ${A().why})`);
    run(30, undefined, false);
    const s = B.phys.state, along = Math.abs(Math.sin(s.heading));
    assert.ok(along > 0.99, `she lies along the pier (${(s.heading * 180 / Math.PI).toFixed(1)}°)`);
    assert.ok(sea.tackle.hullGap(s) > 0 && sea.tackle.hullGap(s) < 0.6, `alongside on her fenders (${sea.tackle.hullGap(s).toFixed(2)} m)`);
  }
});

test('the moored fleet\'s empty balls are laid in the world\'s registry: Zephyr Cove\'s buoy field is found there; its hulls are the crew\'s obstacles', () => {
  const rows = rowsOf(JSON.parse(readFileSync(new URL('../assets/towns/moored.json', import.meta.url), 'utf8')));
  const reg = layBalls([], rows);
  assert.equal(reg.size, rows.filter((r) => r.kind === 'ball').length);
  const zephyr = reg.near(12800, -6300, 1800, []);
  assert.ok(zephyr.length >= 20, `Zephyr Cove's empty balls (${zephyr.length})`);
  // the hulls round a point: the fleet's boats (never its balls) and the boats at anchor
  const h = worldHulls({ fleet: { near: () => [{ x: 1, z: 1, r: 3, kind: 'sloop' }, { x: 2, z: 0, r: 0.3, kind: 'ball' }] }, anchored: () => [{ at: [0, 5] }, { at: [99, 0] }] })(0, 0, 10);
  assert.deepEqual(h.map((q) => q.r), [3, 5]);
});
