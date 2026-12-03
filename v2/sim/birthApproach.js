// A start's approach (a row's `approach`: sim/birthplace.js rule 'approach'): with the shallow-water assist on she is born heading
// in toward the shore's scene, and the assist alone bears her away before the shore (src/sim/boat/shoalAssist.js). Nothing here
// steers her. At birth a heading in is taken only when a straight run along it is safe in the boat's worst case (approachClear):
// her top speed in winds up to 12 m/s and her turning circle there, from the physics (TURNS: v2/tests/helpers/birthTurns.mjs
// measures them on the real boat sim; v2/tests/birth-approach.test.mjs holds the table to it). No heading passes: the reach rule.
//   shoreMarks(rows, boulders)           the marks she keeps off: the moored boats and the balls ({ x, z }), Sand Harbor's boulders
//                                        whose tops reach the keel, with their radius → [[x, z] or [x, z, r] …]
//   assistOn(grounding, flags, settings) the shallow-water assist on: Sail's switch once mounted, else ?shoal=, else Setup's row
//   approachClear({ x, z, headingDeg, windFrom, windMs, depthAt, marks }) → true when the run in is safe (below)
//   approachVet({ depthAt, marks, windMsAt, on })(row) → birthPose's approachOk for that row (null: the assist off)
//   createOpening({ B, cam, viewK })     the opening as main.js runs it (below)
// Pure: no DOM, no GPU, no Math.random, no wall clock.
import { BIRTH } from './birthplace.js';
import { ASSIST, ShoalAssist } from '../../src/sim/boat/shoalAssist.js';
import { predict } from '../../src/sim/boat/ground.js';

export const shoreMarks = (rows = [], boulders = [], keelM = BIRTH.keelM) => [...rows.map((r) => [r.x, r.z]), ...boulders.filter((b) => b[1] + b[3] > -keelM).map((b) => [b[0], b[2], b[3]])];
export const assistOn = (grounding, flags = {}, settings = null) => (grounding ? !!grounding.on : flags.shoal != null ? String(flags.shoal) !== '0' : settings?.get?.('shoalAssist') !== false);

// the boat's worst case, measured (v2/tests/helpers/birthTurns.mjs): per angle off the wind (degrees), her top speed (m/s) and her
// turning circle (m) over winds `winds` (m/s), null where in some wind she cannot hold that angle or finish the turn (no run in on
// it); the least wind (m/s) in which she keeps way enough for the assist's look (ASSIST.minSog with half again to spare); and the
// turn's lag (s: from the new heading until she is 10° on her way to it; in a blow she may round up first)
export const TURNS = Object.freeze({
  winds: Object.freeze([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]),
  rows: Object.freeze([
    [60, 3.4, null, null, null], [65, 3.5, null, null, null], [70, 3.6, null, null, null], [75, 3.6, null, null, null], [80, 3.7, null, null, null],
    [85, 3.8, 58.6, 1.5, 12.3], [90, 3.8, 49.2, 1.5, 9.1], [95, 3.9, 29, 1.5, 3], [100, 3.9, 25.2, 1.5, 3], [105, 4.2, null, null, null],
    [110, 4.2, 29.8, 2, 3.1], [115, 4.3, 24.5, 2, 3.1], [120, 4.3, 22, 2, 3.1], [125, 4.2, 21.3, 3, 3.1], [130, 4.1, 21.4, 3, 3.2],
    [135, 4.1, 21.5, 3, 3.2], [140, 4, 21.8, 3, 3.2], [145, 4, 22.9, 3, 3.3], [150, 4, 22.9, 3, 3.3], [155, 4.1, 22.8, 4, 3.3],
    [160, 4.1, 22.8, 4, 3.4], [165, 4.1, 22.8, 4, 3.4], [170, 4, 22.7, 4, 3.4], [175, 4, 22.6, 4, 3.4], [180, 4, 22.5, 4, 3.4],
  ].map((r) => Object.freeze(r))),
});
// clearM: m kept off every mark (plus its radius); planM: how far along the line it reads; stepM: its step; keelHitM: the water the
// assist's look counts as a hit under the keel (src/sim/boat/ground.js predict: the keel's 1.6 m and ASSIST.margin); the bear-away
// replayed (assistRun) every dtS, until afterS past the assist letting go (a bear-away begun inside maxS has finishS more to end), at
// her top speed and down to slowSog m/s
export const APPROACH = Object.freeze({ clearM: 20, planM: 1500, stepM: 5, keelHitM: 1.6 + ASSIST.margin, dtS: 0.1, afterS: 5, finishS: 60, maxS: 300, slowSog: 1.5 * ASSIST.minSog });

const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const fwd = (deg) => { const r = deg * Math.PI / 180; return [Math.sin(r), -Math.cos(r)]; };

// the worst case for an angle off the wind: the worse of the two rows round it → { v, turnM, minWindMs, lagS } (turnM null: no
// turning circle in one of them), or null outside the table
export function worstCase(offDeg, T = TURNS) {
  const rs = T.rows, lo = [...rs].reverse().find((r) => r[0] <= offDeg + 1e-6), hi = rs.find((r) => r[0] >= offDeg - 1e-6);
  if (!lo || !hi) return null;
  if (lo[2] == null || hi[2] == null) return { v: Math.max(lo[1], hi[1]), turnM: null, minWindMs: null, lagS: null };
  const max = (k) => Math.max(lo[k], hi[k]);
  return { v: max(1), turnM: max(2), minWindMs: Math.max(lo[3], hi[3]), lagS: max(4) };
}
// the assist's reach at v m/s: how far short of a hit it turns her (its look: engageS of her way, or the engage distance, whichever
// is more), and one tick of its look late → m
export const assistReachM = (v, A = ASSIST) => Math.max(A.engageS * v, Math.max(A.engageMin, A.engageM + A.engageMPerMs * v)) + A.tickS * v;

// the run in along headingDeg from (x, z), windMs the wind there now, in the worst case: at top speed the assist needs assistReachM
// to see the shore and her turning circle to turn; the line has keel-safe water (no hit to the assist's look) for both. The wind
// keeps her way up for the assist's look (minWindMs). Along the whole line to the hit every mark (a moored boat, a ball, a boulder
// with its radius) is clearM off it; where the assist may turn her (between its reach at the slowest and at top speed, short of
// the hit) every mark is clearM and her turning circle off. Then the assist's own bear-away, replayed (assistRun) from her top
// speed down to her slowest: keelHitM of water and clearM off every mark the whole way, until she is on her new heading. → true when
// it is safe
export function approachClear({ x, z, headingDeg, windFrom, windMs, depthAt, marks = [], K = APPROACH, T = TURNS }) {
  const w = worstCase(Math.abs(wrap180(headingDeg - windFrom)), T);
  if (!w || w.turnM == null || !depthAt || !(windMs >= w.minWindMs)) return false;
  const [fx, fz] = fwd(headingDeg), runM = assistReachM(w.v) + w.turnM;
  let hitM = null;
  for (let d = 0; d <= K.planM; d += K.stepM) if (!(depthAt(x + fx * d, z + fz * d) >= K.keelHitM)) { hitM = d; break; }
  if (hitM != null && hitM < runM) return false;
  const endM = hitM ?? K.planM;
  // where the assist may turn her: from its reach at the slowest way it sees (ASSIST.minSog) to its reach at top speed, short of the hit
  let reachLo = Infinity, reachHi = 0;
  for (let v = ASSIST.minSog; v <= w.v + 1e-6; v += 0.1) { const r = assistReachM(v); reachLo = Math.min(reachLo, r); reachHi = Math.max(reachHi, r); }
  const t0 = hitM == null ? null : Math.max(0, hitM - reachHi), t1 = hitM == null ? null : hitM - reachLo;
  for (const m of marks) {
    const dx = m[0] - x, dz = m[1] - z, along = dx * fx + dz * fz, side = Math.abs(dx * fz - dz * fx), r = m[2] ?? 0;
    if (along >= -K.clearM && along <= endM && side < K.clearM + r) return false;
    if (t0 != null) {
      const a = Math.max(t0, Math.min(t1, along)), gap = Math.hypot(along - a, side);
      if (gap < K.clearM + r + w.turnM) return false;
    }
  }
  // then the bear-away itself, as the assist will steer it, at her top speed, three quarters and half of it, and her slowest (her way
  // sets where the assist turns her and what it picks)
  const near = marks.filter((m) => Math.hypot(m[0] - x, m[1] - z) <= endM + 400);
  return [w.v, w.v * 0.75, w.v * 0.5, K.slowSog].every((v) => assistRun({ x, z, headingDeg, windFrom, v, lagS: w.lagS, depthAt, marks: near, K, T }).ok);
}

// the existing shallow-water assist's bear-away, replayed: its own code (ShoalAssist, its look and its choice) on a boat that keeps
// v m/s, holds on lagS after each new heading (the turn's lag, TURNS), then turns at the assist's own rate. From (x, z) on headingDeg, the wind FROM windFrom, until afterS past the assist letting go (at most maxS) → { ok, minDepth,
// minMark, engagedS, releasedS, upwind }; ok: every point in keelHitM of water and clearM (plus a radius) off every mark, let go
// in time (or never needed in maxS: the opening's own end), and every heading the assist takes one she can hold and turn from in any wind (TURNS: a turning circle at that angle;
// closer to the wind, in a blow she rounds up, slows, and the assist's hold drags on into whatever is there: Zephyr Cove at 12 m/s)
export function assistRun({ x, z, headingDeg, windFrom, v, lagS = 0, depthAt, marks = [], K = APPROACH, T = TURNS }) {
  const DEG = Math.PI / 180, A = new ShoalAssist({ depthAt, predict }), dt = K.dtS;
  const s = { x, z, heading: headingDeg * DEG, u: v, v: 0, sog: v, cog: headingDeg * DEG }, rate = Math.min(ASSIST.turnMax, ASSIST.turnPerMs * v);
  let minDepth = Infinity, minMark = Infinity, engagedS = null, releasedS = null, target = null, upwind = false, turnAt = 0;
  for (let i = 0, n = Math.round((K.maxS + K.finishS) / dt); i < n; i++) {
    const t = i * dt;
    if (t >= K.maxS && engagedS == null) break;   // nothing in maxS: the opening's own end
    const out = A.update(s, dt, { enabled: true, steering: false, windFrom: windFrom * DEG });
    if (out.engaged) {
      if (out.heading !== target && worstCase(Math.abs(wrap180(out.heading / DEG - windFrom)), T)?.turnM == null) { upwind = true; break; }
      if (out.heading !== target) turnAt = t + lagS;
      target = out.heading; engagedS ??= t;
    } else if (engagedS != null && releasedS == null) { releasedS = t; target = null; }
    if (releasedS != null && t > releasedS + K.afterS) break;
    if (target != null && t >= turnAt) { const d = Math.atan2(Math.sin(target - s.heading), Math.cos(target - s.heading)); s.heading += Math.max(-rate * dt, Math.min(rate * dt, d)); s.cog = s.heading; }
    s.x += Math.sin(s.heading) * v * dt; s.z -= Math.cos(s.heading) * v * dt;
    minDepth = Math.min(minDepth, depthAt(s.x, s.z));
    for (const m of marks) { const g = Math.hypot(m[0] - s.x, m[1] - s.z) - (m[2] ?? 0); if (g < minMark) minMark = g; }
    if (minDepth < K.keelHitM || minMark < K.clearM) break;
  }
  return { ok: !upwind && minDepth >= K.keelHitM && minMark >= K.clearM && (releasedS != null || engagedS == null), minDepth, minMark, engagedS, releasedS, upwind };
}

// birthPose's approachOk for a row: approachVet({ depthAt, marks, windMsAt, on })(row) → (headingDeg, windFrom) → bool, or null
// while on() is false (the shallow-water assist off: nothing bears her away, so the reach rule). windMsAt(x, z): the wind's speed
// there now, m/s
export const approachVet = ({ depthAt, marks = [], windMsAt, on = () => true, K = APPROACH }) => (row) => {
  if (!on()) return null;
  const windMs = windMsAt(row.x, row.z);
  return (h, w) => approachClear({ x: row.x, z: row.z, headingDeg: h, windFrom: w, windMs, depthAt, marks, K });
};

// The opening as main.js runs it: the start's camera (sim/birthCam.js) and the approach, and the player's input over both. Any input
// (a drag, a zoom, another view, a hand on her: the helm, a sheet, a winch, a driver such as NAV or the pilots) yields the camera at
// once; a hand ends the approach. The assist's bear-away ends it too, and eases the opening shot out while she turns.
// The sim runs under the home card: an approach borne away there (before anyone saw it) is stale, and the page's entry puts her back
// on the start, silently (main.js 'lakeshore:entered'), so the player's first look is the approach.
//   const O = createOpening({ B, cam, viewK })   O.set(pose)   O.step(hands) → null | 'hand' | 'assist' | 'timeout'
//   O.approaching (heading in now), O.ended (why the last one ended), O.stale() → bool
export function createOpening({ B, cam, viewK = () => 0, maxS = 300 } = {}) {
  let on = false, t0 = 0, ended = null, seen = B?.handCount ?? 0;
  const end = (why) => { on = false; ended = why; return why; };
  return {
    get approaching() { return on; },
    get ended() { return ended; },
    set(pose) { on = !!B && pose?.rule === 'approach'; t0 = B?.t ?? 0; ended = null; },
    step(h = {}) {
      if (!B) return null;
      const n = B.handCount, moved = n !== seen; seen = n;
      if (!cam.active && !on) return null;
      const hand = moved || !!B.driven || !!h.steer || !!h.pull || !!(h.trim && Object.values(h.trim).some(Boolean));
      const look = !!(h.orbit && (h.orbit[0] || h.orbit[1])) || (!!h.zoom && h.zoom !== 1) || viewK() > 0;
      if (hand || look) cam.yieldTo();   // the camera is the player's now
      if (!on) return null;
      if (hand) return end('hand');
      if (B.shoalEngaged) { cam.done(); return end('assist'); }   // borne away: the opening shot eases out while she turns
      if (B.t - t0 > maxS) return end('timeout');
      return null;
    },
    stale: () => ended === 'assist' || ended === 'timeout',
  };
}
