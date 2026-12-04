// The islands are sensed from the terrain (chartNames.js senseIslands): land wholly ringed by the lake's water. On the shipped terrain that
// is Fannette Island alone; its box holds all its land, and a name on it (the tea house's) stands round the box at every zoom. A made-up
// island in a made-up lake gets the same box and spots with no id anywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createIslandScan, islandAt, islandSpots, buildNames } from '../ui/chart/chartNames.js';
import { EXTENT } from '../ui/chart/ground.js';
import { onLand } from '../ui/chart/pistes.js';
import { heightAt } from './helpers/ground.mjs';

const senseIslands = (h, box) => { const s = createIslandScan(h, box); s.step(); return s.islands; };   // at once
const ISLANDS = senseIslands(heightAt, EXTENT.box);
test('the lake has one island, Fannette, and its box holds every land point of it on the shipped terrain', () => {
  assert.equal(ISLANDS.length, 1, JSON.stringify(ISLANDS));
  const B = ISLANDS[0];
  assert.ok(islandAt(ISLANDS, 0, 0), 'the summit (0, 0) lies on it');
  let n = 0;
  for (let z = -120; z <= 220; z += 5) for (let x = -220; x <= 160; x += 5) if (heightAt(x, z) >= 0) { n++; assert.ok(x >= B.x0 && x <= B.x1 && z >= B.z0 && z <= B.z1, `land at ${x}, ${z} is in the box`); }
  assert.ok(n > 200, `the island's points (${n})`);
  assert.ok(B.x1 - B.x0 < 220 && B.z1 - B.z0 < 220, 'the box is the rock, not the bay');
});
test('a name on the island stands round its box at every zoom: east, west, north, south', () => {
  const B = ISLANDS[0];
  for (const mpp of [1.2, 2, 3]) {
    const [e, w, n, s] = islandSpots(B, mpp, 2, 0);
    assert.ok(2 + e[0] * mpp > B.x1 && 2 + w[0] * mpp < B.x0 && n[1] * mpp < B.z0 && s[1] * mpp > B.z1, `${mpp} m/px`);
  }
});

// a made-up lake 4 km square with a round island 100 m across at (1000, -500), and a shore spit that is not an island
const disk = (x, z) => (Math.hypot(x - 1000, z + 500) < 50 ? 3 : Math.abs(x) > 2000 || Math.abs(z) > 2000 || (x < -1500 && Math.abs(z) < 60) ? 5 : -20);
const BOX = { x0: -2400, z0: -2400, x1: 2400, z1: 2400 };
test('a synthetic island gets a box with no id: from its heights alone, sliced or at once', () => {
  const [B, ...more] = senseIslands(disk, BOX);
  assert.equal(more.length, 0, 'the spit joined to the shore is not an island');
  assert.ok(B.x0 < 950 && B.x0 > 930 && B.x1 > 1050 && B.x1 < 1070 && B.z0 < -550 && B.z1 > -450, JSON.stringify(B));
  const scan = createIslandScan(disk, BOX); let t = 0, slices = 0;
  while (!scan.step(1, () => t++)) slices++;   // a made-up clock: one tick a read, so a slice ends after the first row
  assert.ok(slices > 10, `sliced over ${slices} steps`);
  assert.deepEqual(scan.islands, [B]);
});
test('a place on a sensed island sets its name round the island, may stand over its water, and keeps the island clear', () => {
  const islands = senseIslands(disk, BOX);
  const rows = [{ id: 'pl-x', kind: 'place', name: 'Ruin', x: 1000, z: -500, zoomClass: 'C' }, { id: 'pl-y', kind: 'place', name: 'Pier', x: -1800, z: 0, zoomClass: 'C' }];
  const ns = buildNames({ rows, mpp: 2, pin: { H: 22, R: 7 }, startFs: 14, islands });
  const ruin = ns.find((n) => n.id === 'n-pl-x'), pier = ns.find((n) => n.id === 'n-pl-y');
  assert.ok(ruin.island && ruin.altPx.length === 3 && ruin.dx > 25, 'round the island: east first, then west, north, south');
  assert.ok(!pier.island && pier.dx === 9, 'a place on the shore: beside its mark');
  const view = { toWorld: (px, py) => [px, py] };
  assert.equal(onLand(() => -20, view)(ruin, [0, 0, 10, 10]), true, 'an island name may set over the water round it');
  assert.equal(onLand(() => -20, view)(pier, [0, 0, 10, 10]), false, 'a shore name may not');
});

import { activeCorners } from '../ui/chart/chartModel.js';
test('a hunt\'s corners show only while it is on: the hub, or under way', () => {
  const cs = [{ id: 'a', hunt: 'h1', found: false }, { id: 'b', hunt: 'h1', found: true }, { id: 'c', hunt: 'h2', found: false }, { id: 'd', hunt: 'h3', found: true }, { id: 'e', hunt: 'h3', found: true }];
  assert.deepEqual(activeCorners(cs, 'play').map((c) => c.id), ['a', 'b'], 'under way: some found, not all');
  assert.deepEqual(activeCorners(cs, 'hub').length, 5, 'the hub shows every cup\'s');
  assert.deepEqual(activeCorners([], 'play'), []);
});
