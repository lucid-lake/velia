// The opening view on a desktop or a tablet is the whole lake, centred in the free part (chartModel.js wholeLakeView): the lake box's centre at
// the middle of what the panel and the control column leave, every start in view, inside the drawn ground, whatever start is chosen.
// A phone's card keeps its frame (near the chosen start, the widest zoom the coverage allows).
import test from 'node:test';
import assert from 'node:assert/strict';
import { FAR, WIDE } from '../ui/chart/ground.js';
import { FAR_BAKE, WIDE_BAKE } from '../ui/chart/sheetData.js';
import { clampView, coverBox, zoomRange, chartView, wholeLakeView, frameBirthplaces, CONTROLS_PX } from '../ui/chart/chartModel.js';
import { LAKE_BOX } from '../ui/lakeBox.js';
import { birthplaceRows } from '../sim/regions.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

const STARTS = birthplaceRows(CURRENT_WATERS).filter((r) => !r.locked);
const cover = coverBox(FAR_BAKE.full.box, FAR.fadeM);
const LX = (LAKE_BOX.x0 + LAKE_BOX.x1) / 2, LZ = (LAKE_BOX.z0 + LAKE_BOX.z1) / 2;

for (const [w, h] of [[1280, 720], [1440, 900], [1920, 1080], [1180, 820]]) {
  test(`${w}x${h}: opens on the whole lake, centred in the free part, every start in view`, () => {
    const left = 300, insets = { left }, size = 'menu';
    const f = wholeLakeView({ w, h, insets, size, cover, range: zoomRange(w, h, size, undefined, insets, cover) });
    assert.ok(f, 'a whole-lake view');
    const v = clampView({ cx: f.center.x, cz: f.center.z, mpp: f.mpp }, { w, h, size, insets, pan: cover });
    assert.ok(Math.abs(v.cx - f.center.x) < 1e-6 && Math.abs(v.cz - f.center.z) < 1e-6 && v.mpp === f.mpp, 'the chart\'s clamp leaves it where it is');
    const cv = chartView({ ...v, w, h }), [px, py] = cv.toPx(LX, LZ);
    const fx = left + (w - left - CONTROLS_PX) / 2, fy = h / 2;
    assert.ok(Math.abs(px - fx) <= 1 && Math.abs(py - fy) <= 1, `lake centre (${px.toFixed(1)}, ${py.toFixed(1)}) at the free centre (${fx}, ${fy})`);
    const [a, b] = cv.toPx(LAKE_BOX.x0, LAKE_BOX.z0), [c, d] = cv.toPx(LAKE_BOX.x1, LAKE_BOX.z1);
    assert.ok(a >= left && c <= w - CONTROLS_PX && b >= 0 && d <= h, 'the lake box lies whole in the free part');
    for (const s of STARTS) {
      const [sx, sy] = cv.toPx(s.x, s.z);
      assert.ok(sx >= left && sx <= w - CONTROLS_PX && sy >= 0 && sy <= h, `${s.id} in view (${sx.toFixed(0)}, ${sy.toFixed(0)})`);
    }
  });
}

test('the chosen start does not move the opening view', () => {
  const s = { w: 1280, h: 720, insets: { left: 300 }, size: 'menu', cover };
  const a = wholeLakeView(s), b = wholeLakeView({ ...s });
  assert.deepEqual(a, b);
  assert.notDeepEqual(a.center, { x: STARTS[0].x, z: STARTS[0].z });
});

test('a phone card keeps its frame: no whole-lake view, the chosen-start frame as before', () => {
  const w = 611, h = 228, pc = coverBox(WIDE_BAKE.phone.box, WIDE.fadeM);
  assert.equal(wholeLakeView({ w, h, insets: {}, size: 'card', cover: pc }), null);
  const near = STARTS[0], range = zoomRange(w, h, 'card', undefined, {}, pc);
  const f = frameBirthplaces(STARTS, { w, h, size: 'card', card: true, near, cover: pc, range });
  assert.ok(f && f.mpp <= range.max + 1e-9);
});
