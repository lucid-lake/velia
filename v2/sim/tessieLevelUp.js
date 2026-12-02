// Play as Tessie, the level-up moment (the Tessie RPG, phase 2; behind ?tessierpg=1). Pure: no DOM, no clock of its own (the caller
// steps it), no Math.random. Points are spent with a ▲ chevron button on each skill's slot (spend(id)); a slot press (or its number key)
// is always the skill's own and never spends.
//   the line     "Level N: tap the ▲ above a skill to grow it." (a tablet) / "click the ▲ ..." (a desktop): asked at once when a level is reached;
//                while a point waits, asked again once she has been still stillS (2 s), at most every everyS (60 s), at most remindMax (3)
//                such reminders a session; a new level reached resets the count. The lean skipper still decides when it shows
//                (v2/ui/leanSkipper.js 'tip.tessie.level', LEAN_JUMP: it jumps the 20 s gap, waits 7 s after the last line and a busy
//                moment at most 3 s); say(text) answers whether it was taken
//   the halo     the skills a point can go to now (v2/sim/tessieBounty.js canSpend), whenever a point waits, line or no line; the HUD
//                shows a ▲ on the same slots
//   const U = createLevelUp({ bounty, touch }); U.levelUp(); U.step(dt, { still, say, lineUp }); U.spend(id) -> { ok, rank?, points?, why? }
//   U.halo() -> [ids];  U.open -> bool (the line is up);  U.state -> { open, lineAt, lastLine, stillT, want, shown, reminders }
import { SKILL_ORDER, canSpend } from './tessieBounty.js';

export const LEVEL_UP = Object.freeze({
  kind: 'tip.tessie.level',   // its lean kind (a TIP that comes back: leanSkipper.js LEAN_REPEAT)
  lineS: 7,                   // s: the skipper's note stays up this long (src/ui/controlsHint.js)
  stillS: 2,                  // s she must be still before a waiting point's line comes back
  everyS: 60,                 // s at least between two showings of a waiting point's line
  remindMax: 3,               // a waiting point's reminders (the line shown again while she rests) a session; a new level resets it
  askS: 1,                    // s between two asks while the lean skipper refuses
  // the line names the way to grow a skill: the "+" on its slot (a tablet taps it, a desktop clicks it)
  line: (level, touch = false) => `Level ${level}: ${touch ? 'tap' : 'click'} the ▲ above a skill to grow it.`,
});
// the skills a point can go to now (the halo), in the slots' order
export const pickable = (s) => (s && s.points > 0 ? SKILL_ORDER.filter((id) => canSpend(s, id) == null) : []);

export function createLevelUp({ bounty, touch = null, P = LEVEL_UP } = {}) {   // touch() → true on a tablet (the line says tap)
  let t = 0, want = false, lineAt = null, lastLine = -Infinity, stillT = 0, wait = 0, shown = 0, reminders = 0;
  const read = () => { try { return bounty?.state?.() ?? null; } catch { return null; } };
  const close = () => { lineAt = null; };
  const api = {
    // a level reached (one or more): the line asks at once
    levelUp() { want = true; reminders = 0; },
    // the clock: still (she is at rest this step), say(text) → true when the line was taken, lineUp (false: the line is gone)
    step(dt, { still = false, say = null, lineUp = null } = {}) {
      if (!(dt > 0)) return;
      t += dt; wait -= dt;
      stillT = still ? stillT + dt : 0;
      if (lineAt != null && (t - lineAt >= P.lineS || lineUp === false)) close();
      const s = read();
      if (!s || s.points <= 0) { want = false; close(); return; }
      const due = want || (reminders < P.remindMax && stillT >= P.stillS && t - lastLine >= P.everyS);
      if (!due || lineAt != null || wait > 0 || typeof say !== 'function') return;
      wait = P.askS;
      if (say(P.line(s.level, !!touch?.()))) { if (!want) reminders++; lineAt = t; lastLine = t; want = false; shown++; }
    },
    get open() { return lineAt != null; },
    halo: () => pickable(read()),
    // the ▲ above a slot: spends one point on that skill (rank up); a slot press never reaches here
    spend(id) {
      const s = read(); if (!s || !pickable(s).includes(id)) return { ok: false, why: s && s.points > 0 ? 'not-growable' : 'no-points' };
      const r = bounty.spend(id);
      if (!r?.ok) return { ok: false, why: r?.why ?? 'refused' };
      if (!(r.state?.points > 0)) { close(); want = false; }   // the last point: the line's work is done
      return { ok: true, rank: r.rank, points: r.state?.points ?? 0 };
    },
    get state() { return { open: lineAt != null, lineAt, lastLine, stillT, want, shown, reminders, t }; },
  };
  return api;
}
