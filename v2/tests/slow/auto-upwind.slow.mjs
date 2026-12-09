// AUTO's full passages upwind from Rubicon Point (v2/sim/beat.js; the fast checks: v2/tests/auto-upwind.test.mjs): a mark 3 km south
// dead upwind and 15 to 20° either side in 6 to 19 kn reached within the navigator's arrival radius with no loop; Sail's own gusty
// wind at levels 1 to 4 on three seeds makes progress with no loop and no long stretch head to wind, and so do the level-4 seeds
// that once stalled, with the helmsman seated and standing; a mark behind the point (north-west, round it, upwind) reached.
import test from 'node:test';
import assert from 'node:assert/strict';
import { RUBICON, SOUTH, steadyWind, sailWind, boatAt, sailTo } from '../helpers/autoUpwind.mjs';

const sayOf = (r) => `${r.arrived ? 'there' : 'not there'} in ${r.t.toFixed(0)} s, ${r.left.toFixed(0)} m left, ${r.tacks} tacks, rounds ${r.arounds}, most turn in 120 s ${r.maxTurnDeg.toFixed(0)}°, head to wind ${r.nogoMaxS.toFixed(0)} s`;

for (const [fromDeg, kn] of [[180, 9], [165, 9], [195, 9], [200, 6], [180, 14], [180, 19]]) {
  test(`steady ${kn} kn from ${fromDeg}°: Rubicon Point to the mark 3 km south, there with no loop`, () => {
    const r = sailTo(boatAt(RUBICON, steadyWind(fromDeg, kn)), SOUTH, 2700);
    assert.ok(r.arrived, sayOf(r));
    assert.equal(r.arounds, 0, sayOf(r));
    assert.ok(r.maxTurnDeg < 200 && r.nogoMaxS < 30, sayOf(r));
  });
}

for (const level of [1, 2, 3, 4]) {
  test(`Sail's wind at level ${level}, seeds 1 to 3: 20 min toward the mark, progress, no loop, never long head to wind`, () => {
    for (const seed of [1, 2, 3]) {
      const r = sailTo(boatAt(RUBICON, sailWind({ level, seed })), SOUTH, 1200);
      const say = `seed ${seed}: ${sayOf(r)}`;
      assert.ok(r.maxTurnDeg < 250, say);
      assert.ok(r.nogoMaxS < 45, say);
      assert.ok(r.made > (level === 1 ? 800 : 1800), `${say}, made ${r.made.toFixed(0)} m`);
    }
  });
}

// the seeds where AUTO once sat head to wind (a luff across to the other board with no way; a stall just past the wind's eye that the
// rudder alone could not bear away from): with the helmsman seated and standing (his weight counted where he is drawn either way)
test("Sail's wind at level 4, seeds 3, 4, 10, 13 and 14, the helmsman seated and standing: never long head to wind, no loop", () => {
  for (const seed of [3, 4, 10, 13, 14]) for (const crew of [true, { seat: false }]) {
    const r = sailTo(boatAt(RUBICON, sailWind({ level: 4, seed }), 180, crew), SOUTH, 1200);
    const say = `seed ${seed}, ${crew === true ? 'seated' : 'standing'}: ${sayOf(r)}`;
    assert.ok(r.nogoMaxS < 45 && r.maxTurnDeg < 250 && r.made > 1800, `${say}, made ${r.made.toFixed(0)} m`);
  }
});

test('a mark behind the point (north-west, round Rubicon Point, upwind in 12 kn): there with no loop', () => {
  const r = sailTo(boatAt({ x: 900, z: -4200 }, steadyWind(345, 12), 0), { x: -500, z: -6100, name: 'Behind the point' }, 2400);
  assert.ok(r.arrived, sayOf(r));
  assert.ok(r.arounds === 0 && r.maxTurnDeg < 200, sayOf(r));
});
