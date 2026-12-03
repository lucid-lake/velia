// A start's approach (a row's `approach`: sim/birthplace.js rule 'approach'): she is born heading in toward the shore's scene and
// keeps that heading until something bears her away. It runs only with the shallow-water assist on (birthPose approach), and only on
// a heading whose bear-away is clean (approachClear, at birth). The assist bears her away in play (src/sail/grounding.js); this
// guard is the floor under it, for a page where the assist is not mounted (a capture) or is switched off on the way in, and on a
// gentle shelf the assist reads late: water under turnM within guardM ahead (at least guardS of her speed), a mark (a moored boat, a
// ball, a boulder with its radius) within markClearM of her line out to markProbeM (at least markProbeS of her speed), or the assist
// off, and nothing has turned her: the pilot takes the sailing heading (minOffDeg to maxOffDeg off the wind) scored on the swept
// turn (an arc of turnR from where she is: a mark or water under floorM on the arc loses to any clear arc), then the line beyond it
// (open water to deepM, then open to openM, then the least depth along it, then the smallest turn; pose.awayDeg, the reach rule's
// heading from the start, breaks a tie). With the pilot off it leaves her to the assist.
// After the bear-away (the assist's or the guard's) the opening keeps watching her course, once a turn has settled, every recheckS:
// water under floorM or a mark ahead turns her again. watchS after her last turn (the assist's turns count) with her line open to
// openM she is clear; with it not open a better line is taken, and with none better she is left on hers at maxWatchS. A shore row's
// reach start (no clean approach heading, or the assist off) holds its heading the same way until something is ahead, then is
// watched. maxS ends it all. Any hand on the helm, a sheet or a winch (or a driver: NAV, the pilots) ends it at once: from then she
// is the player's as ever.
//   const A = createBirthApproach({ B, depthAt, marks, assistOn })   marks: [[x, z] or [x, z, r] …] (the moored fleet's rows, the
//                                        balls, Sand Harbor's boulders with their radius); assistOn() → the shallow-water assist is on
//   A.set(pose)                          a new start's pose (rule 'approach' arms it; a shore row's reach pose arms the watch; any
//                                        other pose disarms it)
//   A.step({ hand, shoal })              each sim step: hand (a hand on her this step), shoal (the assist is turning her)
//                                        → null, or the step's event: 'assist' | 'guard' (the bear-away), 'hand' | 'clear' | 'timeout'
//                                        (the end)
//   A.active, A.ended, A.turned          armed now (heading in or watching); why the last one ended ('off': the assist switched off
//                                        with the pilot off too); what bore her away (or null)
//   A.phase, A.approaching               'in' | 'watch' | null; heading in on an approach (not a reach start)
// Pure: no DOM, no GPU, no Math.random, no wall clock.
import { landAhead, BIRTH } from './birthplace.js';

// the opening's marks: rows ({ x, z }: the moored fleet, the balls) and boulders ([x, y, z, r, …]: Sand Harbor's, render/places/
// sandHarborBoulders.js) whose tops reach the keel (y + r over −keelM), with their radius → [[x, z] or [x, z, r] …]
export const shoreMarks = (rows = [], boulders = [], keelM = BIRTH.keelM) => [...rows.map((r) => [r.x, r.z]), ...boulders.filter((b) => b[1] + b[3] > -keelM).map((b) => [b[0], b[2], b[3]])];
// the shallow-water assist on: Sail's own switch once mounted (src/sail/grounding.js), else the URL's ?shoal=, else Setup's row
export const assistOn = (grounding, flags = {}, settings = null) => (grounding ? !!grounding.on : flags.shoal != null ? String(flags.shoal) !== '0' : settings?.get?.('shoalAssist') !== false);

export const APPROACH = Object.freeze({ guardM: 30, guardS: 10, turnM: 4.2, floorM: 3.2, markClearM: 20, markProbeM: 60, markProbeS: 15,
  markNearM: 1000, openM: 300, deepM: 150, stepDeg: 10, minOffDeg: 60, maxOffDeg: 150, turnR: 30, arcStepDeg: 5, maxS: 300, watchS: 20,
  maxWatchS: 60, recheckS: 1, settleDeg: 12, minTurnDeg: 5, planM: 1500, planSog: Object.freeze([2, 4]) });

const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
const norm360 = (d) => ((d % 360) + 360) % 360;
const fwd = (deg) => { const r = deg * Math.PI / 180; return [Math.sin(r), -Math.cos(r)]; };

// the first mark within clearM (plus its radius) of the line from (x, z) along headingDeg, out to probeM: its distance along, or Infinity
export function markAhead(x, z, headingDeg, marks, probeM, clearM) {
  const [fx, fz] = fwd(headingDeg);
  let best = Infinity;
  for (const m of marks) {
    const dx = m[0] - x, dz = m[1] - z, along = dx * fx + dz * fz, c = clearM + (m[2] ?? 0);
    if (along <= 0 || along > probeM) continue;
    if (Math.abs(dx * fz - dz * fx) < c && along < best) best = along;
  }
  return best;
}

// the swept turn from (x, z, h0) to h1: an arc of radius R, sampled every arcStepDeg. → { x, z } where it ends, or null when a
// mark (within clearM) or water under floorM lies on it
export function sweptTurn(x, z, h0, h1, { depthAt, marks = [], K = APPROACH, clearM = K.markClearM }) {
  const d = wrap180(h1 - h0), n = Math.max(1, Math.ceil(Math.abs(d) / K.arcStepDeg)), dh = d / n, ds = K.turnR * Math.abs(dh) * Math.PI / 180;
  let px = x, pz = z;
  for (let i = 1; i <= n; i++) {
    const [fx, fz] = fwd(h0 + dh * (i - 0.5));
    px += fx * ds; pz += fz * ds;
    if (depthAt && !(depthAt(px, pz) >= K.floorM)) return null;
    for (const m of marks) if (Math.hypot(m[0] - px, m[1] - pz) < clearM + (m[2] ?? 0)) return null;
  }
  return { x: px, z: pz };
}

// where the swept turn ends, whatever lies on it
const arcEnd = (x, z, h0, h1, K) => sweptTurn(x, z, h0, h1, { depthAt: null, marks: [], K });
// the open water along h from (x, z): m, to openM (a mark within markClearM of the line, or water under floorM, stops it)
function roomAlong(x, z, h, depthAt, marks, K) {
  const [fx, fz] = fwd(h), m = markAhead(x, z, h, marks, K.openM, K.markClearM);
  for (let d = 10; d <= K.openM; d += 10) if (d >= m || (depthAt && !(depthAt(x + fx * d, z + fz * d) >= K.floorM))) return d;
  return K.openM;
}
// the least water along h's first deepM from (x, z), m (to 20, in half metres): on a wide shelf every line is open, the deepening one wins
function leastDepth(x, z, h, depthAt, K) {
  if (!depthAt) return 0;
  const [fx, fz] = fwd(h); let m = 20;
  for (let d = 10; d <= K.deepM; d += 10) m = Math.min(m, depthAt(x + fx * d, z + fz * d));
  return Math.floor(m * 2) / 2;
}

// the bear-away heading from (x, z): degrees. windFrom: the true wind's FROM, degrees; headingDeg: hers now
export function bearAwayHeading({ x, z, headingDeg, windFrom, awayDeg = null, depthAt, marks = [], K = APPROACH }) {
  // the swept turn first (a heading whose turn crosses a mark or shoal loses to any whose turn is clear), then the line beyond its
  // end: its open water (to deepM: past it, every open line is as good), then a line open all the way to openM, then its least
  // depth, then the smallest turn
  const score = (h) => {
    const e = sweptTurn(x, z, headingDeg, h, { depthAt, marks, K }), q = e ?? arcEnd(x, z, headingDeg, h, K);
    const r = roomAlong(q.x, q.z, h, depthAt, marks, K);   // a clear arc counts only with guardM open past it (a near-straight arc is short)
    return [e && r > K.guardM ? 1 : 0, Math.min(K.deepM, r), r >= K.openM ? 1 : 0, leastDepth(q.x, q.z, h, depthAt, K)];
  };
  const better = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] > b[i]; return false; };
  let best = null;
  for (let off = K.minOffDeg; off <= K.maxOffDeg; off += K.stepDeg) for (const sg of [1, -1]) {
    const h = norm360(windFrom + sg * off);
    const turn = Math.abs(wrap180(h - headingDeg)) + (awayDeg != null ? Math.abs(wrap180(h - awayDeg)) * 0.01 : 0), k = [...score(h), -turn];
    if (!best || better(k, best.k)) best = { h, k };
  }
  return best ? best.h : norm360(awayDeg ?? headingDeg + 90);
}

// the approach vetted at birth (birthPose's approachOk): she sails headingDeg from (x, z) to where the guard would turn her (water
// under turnM within its probe, or a mark within the mark probe, at planSog m/s each), and the bear-away there must be clean: its
// swept turn clear and its line open to openM. → true when it is (or nothing stops her within planM)
export function approachClear({ x, z, headingDeg, windFrom, depthAt, marks = [], K = APPROACH }) {
  const [fx, fz] = fwd(headingDeg), near = marks.filter((m) => Math.hypot(m[0] - x, m[1] - z) <= K.markNearM);
  for (const sog of K.planSog) {
    const probe = Math.max(K.guardM, K.guardS * sog), mp = Math.max(K.markProbeM, K.markProbeS * sog);
    for (let d = 0; d <= K.planM; d += 5) {
      const px = x + fx * d, pz = z + fz * d;
      if (depthAt && !(depthAt(px, pz) >= K.floorM)) return false;
      if (!(depthAt && landAhead(px, pz, headingDeg, depthAt, { probeM: probe, stepM: 5, keelM: K.turnM })) && markAhead(px, pz, headingDeg, near, mp, K.markClearM) === Infinity) continue;
      const h = bearAwayHeading({ x: px, z: pz, headingDeg, windFrom, depthAt, marks: near, K }), e = sweptTurn(px, pz, headingDeg, h, { depthAt, marks: near, K });
      if (!e || roomAlong(e.x, e.z, h, depthAt, near, K) < K.openM) return false;
      break;
    }
  }
  return true;
}

// birthPose's approachOk for a row (createBirthplaces' approachOk): approachVet({ depthAt, marks })(row) → (headingDeg, windFrom) → bool
export const approachVet = ({ depthAt, marks = [], K = APPROACH }) => (row) => (h, w) => approachClear({ x: row.x, z: row.z, headingDeg: h, windFrom: w, depthAt, marks, K });

export function createBirthApproach({ B, depthAt, marks = [], assistOn = () => true, K = APPROACH } = {}) {
  let near = [], phase = null, reach = false, away = null, t0 = 0, ended = null, turned = null, lastTurn = 0, lastCheck = -Infinity;
  const end = (why) => { phase = null; ended = why; return why; };
  // something ahead of her line now: water under keelM within the guard's probe, or a mark within the mark probe
  const blockedAhead = (s, deg, keelM) => {
    const sog = s.sog ?? 0, probe = Math.max(K.guardM, K.guardS * sog), mp = Math.max(K.markProbeM, K.markProbeS * sog);
    return (depthAt && landAhead(s.x, s.z, deg, depthAt, { probeM: probe, stepM: 5, keelM: Math.max(BIRTH.keelM, keelM) })) || markAhead(s.x, s.z, deg, near, mp, K.markClearM) < Infinity;
  };
  // → true when it set a new heading (minTurnDeg or more from her own; open: only one whose swept turn is clear and whose line is
  // open to openM)
  const turn = (s, deg, open = false) => {
    const windFrom = deg + (s.trueWind?.angle ?? 0) * 180 / Math.PI;
    const h = bearAwayHeading({ x: s.x, z: s.z, headingDeg: deg, windFrom, awayDeg: away, depthAt, marks: near, K });
    lastCheck = B.t;
    if (Math.abs(wrap180(h - deg)) < K.minTurnDeg) return false;
    if (open) { const e = sweptTurn(s.x, s.z, deg, h, { depthAt, marks: near, K }); if (!e || roomAlong(e.x, e.z, h, depthAt, near, K) < K.openM) return false; }
    B.holdCourse(h * Math.PI / 180); lastTurn = B.t;
    return true;
  };
  return {
    get active() { return phase != null; },
    get ended() { return ended; },
    get turned() { return turned; },
    get phase() { return phase; },
    get approaching() { return phase === 'in' && !reach; },   // heading in on the approach (not a shore row's reach start)
    set(pose) {
      const arm = !!B && (pose?.rule === 'approach' ? Number.isFinite(pose.awayDeg) : pose?.rule === 'reach' && !!pose.shore);
      phase = arm ? 'in' : null; reach = arm && pose.rule === 'reach';
      away = arm ? (pose.awayDeg ?? pose.headingDeg) : null; t0 = B?.t ?? 0; lastTurn = t0; lastCheck = -Infinity; ended = null; turned = null;
      near = arm ? marks.filter((m) => Math.hypot(m[0] - pose.x, m[1] - pose.z) <= K.markNearM) : [];
    },
    step({ hand = false, shoal = false } = {}) {
      if (!phase) return null;
      if (hand) return end('hand');
      if (B.t - t0 > K.maxS) return end('timeout');
      const s = B.phys.state, deg = (s.heading ?? 0) * 180 / Math.PI, pilot = !!B.assists?.pilot;
      if (phase === 'in') {
        if (shoal) { phase = 'watch'; turned = 'assist'; lastTurn = B.t; return 'assist'; }
        const off = !reach && !assistOn();   // the assist switched off on the way in: nothing else bears her away
        if (!off && !blockedAhead(s, deg, K.turnM)) return null;
        if (!pilot) return off ? end('off') : null;   // the pilot off (Setup): the guard cannot steer; the assist, or a hand, turns her
        turn(s, deg); lastTurn = B.t; phase = 'watch'; turned = 'guard';
        return 'guard';
      }
      // watching her course: the assist's own turn is the assist's; then the held heading's line
      if (shoal) { lastTurn = B.t; return null; }
      if (B.t - lastCheck < K.recheckS) return null;
      lastCheck = B.t;
      const held = B.holding != null ? B.holding * 180 / Math.PI : deg;
      if (Math.abs(wrap180(held - deg)) > K.settleDeg) return null;   // still turning: read her line once it has settled
      if (blockedAhead(s, deg, K.floorM) && pilot) turn(s, deg);
      // watchS after her last turn: her line open to openM, she is clear; else an open line (bearAwayHeading's, its turn clear and
      // open to openM) is taken, and with none she is left on hers at maxWatchS
      const quiet = B.t - lastTurn;
      if (quiet < K.watchS) return null;
      if (roomAlong(s.x, s.z, deg, depthAt, near, K) >= K.openM) return end('clear');
      if (pilot && turn(s, deg, true)) return null;
      return quiet >= K.maxWatchS ? end('clear') : null;
    },
  };
}

// The opening as main.js runs it: the start's camera (sim/birthCam.js) and its approach, and the player's input over both. Any input
// (a drag, a zoom, another view, a hand on her) yields the camera at once; a hand (or a driver: NAV, the pilots) ends the approach;
// the approach's bear-away (the assist's or the guard's) eases the opening shot out.
// The sim runs under the home card: an approach that ended there (borne away before anyone saw it) is stale, and the page's entry puts
// her back on the start (main.js 'lakeshore:entered'), so the player's first look is the approach.
//   const O = createOpening({ B, cam, depthAt, marks, viewK, assistOn })   O.set(pose)   O.step(hands)   O.stale() → bool
//   O.state → { cam, approach, ended, chase }
export function createOpening({ B, cam, depthAt, marks = [], viewK = () => 0, assistOn = () => true } = {}) {
  const approach = createBirthApproach({ B, depthAt, marks, assistOn });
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
    stale: () => approach.ended !== 'hand' && (approach.turned != null || approach.ended === 'timeout'),
    get state() { return { cam: cam.active, approach: approach.active, ended: approach.ended, chase: !!B?.follow?.chase }; },
  };
}
