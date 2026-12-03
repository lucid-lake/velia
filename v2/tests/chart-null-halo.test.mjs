// A cream (water) name has no rim: its ink pair carries halo null. The route's leg labels and a note's leader line must take that.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createNameGround, rimOf } from '../ui/chart/nameRoom.js';
import { legKey } from '../ui/chart/routeMap.js';
import { GROUND_INK } from '../ui/chart/ground.js';

const view = { mpp: 5, toPx: (x, z, o = [0, 0]) => { o[0] = x; o[1] = z; return o; }, toWorld: (x, y) => [x, y] };
const water = createNameGround(() => 0.05, { inkSamples: 0 });   // dark ground: the cream ink, no rim

test('a name on dark ground is cream with no rim (the pair every consumer must take)', () => {
  const k = water.inkForBox({ x: 10, y: 10, w: 40, h: 12, align: 'center' }, { id: 'a', x: 10, z: 10 }, view);
  assert.equal(k.ink, GROUND_INK.light); assert.equal(k.halo, null);
});

test('a note leader on a cream name takes the dark rim, not null (was: TypeError reading 0 of null)', () => {
  const k = water.inkForName({ x: 10, y: 10, w: 40, h: 12 }, { id: 'n', kind: 'water', x: 10, z: 10 }, view);
  assert.equal(k.halo, null);
  assert.deepEqual(rimOf(k), GROUND_INK.dark);
  assert.deepEqual(rimOf({ ink: GROUND_INK.dark, halo: [1, 2, 3] }), [1, 2, 3]);
});

test('a route leg label sprite key takes a null halo (was: TypeError reading join of null)', () => {
  assert.doesNotThrow(() => legKey('0.16 nm', 2, GROUND_INK.light, null));
  assert.notEqual(legKey('x', 1, GROUND_INK.light, null), legKey('x', 1, GROUND_INK.light, GROUND_INK.dark));
});
