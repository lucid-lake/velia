// The lean skipper (owner, 2026-11-17: "There are too many skipper lines and it doesn't scale; players don't have attention to read
// them while handling events. OK to drop some."). v2's one rule for every
// line on the skipper's row (src/ui/controlsHint.js: the skill lines, note(), flash(), the bar's viewSwitch.say), Cruise's quiet
// line and Regatta's coach card. Each line has a kind; each kind has one of three classes:
//   MUST  the player must do something now (an overpowered boat, a shoal or the shore ahead, aground, a refusal that says what
//         to do instead, Regatta's wrong side, over early, a penalty): shown at once, it replaces any other line, even mid-manoeuvre
//   TIP   a first-time teaching line: shown once ever (remembered in the store), never mid-manoeuvre, never within gapS of another
//   CREW  the crew's own call on a change the player did not make (round 2: "Gennaker up!", "Gennaker down."): shown
//         when no MUST holds the row, quietly (it stamps no clock, so it never delays a tip or a MUST); a phone: once each a session
//   CHAT  narration, status, call-outs, repeats, flavour: never shown (a kind not in the table is CHAT)
// Between two lines at least gapS (20 s), MUST and LEAN_JUMP excepted; nothing but MUST while busy() (a LEAN_JUMP line: at most 3 s) (a tack, a gybe, FREE or REFLOAT running,
// the bow turning through the wind, the anchor or the sails working, a knockdown, a mark rounding). The phone's quiet skipper
// (src/ui/phoneQuiet.js) still applies on top: a line it drops stays dropped. The voice reads only what shows.
// v1 (/classic/) never builds this: its lines are unchanged.
//   const lean = createLeanSkipper({ phone, storage, busy });   // phone: createPhoneQuiet(...); busy(): a manoeuvre is under way
//   createControlsHint({ ..., phoneQuiet: lean })                // controlsHint asks it through the phone rule's interface
//   lean.gate(kind)                                              // another channel's line (Cruise's, Regatta's card): may it show now?
// firstDue(): the first sail's intro line (kind 'first', v2/ui/firstSail.js) is still to come: no other tip takes the row before it (a
// start by a place, Off Fannette by the island, finds it at once: its logbook line used to take the row and the 20 s gap held the intro).
// coachSays(): the Coach (src/ui/captainView.js coach) shows a word on the dial now; while it does, the skill model's trim and
// steering tips (COACH_HINTS: the same advice) wait, so the advice is never said twice. MUST lines (the knockdown, the shore) stay.
import { LINE as CALM_LINE } from '../../src/ui/calmHud.js';

export const LEAN = Object.freeze({
  gapS: 20,          // at most one line this often (MUST excepted)
  mustHoldS: 6,      // after a MUST line, no tip takes the row for this long
  storeKey: 'lakeshore.v2.tips.v1',   // the tips shown once ever (a JSON list of kinds)
});
export const MUST = 'must', TIP = 'tip', CREW = 'crew', CHAT = 'chat';

// The one table: kind → class. A kind not here is CHAT. Kinds: 'hint.<name>' the skill model's lines (controlsHint HINTS),
// 'sea.<id>' src/ui/skipper.js NOTES, 'refuse.*' a press refused with what to do instead, 'tip.*' a first-time line,
// 'race.<coach id>' Regatta's coach steps, 'officer.<call>' the committee's calls, 'cruise.*' Cruise's own line.
export const LEAN_CLASS = Object.freeze({
  // safety: the bottom and the shore (src/sail/grounding.js), aground
  'sea.shoal': MUST, 'sea.rocks': MUST, 'sea.shore': MUST, 'sea.shoalAuto': MUST, 'sea.rocksAuto': MUST, 'sea.shoreAuto': MUST, 'sea.boxed': MUST, 'sea.aground': MUST,
  'sea.noKedge': MUST,
  // the anchor refused while tied up; dragging must be acted on
  'sea.tied': MUST, 'sea.dragging': MUST,
  // the harbour start (docking phase 1; v2/ui/seamanship.js DOCK_NOTES): "Slow." inside the breakwaters at once, "Lines off." the
  // crew's quiet word at the cast-off, the prop walk taught once ever the first time astern
  'sea.slow': MUST, 'sea.castOff': CREW, 'sea.propWalk': TIP,
  'sea.pilotOut': CREW, 'sea.pilotStuck': MUST, 'sea.pilotHome': CREW, 'sea.pilotWait': CREW, 'sea.pilotHomeMiss': MUST, 'sea.docked': CREW,   // the harbour pilot's one line out and home (v2/sim/sailOut.js, sailHome.js); the crew's Docked.
  // feat/v2-anchor-seen's other lines: "Anchor's holding." teaches once (the anchor's held phase is not a manoeuvre, so it can show);
  // "Rounding up to anchor…", "Anchor's up." and the anchorage tap's "… the mark is set." are statuses
  'sea.holding': TIP, 'sea.rounding': CHAT, 'sea.up': CHAT, 'sea.anchorage': CHAT,
  // the crew on a press of MOOR or ANCHOR (v2/sim/seaCrew.js, v2/ui/seamanship.js MOOR_NOTES, ANCHOR_NOTES): a refusal or a ball named
  // far off is the answer to the press, at once; the crew's word as they work; her given back (something in the way, her ball gone)
  'sea.moorFar': MUST, 'sea.moorNone': MUST, 'sea.moorTaken': MUST, 'sea.moorBlocked': MUST, 'sea.moorRace': MUST, 'sea.moorMode': MUST, 'sea.moorHeld': MUST,
  'sea.moorGo': CREW, 'sea.moorPier': CREW, 'sea.moorStopped': MUST, 'sea.moorMiss': MUST,
  'sea.anchorDeep': MUST, 'sea.anchorShallow': MUST, 'sea.anchorRoom': MUST, 'sea.anchorSteep': MUST, 'sea.anchorMiss': MUST, 'sea.anchorGo': CREW,
  // the control hints (v2/ui/controlHints.js): the switch to flip now, a tip that may come back (LEAN_REPEAT) as the situation returns
  'sea.sailsHint': TIP, 'sea.engineHint': TIP,
  // a knockdown on its way (v2/main.js kdSay, v2/sim/knockdownGame.js: "Overpowered — ease the sails or reef"); once she is over the
  // row is hushed (notes only) until Start again, and the end card is its own UI, not a line
  'knock.warn': MUST,
  // the crew flies the gennaker (v2/sim/gennakerCrew.js, owner 2026-11-21): one quiet line as it goes up and as it comes down
  'gk.up': CREW, 'gk.down': CREW,
  'crew.sheets': CREW,   // the player's first W/S or R/F with crew trim on: "You have the sheets." (v2/sim/boat.js take-over)
  // Tessie's revenge (v2/living/tessie.js sayNote): the chase must be acted on (sail away); her giving up teaches once ever
  'sea.tessieChase': MUST, 'sea.tessieClose': TIP,
  // play as Tessie (v2/living/tessiePlayer.js tip(); the UI audit, owner 2026-11-21: every line of hers is the skipper's line): her
  // first-time teaching lines, once ever, under the same 20 s gap and busy rule; no status lines ("Got them!", "Next time…" are gone)
  'tip.tessie.swim': TIP, 'tip.tessie.dive': TIP, 'tip.tessie.dash': TIP, 'tip.tessie.look': TIP,
  // the Tessie RPG's level-up (v2/sim/tessieLevelUp.js, ?tessierpg=1): "Level N: pick one skill to grow: [1] or [2].", a TIP that comes back while a
  // point waits (its own cadence: still 2 s, at most every 60 s, at most 3 reminders a session, reset by a new level); it jumps the gap (LEAN_JUMP)
  'tip.tessie.level': TIP,
  // the Tessie RPG, phase 6 (v2/sim/tessieBounty.js SETS, v2/sim/tessieWary.js CHATTER): a set's legend line and the lookout's two
  // chatter lines, once ever each
  'tip.tessie.legend.emerald': TIP, 'tip.tessie.legend.south': TIP, 'tip.tessie.chatter.fannette': TIP, 'tip.tessie.chatter.lake': TIP,
  // a hunt done (v2/sim/tessieBounty.js HUNTS): its line, once ever each
  'tip.tessie.hunt.unseen': TIP, 'tip.tessie.hunt.lured': TIP, 'tip.tessie.hunt.pinged': TIP, 'tip.tessie.hunt.roam': TIP,
  // the free trials (v2/sim/tessieTrials.js): "Free try: 5 Sonars. …" on a skill's first trial, "That was your last free Sonar." after its
  // last; once ever each
  'tip.tessie.try.sonar': TIP, 'tip.tessie.try.lure': TIP, 'tip.tessie.try.pounce': TIP,
  'tip.tessie.tried.sonar': TIP, 'tip.tessie.tried.lure': TIP, 'tip.tessie.tried.pounce': TIP,
  // skills v2 (v2/living/tessiePlayer.js PASSIVE_LINE, POUNCE_LINE, MOVED_LINE): the first press of a passive's slot, the first Pounce, the
  // older save's refunded points; once ever each
  'tip.tessie.passive': TIP, 'tip.tessie.pounce': TIP, 'tip.tessie.skills.v3': TIP,
  // the RPG's reasons for a skill that did nothing (v2/living/tessiePlayer.js SURGE_LINES, SKILL_LINES), once ever each
  'tip.tessie.surge.upright': TIP, 'tip.tessie.surge.light': TIP,
  'tip.tessie.repeat': TIP,
  'tip.tessie.first.sail': TIP, 'tip.tessie.first.halcyon': TIP, 'tip.tessie.first.glass': TIP, 'tip.tessie.first.kayak': TIP, 'tip.tessie.first.rival': TIP,   // a first of a type (tessiePlayer.js FIRST_LINES), once ever each
  'tip.tessie.first.still': TIP, 'tip.tessie.first.paddle': TIP, 'tip.tessie.first.runabout': TIP, 'tip.tessie.first.jetski': TIP,
  'tip.helm.halcyon': TIP,   // the two-boats cue (owner, 2026-11-27): "That's her ahead — the Halcyon. You're at her helm." once ever, after the first sail's intro (firstDue holds it), from v2/ui/sail.js HELM_LINE
  'tip.tessie.marked': TIP,   // a boat Sonar marked or Lure called pays half again (v2/sim/tessieBounty.js marked), once ever
  'tip.tessie.locked': TIP,   // the same boat wrecked again within 2 min pays half (v2/sim/tessieBounty.js repeatS)
  // a press or a tap refused, with the way out (the planner, the double-tap mark, the pilot)
  'mark.set': MUST,   // "Mark set. Click NAV to sail there.": the answer to a double-click; said at once
  'tessie.cheat': MUST,
  'tessie.paddle': MUST,   // the paddle-wheeler soaked: "Paddle-wheeler soaked. +10 XP" (v2/living/tessiePlayer.js PADDLE_LINE), the answer to the player's own strike (she never goes over, so the line says it counted)
  'glider.flight': MUST,   // a flight picked in the air (Arcade or Sim): "Sim from the next launch or retry." (v2/living/gliderPlayer.js modeLine), the answer to the player's own pick
  'tessie.sonar': MUST,   // skills v2's Sonar: "Sonar: 6 boats found for 8 s." (v2/sim/tessieSonar.js sonarLine), the answer to the player's own key   // Tessie's cheat mode on or off (v2/sim/tessieCheat.js): the answer to the code the player typed
  'refuse.plan': MUST, 'refuse.mark': MUST, 'refuse.pilot': MUST, 'refuse.dest': MUST, 'refuse.course': MUST,
  // NAV's own beat (ui/autopilot.js tip 'beat', once per device by sail.js): it says why the boat tacks by itself, so it shows at once
  'nav.beat': MUST,
  'course.wrongSide': MUST,                                          // a practice mark rounded the wrong way: go round again
  // first-time teaching, once ever
  first: TIP,                                                        // the first sail's intro line (v2/ui/firstSail.js)
  'hint.pull': TIP, 'hint.ease': TIP, 'hint.irons': TIP, 'hint.tack': TIP, 'hint.gybe': TIP, 'hint.heavy': TIP, 'hint.gusts': TIP, 'hint.chart': TIP,
  'sea.motorKeys': TIP, 'sea.sailsDown': TIP, 'sea.engine': TIP, 'sea.dawn': TIP, 'sea.sheets': TIP,
  'sea.letFlyJib': TIP, 'sea.letFlyJibPlain': TIP, 'sea.letFlyBoth': TIP,
  'tip.first.nav': TIP, 'tip.first.irons': TIP,                      // the first sail's new lines (v2/ui/firstHints.js): NAV after 90 s of steering, the way out of irons
  'tip.tessie.story': TIP,                                           // her first entry ever: the legend in one line (v2/living/tessiePlayer.js)
  'tip.glider.bank': TIP, 'tip.glider.flare': TIP, 'tip.glider.dive': TIP, 'tip.glider.brake': TIP, 'tip.glider.run': TIP, 'tip.glider.winch': TIP,   // the glider's first flight: how to bank, how to flare near the ground, the dive to the trees, the craft's way down, the hill launch's run, the winch's skip (v2/living/gliderPlayer.js TIPS)
  'tip.glider.ring': TIP,   // a course's start ring near in free flight: fly through it
  'tip.plan': TIP,                                                   // the chart's first open: how to add a waypoint
  'tip.helm': TIP,                                                   // the bar's helm-view nudge
  'tip.logbook': TIP,                                                // the first find: "… added to your logbook" (no L cap on v2)
  'tip.calm': TIP,                                                   // the Calm HUD's first fade: "Move the mouse to show the helm"
  'cruise.look': TIP,                                                // Cruise: the look-round line
  // Regatta: the coach's steps the player must act on, the committee's calls about the player
  'race.prestart': MUST, 'race.gun': MUST, 'race.ocs': MUST, 'race.penalty': MUST, 'race.wrongSide': MUST, 'race.flying': MUST, 'race.layline': MUST,
  'race.beat': TIP, 'race.rounding': TIP, 'race.run': TIP,
  'moment.giveWay': MUST,                                            // a rival with right of way converging: duck or tack
  'officer.rc_one_min': MUST, 'officer.rc_thirty': MUST, 'officer.rc_start': MUST, 'officer.rc_ocs_me': MUST, 'officer.rc_ocs_easy': MUST,
  'officer.rc_wrong': MUST, 'officer.rc_pen_pst': MUST, 'officer.rc_pen_wl': MUST, 'officer.rc_pen_mark': MUST,
});
export const classOf = (kind) => LEAN_CLASS[kind] ?? CHAT;
export const COACH_HINTS = Object.freeze(['pull', 'ease', 'irons', 'heavy']);   // the Coach's own words: pull in, ease out, bear away (in irons), ease or reef
// A TIP that may show again (a nudge, not a lesson): at most max times a session, never within everyS of its own last showing, and
// never once retired (lean.retire(kind): the player did it; kept in the same store as the once-ever marks). The gap and busy rules hold (a LEAN_JUMP kind: below).
// A TIP that is the only door into a feature (it must not miss a whole moment): it jumps the gapS rule, and a busy() moment holds it
// for at most busyMaxS of asking (then it shows anyway); the MUST hold, once-ever, retire and LEAN_REPEAT rules hold.
// afterS: a LEAN_JUMP kind still waits this long after the last line, so the line it follows is read (0: none). The level-up line
// ("Level N: pick one skill to grow: [1] or [2].") is the only door to the pick (a press picks only while it is up), so it jumps the gap
// too: a why-line or a first-time line that took the row a moment before no longer holds it back 20 s (it waits out a note's 7 s)
export const LEAN_JUMP = Object.freeze({ 'tip.tessie.level': Object.freeze({ busyMaxS: 3, afterS: 7 }),
  'tip.glider.run': Object.freeze({ busyMaxS: 3, afterS: 2 }) });   // the hill launch's run: the only way off the ramp
export const LEAN_REPEAT = Object.freeze({ 'tip.tessie.level': Object.freeze({ everyS: 0, max: Infinity }),
  ...Object.fromEntries(['sailsHint', 'engineHint'].map((k) => [`sea.${k}`, Object.freeze({ everyS: 60, max: 8 })])) });   // the control hints: controlHints.js keeps its own per-situation clock   // the level line keeps its own clock (tessieLevelUp.js)
// A line that arrives with no kind (the shared modules that never pass one: the bar's say, the Calm HUD's line, the logbook's find,
// the practice marks, the kayaks' and Tessie's call-outs): its kind by its text. The few that teach or must be acted on are named;
// every other is chatter. sail.js fills the kind in before the hint row sees the line.
const TEXT_KIND = new Map([
  ['the helm', 'tip.helm'], ['Tap Helm for the helm view', 'tip.helm'], ['hold Y · the helm', 'tip.helm'],   // the bar's helm-view nudge, each hand
  [CALM_LINE.mouse, 'tip.calm'], [CALM_LINE.touch, 'tip.calm'],                                             // the Calm HUD's first fade
  ['no room for a course here', 'refuse.course'],                                                          // the practice marks' Lay refused
]);
export function textKind(text) {
  const t = String(text ?? '').replace(/<[^>]*>/g, '').trim();
  if (TEXT_KIND.has(t)) return TEXT_KIND.get(t);
  if (/ — added to your logbook$/.test(t)) return 'tip.logbook';                                           // the first find (src/sail/findLine.js)
  if (/: wrong side, go round again$/.test(t)) return 'course.wrongSide';                                  // a practice mark missed
  return 'chat';
}
// the phone rule's word for a lean kind (src/ui/phoneQuiet.js PHONE_KEEP): a refusal answers the player's tap ('reply'), so a
// phone keeps what it kept before
const PHONE_KIND = { 'mark.set': 'reply', 'refuse.plan': 'reply', 'refuse.mark': 'reply', 'refuse.pilot': 'reply', 'tip.plan': 'reply', 'nav.beat': 'reply', 'knock.warn': 'stuck' };
const phoneKind = (kind) => PHONE_KIND[kind] ?? kind;

export function createLeanSkipper({ phone = null, storage = globalThis.localStorage ?? null, busy = () => false, coachSays = () => false, firstDue = () => false, P = LEAN } = {}) {
  let t = 0, lastAt = -Infinity, mustAt = -Infinity;
  const holds = new Set();   // a channel's own manoeuvre (Regatta's mark rounding): hold('rounding', on)
  let seen = new Set();
  try { const v = JSON.parse(storage?.getItem(P.storeKey) ?? '[]'); if (Array.isArray(v)) seen = new Set(v); } catch { /* blocked or bad: no memory this visit */ }
  const counts = {}, kindAt = {};   // LEAN_REPEAT kinds: shown this session, and when last
  const remember = (kind) => { if (seen.has(kind)) return; seen.add(kind); try { storage?.setItem(P.storeKey, JSON.stringify([...seen])); } catch { /* private mode: once a visit */ } };
  const isBusy = () => { if (holds.size) return true; try { return !!busy(); } catch { return false; } };
  const phoneOn = () => !!phone?.on;
  // may a TIP of this kind show now (no marks made)
  const again = (kind) => { const r = LEAN_REPEAT[kind]; return !r || ((counts[kind] ?? 0) < r.max && t - (kindAt[kind] ?? -Infinity) >= r.everyS); };
  const jumpWait = {};   // LEAN_JUMP kinds held by a busy moment: { from (the first ask while busy), at (the last) }
  const busyHolds = (kind, j) => {
    if (!isBusy()) return false;
    let w = jumpWait[kind]; if (!w || t - w.at > 2) w = jumpWait[kind] = { from: t, at: t };   // a new wait once the asking had stopped
    w.at = t;
    return t - w.from < j.busyMaxS;
  };
  const introWaits = (kind) => { if (kind === 'first') return false; try { return !!firstDue(); } catch { return false; } };
  const tipOk = (kind) => {
    if (introWaits(kind)) return false;
    const j = LEAN_JUMP[kind];
    if (j) return !seen.has(kind) && again(kind) && t - mustAt >= P.mustHoldS && t - lastAt >= (j.afterS ?? 0) && !busyHolds(kind, j);
    return !seen.has(kind) && again(kind) && !isBusy() && t - lastAt >= P.gapS && t - mustAt >= P.mustHoldS;
  };
  // the one gate: MUST at once; TIP once ever into a quiet moment; CHAT never. mark: the line will show (stamp the clocks)
  function pass(kind, { mark = true } = {}) {
    const c = classOf(kind);
    if (c === MUST) { if (mark) { lastAt = t; mustAt = t; } return true; }
    if (c === TIP && tipOk(kind)) { if (mark) { lastAt = t; delete jumpWait[kind]; if (LEAN_REPEAT[kind]) { counts[kind] = (counts[kind] ?? 0) + 1; kindAt[kind] = t; } else remember(kind); } return true; }
    if (c === CREW) return t - mustAt >= P.mustHoldS;
    return false;
  }
  return {
    get on() { return true; },   // controlsHint takes the phone rule's path: no keep-turning line, no look-round, breeze or whisper lines
    update(dt, s) { t += dt; phone?.update?.(dt, s); },
    // a note or a flash of this kind (controlsHint note/flash): false drops it
    allow(kind) {
      if (!pass(kind, { mark: false })) return false;
      if (phoneOn() && !phone.allow(phoneKind(kind))) return false;
      return pass(kind);
    },
    // the skill model's needs ([{ hint }], its order) → the one line that may show now, or []
    wants(needs = []) {
      if (t - mustAt < P.mustHoldS) return [];
      const from = phoneOn() ? phone.wants(needs) : needs;
      let coach = false; try { coach = !!coachSays(); } catch { coach = false; }
      for (const n of from) { const k = `hint.${n.hint}`; if (coach && COACH_HINTS.includes(n.hint)) continue; if (classOf(k) === MUST || (classOf(k) === TIP && tipOk(k))) return [n]; }
      return [];
    },
    said(name, o = {}) { const k = `hint.${name}`; lastAt = t; if (classOf(k) === TIP) remember(k); if (phoneOn()) phone.said(name, o); },
    firstShown() { phone?.firstShown?.(); },
    // another channel's line (Cruise's quiet line, Regatta's card): the same classes and the same clock
    gate(kind) { return pass(kind); },
    retire(kind) { remember(kind); },   // a LEAN_REPEAT kind the player no longer needs: never again (stored)
    hold(name, on) { if (on) holds.add(name); else holds.delete(name); },
    classOf,
    get busy() { return isBusy(); },
    get state() { return { t, lastAt, mustAt, seen: [...seen], counts: { ...counts }, phone: phone?.state ?? null }; },
  };
}

// The two-boats line (tip.helm.halcyon, asked from ui/sail.js every 2 s) is asked only in Sail with the cockpit up, and not while a harbour
// pilot drives her (the sail-out from the slip, Sail here's way home): it waits and shows after, under the tip rules above.
export const helmLineAsk = ({ cockpit = false, up = false, race = false, pilotRuns = false } = {}) => !!cockpit && !!up && !race && !pilotRuns;
