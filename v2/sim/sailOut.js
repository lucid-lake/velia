// The marina's way out (the harbour pilot): a berth start (Lakeside Marina, v2/sim/birthplace.js berth rows) casts off by itself after
// the arrival and the pilot motors her out along the marina's own route, through the gap in the wall to open water, with the
// throttle and the helm only (the lever through the seamanship's actions, the course through the boat's steady hands: B.holdCourse),
// as a player would: no teleport, the real engine, prop walk and windage. Out there, once an open-water start would be valid by
// the birthplace rules (birthPose: a reach clear of land for BIRTH.probeM), she turns onto that reach, the sails go up, the engine
// stops and the player has her, as an open-water start begins.
// Any hand on the helm, a sheet or a winch (B.handCount), a lever move or the engine's switch (not the pilot's own), or the sails'
// switch stops the pilot at once: the player has her as she is (in the basin with the engine running). Still tied up, the first
// throttle touch casts off as before and the pilot never starts. AUTO hands her back while she is still on the way out (resume()).
// Pure: no DOM, no GPU (v2/tests/sail-out.test.mjs drives it on the real pier file in node).
//   const P = createSailOut({ B, sea, route, windDeg: (x, z) => deg, depthAt, say })
//   P.tick(dt, { ready })   each frame before the boat's step (ready: Sail, the home card down, the arrival over)
//   P.stop(why) / P.resume()   P.state: 'armed' | 'astern' | 'turn' | 'out' | 'reach' | 'done' | 'taken' | 'off'
import { birthPose, BIRTH } from './birthplace.js';

const DEG = Math.PI / 180;
export const SAIL_OUT = Object.freeze({
  waitS: 2.0,            // s after the arrival before she casts off
  asternLever: -0.45,    // the cast-off's lever astern (out of N, past the detent: the seamanship's own start)
  asternMs: -0.6,        // m/s: the back-out's speed
  turnAtM: 11.5,           // m astern of the berth when the turn for the gap begins (her bow past the dock's head)
  turnWindK: 0.6, turnWindMaxM: 2,   // m later per m/s of wind toward the dock's head, at most turnWindMaxM
  basinMs: 1.2,          // m/s ahead in the basin (under the skipper's 1.5 m/s "Slow.")
  outMs: 2.1,            // m/s outside the walls: the harbour's 5 mph within 600 ft of shore (2.24 m/s)
  turnMs: 0.4,           // m/s: while the course is more than turnDeg off, a burst ahead with the helm over under this, a touch astern over it
  turnDeg: 35, burstLever: 0.55, brakeLever: -0.4,
  easyDeg: 12, easyLever: 0.55,   // still swinging onto the course: an easy hand on the lever
  shyM: 1.2, shyDeg: 35, shyLeverM: 0.5,  // a pier nearer than shyM: the course turned away from it, up to shyDeg
  lookM: 7,              // m: the pursuit's look-ahead along the route ahead
  openMinM: 150,         // m from the entrance before open water may count
  openMaxM: 600,         // past this the pilot hands over anyway (the reach as clear as the probe finds it)
  stuckMs: 0.12, stuckS: 15,   // m/s and s: no way on in the basin for this long, the pilot lets go
  reachDeg: 15,          // within this of the reach: the sails up, the engine off, the player's
  kLever: 0.6, baseLever: 0.22, maxLever: 0.75,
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
  points: Object.freeze([[12883.8, -561.0], [12884.8, -567.0], [12889.0, -575.0], [12893.0, -585.0], [12880.0, -620.0], [12820.0, -760.0], [12740.0, -950.0], [12640.0, -1180.0]].map((p) => Object.freeze(p))),
});

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const insidePoly = (poly, x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, zi] = poly[i], [xj, zj] = poly[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
const bearing = (x0, z0, x1, z1) => Math.atan2(x1 - x0, -(z1 - z0));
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
function pierSide(tk, s) {
  const p = tk.nearPier;
  if (!p) return { side: 0, gap: Infinity };
  const ax = p.a[0], az = p.a[1], ux = p.b[0] - ax, uz = p.b[1] - az, L2 = ux * ux + uz * uz || 1;
  const t = Math.max(0, Math.min(1, ((s.x - ax) * ux + (s.z - az) * uz) / L2)), mx = ax + ux * t - s.x, mz = az + uz * t - s.z;
  return { side: mx * Math.cos(s.heading) + mz * Math.sin(s.heading) >= 0 ? 1 : -1, along: mx * Math.sin(s.heading) - mz * Math.cos(s.heading), gap: tk.pierGap };
}

export function createSailOut({ B, sea, route = MARINA_ROUTE, windDeg = () => 270, depthAt = null, say = () => {}, S = SAIL_OUT } = {}) {
  const eng = sea.engine;
  let state = 'armed', stuckT = 0, why = null, waitT = 0, wp = 0, berth0 = null, lever = 0, hands = 0, furl = 0, engOn = false, assistWas = null, reach = null, t = 0, startT = null, doneT = null, said = false;
  const st = () => B.phys.state;
  const mine = () => { lever = eng.lever; hands = B.handCount ?? 0; furl = sea.furlWant; engOn = !!eng.on; };
  const setLever = (v) => { if (Math.abs(v) >= eng.P.detent && !eng.on) eng.start(); eng.setLever(v); };
  const steerTo = (h) => { if (assistWas == null) assistWas = !!B.assists?.pilot; B.holdCourse(h); };
  // the player's own input since the pilot's last frame: a hand on the helm or a sheet, the lever, the engine's switch, the sails'
  const touched = () => (B.handCount ?? 0) !== hands || Math.abs(eng.lever - lever) > 1e-9 || !!eng.on !== engOn || sea.furlWant !== furl;
  // a skipper's eye: within shyM of a pier, the course turned away from it (shyDeg at the touch, none at shyM)
  // the bow near it: the bow turned away; the stern near it: the stern turned away (the helm toward it)
  const shy = (s) => { const q = pierSide(sea.tackle.state, s); return q.gap < S.shyM ? (q.along >= 0 ? -1 : 1) * q.side * S.shyDeg * DEG * (1 - Math.max(0, q.gap) / S.shyM) : 0; };
  // and the lever: the bow near it, way off (astern); the stern near it, a burst ahead to carry her clear; else null (the pilot's own)
  const shyLever = (s) => { const q = pierSide(sea.tackle.state, s); return q.gap < S.shyLeverM ? (q.along >= 0 ? S.brakeLever : S.burstLever) : null; };
  const inBasin = () => insidePoly(route.basin, st().x, st().z);
  const fromEntrance = () => Math.hypot(st().x - route.entrance[0], st().z - route.entrance[1]);
  // the reach an open-water start would take here, or null while the probe finds land on both (birthplace.js birthPose)
  const reachHere = (force = false) => {
    const s = st(), p = birthPose({ id: 'pilot', x: s.x, z: s.z }, { windDeg: windDeg(s.x, s.z), depthAt });
    return p.blocked && !force ? null : p.headingDeg * DEG;
  };
  function handBack() {
    if (assistWas != null) { const h = B.holdHeading; B.setPilot(assistWas); if (assistWas && h != null) B.holdCourse(h); }
    assistWas = null;
  }
  const P = {
    get state() { return state; }, get waypoint() { return wp; }, get running() { return ['astern', 'turn', 'out', 'reach'].includes(state); },
    get startT() { return startT; }, get doneT() { return doneT; }, get reach() { return reach; },
    // AUTO can hand her back to the pilot while she is still on the way out (not once she has the reach)
    get canResume() { return state === 'taken' && !reach && fromEntrance() < S.openMaxM; },
    stop(w = 'hand') { if (!P.running && state !== 'armed') return false; const was = state; state = w === 'off' ? 'off' : 'taken'; why = w; if (was !== 'armed') handBack(); return true; },
    get why() { return why; },   // the last stop: 'hand' (the player\'s input), 'auto' (AUTO pressed), 'stuck', 'off'
    resume() {
      if (!P.canResume) return false;
      // the nearest waypoint still ahead of her: the first whose bearing is within 100 degrees of the way to the next
      const s = st(); let best = wp;
      for (let i = wp; i < route.points.length - 1; i++) { const p = route.points[i]; if (Math.hypot(p[0] - s.x, p[1] - s.z) < Math.hypot(route.points[best][0] - s.x, route.points[best][1] - s.z)) best = i; }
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
      if (stuckT > S.stuckS) { P.stop('stuck'); return state; }
      if (state === 'astern') {
        // straight back along the dock (the berth's heading held), at asternMs
        const back = -((s.x - berth0.x) * Math.sin(berth0.heading) - (s.z - berth0.z) * Math.cos(berth0.heading));
        steerTo(berth0.heading);
        setLever(clamp(-0.3 + 0.8 * (S.asternMs - Math.min(0, s.u)), -0.7, -eng.P.detent - 0.02));
        // a wind pushing her toward the dock's head (along her way astern) turns her later, further from it
        const tw = s.trueWind ?? { speed: 0, angle: 0 }, to = s.heading + (tw.angle ?? 0) + Math.PI;
        const push = (tw.speed ?? 0) * (Math.sin(to) * Math.sin(berth0.heading) - Math.cos(to) * Math.cos(berth0.heading));   // m/s of wind toward her bow's way (onto the dock's head)
        if (back >= S.turnAtM + clamp(push * S.turnWindK, 0, S.turnWindMaxM)) state = 'turn';
        mine(); return state;
      }
      if (state === 'turn') {
        // her bow past the dock's head: the helm hard over for the gap and a burst ahead while she still has sternway (the wash
        // over the rudder swings her bow to port as her way astern carries her clear of the dock's head), then ahead on the way out
        const R = route.points, h = bearing(s.x, s.z, R[1][0], R[1][1]), off = Math.abs(wrap(h - s.heading)) / DEG;
        steerTo(h + shy(s));
        setLever(shyLever(s) ?? (s.u > S.turnMs ? S.brakeLever : S.burstLever));
        if (off < S.turnDeg) { state = 'out'; wp = 0; }
        mine(); return state;
      }
      if (state === 'out') {
        const q = pursue(route.points, wp, s.x, s.z, S.lookM); wp = q.k;
        const h = bearing(s.x, s.z, q.p[0], q.p[1]), off = Math.abs(wrap(h - s.heading)) / DEG;
        steerTo(h + shy(s));
        // a turn: bursts ahead with the helm over (the wash over the rudder turns her at little way), else a steady speed
        const sl = shyLever(s);
        if (sl != null) setLever(sl);
        else if (off > S.turnDeg) setLever(s.u > S.turnMs ? S.brakeLever : S.burstLever);
        else { const want = inBasin() ? S.basinMs : S.outMs; setLever(clamp(S.baseLever + S.kLever * (want - Math.max(0, s.u)) + (want - S.basinMs) * 0.25, eng.P.detent + 0.02, off > S.easyDeg ? S.easyLever : S.maxLever)); }
        const far = fromEntrance();
        if (far >= S.openMinM) { const r = reachHere(far >= S.openMaxM || wp >= route.points.length - 2); if (r != null) { reach = r; state = 'reach'; } }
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
  sea.hush = (id) => P.running && id !== 'pilotOut';
  mine();   // the hands as they are now: only a change from here is the player's
  return P;
}
