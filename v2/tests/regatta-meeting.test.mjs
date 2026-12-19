import test from 'node:test';
import assert from 'node:assert/strict';
import { makeLine } from '../../src/sim/race/line.js';
import { StatusWatch } from '../../src/ui/statusLine.js';
import { trafficCue } from '../regatta/fleet.js';
import { watchLines } from '../regatta/ui.js';
import { lineReadout } from '../regatta/geometry.js';

test('a crossing warns the port boat, clears when separating and preserves recall', () => {
  const at = h => ({ x: -Math.sin(h) * 16, z: Math.cos(h) * 16, heading: h, u: 2.6 });
  const a = at(Math.PI / 4), b = at(-Math.PI / 4);
  const traffic = trafficCue(a, [b], 0, false);
  assert.match(traffic, /Right · Give way · 7.1 kn/);
  const parallel = { ...a, x: a.x - 10, z: a.z + 4 };
  assert.equal(trafficCue(a, [parallel, b], 0, false), traffic);
  assert.equal(watchLines({ clock: -3, traffic, holding: true, line: { distM: 2 } }).l1, traffic);
  assert.equal(watchLines({ clock: 2, traffic, legMs: 3 }).l2, traffic);
  assert.match(watchLines({ clock: 2, traffic, ocs: true, line: { distM: -2 } }).l2, /Over early/);
  assert.equal(trafficCue(b, [a], 0, false), null);
  assert.equal(trafficCue(a, [{ ...b, heading: a.heading }], 0, false), null);
});

test('no on-time promise when the projected crossing misses either end', () => {
  const course = makeLine({ committee: [50, 0], pin: [-50, 0] }, 0);
  for (const x of [-60, 60]) {
    const line = lineReadout(course, { x, z: 10, u: 2, heading: 0 }, -5);
    const w = watchLines({ clock: -5, line });
    assert.ok(w.l2.startsWith(x < 0 ? 'Outside pin' : 'Outside committee'));
    assert.equal(w.arrival, undefined);
  }
});

test('the reef completion reports measured heel even when the gust grows', () => {
  const sw = new StatusWatch();
  const read = (reef, reefing, heel, t) => sw.step({ reef, reefing, heel: heel * Math.PI / 180, furl: 0, furlWant: 0, anchor: {} }, t);
  read(0, 0, -17, 0);
  read(1, 0, -20, 1);
  assert.equal(read(1, 1, -26, 4), 'One reef in · heel 17° → 26°');
});
