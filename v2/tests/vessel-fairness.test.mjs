// Exercise the packed data sent to the shared water pass. X identifies each
// parallel track even when a caller changes the order of its traffic rows.
import test from 'node:test';
import assert from 'node:assert/strict';
import { VESSEL, sources, vesselSlope } from '../render/vesselWake.js';

import { sharedWakeFocus } from '../living/paddleWheeler.js';

const focus = { x: 0, z: 0, fx: 0, fz: -1 };
const boat = (x, age = 10, v = 3) => ({
  id: 'run-' + x, length: 6.6, kelvinAmp: 1.5, kelvinAge: age,
  lines: [{ w: 1.3 }], noses: [[2.77, 0]],
  trail: Array.from({ length: 49 }, (_, i) => ({
    ...focus, x, v, age: i / 4, z: v * i / 4, churn: v / 3,
  })),
});
const counts = (rows, xs) => xs.map(x => rows.filter(r => r[0] === x).length);

test('the same three hulls share 48 wave pairs, independent of update order', () => {
  for (const age of [10, 12]) {
    const xs = [-10, 0, 10], [a, b, c] = xs.map(x => boat(x, age));
    const result = sources([a, b, c], focus);
    assert.deepEqual(counts(result.kelvin, xs), [32, 32, 32]);
    assert.equal(result.dropped.kelvin, (age * 4 - 1) * 6 - 96);
    for (const order of [[a, c, b], [b, c, a], [b, a, c], [c, a, b], [c, b, a]])
      assert.deepEqual(sources(order, focus), result);
    for (let i = 0; i < result.kelvin.length; i += 2) {
      const [x, z, t, amp] = result.kelvin[i], other = result.kelvin[i + 1];
      assert.equal(other[0], x); assert.equal(other[2], t);
      assert.equal(other[3], -amp); assert.ok(z < other[1] && t > 0 && t <= 4);
    }
  }
});

test('unused capacity returns to active trails, including when another boat is outside the map', () => {
  const a = boat(0), b = boat(8, 1);
  const one = sources([a], focus);
  assert.deepEqual([one.kelvin.length, one.strips.length, one.noses.length], [78, 41, 1]);
  assert.deepEqual(sources([boat(300), boat(20, 10, 0), a], focus).kelvin, one.kelvin);
  const mixed = sources([a, b], focus);
  assert.deepEqual(counts(mixed.kelvin, [0, 8]), [78, 6]);
  assert.deepEqual(mixed.kelvin.filter(k => k[0] === 0), one.kelvin);
  assert.deepEqual(sources([], focus).kelvin, []);
});

test('an overloaded crossing keeps the nearest hulls, with independent bounded lanes', () => {
  const traffic = Array.from({ length: 54 }, (_, i) => boat(i));
  const result = sources(traffic, focus);
  assert.deepEqual(result, sources(traffic.reverse(), focus));
  for (const [lane, limit] of [['kelvin', VESSEL.maxK], ['strips', VESSEL.maxS], ['noses', VESSEL.maxN]]) {
    assert.equal(result[lane].length, limit);
    assert.ok(result.dropped[lane] > 0);
    assert.ok(result[lane].every(row => row.every(Number.isFinite)));
  }
  assert.deepEqual(result.noses.map(n => n[0]), [0, 1, 2, 3, 4, 5, 6, 7]);
  assert.equal(new Set(result.kelvin.map(k => k[0])).size, 48);
  assert.equal(new Set(result.strips.map(k => k[0])).size, 54);
});

test('the hosted map follows the nearer traffic and can survive the host retiring', () => {
  const eye = [0, 5, 0], power = { d: 50 };
  assert.equal(sharedWakeFocus(null, eye, null), null);
  assert.equal(sharedWakeFocus(null, eye, power), 'power');
  assert.equal(sharedWakeFocus({ x: 0, z: 49 }, eye, power), 'paddle');
  assert.equal(sharedWakeFocus({ x: 0, z: 51 }, eye, power), 'power');
  assert.equal(sharedWakeFocus({ x: 0, z: 50 }, eye, power), 'paddle');
  assert.equal(sharedWakeFocus({ x: 0, z: 1600 }, eye, null), null);
});

test('a reset cuts Kelvin waves, wash and foam arms at the same raw sample, including thinned wash', () => {
  const craft = { ...boat(0), arms: { life: 12 } };
  const intact = craft.trail;
  for (const i of [1, 4, 34]) {
    const expected = sources([{ ...craft, trail: intact.slice(0, i) }], focus);
    for (const change of [{ x: 38 }, { age: intact[i - 1].age }]) {
      const trail = intact.slice();
      trail[i] = { ...trail[i], ...change };
      assert.deepEqual(sources([{ ...craft, trail }], focus), expected);
    }
  }
});

test('kayak beam response follows the admitted vessel wake and fades at the map edge', () => {
  const map = sources([boat(0)], focus);
  const roll = vesselSlope(map, 2, 13, 1, 0);
  assert.ok(Number.isFinite(roll) && Math.abs(roll) > 0.001);
  assert.equal(vesselSlope(map, 2, 13, -1, 0), -roll);
  assert.equal(vesselSlope(map, -2, 13, 1, 0), -roll);
  assert.equal(vesselSlope(map, 0, 13, 1, 0), 0);
  assert.equal(vesselSlope(map, map.box[0], 13, 1, 0), 0);
  assert.equal(vesselSlope(sources([], focus), 2, 13, 1, 0), 0);
});
