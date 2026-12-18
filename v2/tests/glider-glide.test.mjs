// The one flight model (v2/sim/glider/glide.js): the real polar flown through assists, per craft, by a scripted pilot
// (tests/helpers/glidePilot.mjs) in still air. Real numbers: the hands-off glide is the polar's; a held pull never holds height (no
// free energy) and never stalls; turns cost height; a dive and its pull give back less than they took; Space never speeds the craft
// up. The Fun bar per craft (cheat on where, never on motion): 300 m lost in 12 s (the sailplane: airbrakes and a dive) or 25 s (the
// hang glider and the paraglider: the spiral); the first landmark, 300 m lower, reached inside a minute at the distance each craft
// covers in one (the paraglider 0.85 km, the hang glider 1.4 km, the sailplane 2 km); the half turn; a hands-off landing under the
// crash line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCraft, stepFrame } from '../sim/glider/glide.js';
import * as H from './helpers/glidePilot.mjs';
import { POLARS } from '../sim/glider/polars.js';

test('a break in the trees preserves the turn, a clear path or pilot input ends it', () => {
  const c = createCraft('hang', { p: { x: 0, y: 30, z: 0 }, heading: 0, speedMs: 12, w: { x: 0, y: 0, z: 0 } });
  const flat = () => 0;
  const tick = (surface, roll = 0) => stepFrame(c, { roll }, { wx: 0, wy: 0, wz: 0 }, flat, 1 / 60, surface);
  const stand = (x, z) => z < -15 && x > -20 ? 20 : 0;
  tick(stand);
  assert.equal(c.awaySide, -1);
  for (let i = 0; i < 15; i++) tick(flat);
  assert.equal(c.awaySide, -1);
  tick((x, z) => z < -15 && x < 20 ? 20 : 0);
  assert.equal(c.awaySide, -1, 'a new tree on the other side must not flip the bank');
  for (let i = 0; i < 26; i++) tick(flat);
  assert.equal(c.awaySide, 0);
  tick(stand);
  assert.ok(c.awaySide);
  tick(stand, 1);
  assert.equal(c.awaySide, 0);
});

const CRAFTS = ['para', 'hang', 'sailplane'];

test('the hands-off glide is the polar\'s own', () => {
  const want = { para: [7.5, 9.5], hang: [11, 13], sailplane: [24, 34] };
  for (const c of CRAFTS) {
    const r = H.fly(c, {}, 30);
    assert.ok(r.glide >= want[c][0] && r.glide <= want[c][1], `${c} glide ${r.glide.toFixed(1)}`);
  }
});

test('a held pull spends height, never holds it, and never asks the wing past 0.9 of its clMax', () => {
  for (const c of CRAFTS) {
    const r = H.fly(c, { pitch: -1 }, 30);
    assert.ok(r.sinkMs > 0.4, `${c} sink ${r.sinkMs.toFixed(2)} m/s`);
    assert.ok(r.clShare <= 0.9 + 1e-9, `${c}: CL at ${r.clShare.toFixed(3)} of clMax`);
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

// the Fun bar's rows per craft (the craft's fastest real way down; its first landmark)
const FUN = Object.freeze({
  sailplane: Object.freeze({ dropS: 12, how: { pitch: 1, brake: 1 }, markM: 2000 }),
  hang: Object.freeze({ dropS: 25, how: { pitch: 1, roll: 1, brake: 1 }, markM: 1400 }),
  para: Object.freeze({ dropS: 25, how: { pitch: 1, roll: 1 }, markM: 850 }),
});

test('the Fun bar: 300 m lost in 12 s (the sailplane) or 25 s (the hang glider, the paraglider: their spiral)', () => {
  for (const c of CRAFTS) { const s = H.drop(c, FUN[c].how).s; assert.ok(s <= FUN[c].dropS, `${c}: 300 m in ${s.toFixed(1)} s`); }
});

test('the Fun bar: the first landmark, 300 m lower, reached inside a minute (0.85, 1.4 and 2 km)', () => {
  for (const c of CRAFTS) { const r = H.reach(c, FUN[c].markM); assert.ok(r.s != null && r.s <= 60, `${c}: ${FUN[c].markM} m in ${r.s?.toFixed(1)} s`); }
});

test('hands off to the ground: a landing under the crash line', () => {
  for (const c of CRAFTS) { const r = H.handsOffLand(c); assert.ok(r.vDownMs < POLARS[c].crash.downMs * 0.8, `${c} ${r.vDownMs.toFixed(2)} m/s`); }
});

test('the same inputs fly the same flight', () => {
  assert.deepEqual(H.fly('hang', { pitch: 0.4, roll: -0.6, brake: 0.3 }, 10), H.fly('hang', { pitch: 0.4, roll: -0.6, brake: 0.3 }, 10));
});

test('a crosswind can carry the wing into a crown outside the heading probes', () => {
  const fly = (wx, roll) => {
    const c = createCraft('hang', { p: { x: 0, y: 30, z: 0 }, heading: 0, speedMs: 12, w: { x: wx, y: 0, z: 0 } });
    const crown = (x, z) => Math.abs(x - 14) < 2 && Math.abs(z + 84) < 4 ? 22 : 0;
    stepFrame(c, { roll }, { wx, wy: 0, wz: 0 }, () => 0, 1 / 60, crown);
    return c.awaySide;
  };
  assert.equal(fly(0, 0), 0);
  assert.ok(fly(2, 0));
  assert.equal(fly(2, 1), 0);
});
