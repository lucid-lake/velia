// The film pilot: flies a glider take with the player's own keys (A/D bank, W/S dive and climb, Space the descent tool, C the next
// view, R try again: v2/ui/keyMap.js KEY_GLIDER), closed loop on the craft's state each frame, so the game flies from key presses
// exactly as a person's hands would fly it. Pure (no browser, no clock, no randomness): the runner (glider.mjs, a shot's "pilot")
// reads the state, asks step() which keys are down and presses or lets go of the real keys with Playwright before the frame is
// stepped; v2/tests/film-pilot.test.mjs flies it on the real model (v2/sim/glider/glide.js).
//   const P = createPilot(plan, { craft, gates })   plan: [ manoeuvre, … ] flown in order (below); gates: a ring
//     course's gates ([{ at: [x, y, z], r, heading }], sim/flightCourses.js), for "gates"
//   P.step(s) → { hold: [codes], tap: [codes], card, beat, done }   once a frame, before it is stepped; s the state read after the last one:
//     { t (s), dt (s), x, y, z (m, y over the lake), heading, bank, pitch (deg; heading 0 north, clockwise; bank + right), V (airspeed m/s),
//       climb (m/s), vario (m/s), agl (m: the feet over the crowns, the ground or the water), state (the landing's: 'aloft', 'flare',
//       'crash', …), view, next (a course's next gate), course (its state: 'countdown', 'run', 'end'), busy (the runner's hands are on
//       the menu card) }
//     hold: the keys to have down this frame (all others up); tap: keys pressed and let go this frame (C, R); card: a "card"
//     manoeuvre's picks, once, for the runner's mouse (glider-shot.mjs cardSteps); beat: the manoeuvre flown ("2 carve"); done: the plan is flown
// A manoeuvre: { "do": <kind>, "view": "chase" | "eye" | "tip" | "side" | "front", …its own }   view: switched with C at its start (one
// press at a time, each waited out under the game's dip). Targets, not timelines: each holds its numbers by feedback and ends on them.
//   carve    { side: "left" | "right", bankDeg: 45, turnDeg: 90 | holdS, agl? }     roll in to the bank, hold it through the turn, roll out
//   sturns   { bankDeg: 40, turnDeg: 70, count: 4, first: "left", agl? }           carves one way then the other
//   wingover { side, bankDeg: 58, turnDeg: 180 }                              pulled up, rolled steep at the top, the nose falling through the turn, out level the other way
//   dive     { toAgl: 15, pullDeg: 20, pullS: 1.5 }                          W down to the height (leading the pull by the sink), then pulled up
//   skim     { agl: 5, s: 4, headingDeg? }                                    the height held over the water or the crowns (3 to 8 m)
//   climb    { gammaDeg: 15, s: 1.5 }                                         a pull-up held
//   glide    { s: 2, bankDeg: 0, agl? }                                       hands steady (a bank held, or a height)
//   turnTo   { headingDeg, bankDeg: 40 }                                      a coordinated turn onto a heading
//   thermal  { s: 20, bankDeg: 35, maxDeg: 50, findS: 20, liftMs: 0.5 }       flown straight until the vario reads lift and on to its best, then circled, tighter as it weakens
//   gates    { count: n | all, low: 0.45, leadS: 4 }                          the course's gates in order: aimed at a point on each one's axis leadS s
//                                                                             of flight ahead of the craft's place along it (0: straight at the gate), then through
//   land     { at: [x, z], brakeM: 8, flareM: 2.5 }                           down a glide line to the point, the descent tool under brakeM, then S alone to flare
//   aim      { at: [x, y, z], downDeg: 35 }                                     straight at a world point (a boat, Tessie): its ground track banked onto its bearing,
//                                                                             the path down (or up) to its height; ends once it is passed (behind the wing)
//   crash    { agl: 0, afterS: 1.2 }                                          a steep dive into the surface on purpose, then R after afterS
//   run      {}                                                               W held on the ramp until the pilot flies off its lip
//   wait     { s, until: "aloft" | "countdown" | "run" }                      hands off (the game's own hands-off glide): s seconds, or until the flight
//                                                                             (a Launch's veil gone) or the course says so (s then the longest wait)
//   card     { craft, course, launch: true }                                  the menu card opened (Esc) and clicked through by the runner's mouse: the
//                                                                             Glider page, the craft, the course's row, Launch
// A/D command the bank (the craft's bankDeg full: glide.js GLIDE), W/S the path (its diveDeg down, its zoomDeg up), hands off the
// glide; the keys ease (v2/sim/gliderInput.js: a held key leans its axis toward a target that grows with the hold, through a spring),
// so the pilot keeps its own copy of the keys' state and holds each frame the key whose preview over the next lookS seconds comes
// nearest the command it wants (a thumb feathering a key).
import { keyAxis, stepKeyAxis, KEY_FEEL } from '../../v2/sim/gliderInput.js';
import { GLIDE } from '../../v2/sim/glider/glide.js';
import { POLARS, steadyGlide } from '../../v2/sim/glider/polars.js';

const DEG = Math.PI / 180;
export const PILOT_KEYS = Object.freeze({ left: 'KeyA', right: 'KeyD', down: 'KeyW', up: 'KeyS', brake: 'Space', view: 'KeyC', again: 'KeyR' });
export const PILOT = Object.freeze({
  viewWaitS: 0.9,       // a C press waited out (the game's dip) before the next
  hTauS: 0.75,          // a height held: the climb asked is the height's error over this
  climbK: 0.35,         // and the climb's own error damps it (s)
  bankTol: 3,           // ° a bank counts as reached
  skimMin: 3.2, skimMax: 8,  // a skim's height bounds (S under flareM is the flare)
  flareM: 3,            // the game's: a held S under this over the surface is the flare (v2/living/gliderPlayer.js PLAY.flareBelowM)
  landShortK: 4.5,      // a landing's brake comes on this many times its height short of the point
  diveLead: 0.6,        // s of the sink a dive's pull-up is led by (the keys' ramp and the path's lag)
  gateLeadS: 4, gateLastM: 45,   // a gate's aim: a point on its axis this many s of flight ahead of the craft's own place along it, never past the gate
  headK: 1.6,           // bank (°) per ° of heading error, toward a point
  lookS: 0.2,           // s a key's hold is previewed before it is chosen
});
const wrapDeg = (a) => ((a + 540) % 360) - 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const bearing = (x, z, tx, tz) => Math.atan2(tx - x, -(tz - z)) / DEG;   // heading 0 north (−z), clockwise

// the key (+1, 0, −1) whose hold over the next PILOT.lookS seconds brings the axis a (v2/sim/gliderInput.js keyAxis, feel row f)
// nearest u; ties to the gentler (0). live: the command never rests on 0 (hands off, the game's own glide and its ground guard take
// the path): 0 is not chosen once its preview has settled there, unless u lies past LIVE_CROSS on the other side
const LIVE_CROSS = 0.06, probe = keyAxis();
export function feather(a, u, dt, f, live = false) {
  let best = null, bd = Infinity;
  for (const k of [0, 1, -1]) {
    Object.assign(probe, a);
    for (let t = 0; t < PILOT.lookS - 1e-9; t += dt) stepKeyAxis(probe, k, dt, f);
    const d = Math.abs(probe.x - u);
    if (live && k === 0 && probe.x === 0 && !(a.x * u < 0 && Math.abs(u) > LIVE_CROSS)) continue;
    if (d < bd - 1e-9) { bd = d; best = k; }
  }
  return best ?? (u < 0 ? -1 : 1);
}
// the craft's hands-off glide angle (deg, down positive) at Tahoe's density
export const glideDegOf = (craft) => { const P = POLARS[craft] ?? POLARS.hang; return Math.atan(1 / steadyGlide(P, P.clTrim, 1.0).glide) / DEG; };
// the path command for a path angle (deg): the inverse of glide.js's stick → path (0: the hands-off glide)
export function pitchFor(gammaDeg, craft) {
  const A = GLIDE[craft] ?? GLIDE.hang, gl = -glideDegOf(craft);
  return gammaDeg <= gl ? clamp((gl - gammaDeg) / (A.diveDeg + gl), 0, 1) : -clamp((gammaDeg - gl) / (A.zoomDeg - gl), 0, 1);
}
// the climb (m/s) that brings agl to want, damped by the climb flown
const climbFor = (s, want) => (want - s.agl) / PILOT.hTauS - PILOT.climbK * (s.climb - (want - s.agl) / PILOT.hTauS);

export function createPilot(plan, { gates = null, craft = 'hang' } = {}) {
  const P = { i: -1, m: null, t0: 0, phase: 0, ph0: 0, mem: {}, roll: keyAxis(), pitch: keyAxis(), viewAt: -Infinity, view: null, lastView: null };
  const F = KEY_FEEL[craft] ?? KEY_FEEL.hang, fRoll = F.roll, A = GLIDE[craft] ?? GLIDE.hang;
  const begin = (s) => {
    P.i++; P.m = plan[P.i] ?? null; P.t0 = s.t; P.phase = 0; P.ph0 = s.t; P.mem = { h0: s.heading, turned: 0, lastH: s.heading };
    if (P.m?.view) P.view = P.m.view;
  };
  const phase = (s, n) => { P.phase = n; P.ph0 = s.t; };
  // the wanted command → { bank (deg), climb (m/s) | gamma (deg) | pitch (−1..1 raw), brake }
  function fly(s) {
    const m = P.m, el = s.t - P.t0, inPh = s.t - P.ph0, M = P.mem;
    M.turned += wrapDeg(s.heading - M.lastH); M.lastH = s.heading;
    const sign = m.side === 'left' ? -1 : 1, hold = (a) => (m.agl != null ? { climb: climbFor(s, a) } : {});
    switch (m.do) {
      case 'wait': {
        const there = m.until === 'aloft' ? s.state === 'aloft' && !s.busy : m.until ? s.course === m.until : false;
        return there || el >= (m.s ?? (m.until ? 60 : 1)) ? null : { bank: null, free: true };
      }
      case 'run': return s.state === 'stand' || s.state === 'run' ? { bank: 0, pitch: 1 } : null;
      case 'card': {
        if (!M.sent) { M.sent = true; return { bank: null, free: true, card: m }; }
        return s.busy ? { bank: null, free: true } : null;
      }
      case 'glide': return el >= (m.s ?? 2) ? null : { bank: m.bankDeg ?? 0, ...hold(m.agl), ...(m.gammaDeg != null ? { gamma: m.gammaDeg } : {}) };
      case 'climb': return el >= (m.s ?? 1.5) ? null : { bank: m.bankDeg ?? 0, gamma: m.gammaDeg ?? 15 };
      case 'skim': {
        const a = clamp(m.agl ?? 5, PILOT.skimMin, PILOT.skimMax);
        if (el >= (m.s ?? 4)) return null;
        const bank = m.headingDeg != null ? clamp(wrapDeg(m.headingDeg - s.heading) * PILOT.headK, -35, 35) : 0;
        return { bank, climb: climbFor(s, a), skim: true };
      }
      case 'carve': {
        const want = sign * (m.bankDeg ?? 45);
        // the roll-in waits out the keys' hold-time bank: a held key steepens past its moderate bank only after steepAtS, to full
        // over steepS (v2/sim/gliderInput.js KEY_FEEL)
        if (P.phase === 0) { if (Math.abs(s.bank - want) < PILOT.bankTol || inPh > fRoll.steepAtS + fRoll.steepS + 0.5) phase(s, 1); return { bank: want, ...hold(m.agl) }; }
        if (P.phase === 1) {
          const over = m.turnDeg != null ? Math.abs(M.turned) >= m.turnDeg - Math.abs(s.bank) * 0.5 : inPh >= (m.holdS ?? 1.5);
          if (over) phase(s, 2);
          return { bank: want, ...hold(m.agl) };
        }
        if (Math.abs(s.bank) < PILOT.bankTol || inPh > 1.5) return null;
        return { bank: 0, ...hold(m.agl) };
      }
      case 'sturns': {
        const n = m.count ?? 4, first = m.first === 'right' ? 1 : -1;
        if (P.phase >= n) return Math.abs(s.bank) < PILOT.bankTol || inPh > 1.5 ? null : { bank: 0, ...hold(m.agl) };
        const want = (P.phase % 2 ? -first : first) * (m.bankDeg ?? 40);
        if (Math.abs(s.heading - M.h0) > 0 && Math.abs(wrapDeg(s.heading - M.h0)) >= (m.turnDeg ?? 70) / 2 && Math.sign(wrapDeg(s.heading - M.h0)) === Math.sign(want)) { phase(s, P.phase + 1); M.h0 = s.heading - Math.sign(want) * (m.turnDeg ?? 70) / 2; }
        return { bank: want, ...hold(m.agl) };
      }
      case 'wingover': {
        // the pull first, wings level; the roll once the nose is up; past half the turn the nose falls through; rolled out on the way back
        const b = m.bankDeg ?? 58, turn = m.turnDeg ?? 180, done = Math.abs(M.turned);
        if (P.phase === 0) { if (s.pitch > 12 || inPh > 0.8) phase(s, 1); return { bank: 0, pitch: -1 }; }
        if (P.phase === 1) { if (done >= turn * 0.45 || inPh > 6) phase(s, 2); return { bank: sign * b, pitch: -1 }; }
        if (P.phase === 2) { if (done >= turn - Math.abs(s.bank) * 0.2 || inPh > 6) phase(s, 3); return { bank: sign * b, pitch: 0.55 }; }
        return (Math.abs(s.bank) < PILOT.bankTol && s.pitch > -6) || inPh > 2 ? null : { bank: 0, gamma: 0 };
      }
      case 'dive': {
        const to = m.toAgl ?? 15, lead = Math.max(0, -s.climb) * PILOT.diveLead;
        if (P.phase === 0) { if (s.agl <= to + lead) phase(s, 1); return { bank: m.bankDeg ?? 0, pitch: 1 }; }
        return inPh >= (m.pullS ?? 1.5) ? null : { bank: 0, gamma: m.pullDeg ?? 20 };
      }
      case 'turnTo': {
        const e = wrapDeg(m.headingDeg - s.heading);
        if (Math.abs(e) < 4 && Math.abs(s.bank) < 8) return null;
        return { bank: clamp(e * PILOT.headK, -(m.bankDeg ?? 40), m.bankDeg ?? 40), ...hold(m.agl) };
      }
      case 'thermal': {
        if (el >= (m.s ?? 20)) return Math.abs(s.bank) < PILOT.bankTol ? null : { bank: 0 };
        const side = m.side === 'left' ? -1 : 1;
        if (P.phase === 0) { if (s.vario > (m.liftMs ?? 0.5) || inPh > (m.findS ?? 20)) { phase(s, 1); M.top = s.vario; } return { bank: 0 }; }
        // on into the lift while it strengthens: the turn begins as the vario falls off its best (the core just behind), 8 s at most
        if (P.phase === 1) { M.top = Math.max(M.top, s.vario); if (s.vario < M.top - 0.15 || inPh > 8) { phase(s, 2); M.b = m.bankDeg ?? 35; M.v = s.vario; } return { bank: 0 }; }
        // centring: the lift strengthening, the bank eased off (the circle moves toward it); weakening, the bank steepened (tighter)
        const dv = s.vario - M.v; M.v += dv * 0.05;
        M.b = clamp(M.b + (dv < 0 ? 4 : -6) * s.dt, (m.bankDeg ?? 35) - 10, m.maxDeg ?? 50);
        return { bank: side * M.b };
      }
      case 'gates': {
        if (!gates) throw new Error('pilot: "gates" needs the course\'s gates');
        const k = s.next ?? 0, end = m.count == null || m.count === 'all' ? gates.length : Math.min(gates.length, (M.first ??= k) + m.count);
        if (k >= end) return null;
        const g = gates[k], ux = Math.sin(g.heading * DEG), uz = -Math.cos(g.heading * DEG);
        const d = Math.hypot(g.at[0] - s.x, g.at[2] - s.z), along = (s.x - g.at[0]) * ux + (s.z - g.at[2]) * uz;
        const back = d > PILOT.gateLastM ? Math.max(0, -(along + (m.leadS ?? PILOT.gateLeadS) * Math.max(20, s.V ?? 20))) : 0;
        const ax = g.at[0] - ux * back, az = g.at[2] - uz * back, y = g.at[1] - g.r * (m.low ?? 0.45);
        const e = wrapDeg(bearing(s.x, s.z, ax, az) - s.heading);
        const dist = Math.max(10, Math.hypot(ax - s.x, az - s.z) + back);
        return { bank: clamp(e * PILOT.headK, -55, 55), gamma: clamp(Math.atan2(y - s.y, dist) / DEG, -A.diveDeg, A.zoomDeg) };
      }
      case 'aim': {
        // steered on the ground track, not the heading: the wind's drift would carry the craft off the point
        const [tx, ty, tz] = m.at, d = Math.hypot(tx - s.x, tz - s.z);
        if (M.px != null && Math.hypot(s.x - M.px, s.z - M.pz) > 0.05) M.track = bearing(M.px, M.pz, s.x, s.z);
        M.px = s.x; M.pz = s.z;
        const e = wrapDeg(bearing(s.x, s.z, tx, tz) - (M.track ?? s.heading));
        if (Math.abs(e) > 90 && d < 200) return null;   // passed: the point is behind the wing
        const g = clamp(Math.atan2(ty - s.y, Math.max(10, d)) / DEG, -(m.downDeg ?? ARC.downDeg), ARC.upDeg);
        return { bank: d > 30 ? clamp(e * PILOT.headK, -(m.bankDeg ?? 40), m.bankDeg ?? 40) : 0, gamma: g };
      }
      case 'land': {
        const [tx, tz] = m.at, d = Math.hypot(tx - s.x, tz - s.z), e = wrapDeg(bearing(s.x, s.z, tx, tz) - s.heading);
        if (s.state === 'ground' || s.state === 'stand' || s.state === 'settle' || s.state === 'ended') return el > (m.restS ?? 2) + (M.down ??= el) ? null : { bank: 0, free: true };
        // the glide line ends at the brake's height, short of the point by the ground the braked craft still covers from there
        const bM = m.brakeM ?? 8, short = m.shortM ?? bM * PILOT.landShortK, brake = s.agl < bM || d < short, flare = s.agl < (m.flareM ?? 2.5);
        if (flare) return { bank: 0, pitch: -1 };   // the descent tool in for the flare: the game's own flare holds the wing off
        // under brakeM the line is never steeper than twice the hands-off glide: the round-out, so the flare has a sink it can hold off
        const g = clamp(Math.atan2(-(brake ? s.agl : s.agl - bM), Math.max(5, brake ? d : d - short)) / DEG, s.agl < bM ? -2 * glideDegOf(craft) : -A.diveDeg, 0);
        return { bank: d > 25 ? clamp(e * PILOT.headK, -40, 40) : 0, gamma: g, brake };
      }
      case 'crash': {
        if (s.state === 'crash' || s.state === 'ended' || s.state === 'water') {
          M.hit ??= s.t;
          if (s.t - M.hit >= (m.afterS ?? 1.2) && !M.r) { M.r = true; return { bank: null, free: true, tap: PILOT_KEYS.again }; }
          return { bank: null, free: true };
        }
        if (M.r && (s.state === 'aloft' || s.state === 'flare')) return null;
        return { bank: m.bankDeg ?? 0, pitch: 1 };
      }
      default: throw new Error(`pilot: no manoeuvre "${m.do}"`);
    }
  }
  return {
    get beat() { return P.m ? `${P.i} ${P.m.do}` : null; },
    get hands() { return { roll: P.roll.x, pitch: P.pitch.x }; },   // the ramped command as the pilot's thumbs know it (the page's own, when no card cut them)
    step(s) {
      const dt = s.dt ?? 1 / 60;
      if (P.i < 0) begin(s);
      // no craft yet (a Launch under its veil): only a wait or the card goes on
      const none = s.x == null && P.m && P.m.do !== 'wait' && P.m.do !== 'card';
      let w = P.m && !none ? fly(s) : { bank: null, free: true };
      while (P.m && w === null) { begin(s); w = P.m ? fly(s) : { bank: null, free: true }; }
      w ??= { bank: null, free: true };
      // the hands' commands, analog: what a smooth stick would hold
      let ur = 0, up = 0;
      if (w.bank != null) ur = clamp(w.bank / A.bankDeg + (w.bank - s.bank) / 40, -1, 1);
      if (w.pitch != null) up = w.pitch;
      else if (w.gamma != null || w.climb != null) {
        const V = Math.max(1, s.V ?? 10);
        const gamma = w.gamma ?? Math.asin(clamp(w.climb / V, -0.95, 0.95)) / DEG;
        up = pitchFor(clamp(gamma, -A.diveDeg, A.zoomDeg), craft);
        // a skim never flares: under the flare's height S would land it, so the nose is let down a touch
        if (w.skim && s.agl < PILOT.flareM + 0.3 && up < 0) up = 0.02;
      }
      // the thumbs: the ramp as it stands (the page's, when it says), the key that brings it nearest the command
      // a path flown by the pilot never passes through hands off (the game's guard would take it)
      const kr = w.free ? 0 : feather(P.roll, ur, dt, fRoll), kp = w.free ? 0 : feather(P.pitch, up, dt, F.pitch, w.pitch == null && (w.gamma != null || w.climb != null));
      stepKeyAxis(P.roll, kr, dt, fRoll); stepKeyAxis(P.pitch, kp, dt, F.pitch);
      const hold = [];
      if (kr > 0) hold.push(PILOT_KEYS.right); if (kr < 0) hold.push(PILOT_KEYS.left);
      if (kp > 0) hold.push(PILOT_KEYS.down); if (kp < 0) hold.push(PILOT_KEYS.up);
      if (w.brake) hold.push(PILOT_KEYS.brake);
      const tap = w.tap ? [w.tap] : [];
      // the view: one C at a time, each waited out, until the game's view is the one asked
      if (P.view && s.view && s.view !== P.view && s.t - P.viewAt >= PILOT.viewWaitS && s.state !== 'crash') { tap.push(PILOT_KEYS.view); P.viewAt = s.t; }
      return { hold, tap, card: w.card ?? null, beat: P.m ? `${P.i} ${P.m.do}` : null, done: !P.m, want: { bank: w.bank, roll: +ur.toFixed(3), pitch: +up.toFixed(3) } };
    },
  };
}
