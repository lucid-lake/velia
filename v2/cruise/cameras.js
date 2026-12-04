// Cruise's cameras on v2. v1's cameras (src/modes/chill/cameras.js) stay as they are (v1 is frozen); v2 keeps its own list.
// The player picks one of five: Auto (the default: the director's cut among Chase, Cinematic and Action, on its own), Cinematic (the
// director's scenic shots alone), and Sail's three fixed cameras, Chase, Helm and Action. Auto never takes Helm. Auto alternates
// Chase (Sail's close chase with its slow look at her bow, ./frontSwing.js) and main's Cinematic director
// (src/modes/chill/director.js), both unchanged, and takes Action only in a good breeze; it only sequences them. Picking another
// camera stops it; picking Auto again resumes it from Chase.
//   CAMERAS            the player's five, in the order the menu, C and the gamepad step them
//   RIG_VIEW           each choice's rig view under it (Chase and Action ride the rig's 'astern'; Action draws the pulpit camera over it)
//   START_CAMERA       the choice Cruise opens with ('auto')
//   startChoice(flags) ?cruisecam= → one of CAMERAS (astern and boat → chase; anything else, old Above, Stars, Island and Deck links
//                      included, → auto)
//   nextCamera(cur, dir)   C and the pad's Y or d-pad right (dir 1), the d-pad left (dir −1) round the five; an unknown choice steps to Auto
//   AUTO               the sequencing's numbers (seconds, metres per second)
//   createAutoCams({ seed }) → the pure sequencer (no DOM, no wall clock, no Math.random): v2/tests/cruise-route.test.mjs drives it
//     a.step(dt, { swingIdle, drag, shotAge, shotLeft }) → null, or the rig view to switch to now ('astern' | 'cinematic')
//     a.moveS(metres) the eased move's length for a switch over that distance; a.stop(), a.resume(), a.on, a.shown, a.sinceS, a.leftS
//   The Action shot (Sail's Action camera, sim/actionCam.js): inside a Chase turn, only while she is fast and heeled in a good breeze
//   (actionOk: AUTO.action's tws, sog and heel, held holdS), never in light air, never near a tack or a swing, at most once per gapS,
//   and only with room left in the turn: step(dt, { breeze: { tws, sog, heelDeg }, busy }) returns 'action', then 'astern' after its
//   6–10 s (seeded). The Chase turn's clock runs on under it, so the pacing of Chase and Cinematic is as before. a.acting, a.actionS
import { hash01 } from '../../src/sim/modes/chill/navigator.js';

export const CAMERAS = Object.freeze(['auto', 'cinematic', 'chase', 'helm', 'action']);
export const RIG_VIEW = Object.freeze({ auto: 'astern', cinematic: 'cinematic', chase: 'astern', helm: 'helm', action: 'astern' });
export const START_CAMERA = 'auto';
// the hand-over keeps the Action camera (Sail's Action is Cruise's Action): Cruise → Sail's view, Sail → Cruise's choice
export const sailViewOf = ({ acting = false, rigView = 'astern' } = {}) => (acting ? 'action' : rigView === 'helm' ? 'helm' : 'follow');
export const cruiseChoiceOf = (sailView) => (sailView === 'helm' ? 'helm' : sailView === 'action' ? 'action' : 'auto');
const LINK = Object.freeze({ astern: 'chase', boat: 'chase' });   // the old Boat view's links: Chase

export function startChoice(flags = {}) {
  const c = LINK[flags.cruisecam] ?? flags.cruisecam;
  return CAMERAS.includes(c) ? c : START_CAMERA;
}

export function nextCamera(cur, dir = 1) {
  const c = LINK[cur] ?? cur, i = CAMERAS.indexOf(c), n = CAMERAS.length;
  return i < 0 ? START_CAMERA : CAMERAS[(i + (dir < 0 ? -1 : 1) + n) % n];
}

// boatS, cineS: each turn's dwell (seeded within the range). moveS, mps: a switch is one eased move over the distance between
// the two poses at mps, within moveS (never a cut). freshS: a move into Cinematic lands with at least this much of the director's
// shot left (else it waits for the director's next cut, at most freshS + moveS[1]); settleS: never out of Cinematic in the first
// s of a director's shot (no cut then a move at once). quietS: no switch until the player's drag has rested this long.
// afterBackS, beforeS: the Boat view's look at her bow waits this long after Cinematic hands back, and keeps clear of the
// last beforeS of a Boat turn, so the move to Cinematic never waits on a swing
// action: the Action shot's numbers: dwellS its length (seeded), moveS the eased move in and out, twsMin (m/s, about 9 kn at her: above
// Light's 4–7), sogMin (m/s, about 4.5 kn) and heelDeg (her heel) the breeze it needs, held holdS; gapS between two; the turn must have dwellS[1] + roomS left
export const AUTO = Object.freeze({ boatS: [70, 90], cineS: [20, 30], moveS: [3, 6], mps: 40, freshS: 8, settleS: 3, quietS: 4, afterBackS: 15, beforeS: 25,
  action: Object.freeze({ dwellS: [6, 10], moveS: 1.8, twsMin: 4.6, sogMin: 2.3, heelDeg: 8, holdS: 4, gapS: 50, roomS: 12 }) });
// a good breeze for the Action shot: fast and heeled, never light air
export const actionOk = (b, A = AUTO.action) => !!b && (b.tws ?? 0) >= A.twsMin && (b.sog ?? 0) >= A.sogMin && Math.abs(b.heelDeg ?? 0) >= A.heelDeg;
const lerp = (r, u) => r[0] + (r[1] - r[0]) * u;

export function createAutoCams({ seed = 1, S = AUTO } = {}) {
  let on = true, shown = 'astern', t = 0, n = 0, quiet = 1e9;
  let act = null, na = 0, sinceAct = 1e9, okFor = 0;   // the Action shot under way ({ t, dwell }), how many, since the last, the breeze held
  let dwell = lerp(S.boatS, hash01(seed, 1200));
  const go = (v) => { shown = v; t = 0; n++; dwell = lerp(v === 'astern' ? S.boatS : S.cineS, hash01(seed, 1200 + n)); return v; };
  return {
    get on() { return on; }, get shown() { return shown; }, get count() { return n; },
    get sinceS() { return t; }, get leftS() { return Math.max(0, dwell - t); },
    get acting() { return !!act; }, get actionS() { return act ? act.t : 0; },
    stop() { on = false; act = null; },
    resume() { on = true; shown = 'astern'; t = 0; quiet = 1e9; n++; dwell = lerp(S.boatS, hash01(seed, 1200 + n)); act = null; sinceAct = 1e9; okFor = 0; },
    moveS(m) { return Math.min(S.moveS[1], Math.max(S.moveS[0], (Number.isFinite(m) ? m : 0) / S.mps)); },
    // the Boat view's swing must wait: just back from Cinematic, or the move to Cinematic is near
    swingWaits() { return on && shown === 'astern' && (!!act || t < S.afterBackS || dwell - t < S.beforeS || sinceAct < S.afterBackS); },
    step(dt, { swingIdle = true, drag = false, shotAge = 1e9, shotLeft = 1e9, breeze = null, busy = false } = {}) {
      if (!on) return null;
      t += dt; quiet = drag ? 0 : quiet + dt; sinceAct += dt;
      const A = S.action, ok = !!A && actionOk(breeze, A); okFor = ok ? okFor + dt : 0;
      if (act) {   // the Action shot: its dwell, then back to the Boat view (the turn's clock ran on under it)
        act.t += dt;
        if (act.t < act.dwell) return null;
        act = null; sinceAct = 0; return 'astern';
      }
      if (A && shown === 'astern' && okFor >= A.holdS && !busy && swingIdle && quiet >= S.quietS && t >= S.afterBackS && sinceAct >= A.gapS
        && dwell - t >= A.dwellS[1] + A.roomS) {
        na++; act = { t: 0, dwell: lerp(A.dwellS, hash01(seed, 2200 + na)) }; return 'action';
      }
      if (t < dwell || quiet < S.quietS) return null;
      if (shown === 'astern') {
        if (!swingIdle) return null;   // never mid-swing: the swing finishes first
        if (shotLeft < S.freshS + S.moveS[1] && shotAge > 1) return null;   // the director cuts soon: go on its next shot
        return go('cinematic');
      }
      if (shotAge < S.settleS) return null;
      return go('astern');
    },
  };
}

// Auto's move between two poses round the boat (c: her centre now): the eye travels round her on an arc (the bearing the short
// way, the distance on a log scale, the height in a line), and the look keeps each end's own framing of her (its yaw and pitch
// off the line to her centre, blended), so she stays in frame and the eye never cuts past her hull or sails. e: 0 (a) to 1 (b).
// a is a pose relative to her centre when the move began ({ pos, target } minus that centre), so its end travels with her.
const yawPitchOf = (v) => [Math.atan2(v[0], -v[2]), Math.atan2(v[1], Math.hypot(v[0], v[2]))];
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const mix = (x, y, e) => x + (y - x) * e;
export function relPose(p, c) { return { ...p, pos: [p.pos[0] - c[0], p.pos[1] - c[1], p.pos[2] - c[2]], target: [p.target[0] - c[0], p.target[1] - c[1], p.target[2] - c[2]] }; }
export function orbitEase(aRel, b, c, e) {
  if (e >= 1) return b;
  const bRel = relPose(b, c);
  const polar = (p) => { const r = Math.max(0.5, Math.hypot(p.pos[0], p.pos[2])); return { r, az: Math.atan2(p.pos[2], p.pos[0]), h: p.pos[1] }; };
  // each end's framing: the look's yaw and pitch off the line from the eye to her centre
  const frame = (p) => { const [ly, lp] = yawPitchOf([p.target[0] - p.pos[0], p.target[1] - p.pos[1], p.target[2] - p.pos[2]]), [cy, cp] = yawPitchOf([-p.pos[0], -p.pos[1], -p.pos[2]]); return [wrapA(ly - cy), lp - cp]; };
  const A = polar(aRel), B = polar(bRel), fa = frame(aRel), fb = frame(bRel);
  const r = Math.exp(mix(Math.log(A.r), Math.log(B.r), e)), az = A.az + wrapA(B.az - A.az) * e, h = mix(A.h, B.h, e);
  const pos = [Math.cos(az) * r, h, Math.sin(az) * r];
  const [cy, cp] = yawPitchOf([-pos[0], -pos[1], -pos[2]]);
  const ly = cy + mix(fa[0], fa[0] + wrapA(fb[0] - fa[0]), e), lp = Math.max(-1.4, Math.min(1.4, cp + mix(fa[1], fb[1], e)));
  const d = [Math.sin(ly) * Math.cos(lp), Math.sin(lp), -Math.cos(ly) * Math.cos(lp)];
  const au = aRel.up ?? [0, 1, 0], bu = b.up ?? [0, 1, 0], up = [mix(au[0], bu[0], e), mix(au[1], bu[1], e), mix(au[2], bu[2], e)], ul = Math.hypot(...up) || 1;
  const w = [pos[0] + c[0], pos[1] + c[1], pos[2] + c[2]];
  return { pos: w, target: [w[0] + d[0] * 10, w[1] + d[1] * 10, w[2] + d[2] * 10], up: up.map((x) => x / ul), fov: mix(aRel.fov, b.fov, e),
    near: Math.exp(mix(Math.log(aRel.near ?? 0.5), Math.log(b.near ?? 0.5), e)) };
}
