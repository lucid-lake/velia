// What the crew is paying attention to (render/boat/crew.js poses it): a sailor on a 28–35 ft sloop with two aboard is never idle.
// Her eyes go where the boat needs them: up at the jib's luff and telltales while the sheet moves or the luff lifts, upwind at a
// gust coming down on the water (darker water: the wind field's own speed ahead, as the water draws it), at a boat that is
// closing; between those, a sparse look round (forward over the bow, the water upwind, the main, the wake). She points at a gust
// or a boat once, at the moment it matters, and braces on a wave. Between tasks, small business: the cap, a flick of the tail, a
// glance back at the wake, a shift on the seat, never the same twice in a row. Pure: no DOM, no GPU, no randomness (a hashed
// schedule), no allocation per step after creation.
//   const M = createCrewMind(K = MIND, seed = 0)
//   M.step(dt, cues)   cues: { partner (look at the other one now: render/boat/crewCouple.js), eye ({ k, dir } | null: a look asked
//                      for by the job in hand: where the helm turns, the boom, the hoist), mark (a HULL frame unit way | null: the
//                      ball she is brought to), lag (s: a gust or a boat is seen this long after it first shows, the other saw it
//                      first), other (the other mind's gaze: the two never turn to the same thing in the same moment, K.apart),
//                      furled (no sails to watch), free (at her seat, settled, nothing else asked), busy (moving, holding on, at a winch), gust: { dir
//                      (HULL frame unit), ratio (its speed over hers), inS (s until it arrives) } | null, boat: { dir, dist (m), cpa
//                      (m), tcpa (s) } | null, sheetRate (rad/s, the jib sheet's), jibFill (0–1), waveAcc (m/s², the heave's), awa (rad) }
//   M.state → { gaze: { k, dir, t0 (the clock when the eyes last moved) }, point: { k (0–1), dir }, idle: { act, u (0–1) }, brace (0–1), acts: [the idle acts so far, last 16],
//               seen: { gusts, boats, points } }
export const MIND = Object.freeze({
  gust: Object.freeze({ see: 1.07, point: 1.13, inS: Object.freeze([2.5, 10]), lookS: Object.freeze([1.4, 2.2]), again: 3.2 }),
  boat: Object.freeze({ nearM: 160, cpaM: 70, tcpaS: 45, closeM: 50, lookS: Object.freeze([1.3, 2.0]), again: 6.5 }),
  pointS: 1.5, pointCool: 20,
  trimLook: 0.35 * Math.PI / 180,   // rad/s of jib sheet: she watches the luff while it moves
  luff: 0.85,                       // jib fill under this: the luff is lifting, eyes on it
  glance: Object.freeze([1.6, 4.2]),
  apart: 0.35,                      // s: the two never turn to the same thing closer together than this
  pin: true,                        // a moving sheet holds the eyes on the luff (the trimmer's; the helm looks round all the same)
  mark: Object.freeze({ lookS: Object.freeze([2.6, 4.5]), gapS: Object.freeze([1.2, 2.5]) }),   // the ball she is brought to: looks at it, a look round between
  idle: Object.freeze({ gap: Object.freeze([6, 15]), acts: Object.freeze(['cap', 'flick', 'wake', 'shift']), dur: Object.freeze({ cap: 1.9, flick: 1.3, wake: 2.4, shift: 1.6 }) }),
  brace: Object.freeze({ acc: 2.2, s: 1.0 }),
});
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// a deterministic unit number from an integer
const hashU = (i) => { let h = Math.imul(i ^ 0x2c1b3c6d, 0x297a2d39); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
// the look round between tasks, weighted: mostly the jib's luff, then forward, the water upwind, the main
const ROUND = Object.freeze([['jib', 0.42], ['bow', 0.2], ['upwind', 0.22], ['main', 0.16]]);

// an act's time: a number, or a range the schedule picks from
const durOf = (d, u) => (Array.isArray(d) ? d[0] + (d[1] - d[0]) * u : d);

export function createCrewMind(K = MIND, seed = 0) {   // seed: a second mind's own schedule (the helmsman's: not hers in step)
  const st = {
    t: 0, n: seed,
    gaze: { k: 'jib', dir: null, until: 0, why: '', t0: 0 },
    point: { k: 0, dir: [0, 0, -1], until: -1, cool: -99 },
    idle: { act: null, u: 0, t0: 0, dur: 0, next: 8, last: null },
    brace: 0, braceUntil: -1,
    gustT: -99, boatT: -99, markT: -99, gustSince: 0, boatSince: 0, gustRaw: false, boatRaw: false, gustUp: false, boatUp: false, gustPt: false, boatPt: false,
    acts: [], seen: { gusts: 0, boats: 0, points: 0 },
  };
  const setDir = (o, d) => { if (!o.dir) o.dir = [0, 0, 0]; o.dir[0] = d[0]; o.dir[1] = d[1]; o.dir[2] = d[2]; };
  function look(k, dir, s, why = '') { if (k !== st.gaze.k) st.gaze.t0 = st.t; st.gaze.k = k; if (dir) setDir(st.gaze, dir); st.gaze.until = st.t + s; st.gaze.why = why; }
  const ROUND_K = K.round ?? ROUND;
  function step(dt, c) {
    dt = clamp(dt, 0, 0.1); st.t += dt;
    const t = st.t, G = c.gust, Bt = c.boat;
    // the cues that matter now: a gust on the water ahead (its first sight a point, if she is free), a boat closing
    // (seen c.lag s after it first shows when the other one saw it first: never both heads round in the same moment)
    const lag = c.lag ?? 0;
    const gustRaw = !!G && G.ratio >= K.gust.see && G.inS > 0 && G.inS < K.gust.inS[1];
    if (gustRaw && !st.gustRaw) st.gustSince = t; st.gustRaw = gustRaw;
    const gustOn = gustRaw && t - st.gustSince >= lag;
    const gustPoint = gustOn && G.ratio >= K.gust.point && G.inS >= K.gust.inS[0];
    const boatRaw = !!Bt && Bt.dist < K.boat.nearM && (Bt.dist < K.boat.closeM || (Bt.tcpa > 0 && Bt.tcpa < K.boat.tcpaS && Bt.cpa < K.boat.cpaM));
    if (boatRaw && !st.boatRaw) st.boatSince = t; st.boatRaw = boatRaw;
    const boatOn = boatRaw && t - st.boatSince >= lag;
    const O = c.other ?? null, clash = (k) => !!O && O.k === k && t - O.t0 < K.apart;
    if (gustOn && !st.gustUp) st.seen.gusts++;
    if (boatOn && !st.boatUp) st.seen.boats++;
    // the point: once a gust (or a boat) first matters, when she is free and has not pointed lately
    if (!gustOn) st.gustPt = false;
    if (!boatOn) st.boatPt = false;
    if (c.free && t > st.point.cool) {
      const newGust = gustPoint && !st.gustPt, newBoat = boatOn && !st.boatPt && !newGust;   // each gust (and boat) pointed at once, when it first matters
      if (newGust || newBoat) {
        const d = newGust ? G.dir : Bt.dir; setDir(st.point, d); st.point.until = t + K.pointS; st.point.cool = t + K.pointCool; st.seen.points++;
        if (newGust) st.gustPt = true; else st.boatPt = true;
        look(newGust ? 'gust' : 'boat', d, K.pointS + 0.3, 'point');
        if (newGust) st.gustT = t; else st.boatT = t;
      }
    }
    st.gustUp = gustOn; st.boatUp = boatOn;
    const pk = t < st.point.until && c.free ? 1 : 0;
    st.point.k += (pk - st.point.k) * Math.min(1, dt / (pk ? 0.16 : 0.3));
    // the brace: a wave's slam or a roll's kick takes a hand to the coaming for a moment
    if (Math.abs(c.waveAcc ?? 0) > K.brace.acc) st.braceUntil = t + K.brace.s;
    const bk = t < st.braceUntil ? 1 : (c.load ?? 0);
    st.brace += (bk - st.brace) * Math.min(1, dt / (bk ? 0.1 : 0.35));
    // the gaze: a cue preempts a look round; a look round runs its time
    const trimming = Math.abs(c.sheetRate ?? 0) > K.trimLook, luffing = (c.jibFill ?? 1) < K.luff;
    const busyLook = st.gaze.why === 'point' && t < st.gaze.until;
    // the other one, or the job in hand, has the eyes: held while asked, then back to the boat
    const forced = c.partner ? 'partner' : c.eye ? c.eye.k : null;
    if (!busyLook && forced) look(forced, c.eye && !c.partner ? c.eye.dir ?? null : null, 0.12, 'couple');
    else if (!busyLook) {
      const M = c.mark ?? null;
      if (gustOn && clash('gust') && st.gaze.k !== 'gust') { /* the other's head has just gone round: a moment after */ }
      else if (boatOn && !gustOn && clash('boat') && st.gaze.k !== 'boat') { /* the same */ }
      else if (gustOn && t - st.gustT > K.gust.again && st.gaze.k !== 'gust') { look('gust', G.dir, K.gust.lookS[0] + (K.gust.lookS[1] - K.gust.lookS[0]) * hashU(++st.n), 'cue'); st.gustT = t + K.gust.lookS[1]; }
      else if (boatOn && t - st.boatT > K.boat.again && st.gaze.k !== 'boat') { look('boat', Bt.dir, K.boat.lookS[0] + (K.boat.lookS[1] - K.boat.lookS[0]) * hashU(++st.n), 'cue'); st.boatT = t + K.boat.lookS[1]; }
      else if (M && st.gaze.k !== 'mark' && t >= st.markT && st.gaze.why !== 'cue') { const s = K.mark.lookS[0] + (K.mark.lookS[1] - K.mark.lookS[0]) * hashU(++st.n); look('mark', M, s, 'cue'); st.markT = t + s + K.mark.gapS[0] + (K.mark.gapS[1] - K.mark.gapS[0]) * hashU(++st.n); }
      else if ((trimming || luffing) && !c.furled && st.gaze.k !== 'jib' && st.gaze.why !== 'cue' && (K.pin || luffing) && !clash('jib')) look('jib', null, 1.6, 'sheet');
      else if (t >= st.gaze.until && st.point.k < 0.08) {   // finish indicating before an idle glance (a call or a cue can still interrupt)
        // the look round: weighted, never the same place twice running (a glance away, then back to the luff)
        let k = 'jib';
        if (c.furled || !(K.pin ? trimming || luffing : luffing)) {
          const r = hashU(++st.n); let acc = 0;
          for (const [kk, w] of ROUND_K) { acc += w; if (r < acc) { k = kk; break; } }
          if (k === st.gaze.k) k = k === 'jib' ? 'bow' : 'jib';
          if (c.furled && (k === 'jib' || k === 'main')) k = st.gaze.k === 'bow' ? 'upwind' : 'bow';   // no sails to watch: the water ahead and upwind
          if (clash(k)) k = k === 'bow' ? 'upwind' : 'bow';   // (the other one has just looked there)
        }
        if (clash(k) && k !== st.gaze.k) st.gaze.until = t + K.apart;   // a moment after the other
        else look(k, null, K.glance[0] + (K.glance[1] - K.glance[0]) * hashU(++st.n), 'round');
      }
      if (st.gaze.k === 'mark') { if (M) setDir(st.gaze, M); else st.gaze.until = Math.min(st.gaze.until, t); }
      // a cue's look ends when the cue is gone
      if (st.gaze.k === 'gust' && st.gaze.why === 'cue' && !gustOn) st.gaze.until = Math.min(st.gaze.until, t);
      if (st.gaze.k === 'boat' && st.gaze.why === 'cue' && !boatOn) st.gaze.until = Math.min(st.gaze.until, t);
      if (st.gaze.k === 'gust' && gustOn) setDir(st.gaze, G.dir);
      if (st.gaze.k === 'boat' && boatOn) setDir(st.gaze, Bt.dir);
    }
    // idle business: only when she is free and nothing else is asked of her eyes or hands; sparse, never the same twice running
    // (K.idle.slam false: a wave's slam does not stop it: the helm has the wheel in his hands)
    const I = st.idle, bkI = K.idle.slam === false ? 0 : bk;
    if (I.act) {
      I.u = (t - I.t0) / I.dur;
      if (I.u >= 1 || !c.free || pk || bkI) { I.act = null; I.u = 0; I.next = t + K.idle.gap[0] + (K.idle.gap[1] - K.idle.gap[0]) * hashU(++st.n); }
    } else if (c.free && !busyLook && st.point.k < 0.08 && !pk && !bkI && !(trimming && K.pin) && st.gaze.why !== 'cue' && t >= I.next) {
      const pool = K.idle.acts.filter((a) => a !== I.last);
      const a = pool[Math.floor(hashU(++st.n) * pool.length) % pool.length];
      const d = K.idle.dur[a];
      I.act = a; I.last = a; I.t0 = t; I.dur = Array.isArray(d) ? durOf(d, hashU(++st.n)) : d; I.u = 0;
      st.acts.push(a); if (st.acts.length > 16) st.acts.shift();
      const lk = a === 'wake' ? 'wake' : K.idle.look?.[a] ?? null;   // an act that is a look (the wake astern, the leech, over the windward shoulder)
      if (lk && !forced) look(c.furled && lk === 'leech' ? 'bow' : lk, null, I.dur, 'idle');   // (no sail set: no leech to look up)
    } else if (!c.free && t >= I.next - 2) I.next = Math.max(I.next, t + 2);   // back from a task: a moment before any business
  }
  return {
    step,
    get state() { return st; },
  };
}
