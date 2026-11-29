// The crew turns the least (v2/render/boat/crew.js TURN; on by default, ?crewturn=0 the old crossings): through a tack, a gybe, a
// cross from seat to seat and a trip to the far winch and back, her body's yaw (read from the posed figure: the thighs, as the skin
// is drawn) goes the short way between her stations. From her seat (facing inboard) to her winch (facing forward) and across to the
// new seat (facing inboard again) is 180° in all, one way; she crosses facing the bow in side steps and backs onto the new seat, as
// a crew does in a small cockpit. Checked: the yaw turned through each manoeuvre, no move turning over 180°, no turn back within a
// move, no turn on the spot (hips nearly still), the old crossings still behind the flag.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { createBoatCrew } from '../render/boat/crew.js';
import { CREW_LOOKS } from '../render/boatCrew.js';
import { parseV2Flags } from '../engine/flags.js';

const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const J = asset.json, rig = createFigureRig(J, createClips(asset)), bi = (n) => J.bones.indexOf(n);
const sex = CREW_LOOKS.crew.o.sex, sc = rig.scale(sex), Jt = J.figures[sex].joints, pal = new Float32Array(J.slots * 12);
const at = (s, p) => { const o = s * 12; return [0, 1, 2].map((r) => pal[o + r * 4] * p[0] + pal[o + r * 4 + 1] * p[1] + pal[o + r * 4 + 2] * p[2] + pal[o + r * 4 + 3]); };
const DEG = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ramp = (t, t0, d) => clamp((t - t0) / d, 0, 1);
const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));

// the manoeuvres (dir 1: from the port seat, −1 from starboard): a tack with the bow swinging through the wind (she goes to her
// winch on "ready about"), a gybe, a cross from seat to seat (fenders out on the other side under engine), a trim at the far winch
const tack = (dir) => (t) => { const sw = dir * Math.cos(Math.PI * ramp(t, 2, 1.6)); return { heel: 14 * DEG * sw, pitch: 0, boom: 0.42 * sw, rudder: 0, jibSheet: 0.4, aws: 6, awa: -sw * 40 * DEG }; };
const gybe = (dir) => (t) => { const sw = dir * Math.cos(Math.PI * ramp(t, 2, 1.0)); return { heel: 6 * DEG * sw, pitch: 0, boom: 1.2 * sw, rudder: 0, jibSheet: 0.9 }; };
const fenders = (dir) => (t) => ({ heel: 0, pitch: 0, boom: 0.3 * dir, rudder: 0, jibSheet: 0.4, furl: 1, dock: { docked: false, fenders: t > 3 ? dir : 0, motoring: true } });
const trim = (dir) => (t) => ({ heel: 0.15 * dir, pitch: 0, boom: 0.4 * dir, rudder: 0, sheet: 0.5 - 0.12 * clamp(t - 2, 0, 5) });
const SCENES = { tack: [tack, 11], gybe: [gybe, 11], 'seat to seat': [fenders, 10], 'far winch and back': [trim, 16] };

// her body's yaw each frame (the facing of the pelvis from the posed thighs: atan2 of the right-hand way), the hips, which move
function run(f, T, leastTurn = true) {
  const C = createBoatCrew({ idle: false, leastTurn }), out = [];
  for (let t = 0; t < T; t += 1 / 60) {
    C.step(1 / 60, f(t)); rig.pose(sex, C.targets('crew', sc), pal);
    const l = at(bi('thigh_l'), Jt[bi('thigh_l')]), r = at(bi('thigh_r'), Jt[bi('thigh_r')]), hip = at(bi('pelvis'), Jt[bi('pelvis')]);
    const st = C.state;
    out.push({ yaw: Math.atan2(-(r[0] - l[0]), r[2] - l[2]), hip, mv: st.mv ? st.mv : null });
  }
  return out;
}
// the yaw turned (deg) over frames, the largest single move's net turn, the largest turn back against a move's own way, the most
// turned in any 0.6 s while the hips moved under 0.12 m across the deck (a turn on the spot)
function yawStats(F) {
  let total = 0, moveMax = 0, backMax = 0, spin = 0;
  const unw = [F[0].yaw];
  for (let i = 1; i < F.length; i++) { const d = wrap(F[i].yaw - F[i - 1].yaw); unw.push(unw[i - 1] + d); total += Math.abs(d); }
  for (let i = 0; i < F.length;) {
    if (!F[i].mv) { i++; continue; }
    const mv = F[i].mv; let j = i; while (j + 1 < F.length && F[j + 1].mv === mv) j++;
    const a = unw[Math.max(0, i - 1)], b = unw[Math.min(F.length - 1, j + 1)], way = Math.sign(b - a) || 1;
    moveMax = Math.max(moveMax, Math.abs(b - a));
    let hi = a; for (let k = i; k <= j + 1 && k < F.length; k++) { hi = way > 0 ? Math.max(hi, unw[k]) : Math.min(hi, unw[k]); backMax = Math.max(backMax, Math.abs(hi - unw[k])); }
    i = j + 1;
  }
  const W = 36;
  for (let i = W; i < F.length; i++) { const p = F[i - W].hip, q = F[i].hip; if (Math.hypot(p[0] - q[0], p[2] - q[2]) < 0.12) spin = Math.max(spin, Math.abs(unw[i] - unw[i - W])); }
  return { total: total / DEG, moveMax: moveMax / DEG, backMax: backMax / DEG, spin: spin / DEG };
}

// the bounds: a tack or a gybe needs 180° (her seat's inboard way, 70° round to the winch's forward one, 110° on round to the new
// seat's inboard way), plus her balance and a glance's share at her seat: 230°. Seat to seat needs 180° (200°); out to the far
// winch and back 110° each way (260° both). No move over 180°; nothing turned back over 15° within a move; under 45° on the spot
const BOUND = { tack: 230, gybe: 230, 'seat to seat': 200, 'far winch and back': 260 };
test('the least turn: her yaw through a tack, a gybe, seat to seat and a far winch trip, either side', () => {
  for (const [name, [f, T]] of Object.entries(SCENES)) for (const dir of [1, -1]) {
    const F = run(f(dir), T), first = F.findIndex((x) => x.mv), last = F.length - 1 - [...F].reverse().findIndex((x) => x.mv);
    assert.ok(first >= 0, `${name} ${dir}: she moved`);
    const s = yawStats(F.slice(Math.max(0, first - 1), Math.min(F.length, last + 20)));
    console.log(`${name} ${dir > 0 ? 'from port' : 'from starboard'}: turned ${s.total.toFixed(0)}° (bound ${BOUND[name]}°), a move at most ${s.moveMax.toFixed(0)}°, back ${s.backMax.toFixed(1)}°, on the spot ${s.spin.toFixed(0)}°`);
    assert.ok(s.total <= BOUND[name], `${name} ${dir}: she turned ${s.total.toFixed(0)}° (the least is about ${BOUND[name] - 50}°)`);
    assert.ok(s.moveMax <= 180, `${name} ${dir}: one move turned her ${s.moveMax.toFixed(0)}° (over 180°: the long way round)`);
    assert.ok(s.backMax <= 15, `${name} ${dir}: within a move she turned back ${s.backMax.toFixed(1)}°`);
    assert.ok(s.spin <= 45, `${name} ${dir}: she turned ${s.spin.toFixed(0)}° on the spot`);
  }
});

test('the least turn across: facing the bow mid-cockpit, her back to the new seat as she sits', () => {
  for (const dir of [1, -1]) {
    const C = createBoatCrew({ idle: false }); let mid = null, sit = null;
    for (let t = 0; t < 11; t += 1 / 60) {
      C.step(1 / 60, tack(dir)(t)); const T = C.targets('crew', sc), mv = C.state.mv;
      if (mv?.cross && mv.a.k === 'winch') { const a = Math.atan2(-T.across[0], T.across[2]); if (mv.u > 0.5 && mid == null) mid = a; if (mv.u > 0.97 && sit == null) sit = { a, x: T.hip[0] }; }
    }
    assert.ok(Math.abs(wrap(mid + Math.PI / 2)) < 12 * DEG, `${dir}: mid-cockpit she faces the bow (${(mid / DEG).toFixed(0)}°)`);
    // seated on the new side facing inboard: her facing points away from the side she sits on
    assert.ok(Math.cos(sit.a) * Math.sign(sit.x) < -0.9, `${dir}: she sits facing inboard (${(sit.a / DEG).toFixed(0)}° at x ${sit.x.toFixed(2)})`);
  }
});

test('?crewturn=0 keeps the old crossings (facing her way, turning round to sit)', () => {
  assert.equal(parseV2Flags('').crewturn, true);
  assert.equal(parseV2Flags('?crewturn=0').crewturn, false);
  const F = run(tack(1), 11, false), first = F.findIndex((x) => x.mv), s = yawStats(F.slice(first - 1));
  assert.ok(s.total > 400 && s.moveMax > 180, `the old tack turned ${s.total.toFixed(0)}°, a move ${s.moveMax.toFixed(0)}°`);
  const C = createBoatCrew(); assert.equal(C.leastTurn, true); C.leastTurn = false; assert.equal(C.leastTurn, false);
});
