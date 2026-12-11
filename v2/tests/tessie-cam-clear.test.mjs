// Play as Tessie, the camera's clearance: the chase eye keeps out of the hulls near her, and off a struck boat that is capsizing or
// capsized, so a falling rig never sweeps through the lens and a wreck hides her as little as the eye can manage; her head keeps its
// place in frame while it moves; a boat that only passes, however far the wind heels her, moves it not at all. It moves only back and
// up (never across her), slowly, with no jolt.
//   on her real sim and controller, the boats fed through the camera's own list (living/tessieHulls.js), the frame read from the pose
//   the camera hands the page. Each fault test shows the fault without the clearance and not with it; the knockdown test is a guard:
//   the page's own pull-back already keeps that eye out of the falling rig, and the clearance must not make it worse
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTessie } from '../sim/tessie.js';
import { createTessiePlay } from '../sim/tessiePlay.js';
import { createTessieCam, clearMargin, TCAM } from '../ui/tessieCam.js';
import { createCamHulls, CAM_FALL } from '../living/tessieHulls.js';
import { ANCHORED, knockHeel } from '../sim/anchoredBoats.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { createTessiePlayer } from '../living/tessiePlayer.js';

const DT = 1 / 60, DEG = Math.PI / 180, CL = TCAM.clear;
// the camera's own rule with no margins: lens < 0, the eye inside a hull, a mast or a down rig
const SOLID = { ...CL, sightM: 0, solidM: 0, nearM: 0 };
const SIGHT = { ...SOLID, solidM: -1e9 };   // the sight lines alone: < 0, a down boat between the eye and her head or her middle
const BAR = 0.7;   // the skill bar's top in the frame (106 px of 720 at the desktop's layout: ui/tessieHud.js hudLayout)
const ease = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
// a point's height in the frame the camera hands the page (0 the centre, 1 the lower edge, − above the centre)
function screenY(c, p) {
  const f = [c.target[0] - c.pos[0], c.target[1] - c.pos[1], c.target[2] - c.pos[2]], fl = Math.hypot(...f), fy = f[1] / fl;
  const up = [-fy * f[0] / fl, 1 - fy * fy, -fy * f[2] / fl], ul = Math.hypot(...up), q = [p[0] - c.pos[0], p[1] - c.pos[1], p[2] - c.pos[2]];
  const along = (q[0] * f[0] + q[1] * f[1] + q[2] * f[2]) / fl, v = (q[0] * up[0] + q[1] * up[1] + q[2] * up[2]) / ul;
  return -(v / along) / Math.tan(c.fov / 2 * DEG);
}

// secs of her swimming (hands at t, from her controller's state); the boat each frame (from her head's place at the first call) through the camera's list (a busy-lake
// boat: struck while `knock`, its heel read for the fall ahead), or none given; page(t, boat): the page's strike, pull and focus at t;
// K: the camera's constants; paced: her controller's speed handed to the camera, as the page does (else it reads her neck's motion)
function film(secs, hands, boatAt, { give = true, page = () => ({}), knock = true, K = TCAM, paced = false } = {}) {
  const sim = createTessie({ seed: 5, depthAt: () => 40 }), C = createTessiePlay({ sim, depthAt: () => 40 }), cam = createTessieCam({ K });
  C.begin({ x: 0, z: 0, heading: 0 });
  const boat = { id: 'b1', phys: { state: null }, knock: knock ? {} : null };
  const hulls = createCamHulls({ B: { state: null }, busy: () => ({ active: true, liveBoats: [boat] }), hull: { L: 8.5, B: 3 } });
  const rows = [];
  let anchor = null;
  for (let i = 0; i < secs / DT; i++) {
    const t = i * DT;
    sim.step(DT, { playing: true }); C.step(DT, hands(t, C.state), {});
    const n = sim.state.nose, sp = sim.state.spine;
    anchor ??= [sp[0], sp[2]];
    const b = boatAt(t, anchor);
    boat.phys.state = b;
    const list = hulls(DT);
    const c = cam.step(DT, { spine: sp, L: sim.L, psi: n.psi, nose: C.state.nose, ...(paced ? { speed: C.state.speed } : {}), hulls: give ? list : null, ...page(t, b) });
    const now = [{ ...b, rig: true, L: 8.5, B: 3, heelTo: null, struck: true }], head = [sp[0], sp[1], sp[2]];
    const N = sp.length / 8, im = Math.round((N - 1) / 2) * 8, ia = Math.round(TCAM.backAlong / (sim.L / (N - 1))) * 8;
    const g = {}, mid = [sp[im], sp[im + 1], sp[im + 2]];
    clearMargin(c.pos, head, now, SOLID, g);
    const s = cam.state.clear, fx = Math.sin(n.psi), fz = -Math.cos(n.psi);
    rows.push({ t, pos: [...c.pos], speed: C.state.speed, lens: g.solid, near: g.near, sight: clearMargin(c.pos, head, now, SIGHT, null, mid),
      headY: screenY(c, head), midY: screenY(c, mid),
      v: [s.pullV, s.liftV, s.acrossV], off: [s.pull, s.lift, s.across], back: Math.hypot(c.pos[0] - sp[ia], c.pos[2] - sp[ia + 2]),
      dist: Math.hypot(c.pos[0] - b.x, c.pos[2] - b.z), side: (c.pos[0] - sp[im]) * -fz + (c.pos[2] - sp[im + 2]) * fx, toMid: Math.hypot(c.pos[0] - sp[im], c.pos[2] - sp[im + 2]), heelTo: list[0].heelTo });
  }
  return rows;
}
const worst = (rows, k, from = 0, to = Infinity) => Math.min(...rows.filter((r) => r.t >= from && r.t <= to).map((r) => r[k]));
const over = (rows, k, from = 0) => rows.filter((r) => r.t >= from && r[k] < 0).length * DT;
// the clearance's own move: its top rate, its largest change of rate in one frame
function clearMotion(rows) {
  let v = 0, dv = 0;
  for (let i = 1; i < rows.length; i++) { v = Math.max(v, Math.hypot(...rows[i].v)); dv = Math.max(dv, Math.hypot(...rows[i].v.map((x, k) => x - (rows[i - 1].v[k] ?? 0)))); }
  return { v, dv };
}
// the whole eye: its largest change of velocity in one frame (m/s)
function jerk(rows, from) {
  let j = 0;
  for (let i = 2; i < rows.length; i++) {
    if (rows[i].t < from) continue;
    const [a, b, c] = [rows[i - 2].pos, rows[i - 1].pos, rows[i].pos];
    j = Math.max(j, Math.hypot(c[0] - 2 * b[0] + a[0], c[1] - 2 * b[1] + a[1], c[2] - 2 * b[2] + a[2]) / DT);
  }
  return j;
}
// stepOut: the scene has a wreck she swims past, so the eye may step across behind her (never nearer her than the eye without the
// clearance stands behind her)
const calm = (rows, bare, stepOut = false) => {
  const m = clearMotion(rows);
  assert.ok(m.v <= CL.vMax + 1e-9, `the clearance moves the eye at most ${CL.vMax} m/s (${m.v.toFixed(2)})`);
  assert.ok(m.dv <= CL.aMax * DT + 1e-9, `its rate turns at most ${(CL.aMax * DT).toFixed(3)} m/s in a frame (${m.dv.toFixed(4)})`);
  const j = jerk(rows, 1), j0 = jerk(bare, 1);
  assert.ok(j <= j0 + CL.aMax * DT + 0.005, `no snap: the eye's velocity changes at most ${j.toFixed(3)} m/s in a frame (${j0.toFixed(3)} without the clearance)`);
  for (const [i, r] of rows.entries()) {
    const s0 = bare[i].side, crossed = Math.abs(s0) > 1 && Math.sign(r.side) !== Math.sign(s0);
    const behind = Math.sqrt(Math.max(0, bare[i].toMid ** 2 - s0 * s0));   // (the eye without the clearance, along her line)
    if (crossed) assert.ok(stepOut && r.toMid >= behind - 0.5, `never across her but behind her, stepping out from a wreck: at ${r.t.toFixed(2)} s the eye ${r.toMid.toFixed(1)} m from her middle (${behind.toFixed(1)} m behind her without)`);
  }
};

// a busy-lake sailboat behind her, beside where the chase eye stands (6 m to her right, 12 m back), bow along her course, knocked over
// at 6 s toward her (port down: a breach's weight on its rail) to its side in 1.5 s, its rig falling across the eye's place, with the
// page's own knockdown framing: the strike on it from 5.6 s to 6.2 s, the pull-back for 5 s and the wreck look for 4.5 s after the hit
const KNOCK = 6;
const knocked = (t, [x, z]) => ({ x: x + 6, z: z + 12, heading: 0, heel: -86 * DEG * ease((t - KNOCK) / 1.5) });
const knockPage = (t, b) => ({ strike: t >= KNOCK - 0.4 && t < KNOCK + 0.2 ? { x: b.x, z: b.z, phase: 'strike' } : null, pull: t >= KNOCK && t < KNOCK + 5 ? 1 : 0,
  focus: t >= KNOCK && t < KNOCK + 4.5 ? { x: b.x, z: b.z } : null });
// a capsized sailboat lying on her course 24 m ahead (starboard down, its sail spread on the water): she swims on over it, as after a
// bite with the swim key held
const wreck = (t, [x, z]) => ({ x, z: z - 24, heading: 0.4, heel: 86 * DEG });
// a sailboat sailing past 4.5 m right of her course, against it, heeled by the wind alone (8°, then 28°: a strong breeze): its hull and
// mast pass close beside the chase eye
const passing = (heelDeg) => (t, [x, z]) => ({ x: x + 4.5, z: z - 40 + t * 7, heading: Math.PI, heel: heelDeg * DEG });
const still = () => ({ move: [0, 0], camYaw: 0 }), swim = (t) => ({ move: [0, t > 2 && t < 14 ? 1 : 0], camYaw: 0 });
const eyeMoved = (a, b) => Math.max(...a.map((r, i) => Math.hypot(r.pos[0] - b[i].pos[0], r.pos[1] - b[i].pos[1], r.pos[2] - b[i].pos[2])));

test('swimming on over a wreck on her course: without the clearance it hides her; with it the eye rises over it early, calm, and her head keeps its place in frame', () => {
  const bare = film(16, swim, wreck, { give: false }), kept = film(16, swim, wreck);
  assert.ok(over(bare, 'sight') > 1, `the fault: the wreck stands between the eye and her for ${over(bare, 'sight').toFixed(2)} s`);
  assert.ok(over(kept, 'sight') < 0.7 * over(bare, 'sight') && worst(kept, 'sight') > worst(bare, 'sight') / 2,
    `with the clearance for ${over(kept, 'sight').toFixed(2)} s, ${(-worst(kept, 'sight')).toFixed(2)} m deep (${(-worst(bare, 'sight')).toFixed(2)} m without: `
    + 'only where she swims through its sail, past every eye\'s reach)');
  assert.ok(worst(kept, 'lens') >= 0, `the eye is never inside it (worst ${worst(kept, 'lens').toFixed(2)} m)`);
  const lift = Math.max(...kept.map((r) => r.off[1])), out = Math.max(...kept.map((r) => Math.abs(r.off[2])));
  assert.ok((lift > 1 || out > 2) && lift <= CL.upM - TCAM.up + 0.05, `it rises ${lift.toFixed(2)} m (at most ${(CL.upM - TCAM.up).toFixed(1)} m over the chase eye) or steps out ${out.toFixed(2)} m`);
  assert.ok(worst(kept, 'near') >= CL.nearM - 0.3, `the wreck stays ${CL.nearM} m off the lens (nearest ${worst(kept, 'near').toFixed(2)} m, ${worst(bare, 'near').toFixed(2)} m without)`);
  const slide = Math.max(...kept.map((r, i) => r.headY - bare[i].headY));
  assert.ok(slide < 0.02, `her head keeps its place in frame while the eye rises (at most ${slide.toFixed(3)} of the half frame lower than without)`);
  assert.ok(kept.every((r) => r.headY < BAR), `her head always above the skill bar (lowest ${Math.max(...kept.map((r) => r.headY)).toFixed(2)})`);
  calm(kept, bare, true);
});

// a capsized sailboat lying just right of her course 24 m ahead (her own side of the chase eye, starboard down, its sail spread on the
// water away from her): she swims on past it, and without the step out its hull fills the frame's right edge at arm's length
const beside = (t, [x, z]) => ({ x: x + 6, z: z - 24, heading: 0.4, heel: 86 * DEG });
test('swimming on past a wreck beside her course: the eye steps out to keep it nearM off the lens (never filling the frame\'s edge), calm, her head in frame', () => {
  const bare = film(16, swim, beside, { give: false }), kept = film(16, swim, beside);
  console.log(`a wreck beside her course: nearest to the lens ${worst(bare, 'near').toFixed(2)} m without the clearance, ${worst(kept, 'near').toFixed(2)} m with it; out ${Math.max(...kept.map((r) => Math.abs(r.off[2]))).toFixed(2)} m, up ${Math.max(...kept.map((r) => r.off[1])).toFixed(2)} m`);
  assert.ok(worst(bare, 'near') < CL.nearM - 1, `the fault: without the clearance the wreck passes ${worst(bare, 'near').toFixed(2)} m from the lens`);
  assert.ok(worst(kept, 'near') >= CL.nearM - 0.3, `with it the wreck stays ${CL.nearM} m off the lens (nearest ${worst(kept, 'near').toFixed(2)} m)`);
  assert.ok(worst(kept, 'lens') >= 0 && over(kept, 'sight') <= over(bare, 'sight') + 1e-9, `never inside it, and it hides her no longer (${over(kept, 'sight').toFixed(2)} s, ${over(bare, 'sight').toFixed(2)} s without)`);
  assert.ok(kept.every((r) => r.headY < BAR && r.headY > -0.6), `her head in frame above the skill bar (${Math.min(...kept.map((r) => r.headY)).toFixed(2)} to ${Math.max(...kept.map((r) => r.headY)).toFixed(2)})`);
  const out = Math.max(...kept.map((r) => Math.abs(r.off[2])));
  assert.ok(out > 1 && out <= TCAM.side * 2 + Math.max(...CL.outs) + 0.05, `it steps out ${out.toFixed(2)} m`);
  calm(kept, bare, true);
});

// her pace swung about outV past the wreck beside her course (above outV + 0.1 and under it in turns, 1.5 s each, never under
// outV − outBand): the eye steps out once and stays out; with no band it steps out and back with her pace
const swung = (t, st) => ({ move: [0, t > 2 && t < 14 && st.speed < CL.outV + (Math.floor(t / 1.5) % 2 ? 0.3 : -0.1) ? 1 : 0], camYaw: 0 });
const reversals = (rows) => { let n = 0, last = 0; for (const r of rows) { const s = Math.abs(r.v[2]) > 0.05 ? Math.sign(r.v[2]) : 0; if (s && last && s !== last) n++; if (s) last = s; } return n; };
test('her pace about outV past a wreck beside her course: the eye steps out once and stays out (the band), never out and back', () => {
  const kept = film(16, swung, beside, { paced: true }), bare = film(16, swung, beside, { paced: true, K: { ...TCAM, clear: { ...CL, outBand: 0 } } });
  const sp = kept.filter((r) => r.t > 4 && r.t < 14).map((r) => r.speed), lo = Math.min(...sp), hi = Math.max(...sp);
  assert.ok(lo < CL.outV && lo > CL.outV - CL.outBand && hi > CL.outV, `her pace ${lo.toFixed(2)} to ${hi.toFixed(2)} m/s, about ${CL.outV} m/s and inside the band`);
  console.log(`her pace about outV: the eye's across move turns ${reversals(kept)} times with the band, ${reversals(bare)} without`);
  assert.ok(reversals(bare) >= 4, `the fault: with no band the eye steps out and back ${reversals(bare)} times`);
  assert.ok(reversals(kept) <= 1, `with the band its across move turns ${reversals(kept)} times`);
  assert.ok(Math.max(...kept.map((r) => Math.abs(r.off[2]))) > 1 && worst(kept, 'near') >= worst(bare, 'near'), 'it steps out and keeps the wreck as far off the lens');
});

test('a knockdown beside the eye with the page\'s framing, a guard: the page\'s own pull-back keeps the eye out of the falling rig; the clearance makes nothing worse, calm', () => {
  const bare = film(14, still, knocked, { give: false, page: knockPage }), kept = film(14, still, knocked, { page: knockPage });
  assert.ok(worst(kept, 'lens') >= Math.min(0, worst(bare, 'lens')) - 1e-9,
    `the eye never deeper in the hull or the falling sail (worst ${worst(kept, 'lens').toFixed(2)} m, ${worst(bare, 'lens').toFixed(2)} m without)`);
  assert.ok(over(kept, 'sight') <= over(bare, 'sight') + 1e-9 && worst(kept, 'sight', KNOCK + 1.5) >= 0,
    `the wreck hides her no longer (${over(kept, 'sight').toFixed(2)} s against ${over(bare, 'sight').toFixed(2)} s, only in the fall)`);
  assert.ok(Math.max(...kept.map((r, i) => r.headY - bare[i].headY)) < 0.02, 'her head keeps its place in frame');
  const back = Math.max(...kept.map((r) => r.back));
  assert.ok(back <= CL.farM + 1, `the knockdown's pull-back, the strike's framing and the clearance together keep the eye within ${CL.farM} m of her neck (${back.toFixed(1)} m)`);
  assert.ok(eyeMoved(kept, bare) < 1.5, `a small move at most (${eyeMoved(kept, bare).toFixed(2)} m)`);
  assert.ok(kept.every((r) => (r.t < KNOCK ? r.heelTo == null : r.t < KNOCK + 0.6 || r.heelTo < 0)), 'no fall ahead before the knock; to port from 0.6 s after it');
  calm(kept, bare);
});

test('a sailboat sailing past close beside the eye, heeled by the wind alone: no dodge, at 8° the eye is the same to the bit, at 28° it only keeps out of her mast', () => {
  const a = film(10, swim, passing(8), { give: false, knock: false }), b = film(10, swim, passing(8), { knock: false });
  assert.ok(Math.min(...a.map((r) => r.dist)) < 3, `it passes ${Math.min(...a.map((r) => r.dist)).toFixed(1)} m from the eye`);
  assert.deepEqual(b.map((r) => r.pos), a.map((r) => r.pos));
  const c = film(10, swim, passing(28), { give: false, knock: false }), d = film(10, swim, passing(28), { knock: false });
  assert.ok(eyeMoved(d, c) < 0.1, `heeled 28° under sail she is no wreck: the eye moves ${eyeMoved(d, c).toFixed(2)} m`);
});

test('a boat past reach changes nothing: the eye is the same to the bit', () => {
  const far = (t, [x, z]) => ({ x: x + 200, z, heading: 0, heel: -86 * DEG });
  const a = film(8, swim, far, { give: false }), b = film(8, swim, far);
  assert.deepEqual(b.map((r) => r.pos), a.map((r) => r.pos));
});

test('an upright hull where the eye stands (a paddle-wheeler\'s 46 m by 10 m): the eye keeps out of it, calm', () => {
  const run = (give) => {
    const cam = createTessieCam(), s2 = createTessie({ seed: 5, depthAt: () => 40 }), C2 = createTessiePlay({ sim: s2, depthAt: () => 40 });
    C2.begin({ x: 0, z: 0, heading: 0 });
    const rows = [];
    for (let i = 0; i < 8 / DT; i++) {
      s2.step(DT, { playing: true }); C2.step(DT, still(), {});
      const sp = s2.state.spine, hull = { x: sp[0], z: sp[2] + 13, heading: Math.PI / 2, heel: 0, L: 46, B: 10, rig: false };
      const c = cam.step(DT, { spine: sp, L: s2.L, psi: s2.state.nose.psi, nose: C2.state.nose, hulls: give ? [hull] : null });
      const g = {}; clearMargin(c.pos, c.pos, [hull], SOLID, g);
      const st = cam.state.clear; rows.push({ t: i * DT, solid: g.solid, v: [st.pullV, st.liftV], pos: [...c.pos], side: 0 });
    }
    return rows;
  };
  const bare = run(false), kept = run(true);
  assert.ok(worst(bare, 'solid') < 0, `the fault: the eye stands ${(-worst(bare, 'solid')).toFixed(2)} m inside the hull`);
  assert.ok(worst(kept, 'solid', 4) >= 0, `with the clearance it is out of it within 4 s (worst after ${worst(kept, 'solid', 4).toFixed(2)} m)`);
  calm(kept, bare);
});

test('clearMargin: a boat not down is solid (only the eye inside her hull or mast is caught); a struck one laid over keeps the sight lines clear', () => {
  const boat = { x: 0, z: 0, heading: Math.PI / 2, heel: 0, L: 8.5, B: 3, rig: true, struck: true };
  assert.ok(clearMargin([0, 7, 0.2], [0, 7, 0.2], [boat], SOLID) < 0, 'an eye on the mast');
  assert.ok(clearMargin([0, 7, 1.5], [0, 7, 1.5], [boat], SOLID) > 0, 'beside it, in the mainsail\'s swing, an upright boat lets the eye be');
  assert.ok(clearMargin([0, 2, 30], [0, 1, -30], [boat], SOLID) > 0, 'nor does it block the sight of her across her hull');
  const down = { ...boat, heel: 80 * DEG };
  assert.ok(clearMargin([0, 2, 30], [0, 1, -30], [down], SOLID) < 0, 'a capsized one does');
  assert.ok(clearMargin([0, 2, 30], [0, 1, -30], [{ ...down, struck: false }], SOLID) > 0, 'the same heel with no knock holding her: solid, no block');
  const where = [0, 1.5, 9];   // where the mast will lie once laid over to starboard (+z)
  assert.ok(clearMargin(where, where, [{ ...boat, heel: 30 * DEG }], SOLID) > 0, 'at 30° that place is clear');
  assert.ok(clearMargin(where, where, [{ ...boat, heel: 30 * DEG, heelTo: Math.PI / 2 }], SOLID) < 0, 'with her fall ahead to her side, it is not');
  assert.ok(clearMargin(where, where, [{ ...boat, heel: 30 * DEG, heelTo: Math.PI / 2, struck: false }], SOLID) > 0, 'nor with no knock holding her');
});

test('the fall ahead: a struck boat going over past fromDeg carries its end (kept while she lies over); '
  + 'a knock that rights early, a slow heel, a gust with no knock or a boat back after a gap has none', () => {
  const run = (heelAt, secs, { knock = {}, gone = () => false } = {}) => {
    const st = { x: 0, z: 0, heading: 0, heel: 0 }, b = { id: 'b', phys: { state: st }, knock };
    const hulls = createCamHulls({ B: { state: null }, busy: () => ({ active: true, liveBoats: gone.now ? [] : [b] }), hull: { L: 8.5, B: 3 } });
    const out = [];
    for (let t = 0; t <= secs; t += DT) { st.heel = heelAt(t); gone.now = gone(t); const row = hulls(DT)[0]; if (row) out.push({ t, heel: st.heel, to: row.heelTo }); }
    return out;
  };
  const cap = run((t) => -86 * DEG * ease(t / 1.5), 4);
  const first = cap.find((r) => r.to != null);
  assert.ok(first && Math.abs(first.heel) >= CAM_FALL.fromDeg * DEG && first.t < 0.6, `a capsize: the fall ahead from ${first?.t.toFixed(2)} s, at ${(Math.abs(first?.heel) / DEG).toFixed(0)}°`);
  assert.ok(cap.filter((r) => r.t > first.t).every((r) => r.to < 0 && r.to <= first.to + 1e-12), 'to port, and never shrinking while she goes over and lies there');
  const small = run((t) => 18 * DEG * Math.sin(Math.min(Math.PI, t * 2)), 2);
  assert.ok(small.every((r) => r.to == null), 'a knock that heels her 18° and rights: no fall ahead');
  const slow = run((t) => 40 * DEG * Math.min(1, t / 6), 7);
  assert.ok(slow.every((r) => r.to == null), 'a slow heel to 40° (under rateDeg): none');
  const back = run((t) => (t < 1.5 ? 50 * DEG * ease(t / 1) : 50 * DEG * Math.max(0, 1 - (t - 1.5) / 1.5)), 3.5);
  assert.ok(back.at(-1).to == null, 'once she is back under fromDeg it is gone');
  const gust = run((t) => 35 * DEG * ease(t / 1), 2, { knock: null });
  assert.ok(gust.every((r) => r.to == null), 'a gust that rolls her to 35° at up to 52°/s with no knock holding her: none');
  const again = run((t) => (t < 1 ? 0 : 30 * DEG), 2, { gone: (t) => t > 0.5 && t < 1.5 });
  assert.ok(again.every((r) => r.to == null), 'missing from the list for a second and back at 30°: no fall made from the heel she had before');
});

test('the camera\'s hulls: every boat she can knock down and every hull the eye could sit inside, each marked struck while a knock holds it', () => {
  const st = (x, heel = 0) => ({ x, z: 0, heading: 0.5, heel });
  const lake = { active: true, liveBoats: [{ id: 'a', phys: { state: st(10) }, knock: null }, { id: 'b', phys: { state: st(20, 1.5) }, knock: { capsized: true } }] };
  const anchored = { active: true, boats: [{ id: 'n1', x: 30, z: 0, ox: 1, oz: 0, heading: 0.2, kheel: 0, knock: null },
    { id: 'n2', x: 40, z: 0, ox: 0, oz: 0, heading: 0.2, kheel: knockHeel(0.4), knock: { s: 0.4, side: 1 } }] };
  const tour = { active: true, boat: { x: 50, z: 0, heading: 1 } };
  const traffic = [{ id: 'paddle', kind: 'paddle', x: 60, z: 0, heading: 0, L: 46, B: 10 },
    { id: 'r1', kind: 'power', x: 70, z: 0, heading: 0, L: 6.4, B: 2.4 },
    { id: 'j', kind: 'jetski', x: 80, z: 0, heading: 0, L: 3.2, B: 1.2 }];
  const rivals = () => [{ id: 'v1', x: 90, z: 0, heading: 0, heel: 0.1 }];
  let target = false;
  const B = { state: st(0), knockdown: { active: false } };
  const hulls = createCamHulls({ B, halcyon: () => target, struck: (id) => id === 'v1', busy: () => lake, anchored: () => anchored, tour: () => tour,
    traffic: () => traffic, rivals, hull: { L: 8.5, B: 3 }, glass: { L: 12.2, B: 3.8 } });
  const a = hulls(DT);
  assert.deepEqual(a.map((h) => [h.x, h.L, h.rig, h.struck]), [[10, 8.5, true, false], [20, 8.5, true, true], [31, ANCHORED.knock.L, true, false], [40, ANCHORED.knock.L, true, true],
    [50, 12.2, false, false], [60, 46, false, false], [70, 6.4, false, false], [90, 8.5, true, true]],
    'the busy lake\'s boats (a capsized one struck), the boats at anchor (a knocked one struck), the glass boat, the paddle-wheeler, a runabout and a rival '
    + '(struck: she knocked it); not the jet ski, and not the Halcyon while she is no target');
  assert.ok(Math.abs(a[3].heel - knockHeel(0.4)) < 1e-12, 'a boat knocked at anchor carries her heel');
  target = true;
  assert.deepEqual(hulls(DT).slice(0, 2).map((h) => [h.x, h.struck]), [[0, false], [10, false]], 'the Halcyon once she is a target (fled or sailed)');
  B.knockdown.active = true;
  assert.equal(hulls(DT)[0].struck, true, 'struck in her own knockdown');
  lake.active = false; anchored.active = false; tour.active = false;
  assert.deepEqual(hulls(DT).map((h) => h.x), [0, 60, 70, 90], 'a quiet lake: the Halcyon and the traffic');
});

test('played as her, the camera\'s hulls reuse South Lake\'s traffic as her step read it: the camera reads it never', () => {
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -40,
    wind: { pattern: null, base: { dirDeg: 0, speedMs: 5 }, setLevel() { return 1; }, sample: () => ({ vx: 0, vz: 0 }) }, headless: true });
  const sim = createTessie({ seed: 1, depthAt: () => 40 });
  let reads = 0;
  const T = { targets: () => { reads++; return [{ id: 'paddle', kind: 'paddle', x: 2000, z: 1900, heading: 0, L: 46, B: 10 }]; }, hit: () => false };
  const P = createTessiePlayer({ plugin: { sim, render: { ready: true }, playing: false, revenge: null, boatFor: null, playDip: 1 },
    B, depthAt: () => 40, headless: true, veil: () => {}, storage: null, traffic: () => [T] });
  const bb = { x: B.state.x, z: B.state.z, heading: 0, speed: 0 }, view = { x: 2000, z: 2040, yaw: 0, hHalf: 0.6 };
  sim.ambush(2000, 2000, 0, 0.2); sim.hunt(false);
  for (let k = 0; k < 180; k++) sim.step(1 / 30, { playing: true, boat: bb, view });
  let c = { pos: [2000, 3, 2020], target: [2000, 1, 2000], fov: 55 };
  P.camera(1 / 30, c);
  P.swap.step(1 / 30, { on: true, shown: true, distM: 50 }); assert.ok(P.become('swap').ok);
  let inCam = 0, inStep = 0;
  for (let k = 0; k < 60; k++) {
    sim.step(1 / 30, { playing: true, boat: bb, view });
    reads = 0; c = P.camera(1 / 30, c) ?? c; inCam += reads;
    reads = 0; P.step(1 / 30); inStep += reads;
  }
  assert.equal(P.stats().view, 'third', 'her chase eye');
  assert.ok(inStep >= 60, `her step reads it each frame (${inStep} reads in 60 frames)`);
  assert.equal(inCam, 0, `the camera never reads it (${inCam} reads in 60 frames)`);
});
