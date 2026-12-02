// Cruise's cameras on v2. v1's cameras (src/modes/chill/cameras.js) stay as they are (v1 is frozen); v2 keeps its own list.
// The player picks one of three: Auto (the default: the Boat view and Cinematic in turn, on their own), Above and Helm. Island
// is gone from the list. Auto alternates the Boat view (Sail's close chase with its slow look at her bow, ./frontSwing.js) and
// main's Cinematic director (src/modes/chill/director.js), both unchanged; it only sequences them. Picking Above or Helm stops
// it; picking Auto again resumes it from the Boat view.
//   CAMERAS            the player's three, in the order the menu, C, Shift+C and the gamepad step them
//   NIGHT_CAMERAS      the three plus 'stars' (a night-only manual view, after Helm; C steps to it only with { night: true })
//   START_CAMERA       the choice Cruise opens with ('auto')
//   URL_VIEWS          the rig's views a ?cruisecam= link may still open on, manually (captures): astern, cinematic, above, helm, stars
//   startChoice(flags) ?cruisecam= → 'auto' or one of URL_VIEWS (deck → above; island, auto, none or unknown → auto)
//   nextCamera(cur, dir, { night })   C (dir 1) and Shift+C (dir −1); a manual astern or cinematic (a link) steps as Auto
//   AUTO               the sequencing's numbers (seconds, metres per second)
//   createAutoCams({ seed }) → the pure sequencer (no DOM, no wall clock, no Math.random): v2/tests/cruise-route.test.mjs drives it
//     a.step(dt, { swingIdle, drag, shotAge, shotLeft }) → null, or the rig view to switch to now ('astern' | 'cinematic')
//     a.moveS(metres) the eased move's length for a switch over that distance; a.stop(), a.resume(), a.on, a.shown, a.sinceS, a.leftS
import { hash01 } from '../../src/sim/modes/chill/navigator.js';

export const CAMERAS = Object.freeze(['auto', 'above', 'helm']);
export const NIGHT_CAMERAS = Object.freeze(['auto', 'above', 'helm', 'stars']);
export const START_CAMERA = 'auto';
export const URL_VIEWS = Object.freeze(['astern', 'cinematic', 'above', 'helm', 'stars']);

export function startChoice(flags = {}) {
  const c = flags.cruisecam === 'deck' ? 'above' : flags.cruisecam;
  return URL_VIEWS.includes(c) ? c : START_CAMERA;
}

export function nextCamera(cur, dir = 1, { night = false } = {}) {
  const back = dir < 0;
  const c = cur === 'astern' || cur === 'cinematic' ? 'auto' : cur;
  if (!night && c === 'stars') return back ? 'helm' : 'auto';   // the night ended on the stars camera: on to its neighbour
  const L = night ? NIGHT_CAMERAS : CAMERAS, i = L.indexOf(c), n = L.length;
  return i < 0 ? L[0] : L[(i + (back ? -1 : 1) + n) % n];
}

// boatS, cineS: each turn's dwell (seeded within the range). moveS, mps: a switch is one eased move over the distance between
// the two poses at mps, within moveS (never a cut). freshS: a move into Cinematic lands with at least this much of the director's
// shot left (else it waits for the director's next cut, at most freshS + moveS[1]); settleS: never out of Cinematic in the first
// s of a director's shot (no cut then a move at once). quietS: no switch until the player's drag has rested this long.
// afterBackS, beforeS: the Boat view's look at her bow waits this long after Cinematic hands back, and keeps clear of the
// last beforeS of a Boat turn, so the move to Cinematic never waits on a swing
export const AUTO = Object.freeze({ boatS: [70, 90], cineS: [20, 30], moveS: [3, 6], mps: 40, freshS: 8, settleS: 3, quietS: 4, afterBackS: 15, beforeS: 25 });
const lerp = (r, u) => r[0] + (r[1] - r[0]) * u;

export function createAutoCams({ seed = 1, S = AUTO } = {}) {
  let on = true, shown = 'astern', t = 0, n = 0, quiet = 1e9;
  let dwell = lerp(S.boatS, hash01(seed, 1200));
  const go = (v) => { shown = v; t = 0; n++; dwell = lerp(v === 'astern' ? S.boatS : S.cineS, hash01(seed, 1200 + n)); return v; };
  return {
    get on() { return on; }, get shown() { return shown; }, get count() { return n; },
    get sinceS() { return t; }, get leftS() { return Math.max(0, dwell - t); },
    stop() { on = false; },
    resume() { on = true; shown = 'astern'; t = 0; quiet = 1e9; n++; dwell = lerp(S.boatS, hash01(seed, 1200 + n)); },
    moveS(m) { return Math.min(S.moveS[1], Math.max(S.moveS[0], (Number.isFinite(m) ? m : 0) / S.mps)); },
    // the Boat view's swing must wait: just back from Cinematic, or the move to Cinematic is near
    swingWaits() { return on && shown === 'astern' && (t < S.afterBackS || dwell - t < S.beforeS); },
    step(dt, { swingIdle = true, drag = false, shotAge = 1e9, shotLeft = 1e9 } = {}) {
      if (!on) return null;
      t += dt; quiet = drag ? 0 : quiet + dt;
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
