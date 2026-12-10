// Play as Tessie, the camera's clearance: the chase eye keeps out of the hulls near her, and off a boat that is capsizing or capsized, so
// a falling rig never sweeps through the lens and a wreck never fills the bottom of the frame or hides her; an upright boat that only
// passes moves it not at all. It moves only back and up (never across her), slowly, with no jolt.
//   on her real sim and controller, the boats fed through the camera's own list (living/tessieHulls.js) and, at a knock, the page's own
//   strike, knockdown pull-back and wreck look: without the clearance the faults show; with it they do not
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTessie } from '../sim/tessie.js';
import { createTessiePlay } from '../sim/tessiePlay.js';
import { createTessieCam, clearMargin, TCAM } from '../ui/tessieCam.js';
import { createCamHulls, CAM_FALL } from '../living/tessieHulls.js';
import { ANCHORED, knockHeel } from '../sim/anchoredBoats.js';

const DT = 1 / 60, DEG = Math.PI / 180, CL = TCAM.clear;
// the camera's own rule with no margins: lens < 0, the eye inside a hull, a mast or a down rig; near < 0, a down boat in the bottom of the frame
const SOLID = { ...CL, eyeM: 0, sightM: 0, solidM: 0 };
const SIGHT = { ...SOLID, eyeM: -1e9, solidM: -1e9 };   // the sight lines alone: < 0, a down boat between the eye and her head or her middle
const ease = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };

// secs of her swimming (hands at t); the boat each frame (from her head's place at the first call) through the camera's list (a busy-lake
// boat: its heel read for the fall ahead), or none given; page(t, boat): the page's strike, pull and focus at t
function film(secs, hands, boatAt, { give = true, page = () => ({}) } = {}) {
  const sim = createTessie({ seed: 5, depthAt: () => 40 }), C = createTessiePlay({ sim, depthAt: () => 40 }), cam = createTessieCam();
  C.begin({ x: 0, z: 0, heading: 0 });
  const boat = { id: 'b1', phys: { state: null } }, hulls = createCamHulls({ B: { state: null }, busy: () => ({ active: true, liveBoats: [boat] }), hull: { L: 8.5, B: 3 } });
  const rows = [];
  let anchor = null;
  for (let i = 0; i < secs / DT; i++) {
    const t = i * DT;
    sim.step(DT, { playing: true }); C.step(DT, hands(t), {});
    const n = sim.state.nose, sp = sim.state.spine;
    anchor ??= [sp[0], sp[2]];
    const b = boatAt(t, anchor);
    boat.phys.state = b;
    const list = hulls(DT);
    const c = cam.step(DT, { spine: sp, L: sim.L, psi: n.psi, nose: C.state.nose, hulls: give ? list : null, ...page(t, b) });
    const now = [{ ...b, rig: true, L: 8.5, B: 3, heelTo: null }], head = [sp[0], sp[1], sp[2]];
    const N = sp.length / 8, im = Math.round((N - 1) / 2) * 8, ia = Math.round(TCAM.backAlong / (sim.L / (N - 1))) * 8;
    const g = {}, mid = [sp[im], sp[im + 1], sp[im + 2]];
    clearMargin(c.pos, head, now, SOLID, g);
    const s = cam.state.clear, fx = Math.sin(n.psi), fz = -Math.cos(n.psi);
    rows.push({ t, pos: [...c.pos], speed: C.state.speed, lens: g.solid, near: g.eye, sight: clearMargin(c.pos, head, now, SIGHT, null, mid),
      v: [s.pullV, s.liftV], off: [s.pull, s.lift], back: Math.hypot(c.pos[0] - sp[ia], c.pos[2] - sp[ia + 2]),
      dist: Math.hypot(c.pos[0] - b.x, c.pos[2] - b.z), side: (c.pos[0] - sp[im]) * -fz + (c.pos[2] - sp[im + 2]) * fx, heelTo: list[0].heelTo });
  }
  return rows;
}
const worst = (rows, k, from = 0, to = Infinity) => Math.min(...rows.filter((r) => r.t >= from && r.t <= to).map((r) => r[k]));
const over = (rows, k, from = 0) => rows.filter((r) => r.t >= from && r[k] < 0).length * DT;
// the clearance's own move: its top rate, its largest change of rate in one frame
function clearMotion(rows) {
  let v = 0, dv = 0;
  for (let i = 1; i < rows.length; i++) { v = Math.max(v, Math.hypot(...rows[i].v)); dv = Math.max(dv, Math.hypot(rows[i].v[0] - rows[i - 1].v[0], rows[i].v[1] - rows[i - 1].v[1])); }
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
const calm = (rows, bare) => {
  const m = clearMotion(rows);
  assert.ok(m.v <= CL.vMax + 1e-9, `the clearance moves the eye at most ${CL.vMax} m/s (${m.v.toFixed(2)})`);
  assert.ok(m.dv <= CL.aMax * DT + 1e-9, `its rate turns at most ${(CL.aMax * DT).toFixed(3)} m/s in a frame (${m.dv.toFixed(4)})`);
  const j = jerk(rows, 1), j0 = jerk(bare, 1);
  assert.ok(j <= j0 + CL.aMax * DT + 0.005, `no snap: the eye's velocity changes at most ${j.toFixed(3)} m/s in a frame (${j0.toFixed(3)} without the clearance)`);
  for (const [i, r] of rows.entries()) {
    const s0 = bare[i].side;
    if (Math.abs(s0) > 1) assert.equal(Math.sign(r.side), Math.sign(s0), `never across her: at ${r.t.toFixed(2)} s the eye is on the same side of her as without the clearance`);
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
// an upright sailboat sailing past 4.5 m right of her course, against it: its hull and mast pass close beside the chase eye
const passing = (t, [x, z]) => ({ x: x + 4.5, z: z - 40 + t * 7, heading: Math.PI, heel: 8 * DEG });
const still = () => ({ move: [0, 0], camYaw: 0 }), swim = (t) => ({ move: [0, t > 2 && t < 14 ? 1 : 0], camYaw: 0 });

test('swimming on over a wreck on her course: without the clearance it fills the bottom of the frame and hides her; with it the eye rises over it early, calm', () => {
  const bare = film(16, swim, wreck, { give: false }), kept = film(16, swim, wreck);
  assert.ok(worst(bare, 'near') < -2 && over(bare, 'near') > 1.5,
    `the fault: the wreck lies in the bottom of the frame for ${over(bare, 'near').toFixed(1)} s, ${(-worst(bare, 'near')).toFixed(2)} m into it`);
  assert.ok(over(bare, 'sight') > 0.5, `and between the eye and her for ${over(bare, 'sight').toFixed(1)} s`);
  assert.ok(worst(kept, 'near') >= 0, `with the clearance it never does (worst ${worst(kept, 'near').toFixed(2)} m)`);
  assert.ok(worst(kept, 'sight') >= 0, `nor stands between the eye and her head or body (worst ${worst(kept, 'sight').toFixed(2)} m)`);
  assert.ok(worst(kept, 'lens') >= 0, `and the eye is never inside it (worst ${worst(kept, 'lens').toFixed(2)} m)`);
  calm(kept, bare);
});

test('a knockdown beside the eye with the page\'s framing: the eye stays out of the falling rig, the wreck stays out of the frame\'s bottom, the pull-backs never add up, calm', () => {
  const bare = film(14, still, knocked, { give: false, page: knockPage }), kept = film(14, still, knocked, { page: knockPage });
  assert.ok(worst(kept, 'lens') >= 0, `the eye never inside the hull or the falling sail (worst ${worst(kept, 'lens').toFixed(2)} m)`);
  assert.ok(worst(kept, 'near') >= 0, `the wreck never in the bottom of the frame (worst ${worst(kept, 'near').toFixed(2)} m)`);
  assert.ok(worst(kept, 'sight', KNOCK + 1.5) >= 0 && over(kept, 'sight') <= over(bare, 'sight') + 1e-9,
    `once it is down the wreck never hides her (worst ${worst(kept, 'sight', KNOCK + 1.5).toFixed(2)} m from 1.5 s after the hit; `
    + `${over(kept, 'sight').toFixed(2)} s in the fall against ${over(bare, 'sight').toFixed(2)} s)`);
  const back = Math.max(...kept.map((r) => r.back));
  assert.ok(back <= CL.farM + 1, `the knockdown's pull-back, the strike's framing and the clearance together keep the eye within ${CL.farM} m of her neck (${back.toFixed(1)} m)`);
  assert.ok(kept.every((r) => (r.t < KNOCK ? r.heelTo == null : r.t < KNOCK + 0.6 || r.heelTo < 0)), 'no fall ahead before the knock; to port from 0.6 s after it');
  calm(kept, bare);
});

test('an upright boat sailing past close beside the eye: no dodge, the eye is the same to the bit', () => {
  const a = film(10, swim, passing, { give: false }), b = film(10, swim, passing);
  assert.ok(Math.min(...a.map((r) => r.dist)) < 3, `it passes ${Math.min(...a.map((r) => r.dist)).toFixed(1)} m from the eye`);
  assert.deepEqual(b.map((r) => r.pos), a.map((r) => r.pos));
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

test('clearMargin: an upright boat is solid (only the eye inside her hull or mast is caught); a down one keeps the near view and the sight lines clear', () => {
  const boat = { x: 0, z: 0, heading: Math.PI / 2, heel: 0, L: 8.5, B: 3, rig: true };
  assert.ok(clearMargin([0, 7, 0.2], [0, 7, 0.2], [boat], SOLID) < 0, 'an eye on the mast');
  assert.ok(clearMargin([0, 7, 1.5], [0, 7, 1.5], [boat], SOLID) > 0, 'beside it, in the mainsail\'s swing, an upright boat lets the eye be');
  assert.ok(clearMargin([0, 2, 30], [0, 1, -30], [boat], SOLID) > 0, 'nor does it block the sight of her across her hull');
  const down = { ...boat, heel: 80 * DEG };
  assert.ok(clearMargin([0, 2, 30], [0, 1, -30], [down], SOLID) < 0, 'a capsized one does');
  const where = [0, 1.5, 9];   // where the mast will lie once laid over to starboard (+z)
  assert.ok(clearMargin(where, where, [{ ...boat, heel: 30 * DEG }], SOLID) > 0, 'at 30° that place is clear');
  assert.ok(clearMargin(where, where, [{ ...boat, heel: 30 * DEG, heelTo: Math.PI / 2 }], SOLID) < 0, 'with her fall ahead to her side, it is not');
});

test('the fall ahead: a boat going over past fromDeg carries its end (kept while she lies over); a knock that rights early, or a slow heel, has none', () => {
  const run = (heelAt, secs) => {
    const st = { x: 0, z: 0, heading: 0, heel: 0 };
    const hulls = createCamHulls({ B: { state: null }, busy: () => ({ active: true, liveBoats: [{ id: 'b', phys: { state: st } }] }), hull: { L: 8.5, B: 3 } });
    const out = [];
    for (let t = 0; t <= secs; t += DT) { st.heel = heelAt(t); out.push({ t, heel: st.heel, to: hulls(DT)[0].heelTo }); }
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
});

test('the camera\'s hulls: every boat she can knock down and every hull the eye could sit inside', () => {
  const st = (x, heel = 0) => ({ x, z: 0, heading: 0.5, heel });
  const lake = { active: true, liveBoats: [{ id: 'a', phys: { state: st(10) } }, { id: 'b', phys: { state: st(20, 1.5) } }] };
  const anchored = { active: true, boats: [{ id: 'n1', x: 30, z: 0, ox: 1, oz: 0, heading: 0.2, kheel: 0 }, { id: 'n2', x: 40, z: 0, ox: 0, oz: 0, heading: 0.2, kheel: knockHeel(0.4) }] };
  const tour = { active: true, boat: { x: 50, z: 0, heading: 1 } };
  const traffic = [{ targets: () => [{ id: 'paddle', kind: 'paddle', x: 60, z: 0, heading: 0, L: 46, B: 10 }] },
    { targets: () => [{ id: 'r1', kind: 'power', x: 70, z: 0, heading: 0, L: 6.4, B: 2.4 }, { id: 'j', kind: 'jetski', x: 80, z: 0, heading: 0, L: 3.2, B: 1.2 }] }];
  const rivals = () => [{ id: 'v1', x: 90, z: 0, heading: 0, heel: 0.1 }];
  let target = false;
  const hulls = createCamHulls({ B: { state: st(0) }, halcyon: () => target, busy: () => lake, anchored: () => anchored, tour: () => tour,
    traffic: () => traffic, rivals, hull: { L: 8.5, B: 3 }, glass: { L: 12.2, B: 3.8 } });
  const a = hulls(DT);
  assert.deepEqual(a.map((h) => [h.x, h.L, h.rig]), [[10, 8.5, true], [20, 8.5, true], [31, ANCHORED.knock.L, true], [40, ANCHORED.knock.L, true],
    [50, 12.2, false], [60, 46, false], [70, 6.4, false], [90, 8.5, true]],
    'the busy lake\'s boats (capsized too), the boats at anchor (knocked too), the glass boat, the paddle-wheeler, a runabout and a rival; '
    + 'not the jet ski, and not the Halcyon while she is no target');
  assert.ok(Math.abs(a[3].heel - knockHeel(0.4)) < 1e-12, 'a boat knocked at anchor carries her heel');
  target = true;
  assert.deepEqual(hulls(DT).slice(0, 2).map((h) => h.x), [0, 10], 'the Halcyon once she is a target (fled or sailed)');
  lake.active = false; anchored.active = false; tour.active = false;
  assert.deepEqual(hulls(DT).map((h) => h.x), [0, 60, 70, 90], 'a quiet lake: the Halcyon and the traffic');
});
