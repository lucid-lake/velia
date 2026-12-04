// The assisted moor: slow and within MOOR_ASSIST.reachM of a free mooring ball (from the bow) or a pier (from the hull), MOOR (the
// cockpit's switch, the M key, a phone's MOOR button) has the crew bring her in. The sails come down, the engine starts and she creeps
// the last metres at a crawl on the throttle and the helm (the real engine, prop walk and windage: the harbour pilot's way, sim/sailHome.js),
// then the tackle's own moor() picks up the pennant or tieUp() makes the lines fast (src/sim/boat/tackle.js: one physics). Cheat on
// where (the crew's reach: MOOR_V2's 6 m hook, DOCK_V2's 3 m lines that haul her in), never on motion. Any hand on the helm, a sheet or a
// winch, a lever move or the engine's or the sails' switch stops it at once; so do a race, Cruise and Tessie (the page stops it). It
// refuses with a reason the skipper says: 'far' (nothing in reach), 'fast' (over slowMs), 'blocked' (no clear water to it: another hull,
// a ball, the shallows), 'race', 'mode', 'held' (already on a ball, a pier or the anchor). A way in is checked at the start (every 2 m
// of it: the depth under her keel, MOOR_ASSIST.clearM from every other hull and ball, and clear of the piers); on the way she stops if
// the water ahead is too shallow or another hull is too near (her bow's path lookS ahead).
// Pure: no DOM, no GPU (v2/tests/moor-assist.test.mjs drives it in node on v2's boat).
//   const A = createMoorAssist({ B, sea, depthAt, others: moorObstacles({ … }), say, race, busy })
//   A.offer() → { ok, kind: 'ball' | 'pier' | null, why, d }   (each frame: the MOOR lamp, the phone's button)   A.plan(): start()'s way in, dry
//   A.start() → { ok, why, kind }   A.tick(dt) each frame before the boat's step (sea.pre calls it)   A.stop(why)
//   A.state: 'idle' | 'prep' | 'in' | 'stop' | 'done' | 'taken' | 'gave'; A.running; A.kind; A.why
import { pursue, bearing } from './sailOut.js';
import { pierDistance } from '../../src/sim/boat/tackle.js';

const DEG = Math.PI / 180;
const DOCK_REACH = 2.5;   // m off the face's line past which a stop is short of the crew's lines (DOCK_V2.tieM 3 from the hull)
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const MOOR_ASSIST = Object.freeze({
  reachM: 25,            // m: a free ball from the bow, or a pier from the hull, this near (and slow): MOOR lights, the crew brings her in
  slowMs: 1.6,           // m/s (about 3 kn): faster, "Too fast to pick up"
  crawlMs: 0.9,          // m/s: the creep's top speed (under 2 kn)
  finalMs: 0.3, finalK: 0.12,   // the last metres: m/s per m to go, at least finalMs
  brakeMs2: 0.08,        // m/s² the lever astern takes off her way (her stopping distance: u² / 2 brakeMs2)
  ballStopM: 2.5,        // m from the bow to the ball where her way comes off (the crew's hook reaches 6 m: MOOR_V2.pickM)
  runDeg: 50, upFromM: 8, sideM: 7, lightMs: 1.5,   // the ball's way in: round below it when straight in runs within runDeg of downwind (lightMs of wind or more)
  pickMs: 0.35,          // m/s of way ahead (her drift across apart): the crew picks it up only this slow, so she stops short of the ball on her own way (the tackle allows 0.8)
  standM: 0.9,           // m between her side and the pier's face where she stops (the crew's lines take her in: DOCK_V2.tieM)
  runM: 10,              // m of straight run along the face's line before the spot (on it, slowing)
  joinDeg: 40,           // the most she crosses toward the face's line while she joins it
  turnM: 20,             // m of the face it takes her to turn round (a turn of π: her turning circle at a crawl)
  lineLookM: 8,          // m: the look ahead along the face's line (the join's curve)
  finalDeg: 12,          // the run in along the pier: at most this far off the face's line
  tieDeg: 8,             // the lines go on only with her this near parallel to the face
  lookM: 5,              // m: the pursuit's look ahead
  clearM: 1.5,           // m kept from any other hull or ball (her side to theirs)
  keelM: 1.6, depthMarginM: 0.5,   // her fin keel and the water kept under it
  pierMarginM: 0.4,      // m kept from any pier's edge on the way in (her side), the stop's own pier apart at the end
  lookS: 3,              // s: the bow's path ahead checked for shallows and hulls on the way
  stopS: 20,             // s stopped without being made fast: the crew gives up
  tries: 2, backMs: -0.5,   // stopped short of the face: astern along it at backMs and in again, this many times
  timeoutS: 120,         // s in all before the crew gives up
  kLever: 0.7, baseLever: 0.2, maxLever: 0.6, brakeLever: -0.45, nudge: 0.22,
  turnLever: 0.5,        // a burst ahead while she turns toward a ball well off her bow (the prop wash on the rudder: a tighter turn)
});
// the moor's skipper lines (v2/ui/seamanship.js MOOR_NOTES holds the words): a refusal's why → its note id
export const MOOR_WHY_NOTE = Object.freeze({ far: 'moorFar', fast: 'moorFast', blocked: 'moorBlocked', race: 'moorRace', mode: 'moorMode', held: 'moorHeld' });

// the other hulls and balls round a point for the assist (main.js): the moored fleet's (while it is drawn), the Boat Camp's balls, the boats at
// anchor. → (x, z, r) => [{ x, z, r }]
export function moorObstacles({ fleetOn = () => false, mooredBodies = null, balls = [], anchored = () => [] } = {}) {
  const pool = [];
  return (x, z, r) => {
    const out = [];
    if (fleetOn() && mooredBodies) for (const e of mooredBodies.near(x, z, r, pool)) out.push({ x: e.x, z: e.z, r: e.r });
    for (const b of balls) if (Math.hypot(b.x - x, b.z - z) < r) out.push({ x: b.x, z: b.z, r: 0.4 });
    for (const a of anchored()) if (a.at && Math.hypot(a.at[0] - x, a.at[1] - z) < r) out.push({ x: a.at[0], z: a.at[1], r: 5 });
    return out;
  };
}

// busy(): another hand has her (Cruise, Tessie, a pilot, a driver): MOOR refuses ('mode'); race(): a race runs ('race')
// say(id): a line (the seamanship's skipper by default); it sets sea.moorAssist (MOOR's action reads it) and sea.pre ticks it
export function createMoorAssist({ B, sea, depthAt = () => 10, others = () => [], say = (id) => sea.hooks?.say?.(id, ''), race = () => false, busy = () => false, S = MOOR_ASSIST } = {}) {
  const HULL = B.dims?.HULL ?? { loa: 8.64, beam: 3.15 };
  const eng = sea.engine, halfB = HULL.beam / 2, halfL = HULL.loa / 2;
  const st = () => B.phys.state;
  const tk = () => sea.tackle;
  let state = 'idle', why = null, kind = null, t = 0, startT = 0, stopT = 0, lever = 0, hands = 0, furl = 0, engOn = false, assistWas = null;
  let ball = null, route = null, wp = 0, final = null, tries = 0, blockedBy = null;   // blockedBy: what stopped her on the way ('shallow' | 'hull' | 'pier')   // final: { x, z, dir (heading, rad), n: [nx, nz] toward the boat, pier }
  const bowXZ = (s) => [s.x + Math.sin(s.heading) * (halfL - 0.2), s.z - Math.cos(s.heading) * (halfL - 0.2)];
  const deep = (x, z) => depthAt(x, z) >= S.keelM + S.depthMarginM;
  // the hulls and balls round a point (never the ball she goes for): [{ x, z, r }]
  const near = (x, z, r) => (others(x, z, r) ?? []).filter((o) => !(ball && Math.hypot(o.x - ball.x, o.z - ball.z) < 0.8));
  const clearOf = (x, z, rad, list) => list.every((o) => Math.hypot(o.x - x, o.z - z) - o.r >= rad);
  // the structures near a point: every one (the obstacles: piers, fingers, breakwaters), or those she can lie alongside (tie: no breakwater, no gangway)
  const piersNear = (x, z, r, tie = false) => (tk().piers ?? []).filter((p) => (!tie || (p.kind !== 'breakwater' && p.kind !== 'gangway')) && pierDistance(p, x, z).d < r);
  // a straight leg sampled every 2 m: deep enough, clear of other hulls and balls, clear of the piers (except the one she goes to, at the end)
  function legClear(a, b, list, piers, endPier = null) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 2));
    for (let i = 0; i <= n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, z = a[1] + (b[1] - a[1]) * i / n;
      if (!deep(x, z) || !clearOf(x, z, halfB + S.clearM, list)) return false;
      for (const p of piers) if (p !== endPier && pierDistance(p, x, z).d < halfB + S.pierMarginM) return false;
    }
    return true;
  }
  const mine = () => { lever = eng.lever; hands = B.handCount ?? 0; furl = sea.furlWant; engOn = !!eng.on; };
  const touched = () => (B.handCount ?? 0) !== hands || Math.abs(eng.lever - lever) > 1e-9 || !!eng.on !== engOn || sea.furlWant !== furl;
  const setLever = (v) => { if (Math.abs(v) >= eng.P.detent && !eng.on) eng.start(); eng.setLever(v); };
  const steerTo = (h) => { if (assistWas == null) assistWas = !!B.assists?.pilot; B.pilotHolds = true; B.holdCourse(h); };
  function handBack() {
    B.pilotHolds = false;
    if (assistWas != null) { const h = B.holdHeading; B.setPilot(assistWas); if (assistWas && h != null) B.holdCourse(h); }
    assistWas = null;
  }

  // what MOOR would do now (pure but for the tackle's reads): the nearest of a free ball in reach of the bow and a pier in reach of the hull
  function offer() {
    const s = st(), T = tk();
    if (race()) return { ok: false, kind: null, why: 'race' };
    if (busy() || B.driven) return { ok: false, kind: null, why: 'mode' };
    if (T.mode !== 'free' || sea.berthed) return { ok: false, kind: null, why: 'held' };
    const nb = T.nearestBall(s), bd = nb?.d ?? Infinity, pd = T.state.pierGap ?? Infinity;
    const k = bd <= S.reachM && bd <= pd + 5 ? 'ball' : pd <= S.reachM ? 'pier' : null;   // a ball beside a pier: the ball
    if (!k) return { ok: false, kind: null, why: 'far', d: Math.min(bd, pd) };
    if ((s.sog ?? 0) > S.slowMs) return { ok: false, kind: k, why: 'fast', d: k === 'ball' ? bd : pd };
    return { ok: true, kind: k, why: null, d: k === 'ball' ? bd : pd };
  }
  // the ball's way in: straight from her centre to the ball (the bow's last metres to it), clear and deep
  // the ball's way in: straight at it, unless that runs her down onto it before the wind (the way in within runDeg of downwind, in more
  // than lightMs of wind): then round below it first (upFromM downwind and sideM to her side of it), so the last of it is near head to wind
  // and she stops on her own way. Each leg clear and deep
  function planBall(s, b) {
    const list = near(s.x, s.z, S.reachM + 30), solid = piersNear(s.x, s.z, S.reachM + 30);
    const from = s.heading + (s.trueWind?.angle ?? 0), wx = -Math.sin(from), wz = Math.cos(from);   // the wind's way (downwind), unit
    const dx = b.x - s.x, dz = b.z - s.z, L = Math.hypot(dx, dz) || 1, down = (dx * wx + dz * wz) / L;
    const run = (s.trueWind?.speed ?? 0) >= S.lightMs && down > Math.cos(S.runDeg * DEG);
    const sd = (s.x - b.x) * -wz + (s.z - b.z) * wx >= 0 ? 1 : -1;   // her side of the wind's line through the ball
    const ex = b.x + wx * S.upFromM - wz * sd * S.sideM, ez = b.z + wz * S.upFromM + wx * sd * S.sideM;
    const R = run ? [[s.x, s.z], [ex, ez], [b.x, b.z]] : [[s.x, s.z], [b.x, b.z]];
    for (let i = 0; i < R.length - 1; i++) if (!legClear(R[i], R[i + 1], list, solid)) return run ? planBallDirect(s, b, list, solid) : null;
    return { route: R };
  }
  const planBallDirect = (s, b, list, solid) => (legClear([s.x, s.z], [b.x, b.z], list, solid) ? { route: [[s.x, s.z], [b.x, b.z]] } : null);
  // a pier's spot alongside: her centre standM off the face (both headings along it, every 2 m), deep and clear of hulls; she joins the
  // face's line from where she is (the line followed with a look ahead, at most joinDeg across it) and runs along it to the spot, so the
  // spot lies at least the run she needs ahead of her along the face; the cheapest by its distance from that and the turn it takes.
  // → { route, final } or null
  function planPier(s) {
    const piers = piersNear(s.x, s.z, S.reachM + HULL.loa, true), solid = piersNear(s.x, s.z, S.reachM + HULL.loa + 20), list = near(s.x, s.z, S.reachM + 40);
    let best = null;
    for (const p of piers) {
      const ax = p.a[0], az = p.a[1], ux0 = p.b[0] - ax, uz0 = p.b[1] - az, len = Math.hypot(ux0, uz0);
      if (len < HULL.loa * 0.7) continue;   // too short to lie alongside
      const ux = ux0 / len, uz = uz0 / len, nx0 = -uz, nz0 = ux;
      const side = (s.x - ax) * nx0 + (s.z - az) * nz0 >= 0 ? 1 : -1, nx = nx0 * side, nz = nz0 * side;
      const off = p.half + halfB + S.standM, m = Math.min(halfL + 0.5, len / 2);
      const lat0 = (s.x - ax) * nx + (s.z - az) * nz - off, at0 = (s.x - ax) * ux + (s.z - az) * uz;
      for (const sgn of [1, -1]) {
        const dx = ux * sgn, dz = uz * sgn, dirH = Math.atan2(dx, -dz);
        const turn = Math.abs(wrap(dirH - s.heading));
        const need = S.runM + Math.abs(lat0) / Math.tan(S.joinDeg * DEG) + turn / Math.PI * S.turnM;   // the run she needs to be on the line and slow
        for (let a = m; a <= len - m + 1e-6; a += 2) {
          const run = (a - at0) * sgn;
          if (run < need * 0.4) continue;
          const qx = ax + ux * a + nx * off, qz = az + uz * a + nz * off;
          let ok = true;
          for (const f of [-0.36, -0.12, 0.12, 0.36]) {   // her hull at the spot: deep, clear of other hulls and of every other structure
            const cx = qx + dx * f * HULL.loa, cz = qz + dz * f * HULL.loa;
            if (!deep(cx, cz) || !clearOf(cx, cz, halfB + 0.3, list) || solid.some((o) => o !== p && pierDistance(o, cx, cz).d < halfB + 0.3)) { ok = false; break; }
          }
          if (!ok) continue;
          const cost = Math.abs(run - need) + 8 * turn;
          if (best && cost >= best.cost) continue;
          // the way: a point on the line where she joins it, then the spot; both legs clear (the face's own pier apart on the second)
          const jx = ax + ux * (a - sgn * Math.max(0, run - Math.abs(lat0) / Math.tan(S.joinDeg * DEG))) + nx * off, jz = az + uz * (a - sgn * Math.max(0, run - Math.abs(lat0) / Math.tan(S.joinDeg * DEG))) + nz * off;
          const R = [[s.x, s.z], [jx, jz], [qx, qz]];
          if (!legClear(R[0], R[1], list, solid, p) || !legClear(R[1], R[2], list, solid, p)) continue;
          best = { cost, route: R, final: { x: qx, z: qz, dir: dirH, f: [dx, dz], n: [nx, nz], pier: p, off } };
        }
      }
    }
    return best;
  }
  // the bow's path lookS ahead (at least 4 m): too shallow, or another hull too near → stop
  function pathBlocked(s) {
    const L = Math.max(4, Math.max(0, s.u) * S.lookS), fx = Math.sin(s.heading), fz = -Math.cos(s.heading), [bx, bz] = bowXZ(s);
    const list = near(s.x, s.z, L + HULL.loa), piers = piersNear(bx, bz, L + 2);
    for (let d = 0; d <= L; d += 1) {
      const x = bx + fx * d, z = bz + fz * d;
      if (!deep(x, z)) return 'shallow';
      if (!clearOf(x, z, 0.6, list)) return 'hull';
      for (const p of piers) if (pierDistance(p, x, z).d < 0.3) return 'pier';
    }
    return null;
  }
  const speedLever = (s, want) => { const dv = want - s.u; return dv < -0.12 ? S.brakeLever : clamp(S.baseLever + S.kLever * dv, eng.P.detent + 0.02, S.maxLever); };
  function give(w) { if (!A.running) return; state = 'gave'; why = w; eng.setLever(0); handBack(); say(w === 'blocked' ? 'moorStopped' : 'moorMiss'); }
  function made() { state = 'done'; why = null; eng.setLever(0); handBack(); }

  const A = {
    get state() { return state; }, get why() { return why; }, get blockedBy() { return blockedBy; }, get kind() { return kind; }, get final() { return final; }, get ball() { return ball; }, get route() { return route; },
    get running() { return state === 'prep' || state === 'in' || state === 'stop' || state === 'back'; },
    offer,
    // would start() find a way in from here? (no state change: the page test's and the probe's dry run) → { ok, why, kind }
    plan() { const o = offer(); if (!o.ok) return { ok: false, why: o.why, kind: o.kind }; const s = st(); const p = o.kind === 'ball' ? planBall(s, tk().nearestBall(s).ball) : planPier(s); return { ok: !!p, why: p ? null : 'blocked', kind: o.kind, route: p?.route ?? null }; },
    start() {
      if (A.running) return { ok: false, why: 'busy', kind };
      const o = offer();
      if (!o.ok) { why = o.why; return { ok: false, why: o.why, kind: o.kind }; }
      const s = st();
      ball = null; final = null;
      let plan = null;
      if (o.kind === 'ball') { ball = tk().nearestBall(s).ball; plan = planBall(s, ball); } else plan = planPier(s);
      if (!plan) { why = 'blocked'; ball = null; return { ok: false, why: 'blocked', kind: o.kind }; }
      blockedBy = null; kind = o.kind; route = plan.route; final = plan.final ?? null; wp = 0; state = 'prep'; why = null; startT = t; stopT = 0; tries = 0;
      if (sea.furlWant < 0.5) sea.actions.sails();   // the sails down: she creeps in under engine
      if (!eng.on) eng.start();
      setLever(0); steerTo(s.heading);
      mine(); say(kind === 'ball' ? 'moorBall' : 'moorPier');
      return { ok: true, why: null, kind };
    },
    stop(w = 'hand') { if (!A.running) return false; state = 'taken'; why = w; handBack(); return true; },
    tick(dt) {
      t += dt;
      if (!A.running) return state;
      const T = tk(), s = st();
      if (T.mode === 'moored' || T.mode === 'docked') { made(); return state; }
      if (touched()) { A.stop('hand'); return state; }
      if (race() || busy() || B.driven) { A.stop('off'); return state; }   // a race, Cruise, Tessie, a pilot or AUTO took her
      if (t - startT > S.timeoutS) { give('time'); return state; }
      if (state === 'prep') {   // the engine starting (the sails come down as she goes): then under way
        steerTo(s.heading); setLever(0);
        if (eng.state === 'running') state = 'in';
        mine(); return state;
      }
      const blocked = state === 'in' ? pathBlocked(s) : null;
      if (blocked) { blockedBy = blocked; setLever(s.u > 0.05 ? S.brakeLever : 0); if (s.u <= 0.05) give('blocked'); mine(); return state; }
      if (kind === 'ball') {
        const [bx, bz] = bowXZ(s), d = Math.hypot(ball.x - bx, ball.z - bz);
        const m = T.canMoor(s);
        if (m.ok && Math.abs(s.u) <= S.pickMs) { T.moor(s); made(); return state; }   // in the hook's reach, her way all but off: the pennant aboard (she never runs over the ball)
        // along the way in (the turn below the ball first), the last metres straight at it
        const last = wp >= route.length - 2;
        const q = pursue(route, wp, s.x, s.z, S.lookM); wp = q.k;
        const aim = last ? [ball.x, ball.z] : q.p, hb = bearing(s.x, s.z, aim[0], aim[1]);
        steerTo(hb);
        const off = Math.abs(wrap(hb - s.heading));
        const togo = last ? d - S.ballStopM : d + 6;
        if (state === 'in' && togo < Math.max(0, s.u) ** 2 / (2 * S.brakeMs2) && off < 60 * DEG) { state = 'stop'; stopT = 0; }
        if (state === 'stop') {
          stopT += dt;
          // her way off by the ball; drifted off it: in again
          setLever(s.u > 0.25 ? S.brakeLever : s.u < -0.1 ? S.nudge : d > S.ballStopM + 1.5 ? S.nudge : 0);
          if (d > S.ballStopM + 8) state = 'in';
          if (stopT > S.stopS) give('time');
          mine(); return state;
        }
        // well off her bow: round slowly (the prop wash on the rudder turns her tighter than a glide)
        setLever(off > 70 * DEG ? (s.u > 0.8 ? 0 : S.turnLever) : speedLever(s, clamp(S.finalK * togo + S.finalMs, S.finalMs, S.crawlMs)));
        mine(); return state;
      }
      // the pier: onto the face's line and along it (the line followed with a look ahead), then the stop and the lines
      const F = final, togo = (F.x - s.x) * F.f[0] + (F.z - s.z) * F.f[1];
      const gap = T.state.pierGap ?? Infinity;
      const lat = (s.x - F.x) * F.n[0] + (s.z - F.z) * F.n[1];   // m off the face's line (+: out from the face)
      if (state === 'back') {   // a go-round: astern along the face's line until she has the run to come in again on it
        steerTo(F.dir);
        setLever(clamp(-0.3 + 0.8 * (S.backMs - s.u), -0.7, 0.4));
        if (togo >= S.runM + Math.abs(lat) / Math.tan(S.joinDeg * DEG)) state = 'in';
        mine(); return state;
      }
      if (state === 'stop' || togo < 0.4 + Math.max(0, s.u) ** 2 / (2 * S.brakeMs2)) {
        if (state !== 'stop') { state = 'stop'; stopT = 0; }
        stopT += dt;
        steerTo(F.dir);
        // her way off on the spot; still skewed to the face: a touch ahead with the helm over (the prop wash turns her) before the lines
        const skew = Math.abs(wrap(s.heading - F.dir));
        setLever(skew > S.tieDeg * DEG && togo > -3 ? (s.u > 0.35 ? 0 : S.nudge + 0.1) : s.u > 0.05 ? S.brakeLever : s.u < -0.08 ? S.nudge : togo > 1.2 ? S.nudge * 0.8 : togo < -1.2 ? -S.nudge * 0.8 : 0);
        const r = skew <= S.tieDeg * DEG ? T.canTie(s) : { ok: false };
        if (r.ok) { T.tieUp(s); made(); return state; }   // the crew's lines aboard: they take her in
        if (stopT > 2 && Math.abs(s.u) < 0.1 && lat > DOCK_REACH && tries < S.tries) { tries++; state = 'back'; mine(); return state; }   // short of the face: round again
        if (stopT > S.stopS) give('time');
        mine(); return state;
      }
      const across = clamp(Math.atan2(-lat, S.lineLookM), -S.joinDeg * DEG, S.joinDeg * DEG), lim = Math.abs(lat) < 2 ? S.finalDeg * DEG : S.joinDeg * DEG;
      const k = Math.tan(clamp(across, -lim, lim)), h = Math.atan2(F.f[0] + F.n[0] * k, -(F.f[1] + F.n[1] * k));
      steerTo(h);
      const off = Math.abs(wrap(h - s.heading));
      const want = clamp(S.finalK * togo, S.finalMs, S.crawlMs);
      setLever(off > 50 * DEG ? (s.u > 0.6 ? 0 : S.turnLever) : speedLever(s, want));
      if (gap < 0.05 && s.u > 0.4) setLever(S.brakeLever);   // touching the pier at speed: her way off
      mine(); return state;
    },
  };
  sea.moorAssist = A;
  return A;
}
