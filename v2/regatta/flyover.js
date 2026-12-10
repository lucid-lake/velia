// Regatta's course preview (was a fly-over: a 4 s dolly up the whole course, up to thousands of m/s and 2000°/s at its corners,
// which made players dizzy, 2026-12-02). Now a short run of still shots joined by cuts: first one high overview of the whole course
// (the chart's view, every leg drawn), then one shot per mark framing the mark and the leg on to the next one, each held about 2.5 s
// with a slow drift (pure translation: no turn, a level horizon), a soft caption ("Mark 1 · round to port"), then back to the race
// camera. Each cut hides behind a short dip of a dark veil (0.2 s down, 0.2 s up), so the eye never sees the camera jump or travel.
// The beacon's pillar lights the mark on screen. Any input skips to the start. Reduce motion (the OS's setting): the same cuts, no
// drift. It plays on the first race of a course in a page's session (afterwards only from the course card's Show course); an
// automated browser only with ?flyover=1. The race waits at its first clock while it plays (index.js); the whole is capped at FLY.capS.
// Pure: v2/tests/regatta-guidance.test.mjs, v2/tests/regatta-preview.test.mjs.
//   flyoverWanted({ flags, live, webdriver, seen, key }) → bool
//   const F = createFlyover({ course, reduced, depthAt });  F.update(dt, base) → the camera { pos, target, fov } (base before the first
//   cut and after the last), F.mark → the index into F.stops of the mark lit now, F.stops [{ at: [x, z], id }], F.shots, F.durS,
//   F.veil (0–1: the dip's darkness this frame), F.caption ({ text, sub } | null), F.shot (the shot index, -1: the race camera),
//   F.legs (one lap's legs, start to finish: the water's lines while it plays), F.done, F.skip()
import { legMark } from './marks.js';

export const FLY = Object.freeze({
  dipS: 0.2,          // half a dip: the veil darkens over dipS, the cut, it lifts over dipS
  overS: 2.6,         // the overview's hold
  shotS: 2.6,         // a mark's hold (shortened to fit capS, never under minShotS)
  minShotS: 1.8,
  capS: 12,           // the whole preview at most (the race waits while it plays)
  driftMs: 1.2,       // a shot's slow drift (m/s; the overview's dolly in at overDriftMs); reduce motion: 0
  overDriftMs: 2,
  maxMs: 2,           // the caps the tests hold the camera to: speed, turn rate (none of the shots turns)
  maxDegS: 3,
  overPitchDeg: 52,   // the overview looks down this steeply, up the course (the start at the bottom of the frame)
  overFit: 1.45,      // its distance: the course's radius fits the lens with this margin (the top bar and the cockpit or the flat controls)
  overLift: 0.1,      // the course's middle set this share of the distance nearer than the aim: high in the frame, clear of the cockpit
  overMaxM: 1800,     // never farther than this from the course's middle (a place race's long legs)
  shotBack: 50,       // a mark's shot: the eye this far behind the mark (against the leg out) and this high, the mark in the
  shotHigh: 30,       // lower third, the leg on running up the frame, the horizon in its top strip
  shotPitchDeg: 26,
  fov: 55,
});

export function flyoverWanted({ flags = {}, live = true, webdriver = false, seen = null, key = '' } = {}) {
  const f = flags.flyover;
  if (f === '0' || f === false || f === 0) return false;
  if (seen?.has?.(key)) return false;
  if (f === '1' || f === true || f === 1) return true;
  return !!live && !webdriver;
}

const DEG = Math.PI / 180;
const smooth = (t) => { const k = t < 0 ? 0 : t > 1 ? 1 : t; return k * k * (3 - 2 * k); };
const unit = (x, z) => { const l = Math.hypot(x, z) || 1; return [x / l, z / l]; };

// a shot from a place on the water: the eye `back` m behind `at` against the heading (fx, fz), `high` m up, looking down pitchDeg
function aimed(at, fx, fz, back, high, pitchDeg) {
  const pos = [at[0] - fx * back, high, at[1] - fz * back], reach = high / Math.tan(pitchDeg * DEG);
  return { pos, target: [pos[0] + fx * reach, 0, pos[2] + fz * reach], dir: [fx, fz] };
}

// a mark's shot clear of the land: the heading along the leg out first, then turned by ±25°, ±50° … until the eye stands over water
// (or land well under it) and its sight line to the mark clears the ground. No depthAt (node): the leg out
function markShot(at, out, depthAt) {
  const [ox, oz] = unit(out[0] - at[0], out[1] - at[1]);
  const clear = (s) => {
    if (!depthAt) return true;
    for (let k = 0; k <= 8; k++) {   // the eye (k 0) to the mark (k 8): the ground under the line of sight, 3 m under it at least
      const u = k / 8, x = s.pos[0] + (at[0] - s.pos[0]) * u, z = s.pos[2] + (at[1] - s.pos[2]) * u, y = s.pos[1] * (1 - u);
      const g = -depthAt(x, z);
      if (Number.isFinite(g) && g > y - 3 && k < 8) return false;
    }
    return true;
  };
  for (const a of [0, 25, -25, 50, -50, 75, -75, 110, -110, 180]) {
    const c = Math.cos(a * DEG), s = Math.sin(a * DEG), fx = ox * c - oz * s, fz = ox * s + oz * c;
    const shot = aimed(at, fx, fz, FLY.shotBack, FLY.shotHigh, FLY.shotPitchDeg);
    if (clear(shot)) return shot;
  }
  return aimed(at, ox, oz, FLY.shotBack, FLY.shotHigh * 2, FLY.shotPitchDeg * 1.6);   // boxed in: higher and steeper
}

export function createFlyover({ course, reduced = false, depthAt = null } = {}) {
  // the stops: the start line's middle, then one lap's marks in order (each once); the finish is the line again (a place race: its own)
  const L = course.line, F = course.finish ?? L, seen = new Set(), stops = [{ at: L.centre, id: 'start' }], legOf = [];
  for (let i = 0; i < course.legs.length; i++) { const g = course.legs[i]; if (g.toId === 'finish' || seen.has(g.toId)) break; seen.add(g.toId); stops.push({ at: g.to, id: g.toId }); legOf.push(i); }
  const path = [...stops.map((s) => s.at), F.centre];
  let total = 0; for (let i = 1; i < path.length; i++) total += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  const n = stops.length - 1, drift = reduced ? 0 : 1;
  // one lap's legs as drawn on the water while it plays: start → mark 1 → … → the finish's middle (leg k ends at stop k)
  const legs = []; for (let i = 1; i < path.length; i++) legs.push({ from: path[i - 1], to: path[i] });

  // the overview: up the course (the line's up), the eye far enough back that every point of the course fits the lens
  const pts = [...path, L.pin, L.committee, F.pin, F.committee];
  let cx = 0, cz = 0; for (const p of pts) { cx += p[0]; cz += p[1]; } cx /= pts.length; cz /= pts.length;
  let r = 0; for (const p of pts) r = Math.max(r, Math.hypot(p[0] - cx, p[1] - cz));
  const dist = Math.min(FLY.overMaxM, Math.max(120, (r * FLY.overFit) / Math.tan((FLY.fov / 2) * DEG)));
  const [ux, uz] = unit(L.up[0], L.up[1]), pc = Math.cos(FLY.overPitchDeg * DEG), ps = Math.sin(FLY.overPitchDeg * DEG);
  const laps = course.laps ?? 1, marks = n === 1 ? '1 mark' : `${n} marks`;
  const shots = [{ kind: 'overview', mark: n ? 1 : null, pos: [cx - ux * dist * pc, dist * ps, cz - uz * dist * pc], target: [cx - ux * dist * FLY.overLift, 0, cz - uz * dist * FLY.overLift], dir: null, axis: [ux * pc, -ps, uz * pc], speed: FLY.overDriftMs * drift,
    caption: { text: `The course · ${marks}${laps > 1 ? ` · ${laps} laps` : ''}`, sub: 'Any key or tap skips' } }];
  for (let k = 1; k <= n; k++) {
    const at = stops[k].at, out = k < n ? stops[k + 1].at : F.centre, s = markShot(at, out, depthAt), m = legMark(course, legOf[k - 1]);
    const gate = course.byId?.[stops[k].id]?.kind === 'gate';
    const text = gate ? `Gate ${m.text} · red to port` : `Mark ${m.text} · round to ${m.rounding === 'starboard' ? 'starboard' : 'port'}`;
    shots.push({ kind: 'mark', mark: k, pos: s.pos, target: s.target, axis: [s.dir[0], 0, s.dir[1]], speed: FLY.driftMs * drift,
      caption: { text, sub: k < n ? `then mark ${k + 1}` : 'then the finish' } });
  }
  // the timing: the overview, the marks' holds shortened to fit the cap
  const fixed = 2 * FLY.dipS + FLY.overS, shotS = n ? Math.max(FLY.minShotS, Math.min(FLY.shotS, (FLY.capS - fixed) / n)) : 0;
  const bounds = [FLY.dipS]; shots.forEach((s, i) => bounds.push(bounds[i] + (i === 0 ? FLY.overS : shotS)));
  const durS = bounds.at(-1) + FLY.dipS;

  let t = 0, done = false, shot = -1, veil = 0;
  const cam = { pos: [0, 0, 0], target: [0, 0, 0], fov: FLY.fov };
  const api = {
    stops, legs, total, shots, durS, shotS,
    get t() { return t; }, get done() { return done; }, get shot() { return shot; }, get veil() { return done ? 0 : veil; },
    get mark() { return done ? null : shot >= 0 ? shots[shot].mark : t < bounds[0] ? shots[0].mark : shots.at(-1).mark; },   // the dips at both ends: the shot beside
    get caption() { return done || shot < 0 ? null : shots[shot].caption; },
    skip() { done = true; shot = -1; veil = 0; },
    // the camera this frame: the race camera (base) until the first cut and after the last; between them the shot of the time, still
    // but for its drift (both the eye and the aim move by the same step: no turn)
    update(dt, base) {
      if (done) return base;
      t += Math.max(0, dt);
      if (t >= durS) { done = true; shot = -1; veil = 0; return base; }
      veil = 0; for (const b of bounds) veil = Math.max(veil, 1 - smooth(Math.abs(t - b) / FLY.dipS));
      shot = -1; for (let i = 0; i < shots.length; i++) if (t >= bounds[i] && t < bounds[i + 1]) shot = i;
      if (shot < 0) return base;
      const S = shots[shot], d = S.speed * (t - bounds[shot]);
      for (let j = 0; j < 3; j++) { cam.pos[j] = S.pos[j] + S.axis[j] * d; cam.target[j] = S.target[j] + (S.kind === 'mark' ? S.axis[j] * d : 0); }
      return { ...base, pos: cam.pos.slice(), target: cam.target.slice(), fov: FLY.fov, up: [0, 1, 0] };
    },
  };
  return api;
}
