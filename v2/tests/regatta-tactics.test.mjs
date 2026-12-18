import test from 'node:test';
import assert from 'node:assert/strict';
import { makeLine } from '../../src/sim/race/line.js';
import { KN } from '../../src/sim/boat.js';
import { laylines, legSpeed, lineReadout, nextTack } from '../regatta/geometry.js';
import { createSegmentWriter, buildRaceLines } from '../regatta/lines.js';
import { watchLines } from '../regatta/ui.js';

const line = makeLine({ committee: [50, 0], pin: [-50, 0] }, 0);
const boat = { x: 0, z: 35, u: 2.2, heading: 0, sog: 0.625, cog: 0 };

test('a luffing start projects one arrival for both the clock and the line', () => {
  const rd = lineReadout(line, boat, -36);
  assert.equal(rd.timeS, 56);
  assert.equal(rd.burnS, -20);
  assert.deepEqual(rd.crossingAt, null);
  const w = watchLines({ clock: -36, line: rd });
  assert.equal(w.l2, 'Late by 20 s');
  assert.ok(w.arrival > 50);
  const hold = watchLines({ clock: -36, line: rd, holding: true });
  assert.deepEqual([hold.l1, hold.l2, hold.arrival], ['Line 35 m', 'Helper holding back', undefined]);
  const fast = lineReadout(line, { ...boat, sog: 1, cog: Math.PI / 6 }, -42);
  assert.ok(Math.abs(fast.crossingAt[0] - 35 / Math.sqrt(3)) < 1e-6);
  assert.ok(watchLines({ clock: -42, line: fast }).arrival < 50);
  assert.equal(watchLines({ clock: -42, line: fast, slotIn: 44 }).arrival, undefined);
  assert.equal(watchLines({ clock: -42, line: fast, ocs: true }).arrival, undefined);
});

test('a stopped boat or broadside drift gets no estimate, a legal extension gets time only', () => {
  for (const cog of [Math.PI, Math.PI / 2, Math.PI / 2 - 0.001]) {
    const r = lineReadout(line, { ...boat, cog }, -36);
    assert.deepEqual([r.timeS, r.burnS, r.crossingAt], [null, null, null]);
  }
  assert.equal(lineReadout(line, { ...boat, sog: 0 }, -36).timeS, null);
  const outside = lineReadout(line, { ...boat, sog: 1, x: 60 }, -36);
  assert.deepEqual([outside.burnS, outside.crossingAt], [1, null]);
});

test('two-segment crossing marker respects aids, recall and preview', () => {
  const start = lineReadout(line, { ...boat, sog: 1 }, -35);
  const draw = (p) => buildRaceLines(createSegmentWriter(), { line, clock: -35, ...p });
  const base = draw({});
  assert.equal(draw({ start }), base + 2);
  for (const opts of [{ ocs: true }, { preview: {} }, { aids: { ghostPath: false } }])
    assert.equal(draw({ ...opts, start }), draw(opts));
});

test('a starboard boat targets port even if her track intersects her own layline first', () => {
  const lay = laylines([0, 0], 0, Math.PI / 4, 500);
  const pose = { x: 120, z: 100, heading: 0, cog: -Math.PI / 2, sog: 2, trueWind: { angle: 1 } };
  const t = nextTack(lay, pose);
  assert.equal(t.side, 'port');
  assert.ok(Math.abs(t.m - 220) < 1e-6);
  const base = { clock: 12, sog: 2, legMs: 3 * KN };
  assert.equal(watchLines(base).l2, 'Leg VMG 3.0 kn');
  assert.equal(watchLines({ ...base, layline: { m: 29 } }).l2, 'Tack line 15 s · 29 m');
  assert.equal(watchLines({ ...base, cue: 'Round' }).l2, '');
  assert.equal(legSpeed(pose, { bearing: Math.PI / 2 }), -2);
});
