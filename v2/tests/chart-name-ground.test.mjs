// The names' ground and the map's controls (ground.js nameInk; chartModel.js layoutLabels' even and keep): a name takes the ink that
// reads on the ground under it; a pin's name moves to a spot whose ground one ink reads on (no heavier rim needed where it straddles
// deep water and pale land); and no name is laid out under the control column (the layers switch, + and −, the recentre chip).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nameInk, NAME_EVEN_C, GROUND_INK, groundLum } from '../ui/chart/ground.js';
import { layoutLabels, namesFor, chartView, zoomRange, clampView, buildPois, placeLabels, FAR_NAMES } from '../ui/chart/chartModel.js';
import { resortLabels, onLand } from '../ui/chart/pistes.js';
import { PISTE_BAKE } from '../ui/chart/pistesData.js';
import { WIDE, FAR } from '../ui/chart/ground.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { heightAt } from './helpers/ground.mjs';

const DEEP = groundLum(-120), LAND = groundLum(40), SHALLOW = groundLum(-0.5);

test('nameInk: cream on deep water, navy on land and the pale shallows; a name half on each reads on neither', () => {
  const w = nameInk(Array(15).fill(DEEP)), l = nameInk(Array(15).fill(LAND)), s = nameInk(Array(15).fill(SHALLOW));
  assert.deepEqual(w.ink, GROUND_INK.light); assert.ok(w.min >= NAME_EVEN_C, `deep water ${w.min.toFixed(2)}:1`);
  assert.deepEqual(l.ink, GROUND_INK.dark); assert.ok(l.min >= NAME_EVEN_C, `land ${l.min.toFixed(2)}:1`);
  assert.deepEqual(s.ink, GROUND_INK.dark); assert.ok(s.min >= NAME_EVEN_C, `shallows ${s.min.toFixed(2)}:1`);
  const mixed = nameInk([...Array(9).fill(DEEP), ...Array(6).fill(LAND)]);
  assert.ok(mixed.min < NAME_EVEN_C, `straddling ${mixed.min.toFixed(2)}:1`);
  // most of the name on land, a sliver on deep water: the land's ink (the capped mean, not one sample, decides)
  assert.deepEqual(nameInk([...Array(12).fill(LAND), ...Array(3).fill(DEEP)]).ink, GROUND_INK.dark);
});

test('layoutLabels even: a pin\'s name skips a straddling spot for one that reads; with none, the free spot that reads best', () => {
  const v = chartView({ cx: 0, cz: 0, mpp: 1, w: 800, h: 600 }), toPx = (x, z, o) => v.toPx(x, z, o), measure = () => ({ w: 80, h: 16 });
  const pin = { id: 'n', text: 'Pin', x: 0, z: 0, cls: 'A', kind: 'water', dx: 10, dy: 0, align: 'left', altPx: [[0, 20, 'center'], [0, -20, 'center'], [-10, 0, 'right']] };
  const at = (L) => [Math.round(L.x - 400), Math.round(L.y - 300), L.align];
  // the right of the pin straddles (1.6:1), below it reads (4:1)
  const score1 = (n, b) => (b[1] > 300 ? 4 : b[0] >= 400 ? 1.6 : 2);
  const [a] = layoutLabels([pin], toPx, measure, { w: 800, h: 600, mpp: 1, even: score1, evenMin: 3 });
  assert.ok(a.shown); assert.deepEqual(at(a), [0, 20, 'center'], 'below, where one ink reads');
  // no spot reads at 3:1: the best of them (left of the pin, 2.4:1), not the first
  const score2 = (n, b) => (b[2] <= 400 ? 2.4 : 1.5);
  const [c] = layoutLabels([pin], toPx, measure, { w: 800, h: 600, mpp: 1, even: score2, evenMin: 3 });
  assert.ok(c.shown); assert.deepEqual(at(c), [-10, 0, 'right'], 'the best-reading free spot');
  // without even: the first free spot, as before
  const [d] = layoutLabels([pin], toPx, measure, { w: 800, h: 600, mpp: 1 });
  assert.deepEqual(at(d), [10, 0, 'left']);
  // a taken spot is never chosen for its ground
  const [e] = layoutLabels([pin], toPx, measure, { w: 800, h: 600, mpp: 1, even: score1, evenMin: 3, keep: [[360, 310, 440, 340]] });
  assert.ok(e.shown && at(e)[1] !== 20, 'below is taken: another spot');
});

// the whole lake as the menu's chart lays it out (chart-place-names.test.mjs), with the control column's boxes kept as liveChart.js
// ctlKeep gives them: each visible button's box as the page lays it out, 6 px wider each way
const starts = listBirthplaces(CURRENT_WATERS);
const FS = 12, measure = (n) => (n.lake ? { w: String(n.text).length * 22 * 1.05, h: 31 } : { w: String(n.text).length * FS * 0.72 + (n.peak ? 17 : 0) + (n.mark ? 16 : 0), h: Math.ceil(FS * 1.4) });
const box = (L) => { const x0 = L.align === 'left' ? L.x : L.align === 'right' ? L.x - L.w : L.x - L.w / 2; return [x0, L.y - L.h / 2, x0 + L.w, L.y + L.h / 2]; };
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const kr = (r) => (r.harbour ? 10 : 8);
const CTL_PAD = 6, padded = (rs) => rs.map(([x0, y0, x1, y1]) => [x0 - CTL_PAD, y0 - CTL_PAD, x1 + CTL_PAD, y1 + CTL_PAD]);
// the buttons' boxes in the chart's px (right 16 px, bottom 52 px; 32 px buttons, 44 px on touch; the layers switch on top)
const CTL = {
  '1280x800': padded([[1232, 606, 1264, 668], [1232, 676, 1264, 708], [1232, 716, 1264, 748]]),
  '1920x1080': padded([[1872, 886, 1904, 948], [1872, 956, 1904, 988], [1872, 996, 1904, 1028]]),
  '611x228': padded([[556, 7, 600, 93], [556, 97, 600, 141], [556, 145, 600, 189]]),
};
function wholeLake(w, h, left, ctl, { size = 'menu', ground = FAR.box, far = true } = {}) {
  const ins = { left, right: 0, top: 0, bottom: 0 };
  const mpp = zoomRange(w, h, size, undefined, ins).max, c = clampView({ cx: 0, cz: 0, mpp }, { w, h, size, insets: ins, hold: true });
  const v = chartView({ ...c, w, h }), q = [0, 0];
  const rows = buildPois({ birthplaces: starts, current: 'fannette' }, { mode: 'entrance' });
  const keep = rows.map((r) => { v.toPx(r.x, r.z, q); const k = kr(r); return [q[0] - k, q[1] - k, q[0] + k, q[1] + k]; }).concat(ctl);
  const places = placeLabels(rows, mpp, kr), have = new Set(places.map((n) => n.text));
  const names = [...namesFor(starts), ...resortLabels(PISTE_BAKE, mpp, { box: ground, fs: FS }), ...(far ? FAR_NAMES : [])].filter((n) => !have.has(n.text)).concat(places);
  return layoutLabels(names, (x, z, o) => v.toPx(x, z, o), measure, { w, h, left, mpp, keep, cx: c.cx, cz: c.cz, clear: onLand(heightAt, v) }).filter((L) => L.shown);
}

test('no name under the map\'s controls: the whole lake on a 1280, a 1920 and a phone\'s chart', () => {
  const LITE = { x0: WIDE.box.x0 + WIDE.fadeM, x1: WIDE.box.x1 - WIDE.fadeM, z0: WIDE.box.z0, z1: WIDE.box.z1 };
  for (const [k, args] of [['1280x800', [1280, 800, 300]], ['1920x1080', [1920, 1080, 300]], ['611x228', [611, 228, 0, { size: 'card', ground: LITE, far: false }]]]) {
    const [w, h, left, o] = args, shown = wholeLake(w, h, left, CTL[k], o);
    assert.ok(shown.length >= 5, `${k}: names shown (${shown.length})`);
    for (const L of shown) for (const c of CTL[k]) assert.ok(!hit(box(L), c), `${k}: ${L.id} clear of the controls`);
  }
  // the check can fail: without the controls kept, the 1280's Minden sits under them
  const bare = wholeLake(1280, 800, 300, []);
  assert.ok(bare.some((L) => CTL['1280x800'].some((c) => hit(box(L), c))), 'a name under the controls when they are not kept');
});

test('a start\'s name relaxed onto ground its kind does not own takes the ink that reads there: navy on pale ground, cream on a shaded slope and on deep water', async () => {
  const { createNameGround } = await import('../ui/chart/nameRoom.js');
  const v = chartView({ cx: 0, cz: 0, mpp: 1, w: 800, h: 600 });
  const L = { x: 400, y: 300, w: 80, h: 16, align: 'left', relaxed: true };
  const water = { id: 'n-bp-x', kind: 'water', x: 0, z: 0 };
  const onLand = createNameGround(() => LAND * 0.15, { inkSamples: 0 }).inkForName(L, water, v);
  assert.deepEqual(onLand.ink, GROUND_INK.light);
  const sand = createNameGround(() => LAND, { inkSamples: 0 }).inkForName(L, water, v);
  assert.deepEqual(sand.ink, GROUND_INK.dark, 'pale ground: navy reads, cream would not');
  const onWater = createNameGround(() => DEEP, { inkSamples: 0 }).inkForName(L, water, v);
  assert.deepEqual(onWater.ink, GROUND_INK.light);
  const land = createNameGround(() => LAND, { inkSamples: 0 }).inkForName(L, { ...water, kind: 'land' }, v);
  assert.deepEqual(land.ink, GROUND_INK.dark, 'a land start keeps the navy');
});
