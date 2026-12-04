// The assisted moor (v2/sim/moorAssist.js) on v2's boat in node: M (seaKey) and MOOR (sea.actions.lines) by a free ball or a pier
// have the crew bring her in on the engine and the helm, then the tackle's own moor() or tieUp() makes her fast; again lets go. It
// refuses far, fast and in a race with the skipper's reason; it never grounds or passes another hull; a hand on the helm or the lever
// stops it; the MOOR lamp (ui/controlHints.js) follows its offer; the moored fleet's empty balls (Zephyr Cove's) are the tackle's too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createBoatSim, waterFor, KN } from '../sim/boat.js';
import { createSeamanship } from '../sim/seamanship.js';
import { createMoorAssist, moorObstacles, MOOR_ASSIST, MOOR_WHY_NOTE } from '../sim/moorAssist.js';
import { MOOR_V2, DOCK_V2, fleetBalls } from '../sim/moorings.js';
import { rowsOf } from '../sim/mooredFleet.js';
import { seaKey, MOOR_NOTES } from '../ui/seamanship.js';
import { hintWants } from '../ui/controlHints.js';
import { LEAN_CLASS } from '../ui/leanSkipper.js';
import { keeps } from '../../src/ui/phoneQuiet.js';
import { steadyWind } from '../../src/sim/boat.js';

// a boat on flat water at the origin; balls, piers, obstacles ({ x, z, r }) and a depth function
function rig({ x = 0, z = 0, heading = 0, speed = 0.5, kn = 8, from = 0, balls = [], piers = [], others = [], depthAt = () => 8, race = false } = {}) {
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: (x, z) => -depthAt(x, z), wind: { sample: (x, z, t) => steadyWind(kn * KN, from)(x, z, t) }, start: { x, z, headingDeg: heading, speed } });
  const said = [];
  const sea = createSeamanship({ B, depthAt, timeScale: 1, balls, piers, M: MOOR_V2, D: DOCK_V2, say: (id) => said.push(id) });
  B.sea = sea;
  const R = { race };
  const A = createMoorAssist({ B, sea, depthAt, others: (x, z, r) => others.filter((o) => Math.hypot(o.x - x, o.z - z) < r + o.r), race: () => R.race });
  const track = { minDepth: Infinity, minOther: Infinity };
  const run = (secs, inp = { steer: 0, pull: 0 }, untilDone = true) => {
    for (let i = 0; i < Math.round(secs * 60); i++) {
      B.step(1 / 60, inp);
      const s = B.phys.state;
      if (A.running) {
        track.minDepth = Math.min(track.minDepth, depthAt(s.x, s.z));
        for (const o of others) track.minOther = Math.min(track.minOther, Math.hypot(o.x - s.x, o.z - s.z) - o.r);
      }
      if (untilDone && !A.running && A.state !== 'idle') return true;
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
    assert.equal(A.offer().ok, true, `${heading}°: offered`);
    assert.equal(sea.actions.lines(), 'assist');
    assert.ok(said.includes('moorBall'), 'the crew says what it does');
    run(MOOR_ASSIST.timeoutS);
    assert.equal(sea.tackle.mode, 'moored', `${heading}°: on the ball (${A.state} ${A.why})`);
    assert.equal(A.state, 'done');
    assert.equal(sea.actions.lines(), 'mooring', 'again: let go');
    assert.equal(sea.tackle.mode, 'free');
  }
});

test('it refuses far, fast and in a race, with the skipper\'s reason', () => {
  {
    const { sea, A, said } = rig({ balls: [{ x: 0, z: -60 }] });
    assert.equal(A.offer().why, 'far');
    assert.equal(sea.actions.lines(), 'far'); assert.ok(said.includes('moorFar'));
  }
  {
    const { B, sea, said } = rig({ balls: [{ x: 0, z: -20 }], speed: 3 });
    assert.ok(B.phys.state.sog > MOOR_ASSIST.slowMs);
    assert.equal(sea.actions.lines(), 'fast'); assert.ok(said.includes('moorFast'));
  }
  {
    const { sea, said } = rig({ balls: [{ x: 0, z: -20 }], race: true });
    assert.equal(sea.actions.lines(), 'race'); assert.ok(said.includes('moorRace'));
  }
  // every reason has words, a lean class and a place on a phone
  for (const id of Object.values(MOOR_WHY_NOTE)) {
    assert.ok(MOOR_NOTES[id]?.text, id);
    assert.ok(LEAN_CLASS[`sea.${id}`], `${id}: a lean class`);
    assert.ok(keeps(`sea.${id}`, true), `${id}: a phone keeps it`);
  }
  assert.match(MOOR_NOTES.moorFar.text, /closer/); assert.match(MOOR_NOTES.moorFast.text, /fast/i);
});

test('the creep never grounds or passes another hull: a boat beside the way is kept clear, one on it and shallows refuse', () => {
  {
    const others = [{ x: 8, z: -10, r: 3.5 }, { x: -9, z: -22, r: 3.5 }];
    const { sea, A, run, track } = rig({ balls: [{ x: 0, z: -22 }], others });
    assert.equal(sea.actions.lines(), 'assist');
    run(MOOR_ASSIST.timeoutS);
    assert.equal(sea.tackle.mode, 'moored', `${A.state} ${A.why}`);
    assert.ok(track.minOther > 1.5, `her centre stays ${track.minOther.toFixed(1)} m outside the other hulls`);
  }
  {
    const { sea, said } = rig({ balls: [{ x: 0, z: -22 }], others: [{ x: 0, z: -11, r: 3.5 }] });
    assert.equal(sea.actions.lines(), 'blocked', 'a boat on the way: no clear way in'); assert.ok(said.includes('moorBlocked'));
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
    assert.equal(A.state, 'gave'); assert.ok(track.minDepth >= 8 - 1e-9, `she never crossed the shoal (min ${track.minDepth} m)`);
  }
});

test('a hand on the helm or the lever stops it at once; MOOR again stops it too', () => {
  {
    const { sea, A, run } = rig({ balls: [{ x: 0, z: -20 }] });
    sea.actions.lines(); run(3);
    assert.ok(A.running);
    run(0.1, { steer: 1, pull: 0 });
    assert.equal(A.state, 'taken'); assert.equal(A.why, 'hand');
  }
  {
    const { sea, A, run } = rig({ balls: [{ x: 0, z: -20 }] });
    sea.actions.lines(); run(3);
    sea.actions.lever(-0.5); run(0.1);
    assert.equal(A.state, 'taken');
  }
  {
    const { sea, A, run } = rig({ balls: [{ x: 0, z: -20 }] });
    sea.actions.lines(); run(3);
    assert.equal(sea.actions.lines(), 'cancel'); assert.equal(A.state, 'taken');
  }
  {
    const { sea, A, run, R } = rig({ balls: [{ x: 0, z: -20 }] });
    sea.actions.lines(); run(3); R.race = true; run(0.1);
    assert.equal(A.state, 'taken', 'a race stops it');
  }
});

test('alongside a pier: she joins the face\'s line and stops on it; the crew\'s lines make her fast', () => {
  const piers = [{ a: [0, -20], b: [60, -20], half: 1, kind: 'pier' }];
  for (const [x, z, heading] of [[10, -5, 90], [30, -40, 270], [-8, -10, 90]]) {
    const { B, sea, A, run } = rig({ x, z, heading, piers, speed: 0.4 });
    assert.equal(A.offer().kind, 'pier', `(${x}, ${z}): a pier offered`);
    assert.equal(sea.actions.lines(), 'assist');
    run(MOOR_ASSIST.timeoutS);
    assert.equal(sea.tackle.mode, 'docked', `(${x}, ${z}) ${heading}°: made fast (${A.state} ${A.why})`);
    run(30, undefined, false);
    const s = B.phys.state, along = Math.abs(Math.sin(s.heading));
    assert.ok(along > 0.99, `she lies along the pier (${(s.heading * 180 / Math.PI).toFixed(1)}°)`);
    assert.ok(sea.tackle.hullGap(s) > 0 && sea.tackle.hullGap(s) < 0.6, `alongside on her fenders (${sea.tackle.hullGap(s).toFixed(2)} m)`);
  }
});

test('the MOOR lamp follows the offer: lit slow by a ball or a pier, dark far, fast or while the crew brings her in', () => {
  const { B, sea, A, run } = rig({ balls: [{ x: 0, z: -20 }] });
  assert.equal(hintWants({ sea, B }).moor, true);
  sea.actions.lines(); run(2);
  assert.equal(hintWants({ sea, B }).moor, false, 'quiet while it runs');
  A.stop();
  const far = rig({ balls: [{ x: 0, z: -60 }] });
  assert.equal(hintWants({ sea: far.sea, B: far.B }).moor, false);
  const fast = rig({ balls: [{ x: 0, z: -20 }], speed: 3 });
  assert.equal(hintWants({ sea: fast.sea, B: fast.B }).moor, false);
  const pier = rig({ piers: [{ a: [-30, -12], b: [30, -12], half: 1, kind: 'pier' }] });
  assert.deepEqual([hintWants({ sea: pier.sea, B: pier.B }).moor, hintWants({ sea: pier.sea, B: pier.B }).pier], [false, true]);
});

test('the moored fleet\'s empty balls are the tackle\'s: Zephyr Cove\'s buoy field can be picked up', () => {
  const rows = rowsOf(JSON.parse(readFileSync(new URL('../assets/towns/moored.json', import.meta.url), 'utf8')));
  const balls = fleetBalls(rows);
  assert.equal(balls.length, rows.filter((r) => r.kind === 'ball').length);
  const zephyr = balls.filter((b) => b.x > 11000 && b.x < 14600 && b.z > -8400 && b.z < -4400);
  assert.ok(zephyr.length >= 20, `Zephyr Cove's empty balls (${zephyr.length})`);
  // the obstacle list: the fleet's hulls, the camp's balls and the boats at anchor, by distance
  const o = moorObstacles({ fleetOn: () => true, mooredBodies: { near: () => [{ x: 1, z: 1, r: 3 }] }, balls: [{ x: 2, z: 0 }, { x: 99, z: 0 }], anchored: () => [{ at: [0, 5] }] })(0, 0, 10);
  assert.deepEqual(o.map((q) => q.r), [3, 0.4, 5]);
});
