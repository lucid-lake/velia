// The land names rank by size and weight by place kind (chartNames.js RANK, nameRank): a town over a village or resort over a point; a start's name (14 px) the largest after the lake's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NAMES, FAR_NAMES } from '../ui/chart/chartModel.js';
import { nameRank, RANK } from '../ui/chart/chartNames.js';
import { resortNames } from '../ui/chart/pistes.js';
import { PISTE_BAKE } from '../ui/chart/pistesData.js';

const by = (id) => NAMES.find((n) => n.id === id);
test('towns outrank villages, villages outrank points, the far ground is the smallest', () => {
  const town = nameRank(by('n-tahoe-city')), village = nameRank(by('n-homewood')), point = nameRank(by('n-eagle-pt')), far = nameRank(FAR_NAMES[0]);
  assert.ok(town.fs[0] > village.fs[0] && village.fs[0] > point.fs[0] && point.fs[0] === far.fs[0], 'sizes step down');
  assert.ok(town.w > village.w, 'a town is heavier');
  assert.ok(point.ink < village.ink, 'a point is lighter in ink');
  assert.ok(town.fs[0] < 14 && town.fs[1] < 15, 'a start (14, 15 on touch) stays larger than a town');
});
test('a new row of a known place kind takes that kind\'s size with no code edit; every land and pond row has a kind', () => {
  assert.deepEqual(nameRank({ id: 'n-made-up', text: 'Newtown', place: 'town', kind: 'land' }), RANK.town);
  assert.deepEqual(nameRank({ id: 'whatever', place: 'point' }), RANK.point);
  assert.equal(nameRank({ id: 'n-made-up', kind: 'land' }), null, 'no kind: its class decides');
  for (const n of [...NAMES, ...FAR_NAMES, ...resortNames(PISTE_BAKE, 20)]) if (!n.lake && n.kind === 'land') assert.ok(RANK[n.place], `${n.id} has a place kind (${n.place})`);
  assert.deepEqual(nameRank(by('n-bay')), RANK.bay); assert.deepEqual(nameRank(by('n-fallen-leaf')), RANK.pond);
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
