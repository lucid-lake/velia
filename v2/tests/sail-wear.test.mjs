// The player's sloop seen close from the Chase view (src/core/features.js sloopDetail; v2/render/boat/sailWear.js, v2/render/wake.js
// BOW_PEEL): the leech's flutter from the physics' trim and wind, the sails' record, the device policy, and that a phone's shaders are
// the ones it had (nothing compiled in). Behaviour: the modules' output.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { leechFlutter, sailW, LEECH } from '../render/boat/sailWear.js';
import { CLOTH_WGSL } from '../render/boat.js';
import { WAKE_READ_WGSL } from '../render/wake.js';
import { WAKE_SIZES } from '../sim/wake.js';
import { POLICIES } from '../../src/core/features.js';

const DEG = Math.PI / 180;
const at = (o) => leechFlutter({ aws: 9, aoa: 10 * DEG, fill: 1, ...o });

test('the leech: still in light air, buzzing as the apparent wind rises; capped', () => {
  assert.equal(at({ aws: 1 }).amp, 0, 'under the wind\'s ramp: no flutter');
  const a = [3, 5, 7, 9, 12].map((aws) => at({ aws }).amp);
  for (let i = 1; i < a.length; i++) assert.ok(a[i] >= a[i - 1], `amp rises with the wind ${a.map((x) => x.toFixed(3))}`);
  assert.ok(a[3] > 0.02 && a[3] <= LEECH.cap, `a fresh breeze ${a[3].toFixed(3)} m`);
  assert.ok(at({ aws: 20, aoa: 0, fill: 0 }).amp <= LEECH.cap + 1e-12, 'capped');
});

test('the leech: a hard-sheeted main (a high angle of attack) holds it, an eased one lets it go, a luffing one flaps it', () => {
  const eased = at({ aoa: 3 * DEG }).amp, hard = at({ aoa: 20 * DEG }).amp, luff = at({ aoa: 3 * DEG, fill: 0.2 }).amp;
  assert.ok(eased > hard * 1.5, `eased ${eased.toFixed(3)} vs sheeted ${hard.toFixed(3)}`);
  assert.ok(hard > 0, 'a sailed main\'s leech still moves sheeted hard');
  assert.ok(luff > eased, `luffing ${luff.toFixed(3)} over eased`);
  assert.equal(at({ aoa: -20 * DEG }).amp, hard, 'either tack');
  const f = [2, 6, 10, 40].map((aws) => at({ aws }).hz);
  assert.ok(f[0] < f[1] && f[1] < f[2] && f[3] === LEECH.hz[2], `the buzz quickens with the wind, capped ${f}`);
});

test('the sails\' record: the wear on, the main\'s leech from her top band, the jib\'s a third of it', () => {
  const pose = { apparentWind: { speed: 9 }, mainAoA: 18 * DEG, mainTopAoA: 4 * DEG, mainFill: 1, mainTopFill: 1, jibAoA: 4 * DEG, jibFill: 1 };
  const m = sailW(pose, true), j = sailW(pose, false);
  assert.equal(m.length, 20, 'the Model record\'s w (5 vec4)');
  assert.equal(m[0], 1); assert.equal(j[0], 1);
  assert.ok(Math.abs(m[1] - at({ aoa: 4 * DEG }).amp) < 1e-9, 'the top band\'s angle (the leech is up there)');
  assert.ok(Math.abs(j[1] - 0.35 * m[1]) < 1e-9);
  assert.ok(m[2] > 0 && m[3] === 0);
  assert.equal(sailW({}, true)[1], 0, 'no wind, no flutter');
});

test('the policy: a desktop and a tablet on, a phone off (a capture on); the flags', () => {
  const tier = (p, headless = false, flags = {}) => POLICIES.sloopDetail.tier(p, { headless, flags });
  assert.equal(tier({ form: 'desktop', gpu: 0 }), 'on');
  assert.equal(tier({ form: 'desktop', gpu: 3 }), 'on');
  assert.equal(tier({ form: 'tablet', gpu: 2 }), 'on');
  assert.equal(tier({ form: 'phone', gpu: 0 }), 'off');
  assert.equal(tier({ form: 'phone', gpu: 0, forced: true }, true), 'off', 'a capture forced to a phone');
  assert.equal(tier({ form: 'phone', gpu: 0 }, true), 'on', 'a capture');
  assert.equal(tier({ form: 'phone', gpu: 0 }, false, { sloopdetail: '1' }), 'on');
  assert.equal(tier({ form: 'desktop', gpu: 0 }, false, { sloopdetail: '0' }), 'off');
});

test('off (a phone): the cloth\'s and the water\'s wake shaders are the ones without the feature; on: they differ', () => {
  const fs = 'struct Frame { x: f32 }';
  assert.equal(CLOTH_WGSL(fs, '', false), CLOTH_WGSL(fs, ''));
  assert.notEqual(CLOTH_WGSL(fs, '', true), CLOTH_WGSL(fs, ''));
  for (const v of ['full', 'phone']) {
    const s = { ...WAKE_SIZES[v], creature: 0, vessel: 0 };
    assert.equal(WAKE_READ_WGSL(8, { ...s, broken: false }), WAKE_READ_WGSL(8, s), v);
    assert.notEqual(WAKE_READ_WGSL(8, { ...s, broken: true }), WAKE_READ_WGSL(8, s), v);
  }
});
