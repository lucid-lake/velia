import test from 'node:test';
import assert from 'node:assert/strict';
import { LANDMARKS_WGSL, CONTACT } from '../render/landmarks.js';
import { phoneShader } from '../engine/phoneShader.js';

test('phone blended landmarks keep waterfall, foam, and contact shading without the opaque building materials', () => {
  const full = phoneShader(LANDMARKS_WGSL('', true));
  const blend = phoneShader(LANDMARKS_WGSL('', true, true));
  assert.equal(LANDMARKS_WGSL('', false, true), LANDMARKS_WGSL('', false));
  assert.ok(full.includes('fn litTea('));
  assert.doesNotMatch(blend, /litTea|weathered|fn valley\(|mxNoise3|TEA_NIGHT/);
  assert.ok(blend.length < full.length * 0.8);
  const common = (pattern) => {
    const match = full.match(pattern);
    assert.ok(match);
    assert.ok(blend.includes(match[0]), pattern.source);
  };
  common(/@vertex fn vs\([^]*?\n}/);
  common(/fn lit\([^]*?\n}/);
  common(/var n = normalize\(v.n\); if \(!ff\) \{ n = -n; }/);
  common(/if \(kind == 3u\) \{[^]*?alpha = 0.6;[^]*?length\(v.uv\)\)\);\n  }/);
  common(/lit\(p, n, A, v.b.w, v.pos.xy\);/);
  common(/let a = clamp\(alpha, 0.0, 1.0\); return vec4f\(col \* a, a\);/);
  assert.ok(blend.includes(`if (kind == ${CONTACT.kind}u) { col = vec3f(0.0); }`));
});
