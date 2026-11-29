// The boom's hero detail (v2/render/boat/boomBag.js): the stowed main's lazy bag zipped shut with the sails down and unzipped by the
// crew for the hoist, its folds, its colours from the boat's canvas, the lazy jacks on its D-rings, the boom's detail range, the
// device policy (src/core/features.js boomDetail). Behaviour: the builders' output, not the source.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bagMesh, refillBag, bagOpen, bagTop, BAG2, BAG_OPEN } from '../render/boat/boomBag.js';
import { buildRigParts, lineSet, mainPoint, sailParams } from '../render/boat/mesh.js';
import { POLICIES } from '../../src/core/features.js';
import { GOOSENECK_PIN } from '../../src/boat/rig.js';

const span = (m, axis, [first, count] = [0, m.index.length]) => {
  let lo = Infinity, hi = -Infinity;
  for (let i = first; i < first + count; i++) { const v = m.position[3 * m.index[i] + axis]; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  return [lo, hi];
};

test('shut with the sails down: a closed loaf over the boom, its top edges under the zip; open for the hoist: the sides flared to the jacks', () => {
  const shut = bagMesh(0), open = bagMesh(1);
  const [, yTop] = span(shut, 1, shut.ranges.outer), [, xMax] = span(shut, 0, shut.ranges.outer);
  assert.ok(yTop > 0.38 && yTop < 0.46, `the stack ${yTop.toFixed(3)} m over the boom's axis`);
  assert.ok(xMax > 0.15 && xMax < 0.2, `the bag's half width ${xMax.toFixed(3)} m`);
  // shut, the top edges meet at the zip; open, they stand apart, held up at the jacks
  for (const zj of BAG2.jacks) {
    assert.ok(bagTop(zj, 1, 0)[0] < 0.03, 'shut: the D-ring at the zip');
    assert.ok(bagTop(zj, 1, 1)[0] > 0.15, 'open: the D-ring on the flared side');
  }
  assert.ok(open.position.every(Number.isFinite) && shut.position.every(Number.isFinite));
  // the same topology refilled in place (the hoist): a refilled shut bag matches a built open one
  refillBag(shut, 1);
  let d = 0; for (let i = 0; i < shut.position.length; i++) d = Math.max(d, Math.abs(shut.position[i] - open.position[i]));
  assert.ok(d < 1e-6, `refill = build (${d})`);
});

test('the crew unzips before the hoist\'s first metre; the flaked main is not drawn while the bag is shut', () => {
  assert.equal(bagOpen(1), 0); assert.equal(bagOpen(0), 1); assert.equal(bagOpen(BAG_OPEN.open), 1);
  assert.ok(bagOpen(0.95) > 0 && bagOpen(0.95) < 1);
  assert.ok(BAG_OPEN.mainHidden > BAG_OPEN.open && BAG_OPEN.mainHidden < BAG_OPEN.shut);
  // where the main shows again (furl just under mainHidden), its head is still low: under 0.6 m over the boom, beside the opening bag
  const s = sailParams({ boomAngle: 0, furl: BAG_OPEN.mainHidden - 0.001 }).main;
  const head = mainPoint(0, 1, s, null, [0, 0, 0]);
  assert.ok(head[1] - GOOSENECK_PIN[1] < 0.6, `the head ${(head[1] - GOOSENECK_PIN[1]).toFixed(2)} m up`);
});

test('the cloth is not smooth: folds of the flaked main, seams and the trim\'s binding; the colours follow the boat\'s canvas', () => {
  const m = bagMesh(0), W = m.nS + 1, mid = Math.floor(m.nS / 2);
  // the mid row's outward offset along the bag varies (the folds), by millimetres to a centimetre or two
  const xs = m.Z.map((_, j) => m.position[3 * (m.base.outer[0] + j * W + mid)]);
  const inner = xs.slice(10, -10), rough = Math.max(...inner.map((x, k) => Math.abs(x - (xs[k + 9] + xs[k + 11]) / 2)));
  assert.ok(rough > 0.002 && rough < 0.03, `the folds' relief ${rough.toFixed(4)} m`);
  // two colours at least: the canvas and the trim (the binding, the patches), and a toast bag differs from a navy one
  const toast = bagMesh(0, { canvas: 'c' }), navy = bagMesh(0, { canvas: 'a' });
  const at = (mm, v) => [...mm.color.slice(3 * v, 3 * v + 3)];
  const v = m.base.outer[0] + 40 * W + mid;
  assert.notDeepEqual(at(toast, v), at(navy, v));
  const top = at(toast, toast.base.outer[0] + 40 * W + m.nS), body = at(toast, v);
  assert.ok(top[2] / top[0] > body[2] / body[0] + 0.2, 'the binding along the top edge in the navy trim');
});

test('the lazy jacks end on the bag\'s D-rings, shut or open', () => {
  for (const furl of [1, 0]) {
    const st = { boomAngle: 0, furl }, open = bagOpen(furl);
    const jacks = lineSet(st, 0).filter((l) => /lazyjack/.test(l.name));
    assert.equal(jacks.length, 4);
    const ends = jacks.map((l) => l.points[l.points.length - 1]);
    for (const e of ends) {
      const ring = bagTop(e[2] - GOOSENECK_PIN[2], Math.sign(e[0]) || 1, open);
      assert.ok(Math.abs(e[1] - GOOSENECK_PIN[1] - ring[1]) < 0.02, `furl ${furl}: the jack ends at the ring's height (${(e[1] - GOOSENECK_PIN[1]).toFixed(3)} vs ${ring[1].toFixed(3)})`);
    }
  }
});

test('the boom\'s fine parts are a detail range after its core; the policy keeps them off a phone', () => {
  const r = buildRigParts();
  assert.ok(r.boom.coreCount > 0 && r.boom.coreCount < r.boom.index.length, 'the core first, the detail after');
  const detailTris = (r.boom.index.length - r.boom.coreCount) / 3, bag = bagMesh(0);
  assert.ok(detailTris + bag.ranges.detail[1] / 3 < 2600, `the detail range ${detailTris} + ${bag.ranges.detail[1] / 3} triangles`);
  assert.ok(bag.triangles < 9000, `the bag ${bag.triangles} triangles`);
  const tier = (p, headless = false, flags = {}) => POLICIES.boomDetail.tier(p, { headless, flags });
  assert.equal(tier({ form: 'desktop', gpu: 0 }), 'on');
  assert.equal(tier({ form: 'tablet', gpu: 1 }), 'on');
  assert.equal(tier({ form: 'desktop', gpu: 3 }), 'on');
  assert.equal(tier({ form: 'phone', gpu: 0 }), 'off');
  assert.equal(tier({ form: 'phone', gpu: 0 }, true), 'on', 'a capture');
  assert.equal(tier({ form: 'phone', gpu: 0 }, false, { boomdetail: '1' }), 'on');
  assert.equal(tier({ form: 'desktop', gpu: 0 }, false, { boomdetail: '0' }), 'off');
});

test('the main down or stowed: the drawn boom sits on the centreline, eased there as the sail drops and out again as it goes up', async () => {
  const { drawnPose, stowedK } = await import('../render/boat/drawnTrim.js');
  const pose = (furl) => drawnPose({ boomAngle: 1.2, mainSheet: 1.4, furl }).boomAngle;
  assert.ok(Math.abs(pose(1)) < 1e-9, 'down: amidships');
  assert.ok(pose(0) > 1.1, 'set: the sheet\'s angle');
  const steps = [0, 0.2, 0.4, 0.6, 0.8, 1].map(pose);
  for (let k = 1; k < steps.length; k++) assert.ok(steps[k] <= steps[k - 1] + 1e-9, 'it eases in steadily as the furl grows');
  assert.equal(stowedK(0), 0); assert.equal(stowedK(1), 1);
  const navy = bagMesh(0, { colour: 'navy' }), toast = bagMesh(0, { colour: 'canvas' });
  assert.ok(navy.color[3 * navy.base.outer[0] + 3 * 11 + 5 * 3 + 2] !== toast.color[3 * toast.base.outer[0] + 3 * 11 + 5 * 3 + 2], 'the navy bag differs');
});
