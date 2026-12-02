// What the crew is paying attention to (render/boat/crew.js poses it): a sailor on a 28–35 ft sloop with two aboard is never idle.
// Her eyes go where the boat needs them: up at the jib's luff and telltales while the sheet moves or the luff lifts, upwind at a
// gust coming down on the water (darker water: the wind field's own speed ahead, as the water draws it), at a boat that is
// closing; between those, a sparse look round (forward over the bow, the water upwind, the main, the wake). She points at a gust
// or a boat once, at the moment it matters, and braces on a wave. Between tasks, small business: the cap, a flick of the tail, a
// glance back at the wake, a shift on the seat, never the same twice in a row. Pure: no DOM, no GPU, no randomness (a hashed
// schedule), no allocation per step after creation.
//   const M = createCrewMind(K = MIND, seed = 0)
//   M.step(dt, cues)   cues: { free (at her seat, settled, nothing else asked), busy (moving, holding on, at a winch), gust: { dir
//                      (HULL frame unit), ratio (its speed over hers), inS (s until it arrives) } | null, boat: { dir, dist (m), cpa
//                      (m), tcpa (s) } | null, sheetRate (rad/s, the jib sheet's), jibFill (0–1), waveAcc (m/s², the heave's), awa (rad) }
//   M.state → { gaze: { k, dir }, point: { k (0–1), dir }, idle: { act, u (0–1) }, brace (0–1), acts: [the idle acts so far, last 16],
//               seen: { gusts, boats, points } }
export const MIND = Object.freeze({
  gust: Object.freeze({ see: 1.07, point: 1.13, inS: Object.freeze([2.5, 10]), lookS: Object.freeze([1.4, 2.2]), again: 3.2 }),
  boat: Object.freeze({ nearM: 160, cpaM: 70, tcpaS: 45, closeM: 50, lookS: Object.freeze([1.3, 2.0]), again: 6.5 }),
  pointS: 1.5, pointCool: 20,
  trimLook: 0.35 * Math.PI / 180,   // rad/s of jib sheet: she watches the luff while it moves
  luff: 0.85,                       // jib fill under this: the luff is lifting, eyes on it
  glance: Object.freeze([1.6, 4.2]),
  idle: Object.freeze({ gap: Object.freeze([6, 15]), acts: Object.freeze(['cap', 'flick', 'wake', 'shift']), dur: Object.freeze({ cap: 1.9, flick: 1.3, wake: 2.4, shift: 1.6 }) }),
  brace: Object.freeze({ acc: 2.2, s: 1.0 }),
});
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
// a deterministic unit number from an integer
const hashU = (i) => { let h = Math.imul(i ^ 0x2c1b3c6d, 0x297a2d39); h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
// the look round between tasks, weighted: mostly the jib's luff, then forward, the water upwind, the main
const ROUND = Object.freeze([['jib', 0.42], ['bow', 0.2], ['upwind', 0.22], ['main', 0.16]]);

export function createCrewMind(K = MIND, seed = 0) {   // seed: a second mind's own schedule (the helmsman's: not hers in step)
  const st = {
    t: 0, n: seed,
    gaze: { k: 'jib', dir: null, until: 0, why: '' },
    point: { k: 0, dir: [0, 0, -1], until: -1, cool: -99 },
    idle: { act: null, u: 0, t0: 0, dur: 0, next: 8, last: null },
    brace: 0, braceUntil: -1,
    gustT: -99, boatT: -99, gustUp: false, boatUp: false, gustPt: false, boatPt: false,
    acts: [], seen: { gusts: 0, boats: 0, points: 0 },
  };
  const setDir = (o, d) => { if (!o.dir) o.dir = [0, 0, 0]; o.dir[0] = d[0]; o.dir[1] = d[1]; o.dir[2] = d[2]; };
  function look(k, dir, s, why = '') { st.gaze.k = k; if (dir) setDir(st.gaze, dir); st.gaze.until = st.t + s; st.gaze.why = why; }
  function step(dt, c) {
    dt = clamp(dt, 0, 0.1); st.t += dt;
    const t = st.t, G = c.gust, Bt = c.boat;
    // the cues that matter now: a gust on the water ahead (its first sight a point, if she is free), a boat closing
    const gustOn = !!G && G.ratio >= K.gust.see && G.inS > 0 && G.inS < K.gust.inS[1];
    const gustPoint = gustOn && G.ratio >= K.gust.point && G.inS >= K.gust.inS[0];
    const boatOn = !!Bt && Bt.dist < K.boat.nearM && (Bt.dist < K.boat.closeM || (Bt.tcpa > 0 && Bt.tcpa < K.boat.tcpaS && Bt.cpa < K.boat.cpaM));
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
    const bk = t < st.braceUntil ? 1 : 0;
    st.brace += (bk - st.brace) * Math.min(1, dt / (bk ? 0.1 : 0.35));
    // the gaze: a cue preempts a look round; a look round runs its time
    const trimming = Math.abs(c.sheetRate ?? 0) > K.trimLook, luffing = (c.jibFill ?? 1) < K.luff;
    const busyLook = st.gaze.why === 'point' && t < st.gaze.until;
    if (!busyLook) {
      if (gustOn && t - st.gustT > K.gust.again && st.gaze.k !== 'gust') { look('gust', G.dir, K.gust.lookS[0] + (K.gust.lookS[1] - K.gust.lookS[0]) * hashU(++st.n), 'cue'); st.gustT = t + K.gust.lookS[1]; }
      else if (boatOn && t - st.boatT > K.boat.again && st.gaze.k !== 'boat') { look('boat', Bt.dir, K.boat.lookS[0] + (K.boat.lookS[1] - K.boat.lookS[0]) * hashU(++st.n), 'cue'); st.boatT = t + K.boat.lookS[1]; }
      else if ((trimming || luffing) && st.gaze.k !== 'jib' && st.gaze.why !== 'cue') look('jib', null, 1.6, 'sheet');
      else if (t >= st.gaze.until) {
        // the look round: weighted, never the same place twice running (a glance away, then back to the luff)
        let k = 'jib';
        if (!trimming && !luffing) {
          const r = hashU(++st.n); let acc = 0;
          for (const [kk, w] of ROUND) { acc += w; if (r < acc) { k = kk; break; } }
          if (k === st.gaze.k) k = k === 'jib' ? 'bow' : 'jib';
        }
        look(k, null, K.glance[0] + (K.glance[1] - K.glance[0]) * hashU(++st.n), 'round');
      }
      // a cue's look ends when the cue is gone
      if (st.gaze.k === 'gust' && st.gaze.why === 'cue' && !gustOn) st.gaze.until = Math.min(st.gaze.until, t);
      if (st.gaze.k === 'boat' && st.gaze.why === 'cue' && !boatOn) st.gaze.until = Math.min(st.gaze.until, t);
      if (st.gaze.k === 'gust' && gustOn) setDir(st.gaze, G.dir);
      if (st.gaze.k === 'boat' && boatOn) setDir(st.gaze, Bt.dir);
    }
    // idle business: only when she is free and nothing else is asked of her eyes or hands; sparse, never the same twice running
    const I = st.idle;
    if (I.act) {
      I.u = (t - I.t0) / I.dur;
      if (I.u >= 1 || !c.free || pk || bk) { I.act = null; I.u = 0; I.next = t + K.idle.gap[0] + (K.idle.gap[1] - K.idle.gap[0]) * hashU(++st.n); }
    } else if (c.free && !pk && !bk && !trimming && st.gaze.why !== 'cue' && t >= I.next) {
      const pool = K.idle.acts.filter((a) => a !== I.last);
      const a = pool[Math.floor(hashU(++st.n) * pool.length) % pool.length];
      I.act = a; I.last = a; I.t0 = t; I.dur = K.idle.dur[a]; I.u = 0;
      st.acts.push(a); if (st.acts.length > 16) st.acts.shift();
      if (a === 'wake') look('wake', null, I.dur, 'idle');
    } else if (!c.free && t >= I.next - 2) I.next = Math.max(I.next, t + 2);   // back from a task: a moment before any business
  }
  return {
    step,
    get state() { return st; },
  };
}
