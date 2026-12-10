// The sailboat's hull driven into a kayak (v2/sim/kayaks.js with src/sim/kayaks/contact.js and v2/sim/kayak-roll.js):
//   - from astern, from the side and with the stern swinging into it in a turn: the kayak is pushed clear (or the hull slides
//     past it, never carrying it), never left inside
//     the hull, tips away from the hull (the side the hull is on lifts), never rests on its side, and ends upright with the
//     paddler back in
//   - the stern swinging in a turn shoves the kayak at its own speed (not the boat's centre's)
//   - the roll alone: a shove just over or just under the barrier never leaves the kayak balanced on its side, and a hard one
//     rolls it over once, not round and round
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTerrain } from './helpers/ground.mjs';
import { createKayakFleet } from '../sim/kayaks.js';
import { createRoll, rollImpulse, stepRoll, ROLL } from '../sim/kayak-roll.js';
import { kayakGap } from '../../src/sim/kayaks/contact.js';
import { HULL } from '../../src/sim/kayaks/agent.js';

const DEG = Math.PI / 180;
const T = makeTerrain();
const START = { x: 1200, z: -1050, heading: 251 * DEG };
const shove = (U) => 1.15 * HULL.M * 1.5 * U * ROLL.hitH;   // the fleet's first-touch shove for a closing speed U on the beam
const RIGHTING = new Set(['right', 'climb', 'settle']);      // the swimmer rights the empty hull through its side on purpose

// the sailboat at U m/s turning at yaw rad/s (+ to starboard); a kayak `along` ahead of her centre and `across` to starboard,
// heading kh° off hers at kv m/s. Returns the run's record.
function drive({ U, yaw = 0, along, across, kh, kv = 0, secs = 30 }) {
  const boat = { ...START, u: U, v: 0, sog: U, yawRate: yaw };
  const F = createKayakFleet({ terrain: T, seed: 1, start: START, boat: () => boat, heightAt: () => 0, hour: () => 9, wind: () => 1.5, say: () => true });
  const it = [...F.live.values()][0], a = it.a, h = boat.heading;
  a.x = boat.x + Math.sin(h) * along + Math.cos(h) * across; a.z = boat.z - Math.cos(h) * along + Math.sin(h) * across;
  a.heading = h + kh * DEG; a.v = kv; a.r = 0; a.restLeft = 30;
  const rec = { maxPhi: 0, minGap: Infinity, touchT: null, clearT: null, side: 0, sideMax: 0, firstTip: 0, boatSide: 0, endMode: null, endPhi: null, aboard: null };
  for (let i = 0; i < secs * 60; i++) {
    const t = (i + 1) / 60;
    boat.heading += yaw / 60; boat.u = U; boat.v = 0; boat.yawRate = yaw;
    boat.x += Math.sin(boat.heading) * U / 60; boat.z -= Math.cos(boat.heading) * U / 60;
    F.step(1 / 60, { x: boat.x, z: boat.z, fwdX: 0, fwdZ: -1, hHalf: 0.6 });
    const g = kayakGap(boat, a);
    rec.minGap = Math.min(rec.minGap, g);
    if (rec.touchT == null && g < 0.05) {
      rec.touchT = t;
      // the side of the kayak the hull is on (+ starboard), in the kayak's frame
      rec.boatSide = Math.sign((boat.x - a.x) * Math.cos(a.heading) + (boat.z - a.z) * Math.sin(a.heading));
    }
    if (rec.touchT != null && rec.clearT == null && g > 1) rec.clearT = t - rec.touchT;
    if (rec.touchT != null && !rec.firstTip && Math.abs(it.R.phi) > 10 * DEG) rec.firstTip = Math.sign(it.R.phi);
    const ap = Math.abs(it.R.phi) / DEG;
    rec.maxPhi = Math.max(rec.maxPhi, ap);
    if (ap > 60 && ap < 120 && !RIGHTING.has(it.R.mode)) { rec.side += 1 / 60; rec.sideMax = Math.max(rec.sideMax, rec.side); } else rec.side = 0;
  }
  rec.endMode = it.R.mode; rec.endPhi = it.R.phi; rec.aboard = it.R.aboard; rec.capsizes = F.stats().capsizes.length;
  return rec;
}

const CASES = [
  // the bow into the kayak's stern: overtaking one paddling the same way
  { name: 'from astern', U: 2.6, along: 6, across: 0.3, kh: 0, kv: 0.9 },
  // the bow into its beam
  { name: 'from the side', U: 2.6, along: 6, across: 0, kh: 90 },
  // the stern swinging into a kayak alongside her quarter as she bears away (the launch film's hit)
  { name: 'the stern in a turn', U: 2.6, yaw: 0.26, along: -3.2, across: -2.0, kh: 20, kv: 0.3 },
  { name: 'the stern in a turn, the other way', U: 2.6, yaw: -0.26, along: -3.6, across: 2.0, kh: -15, kv: 0.3 },
];

for (const c of CASES) {
  test(`the hull into a kayak ${c.name}: pushed clear, tipped away from the hull, never on its side, upright again`, () => {
    const r = drive(c);
    assert.ok(r.touchT != null, 'the hull met the kayak');
    assert.ok(r.minGap > -0.05, `never inside the hull (deepest ${(r.minGap * 100).toFixed(1)} cm)`);
    assert.ok(r.clearT != null && r.clearT < 6, `pushed clear or slid past: 1 m off the hull ${r.clearT?.toFixed(1)} s after the touch`);
    if (r.firstTip) assert.equal(r.firstTip, r.boatSide, 'the side the hull is on lifts: it tips away from the hull, never into it');
    assert.ok(r.sideMax < 0.4, `on its side ${r.sideMax.toFixed(2)} s at most before the swimmer rights it`);
    assert.equal(r.endMode, 'up', `upright and paddling at the end (${r.endMode})`);
    assert.ok(Math.abs(r.endPhi) < 5 * DEG && r.aboard === 1, 'the paddler back in, the hull level');
  });
}

test('the stern swinging into a kayak alongside in a slow hard turn rocks it away from the hull: the swing\'s own speed counts', () => {
  // at 0.4 m/s and 20°/s the stern swings sideways at about 1.4 m/s while the boat's centre barely closes on the kayak's beam
  const r = drive({ U: 0.4, yaw: 0.35, along: -3.2, across: -2.0, kh: 0, secs: 12 });
  assert.ok(r.touchT != null && r.minGap > -0.05, 'touched, never inside');
  assert.ok(r.maxPhi > 15, `rocked ${r.maxPhi.toFixed(0)}°`);
  assert.equal(r.firstTip, r.boatSide, 'away from the hull');
  assert.equal(r.endMode, 'up');
});

// the seconds a shove leaves the hull between 60° and 120° before the swimmer rights it, and the most it rolls (unwrapped)
function rollRun(U, skill = 0) {
  const R = createRoll({ seed: 5, skill }); rollImpulse(R, -shove(U));
  let side = 0, sideMax = 0, turned = 0, most = 0, prev = R.phi;
  for (let i = 0; i < 60 * 8; i++) {
    stepRoll(R, 1 / 60);
    let d = R.phi - prev; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI;
    prev = R.phi; turned += d; most = Math.max(most, Math.abs(turned));
    const ap = Math.abs(R.phi) / DEG;
    if (ap > 60 && ap < 120 && !RIGHTING.has(R.mode)) { side += 1 / 60; sideMax = Math.max(sideMax, side); } else side = 0;
  }
  return { sideMax, most: most / DEG, capsizes: R.capsizes };
}

test('the roll at the barrier: a shove just over or just under it never balances the kayak on its side', () => {
  // the closing speed that just reaches the vanishing angle (bisected), then shoves within a hair of it either side
  let lo = 0.8, hi = 2.5;
  for (let k = 0; k < 40; k++) { const m = (lo + hi) / 2; if (rollRun(m).capsizes) hi = m; else lo = m; }
  let worst = 0;
  for (const dU of [-1e-3, -1e-5, -1e-7, 0, 1e-9, 1e-7, 1e-5, 1e-3, 1e-2]) worst = Math.max(worst, rollRun(hi + dU).sideMax, rollRun(hi + dU, 1).sideMax);
  assert.ok(worst < 0.4, `the longest on its side near the barrier (${hi.toFixed(4)} m/s): ${worst.toFixed(2)} s`);
  assert.ok(hi > 1.0 && hi < 1.6, `a soft bump rocks, a hard one on the beam puts it over (the edge at ${hi.toFixed(2)} m/s)`);
});

test('the roll after a hard shove: over once and upside down, not flung round', () => {
  for (const U of [2.5, 4, 8]) {
    const r = rollRun(U);
    assert.equal(r.capsizes, 1, `${U} m/s: over once`);
    assert.ok(r.most < 240, `${U} m/s: rolled ${r.most.toFixed(0)}° at most`);
  }
});
