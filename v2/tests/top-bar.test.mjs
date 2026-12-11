// The new top bar's pure parts (v2/ui/topBar.js): the flag, the pill's words, the compass, the fireworks' mark (the sun arc: cond-chart.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { condWords, compass8, BAR_ORDER, PARKED, fwMark, subRows } from '../ui/topBar.js';
import { SUN } from '../ui/chart/condChart.js';
import { SHOW_START_HOUR } from '../../src/features/timeRows.js';

test('the pill says the time and the wind as a sailor does', () => {
  const w = condWords({ hour: 14.3, kn: 14.6, fromDeg: 205 });
  assert.equal(w.time, '14:18');
  assert.equal(w.wind, '15 kn SW');
  assert.match(w.label, /^Conditions · 14:18 · 15 kn SW$/);
  assert.equal(condWords({ hour: 9.5 }).wind, '', 'no wind reading: the time alone');
  assert.equal(condWords({ hour: 9.5, kn: 8 }).wind, '8 kn', 'no direction: the speed alone');
  assert.equal(condWords({}).time, '');
});

test('compass8 rounds to the nearest of eight points, wrapping', () => {
  assert.deepEqual([0, 22, 23, 90, 180, 200, 270, 337, 338, 360, -45].map(compass8), ['N', 'N', 'NE', 'E', 'S', 'S', 'W', 'NW', 'N', 'N', 'NW']);
});

test('the order and the parked buttons', () => {
  assert.deepEqual(BAR_ORDER.sail, ['menu', 'fullscreen', 'photo', 'act', 'mode', 'views', 'cond'], 'Sail: Photo right after Full');
  assert.deepEqual(BAR_ORDER.cruise, ['menu', 'fullscreen', 'photo', 'act', 'mode', 'views', 'cond'], 'Cruise: Photo right after Full');
  for (const p of ['settings', 'sound', 'wind', 'weather', 'clock', 'take', 'locker']) assert.ok(PARKED.includes(p), p);
});

test('the sub-mode menu: the home first as Just sail, then its swap partner by its own name', () => {
  const R = subRows('sail', 'cruise');
  assert.deepEqual(R.map((r) => r.slice(0, 2)), [['sail', 'Just sail'], ['cruise', 'Cruise']]);
  assert.deepEqual(subRows('sail', null).map((r) => r[0]), ['sail'], 'no partner: the home alone');
  for (const r of R) assert.match(r[2], /<path|<circle/, `${r[0]}: an icon`);
  assert.notEqual(R[0][2], R[1][2], 'each its own icon');
});

test('the fireworks mark names the show\'s time, in the night after sunset', () => {
  const m = fwMark();
  assert.equal(m.time, '21:44');
  assert.equal(m.label, 'Fireworks 21:44');
  assert.ok(m.hour === SHOW_START_HOUR && m.hour > SUN.set, 'after sunset, at its hour');
});
