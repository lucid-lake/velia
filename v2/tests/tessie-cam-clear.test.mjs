// Play as Tessie, the camera's clearance: the chase eye stays outside the sailboats near her (hull and sail), so a boat she knocks over
// never sweeps its rig through the lens and a capsized one never fills the frame as the eye passes over it.
//   on her real sim and controller: without the boats a falling rig sweeps through the eye's place, and a capsized boat fills the bottom
//   of the frame as she swims past it (the faults this guards); with them the eye never stands over a hull or sail, keeps the boat out of
//   its near view, and moves calmly (no frame-to-frame jump in its velocity, a bounded pace)
//   far boats change nothing: the eye is the same to the bit
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTessie } from '../sim/tessie.js';
import { createTessiePlay } from '../sim/tessiePlay.js';
import { createTessieCam, clearMargin, TCAM } from '../ui/tessieCam.js';
import { createCamHulls } from '../living/tessieHulls.js';

const DT = 1 / 60, DEG = Math.PI / 180;
const BARE = { ...TCAM.clear, eyeM: 0, sightM: 0 };   // no margins: < 0, a boat's footprint in the eye's near view, or across its sight of her
const LENS = { ...BARE, frontM: 0 };   // the eye's own point: < 0, the eye stands over a boat's footprint (a falling rig sweeps the lens)
const ease = (u) => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };

// secs of her swimming (hands at t), the boat (from her spine at the first call, and the time) given to the camera or not
function film(secs, hands, boatAt, { give = true } = {}) {
  const sim = createTessie({ seed: 5, depthAt: () => 40 }), C = createTessiePlay({ sim, depthAt: () => 40 }), cam = createTessieCam();
  C.begin({ x: 0, z: 0, heading: 0 });
  const rows = [];
  let anchor = null;
  for (let i = 0; i < secs / DT; i++) {
    const t = i * DT;
    sim.step(DT, { playing: true }); C.step(DT, hands(t), {});
    const n = sim.state.nose, sp = sim.state.spine;
    anchor ??= [sp[0], sp[2]];
    const b = boatAt(t, anchor);
    const c = cam.step(DT, { spine: sp, L: sim.L, psi: n.psi, nose: C.state.nose, hulls: give ? [b] : null });
    const heelNow = { ...b, heelTo: null };
    const head = [sp[0], sp[1], sp[2]], near = {}, lens = {};
    clearMargin(c.pos, head, [heelNow], BARE, null, near); clearMargin(c.pos, head, [heelNow], LENS, null, lens);
    rows.push({ t, pos: [...c.pos], speed: C.state.speed, lens: lens.eye, near: near.eye });
  }
  return rows;
}
const worst = (rows, k, from = 0, to = Infinity) => Math.min(...rows.filter((r) => r.t >= from && r.t <= to).map((r) => r[k]));
// the eye's motion: its largest step past her own pace, and its largest change of velocity in one frame
function motion(rows, from) {
  let step = 0, jerk = 0;
  for (let i = 2; i < rows.length; i++) {
    if (rows[i].t < from) continue;
    const [a, b, c] = [rows[i - 2].pos, rows[i - 1].pos, rows[i].pos];
    step = Math.max(step, Math.hypot(c[0] - b[0], c[1] - b[1], c[2] - b[2]) / DT - rows[i].speed);
    jerk = Math.max(jerk, Math.hypot(c[0] - 2 * b[0] + a[0], c[1] - 2 * b[1] + a[1], c[2] - 2 * b[2] + a[2]) / DT);
  }
  return { step, jerk };
}

// a sailboat behind her, beside where the chase eye stands (6 m to her right, 12 m back), bow along her course, knocked over at 6 s
// toward her (port down: a breach's weight on its rail): its rig falls across the eye's place. heelTo: while the knock is under way
const knocked = (t, [x, z]) => {
  const u = (t - 6) / 1.5, heel = -86 * DEG * ease(u);
  return { x: x + 6, z: z + 12, heading: 0, heel, heelTo: t >= 5.7 && u < 1 ? -Math.PI / 2 : null, L: 8.5, B: 3, rig: true };
};
// a capsized sailboat 3 m right of her course, bow along it, mast laid away from it (starboard down): she swims past it
const capsized = (t, [x, z]) => ({ x: x + 3, z: z - 24, heading: 0, heel: 86 * DEG, heelTo: null, L: 8.5, B: 3, rig: true });
const still = () => ({ move: [0, 0], camYaw: 0 }), swim = (t) => ({ move: [0, t > 2 && t < 14 ? 1 : 0], camYaw: 0 });
const calm = (rows) => {
  const m = motion(rows, 1);
  assert.ok(m.step <= TCAM.spring.vOver + TCAM.clear.vMax + 0.5, `the eye never outruns her pace by more than the spring's and the clearance's own (${m.step.toFixed(2)} m/s)`);
  assert.ok(m.jerk < 0.3, `no snap: the eye's velocity changes at most ${m.jerk.toFixed(3)} m/s in a frame`);
};

test('a knockdown beside the eye: without the clearance the rig sweeps through the lens; with it the eye stands off, calm', () => {
  const bare = film(14, still, knocked, { give: false }), kept = film(14, still, knocked);
  assert.ok(worst(bare, 'lens', 4) < -1, `the fault: the falling rig passes ${(-worst(bare, 'lens', 4)).toFixed(2)} m inside the eye's place`);
  const e = worst(kept, 'lens', 4);
  assert.ok(e >= 0, `with the clearance the eye never stands over the hull or the falling sail (worst ${e.toFixed(2)} m)`);
  const n = worst(kept, 'near', 12);
  assert.ok(n >= 0, `settled after the fall, no part of the boat lies in the eye's near view (worst ${n.toFixed(2)} m)`);
  calm(kept);
});

test('swimming past a capsized boat: without the clearance it fills the near view; with it the eye holds off and goes round, calm', () => {
  const bare = film(16, swim, capsized, { give: false }), kept = film(16, swim, capsized);
  const over = (rows) => rows.filter((r) => r.near < 0).length * DT;
  assert.ok(worst(bare, 'near') < -1 && over(bare) > 1.5, `the fault: the boat lies in the eye's near view for ${over(bare).toFixed(1)} s, ${(-worst(bare, 'near')).toFixed(2)} m into it`);
  assert.ok(worst(kept, 'lens') >= 0, `with the clearance the eye never stands over the boat (worst ${worst(kept, 'lens').toFixed(2)} m)`);
  assert.ok(worst(kept, 'near') > worst(bare, 'near') + 0.5, `and the boat stays further out of the near view: ${(-worst(kept, 'near')).toFixed(2)} m into it against ${(-worst(bare, 'near')).toFixed(2)} m`);
  calm(kept);
});

test('a boat past reach changes nothing: the eye is the same to the bit', () => {
  const far = (t, [x, z]) => ({ x: x + 200, z, heading: 0, heel: -86 * DEG, heelTo: null, L: 8.5, B: 3, rig: true });
  const a = film(8, swim, far, { give: false }), b = film(8, swim, far);
  assert.deepEqual(b.map((r) => r.pos), a.map((r) => r.pos));
});

test('clearMargin: inside the sail is negative; the fall ahead (heelTo) counts before the rig comes down', () => {
  const boat = { x: 0, z: 0, heading: Math.PI / 2, heel: 0, L: 8.5, B: 3, rig: true };
  assert.ok(clearMargin([0, 7, 1], [0, 7, 1], [boat], BARE) < 0, 'an eye beside the mast, inside the mainsail\'s swing');
  const where = [0, 1.5, 9];   // where the mast will lie once laid over to starboard (+z)
  assert.ok(clearMargin(where, where, [boat], BARE) > 0, 'upright, that place is clear');
  assert.ok(clearMargin(where, where, [{ ...boat, heelTo: Math.PI / 2 }], BARE) < 0, 'with the knock rolling her that way, it is not');
  assert.ok(clearMargin([0, 5, 30], [0, 3, -30], [boat], BARE) < 0, 'a sight line through the hull and rig is blocked');
});

test('the camera\'s boats: the Halcyon and every live busy-lake boat; a knock under way carries its fall to its side, a capsized one does not', () => {
  const st = (x, heel = 0) => ({ x, z: 0, heading: 0.5, heel });
  const lake = { active: true, liveBoats: [{ phys: { state: st(10) }, knock: null }, { phys: { state: st(20, 0.3) }, knock: { K: -5e4 } }, { phys: { state: st(30, 1.5) }, knock: { K: 5e4, capsized: true } }] };
  const hulls = createCamHulls({ B: { state: st(0) }, busy: () => lake, hull: { L: 8.5, B: 3 } });
  const a = hulls();
  assert.deepEqual(a.map((h) => [h.x, h.heelTo]), [[0, null], [10, null], [20, -Math.PI / 2], [30, null]]);
  assert.ok(a.every((h) => h.L === 8.5 && h.B === 3 && h.rig && h.heading === 0.5));
  lake.active = false;
  assert.deepEqual(hulls().map((h) => h.x), [0], 'a quiet lake: the Halcyon alone');
});
