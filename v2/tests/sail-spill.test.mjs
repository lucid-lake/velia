import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SOLID_WGSL, CLOTH_WGSL } from '../render/boat.js';
import { POST_WGSL } from '../render/fireworks.js';

test('deck, mainsail and nylon use the same local hatch and retain the daylight path', () => {
  for (const src of [SOLID_WGSL(''), CLOTH_WGSL(''), CLOTH_WGSL('', 'a')]) {
    assert.match(src, /deckIrradiance\(n, v.world\)/);
    assert.match(src, /F.sun.y >= 0.0\) \{ return sky;/);
    assert.match(src, /mix\(SH.nav\[0\].xyz, SH.nav\[1\].xyz,/);
    assert.match(src, /sky - ownNightLight\(n\) \* \(1.0 - spill\)/);
  }
});
test('each post variant takes its light from the live shell bank, excluding water', () => {
  for (const n of [1, 4]) for (const water of [true, false]) {
    const s = POST_WGSL('', n, water);
    assert.match(s, /U.bankPos\[k\]/);
    assert.match(s, /valid \* \(0.83 \* facing \+ through\)/);
    assert.match(s, /through = high \* max\(-incidence/);
    assert.match(s, /knee\(nearL .* \* g \* land;/);
    assert.ok(!s.includes('undefined'));
  }
});
