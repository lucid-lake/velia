// The chart's cached layer while following (v2/ui/chart/chartFollow.js): a boat at 6 kn on the in-play chart (3.2 m/px) for 30 s of
// 60 Hz frames redraws a few times a second, lays the names out a few times in all, and slides the drawn layer between redraws.
import test from 'node:test';
import assert from 'node:assert/strict';
import { FOLLOW, createFollow } from '../ui/chart/chartFollow.js';

const KN = 0.514444;
// a follow: the view centred on a boat sailing east at kn knots, frames of 1/hz s; returns the redraws, layouts and largest slide
function sail({ kn = 6, mpp = 3.2, hz = 60, s = 30, turn = 0 } = {}) {
  const f = createFollow();
  let draws = 0, layouts = 0, slideMax = 0;
  for (let i = 0; i <= s * hz; i++) {
    const t = (i * 1000) / hz, x = kn * KN * (t / 1000), v = { cx: x, cz: 0, mpp }, m = { x, z: 0, heading: Math.PI / 2 + turn * (t / 1000) };
    if (f.drawDue(v, m, t)) {
      draws++; f.drew(v, m, t);
      if (f.layoutDue(v, t)) { layouts++; f.laidOut(v, t); }
    } else { const d = f.offset(v); slideMax = Math.max(slideMax, Math.hypot(d[0], d[1])); }
  }
  return { draws, layouts, slideMax };
}

test('6 kn at 3.2 m/px: a redraw a fraction of a pixel apart (the floor rate), names laid out a few times in 30 s', () => {
  const r = sail();
  assert.ok(r.draws <= 30 * FOLLOW.floorHz + 2 && r.draws >= 30 * FOLLOW.floorHz - 2, `${r.draws} redraws in 30 s of 1800 frames`);
  assert.ok(r.layouts >= 2 && r.layouts <= 5, `${r.layouts} layouts (one each ${FOLLOW.layoutPx} px)`);
  assert.ok(r.slideMax < FOLLOW.drawPx, `the layer slid ${r.slideMax.toFixed(2)} px at most between redraws`);
});

test('twice the speed at the closest zoom: redraws tied to the pixels crossed, capped at maxHz; layouts at most layoutHz', () => {
  const r = sail({ kn: 12, mpp: 1.2 });   // 5.1 px a second
  assert.ok(r.draws >= 30 * 5.1 / FOLLOW.drawPx * 0.9 && r.draws <= 30 * FOLLOW.maxHz + 1, `${r.draws} redraws`);
  assert.ok(r.layouts <= 30 * FOLLOW.layoutHz + 1 && r.layouts >= 5, `${r.layouts} layouts`);
  const fast = sail({ kn: 60, mpp: 1.2 });   // 26 px a second: every frame would be due by pixels alone
  assert.ok(fast.draws <= 30 * FOLLOW.maxHz + 1, `${fast.draws} redraws at most ${FOLLOW.maxHz} a second`);
  assert.ok(fast.layouts <= 30 * FOLLOW.layoutHz + 1, `${fast.layouts} layouts at most ${FOLLOW.layoutHz} a second`);
});

test('a turn redraws as she turns; a still view and boat redraw at the floor only; a zoom has no offset', () => {
  const still = createFollow(), v = { cx: 0, cz: 0, mpp: 3 }, m = { x: 0, z: 0, heading: 0 };
  let n = 0; for (let i = 0; i <= 600; i++) { const t = (i * 1000) / 60; if (still.drawDue(v, m, t)) { n++; still.drew(v, m, t); } }
  assert.ok(n <= 10 * FOLLOW.floorHz + 1, `${n} redraws in 10 s standing still`);
  let k = 0; for (let i = 0; i <= 600; i++) { const t = 20000 + (i * 1000) / 60; if (still.drawDue(v, null, t)) { k++; still.drew(v, null, t); } }
  assert.equal(k, 1, 'no mark, no motion: the one redraw that drops the mark');
  assert.ok(sail({ kn: 0, turn: 0.5 }).draws > sail({ kn: 0 }).draws, 'a turn of 0.5 rad/s redraws more than none');
  assert.equal(still.offset({ ...v, mpp: 4 }), null);
  const f = createFollow(); f.laidOut(v, 0);
  assert.deepEqual(f.shift({ cx: 32, cz: -16, mpp: 3.2 }), [0, 0], 'a zoom: no shift (it is laid out again)');
  assert.deepEqual(f.shift({ cx: 30, cz: -15, mpp: 3 }), [10, -5]);
});
