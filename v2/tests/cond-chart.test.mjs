// The conditions drawn the chart's way (v2/ui/chart/condChart.js): the marks' hours, the sun's arc, the names spread apart, the drag's
// landing mark, and the three strips' markup (one radio group each, the surface's own attribute on every choice).
import test from 'node:test';
import assert from 'node:assert/strict';
import { MARK_HOURS, MARK_NAMES, SUN, SKY, arcPoint, spreadMarks, pickNear, featherPath, skyHtml, weatherHtml, windHtml } from '../ui/chart/condChart.js';
import { WIND_LEVELS } from '../../src/ui/viewSwitch.js';

const IDS = ['dawn', 'midday', 'golden', 'night'];
const attr = (k, id) => `data-pc="${k}:${id}"`;

test('the four marks sit at the hours a pick puts the clock', () => {
  assert.deepEqual(MARK_HOURS, { dawn: 5.6, midday: 13, golden: 19.25, night: 22.5 });
  assert.equal(MARK_NAMES.golden, 'Golden');
});

test('the sun: on its arc between rise and set, highest at the middle of the day, on the horizon at night; 00 and 24 at the two ends', () => {
  const w = 288, noon = arcPoint((SUN.rise + SUN.set) / 2, w), early = arcPoint(SUN.rise + 1, w), night = arcPoint(23, w);
  assert.ok(noon.up && early.up && !night.up);
  assert.ok(noon.y < early.y && Math.abs(noon.y - (SKY.hz - SKY.amp)) < 1e-9, 'highest at midday');
  assert.equal(night.y, SKY.hz);
  assert.equal(arcPoint(0, w).x, SKY.pad); assert.equal(arcPoint(24, w).x, w - SKY.pad, '24 is the right end, not 00 again');
});

test('the names spread so none touch, inside the horizon, in order', () => {
  const cs = IDS.map((id) => arcPoint(MARK_HOURS[id], 288).x), ws = [48, 64, 60, 48];
  const at = spreadMarks(cs, ws, 0, 288, 6);
  for (let i = 0; i + 1 < at.length; i++) assert.ok(at[i + 1] - at[i] >= (ws[i] + ws[i + 1]) / 2 + 6 - 1e-6, `${IDS[i]} clear of ${IDS[i + 1]}`);
  assert.ok(at[0] - ws[0] / 2 >= 0 && at[3] + ws[3] / 2 <= 288, 'inside the ends');
  assert.deepEqual(spreadMarks([20, 200], [30, 30], 0, 288), [20, 200], 'apart already: unmoved');
});

test('a drag lands on the nearest mark', () => {
  const x = (h) => arcPoint(h, 288).x;
  assert.equal(pickNear(x(4), 288, IDS), 'dawn');
  assert.equal(pickNear(x(15.9), 288, IDS), 'midday');
  assert.equal(pickNear(x(17), 288, IDS), 'golden');
  assert.equal(pickNear(x(23.5), 288, IDS), 'night');
});

test('the fireworks\' burst is a mark where the strip draws it: a press on it is the show, not Night', () => {
  const x = (h) => arcPoint(h, 288).x, fw = 21 + 44 / 60, hours = { ...MARK_HOURS, fireworks: fw }, ids = [...IDS, 'fireworks'];
  assert.equal(pickNear(x(fw), 288, IDS), 'night', 'the four marks alone: the burst\'s hour lands on Night');
  assert.equal(pickNear(x(fw), 288, ids, SKY, hours), 'fireworks');
  assert.equal(pickNear(x(22.4), 288, ids, SKY, hours), 'night', 'Night keeps its own side');
  assert.equal(pickNear(x(19.5), 288, ids, SKY, hours), 'golden', 'Golden hour keeps its own side');
});

test('a feather has one barb per level', () => {
  assert.deepEqual([1, 2, 3, 4].map((n) => (featherPath(n).match(/l8\.4-2\.6/g) ?? []).length), [1, 2, 3, 4]);
});

test('the strips: one radio group each, every choice a radio with the surface\'s attribute and a name', () => {
  const sky = skyHtml({ times: [...IDS.map((id) => ({ id, name: id === 'golden' ? 'Golden hour' : id })), { id: 'fireworks', name: 'Fireworks' }], attr,
    fireworks: { label: 'Fireworks 21:44', time: '21:44' }, moon: [{ id: 'phase', name: "Tonight's moon" }, { id: 'full', name: 'Full moon' }] });
  assert.equal((sky.match(/class="mk"/g) ?? []).length, 4, 'four marks; the fireworks is not a mark');
  assert.match(sky, /aria-label="Golden hour">.*?<span>Golden<\/span>/, 'the short name shown, the full name read');
  assert.match(sky, /role="radiogroup" data-own-keys="arrows" aria-label="Time of day"/);
  assert.match(sky, /class="fw" data-pc="time:fireworks"[^>]*>Fireworks 21:44</);
  assert.match(sky, /aria-label="Moon"/);
  const wx = weatherHtml([{ id: 'clear', name: 'Clear' }, { id: 'fair', name: 'Fair' }, { id: 'storm', name: 'Storm' }], attr);
  assert.deepEqual([...wx.matchAll(/data-pc="([^"]+)"/g)].map((m) => m[1]), ['weather:clear', 'weather:fair', 'weather:storm']);
  const wind = windHtml(WIND_LEVELS, attr);
  assert.deepEqual([...wind.matchAll(/data-pc="([^"]+)"/g)].map((m) => m[1]), ['wind:1', 'wind:2', 'wind:3', 'wind:4']);
  assert.match(wind, /aria-label="Wind 2 · Moderate, 8–12 kn"/);
  assert.match(wind, /<b class="rg">8–12<\/b>/, 'the range in figures, no unit');
  assert.equal(skyHtml({ times: [{ id: 'dawn', name: '<b>' }], attr }).includes('<b>'), false, 'names are escaped');
});
