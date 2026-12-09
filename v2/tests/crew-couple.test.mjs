// The two aboard are a couple (v2/render/boat/crew.js, crewCouple.js, crewMind.js). She stays on the high side: a wandering helm
// and the crew's own trim never send her to the leeward winch, a gust never takes her off the rail, and a course about the
// running line never slides her along the seat. The helm's call starts a tack: his eyes to her, hers to him as she gets up; he
// gives her room as she passes; after she lands they look at each other; the two never turn to the same thing in the same
// moment. He lives while the player steers. The gennaker goes up by her hands; coming up to a ball she stands forward and points
// at it, her arm up when it is made. All of it from the same inputs every time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { createBoatCrew, HALCYON, CREW, WATCH, CREW_RULES, crewMayCross } from '../render/boat/crew.js';
import { createCouple, COUPLE } from '../render/boat/crewCouple.js';
import { createCrewMind } from '../render/boat/crewMind.js';
import { senseCrew } from '../living/crew.js';
import { helmHipX } from '../sim/crewWeight.js';
import { CREW_LOOKS } from '../render/boatCrew.js';

const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const clips = createClips(asset), rig = createFigureRig(asset.json, clips), J = asset.json;
const at = (pal, s, p) => { const o = s * 12; return [0, 1, 2].map((r) => pal[o + r * 4] * p[0] + pal[o + r * 4 + 1] * p[1] + pal[o + r * 4 + 2] * p[2] + pal[o + r * 4 + 3]); };
const SEX = { helm: CREW_LOOKS.helm.o.sex, crew: CREW_LOOKS.crew.o.sex }, PAL = { helm: new Float32Array(J.slots * 12), crew: new Float32Array(J.slots * 12) };
const BONES = J.bones.map((n, i) => [n, i]).filter(([n, i]) => i < J.paddleSlot && n !== 'root');
function joints(C, who) { const sex = SEX[who], sc = rig.scale(sex), Jt = J.figures[sex].joints; rig.pose(sex, C.targets(who, sc), PAL[who]); return Object.fromEntries(BONES.map(([n, i]) => [n, at(PAL[who], i, Jt[i])])); }
const bone = (o, re) => { const k = Object.keys(o).find((n) => re.test(n)); assert.ok(k, `a bone like ${re}`); return o[k]; };
const DEG = Math.PI / 180, DT = 1 / 60;
// a steady close reach on port tack's own numbers: the wind from port, the boom to starboard, she on the port rail
const base = (o) => ({ heel: 8 * DEG, pitch: 0, boom: 0.5, rudder: 0, awa: -0.9, aws: 8, jibSheet: 0.5, sheet: 1, jibFill: 1, furl: 0, call: null, jibHand: false, ...o });
function run(total, poseAt, each) {
  const C = createBoatCrew();
  for (let i = 0; i < Math.round(total / DT); i++) { const t = i * DT; C.step(DT, poseAt(t, C)); C.targets('helm', 1); C.targets('crew', 1); each?.(C, t); }
  return C;
}
// a tack called at t0: the helm over, the bow through the wind 2 s later, the boom and the heel across over swingS
const tackPose = (t0, o = {}) => (t) => { const k = Math.min(1, Math.max(0, (t - t0 - 2) / 1.6)), sw = Math.cos(Math.PI * k); return base({ heel: 12 * DEG * sw, boom: 0.3 * sw, awa: -0.5 * sw, rudder: t > t0 && t < t0 + 4 ? 0.5 : 0, call: t > t0 && t < t0 + 4.5 ? { kind: 'tack' } : null, ...o }); };

test('she stays on the high side: a wandering helm and the crew\'s own trim give no crossing in 2 minutes; the main\'s sheet alone never does', () => {
  let cross = 0, was = false, low = 0;
  const count = (C) => { const c = !!C.state.mv?.cross; if (c && !was) cross++; was = c; if (C.state.at.k === 'winch') low++; };
  run(120, (t) => base({ rudder: 0.25 * Math.sin(t * 0.7), jibSheet: 0.5 + 0.06 * Math.sin(t * 1.3), sheet: 1.5 + 0.16 * Math.sin(t * 1.3), heel: (8 + 3 * Math.sin(t * 0.4)) * DEG }), count);
  assert.equal(cross, 0, `${cross} crossings on a plain reach`); assert.equal(low, 0, 'never at the leeward winch');
  // the main's sheet hauled in hard by the player, the jib's still: not her job
  cross = 0; let main = 1.5; run(20, (t) => { if (t > 6 && t < 12) main -= 0.12 * DT; return base({ sheet: main + 0.5, jibHand: true }); }, count);
  assert.equal(cross, 0, 'the main sheet coming in does not send her across');
});

test('the player\'s hand on the jib sheet still sends her to the leeward winch and back; so does a long run of the crew\'s own trim', () => {
  for (const hand of [true, false]) {
    let js = 0.6, seen = false, back = false;
    const C = run(24, (t) => { if (t > 6 && t < 11) js -= (hand ? 0.07 : 0.12) * DT; return base({ jibSheet: js, sheet: js + 1, jibHand: hand }); }, (C) => { if (C.state.at.k === 'winch' && C.state.at.s === 1) seen = true; if (seen && !C.state.mv && C.state.at.k === 'rail') back = true; });
    assert.ok(seen, `${hand ? 'the player\'s trim' : 'a 34° run of the crew\'s trim'}: at the leeward winch`); assert.ok(back && C.state.at.s === -1, 'back on the windward rail');
  }
  // a short trim by the crew's own hand (6°): from the rail, on the tail
  let js = 0.6, went = false; run(16, (t) => { if (t > 6 && t < 7.5) js -= 0.07 * DT; return base({ jibSheet: js, jibHand: false }); }, (C) => { if (C.state.mv || C.state.at.k !== 'rail') went = true; });
  assert.ok(!went, 'a small trim is worked from the rail');
});

test('a gust never takes her off the rail, and sends her back up from the winch', () => {
  // the heel 9° → 26° over 3 s; as it builds the jib sheet comes in by the player's hand: she stays and hikes
  let js = 0.6, off = false;
  const gust = (t) => 9 + 17 * Math.min(1, Math.max(0, (t - 8) / 3));
  const C = run(18, (t) => { if (t > 8.7 && t < 12) js -= 0.07 * DT; return base({ heel: gust(t) * DEG, jibSheet: js, jibHand: true }); }, (C, t) => { if (C.state.mv?.cross || C.state.at.k === 'winch') off = true; });
  assert.ok(!off, 'on the rail through the gust'); assert.ok(C.state.hike > 0.8, `hiked (${C.state.hike.toFixed(2)})`);
  // at the winch for a trim when the gust hits: she leaves it within 1 s though the sheet still moves, and is back on the rail
  js = 0.6; let atWinch = -1, left = -1;
  const D = run(26, (t) => { if (t > 6 && t < 20) js -= 0.07 * DT; return base({ heel: (t > 13 ? 9 + 12 * Math.min(1, (t - 13) / 1.5) : 9) * DEG, jibSheet: js, jibHand: true }); }, (C, t) => { if (atWinch < 0 && !C.state.mv && C.state.at.k === 'winch') atWinch = t; if (atWinch > 0 && left < 0 && t > 13 && C.state.mv) left = t; });
  assert.ok(atWinch > 0 && atWinch < 13, `she was at the winch (${atWinch.toFixed(1)} s)`);
  assert.ok(left > 0 && left < 15.2, `she left it as the gust hit (${left.toFixed(1)} s)`); assert.equal(D.state.at.k, 'rail'); assert.equal(D.state.at.s, -1);
});

test('a gust ridden out: the look comes once the boat is back on her feet, not while she is still laid over', () => {
  // 10° → 24° over 2 s at t = 20, held 6 s, back over 3 s
  const heel = (t) => 10 + 14 * (Math.min(1, Math.max(0, (t - 20) / 2)) - Math.min(1, Math.max(0, (t - 28) / 3)));
  let at = -1;
  const C = run(40, (t) => base({ heel: heel(t) * DEG }), (C, t) => { if (at < 0 && C.state.couple.beat?.k === 'gust') at = t; });
  assert.ok(at > 29.5 && at < 34, `the look after the gust at ${at.toFixed(1)} s`); assert.equal(C.state.couple.said.filter((k) => k === 'gust').length, 1);
});

test('a course wandering about the running line never slides her along the seat', () => {
  let moves = 0, was = false;
  run(90, (t) => base({ awa: -(118 + 10 * Math.sin(t * 0.8)) * DEG, heel: 3 * DEG, boom: 1.1 }), (C) => { const m = !!C.state.mv; if (m && !was) moves++; was = m; });
  assert.ok(moves <= 1, `${moves} slides in 90 s`);
});

test('the call: his eyes to her at once, hers to him, and only then she gets up; no call and a luff with a little helm is no tack', () => {
  let him = -1, her = -1, up = -1, turn = -1;
  run(9, tackPose(5), (C, t) => { const s = C.state; if (him < 0 && s.helmMind.gaze.k === 'partner') him = t; if (her < 0 && s.mind.gaze.k === 'partner') her = t; if (up < 0 && s.mv) up = t; if (turn < 0 && s.helmMind.gaze.k === 'turn') turn = t; });
  assert.ok(him >= 5 && him < 5.1, `his eyes to her on the call (${him.toFixed(2)} s)`);
  assert.ok(her > him + 0.2 && her < 5.6, `hers to him after (${her.toFixed(2)} s)`);
  assert.ok(up >= 5 + COUPLE.call.go - 0.02 && up < 5.6, `she gets up after the call (${up.toFixed(2)} s)`);
  assert.ok(turn > him && turn < 6, `then he looks where he turns (${turn.toFixed(2)} s)`);
  // a luff: the apparent wind closing from 40° to 28° at 8°/s with a little helm, no call
  let moved = false;
  run(12, (t) => base({ awa: -(t < 6 ? 40 : Math.max(28, 40 - 8 * (t - 6))) * DEG, rudder: t > 5.8 && t < 8 ? 0.2 : 0 }), (C) => { if (C.state.mv) moved = true; });
  assert.ok(!moved, 'a luff is not a tack coming');
});

test('through a tack: he gives her room as she passes in front of him, his eyes on her; after she lands they look at each other', () => {
  let give = 0, minEach = Infinity, back = 0, watched = false, landed = -1, both = -1, hisZ0 = null;
  const C = run(22, tackPose(5), (C, t) => {
    const s = C.state, H = joints(C, 'helm'), K = joints(C, 'crew');
    if (hisZ0 == null) hisZ0 = C.targets('helm', 1).hip[2];
    if (s.mv?.cross) { give = Math.max(give, s.give); back = Math.max(back, C.targets('helm', 1).hip[2] - hisZ0); if (s.give > 0.5 && s.helmMind.gaze.k === 'partner') watched = true; for (const p of Object.values(H)) for (const q of Object.values(K)) minEach = Math.min(minEach, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); }
    if (landed < 0 && t > 8 && !s.mv && s.at.k === 'rail' && s.at.s === 1) landed = t;
    if (landed > 0 && both < 0 && s.helmMind.gaze.k === 'partner' && s.mind.gaze.k === 'partner') both = t;
  });
  assert.ok(give > 0.8, `he gave her room (${give.toFixed(2)})`); assert.ok(back > 0.04, `his hips ${(back * 100).toFixed(1)} cm back`); assert.ok(watched, 'his eyes on her as she passed');
  assert.ok(minEach > 0.25, `the two ${minEach.toFixed(3)} m apart at the nearest`);
  assert.ok(landed > 0, 'she landed on the new high side');
  assert.ok(both > landed && both < landed + 3, `they looked at each other ${(both - landed).toFixed(1)} s after she sat`);
  assert.ok(C.state.couple.said.includes('call') && C.state.couple.said.includes('tack'));
});

test('never twins: over 5 minutes of gusts and boats the two never turn to the same thing within 0.3 s; a shared look is sparse', () => {
  let hk = '', ck = '', ht = -9, ct = -9, twins = 0, looks = 0, was = false, lookS = 0;
  const gust = { dir: [-0.8, 0, -0.6], ratio: 1.2, inS: 6 }, boat = { dir: [0.7, 0, -0.7], dist: 90, cpa: 30, tcpa: 20 };
  const C = run(300, (t) => base({ rudder: 0.1 * Math.sin(t * 0.5), jibSheet: 0.5 + 0.02 * Math.sin(t * 0.9), gust: t % 37 > 20 && t % 37 < 29 ? gust : null, boat: t % 53 > 40 && t % 53 < 50 ? boat : null }), (C, t) => {
    const h = C.state.helmMind.gaze.k, c = C.state.mind.gaze.k;
    if (h !== hk) { hk = h; ht = t; if (h === ck && h !== 'partner' && t - ct < 0.3) twins++; }
    if (c !== ck) { ck = c; ct = t; if (c === hk && c !== 'partner' && t - ht < 0.3) twins++; }
    const on = h === 'partner' || c === 'partner'; if (on && !was) looks++; was = on; if (on) lookS += DT;
  });
  assert.equal(twins, 0, `${twins} times both heads went to the same thing together`);
  assert.ok(looks >= 3 && looks <= 18, `${looks} looks at each other in 5 minutes`); assert.ok(lookS < 30, `${lookS.toFixed(0)} s of 300 looking at each other`);
  assert.ok(C.state.mind.seen.points >= 1 && C.state.couple.said.includes('point'), 'her point is a shared beat');
  assert.ok(C.state.mind.seen.gusts >= 5 && C.state.helmMind.seen.gusts >= 5, 'both still see the gusts');
});

test('he lives while the player steers: several kinds of business in 2 minutes, his eyes not held on the jib, never both hands off', () => {
  const kinds = new Set(); let jib = 0, n = 0, offS = 0, bad = 0, hipMax = 0, elbow = 0;
  // (a seaway: the heave's slams past the brace's 2.2 m/s² every second, a roll of 5°/s: he is firm on the wheel throughout)
  const C = run(120, (t) => base({ rudder: 0.22 * Math.sin(t * 0.6) + 0.08 * Math.sin(t * 1.7), jibSheet: 0.5 + 0.05 * Math.sin(t * 1.1), heave: 0.05 * Math.sin(t * 9), heel: (8 + 2.5 * Math.sin(t * 2)) * DEG }), (C, t) => {
    const s = C.state, a = s.helmMind.idle.act; if (a) kinds.add(a); n++; if (s.helmMind.gaze.k === 'jib') jib++;
    if (s.hOff >= 0) { offS += DT; if (s.grips[1 - s.hOff].q >= 0) bad++; }
    if (a === 'hip') hipMax = Math.max(hipMax, Math.abs(C.targets('helm', 1).hip[0] - helmHipX((8 + 2.5 * Math.sin(t * 2)) * DEG)));
    if (a === 'rest' && s.helmMind.idle.u > 0.3 && s.helmMind.idle.u < 0.7) { const H = joints(C, 'helm'); elbow = Math.max(elbow, ...Object.entries(H).filter(([k]) => /lowerarm/i.test(k)).map(([, p]) => Math.abs(p[0]))); }
  });
  assert.ok(C.state.helmMind.brace > 0.5 || C.state.firm > 0.3, 'the sea had him firm');
  assert.ok(C.state.helmMind.acts.length >= 5, `${C.state.helmMind.acts.length} acts in 2 minutes`); assert.ok(kinds.size >= 4, `kinds: ${[...kinds]}`);
  assert.ok(jib / n < 0.55, `his eyes on the jib ${(100 * jib / n).toFixed(0)} % of the time`);
  assert.ok(offS > 4, `a hand off the wheel ${offS.toFixed(1)} s`); assert.equal(bad, 0, 'the steering hand never lets go while the other is off');
  if (kinds.has('hip')) assert.ok(hipMax > 0.06, `his weight over one leg (${hipMax.toFixed(3)} m)`);
  if (kinds.has('rest')) assert.ok(elbow > 0.36, `the elbow out, a hand on his hip (${elbow.toFixed(2)} m from the centreline)`);
});

test('a gybe: both heads go down as the boom comes over; his eyes on the boom after the call', () => {
  let hisP = 0, herP = 0, boomEye = false;
  const pose = (t) => { const k = Math.min(1, Math.max(0, (t - 8) / 0.8)), sw = Math.cos(Math.PI * k); return base({ heel: 3 * DEG * sw, boom: 1.2 * sw, awa: -2.6 * sw, aws: 5, call: t > 5 && t < 9.5 ? { kind: 'gybe' } : null }); };
  const C = run(12, pose, (C, t) => { const s = C.state; if (t > 7.9 && t < 9.2) { hisP = Math.min(hisP, C.targets('helm', 1).headPitch); herP = Math.min(herP, C.targets('crew', 1).headPitch); } if (t > 5.7 && t < 8.6 && s.helmMind.gaze.k === 'boom') boomEye = true; });
  assert.ok(C.state.side === 1, 'she changed sides with the boom');
  assert.ok(hisP < -0.2, `his head down (${hisP.toFixed(2)} rad)`); assert.ok(herP < -0.15, `hers too (${herP.toFixed(2)} rad)`); assert.ok(boomEye, 'he watched the boom');
  // a tack's slower boom is no duck
  let d = 0; run(12, tackPose(5), (C) => { d = Math.max(d, C.state.bduck); }); assert.ok(d < 0.05, `no duck for a tack's boom (${d.toFixed(2)})`);
});

test('the gennaker goes up by her hands: at the halyard before the hoist, hauling while it runs, back on her seat, then the look', () => {
  // the crew's rule: the hoist due in 3 s at t = 6, running 4 s from t = 9
  const hoist = (t) => (t < 6 ? { deploy: 0, want: false, inS: null } : t < 9 ? { deploy: 0, want: false, inS: 9 - t } : { deploy: Math.min(1, (t - 9) / 4), want: true, inS: null });
  let ready = -1, hauled = 0, travel = 0, last = null, back = -1, minHelm = Infinity, lowY = Infinity, face = 0;
  const C = run(26, (t) => base({ awa: -2.2, aws: 5, heel: 3 * DEG, boom: 1.1, hoist: hoist(t) }), (C, t) => {
    const s = C.state;
    if (ready < 0 && !s.mv && s.at.k === 'watch') ready = t;
    if (!s.mv && s.at.k === 'watch') {
      const T = C.targets('crew', 1), K = joints(C, 'crew'), H = joints(C, 'helm');
      if (s.work) { hauled += DT; if (last) travel += Math.hypot(T.hands[0][0] - last[0], T.hands[0][1] - last[1], T.hands[0][2] - last[2]); last = [...T.hands[0]]; }
      for (const p of Object.values(K)) { lowY = Math.min(lowY, p[1]); for (const q of Object.values(H)) minHelm = Math.min(minHelm, Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2])); }
      face = Math.max(face, Math.abs(T.across[0] - 1));   // facing the bow: her right is starboard
    }
    if (back < 0 && t > 13 && !s.mv && s.at.k === 'rail') back = t;
  });
  assert.ok(ready > 6 && ready < 9.6, `at the halyard as the hoist begins (${ready.toFixed(1)} s)`);
  assert.ok(hauled > 2.5, `hauling ${hauled.toFixed(1)} s of the hoist's 4`); assert.ok(travel > 2, `her hand travelled ${travel.toFixed(1)} m of halyard`);
  assert.ok(back > 13 && back < 18.5, `back on her seat ${(back - 13).toFixed(1)} s after it is up`); assert.equal(C.state.at.s, -1);
  assert.ok(minHelm > 0.4, `${minHelm.toFixed(2)} m from the helmsman at the nearest`); assert.ok(lowY > HALCYON.sole - 0.03, 'no joint under the sole'); assert.ok(face < 0.12, 'facing the bow');
  assert.ok(C.state.couple.said.includes('hoist'), 'the look after the hoist');
  assert.ok(Math.abs(WATCH.winch[2] - 1.22) < 1e-9 && WATCH.winch[2] < HALCYON.dodgerZ, 'the halyard winch on the cabin top, under the sprayhood');
  // stood down: the hoist due, then the player heads up again: she goes back to her seat without hauling
  let worked = 0;
  const D = run(22, (t) => base({ awa: -2.2, aws: 5, heel: 3 * DEG, boom: 1.1, hoist: t > 6 && t < 8.5 ? { deploy: 0, want: false, inS: 8.6 - t } : { deploy: 0, want: false, inS: null } }), (C) => { worked += C.state.work ? DT : 0; });
  assert.equal(D.state.at.k, 'rail'); assert.ok(worked < 0.05, 'nothing hauled');
});

test('coming up to a ball: on her feet forward, facing the bow, her arm out at the ball; her arm up when it is made; then her seat', () => {
  // the sails down under engine from t = 4; the ball 40 m off the starboard bow closing to 2 m by t = 24; made at 25
  const ball = (t) => { const d = Math.max(2, 40 - 1.9 * Math.max(0, t - 4)), a = 25 * DEG; return { dir: [Math.sin(a), -0.03, -Math.cos(a)], dist: d }; };
  let stood = -1, err = Infinity, up = 0, satT = -1, pointS = 0, hisMark = 0, hisHer = 0, seatedAft = 0;
  const C = run(40, (t) => base({ heel: 0, boom: 0.02, awa: -0.2, aws: 3, furl: t > 6 ? 1 : 0, dock: { docked: false, side: 0, motoring: t > 5 }, moor: t > 4 ? { on: t < 25, ...ball(t), made: t >= 25 } : null }), (C, t) => {
    const s = C.state;
    if (stood < 0 && !s.mv && s.at.k === 'watch') stood = t;
    if (!s.mv && s.at.k === 'centre' && t < 25) seatedAft += DT;
    if (!s.mv && s.at.k === 'watch') {
      const K = joints(C, 'crew'), T = C.targets('crew', 1), sh = [T.hip[0] + 0.17, T.hip[1] + 0.48, T.hip[2]], hand = T.hands[1];
      if (s.mpoint > 0.95 && t < 24.5) { pointS += DT; const d = [hand[0] - sh[0], hand[1] - sh[1], hand[2] - sh[2]], l = Math.hypot(...d), b = ball(t).dir; err = Math.min(err, Math.acos(Math.min(1, (d[0] * b[0] + d[1] * b[1] + d[2] * b[2]) / l)) / DEG); }
      if (t > 25 && t < 27) up = Math.max(up, Math.max(T.hands[0][1], T.hands[1][1]) - bone(K, /head/i)[1]);
      assert.ok(Math.abs(T.across[0]) > 0.85, 'facing forward');
    }
    if (t < 24 && s.helmMind.gaze.k === 'mark') hisMark += DT; if (t < 24 && t > 8 && s.helmMind.gaze.k === 'partner') hisHer += DT;
    if (satT < 0 && t > 25 && !s.mv && s.at.k === 'centre') satT = t;
  });
  assert.ok(stood > 4 && stood < 10, `on her feet forward ${(stood - 4).toFixed(1)} s after the call`); assert.ok(seatedAft < 0.1, 'never seated with her back to the ball');
  assert.ok(pointS > 5, `pointing ${pointS.toFixed(1)} s`); assert.ok(err < 20, `her arm within ${err.toFixed(0)}° of the ball`);
  assert.ok(up > 0.05, `her hand ${(up * 100).toFixed(0)} cm over her head when it is made`);
  assert.ok(hisMark > 6, `his eyes on the ball ${hisMark.toFixed(1)} s`); assert.ok(hisHer > 0.8, `and on her ${hisHer.toFixed(1)} s`);
  assert.ok(C.state.couple.said.includes('made'), 'the look when it is made'); assert.ok(satT > 27, `then her seat (${satT.toFixed(1)} s)`);
});

test('read from astern: a tack\'s flogging boom is no duck; the lookout\'s arms never spread level; his hand stays down after her arm goes up', () => {
  // a tack with the boom slamming across (4 rad/s): the wind is forward of the beam, so no one ducks
  let d = 0; run(12, (t) => base({ heel: 0, awa: -0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, (t - 6) / 0.4))), boom: 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, (t - 6) / 0.4))), call: t > 5 && t < 9 ? { kind: 'tack' } : null }), (C) => { d = Math.max(d, C.state.bduck); });
  assert.ok(d < 0.05, `no duck (${d.toFixed(2)})`);
  // the ball 80° off the starboard bow, she on the port side: the pointing arm stays inside 62° of the bow, the frame hand under her shoulder
  let seen = 0, worst = 0, high = -Infinity, acts = 0;
  const a = 80 * DEG, moor = (t) => (t > 4 ? { on: t < 30, dir: [Math.sin(a), -0.03, -Math.cos(a)], dist: 12, made: t >= 30 } : null);
  const C = run(44, (t) => base({ heel: 0, boom: 0.02, awa: -0.2, aws: 3, furl: t > 6 ? 1 : 0, dock: { docked: false, side: 0, motoring: t > 5 }, moor: moor(t) }), (C, t) => {
    const s = C.state;
    if (!s.mv && s.at.k === 'watch' && s.mpoint > 0.995 && t < 29) { const T = C.targets('crew', 1), sh = [T.hip[0] + 0.17, T.hip[1] + 0.48, T.hip[2] - 0.05]; seen++; worst = Math.max(worst, Math.atan2(Math.abs(T.hands[1][0] - sh[0]), -(T.hands[1][2] - sh[2])) / DEG); high = Math.max(high, T.hands[0][1] - sh[1]); }
    if (t > 30 && t < 35.5 && s.helmMind.idle.act) acts++;
  });
  assert.ok(seen > 60, 'she pointed'); assert.ok(worst < 62, `the point ${worst.toFixed(0)}° off the bow at most`); assert.ok(high < -0.03, `the frame hand ${(-high * 100).toFixed(0)} cm under her shoulder`);
  assert.equal(acts, 0, 'no business of his in the 5 s after the ball is made'); assert.ok(C.state.couple.said.includes('made'));
});

test('the rules name the new jobs; the couple\'s beats and both poses are the same from the same inputs', () => {
  assert.ok(CREW_RULES.some((r) => r.reason === 'hoist') && CREW_RULES.some((r) => r.reason === 'moor'));
  assert.ok(crewMayCross('hoist', { furled: false }) && !crewMayCross('hoist', { furled: true }) && crewMayCross('moor', { docked: false }) && !crewMayCross('moor', { docked: true }));
  const one = () => { const out = []; const C = run(60, (t) => (t < 30 ? base({ rudder: 0.2 * Math.sin(t) }) : tackPose(35)(t)), (C, t) => { if (Math.round(t * 60) % 60 === 0) out.push([...C.targets('helm', 1).hands[0], C.targets('helm', 1).headYaw, ...C.targets('crew', 1).hip, C.targets('crew', 1).headYaw]); }); return JSON.stringify([out, C.state.couple.said, C.state.helmMind.acts, C.state.mind.acts]); };
  assert.equal(one(), one());
  // the director alone: a call, then a landing, gives the call's beat and one look after; a lag for one of the two on a shared cue
  const D = createCouple(); const c = { calm: true, herSeated: true, cue: false, call: null, landed: false, rode: false, hoisted: false, pointed: false, moor: false, made: false };
  for (let i = 0; i < 600; i++) { c.call = i > 60 && i < 300 ? 'tack' : null; c.landed = i === 360; D.step(DT, c); }
  assert.deepEqual(D.state.said.filter((k) => k !== 'quiet'), ['call', 'tack']);
  assert.ok((D.state.lagHim > 0) !== (D.state.lagHer > 0), 'one of the two sees a thing first'); assert.ok(Math.max(D.state.lagHim, D.state.lagHer) >= COUPLE.lag[0]);
  // a mind told the other saw it first looks that much later
  const A = createCrewMind(), B = createCrewMind(undefined, 5), g = { dir: [1, 0, 0], ratio: 1.2, inS: 6 }; let ta = -1, tb = -1;
  for (let i = 0; i < 240; i++) { const cu = { free: true, gust: i > 60 ? g : null, lag: 0 }; A.step(DT, cu); B.step(DT, { ...cu, lag: 0.6 }); if (ta < 0 && A.state.gaze.k === 'gust') ta = i * DT; if (tb < 0 && B.state.gaze.k === 'gust') tb = i * DT; }
  assert.ok(ta > 0 && tb - ta > 0.55 && tb - ta < 0.7, `the follower ${(tb - ta).toFixed(2)} s after`);
});

test('the lookout tells the crew the job in hand: whose hand the jib sheet is in, the gennaker\'s hoist and how soon, the ball', () => {
  const B = { t: 0, state: { x: 0, z: 0, heading: 0, u: 2, trueWind: { speed: 0, angle: 0 }, gk: { deploy: 0.25 } }, owned: { jib: false, head: true }, gennakerUp: true, gennakerCrew: { mode: 'auto', abaft: 0, holdDown: false },
    sea: { moorAssist: { running: true, ball: { x: 30, z: -40 } } } };
  const o = senseCrew({ B, tackle: { mode: 'free', lines: [] } });
  assert.equal(o.jibHand, true); assert.deepEqual(o.hoist, { deploy: 0.25, want: true, inS: null }); assert.deepEqual(o.moor, { on: true, x: 30, z: -40, made: false });
  B.gennakerUp = false; B.state.gk = null; B.gennakerCrew.abaft = 5; B.owned.head = false; B.sea.moorAssist.running = false;
  const p = senseCrew({ B, tackle: { mode: 'moored', lines: [] } });
  assert.equal(p.jibHand, false); assert.equal(p.hoist.inS, 3, 'the hoist due in 3 s by the crew\'s own clock'); assert.equal(p.moor.made, true); assert.equal(p.moor.on, false);
  assert.equal(senseCrew({ B: { state: { x: 0, z: 0, heading: 0, trueWind: { speed: 0, angle: 0 } } } }).hoist, null);
  assert.equal(CREW.hoist.readyS > 2, true);
});
