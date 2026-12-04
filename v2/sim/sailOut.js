// The marina's way out (the harbour pilot): a berth start (Lakeside Marina, v2/sim/birthplace.js berth rows) casts off by itself after
// the arrival and the pilot motors her out along the marina's own route, through the gap in the wall to open water, with the
// throttle and the helm only (the lever through the seamanship's actions, the course through the boat's steady hands: B.holdCourse),
// as a player would: no teleport, the real engine, prop walk and windage. As a skipper does it: once she is clear of the wall's head
// with sea room (her hull SAIL_OUT.hoistClearM off every pier, clear water and no boat near on her course, the head-up and the reach),
// she heads up near the wind under engine at a slow way and the crew hoists the sails; with them up she bears away onto the reach an
// open-water start would take (birthPose: a reach clear of land for BIRTH.probeM), the engine stops and the player has her, as an
// open-water start begins (the crew's gennaker follows once the wind is aft: v2/sim/gennakerCrew.js). No room near the gap (a boat
// in the way, land or a wall on every head-up): she motors on and the old rule hands her over SAIL_OUT.openMinM out.
// Any hand on the helm, a sheet or a winch (B.handCount), a lever move or the engine's switch (not the pilot's own), or the sails'
// switch stops the pilot at once: the player has her as she is (in the basin with the engine running). Still tied up, the first
// throttle touch casts off as before and the pilot never starts. AUTO hands her back while she is still on the way out (resume()).
// Pure: no DOM, no GPU (v2/tests/sail-out.test.mjs drives it on the real pier file in node).
//   const P = createSailOut({ B, sea, route, windDeg: (x, z) => deg, depthAt, say })
//   P.tick(dt, { ready })   each frame before the boat's step (ready: Sail, the home card down, the arrival over)
//   P.stop(why) / P.resume()   P.state: 'armed' | 'astern' | 'turn' | 'out' | 'hoist' | 'reach' | 'done' | 'taken' | 'off'
//   boats() → [{ x, z }]: the other boats near (optional): the hoist waits while one is near her or on her way
//   P.hoistT: the sim time the crew began the hoist (null: not yet)
import { BIRTH } from './birthplace.js';
import { pierDistance } from '../../src/sim/boat/tackle.js';

const DEG = Math.PI / 180;
export const SAIL_OUT = Object.freeze({
  waitS: 2.0,            // s after the arrival before she casts off
  asternLever: -0.45,    // the cast-off's lever astern (out of N, past the detent: the seamanship's own start)
  asternMs: -0.6,        // m/s: the back-out's speed
  turnAtM: 11.5,         // m astern of the berth when the turn for the gap begins (her bow past the dock's head), a route with no turns table
  basinMs: 1.2,          // m/s ahead in the basin (under the skipper's 1.5 m/s "Slow.")
  outMs: 2.1,            // m/s outside the walls: the harbour's 5 mph within 600 ft of shore (2.24 m/s)
  turnMs: 0.4,           // m/s: while the course is more than turnDeg off, a burst ahead with the helm over under this, a touch astern over it
  turnDeg: 35, turnEndDeg: 35, burstLever: 0.55, brakeLever: -0.4,
  burstWindK: 0.06, burstMax: 0.9,
  aheadM: 3.0, aheadLatM: 1.8,   // a pier this far forward of her middle and this near her line is dead ahead (the shy lever brakes)
  crabMs: 0.3, crabDeg: 30, crabClearM: 6, upwindK: 0.4, upwindMaxM: 1.5, upwindWestM: 0.2,   // the gap's upwind side: m across per m/s of wind across it, at most upwindMaxM
      // the leeway allowance: over crabMs of way, up to crabDeg   // the burst's lever grows with the true wind over 2 m/s, to burstMax
  easyDeg: 12, easyLever: 0.55,   // still swinging onto the course: an easy hand on the lever
  shyM: 1.2, shyDeg: 35, shyLeverM: 0.5,  // a pier nearer than shyM: the course turned away from it, up to shyDeg
  lookM: 7,              // m: the pursuit's look-ahead along the route ahead
  openMinM: 150,         // m from the entrance before open water may count
  openMaxM: 600,         // past this the pilot hands over anyway (the reach as clear as the probe finds it)
  stuckMs: 0.12, stuckS: 15,   // m/s and s: no way on in the basin for this long, the pilot lets go
  calmS: 60,             // s after the hand-over a new player's lake stays calm (Tessie's first sighting and strikes wait: main.js)
  runMaxM: 1500,         // m: how far ahead the reach's open water is looked for
  reachDeg: 15,          // within this of the reach: the sails up, the engine off, the player's
  // the hoist as soon as she is clear (a skipper heads up near the wind under engine outside the mouth and the crew hoists at once)
  hoistFromM: 18,        // m from the entrance at least (out through the gap, past the wall's head)
  hoistClearM: 6,        // m: her hull's gap to every pier and wall at least this
  roomM: 45,             // m of clear water (depth over BIRTH.keelM, no pier within pierMarginM) ahead on her course, the head-up and the reach
  pierMarginM: 6,        // m: a pier or wall nearer than this to a course line ends its clear water
  boatM: 45,             // m: another boat this near her, or this near her course within roomM, holds the hoist
  upDeg: 30,             // the head-up: this far off the true wind (the main luffs as it goes up)
  upTolDeg: 60,          // within this of the head-up the crew starts the hoist (the wind on or forward of her beam: the main luffs, its sheet eased)
  upTurnMs: 1.6,         // m/s ahead while she turns for the head-up (the wash and her way on the rudder)
  hoistMs: 1.0,          // m/s ahead while the sails go up (steerage, the main luffing)
  upFurl: 0.1,           // the sails this nearly up: she bears away for the reach
  lookS: 0.25,           // s between the looks for sea room on the way out
  kLever: 0.6, baseLever: 0.22, maxLever: 0.75, maxOutLever: 1,   // outside the walls the whole lever if a headwind holds her under outMs
});

// Lakeside Marina's way out (world m: x east, z south; the plan v2/assets/towns/harbour.json), as a skipper takes a 28 ft sloop out
// of a 15 m basin: stern first. She backs along the north dock (her port side is to it) and, past its head, her stern swings to
// port (the prop walk helps), north through the gap between the dock's head and the freestanding wall, and out east of the wall's
// kinked head; outside, her stern swung east, she goes ahead north-west, north of the wall's head and west of the old pier's
// pilings (x 12898-12902 from z -599 north), and on to open water. astern: the stern's route; points: the route ahead (from where the
// back-out ends); entrance: the gap's middle; basin: the plan's enclosure (the basin's speed)
export const MARINA_ROUTE = Object.freeze({
  entrance: Object.freeze([12886.7, -568.1]),
  basin: Object.freeze([[12871.4, -542.4], [12884.1, -575.8], [12889.3, -560.4], [12928.8, -539.2], [12924.3, -525.7], [12902.4, -479.9], [12862.2, -496.7]]),
  // the turn by the wind (FROM degrees, m/s): back further and turn gently when the wind would lay her on the dock's head or the wall
  // while she turns slowly (north, south, a light westerly); turn as soon as the bow clears with the throttle up in a fresh westerly
  // (the wash beats the windage); else turn at the dock's head (v2/tests/sail-out.test.mjs sweeps 12 directions at 4, 7 and 9 m/s)
  turns: Object.freeze([
    Object.freeze({ from: 350, to: 20, turnAt: 14.5, burst: 0.55 }),
    Object.freeze({ from: 20, to: 170, turnAt: 11.5, burst: 0.55 }),
    Object.freeze({ from: 170, to: 195, turnAt: 14.5, burst: 0.55 }),
    Object.freeze({ from: 195, to: 350, maxMs: 5.5, turnAt: 14.5, burst: 0.55 }),
    Object.freeze({ from: 195, to: 350, minMs: 5.5, turnAt: 11.5, burst: 0.8 }),
  ]),
  gapPoints: 3,   // the first points (the basin and the gap) moved upwind in a cross wind
  points: Object.freeze([[12886.0, -561.0], [12886.3, -567.5], [12889.0, -575.0], [12893.0, -585.0], [12880.0, -620.0], [12820.0, -760.0], [12740.0, -950.0], [12640.0, -1180.0]].map((p) => Object.freeze(p))),
});

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const insidePoly = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
export const bearing = (x0, z0, x1, z1) => Math.atan2(x1 - x0, -(z1 - z0));
// pure pursuit on a polyline R from leg k: the leg the point (x, z) is on (the next once past a leg's end), and the point lookM
// further along R → { k, p, end } (end: past the last leg's end)
export function pursue(R, k, x, z, lookM) {
  while (k < R.length - 2) {
    const a = R[k], b = R[k + 1], lx = b[0] - a[0], lz = b[1] - a[1];
    if (((x - a[0]) * lx + (z - a[1]) * lz) / (lx * lx + lz * lz) >= 1) k++; else break;
  }
  const a0 = R[k], b0 = R[k + 1], lx0 = b0[0] - a0[0], lz0 = b0[1] - a0[1], L0 = Math.hypot(lx0, lz0) || 1;
  const t0 = ((x - a0[0]) * lx0 + (z - a0[1]) * lz0) / L0;
  let along = clamp(t0, 0, L0) + lookM, j = k, p = null;
  while (j < R.length - 1) {
    const a = R[j], b = R[j + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (along <= L) { p = [a[0] + (b[0] - a[0]) * along / L, a[1] + (b[1] - a[1]) * along / L]; break; }
    along -= L; j++;
  }
  return { k, p: p ?? R[R.length - 1], end: k === R.length - 2 && t0 >= L0 };
}

// the side of her the nearest pier lies on (+1 starboard, −1 port), and its gap (m), from the tackle's own contact pass
export function pierSide(tk, s) {
  const p = tk.nearPier;
  if (!p) return { side: 0, gap: Infinity };
  const ax = p.a[0], az = p.a[1], ux = p.b[0] - ax, uz = p.b[1] - az, L2 = ux * ux + uz * uz || 1;
  const t = Math.max(0, Math.min(1, ((s.x - ax) * ux + (s.z - az) * uz) / L2)), mx = ax + ux * t - s.x, mz = az + uz * t - s.z;
  const lat = mx * Math.cos(s.heading) + mz * Math.sin(s.heading);
  return { side: lat >= 0 ? 1 : -1, lat, along: mx * Math.sin(s.heading) - mz * Math.cos(s.heading), gap: tk.pierGap };
}

// the turn for a wind (FROM degrees, m/s) from the route's table: { turnAt (m astern of the berth), burst (the turn's lever) }
export function turnFor(route, fromDeg, ms, S = SAIL_OUT) {
  const d = ((fromDeg % 360) + 360) % 360;
  for (const r of route.turns ?? []) {
    const inArc = r.from <= r.to ? d >= r.from && d < r.to : d >= r.from || d < r.to;
    if (inArc && ms >= (r.minMs ?? 0) && ms < (r.maxMs ?? Infinity)) return { turnAt: r.turnAt, burst: r.burst };
  }
  return { turnAt: S.turnAtM, burst: S.burstLever };
}

export function createSailOut({ B, sea, route = MARINA_ROUTE, windDeg = () => 270, depthAt = null, say = () => {}, boats = null, S = SAIL_OUT } = {}) {
  const eng = sea.engine;
  let pts = route.points, turnAt = S.turnAtM, burstBase = S.burstLever;   // the way out, and the turn's place and throttle (set by the wind at the cast-off)
  let state = 'armed', stuckT = 0, why = null, waitT = 0, wp = 0, berth0 = null, lever = 0, hands = 0, furl = 0, engOn = false, assistWas = null, reach = null, t = 0, startT = null, doneT = null, said = false, hoistT = null, upH = null, upReach = null, lookT = 0;
  // the piers and walls near the way out (within openMaxM of the entrance), once: the hoist's clear-water lines read them
  const piersNear = (sea.tackle?.piers ?? []).filter((p) => pierDistance(p, route.entrance[0], route.entrance[1]).d < S.openMaxM);
  const st = () => B.phys.state;
  const mine = () => { lever = eng.lever; hands = B.handCount ?? 0; furl = sea.furlWant; engOn = !!eng.on; };
  const setLever = (v) => { if (Math.abs(v) >= eng.P.detent && !eng.on) eng.start(); eng.setLever(v); };
  const steerTo = (h) => { if (assistWas == null) assistWas = !!B.assists?.pilot; B.pilotHolds = true; B.holdCourse(h); };
  // the player's own input since the pilot's last frame: a hand on the helm or a sheet, the lever, the engine's switch, the sails'
  const touched = () => (B.handCount ?? 0) !== hands || Math.abs(eng.lever - lever) > 1e-9 || !!eng.on !== engOn || sea.furlWant !== furl;
  // a skipper's eye: within shyM of a pier, the course turned away from it (shyDeg at the touch, none at shyM)
  // the bow near it: the bow turned away; the stern near it: the stern turned away (the helm toward it)
  const shy = (s) => { const q = pierSide(sea.tackle.state, s); return q.gap < S.shyM ? (q.along >= 0 ? -1 : 1) * q.side * S.shyDeg * DEG * (1 - Math.max(0, q.gap) / S.shyM) : 0; };
  // and the lever: the bow near it, way off (astern); the stern near it, a burst ahead to carry her clear; else null (the pilot's own)
  // more throttle for the turn in a stronger wind (the wash over the rudder beats the windage)
  const burst = (s) => clamp(burstBase + S.burstWindK * Math.max(0, (s.trueWind?.speed ?? 0) - 2), burstBase, S.burstMax);
  // (the pier dead ahead of her bow only: one beside the bow is passed with way on, the helm turning her off it)
  const shyLever = (s) => { const q = pierSide(sea.tackle.state, s); if (!(q.gap < S.shyLeverM)) return null; if (q.along >= S.aheadM && Math.abs(q.lat) < S.aheadLatM) return S.brakeLever; return q.along <= -S.aheadM ? burst(s) : null; };   // alongside (beside her middle): the pilot's own lever
  // the crab: in a cross wind she steers for her course over the ground (her leeway taken off), never more than crabDeg
  const crab = (s) => {
    if (inBasin() || !((s.sog ?? 0) > S.crabMs) || !Number.isFinite(s.cog)) return 0;
    const c = clamp(wrap(s.heading - s.cog), -S.crabDeg * DEG, S.crabDeg * DEG), q = pierSide(sea.tackle.state, s);
    return q.gap > S.crabClearM || Math.sign(c) === -q.side ? c : 0;   // near a wall, only a crab that turns her away from it
  };
  const inBasin = () => insidePoly(route.basin, st().x, st().z);
  const fromEntrance = () => Math.hypot(st().x - route.entrance[0], st().z - route.entrance[1]);
  // the reach an open-water start would take here (birthplace.js: BIRTH.offDeg off the wind, either tack), or null while neither has
  // BIRTH.probeM of open water ahead: of the two, the one with the longer run of open water (a skipper heads for the open lake)
  const runOf = (x, z, h) => { const fx = Math.sin(h), fz = -Math.cos(h); for (let d = BIRTH.probeStepM; d <= S.runMaxM; d += BIRTH.probeStepM) if (!waterAt(x + fx * d, z + fz * d)) return d - BIRTH.probeStepM; return S.runMaxM; };
  // her hull's gap to the nearest of those (m): five points along her centreline, less half her beam (the hoist's check, not contact)
  const gapNear = (s) => {
    const H = B.dims?.HULL ?? { loa: 8.6, beam: 2.9 }, fx = Math.sin(s.heading), fz = -Math.cos(s.heading);
    let m = Infinity;
    for (const k of [-0.5, -0.25, 0, 0.25, 0.5]) { const x = s.x + fx * k * H.loa, z = s.z + fz * k * H.loa; for (const p of piersNear) m = Math.min(m, pierDistance(p, x, z).d); }
    return m - H.beam / 2;
  };
  // open water at (x, z): deep enough for her keel and no pier or wall within pierMarginM
  const waterAt = (x, z) => (!depthAt || depthAt(x, z) >= BIRTH.keelM) && piersNear.every((p) => pierDistance(p, x, z).d >= S.pierMarginM);
  // roomM of open water along heading h from her (every 3 m), and no other boat within boatM of that line
  const others = () => (boats ? boats() ?? [] : []);
  const roomOn = (s, h, list) => {
    const fx = Math.sin(h), fz = -Math.cos(h);
    for (let d = 3; d <= S.roomM; d += 3) if (!waterAt(s.x + fx * d, s.z + fz * d)) return false;
    for (const b of list) { const rx = b.x - s.x, rz = b.z - s.z, al = clamp(rx * fx + rz * fz, 0, S.roomM); if (Math.hypot(rx - fx * al, rz - fz * al) < S.boatM) return false; }
    return true;
  };
  // the head-up for the hoist and the reach after it, on one tack (upDeg and BIRTH.offDeg off the true wind on the same side: she bears
  // away onto it, never tacks through the wind), the tack nearer her heading first; or null while she has no sea room yet: out of the
  // basin, hoistFromM from the entrance, hoistClearM off every pier, no boat near, room ahead, on the head-up and on the reach
  const headUp = () => {
    const s = st();
    if (inBasin() || fromEntrance() < S.hoistFromM) return null;
    if (gapNear(s) < S.hoistClearM) return null;
    const list = others();
    if (list.some((b) => Math.hypot(b.x - s.x, b.z - s.z) < S.boatM)) return null;
    if (!roomOn(s, s.heading, list)) return null;
    const W = windDeg(s.x, s.z) * DEG;
    const tacks = [-1, 1].map((k) => ({ up: wrap(W + k * S.upDeg * DEG), reach: wrap(W + k * BIRTH.offDeg * DEG) })).sort((a, b) => Math.abs(wrap(a.up - s.heading)) - Math.abs(wrap(b.up - s.heading)));
    for (const q of tacks) if (roomOn(s, q.up, list) && roomOn(s, q.reach, list) && runOf(s.x, s.z, q.reach) >= BIRTH.probeM) return q;
    return null;
  };
  const reachHere = (force = false) => {
    const s = st(), W = windDeg(s.x, s.z) * DEG, a = W - BIRTH.offDeg * DEG, b = W + BIRTH.offDeg * DEG, ra = runOf(s.x, s.z, a), rb = runOf(s.x, s.z, b);
    const [h, run] = ra >= rb ? [a, ra] : [b, rb];
    return run >= BIRTH.probeM || force ? wrap(h) : null;
  };
  function handBack() {
    B.pilotHolds = false;
    if (assistWas != null) { const h = B.holdHeading; B.setPilot(assistWas); if (assistWas && h != null) B.holdCourse(h); }
    assistWas = null;
  }
  const P = {
    get state() { return state; }, get waypoint() { return wp; }, get running() { return ['astern', 'turn', 'out', 'hoist', 'reach'].includes(state); },
    // the pilot has her, or casts off in a moment (armed in the slip): the first sail's intro waits for her (v2/ui/sail.js introHold),
    // so the cast-off's own line never cuts it short a moment after it shows
    get holding() { return state === 'armed' || P.running; },
    get startT() { return startT; }, get doneT() { return doneT; }, get reach() { return reach; }, get hoistT() { return hoistT; },
    // AUTO can hand her back to the pilot while she is still on the way out (not once she has the reach)
    get canResume() { return state === 'taken' && !reach && fromEntrance() < S.openMaxM; },
    stop(w = 'hand') { if (!P.running && state !== 'armed') return false; const was = state; state = w === 'off' ? 'off' : 'taken'; why = w; if (was !== 'armed') handBack(); return true; },
    get why() { return why; },   // the last stop: 'hand' (the player\'s input), 'auto' (AUTO pressed), 'stuck', 'off'
    resume() {
      if (!P.canResume) return false;
      // the nearest waypoint still ahead of her: the first whose bearing is within 100 degrees of the way to the next
      const s = st(); let best = wp;
      for (let i = wp; i < pts.length - 1; i++) { const p = pts[i]; if (Math.hypot(p[0] - s.x, p[1] - s.z) < Math.hypot(pts[best][0] - s.x, pts[best][1] - s.z)) best = i; }
      wp = best; state = inBasin() ? 'turn' : 'out'; why = null; stuckT = 0; mine(); return true;
    },
    tick(dt, { ready = true } = {}) {
      t += dt;
      if (state === 'armed') {
        if (!sea.berthed && sea.tackle.mode !== 'docked') { state = 'off'; why = 'hand'; return state; }   // cast off by the player (a throttle touch): no pilot
        if ((B.handCount ?? 0) !== hands || sea.furlWant !== furl) { state = 'off'; why = 'hand'; return state; }   // a hand on the helm, a sheet or the sails while tied up: hers
        if (sea.tackle.mode !== 'docked') return state;   // held in the slip until the piers are in
        if (!ready) { waitT = 0; return state; }
        waitT += dt;
        if (waitT < S.waitS) return state;
        // cast off: the lever astern out of N (the seamanship's own: "Lines off.", the engine starts as for a player's touch)
        const s = st();
        berth0 = { x: s.x, z: s.z, heading: s.heading };
        // the turn by the wind (a skipper's call, the route's own table): where she turns and how much throttle the turn takes
        const t0 = turnFor(route, windDeg(s.x, s.z), s.trueWind?.speed ?? 0, S);
        turnAt = t0.turnAt; burstBase = t0.burst;
        // the upwind side of the gap: its first points moved across into the wind (east-west), so a cross wind sets her onto its middle
        const wto = (windDeg(s.x, s.z) + 180) * DEG, wx = (s.trueWind?.speed ?? 0) * Math.sin(wto), dx = clamp(-S.upwindK * wx, -S.upwindWestM, S.upwindMaxM);   // less to the west: the wall is nearer that side than the dock's head
        pts = route.points.map((p, i) => (i < (route.gapPoints ?? 0) ? [p[0] + dx, p[1]] : p)); wp = 0;
        state = 'astern'; startT = t;   // running first: the cast-off's own "Lines off." is held back for the pilot's line
        sea.actions.lever(S.asternLever);
        steerTo(s.heading);
        mine();
        if (!said) { said = true; say('pilotOut'); }
        return state;
      }
      if (!P.running) return state;
      if (touched()) { P.stop('hand'); return state; }
      const s = st();
      // pinned (a strong wind on her against a pier, no way on for stuckS): the pilot lets go and she is the player's as she lies
      stuckT = (state === 'turn' || state === 'out') && inBasin() && (s.sog ?? 0) < S.stuckMs ? stuckT + dt : 0;
      if (stuckT > S.stuckS) { P.stop('stuck'); say('pilotStuck'); return state; }   // said: she is the player's, pinned, and how out
      if (state === 'astern') {
        // straight back along the dock (the berth's heading held), at asternMs
        const back = -((s.x - berth0.x) * Math.sin(berth0.heading) - (s.z - berth0.z) * Math.cos(berth0.heading));
        steerTo(berth0.heading);
        setLever(clamp(-0.3 + 0.8 * (S.asternMs - s.u), -0.7, 0.5));   // a wind from ahead speeding her astern: the lever ahead to hold her to it
        if (back >= turnAt) state = 'turn';
        mine(); return state;
      }
      if (state === 'turn') {
        // her bow past the dock's head: the helm hard over for the gap and a burst ahead while she still has sternway (the wash
        // over the rudder swings her bow to port as her way astern carries her clear of the dock's head), then ahead on the way out
        const R = pts, h = bearing(s.x, s.z, R[1][0], R[1][1]), off = Math.abs(wrap(h - s.heading)) / DEG;
        steerTo(h + shy(s) + crab(s));
        setLever(shyLever(s) ?? (s.u > S.turnMs ? S.brakeLever : burst(s)));
        if (off < S.turnEndDeg) { state = 'out'; wp = 0; }   // pointing out before she gathers way (way on while she still turns carries her onto the dock's head)
        mine(); return state;
      }
      if (state === 'out') {
        const q = pursue(pts, wp, s.x, s.z, S.lookM); wp = q.k;
        const h = bearing(s.x, s.z, q.p[0], q.p[1]), off = Math.abs(wrap(h - s.heading)) / DEG;
        steerTo(h + shy(s) + crab(s));
        // a turn: bursts ahead with the helm over (the wash over the rudder turns her at little way), else a steady speed
        const sl = shyLever(s);
        if (sl != null) setLever(sl);
        else if (off > S.turnDeg && inBasin()) setLever(s.u > S.turnMs ? S.brakeLever : burst(s));   // outside, way on: the helm turns her (a headwind blows a slow bow off)
        else { const want = inBasin() ? S.basinMs : S.outMs; setLever(clamp(S.baseLever + S.kLever * (want - Math.max(0, s.u)) + (want - S.basinMs) * 0.25, eng.P.detent + 0.02, off > S.easyDeg && inBasin() ? S.easyLever : inBasin() ? S.maxLever : S.maxOutLever)); }
        const far = fromEntrance();
        lookT -= dt;   // the skipper looks round for sea room four times a second
        if (hoistT == null && lookT <= 0 && !inBasin()) { lookT = S.lookS; const q = headUp(); if (q != null) { upH = q.up; upReach = q.reach; state = 'hoist'; mine(); return state; } }
        // the sails up (the hoist done, no reach clear yet) or openMinM out (no room for the hoist near the gap): onto the reach
        if (far >= S.openMinM || (hoistT != null && (s.furl ?? 1) < S.upFurl)) { const r = reachHere(far >= S.openMaxM || wp >= pts.length - 2); if (r != null) { reach = r; state = 'reach'; } }
        mine(); return state;
      }
      if (state === 'hoist') {
        // head up near the wind at a slow way under engine; within upTolDeg the crew hoists; the sails up, she bears away for the reach
        steerTo(upH + shy(s));
        const off = Math.abs(wrap(upH - s.heading)) / DEG, sl = shyLever(s);
        // way on through the turn (the rudder bites), slow once she points up
        const want = off > S.upTolDeg ? S.upTurnMs : S.hoistMs;
        setLever(sl ?? clamp(S.baseLever + S.kLever * (want - Math.max(0, s.u)), eng.P.detent + 0.02, S.maxLever));
        if (hoistT == null) {
          const list = others();
          // the room gone before the halyard is touched (a boat closing, the wind shifted onto a wall): a fresh pick, or on along the way out
          if (list.some((b) => Math.hypot(b.x - s.x, b.z - s.z) < S.boatM) || !roomOn(s, upH, list)) { const q = headUp(); if (q == null) { state = 'out'; mine(); return state; } upH = q.up; upReach = q.reach; }
          if (off < S.upTolDeg) { if (sea.furlWant > 0.5) sea.actions.sails(); hoistT = t; }
        }
        if (hoistT != null && (s.furl ?? 1) < S.upFurl) {
          // the sails up: bear away onto the reach on her tack (still clear), else the reach an open-water start would take here
          const r = runOf(s.x, s.z, upReach) >= BIRTH.probeM ? upReach : reachHere(fromEntrance() >= S.openMaxM);
          if (r != null) { reach = r; state = 'reach'; }
          else state = 'out';   // no reach clear here yet: on along the way out with the sails up, onto the reach once one is
        }
        mine(); return state;
      }
      if (state === 'reach') {
        steerTo(reach);
        setLever(clamp(S.baseLever + S.kLever * (S.outMs - Math.max(0, s.u)), eng.P.detent + 0.02, S.maxLever));
        if (Math.abs(wrap(reach - s.heading)) / DEG < S.reachDeg) {
          // the normal condition of an open-water start: the sails up, the engine off, on the reach; the player's
          if (sea.furlWant > 0.5) sea.actions.sails();
          eng.setLever(0); eng.stop();
          B.holdCourse(reach);
          if (B.hand) B.hand.sheet = null;   // the crew's trim, as a fresh start's
          handBack();
          state = 'done'; doneT = t;
        }
        mine(); return state;
      }
      return state;
    },
  };
  // while she runs the skipper's row carries the pilot's one line only (the seamanship's own lines held back: sim/seamanship.js hush)
  sea.hush = (id) => P.running && id !== 'pilotOut';   // (pilotStuck is said once it has let go)
  sea.pilots.push(() => P.running);
  mine();   // the hands as they are now: only a change from here is the player's
  return P;
}
