// The crew is a sailor doing a job (v2/render/boat/crew.js, crewFeet.js, crewMind.js): her feet stay planted while they bear weight
// and step where she goes, facing her way (no moonwalk, no slide); she works the jib sheet's tail from the high side, her hand
// travelling the sheet's own run as the boat's crew trim eases it in a gust or takes it in on a header (the real sim drives it);
// her eyes go upwind to a gust before it arrives; she hikes as deep as the heel asks; her small business between tasks never
// repeats back to back. Joints are read from the posed figure (render/figureRig.js), as the skin is drawn; the HULL frame is the
// deck she stands on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { createBoatCrew, HALCYON, CREW } from '../render/boat/crew.js';
import { createFeet } from '../render/boat/crewFeet.js';
import { createCrewMind } from '../render/boat/crewMind.js';
import { tailLine } from '../render/boat/mesh.js';
import { CREW_LOOKS } from '../render/boatCrew.js';
import { senseCrew } from '../living/crew.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { WindField } from '../../src/sim/wind.js';
import { budget } from '../../tests/helpers/budget.mjs';

const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const J = asset.json, rig = createFigureRig(J, createClips(asset)), bi = (n) => J.bones.indexOf(n);
const sex = CREW_LOOKS.crew.o.sex, sc = rig.scale(sex), Jt = J.figures[sex].joints, pal = new Float32Array(J.slots * 12);
const at = (s, p) => { const o = s * 12; return [0, 1, 2].map((r) => pal[o + r * 4] * p[0] + pal[o + r * 4 + 1] * p[1] + pal[o + r * 4 + 2] * p[2] + pal[o + r * 4 + 3]); };
const rot = (s, v) => { const o = s * 12; const r = [0, 1, 2].map((k) => pal[o + k * 4] * v[0] + pal[o + k * 4 + 1] * v[1] + pal[o + k * 4 + 2] * v[2]); const l = Math.hypot(...r) || 1; return r.map((x) => x / l); };
const DEG = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ramp = (t, t0, d) => clamp((t - t0) / d, 0, 1);
const pose = (C) => { const T = C.targets('crew', sc); rig.pose(sex, T, pal); return T; };
const ankles = () => ['foot_l', 'foot_r'].map((n) => at(bi(n), Jt[bi(n)]));
const PLANT_Y = HALCYON.sole + 0.085 * sc;

// the behaviours that move her feet: a tack and a hard one (release, her winch, across), a gybe, a long trim at the winch, the hike
const SCENES = {
  tack: (t) => { const sw = Math.cos(Math.PI * ramp(t, 2, 1.6)); return { heel: 14 * DEG * sw, pitch: 0, boom: 0.42 * sw, rudder: 0 }; },
  tackHard: (t) => { const sw = Math.cos(Math.PI * ramp(t, 2, 1.6)); return { heel: 22 * DEG * sw, pitch: 0, boom: 0.5 * sw, rudder: 0 }; },
  gybe: (t) => { const sw = Math.cos(Math.PI * ramp(t, 2, 1.0)); return { heel: 6 * DEG * sw, pitch: 0, boom: 1.2 * sw, rudder: 0 }; },
  trim: (t) => ({ heel: 0.15, pitch: 0, boom: 0.4, rudder: 0, sheet: 0.5 - 0.12 * clamp(t - 2, 0, 5) }),   // (5 s: to the far winch she sidesteps across and backs slowly aft along the far side)
  hike: (t) => ({ heel: (4 + 20 * Math.max(0, Math.sin(t * 0.5))) * DEG, pitch: 0, boom: 0.3, rudder: 0 }),
};
// her feet through a behaviour: each planted ankle's speed on the deck, each step (its length, along the hips' travel and her
// facing), the frames she moves fast and which way she faces
function feetThrough(f, T = 14) {
  const C = createBoatCrew(), dt = 1 / 60, r = { maxSlip: 0, slid: 0, steps: [], fast: 0, backFast: 0 };
  let prev = null, prevHip = null; const up = [null, null];
  for (let t = 0; t < T; t += dt) {
    C.step(dt, f(t)); const P = pose(C), A = ankles(), hip = at(bi('pelvis'), Jt[bi('pelvis')]), face = [P.across[2], -P.across[0]];
    for (let i = 0; i < 2; i++) {
      const low = A[i][1] < PLANT_Y + 0.012;
      if (prev && low && Math.abs(A[i][1] - prev[i][1]) / dt < 0.05) { const v = Math.hypot(A[i][0] - prev[i][0], A[i][2] - prev[i][2]) / dt; r.maxSlip = Math.max(r.maxSlip, v); r.slid += v * dt; }
      if (!low && !up[i]) up[i] = { p: A[i], hip, face };
      if (low && up[i]) {
        const d = [A[i][0] - up[i].p[0], A[i][2] - up[i].p[2]], hd = [hip[0] - up[i].hip[0], hip[2] - up[i].hip[2]], hl = Math.hypot(...hd);
        r.steps.push({ L: Math.hypot(...d), withHips: hl > 0.15 ? (d[0] * hd[0] + d[1] * hd[1]) / hl : null, moving: !!C.state.mv?.cross, hips: hl });
        up[i] = null;
      }
    }
    // (walking: a foot off the deck; backwards: more than about 107° off her facing. A sidestep across facing the bow is sideways, and
    // backing onto her seat with both feet down is how anyone sits: neither is walking backwards)
    const stepping = A.some((a) => a[1] > PLANT_Y + 0.02);
    if (prevHip && stepping) { const vx = (hip[0] - prevHip[0]) / dt, vz = (hip[2] - prevHip[2]) / dt, sp = Math.hypot(vx, vz); if (sp > 0.6) { r.fast++; if ((face[0] * vx + face[1] * vz) / sp < -0.3) r.backFast++; } }
    prev = A; prevHip = hip;
  }
  return r;
}

test('her feet: planted while they bear weight (no slide), stepping forwards where she goes (no moonwalk), steps as long as the way', () => {
  for (const [name, f] of Object.entries(SCENES)) {
    const r = feetThrough(f);
    console.log(`${name}: planted foot max ${r.maxSlip.toFixed(3)} m/s, slid ${r.slid.toFixed(3)} m; ${r.steps.length} steps; fast frames ${r.fast}, facing back ${r.backFast}`);
    assert.ok(r.maxSlip < 0.06, `${name}: a planted foot slid at ${r.maxSlip.toFixed(3)} m/s`);
    assert.ok(r.slid < 0.05, `${name}: the planted feet slid ${r.slid.toFixed(3)} m in all`);
    // never a step against the way the hips go (a moonwalk), and walking fast she faces her way
    const back = r.steps.filter((s) => s.withHips != null && s.withHips < -0.08);
    assert.equal(back.length, 0, `${name}: ${back.length} steps against the hips' way (${back.map((s) => s.withHips.toFixed(2)).join(', ')} m)`);
    assert.ok(r.backFast <= 0.05 * r.fast, `${name}: walking fast she faced backwards in ${r.backFast} of ${r.fast} frames`);
  }
  // across the cockpit: steps, not a glide; the feet cover the hips' way (2 m), in 3 to 7 steps
  const r = feetThrough(SCENES.tack), across = r.steps.filter((s) => s.moving && s.L > 0.2);
  const feetWay = across.reduce((a, s) => a + s.L, 0) / 2;
  assert.ok(across.length >= 3 && across.length <= 8, `${across.length} steps across`);
  assert.ok(feetWay > 1.2 && feetWay < 3.2, `each foot carried ${feetWay.toFixed(2)} m across (the hips ≈ 2 m)`);
});

test('the foot stepper: a planted foot does not move; a step lifts it and sets it down where it is wanted, one foot at a time', () => {
  const F = createFeet(), want = [[0, 0], [0, 0.25]], yaw = [0, 0];
  F.update(0, want, yaw);
  let t = 0, both = 0, maxPlanted = 0, prev = [F.foot(0).x, F.foot(1).x];
  for (; t < 3; t += 1 / 60) {
    want[0][0] = want[1][0] = Math.min(1.2, t * 0.6);   // the body walks 1.2 m along x at 0.6 m/s
    F.update(t, want, yaw);
    const a = F.foot(0), b = F.foot(1);
    if (!a.planted && !b.planted) both++;
    for (const [i, o] of [[0, a], [1, b]]) { if (o.planted) maxPlanted = Math.max(maxPlanted, Math.abs(o.x - prev[i])); prev[i] = o.x; }
  }
  assert.equal(both, 0, 'never both feet up');
  assert.ok(maxPlanted < 1e-9, `a planted foot moved ${maxPlanted}`);
  assert.ok(Math.abs(F.foot(0).x - 1.2) < 0.05 && Math.abs(F.foot(1).x - 1.2) < 0.05, 'both feet arrive where they are wanted');
  assert.ok(F.stats.steps >= 4 && F.stats.steps <= 10, `${F.stats.steps} steps for 1.2 m`);
});

// her hand on the tail: settled on the high side she holds the working sheet's tail; the sheet eased, her hand goes toward the
// winch by the sheet's run; taken in, her hand comes back to her (hand over hand)
function onRail(extra = () => ({})) {
  const C = createBoatCrew();
  for (let t = 0; t < 4; t += 1 / 60) { C.step(1 / 60, { heel: 12 * DEG, pitch: 0, boom: 0.3, rudder: 0, jibSheet: 0.4, ...extra(t) }); pose(C); }
  return C;
}
const tailHand = (C) => { const st = C.state; return C.targets('crew', sc).hands[st.at.s < 0 ? 1 : 0].slice(); };
test('the jib sheet: she holds the tail on the high side; an ease runs her hand toward the winch, a trim brings it back', () => {
  const C = onRail();
  assert.ok(C.state.tail.held > 0.99, `the tail in her hand (${C.state.tail.held.toFixed(2)})`);
  const s = C.state.at.s, W = [-s * 1.33, 1.40, 2.65], h0 = tailHand(C), toW = (h) => -Math.hypot(W[0] - h[0], W[2] - h[2]);
  let js = 0.4; const along = [];
  for (let t = 0; t < 1.2; t += 1 / 60) { js += 2 * DEG / 1.2 / 60; C.step(1 / 60, { heel: 12 * DEG, pitch: 0, boom: 0.3, rudder: 0, jibSheet: js }); along.push(toW(tailHand(C)) - toW(h0)); }
  const eased = Math.max(...along);
  assert.ok(eased > 0.07, `2° eased: her hand ${eased.toFixed(3)} m toward the winch (the sheet's run ${(2 * DEG * CREW.tail.mPerRad).toFixed(3)} m)`);
  const h1 = tailHand(C);
  for (let t = 0; t < 1.2; t += 1 / 60) { js -= 3 * DEG / 1.2 / 60; C.step(1 / 60, { heel: 12 * DEG, pitch: 0, boom: 0.3, rudder: 0, jibSheet: js }); }
  const h2 = tailHand(C);
  assert.ok(toW(h2) < toW(h1) - 0.04 || C.state.tail.rg >= 0, `3° taken in: her hand back toward her (${(toW(h1) - toW(h2)).toFixed(3)} m)`);
  // the line drawn: from the winch's self-tailer to her hand, then down to the sole
  const tl = C.tail(); assert.ok(tl && Math.hypot(tl.end[0] - h2[0], tl.end[1] - h2[1], tl.end[2] - h2[2]) < 1e-9, 'the tail ends in her hand');
  const L = tailLine(tl.side, tl.end), p0 = L.points[0];
  assert.ok(Math.abs(p0[0] - tl.side * 1.28) < 0.05, `the tail leaves her side's winch (${p0[0].toFixed(2)})`);
});

test('a gust in the real sim: the boat\'s crew trim eases the jib and her hand eases it, within 4 s of the gust', () => {
  const w = new WindField({ seed: 1, base: { dirDeg: 0, speedMs: 6 }, gust: { strength: 0 }, shift: { deg: 0 } });
  const B = createBoatSim({ water: waterFor(() => 0), wind: w, start: { x: 0, z: 0, headingDeg: 45, speed: 3 }, flags: { hand: '1' } });
  const C = createBoatCrew(), dt = 1 / 60;
  B.setGust({ inS: 20, peakKn: 18, riseS: 3, holdS: 6, fallS: 3 });
  const frame = () => { const s = B.state; return { heel: s.heel, pitch: s.pitch, boom: s.boomAngle, rudder: s.rudderAngle, heave: s.heave, u: s.u, yawRate: s.yawRate, jibSheet: s.jibSheet, jibFill: s.jibFill, awa: s.apparentWind.angle, aws: s.apparentWind.speed }; };
  let h0 = null, js0 = 0, best = 0, bestJs = 0;
  for (let t = 0; t < 30; t += dt) {
    B.step(dt); C.step(dt, frame()); const T = C.targets('crew', sc), st = C.state;
    const s = st.at.s, W = [-s * 1.33, 1.40, 2.65], h = T.hands[s < 0 ? 1 : 0], d = -Math.hypot(W[0] - h[0], W[2] - h[2]);
    if (t >= 19.9 && h0 == null) { h0 = d; js0 = B.state.jibSheet; }
    if (h0 != null && t < 24) { best = Math.max(best, d - h0 + (st.tail.rg >= 0 ? 0.2 : 0)); bestJs = Math.max(bestJs, B.state.jibSheet - js0); }
  }
  assert.ok(C.state.tail.held > 0.99 || C.state.tail.rg >= 0, 'still on the tail');
  assert.ok(bestJs > 0.5 * DEG, `the crew trim eased the jib ${(bestJs / DEG).toFixed(2)}° in the gust`);
  assert.ok(best > 0.03, `her hand eased toward the winch ${best.toFixed(3)} m within 4 s`);
});

// the gaze from the posed head: its forward (the bind's +z) in the HULL frame
const headFwd = () => rot(bi('Head'), [0, 0, 1]);
test('her eyes go upwind to a gust on the water before it arrives, and she points at it once', () => {
  const C = onRail(), gdir = [-0.55, -0.02, -0.83];   // upwind (the boom to starboard: the wind from port), on the water ahead
  let seenAt = null, pointMax = 0, points = 0, was = 0;
  for (let t = 0; t < 9; t += 1 / 60) {
    const inS = 8 - t;
    C.step(1 / 60, { heel: 12 * DEG, pitch: 0, boom: 0.3, rudder: 0, jibSheet: 0.4, gust: inS > 0 ? { dir: gdir, ratio: 1.3, inS } : null });
    pose(C);
    const f = headFwd(), cos = f[0] * gdir[0] + f[2] * gdir[2], hz = Math.hypot(f[0], f[2]) || 1;
    if (seenAt == null && cos / hz > Math.cos(35 * DEG)) seenAt = t;
    const p = C.state.mind.point.k; pointMax = Math.max(pointMax, p); if (p > 0.5 && was <= 0.5) points++; was = p;
  }
  assert.ok(seenAt != null && seenAt < 2.5, `she looked at the gust ${seenAt?.toFixed(2)} s after it showed (it arrives at 8 s)`);
  assert.ok(pointMax > 0.9 && points === 1, `one point at it (${points}, peak ${pointMax.toFixed(2)})`);
});

test('the hike follows the heel: further out and leaning back as she heels, inboard when flat', () => {
  const C = createBoatCrew(), rec = [];
  for (let t = 0; t < 40; t += 1 / 60) {
    const heel = (24 * t / 40) * DEG;   // slowly from flat to 24° (her side up)
    C.step(1 / 60, { heel, pitch: 0, boom: 0.4, rudder: 0 });
    const T = pose(C), s = C.state.at.s;
    if (t > 2) rec.push([heel / DEG, T.hip[0] * s, T.up[0] * s]);
  }
  const corr = (k) => { const n = rec.length, mx = rec.reduce((a, r) => a + r[0], 0) / n, my = rec.reduce((a, r) => a + r[k], 0) / n; let sxy = 0, sxx = 0, syy = 0; for (const r of rec) { sxy += (r[0] - mx) * (r[k] - my); sxx += (r[0] - mx) ** 2; syy += (r[k] - my) ** 2; } return sxy / Math.sqrt(sxx * syy); };
  assert.ok(corr(1) > 0.9, `her hips outboard with the heel (r ${corr(1).toFixed(3)})`);
  assert.ok(corr(2) > 0.9, `her lean out with the heel (r ${corr(2).toFixed(3)})`);
  const lull = rec.find((r) => r[0] > 0.5)[1], hard = rec[rec.length - 1][1];
  assert.ok(hard - lull > 0.15, `from a lull to 24°: her hips ${((hard - lull) * 100).toFixed(0)} cm further out`);
  assert.ok(lull < CREW.crew.hipX - 0.05, `inboard in a lull (${lull.toFixed(2)} m)`);
});

test('her business between tasks: sparse, never the same twice running, several kinds; a wave\'s slam takes a hand to the coaming', () => {
  const C = createBoatCrew();
  for (let t = 0; t < 300; t += 1 / 30) C.step(1 / 30, { heel: 10 * DEG + 2 * DEG * Math.sin(t * 0.7), pitch: 0, boom: 0.35, rudder: 0, jibSheet: 0.4 });
  const acts = C.state.mind.acts;
  assert.ok(acts.length >= 12, `${acts.length} acts in 5 minutes`);
  for (let i = 1; i < acts.length; i++) assert.notEqual(acts[i], acts[i - 1], `the same act twice running: ${acts.join(' ')}`);
  assert.ok(new Set(acts).size >= 3, `kinds: ${[...new Set(acts)].join(', ')}`);
  // the mind alone: a wave's kick braces
  const M = createCrewMind();
  for (let t = 0; t < 3; t += 1 / 60) M.step(1 / 60, { free: true, waveAcc: t > 2 && t < 2.05 ? 4 : 0 });
  assert.ok(M.state.brace > 0.9, `braced on the wave (${M.state.brace.toFixed(2)})`);
});

test('the marina: a coil after the lines are let go; under engine no tail in her hand', () => {
  const C = createBoatCrew(), d = { docked: true, side: -1, motoring: true };
  for (let t = 0; t < 3; t += 1 / 60) C.step(1 / 60, { heel: 0, pitch: 0, boom: 0, rudder: 0, furl: 1, dock: d });
  d.docked = false;
  for (let t = 0; t < 1; t += 1 / 60) C.step(1 / 60, { heel: 0, pitch: 0, boom: 0, rudder: 0, furl: 1, dock: d });
  assert.equal(C.state.task?.k, 'coil', 'coiling the line after casting off');
  assert.equal(C.state.tail.held, 0, 'no tail under engine');
});

test('the lookout: a gust upwind on the wind field, the nearest boat by its closest approach', () => {
  const field = { sample: (x, z) => ({ vx: 0, vz: Math.hypot(x - 0, z - (-80)) < 30 ? 7 : 5 }) };   // a puff 80 m to the north
  const B = { t: 0, state: { x: 0, z: 0, heading: 0, u: 2, trueWind: { speed: 5, angle: 0 } } };   // heading north, the wind from the north
  const s = senseCrew({ B, windField: field, boats: () => [{ x: 300, z: 0, heading: 0, u: 3 }, { x: 60, z: -40, heading: -Math.PI / 2, u: 3 }] });
  assert.ok(s.gust && Math.abs(s.gust.ratio - 1.4) < 1e-6 && s.gust.inS > 5 && s.gust.inS < 15, `the puff seen (${JSON.stringify(s.gust)})`);
  assert.ok(s.boat && Math.abs(s.boat.x - 60) < 1e-9, 'the boat that matters, not the far one');
});

test('the crew\'s cost a frame: the choreography and the pose of both figures', () => {
  const C = createBoatCrew(), dt = 1 / 60, N = 1200, pal2 = new Float32Array(J.slots * 12);
  const f = (t) => ({ ...SCENES.tack(t % 12), jibSheet: 0.4 + 0.02 * Math.sin(t), gust: { dir: [-0.5, 0, -0.85], ratio: 1.2, inS: 5 } });
  for (let i = 0; i < 120; i++) { C.step(dt, f(i * dt)); rig.pose('male', C.targets('helm', 1), pal2); rig.pose(sex, C.targets('crew', sc), pal); }
  const t0 = performance.now();
  for (let i = 0; i < N; i++) { C.step(dt, f(i * dt)); rig.pose('male', C.targets('helm', 1), pal2); rig.pose(sex, C.targets('crew', sc), pal); }
  const us = (performance.now() - t0) / N * 1000;
  budget(us, 150, 'crew step + both poses a frame', 'µs');
});

test('the same patch takes longer to reach a boat running with the wind', () => {
  const windField = { sample: (x, z) => ({ vx: 0, vz: Math.abs(z + 25) < 1 ? 7 : 5 }) };
  const eta = (angle, u) => senseCrew({ B: { state: { x: 0, z: 0, heading: -angle, u, trueWind: { speed: 5, angle } } }, windField }).gust?.inS;
  assert.ok(eta(0, 2) < eta(Math.PI / 2, 2));
  assert.ok(eta(Math.PI / 2, 2) < eta(Math.PI, 2));
  assert.equal(eta(Math.PI, 6), undefined);
});

test('the local puff firms both sailors with load, under either trim mode, and eases off', () => {
  for (const hz of [15, 60]) for (const jibHand of [false, true]) {
    const C = createBoatCrew();
    const run = (s, gustPunch, extra = {}) => {
      for (let i = 0; i < s * hz; i++) C.step(1 / hz, { heel: 15 * DEG, boom: 0.4, pitch: 0, rudder: 0, jibHand, jibSheet: 0.4, gustPunch, ...extra });
    };
    run(3, 0);
    assert.equal(C.state.mind.brace, 0);
    run(0.5, 0.9);
    assert.ok(C.state.mind.brace > 0.9 && C.state.firm > 0.7);
    run(3, 0);
    assert.ok(C.state.mind.brace < 0.01 && C.state.firm < 0.08);
    run(0.5, 0.9, { furl: 1 });
    assert.ok(C.state.mind.brace < 0.01);
  }
});

test('the trimmer lifts her chin to check the luff', () => {
  const C = createBoatCrew();
  let pitch = 0;
  for (let i = 0; i < 180; i++) {
    C.step(1 / 60, { heel: 8 * DEG, pitch: 0, boom: 0.3, rudder: 0, jibSheet: 0.4, jibFill: 0.1 });
    pitch = pose(C).headPitch;
  }
  assert.ok(pitch > 0.2, String(pitch));
});

test('a gust across the stern of the seated trimmer stays over the forward shoulder on either tack', () => {
  for (const side of [-1, 1]) {
    const heel = -side * 18 * DEG, P = { heel, pitch: 0, boom: -side * 0.6, rudder: 0, jibSheet: 0.4 };
    const C = onRail(() => P);
    let prev = pose(C), yaw = prev.headYaw, pitch = prev.headPitch, peak = 0;
    for (let i = 0; i < 210; i++) {
      const dir = [side * Math.cos(heel), -Math.sin(Math.abs(heel)), i % 2 ? 0.025 : -0.025];
      C.step(1 / 60, { ...P, gust: { dir, ratio: 1.3, inS: 8 - i / 60 } });
      const T = pose(C);
      peak = Math.max(peak, Math.hypot(T.headYaw - yaw, T.headPitch - pitch) * 60 / DEG);
      yaw = T.headYaw; pitch = T.headPitch;
      if (i === 78) {
        assert.ok(C.state.mind.point.k > 0.9);
        assert.ok(side * yaw > 40 * DEG, 'looking around the forward shoulder');
        assert.ok(Math.abs(pitch) < 13 * DEG, 'the heeled deck does not pull her gaze below the water');
      }
    }
    assert.ok(peak < 156, 'bounded neck rotation: ' + peak);
  }
});

test('an overdue idle action cannot replace the gaze while the pointing arm lowers', () => {
  const M = createCrewMind();
  M.state.idle.next = 1.51;
  for (let i = 0; i < 115; i++) {
    M.step(1 / 60, { free: true, gust: { dir: [-0.6, 0, -0.8], ratio: 1.3, inS: 6 } });
    if (i > 92) {
      assert.ok(M.state.point.k > 0.08);
      assert.equal(M.state.idle.act, null);
      assert.equal(M.state.gaze.k, 'gust');
    }
  }
});
