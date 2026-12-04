// v1's Help list keeps its own guide (src/ui/homePages.js TUTORIALS): v2 dropped its guide for the Photobook, v1 at /classic/ did not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TUTORIALS, TUTORIALS_TOUCH, byHand } from '../src/ui/homePages.js';

test('v1 keeps its own guide list (src/ui/homePages.js), untouched', () => {
  assert.deepEqual(TUTORIALS.map((r) => r[0]), ['First sail', 'Hints', 'Wind lines', 'Sailor’s words', 'Every key']);
});


test('v1\'s guide: every line that names a key has a finger\'s words, which name none', () => {
  const KEYED = /\b(press|Space|Esc|Hold H)\b|^[A-Z] opens/;
  for (const [w, , d] of TUTORIALS) if (KEYED.test(d)) { assert.ok(TUTORIALS_TOUCH[w], w); assert.doesNotMatch(TUTORIALS_TOUCH[w].join(' '), KEYED); }
  assert.equal(byHand('Keys', 'Controls'), '<span class="hk-k">Keys</span><span class="hk-t">Controls</span>');
});
