// zephyr-cove's opening swept (helpers/shoreStarts.mjs): every wind from 0 to 355° (5° steps), 3 and 12 m/s, in Sail's own wind (the
// default shift profile, its gust cells and gusts) and with a ±20° shift at 10 s, the shallow-water assist on and off: the first 60 s
// never aground, the keel's water under her, 20 m or more off every moored boat, ball and boulder, on the shore's line, 50° or more off the
// wind. Every speed from 1 to 12 m/s: v2/tests/slow/birth-along.slow.mjs. One file a start: they run side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sweepStart, summary } from './helpers/shoreStarts.mjs';

const ID = 'zephyr-cove';

test(`${ID}: the sweep: never aground, the keel's water, 20 m off the marks, along the shore, a reach or a run`, () => {
  const { rows, bad } = sweepStart(ID, { speeds: [3, 12] });
  for (const a of [true, false]) console.log(`# ${summary(rows, ID, a)}`);
  assert.deepEqual(bad, []);
});
