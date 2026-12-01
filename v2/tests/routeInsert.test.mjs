// Add stop's place in a route (v2/ui/routeInsert.js): the fewest extra metres, never behind the active leg.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cheapestInsert } from '../ui/routeInsert.js';

const boat = { x: 0, z: 0 }, route = [{ x: 1000, z: 0 }, { x: 2000, z: 0 }, { x: 3000, z: 0 }];

test('a stop goes into the leg it lies beside', () => {
  assert.equal(cheapestInsert(boat, route, { x: 500, z: 50 }), 0);    // boat → w0
  assert.equal(cheapestInsert(boat, route, { x: 1500, z: 50 }), 1);   // w0 → w1
  assert.equal(cheapestInsert(boat, route, { x: 2500, z: -50 }), 2);  // w1 → destination
});

test('a stop past the destination still goes before it (the destination stays last)', () => {
  assert.equal(cheapestInsert(boat, route, { x: 3500, z: 0 }), 2);
});

test('while sailing, the legs behind her are not offered; the active leg starts at the boat', () => {
  const b = { x: 1800, z: 0 };   // on leg 1 (w0 → w1), w0 astern
  assert.equal(cheapestInsert(b, route, { x: 500, z: 0 }, 1), 1);
  assert.equal(cheapestInsert(b, route, { x: 1900, z: 30 }, 1), 1);
  assert.equal(cheapestInsert(b, route, { x: 2600, z: 30 }, 1), 2);
});

test('an empty route has no place', () => {
  assert.equal(cheapestInsert(boat, [], { x: 1, z: 1 }), -1);
});
