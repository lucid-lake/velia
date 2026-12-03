// A start's approach (a row's `approach`: sim/birthplace.js rule 'approach'): she is born heading in toward the shore's scene and
// keeps that heading until something bears her away. The shallow-water assist does it in play (src/sail/grounding.js); this guard
// is the floor under it, for a page where the assist is off or not mounted (a capture), and on a gentle shelf the assist reads late:
// water under safeM within guardM ahead (at least guardS of her speed) and nothing has turned her, the pilot takes the sailing heading
// (minOffDeg to maxOffDeg off the wind) with the most open water from where she is (to openM; the smallest turn among those open
// that far; pose.awayDeg, the reach rule's heading from the start, breaks a tie; with the pilot off it leaves her to the assist). Any hand
// on the helm, a sheet or a winch ends it at once, and so does the assist's own turn: from then she is the player's as ever.
// The moored boats and the mooring balls count as the shore does: one within markClearM of her line ahead turns her too.
//   const A = createBirthApproach({ B, depthAt, marks })   marks: [[x, z] …] (the moored fleet's rows, the balls)
//   A.set(pose)                          a new start's pose (rule 'approach' arms it; any other pose disarms it)
//   A.step({ hand, shoal })              each sim step: hand (a hand on her this step), shoal (the assist is turning her)
//                                        → null, or 'hand' | 'assist' | 'guard' | 'timeout' the step it ends
//   A.active, A.ended                    armed now; why the last one ended
// Pure: no DOM, no GPU, no Math.random, no wall clock.
import { landAhead, BIRTH } from './birthplace.js';

export const APPROACH = Object.freeze({ guardM: 30, guardS: 10, safeM: 3.5, markClearM: 20, sideM: 40, markNearM: 1000, openM: 300, stepDeg: 10, minOffDeg: 60, maxOffDeg: 150, maxS: 300 });

const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const norm360 = (d) => ((d % 360) + 360) % 360;

// the first mark within clearM of the line from (x, z) along headingDeg, out to probeM: its distance along, or Infinity
export function markAhead(x, z, headingDeg, marks, probeM, clearM) {
  const r = headingDeg * Math.PI / 180, fx = Math.sin(r), fz = -Math.cos(r);
  let best = Infinity;
  for (const [mx, mz] of marks) {
    const dx = mx - x, dz = mz - z, along = dx * fx + dz * fz;
    if (along <= 0 || along > probeM) continue;
    if (Math.abs(dx * fz - dz * fx) < clearM && along < best) best = along;
  }
  return best;
}

// the bear-away heading from (x, z): degrees. windFrom: the true wind's FROM, degrees; headingDeg: hers now
export function bearAwayHeading({ x, z, headingDeg, windFrom, awayDeg = null, depthAt, marks = [], K = APPROACH }) {
  const room = (h) => {
    const r = h * Math.PI / 180, fx = Math.sin(r), fz = -Math.cos(r), m = markAhead(x, z, h, marks, K.openM, K.markClearM);
    for (let d = 10; d <= K.openM; d += 10) if (d >= m || !(depthAt(x + fx * d, z + fz * d) >= K.safeM)) return d;
    return K.openM;
  };
  // the side she must not turn toward (her turn sweeps it): a mark or shoal water within sideM abeam, ahead of her stern
  const r0 = headingDeg * Math.PI / 180, fx0 = Math.sin(r0), fz0 = -Math.cos(r0), side = { 1: false, '-1': false };
  for (const [mx, mz] of marks) {
    const dx = mx - x, dz = mz - z, along = dx * fx0 + dz * fz0, lat = dx * fz0 - dz * fx0;
    if (along > -10 && along < K.sideM && Math.abs(lat) < K.sideM) side[lat < 0 ? 1 : -1] = true;
  }
  for (const sg of [1, -1]) { const ax = x - sg * fz0 * K.sideM * 0.6, az = z + sg * fx0 * K.sideM * 0.6; if (!(depthAt(ax, az) >= K.safeM)) side[sg] = true; }
  const both = side[1] && side[-1];
  let best = null;
  for (let off = K.minOffDeg; off <= K.maxOffDeg; off += K.stepDeg) for (const sg of [1, -1]) {
    const h = norm360(windFrom + sg * off), d = wrap180(h - headingDeg);
    if (!both && Math.abs(d) > 5 && side[d > 0 ? 1 : -1]) continue;
    const r = room(h), turn = Math.abs(wrap180(h - headingDeg)) + (awayDeg != null ? Math.abs(wrap180(h - awayDeg)) * 0.01 : 0);
    if (!best || r > best.r || (r === best.r && turn < best.turn)) best = { h, r, turn };
  }
  return best ? best.h : norm360(awayDeg ?? headingDeg + 90);
}

export function createBirthApproach({ B, depthAt, marks = [], K = APPROACH } = {}) {
  let near = [], on = false, away = null, t0 = 0, ended = null;
  const end = (why) => { on = false; ended = why; return why; };
  return {
    get active() { return on; },
    get ended() { return ended; },
    set(pose) {
      on = !!B && pose?.rule === 'approach' && Number.isFinite(pose.awayDeg); away = on ? pose.awayDeg : null; t0 = B?.t ?? 0; ended = null;
      near = on ? marks.filter(([x, z]) => Math.hypot(x - pose.x, z - pose.z) <= K.markNearM) : [];
    },
    step({ hand = false, shoal = false } = {}) {
      if (!on) return null;
      if (hand) return end('hand');
      if (shoal) return end('assist');
      if (B.t - t0 > K.maxS) return end('timeout');
      const s = B.phys.state, deg = (s.heading ?? 0) * 180 / Math.PI, probe = Math.max(K.guardM, K.guardS * (s.sog ?? 0));
      if ((depthAt && landAhead(s.x, s.z, deg, depthAt, { probeM: probe, stepM: 5, keelM: Math.max(BIRTH.keelM, K.safeM) })) || markAhead(s.x, s.z, deg, near, probe, K.markClearM) < Infinity) {
        const windFrom = deg + (s.trueWind?.angle ?? 0) * 180 / Math.PI;
        if (!B.assists?.pilot) return null;   // the pilot off (Setup): the guard cannot steer; the assist, or a hand, turns her
        B.holdCourse(bearAwayHeading({ x: s.x, z: s.z, headingDeg: deg, windFrom, awayDeg: away, depthAt, marks: near, K }) * Math.PI / 180);
        return end('guard');
      }
      return null;
    },
  };
}

// The opening as main.js runs it: the start's camera (sim/birthCam.js) and its approach, and the player's input over both. Any input
// (a drag, a zoom, another view, a hand on her) yields the camera at once; a hand (or a driver: NAV, the pilots) ends the approach;
// the approach's bear-away (the assist's or the guard's) eases the opening shot out.
// The sim runs under the home card: an approach that ended there (borne away before anyone saw it) is stale, and the page's entry puts
// her back on the start (main.js 'lakeshore:entered'), so the player's first look is the approach.
//   const O = createOpening({ B, cam, depthAt, marks, viewK })   O.set(pose)   O.step(hands)   O.stale() → bool
//   O.state → { cam, approach, ended, chase }
export function createOpening({ B, cam, depthAt, marks = [], viewK = () => 0 } = {}) {
  const approach = createBirthApproach({ B, depthAt, marks });
  let seen = B?.handCount ?? 0;
  return {
    approach,
    set(pose) { approach.set(pose); },
    step(h = {}) {
      if (!B) return;
      const n = B.handCount, moved = n !== seen; seen = n;
      if (!cam.active && !approach.active) return;
      const hand = moved || !!B.driven || !!h.steer || !!h.pull || !!(h.trim && Object.values(h.trim).some(Boolean));
      const look = !!(h.orbit && (h.orbit[0] || h.orbit[1])) || (!!h.zoom && h.zoom !== 1) || viewK() > 0;
      if (hand || look) cam.yieldTo();   // the camera is the player's now
      const end = approach.step({ hand, shoal: B.shoalEngaged });
      if (end === 'assist' || end === 'guard') cam.done();   // borne away: the opening shot eases out while she turns
    },
    stale: () => approach.ended === 'assist' || approach.ended === 'guard' || approach.ended === 'timeout',
    get state() { return { cam: cam.active, approach: approach.active, ended: approach.ended, chase: !!B?.follow?.chase }; },
  };
}
