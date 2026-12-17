// The sun's rays (render/sunRays.js): the strength rule for a frame, the low sun's deck read, the deck's gaps, and the policy row that builds
// them (desktop and tablet by default; ?rays=0 off; never a phone).
import test from 'node:test';
import assert from 'node:assert/strict';
import { RAYS, raysStrength, raysGaps, raysLow, raysNearWater } from '../render/sunRays.js';
import { createFeatures } from '../../src/core/features.js';
import { profileOf, readFacts, forcedOf } from '../../src/core/profile.js';
import { DEVICES } from '../../tests/helpers/devices.mjs';

const BROKEN = 0.55;   // a broken deck: gaps to shine through

test('raysStrength: a low sun shows them, fading in at the horizon and out as it climbs; none at midday, at night or with no deck drawn', () => {
  assert.equal(raysStrength({ elevDeg: 8 }), RAYS.gain);
  assert.equal(raysStrength({ elevDeg: 60 }), 0, 'midday');
  assert.equal(raysStrength({ elevDeg: -5 }), 0, 'night');
  assert.equal(raysStrength({ elevDeg: 8, deckOn: false }), 0, 'no deck drawn');
  const sunrise = raysStrength({ elevDeg: 0.5 }), golden = raysStrength({ elevDeg: 25 });
  assert.ok(sunrise > 0 && sunrise < raysStrength({ elevDeg: 2.5 }), `fading in at the horizon (${sunrise})`);
  assert.ok(golden > 0 && golden < RAYS.gain, `fading out as the sun climbs (${golden})`);
});

test('raysLow: the low sun reads the deck near the eye under 3° (dawn at 2.5°), not at the dusk\'s 7.4°; its beam takes lowGain', () => {
  assert.equal(raysLow(2.5), 1, 'dawn');
  assert.equal(raysLow(7.4), 0, 'dusk');
  assert.ok(raysLow(4.5) > 0 && raysLow(4.5) < 1, 'between');
  assert.equal(raysStrength({ elevDeg: 2.5 }), RAYS.gain * RAYS.lowGain, 'the dawn beam');
  assert.ok(RAYS.lowGain > 0 && RAYS.lowGain < 1, 'under the higher sun\'s: the low beam points at the eye, and at its full strength it veiled the whole sunset in cream');
  assert.equal(raysStrength({ elevDeg: 7.4 }), RAYS.gain, 'the dusk beam as it was');
});

test('from the air the low sun has no rays (the held deck point fans into wedges over the lake); a boat keeps them, and so does a higher sun', () => {
  assert.equal(raysNearWater(4), 1, 'the boat\'s eye'); assert.equal(raysNearWater(450), 0, 'a glider over the lake');
  assert.ok(raysNearWater(100) > 0 && raysNearWater(100) < 1, 'easing out on the climb');
  assert.equal(raysStrength({ elevDeg: 1.6, eyeM: 450 }), 0, 'a quarter of an hour before the sunset, from 450 m');
  assert.equal(raysStrength({ elevDeg: 1.6, eyeM: 4 }), raysStrength({ elevDeg: 1.6 }), 'the same sun from the boat');
  assert.ok(raysStrength({ elevDeg: 1.6 }) > 0);
  assert.equal(raysStrength({ elevDeg: 8, eyeM: 450 }), RAYS.gain, 'a higher sun reads the deck where its ray meets it: at any height');
  const mid = raysStrength({ elevDeg: 4.5, eyeM: 450 }); assert.ok(mid > 0 && mid < raysStrength({ elevDeg: 4.5 }), 'between: fading');
});

test('raysGaps: a broken deck has gaps to shine through; a clear sky and an overcast have none', () => {
  assert.equal(raysGaps(BROKEN), 1);
  assert.equal(raysGaps(0), 0, 'a clear sky');
  assert.equal(raysGaps(1), 0, 'an overcast');
  assert.ok(raysGaps(0.2) > 0 && raysGaps(0.2) < 1, 'a few clouds: some');
});

test('raysStrength: in a storm only the clearing shows them, by its gold and less while it rains', () => {
  assert.equal(raysStrength({ elevDeg: 10, storm: 1, gold: 0 }), 0, 'the storm before the clearing');
  assert.equal(raysStrength({ elevDeg: 10, storm: 1, gold: 1 }), RAYS.gain, 'the clearing');
  assert.ok(raysStrength({ elevDeg: 10, storm: 1, gold: 1, rain: 0.5 }) < RAYS.gain, 'still raining');
  assert.equal(raysStrength({ elevDeg: -5, storm: 1, gold: 1 }), 0, 'a clearing after sunset');
});

test('raysStrength: ?rays= scales it, 0 turns it off', () => {
  assert.equal(raysStrength({ elevDeg: 8, k: 2 }), 2 * RAYS.gain);
  assert.equal(raysStrength({ elevDeg: 8, k: 0 }), 0);
});

const feature = (dev, flags = {}) => {
  const win = { ...DEVICES[dev], location: { search: '' } };
  const profile = { get: () => profileOf(readFacts(win), forcedOf(''), { gpu: 0 }), on: () => () => {} };
  return createFeatures({ profile, doc: null }).configure({ headless: false, flags }).feature('sunRays');
};

test('sunRays policy: on by default on a desktop and a tablet; off at ?rays=0 and on a phone, asked or not', () => {
  for (const dev of ['desktop', 'smallDesktop', 'touchLaptop', 'ipadTrackpad']) assert.equal(feature(dev).on, true, dev);
  assert.equal(feature('ipadTrackpad', { rays: '0.5' }).on, true, 'a tablet at half strength');
  assert.equal(feature('desktop', { rays: '0' }).on, false);
  assert.equal(feature('ipadTrackpad', { rays: 0 }).on, false, 'the parsed flag');
  for (const dev of ['iphoneTurned', 'androidSideways']) {
    assert.equal(feature(dev).on, false, `never a phone: ${dev}`);
    assert.equal(feature(dev, { rays: '1' }).on, false, `never a phone, even asked: ${dev}`);
  }
});
