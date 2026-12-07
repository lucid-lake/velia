// The broken water at the player's lee bow seen from the Chase view (src/core/features.js brokenWater; v2/render/wake.js BOW_PEEL): the device
// policy, and that a phone's water shader is the one it had (nothing compiled in).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WAKE_READ_WGSL } from '../render/wake.js';
import { WAKE_SIZES } from '../sim/wake.js';
import { POLICIES } from '../../src/core/features.js';

test('the policy: a desktop and a tablet on, a phone off (a capture on); the flags', () => {
  const tier = (p, headless = false, flags = {}) => POLICIES.brokenWater.tier(p, { headless, flags });
  assert.equal(tier({ form: 'desktop', gpu: 0 }), 'on');
  assert.equal(tier({ form: 'desktop', gpu: 3 }), 'on');
  assert.equal(tier({ form: 'tablet', gpu: 2 }), 'on');
  assert.equal(tier({ form: 'phone', gpu: 0 }), 'off');
  assert.equal(tier({ form: 'phone', gpu: 0, forced: true }, true), 'off', 'a capture forced to a phone');
  assert.equal(tier({ form: 'phone', gpu: 0 }, true), 'on', 'a capture');
  assert.equal(tier({ form: 'phone', gpu: 0 }, false, { brokenwater: '1' }), 'on');
  assert.equal(tier({ form: 'desktop', gpu: 0 }, false, { brokenwater: '0' }), 'off');
});

test('off (a phone): the water\'s wake shader is the one without the feature; on: it differs', () => {
  for (const v of ['full', 'phone']) {
    const s = { ...WAKE_SIZES[v], creature: 0, vessel: 0 };
    assert.equal(WAKE_READ_WGSL(8, { ...s, broken: false }), WAKE_READ_WGSL(8, s), v);
    assert.notEqual(WAKE_READ_WGSL(8, { ...s, broken: true }), WAKE_READ_WGSL(8, s), v);
  }
});
