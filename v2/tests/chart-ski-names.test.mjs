// The ski resorts' names at every zoom (pistes.js resortNames, resortLabels, onLand; chartModel.js layoutLabels): the whole-lake chart
// on a 1280 and a 1920 window (the menu's panel on the left) and a phone's small chart names every resort it can show, each on land
// (the real terrain under its glyphs), clear of the pins, the other names and each other; at the far zoom a resort's name wins over a
// town's, closer the lake's own names go first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutLabels, namesFor, chartView, zoomRange, clampView, FAR_NAMES } from '../ui/chart/chartModel.js';
import { resortNames, resortLabels, onLand, peakDx, PISTE } from '../ui/chart/pistes.js';
import { PISTE_BAKE } from '../ui/chart/pistesData.js';
import { WIDE, FAR } from '../ui/chart/ground.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { heightAt } from './helpers/ground.mjs';

const pins = listBirthplaces(CURRENT_WATERS, { all: true });
const FS = 15, measure = (n) => ({ w: String(n.text).length * FS * 0.62 + (n.peak ? 17 : 0), h: Math.ceil(FS * 1.4) });
const box = (L) => { const x0 = L.align === 'left' ? L.x : L.align === 'right' ? L.x - L.w : L.x - L.w / 2; return [x0, L.y - L.h / 2, x0 + L.w, L.y + L.h / 2]; };
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

// the chart's whole-lake layout at w x h with the panel's left inset: the lake's names, the resorts', the pins' marks kept clear
const FULL = { x0: FAR.box.x0 + FAR.fadeM, x1: FAR.box.x1 - FAR.fadeM, z0: FAR.box.z0, z1: FAR.box.z1 };   // a desktop's far ground (liveChart.js resortBox)
function wholeLake(w, h, left, { mpp: mpp0 = null, ground = FULL, fs = FS, far = false, meas = measure } = {}) {
  const ins = { left, right: 0, top: 0, bottom: 0 };
  const mpp = mpp0 ?? zoomRange(w, h, 'menu', undefined, ins).max, c = clampView({ cx: 0, cz: 0, mpp }, { w, h, size: 'menu', insets: ins, hold: true });
  const v = chartView({ ...c, w, h }), q = [0, 0];
  const keep = pins.map((p) => { v.toPx(p.x, p.z, q); return [q[0] - 8, q[1] - 8, q[0] + 8, q[1] + 8]; });
  const names = [...namesFor(pins), ...resortLabels(PISTE_BAKE, mpp, { box: ground, fs }), ...(far ? FAR_NAMES : [])];
  const lay = layoutLabels(names, (x, z, o) => v.toPx(x, z, o), meas, { w, h, left, mpp, keep, cx: c.cx, cz: c.cz, clear: onLand(heightAt, v) });
  return { v, mpp, keep, names, lay, shown: lay.filter((L) => L.shown) };
}
function checkClear(r, what) {
  const ski = r.shown.filter((L) => L.id.startsWith('ski-'));
  for (const L of ski) {
    const b = box(L);
    for (const k of r.keep) assert.ok(!hit(b, k), `${what}: ${L.id} clear of every pin`);
    for (const o of r.shown) if (o !== L) assert.ok(!hit(b, box(o)), `${what}: ${L.id} clear of ${o.id}`);
    for (let j = 0; j <= 4; j++) for (let i = 0; i <= 12; i++) {   // denser than the layout's own test: no glyph over the lake
      const [x, z] = r.v.toWorld(b[0] + ((b[2] - b[0]) * i) / 12, b[1] + ((b[3] - b[1]) * j) / 4);
      assert.ok(!(heightAt(x, z) < 0), `${what}: ${L.id} on land at (${Math.round(x)}, ${Math.round(z)})`);
    }
    // the peak tick on the resort's mountain: the spot it marks within its runs' box and the layout's slack
    const n = r.names.find((m) => m.id === L.id), B = n.box, tx = L.x - peakDx(FS, L.align === 'left' ? 'l' : 'r');
    const [x] = r.v.toWorld(tx, L.y);
    assert.ok(x > B.x0 - 600 && x < B.x1 + 600, `${what}: ${L.id}'s tick on its runs (${Math.round(x)} in ${B.x0}..${B.x1})`);
  }
  return ski.map((L) => L.id);
}

test('resortNames: every resort at every zoom, the whole lake included; past the drawn ground skipped', () => {
  for (const mpp of [2, 10, 39.2, 52.9, 160, 400]) assert.equal(resortNames(PISTE_BAKE, mpp).length, 6, `${mpp} m a pixel`);
  const lite = { x0: WIDE.box.x0 + WIDE.fadeM, x1: WIDE.box.x1 - WIDE.fadeM, z0: WIDE.box.z0, z1: WIDE.box.z1 };
  assert.deepEqual(resortNames(PISTE_BAKE, 160, lite).map((n) => n.id), ['ski-heavenly', 'ski-homewood', 'ski-diamond-peak', 'ski-northstar'], 'a phone: Palisades and Alpine Meadows lie on the paper past its far ground');
  for (const n of resortNames(PISTE_BAKE, 52.9)) assert.ok(n.kind === 'land' && n.cls === 'A' && n.side === (n.x < PISTE.lakeX ? 'w' : 'e'));
});

test('the whole lake on a 1280 x 800 window: all six resorts named, on land, clear of the pins and the other names', () => {
  const r = wholeLake(1280, 800, 300);
  assert.ok(r.mpp > 50, `the whole lake (${r.mpp} m a pixel)`);
  assert.deepEqual(checkClear(r, '1280').sort(), ['ski-alpine', 'ski-diamond-peak', 'ski-heavenly', 'ski-homewood', 'ski-northstar', 'ski-palisades']);
});

test('the whole lake on a 1920 x 1080 window: all six', () => {
  const r = wholeLake(1920, 1080, 300);
  assert.equal(checkClear(r, '1920').length, 6);
});

// the live chart's sprite widths at 15 px (the names that meet on the north-east shore), else the rough measure
const LIVE_W = { 'Incline Village': 129, 'Kings Beach': 104, 'Diamond Peak': 134, 'Washoe Lake': 108, 'Northstar': 105, 'Carson City': 104 };
const liveMeasure = (n) => (LIVE_W[n.text] ? { w: LIVE_W[n.text], h: Math.ceil(FS * 1.4) } : measure(n));
test('the whole lake on a 1280 and a 1920 window, the far ground\'s names too: Incline Village and Washoe Lake keep their names beside all six resorts', () => {
  for (const [w, h] of [[1280, 800], [1920, 1080]]) {
    const r = wholeLake(w, h, 300, { far: true, meas: liveMeasure }), ids = r.shown.map((L) => L.id);
    assert.equal(checkClear(r, `${w}`).length, 6, `${w}: all six resorts`);
    for (const id of ['n-incline', 'n-kings-beach', 'f-washoe']) assert.ok(ids.includes(id), `${w}: ${id} shown (${ids})`);
    const inc = r.shown.find((L) => L.id === 'n-incline'), b = box(inc);
    for (const k of r.keep) assert.ok(!hit(b, k), `${w}: Incline Village clear of every pin`);
    for (const o of r.shown) if (o !== inc) assert.ok(!hit(b, box(o)), `${w}: Incline Village clear of ${o.id}`);
    for (let j = 0; j <= 2; j++) for (let i = 0; i <= 8; i++) {
      const [x, z] = r.v.toWorld(b[0] + ((b[2] - b[0]) * i) / 8, b[1] + ((b[3] - b[1]) * j) / 2);
      assert.ok(!(heightAt(x, z) < 0), `${w}: Incline Village on land at (${Math.round(x)}, ${Math.round(z)})`);
    }
  }
});

test('a phone\'s whole lake (611 x 228 at 160 m a pixel, its far ground): the resorts that fit, Homewood and Heavenly, on land', () => {
  const lite = { x0: WIDE.box.x0 + WIDE.fadeM, x1: WIDE.box.x1 - WIDE.fadeM, z0: WIDE.box.z0, z1: WIDE.box.z1 };
  const r = wholeLake(611, 228, 0, { mpp: 160, ground: lite, fs: 17 });
  const ids = checkClear(r, 'phone');
  assert.ok(ids.includes('ski-homewood') && ids.includes('ski-heavenly'), `${ids}`);
});

test('the layout\'s clear test decides: a resort whose every spot is over the water never shows', () => {
  const v = chartView({ cx: -3331, cz: -14050, mpp: 52.9, w: 1280, h: 800 });
  const lay = layoutLabels(resortLabels(PISTE_BAKE, 52.9), (x, z, o) => v.toPx(x, z, o), measure, { w: 1280, h: 800, left: 300, mpp: 52.9, clear: (n) => !n.resort });
  assert.equal(lay.filter((L) => L.shown).length, 0);
});

test('priority: at the far zoom a resort\'s name wins a clash with a town\'s; closer the town keeps its place', () => {
  const H = PISTE_BAKE.resorts.find((r) => r.id === 'heavenly');
  const town = { id: 'n-town', text: 'Stateline', x: H.x, z: H.z, cls: 'A', kind: 'land', align: 'left', dx: peakDx(FS, 'l') };
  const run = (mpp) => {
    const v = chartView({ cx: H.x, cz: H.z, mpp, w: 1280, h: 800 });
    const lay = layoutLabels([town, ...resortLabels(PISTE_BAKE, mpp)], (x, z, o) => v.toPx(x, z, o), measure, { w: 1280, h: 800, mpp, cx: H.x, cz: H.z });
    return Object.fromEntries(lay.map((L) => [L.id, L.shown]));
  };
  const far = run(52.9);
  assert.equal(far['ski-heavenly'], true); assert.equal(far['n-town'], false);
  const near = run(10);
  assert.equal(near['n-town'], true, 'closer: the lake\'s and the towns\' names first');
});
