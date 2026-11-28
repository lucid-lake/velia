// The marina's shelter (v2/sim/shelter.js; src/sim/wind-modifiers.js harbourShelter): inside Lakeside Marina's breakwater the one wind
// field gives about 40 % of the lake's wind, ramped smoothly over the walls and the gap; everything reading the field (the boat, the
// water's wind texture and its worker) sees the same; the lake outside is untouched to the bit; ?shelter=0 turns it off. With it the
// harbour pilot gets her out of the slip in the marina's afternoon breeze (200 degrees, 11 m/s: pinned on the dock's head without it),
// and the home pilot judges its wind line on the wind at her berth.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { WindField } from '../../src/sim/wind.js';
import { windState, applyWindState } from '../../src/sim/wind-texture.js';
import { shelterAt } from '../../src/sim/wind-modifiers.js';
import { marinaShelter, SHELTER } from '../sim/shelter.js';
import { parseV2Flags, V2_ROWS } from '../engine/flags.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { createSeamanship, piersOf } from '../sim/seamanship.js';
import { listBirthplaces, birthPose } from '../sim/birthplace.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { createSailOut, MARINA_ROUTE } from '../sim/sailOut.js';
import { createSailHome, HOME_ROUTE } from '../sim/sailHome.js';

const PIERS = piersOf(JSON.parse(readFileSync(new URL('../assets/towns/piers.json', import.meta.url), 'utf8')));
const ROW = listBirthplaces(CURRENT_WATERS).find((r) => r.id === 'harbour');
const BERTH = [HOME_ROUTE.berth.x, HOME_ROUTE.berth.z], MID = [12895, -515], OPEN = [12700, -1100];
// a steady lake wind on the real field (no gusts, no wander, no terrain): what changes in the basin is the shelter alone
const field = (dirDeg, speedMs, flags = {}) => { const f = new WindField({ seed: 1, base: { dirDeg, speedMs }, gust: { strength: 0 }, shift: { deg: 0 } }); f.shelter = marinaShelter(flags); return f; };

test('the field: about 40 % of the lake\'s wind at her berth and in the basin, the direction kept; the open lake untouched to the bit', () => {
  const on = field(200, 11), off = field(200, 11, { shelter: '0' });
  assert.equal(off.shelter, null, '?shelter=0: no shelter');
  for (const [x, z] of [BERTH, MID]) {
    const a = on.sample(x, z, 5), b = off.sample(x, z, 5);
    assert.ok(Math.abs(a.speed / b.speed - SHELTER.k) < 1e-9, `${(a.speed / b.speed).toFixed(3)} of the lake's at (${x}, ${z})`);
    assert.ok(Math.abs(a.dirDeg - b.dirDeg) < 1e-9, 'the same direction');
  }
  assert.deepEqual(on.sample(...OPEN, 5), off.sample(...OPEN, 5), 'the open lake: the same numbers');
  assert.equal(SHELTER.k, 0.4);
});

test('the ramp: no step over the gap or a wall, the lake\'s wind whole 15 m out', () => {
  const sh = marinaShelter({});
  // a line from open water north of the gap, through it, into the basin; and one across the west wall
  for (const [[x0, z0], [x1, z1]] of [[[12890, -610], MID], [[12830, -520], MID]]) {
    let last = shelterAt(sh, x0, z0);
    assert.equal(last, 1, 'outside: the lake\'s wind');
    for (let i = 1; i <= 400; i++) { const k = shelterAt(sh, x0 + (x1 - x0) * i / 400, z0 + (z1 - z0) * i / 400); assert.ok(Math.abs(k - last) < 0.03, `a step of ${(k - last).toFixed(3)}`); last = k; }
    assert.ok(Math.abs(last - SHELTER.k) < 1e-9);
  }
  const [ex, ez] = MARINA_ROUTE.entrance, k = shelterAt(sh, ex, ez);
  assert.ok(k > SHELTER.k && k < 0.6, `in the gap ${k.toFixed(2)}`);
});

test('one wind: the water\'s wind texture and the worker\'s field read the same sheltered wind', () => {
  const on = field(270, 12), off = field(270, 12, { shelter: '0' });
  const size = 64, ext = 256, cx = 12896, cz = -528, cell = ext / size;
  const A = on.toTexture(size, ext, 3, cx, cz), Bt = off.toTexture(size, ext, 3, cx, cz);
  const at = (T, x, z) => { const i = Math.floor((x - (cx - ext / 2)) / cell), j = Math.floor((z - (cz - ext / 2)) / cell), p = j * size + i; return Math.hypot(T[2 * p], T[2 * p + 1]); };
  assert.ok(Math.abs(at(A, ...MID) / at(Bt, ...MID) - SHELTER.k) < 1e-3, 'the texture in the basin');
  assert.equal(at(A, cx - 120, cz - 120), at(Bt, cx - 120, cz - 120), 'the texture outside');
  const worker = new WindField({ seed: 1 });
  applyWindState(worker, JSON.parse(JSON.stringify(windState(on, 3))));
  assert.ok(Math.abs(worker.sample(...MID, 3).speed / on.sample(...OPEN, 3).speed - SHELTER.k) < 1e-6, 'the worker\'s field in the basin');
});

test('?shelter=0 is a flag row (the A/B); unset, the shelter is on', () => {
  assert.ok(V2_ROWS.some((r) => r.name === 'shelter'));
  assert.equal(parseV2Flags('?shelter=0').shelter, '0');
  assert.ok(marinaShelter(parseV2Flags('')).zones.length === 1);
  assert.equal(marinaShelter(parseV2Flags('?shelter=0')), null);
});

// the harbour pilot from the slip with no input in a wind from the real field (sheltered or not), on the flat test bed
function sailOut(flags) {
  const wind = field(200, 11, flags), pose = birthPose(ROW, { windDeg: 200 });
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -7, wind, start: pose });
  const sea = createSeamanship({ B, depthAt: () => 7, piers: PIERS, say: () => {}, timeScale: 1 });
  B.sea = sea; sea.berth(pose.berth);
  const P = createSailOut({ B, sea, windDeg: (x, z) => wind.sample(x, z, B.t).dirDeg, depthAt: () => 7 });
  let t = 0, felt = null;
  for (let i = 0; i < 200 * 60 && !(P.state === 'done' || P.state === 'taken'); i++) {
    P.tick(1 / 60, { ready: true }); B.step(1 / 60, { steer: 0, pull: 0 }); t += 1 / 60;
    if (felt == null && P.state === 'astern') felt = B.state.trueWind.speed;
  }
  return { state: P.state, why: P.why, doneT: P.doneT, felt };
}

test('the marina\'s afternoon breeze (200 degrees, 11 m/s): sheltered, the pilot takes her out to open water; the lake\'s wind in the basin pins her', () => {
  const on = sailOut({}), off = sailOut({ shelter: '0' });
  assert.ok(Math.abs(on.felt - 4.4) < 0.05, `she feels ${on.felt.toFixed(2)} m/s in the slip`);
  assert.equal(on.state, 'done', `sheltered: ${on.state} ${on.why ?? ''}`);
  assert.ok(on.doneT < 180, `on open water at ${on.doneT?.toFixed(0)} s`);
  assert.deepEqual([off.state, off.why], ['taken', 'stuck'], 'unsheltered: pinned (the A/B)');
});

test('Sail here home in a 9 m/s lake wind: judged on the wind at her berth (3.6 m/s sheltered) she is brought in; with ?shelter=0 she waits outside', () => {
  for (const [flags, want, line] of [[{}, 'prep', 'pilotHome'], [{ shelter: '0' }, 'prep', 'pilotWait']]) {
    const wind = field(270, 9, flags);
    const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -7, wind, start: { x: 12875, z: -700, headingDeg: 165, speed: 2 } });
    const said = [], sea = createSeamanship({ B, depthAt: () => 7, piers: PIERS, say: () => {}, timeScale: 1 });
    B.sea = sea;
    const H = createSailHome({ B, sea, windMsAt: (x, z) => wind.sample(x, z, B.t).speed, say: (id) => said.push(id) });
    B.step(1 / 60, { steer: 0, pull: 0 });
    assert.equal(H.start(), true);
    assert.equal(H.state, want);
    assert.deepEqual(said, [line], JSON.stringify(flags));
  }
});
