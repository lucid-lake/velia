// The crew's authored tack crossing (v2/render/boat/crewClip.js, v2/assets/crew/tack-cross.json, baked by tools/crew-clip-bake.py;
// ?crewclip=1): the clip loads and fits the figure; the player's slerped, mirrored pose is the clip's own (the bones keep their
// lengths, the mirror is the other side's); in a tack she crosses seat to seat on it with no pop where the clip blends in and out
// (each bone turns a little a frame, as it does in the procedural crossing); her planted feet stay planted (crew-alive's limits);
// the flag is off by default and, off, the tack is the procedural one. The arms' limits and the body's capsules through the clip's
// tacks are checked in crew-arms.test.mjs (its tackClip scenes).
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
const clipJson = JSON.parse(readFileSync(new URL('../assets/crew/tack-cross.json', import.meta.url), 'utf8'));
const clip = parseCrewClip(clipJson);
const player = () => createClipPlayer(clip, J, sex, sc);
const DEG = Math.PI / 180, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), ramp = (t, t0, d) => clamp((t - t0) / d, 0, 1);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const at = (pal, s, p) => { const o = s * 12; return [0, 1, 2].map((r) => pal[o + r * 4] * p[0] + pal[o + r * 4 + 1] * p[1] + pal[o + r * 4 + 2] * p[2] + pal[o + r * 4 + 3]); };
// a tack (the boom across, the heel to the other side); dir 1: the boom from starboard (her on the port seat, the clip as baked),
// −1: the boom from port (her on the starboard seat: the clip mirrored)
const tack = (dir) => (t) => { const sw = dir * Math.cos(Math.PI * ramp(t, 2, 1.6)); return { heel: 14 * DEG * sw, pitch: 0, boom: 0.42 * sw, rudder: 0, jibSheet: 0.4 }; };
// a bone's turn between two palettes (deg; the 3 × 3 rows normalised: an arm's stretch is no turn)
const BONES = ['pelvis', 'spine_03', 'Head', 'upperarm_l', 'upperarm_r', 'lowerarm_l', 'lowerarm_r', 'hand_l', 'hand_r', 'thigh_l', 'thigh_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
function turnDeg(a, b, s) {
  const o = s * 12, col = (p, c) => { const v = [p[o + c], p[o + 4 + c], p[o + 8 + c]], l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
  let tr = 0; for (let c = 0; c < 3; c++) { const x = col(a, c), y = col(b, c); tr += x[0] * y[0] + x[1] * y[1] + x[2] * y[2]; }
  return Math.acos(clamp((tr - 1) / 2, -1, 1)) / DEG;
}
// a tack through the crew and the rig: per frame the largest bone turn, where the clip was, the ankles' slip while planted
function run(dir, useClip, T = 9, dt = 1 / 60) {
  const C = createBoatCrew(); if (useClip) C.useClip(player());
  const pal = new Float32Array(J.slots * 12), PLANT_Y = HALCYON.sole + 0.085 * sc, r = { frames: [], maxSlip: 0, slid: 0, clipFrames: 0, sides: [] };
  let prev = null, prevA = null;
  for (let t = 0; t < T; t += dt) {
    C.step(dt, tack(dir)(t)); const Tg = C.targets('crew', sc); rig.pose(sex, Tg, pal);
    const st = C.state, u = st.mv?.clip ? st.mv.u : -1; if (u >= 0) r.clipFrames++;
    const A = ['foot_l', 'foot_r'].map((n) => at(pal, bi(n), Jt[bi(n)]));
    if (prevA) for (let i = 0; i < 2; i++) { const low = A[i][1] < PLANT_Y + 0.012; if (low && Math.abs(A[i][1] - prevA[i][1]) / dt < 0.05) { const v = Math.hypot(A[i][0] - prevA[i][0], A[i][2] - prevA[i][2]) / dt; r.maxSlip = Math.max(r.maxSlip, v); r.slid += v * dt; } }
    if (prev) { let m = 0, w = ''; for (const b of BONES) { const d = turnDeg(pal, prev, bi(b)); if (d > m) { m = d; w = b; } } r.frames.push({ t, u, turn: m, bone: w, cross: !!st.mv?.cross }); }
    r.sides.push(st.at.s);
    prev = pal.slice(); prevA = A;
  }
  r.end = C.state;
  return r;
}

test('the clip loads: the figure\'s scale, a crossing of 2.5–3.5 s at 30 Hz, unit turns, the hips on the seats at both ends', () => {
  assert.equal(clip.fps, 30);
  assert.ok(clip.duration >= 2.5 && clip.duration <= 3.5, `${clip.duration} s`);
  assert.equal(clip.frames, Math.round(clip.duration * clip.fps) + 1);
  assert.ok(Math.abs(clip.scale - sc) < 1e-4, `the clip's figure scale ${clip.scale} (the rig's ${sc})`);
  assert.equal(clip.from, -1, 'baked from the port seat');
  for (const b of clip.bones) assert.ok(bi(b) >= 0, `${b} is a figure bone`);
  for (let i = 0; i < clip.q.length; i += 4) assert.ok(Math.abs(Math.hypot(clip.q[i], clip.q[i + 1], clip.q[i + 2], clip.q[i + 3]) - 1) < 1e-6);
  assert.ok(clip.hip.every(Number.isFinite));
  const P = player(), s0 = P.sample(0).J.pelvis.slice(), s1 = P.sample(clip.duration).J.pelvis.slice(), K = CREW.crew;
  for (const [p, s] of [[s0, -1], [s1, 1]]) {
    assert.ok(Math.abs(p[0] - s * K.hipX) < 0.03 && Math.abs(p[1] - (HALCYON.seat + K.hipY)) < 0.03 && Math.abs(p[2] - K.z) < 0.03, `the hips on the ${s < 0 ? 'port' : 'starboard'} seat (${p.map((v) => v.toFixed(2))})`);
  }
  // under the boom: the head never higher than the boom's underside less a hand
  let head = 0; for (let t = 0; t <= clip.duration; t += 1 / 30) head = Math.max(head, P.sample(t).J.Head[1]);
  assert.ok(head < HALCYON.boom.pin[1] - HALCYON.boom.bottom - 0.25, `the head at most ${head.toFixed(2)} m up`);
  assert.ok(Buffer.byteLength(JSON.stringify(clipJson)) < 32 * 1024, 'a compact clip');
});

test('the player: slerped frames keep every bone its length; the mirror is the other side\'s pose; the feet stand on the sole', () => {
  const P = player();
  for (const mirror of [false, true]) for (let t = 0; t <= clip.duration; t += 0.037) {
    const { J: Jp } = P.sample(t, mirror);
    for (const [a, b] of [['upperarm_l', 'lowerarm_l'], ['lowerarm_r', 'hand_r'], ['thigh_l', 'calf_l'], ['calf_r', 'foot_r'], ['spine_03', 'neck_01']]) {
      const want = dist(Jt[bi(a)], Jt[bi(b)]) * sc;
      assert.ok(Math.abs(dist(Jp[a], Jp[b]) - want) < 1e-3, `${a}–${b} at ${t.toFixed(2)} s`);
    }
    for (const f of ['foot_l', 'foot_r']) assert.ok(Jp[f][1] > HALCYON.sole + 0.05 && Jp[f][1] < HALCYON.sole + 0.25, `${f} ${Jp[f][1].toFixed(3)} m at ${t.toFixed(2)} s`);
  }
  for (const t of [0.4, 1.2, 2.0]) {
    const a = P.sample(t, false), A = Object.fromEntries(Object.entries(a.J).map(([k, v]) => [k, v.slice()])), B = P.sample(t, true).J;
    for (const [l, r] of [['hand_l', 'hand_r'], ['foot_l', 'foot_r'], ['Head', 'Head'], ['pelvis', 'pelvis']]) {
      assert.ok(Math.abs(A[l][0] + B[r][0]) < 1e-4 && Math.abs(A[l][1] - B[r][1]) < 1e-4 && Math.abs(A[l][2] - B[r][2]) < 1e-4, `${l} mirrors to ${r} at ${t} s`);
    }
  }
});

test('a tack on the clip: seat to seat, either way; no pop where it blends in and out; her planted feet do not slide', () => {
  for (const dir of [1, -1]) {
    const R = run(dir, true), proc = run(dir, false);
    assert.ok(R.clipFrames > 0.9 * clip.duration * 60, `${dir > 0 ? 'from port' : 'from starboard'}: she crossed on the clip (${R.clipFrames} frames)`);
    assert.equal(R.end.at.k, 'rail'); assert.equal(R.end.at.s, dir, 'on the new high side');
    // the blends: within CLIP.blendS of the clip's start and end (and the frame after it), each bone turns no more a frame than the
    // procedural crossing's worst, and no more than 20°
    const edge = (f) => f.u >= 0 && (f.u * clip.duration < CLIP.blendS + 0.05 || (1 - f.u) * clip.duration < CLIP.blendS + 0.05);
    const procWorst = Math.max(...proc.frames.filter((f) => f.cross).map((f) => f.turn));
    const worstEdge = R.frames.filter(edge).reduce((m, f) => (f.turn > m.turn ? f : m), { turn: 0 });
    const after = R.frames.find((f, i) => i > 0 && f.u < 0 && R.frames[i - 1].u >= 0) ?? { turn: 0 };
    console.log(`${dir > 0 ? 'from port' : 'from starboard'}: blend edges worst ${worstEdge.turn.toFixed(1)}° a frame (${worstEdge.bone} at u ${worstEdge.u?.toFixed(2)}); after ${after.turn.toFixed(1)}°; the procedural crossing's worst ${procWorst.toFixed(1)}°; feet ${R.maxSlip.toFixed(3)} m/s, slid ${R.slid.toFixed(3)} m`);
    assert.ok(worstEdge.turn < Math.min(20, Math.max(12, procWorst)), `a pop at a blend edge: ${worstEdge.turn.toFixed(1)}° in a frame (${worstEdge.bone})`);
    assert.ok(after.turn < 12, `a pop as the clip hands back: ${after.turn.toFixed(1)}°`);
    // and through the whole clip no bone snaps (a flip of an arm is 90° or more)
    const worst = Math.max(...R.frames.filter((f) => f.u >= 0).map((f) => f.turn));
    assert.ok(worst < 35, `a bone turned ${worst.toFixed(1)}° in a frame inside the clip`);
    assert.ok(R.maxSlip < 0.06, `a planted foot slid at ${R.maxSlip.toFixed(3)} m/s`);
    assert.ok(R.slid < 0.05, `the planted feet slid ${R.slid.toFixed(3)} m in all`);
  }
});

test('the flag is off by default; off, a tack is the procedural one (her winch, then across)', () => {
  assert.equal(parseV2Flags('').crewclip, false);
  assert.equal(parseV2Flags('?crewclip=1').crewclip, true);
  assert.equal(parseV2Flags('?crewclip=0').crewclip, false);
  const C = createBoatCrew(); let winch = false, clipSeen = false;
  for (let t = 0; t < 9; t += 1 / 60) { C.step(1 / 60, tack(1)(t)); C.targets('crew', sc); if (C.state.at.k === 'winch') winch = true; if (C.state.mv?.clip) clipSeen = true; }
  assert.ok(winch && !clipSeen, 'the procedural tack: to her winch, no clip');
  assert.equal(C.clip, null);
});
