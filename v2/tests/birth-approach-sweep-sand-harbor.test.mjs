// sand-harbor's opening swept (helpers/birthSweep.mjs): every wind from 0 to 355° (5° steps), 1 to 12 m/s, the shallow-water assist on
// and off. An approach (the assist on, a heading in vetted clear) runs from birth until the assist has borne her away and let go
// (and 5 s more): never aground, the keel's water under her, 15 m or more off every moored boat, ball and boulder. The assist off
// never gives an approach (its reach start is main's, pinned in birth-approach.test.mjs). A hand ends the approach and yields the
// camera at once. One file a start: they run side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sweepStart, handRuns, summary, reachSummary } from './helpers/birthSweep.mjs';

const ID = 'sand-harbor';

test(`${ID}: the sweep: every approach never aground, the keel's water, 15 m off the moored boats, the balls and the boulders`, () => {
  const { rows, bad } = sweepStart(ID);
  for (const a of [true, false]) console.log(`# ${summary(rows, ID, a)}`);
  console.log(`# ${reachSummary(rows, ID)}`);
  assert.deepEqual(bad, []);
});

test(`${ID}: a hand on the helm ends the approach and yields the camera at once`, () => {
  assert.deepEqual(handRuns(ID), []);
});
