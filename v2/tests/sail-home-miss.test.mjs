// The harbour pilot home when it cannot get her alongside (v2/sim/sailHome.js): its go-rounds spent, it lets go with her out of gear
// and says she is the player's. On the real bed its turn in the basin's east end runs over 1.4-1.9 m of water under a 1.6 m keel and
// it can miss; the lever it left ahead drove her on, aground, with no word. Here a miss is forced (a berth she can never lie close
// enough to, no go-round) on the real pier file in node.
import test from 'node:test';
import assert from 'node:assert/strict';
import { homeRun } from './helpers/sail-home-run.mjs';
import { SAIL_HOME } from '../sim/sailHome.js';
import { classOf } from '../ui/leanSkipper.js';
import { keeps } from '../../src/ui/phoneQuiet.js';
import { DOCK_NOTES } from '../ui/seamanship.js';

test('a missed berth: the pilot lets go, the engine in neutral, she comes to rest, and the player is told', () => {
  const r = homeRun({ from: { x: 12893, z: -543, headingDeg: 125, speed: 0.8 }, S: { ...SAIL_HOME, offM: 0.02, stopS: 0.5, tries: 0 }, until: (P) => P.state === 'taken' });
  assert.equal(r.P.state, 'taken'); assert.equal(r.P.why, 'stuck');
  assert.equal(r.sea.engine.lever, 0, `the lever left at ${r.sea.engine.lever}`);
  for (let i = 0; i < 40 * 60; i++) r.B.step(1 / 60, { steer: 0, pull: 0 });
  assert.ok(r.B.state.u < 0.6, `40 s later she makes ${r.B.state.u.toFixed(2)} m/s through the water (the wind's drift only)`);
  assert.deepEqual(r.said, ['pilotHome', 'pilotHomeMiss'], 'a plain neutral stop says nothing');
  assert.equal(r.sea.engine.on, false);
  assert.equal(r.sea.hush?.('pilotHomeMiss'), false, 'not hushed: the pilot has let go');
  assert.equal(classOf('sea.pilotHomeMiss'), 'must', 'shown at once, over any line');
  assert.equal(keeps('sea.pilotHomeMiss', true), true, 'a phone keeps it too');
  assert.match(DOCK_NOTES.pilotHomeMiss.text, /yours/);
});
