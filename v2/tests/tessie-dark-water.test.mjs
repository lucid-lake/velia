// The outline aid under the water: by day the eye under the water sees her in plain view (no aid); at night or in a dark storm the
// water is too dark to see her in, so the aid stays on. The aid's line: her spine projected, hidden with no spine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { darkWater, paintGhost, DARK_WATER } from '../ui/tessieGhost.js';

test('by day, in a light storm and at dusk with the sun still up: she is seen, no aid', () => {
  assert.equal(darkWater({ sunDeg: 50, stormDark: 0 }), false);
  assert.equal(darkWater({ sunDeg: 20, stormDark: 0.3 }), false);
  assert.equal(darkWater({ sunDeg: 1, stormDark: 0 }), false);
});

test('at night (the moon up or not) and in a dark storm by day: the aid stays on under the water', () => {
  assert.equal(darkWater({ sunDeg: -12, stormDark: 0 }), true);
  assert.equal(darkWater({ sunDeg: -30, stormDark: 0 }), true);
  assert.equal(darkWater({ sunDeg: 40, stormDark: 0.8 }), true);
});

test('the edges: the sun just over and just under its line, the storm just under and just over its line', () => {
  assert.equal(darkWater({ sunDeg: DARK_WATER.sunDeg + 0.1 }), false);
  assert.equal(darkWater({ sunDeg: DARK_WATER.sunDeg - 0.1 }), true);
  assert.equal(darkWater({ sunDeg: 30, stormDark: DARK_WATER.stormDark - 0.01 }), false);
  assert.equal(darkWater({ sunDeg: 30, stormDark: DARK_WATER.stormDark + 0.01 }), true);
});

test('no light reading (the page passes none): treated as day', () => {
  assert.equal(darkWater(), false);
  assert.equal(darkWater({}), false);
});

// a fake overlay: the svg's hidden attribute and its two paths' attributes
function overlay() {
  const path = () => ({ a: {}, setAttribute(k, v) { this.a[k] = v; } });
  const o = path(), i = path();
  return { hidden: null, o, i, toggleAttribute(k, on) { if (k === 'hidden') this.hidden = on; }, querySelector: (s) => (s === '.o' ? o : i) };
}

test('her outline: one point every third spine point, as wide as her body at the eye\'s distance; no spine: hidden', () => {
  const N = 60, spine = new Float32Array(N * 8);
  for (let k = 0; k < N; k++) { spine[k * 8] = k * 0.5; spine[k * 8 + 1] = -4; spine[k * 8 + 2] = 0; }
  const project = (x, y, z) => [100 + 10 * x, 300 - y, 20];   // every point 20 m from the eye
  const gh = overlay();
  paintGhost(gh, spine, project, () => 600);
  assert.equal(gh.hidden, false);
  const pts = gh.o.a.d.split(/[ML]/).filter(Boolean);
  assert.equal(pts.length, N / 3);
  assert.equal(gh.o.a.d, gh.i.a.d, 'the mask\'s outer and inner lines are one path');
  assert.equal(gh.o.a['stroke-width'], (1.4 * 600 / 20).toFixed(1), 'her 1.4 m body at 20 m with a 600 px focal');
  assert.equal(gh.i.a['stroke-width'], (1.4 * 600 / 20 - 3).toFixed(1), 'a 1.5 px edge each side');
  paintGhost(gh, null, project, () => 600);
  assert.equal(gh.hidden, true);
});

test('her outline behind the eye (no point projects): hidden', () => {
  const gh = overlay();
  paintGhost(gh, new Float32Array(48 * 8), () => null, () => 600);
  assert.equal(gh.hidden, true);
});
