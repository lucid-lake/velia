// The two aboard are a couple (render/boat/crew.js poses them; render/boat/crewMind.js is each one's own attention). This is
// what links the two minds: who sees a thing first and how long after the other follows, the look at each other after a job
// done together, the helm's call before a tack or a gybe and her answer, a look now and then on a quiet reach. Sparse on
// purpose: one shared beat after each manoeuvre, at most one every quiet[0..1] s between, never two at once. Pure: no DOM, no
// GPU, no randomness (a hashed schedule), no allocation per step after creation.
//   const D = createCouple(K = COUPLE, seed = 0)
//   D.step(dt, cues)   cues: { calm (nothing asks for either one's eyes or hands), herSeated (on her seat, settled), cue (a gust
//                      or a boat is on either mind), call ('tack' | 'gybe' | null: the manoeuvre the helm has called), landed
//                      (she sat down on the new side this frame), rode (a gust ridden out, this frame), hoisted (the gennaker
//                      set, this frame), pointed (her point began, this frame), moor (the crew brings her to a ball), made (the
//                      pennant aboard, this frame), together (the two side by side on the high side), sat (he has just sat
//                      down beside her, this frame) }
//   D.state → { him, her (each: look at the other now), lagHim, lagHer (s: how long after a shared cue each one's eyes follow),
//               callT (the clock at the last call, or −99), callK, turn (0 | 1: his look where he turns, after the call), beat ({ k, t0 } | null), beats (count), said: [the beats so far, last 16] }
export const COUPLE = Object.freeze({
  lag: Object.freeze([0.4, 0.9]),      // the follower's delay on a shared cue (s)
  lead: 0.65,                          // her share of the first sights (the lookout is hers)
  look: Object.freeze([0.8, 1.4]),     // a look at each other (s)
  answer: Object.freeze([0.4, 0.9]),   // the other's eyes come round this long after
  tail: Object.freeze([0.1, 0.4]),     // and stay this much longer
  quiet: Object.freeze([40, 90]),      // between two looks on a quiet reach (s)
  first: Object.freeze([9, 16]),       // the first one after the start
  after: Object.freeze({ tack: 1.1, gust: 1.0, hoist: 1.3, made: 1.7, sat: 1.4 }),   // from the job done (or his sitting down beside her) to the look (s)
  near: 0.6,                           // side by side: the quiet reach's looks this much closer together
  pointNear: Object.freeze([0.45, 1.0]),   // side by side: his eyes after her point this soon (s; then at her, as point.him's end)
  waitS: 5,                            // a look that cannot happen within this long is dropped
  call: Object.freeze({ him: Object.freeze([0, 0.62]), her: Object.freeze([0.35, 0.95]), go: 0.3, turn: Object.freeze([0.62, 1.9]) }),   // the call: his eyes to her, hers to him as she gets up (go: s from the call before she moves), then his eyes where he turns
  point: Object.freeze({ him: Object.freeze([1.0, 2.2]), her: Object.freeze([1.85, 2.6]) }),   // her point: he looks where she points (his own cue), then at her; she at him once her arm is down
  moor: Object.freeze([6, 10]),        // coming up to a ball: his eyes to her (her signals) this often (s)
});
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const hashU = (i) => { let h = Math.imul(i ^ 0x51ed270b, 0x2545f491); h ^= h >>> 15; h = Math.imul(h, 0x9e3779b1); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const RANK = Object.freeze({ quiet: 0, moor: 0, point: 1, gust: 2, hoist: 2, made: 2, tack: 2, sat: 2, call: 3 });

export function createCouple(K = COUPLE, seed = 0) {
  const st = { t: 0, n: seed, him: false, her: false, lagHim: 0, lagHer: 0, lead: 'her', picked: false, callT: -99, callK: null, callWas: null, turn: 0,
    beat: null, B: { k: '', t0: 0, him: [0, 0], her: [0, 0], on: false }, due: { k: '', at: 0, on: false }, next: 0, nextMoor: 0, beats: 0, said: [] };
  const rnd = (r) => r[0] + (r[1] - r[0]) * hashU(++st.n);
  st.next = rnd(K.first);
  function start(k, hx0, hx1, sx0, sx1) {   // (his window, hers; a window of no length: that one does not look)
    if (st.B.on && RANK[k] < RANK[st.B.k]) return false;
    const B = st.B; B.k = k; B.t0 = st.t; B.him[0] = hx0; B.him[1] = hx1; B.her[0] = sx0; B.her[1] = sx1; B.on = true; st.beat = B;
    st.beats++; st.said.push(k); if (st.said.length > 16) st.said.shift();
    return true;
  }
  // a look at each other: the one who starts it holds it look[0..1] s, the other's eyes come round answer[0..1] s after and stay a little longer
  function look(k, first) {
    const d = rnd(K.look), a = rnd(K.answer), tl = rnd(K.tail);
    return first === 'her' ? start(k, a, d + tl, 0, d) : start(k, 0, d, a, d + tl);
  }
  function step(dt, c) {
    dt = clamp(dt, 0, 0.1); st.t += dt;
    const t = st.t;
    // who sees a shared thing first: picked while nothing is in sight, so each gust and each boat has its own order and delay
    if (!c.cue) { if (!st.picked) { st.picked = true; st.lead = hashU(++st.n) < K.lead ? 'her' : 'him'; const l = rnd(K.lag); st.lagHim = st.lead === 'her' ? l : 0; st.lagHer = st.lead === 'him' ? l : 0; } }
    else st.picked = false;
    // the call (the helm's: "ready about", "ready to gybe"): his eyes to her at once, hers to him as she gets up, then his where he turns
    const call = c.call ?? null;
    if (call && call !== st.callWas) { st.callT = t; st.callK = call; start('call', K.call.him[0], K.call.him[1], K.call.her[0], K.call.her[1]); st.due.on = false; }
    st.callWas = call;
    const ct = t - st.callT;
    st.turn = ct >= K.call.turn[0] && ct < K.call.turn[1] && (call || ct < K.call.turn[0] + 0.5) ? 1 : 0;
    // a job done together: the look comes a moment after (she has sat down, the boat is on her feet again)
    const ask = (k) => { st.due.k = k; st.due.at = t + K.after[k]; st.due.on = true; };
    if (c.landed) ask('tack'); else if (c.made) ask('made'); else if (c.hoisted) ask('hoist'); else if (c.rode && !st.due.on) ask('gust'); else if (c.sat && !st.due.on) ask('sat');
    if (c.pointed) { const near = !!c.together, h0 = near ? rnd(K.pointNear) : K.point.him[0]; start('point', h0, near ? h0 + K.point.him[1] - K.point.him[0] : K.point.him[1], K.point.her[0], K.point.her[1]); }
    if (st.due.on && t >= st.due.at) {
      if (t - st.due.at > K.waitS) st.due.on = false;
      else if (c.herSeated && !st.B.on && !call) { st.due.on = false; look(st.due.k, st.due.k === 'gust' || st.due.k === 'sat' ? 'him' : 'her'); st.next = Math.max(st.next, t + rnd(K.quiet) * 0.5 * (c.together ? K.near : 1)); }
    }
    // coming up to a ball he reads her signals: his eyes to her now and then (hers stay on the ball)
    if (c.moor) { if (t >= st.nextMoor && !st.B.on && !st.due.on) { start('moor', 0, rnd(K.look), 0, 0); st.nextMoor = t + rnd(K.moor); } }
    else st.nextMoor = t + 2.5;
    // a quiet reach: a look now and then, one starting it, the other answering
    if (t >= st.next && c.calm && c.herSeated && !c.cue && !c.moor && !st.B.on && !st.due.on && !call) { look('quiet', hashU(++st.n) < 0.5 ? 'her' : 'him'); st.next = t + rnd(K.quiet) * (c.together ? K.near : 1); }
    // the beat's windows
    st.him = false; st.her = false;
    if (st.B.on) {
      const u = t - st.B.t0, B = st.B;
      st.him = u >= B.him[0] && u < B.him[1]; st.her = u >= B.her[0] && u < B.her[1];
      if (u >= Math.max(B.him[1], B.her[1])) { B.on = false; st.beat = null; }
    }
  }
  return { step, get state() { return st; } };
}
