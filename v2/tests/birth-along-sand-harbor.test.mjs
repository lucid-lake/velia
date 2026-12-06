// sand-harbor's opening on the sweep's sample (helpers/shoreStarts.mjs sampleRuns: the runs nearest each rule's edge, about 100): in Sail's own
// wind (the default shift profile, its gust cells and gusts) and with a ±20° shift at 10 s, the first 60 s never aground, the keel's
// water under her, 20 m or more off every moored boat, ball and boulder, on the shore's line, 50° or more off the wind. Every wind and
// every speed from 1 to 12 m/s, the assist on and off: v2/tests/slow/birth-along-sand-harbor.slow.mjs. One file a start: they run side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkRuns, sampleRuns, summary } from './helpers/shoreStarts.mjs';

const ID = 'sand-harbor';

test(`${ID}: the sweep's sample: never aground, the keel's water, 20 m off the marks, along the shore, a reach or a run`, () => {
  const { rows, bad } = checkRuns(ID, sampleRuns(ID));
  for (const a of [true, false]) console.log(`# ${summary(rows, ID, a)}`);
  assert.deepEqual(bad, []);
});
