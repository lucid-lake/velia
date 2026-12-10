// The outline aid under the water: by day the eye under the water sees her in plain view (no aid); at night or in a dark storm the
// water is too dark to see her in, so the aid stays on. Behaviour only: the rule the player reads each frame.
import test from 'node:test';
import assert from 'node:assert/strict';
import { darkWater } from '../ui/tessieHud.js';

test('by day, in a light storm and at dusk with the sun still up: she is seen, no aid', () => {
  assert.equal(darkWater({ sunDeg: 50, stormDark: 0 }), false);
  assert.equal(darkWater({ sunDeg: 20, stormDark: 0.3 }), false);
  assert.equal(darkWater({ sunDeg: 1, stormDark: 0 }), false);
});

test('at night (the moon up or not) and in a dark storm by day: the aid stays on under the water', () => {
  assert.equal(darkWater({ sunDeg: -12, stormDark: 0 }), true);
  assert.equal(darkWater({ sunDeg: -30, stormDark: 0 }), true);
  assert.equal(darkWater({ sunDeg: 40, stormDark: 0.8 }), true);
});

test('no light reading: treated as day', () => {
  assert.equal(darkWater(), false);
});
