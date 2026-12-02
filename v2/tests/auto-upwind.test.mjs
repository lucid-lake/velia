// AUTO to a mark upwind off Rubicon Point (v2/sim/beat.js, v2/sim/autoNav.js): a stuck autopilot looped in tight circles south of
// the point in a light breeze and lay head to wind in a strong one. On the whole-lake chart in Sail's own wind with no input she
// beats like a sailor: tacks with the way her own close-hauled speed gives (no 270° bear-away rounds), builds way on her board
// when short of it, never lies in the wind's eye for long, and keeps her board in step with the side the wind is on.
// The full passages (arrival, more winds, a mark behind the point) are in v2/tests/slow/auto-upwind.slow.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RUBICON, SOUTH, DEG, KN, steadyWind, sailWind, boatAt, sailTo } from './helpers/autoUpwind.mjs';
import { BeatSkipper, BEAT } from '../sim/beat.js';
import { polarKn, polarTargets } from '../../src/sim/ai/skipper.js';

test('light air (Sail\'s level 1, about 5 to 9 kn with shifts), Rubicon Point to a mark 3 km south upwind: no loops, no bear-away rounds, progress', () => {
  const r = sailTo(boatAt(RUBICON, sailWind({ level: 1, seed: 2 })), SOUTH, 600);
  assert.equal(r.arounds, 0, `bear-away rounds (270° loops): ${r.arounds}`);
  assert.ok(r.maxTurnDeg < 200, `the most net turn in any 120 s: ${r.maxTurnDeg.toFixed(0)}° (a loop is 360°)`);
  assert.ok(r.nogoMaxS < 40, `the longest stretch head to wind: ${r.nogoMaxS.toFixed(0)} s`);
  assert.ok(r.made > 450, `made good toward the mark in 10 min: ${r.made.toFixed(0)} m`);
  assert.ok(r.tacks >= 3, `she beats (tacks: ${r.tacks})`);
});

test('a strong breeze (Sail\'s level 4, 19 to 27 kn in gusts), the same passage: never pinned head to wind, and progress', () => {
  const r = sailTo(boatAt(RUBICON, sailWind({ level: 4, seed: 3 })), SOUTH, 600);
  assert.ok(r.nogoMaxS < 40, `the longest stretch head to wind: ${r.nogoMaxS.toFixed(0)} s (in irons)`);
  assert.ok(r.maxTurnDeg < 200, `the most net turn in any 120 s: ${r.maxTurnDeg.toFixed(0)}°`);
  assert.ok(r.made > 800, `made good in 10 min: ${r.made.toFixed(0)} m`);
});

test('her board follows the wind\'s side: a manoeuvre cut short (the skipper still on the old board) does not pin her head to wind at 19 kn', () => {
  const B = boatAt({ x: 8000, z: -12000 }, steadyWind(180, 19), 180 + 24);   // mid-lake, pinched on port (wind 24° over the port bow)
  for (let i = 0; i < 60 * 8; i++) B.step(1 / 60, null, 1 / 60);
  const s0 = B.phys.state;
  assert.ok(s0.trueWind.angle < 0 && s0.u < 1.6, `on port with little way (TWA ${(s0.trueWind.angle / DEG).toFixed(0)}°, ${s0.u.toFixed(2)} m/s)`);
  const sk = new BeatSkipper({ skill: 1, seed: 1, vessel: B.phys.vessel });
  sk.side = 1;   // the old board: a tack cut short by irons left v1's skipper here
  const far = [8000 + 300, -12000 + 3000];   // a mark far upwind, inside the cone
  B.drive((t, dt) => sk.update(dt, B.phys.state, B.ctl, { t, waypoint: far }));
  let pinned = 0, run = 0;
  for (let i = 0; i < 60 * 60; i++) {
    B.step(1 / 60, null, 1 / 60);
    const s = B.phys.state;
    run = Math.abs(s.trueWind.angle) < 30 * DEG && !sk.man ? run + 1 / 60 : 0; pinned = Math.max(pinned, run);
  }
  assert.ok(pinned < 15, `head to wind outside a manoeuvre for ${pinned.toFixed(0)} s`);
  assert.ok(B.phys.state.u > 1.5, `sailing at ${B.phys.state.u.toFixed(2)} m/s`);
});

test('the way a tack needs is her own: a share of her close-hauled speed, never more than she sails at (light air made every tack a round)', () => {
  const sk = new BeatSkipper({ skill: 1, seed: 1 });
  for (const kn of [5, 9, 14, 19, 25]) {
    sk.tws = kn * KN;
    const need = sk.tackWay(), ch = polarKn(sk.tws, polarTargets(sk.tws).up.twa) * KN;
    assert.ok(need >= BEAT.tackWayM && need <= 2.0, `${kn} kn: ${need.toFixed(2)} m/s`);
    assert.ok(need < 0.75 * ch, `${kn} kn: ${need.toFixed(2)} m/s under her close-hauled ${ch.toFixed(2)} m/s`);
  }
});
