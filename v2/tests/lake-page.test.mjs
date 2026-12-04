// A page over the live lake (ui/lakePage.js): which pages are over the lake (the card's Help pages at home or in the menu, a book
// opened over the card or in play), what frames the boat (the open book, else the card), the place a page takes (Setup's card's left
// edge, the lake's share kept on the right); the camera turns about its own eye so the boat sits in what the page leaves; the eye never
// moves; the turn eases in and out (a cut under Reduce Motion); a page that leaves too little turns nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../../tests/helpers/dom-helm.mjs';
import { createLakeView, lakeShift, lakeYaw, LAKE_VIEW, pagePlace, openOver, lakePageWanted, frameRight } from '../ui/lakePage.js';

const pose = () => ({ pos: [0, 3, 10], target: [0, 1, 0], fov: 50 });
// the target's screen x in NDC for a camera at pos looking at aim (y ignored: a level look)
function ndcX(p, aim, pt, aspect) {
  const fx = aim[0] - p[0], fz = aim[2] - p[2], fl = Math.hypot(fx, fz), f = [fx / fl, fz / fl], r = [-f[1], f[0]];
  const dx = pt[0] - p[0], dz = pt[2] - p[2], z = dx * f[0] + dz * f[1], x = dx * r[0] + dz * r[1];
  return x / (z * aspect * Math.tan((50 * Math.PI) / 360));
}

test('lakeShift: the free area\'s centre in NDC; nothing when the page leaves under 30 % of the width', () => {
  assert.ok(Math.abs(lakeShift(711, 1280) - 0.5555) < 0.001, `${lakeShift(711, 1280)}`);
  assert.equal(lakeShift(1000, 1280), 0, 'a page over 78 % of the width');
  assert.equal(lakeShift(NaN, 1280), 0);
  assert.equal(lakeShift(0, 1280), 0, 'no page: the centre');
  assert.ok(lakeShift(100, 1280) <= LAKE_VIEW.maxShift);
});

test('step: eases in to put the old aim at the shift, the eye unmoved; eases out to the same pose', () => {
  const sv = createLakeView(), aspect = 16 / 9, sh = 0.55;
  let out = pose();
  for (let i = 0; i < 300; i++) out = sv.step(1 / 60, true, pose(), { shift: sh, aspect });
  assert.deepEqual(out.pos, pose().pos, 'the eye stays where it is');
  const x = ndcX(out.pos, out.target, pose().target, aspect);
  assert.ok(Math.abs(x - sh) < 0.01, `the boat's aim lands at NDC ${x.toFixed(3)}, wanted ${sh}`);
  const first = createLakeView().step(1 / 60, true, pose(), { shift: sh, aspect });
  assert.ok(Math.abs(ndcX(first.pos, first.target, pose().target, aspect)) < 0.02, 'one frame in: no jump');
  for (let i = 0; i < 300; i++) out = sv.step(1 / 60, false, pose(), { shift: 0, aspect });
  assert.ok(sv.w < 1e-3, 'eased out');
  const p = pose(); assert.equal(sv.step(1 / 60, false, p, {}), p, 'closed: the same pose object');
});

test('Reduce Motion: a cut both ways', () => {
  const sv = createLakeView(), aspect = 16 / 9;
  const a = sv.step(1 / 60, true, pose(), { shift: 0.5, aspect, reduced: true });
  assert.ok(Math.abs(ndcX(a.pos, a.target, pose().target, aspect) - 0.5) < 0.01);
  const p = pose(); assert.equal(sv.step(1 / 60, false, p, { reduced: true }), p);
});

test('lakeYaw: 0 without a shift; grows with the shift', () => {
  assert.equal(lakeYaw(0, 1.7, 50), 0);
  assert.ok(lakeYaw(0.6, 1.7, 50) > lakeYaw(0.3, 1.7, 50));
});

test('pagePlace: Setup\'s card\'s left edge, and a right edge that leaves the lake its share', () => {
  assert.deepEqual(pagePlace(1280), { x: 60, right: 880 });
  assert.equal(pagePlace(400).x, 24); assert.equal(pagePlace(2560).x, 84);
  for (const vw of [1024, 1280, 1920]) assert.ok(lakeShift(pagePlace(vw).right, vw) > 0, `${vw}: a page at the right edge still frames the boat`);
});

test('which pages are over the lake, and what frames the boat', () => {
  const D = installDom();
  try {
    const root = document.createElement('div'); root.id = 'lk-load'; document.body.appendChild(root);
    const card = document.createElement('div'); card.className = 'lk-card'; root.appendChild(card);
    card.getBoundingClientRect = () => ({ left: 61, right: 711, width: 650 });
    const at = (state, pg, { off = false } = {}) => { root.dataset.state = state; if (pg) { root.dataset.pg = pg; root.setAttribute('data-help', ''); } else { delete root.dataset.pg; root.removeAttribute('data-help'); } root.toggleAttribute('data-off', off); };
    for (const pg of ['settings', 'keys', 'news', 'credits', 'about', 'feedback']) { at('menu', pg); assert.equal(lakePageWanted(root), true, `${pg} in the menu`); at('home', pg); assert.equal(lakePageWanted(root), true, `${pg} at home`); }
    at('menu', null); assert.equal(lakePageWanted(root), false, 'the Menu card itself keeps the chart');
    at('menu', 'keys', { off: true }); assert.equal(lakePageWanted(root), false, 'a closing card');
    at('gone', null); assert.equal(lakePageWanted(root), false, 'in play, no page');
    root.dataset.pg = 'waters'; root.dataset.state = 'menu'; assert.equal(lakePageWanted(root), false, 'a card page that is not Help keeps the chart');
    assert.equal(frameRight(document), 711, 'the card frames the boat');
    const box = document.createElement('div'); box.getBoundingClientRect = () => ({ left: 60, right: 870, width: 810 });
    at('gone', null); const end = openOver('logbook', box, root);
    assert.equal(root.dataset.over, 'logbook'); assert.equal(lakePageWanted(root), true, 'a book in play'); assert.equal(frameRight(document), 870, 'the book frames the boat');
    at('menu', null); assert.equal(lakePageWanted(root), true, 'a book over the menu');
    at('out', null); assert.equal(lakePageWanted(root), false, 'a start under way');
    end(); assert.equal(root.dataset.over, undefined); at('menu', null); assert.equal(lakePageWanted(root), false, 'closed: the chart back');
    assert.equal(frameRight(document), 711);
    root.dataset.over = 'stale'; assert.equal(lakePageWanted(root), false, 'an over word with no open book is nothing');
  } finally { D?.uninstall?.(); }
});
