// The keys' feel (sim/gliderInput.js) on the glider's flight (sim/glider/glide.js), as the page flies them: keys held → the key ramp →
// the flight, one 1/60 s frame at a time, 300 m up in still air. A tap is a small, smooth bank with no kick back; a hold rolls in to a
// moderate bank and keeps it, held on it steepens to the craft's limit; let go, it rolls out at the craft's roll rate with no
// overshoot; W taps bend the path without a porpoise; the hang glider rolls in quicker than the paraglider and the sailplane. The weight shift the page draws reads
// the eased command.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createKeyRamp } from '../sim/gliderInput.js';
import * as A from '../sim/glider/glide.js';
import { createGliderPlayer } from '../living/gliderPlayer.js';
import { createSun } from '../sim/sun.js';

const DT = 1 / 60, DEG = 180 / Math.PI, CRAFTS = ['hang', 'para', 'sailplane'];
const STILL = Object.freeze({ wx: 0, wy: 0, wz: 0, dw: 0, dg: 0, gw: 0, gx: 0, gz: 0 });
// keys: [[from s, to s, code], …]; → a row a frame: { t, roll, pitch, bank (°), rate (°/s), gamma (°), gRate (°/s) }
function fly(craft, keys, s) {
  const c = A.createCraft(craft, { p: { x: 0, y: 300, z: 0 }, heading: 0, speedMs: A.trimMs(craft, 300), w: { x: 0, y: 0, z: 0 } });
  const ramp = createKeyRamp(), ctl = { roll: 0, pitch: 0, brake: 0 }, rows = [], path = () => Math.asin(c.v.y / A.airspeed(c));
  let bank = c.bank, gamma = path();
  for (let i = 0; i < s / DT; i++) {
    const t = i * DT, held = new Set(keys.filter(([a, b]) => t >= a - 1e-9 && t < b - 1e-9).map((k) => k[2]));
    ramp.step(DT, held, ctl, craft);
    c.p.y = 300;   // held up here: the guard and the ground stay out of it
    A.stepFrame(c, { roll: ctl.roll, pitch: ctl.pitch, brake: 0 }, STILL, () => 0, DT);
    const g = path();
    rows.push({ t, roll: ctl.roll, pitch: ctl.pitch, bank: c.bank * DEG, rate: (c.bank - bank) / DT * DEG, gamma: g * DEG, gRate: (g - gamma) / DT * DEG });
    bank = c.bank; gamma = g;
  }
  return rows;
}
const span = (rows, a, b, k) => { const v = rows.filter((r) => r.t >= a && r.t < b).map((r) => r[k]); return [Math.min(...v), Math.max(...v)]; };
// the largest change of a rate from one frame to the next (°/s per frame): a step in it is the kick a player feels
const jerk = (rows, k) => Math.max(...rows.slice(1).map((r, i) => Math.abs(r[k] - rows[i][k])));

test('a 0.1 s tap of D: a small, smooth bank; the roll rate peaks under 25°/s, never kicks back past 10°/s, and moves under 3°/s a frame', () => {
  for (const craft of CRAFTS) {
    const rows = fly(craft, [[0.5, 0.6, 'KeyD']], 3);
    const [lo, hi] = span(rows, 0, 3, 'rate'), peak = span(rows, 0, 3, 'bank')[1];
    assert.ok(peak > 1 && peak < 5, `${craft}: the tap's bank ${peak.toFixed(2)}°`);
    assert.ok(hi < 25 && lo > -10, `${craft}: the roll rate ${lo.toFixed(1)} to ${hi.toFixed(1)}°/s`);
    assert.ok(jerk(rows, 'rate') < 3, `${craft}: the roll rate's step ${jerk(rows, 'rate').toFixed(2)}°/s a frame`);
  }
});

test('a 2 s hold of D rolls in to a moderate bank and keeps it: 20 to 40°, within 1° over the hold\'s last half second, never rolling back', () => {
  for (const craft of CRAFTS) {
    const rows = fly(craft, [[0.5, 2.5, 'KeyD']], 2.5);
    const [lo, hi] = span(rows, 2.0, 2.5, 'bank');
    assert.ok(lo > 20 && hi < 40 && hi - lo < 1, `${craft}: the bank ${lo.toFixed(2)} to ${hi.toFixed(2)}° from 1.5 to 2 s of the hold`);
    assert.ok(rows.every((r, i) => i === 0 || r.bank >= rows[i - 1].bank - 1e-3), `${craft}: never back while held`);
  }
});

test('held on, the bank steepens to the craft\'s limit: 4 s of A reaches 57° or more', () => {
  for (const craft of CRAFTS) {
    const rows = fly(craft, [[0.5, 4.5, 'KeyA']], 4.5);
    assert.ok(rows.at(-1).bank < -0.95 * A.GLIDE[craft].bankDeg, `${craft}: ${rows.at(-1).bank.toFixed(1)}°`);
  }
});

test('let go, the wing rolls out smoothly at the craft\'s roll rate: nine tenths out within that rate\'s time and 0.7 s (the key\'s own ease), level 0.6 s after, no overshoot', () => {
  for (const craft of CRAFTS) {
    for (const holdS of [2, 4]) {
      const rows = fly(craft, [[0.5, 0.5 + holdS, 'KeyD']], 0.5 + holdS + 3), at = rows.find((r) => r.t >= 0.5 + holdS - 1e-9), b0 = at.bank;
      const out = rows.filter((r) => r.t >= at.t);
      const tenth = out.find((r) => r.bank < 0.1 * b0).t - at.t, level = out.find((r) => r.bank < 1).t - at.t, rateS = 0.9 * b0 / A.GLIDE[craft].rollDegS;
      assert.ok(tenth < rateS + 0.7 && level < tenth + 0.6, `${craft} from ${b0.toFixed(0)}°: 90 % out in ${tenth.toFixed(2)} s (the roll rate's ${rateS.toFixed(2)} s), under 1° in ${level.toFixed(2)} s`);
      assert.ok(Math.min(...out.map((r) => r.bank)) > -0.05, `${craft}: no overshoot (${Math.min(...out.map((r) => r.bank)).toFixed(3)}°)`);
      assert.ok(Math.max(...out.map((r) => Math.abs(r.rate))) < A.GLIDE[craft].rollDegS + 1, `${craft}: the roll-out's rate ${Math.max(...out.map((r) => Math.abs(r.rate))).toFixed(1)}°/s`);
      assert.equal(out.at(-1).roll, 0, 'the command back on exactly 0: hands off');
    }
  }
});

test('W taps bend the path smoothly: the path\'s rate under 15°/s, its step under 2°/s a frame; the speed a tap gained comes back as under 1° of climb, never a porpoise', () => {
  for (const craft of CRAFTS) {
    const rows = fly(craft, [[0.5, 0.6, 'KeyW'], [2.0, 2.1, 'KeyW']], 4);
    const g0 = rows[20].gamma, [lo, hi] = span(rows, 0.5, 4, 'gRate');
    assert.ok(hi < 15 && lo > -15, `${craft}: the path's rate ${lo.toFixed(1)} to ${hi.toFixed(1)}°/s`);
    assert.ok(jerk(rows, 'gRate') < 2, `${craft}: the path rate's step ${jerk(rows, 'gRate').toFixed(2)}°/s a frame`);
    assert.ok(span(rows, 0.5, 4, 'gamma')[1] < g0 + 1, `${craft}: no porpoise above the glide (${(span(rows, 0.5, 4, 'gamma')[1] - g0).toFixed(3)}°)`);
    assert.ok(span(rows, 0.5, 4, 'gamma')[0] < g0 - 0.5, `${craft}: the taps do bend it`);
  }
});

test('the hang glider rolls in quicker than the paraglider, the paraglider quicker than the sailplane (to 0.8 of the hold\'s bank)', () => {
  const to = (craft) => fly(craft, [[0, 3, 'KeyD']], 3).find((r) => r.bank >= 0.8 * 0.5 * A.GLIDE[craft].bankDeg).t;
  const [h, p, s] = CRAFTS.map(to);
  assert.ok(h < p && p < s, `0.8 of the hold's bank in ${h.toFixed(2)}, ${p.toFixed(2)}, ${s.toFixed(2)} s`);
});

test('the weight shift the page draws reads the eased command: a tap moves the bar under 0.05 a frame and never steps', () => {
  const sun = createSun(), poses = [];
  const B = { state: { x: 0, z: 0 }, phys: { state: { heading: 0, trueWind: { angle: 0 } } }, driven: true, drive() {}, drivenBy: () => false };
  const G = createGliderPlayer({ B, height: () => -50, windField: { sample: () => ({ vx: 0, vz: 0, speed: 0 }) }, windT: () => 0, aloft: () => null,
    hour: () => 15, glideHour() {}, sunAt: (h) => sun.sunAt(h), towns: [], seed: 1, render: () => ({ update(p) { if (p) poses.push(p.shift); } }), services: () => null,
    reduced: () => false, veil: null, headless: true, aspect: () => 16 / 9, card: () => false, wheelOpen: () => false, played: () => 'boat', craft: () => 'hang',
    birds: () => ({ guide() {}, setAir() {} }), heli: () => ({ gliderPass() { return null; }, glider() {} }) });
  G.swap();
  const run = (n) => { for (let i = 0; i < n; i++) { G.camera(DT, {}, null); G.step(DT); } };
  run(30); G.place({ x: 0, y: 400, z: 0, heading: 0 }); run(10);
  const from = poses.length;
  G.hold(['KeyD']); run(6); G.hold([]); run(90);
  const sh = poses.slice(from), step = Math.max(...sh.slice(1).map((v, i) => Math.abs(v - sh[i])));
  assert.ok(Math.max(...sh) > 0.02, `the bar moved (${Math.max(...sh).toFixed(3)})`);
  assert.ok(step < 0.05, `the bar's largest step ${step.toFixed(3)} a frame`);
});
