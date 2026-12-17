// The measurement switch's layers (v2/engine/layers.js): one list the page, its sweep and the air budget share; a name the page reads
// that the list lacks throws (the air budget once dropped Tessie with every layer it measured, as she was not listed).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LAYERS, layerFilter } from '../engine/layers.js';
import { LAYERS as BUDGET } from '../../tools/lib/airBudget.mjs';

test('a list keeps the layers it names; none keeps all; an unlisted name throws', () => {
  const all = layerFilter(null), some = layerFilter(['water', 'tessie']);
  for (const l of LAYERS) assert.equal(all(l), true, l);
  assert.equal(some('tessie'), true); assert.equal(some('water'), true); assert.equal(some('forest'), false);
  assert.throws(() => all('nessie'), /not in engine\/layers.js/);
});

test('the air budget names the page\'s own list: dropping one layer keeps every other, Tessie and the air parts too', () => {
  assert.equal(BUDGET, LAYERS);
  for (const l of ['tessie', 'smoke', 'nearclouds', 'canopymap', 'airfloor', 'airdensity', 'airwater']) assert.ok(LAYERS.includes(l), l);
  const without = layerFilter(LAYERS.filter((l) => l !== 'smoke'));
  assert.equal(without('smoke'), false);
  for (const l of LAYERS.filter((x) => x !== 'smoke')) assert.equal(without(l), true, l);
});
