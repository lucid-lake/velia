// Setup over the live lake (ui/setupView.js): the camera turns about its own eye so the boat sits in what the card leaves; the eye never
// moves; the turn eases in and out (a cut under Reduce Motion); a card that leaves too little turns nothing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSetupView, setupShift, setupYaw, SETUP_VIEW } from '../ui/setupView.js';

const pose = () => ({ pos: [0, 3, 10], target: [0, 1, 0], fov: 50 });
// the target's screen x in NDC for a camera at pos looking at aim (y ignored: a level look)
function ndcX(p, aim, pt, aspect) {
  const fx = aim[0] - p[0], fz = aim[2] - p[2], fl = Math.hypot(fx, fz), f = [fx / fl, fz / fl], r = [-f[1], f[0]];
  const dx = pt[0] - p[0], dz = pt[2] - p[2], z = dx * f[0] + dz * f[1], x = dx * r[0] + dz * r[1];
  return x / (z * aspect * Math.tan((50 * Math.PI) / 360));
}

test('setupShift: the free area\'s centre in NDC; nothing when the card leaves under 30 % of the width', () => {
  assert.ok(Math.abs(setupShift(711, 1280) - 0.5555) < 0.001, `${setupShift(711, 1280)}`);
  assert.equal(setupShift(1000, 1280), 0, 'a card over 78 % of the width');
  assert.equal(setupShift(NaN, 1280), 0);
  assert.equal(setupShift(0, 1280), 0, 'no card: the centre');
  assert.ok(setupShift(100, 1280) <= SETUP_VIEW.maxShift);
});

test('step: eases in to put the old aim at the shift, the eye unmoved; eases out to the same pose', () => {
  const sv = createSetupView(), aspect = 16 / 9, sh = 0.55;
  let out = pose();
  for (let i = 0; i < 300; i++) out = sv.step(1 / 60, true, pose(), { shift: sh, aspect });
  assert.deepEqual(out.pos, pose().pos, 'the eye stays where it is');
  const x = ndcX(out.pos, out.target, pose().target, aspect);
  assert.ok(Math.abs(x - sh) < 0.01, `the boat's aim lands at NDC ${x.toFixed(3)}, wanted ${sh}`);
  const first = createSetupView().step(1 / 60, true, pose(), { shift: sh, aspect });
  assert.ok(Math.abs(ndcX(first.pos, first.target, pose().target, aspect)) < 0.02, 'one frame in: no jump');
  for (let i = 0; i < 300; i++) out = sv.step(1 / 60, false, pose(), { shift: 0, aspect });
  assert.ok(sv.w < 1e-3, 'eased out');
  const p = pose(); assert.equal(sv.step(1 / 60, false, p, {}), p, 'closed: the same pose object');
});

test('Reduce Motion: a cut both ways', () => {
  const sv = createSetupView(), aspect = 16 / 9;
  const a = sv.step(1 / 60, true, pose(), { shift: 0.5, aspect, reduced: true });
  assert.ok(Math.abs(ndcX(a.pos, a.target, pose().target, aspect) - 0.5) < 0.01);
  const p = pose(); assert.equal(sv.step(1 / 60, false, p, { reduced: true }), p);
});

test('setupYaw: 0 without a shift; grows with the shift', () => {
  assert.equal(setupYaw(0, 1.7, 50), 0);
  assert.ok(setupYaw(0.6, 1.7, 50) > setupYaw(0.3, 1.7, 50));
});
