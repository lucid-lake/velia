// The whole lake's pin names (chartNames.js buildNames: chartModel.js placeLabels, LAKE_NAME; layoutLabels): on a 1280 and a 1920 window (the menu's panel on the
// left) and a phone's small chart, every start's pin has its place's name beside it (Tahoe City, Sand Harbor, Zephyr Cove, Emerald Bay,
// South Lake Tahoe), clear of every pin, the resorts' names and each other; the lake's own name sits at the lake's middle.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildNames } from '../ui/chart/chartNames.js';
import { startPinSize } from '../ui/chart/startPin.js';
import { layoutLabels, chartView, zoomRange, clampView, buildPois, placeLabels, FAR_NAMES, NAMES, LAKE_NAME } from '../ui/chart/chartModel.js';
import { resortLabels, onLand } from '../ui/chart/pistes.js';
import { PISTE_BAKE } from '../ui/chart/pistesData.js';
import { WIDE, FAR } from '../ui/chart/ground.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { heightAt } from './helpers/ground.mjs';

const starts = listBirthplaces(CURRENT_WATERS);
const FS = 15, measure = (n) => (n.lake ? { w: String(n.text).length * 22 * 1.05, h: 31 } : { w: String(n.text).length * FS * 0.62 + (n.peak ? 17 : 0), h: Math.ceil(FS * 1.4) });
const box = (L) => { const x0 = L.align === 'left' ? L.x : L.align === 'right' ? L.x - L.w : L.x - L.w / 2; return [x0, L.y - L.h / 2, x0 + L.w, L.y + L.h / 2]; };
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const gap = (b, x, y) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3]));   // px from a point to a box
const kr = (r) => (r.harbour ? 10 : 8);   // a pin's own mark (liveChart.js: the harbour's ring the widest)
const FULL = { x0: FAR.box.x0 + FAR.fadeM, x1: FAR.box.x1 - FAR.fadeM, z0: FAR.box.z0, z1: FAR.box.z1 };
const LITE = { x0: WIDE.box.x0 + WIDE.fadeM, x1: WIDE.box.x1 - WIDE.fadeM, z0: WIDE.box.z0, z1: WIDE.box.z1 };

// the chart's whole-lake names as liveChart.js names() sets them: the place names first, a place's static name giving way to it
function wholeLake(w, h, left, { size = 'menu', ground = FULL, far = true, touch = false } = {}) {
  const ins = { left, right: 0, top: 0, bottom: 0 };
  const mpp = zoomRange(w, h, size, undefined, ins).max, c = clampView({ cx: 0, cz: 0, mpp }, { w, h, size, insets: ins, hold: true });
  const v = chartView({ ...c, w, h }), q = [0, 0];
  const rows = buildPois({ birthplaces: starts, current: 'fannette' }, { mode: 'entrance' });
  const keep = rows.map((r) => { v.toPx(r.x, r.z, q); const k = kr(r); return [q[0] - k, q[1] - k, q[0] + k, q[1] + k]; });
  // the ring marks (Tessie's lens: no teardrop pins), the names a start's place names (the real builder)
  const names = buildNames({ rows, mpp, overview: true, tessie: true, harbourR: 10, pin: startPinSize(touch), startFs: touch ? 15 : 14, near: far ? FAR_NAMES : [],
    resorts: resortLabels(PISTE_BAKE, mpp, { box: ground, fs: FS }) });
  const places = names.filter((n) => n.id.startsWith('n-place-'));
  const lay = layoutLabels(names, (x, z, o) => v.toPx(x, z, o), measure, { w, h, left, mpp, keep, cx: c.cx, cz: c.cz, clear: onLand(heightAt, v) });
  return { v, mpp, rows, keep, lay, shown: lay.filter((L) => L.shown), places };
}
function checkPins(r, what) {
  const q = [0, 0];
  for (const p of r.rows) {
    r.v.toPx(p.x, p.z, q);
    const near = r.shown.filter((L) => L.id.startsWith('n-place-') && gap(box(L), q[0], q[1]) < 50);
    assert.ok(near.length, `${what}: ${p.ref} (${p.name}) has its place's name within 50 px`);
  }
  for (const L of r.shown.filter((m) => m.id.startsWith('n-place-'))) {
    const b = box(L);
    for (const k of r.keep) assert.ok(!hit(b, k), `${what}: ${L.id} clear of every pin`);
    for (const o of r.shown) if (o !== L) assert.ok(!hit(b, box(o)), `${what}: ${L.id} clear of ${o.id}`);
  }
  return r.shown.filter((L) => L.id.startsWith('n-place-')).map((L) => L.text ?? r.places.find((n) => n.id === L.id).text).sort();
}

test('placeLabels: one name a place, the place\'s name, set off past its pins; the lit start\'s place first', () => {
  const rows = buildPois({ birthplaces: starts, current: 'fannette' }, { mode: 'entrance' });
  const pl = placeLabels(rows, 50, kr), by = Object.fromEntries(pl.map((n) => [n.text, n]));
  for (const t of ['Tahoe City', 'Sand Harbor', 'Zephyr Cove', 'Emerald Bay', 'South Lake Tahoe']) assert.ok(by[t], `a name for ${t}`);
  assert.equal(pl.length, new Set(rows.map((r) => r.place)).size, 'one name a place');
  assert.deepEqual(by['Emerald Bay'].pois.sort(), ['bp-fannette', 'bp-narrows']);
  assert.ok(by['South Lake Tahoe'].pois.includes('bp-harbour') && by['South Lake Tahoe'].short === 'South Lake');
  assert.ok(by['Emerald Bay'].lit && by['Emerald Bay'].pri < by['Tahoe City'].pri, 'the lit start\'s place first, in amber');
  assert.ok(pl.every((n) => n.pri < 0 && n.cls === 'A'), 'before every other name');
});

test('the whole lake on a 1280 x 800 and a 1920 x 1080 window: every pin named by its place, clear; the lake\'s name at its middle', () => {
  for (const [w, h] of [[1280, 800], [1920, 1080]]) {
    const r = wholeLake(w, h, 300);
    assert.ok(r.mpp > 30, `${w}: the whole lake (${r.mpp.toFixed(1)} m a pixel)`);
    assert.deepEqual(checkPins(r, String(w)), ['Emerald Bay', 'Sand Harbor', 'South Lake Tahoe', 'Tahoe City', 'Zephyr Cove']);
    const L = r.shown.find((m) => m.id === LAKE_NAME.id), c = r.v.toPx(LAKE_NAME.x, LAKE_NAME.z, [0, 0]);
    assert.ok(L, `${w}: the lake's name shows`);
    assert.ok(Math.hypot(L.x - c[0], L.y - c[1]) < 2, `${w}: at the lake's middle (${L.x.toFixed(0)}, ${L.y.toFixed(0)})`);
    assert.ok(heightAt(LAKE_NAME.x, LAKE_NAME.z) < 0, 'the middle is on the water');
    const freeMid = (300 + w) / 2;
    assert.ok(Math.abs(L.x - freeMid) < 0.12 * (w - 300) && Math.abs(L.y - h / 2) < 0.12 * h, `${w}: near the free chart's middle`);
  }
});

test('a phone\'s small chart (611 x 228, the whole lake): every pin named by its place, South Lake where the whole name has no room', () => {
  const r = wholeLake(611, 228, 0, { size: 'card', ground: LITE, far: false, touch: true });
  assert.ok(r.mpp > 100, `the whole lake (${r.mpp.toFixed(0)} m a pixel)`);
  const got = checkPins(r, 'phone');
  assert.equal(got.length, 5, got.join(', '));
  assert.ok(got.includes('South Lake') || got.includes('South Lake Tahoe'));
});

test('the lake\'s name: its own style flag, its alt spots on the water, tried nearest the free chart\'s middle', () => {
  const n = NAMES.find((m) => m.id === LAKE_NAME.id);
  assert.ok(n.lake && n.nearest && n.text === 'Lake Tahoe');
  for (const [x, z] of n.alt) assert.ok(heightAt(x, z) < 0, `alt (${x}, ${z}) on the water`);
  // a view of the south shore's water: the spot nearest its middle wins, not the first in the list
  const v = chartView({ cx: 3000, cz: -2500, mpp: 8, w: 900, h: 700 }), toPx = (x, z, o) => v.toPx(x, z, o);
  const [L] = layoutLabels([n], toPx, measure, { w: 900, h: 700, mpp: 8, cx: 3000, cz: -2500 });
  const [wx, wz] = v.toWorld(L.x, L.y);
  assert.ok(L.shown && Math.hypot(wx - 3050, wz + 2250) < 1, `the bay's mouth spot (${wx.toFixed(0)}, ${wz.toFixed(0)})`);
});
