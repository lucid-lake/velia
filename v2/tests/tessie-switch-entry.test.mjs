// Her player under the activity switch (v2/engine/activitySwitch.js): T is never hers (the switch owns it, in Sail and as her), and the
// switch's entry works any time in play: the glide down to her where she shows herself near the boat, else she is placed off the boat as
// the menu's Dive in places her. The old "Tessie's up." line is gone. Behaviour only.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTessiePlayer } from '../living/tessiePlayer.js';
import { createTessie, TESSIE } from '../sim/tessie.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { steadyWind } from '../../src/sim/boat.js';

const mk = (tag = 'div') => { const kids = {}; return { tagName: tag.toUpperCase(), dataset: {}, style: {}, hidden: false, children: [], innerHTML: '',
  addEventListener() {}, removeEventListener() {}, setAttribute() {}, removeAttribute() {}, toggleAttribute() {}, hasAttribute() { return false; },
  appendChild(c) { return c; }, prepend() {}, append() {}, after() {}, before() {}, replaceChildren() {}, insertBefore(c) { return c; }, remove() {}, matches() { return false; }, setPointerCapture() {}, getBoundingClientRect() { return { left: 0, top: 0, width: 0, height: 0, right: 0, bottom: 0 }; },
  querySelector(s) { return (kids[s] ??= mk()); }, querySelectorAll() { return []; }, classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } } }; };
function page() {
  const keys = {};
  globalThis.addEventListener = (t, f) => { (keys[t] ??= []).push(f); }; globalThis.removeEventListener = () => {};
  globalThis.document = { createElement: (t) => mk(t), getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], body: mk('body'), head: mk('head'), documentElement: mk('html'), activeElement: null, addEventListener() {}, removeEventListener() {} };
  const wind = { pattern: null, base: { dirDeg: 200, speedMs: 6 }, setLevel() { return 1; }, sample(x, z, t) { const v = steadyWind(6, 200)(x, z, t); return { vx: v.vx, vz: v.vz }; } };
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -40, wind, headless: true });
  const sim = createTessie({ seed: 1, depthAt: () => 40 });
  const plugin = { sim, render: { ready: true }, playing: false, revenge: null, boatFor: null, playDip: 1 };
  const P = createTessiePlayer({ plugin, B, depthAt: () => 40, touch: () => false, veil: () => {}, storage: null });
  const press = (code) => { const e = { code, repeat: false, stopped: false, preventDefault() {}, stopImmediatePropagation() { e.stopped = true; } }; for (const f of keys.keydown ?? []) f(e); return e; };
  return { B, sim, P, press };
}
const done = () => { delete globalThis.document; delete globalThis.addEventListener; delete globalThis.removeEventListener; };

test('T is not hers: her keys pass it on in Sail and as her (the activity switch takes it)', () => {
  try {
    const { P, press } = page();
    assert.equal(press('KeyT').stopped, false); assert.equal(P.as, 'boat');
    assert.equal(P.become('menu').ok, true); assert.equal(P.as, 'tessie');
    assert.equal(press('KeyT').stopped, false, 'as her too');
    assert.equal(P.as, 'tessie', 'T does not hand the boat back by itself');
  } finally { done(); }
});

test('the switch\'s entry: the glide to her where she shows herself near the boat, else placed off the boat (no sighting needed)', () => {
  try {
    const { P, sim } = page();
    // she is under, out of sight: T still enters, as the menu's Dive in does
    const r = P.become('swap');
    assert.equal(r.ok, true); assert.equal(r.entry, 'menu'); assert.equal(P.as, 'tessie');
  } finally { done(); }
  try {
    const { P, sim, B } = page();
    const b0 = { x: B.state.x, z: B.state.z, heading: 0, speed: 0 }, view = { x: b0.x, z: b0.z + 20, yaw: 0, hHalf: 0.6 };
    sim.now(11, { boat: b0, view });   // a sighting now (?tessie=now)
    for (let t = 0; t < 40 && !P.pill; t += 1 / 30) { sim.step(1 / 30, { playing: true, boat: b0, view }); P.step(1 / 30); P.camera(1 / 30, { pos: [b0.x, 3, b0.z + 20], target: [b0.x, 1, b0.z], fov: 55 }); }
    assert.ok(P.pill, 'she shows herself near the boat');
    const r = P.become('swap');
    assert.equal(r.ok, true); assert.equal(r.entry, 'swap', 'the glide down to her');
  } finally { done(); }
});
