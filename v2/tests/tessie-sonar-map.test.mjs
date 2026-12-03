// Tessie's two dials swapped (2026-12-02): the SONAR in the left spot over Sail's chart map at the sonar's own scale, the dive dial in the right spot.
// The sonar's frame on the map (pure), the HUD fitting the sonar to the chart's scale and north-up turn, the place line and DPT,
// the plain glass without a chart, and the chartplotter's drawMap (the glance's scale, no boat layer).
import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../../tests/helpers/dom-helm.mjs';
import { HUD, HUD_SPOTS, SONAR_BOX, sonarFrame, framePt, depthText, hudLayout } from '../ui/tessieHud.js';
import { activityRows } from '../engine/activities.js';

const near = (a, b, e = 1e-6) => Math.abs(a - b) < e;

test('the swap: the sonar in the left spot, the dive dial in the right one (desktop and tablet); the registry says so', () => {
  assert.deepEqual({ ...HUD_SPOTS }, { left: '.tp-sonar.tp-rd', right: '.tp-dial.tp-rd' });
  const L = hudLayout({ w: 1280, h: 720 });
  assert.ok(L.sonar.left < L.depth.left && L.sonar.top === L.depth.top && L.sonar.size === L.depth.size, 'same sizes, mirrored');
  const T = hudLayout({ w: 1180, h: 820, tablet: true });
  assert.equal(T.sonar.left, T.depth.left); assert.ok(T.depth.top > T.sonar.top + T.sonar.size, 'a tablet: the depth dial under the sonar');
  assert.deepEqual(activityRows().find((r) => r.id === 'tessie').dials, { left: 'sonar', right: 'depth' });
});

test('the sonar fits the chart: her mark where the chart puts her, the range at its true radius, turned north-up by her heading', () => {
  const m = { rimM: 1600, up: 'north', ox: 87, oy: 81.78, size: 174 };
  const f = sonarFrame(m, HUD.sonar.rangeM, Math.PI / 2);
  assert.ok(near(f.cx, 66) && near(f.cy, 81.78 * 132 / 174), 'her mark at the chart\'s own spot (in the 132 box)');
  assert.ok(near(f.k * SONAR_BOX.ring, 66 * 160 / 1600), '160 m on the 1.6 km chart: a tenth of the rim');
  assert.ok(near(f.rot, 90), 'heading east: the sonar\'s ahead turned to the east');
  const [ax, ay] = framePt(f, 66, 66 - SONAR_BOX.ring);   // the sonar's "ahead" at its range
  assert.ok(near(ax, f.cx + 6.6) && near(ay, f.cy), 'a boat 160 m ahead sits 160 m east on the chart');
  assert.ok(near(sonarFrame(m, 300, 0).k * SONAR_BOX.ring, 66 * 300 / 1600), 'a ping\'s 300 m at its true radius too');
  assert.equal(sonarFrame({ ...m, up: 'head' }, 160, 1).rot, 0, 'a heading-up chart: the sonar unturned');
  assert.deepEqual(framePt(null, 10, 20), [10, 20], 'no chart: the sonar\'s own frame');
  assert.equal(depthText(6.42), '6.4'); assert.equal(depthText(61.4), '61', 'Sail\'s depth reading');
});

function hud({ map } = {}) {
  installDom();
  return import('../ui/tessieHud.js').then(({ mountHud }) => {
    const root = document.createElement('div'); document.body.appendChild(root);
    const h = mountHud({ root, rpg: true, map });
    Object.defineProperty(h.el.sonar, 'clientWidth', { get: () => 174 });
    return h;
  });
}
// the chart as drawMap answers: the scale, the turn and the spot asked for, the place line and the depth
const echo = (q) => ({ rimM: q.rimM, up: q.up, ox: q.size * q.at, oy: q.size * q.at, size: q.size, place: 'Off Fannette', depthM: 61.4 });

test('the HUD asks for Sail\'s chart under the sonar at the sonar\'s own scale and turn (as it always was), at 10 Hz; the place line, DPT', async () => {
  const calls = [];
  const h = await hud({ map: (cv, q) => { calls.push({ cv, q }); return echo(q); } });
  const her = { x: 10, z: 20, psi: Math.PI / 2 }, so = h.el.sonar;
  h.paint({ t: 1, her, boats: [{ id: 'a', kind: 'sail', x: 90, z: 20, heading: 0 }] });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].cv, so.querySelector('canvas.mp'), 'its own canvas, under the sonar\'s svg');
  assert.deepEqual(calls[0].q, { x: 10, z: 20, heading: Math.PI / 2, size: 174, rimM: 160 * 66 / 54, up: 'head', at: 0.5 }, '160 m at the sonar\'s 54 px ring, her heading up, centred');
  assert.ok(so.hasAttribute('data-map')); assert.equal(so.dataset.mapM, '196'); assert.equal(so.dataset.up, 'head');
  assert.equal(so.querySelector('.place').textContent, 'Off Fannette'); assert.equal(so.querySelector('.dep').textContent, '61');
  assert.equal(so.querySelector('.ov').getAttribute('transform'), 'translate(66.00 66.00) rotate(0.00) scale(1.0000) translate(-66 -66)', 'the sonar unmoved: the map fits it');
  const b = so.querySelector('.bls path'), m = /translate\(([-\d.]+) ([-\d.]+)\) rotate\((-?\d+)\)/.exec(b.getAttribute('transform'));
  assert.ok(Math.abs(+m[1] - 66) < 0.15 && Math.abs(+m[2] - (66 - 54 * 80 / 160)) < 0.15, `the boat 80 m ahead of her where the sonar always drew it (${m[1]}, ${m[2]})`);
  assert.equal(+m[3], -90, 'its glyph about her heading, as before');
  assert.match(so.querySelector('.nn').getAttribute('transform'), /^translate\(7\.40 66\.00\)$/, 'north on the rim at her left when she heads east');
  h.paint({ t: 1.02, her, boats: [] });
  assert.equal(calls.length, 1, 'at the blips\' 10 Hz, not every frame');
  h.paint({ t: 1.2, her, boats: [], ping: { rangeM: 300, at: 1.1, until: 9, has: () => false, found: 4, marks: [] } });
  assert.equal(so.dataset.rangeM, '300'); assert.equal(calls.at(-1).q.rimM, 300 * 66 / 54, 'the ping widens the map with the sonar');
  const fd = so.querySelector('.fd'), l2 = so.querySelector('.l2');
  assert.equal(fd.textContent, '4 FOUND'); assert.ok(+fd.getAttribute('y') < 40, 'N FOUND at the top inside the rim');
  assert.ok(Math.abs(+l2.getAttribute('x') - (66 - 54 + 2)) < 0.02 && Math.abs(+l2.getAttribute('y') - 69.5) < 0.02 && l2.style.textAnchor === 'start', 'the range on its ring\'s west edge');
  assert.ok(+so.querySelector('.tp1').getAttribute('width') > 0, 'on a dark plate');
});

test('a ping from HIDDEN over the map: N FOUND drops under the HIDDEN word, its plate clear of it', async () => {
  const h = await hud({ map: (cv, q) => echo(q) });
  const so = h.el.sonar, her = { x: 10, z: 20, psi: 0 };
  h.paint({ t: 1, her, boats: [], hidden: true, ping: { rangeM: 300, at: 0.9, until: 9, has: () => false, found: 12, marks: [] } });
  assert.equal(so.querySelector('.sw').textContent, 'HIDDEN');
  const tp = so.querySelector('.tp1'), top = +tp.getAttribute('y');
  const wordBottom = 132 * (0.125 + 0.07 * 1.0);   // .sw: top 12.5 %, 7cqw tall (cqw on the dial's own width)
  assert.ok(top >= wordBottom, `the plate starts under the word (${top.toFixed(1)} vs ${wordBottom.toFixed(1)} in the 132 box)`);
  assert.ok(+so.querySelector('.fd').getAttribute('y') < 50, 'still in the dial\'s top part');
  h.paint({ t: 1.2, her, boats: [], hidden: false, ping: { rangeM: 300, at: 0.9, until: 9, has: () => false, found: 12, marks: [] } });
  assert.ok(+so.querySelector('.fd').getAttribute('y') < 30, 'not hidden: N FOUND at the top as before');
});

test('no chart (or a map that cannot draw): the plain glass, as before', async () => {
  const a = await hud();
  a.paint({ t: 1, her: { x: 0, z: 0, psi: 0 }, boats: [] });
  assert.ok(!a.el.sonar.hasAttribute('data-map')); assert.equal(a.el.sonar.querySelector('.ov').getAttribute('transform'), '');
  const b = await hud({ map: () => null });
  b.paint({ t: 1, her: { x: 0, z: 0, psi: 0 }, boats: [] });
  assert.ok(!b.el.sonar.hasAttribute('data-map'));
  const c = await hud({ map: () => { throw new Error('gone'); } });
  c.paint({ t: 1, her: { x: 0, z: 0, psi: 0 }, boats: [] });
  assert.ok(!c.el.sonar.hasAttribute('data-map'), 'a throwing map never breaks the sonar');
});

test('the chartplotter\'s drawMap: the glance\'s scale and north-up, her spot where the boat mark goes, the canvas at the device ratio', async () => {
  installDom();
  globalThis.devicePixelRatio = 2;
  const { createChartplotter } = await import('../../src/ui/chartplotter.js');
  const glances = [];
  const cp = createChartplotter({ terrain: { heightAt: () => -20 }, boat: () => ({ x: 0, z: 0, heading: 0, sog: 0 }),
    glance: () => ({ rimM: 3200, up: 'north', place: 'Sail' }), mapGlance: (p) => { glances.push(p); return { rimM: 1600, up: 'north', place: 'Off Fannette', ringNm: 0.5, label: '½ nm' }; } });
  const cv = document.createElement('canvas');
  assert.equal(cp.drawMap(cv, { size: 0 }), null, 'no size: nothing');
  { const q = cp.drawMap(cv, { x: 5, z: 6, heading: 0.5, size: 174, rimM: 196, up: 'head', at: 0.5 }); assert.deepEqual([q.rimM, q.up, q.ox, q.oy], [196, 'head', 87, 87], 'the sonar\'s own scale, turn and centre when asked'); }
  const r = cp.drawMap(cv, { x: 5, z: 6, heading: 0.5, size: 174 });
  assert.equal(cv.width, 348); assert.equal(cv.height, 348);
  assert.deepEqual(glances.at(-1), { x: 5, z: 6, heading: 0.5 }, 'its own glance (Sail\'s zoom untouched)');
  assert.equal(r.rimM, 1600); assert.equal(r.up, 'north'); assert.equal(r.place, 'Off Fannette'); assert.equal(r.ox, 87); assert.ok(r.oy > 75 && r.oy < 87, 'her spot a little above the centre, as Sail\'s boat');
  assert.equal(r.depthM, 20, 'the chart\'s depth under her');
  assert.equal(cp.stats().maps, 2);
  cp.dispose(); delete globalThis.devicePixelRatio;
});
