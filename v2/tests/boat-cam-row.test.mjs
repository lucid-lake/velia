// Setup › Screen › chase camera (v2/ui/boatCamRow.js): close by default, far the view before; its own stored key; the URL lights its
// camera for the load until a pick; the boat sim follows a change at once (v2/sim/boat.js setBoatCam, as main.js wires it).
import test from 'node:test';
import assert from 'node:assert/strict';
import { boatCamSettings, mountBoatCamRow, BOAT_CAM_ROW } from '../ui/boatCamRow.js';
import { boatCamMode, BOAT_VIEW, BOAT_VIEW_CLOSE } from '../sim/camTilt.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { steadyWind } from '../../src/sim/boat.js';
import { parseV2Flags } from '../engine/flags.js';

function el(tag) {
  const e = { tagName: tag, children: [], dataset: {}, attrs: {}, listeners: {},
    setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; },
    insertBefore(c) { this.children.push(c); return c; }, appendChild(c) { this.children.push(c); return c; }, remove() { this.removed = true; },
    addEventListener(k, f) { this.listeners[k] = f; }, removeEventListener(k) { delete this.listeners[k]; },
    set innerHTML(h) { this._html = h; for (const m of h.matchAll(/data-bc="(\w+)"/g)) { const b = el('button'); b.dataset.bc = m[1]; b.closest = () => b; this.children.push(b); } },
    get innerHTML() { return this._html; },
    querySelectorAll(sel) { return sel === '[data-bc]' ? this.children.filter((c) => c.dataset.bc) : []; },
    querySelector() { return null; } };
  return e;
}
const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m }; };
const screenTab = () => {
  const tab = el('div'), hud = el('div'); hud.nextSibling = el('div');
  tab.querySelector = (sel) => (sel === '[data-set="hud"]' ? hud : sel === '[data-set="boatcam"]' ? (tab.children.find((c) => c.dataset.set === 'boatcam') ?? null) : null);
  return { root: { querySelector: (sel) => (sel === '#tp-set-screen' ? tab : null) }, tab };
};
const lit = (R) => R.buttons.find((b) => b.attrs['aria-checked'] === 'true')?.dataset.bc;

test('Setup › Screen › chase camera: close by default; far is remembered in its own key across a reload; once per card', () => {
  const store = memStore(), S = boatCamSettings(store);
  assert.equal(S.cam, null, 'none chosen'); assert.equal(boatCamMode({ stored: S.cam }), 'close', 'the default is close');
  const { root } = screenTab();
  const R = mountBoatCamRow(root, { settings: S, doc: { createElement: el } });
  assert.equal(R.row.dataset.set, 'boatcam');
  assert.match(R.row.innerHTML, /chase camera/);
  assert.deepEqual(R.buttons.map((b) => b.dataset.bc), ['close', 'far']);
  assert.equal(lit(R), 'close');
  R.row.listeners.click({ target: R.buttons[1], stopPropagation() {} });
  assert.equal(S.cam, 'far'); assert.equal(lit(R), 'far');
  assert.deepEqual(JSON.parse(store.getItem(BOAT_CAM_ROW.key)), { cam: 'far' });
  S.forget(); assert.equal(S.cam, 'far', 'read back after a reload');
  assert.equal(boatCamMode({ stored: S.cam }), 'far');
  R.row.listeners.click({ target: R.buttons[0], stopPropagation() {} });
  S.forget(); assert.equal(S.cam, 'close');
  assert.equal(S.set('nope'), 'close', 'a bad value is refused');
  assert.equal(mountBoatCamRow(root, { settings: S, doc: { createElement: el } }), null, 'once');
  const bad = memStore(); bad.setItem(BOAT_CAM_ROW.key, 'not json'); assert.equal(boatCamSettings(bad).cam, null, 'a broken value reads as none chosen');
});

test('the URL: ?boatcam=far and =close parse, win at the start and light the row until a pick', () => {
  assert.equal(parseV2Flags('?boatcam=far').boatcam, 'far');
  assert.equal(parseV2Flags('?boatcam=close').boatcam, 'close');
  assert.equal(parseV2Flags('').boatcam ?? null, null);
  const S = boatCamSettings(memStore()); S.set('close');
  const { root } = screenTab();
  const R = mountBoatCamRow(root, { settings: S, flag: 'far', doc: { createElement: el } });
  assert.equal(lit(R), 'far', 'the URL\'s camera for this load');
  R.row.listeners.click({ target: R.buttons[0], stopPropagation() {} });
  assert.equal(lit(R), 'close', 'a pick is the player\'s');
});

test('the boat sim follows the stored choice and a change, as main.js wires it', () => {
  const wind = { sample: (x, z, t) => { const v = steadyWind(9, 161)(x, z, t); return { vx: v.vx, vz: v.vz }; } };
  const S = boatCamSettings(memStore());
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -40, wind, flags: {} });
  B.setBoatCam(boatCamMode({ flag: null, stored: S.cam })); const off = S.listen((v) => B.setBoatCam(v));
  assert.equal(B.follow.dist, BOAT_VIEW_CLOSE.dist);
  S.set('far'); assert.equal(B.boatCam, 'far'); assert.equal(B.follow.dist, BOAT_VIEW.dist);
  S.set('close'); assert.equal(B.follow.dist, BOAT_VIEW_CLOSE.dist);
  off();
});
