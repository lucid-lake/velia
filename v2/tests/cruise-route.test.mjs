// Cruise's scenic round from any birthplace and its look at her bow (v2/cruise/rounds.js, v2/cruise/frontSwing.js): every
// birthplace gets its own round of plan-safe, deep stops near it, each leg a path the planner finds on the whole-lake chart;
// the swing's timing, hold and return, and no swing in a tack, a drag or under Reduce Motion.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { decodePlanGrid, planChart, PLAN_FILE } from '../ui/planChart.js';
import { chartInputs } from '../cruise/chartRows.js';
import { roundFor, roundStops } from '../cruise/rounds.js';
import { createFrontSwing, rotatePose, SWING } from '../cruise/frontSwing.js';
import { listBirthplaces } from '../sim/birthplace.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { findPath, Navigator } from '../../src/sim/modes/chill/navigator.js';

const DEG = Math.PI / 180;
let chartC = null;
const chart = () => (chartC ??= planChart(decodePlanGrid(new Uint8Array(gunzipSync(readFileSync(new URL(PLAN_FILE))))),
  chartInputs(JSON.parse(readFileSync(new URL('../cruise/chartWorld.json', import.meta.url), 'utf8')))));
const WANT = { fannette: 'emerald', narrows: 'emerald', lake: 'rubicon', 'ski-run': 'south', harbour: 'south', 'tahoe-city': 'tahoeCity', 'zephyr-cove': 'zephyr', 'zephyr-deep': 'zephyr' };

test('every birthplace sails its own round: deep, plan-safe stops near her, each leg a path, the loop closed', () => {
  const C = chart(), rows = listBirthplaces(CURRENT_WATERS, { all: true });
  assert.ok(rows.length >= 6);
  for (const b of rows) {
    for (const seed of [1, 7]) {
      const r = roundFor(CURRENT_WATERS, C, { x: b.x, z: b.z, birth: b.id, seed });
      assert.ok(r, `${b.id}: a round`);
      assert.equal(r.id, WANT[b.id] ?? r.id, `${b.id}: its own part of the lake`);
      assert.ok(r.route.length >= 5, `${b.id}: ${r.route.length} stops`);
      for (const s of r.route) {
        assert.ok(C.marginAt(...s.at) >= 20, `${b.id} ${s.key}: plan margin ${C.marginAt(...s.at)}`);
        assert.ok(C.depthAt(...s.at) >= 5, `${b.id} ${s.key}: depth ${C.depthAt(...s.at)} m`);
      }
      // the first leg from where she is: a stop within 3 km (never a passage back across the lake)
      const nav = new Navigator({ chart: C, route: r.route, seed });
      nav.pickNearest(b.x, b.z);
      const T = nav.target;
      assert.ok(Math.hypot(T.at[0] - b.x, T.at[1] - b.z) < 3000, `${b.id}: first stop ${T.key} near`);
      if (seed !== 1) continue;
      r.route.forEach((s, i) => {
        const q = r.route[(i + 1) % r.route.length].at, P = findPath(C, s.at, q), end = P?.at(-1);
        assert.ok(end && Math.hypot(end[0] - q[0], end[1] - q[1]) <= 40, `${b.id}: leg ${s.key} → next has a path`);
      });
    }
  }
});

test('a start with no birthplace takes the nearest round; a chart without its stops gets none', () => {
  const C = chart();
  assert.equal(roundFor(CURRENT_WATERS, C, { x: 11000, z: -1500 })?.id, 'south');
  assert.equal(roundFor(CURRENT_WATERS, C, { x: 2500, z: -5200 })?.id, 'rubicon');
  const tiny = { marginAt: () => -1 };
  assert.equal(roundStops(CURRENT_WATERS, 'south', { ...tiny, comfortAt: () => 0 }), null);
  assert.equal(roundFor({ stops: {} }, C, { x: 0, z: 0 }), null);
});

const run = (sw, secs, ctx = () => ({}), dt = 1 / 30) => { const out = []; for (let i = 0; i < secs / dt; i++) out.push({ t: i * dt, ...sw.step(dt, { side: 1, ...ctx(i * dt) }) }); return out; };

test('the swing: first after 45–90 s, eased round to 30–45° off the bow over ~5.5 s, holds 6–10 s, eases back; seeded', () => {
  const a = run(createFrontSwing({ seed: 3 }), 400), b = run(createFrontSwing({ seed: 3 }), 400);
  assert.deepEqual(a.map((f) => f.yaw), b.map((f) => f.yaw), 'deterministic with the seed');
  const start = a.find((f) => f.phase === 'out').t;
  assert.ok(start >= 45 && start <= 90, `first swing at ${start.toFixed(1)} s`);
  const peak = Math.max(...a.map((f) => Math.abs(f.yaw))), offBow = 180 - peak / DEG;
  assert.ok(offBow >= 29.9 && offBow <= 45.1, `${offBow.toFixed(1)}° off the bow`);
  const h0 = a.findIndex((f) => f.phase === 'hold'), h1 = a.findIndex((f, i) => i > h0 && f.phase !== 'hold'), hold = a.slice(h0, h1), holdS = hold.at(-1).t - hold[0].t;
  assert.ok(holdS >= 5.9 && holdS <= 10.1, `hold ${holdS.toFixed(1)} s`);
  // slow: never over 45°/s, no step over 1.6° a frame (no cut); back to astern
  let maxRate = 0; for (let i = 1; i < a.length; i++) maxRate = Math.max(maxRate, Math.abs(a[i].yaw - a[i - 1].yaw) * 30 / DEG);
  assert.ok(maxRate < 45, `peak ${maxRate.toFixed(1)}°/s`);
  const outS = hold[0].t - start;
  assert.ok(outS >= 4 && outS <= 6.1, `out in ${outS.toFixed(1)} s`);
  const back = a.findIndex((f, i) => i > a.indexOf(hold.at(-1)) && f.phase === 'wait');
  assert.ok(back > 0 && a[back].yaw === 0, 'back astern');
  assert.ok(a.filter((f) => f.phase === 'out').length > 0 && run(createFrontSwing({ seed: 3 }), 400).filter((f, i, A) => i && f.phase === 'out' && A[i - 1].phase !== 'out').length >= 2, 'it repeats');
  assert.ok(Math.abs(SWING.moveS - 5.5) < 1e-9);
});

test('no swing in a tack, under Reduce Motion; a tack mid-swing eases back; a drag folds it into the follow yaw', () => {
  assert.ok(run(createFrontSwing({ seed: 3 }), 300, () => ({ reduced: true })).every((f) => f.yaw === 0), 'Reduce Motion: none');
  assert.ok(run(createFrontSwing({ seed: 3 }), 300, () => ({ busy: true })).every((f) => f.yaw === 0), 'always tacking: none');
  // a tack called during the hold: back astern smoothly (no step over 1.6° a frame)
  const sw = createFrontSwing({ seed: 3 }); let tackAt = null;
  const f = run(sw, 200, (t) => { if (tackAt == null && sw.phase === 'hold') tackAt = t; return { busy: tackAt != null && t > tackAt + 1 }; });
  const i0 = f.findIndex((x) => x.t > tackAt + 1);
  assert.ok(tackAt != null && f[i0 + 3].phase === 'back', 'eases back on the tack');
  for (let i = 1; i < f.length; i++) assert.ok(Math.abs(f[i].yaw - f[i - 1].yaw) < 1.6 * DEG);
  // a drag mid-swing: the swing ends, its yaw handed to the follow camera once
  const sd = createFrontSwing({ seed: 3 }); let folded = 0, last = 0;
  run(sd, 200, () => { if (sd.phase === 'hold' && !folded) { last = sd.yaw; return { drag: true }; } return {}; }).forEach((x) => { if (x.fold) folded = x.fold; });
  assert.ok(folded && Math.abs(folded - last) < 1e-9, 'the drag takes the swing over');
  // a pose turned round her centre: no turn, no change; a full swing backs off by SWING.dollyK and aims at her middle
  const p = { pos: [0, 5, 20], target: [0, 1, -5], fov: 40 }, q = rotatePose(p, [0, 0, 0], Math.PI - 40 * DEG);
  assert.equal(rotatePose(p, [0, 0, 0], 0), p);
  assert.ok(Math.abs(Math.hypot(q.pos[0], q.pos[2]) - 20 * SWING.dollyK) < 1e-9 && Math.abs(q.pos[1] - 5 * SWING.dollyK) < 1e-9);
  assert.ok(Math.hypot(q.target[0], q.target[2]) < 1e-9, 'aimed at her middle');
  const az = Math.atan2(q.pos[0], -q.pos[2]);   // the eye 40° off her bow (her bow toward −z here)
  assert.ok(Math.abs(Math.abs(az) - 40 * DEG) < 1e-9);
});

test('Auto: the Boat view 70–90 s, then Cinematic 20–30 s, in turn; never mid-swing, in a drag or with the director about to cut; stop and resume', async () => {
  const { createAutoCams, AUTO } = await import('../cruise/cameras.js');
  const a = createAutoCams({ seed: 3 }), dt = 1 / 30, idle = { swingIdle: true, shotAge: 5, shotLeft: 30 };
  const turns = []; let t = 0, since = 0;
  for (let i = 0; i < 30 * 600; i++) { t += dt; since += dt; const w = a.step(dt, idle); if (w) { turns.push({ to: w, after: since }); since = 0; } }
  assert.ok(turns.length >= 8, `${turns.length} switches in 600 s`);
  turns.forEach((s, i) => {
    assert.equal(s.to, i % 2 ? 'astern' : 'cinematic', 'in turn');
    const [lo, hi] = s.to === 'cinematic' ? AUTO.boatS : AUTO.cineS;
    assert.ok(s.after >= lo - dt && s.after <= hi + dt, `turn ${i}: ${s.after.toFixed(1)} s in [${lo}, ${hi}]`);
  });
  // never mid-swing; a drag holds it until quietS after; the director's last seconds wait for its next shot
  const b = createAutoCams({ seed: 3 });
  for (let i = 0; i < 30 * 120; i++) assert.equal(b.step(dt, { ...idle, swingIdle: false }), null);
  for (let i = 0; i < 30 * 2; i++) assert.equal(b.step(dt, { ...idle, drag: true }), null);
  for (let i = 0; i < 30 * (AUTO.quietS - 0.2); i++) assert.equal(b.step(dt, idle), null, 'quiet after a drag');
  for (let i = 0; i < 30; i++) assert.equal(b.step(dt, { ...idle, shotAge: 20, shotLeft: 5 }), null, 'the director cuts soon');
  assert.equal(b.step(dt, { ...idle, shotAge: 0.1, shotLeft: 25 }), 'cinematic', 'on its next shot');
  // the swing keeps clear of a turn's ends
  const c = createAutoCams({ seed: 3 });
  assert.equal(c.swingWaits(), true, 'just on the Boat view'); for (let i = 0; i < 30 * 20; i++) c.step(dt, idle);
  assert.equal(c.swingWaits(), false, 'mid-turn: the swing may come');
  c.stop(); for (let i = 0; i < 30 * 200; i++) assert.equal(c.step(dt, idle), null, 'stopped: a manual view holds');
  assert.equal(c.swingWaits(), false); c.resume(); assert.equal(c.shown, 'astern'); assert.equal(c.on, true);
  assert.equal(c.moveS(10), AUTO.moveS[0]); assert.equal(c.moveS(1e4), AUTO.moveS[1]); assert.equal(c.moveS(200), 5);
});
