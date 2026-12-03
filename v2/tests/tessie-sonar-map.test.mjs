// Tessie's two dials swapped (2026-12-02): the SONAR in the left spot over Sail's chart ground, the dive dial in the right spot.
// The map's view (pure), the HUD asking for it at the sonar's own range (a ping's while it lasts), the plain glass without a chart,
// and the chartplotter's drawMap (the small chart's base, centred and turned as asked).
import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../../tests/helpers/dom-helm.mjs';
import { HUD, HUD_SPOTS, SONAR_MAP, sonarMapView, hudLayout } from '../ui/tessieHud.js';
import { activityRows } from '../engine/activities.js';

test('the swap: the sonar in the left spot, the dive dial in the right one (desktop and tablet); the registry says so', () => {
  assert.deepEqual({ ...HUD_SPOTS }, { left: '.tp-sonar.tp-rd', right: '.tp-dial.tp-rd' });
  const L = hudLayout({ w: 1280, h: 720 });
  assert.ok(L.sonar.left < L.depth.left && L.sonar.top === L.depth.top && L.sonar.size === L.depth.size, 'same sizes, mirrored');
  const T = hudLayout({ w: 1180, h: 820, tablet: true });
  assert.equal(T.sonar.left, T.depth.left); assert.ok(T.depth.top > T.sonar.top + T.sonar.size, 'a tablet: the depth dial under the sonar');
  assert.deepEqual(activityRows().find((r) => r.id === 'tessie').dials, { left: 'sonar', right: 'depth' });
});

test('the map\'s view: centred on her, her heading up, the sonar\'s range at the blips\' 54 px ring', () => {
  const her = { x: 120, z: -340, psi: 1.1 };
  const v = sonarMapView(her, HUD.sonar.rangeM, 176);
  assert.deepEqual(v, { x: 120, z: -340, rot: 1.1, rimM: 160, rimPx: 176 * 54 / 132, size: 176 });
  assert.equal(SONAR_MAP.ringPx, HUD.ping.R, 'the same ring the ping\'s blips use');
  assert.equal(sonarMapView(her, 480, 264).rimPx, 108, 'a ping\'s range at the ring of a 264 px dial');
});

function hud({ map } = {}) {
  installDom();
  return import('../ui/tessieHud.js').then(({ mountHud }) => {
    const root = document.createElement('div'); document.body.appendChild(root);
    const h = mountHud({ root, rpg: true, map });
    Object.defineProperty(h.el.sonar, 'clientWidth', { get: () => 176 });
    return h;
  });
}

test('the HUD asks for the map under the sonar at 10 Hz: her view, the ping\'s range while it lasts; data-map only when one drew', async () => {
  const calls = [];
  const h = await hud({ map: (cv, view) => { calls.push({ cv, view }); return true; } });
  const her = { x: 10, z: 20, psi: Math.PI / 2 };
  h.paint({ t: 1, her, boats: [] });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].cv, h.el.sonar.querySelector('canvas.mp'), 'its own canvas, under the sonar\'s svg');
  assert.deepEqual(calls[0].view, sonarMapView(her, 160, 176));
  assert.ok(h.el.sonar.hasAttribute('data-map')); assert.equal(h.el.sonar.dataset.mapM, '160'); assert.equal(h.el.sonar.dataset.mapRot, '90');
  assert.match(h.el.sonar.querySelector('.nn').getAttribute('transform'), /^translate\(7\.40 66\.00\)$/, 'north on the rim at her left when she heads east');
  h.paint({ t: 1.02, her, boats: [] });
  assert.equal(calls.length, 1, 'at the blips\' 10 Hz, not every frame');
  const ping = { rangeM: 480, at: 1.1, until: 9, has: () => false, found: 0, marks: [] };
  h.paint({ t: 1.2, her, boats: [], ping });
  assert.equal(calls.at(-1).view.rimM, 480, 'the ping rescales the map with the blips');
  assert.equal(h.el.sonar.querySelector('.fd').textContent, '0 FOUND', 'the ping\'s words unchanged');
});

test('no chart (or a map that cannot draw): the plain glass, as before', async () => {
  const a = await hud();
  a.paint({ t: 1, her: { x: 0, z: 0, psi: 0 }, boats: [] });
  assert.ok(!a.el.sonar.hasAttribute('data-map'));
  const b = await hud({ map: () => false });
  b.paint({ t: 1, her: { x: 0, z: 0, psi: 0 }, boats: [] });
  assert.ok(!b.el.sonar.hasAttribute('data-map'));
  const c = await hud({ map: () => { throw new Error('gone'); } });
  c.paint({ t: 1, her: { x: 0, z: 0, psi: 0 }, boats: [] });
  assert.ok(!c.el.sonar.hasAttribute('data-map'), 'a throwing map never breaks the sonar');
});

test('the chartplotter\'s drawMap: the canvas at the device ratio, the ground filled, the base turned and scaled as asked', async () => {
  installDom();
  globalThis.devicePixelRatio = 2;
  const { createChartplotter } = await import('../../src/ui/chartplotter.js');
  const cp = createChartplotter({ terrain: { heightAt: () => -20 }, boat: () => ({ x: 0, z: 0, heading: 0, sog: 0 }) });
  const cv = document.createElement('canvas');
  const rec = []; const g = cv.getContext('2d');
  for (const k of ['rotate', 'scale', 'fillRect']) { const f = g[k]; g[k] = (...a) => { rec.push([k, ...a]); return f?.(...a); }; }
  assert.equal(cp.drawMap(cv, { size: 0 }), false, 'no size: nothing');
  cp.drawMap(cv, sonarMapView({ x: 0, z: 0, psi: 0.5 }, 160, 176));
  assert.equal(cv.width, 352); assert.equal(cv.height, 352);
  assert.ok(rec.some((r) => r[0] === 'fillRect' && r[3] === 176), 'the chart\'s ground under everything');
  assert.equal(cp.stats().maps, 1);
  cp.dispose(); delete globalThis.devicePixelRatio;
});
