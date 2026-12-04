// A phone gets no fireworks at all: no show, no notes, no starbursts (src/core/features.js `fireworks` is off there, so the plug-in's
// chunk is never fetched and the plug-in list has no 'show.places' row to answer the chart).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeatures } from '../../src/core/features.js';
import { profileOf, readFacts, forcedOf } from '../../src/core/profile.js';
import { DEVICES } from '../../tests/helpers/devices.mjs';
import { FIREWORKS } from '../living/plugins/fireworks.js';
import { showNotes } from '../ui/chart/chartLenses.js';

const featuresOf = (dev, gpu) => {
  const win = { ...DEVICES[dev], location: { search: '' } };
  return createFeatures({ profile: { get: () => profileOf(readFacts(win), forcedOf(''), { gpu }), on: () => () => {} }, doc: null }).configure({ headless: false, flags: {} });
};

test('the fireworks feature is off on a phone and on on a tablet and a desktop', () => {
  for (const [dev, gpu] of [['iphoneTurned', 1], ['androidSideways', 2]]) assert.equal(featuresOf(dev, gpu).feature('fireworks').tier, 'off', dev);
  for (const [dev, gpu] of [['ipadTrackpad', 1], ['desktop', 0]]) assert.equal(featuresOf(dev, gpu).feature('fireworks').tier, 'on', dev);
});

test('on a phone the plug-in fetches no chunk, so it is not on and the chart gets no places', () => {
  const phone = featuresOf('iphoneTurned', 1), desk = featuresOf('desktop', 0);
  assert.equal(FIREWORKS.fetch(phone.feature), null);
  assert.ok(FIREWORKS.fetch(desk.feature) != null, 'a desktop fetches it');
  assert.equal(FIREWORKS.on({ chunks: { fireworks: null } }), false);
  assert.deepEqual(showNotes([]), [], 'no places: no notes (the day clock\'s places() answers [] without the plug-in)');
});
