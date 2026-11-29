// The crew's mix (v2/render/boat/crew.js useClip, v2/render/boat/crewClip.js; the clips v2/assets/crew/tack-cross.json and
// winch-cross.json, baked by tools/crew-clip-bake.py; on by default, ?crewclip=0 all procedural): the clips load and fit the figure;
// the player's slerped, mirrored pose is the clip's own (the bones keep their lengths, the mirror is the other side's); in a tack
// or a gybe either way her winch work is procedural (the slide aft to the new sheet's winch, tailing it in) and then she gets up,
// crosses and sits on the winch clip, with no pop where it blends in and out (each bone turns a little a frame, as it does in the
// procedural crossing), her planted feet never sliding, never walking backwards; the clip is warped to her seat's place along the
// rail (light air: forward); a cross from seat to seat is the rail clip. The arms' limits and the body's capsules through the mix
// are checked in crew-arms.test.mjs (its *Clip scenes).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { createBoatCrew, HALCYON, CREW, CLIP } from '../render/boat/crew.js';
import { parseCrewClip, createClipPlayer } from '../render/boat/crewClip.js';
import { CREW_LOOKS } from '../render/boatCrew.js';
import { parseV2Flags } from '../engine/flags.js';

const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const J = asset.json, rig = createFigureRig(J, createClips(asset)), bi = (n) => J.bones.indexOf(n);
const sex = CREW_LOOKS.crew.o.sex, sc = rig.scale(sex), Jt = J.figures[sex].joints;
const JSONS = { rail: readFileSync(new URL('../assets/crew/tack-cross.json', import.meta.url), 'utf8'), winch: readFileSync(new URL('../assets/crew/winch-cross.json', import.meta.url), 'utf8') };
const CLIPS = { rail: parseCrewClip(JSON.parse(JSONS.rail)), winch: parseCrewClip(JSON.parse(JSONS.winch)) };
const players = () => ({ rail: createClipPlayer(CLIPS.rail, J, sex, sc), winch: createClipPlayer(CLIPS.winch, J, sex, sc) });
const DEG = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ramp = (t, t0, d) => clamp((t - t0) / d, 0, 1);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const at = (pal, s, p) => { const o = s * 12; return [0, 1, 2].map((r) => pal[o + r * 4] * p[0] + pal[o + r * 4 + 1] * p[1] + pal[o + r * 4 + 2] * p[2] + pal[o + r * 4 + 3]); };
// a tack (the boom across, the heel to the other side; the new sheet coming in on her winch) and a gybe (the boom across from a
// run); dir 1: the boom from starboard (her on the port seat, the clip as baked), −1: the boom from port (the clip mirrored);
// light: a light-air tack (her seat 0.38 m forward)
const tack = (dir, light = false) => (t) => { const sw = dir * Math.cos(Math.PI * ramp(t, 2, 1.6)); return { heel: 14 * DEG * sw, pitch: 0, boom: 0.42 * sw, rudder: 0, jibSheet: 0.4, aws: light ? 2.5 : 6, awa: -sw * 40 * DEG }; };
const gybe = (dir) => (t) => { const sw = dir * Math.cos(Math.PI * ramp(t, 2, 1.0)); return { heel: 6 * DEG * sw, pitch: 0, boom: 1.2 * sw, rudder: 0, jibSheet: 0.9 }; };
// a bone's turn between two palettes (deg; the 3 × 3 rows normalised: an arm's stretch is no turn)
const BONES = ['pelvis', 'spine_03', 'Head', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
function turnDeg(a, b, s) {
  const o = s * 12, col = (p, c) => { const v = [p[o + c], p[o + 4 + c], p[o + 8 + c]], l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  let tr = 0; for (let c = 0; c < 3; c++) { const x = col(a, c), y = col(b, c); tr += x[0] * y[0] + x[1] * y[1] + x[2] * y[2]; }
  return Math.acos(clamp((tr - 1) / 2, -1, 1)) / DEG;
}
// a manoeuvre through the crew and the rig: per frame the largest bone turn, the clip and its time, the ankles' slip while
// planted, the hips' speed and her facing (fast frames facing backwards), the stations she was at and the work she did
// (leastTurn false: the old crossings behind ?crewturn=0, where the clips play; the least turn plays none: crew-turn.test.mjs)
function run(f, useClip, T = 11, dt = 1 / 60, leastTurn = false) {
  const C = createBoatCrew({ leastTurn }); if (useClip) C.useClip(players());
  const pal = new Float32Array(J.slots * 12), PLANT_Y = HALCYON.sole + 0.085 * sc, r = { frames: [], maxSlip: 0, slid: 0, fast: 0, backFast: 0, clips: new Set(), winchWork: 0, order: [] };
  let prev = null, prevA = null, prevHip = null;
  for (let t = 0; t < T; t += dt) {
    C.step(dt, f(t)); const Tg = C.targets('crew', sc); rig.pose(sex, Tg, pal);
    const st = C.state, mc = st.mv?.clip ?? null, u = mc ? st.mv.u : -1;
    if (mc) r.clips.add(mc.clip.name);
    if (!st.mv && st.at.k === 'winch' && st.work) r.winchWork += dt;
    const tag = mc ? `clip:${mc.clip.name}` : st.mv ? 'move' : `${st.at.k}`; if (r.order.at(-1) !== tag) r.order.push(tag);
    const A = ['foot_l', 'foot_r'].map((n) => at(pal, bi(n), Jt[bi(n)])), hip = at(pal, bi('pelvis'), Jt[bi('pelvis')]), face = [Tg.across[2], -Tg.across[0]];
    if (prevA) for (let i = 0; i < 2; i++) { const low = A[i][1] < PLANT_Y + 0.012; if (low && Math.abs(A[i][1] - prevA[i][1]) / dt < 0.05) { const v = Math.hypot(A[i][0] - prevA[i][0], A[i][2] - prevA[i][2]) / dt; r.maxSlip = Math.max(r.maxSlip, v); r.slid += v * dt; } }
    // walking: a foot off the deck (stepping); fast: the hips over 0.6 m/s; backwards: more than about 107° off her facing (backing
    // onto her seat with both feet down, as anyone sits, is not walking)
    const stepping = A.some((a) => a[1] > PLANT_Y + 0.02);
    if (prevHip && stepping) { const vx = (hip[0] - prevHip[0]) / dt, vz = (hip[2] - prevHip[2]) / dt, sp = Math.hypot(vx, vz); if (sp > 0.6) { r.fast++; if ((face[0] * vx + face[1] * vz) / sp < -0.3) r.backFast++; } }
    if (prev) { let m = 0, w = ''; for (const b of BONES) { const d = turnDeg(pal, prev, bi(b)); if (d > m) { m = d; w = b; } } r.frames.push({ t, u, dur: mc?.clip.duration ?? 0, winch: st.mv?.a.k === 'winch', turn: m, bone: w, cross: !!st.mv?.cross, hip }); }
    prev = pal.slice(); prevA = A; prevHip = hip;
  }
  r.end = C.state;
  return r;
}

test('the clips load: the figure\'s scale, 2.5–4 s at 30 Hz, unit turns; the rail clip seat to seat, the winch clip from her winch station; under 32 KB each', () => {
  const K = CREW.crew, seatY = HALCYON.seat + K.hipY;
  for (const [k, clip] of Object.entries(CLIPS)) {
    assert.equal(clip.fps, 30);
    assert.equal(clip.start, k);
    assert.ok(clip.duration >= 2.5 && clip.duration <= 4, `${k}: ${clip.duration} s`);
    assert.equal(clip.frames, Math.round(clip.duration * clip.fps) + 1);
    assert.ok(Math.abs(clip.scale - sc) < 1e-4, `${k}: the clip's figure scale ${clip.scale} (the rig's ${sc})`);
    assert.equal(clip.from, -1, 'baked from the port side');
    for (const b of clip.bones) assert.ok(bi(b) >= 0, `${b} is a figure bone`);
    for (let i = 0; i < clip.q.length; i += 4) assert.ok(Math.abs(Math.hypot(clip.q[i], clip.q[i + 1], clip.q[i + 2], clip.q[i + 3]) - 1) < 1e-6);
    assert.ok(clip.hip.every(Number.isFinite));
    const P = createClipPlayer(clip, J, sex, sc), s0 = P.sample(0).J.pelvis.slice(), s1 = P.sample(clip.duration).J.pelvis.slice();
    const start = k === 'rail' ? [-K.hipX, seatY, K.z] : [-1.12, seatY - 0.02, 3.05];   // crew.js stationPose: the rail seat, the winch station
    assert.ok(dist(s0, start) < 0.03, `${k}: starts at ${s0.map((v) => v.toFixed(2))} (want ${start})`);
    assert.ok(dist(s1, [K.hipX, seatY, K.z]) < 0.03, `${k}: ends on the starboard seat (${s1.map((v) => v.toFixed(2))})`);
    // under the boom: the head never higher than the boom's underside less a hand
    let head = 0; for (let t = 0; t <= clip.duration; t += 1 / 30) head = Math.max(head, P.sample(t).J.Head[1]);
    assert.ok(head < HALCYON.boom.pin[1] - HALCYON.boom.bottom - 0.25, `${k}: the head at most ${head.toFixed(2)} m up`);
    const bytes = Buffer.byteLength(JSONS[k]); console.log(`${k}: ${bytes} bytes, ${clip.frames} frames, ${clip.duration} s`);
    assert.ok(bytes < 32 * 1024, `${k}: a compact clip (${bytes} bytes)`);
  }
});

test('the player: slerped frames keep every bone its length; the mirror is the other side\'s pose; the feet stand on the sole', () => {
  for (const clip of Object.values(CLIPS)) {
    const P = createClipPlayer(clip, J, sex, sc);
    for (const mirror of [false, true]) for (let t = 0; t <= clip.duration; t += 0.037) {
      const { J: Jp } = P.sample(t, mirror);
      for (const [a, b] of [['upperarm_l', 'lowerarm_l'], ['lowerarm_r', 'hand_r'], ['thigh_l', 'calf_l'], ['calf_r', 'foot_r'], ['spine_03', 'neck_01']]) {
        const want = dist(Jt[bi(a)], Jt[bi(b)]) * sc;
        assert.ok(Math.abs(dist(Jp[a], Jp[b]) - want) < 1e-3, `${clip.name} ${a}–${b} at ${t.toFixed(2)} s`);
      }
      for (const f of ['foot_l', 'foot_r']) assert.ok(Jp[f][1] > HALCYON.sole + 0.05 && Jp[f][1] < HALCYON.sole + 0.25, `${clip.name} ${f} ${Jp[f][1].toFixed(3)} m at ${t.toFixed(2)} s`);
    }
    for (const t of [0.4, 1.2, 2.0]) {
      const a = P.sample(t, false), A = Object.fromEntries(Object.entries(a.J).map(([k, v]) => [k, v.slice()])), B = P.sample(t, true).J;
      for (const [l, r] of [['hand_l', 'hand_r'], ['foot_l', 'foot_r'], ['Head', 'Head'], ['pelvis', 'pelvis']]) {
        assert.ok(Math.abs(A[l][0] + B[r][0]) < 1e-4 && Math.abs(A[l][1] - B[r][1]) < 1e-4 && Math.abs(A[l][2] - B[r][2]) < 1e-4, `${clip.name}: ${l} mirrors to ${r} at ${t} s`);
      }
    }
  }
});

// the seams: within the blends of the clip's start and end (and the frame after), each bone turns no more a frame than the
// procedural crossing's worst, and no more than 20°; nothing snaps inside the clip; planted feet do not slide; no backward walk
function checkMix(name, R, proc) {
  const edge = (f) => f.u >= 0 && (f.u * f.dur < (f.winch ? CLIP.blendWinchS : CLIP.blendS) + 0.05 || (1 - f.u) * f.dur < CLIP.blendS + 0.05);
  const procWorst = Math.max(...proc.frames.filter((f) => f.cross).map((f) => f.turn));
  const worstEdge = R.frames.filter(edge).reduce((m, f) => (f.turn > m.turn ? f : m), { turn: 0 });
  const after = R.frames.find((f, i) => i > 0 && f.u < 0 && R.frames[i - 1].u >= 0) ?? { turn: 0 };
  const worst = Math.max(...R.frames.filter((f) => f.u >= 0).map((f) => f.turn));
  console.log(`${name}: ${R.order.join(' → ')}; winch work ${R.winchWork.toFixed(1)} s; blend edges worst ${worstEdge.turn.toFixed(1)}° a frame (${worstEdge.bone} at u ${worstEdge.u?.toFixed(2)}), after ${after.turn.toFixed(1)}°, inside ${worst.toFixed(1)}° (procedural crossing's worst ${procWorst.toFixed(1)}°); feet ${R.maxSlip.toFixed(3)} m/s, slid ${R.slid.toFixed(3)} m; fast ${R.fast}, facing back ${R.backFast}`);
  assert.ok(worstEdge.turn < Math.min(20, Math.max(12, procWorst)), `${name}: a pop at a blend edge: ${worstEdge.turn.toFixed(1)}° in a frame (${worstEdge.bone})`);
  assert.ok(after.turn < 12, `${name}: a pop as the clip hands back: ${after.turn.toFixed(1)}°`);
  assert.ok(worst < 35, `${name}: a bone turned ${worst.toFixed(1)}° in a frame inside the clip`);
  assert.ok(R.maxSlip < 0.06, `${name}: a planted foot slid at ${R.maxSlip.toFixed(3)} m/s`);
  assert.ok(R.slid < 0.05, `${name}: the planted feet slid ${R.slid.toFixed(3)} m in all`);
  // (at most 5 % of the fast stepping frames, or 3 frames: 0.05 s, the last step back to the seat's front as she turns to sit)
  assert.ok(R.backFast <= Math.max(3, 0.05 * R.fast), `${name}: walking fast she faced backwards in ${R.backFast} of ${R.fast} frames`);
  // the hips never jump (a pop at a seam): under 3 m/s frame to frame
  let vmax = 0; for (let i = 1; i < R.frames.length; i++) vmax = Math.max(vmax, dist(R.frames[i].hip, R.frames[i - 1].hip) * 60);
  assert.ok(vmax < 3, `${name}: the hips moved ${vmax.toFixed(2)} m/s in a frame`);
}

test('the mix in a tack, either way: her winch work procedural, then up off the winch, across and down on the clip; no pop at the seams', () => {
  for (const dir of [1, -1]) {
    const name = `tack ${dir > 0 ? 'from port' : 'from starboard'}`, R = run(tack(dir), true), proc = run(tack(dir), false);
    assert.deepEqual([...R.clips], ['winch-cross'], `${name}: the winch clip`);
    const iw = R.order.indexOf('winch'), ic = R.order.indexOf('clip:winch-cross');
    assert.ok(iw >= 0 && ic > iw, `${name}: the winch, then the clip (${R.order.join(' → ')})`);
    assert.ok(R.winchWork > 1.2, `${name}: she worked the winch ${R.winchWork.toFixed(2)} s`);
    assert.equal(R.end.at.k, 'rail'); assert.equal(R.end.at.s, dir, `${name}: on the new high side`);
    checkMix(name, R, proc);
  }
});

test('the mix in a gybe, either way, and in light air (the clip warped to her seat forward)', () => {
  for (const dir of [1, -1]) {
    const name = `gybe ${dir > 0 ? 'from port' : 'from starboard'}`, R = run(gybe(dir), true), proc = run(gybe(dir), false);
    assert.ok(R.clips.has('winch-cross'), `${name}: the winch clip (${R.order.join(' → ')})`);
    assert.equal(R.end.at.s, dir, `${name}: on the new high side`);
    checkMix(name, R, proc);
  }
  const R = run(tack(1, true), true, 12), proc = run(tack(1, true), false, 12);
  assert.ok(R.clips.has('winch-cross'));
  const lastClip = R.frames.filter((f) => f.u >= 0).at(-1);
  assert.ok(Math.abs(lastClip.hip[2] - (CREW.crew.z + CREW.crew.zLight)) < 0.06, `light air: she sits down forward (z ${lastClip.hip[2].toFixed(2)})`);
  checkMix('light-air tack', R, proc);
});

test('a cross from seat to seat (a task on the other side) is the rail clip, with no pop at its seams', () => {
  // her on the port seat under engine (her seat forward: the warp at both ends); fenders out to starboard
  const fenders = (t) => ({ heel: 0, pitch: 0, boom: 0.3, rudder: 0, jibSheet: 0.4, furl: 1, dock: { docked: false, fenders: t > 3 ? 1 : 0, motoring: true } });
  const R = run(fenders, true, 10), proc = run(fenders, false, 10);
  assert.deepEqual([...R.clips], ['tack-cross']);
  assert.equal(R.end.at.s, 1);
  checkMix('seat to seat', R, proc);
});

test('the mix is on by default; ?crewclip=0 is all procedural (her winch, then the scramble across)', () => {
  assert.equal(parseV2Flags('').crewclip, true);
  assert.equal(parseV2Flags('?crewclip=1').crewclip, true);
  assert.equal(parseV2Flags('?crewclip=0').crewclip, false);
  const C = createBoatCrew({ leastTurn: false }); let winch = false, clipSeen = false;
  for (let t = 0; t < 9; t += 1 / 60) { C.step(1 / 60, tack(1)(t)); C.targets('crew', sc); if (C.state.at.k === 'winch') winch = true; if (C.state.mv?.clip) clipSeen = true; }
  assert.ok(winch && !clipSeen, 'the procedural tack: to her winch, no clip');
  assert.equal(C.clip, null);
});

test('the clip\'s cost a frame: sampling and fitting a pose is a few microseconds', () => {
  const P = players().winch, T = createBoatCrew().targets('crew', sc), n = 4000;
  const t0 = performance.now();
  for (let i = 0; i < n; i++) P.targets(P.sample((i % 80) / 30, i & 1), T);
  const us = (performance.now() - t0) * 1000 / n;
  console.log(`clip sample + targets: ${us.toFixed(2)} µs`);
  assert.ok(us < 200, `${us.toFixed(1)} µs a frame`);   // (logged; a loose bound: the rig's own pose is ≈ 20 µs)
});

// off the winch she walks as a person her height does in a cockpit: steps of about 0.5–0.7 m (none over 0.75 m) at a calm, brisk
// pace (the hips under 1.45 m/s, as across from seat to seat), more steps for the longer way rather than a few stretched ones
test('the winch clip\'s steps: none over 0.75 m, the hips at most 1.45 m/s', () => {
  const clip = CLIPS.winch, P = createClipPlayer(clip, J, sex, sc);
  for (let f = 0; f < 2; f++) {
    const pl = clip.plants[f];
    for (let i = 1; i < pl.length; i++) { const L = Math.hypot(pl[i][2] - pl[i - 1][2], pl[i][3] - pl[i - 1][3]); assert.ok(L <= 0.75, `foot ${f}: a step of ${L.toFixed(2)} m at ${pl[i][0].toFixed(2)} s`); }
  }
  const hz = 60, xs = []; for (let t = 0; t <= clip.duration + 1e-9; t += 1 / hz) { const h = P.sample(t).J.pelvis; xs.push([h[0], h[2]]); }
  let peak = 0; const k = 3;   // the hips' speed over 0.1 s
  for (let i = k; i < xs.length - k; i++) peak = Math.max(peak, Math.hypot(xs[i + k][0] - xs[i - k][0], xs[i + k][1] - xs[i - k][1]) * hz / (2 * k));
  assert.ok(peak <= 1.45, `the hips' peak ${peak.toFixed(2)} m/s`);
});

// in a tack she goes to the new sheet's winch as the bow swings toward the wind (before it is through, as a crew does on "ready
// about"), so the new sheet comes in on time: from the bow passing through the wind to her first pull on it no later than the
// slide to the old winch place gave (1.00 s), with the walk aft of the wheel to the winch now
test('in a tack her first pull on the new sheet comes within 1.00 s of the bow passing through the wind', () => {
  const tackHelm = (dir) => (t) => { const sw = dir * Math.cos(Math.PI * ramp(t, 2, 1.6)); return { heel: 14 * DEG * sw, pitch: 0, boom: 0.42 * sw, rudder: 0.3 * ramp(t, 1.0, 0.4) * (1 - ramp(t, 3.6, 0.4)), jibSheet: 0.4, aws: 6, awa: -sw * 40 * DEG }; };
  for (const leastTurn of [true, false]) for (const useClip of [true, false]) for (const dir of [1, -1]) {
    const C = createBoatCrew({ leastTurn }); if (useClip) C.useClip(players());
    let through = null, pull = null, prev = null; const f = tackHelm(dir);
    for (let t = 0; t < 10; t += 1 / 60) {
      const p = f(t); C.step(1 / 60, p); C.targets('crew', sc); const st = C.state;
      if (prev != null && through == null && Math.sign(p.awa) !== Math.sign(prev)) through = t; prev = p.awa;
      if (through != null && pull == null && !st.mv && st.at.k === 'winch' && st.work === 1) pull = t;
    }
    assert.ok(through != null && pull != null, `the tack and her pull (${through}, ${pull})`);
    assert.ok(pull - through <= 1.0 + 1e-6, `${leastTurn ? 'least turn' : 'old'} ${useClip ? 'mix' : 'procedural'} ${dir}: her first pull ${(pull - through).toFixed(2)} s after the bow passed through the wind`);
  }
  // a luff with no tack: she goes back to her seat
  const C = createBoatCrew(), luff = (t) => { const a = 40 - 30 * ramp(t, 3, 0.6) + 30 * ramp(t, 4.5, 1); return { heel: 10 * DEG, pitch: 0, boom: 0.42, rudder: 0.3 * ramp(t, 3, 0.2) * (1 - ramp(t, 3.8, 0.3)), jibSheet: 0.4, aws: 6, awa: -a * DEG }; };
  let wentToWinch = false; for (let t = 0; t < 16; t += 1 / 60) { C.step(1 / 60, luff(t)); if (C.state.at.k === 'winch') wentToWinch = true; }
  assert.ok(wentToWinch && !C.state.mv && C.state.at.k === 'rail', `a luff with no tack: to the winch and back to her seat (${C.state.at.k})`);
});

// all procedural (?crewclip=0), off the winch: her lead hand goes ahead of her moving hips, never to a fixed point the hips pass
// over (the wrist inside the torso flipped the hand 136° in a frame)
test('all procedural: no hand flips getting up off the winch (each bone under 110° a frame)', () => {
  for (const leastTurn of [true, false]) for (const dir of [1, -1]) {
    const R = run(tack(dir), false, 11, 1 / 60, leastTurn), worst = R.frames.filter((f) => f.cross).reduce((m, f) => (f.turn > m.turn ? f : m), { turn: 0 });
    assert.ok(worst.turn < 110, `${leastTurn ? 'least turn' : 'old'} tack ${dir}: ${worst.bone} turned ${worst.turn.toFixed(1)}° in a frame`);
  }
});
