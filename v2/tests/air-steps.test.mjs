// The quality ladder's air steps (v2/engine/quality.js createAirSteps, createLadder's air): each from-above layer registers the one
// thing it can give up; the ladder gives them up in their order before it drops a level and takes them back, last first, before a
// level up. Behaviour only: the ladder is fed frames and its answers read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createAirSteps, createLadder, AIR_STEP_ORDER } from '../engine/quality.js';

const layer = (log, id, on = () => true) => ({ id, on, give: () => log.push(`give ${id}`), take: () => log.push(`take ${id}`) });

test('steps are given up in their order, only while live, and taken back last first', () => {
  const log = [], A = createAirSteps();
  let treesLive = false;
  A.register(layer(log, 'treeDensity', () => treesLive));
  A.register(layer(log, 'cars'));
  A.register(layer(log, 'canopyMap'));
  assert.equal(A.give(), 'cars'); assert.equal(A.give(), 'canopyMap');
  assert.equal(A.canGive, false, 'the trees are not live: never given'); assert.equal(A.give(), null);
  treesLive = true; assert.equal(A.give(), 'treeDensity');
  assert.equal(A.take(), 'treeDensity'); assert.equal(A.take(), 'canopyMap'); assert.equal(A.take(), 'cars');
  assert.equal(A.given, false); assert.equal(A.take(), null);
  assert.deepEqual(log, ['give cars', 'give canopyMap', 'give treeDensity', 'take treeDensity', 'take canopyMap', 'take cars']);
  assert.deepEqual(AIR_STEP_ORDER, ['cars', 'farForest', 'canopyMap', 'buildingRange', 'treeDensity']);
});

test('a step outside the order, or twice, throws; unregister drops it', () => {
  const A = createAirSteps();
  assert.throws(() => A.register(layer([], 'clouds')), /not one of/);
  const off = A.register(layer([], 'cars'));
  assert.throws(() => A.register(layer([], 'cars')), /twice/);
  off(); assert.equal(A.canGive, false);
});

// a settled ladder fed one-second windows of `ms` frames at full pixels, the governor at its floor
function run(ladder, ms, seconds, t0) {
  const out = [];
  for (let t = t0; t < t0 + seconds * 1000; t += 16) { const r = ladder.feed(ms, t, 1e6, true); if (r) out.push(r); }
  return out;
}
const settled = (air) => {
  const L = createLadder({ level: 0, pxAt: () => 1e6, air, warmMs: 0, settleMs: 100, cooldownMs: 0, calmWindows: 3 });
  L.feed(10, 0, 1e6, true); L.feed(10, 200, 1e6, true);   // settles at L0 on 10 ms
  return L;
};

test('a slow air scene gives up its air steps before the level, then the level; the calm gives them back in the reverse order', () => {
  const log = [], A = createAirSteps();
  A.register(layer(log, 'cars')); A.register(layer(log, 'farForest'));
  const L = settled(A);
  const slow = run(L, 40, 6, 1000);
  assert.deepEqual(slow.slice(0, 3).map((r) => [r.level, r.air ?? null]), [[0, { gave: 'cars' }], [0, { gave: 'farForest' }], [1, null]], 'cars, the far forest, then L1');
  assert.equal(slow[0].changed, false); assert.equal(slow[0].store, false, 'an air step is not a stored level');
  const calm = run(L, 4, 20, 10000);
  assert.deepEqual(calm.map((r) => [r.level, r.air ?? null]), [[0, null], [0, { took: 'farForest' }], [0, { took: 'cars' }]], 'L0, then the far forest, then the cars');
  assert.deepEqual(log, ['give cars', 'give farForest', 'take farForest', 'take cars']);
  assert.equal(A.given, false);
});

test('with no air steps the ladder steps the level as before', () => {
  const L = settled(null);
  const slow = run(L, 40, 3, 1000);
  assert.equal(slow[0].level, 1); assert.equal(slow[0].air, undefined);
});
