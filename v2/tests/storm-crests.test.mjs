// A storm's whitecaps gather on the long waves' crests (render/water-surface.js capJ0Crest, the shader's twin of the same name):
// J0 is raised on a crest and lowered in a trough by the crest's weight less its mean over the sea, so a fair sea is untouched,
// the sea's mean J0 holds, and a crest breaks far more readily than a trough.
import test from 'node:test';
import assert from 'node:assert/strict';
import { SURF, SURF_WGSL, STORM_CREST_MEAN, capJ0Crest, capDensity } from '../render/water-surface.js';

const HS = 0.8, J0 = 0.62;
// a seeded Gaussian sea (η / Hs with σ 0.25): Box-Muller over a small LCG, so the mean is checked by a method apart from the module's
function* sea(n, seed = 7) {
  let s = seed;
  const u = () => { s = (s * 1664525 + 1013904223) >>> 0; return (s + 0.5) / 4294967296; };
  for (let i = 0; i < n; i++) yield HS * 0.25 * Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u());
}

test('no storm: J0 is the fair sea\'s at every height', () => {
  for (const eta of [-0.6, -0.2, 0, 0.2, 0.5, 0.9]) assert.equal(capJ0Crest(J0, eta, HS, 0), J0);
});

test('a full storm: the sea\'s mean J0 holds (the share of the sea white stays the wind\'s), and J0 rises with the crest', () => {
  let s = 0, n = 0;
  for (const eta of sea(200000)) { s += capJ0Crest(J0, eta, HS, 1); n++; }
  assert.ok(Math.abs(s / n - J0) < 2e-4, `the mean J0 ${(s / n).toFixed(5)} against ${J0}`);
  let prev = -Infinity;
  for (let z = -0.8; z <= 0.8; z += 0.05) { const j = capJ0Crest(J0, z * HS, HS, 1); assert.ok(j >= prev - 1e-12, `J0 never falls with the height (η / Hs ${z.toFixed(2)})`); prev = j; }
});

test('a full storm: a 12 m fold breaks on a long crest and stays clear in a trough', () => {
  const [, z1, shift] = SURF.stormCrest;
  const crest = capJ0Crest(J0, z1 * HS, HS, 1), trough = capJ0Crest(J0, -0.25 * HS, HS, 1);
  assert.ok(crest - trough > 0.9 * shift, `J0 on the crest over the trough's by ${(crest - trough).toFixed(3)} (shift ${shift})`);
  // a fold just short of the fair J0: solid on the crest, nothing in the trough
  const jS = J0 + 0.005;
  assert.equal(capDensity(jS, 1, 1, J0), 0, 'the fair sea: no cap');
  assert.ok(capDensity(jS, 1, 1, crest) > 0.9, 'on the storm\'s crest: a solid cap');
  assert.equal(capDensity(jS, 1, 1, trough), 0, 'in the storm\'s trough: none');
});

test('the shader carries the JS numbers', () => {
  const m = SURF_WGSL.match(/const SU_SCREST = vec4f\(([^)]*)\)/);
  assert.ok(m, 'SU_SCREST in the WGSL');
  const v = m[1].split(',').map(Number);
  SURF.stormCrest.forEach((x, i) => assert.ok(Math.abs(v[i] - x) < 1e-3, `stormCrest[${i}]`));
  assert.ok(Math.abs(v[3] - STORM_CREST_MEAN) < 1e-5, 'the mean');
});
