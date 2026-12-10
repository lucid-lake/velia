// Her entry at a chosen spot (the menu's Dive in, the chart's Dive in here, T where she is not shown): she is placed at the surface and the
// view starts on her there, in her default camera above the water. Before: she was laid 4.5 m down and rising, and the camera sat under the
// water with her for about 3 s, which read as a glide from somewhere else up to her. Behaviour only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTessiePlayer } from '../living/tessiePlayer.js';
import { createTessie } from '../sim/tessie.js';
import { placeHeld, PLACE } from '../ui/tessieCam.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { steadyWind } from '../../src/sim/boat.js';

const mk = (tag = 'div') => { const kids = {}; return { tagName: tag.toUpperCase(), dataset: {}, style: {}, hidden: false, children: [], innerHTML: '',
  addEventListener() {}, removeEventListener() {}, setAttribute() {}, removeAttribute() {}, toggleAttribute() {}, hasAttribute() { return false; },
  appendChild(c) { return c; }, prepend() {}, append() {}, after() {}, before() {}, replaceChildren() {}, insertBefore(c) { return c; }, remove() {}, matches() { return false; }, setPointerCapture() {}, getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; },
  querySelector(s) { return (kids[s] ??= mk()); }, querySelectorAll() { return []; }, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } }; };
function page() {
  globalThis.addEventListener = () => {}; globalThis.removeEventListener = () => {};
  globalThis.document = { createElement: (t) => mk(t), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], body: mk('body'), head: mk('head'), documentElement: mk('html'), activeElement: null, addEventListener() {}, removeEventListener() {} };
  const wind = { pattern: null, base: { dirDeg: 200, speedMs: 6 }, setLevel() { return 1; }, sample(x, z, t) { const v = steadyWind(6, 200)(x, z, t); return { vx: v.vx, vz: v.vz }; } };
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -40, wind, headless: true });
  const sim = createTessie({ seed: 1, depthAt: () => 40 });
  const plugin = { sim, render: { ready: true }, playing: false, revenge: null, boatFor: null, playDip: 1 };
  const P = createTessiePlayer({ plugin, B, depthAt: () => 40, touch: () => false, veil: () => {}, storage: null });
  return { B, sim, P };
}
const done = () => { delete globalThis.document; delete globalThis.addEventListener; delete globalThis.removeEventListener; };
// the page's frame order: the camera (placeCamera), then her sim and her player
function frames(P, sim, B, n, dt = 1 / 30) {
  const b0 = { x: B.state.x, z: B.state.z, heading: 0, speed: 0 }, out = [];
  for (let i = 0; i < n; i++) {
    const c = P.camera(dt, { pos: [b0.x, 3, b0.z + 20], target: [b0.x, 1, b0.z], fov: 42 });
    if (sim.state.nose) out.push({ eyeY: c.pos[1], eyeD: Math.hypot(c.pos[0] - sim.state.nose.x, c.pos[2] - sim.state.nose.z), noseDepth: P.ctl.state.nose });
    sim.step(dt, { playing: true, boat: b0 }); P.step(dt);
  }
  return out;
}

for (const entry of ['menu', 'chart']) {
  test(`${entry} entry: she starts at the surface and the first view of her is her camera above the water`, () => {
    try {
      const { P, sim, B } = page();
      const at = entry === 'chart' ? { x: B.state.x + 400, z: B.state.z - 300, heading: 1 } : null;
      assert.equal(P.become(entry, at).ok, true);
      const f = frames(P, sim, B, 20);
      assert.ok(f.length >= 15, 'she is drawn from the first frames');
      const first = f[1];   // the first frame after her first step (the frame before it still shows the boat's camera)
      assert.ok(first.noseDepth < 1.5, `her nose at the surface at once (${first.noseDepth.toFixed(2)} m down)`);
      assert.ok(first.eyeY > 1, `the eye above the water from the first frame (y ${first.eyeY.toFixed(2)} m)`);
      assert.ok(f.every((s) => s.eyeY > 1), `never under the water while she settles (min y ${Math.min(...f.map((s) => s.eyeY)).toFixed(2)} m)`);
      assert.ok(f.every((s) => s.eyeD < 25), `the eye stays behind her the whole time (max ${Math.max(...f.map((s) => s.eyeD)).toFixed(1)} m)`);
    } finally { done(); }
  });
}

test('T where she is not shown (placed off the boat as the menu places her): the same surface start', () => {
  try {
    const { P, sim, B } = page();
    const r = P.become('swap');
    assert.equal(r.entry, 'menu');
    const f = frames(P, sim, B, 10);
    assert.ok(f[1].noseDepth < 1.5 && f[1].eyeY > 1, `at the surface, the eye above it (${f[1].noseDepth.toFixed(2)} m, y ${f[1].eyeY.toFixed(2)} m)`);
  } finally { done(); }
});

test('placed while she was up somewhere else: the view starts behind her at the new spot, never a chase across the gap', () => {
  try {
    const { P, sim, B } = page();
    sim.ambush(B.state.x + 600, B.state.z + 500, 0, 1);   // a sighting of her own, far from the boat, her spine there
    for (let i = 0; i < 30; i++) sim.step(1 / 30, { playing: true, boat: { x: B.state.x, z: B.state.z, heading: 0, speed: 0 } });
    assert.equal(P.become('menu').ok, true);
    const f = frames(P, sim, B, 30);
    assert.ok(f.slice(1).every((s) => s.eyeD < 25), `the eye behind her from the first frame after her step (max ${Math.max(...f.slice(1).map((s) => s.eyeD)).toFixed(1)} m)`);
  } finally { done(); }
});

test('a sighting\'s own ambush (her chase) still rises from 4.5 m down', () => {
  const sim = createTessie({ seed: 1, depthAt: () => 40 });
  sim.ambush(0, 0, 0, 1);
  sim.step(1 / 30, { playing: true, boat: { x: 300, z: 0, heading: 0, speed: 0 } });
  assert.ok(sim.state.spine[1] < -4, `her nose deep at the start (${sim.state.spine[1].toFixed(2)} m)`);
});

test('the placed entry\'s hold: the boat\'s view held while her spine is far from the spot and the wait runs, let go when either ends', () => {
  const spot = { x: 100, z: 0, until: 1 + PLACE.waitS };
  assert.equal(placeHeld(spot, [0, 0, 0], 1), true, 'her spine 100 m off, the wait just begun');
  assert.equal(placeHeld(spot, [100 - PLACE.nearM + 1, 0, 0], 1), false, 'her spine just inside the near distance');
  assert.equal(placeHeld(spot, [100 - PLACE.nearM - 1, 0, 0], 1), true, 'her spine just outside it');
  assert.equal(placeHeld(spot, [0, 0, 0], 1 + PLACE.waitS), false, 'the wait over: let go wherever she is');
});
