// The harbour pilot home's way in (v2/sim/sailHome.js HOME_ROUTE) on the real bed (the south level a marina start holds) and the marina's
// shelter: through the gap, a turn to port round the dock's head, then east along the dock on the start's own heading, port side to, in
// 3.9-6.9 m of water; the basin's shallow east end (1.4-2.1 m under a 1.6 m keel) is never crossed. And "Sail here" to the marina when the
// pilot says no: tied up, "She is already in."; too fresh at the waiting spot, a wind line (v2/ui/seamanship.js homeRefusal). The whole
// runs home on the real bed (docked, port side to, never aground) are in the slow lane (slow/sail-home.slow.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { ground } from './helpers/ground.mjs';
import { shelteredWind } from './helpers/sail-home-run.mjs';
import { HOME_ROUTE, SAIL_HOME, createSailHome } from '../sim/sailHome.js';
import { homeRefusal, HOME_REFUSALS } from '../ui/seamanship.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { createSeamanship, piersOf } from '../sim/seamanship.js';
import { listBirthplaces, birthPose } from '../sim/birthplace.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

const PIERS = piersOf(JSON.parse(readFileSync(new URL('../assets/towns/piers.json', import.meta.url), 'utf8')));
const G = await ground('full', 'south');

test('the way in never crosses the shallow east end: every point in 3.8 m of water or more on the real bed', () => {
  for (const [x, z] of HOME_ROUTE.points) assert.ok(-G.height(x, z) >= 3.8, `(${x}, ${z}): ${(-G.height(x, z)).toFixed(2)} m`);
  assert.ok(-G.height(12912.34, -545.06) < 1.6, 'the east end is shallower than her keel (the old turn: 1.40 m)');
});

test('"Sail here" while tied up in her slip: the pilot says no, and the answer is "She is already in."', () => {
  const ROW = listBirthplaces(CURRENT_WATERS).find((b) => b.id === 'harbour'), pose = birthPose(ROW, { windDeg: 240 });
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -7, wind: shelteredWind(240, 6), start: pose });
  const sea = createSeamanship({ B, depthAt: () => 7, piers: PIERS, say: () => {}, timeScale: 1 });
  B.sea = sea; sea.berth(pose.berth);
  const H = createSailHome({ B, sea });
  assert.equal(H.start(), false);
  assert.equal(H.refused, 'in');
  assert.equal(H.running, false);
  assert.equal(homeRefusal(H.refused), 'She is already in.');
});

test('"Sail here" at the waiting spot in a wind too fresh at her berth: the pilot says no and the skipper says why, and that she is the player\'s; far off, NAV takes her (no line)', () => {
  const wind = shelteredWind(270, 13);   // 5.2 m/s at her berth, over the line
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -7, wind, start: { x: SAIL_HOME.waitAt[0], z: SAIL_HOME.waitAt[1], headingDeg: 270, speed: 0 } });
  const sea = createSeamanship({ B, depthAt: () => 7, piers: PIERS, say: () => {}, timeScale: 1 });
  B.sea = sea;
  const said = [], H = createSailHome({ B, sea, windMsAt: (x, z) => wind.sample(x, z, B.t).speed, say: (id) => said.push(id) });
  B.step(1 / 60, { steer: 0, pull: 0 });
  assert.equal(H.start(), false);
  assert.equal(H.refused, 'wind');
  assert.deepEqual(said, [], 'no pilot line: it does not run');
  assert.match(homeRefusal('wind'), /wind/i);
  assert.match(homeRefusal('wind'), /yours/);
  assert.equal(homeRefusal('far'), null, 'far: NAV to the mouth answers instead');
  assert.equal(homeRefusal('busy'), null);
  assert.deepEqual(Object.keys(HOME_REFUSALS).sort(), ['in', 'wind']);
});
