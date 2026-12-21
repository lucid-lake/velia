import test from 'node:test';
import assert from 'node:assert/strict';
import { STEP_WGSL, STAR_WGSL } from '../render/fireworks.js';

test('the first visible frame seeds every sample in a recycled firework trail', () => {
  const step = STEP_WGSL(8, true);
  assert.match(step, /age >= 0\.0 && age - dt < burn/);
  const tolerance = Number(step.match(/age - dt <= ([\d.]+)/)?.[1]);
  // The same birth clock can round to opposite sides of the interval.
  const born = Math.fround(289);
  const residuals = [30, 60, 120, 144].map(fps => {
    const dt = Math.fround(1 / fps);
    const residual = Math.fround(born + dt) - born - dt;
    assert.ok(residual <= tolerance && tolerance < dt);
    return residual;
  });
  assert.ok(Math.min(...residuals) < 0 && Math.max(...residuals) > 0);
  assert.match(step, /hist\[i \* H8 \+ j\] = vec4f\(s.p.xyz, born\)/);
  assert.doesNotMatch(STEP_WGSL(8, false), /hist\[i \* H8/);
});

test('both ribbon endpoints reject history outside the current star lifetime', () => {
  const draw = STAR_WGSL('', 8, true);
  for (const q of ['q0', 'qb']) {
    assert.ok(draw.includes(q + '.w < born || ' + q + '.w > t'));
  }
});
