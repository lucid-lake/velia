// Every start pin shows its name (chartModel.js layoutLabels' must, pinSpots, shortName; liveChart.js names): a start's name tries
// its pin's every side and a little further out, then moves a lesser name off, and only then shortens; never under the controls,
// a pin or another name. Checked on the phone's two chart boxes, as the first view frames them, with the control column kept.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutLabels, namesFor, chartView, clampView, frameBirthplaces, buildPois, pinSpots, shortName, FRAME } from '../ui/chart/chartModel.js';
import { resortLabels, onLand } from '../ui/chart/pistes.js';
import { PISTE_BAKE } from '../ui/chart/pistesData.js';
import { WIDE } from '../ui/chart/ground.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { heightAt } from './helpers/ground.mjs';

const starts = listBirthplaces(CURRENT_WATERS);
const FS = 13, measure = (n) => (n.lake ? { w: String(n.text).length * 20 * 1.05, h: 28 } : { w: String(n.text).length * FS * 0.72 + (n.peak ? 17 : 0) + (n.mark ? 16 : 0), h: Math.ceil(FS * 1.4) });
const box = (L) => { const x0 = L.align === 'left' ? L.x : L.align === 'right' ? L.x - L.w : L.x - L.w / 2; return [x0, L.y - L.h / 2, x0 + L.w, L.y + L.h / 2]; };
const hit = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
const kr = (r) => (r.harbour ? 10 : 8);
// the phone's control column (44 px buttons, 11 px from the right, from 7 px down: the recentre and layers pair, + and −), 6 px wider each way
const ctl = (w) => [[w - 55, 7, w - 11, 93], [w - 55, 97, w - 11, 141], [w - 55, 145, w - 11, 189]].map(([x0, y0, x1, y1]) => [x0 - 6, y0 - 6, x1 + 6, y1 + 6]);
// a start pin's name as liveChart.js names() sets it at the entrance (class A, its activity's mark after it)
const pinName = (r, spots, must) => { const k = kr(r), o = k + 5, oy = k + 17; return { id: `n-${r.id}`, text: r.name, mark: 'Sail', x: r.x, z: r.z, cls: 'A', pri: r.lit ? -2 : -1.5, kind: 'water', must, short: must ? shortName(r.name) : undefined, dx: o, dy: 0, align: 'left', poi: r.id, altPx: spots(o, oy) }; };
const OLD_SPOTS = (o, oy) => [[0, oy, 'center'], [0, -oy, 'center'], [o, oy, 'left'], [o, -oy, 'left'], [-o, 0, 'right']];

function firstView(w, h, pick, spots = pinSpots, must = true) {
  const near = starts.find((b) => b.id === pick);
  const f = frameBirthplaces(starts, { w, h, insets: {}, size: 'card', card: true, near });
  const c = clampView({ cx: f.center.x, cz: f.center.z, mpp: f.mpp }, { w, h, size: 'card', insets: {} }), v = chartView({ ...c, w, h }), q = [0, 0];
  const rows = buildPois({ birthplaces: starts, current: pick }, { mode: 'entrance' }).filter((r) => r.kind === 'birthplace');
  const inView = rows.filter((r) => { v.toPx(r.x, r.z, q); return q[0] > 0 && q[0] < w && q[1] > 0 && q[1] < h; });
  const pins = inView.map((r) => { v.toPx(r.x, r.z, q); return [q[0] - kr(r), q[1] - kr(r), q[0] + kr(r), q[1] + kr(r)]; });
  const keep = [...pins, ...ctl(w)];
  const LITE = { x0: WIDE.box.x0 + WIDE.fadeM, x1: WIDE.box.x1 - WIDE.fadeM, z0: WIDE.box.z0, z1: WIDE.box.z1 };
  const names = [...namesFor(starts), ...resortLabels(PISTE_BAKE, c.mpp, { box: LITE, fs: FS }), ...inView.map((r) => pinName(r, spots, must))];
  const lay = layoutLabels(names, (x, z, o) => v.toPx(x, z, o), measure, { w, h, mpp: c.mpp, keep, cx: c.cx, cz: c.cz, clear: onLand(heightAt, v) });
  return { lay, inView, pins, keep, mpp: c.mpp };
}

test('every start pin in the phone\'s first view shows its name, clear of the controls, the pins and the other names', () => {
  for (const [w, h] of [[611, 228], [451, 213]]) for (const pick of ['fannette', 'ski-run', 'harbour', 'tahoe-city', 'sand-harbor']) {
    const { lay, inView, pins, mpp } = firstView(w, h, pick), shown = lay.filter((L) => L.shown);
    const tag = `${w}x${h} ${pick} (${mpp.toFixed(1)} m/px)`;
    assert.ok(inView.length >= 1, `${tag}: a start in view`);
    for (const r of inView) {
      const L = lay.find((l) => l.id === `n-${r.id}`);
      assert.ok(L?.shown, `${tag}: ${r.name} has its name`);
      const b = box(L);
      for (const c of ctl(w)) assert.ok(!hit(b, c), `${tag}: ${r.name}'s name clear of the controls`);
      for (const p of pins) assert.ok(!hit(b, p), `${tag}: ${r.name}'s name clear of the pins`);
      for (const o of shown) if (o !== L) assert.ok(!hit(b, box(o)), `${tag}: ${r.name}'s name clear of ${o.id}`);
      assert.ok(b[0] >= 0 && b[2] <= w && b[1] >= 0 && b[3] <= h, `${tag}: ${r.name}'s name on the chart`);
    }
  }
  // the check can fail: with the pins' old five spots and no must, Lakeside Marina's name drops beside the + and the layers pair
  const old = firstView(611, 228, 'fannette', OLD_SPOTS, false);
  assert.ok(old.inView.some((r) => r.ref === 'harbour'), 'Lakeside Marina in the first view');
  assert.equal(old.lay.find((l) => l.id === 'n-bp-harbour').shown, false, 'Lakeside Marina dropped with the old spots');
});

test('a start\'s name moves a lesser name off before it shortens, and shortens only when nothing else fits', () => {
  const v = chartView({ cx: 0, cz: 0, mpp: 1, w: 400, h: 200 }), toPx = (x, z, o) => v.toPx(x, z, o), meas = (n) => ({ w: String(n.text).length * 8, h: 16 });
  const pin = { id: 'n-pin', text: 'Lakeside Marina', short: shortName('Lakeside Marina'), x: 0, z: 0, cls: 'B', kind: 'water', must: true, dx: 13, dy: 0, align: 'left', altPx: pinSpots(13, 25) };
  const town = { id: 'n-town', text: 'Townname', x: 30, z: 0, cls: 'A', kind: 'land', dx: 0, dy: 0, align: 'left' };
  // a wall of kept boxes leaves the pin only its right side, which a class A town's name took first: the town moves, the start shows
  const wall = [[0, 0, 400, 88], [0, 112, 400, 200], [0, 88, 198, 112]];
  const L = layoutLabels([town, pin], toPx, meas, { w: 400, h: 200, mpp: 1, keep: wall });
  const P = L.find((l) => l.id === 'n-pin'), T = L.find((l) => l.id === 'n-town');
  assert.ok(P.shown && !P.text, 'the start shows its whole name');
  assert.ok(!T.shown || !hit(box({ ...T, align: 'left' }), box({ ...P, align: P.align })), 'the town gave way');
  // without must, the start yields as any name does
  assert.equal(layoutLabels([town, { ...pin, must: false }], toPx, meas, { w: 400, h: 200, mpp: 1, keep: wall }).find((l) => l.id === 'n-pin').shown, false);
  // room only for a short name: "Lakeside"
  const tight = [[0, 0, 400, 88], [0, 112, 400, 200], [0, 88, 198, 112], [290, 88, 400, 112]];
  const S = layoutLabels([pin], toPx, meas, { w: 400, h: 200, mpp: 1, keep: tight }).find((l) => l.id === 'n-pin');
  assert.ok(S.shown); assert.equal(S.text, 'Lakeside');
  // its pin past the chart's edge: no name (a name never stands alone for a pin out of view, though a spot below it is in view)
  const above = { ...pin, z: v.toWorld(200, -12)[1], x: v.toWorld(200, -12)[0] };
  assert.equal(layoutLabels([above], toPx, meas, { w: 400, h: 200, mpp: 1 }).find((l) => l.id === 'n-pin').shown, false);
  // a kept box (a pin, a control) is never moved for it
  const shut = [[0, 0, 400, 200]];
  assert.equal(layoutLabels([pin], toPx, meas, { w: 400, h: 200, mpp: 1, keep: shut }).find((l) => l.id === 'n-pin').shown, false);
});

test('pinSpots: every side of the mark, none more than 40 px past it; shortName keeps the place\'s word', () => {
  const s = pinSpots(13, 25);
  for (const [dx, dy] of s) assert.ok(Math.abs(dx) <= 40 && Math.abs(dy) <= 40, `${dx},${dy}`);
  for (const want of [[0, 25], [0, -25], [-13, 0], [13, 25], [-13, 25], [-13, -25]]) assert.ok(s.some(([dx, dy]) => dx === want[0] && dy === want[1]), `spot ${want}`);
  assert.equal(new Set(s.map((q) => q.join())).size, s.length, 'no spot twice');
  assert.equal(shortName('Lakeside Marina'), 'Lakeside');
  assert.equal(shortName('Off Ski Run'), 'Ski Run');
  assert.equal(shortName('The Narrows'), null);
  assert.equal(shortName('Tahoe'), null);
  assert.ok(FRAME.card);
});
