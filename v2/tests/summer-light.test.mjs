import test from 'node:test';
import assert from 'node:assert/strict';
import { createWeatherState } from '../../src/sim/weather/state.js';
import { summerLight, summerGain } from '../sim/exposure.js';
import { DEFAULT_COVER } from '../sim/clouds.js';

test('direct summer light follows the sun, weather and camera depth', () => {
  const fair = createWeatherState();
  assert.equal(summerGain(0), 1);
  assert.equal(summerGain(1) * 6, 9.2);
  for (const cover of [0, DEFAULT_COVER]) {
    assert.equal(summerLight(72, cover, fair, 0), 1);
    for (const elevation of [-35, 0, 12, 28]) assert.equal(summerLight(elevation, cover, fair, 0), 0);
    assert.equal(summerLight(46.5, cover, fair, 0), 0.5);
    assert.equal(summerLight(72, cover, fair, 0.5), 0.5);
    assert.equal(summerLight(72, cover, fair, 2), 0);
    for (const field of ['dark', 'gold', 'rain']) {
      assert.equal(summerLight(72, cover, { ...fair, [field]: 0.45 }, 0), 0);
      assert.equal(summerLight(72, cover, { ...fair, [field]: 0.225 }, 0), 0.5);
    }
  }
  const ramp = Array.from({ length: 101 }, (_, i) => summerLight(72, i / 100, fair, 0));
  assert.equal(ramp[60], 0);
  for (let i = 1; i < ramp.length; i++) assert.ok(ramp[i] <= ramp[i - 1] && ramp[i - 1] - ramp[i] <= 0.051);
});
