// The chart's ski runs and lifts (v2/ui/chart/pistes.js, pistesData.js PISTE_BAKE, v2/assets/chart/pistes.json from
// tools/v2-chart-pistes.py): which resorts, the zoom rules, the decode and the file's integrity.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { PISTE, pistesWanted, decodePistes, drawPistes, resortNames } from '../ui/chart/pistes.js';
import { PISTE_BAKE } from '../ui/chart/pistesData.js';
import { FAR, EXTENT } from '../ui/chart/ground.js';
import { FAR_BAKE } from '../ui/chart/sheetData.js';

const FILE = new URL('../assets/chart/pistes.json', import.meta.url);

test('the resorts: Heavenly, Homewood, Diamond Peak, Palisades Tahoe, Alpine Meadows and Northstar, each inside the chart\'s range; Mt Rose and Sugar Bowl are not', () => {
  const ids = PISTE_BAKE.resorts.map((r) => r.id);
  assert.deepEqual(ids, ['heavenly', 'homewood', 'diamond-peak', 'palisades', 'alpine', 'northstar']);
  assert.ok(!ids.includes('mt-rose'), 'Mt Rose lies north of the far ground (its centre z -40.5 km, the range ends at -36 km)');
  assert.ok(!ids.includes('sugar-bowl'), 'Sugar Bowl\'s area ends 1 km north of the range');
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

test('the culling: fetched only close over a resort; names at every zoom; runs drawn only at runMpp or closer', () => {
  const H = PISTE_BAKE.resorts.find((r) => r.id === 'heavenly');
  assert.equal(pistesWanted({ cx: H.x, cz: H.z, mpp: 8 }, 1280, 720, PISTE_BAKE), true, 'close over Heavenly');
  assert.equal(pistesWanted({ cx: H.x, cz: H.z, mpp: 30 }, 1280, 720, PISTE_BAKE), false, 'the whole lake: no fetch');
  assert.equal(pistesWanted({ cx: 6000, cz: -18000, mpp: 8 }, 1280, 720, PISTE_BAKE), false, 'close, mid-lake: no resort in view');
  assert.equal(resortNames(PISTE_BAKE, 29.4).length, 6, 'the whole lake at 3440 x 1440: the names');
  assert.equal(resortNames(PISTE_BAKE, 58.75).length, 6, 'the whole lake at 1280 x 720: the names too (every zoom)');
  for (const n of resortNames(PISTE_BAKE, 10)) assert.ok(n.pri > 0 && n.kind === 'land', 'closer: after the lake\'s names and the pins');
  for (const n of resortNames(PISTE_BAKE, 58.75)) assert.ok(n.pri < 0 && n.pri > -1, 'the whole lake: before the towns, after the pins');
  assert.ok(PISTE.runMpp < PISTE.farMpp && PISTE.loadMpp <= PISTE.runMpp);
});

test('drawPistes: draws the resort in view and skips the ones out of it (a canvas stub counts the lines)', () => {
  const R = decodePistes(JSON.parse(readFileSync(FILE, 'utf8')));
  let segs = 0;
  const g = { save() {}, restore() {}, beginPath() {}, moveTo() {}, lineTo() { segs++; }, stroke() {}, fill() {}, closePath() {}, setLineDash() {} };
  const H = PISTE_BAKE.resorts.find((r) => r.id === 'heavenly');
  const view = (cx, cz, mpp) => ({ cx, cz, mpp, toPx: (x, z, o) => { o[0] = 640 + (x - cx) / mpp; o[1] = 360 + (z - cz) / mpp; return o; } });
  const boxes = Object.fromEntries(PISTE_BAKE.resorts.map((r) => [r.id, r.box]));
  const n = drawPistes(g, view(H.x, H.z, 8), R, { w: 1280, h: 720, boxes });
  assert.equal(n, H.runs + H.lifts, 'Heavenly\'s runs and lifts, the others skipped');
  assert.ok(segs > 300);
  const A = PISTE_BAKE.resorts.find((r) => r.id === 'alpine');
  assert.equal(drawPistes(g, view(A.x, A.z, 8), R, { w: 1280, h: 720, boxes }) >= A.runs, true, 'Alpine Meadows: its area runs filled, its off-piste dashed');
});

// a run's code: no closed boundary drawn as a line; off-piste and area runs flagged
test('the run codes: areas (any closed run) are fills, off-piste runs are flagged, no other run is closed', () => {
  const R = decodePistes(JSON.parse(readFileSync(FILE, 'utf8')));
  let areas = 0, off = 0;
  for (const r of R) for (const run of r.runs) {
    const p = run.pts, closed = p[0] === p[p.length - 2] && p[1] === p[p.length - 1];
    if (run.area) { areas++; assert.ok(closed, 'an area is a closed ring'); } else if (closed) assert.fail(`${r.id}: a closed run drawn as a line`);
    if (run.off) off++;
  }
  assert.ok(areas > 0 && off > 0, `${areas} areas, ${off} off-piste`);
});

// the resorts' sharp ground and the seam's bands: baked, small, lazy
test('the patches and the seam: a 12 m patch a resort over its runs; two seam bands at the extent\'s edges; tens of kB at most', async () => {
  const { PATCH_BAKE, SEAM_BAKE } = await import('../ui/chart/sheetData.js');
  const { statSync } = await import('node:fs');
  for (const r of PISTE_BAKE.resorts) {
    const p = PATCH_BAKE[r.id];
    assert.ok(p, `${r.name}: a patch`); assert.equal(p.mpp, 12);
    assert.ok(p.box.x0 <= r.box.x0 && p.box.x1 >= r.box.x1 && p.box.z0 <= r.box.z0 && p.box.z1 >= r.box.z1, `${r.name}: the patch covers its runs`);
    assert.ok(p.bytes < 60000, `${r.name}: ${p.bytes} B`);
    assert.equal(statSync(new URL(`../assets/chart/patch-${r.id}-sunlit.webp`, import.meta.url)).size, p.bytes);
  }
  assert.equal(SEAM_BAKE.e.box.x1, EXTENT.box.x1); assert.equal(SEAM_BAKE.w.box.x0, EXTENT.box.x0);
  for (const s of ['e', 'w']) assert.ok(SEAM_BAKE[s].bytes < 10000);
});

// the view may pan over the resorts (past the extent) at the zooms that show their runs; the zoom range and the overview do not change
test('clampView with a pan box: Heavenly\'s east side and Palisades reachable close up; the whole-lake view unchanged', async () => {
  const { clampView, zoomRange, coverBox } = await import('../ui/chart/chartModel.js');
  const ins = { left: 300, right: 0, top: 0, bottom: 0 };
  const pan = PISTE_BAKE.resorts.reduce((b, B) => ({ x0: Math.min(b.x0, B.box.x0 - 600), z0: Math.min(b.z0, B.box.z0 - 600), x1: Math.max(b.x1, B.box.x1 + 600), z1: Math.max(b.z1, B.box.z1 + 600) }), coverBox(FAR_BAKE.full.box, FAR.fadeM));   // the cover a desktop draws (the far ground), widened to the resorts
  const o = { w: 1280, h: 720, size: 'menu', insets: ins };
  const east = clampView({ cx: 30000, cz: 1500, mpp: 6 }, { ...o, pan }), eastOld = clampView({ cx: 30000, cz: 1500, mpp: 6 }, o);
  assert.ok(east.cx + 640 * 6 >= 19000, `Heavenly's east edge in view (${east.cx})`);
  assert.ok(eastOld.cx + 640 * 6 <= EXTENT.box.x1 + 1e-6 && east.cx > eastOld.cx, 'without the pan box: the extent\'s edge, no further');
  const west = clampView({ cx: -30000, cz: -26000, mpp: 6 }, { ...o, pan });
  assert.ok(west.cx + (300 - 640) * 6 <= -16000, `Palisades' west edge in view (${west.cx})`);
  const r = zoomRange(1280, 720, 'menu', undefined, ins);
  const wide = clampView({ cx: 4600, cz: -14050, mpp: r.max }, { ...o, pan }), bare = clampView({ cx: 4600, cz: -14050, mpp: r.max }, o);
  assert.ok(wide.mpp === bare.mpp && wide.cz === bare.cz, 'the whole lake: the same zoom and height (the far ground a desktop draws is wider than the lake\'s fit)');
  assert.ok(wide.cx - 340 * r.max >= pan.x0 && wide.cx + 640 * r.max <= pan.x1, 'and the view lies inside the drawn ground');
});
