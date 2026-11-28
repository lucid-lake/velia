// The crew's arms move like a person's (render/figureRig.js ARM, render/boat/crew.js): through every behaviour (idle on the
// windward seat, the hike, the hold, the winch work, a tack's scramble with the sprayhood handhold (and the default mix: her
// winch work, then the authored crossing off the winch; ?crewclip=0 the scramble), a gybe, the helmsman at the
// turning wheel) each elbow bends only forward and within range, each upper arm's twist and reach stay within a shoulder's, the
// palm's turn is split between the forearm and the wrist (no candy-wrapper), no hand, elbow or forearm goes inside the torso or a
// thigh, and no elbow flips to the other side of the arm between two frames. Angles are read from the posed bones, as the skin
// is drawn. The limits are the rig's own (ARM) plus a little slack for the eased targets.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseKayakAsset } from '../render/kayak/asset.js';
import { createClips } from '../sim/kayak-clip.js';
import * as figureRig from '../render/figureRig.js';
const { createFigureRig } = figureRig;
// the rig's own limits; a rig without them (the one before) is judged by the same human numbers
const ARM = figureRig.ARM ?? { elbowMin: 8, elbowMax: 145, twist: 95, backDown: 0.75, backLevel: 0.45, backUp: 0.1, inLow: 0.75, inFwd: 0.97, pron: 110, pronForearm: 0.4, wrist: 70, torsoR: 0.11, thighR: 0.075, clavicle: 0.05 };
import { createBoatCrew } from '../render/boat/crew.js';
import { CREW_LOOKS } from '../render/boatCrew.js';
import { parseCrewClip, createClipPlayer } from '../render/boat/crewClip.js';

const asset = await parseKayakAsset(readFileSync(new URL('../assets/kayak/kayak.kyb.gz', import.meta.url)));
const J = asset.json, clips = createClips(asset), rig = createFigureRig(J, clips);
const bi = (n) => J.bones.indexOf(n);
const DEG = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], scl = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]), unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x), lerp = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const at = (pal, s, p) => { const o = s * 12; return [0, 1, 2].map((r) => pal[o + r * 4] * p[0] + pal[o + r * 4 + 1] * p[1] + pal[o + r * 4 + 2] * p[2] + pal[o + r * 4 + 3]); };
const rot = (pal, s, v) => { const o = s * 12; return unit([0, 1, 2].map((r) => pal[o + r * 4] * v[0] + pal[o + r * 4 + 1] * v[1] + pal[o + r * 4 + 2] * v[2])); };
const segPt = (p, a, b) => { const ab = sub(b, a), t = clamp(dot(sub(p, a), ab) / (dot(ab, ab) || 1e-9), 0, 1); return len(sub(p, add(a, scl(ab, t)))); };
function segSeg(p1, q1, p2, q2) {
  const d1 = sub(q1, p1), d2 = sub(q2, p2), r = sub(p1, p2), a = dot(d1, d1) || 1e-9, e = dot(d2, d2) || 1e-9, f = dot(d2, r), c = dot(d1, r), b = dot(d1, d2), den = a * e - b * b;
  let s = den > 1e-12 ? clamp((b * f - c * e) / den, 0, 1) : 0, t = (b * s + f) / e;
  if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); } else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
  return len(sub(add(p1, scl(d1, s)), add(p2, scl(d2, t))));
}
const signedAngle = (a, b, axis) => Math.atan2(dot(crs(a, b), axis), dot(a, b));
function swingTo(a, b, v) {   // the shortest turn taking unit a onto unit b, applied to v
  const ax = crs(a, b), s = len(ax), c = dot(a, b);
  if (s < 1e-6) return c > 0 ? [...v] : scl(v, -1);
  const k = scl(ax, 1 / s), th = Math.atan2(s, c), cv = Math.cos(th), sv = Math.sin(th);
  return add(add(scl(v, cv), scl(crs(k, v), sv)), scl(k, dot(k, v) * (1 - cv)));
}

// the arm's anatomy read from the posed palette: the elbow's bend, the upper arm's twist about itself (from the hanging neutral,
// as ARM.twist is defined), its direction in the chest's frame (out, up, back), the palm's turn at the wrist and at the forearm
// against the elbow's plane, the gaps to the torso's and the thighs' axes
function measure(pal, sex) {
  const Jt = J.figures[sex].joints, sc = rig.scale(sex);
  const right = rot(pal, bi('spine_03'), [-1, 0, 0]), up = rot(pal, bi('spine_03'), [0, 1, 0]), fwd = rot(pal, bi('spine_03'), [0, 0, 1]);
  const pelvis = at(pal, bi('pelvis'), Jt[bi('pelvis')]), neck = at(pal, bi('neck_01'), Jt[bi('neck_01')]);
  const thighs = ['l', 'r'].map((t) => { const H = at(pal, bi(`thigh_${t}`), Jt[bi(`thigh_${t}`)]), K = at(pal, bi(`calf_${t}`), Jt[bi(`calf_${t}`)]); return [add(H, scl(sub(K, H), 0.25)), K]; });
  const arms = [];
  for (const [s, side] of [['l', 1], ['r', -1]]) {
    const S = at(pal, bi(`upperarm_${s}`), Jt[bi(`upperarm_${s}`)]), E = at(pal, bi(`lowerarm_${s}`), Jt[bi(`lowerarm_${s}`)]), W = at(pal, bi(`hand_${s}`), Jt[bi(`hand_${s}`)]);
    const d1 = unit(sub(E, S)), d2 = unit(sub(W, E)), h = unit(crs(d1, d2));
    const flex = 180 - Math.acos(clamp(dot(scl(d1, -1), d2), -1, 1)) / DEG;
    const loc = (v) => [-dot(v, right), dot(v, up), dot(v, fwd)], d1l = loc(d1);
    const twist = signedAngle(swingTo([0, -1, 0], d1l, [-1, 0, 0]), loc(h), d1l) / DEG;   // neutral: hanging, the elbow back (h = d1 × d2 then points to the figure's right for either arm)
    const outw = scl(right, -side), comp = { out: dot(d1, outw), up: dot(d1, up), back: -dot(d1, fwd) };
    // the palm against the elbow's plane: at the forearm bone (its share of the turn) and at the hand (the whole turn)
    const planePalm = scl(h, side);   // the hinge-locked forearm's palm (the bind's −y mapped through the hinge)
    const pronF = Math.abs(signedAngle(planePalm, rot(pal, bi(`lowerarm_${s}`), [0, -1, 0]), d2)) / DEG;
    // the wrist's share: the hand's lateral axis against the forearm's, about the forearm (the wrist's bend is about that axis, so it does not show)
    const lf = rot(pal, bi(`lowerarm_${s}`), [0, 0, 1]), lh = rot(pal, bi(`hand_${s}`), [0, 0, 1]);
    const pronW = Math.abs(signedAngle(lf, unit(sub(lh, scl(d2, dot(lh, d2)))), d2)) / DEG, pronH = pronF + pronW;
    const torso = Math.min(segPt(W, pelvis, neck), segPt(E, pelvis, neck), segSeg(E, W, pelvis, neck));
    const thigh = Math.min(...thighs.map(([a, b]) => Math.min(segPt(W, a, b), segPt(E, a, b), segSeg(E, W, a, b))));
    arms.push({ S, E, W, h, flex, twist, comp, pronF, pronW, pronH, torso, thigh, sc });
  }
  return arms;
}
const SEX = { helm: CREW_LOOKS.helm.o.sex, crew: CREW_LOOKS.crew.o.sex };
const clipOf = (n) => parseCrewClip(JSON.parse(readFileSync(new URL(`../assets/crew/${n}.json`, import.meta.url), 'utf8')));
const CLIPS = { rail: clipOf('tack-cross'), winch: clipOf('winch-cross') };
const pal = new Float32Array(J.slots * 12);
const armsOf = (C, who) => { rig.pose(SEX[who], C.targets(who, rig.scale(SEX[who])), pal); return measure(pal, SEX[who]); };

// the behaviours: the boat's drawn state over time (rudder and heel eased, as a boat's are)
const ramp = (t, t0, dur) => clamp((t - t0) / dur, 0, 1);
const tack = (fromBoom, heelDeg, swingS = 1.6) => (t) => { const k = ramp(t, 2, swingS), sw = Math.cos(Math.PI * k); return { heel: Math.sign(fromBoom) * heelDeg * DEG * sw, pitch: 0, boom: fromBoom * sw, rudder: 0.3 * ramp(t, 1.5, 0.4) * (1 - ramp(t, 2 + swingS, 0.4)) }; };
const SCENES = {
  idle: { T: 8, f: (t) => ({ heel: 8 * DEG + 2 * DEG * Math.sin(t), pitch: 0.02 * Math.sin(t * 1.7), boom: 0.4, rudder: 0.05 * Math.sin(t * 0.7) }) },
  hike: { T: 8, f: (t) => ({ heel: (6 + 18 * ramp(t, 3, 0.6)) * DEG, pitch: 0, boom: 0.4, rudder: 0 }) },
  hold: { T: 8, f: (t) => ({ heel: t < 2 ? 0.15 : Math.min(55 * DEG, 0.15 + (t - 2) * 0.9), pitch: 0, boom: 0.5, rudder: 0 }) },
  winch: { T: 14, f: (() => { let sheet = 0.5; return (t) => { if (t > 2 && t < 7) sheet -= 0.12 / 60; return { heel: 0.15, pitch: 0, boom: 0.4, rudder: 0, sheet }; }; })() },
  tack: { T: 10, f: tack(0.42, 14) },
  tackBack: { T: 10, f: tack(-0.42, 14) },
  gybe: { T: 10, f: tack(1.2, 6, 0.5) },
  wheel: { T: 8, f: (t) => ({ heel: 0.1 + 0.15 * Math.sin(t * 0.9), pitch: 0, boom: 0.4, rudder: 25 * DEG * Math.sin(t * 1.2) }) },
  // her job: the jib sheet's tail in hand while it eases and comes in, a point at a gust upwind (behind her over the coaming), a hike
  work: { T: 12, f: (t) => ({ heel: (10 + 10 * ramp(t, 7, 2)) * DEG, pitch: 0, boom: 0.3, rudder: 0, jibSheet: 0.4 + 0.05 * Math.sin(t * 0.8), gust: t > 4 && t < 9 ? { dir: [-0.6, 0, -0.8], ratio: 1.25, inS: 9 - t } : null }) },
  brace: { T: 8, f: (t) => ({ heel: 10 * DEG, pitch: 0, boom: 0.3, rudder: 0, jibSheet: 0.4, heave: t > 3 ? 0.12 * Math.sin(t * 6) : 0 }) },   // a short steep sea: she braces a hand on the coaming
  // the default mix (render/boat/crewClip.js): her winch work, then the clip off the winch; the arms through the rig's limits and
  // capsules, either way, and in a gybe
  tackClip: { T: 11, f: tack(0.42, 14), clip: true },
  tackBackClip: { T: 11, f: tack(-0.42, 14), clip: true },
  gybeClip: { T: 11, f: tack(1.2, 6, 0.5), clip: true },
  pointFwd: { T: 9, f: (t) => ({ heel: 12 * DEG, pitch: 0, boom: 0.3, rudder: 0, jibSheet: 0.4, gust: t > 4 ? { dir: [0.3, 0, -0.95], ratio: 1.25, inS: 8 } : null }) },
};
// the limits checked (ARM's, with the slack the eased targets and the sampled circle need)
const LIM = { twist: ARM.twist + 12, flexMin: ARM.elbowMin - 1, flexMax: ARM.elbowMax + 3, coneSlack: 0.1, torsoPad: -0.02, thighPad: -0.01, pronH: ARM.pron + 5, pronW: ARM.pron * (1 - ARM.pronForearm) + 5, pronF: ARM.pron * ARM.pronForearm + 5, elbowJump: 0.35 };
const coneOf = (c) => ({ bm: c.up < 0 ? lerp(ARM.backLevel, ARM.backDown, -c.up) : lerp(ARM.backLevel, ARM.backUp, c.up), im: lerp(ARM.inLow, ARM.inFwd, Math.max(smooth(0, 0.35, -c.back), smooth(-0.5, 0.1, c.up))) });

function runScene(name, dt = 1 / 60) {
  const S = SCENES[name], C = createBoatCrew(), faults = [], worst = { twist: 0, flexMax: 0, flexMin: 180, back: 0, in: 0, torso: 1, thigh: 1, pronH: 0, pronF: 0, pronW: 0, flips: 0, jump: 0 };
  if (S.clip) C.useClip({ rail: createClipPlayer(CLIPS.rail, J, SEX.crew, rig.scale(SEX.crew)), winch: createClipPlayer(CLIPS.winch, J, SEX.crew, rig.scale(SEX.crew)) });
  const prev = { helm: [null, null], crew: [null, null] };
  let frames = 0;
  for (let t = 0; t <= S.T; t += dt) {
    C.step(dt, S.f(t)); frames++;
    for (const who of ['helm', 'crew']) {
      armsOf(C, who).forEach((a, i) => {
        const tag = `${name} ${t.toFixed(2)} s ${who}.${i ? 'R' : 'L'}`, { bm, im } = coneOf(a.comp), rT = ARM.torsoR * a.sc, rTh = ARM.thighR * a.sc;
        worst.twist = Math.max(worst.twist, Math.abs(a.twist)); worst.flexMax = Math.max(worst.flexMax, a.flex); worst.flexMin = Math.min(worst.flexMin, a.flex);
        worst.back = Math.max(worst.back, a.comp.back - bm); worst.in = Math.max(worst.in, -a.comp.out - im);
        worst.torso = Math.min(worst.torso, a.torso - rT); worst.thigh = Math.min(worst.thigh, a.thigh - rTh); worst.pronH = Math.max(worst.pronH, a.pronH); worst.pronF = Math.max(worst.pronF, a.pronF); worst.pronW = Math.max(worst.pronW, a.pronW);
        if (Math.abs(a.twist) > LIM.twist) faults.push(`${tag}: the upper arm twisted ${a.twist.toFixed(0)}°`);
        if (a.flex > LIM.flexMax || a.flex < LIM.flexMin) faults.push(`${tag}: the elbow bent ${a.flex.toFixed(0)}°`);
        if (a.comp.back > bm + LIM.coneSlack) faults.push(`${tag}: the upper arm ${a.comp.back.toFixed(2)} behind the back (limit ${bm.toFixed(2)})`);
        if (-a.comp.out > im + LIM.coneSlack) faults.push(`${tag}: the upper arm ${(-a.comp.out).toFixed(2)} across the body (limit ${im.toFixed(2)})`);
        if (a.torso < rT + LIM.torsoPad) faults.push(`${tag}: the arm ${a.torso.toFixed(3)} m from the torso's axis (its radius ${rT.toFixed(3)})`);
        if (a.thigh < rTh + LIM.thighPad) faults.push(`${tag}: the arm ${a.thigh.toFixed(3)} m from a thigh's axis (its radius ${rTh.toFixed(3)})`);
        if (a.pronH > LIM.pronH || a.pronW > LIM.pronW) faults.push(`${tag}: the palm turned ${a.pronH.toFixed(0)}° (${a.pronW.toFixed(0)}° of it at the wrist)`);
        if (a.pronF > LIM.pronF) faults.push(`${tag}: the forearm turned ${a.pronF.toFixed(0)}°`);
        const p = prev[who][i];
        if (p) {
          const jump = len(sub(p.E, a.E));
          worst.jump = Math.max(worst.jump, jump);
          if (dot(p.h, a.h) < 0 && a.flex > 12 && p.flex > 12) { worst.flips++; faults.push(`${tag}: the elbow flipped to the other side (hinge ${p.h.map((v) => v.toFixed(2))} → ${a.h.map((v) => v.toFixed(2))})`); }
          if (jump > LIM.elbowJump) faults.push(`${tag}: the elbow jumped ${jump.toFixed(2)} m in a frame`);
        }
        prev[who][i] = a;
      });
    }
  }
  return { faults, worst, frames };
}

for (const name of Object.keys(SCENES)) {
  test(`${name}: both figures' arms stay human through it`, () => {
    const { faults, worst, frames } = runScene(name);
    assert.ok(frames > 300, `${frames} frames`);
    const first = faults.slice(0, 8).join('\n  ');
    assert.equal(faults.length, 0, `${faults.length} arm faults over ${frames} frames (worst twist ${worst.twist.toFixed(0)}°, bend ${worst.flexMin.toFixed(0)}–${worst.flexMax.toFixed(0)}°, behind +${worst.back.toFixed(2)}, across +${worst.in.toFixed(2)}, torso gap ${worst.torso.toFixed(3)} m, thigh gap ${worst.thigh.toFixed(3)} m, palm ${worst.pronH.toFixed(0)}° (forearm ${worst.pronF.toFixed(0)}°, wrist ${worst.pronW.toFixed(0)}°), flips ${worst.flips}, elbow jump ${worst.jump.toFixed(2)} m):\n  ${first}`);
  });
}

test('the limits are the human ones the rig says (and the palm turn is shared, not at one joint)', () => {
  assert.ok(ARM.elbowMin >= 5 && ARM.elbowMax <= 150, 'the elbow: never straight, never past 145-150°');
  assert.ok(ARM.twist >= 80 && ARM.twist <= 100, 'the shoulder\'s rotation about the arm');
  assert.ok(ARM.pronForearm > 0.25 && ARM.pronForearm < 0.6, 'the forearm carries a share of pronation, the wrist the rest');
  assert.ok(ARM.wrist <= 75, 'the wrist\'s bend');
});

test('a palm asked for turns the hand, with the forearm carrying its share and the wrist the rest', () => {
  const sex = 'female', Jt = J.figures[sex].joints, sc = rig.scale(sex);
  const base = { hip: [0, 1.0, 0], up: [0, 1, 0], across: [0, 0, 1], hands: [[0.35, 1.3, -0.2], [0.35, 1.3, 0.2]], feet: [[0.4, 0.5, -0.13], [0.4, 0.5, 0.13]], elbowLocal: [[0.6, -0.7, -0.2], [0.6, -0.7, -0.2]], elbowPrev: [[0, 0, 0], [0, 0, 0]] };
  const p0 = rig.pose(sex, { ...base, elbowPrev: [[0, 0, 0], [0, 0, 0]] }, new Float32Array(J.slots * 12));
  const a0 = measure(p0, sex);
  // palms turned up (toward +y): the hands turn, the forearms by about ARM.pronForearm of it
  const p1 = rig.pose(sex, { ...base, elbowPrev: [[0, 0, 0], [0, 0, 0]], palm: [[0, 1, 0], [0, 1, 0]] }, new Float32Array(J.slots * 12));
  const a1 = measure(p1, sex);
  for (let i = 0; i < 2; i++) {
    assert.ok(a1[i].pronH > a0[i].pronH + 40, `the ${i ? 'right' : 'left'} palm turned (${a0[i].pronH.toFixed(0)} → ${a1[i].pronH.toFixed(0)}°)`);
    assert.ok(a1[i].pronF > 10 && a1[i].pronW > 10, `the forearm carries a share (${a1[i].pronF.toFixed(0)}°) and the wrist the rest (${a1[i].pronW.toFixed(0)}°)`);
    assert.ok(a1[i].pronH <= ARM.pron + 1 && a1[i].pronF <= ARM.pron * ARM.pronForearm + 1, `within pronation's range (${a1[i].pronH.toFixed(0)}°, forearm ${a1[i].pronF.toFixed(0)}°)`);
    // the wrist stayed on its target and the elbow where it was
    assert.ok(len(sub(a1[i].W, base.hands[i])) < 0.01 && len(sub(a1[i].E, a0[i].E)) < 1e-6, 'the arm itself unchanged');
  }
});

test('a hand asked for inside the body or behind the back lands a human place: clear of the torso, within the shoulder\'s reach', () => {
  const sex = 'male', sc = rig.scale(sex);
  // the hand into the chest's centre, and one straight behind the back at shoulder height
  const T = { hip: [0, 1.0, 0], up: [0, 1, 0], across: [-1, 0, 0], hands: [[0, 1.35, 0.02], [-0.1, 1.45, 0.55]], feet: [[-0.13, 0.1, 0.1], [0.13, 0.1, 0.1]], elbowPrev: [[0, 0, 0], [0, 0, 0]] };
  const a = measure(rig.pose(sex, T, new Float32Array(J.slots * 12)), sex);
  for (let i = 0; i < 2; i++) {
    const { bm, im } = coneOf(a[i].comp);
    assert.ok(a[i].torso >= ARM.torsoR * sc - 0.005, `${i ? 'right' : 'left'}: ${a[i].torso.toFixed(3)} m from the torso's axis`);
    assert.ok(a[i].comp.back <= bm + 0.02 && -a[i].comp.out <= im + 0.02, `${i ? 'right' : 'left'}: within the shoulder's reach (back ${a[i].comp.back.toFixed(2)} ≤ ${bm.toFixed(2)}, across ${(-a[i].comp.out).toFixed(2)} ≤ ${im.toFixed(2)})`);
    assert.ok(Math.abs(a[i].twist) <= ARM.twist + 1 && a[i].flex >= ARM.elbowMin - 0.5 && a[i].flex <= ARM.elbowMax + 0.5, `${i ? 'right' : 'left'}: twist ${a[i].twist.toFixed(0)}°, bend ${a[i].flex.toFixed(0)}°`);
  }
});
