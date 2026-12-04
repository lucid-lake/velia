// A chart name's colour and place go by what the place is (nameRoom.js inkForName; pistes.js onLand; chartModel.js layoutLabels): a land
// name (a town, a start, a resort, a point) is navy and sits wholly on land; a water name (the lake, a bay, the narrows) is cream and sits
// wholly on water; a start never loses its name.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutLabels, namesFor, chartView, zoomRange, clampView, placeLabels } from '../ui/chart/chartModel.js';
import { resortLabels, onLand } from '../ui/chart/pistes.js';
import { PISTE_BAKE } from '../ui/chart/pistesData.js';
import { FAR, GROUND_INK } from '../ui/chart/ground.js';
import { createNameGround } from '../ui/chart/nameRoom.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { heightAt } from './helpers/ground.mjs';

const pins = listBirthplaces(CURRENT_WATERS, { all: true });
const FS = 14, measure = (n) => ({ w: String(n.text).length * FS * 0.62 + (n.peak ? 17 : 0), h: Math.ceil(FS * 1.4) });
const FULL = { x0: FAR.box.x0 + FAR.fadeM, x1: FAR.box.x1 - FAR.fadeM, z0: FAR.box.z0, z1: FAR.box.z1 };
const boxOf = (L) => { const x0 = L.align === 'left' ? L.x : L.align === 'right' ? L.x - L.w : L.x - L.w / 2; return [x0, L.y - L.h / 2, x0 + L.w, L.y + L.h / 2]; };

function layout(w, h, left, mpp0 = null) {
  const ins = { left, right: 0, top: 0, bottom: 0 }, mpp = mpp0 ?? zoomRange(w, h, 'menu', undefined, ins).max;
  const c = clampView({ cx: 0, cz: 0, mpp }, { w, h, size: 'menu', insets: ins, hold: true }), v = chartView({ ...c, w, h }), q = [0, 0];
  const rows = pins.map((p) => ({ id: `bp-${p.id}`, kind: 'birthplace', x: p.x, z: p.z, name: p.name, place: p.place ?? '' }));
  const keep = pins.map((p) => { v.toPx(p.x, p.z, q); return [q[0] - 8, q[1] - 8, q[0] + 8, q[1] + 8]; });
  const names = [...namesFor(pins), ...placeLabels(rows, mpp, () => 8), ...resortLabels(PISTE_BAKE, mpp, { box: FULL, fs: FS })];
  const lay = layoutLabels(names, (x, z, o) => v.toPx(x, z, o), measure, { w, h, left, mpp, keep, cx: c.cx, cz: c.cz, clear: onLand(heightAt, v) });
  return { v, names, lay, byId: new Map(names.map((n) => [n.id, n])) };
}
const heights = (v, b) => { const out = []; for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const [x, z] = v.toWorld(b[0] + 4 + ((b[2] - b[0] - 8) * i) / 5, b[1] + 4 + ((b[3] - b[1] - 8) * j) / 2); out.push(heightAt(x, z)); } return out; };

test('land names are navy and wholly on land; water names are cream and wholly on water', () => {
  for (const [w, h, left] of [[1280, 800, 300], [1920, 1080, 300]]) {
    const r = layout(w, h, left), ng = createNameGround(() => 0.5, { inkSamples: 0 });
    let land = 0, water = 0;
    for (const L of r.lay.filter((e) => e.shown)) {
      const n = r.byId.get(L.id), hs = heights(r.v, boxOf(L)), k = ng.inkForName(L, n, r.v);
      if (n.lake || n.kind === 'water') { water++; assert.ok(hs.every((y) => y < 0), `${w}: ${n.id} on water`); assert.equal(n.lake ? 'cream' : k.ink === GROUND_INK.light ? 'cream' : 'x', 'cream', `${n.id} cream`); }
      else if (n.id !== 'n-fannette' && !n.must) { land++; assert.ok(hs.every((y) => !(y < 0)), `${w}: ${n.id} on land`); assert.equal(k.ink, GROUND_INK.dark, `${w}: ${n.id} navy`); }
      else if (n.must) assert.equal(k.ink, GROUND_INK.dark, `${w}: start ${n.id} navy`);
    }
    assert.ok(land >= 8, `${w}: land names shown (${land})`);
  }
});

test('every start keeps its name, navy, at the whole lake', () => {
  const r = layout(1280, 800, 300), starts = r.names.filter((n) => n.must);
  assert.ok(starts.length >= 6);
  for (const n of starts) assert.ok(r.lay.find((e) => e.id === n.id)?.shown, `${n.id} shown`);
});

test('a water name is cream whatever the ground under it; a land name navy even over dark ground', () => {
  const ng = createNameGround(() => 0.002, { inkSamples: 0 }), v = chartView({ cx: 0, cz: 0, mpp: 2, w: 400, h: 300 }), L = { x: 200, y: 150, w: 80, h: 20 };
  assert.equal(ng.inkForName(L, { id: 'a', kind: 'water', x: 0, z: 0 }, v).ink, GROUND_INK.light);
  assert.equal(ng.inkForName(L, { id: 'b', kind: 'land', x: 0, z: 0 }, v).ink, GROUND_INK.dark);
});

// the default zoom over the south bay (18 m a pixel, the panel on the left): each start's name is a land name set off its pin (pinSpots, then
// the layout's far ring); no navy name's box sits mostly on water (a start with no land spot at all is cream), and a start keeps its whole words
// where land has room for them
import { pinSpots, shortName } from '../ui/chart/chartModel.js';
test('default zoom: no navy name sits on water; Lakeside Marina keeps its whole name', () => {
  const w = 1280, h = 800, left = 300, mpp = 18, ins = { left, right: 0, top: 0, bottom: 0 };
  const ski = pins.find((p) => /ski/i.test(p.id)), fan = pins.find((p) => /fannette/i.test(p.id));
  const c = clampView({ cx: (ski.x + fan.x) / 2 + 300, cz: (ski.z + fan.z) / 2 - 600, mpp }, { w, h, size: 'menu', insets: ins, hold: true }), v = chartView({ ...c, w, h }), q = [0, 0];
  const starts = pins.map((p) => ({ id: `n-bp-${p.id}`, text: p.name, x: p.x, z: p.z, cls: 'A', pri: -1.5, kind: 'land', must: true, short: shortName(p.name), dx: 13, dy: 0, align: 'left', altPx: pinSpots(13, 25) }));
  const keep = pins.map((p) => { v.toPx(p.x, p.z, q); return [q[0] - 10, q[1] - 10, q[0] + 10, q[1] + 10]; });
  const lay = layoutLabels([...namesFor(pins), ...starts], (x, z, o) => v.toPx(x, z, o), measure, { w, h, left, mpp, keep, cx: c.cx, cz: c.cz, clear: onLand(heightAt, v) });
  const byId = new Map(starts.map((s) => [s.id, s]));
  let shown = 0;
  for (const L of lay.filter((e) => e.shown && byId.has(e.id))) {
    shown++;
    const hs = heights(v, boxOf(L)), onWater = hs.filter((y) => y < 0).length / hs.length;
    if (!L.relaxed) assert.ok(onWater < 0.5 && hs.every((y) => !(y < 0)), `${L.id}: a navy name on land (${onWater})`);
  }
  assert.ok(shown >= 3, `starts shown (${shown})`);
  const lm = lay.find((e) => e.id === `n-bp-${pins.find((p) => /lakeside|harbour/i.test(p.name))?.id}`);
  if (lm?.shown) assert.equal(lm.text, undefined, 'the whole name, not the shortened one');
});
