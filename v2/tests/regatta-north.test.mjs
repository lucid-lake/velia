import test from 'node:test';
import assert from 'node:assert/strict';
import { regionDepths } from '../../tools/birthplace-check.mjs';
import { placeOf, placeCourse, placeHand, PLACE_RACES } from '../sim/racePlaces.js';
import { spectatorBoats } from '../regatta/spectators.js';

const id = 'wednesday-sail';
test('Tahoe City lays a standalone six-boat course outside the cups', () => {
  const r = placeCourse(id, 210), hand = placeHand(id);
  assert.equal(hand.place, id);
  assert.equal(hand.rivals, 5);
  assert.deepEqual(r.markIds, ['M1', 'M2']);
  assert.equal(PLACE_RACES.some(row => row.id === id), false);
});

test('Tahoe City marks, lines and spectators clear the shallow shelf and the race stays clear of anchored boats', async () => {
  const water = (await regionDepths())['tahoe-city'], boats = spectatorBoats(id);
  const { start, legs } = placeOf(id), { finish } = placeCourse(id, 210);
  const mid = start.a.map((x, i) => (x + start.b[i]) / 2);
  const route = [mid, ...legs.map(l => l.at), finish.centre];
  const lines = [[start.a, start.b], [finish.committee, finish.pin], ...route.slice(1).map((p, i) => [route[i], p])];
  assert.equal(boats.length, 3);
  for (const boat of boats) {
    assert.ok(boat.docked && boat.spectator);
    assert.ok(water.depthAt(boat.x, boat.z) >= 6);
  }
  for (const [a, b] of lines) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    for (const boat of boats) {
      const x = boat.x - a[0], z = boat.z - a[1];
      const t = Math.max(0, Math.min(1, (x * dx + z * dz) / (dx ** 2 + dz ** 2)));
      assert.ok(Math.hypot(x - dx * t, z - dz * t) >= 110, boat.id);
    }
    const n = Math.ceil(Math.hypot(dx, dz) / 4);
    for (let i = 0; i <= n; i++) {
      const x = a[0] + dx * i / n, z = a[1] + dz * i / n;
      assert.ok(water.depthAt(x, z) >= 3, 'depth at ' + [x, z]);
    }
  }
});
