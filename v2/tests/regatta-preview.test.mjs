// The Regatta's course preview (regatta/flyover.js): the old fly-over swept the whole course in 4 s (hundreds to thousands of m/s,
// up to about 2000°/s at its corners) and made players dizzy. Now still shots joined by cuts under a dip: these tests hold every shot
// to the comfort caps (speed ≤ FLY.maxMs, turn ≤ FLY.maxDegS, a level horizon), every cut to the dark of the dip, the whole to
// FLY.capS, reduce motion to no drift at all, and check the shots frame their marks clear of the land.
import test from 'node:test';
import assert from 'node:assert/strict';
import { courseFor, loadCourse, snapCourse } from '../../src/sim/race/course.js';
import { courseToWind } from '../regatta/geometry.js';
import { placeCourse } from '../sim/racePlaces.js';
import { createFlyover, FLY } from '../regatta/flyover.js';
import { createSegmentWriter, buildRaceLines, INK, LEG } from '../regatta/lines.js';
import { SEG_FLOATS } from '../render/raceLines.js';

const DEG = 180 / Math.PI;
const laid = (id) => courseToWind(courseFor('tahoe-emerald', id), 210, { loadCourse, snapCourse, scale: 0.35 });
const COURSES = { 'island-sprint': laid('island-sprint'), 'harbour-dash': laid('harbour-dash'), 'twice-round': laid('twice-round'), 'bay-tour': laid('bay-tour'), 'pass-the-channel': placeCourse('pass-the-channel', 200) };
const baseOf = (C) => { const L = C.line; return { pos: [L.centre[0] - L.up[0] * 30, 7.5, L.centre[1] - L.up[1] * 30], target: [L.centre[0], 0, L.centre[1]], fov: 50 }; };
const fwd = (c) => { const d = [c.target[0] - c.pos[0], c.target[1] - c.pos[1], c.target[2] - c.pos[2]], l = Math.hypot(...d); return d.map((x) => x / l); };

// play a preview to the end at a frame rate, each frame with its shot and its veil
function play(F, base, dt = 1 / 60) {
  const out = [];
  for (let t = 0; !F.done && t < 30; t += dt) { const c = F.update(dt, base); out.push({ c, shot: F.done ? -1 : F.shot, veil: F.veil, mark: F.mark, caption: F.caption }); }
  return out;
}

for (const [id, C] of Object.entries(COURSES)) {
  test(`${id}: every shot within the caps (≤ ${FLY.maxMs} m/s, ≤ ${FLY.maxDegS}°/s, no roll), every cut under the dip, the whole ≤ ${FLY.capS} s`, () => {
    const F = createFlyover({ course: C }), base = baseOf(C), dt = 1 / 60, fr = play(F, base, dt);
    assert.ok(F.durS <= FLY.capS + 1e-9, `${F.durS.toFixed(2)} s`);
    assert.ok(Math.abs(fr.length * dt - F.durS) < 2 * dt, 'it ends on time');
    assert.equal(F.shots.length, F.stops.length, 'the overview and one shot per mark');
    let vMax = 0, wMax = 0, cuts = 0;
    for (let i = 1; i < fr.length; i++) {
      const a = fr[i - 1], b = fr[i];
      if (a.shot !== b.shot) { cuts++; assert.ok(Math.max(a.veil, b.veil) >= 0.9, `a cut in the dark (veil ${a.veil.toFixed(2)} → ${b.veil.toFixed(2)})`); continue; }
      vMax = Math.max(vMax, Math.hypot(b.c.pos[0] - a.c.pos[0], b.c.pos[1] - a.c.pos[1], b.c.pos[2] - a.c.pos[2]) / dt);
      const fa = fwd(a.c), fb = fwd(b.c);
      wMax = Math.max(wMax, Math.acos(Math.min(1, fa[0] * fb[0] + fa[1] * fb[1] + fa[2] * fb[2])) * DEG / dt);
    }
    assert.equal(cuts, F.shots.length + 1, 'in from the race camera, between the shots, back to it');
    assert.ok(vMax <= FLY.maxMs + 1e-6, `speed ${vMax.toFixed(2)} m/s`);
    assert.ok(wMax <= FLY.maxDegS + 1e-6, `turn ${wMax.toFixed(2)}°/s`);
    for (const f of fr) if (f.shot >= 0) {
      assert.deepEqual(f.c.up, [0, 1, 0], 'the world up: a level horizon');
      const p = Math.asin(fwd(f.c)[1]) * DEG;
      assert.ok(p < -10 && p > -60, `looking down, never straight down (${p.toFixed(1)}°)`);
    }
    // a mark's shot: its mark in the frame's lower half, ahead of the eye
    for (const [k, S] of F.shots.entries()) {
      if (S.kind !== 'mark') continue;
      const m = F.stops[S.mark].at, f = fwd(S), d = [m[0] - S.pos[0], -S.pos[1], m[1] - S.pos[2]], dl = Math.hypot(...d);
      const ang = Math.acos((f[0] * d[0] + f[1] * d[1] + f[2] * d[2]) / dl) * DEG;
      assert.ok(ang < FLY.fov / 2 - 2, `shot ${k}: the mark ${ang.toFixed(1)}° off the aim (in frame)`);
      assert.ok(Math.atan2(-d[1], Math.hypot(d[0], d[2])) * DEG > FLY.shotPitchDeg, `shot ${k}: the mark under the aim`);
    }
  });
}

test('captions: the overview names the course and how to skip; each mark its number and side, then the next', () => {
  const C = COURSES['bay-tour'], F = createFlyover({ course: C }), fr = play(F, baseOf(C), 1 / 30), caps = [];
  for (const f of fr) if (f.caption && caps.at(-1) !== f.caption.text) caps.push(f.caption.text);
  assert.match(caps[0], /^The course · 4 marks/);
  assert.match(F.shots[0].caption.sub, /skip/i);
  assert.deepEqual(caps.slice(1).map((t) => t.replace(/ · round to (port|starboard)$/, '')), ['Mark 1', 'Mark 2', 'Mark 3', 'Mark 4']);
  assert.match(F.shots.at(-1).caption.sub, /finish/);
  const G = createFlyover({ course: COURSES['pass-the-channel'] });
  assert.ok(G.shots.slice(1).every((s) => /^Gate \d · red to port$/.test(s.caption.text) || /^Mark/.test(s.caption.text)), G.shots.map((s) => s.caption.text).join(' | '));
});

test('reduce motion: the same shots and cuts, no drift (each shot a still)', () => {
  const C = COURSES['island-sprint'], F = createFlyover({ course: C, reduced: true }), fr = play(F, baseOf(C));
  for (let i = 1; i < fr.length; i++) if (fr[i].shot === fr[i - 1].shot && fr[i].shot >= 0) assert.deepEqual(fr[i].c.pos, fr[i - 1].c.pos);
  const N = createFlyover({ course: C });
  assert.equal(F.durS, N.durS, 'the same length'); assert.equal(F.shots.length, N.shots.length);
});

test('a mark under the land: the shot turns until the eye and its line of sight are clear of the ground', () => {
  const C = COURSES['island-sprint'], F0 = createFlyover({ course: C }), S0 = F0.shots[1], m = F0.stops[1].at;
  // a hill 60 m high over the half-plane behind the mark along the leg out (where the plain shot would stand)
  const ax = S0.axis[0], az = S0.axis[2];
  const depthAt = (x, z) => (((x - m[0]) * ax + (z - m[1]) * az) < -8 ? -60 : 30);
  const F = createFlyover({ course: C, depthAt }), S = F.shots[1];
  assert.ok((S.pos[0] - m[0]) * ax + (S.pos[2] - m[1]) * az >= -8 || S.pos[1] > 60, 'the eye off the hill (or above it)');
  for (let k = 0; k < 8; k++) { const u = k / 8, x = S.pos[0] + (m[0] - S.pos[0]) * u, z = S.pos[2] + (m[1] - S.pos[2]) * u; assert.ok(-depthAt(x, z) < S.pos[1] * (1 - u), 'the sight line clear'); }
});

test('the water while it plays: every leg of a lap dashed, the shot\'s own leg amber; without it, leg 1 only', () => {
  const C = COURSES['island-sprint'], F = createFlyover({ course: C }), L = C.line;
  const segsOf = (preview) => {
    const W = createSegmentWriter(), n = buildRaceLines(W, { line: L, clock: -40, legs: C.legs, leg: 0, preview }), out = [];
    for (let i = 0; i < n; i++) { const o = i * SEG_FLOATS; out.push({ dash: W.f32[o + 9], col: W.u32[o + 8], a: [W.f32[o], W.f32[o + 2]], b: [W.f32[o + 4], W.f32[o + 6]] }); }
    return out;
  };
  const pk = (c) => ((Math.round(c[0] * 255) & 255) | ((Math.round(c[1] * 255) & 255) << 8) | ((Math.round(c[2] * 255) & 255) << 16) | ((Math.round(c[3] * 255) & 255) << 24)) >>> 0;
  const pv = segsOf({ legs: F.legs, lit: 1 }).filter((s) => s.dash === LEG.previewDashM);
  assert.equal(pv.length, F.legs.length, `${F.legs.length} legs: start → marks → finish`);
  assert.equal(pv.filter((s) => s.col === pk(INK.amber)).length, 1, 'one leg lit');
  assert.equal(segsOf(null).filter((s) => s.dash === LEG.previewDashM).length, 0, 'no preview: no preview legs');
});
