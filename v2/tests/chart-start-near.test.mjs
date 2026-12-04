// A start's name sits at its pin (chartModel.js layoutLabels' near tiers; liveChart.js names): within 16 px of the pin's edge, else at 0.85 size
// there, else within 32 px; a start on the water gets a water name, set on the water (cream) unless no water spot is free; never dropped.
// Checked over every start in view at 1280, 1920 and the phone card's 844 x 390, at the middle zooms and the whole lake's place names.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layoutLabels, namesFor, chartView, buildPois, placeLabels, pinSpots, shortName, START_NEAR } from '../ui/chart/chartModel.js';
import { resortLabels, onLand } from '../ui/chart/pistes.js';
import { PISTE_BAKE } from '../ui/chart/pistesData.js';
import { WIDE } from '../ui/chart/ground.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { heightAt } from './helpers/ground.mjs';

const starts = listBirthplaces(CURRENT_WATERS);
const FS = 14, measure = (n) => ({ w: String(n.text).length * FS * 0.62 * (n.scale ?? 1) + (n.peak ? 17 : 0), h: Math.ceil(FS * 1.4 * (n.scale ?? 1)), ...(n.scale ? { scale: n.scale } : {}) });
const box = (L) => { const x0 = L.align === 'left' ? L.x : L.align === 'right' ? L.x - L.w : L.x - L.w / 2; return [x0, L.y - L.h / 2, x0 + L.w, L.y + L.h / 2]; };
const kindAt = (x, z) => (heightAt(x, z) < 0 ? 'water' : 'land');
const LITE = { x0: WIDE.box.x0 + WIDE.fadeM, x1: WIDE.box.x1 - WIDE.fadeM, z0: WIDE.box.z0, z1: WIDE.box.z1 };
const gap = (b, p) => Math.hypot(Math.max(b[0] - p[0], 0, p[0] - b[2]), Math.max(b[1] - p[1], 0, p[1] - b[3]));
const water = (v, b) => { for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) { const [x, z] = v.toWorld(b[0] + 4 + ((b[2] - b[0] - 8) * i) / 5, b[1] + 4 + ((b[3] - b[1] - 8) * j) / 2); if (!(heightAt(x, z) < 0)) return false; } return true; };

function run(w, h, left, mpp, at) {
  const v = chartView({ cx: at.x, cz: at.z, mpp, w, h }), q = [0, 0];
  const rows = buildPois({ birthplaces: starts, current: at.id }, { mode: 'play' }).filter((r) => r.kind === 'birthplace');
  const inView = rows.filter((r) => { v.toPx(r.x, r.z, q); return q[0] > left + 30 && q[0] < w - 30 && q[1] > 30 && q[1] < h - 30; });
  const keep = inView.map((r) => { v.toPx(r.x, r.z, q); return [q[0] - 8, q[1] - 8, q[0] + 8, q[1] + 8]; });
  const pin = (r) => { v.toPx(r.x, r.z, q); return [q[0], q[1]]; };
  const named = inView.map((r) => ({ id: `n-${r.id}`, text: r.name, x: r.x, z: r.z, cls: 'B', pri: 0, kind: kindAt(r.x, r.z), near: START_NEAR, must: true, short: shortName(r.name), dx: 13, dy: 0, align: 'left', poi: r.id, altPx: pinSpots(13, 25) }));
  const names = [...namesFor(starts), ...resortLabels(PISTE_BAKE, mpp, { box: LITE, fs: FS }), ...named];
  const lay = layoutLabels(names, (x, z, o) => v.toPx(x, z, o), measure, { w, h, left, mpp, keep, cx: at.x, cz: at.z, clear: onLand(heightAt, v) });
  return { v, inView, named, lay, pin };
}

test('every start in view keeps its name within 32 px of its pin, 16 px for most; a water start\'s name is on the water', () => {
  let n = 0, near = 0, onW = 0, waterStarts = 0;
  for (const [w, h, left] of [[1280, 720, 300], [1920, 1080, 300], [844, 390, 0]]) for (const mpp of [2, 3, 6]) for (const at of starts) {
    const { v, inView, named, lay, pin } = run(w, h, left, mpp, at), tag = `${w}x${h} ${mpp} m/px at ${at.id}`;
    for (const r of inView) {
      const L = lay.find((e) => e.id === `n-${r.id}`), nm = named.find((e) => e.id === L.id);
      assert.ok(L?.shown, `${tag}: ${r.id} has its name`);
      const d = gap(box(L), pin(r)); n++;
      assert.ok(d <= 2 * START_NEAR + 1, `${tag}: ${r.id}'s name ${d.toFixed(1)} px from its pin`);
      if (d <= START_NEAR + 1) near++;
      if (nm.kind === 'water') { waterStarts++; if (water(v, box(L))) onW++; }
    }
  }
  assert.ok(n > 40, `starts checked (${n})`);
  assert.ok(near / n >= 0.85, `most names within ${START_NEAR} px (${near} of ${n})`);
  assert.ok(onW / waterStarts >= 0.75, `most water starts' names on the water (${onW} of ${waterStarts})`);
});

test('the whole lake: each place\'s name within 32 px of its pins', () => {
  const rows = buildPois({ birthplaces: starts, current: 'narrows' }, { mode: 'play' }).filter((r) => r.kind === 'birthplace');
  for (const [w, h, left] of [[1280, 720, 300], [844, 390, 0]]) {
    const mpp = 400, v = chartView({ cx: 6000, cz: -14000, mpp, w, h }), q = [0, 0];
    const pl = placeLabels(rows, mpp, () => 8, kindAt), keep = rows.map((r) => { v.toPx(r.x, r.z, q); return [q[0] - 8, q[1] - 8, q[0] + 8, q[1] + 8]; });
    const lay = layoutLabels(pl, (x, z, o) => v.toPx(x, z, o), measure, { w, h, left, mpp, keep, cx: 6000, cz: -14000, clear: onLand(heightAt, v) });
    for (const p of pl) {
      const L = lay.find((e) => e.id === p.id);
      v.toPx(p.x, p.z, q);
      if (!(q[0] > left && q[0] < w && q[1] > 0 && q[1] < h)) continue;
      assert.ok(L.shown, `${w}: ${p.text} named`);
      assert.ok(gap(box(L), [q[0], q[1]]) <= 2 * START_NEAR + 20, `${w}: ${p.text} near its place`);
    }
  }
});
