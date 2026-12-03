// The far ground's and the resorts' names join the chart's layout only near the view (chartModel.js namesNear, NEAR_PX) and only at
// the zooms that show them (FAR_NAME_MPP; the resorts' at every zoom): outside, a name never shows and would only cost the sort each frame.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { namesNear, NEAR_PX, FAR_NAMES, FAR_NAME_MPP, layoutLabels } from '../ui/chart/chartModel.js';
import { resortNames, PISTE } from '../ui/chart/pistes.js';
import { PISTE_BAKE } from '../ui/chart/pistesData.js';

const view = (cx, cz, mpp) => ({ cx, cz, mpp });

test('namesNear: a close view of the bay keeps none of the far names and none of the resorts', () => {
  const v = view(700, -560, 6.5);
  assert.equal(namesNear(FAR_NAMES, v, 1280, 720).length, 0);
  assert.equal(namesNear(resortNames(PISTE_BAKE, v.mpp), v, 1280, 720).length, 0);
});

test('namesNear: the whole lake at 3440 x 1440 keeps every far name and every resort it can show', () => {
  const v = view(193.75, -14050, 29.375);
  assert.ok(v.mpp >= FAR_NAME_MPP && v.mpp >= PISTE.farMpp);
  assert.equal(namesNear(FAR_NAMES, v, 3440, 1440).length, FAR_NAMES.length);
  assert.equal(namesNear(resortNames(PISTE_BAKE, v.mpp), v, 3440, 1440).length, PISTE_BAKE.resorts.length);
});

test('namesNear: the margin is the layout\'s own far skip (a name just inside it kept, just past it dropped)', () => {
  const v = view(0, 0, 10), n = (x) => ({ id: `t${x}`, x, z: 0 });
  const edge = (640 + NEAR_PX) * 10;
  assert.deepEqual(namesNear([n(edge - 5), n(edge + 5)], v, 1280, 720).map((q) => q.x), [edge - 5]);
  assert.equal(NEAR_PX, 600);
});

test('a culled name could never have shown: the layout marks every dropped name unshown anyway', () => {
  const v = view(700, -560, 6.5), toPx = (x, z, o) => { o[0] = 640 + (x - v.cx) / v.mpp; o[1] = 360 + (z - v.cz) / v.mpp; return o; };
  const all = [...FAR_NAMES, ...resortNames(PISTE_BAKE, v.mpp)], kept = new Set(namesNear(all, v, 1280, 720).map((q) => q.id));
  const lay = layoutLabels(all, toPx, () => ({ w: 120, h: 16 }), { w: 1280, h: 720, mpp: v.mpp, cx: v.cx, cz: v.cz });
  for (const L of lay) if (!kept.has(L.id)) assert.equal(L.shown, false, `${L.id} dropped but would have shown`);
});
