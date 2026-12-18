// The one flight model (v2/sim/glider/glide.js): the real polar flown through assists, per craft, by a scripted pilot
// (tests/helpers/glidePilot.mjs) in still air. Real numbers: the hands-off glide is the polar's; a held pull never holds height (no
// free energy) and never stalls; turns cost height; a dive and its pull give back less than they took; Space never speeds the craft
// up. The fun rows as measured: 300 m lost (sailplane: airbrakes and a dive; hang glider and paraglider: the spiral), a mark reached
// 300 m lower inside the craft's minute, the half turn, a hands-off landing under the crash line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as H from './helpers/glidePilot.mjs';
import { POLARS } from '../sim/glider/polars.js';

const CRAFTS = ['para', 'hang', 'sailplane'];

test('the hands-off glide is the polar\'s own', () => {
  const want = { para: [7.5, 9.5], hang: [11, 13], sailplane: [24, 34] };
  for (const c of CRAFTS) {
    const r = H.fly(c, {}, 30);
    assert.ok(r.glide >= want[c][0] && r.glide <= want[c][1], `${c} glide ${r.glide.toFixed(1)}`);
  }
});

test('a held pull spends height, never holds it, and never stalls', () => {
  for (const c of CRAFTS) {
    const r = H.fly(c, { pitch: -1 }, 30);
    assert.ok(r.sinkMs > 0.4, `${c} sink ${r.sinkMs.toFixed(2)} m/s`);
    assert.equal(r.stallMax, 0, c);
  }
});

test('a turn costs height; the half turn is the bank\'s own physics', () => {
  const most = { para: 5.5, hang: 5.5, sailplane: 7.5 };
  for (const c of CRAFTS) {
    assert.ok(H.fly(c, { roll: 1 }, 30).sinkMs > 1.5 * H.fly(c, {}, 30).sinkMs * 0.9, c);
    const s = H.turn180(c);
    assert.ok(s > 3 && s <= most[c], `${c} 180° in ${s.toFixed(2)} s`);
  }
});

test('a dive and its pull give back less height than they cost', () => {
  for (const c of CRAFTS) { const r = H.dip(c); assert.ok(r.back < 0.9, `${c} back ${r.back.toFixed(2)}`); }
  assert.ok(H.dip('sailplane').back > 0.6);
});

test('Space never speeds the craft up and steepens the glide', () => {
  for (const c of CRAFTS) {
    const free = H.fly(c, {}, 30), brk = H.fly(c, { brake: 1 }, 30);
    assert.ok(brk.vMaxKmh <= free.vMaxKmh + 0.5, c);
    assert.ok(brk.glide < free.glide * 0.6, `${c} glide ${brk.glide.toFixed(1)}`);
  }
});

test('300 m lost: the sailplane in 12 s, the hang glider and the paraglider in their spiral', () => {
  assert.ok(H.drop('sailplane', { pitch: 1, brake: 1 }).s <= 12.5);
  assert.ok(H.drop('hang', { pitch: 1, roll: 1, brake: 1 }).s <= 22);
  assert.ok(H.drop('para', { pitch: 1, roll: 1 }).s <= 24);
});

test('a mark 300 m lower, reached inside the craft\'s minute', () => {
  const far = { para: [1000, 72], hang: [1500, 68], sailplane: [2000, 60] };
  for (const c of CRAFTS) { const r = H.reach(c, far[c][0]); assert.ok(r.s != null && r.s <= far[c][1], `${c} ${r.s}`); }
});

test('hands off to the ground: a landing under the crash line', () => {
  for (const c of CRAFTS) { const r = H.handsOffLand(c); assert.ok(r.vDownMs < POLARS[c].crash.downMs * 0.8, `${c} ${r.vDownMs.toFixed(2)} m/s`); }
});

test('the same inputs fly the same flight', () => {
  assert.deepEqual(H.fly('hang', { pitch: 0.4, roll: -0.6, brake: 0.3 }, 10), H.fly('hang', { pitch: 0.4, roll: -0.6, brake: 0.3 }, 10));
});
