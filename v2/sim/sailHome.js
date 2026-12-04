// The harbour pilot home (slim docking): "Sail here" to Lakeside Marina brings her in by herself, the sail-out the other way round. Outside
// she drops the sails and starts the engine, motors in along the marina's route through the gap at the harbour's speed, turns along the
// north dock and comes alongside her home berth, slowing to a stop on it; the docked rule (v2/sim/berthMark.js createDockRule, main.js)
// then makes her fast and rates the docking. The throttle and the helm only (the lever through the engine, the course through the
// boat's steady hands), as a player would: the real engine, prop walk and windage. Any hand on the helm, a sheet or a winch, a lever
// move or the engine's or the sails' switch stops it at once (the player has her as she is).
// Pure: no DOM, no GPU (v2/tests/sail-home.test.mjs drives it on the real pier file in node).
//   const H = createSailHome({ B, sea, route, say })   H.start() (from up to SAIL_HOME.maxM of the entrance) → bool
//   H.tick(dt)   each frame before the boat's step     H.stop(why)   H.state: 'idle' | 'prep' | 'in' | 'stop' | 'wait' | 'done' | 'waiting' | 'taken'
// Over SAIL_HOME.maxWindMs of true wind at her berth (windMsAt: the wind she will feel in the basin, sheltered by its breakwater:
// v2/sim/shelter.js; without it the wind where she is) the pilot brings her only to the spot outside the gap, head to wind, and hands her
// over (state 'waiting'): the sweep (v2/tests/slow/sail-home.slow.mjs, sheltered, the real bed) docks every direction at 6 and 9 m/s of lake wind
import { MARINA_ROUTE, pursue, pierSide, insidePoly, bearing } from './sailOut.js';

const DEG = Math.PI / 180;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const SAIL_HOME = Object.freeze({
  maxM: 1500,            // m from the entrance the pilot takes her from (further: NAV to the staging point first: sail.js)
  outMs: 2.1,            // m/s outside the walls (the harbour's 5 mph within 600 ft of shore)
  basinMs: 0.8,          // m/s in the basin
  turnInMs: 0.6,         // m/s through the turn in the basin's east end
  finalK: 0.1,           // the last leg along the dock: m/s per m still to go (≥ finalMinMs, ≤ basinMs)
  finalMinMs: 0.3,
  finalDeg: 12,          // along the dock, at most this far off its line
  leadM: 8, leadDeg: 7,  // the last leadM: her head leadDeg off the dock (the stop's prop walk swings it back in)
  stopLever: -0.16,      // the lever astern for the stop (a light hand: the prop walk astern swings her head as it bites)
  stopM: 0.5,            // m short of the berth's middle she takes her way off (the lever astern), plus her stopping distance
  brakeMs2: 0.07,        // m/s² the lever astern takes off her way (her stopping distance: u² / 2 brakeMs2)
  holdM: 0.3,            // stopped further than this from it: a nudge ahead or astern
  turnMs: 0.4, turnDeg: 35, burstLever: 0.6, brakeLever: -0.4, burstWindK: 0.05, burstMax: 0.9,
  lookM: 6, finalLookM: 5,
  shyM: 1.2, shyDeg: 30,
  kLever: 0.6, baseLever: 0.2, maxLever: 0.75, maxOutLever: 1,
  waitS: 12,             // s head to wind at the waiting spot before she is the player's
  maxWindMs: 4.5,          // m/s of true wind: over it she is brought only to the waiting spot outside the gap (the sweep's honest line)
  waitAt: Object.freeze([12880.0, -620.0]), waitM: 12,   // that spot, and how near counts as there
  stopS: 15,             // s at the berth without the crew making her fast: she goes round again
  offM: 1.6,             // m off the dock while stopping: blown off, she goes round again
  tries: 2,              // the go-rounds before the pilot lets go
  backMs: -0.5, backM: 11,   // a go-round: astern along the dock at this speed until this far short of the berth, then in again
  retryInM: 0.5,         // each go-round brings her in this much nearer the dock
  offshoreK: 0.25, offshoreMaxM: 1,   // a wind blowing her off the dock: her line in, m per m/s of it across the dock (at most offshoreMaxM)
});
// her home: the north dock's alongside berth (src/waters/tahoe-emerald.json harbour row), and the way in: the way out's points reversed
// to the gap, a turn to port just inside it round the dock's head, then east along the dock on the start's own heading, port side to,
// on the berth's line set 0.3 m in toward the dock so she lies against the dock. All of it in 3.9-6.9 m of water on the real bed (the
// south level: the basin's shallow east end, 1.4-2.1 m under a 1.6 m keel, is never used). Her head leads a touch toward the dock for
// the stop: the prop walk astern swings her stern to port, onto the dock, and her head out
export const HOME_ROUTE = Object.freeze({
  berth: Object.freeze({ x: 12897.15, z: -552.81, headingDeg: 118.22 }),   // she lies on it heading east, as she starts the day
  points: Object.freeze([[12740.0, -950.0], [12820.0, -760.0], [12880.0, -620.0], [12893.0, -585.0], [12890.5, -574.0], [12884.5, -562.5], [12889.36, -557.33], [12893.77, -554.97], [12897.29, -553.07]].map((p) => Object.freeze(p))),
  turnFrom: 3,           // from here (13 m short of the gap) she slows for the turn inside it (turnInMs)
  finalFrom: 6,          // from here the leg runs along the dock (the final speed, the stop)
  sideToDock: -1,        // the dock on her port side (−1; starboard +1)
  leadDeg: -2,           // her head's lead off the dock's line for the stop, degrees (negative: to port, toward the dock)
});

export function createSailHome({ B, sea, route = MARINA_ROUTE, home = HOME_ROUTE, windMsAt = null, say = () => {}, S = SAIL_HOME } = {}) {
  const eng = sea.engine, bh = home.berth.headingDeg * DEG, bf = [Math.sin(bh), -Math.cos(bh)];
  const toDock = [-home.sideToDock * bf[1], home.sideToDock * bf[0]];   // the unit vector from her line toward the dock's face
  let R = home.points, inset = 0;   // the way in, its run along the dock set inset m nearer the dock (an offshore wind, a go-round)
  const setInset = (m) => { inset = m; R = home.points.map((p, i) => (i >= home.finalFrom ? [p[0] + toDock[0] * m, p[1] + toDock[1] * m] : p)); };
  const leadRad = (home.leadDeg ?? -S.leadDeg * home.sideToDock) * DEG;   // her head's lead off the dock's line for the stop (the route's own, else off the dock)
  let windy = false, refused = null, tries = 0, state = 'idle', why = null, wp = 0, t = 0, stopT = 0, lever = 0, hands = 0, furl = 0, engOn = false, assistWas = null, startT = null;
  const st = () => B.phys.state;
  const mine = () => { lever = eng.lever; hands = B.handCount ?? 0; furl = sea.furlWant; engOn = !!eng.on; };
  const setLever = (v) => { if (Math.abs(v) >= eng.P.detent && !eng.on) eng.start(); eng.setLever(v); };
  const steerTo = (h) => { if (assistWas == null) assistWas = !!B.assists?.pilot; B.pilotHolds = true; B.holdCourse(h); };
  const touched = () => (B.handCount ?? 0) !== hands || Math.abs(eng.lever - lever) > 1e-9 || !!eng.on !== engOn || sea.furlWant !== furl;
  const inBasin = () => insidePoly(route.basin, st().x, st().z);
  const fromEntrance = () => Math.hypot(st().x - route.entrance[0], st().z - route.entrance[1]);
  const toBerth = () => { const s = st(), e = R[R.length - 1]; return (e[0] - s.x) * bf[0] + (e[1] - s.z) * bf[1]; };   // m still to go along the dock
  const burst = (s) => clamp(S.burstLever + S.burstWindK * Math.max(0, (s.trueWind?.speed ?? 0) - 2), S.burstLever, S.burstMax);
  const shy = (s) => { const q = pierSide(sea.tackle.state, s); return q.gap < S.shyM && wp < home.finalFrom ? (q.along >= 0 ? -1 : 1) * q.side * S.shyDeg * DEG * (1 - Math.max(0, q.gap) / S.shyM) : 0; };
  function handBack() {
    B.pilotHolds = false;
    if (assistWas != null) { const h = B.holdHeading; B.setPilot(assistWas); if (assistWas && h != null) B.holdCourse(h); }
    assistWas = null;
  }
  // the go-rounds spent: the pilot lets go with her out of gear (the lever it left ahead would drive her on, onto the shallows) and
  // says she is the player's
  const giveUp = () => { P.stop('stuck'); eng.setLever(0); say('pilotHomeMiss'); };
  // a miss (set off the dock on the run in, blown off it at the stop, or too long at it): back her off astern along the dock and come in
  // again a little nearer it; the go-rounds spent, the pilot lets go
  const goRound = () => { if (++tries > S.tries) { giveUp(); return; } state = 'back'; setInset(inset + S.retryInM); };
  const P = {
    get state() { return state; }, get why() { return why; }, get waypoint() { return wp; }, get startT() { return startT; },
    get running() { return ['prep', 'in', 'stop', 'wait', 'back'].includes(state); },
    get inset() { return inset; },   // m her run along the dock is set in toward it (an offshore wind, the go-rounds)
    // from where she is: the first point of the way in still ahead of her (the nearest one, or the one after it once she is past it)
    // refused: why the last start() said no ('in': tied up or alongside; 'far': past maxM of the entrance; 'wind': too fresh at her berth
    // and already at the waiting spot; 'busy': it runs), or null
    get refused() { return refused; },
    start() {
      refused = P.running ? 'busy' : sea.berthed || sea.tackle.mode !== 'free' ? 'in' : fromEntrance() > S.maxM ? 'far' : null;
      if (refused) return false;
      const s = st(); let best = 0, bd = Infinity;
      for (let i = 0; i < R.length - 1; i++) { const d = Math.hypot(R[i][0] - s.x, R[i][1] - s.z); if (d < bd) { bd = d; best = i; } }
      wp = best; state = 'prep'; why = null; startT = t; stopT = 0; tries = 0;
      const felt = windMsAt ? windMsAt(home.berth.x, home.berth.z) : (s.trueWind?.speed ?? 0);   // the wind at her berth (sheltered in the basin)
      windy = felt >= S.maxWindMs;   // too fresh at her berth to bring her alongside: she waits outside the gap, head to wind, the player's
      // a wind off the dock sets her off it as she stops: her run along it nearer the dock by its part across the dock
      const from = (s.trueWind?.angle ?? 0) + s.heading, off = -(-Math.sin(from) * toDock[0] + Math.cos(from) * toDock[1]) * felt;
      setInset(clamp(S.offshoreK * off, 0, S.offshoreMaxM));
      if (windy && Math.hypot(s.x - S.waitAt[0], s.z - S.waitAt[1]) < S.waitM) { refused = 'wind'; return false; }   // already where she would wait: the player's, told why (main.js, sail.js)
      if (sea.furlWant < 0.5) sea.actions.sails();   // the sails down
      setLever(0.25); steerTo(s.heading);
      mine(); say(windy ? 'pilotWait' : 'pilotHome');
      return true;
    },
    stop(w = 'hand') { if (!P.running) return false; state = 'taken'; why = w; handBack(); return true; },
    tick(dt) {
      t += dt;
      if (!P.running) return state;
      if (sea.tackle.mode === 'docked') { state = 'done'; handBack(); return state; }   // the crew has made her fast (and stopped the engine)
      if (touched()) { P.stop('hand'); return state; }
      const s = st();
      if (state === 'prep') {   // the sails coming down, the engine on: under way gently toward the way in
        const q = pursue(R, wp, s.x, s.z, S.lookM); wp = q.k;
        steerTo(bearing(s.x, s.z, q.p[0], q.p[1]));
        setLever(0.3);
        if ((s.furl ?? 0) > 0.85 && eng.state === 'running') state = 'in';
        mine(); return state;
      }
      if (state === 'in' && windy && Math.hypot(s.x - S.waitAt[0], s.z - S.waitAt[1]) < S.waitM) { state = 'wait'; stopT = 0; }
      if (state === 'wait') {   // head to wind outside the gap, her way off; then the player's (the engine idling)
        stopT += dt; steerTo(s.heading + (s.trueWind?.angle ?? 0));
        setLever(s.u > 0.3 ? S.brakeLever : eng.P.detent + 0.02);
        if (stopT > S.waitS) { state = 'waiting'; why = 'wind'; handBack(); }
        mine(); return state;
      }
      if (state === 'in') {
        const final = wp >= home.finalFrom - 1;
        const q = pursue(R, wp, s.x, s.z, final ? S.finalLookM : S.lookM); wp = q.k;
        const h = bearing(s.x, s.z, q.p[0], q.p[1]), off = Math.abs(wrap(h - s.heading)) / DEG;
        const lead = wp >= home.finalFrom && toBerth() < S.leadM ? leadRad : 0;   // the last metres: her head a touch off the dock (the prop walk astern swings it in as she stops)
        // along the dock never more than finalDeg off its line (a steep course at it closes on the dock too fast)
        const hh = wp >= home.finalFrom ? bh + clamp(wrap(h - bh), -S.finalDeg * DEG, S.finalDeg * DEG) : h;
        steerTo(hh + shy(s) + lead);
        const togo = toBerth();
        if (wp >= home.finalFrom && togo < S.stopM + Math.max(0, s.u) ** 2 / (2 * S.brakeMs2)) { state = 'stop'; stopT = 0; mine(); return state; }
        if (wp >= home.finalFrom && sea.tackle.state.pierGap > S.offM * 2 && togo < 10) { goRound(); mine(); return state; }   // set well off the dock on the run in: round again
        if (off > S.turnDeg && inBasin()) setLever(s.u > S.turnMs ? S.brakeLever : burst(s));
        else {
          const want = wp >= home.finalFrom ? clamp(S.finalK * togo, S.finalMinMs, S.basinMs) : wp >= home.turnFrom ? S.turnInMs : inBasin() ? S.basinMs : S.outMs;
          const dv = want - s.u;
          setLever(dv < -0.12 ? S.brakeLever : clamp(S.baseLever + S.kLever * dv, eng.P.detent + 0.02, inBasin() ? S.maxLever : S.maxOutLever));
        }
        mine(); return state;
      }
      if (state === 'stop') {   // her way off on the berth, then a nudge to its middle; the crew makes her fast once she lies still (main.js)
        stopT += dt;
        steerTo(bh + leadRad);
        const togo = toBerth();
        if (s.u > 0.05) setLever(S.stopLever);
        else if (s.u < -0.08) setLever(0.25);
        else if (togo > S.holdM) setLever(0.18);
        else if (togo < -S.holdM) setLever(-0.18);
        else setLever(0);
        // not made fast: blown off the dock, or too long at it: she goes round again
        if (sea.tackle.state.pierGap > S.offM || stopT > S.stopS) goRound();
        mine(); return state;
      }
      if (state === 'back') {   // the go-round: straight astern along the dock on its heading, then in again along it
        steerTo(bh);
        setLever(clamp(-0.3 + 0.8 * (S.backMs - s.u), -0.7, 0.5));
        if (toBerth() >= S.backM) { state = 'in'; wp = home.finalFrom - 1; }
        mine(); return state;
      }
      return state;
    },
  };
  sea.hush = ((prev) => (id) => (P.running && id !== 'pilotHome' && id !== 'pilotWait') || !!prev?.(id))(sea.hush);   // its one line while it runs (pilotHomeMiss is said once it has let go)
  sea.pilots.push(() => P.running);
  return P;
}
