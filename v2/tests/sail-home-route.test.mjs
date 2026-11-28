// The harbour pilot home's way in (v2/sim/sailHome.js HOME_ROUTE) on the real bed (the south level a marina start holds) and the marina's
// shelter: through the gap, a turn to port round the dock's head, then east along the dock on the start's own heading, port side to, in
// 3.9-6.9 m of water; the basin's shallow east end (1.4-2.1 m under a 1.6 m keel) is never crossed. The whole
// runs home on the real bed (docked, port side to, never aground) are in the slow lane (slow/sail-home.slow.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ground } from './helpers/ground.mjs';
import { HOME_ROUTE } from '../sim/sailHome.js';

const G = await ground('full', 'south');

test('the way in never crosses the shallow east end: every point in 3.8 m of water or more on the real bed', () => {
  for (const [x, z] of HOME_ROUTE.points) assert.ok(-G.height(x, z) >= 3.8, `(${x}, ${z}): ${(-G.height(x, z)).toFixed(2)} m`);
  assert.ok(-G.height(12912.34, -545.06) < 1.6, 'the east end is shallower than her keel (the old turn: 1.40 m)');
});
