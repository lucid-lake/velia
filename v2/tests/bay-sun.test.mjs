import test from 'node:test';
import assert from 'node:assert/strict';
import { WATER_DRAW_WGSL } from '../render/water.js';
import { CARD_DRAW_WGSL, TREE_LIGHT } from '../render/forest.js';
import { createSun } from '../sim/sun.js';
import { wgslScope } from './helpers/wgslEval.mjs';

for (const lite of [false, true]) {
  const source = WATER_DRAW_WGSL('', null, lite);
  test('ridge and hull attenuate direct light together and preserve sky, lite=' + lite, () => {
    const visibility = (local, west) => wgslScope(source, '@vertex fn vs').expr('o.ridgeSun = ', {
      waterSunVisibility: () => local, crestLit: () => west, p: 0, normalize: x => x, F: { sun: { xyz: 0 } },
    });
    assert.equal(visibility(1, 0), 0);
    assert.equal(visibility(0.5, 1), 0.5);
    const light = (ridgeSun, hullLight, sun = 1) => wgslScope(source, 'let direct = hullLight').lets(
      ['direct', 'transmission', 'eSky', 'eSun', 's', 'rCam', 'openSun', 'sunPerp'],
      { v: { ridgeSun }, hullLight, LIGHT: { sky: { rgb: 3 }, sun: { rgb: 8 } },
        sunDir: { y: 0.26 }, Rg: 1, F: { sky: { x: 10, z: 1 }, storm: { y: 1 } },
        cloudSunAt: () => sun, transAt: () => 1, raySphere: () => -1 });
    for (const [ridge, hull] of [[1, 1], [0, 1], [0.5, 0.25], [1, 0]]) {
      const v = light(ridge, hull);
      assert.equal(v.eSun, 8 * ridge * hull);
      assert.equal(v.sunPerp, 10 * ridge * hull);
      assert.equal(v.eSky, 3);
      const broken = light(ridge, hull, 0.5);
      assert.equal(broken.eSun, v.eSun / 2);
      assert.equal(broken.sunPerp, v.sunPerp / 2);
      assert.equal(broken.eSky, v.eSky);
    }
  });
  test('the terrain shadow fades at the light box margin, lite=' + lite, () => {
    const read = (x) => {
      const w = wgslScope(source, 'fn waterSunVisibility');
      w.lets(['edge', 'visible'], { lp: { x, y: 0, z: 0.5 }, ridge: { p: { y: 0 } },
        tRidge: 0, sRidge: 0, uv: 0, textureSampleCompareLevel: () => 0 });
      return w.expr('return ', {});
    };
    assert.equal(read(0), 0);
    assert.ok(Math.abs(read(-0.95) - 0.5) < 1e-5);
    assert.equal(read(1), 1);
  });
}

test('low sun opens the needle sky floor in shade and disables bounce at night, noon and in storms', () => {
  const source = CARD_DRAW_WGSL('', 1, 64, 64);
  const sun = createSun();
  const fill = (hour, visibility, storm = 0) => wgslScope(source, 'fn leeFill').expr('return ', {
    sunY: sun.sunAt(hour, {}).y, visibility, F: { storm: { x: storm } },
  });
  assert.equal(fill(19, 0, 1), 0);
  const floor = (hour, tsh, thin) => wgslScope(source, 'fn treeColor').lets(
    ['skyFloor'], { sideSky: fill(hour, tsh), thin }).skyFloor;
  assert.ok(floor(19, 0, 1) > TREE_LIGHT.skyFloor);
  for (const pose of [[19, 1, 1], [19, 0, 0], [13, 0, 1], [23, 0, 1]]) {
    assert.equal(floor(...pose), TREE_LIGHT.skyFloor);
  }
});
