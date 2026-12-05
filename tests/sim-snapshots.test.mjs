// The snapshot gate (refactor round 2, Phase C step 5): Sail seed 1's Simulation snapshots byte for byte as recorded on
// main before the craft seam (tests/helpers/sim-snapshots.mjs); the slow lane runs the other eight mode × seed pairs.
// The negative control: the same inputs on a second boat (tests/fixtures/profiles/second.mjs) give other bytes, so the
// gate is known to bite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runSail, replaySail } from './helpers/sim-sail.mjs';
import { snapshotCase, recordRun, readFixture, digest, snapshotNear, TEXT_KEY } from './helpers/sim-snapshots.mjs';
import { SAME_BITS, nearNote } from './helpers/math-bits.mjs';
import { encodeState } from '../src/sim/sail/simulation.js';
import { TEST_BOAT } from './fixtures/profiles/second.mjs';

snapshotCase('sail', 1, runSail, replaySail);

test('the snapshot gate bites: another boat, or one input changed, gives other bytes at tick 600', (t) => {
  const r = recordRun('sail', 1, (o) => runSail({ ...o, seconds: 12 }));
  const fx = readFixture(), want = fx.snapshots.sail[1][600], text = fx.text[TEXT_KEY];
  const nudge = (d) => ({ ...r, inputs: r.inputs.map((x, i) => (i === 300 ? { ...x, ctl: { ...x.ctl, rudder: x.ctl.rudder + d } } : x)) });
  const same = encodeState(replaySail(r, { at: 600 }).sim.snapshot());
  const other = encodeState(replaySail(r, { at: 600, vessel: TEST_BOAT }).sim.snapshot());
  if (SAME_BITS) {
    assert.deepEqual(digest(same), want, 'the control: the short run replays to the recorded bytes');
    assert.notDeepEqual(digest(other), want, 'a second boat');
    assert.notDeepEqual(digest(encodeState(replaySail(nudge(1e-9), { at: 600 }).sim.snapshot())), want, 'a rudder 1e-9 off at tick 300');
  } else {
    // the numbers' gate (other Math bits): last-bit noise moves the state by about 1e-16; one tick of the rudder 1e-9 off
    // moves it by about 1e-14, under the gate by design, so its control is a rudder 0.01 off for that tick (1.6e-7)
    assert.equal(snapshotNear(same, text), null, 'the control: the short run replays to the recorded numbers');
    assert.notEqual(snapshotNear(other, text), null, 'a second boat');
    assert.notEqual(snapshotNear(encodeState(replaySail(nudge(0.01), { at: 600 }).sim.snapshot()), text), null, 'a rudder 0.01 off at tick 300');
    t.diagnostic(nearNote('the snapshot gate\'s controls'));
  }
});
