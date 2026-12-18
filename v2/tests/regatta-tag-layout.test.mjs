import test from 'node:test';
import assert from 'node:assert/strict';
import { createTagLayout } from '../regatta/tagLayout.js';

test('the offscreen mark clears bottom controls without dropping off the viewport', () => {
  const L = createTagLayout();
  L.begin(844, 390, 58);
  L.block(640, 285, 844, 390);
  const edge = L.edge(832, 320, 120, 26);
  assert.deepEqual(edge, { x: 780, y: 268 });
  const boat = L.tag(780, 280, 70, 30);
  assert.ok(boat && boat.y <= 255);
});

test('the edge guide clears stacked plates and reserves its space for one frame only', () => {
  const L = createTagLayout();
  L.begin(390, 844, 160);
  L.block(0, 158, 140, 239);
  L.block(0, 246, 110, 290);
  assert.deepEqual(L.edge(10, 70, 120, 26), { x: 64, y: 307 });
  L.begin(390, 844, 58);
  assert.deepEqual(L.tag(64, 313, 120, 26), { x: 64, y: 313 });
  assert.deepEqual(L.tag(64, 72, 120, 26), { x: 64, y: 86 });
});

test('overfull HUDs hide unplaceable labels and keep uncluttered markers anchored', () => {
  const L = createTagLayout();
  L.begin(480, 220, 58);
  L.block(0, 50, 480, 220);
  assert.equal(L.edge(200, 190, 100, 28), null);
  assert.equal(L.tag(200, 190, 100, 28), null);
  L.begin(480, 220, 58);
  assert.deepEqual(L.edge(325, 110, 100, 26), { x: 325, y: 110 });
  assert.equal(L.tag(200, 180, 480, 22), null);
});
