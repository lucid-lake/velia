import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrameUniforms } from '../engine/uniforms.js';
import { SURF_DEFAULT, SURF_BITS } from '../render/water-surface.js';
import { AIR_WATER } from '../render/waterAir.js';
import { BITS } from '../render/windWater.js';
import { dayWater } from '../render/waterDay.js';
import { dayFrame } from '../render/daylight.js';

function fair() {
  const U = createFrameUniforms();
  U.begin();
  U.set4('storm', 0, 1, 0, 0);
  U.set4('windfx', 0, 0, BITS.tex | BITS.gust | BITS.caps);
  U.set4('sun', -0.5, 0.5, 0);
  return U;
}

test('a single changing lighting or weather channel restores general shading', () => {
  const U = fair();
  assert.ok(dayFrame(U));
  for (const [name, count] of [['night', 4], ['storm', 4], ['rain', 4], ['mist', 2]]) {
    for (let i = 0; i < count; i++) {
      const p = U.layout.offsets[name] + i;
      const old = U.view[p];
      U.view[p] = 0.000001;
      assert.equal(dayFrame(U), false, name + i);
      U.view[p] = old;
    }
  }
  U.set4('windfx', 0, 0, 0);
  assert.equal(dayFrame(U), false);
});

test('water endpoints respect shore, cloud, starlight and surface controls', () => {
  const U = fair();
  const pick = (shore = false) => dayWater(U, SURF_DEFAULT, 0, 0, shore);
  const [lo, hi] = AIR_WATER.eye;
  U.set4('cam', 0, lo, 0);
  assert.equal(pick(true), 'water-day');
  const withoutAir = () => dayWater(U, SURF_DEFAULT & ~SURF_BITS.air, 0, 0, true);
  assert.equal(withoutAir(), 'water-day');
  assert.equal(dayWater(U, SURF_DEFAULT & ~SURF_BITS.foam, 0, 0, true), 'water');
  U.set4('cam', 0, lo + 0.01, 0);
  assert.equal(withoutAir(), 'water');
  assert.equal(pick(), 'water');
  U.set4('cam', 0, hi - 0.01, 0);
  assert.equal(pick(), 'water');
  U.set4('cam', 0, hi, 0);
  assert.equal(pick(true), 'water');
  assert.equal(pick(), 'water-air');
  assert.equal(dayWater(U, SURF_DEFAULT ^ SURF_BITS.air, 0, 0, false), 'water');
  assert.equal(dayWater(U, SURF_DEFAULT, 0, 0.01, false), 'water');
  assert.equal(dayWater(U, SURF_DEFAULT, 0.01, 0, false), 'water');
  U.set4('sun', 0.5, 0.5, 0);
  assert.equal(dayWater(U, SURF_DEFAULT, 0.01, 0, false), 'water-air');
});

test('overhead sun uses the simple wake path only while all extra effects are off', () => {
  const U = fair();
  U.set4('cam', 0, 800, 0);
  U.set4('sun', 0, 0.95, 0.3);
  U.set4('skyNoon', 1, 1, 0, 0);
  const pick = simple => dayWater(U, SURF_DEFAULT, 0, 0, false, { simple });
  assert.equal(pick(true), 'water-noon');
  assert.equal(pick(false), 'water-air');
  U.set4('skyNoon', 0.999, 1, 0, 0);
  assert.equal(pick(true), 'water-air');
  U.set4('skyNoon', 1, 1, 0, 0);
  U.set4('sun', -1, 0, 0);
  assert.equal(pick(true), 'water-air');
});
