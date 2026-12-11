// The ridge line's whole sweep (v2/tests/glider-ridge.test.mjs runs its sample in the fast suite): the paraglider and the sailplane from
// every start at 12:00 and 18:45, hands off for 2 min over the crowns the page draws (tools/glider/drawnTrees.mjs), never within 15 m of
// them, the ground or the lake, never down; the paraglider on the ridge line from 10 or more of the 14, the sailplane from one or more
// (its 90 m circle is wider than a young column low over the trees: it mostly keeps the tow's release). The hang glider's are the flight
// log's (v2/tests/glider-log.test.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RIDGE } from '../../sim/glider/ridgeLine.js';
import { flyLaunch, BIRTHS } from '../../../tools/glider/flightlog.mjs';

test('every craft from every start at 12:00 and 18:45: hands off for 2 min never within 15 m of the crowns, the ground or the lake', () => {
  for (const [craft, most] of [['para', 10], ['sailplane', 1]]) {
    let ridged = 0;
    for (const birth of BIRTHS) for (const hour of [12, 18.75]) {
      const r = flyLaunch({ birth, hour, pilot: 'hands', craft });
      console.log(`# ${craft} ${birth.id} ${hour}: ${r.ridge ? 'ridge line' : r.site}, ${r.clear.toFixed(1)} m at the least`);
      assert.ok(r.clear >= RIDGE.clearM, `${craft} ${birth.id} ${hour}: ${r.clear.toFixed(1)} m`);
      assert.equal(r.ground, false);
      if (r.ridge) ridged++;
    }
    assert.ok(ridged >= most, `${craft}: ${ridged} of 14 on the ridge line`);
  }
});
