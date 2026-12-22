import test from 'node:test';
import assert from 'node:assert/strict';
import { registerTonemaps } from '../render/tonemaps.js';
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

test('switching sample count selects the same depth path for the shader, layout and scene pass', () => {
  for (const desk of [true, false]) {
    const registered = new Map();
    const reg = { shader: (_, text) => text, add: (name, desc) => registered.set(name, desc) };
    const layouts = new Map([[1, 'depth'], [4, 'ms-depth']]);
    const needsContact = registerTonemaps({
      reg, inGroup: (_, run) => run(), msaa: 4, desk, stormOn: desk, rainbowOn: desk,
      spray: true, format: 'bgra8unorm', layouts, liteLayout: 'color',
    });
    assert.equal(registered.size, desk ? 4 : 2);
    assert.equal(registered.get('tonemap-none').layout, 'color');
    for (const n of [4, 1]) {
      assert.equal(needsContact(n), desk && n === 4);
      for (const mode of desk ? TONEMAP_MODES : ['plain']) {
        const entry = registered.get(mode === 'bow' ? 'tonemap' : 'tonemap-' + mode);
        const { layout, fragment } = typeof entry === 'function' ? entry(n) : entry;
        const depth = mode === 'bow' || needsContact(n);
        assert.equal(layout, depth ? layouts.get(n) : 'color');
        assert.equal(fragment.module.includes('var tDepth:'), depth);
        assert.equal(fragment.module.includes('texture_depth_multisampled_2d'), depth && n > 1);
      }
    }
  }
});
