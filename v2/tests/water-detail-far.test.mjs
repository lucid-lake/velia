// waterDetail's variation gain filtered by the footprint (render/water.js W2, w2Gain, W2_MEAN, w2FarShare): near the eye each
// pixel keeps the point's gain; where a pixel spans the noise's cells it takes the lake's mean, so a far row's roughness no
// longer depends on where in the noise its centre falls (a camera's heave moved it and re-rolled the far waterline).
import test from 'node:test';
import assert from 'node:assert/strict';
import { W2, w2Gain, W2_MEAN, w2FarShare } from '../render/water.js';

test('the share of the mean: none near the eye, all of it past W2.far, monotone between', () => {
  assert.equal(w2FarShare(0), 0);
  assert.equal(w2FarShare(W2.far[0]), 0);
  assert.equal(w2FarShare(W2.far[1]), 1);
  assert.equal(w2FarShare(1000), 1);
  let prev = 0;
  for (let fp = W2.far[0]; fp <= W2.far[1]; fp += 2) { const s = w2FarShare(fp); assert.ok(s >= prev); prev = s; }
  assert.ok(W2.far[1] < W2.scale[1], 'the mean is reached before a pixel spans one cell of the finest noise');
});

test('the gain stays in its clamp and W2_MEAN holds on another stretch of lake (within 5 %)', () => {
  const m1 = [0, 0, 0, 0], m2 = [0, 0, 0, 0]; let n = 0;
  for (let i = 0; i < 200; i++) for (let j = 0; j < 200; j++) {
    const g = w2Gain(i * 83.7 + 12000, j * 81.1 - 9000);
    for (let k = 0; k < 4; k++) { assert.ok(g[k] >= W2.clamp[0] && g[k] <= W2.clamp[1]); m1[k] += g[k]; m2[k] += g[k] * g[k]; }
    n++;
  }
  for (let k = 0; k < 4; k++) {
    assert.ok(Math.abs(m1[k] / n - W2_MEAN.g[k]) <= 0.05 * W2_MEAN.g[k], `E[g] cascade ${k}: ${m1[k] / n} vs ${W2_MEAN.g[k]}`);
    assert.ok(Math.abs(m2[k] / n - W2_MEAN.g2[k]) <= 0.05 * W2_MEAN.g2[k], `E[g²] cascade ${k}: ${m2[k] / n} vs ${W2_MEAN.g2[k]}`);
  }
});

test('a far row\'s moment gain no longer moves with a small shift of its centre (the heave), a near pixel\'s is the point\'s', () => {
  // the 85 m tile's moment gain at the centres of 40 far rows along a view (one row a 400 m footprint) and the same rows
  // 30 m further (a heave of a few cm moves a far row's centre that much at grazing)
  const gain2 = (x, z, fp) => { const g = w2Gain(x, z)[1], s = w2FarShare(fp); return g * g * (1 - s) + W2_MEAN.g2[1] * s; };
  let rawMax = 0, farMax = 0;
  for (let r = 0; r < 40; r++) {
    const d = 500 + r * 400, x = 0.6 * d, z = -0.8 * d, x2 = 0.6 * (d + 30), z2 = -0.8 * (d + 30);
    rawMax = Math.max(rawMax, Math.abs(gain2(x, z, 0) - gain2(x2, z2, 0)));
    farMax = Math.max(farMax, Math.abs(gain2(x, z, 400) - gain2(x2, z2, 400)));
  }
  assert.ok(rawMax > 0.3, `the unfiltered gain² jumps between the two (${rawMax.toFixed(3)})`);
  assert.equal(farMax, 0);
  const g = w2Gain(120, -340)[1];
  assert.equal(gain2(120, -340, 5), g * g);
});
