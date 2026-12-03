// Fannette Island's rock is a box no other name sits over (chartModel.js FANNETTE_BOX); the tea house's name stands round it (islandSpots).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FANNETTE_BOX as B, islandSpots } from '../ui/chart/chartModel.js';
import { heightAt } from './helpers/ground.mjs';

test('the box holds every land point of the island, on the shipped terrain', () => {
  let n = 0;
  for (let z = -120; z <= 220; z += 5) for (let x = -220; x <= 160; x += 5) if (heightAt(x, z) >= 0) { n++; assert.ok(x >= B.x0 && x <= B.x1 && z >= B.z0 && z <= B.z1, `land at ${x}, ${z} is in the box`); }
  assert.ok(n > 200, `the island's points (${n})`);
});
test('the tea house\'s name spots lie outside the rock at every zoom: east, west, north, south', () => {
  for (const mpp of [1.2, 2, 3]) {
    const [e, w, n, s] = islandSpots(mpp);
    assert.ok(2 + e[0] * mpp > B.x1 && 2 + w[0] * mpp < B.x0 && n[1] * mpp < B.z0 && s[1] * mpp > B.z1, `${mpp} m/px`);
  }
});

import { activeCorners } from '../ui/chart/chartModel.js';
test('a hunt\'s corners show only while it is on: the hub, or under way', () => {
  const cs = [{ id: 'a', hunt: 'h1', found: false }, { id: 'b', hunt: 'h1', found: true }, { id: 'c', hunt: 'h2', found: false }, { id: 'd', hunt: 'h3', found: true }, { id: 'e', hunt: 'h3', found: true }];
  assert.deepEqual(activeCorners(cs, 'play').map((c) => c.id), ['a', 'b'], 'under way: some found, not all');
  assert.deepEqual(activeCorners(cs, 'hub').length, 5, 'the hub shows every cup\'s');
  assert.deepEqual(activeCorners([], 'play'), []);
});
