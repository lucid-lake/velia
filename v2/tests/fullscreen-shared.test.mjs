// One Full screen state for every Full button (the top bar's and the map's): sharedFullscreen gives one instance per document, so a toggle
// from either is heard by both, and the browser leaving (Esc) is heard too. A fake document stands in for the browser's Fullscreen API.
import test from 'node:test';
import assert from 'node:assert/strict';
import { sharedFullscreen, createFullscreen } from '../../src/ui/fullscreen.js';

function fakeDoc({ api = true } = {}) {
  const L = {}, d = { fullscreenElement: null,
    addEventListener: (t, f) => { (L[t] ??= new Set()).add(f); }, removeEventListener: (t, f) => L[t]?.delete(f),
    fire: (t) => { for (const f of L[t] ?? []) f(); } };
  d.documentElement = {}; 
  if (api) {
    d.documentElement.requestFullscreen = function () { d.fullscreenElement = d.documentElement; d.fire('fullscreenchange'); return Promise.resolve(); };
    d.exitFullscreen = () => { d.fullscreenElement = null; d.fire('fullscreenchange'); return Promise.resolve(); };
  }
  return d;
}
test('sharedFullscreen: one instance per document; a toggle from one button is heard by the other; Esc too', () => {
  const doc = fakeDoc();
  const bar = sharedFullscreen(doc), map = sharedFullscreen(doc);
  assert.equal(bar, map, 'the same instance');
  assert.notEqual(sharedFullscreen(fakeDoc()), bar, 'another document, another instance');
  const seenBar = [], seenMap = [];
  bar.on((a) => seenBar.push(a)); map.on((a) => seenMap.push(a));
  assert.equal(map.active(), false);
  map.toggle();
  assert.equal(bar.active(), true); assert.deepEqual(seenBar, [true]); assert.deepEqual(seenMap, [true]);
  bar.toggle();
  assert.equal(map.active(), false); assert.deepEqual(seenMap, [true, false]);
  map.toggle(); doc.exitFullscreen();   // the browser leaves on Esc
  assert.equal(bar.active(), false); assert.deepEqual(seenBar, [true, false, true, false]);
});
test('sharedFullscreen: unsupported where the API is missing (iPhone), so a button hides', () => {
  const f = sharedFullscreen(fakeDoc({ api: false }));
  assert.equal(f.supported(), false);
  assert.equal(f.toggle(), false);
  assert.equal(typeof createFullscreen, 'function');
});
