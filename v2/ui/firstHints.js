// The first sail's new lines: one skipper line each, said once per browser, at its moment, never in a race and
// never under a pilot. No new UI: the skipper's row says them (the lean skipper's TIP rule places and remembers each), and H2 also
// lights NAV faintly, the control hints' lamp (controlHints.js), while its line is up.
//   H1  the steer and trim keys, at the first sail's intro slot (v2/ui/firstSail.js introFor): keyboard hand only
//   H2  after 90 s of the player's own steering in open water with no mark: "Click NAV on the wheel and she holds her course"
//   H3  the first time she stalls head to wind for 4 s: the way out of irons, in the round key's own word by then (FREE: ui/assist.js)
// The words by the hand: a keyboard (and a mouse) reads the key caps (from keyMap.js rows, as the legend's do), a finger reads Tap.
//   createFirstHints()   const h = createFirstHints(); h.step(dt, ctx) → { nav, irons } (what is wanted now)
import { KEY_ROWS } from './keyMap.js';
import { PILOT_LABEL } from './pilotLabel.js';

export const FIRST = Object.freeze({ steerS: 90, ironsDeg: 32, ironsS: 4, glowS: 8 });
export const KIND = Object.freeze({ nav: 'tip.first.nav', irons: 'tip.first.irons' });
const caps = (id) => { const r = KEY_ROWS.find((x) => x.id === id); if (!r) throw new Error(`firstHints: no key-map row "${id}"`); return r.k; };
const and = (ks) => ks.join(' and ');

// H1: "Steer with A and D. W and S trim the main; the crew trims for you." (a keyboard hand only; a finger keeps the wheel line)
export const h1Line = () => `Steer with ${and(caps('steer'))}. ${and(caps('main'))} trim the main; the crew trims for you.`;
// H2
export const h2Line = ({ touch = false } = {}) => (touch ? `Tap ${PILOT_LABEL} and she holds her course.` : `Tired of steering? Click ${PILOT_LABEL} on the wheel and she holds her course.`);
// H3: word, the round key's word now (assistState: FREE after ASSIST.ironsS in irons, before this line's FIRST.ironsS); Space presses it
export const h3Line = ({ touch = false, word = 'FREE' } = {}) => (touch ? `In irons. Tap ${word}, or steer away.` : `In irons. Press ${and(caps('tack'))} (${word}), or bear away.`);

// head to wind with the sails up and the engine off: inside ironsDeg of the true wind (the Coach's and FREE's own angle, ui/assist.js)
export function headToWind(s, { engine = false, aground = false, held = false } = {}) {
  if (!s || engine || aground || held || (s.furl ?? 0) >= 0.5) return false;
  return Math.abs(s.trueWind?.angle ?? Math.PI) * 180 / Math.PI < FIRST.ironsDeg;
}

// the clocks. ctx: { steering: the hand is on the helm, open: open water (no basin, not tied up), mark: a mark is set, pilot: NAV or the
// harbour pilot has her, race, sailing: Sail has the page, wind: { s, engine, aground, held } for headToWind }
export function createFirstHints() {
  let steerT = 0, ironsT = 0;
  return {
    step(dt, c = {}) {
      const quiet = !!c.sailing && !c.race && !c.pilot;
      if (quiet && c.steering && c.open && !c.mark) steerT += dt;
      ironsT = quiet && headToWind(c.wind?.s, c.wind) ? ironsT + dt : 0;
      return { nav: quiet && !c.mark && steerT >= FIRST.steerS, irons: ironsT >= FIRST.ironsS };
    },
    get clocks() { return { steerT, ironsT }; },
  };
}
