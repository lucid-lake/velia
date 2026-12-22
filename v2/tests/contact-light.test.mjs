import test from 'node:test';
import assert from 'node:assert/strict';
import { TONEMAP, TONEMAP_MODES } from '../render/shaders.js';
import { wgslStruct } from '../engine/uniforms.js';
import { lintWgsl } from '../engine/wgsl-lint.js';
import { SOLID_WGSL } from '../render/boat.js';
import { boatPlan, SOLID_UNDER_SWAPS, underTwin } from '../render/boatUnder.js';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';

test('desktop contact shading shares the rainbow depth binding and stays out of the light path', () => {
  for (const mode of TONEMAP_MODES) {
    for (const contact of [true, false]) {
      const shader = TONEMAP(4, mode, { contact, spray: true });
      assert.deepEqual(lintWgsl(shader, mode), []);
      assert.equal(shader.match(/var tDepth:/g)?.length ?? 0, Number(contact || mode === 'bow'));
      assert.equal(shader.includes('fn contactLight('), contact);
      assert.equal(shader.includes('fn lensResponse('), contact);
    }
  }
});

test('wet gunwales preserve the underwater variant of the solid hull', () => {
  const under = underTwin(SOLID_WGSL(wgslStruct()), SOLID_UNDER_SWAPS, boatPlan(DEFAULT_DIMS));
  assert.match(under, /col = underwaterU\(col, alb/);
  assert.deepEqual(lintWgsl(under, 'solid-under'), []);
});
