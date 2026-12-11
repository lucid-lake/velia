// A storm's whitecaps break along the crests and live in the foam map (render/water-surface.js stormCapDensity and
// crestStretch, the shader's twins stormCapDens and crestStretch; render/web-ocean/foamMap.js injects them; render/water.js
// draws them from that memory alone): a fold breaks on a crest and never in a trough, the cells it is read through are drawn
// out along the crest, and the detail water draws no bare folds under a storm (they flickered as glitter).
import test from 'node:test';
import assert from 'node:assert/strict';
import { SURF, SURF_WGSL, SURF_FNS_WGSL, stormCapDensity, crestStretch, capDensity } from '../render/water-surface.js';
import { WATER_DRAW_WGSL, STORM_WATER } from '../render/water.js';
import { wgslStruct } from '../engine/uniforms.js';

const HS = 0.8, J0 = 0.62;
const [Z0, Z1, SHIFT, STRETCH] = SURF.stormCrest;

test('a fold just short of the fair J0 breaks on a crest and stays clear in a trough', () => {
  const jS = J0 + SHIFT - SURF.foamSpan;   // a fold a full span short of the raised J0
  assert.equal(capDensity(jS, 1, 1, J0), 0, 'the fair sea: no cap');
  assert.ok(stormCapDensity(jS, 1, 1, J0, Z1 * HS, HS) > 0.9, 'on a crest: a solid cap');
  for (const z of [-0.5, -0.1, 0, Z0]) assert.equal(stormCapDensity(J0 - 0.2, 1, 1, J0, z * HS, HS), 0, `η / Hs ${z}: no cap, however deep the fold`);
  let prev = -1;
  for (let z = Z0; z <= Z1 + 0.05; z += 0.05) { const d = stormCapDensity(jS, 1, 1, J0, z * HS, HS); assert.ok(d >= prev, `the cap grows up the crest (η / Hs ${z.toFixed(2)})`); prev = d; }
});

test('the crest band is the top of the sea: about a fifth of a Gaussian sea (σ = Hs / 4) can cap', () => {
  // the share of the sea with any crest weight, by the midpoint rule over ±5 σ
  let s = 0, w = 0;
  for (let i = 0; i < 4000; i++) { const z = (i + 0.5) / 4000 * 2.5 - 1.25, g = Math.exp(-0.5 * (z / 0.25) ** 2); s += g * (z > Z0 ? 1 : 0); w += g; }
  assert.ok(s / w > 0.1 && s / w < 0.25, `${(100 * s / w).toFixed(1)} % of the sea above the band's foot`);
});

test('the fold cells are read drawn out along the crest: the along-wind part kept, the across-wind part shrunk by the stretch', () => {
  assert.ok(STRETCH >= 2 && STRETCH <= 4, 'a cap a few times longer than it is deep');
  for (const deg of [0, 37, 90, 200, 311]) {
    const r = deg * Math.PI / 180, wx = Math.cos(r), wz = Math.sin(r);
    const a = crestStretch(5 * wx, 5 * wz, wx, wz), c = crestStretch(-5 * wz, 5 * wx, wx, wz);
    assert.ok(Math.hypot(a[0] - 5 * wx, a[1] - 5 * wz) < 1e-9, `${deg}°: along the wind unchanged`);
    assert.ok(Math.abs(Math.hypot(c[0], c[1]) - 5 / STRETCH) < 1e-9, `${deg}°: across the wind shrunk`);
    assert.ok(Math.abs(c[0] * wx + c[1] * wz) < 1e-9, `${deg}°: still across the wind`);
  }
});

test('the shader carries the JS numbers and twins', () => {
  const m = SURF_WGSL.match(/const SU_SCREST = vec4f\(([^)]*)\)/);
  assert.ok(m, 'SU_SCREST in the WGSL');
  m[1].split(',').map(Number).forEach((v, i) => assert.ok(Math.abs(v - SURF.stormCrest[i]) < 1e-3, `stormCrest[${i}]`));
  assert.match(SURF_FNS_WGSL + SURF_WGSL, /fn stormCapDens\(/);
  assert.match(SURF_FNS_WGSL + SURF_WGSL, /fn crestStretch\(/);
});

test('the detail water draws a storm\'s caps from the foam map alone; the water with no map keeps few, on the big crests', () => {
  const fs = wgslStruct();
  const detail = WATER_DRAW_WGSL(fs, null, false, null, true), plain = WATER_DRAW_WGSL(fs, null, false, null, false);
  assert.match(detail, /dens \*= 1\.0 - skB;/, 'the bare folds off under the storm');
  assert.match(detail, /dens = max\(dens, mix\(aged, capMem, skB\) \* v\.damp\.y\)/, 'the remembered caps on');
  assert.doesNotMatch(plain, /capMem/, 'no foam map: no remembered caps');
  assert.match(plain, new RegExp(`dens \\*= mix\\(1\\.0, ${STORM_WATER.capKeep.toFixed(2)} \\* smoothstep`), 'no foam map: the caps few, on the big crests');
});
