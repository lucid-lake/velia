// The chart's ski runs and lifts (v2/ui/chart/pistes.js, pistesData.js PISTE_BAKE, v2/assets/chart/pistes.json from
// tools/v2-chart-pistes.py): which resorts, the zoom rules, the decode and the file's integrity.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PISTE, pistesWanted, decodePistes, drawPistes, resortNames } from '../ui/chart/pistes.js';
import { PISTE_BAKE } from '../ui/chart/pistesData.js';
import { FAR, EXTENT } from '../ui/chart/ground.js';

const FILE = new URL('../assets/chart/pistes.json', import.meta.url);

test('the resorts: Heavenly, Homewood, Diamond Peak, Palisades Tahoe and Alpine Meadows, each inside the chart\'s range; Mt Rose is not', () => {
  const ids = PISTE_BAKE.resorts.map((r) => r.id);
  assert.deepEqual(ids, ['heavenly', 'homewood', 'diamond-peak', 'palisades', 'alpine']);
  assert.ok(!ids.includes('mt-rose'), 'Mt Rose lies north of the far ground (its centre z -40.5 km, the range ends at -36 km)');
  const F = FAR.box;
  for (const r of PISTE_BAKE.resorts) {
    assert.ok(r.x > F.x0 && r.x < F.x1 && r.z > EXTENT.box.z0 && r.z < EXTENT.box.z1, `${r.name}: its name inside the drawn range`);
    assert.ok(r.runs >= 20 && r.lifts >= 5, `${r.name}: ${r.runs} runs, ${r.lifts} lifts`);
    assert.ok(r.box.x0 < r.x + 3000 && r.box.x1 > r.x - 3000, `${r.name}: its box round its name`);
  }
});

test('the file matches its bake, and stays small (a lazy fetch near a resort)', () => {
  const b = readFileSync(FILE);
  assert.equal(b.length, PISTE_BAKE.bytes);
  assert.equal(createHash('sha256').update(b).digest('hex'), PISTE_BAKE.sha);
  assert.ok(b.length < 60000, `${b.length} B`);
});

test('decode: every run a difficulty 0-4 and a line of points; lifts lines; the points inside the resort\'s box', () => {
  const R = decodePistes(JSON.parse(readFileSync(FILE, 'utf8')));
  assert.equal(R.length, PISTE_BAKE.resorts.length);
  for (const r of R) {
    const B = PISTE_BAKE.resorts.find((q) => q.id === r.id).box;
    assert.equal(r.runs.length, PISTE_BAKE.resorts.find((q) => q.id === r.id).runs);
    for (const run of r.runs) {
      assert.ok([0, 1, 2, 3, 4].includes(run.d));
      assert.ok(run.pts.length >= 4);
      for (let k = 0; k < run.pts.length; k += 2) assert.ok(run.pts[k] >= B.x0 && run.pts[k] <= B.x1 && run.pts[k + 1] >= B.z0 && run.pts[k + 1] <= B.z1);
    }
    for (const p of r.lifts) assert.ok(p.length >= 4);
  }
  const all = R.flatMap((r) => r.runs.map((q) => q.d));
  for (const d of [0, 1, 2]) assert.ok(all.includes(d), `difficulty ${d} present`);
});

test('the culling: fetched only close over a resort; names at the overview and closer; runs drawn only at runMpp or closer', () => {
  const H = PISTE_BAKE.resorts.find((r) => r.id === 'heavenly');
  assert.equal(pistesWanted({ cx: H.x, cz: H.z, mpp: 8 }, 1280, 720, PISTE_BAKE), true, 'close over Heavenly');
  assert.equal(pistesWanted({ cx: H.x, cz: H.z, mpp: 30 }, 1280, 720, PISTE_BAKE), false, 'the whole lake: no fetch');
  assert.equal(pistesWanted({ cx: 6000, cz: -18000, mpp: 8 }, 1280, 720, PISTE_BAKE), false, 'close, mid-lake: no resort in view');
  assert.equal(resortNames(PISTE_BAKE, 29.4).length, 5, 'the whole lake at 3440 x 1440: the names');
  assert.equal(resortNames(PISTE_BAKE, 58.75).length, 0, 'the whole lake at 1280 x 720: too small to read');
  for (const n of resortNames(PISTE_BAKE, 10)) assert.ok(n.pri > 0 && n.kind === 'land', 'after the lake\'s names and the pins');
  assert.ok(PISTE.runMpp < PISTE.nameMpp && PISTE.loadMpp <= PISTE.runMpp);
});

test('drawPistes: draws the resort in view and skips the ones out of it (a canvas stub counts the lines)', () => {
  const R = decodePistes(JSON.parse(readFileSync(FILE, 'utf8')));
  let segs = 0;
  const g = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() { segs++; }, stroke() {}, setLineDash() {} };
  const H = PISTE_BAKE.resorts.find((r) => r.id === 'heavenly');
  const view = (cx, cz, mpp) => ({ cx, cz, mpp, toPx: (x, z, o) => { o[0] = 640 + (x - cx) / mpp; o[1] = 360 + (z - cz) / mpp; return o; } });
  const boxes = Object.fromEntries(PISTE_BAKE.resorts.map((r) => [r.id, r.box]));
  const n = drawPistes(g, view(H.x, H.z, 8), R, { w: 1280, h: 720, boxes });
  assert.equal(n, H.runs + H.lifts, 'Heavenly\'s runs and lifts, the others skipped');
  assert.ok(segs > 300);
});

// the view may pan over the resorts (past the extent) at the zooms that show their runs; the zoom range and the overview do not change
test('clampView with a pan box: Heavenly\'s east side and Palisades reachable close up; the whole-lake view unchanged', async () => {
  const { clampView, zoomRange } = await import('../ui/chart/chartModel.js');
  const ins = { left: 300, right: 0, top: 0, bottom: 0 };
  const pan = PISTE_BAKE.resorts.reduce((b, B) => ({ x0: Math.min(b.x0, B.box.x0 - 600), z0: Math.min(b.z0, B.box.z0 - 600), x1: Math.max(b.x1, B.box.x1 + 600), z1: Math.max(b.z1, B.box.z1 + 600) }), { ...EXTENT.box });
  const o = { w: 1280, h: 720, size: 'menu', insets: ins };
  const east = clampView({ cx: 30000, cz: 1500, mpp: 6 }, { ...o, pan }), eastOld = clampView({ cx: 30000, cz: 1500, mpp: 6 }, o);
  assert.ok(east.cx + 640 * 6 >= 19000, `Heavenly's east edge in view (${east.cx})`);
  assert.ok(eastOld.cx + 640 * 6 <= EXTENT.box.x1 + 1, 'without the pan box: the extent');
  const west = clampView({ cx: -30000, cz: -26000, mpp: 6 }, { ...o, pan });
  assert.ok(west.cx + (300 - 640) * 6 <= -16000, `Palisades' west edge in view (${west.cx})`);
  const r = zoomRange(1280, 720, 'menu', undefined, ins);
  assert.deepEqual(clampView({ cx: 0, cz: 0, mpp: r.max }, { ...o, pan }), clampView({ cx: 0, cz: 0, mpp: r.max }, o), 'the whole lake: the same view');
});
