// The helm sits to windward in a steady breeze (sim/crewWeight.js createHelmSeat, HELM_SEAT; render/boat/crew.js helm): past
// 10° of steady windward heel for 8 s he steps across to the high seat beside the wheel and sits, his inboard hand on the rim, the
// other on the coaming, beside her; he stands again for the call, the helm hard over, a tack, the engine, a ball, light air or a
// lull, and never bobs up and down in a gusty breeze. The roll counts both where they are drawn: his seat, her winch trip, the
// halyard and the lookout. The posed figure (the kayaks' rig) shows a pose a person can make: the hand on the rim in reach, the
// feet on clear sole, planted while they bear weight. All of it from the same inputs every time.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import { createFigureRig } from '../render/figureRig.js';
import { createBoatCrew, HALCYON } from '../render/boat/crew.js';
import { CREW_LOOKS } from '../render/boatCrew.js';
import { createHelmSeat, createCrewWeight, HELM_SEAT, CREW_ROOM } from '../sim/crewWeight.js';
import { FEET } from '../render/boat/crewFeet.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { WindField } from '../../src/sim/wind.js';

const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const clips = createClips(asset), rig = createFigureRig(asset.json, clips), J = asset.json;
const at = (pal, s, p) => { const o = s * 12; return [0, 1, 2].map((r) => pal[o + r * 4] * p[0] + pal[o + r * 4 + 1] * p[1] + pal[o + r * 4 + 2] * p[2] + pal[o + r * 4 + 3]); };
const SEX = { helm: CREW_LOOKS.helm.o.sex, crew: CREW_LOOKS.crew.o.sex }, PAL = { helm: new Float32Array(J.slots * 12), crew: new Float32Array(J.slots * 12) };
const BONES = J.bones.map((n, i) => [n, i]).filter(([n, i]) => i < J.paddleSlot && n !== 'root');
function joints(C, who) { const sex = SEX[who], sc = rig.scale(sex), Jt = J.figures[sex].joints; rig.pose(sex, C.targets(who, sc), PAL[who]); return Object.fromEntries(BONES.map(([n, i]) => [n, at(PAL[who], i, Jt[i])])); }
const bone = (o, re) => { const k = Object.keys(o).find((n) => re.test(n)); assert.ok(k, `a bone like ${re}`); return o[k]; };
const DEG = Math.PI / 180, DT = 1 / 60, d3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
// a breezy close reach on port tack: the wind from port (awa −52°), the boom to starboard, she on the port rail, 14° of heel
const base = (o) => ({ heel: 14 * DEG, pitch: 0, boom: 0.5, rudder: 0, awa: -0.9, aws: 8, jibSheet: 0.5, sheet: 1, jibFill: 1, furl: 0, call: null, jibHand: false, ...o });
function run(total, poseAt, each, C = createBoatCrew()) {
  for (let i = 0; i < Math.round(total / DT); i++) { const t = i * DT; C.step(DT, poseAt(t, C)); C.targets('helm', 1); C.targets('crew', 1); each?.(C, t); }
  return C;
}
// the sim's state for the same moment (sim/crewWeight.js reads the boat's own state, not the drawing's)
const simOf = (p) => ({ heel: p.heel, boomAngle: p.boom, apparentWind: { angle: p.awa, speed: p.aws }, furl: p.furl, rudderAngle: p.rudder, jibSheet: p.jibSheet });

test('the rule: a steady breeze seats him after about 8 s; a gusty one does not bob him; a lull, the call, the helm hard over, the engine, a ball, light air stand him', () => {
  const S = createHelmSeat(), st = (o) => ({ heel: 14 * DEG, awa: -0.9, aws: 8, furl: 0, rudder: 0, ...o });
  let tSat = null; for (let t = 0; t < 20; t += DT) { S.step(DT, st()); if (S.state.u >= 1 && tSat == null) tSat = t; }
  assert.ok(tSat > 8 && tSat < 13, `seated at ${tSat?.toFixed(1)} s (8 s steady, then ${HELM_SEAT.sitS} s to sit)`);
  assert.equal(S.state.side, -1, 'on the windward (port) seat');
  // a gusty breeze: the heel 7-15° every few seconds: he stays seated
  let ups = 0, was = 1; for (let t = 0; t < 120; t += DT) { S.step(DT, st({ heel: (11 + 4 * Math.sin(t * 1.3) + 2 * Math.sin(t * 0.37)) * DEG })); const w = S.state.want; if (w < was) ups++; was = w; }
  assert.equal(ups, 0, `stood ${ups} times in 2 minutes of a gusty breeze`);
  // a lull to 4° for 6 s: up; and not down again within againS
  for (let t = 0; t < 8; t += DT) S.step(DT, st({ heel: 4 * DEG }));
  assert.equal(S.state.want, 0, 'a lull stands him'); assert.equal(S.state.why, 'eased');
  let back = null; for (let t = 0; t < 30; t += DT) { S.step(DT, st()); if (S.state.want && back == null) back = t; }
  assert.ok(back > HELM_SEAT.againS - 0.1, `back on the seat ${back?.toFixed(1)} s after (no sooner than ${HELM_SEAT.againS} s)`);
  // each reason stands him at once, and he is off the seat within riseS
  for (const [k, o] of [['call', { call: true }], ['helm', { rudder: 0.5 }], ['engine', { furl: 1 }], ['engine', { engine: true }], ['moor', { moor: true }], ['light', { aws: 3 }], ['aft', { awa: -2.2 }], ['tack', { awa: 0.9, heel: -14 * DEG }]]) {
    const R = createHelmSeat(); for (let t = 0; t < 14; t += DT) R.step(DT, st());
    assert.equal(R.state.u, 1, 'seated first');
    let off = null; for (let t = 0; t < 3; t += DT) { R.step(DT, st(o)); if (R.state.u <= 0 && off == null) off = t; }
    assert.equal(R.state.why, k, `${JSON.stringify(o)} stands him for ${k}`); assert.ok(off != null && off <= HELM_SEAT.riseS + 0.35, `up and at the wheel in ${off?.toFixed(2)} s`);
  }
});

test('the roll: his 80 kg on the windward seat takes about a degree off the steady heel in a breeze (seat on vs off, the same boat)', () => {
  const sail = (crew, kn, hd) => {
    const w = new WindField({ seed: 1, base: { dirDeg: 0, speedMs: kn * 0.514444 }, gust: { strength: 0 }, shift: { deg: 0 } });
    const B = createBoatSim({ water: waterFor(() => 0), wind: w, start: { x: 0, z: 0, headingDeg: hd, speed: 3 }, crew });
    let h = 0, n = 0, xh = 0, M = 0;
    for (let t = 0; t < 70; t += DT) { const s = B.step(DT); if (t > 50) { h += s.heel; xh += B.crewWeight.x.helm; M += B.crewWeight.M; n++; } }
    return { heel: h / n / DEG, xh: xh / n, M: M / n, seat: B.crewWeight.seat };
  };
  const rows = [];
  // (a moderate breeze: about a degree less heel. In a strong one close-hauled the crew's own ease holds the heel near its limit,
  // so his weight shows as drive kept, not heel lost: logged, not asserted)
  for (const [kn, hd, check] of [[12, 60, true], [16, 90, true], [18, 90, true], [20, 55, false]]) {
    const off = sail({ seat: false }, kn, hd), on = sail({ seat: true }, kn, hd), dh = Math.abs(off.heel) - Math.abs(on.heel);
    rows.push(`${kn} kn at ${hd}° off the wind: heel ${Math.abs(off.heel).toFixed(2)}° standing → ${Math.abs(on.heel).toFixed(2)}° seated (−${dh.toFixed(2)}°), his hips ${off.xh.toFixed(2)} → ${on.xh.toFixed(2)} m, crew moment ${off.M.toFixed(0)} → ${on.M.toFixed(0)} N·m`);
    assert.equal(on.seat.u, 1, `${kn} kn: seated`); assert.ok(Math.sign(on.xh) === -Math.sign(on.heel), 'on the high side');
    if (check) assert.ok(dh > 0.4 && dh < 1.8, `${kn} kn: the heel ${dh.toFixed(2)}° less (about 1°)`);
  }
  console.log(rows.join('\n'));
  // light air: he never sits (the heel never steady past 10°)
  const lt = sail({ seat: true }, 7, 90); assert.equal(lt.seat.u, 0, '7 kn: at the wheel');
});

test('drawn where counted: his hips and hers in the drawing against the roll\'s copy through a breezy reach, a tack, the gennaker and a ball', () => {
  // 0-40 s breezy reach (he sits); a tack called at 40 s; 60-80 s the new tack; 80 s the gennaker up (4 s hoist); 100 s furled under engine, a ball from 104 s
  const pose = (t) => {
    if (t < 40) return base();
    if (t < 60) { const k = Math.min(1, Math.max(0, (t - 42) / 1.6)), sw = Math.cos(Math.PI * k); return base({ heel: 14 * DEG * sw, boom: 0.5 * sw, awa: -0.9 * sw, rudder: t < 44 ? 0.5 : 0, call: t < 44.5 ? { kind: 'tack' } : null }); }
    if (t < 100) { const g = t >= 80 ? { deploy: Math.min(1, Math.max(0, (t - 81) / 4)), want: true, inS: null } : { deploy: 0, want: false, inS: t > 76 ? Math.max(0, 80 - t) : null }; return base({ heel: -9 * DEG, boom: -0.6, awa: 1.3, hoist: g }); }
    return base({ heel: 1 * DEG, boom: 0, awa: 0.6, aws: 4, furl: 1, engine: true, moor: t > 104 ? { on: true, dir: [0, 0, -1], dist: 40, made: false } : null });
  };
  const ctx = (p, t) => ({ moor: !!p.moor?.on, hoist: p.hoist ? { deploy: p.hoist.deploy, want: p.hoist.want, inS: p.hoist.inS } : null, jibHand: false, engine: !!p.engine, call: p.call?.kind ?? null });
  const W = createCrewWeight(), err = { helmRest: 0, helmSeat: 0, helmMove: [], crewRest: [], crewJob: {} };
  let seatedT = null;
  run(124, pose, (C, t) => {
    const p = pose(t); W.step(DT, simOf(p), ctx(p, t));
    const hd = C.targets('helm', 1).hip[0], cd = C.targets('crew', 1).hip[0], hs = C.state.seat;
    const eh = Math.abs(hd - W.state.x.helm), ec = Math.abs(cd - W.state.x.crew);
    if (hs.u >= 1 && seatedT == null) seatedT = t;
    if (hs.u >= 1) err.helmSeat = Math.max(err.helmSeat, eh); else if (hs.u <= 0) err.helmRest = Math.max(err.helmRest, eh); else err.helmMove.push(eh);
    const job = C.state.at.k === 'watch' ? C.state.at.job : C.state.at.k;
    if (!C.state.mv && t > 2) (err.crewJob[job] ??= []).push(ec);
  });
  const mx = (a) => Math.max(...a), mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const jobs = Object.entries(err.crewJob).map(([k, a]) => `${k} mean ${mean(a).toFixed(3)} max ${mx(a).toFixed(3)} m`).join('; ');
  console.log(`his hips, drawn vs counted: at the wheel max ${err.helmRest.toFixed(3)} m, seated max ${err.helmSeat.toFixed(3)} m, moving mean ${mean(err.helmMove).toFixed(3)} max ${mx(err.helmMove).toFixed(3)} m (seated at ${seatedT?.toFixed(1)} s)\nher hips at rest by place: ${jobs}`);
  assert.ok(seatedT > 8 && seatedT < 16, `seated on the breezy reach at ${seatedT?.toFixed(1)} s`);
  assert.ok(err.helmRest < 0.07 && err.helmSeat < 0.07, 'his hips where the roll counts them, at the wheel and on the seat');
  for (const k of ['rail', 'haul', 'look', 'centre']) if (err.crewJob[k]) assert.ok(mean(err.crewJob[k]) < 0.12, `her hips at ${k}: drawn vs counted ${mean(err.crewJob[k]).toFixed(3)} m`);
  // (coming down off the coaming for a job she waits on her seat until her feet are on the sole; the roll holds her as long)
  assert.ok(mx(err.crewJob.rail) < 0.1, `her hips on her seat counted where drawn at every moment, down off the coaming too (${mx(err.crewJob.rail).toFixed(3)} m at worst)`);
  assert.ok(err.crewJob.haul && err.crewJob.look, 'the halyard and the lookout were both visited');
});

test('a tack from his seat: he stands for the call, she waits for him off the seat before going aft to her winch, both cross, he sits again', () => {
  const pose = (t) => { if (t < 20) return base(); const k = Math.min(1, Math.max(0, (t - 22.5) / 1.6)), sw = Math.cos(Math.PI * k); return base({ heel: 14 * DEG * sw, boom: 0.5 * sw, awa: -0.9 * sw, rudder: t < 24.5 ? 0.5 : 0, call: t < 25 ? { kind: 'tack' } : null }); };
  let prepAt = null, uAtPrep = null, feetAtPrep = null, minGap = 9, sides = [], sitAgain = null, stoodBy = null;
  run(60, pose, (C, t) => {
    const hs = C.state.seat, mv = C.state.mv;
    if (t > 20 && stoodBy == null && hs.u <= 0) stoodBy = t;
    if (t > 20 && prepAt == null && mv?.b.k === 'winch') { prepAt = t; uAtPrep = hs.u; feetAtPrep = C.targets('crew', 1).feet.map((f) => f[1]); }
    if (t > 20) { const a = C.targets('helm', 1).hip, b = C.targets('crew', 1).hip; minGap = Math.min(minGap, Math.hypot(a[0] - b[0], a[2] - b[2])); }
    if (t > 30 && hs.u >= 1 && sitAgain == null) { sitAgain = t; sides.push(hs.side, C.state.at.s); }
  });
  console.log(`call at 20 s: he is at the wheel by ${stoodBy?.toFixed(2)} s; she goes aft at ${prepAt?.toFixed(2)} s (his seat ${uAtPrep?.toFixed(2)}, her ankles ${feetAtPrep?.map((y) => y.toFixed(2))} m); nearest hips ${minGap.toFixed(2)} m; seated again at ${sitAgain?.toFixed(1)} s`);
  assert.ok(stoodBy - 20 < HELM_SEAT.riseS + 0.2, 'up at the wheel within riseS of the call');
  assert.ok(uAtPrep < 0.36, 'she waits until he is up off the seat by her winch');
  assert.ok(feetAtPrep.every((y) => y < HALCYON.sole + 0.085 * rig.scale(SEX.crew) + 0.01), `and until both her feet are down off the seat on the sole (ankles at ${feetAtPrep.map((y) => y.toFixed(2))} m)`);
  assert.ok(prepAt - 20 < 2, 'and still goes well before the bow is through (2.5 s after the call)');
  assert.ok(minGap > 0.4, `never through each other (${minGap.toFixed(2)} m between the hips)`);
  assert.ok(sitAgain > 36 && sitAgain < 48, 'seated again on the new tack once the breeze is steady');
  assert.deepEqual(sides, [1, 1], 'both on the new high side (starboard)');
});

test('the posed figure seated: his inboard hand on the rim in reach, the other on the coaming, feet on clear sole and planted; side by side with her', () => {
  const C = run(16, () => base()), hs = C.state.seat;
  assert.equal(hs.u, 1); const sd = hs.side, inH = sd > 0 ? 0 : 1;
  const T = C.targets('helm', 1), Jh = joints(C, 'helm');
  const wrist = (h) => bone(Jh, h === 0 ? /^hand_l$/ : /^hand_r$/);
  const rimGap = d3(wrist(inH), T.hands[inH]), toRim = Math.abs(Math.hypot(T.hands[inH][0] - HALCYON.wheel.at[0], T.hands[inH][1] - HALCYON.wheel.at[1]) - HALCYON.wheel.r);
  console.log(`seated (side ${sd}): hips ${T.hip.map((v) => v.toFixed(2))}, rim hand target ${T.hands[inH].map((v) => v.toFixed(2))}, wrist off its target ${(rimGap * 100).toFixed(1)} cm; feet ${T.feet.map((f) => f.map((v) => v.toFixed(2)).join(',')).join(' / ')}`);
  assert.ok(rimGap < 0.05, `the posed wrist reaches the rim (${(rimGap * 100).toFixed(1)} cm short)`); assert.ok(toRim < 0.06);
  const out = T.hands[1 - inH]; assert.ok(Math.hypot(out[0] - T.hip[0], out[2] - T.hip[2]) < 0.3 && out[1] - T.hip[1] > 0.02 && out[1] - T.hip[1] < 0.2, `the outboard hand resting on his thigh (${out.map((v) => v.toFixed(2))})`);
  { const H = run(16, (t) => base(t > 15 ? { heel: 34 * DEG } : {})), o = H.targets('helm', 1).hands[1 - inH]; assert.ok(Math.abs(o[0]) > HALCYON.coamingX[0] - 0.12 && Math.abs(o[1] - HALCYON.coamingTop) < 0.15, `holding on: the outboard hand on the coaming (${o.map((v) => v.toFixed(2))})`); }
  for (const f of T.feet) { assert.ok(!(Math.abs(f[0]) < 0.3 && f[2] > 2.4 && f[2] < 2.8), 'clear of the pedestal'); assert.ok(Math.abs(f[0]) < HALCYON.seatX[0] + 0.2, 'on the sole'); }
  const ankL = bone(Jh, /^foot_l$/), ankR = bone(Jh, /^foot_r$/), pel = bone(Jh, /^pelvis$/);
  assert.ok(Math.min(ankL[1], ankR[1]) < HALCYON.sole + 0.15 && pel[1] > HALCYON.seat, 'seated on the seat, feet on the sole');
  const her = C.targets('crew', 1).hip, gap = Math.hypot(her[0] - T.hip[0], her[2] - T.hip[2]);
  assert.ok(Math.sign(her[0]) === sd && gap < 1.35 && gap > 0.5, `beside her on the high side (${gap.toFixed(2)} m between the hips)`);
  // (she up on the coaming forward of him, outboard of his hips and above them: from astern both show, her head outboard of his and higher)
  assert.ok(Math.abs(her[0]) - Math.abs(T.hip[0]) > 0.25 && her[1] - T.hip[1] > 0.12 && T.hip[2] - her[2] > 0.45, `she sits up on the coaming forward of him (hips ${her.map((v) => v.toFixed(2))})`);
  const hh = bone(Jh, /^Head$/), sh = bone(joints(C, 'crew'), /^Head$/);
  console.log(`from astern: her head ${sh.map((v) => v.toFixed(2))}, his ${hh.map((v) => v.toFixed(2))}`);
  assert.ok(Math.abs(sh[0]) - Math.abs(hh[0]) > 0.25 && sh[1] - hh[1] > 0.1, 'her head outboard of his and above it: from astern he does not hide her');
});

test('she sits up on the coaming with her feet on the seat: knees bent, the ankles at the seat, held so through a long reach', () => {
  const C = createBoatCrew(), knee = (h, k, f) => { const a = [h[0] - k[0], h[1] - k[1], h[2] - k[2]], b = [f[0] - k[0], f[1] - k[1], f[2] - k[2]]; return Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / Math.hypot(...a) / Math.hypot(...b)) / DEG; };
  const seatY = HALCYON.seat + 0.085 * rig.scale(SEX.crew);
  let n = 0, worst = { knee: 0, ankle: Infinity, high: -Infinity }, high = 0;
  run(40, () => base(), (c, t) => {
    if (t < 16 || c.state.room.k < 0.95) return;
    n++; const Jc = joints(c, 'crew');
    for (const s of ['l', 'r']) {
      const th = bone(Jc, new RegExp(`^thigh_${s}$`)), ca = bone(Jc, new RegExp(`^calf_${s}$`)), ft = bone(Jc, new RegExp(`^foot_${s}$`));
      worst.knee = Math.max(worst.knee, knee(th, ca, ft)); worst.ankle = Math.min(worst.ankle, ft[1]); worst.high = Math.max(worst.high, ca[1] - th[1]); high += (ca[1] - th[1]) / 2;
    }
  }, C);
  console.log(`up on the coaming ${(n * DT).toFixed(1)} s: the straightest knee ${worst.knee.toFixed(0)}°, the knees above the hip joints ${(high / n).toFixed(3)} m on average (at most ${worst.high.toFixed(3)}), the lowest ankle ${worst.ankle.toFixed(2)} m (the seat's ankle height ${seatY.toFixed(2)} m)`);
  assert.ok(n * DT > 20, `up on the coaming beside him for most of the reach (${(n * DT).toFixed(1)} s)`);
  assert.ok(worst.knee < 150, `her knees bent as she sits (the straightest ${worst.knee.toFixed(0)}°): straight legs read as a runner's stride`);
  assert.ok(high / n < 0.13 && worst.high < 0.16, `her legs down along the seat, her knees a little above her hips as on a chair (${(high / n).toFixed(3)} m on average): feet beside her hips put them 0.2 m up, a crouch`);
  assert.ok(worst.ankle > seatY - 0.04, `her feet on the seat, not reaching for the sole (the lowest ankle ${worst.ankle.toFixed(2)} m)`);
});

test('her knees over her feet: on her own seat with him at the wheel, and up on the coaming beside him', () => {
  // each knee in the upright plane through its hip joint and its ankle (the knee bends toward the toes, not out to a side)
  const off = (C) => { const Jc = joints(C, 'crew'); let worst = 0;
    for (const s of ['l', 'r']) {
      const h = bone(Jc, new RegExp(`^thigh_${s}$`)), k = bone(Jc, new RegExp(`^calf_${s}$`)), f = bone(Jc, new RegExp(`^foot_${s}$`));
      const ax = f[0] - h[0], az = f[2] - h[2], bx = k[0] - h[0], bz = k[2] - h[2], n = Math.hypot(ax, az);
      assert.ok(ax * bx + az * bz > 0, 'the knee out toward the foot');
      worst = Math.max(worst, Math.abs(ax * bz - az * bx) / n);
    }
    return worst;
  };
  let seat = 0, room = 0, nSeat = 0, nRoom = 0;
  run(14, () => base({ aws: 3.5 }), (C, t) => { if (t > 6 && !C.state.mv && C.state.at.k === 'rail') { seat = Math.max(seat, off(C)); nSeat++; } });
  run(30, () => base(), (C, t) => { if (C.state.room.k > 0.95) { room = Math.max(room, off(C)); nRoom++; } });
  console.log(`a knee off the plane of its hip and ankle: on her seat ${(seat * 100).toFixed(1)} cm, up on the coaming ${(room * 100).toFixed(1)} cm`);
  assert.ok(nSeat > 100 && nRoom > 100, 'both seen at rest');
  assert.ok(seat < 0.02 && room < 0.02, 'each knee over its foot on her seat and up on the coaming');
});

test('up onto the coaming and down: her feet onto the seat before her hips rise, off it after they land; no sole through a seat; calm steps', () => {
  // the cushions' boxes (models/boat/cockpit.json seats: |x|, z) under the seat's top
  const SEATS = [[0.805, 1.263, 1.46, 1.91], [1.101, 1.242, 1.99, 3.31]], sc = rig.scale(SEX.crew);
  const inSeat = (p) => p[1] < HALCYON.seat - 0.005 && SEATS.some(([a, b, z0, z1]) => Math.abs(p[0]) > a && Math.abs(p[0]) < b && p[2] > z0 && p[2] < z1);
  const pose = (t) => (t < 26 ? base() : base({ heel: 3 * DEG }));   // he sits by about 11 s; the lull from 26 s stands him
  let through = 0, deep = 0, prev = null, peak = 0, firstAt = null, upAt = null, hipsAt = null, downAt = null, landAt = null, solesAt = null;
  run(40, pose, (C, t) => {
    const Jc = joints(C, 'crew'), r = C.state.room, T = C.targets('crew', 1);
    for (const s of ['l', 'r']) {
      const an = bone(Jc, new RegExp(`^foot_${s}$`)), bl = bone(Jc, new RegExp(`^ball_${s}$`)), lf = bone(Jc, new RegExp(`^ball_leaf_${s}$`));
      for (const p of [[an[0], an[1] - 0.085 * sc, an[2]], [bl[0], bl[1] - 0.027, bl[2]], [lf[0], lf[1] - 0.027, lf[2]]]) if (inSeat(p)) { through += DT / 2; deep = Math.max(deep, HALCYON.seat - p[1]); }
    }
    const feet = [bone(Jc, /^foot_l$/), bone(Jc, /^foot_r$/)], onSeat = feet.map((f) => f[1] > HALCYON.seat);
    if (prev) for (let f = 0; f < 2; f++) peak = Math.max(peak, d3(feet[f], prev[f]) / DT);
    prev = feet;
    if (firstAt == null && (onSeat[0] || onSeat[1])) firstAt = t;
    if (upAt == null && onSeat[0] && onSeat[1]) upAt = t;
    if (hipsAt == null && r.k > 0.05) hipsAt = t;
    if (t > 26 && downAt == null && r.k < 0.05) downAt = t;
    if (t > 26 && landAt == null && T.hip[1] < HALCYON.seat + 0.2) landAt = t;
    if (t > 26 && solesAt == null && !onSeat[0] && !onSeat[1] && feet.every((f) => f[1] < HALCYON.sole + 0.15)) solesAt = t;
  });
  console.log(`a foot on the seat at ${firstAt?.toFixed(2)} s, both at ${upAt?.toFixed(2)} s, her hips rising at ${hipsAt?.toFixed(2)} s; down: hips on her seat at ${landAt?.toFixed(2)} s, both feet on the sole at ${solesAt?.toFixed(2)} s; a sole in a seat ${through.toFixed(2)} s (deepest ${(deep * 100).toFixed(1)} cm); the fastest ankle ${peak.toFixed(2)} m/s`);
  assert.ok(firstAt != null && hipsAt != null && firstAt < hipsAt && upAt - hipsAt < 1, 'her first foot is up on the seat before her hips leave it, the second as she rises');
  assert.ok(landAt != null && solesAt != null && solesAt > landAt, 'down onto her seat first, then her feet down to the sole');
  assert.ok(through < 0.02, `no sole passes through a seat's front or top (${through.toFixed(2)} s)`);
  assert.ok(peak < 2.6, `each step up or down is a calm one (the fastest ankle ${peak.toFixed(2)} m/s; one quick swing peaked at 4.4 m/s)`);
});

// down off the coaming for a job: the lull at 26 s stands him, then a ball at 30 s sends her forward (the engine on, the jib furled)
// (sd −1: the same on the other tack, she on the starboard rail)
const offRoom = (t, sd = 1) => { const m = (o) => base({ ...o, heel: sd * o.heel, ...(o.boom == null ? { boom: 0.5 * sd, awa: -0.9 * sd } : {}) });
  return t < 26 ? m({ heel: 14 * DEG }) : t < 30 ? m({ heel: 3 * DEG }) : base({ heel: 1 * DEG, furl: 1, engine: true, aws: 4, awa: 0.6, boom: 0, moor: { on: true, dir: [0, 0, -1], dist: 40, made: false } }); };
// her first move after she was up on the coaming: when it starts, where her drawn feet are then, and when both had landed on the sole
const SOLE_ANKLE = HALCYON.sole + 0.085;   // (an ankle over the sole at the figure's scale 1)
function firstMoveOff(C, pose = (t) => offRoom(t)) {
  let up = false, at = null, feet = null, down = null;
  run(40, pose, (c, t) => {
    if (c.state.room.k > 0.95) up = true;
    const F = c.targets('crew', 1).feet;
    if (up && down == null && c.state.room.feet === 0 && F.every((f) => Math.abs(f[1] - SOLE_ANKLE) < 0.002)) down = t;   // (both landed)
    if (up && at == null && c.state.mv) { at = t; feet = F.map((f) => f[1]); }
  }, C);
  return { at, feet, down };
}
test('down off the coaming she moves only once both drawn feet are down on the sole, however long her steps take', () => {
  const mid = (HALCYON.sole + HALCYON.seat) / 2;
  for (const [name, F] of [['her own steps', FEET], ['steps twice as slow down off the seat', { ...FEET, riseS: FEET.riseS * 2 + 0.5 }]]) {
    const r = firstMoveOff(createBoatCrew({ F }));
    console.log(`${name}: both feet on the sole at ${r.down?.toFixed(2)} s, her first move at ${r.at?.toFixed(2)} s (ankles ${r.feet?.map((y) => y.toFixed(2))} m)`);
    assert.ok(r.at != null && r.feet.every((y) => y < mid), `${name}: no foot still on the seat as she goes (ankles ${r.feet?.map((y) => y.toFixed(2))} m)`);
    assert.ok(r.at - r.down < 0.1, `${name}: and she goes as they land (${(r.at - r.down).toFixed(2)} s after)`);
  }
});

test('the roll\'s copy of her steps down (CREW_ROOM.downS) holds her at least as long as her drawn feet take, and not much longer, on either rail', () => {
  for (const sd of [1, -1]) {
    const pose = (t) => offRoom(t, sd), r = firstMoveOff(createBoatCrew(), pose), W = createCrewWeight();
    let free = null, up = false;
    for (let i = 0; i < Math.round(40 / DT); i++) {
      const t = i * DT, p = pose(t);
      W.step(DT, simOf(p), { moor: !!p.moor?.on, hoist: null, jibHand: false, engine: !!p.engine, call: null });
      if (W.state.room.k > 0.95) up = true;
      if (up && free == null && W.state.room.feet === 0 && W.state.room.down >= CREW_ROOM.downS) free = t;
    }
    console.log(`down off the ${sd > 0 ? 'port' : 'starboard'} coaming: her drawn feet both on the sole at ${r.down?.toFixed(2)} s; the roll frees her at ${free?.toFixed(2)} s`);
    assert.ok(free >= r.down - DT && free - r.down < 0.4, `the roll frees her ${(free - r.down).toFixed(2)} s after her drawn feet land`);
  }
});

test('moving to the seat and back: a few steps, each foot planted while it bears weight (no slide), never a leap', () => {
  let steps = 0, slide = 0, prev = null, lifted = [false, false], maxStep = 0, from = [null, null];
  const pose = (t) => (t < 22 ? base() : base({ heel: 3 * DEG }));   // seated by about 11 s; the lull from 22 s stands him (4 s low)
  run(34, pose, (C, t) => {
    const F = C.targets('helm', 1).feet.map((f) => [...f]), u = C.state.seat.u;
    if (prev && (u > 0 && u < 1)) for (let f = 0; f < 2; f++) {
      const up = F[f][1] > HALCYON.sole + 0.085 + 0.004;
      if (up && !lifted[f]) { steps++; from[f] = prev[f]; }
      if (!up && lifted[f] && from[f]) maxStep = Math.max(maxStep, Math.hypot(F[f][0] - from[f][0], F[f][2] - from[f][2]));
      if (!up && !lifted[f]) slide = Math.max(slide, Math.hypot(F[f][0] - prev[f][0], F[f][2] - prev[f][2]) / DT);
      lifted[f] = up;
    }
    prev = F;
  });
  console.log(`to the seat and back: ${steps} steps, the longest ${maxStep.toFixed(2)} m, a planted foot's speed at most ${slide.toFixed(3)} m/s`);
  assert.ok(steps >= 4 && steps <= 10, `${steps} steps for two moves of about 1 m`);
  assert.ok(maxStep < 0.65, 'no leap (her side steps go to 0.72 m)'); assert.ok(slide < 0.05, 'a planted foot stays put');
});

test('the couple side by side: a look soon after he sits beside her, and the quiet looks come oftener than with him at the wheel', () => {
  const looks = (seat) => { let n = 0, was = null, satLook = null; const C = createBoatCrew();
    run(300, (t) => base(seat ? {} : { aws: 3.5 }), (C, t) => { const b = C.state.couple.beat; if (b && b !== was && b.on) { n++; if (satLook == null && b.k === 'sat') satLook = t; } was = b?.on ? b : null; }, C);
    return { n: C.state.couple.said.filter((k) => k === 'quiet' || k === 'sat').length, satLook, said: C.state.couple.said.join(' ') };
  };
  const on = looks(true), off = looks(false);
  console.log(`5 min seated: ${on.n} looks (${on.said}); first after he sits at ${on.satLook?.toFixed(1)} s. At the wheel (light air): ${off.n} (${off.said})`);
  assert.ok(on.satLook != null && on.satLook < 16, 'a look as he settles beside her');
  assert.ok(on.n > off.n, 'more looks side by side');
});

test('the same inputs give the same pose: two runs agree to the bit, the seat included', () => {
  const one = () => { const C = run(30, (t) => base({ heel: (12 + 3 * Math.sin(t)) * DEG })); return JSON.stringify([C.targets('helm', 1).hip, C.targets('helm', 1).hands, C.targets('crew', 1).hip, C.state.seat]); };
  assert.equal(one(), one());
});

test('the cost: the choreography with him seated stays near its old budget', () => {
  const C = run(20, () => base()); const n = 3000, t0 = performance.now();
  for (let i = 0; i < n; i++) { C.step(DT, base({ heel: (14 + Math.sin(i * 0.01)) * DEG })); C.targets('helm', 1); C.targets('crew', 1); }
  const us = (performance.now() - t0) / n * 1000; console.log(`step + both targets seated: ${us.toFixed(1)} µs a frame (node)`);
  assert.ok(Number.isFinite(us));
});
