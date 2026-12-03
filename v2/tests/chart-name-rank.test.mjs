// The land names rank by size and weight (chartModel.js nameRank): a town over a village or resort over a point; a start's name (14 px) the largest after the lake's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAMES, FAR_NAMES, nameRank } from '../ui/chart/chartModel.js';

const by = (id) => NAMES.find((n) => n.id === id);
test('towns outrank villages, villages outrank points, the far ground is the smallest', () => {
  const town = nameRank(by('n-tahoe-city')), village = nameRank(by('n-homewood')), point = nameRank(by('n-eagle-pt')), far = nameRank(FAR_NAMES[0]);
  assert.ok(town.fs[0] > village.fs[0] && village.fs[0] > point.fs[0] && point.fs[0] === far.fs[0], 'sizes step down');
  assert.ok(town.w > village.w, 'a town is heavier');
  assert.ok(point.ink < village.ink, 'a point is lighter in ink');
  assert.ok(town.fs[0] < 14 && town.fs[1] < 15, 'a start (14, 15 on touch) stays larger than a town');
});
test('the lake, a start and a note keep their own sizes', () => {
  assert.equal(nameRank({ id: 'n-tahoe', lake: true }), null);
  assert.equal(nameRank({ id: 'n-bp-x', must: true, kind: 'water' }), null);
  assert.equal(nameRank({ id: 'n-sighting', note: true }), null);
});

import { DEEPEST } from '../ui/chart/chartModel.js';
import { heightAt } from './helpers/ground.mjs';
test('the deepest-point note stands on the lake bed\'s deepest water (over 490 m on the shipped grid), a water name', () => {
  assert.ok(-heightAt(DEEPEST.x, DEEPEST.z) > 490, `${-heightAt(DEEPEST.x, DEEPEST.z)} m`);
  assert.equal(DEEPEST.kind, 'water'); assert.match(DEEPEST.text, /^501 m/);
});
