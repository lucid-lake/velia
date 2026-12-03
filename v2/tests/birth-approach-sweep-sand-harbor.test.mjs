// sand-harbor's opening swept (helpers/birthSweep.mjs): winds from 0 to 330° every 30°, at 2, 4 and 7 m/s, the shallow-water assist on and
// off; each run from birth until the opening lets her go (a hand, or her line open after its last turn) and 30 s more: never
// aground, the keel's water under her the whole way, 15 m or more off every moored boat and ball and off Sand Harbor's boulders.
// Then the guard alone (the assist unmounted: a capture), the assist switched off on the way in, and a hand ending it at once. One file a start: they run side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sweepStart, guardRuns, handRuns, summary } from './helpers/birthSweep.mjs';

const ID = 'sand-harbor';

test(`${ID}: the sweep, never aground, the keel's water, 15 m off the moored boats, the balls and the boulders`, () => {
  const { rows, bad } = sweepStart(ID);
  for (const a of [true, false]) console.log(`# ${summary(rows, ID, a)}`);
  assert.deepEqual(bad, []);
  const on = rows.filter((x) => x.assist);
  assert.ok(on.filter((x) => x.rule === 'approach').length >= on.length * 0.75, `${ID}: the approach in too few winds`);   // the approach is the opening
});

test(`${ID}: the guard alone, and the assist switched off on the way in: borne away clean`, () => {
  assert.deepEqual(guardRuns(ID), []);
});

test(`${ID}: a hand on the helm ends the opening at once, heading in and while it watches`, () => {
  assert.deepEqual(handRuns(ID), []);
});
