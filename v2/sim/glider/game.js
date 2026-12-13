// The glider's game: one course played (sim/glider/courses.js), a pure state machine. The played thing (living/gliderPlayer.js) hands it
// the craft's pose each flight tick and reads back the state, the next gate, the clock and the score; no DOM, no GPU, no clock of its own.
//   const g = createGame(course, { craft });   g.start() (the countdown; also a retry: everything from the top)
//   g.step(dt, s) → events [{ type, i? }]   s: { x, y, z, near, hOver, landed }: the craft's place (m), its feet's distance to the nearest
//     trees, rock or water (m, Infinity: none within reach), its feet's height over the surface under it (m), and on the tick it first
//     touches down (spot only) { vDown, crash }; the array is reused, read it before the next step
//   g.crash() → a ring run's respawn { p: { x, y, z }, heading (rad) } (the last gate passed, else the start); null in the other types,
//     which end there (the proximity run banks its score, the landing scores nothing)
//   g.view → { state, type, wait (the countdown's seconds left), clock, score, mult, next, count, missed, result, medal, ended }
//   medalOf(course, craft, value) → 'gold' | 'silver' | 'bronze' | null      goalOf(course, craft, best) → { medal, value } | null
//   better(course, a, b) → true when a beats b (a time lower, a score higher; any result beats none)
// States: 'idle' → 'countdown' (GAME.countdownS, the craft flying hands on from the start) → 'run' → 'end'.
// Ring: the clock runs from the go; a gate counts when the craft crosses its plane (the way of its heading) inside its ring, in order;
// a crossing outside the ring but within GAME.missK radii is a miss, flagged at once, the gate still next (go back through it, or
// retry); the last gate ends the run. A crash costs time: the clock runs on through the respawn.
// Prox: the score counts between the start banner and the end banner: each metre flown with the feet within GAME.nearM of trees, rock
// or water, times the speed (m/s) / 10, times the chain's multiplier: it grows by one every GAME.chainS s spent near (at most
// GAME.multMax) and a climb past GAME.breakM over the surface breaks it back to 1. The end banner ends the run; a crash banks the score.
// Spot: the touchdown ends the run: GAME.spotPts × (1 − the distance from the centre over the outer ring) × the softness (1 at
// GAME.soft[0] m/s down or less, GAME.softMin at GAME.soft[1] and more); off the outer ring, a crash or the water: 0.
// Medals from the scripted pilot's result per craft (course.pars): gold at GAME.medals.gold times its time, silver, bronze; for a
// score the same shares of it (gold at its score / 1.1).
export const GAME = Object.freeze({
  countdownS: 3, missK: 6, nearM: 15, breakM: 30, chainS: 2, multMax: 5, bannerTopM: 120, spotPts: 1000, soft: Object.freeze([1, 4]), softMin: 0.4,
  medals: Object.freeze({ gold: 1.1, silver: 1.3, bronze: 1.6 }),
});
export const MEDALS = Object.freeze(['gold', 'silver', 'bronze']);
const DEG = Math.PI / 180;
const timed = (course) => course.type === 'ring';

export function medalOf(course, craft, value) {
  const par = course.pars?.[craft];
  if (!(par > 0) || !Number.isFinite(value)) return null;
  for (const m of MEDALS) if (timed(course) ? value <= par * GAME.medals[m] : value >= par / GAME.medals[m]) return m;
  return null;
}
// the next medal to aim for over the best so far (bronze with none); past gold, the best itself
export function goalOf(course, craft, best = null) {
  const par = course.pars?.[craft];
  if (!(par > 0)) return null;
  const have = best == null ? null : medalOf(course, craft, best), i = have ? MEDALS.indexOf(have) : MEDALS.length;
  if (i === 0) return { medal: 'best', value: best };
  const m = MEDALS[i - 1], k = GAME.medals[m];
  return { medal: m, value: timed(course) ? par * k : par / k };
}
export const better = (course, a, b) => Number.isFinite(a) && (!Number.isFinite(b) || (timed(course) ? a < b : a > b));

// a gate's or a banner's plane: its centre, the unit way through it (horizontal)
const planeOf = (g) => { const h = g.heading * DEG; return { x: g.at[0], y: g.at.length > 2 ? g.at[1] : 0, z: g.at.length > 2 ? g.at[2] : g.at[1], ux: Math.sin(h), uz: -Math.cos(h) }; };

export function createGame(course, { craft = 'hang' } = {}) {
  const type = course.type, planes = (type === 'ring' ? course.gates : type === 'prox' ? course.banners : []).map(planeOf);
  const S = { state: 'idle', t: 0, clock: 0, next: 0, score: 0, mult: 1, chainT: 0, missed: null, result: null, ended: null, px: NaN, py: NaN, pz: NaN, hOver: 0 };
  const events = [];
  const ev = (type, i) => { events.push(i == null ? { type } : { type, i }); };
  function finish(result, ended = 'finish') { S.state = 'end'; S.result = result; S.ended = ended; ev(ended); }
  // the crossing of plane P between the last place and (x, y, z): null, or the crossing's distance from its centre in the plane
  // (a banner's: its distance along the curtain, or Infinity over its top)
  function crossing(P, x, y, z, banner) {
    const d0 = (S.px - P.x) * P.ux + (S.pz - P.z) * P.uz, d1 = (x - P.x) * P.ux + (z - P.z) * P.uz;
    if (!(d0 < 0 && d1 >= 0)) return null;
    const k = d0 / (d0 - d1), cx = S.px + (x - S.px) * k, cy = S.py + (y - S.py) * k, cz = S.pz + (z - S.pz) * k;
    const side = (cx - P.x) * P.uz - (cz - P.z) * P.ux;
    if (banner) return S.hOver > GAME.bannerTopM ? Infinity : Math.abs(side);
    return Math.hypot(side, cy - P.y);
  }
  const self = {
    course, craft,
    get view() {
      return { state: S.state, type, wait: S.state === 'countdown' ? GAME.countdownS - S.t : 0, clock: S.clock, score: Math.round(S.score), mult: S.mult, next: S.next, count: planes.length, missed: S.missed, result: S.result,
        medal: S.state === 'end' ? medalOf(course, craft, S.result) : null, ended: S.ended };
    },
    start() {
      Object.assign(S, { state: 'countdown', t: 0, clock: 0, next: 0, score: 0, mult: 1, chainT: 0, missed: null, result: null, ended: null, px: NaN, py: NaN, pz: NaN });
      return self;
    },
    step(dt, s) {
      events.length = 0;
      if (S.state === 'idle' || S.state === 'end' || !(dt > 0)) return events;
      S.hOver = s.hOver ?? 0;
      if (S.state === 'countdown') {
        S.t += dt;
        if (S.t >= GAME.countdownS) { S.state = 'run'; ev('go'); }
      } else {
        S.clock += dt;
        if (type === 'ring') {
          const P = planes[S.next], off = Number.isFinite(S.px) ? crossing(P, s.x, s.y, s.z, false) : null, r = course.gates[S.next].r;
          if (off != null && off <= r) { ev('gate', S.next); S.next++; S.missed = null; if (S.next === planes.length) finish(+S.clock.toFixed(2)); }
          else if (off != null && off <= r * GAME.missK) { S.missed = S.next; ev('miss', S.next); }
        } else if (type === 'prox') {
          const P = planes[S.next], off = Number.isFinite(S.px) && S.next < 2 ? crossing(P, s.x, s.y, s.z, true) : null, half = course.banners[Math.min(S.next, 1)].halfM;
          if (S.next === 1 && Number.isFinite(S.px)) {
            const ds = Math.hypot(s.x - S.px, s.y - S.py, s.z - S.pz);
            if (s.near <= GAME.nearM) { S.chainT += dt; S.mult = Math.min(GAME.multMax, 1 + Math.floor(S.chainT / GAME.chainS)); S.score += ds * (ds / dt) / 10 * S.mult; }
            if (S.hOver > GAME.breakM && S.chainT > 0) { if (S.mult > 1) ev('break'); S.chainT = 0; S.mult = 1; }
          }
          if (off != null && off <= half) { ev('gate', S.next); S.next++; S.missed = null; if (S.next === 2) finish(Math.round(S.score)); }
          else if (off != null) { S.missed = S.next; ev('miss', S.next); }
        } else if (type === 'spot' && s.landed) {
          const T = course.target, R = T.rings[T.rings.length - 1], d = Math.hypot(s.x - T.at[0], s.z - T.at[1]);
          const soft = 1 - (1 - GAME.softMin) * Math.min(1, Math.max(0, (s.landed.vDown - GAME.soft[0]) / (GAME.soft[1] - GAME.soft[0])));
          finish(s.landed.crash || d > R ? 0 : Math.round(GAME.spotPts * (1 - d / R) * soft));
        }
      }
      if (S.state !== 'end') { S.px = s.x; S.py = s.y; S.pz = s.z; }
      return events;
    },
    crash() {
      events.length = 0;
      if (S.state !== 'run' && S.state !== 'countdown') return null;
      if (type === 'ring') {
        const g = S.next > 0 ? course.gates[S.next - 1] : null, p = g ? g.at : course.start.p, h = (g ? g.heading : course.start.heading) * DEG;
        S.px = NaN; S.missed = null;
        return { p: { x: p[0], y: p[1], z: p[2] }, heading: h };
      }
      finish(type === 'prox' && S.next === 1 ? Math.round(S.score) : 0, 'crash');
      return null;
    },
  };
  return self;
}
