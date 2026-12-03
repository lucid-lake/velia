// Play as Tessie on the page (owner, 2026-11-20, every default approved). Her chunk only
// (living/tessie.js re-exports it), made by main.js where feature('playTessie') is on: a phone never loads a line of it.
//   the swap      one state (as 'boat' | 'tessie', entered from the menu's Boat plate, T (or a tap on the skipper's line
//                 "Tessie's up." on a tablet) while she shows herself, or "Be Tessie" on her chart mark); the skipper sails the Halcyon away from her while you are her (sim/tessieFlee.js); T swaps back
//   her hands     W S A D / arrows, Space or a left click on the water (the bite), T (back), C (first ↔ third person); the boat's keys do nothing
//                 while you are her (one key map per vessel). The owner's final scheme (2026-11-20): drag to look (the camera's pitch steers
//                 her depth), W A S D swim about the camera, Shift dashes (a press, 1.8 s, then a 4.5 s cooldown), Space (or a
//                 left click: createClickBite) bites, C first ↔ third person, T back; a tablet: a floating thumbstick, a drag outside it looks, one big Bite button (feature('tessieTouch'))
//   the camera    behind her neck (ui/tessieCam.js), the swap's glide under 120 m, the veil over it or under reduced motion
//   the hits      the corners on the boat ahead, the fall's hit, the knockdowns (the lake's sailboats, the glass boat, your Halcyon),
//                 the kayakers splashed and spooked only (sim/tessieHits.js)
//   the HUD       the cockpit folded (calmHud's shot rule reads services 'tessiePlay'), her depth dial bottom left, the four corners, the
//                 top bar's Halcyon | Tessie (Tessie lit amber), her teaching lines on Sail's skipper line (tip(): 'tip.tessie.*' kinds, the
//                 lean skipper's once-ever, 20 s gap and busy rules, key caps inline; no status lines), her key legend (Sail's own component)
//   the sound     the rush with her speed, the low-pass under the surface, her breath on each surfacing (living/tessie-sound.js swim)
//   phase 2a      (owner, 2026-11-20, every default approved): the eye goes under with her (ui/tessieCam.js under,
//                 waterAt and floorAt from the page); E rises and Q sinks (held; Shift + E at the surface breaches), the look's climb rate
//                 (desktop; settings "Dive by looking" is on there), the tablet's ▲ Up and ▼ Down (72 px beside Bite; the look drag only
//                 looks), the dial 0–20 m with a ▲/▼ while she climbs or sinks faster than 0.2 m/s, the outline aid gone while the eye is
//                 under, the first dive's line once ("Hold Q to dive. E comes up."), the first time past 6 m "Look up to see the boats.",
//                 the key line with UP E · DOWN Q; settings (ui/tessieSettings.js): Invert up/down (off), Camera follows her (on)
//   const P = createTessiePlayer({ plugin, B, depthAt, busy, tour, kayaks, birthplaces, veil, project, focal, canvas, mode, race,
//                                  knocked, reduced, services, touch, headless, waterAt, floorAt, underOn, settings })
//   P.step(dt) after her plug-in's step; c = P.camera(dt, c, orbit) last in placeCamera; P.threat() for the busy lake's escape;
//   P.become(entry) / P.back(); P.active; P.stats()
//   the RPG       (rpg: ?tessierpg=1; v2/sim/tessieBounty.js) each knockdown she makes is scored into her bounty by its kind, the depth and
//                 HIDDEN at the strike's start and whether the boat had seen her (within RPG.seenS before it); a breach, a fall or a
//                 surfacing that splashes a kayak pair scores one splash a pair (RPG.splashS apart); her legend's first line shows her
//                 level and its XP fill; a click or tap on her depth dial or her sonar opens the Logbook on its Tessie page; a South
//                 Lake runabout knocked down and the jet ski's rider splashed count too. Phase 2: five slots (Digit1 … Digit5, a click
//                 or tap) with rank pips; a level reached says "Level N: click the ▲ above a skill to grow it." on the skipper's line; the slots
//                 a point can go to glow and carry a small ▲ chevron above them that spends the point (or Alt/Ctrl + the slot's number) (v2/sim/tessieLevelUp.js); a slot press
//                 is always the skill's own (phases 3–5); the Dash's
//                 rank sets its burst, cooldown and bite (v2/sim/tessieSkills.js DASH_RANKS)
// Phase 3 (the RPG): Sonar (slot 2) and Lure (slot 3) by rank (v2/sim/tessieSkills.js SONAR_RANKS, LURE_RANKS; their rings on
// the slots, keys 2 and 3, a click or tap). Lure (skills v2: curiosity, never a pull): her tail flick leaves a boil of jumping fish off
// her side; the rank's nearest boats that have not seen her notice it after 1.5–4 s and come over by themselves to look from the rank's
// look distance (v2/sim/tessieLure.js, sim/curious.js: the busy lake's sailboats, the glass boat, rank 4 the Halcyon's skipper; the
// kayakers paddle in and drift); a crew member stands and points on the two nearest lured sailboats (render/lureCrew.js); no line on
// the screen, a "?" on their blips in the dial; a boat that sees her forgets it. Sonar (skills v2, made obvious): one bright cyan ring sweeps out over the water in 1.6 s; each boat it reaches gets cyan
// corner brackets, a cyan glow at its waterline and a pin with its type glyph and range (an arrow at the screen's edge when off screen;
// rank 2 an eye on a boat that has seen her, rank 3 heading dots), "N FOUND" on the dial, the line "Sonar: N boats found for 8 s."
// (v2/sim/tessieSonar.js); the boats within SONAR.hearM hear it unless she is HIDDEN. A free trial is spent only when the skill really fires (ready, not cooling)
// Skills v2 (the RPG): three actives you press, Dash (1), Sonar (2), Lure (3), and two passives that work on their own, Nimble (4)
// and Pounce (5): round tiles marked AUTO; pressing 4 or 5 does nothing (the first press ever says one line, PASSIVE_LINE); Alt + 4 or
// 5 still spends a point. Nimble: her turn rates, the turn's ramp and her acceleration by rank (sim/tessiePlay.js nimble(); the tile
// brightens while she turns tighter than her base). Pounce (v2/sim/tessiePounce.js): the leap when a Dash ends at a boat 10 m to the
// rank's reach ahead (the Breach's arc and landing from where she is: sim/tessiePlay.js leap(), v2/sim/tessieBreach.js), the slap
// when a hull is within the rank's reach of her back half (her tail lifts 0.6 s, then the Tail Surge's swell: v2/sim/tessieSurge.js);
// one at a time, then its cooldown; never on a kayak, a boat in its grace, or in a race. A leap lined up turns the corners amber with a
// small arc. A Pounce free try is spent only when it fires on a boat
// Phase 6a (the RPG): the lake grows wary by her level (v2/sim/tessieWary.js): the boats' sight at the surface 60 m (levels 1–5) → 90 m
// (6+: the threat's seeM, read by the busy lake's evade and her HUD's seen marks); the kayak pairs keep 100 m off her water (6+: the
// fleet's berth); two chatter lines once each on the skipper's line when a boat first sees her (6+, not under ?chatter=0: chatter());
// 13+: the Halcyon's skipper is never lured (he flees at the first ring). The boats at anchor are targets (anchored(): knocked down
// at anchor, 'anchored' → the bounty's 'still'), a Regatta rival is one whenever a race's source lists it (rivals(): entries with knock(side); none yet),
// the paddle-wheeler's splash scores; a set completed says its legend line once on the skipper's line
import { createTessiePlay, LINES as PLAY_LINES, PLAY } from '../sim/tessiePlay.js';
import { hitRule, createTessieHits, hullDist } from '../sim/tessieHits.js';
import { PADDLE } from '../sim/paddleWheeler.js';
import { createSwap } from '../sim/tessieSwap.js';
import { isRace } from '../engine/modes.js';   // a race: the mode table's race rows
import { createFlee } from '../sim/tessieFlee.js';
import { createTessieCam, createGlide, needsVeil } from '../ui/tessieCam.js';
import { heightAt as tessieHeightAt, reachAt } from '../sim/tessie.js';
import { tessieSettings } from '../ui/tessieSettings.js';   // phase 2a: Invert up/down, Camera follows her
import { mountHud, hudLayout, capLine, HUD, diveDialSvg, diveReading, paintDive } from '../ui/tessieHud.js';   //: the sonar, the skills row, her keys on the right edge
import { skillOfCode, RPG_SLOT_COUNT, createSkills, RPG_SKILLS_TABLE, LURE_RANKS, SONAR_RANKS, NIMBLE_RANKS, LURE_CAST_S, growthOf } from '../sim/tessieSkills.js';
import { POUNCE, POUNCE_RANKS, pounceLeap, pounceSlap, leapLined } from '../sim/tessiePounce.js';   // skills v2: Pounce, a passive
import { LURE, lureTargets, lureHops } from '../sim/tessieLure.js';
import { CURIOUS } from '../sim/curious.js';
import { SONAR, MARK_H, sonarPing, sonarLine, sonarTicks, rimMarks, markRing, pulseR, pulseU } from '../sim/tessieSonar.js';
import { blipGlyph, blipPath } from '../ui/tessieHud.js';   // skills v2's Sonar: each found boat's pin carries its type glyph
import { SURGE, surgeResolve, awaySide as surgeAway } from '../sim/tessieSurge.js';   // Pounce's slap: the Tail Surge's swell
import { BREACH, breachSlowK, breachLanding, breachBeside } from '../sim/tessieBreach.js';   // Pounce's leap: the Breach's arc and landing
import { Press } from '../../src/ui/pointer.js';
import { createTessieBounty, BOUNTY, BOUNTY_KIND, SKILL_ORDER, SKILL_NAMES, SETS, splashType, isPassive } from '../sim/tessieBounty.js';
import { waryOf, WARY, chatterLine } from '../sim/tessieWary.js';   // phase 6: the lake grows wary by her level
import { createLevelUp, LEVEL_UP } from '../sim/tessieLevelUp.js';
import { frameK } from '../sim/tessieFit.js';   // the camera's pull-back for the struck boat's size
import { createWreckFocus, FOCUS } from '../sim/tessieFocus.js';   // after a wreck: she turns to it, the eye eases round to keep it in view
import { CHEAT, createCheatCode, cheatBounty } from '../sim/tessieCheat.js';   // the cheat mode (?tessiecheat=1 or the typed code): every skill, no cooldown, the save untouched
import { useSkill, SKILL_EMPTY } from '../sim/tessieTrials.js';   // the RPG: a slot's own press, the free trials of a locked skill   // the RPG, phase 2: the level-up line, the halo, the pick   // the Tessie RPG (rpg, ?tessierpg=1): each wreck scored into her bounty and level   // the click rule the look drag uses (v2/ui/touch.js): under 5 px and 250 ms is a click

const DEG = Math.PI / 180;
// the skills' own looks (each skill its own, none a flat ring; the water's: render/creature-map.js via sim/tessieWaves.js, the spray's:
// living/tessie-fx.js skill(), at the tier's share, src/core/features.js tessieSkillFx):
//   dash    a boil where she kicks (the churn and a low dome of spray), her V twice as strong, the bow's two sheets of spray and a white
//           churned trail while she runs at the surface
//   lure    ripples closing in on her (three inward trains), small fish flicking out of the water toward her, her tail's flick; the lured
//           boats' short dashed lines toward her (the only marks drawn for it)
//   sonar   one thin, quick pulse running out to the range, its front bright about her heading (the sweep); each boat's mark flashes as
//           the pulse reaches it (the only ring a skill draws)
//   slap    (Pounce) the tail's lift churning the water; the slap's spray, a raised swell rolling out to the ring radius with spume off
//           its crest and foam on its top, a sheet of spray up each boat's side as it reaches it
//   leap    (Pounce) the climb's V on the water over her (from below); the landing's tall column, its crown, a short heavy landing wave
export const SKILL_FX = Object.freeze({
  dash: Object.freeze({ boilNose: 4, bowNose: 1.3, wakeK: 1.8, trailEveryS: 0.35, trailS: 1.5, trail: Object.freeze({ r: 1.3, amp: 0.85, grow: 0.9 }), boilS: 1.6, boil: Object.freeze({ r: 2.6, amp: 1, grow: 1.8 }) }),
  lure: Object.freeze({ amp: 0.09, width: 2.2, plop: 0.18, shimmerS: 2.6 }),
  slap: Object.freeze({ stirS: 1.4, stir: Object.freeze({ r: 2.2, amp: 0.7, grow: 1.0 }), amp: 1.3, width: 3.0, churnS: 2.4, churn: Object.freeze({ r: 3, amp: 1, grow: 2.2 }), crestEveryS: 0.06, crestN: 22 }),
  leap: Object.freeze({ swellS: 3.4, swell: Object.freeze({ speed: 9, maxR: 24, amp: 0.8, width: 2.0 }), churnS: 3.6, churn: Object.freeze({ r: 4, amp: 1, grow: 1.5 }) }),
});
const LURE_LINES = 0;   // skills v2: no lines from the lured boats (the world tells it)
export const TESSIE_KEYS = new Set(['ShiftLeft', 'ShiftRight', 'KeyW', 'KeyS', 'KeyA', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyT', 'KeyC', 'KeyE', 'KeyQ', 'Digit1']);   // phase 2a: E rises, Q sinks
// the boat's keys: nothing while you are her (F: the bite's old second key, owner 2026-11-24: Space and the click are enough; R, Q, E, Z, X, Y, K, G, I, J, U, + and −; B, ` and 0 too)
const INERT = new Set(['KeyF', 'KeyR', 'KeyZ', 'KeyX', 'KeyY', 'KeyK', 'KeyG', 'KeyI', 'KeyJ', 'KeyU', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'Digit0', 'KeyB', 'Backquote', 'Digit2', 'Digit3', 'Digit4', 'Digit5']);   // Digit2 … 5: the skills row's slots (flag off: reserved, they do nothing)
const COUNT_KEY = 'lakeshore.tessie.knocks.v1';   // her lines' once-ever marks are the lean skipper's store now (v2/ui/leanSkipper.js 'tip.tessie.*')
export const RPG = Object.freeze({ seenS: 45, splashS: 45, kinds: BOUNTY_KIND,   // a hit's kind → its bounty type (the rest come with their boats)
  slotCodes: Object.freeze({ Digit1: 'dash', Digit2: 'sonar', Digit3: 'lure', Digit4: 'nimble', Digit5: 'pounce' }),   // the five slots' number keys (4 and 5: passives, a press does nothing)
  stillV: 0.3, readS: 0.25 });   // m/s over her drift: still (the waiting line's 2 s); s between two reads of the save (the halo, the ranks)
// Pounce's slap's reasons when it tipped nothing (the Tail Surge's lines; once ever each on the skipper's line, v2/ui/leanSkipper.js)
export const SURGE_LINES = Object.freeze({
  upright: Object.freeze({ kind: 'tip.tessie.surge.upright', text: 'It only heeled. Slap closer, or a boat leaning in the wind.' }),
  light: Object.freeze({ kind: 'tip.tessie.surge.light', text: 'Light wind: the wave only heels them.' }),
});
// a slot press that did nothing, and why (the RPG; once ever): a locked skill with no free try left
export const SKILL_LINES = Object.freeze({
  locked: Object.freeze({ kind: 'tip.tessie.locked', text: (name) => `${name} is locked. Level up to pick it.` }),
});
// skills v2: the first press ever of a passive's slot (one line, once ever, whichever is pressed first); the first Pounce; an older save's
// ranks refunded as points (the bounty's moved)
export const PASSIVE_LINE = Object.freeze({ kind: 'tip.tessie.passive', nimble: 'Nimble is always on: she turns tighter.', pounce: 'Pounce is always on: Dash at a boat and she pounces.' });
export const POUNCE_LINE = Object.freeze({ kind: 'tip.tessie.pounce', text: 'Dash at a boat and she pounces.' });
export const MOVED_LINE = Object.freeze({ kind: 'tip.tessie.skills.v3', text: (n) => `Tessie's skills changed: your ${n} point${n === 1 ? ' is' : 's are'} back.` });
// the first wreck of a boat wrecked within BOUNTY.repeatS before (the RPG; once ever): why the bounty paid less
export const REPEAT_LINE = Object.freeze({ kind: 'tip.tessie.repeat', text: 'Same boat again: half the bounty. Find a fresh one.' });
// the first wreck of a boat Sonar marked or Lure called (BOUNTY.marked, within BOUNTY.markedS; once ever): why it paid more
// the first wreck (or splash) of each boat type (the bounty's × 3; once ever each, a TIP): a short line to mark it. Said after the
// level-up line when the same wreck reached a level (the level line is never pushed back by it)
export const FIRST_LINES = Object.freeze({ sail: 'First sailboat over.', halcyon: 'First Halcyon. Sorry, skipper.', glass: 'First glass boat.',
  kayak: 'First kayak pair. Just wet.', rival: 'First Regatta rival.', still: 'First boat at anchor.', paddle: 'First paddle-wheeler. Soaked decks.',
  runabout: 'First runabout.', jetski: 'First jet ski. He ducked.' });
export const firstKind = (type) => `tip.tessie.first.${type}`;
// the paddle-wheeler soaked (every hit: she never goes over, so the line is how the player knows it counted): its kind is the
// answer to the player's own strike (v2/ui/leanSkipper.js 'tessie.paddle'); xp: the bounty's (null: no RPG, no number)
export const PADDLE_LINE = Object.freeze({ kind: 'tessie.paddle', text: (xp) => (xp != null ? `Paddle-wheeler soaked. +${xp} XP` : 'Paddle-wheeler soaked.') });
// her leader kept out of the paddle-wheeler's hull (m beyond its box; only while her nose is shallower than underM: deeper she passes under)
export const PADDLE_HOLD = Object.freeze({ marginM: 0.5, underM: 2.5 });
const PADDLE_DECKS = Object.freeze(PADDLE.decks.slice(0, 2));   // m: the main and second deck edges the soak runs off
export const MARKED_LINE = Object.freeze({ kind: 'tip.tessie.marked', text: 'Sonar or Lure first: that boat pays half again.' });
const HALCYON = { L: 8.5, B: 3.0 }, BUSY_HULL = { L: 8.5, B: 3.0 }, GLASS = { L: 12.2, B: 3.8 };
export const PLAYER = Object.freeze({ offM: 150, veilOut: 0.22, veilIn: 0.4, reachDelayS: 2, reachM: [100, 90, 115, 80, 125], reachConeDeg: 20, nextDelayS: 6, nextNearM: 220, nextM: Object.freeze([170, 150, 190, 130, 210]), holdNearM: 30, dialM: 20, arrowV: 0.2, lookUpM: 6, fastS: 3, chevV: Object.freeze([1.5, 6.5, 15]), dashLineS: 2 });   // nextDelayS, nextNearM, nextM: the RPG's next boat after a wreck (6 s on, none upright and fresh within 220 m: one laid 130–210 m ahead)   // dashLineS: a boat in her corners out of reach this long, once ever: the dash's line   //: the fast line after 3 s swimming at the surface; the speed chevrons lit past 1.5, 6.5 and 15 m/s   // phase 2a: the dial's 0–20 m, its ▲/▼ past 0.2 m/s, the first dive's line, the first time past 6 m

const MARK = '<svg viewBox="0 0 32 20" aria-hidden="true"><path d="M2 15c3-1 4-6 7-6s3 5 6 5 3-6 6-6c2 0 3 2 3 4M24 12c1-4 1-8 4-9 1.5-.5 2.5.6 2 2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M1 17.5h30" stroke="currentColor" stroke-width="1" opacity=".55"/></svg>';
const BOAT_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v13M12 4l6 11h-6M11 6L6 15h5"/><path d="M3 18h18l-2 3H6z"/></svg>';
// the boat's own HUD, gone while you are her and back when you give her back (owner, 2026-11-21: the instrument plate's COG, TWS, TWA,
// VMG, HEEL, RUD showed while playing as Tessie): the nav column's instruments, the cockpit's DOM (its 3D station folds by sail.js
// dashHidden), the chart, the trim readouts and the Pro recess, the throttle's word, the dock, the first sail's coaching chips, the
// Calm HUD's "show the helm" mark and fold tab, the hands, Sail's key legend, the bar's mode pills
const BOAT_HUD = Object.freeze(['#hands', '.lk-nav', '.lk-chart', '.lk-cv', '.lk-puck', '.lk-tackb', '.lk-cp', '.lk-cpx', '.lk-thr', '.lk-dock', '.lk-tp',
  '.lk-pro', '.lk-inst', '.lk-guide', '.lk-calm-mark', '.lk-fold', '.lk-view .pill:not(.lk-tsw)', '.lk-view .xt[data-x=mode]', '.lk-keys.lk-edgepair:not(.tp-keys)']);   // Sail's legend, not hers (tp-keys: the same component)
const PLAYER_CSS = `#lk-tplay{position:fixed;inset:0;z-index:4;pointer-events:none;font:400 15px/1.2 var(--lk-ui,system-ui);color:var(--lk-ink,#f3ecdc)}
#lk-tplay [hidden]{display:none!important}
#lk-tplay .tp-aim{position:absolute;left:0;top:0;width:0;height:0}
#lk-tplay .tp-aim i{position:absolute;width:16px;height:16px;border:0 solid rgb(var(--lk-cream) / .85)}
#lk-tplay .tp-aim i:nth-child(1){left:0;top:0;border-left-width:2px;border-top-width:2px}
#lk-tplay .tp-aim i:nth-child(2){right:0;top:0;border-right-width:2px;border-top-width:2px}
#lk-tplay .tp-aim i:nth-child(3){left:0;bottom:0;border-left-width:2px;border-bottom-width:2px}
#lk-tplay .tp-aim i:nth-child(4){right:0;bottom:0;border-right-width:2px;border-bottom-width:2px}
#lk-tplay .tp-aim b{position:absolute;left:50%;bottom:-22px;transform:translateX(-50%);font:500 13px/1 var(--lk-ui,system-ui);font-variant-numeric:tabular-nums;text-shadow:0 0 4px rgb(var(--lk-brand-navy) / .8)}
#lk-tplay .tp-aim[data-reach] i{border-color:rgb(var(--lk-amber,240 172 64))}
#lk-tplay .tp-aim[data-reach] b{color:rgb(var(--lk-amber,240 172 64))}
#lk-tplay .tp-aim[data-pounce]::before{content:'';position:absolute;left:50%;top:-20px;width:44px;height:22px;margin-left:-22px;box-sizing:border-box;border:2.5px solid rgb(var(--lk-amber,240 172 64));border-bottom:0;border-radius:44px 44px 0 0}   /* Pounce: a leap lined up, a small arc over the corners */
#lk-tplay .tp-ghost{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
#lk-tplay .tp-ghost path{fill:none;stroke-linecap:round;stroke-linejoin:round}
#lk-tplay .tp-zone{position:absolute;left:0;top:70px;bottom:0;width:40%;pointer-events:auto;touch-action:none}
#lk-tplay .tp-stick{position:absolute;width:120px;height:120px;margin:-60px 0 0 -60px;border-radius:50%;border:1.5px solid rgb(var(--lk-cream) / .55);background:rgb(var(--lk-brand-navy) / .25);pointer-events:none}
#lk-tplay .tp-stick .knob{position:absolute;left:32px;top:32px;width:56px;height:56px;border-radius:50%;background:rgb(var(--lk-cream) / .85)}
#lk-tplay .tp-look{position:absolute;left:40%;right:0;top:70px;bottom:0;pointer-events:auto;touch-action:none}
#lk-tplay .tp-lunge{all:unset;box-sizing:border-box;position:absolute;pointer-events:auto;touch-action:none;display:flex;align-items:center;justify-content:center;border-radius:50%;cursor:pointer;
  background:var(--lk-glass-dense,rgb(var(--lk-brand-navy) / .8));border:1.5px solid rgb(var(--lk-cream) / .6);color:var(--lk-ink,#f3ecdc);font:600 14px/1 var(--lk-ui,system-ui);letter-spacing:.12em;text-transform:uppercase}
#lk-tplay .tp-lunge{right:28px;bottom:28px;width:104px;height:104px}
#lk-tplay .tp-lunge[data-rest]{opacity:.5}
#lk-tplay .tp-ud{all:unset;box-sizing:border-box;position:absolute;pointer-events:auto;touch-action:none;display:flex;align-items:center;justify-content:center;width:72px;height:72px;border-radius:50%;cursor:pointer;
  background:var(--lk-glass-dense,rgb(var(--lk-brand-navy) / .8));border:1.5px solid rgb(var(--lk-cream) / .6);color:var(--lk-ink,#f3ecdc);font:600 13px/1 var(--lk-ui,system-ui);letter-spacing:.08em}
#lk-tplay .tp-up{right:148px;bottom:110px}
#lk-tplay .tp-dn{right:148px;bottom:24px}
#lk-tplay .tp-ud[data-dim]{opacity:.45}
#lk-tplay .tp-ud:active,#lk-tplay .tp-ud[aria-pressed=true]{background:rgb(var(--lk-amber,240 172 64) / .25)}
#lk-tplay [data-door]{pointer-events:auto;cursor:pointer}
#lk-tplay .tp-world{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible;pointer-events:none}
#lk-tplay .tp-world ellipse{fill:none;stroke:rgb(var(--lk-cream) / .62);stroke-width:1.5}
#lk-tplay .tp-world line{stroke:rgb(var(--lk-cream) / .62);stroke-width:1.5;stroke-linecap:round}
#lk-tplay .tp-world[hidden]{display:none}
#lk-tplay .tp-world .lu{stroke:rgb(var(--lk-cream) / .85);stroke-width:1.8;stroke-dasharray:4 8}
#lk-tplay{--tp-cyan:104 228 240}
#lk-tplay .tp-world .sp{fill:none;stroke:rgb(var(--tp-cyan) / .22);stroke-width:12;stroke-linejoin:round;stroke-linecap:round}
#lk-tplay .tp-world .sa{fill:none;stroke:rgb(var(--tp-cyan));stroke-width:3;stroke-linecap:round;stroke-linejoin:round;filter:drop-shadow(0 0 3px rgb(var(--tp-cyan) / .8))}
#lk-tplay .tp-world ellipse.mk{fill:url(#tp-glow);stroke:none}
#lk-tplay .tp-world line.tl{stroke:rgb(var(--tp-cyan));stroke-width:3.4;stroke-linecap:round;stroke-dasharray:0 8}
#lk-tplay .tp-sml{position:absolute;inset:0;pointer-events:none;overflow:hidden}
#lk-tplay .tp-sm{position:absolute;left:0;top:0;width:0;height:0;--o:1;opacity:var(--o)}
#lk-tplay .tp-sm i{position:absolute;width:12px;height:12px;border:0 solid rgb(var(--tp-cyan));filter:drop-shadow(0 0 2px rgb(var(--lk-brand-navy) / .9))}
#lk-tplay .tp-sm i:nth-child(1){left:0;top:0;border-left-width:2.5px;border-top-width:2.5px}
#lk-tplay .tp-sm i:nth-child(2){right:0;top:0;border-right-width:2.5px;border-top-width:2.5px}
#lk-tplay .tp-sm i:nth-child(3){left:0;bottom:0;border-left-width:2.5px;border-bottom-width:2.5px}
#lk-tplay .tp-sm i:nth-child(4){right:0;bottom:0;border-right-width:2.5px;border-bottom-width:2.5px}
#lk-tplay .tp-sm b,#lk-tplay .tp-se b{position:absolute;left:50%;bottom:calc(100% + 6px + var(--lift,0px));transform:translateX(calc(-50% + var(--dx,0px)));display:flex;align-items:center;gap:4px;padding:2px 7px 2px 5px;border-radius:9px;background:rgb(var(--lk-brand-navy) / .82);border:1.5px solid rgb(var(--tp-cyan) / .9);color:rgb(var(--tp-cyan));font:700 12px/1 var(--lk-ui,system-ui);font-variant-numeric:tabular-nums;white-space:nowrap}
#lk-tplay .tp-sm svg,#lk-tplay .tp-se svg{width:13px;height:13px;overflow:visible}
#lk-tplay .tp-sm svg path,#lk-tplay .tp-se svg path{fill:rgb(var(--tp-cyan))}
#lk-tplay .tp-sm svg path.o,#lk-tplay .tp-se svg path.o{fill:none;stroke:rgb(var(--tp-cyan));stroke-width:1.6;vector-effect:non-scaling-stroke}
#lk-tplay .tp-sm em{display:none;font-style:normal}
#lk-tplay .tp-sm[data-quiet] b{display:none}
#lk-tplay .tp-sm[data-seen] em{display:inline-flex}
#lk-tplay .tp-sm em svg path{fill:none;stroke:rgb(var(--tp-cyan));stroke-width:1.6}
#lk-tplay .tp-se{position:absolute;left:0;top:0;width:0;height:0;--o:1;opacity:var(--o)}
#lk-tplay .tp-se .ar{position:absolute;left:-11px;top:-11px;width:22px;height:22px;border:0;filter:none}
#lk-tplay .tp-se .ar::before{content:'';position:absolute;inset:0;background:rgb(var(--tp-cyan));clip-path:polygon(50% 0,100% 100%,50% 72%,0 100%)}
#lk-tplay .tp-se b{left:0;bottom:auto;top:16px}
#lk-tplay .tp-se[data-side=r] b{left:auto;right:-14px;transform:none}
#lk-tplay .tp-se[data-side=l] b{left:-14px;transform:none}
#lk-tplay .tp-lunge:active,#lk-tplay .tp-lunge[aria-pressed=true]{background:rgb(var(--lk-amber,240 172 64) / .25)}
html[data-tessie-play].lk-calm-bar .lk-view{opacity:1!important;visibility:visible!important;pointer-events:auto!important}
html[data-tessie-play] .lk-view.off{opacity:1!important;transform:none!important;pointer-events:auto!important}
html[data-tessie-play] .lk-view.off .isl,html[data-tessie-play] .lk-view.off .isl *{pointer-events:auto!important}   /* the bar stays while you are her (her keys never wake the Calm HUD) */
${BOAT_HUD.map((q) => `html[data-tessie-play] ${q}`).join(',')}{display:none!important}
.lk-view .pill.lk-tsw{display:none}
html[data-tessie-play] .lk-view .pill.lk-tsw{display:flex}
.lk-view .pill.lk-tsw .seg svg{fill:none;stroke:currentColor;stroke-width:1.7}
.lk-view .pill.lk-tsw .seg.on,.lk-view .pill.lk-tsw .seg.on:hover{background:var(--lk-lit-fill);color:var(--lk-lit-ink);box-shadow:inset 0 0 0 var(--lk-line) var(--lk-lit);opacity:1}   /* who you are is a choice: lit amber (the Boat | Helm view keeps cream) */`;

// the top bar's who-you-are switch (decision A: Halcyon | Tessie, the panel's order; decision D: the one you are lit, .on, amber)
export const SWITCH_ORDER = Object.freeze(['halcyon', 'tessie']);
export function topSwitchHtml(as = 'tessie') {
  const icon = { halcyon: BOAT_ICON, tessie: MARK.replace('viewBox="0 0 32 20"', 'viewBox="0 0 32 20" style="width:26px"') }, name = { halcyon: 'Halcyon', tessie: 'Tessie' };
  return SWITCH_ORDER.map((id) => `<button type="button" class="seg${id === as ? ' on' : ''}" data-tw="${id}" aria-pressed="${id === as}" aria-label="${name[id]} (T)">${icon[id]}<span class="w">${name[id]}</span></button>`).join('');
}

// Her lines on Sail's skipper line (the UI audit, owner 2026-11-21: "we used the skipper lines format for hint always"): each goes
// through hint.note with its 'tip.tessie.*' kind, so the lean skipper decides (v2/ui/leanSkipper.js: once ever, the 20 s gap, nothing
// mid-manoeuvre, the phone's quiet rule on top); [K] marks become the line's own key caps (tessieHud.js capLine). A line refused now
// waits and asks again every askS while she is played, until the lean store marks it shown.
//   const T = createTipQueue({ hint: () => controlsHint, active: () => playing, onShown(kind) });  T.want(kind, text); T.step(dt)
export function createTipQueue({ hint = () => null, active = () => true, onShown = null, askS = 1 } = {}) {
  const want = new Map(); let wait = 0;
  const seen = (kind) => { const s = hint()?.phoneQuiet?.state?.seen; return Array.isArray(s) ? s.includes(kind) : null; };   // null: no lean store to ask
  return {
    want(kind, text) { if (seen(kind) !== true) want.set(kind, text); },
    step(dt) {
      wait -= dt;
      if (!want.size || !active() || wait > 0) return;
      wait = askS;
      const h = hint(); if (!h?.note) return;
      for (const [kind, text] of want) {
        if (seen(kind) === true) { want.delete(kind); continue; }
        h.note(capLine(text), '', null, { kind });
        const s = seen(kind);
        if (s !== false) { want.delete(kind); if (s) onShown?.(kind); }   // shown (the lean store has it), or no store: asked once
        break;
      }
    },
    get waiting() { return [...want.keys()]; },
  };
}

// "Tessie's up." (owner, 2026-11-24: one skipper line in place of the Be Tessie pill): when she shows herself near the boat (the swap's
// window, W.pill), the skipper's line says so with the way in: "[T] to be her", or on a tablet "Tap here to be her." with the line itself
// as the tap target. The lean skipper decides when (v2/ui/leanSkipper.js 'tip.tessie.be', LEAN_REPEAT): the first sighting of a session,
// then later sightings at most every 4 min, at most 3 a session; it jumps the 20 s gap (the only door in: a sighting lasts seconds) and
// waits out a busy moment at most 3 s (leanSkipper.js LEAN_JUMP). The first swap by T or the tap
// retires it for good (the lean store). Asked once per sighting: a sighting that ends before a quiet moment drops it.
// onShown: the line is up (the player keeps the swap's window open while it can be read: W.hold).
//   const L = createBeLine({ hint: () => controlsHint, touch: () => tablet, onTap, onShown });  L.step(dt, up); L.retire()
export const BE_LINE = Object.freeze({ kind: 'tip.tessie.be', keys: "Tessie's up. [T] to be her.", touch: "Tessie's up. Tap here to be her." });
export function createBeLine({ hint = () => null, touch = () => false, onTap = null, onShown = null, askS = 1 } = {}) {
  let was = false, want = false, wait = 0, shown = 0;
  const lean = () => hint()?.phoneQuiet ?? null;
  const retired = () => false;   // every sighting (owner, 2026-12-01): no longer retired by a swap; an old stored retirement is ignored
  const count = () => { const c = lean()?.state?.counts; return c ? c[BE_LINE.kind] ?? 0 : null; };   // null: no lean store to ask
  return {
    step(dt, up) {
      up = !!up;
      if (up && !was) { want = !retired(); wait = 0; }   // a new sighting
      if (!up && was) { want = false; hint()?.drop?.(BE_LINE.kind); }   // she is gone: so is the line
      was = up; wait -= dt;
      if (!want || !up || wait > 0) return;
      wait = askS;
      const h = hint(); if (!h?.note) return;
      if (retired()) { want = false; return; }
      const tablet = !!touch(), c0 = count();
      h.note(capLine(tablet ? BE_LINE.touch : BE_LINE.keys), '', null, { kind: BE_LINE.kind, ...(tablet && onTap ? { onTap } : {}) });
      const c1 = count();
      if (c0 == null || c1 > c0) { want = false; shown++; onShown?.(); }   // shown (the lean counted it), or no lean to ask: asked once
    },
    retire() { want = false; lean()?.retire?.(BE_LINE.kind); hint()?.drop?.(BE_LINE.kind); },
    hide() { want = false; hint()?.drop?.(BE_LINE.kind); },   // she's swapped in: the line goes for this sighting only
    get waiting() { return want; }, get shown() { return shown; },
  };
}

// The click to bite (owner, 2026-11-24): a left-mouse press on the canvas, released within 250 ms and under 5 px of travel, bites
// on its release. The rule is the look drag's own (src/ui/pointer.js Press, read by v2/ui/touch.js): a press is a click until it
// travels 5 px, then a drag that looks, so one press is never both. On the release, not the press: every look drag starts with a
// press, and a bite fired then could not be taken back (the lunge, the snap's sound); the release costs only the click's own
// down-up time (about 0.1 s). Only the canvas's own presses count (the bar, the menus, the chart, the skipper's line and the HUD's
// buttons are DOM over it and take their own); the right button, a Ctrl-, Cmd- or Alt-click, a finger and a pen never bite.
//   const K = createClickBite({ on, bite, now }); K.down(e) / K.move(e) / K.up(e) → true when it bit / K.cancel(e); K.attach(canvas) → off()
export function createClickBite({ on = () => true, bite = () => {}, now = () => globalThis.performance?.now?.() ?? 0 } = {}) {
  let press = null, canvas = null;
  const at = (e) => (Number.isFinite(e.timeStamp) && e.timeStamp > 0 ? e.timeStamp : now());
  const api = {
    down(e) {
      press = null;
      if (!on() || (e.button ?? 0) !== 0 || (e.pointerType ?? 'mouse') !== 'mouse' || e.ctrlKey || e.metaKey || e.altKey) return;
      if (canvas && e.target && e.target !== canvas) return;   // a press on something over the water
      press = new Press(e.clientX, e.clientY, at(e), 0); press.id = e.pointerId;
    },
    move(e) { if (press && e.pointerId === press.id) press.move(e.clientX, e.clientY); },
    up(e) {
      const p = press; if (!p || e.pointerId !== p.id) return false;
      press = null;
      if (!on() || p.end(e.clientX, e.clientY, at(e)) !== 'click') return false;
      bite(); return true;
    },
    cancel(e) { if (press && e.pointerId === press.id) press = null; },
    attach(c) {
      canvas = c;
      const fns = { pointerdown: api.down, pointermove: api.move, pointerup: api.up, pointercancel: api.cancel };
      for (const [t, f] of Object.entries(fns)) c.addEventListener(t, f);
      return () => { for (const [t, f] of Object.entries(fns)) c.removeEventListener?.(t, f); canvas = null; };
    },
  };
  return api;
}

export function createTessiePlayer({ plugin, B, depthAt = () => 30, busy = () => null, tour = () => null, kayaks = () => null, sups = () => null, traffic = () => [], anchored = () => null, rivals = () => null, chatter = () => true, birthplaces = null, veil = null,
  project = null, focal = () => 600, canvas = null, mode = () => 'sail', race = () => false, knocked = () => false, reduced = () => false,
  services = () => null, touch = () => false, headless = false, storage = (() => { try { return globalThis.localStorage ?? null; } catch { return null; } })(),
  waterAt = null, floorAt = null, underOn = true, settings = null, keyHints = () => true, rpg = false, cheat = false, slowBreach = () => true, day = () => { try { return new Date().toLocaleDateString('en-CA'); } catch { return null; } } } = {}) {
  const sim = plugin.sim;
  const C = createTessiePlay({ sim, depthAt }), H = createTessieHits(), W = createSwap(), cam = createTessieCam(), glide = createGlide();
  let flee = null, fleeOn = false, view = 'third', clock = 0, entryT = 0, reachDone = true, holdCamUntil = -1, veilT = null, lastPose = null, lastBoatPose = null;
  const boatPose = { pos: [0, 0, 0], target: [0, 0, 0], fov: 55 };   // lastBoatPose's storage
  let prevCard = null, provided = false, pulse = false, dragYaw = 0;
  const touchLook = [0, 0];   // the tablet's look drag this frame (rad)
  const held = new Set(), touchIn = { x: 0, y: 0, dive: false, lunge: false, up: false, down: false, dash: false, id: null, ox: 0, oy: 0 };
  const prefs = settings ?? tessieSettings(storage);   // phase 2a: Invert up/down, Camera follows her
  let surfaceT = 0, tapDive = 0, dashPulse = false;
  const log = { knocks: [], spooks: 0, falls: 0, hits: 0, lastFall: null, swaps: [], tips: [], bounty: [] };
  const cheatOn = { v: !!rpg && !!cheat, said: false }, cheatCode = createCheatCode();
  const bounty = rpg ? cheatBounty(createTessieBounty({ storage }), { on: () => cheatOn.v, storage }) : null;   // the cheat reads a memory copy
  const levelUp = bounty ? createLevelUp({ bounty, touch }) : null;   // phase 2: the level-up moment on the skipper's line and the slots
  let rpgReadT = -Infinity, rpgRanks = null, rpgHalo = '', rpgPoints = null;
  let rpgLevel = bounty ? bounty.state().level : 1;   // phase 6: her level as last read (the wary band)
  const wary = () => (bounty ? waryOf(rpgLevel) : WARY[0]);   // flag off: today's rules
  // each skill's behaviour, (rank) → true when it really ran (a press that did something: a locked skill's trial is spent only then);
  // SKILL_EMPTY when it fired with no boat or kayak in range (it cools as any use, but a trial is not spent).
  // Sonar and Lure register theirs here; a skill with none answers false (a quiet no-op); the passives have none (Pounce fires itself)
  const SKILL_RUN = {};
  // phase 3: Lure's and Sonar's rings (their own skills table; the Dash keeps C.skills), the lure under way, the ping's marks
  const R = bounty ? createSkills(RPG_SKILLS_TABLE) : null;
  if (R && cheatOn.v) { C.skills.free(true); R.free(true); }
  const marks = new Map();   // id → until (s, her clock): the boats the last ping marked
  const skillAt = new Map();   // id → { t, until } (s, her clock): the last Sonar ping that marked the boat or Lure that lured it (the fastest record)
  const sinceSkill = (id) => { const k = skillAt.get(id); return k && clock <= k.until ? clock - k.t : undefined; };
  const markedNow = (id) => { const k = skillAt.get(id); return !!k && clock - k.t <= Math.max(BOUNTY.markedS, k.until - k.t); };   // the bonus: a ping or a lure within 30 s (or while it lasts)
  let ping = null, lureFx = null, halcyonLure = null, rimT = -1;   // ping { rangeM, until, tail, at, d (id → m) }; lureFx { x, z, t0, n, w, ids }; halcyonLure { x, z, until }
  // the skills' looks (SKILL_FX): the spray (her plug-in's skillFx at its tier), the waves on her water, a record of each kind laid
  const fxTier = plugin.skillTier ?? 'full', fxOn = fxTier !== 'none';
  const fxLog = { dash: [], lure: [], sonar: [], pounce: [], paddle: [] };   // paddle: the paddle-wheeler's soak (paddleSoak)
  log.fx = fxLog;   // the kinds each skill laid (the tests read them)
  const fxNote = (skill, kind) => { const a = fxLog[skill]; if (a && !a.includes(kind)) a.push(kind); };
  const spray = (skill, type, o) => { if (!fxOn) return 0; fxNote(skill, type); return plugin.skillFx?.(type, o) ?? 0; };
  const wave = (skill, kind, x, z, p, life) => { if (!fxOn) return false; fxNote(skill, kind); return sim.wave?.(kind, x, z, p, life) ?? false; };
  let dashFx = null, ghostOn = false;   // dashFx { trailT }: the dash under way at the surface
  const casts = [], splashPts = [], rimOut = [], pingArg = { rangeM: 0, marks: rimOut, at: 0, until: 0, has: (id) => marks.has(id) }, hudStates = { dash: null }, nimbleState = { phase: 'ready', k: 1, on: false };
  const seenRecently = (id) => clock - (sawAt.get(id) ?? -Infinity) <= LURE.seenS;
  SKILL_RUN.sonar = (rank) => runSonar(rank);
  SKILL_RUN.lure = (rank) => runLure(rank);
  // Pounce's leap under way (the Breach's arc) { rank, row, t0, targetId, kind, seen, launch, fall }
  let breachFx = null, slowK = 1;
  // Pounce's slap under way (the Tail Surge's swell) { rank, row, t0, liftS, slapAt (null: the lift), x, z (the ring's centre), due: [the
  // boats the wave has yet to reach], ctx (the strike's record for the bounty), stir (the lift's rings laid) }
  let surgeFx = null;
  let pounceRank = 0, nimbleRank = 0, pounceCue = null, passiveSaid = false, movedAsked = false;   // Pounce's rank (a free try: 1), Nimble's, the leap lined up
  const firstWait = [];   // the RPG: first-of-a-type lines held until a pending level-up line has been taken
  const wreckAt = new Map();   // the RPG: each boat's wrecks within BOUNTY.repeatS (s, her clock): the same boat again pays less
  const sawAt = new Map(), splashAt = new Map();   // the RPG: when each boat last saw her; when each kayak was last splashed (s, her clock)
  let strike = null, biteWas = null, lungeWas = null;   // the RPG: the strike under way ({ at, depthM, hidden, seen: Set, skill })
  let knockTotal = 0; try { knockTotal = +(storage?.getItem(COUNT_KEY) ?? 0) || 0; } catch { /* */ }
  const doc = headless ? null : globalThis.document ?? null;
  const loadEl = () => doc?.getElementById('lk-load') ?? null;
  const cardUp = () => { const el = loadEl(); if (!el) return false; const s = el.dataset.state; return (s === 'home' || s === 'menu' || s === 'attract' || s === 'company') && !el.hasAttribute('data-off') || !!el.dataset.pg; };
  const typing = () => /^(INPUT|SELECT|TEXTAREA)$/.test(doc?.activeElement?.tagName ?? '');
  const nose = () => sim.state.nose ?? null;
  const svc = () => services?.() ?? null;

  // ---- the DOM (made on the first frame that needs it) ----
  let el = null, sw = null;
  const q = (s) => el?.querySelector(s);
  function dom() {
    if (el || !doc?.body) return el;
    if (!doc.getElementById('lk-tplay-css')) { const st = doc.createElement('style'); st.id = 'lk-tplay-css'; st.textContent = PLAYER_CSS; doc.head.appendChild(st); }
    el = doc.createElement('div'); el.id = 'lk-tplay';
    el.innerHTML = `<div class="tp-dial tp-rd" hidden aria-hidden="true">${diveDialSvg()}</div>
<svg class="tp-ghost" hidden aria-hidden="true"><defs><mask id="tp-gm" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><path class="o" d="" stroke="#fff"/><path class="i" d="" stroke="#000"/></mask></defs><rect width="100%" height="100%" mask="url(#tp-gm)" style="fill:rgb(var(--lk-cream) / .5)"/></svg>
<div class="tp-aim" hidden aria-hidden="true"><i></i><i></i><i></i><i></i><b></b></div>
<div class="tp-touch" hidden><div class="tp-look"></div><div class="tp-zone"></div><div class="tp-stick" hidden><i class="knob"></i></div><button class="tp-lunge" type="button" aria-pressed="false">Bite</button><button class="tp-ud tp-up" type="button" aria-pressed="false" aria-label="Up">▲ Up</button><button class="tp-ud tp-dn" type="button" aria-pressed="false" aria-label="Down">▼ Down</button></div>`;
    if (bounty) {   // phase 3: the world's marks (the ping's rings under the hulls, their tails, the lure's ring), projected onto the water
      // the marks are world: they sit beneath every HUD piece (the legend, the slots, the dials, the top bar, the skipper's line), whose
      // boxes are cut out of the layer's mask (the legend has no plate, so a ring would show between its letters)
      // skills v2's Sonar: each found boat's brackets and pin, or an arrow at the screen's edge (pooled HTML over the world's svg)
      const glyph = '<svg viewBox="-9 -9 18 18"><path d=""/></svg>', eye = '<svg viewBox="0 0 16 10"><path d="M1 5C4 0.5 12 0.5 15 5C12 9.5 4 9.5 1 5Z M8 7.2A2.2 2.2 0 1 0 8 2.8A2.2 2.2 0 1 0 8 7.2Z"/></svg>';
      el.insertAdjacentHTML('afterbegin', `<div class="tp-sml" aria-hidden="true">${`<div class="tp-sm" hidden><i></i><i></i><i></i><i></i><b>${glyph}<span></span><em>${eye}</em></b></div>`.repeat(SONAR.max)}${`<div class="tp-se" hidden><i class="ar"></i><b>${glyph}<span></span></b></div>`.repeat(SONAR.max)}</div>`);
      el.insertAdjacentHTML('afterbegin', `<svg class="tp-world" hidden aria-hidden="true"><defs><radialGradient id="tp-glow"><stop offset="0" stop-color="rgb(104 228 240)" stop-opacity=".55"/><stop offset=".55" stop-color="rgb(104 228 240)" stop-opacity=".22"/><stop offset="1" stop-color="rgb(104 228 240)" stop-opacity="0"/></radialGradient><mask id="tp-wm" maskUnits="userSpaceOnUse" x="0" y="0" width="100%" height="100%"><rect width="100%" height="100%" fill="#fff"/><g class="cut"></g></mask></defs><g mask="url(#tp-wm)">${'<ellipse class="mk" visibility="hidden"/>'.repeat(SONAR.max)}${'<line class="tl" visibility="hidden"/>'.repeat(SONAR.max)}${'<line class="lu" visibility="hidden"/>'.repeat(LURE_LINES)}<path class="sp" visibility="hidden"/><path class="sa" visibility="hidden"/></g></svg>`);
      const w = el.querySelector('.tp-world');
      const sml = el.querySelector('.tp-sml');
      sonarEls = { layer: sml, sm: [...sml.querySelectorAll('.tp-sm')], se: [...sml.querySelectorAll('.tp-se')], on: new Uint8Array(SONAR.max * 2), key: new Array(SONAR.max * 2).fill('') };
      world = { el: w, mk: [...w.querySelectorAll('.mk')], tl: [...w.querySelectorAll('.tl')], lu: [...w.querySelectorAll('.lu')], sp: w.querySelector('.sp'), sa: w.querySelector('.sa'), cut: w.querySelector('.cut'), cutT: -1, on: new Uint8Array(SONAR.max * 2 + LURE_LINES + 2) };
    }
    doc.body.appendChild(el);
    //: the sonar, the skills row (a tablet taps DASH to dash), her keys on the right edge
    hud = mountHud({ root: el, skills: C.skills.list(), storage, keyHints, rpg: !!bounty, reduced, onSlot: (id) => { if (bounty) pressSlot(id); else if (id === 'dash') touchIn.dash = true; }, onSlotUp: (id) => { if (bounty) releaseSlot(id); }, onGrow: (id) => { if (bounty) growSkill(id); } });
    hud?.show(false);
    if (bounty) {
      hud?.level(bounty.legend());
      rpgSync(true);
      // the door: a click or tap on her depth dial or her sonar opens the Logbook on its Tessie page
      for (const d of [q('.tp-dial'), hud?.el.sonar]) {
        if (!d) continue;
        d.dataset.door = 'logbook'; d.removeAttribute('aria-hidden'); d.setAttribute('role', 'button'); d.setAttribute('aria-label', 'Tessie in the Logbook');
        d.addEventListener('pointerdown', (e) => e.stopPropagation());
        d.addEventListener('click', (e) => { e.stopPropagation(); self.openLog(); });
      }
    }
    // the tablet: the floating stick in the left 40 %, a drag elsewhere looks, the Bite button
    const zone = q('.tp-zone'), stick = q('.tp-stick'), knob = q('.knob');
    zone.addEventListener('pointerdown', (e) => { if (touchIn.id != null) return; touchIn.id = e.pointerId; touchIn.ox = e.clientX; touchIn.oy = e.clientY; stick.hidden = false; stick.style.left = `${e.clientX}px`; stick.style.top = `${e.clientY}px`; zone.setPointerCapture?.(e.pointerId); e.preventDefault(); });
    zone.addEventListener('pointermove', (e) => { if (e.pointerId !== touchIn.id) return; let dx = e.clientX - touchIn.ox, dy = e.clientY - touchIn.oy; const l = Math.hypot(dx, dy), m = 46; if (l > m) { dx *= m / l; dy *= m / l; } touchIn.x = dx / m; touchIn.y = -dy / m; knob.style.transform = `translate(${dx}px,${dy}px)`; });
    const up = (e) => { if (e.pointerId !== touchIn.id) return; touchIn.id = null; touchIn.x = 0; touchIn.y = 0; stick.hidden = true; knob.style.transform = ''; };
    zone.addEventListener('pointerup', up); zone.addEventListener('pointercancel', up);
    const hold = (b, k) => { b.addEventListener('pointerdown', (e) => { touchIn[k] = true; b.setAttribute('aria-pressed', 'true'); e.preventDefault(); e.stopPropagation(); }); for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { touchIn[k] = false; b.setAttribute('aria-pressed', 'false'); }); };
    hold(q('.tp-lunge'), 'lunge'); hold(q('.tp-up'), 'up'); hold(q('.tp-dn'), 'down');   // phase 2a: ▲ / ▼ (as E / Q)
    // a tap on ▼ at the surface (under 0.25 s) starts a dive to 6 m; any other depth input ends it
    { const dn = q('.tp-dn'); let t0 = 0; dn.addEventListener('pointerdown', () => { t0 = clock; tapDive = 0; }); dn.addEventListener('pointerup', () => { if (clock - t0 < 0.25 && C.state.nose < 1.2) tapDive = PLAY.diveNose; }); }
    const look = q('.tp-look'); let lk = null;
    look.addEventListener('pointerdown', (e) => { lk = { id: e.pointerId, x: e.clientX, y: e.clientY }; look.setPointerCapture?.(e.pointerId); e.preventDefault(); });
    look.addEventListener('pointermove', (e) => { if (!lk || e.pointerId !== lk.id) return; touchLook[0] += (e.clientX - lk.x) * 0.005; touchLook[1] += (e.clientY - lk.y) * 0.004; lk.x = e.clientX; lk.y = e.clientY; });
    for (const t of ['pointerup', 'pointercancel']) look.addEventListener(t, (e) => { if (lk && e.pointerId === lk.id) lk = null; });
    return el;
  }
  // the top bar's Halcyon | Tessie (decision A: the panel's order), in the Boat | Helm pill's place while you are her; Tessie lit (.on, amber)
  function topSwitch() {
    if (sw || !doc) return sw;
    const pill = doc.querySelector('.lk-view .pill'); if (!pill) return null;
    sw = doc.createElement('div'); sw.className = 'pill lk-tsw'; sw.setAttribute('role', 'group'); sw.setAttribute('aria-label', 'Who you are');
    sw.innerHTML = topSwitchHtml('tessie');
    pill.parentNode.insertBefore(sw, pill);
    sw.addEventListener('click', (e) => { const b = e.target.closest?.('[data-tw]'); e.stopPropagation(); if (b?.dataset.tw === 'halcyon') self.back(); });
    return sw;
  }
  // her lines are the skipper's line (createTipQueue below; the UI audit, owner 2026-11-21)
  const hintSvc = () => svc()?.get?.('hint') ?? svc()?.get?.('controls')?.hint ?? null;
  const tips = createTipQueue({ hint: hintSvc, active: () => W.as === 'tessie', onShown: (kind) => { log.tips.push(kind); if (kind === MOVED_LINE.kind) bounty?.clearMoved?.(); } });
  const tip = (kind, text) => tips.want(kind, text), stepTips = (dt) => tips.step(dt);
  const tipSeen = (kind) => tips.waiting.includes(kind) || !!hintSvc()?.phoneQuiet?.state?.seen?.includes?.(kind);   // phase 6: asked already, or shown (the lean store)
  // she shows herself: the skipper's line says so, with the way in (a tablet: the line is the tap target)
  const beLine = createBeLine({ hint: hintSvc, touch, onTap: () => self.become('swap'), onShown: () => W.hold() });   // the line may come late in a sighting: T read off it still swaps

  // ---- the keys (capture: before every other listener; the boat's keys stop here while you are her) ----
  const onKey = (e) => {
    if (bounty && (e.altKey || e.ctrlKey) && !(e.altKey && e.ctrlKey) && !e.metaKey && W.as === 'tessie' && RPG.slotCodes[e.code] && !typing() && !cardUp()) {   // Alt (Option) or Ctrl + a slot's number, as in LoL and Dota: grow that skill (never fires it); a browser may keep Ctrl+digit for its tabs
      e.preventDefault(); e.stopImmediatePropagation();
      if (!e.repeat) growSkill(RPG.slotCodes[e.code]);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey || typing()) return;
    if (W.as !== 'tessie') {
      if (e.code === 'KeyT' && !e.repeat && W.pill && !cardUp()) { e.preventDefault(); e.stopImmediatePropagation(); self.become('swap'); }
      return;
    }
    if (cardUp()) return;
    if (e.target?.classList?.contains?.('tp-grow') && (e.code === 'Enter' || e.code === 'Space')) return;   // a focused ▲ keeps Enter and Space for itself; every other key still plays   // a focused "+": Enter and Space press it, not the game
    if (bounty && !e.repeat && cheatCode.feed(e.code)) setCheat(!cheatOn.v);   // the typed code (its letters are inert below)
    if (bounty && RPG.slotCodes[e.code]) {   // the RPG: the five slots' number keys (always the skill)
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      hud?.count(e.code); pressSlot(RPG.slotCodes[e.code]);
      return;
    }
    if (TESSIE_KEYS.has(e.code)) {
      e.preventDefault(); e.stopImmediatePropagation();
      if (e.repeat) return;
      held.add(e.code); hud?.count(e.code);   // the legend learns
      if (e.code === 'Space') pulse = true;   // the bite: a tap shorter than a frame still bites
      if (skillOfCode(e.code) === 'dash') dashPulse = true;   // the dash: Shift or the slot's 1 (owner, 2026-11-21: the skills row is an RPG bar)   // the dash: a press, even one shorter than a frame
      if (e.code === 'KeyT') self.back();
      else if (e.code === 'KeyC') view = view === 'first' ? 'third' : 'first';   //: C toggles her eyes and the view behind her; kept for the visit
    } else if (INERT.has(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  const onKeyUp = (e) => { held.delete(e.code); };
  // the left click on the water bites, as Space (owner, 2026-11-24; desktop only: a tablet has its Bite button); the same pulse, so
  // the same buffer, cooldown, lunge, events and sound
  const clickBite = createClickBite({ on: () => W.as === 'tessie' && !touch() && !cardUp(), bite: () => { pulse = true; hud?.count('Space'); } });   // the legend's Bite line learns
  if (doc && canvas?.addEventListener) clickBite.attach(canvas);
  if (doc) {
    globalThis.addEventListener('keydown', onKey, true); globalThis.addEventListener('keyup', onKeyUp, true);
    globalThis.addEventListener('blur', () => held.clear());
  }
  const has = (...c) => c.some((k) => held.has(k));
  let pinned = null;   // P.pin({ nose, look, swim }): a fixed depth and look (swim: on at her walk, straight ahead) (tools/v2-perf.mjs's underwater poses, the evidence stills); null: the player's hands
  let pinTg = null;   // the corners' boat this step (a chase pin swims at it and bites in reach)
  const pinHands = () => {
    const d = C.state.nose - pinned.nose;
    let drag = 0, camYaw = nose()?.psi ?? cam.yaw, bite = false;   // straight on along her heading (the pose's), unless she chases
    if (pinned.chase) {   // the evidence's chase: W toward the nearest of the lake's sailboats (the corners' boat once aimed), Space in reach
      const n = nose(), L = busy();
      if (pinned.chaseId == null && n && L?.active) { let bd = Infinity; for (const b of L.liveBoats) { if (b.knock?.capsized) continue; const q2 = b.phys.state, dd = Math.hypot(q2.x - n.x, q2.z - n.z); if (dd < bd) { bd = dd; pinned.chaseId = b.id; } } }   // the nearest one, kept
      const boat = L?.liveBoats.find((b) => b.id === pinned.chaseId), tg = boat ? boat.phys.state : pinned.chaseId != null ? targets().find((e) => e.id === pinned.chaseId) ?? null : null;   // chase: '<id>' any target by its id (a boat at anchor, the paddle-wheeler)
      if (tg && n) { camYaw = Math.atan2(tg.x - n.x, -(tg.z - n.z)); drag = C.state.way == null ? 0 : Math.atan2(Math.sin(camYaw - C.state.way), Math.cos(camYaw - C.state.way)); }
      bite = !pinned.nobite && !!pinTg?.locked && pinTg.id === pinned.chaseId;   // nobite: the evidence's approach under a hull (Space once locked)
    }
    return { move: [0, pinned.swim || pinned.chase ? 1 : 0], camYaw, pitch: cam.pitch, look: cam.look, drag, rise: d > 0.15, sink: d < -0.15, lookSteers: false, diveTo: 0, dash: !!pinned.sprint && (d <= 0.15 || pinned.breach), bite };   // sprint: the dash pressed again whenever it is ready (no dash while she climbs to the pose unless it asks for the breach: the dash + E breaches)
  };
  const hands = () => {
    if (pinned) return pinHands();
    // the way she should swim, about the camera: W A S D or the arrows, or the stick (pushed to its edge: run)
    const sk = Math.hypot(touchIn.x, touchIn.y) > 0.25 ? [touchIn.x, touchIn.y] : [0, 0];
    const mv = [(has('KeyD', 'ArrowRight') ? 1 : 0) - (has('KeyA', 'ArrowLeft') ? 1 : 0) + sk[0], (has('KeyW', 'ArrowUp') ? 1 : 0) - (has('KeyS', 'ArrowDown') ? 1 : 0) + sk[1]];
    const tablet = touch();
    const h = { move: mv, camYaw: cam.yaw, pitch: cam.pitch, look: cam.look, drag: dragYaw,   // the look: its yaw (W's way, turned by the drag); phase 2a: the player's look steers her climb
      rise: has('KeyE') || touchIn.up, sink: has('KeyQ') || touchIn.down, lookSteers: !tablet, diveTo: tapDive,   // E / Q, ▲ / ▼ (3.6); a tablet: the look only looks; ▼ tapped: a dive to 6 m
      sprint: has('ShiftLeft', 'ShiftRight'), dash: dashPulse || touchIn.dash,   // the dash: Shift's press (the controller reads its edge), or the tablet's DASH slot
      bite: has('Space') || touchIn.lunge || pulse };
    pulse = false; dashPulse = false; touchIn.dash = false; dragYaw = 0;
    if (tapDive && (h.rise || h.sink || C.state.nose >= tapDive - 0.15)) tapDive = 0;
    h.move = h.move.map((v) => Math.max(-1, Math.min(1, v)));
    return h;
  };

  // a splash spooks the kayakers and the paddleboarders within r (the kayaks back away; a board's paddler wobbles and kneels)
  const spookAt = (x, z, r) => { kayaks()?.spook?.(x, z, r); sups()?.spook?.(x, z, r); };
  // ---- the world as she sees it: the boats, the glass boat, the kayakers ----
  function targets() {
    const out = [];
    const s = B.state;
    if (fleeOn || B.driven) out.push({ id: 'halcyon', kind: 'halcyon', x: s.x, z: s.z, heading: s.heading ?? 0, u: s.u ?? 0, heel: s.heel ?? 0, motoring: !!s.engineOn, rpm: s.engineRpm, ...HALCYON });
    // a capsized boat is no target (it lies on its side)
    const L = busy(); if (L?.active) for (const b of L.liveBoats) { if (b.knock?.capsized) continue; const q2 = b.phys.state; out.push({ id: b.id, kind: 'sail', x: q2.x, z: q2.z, heading: q2.heading, u: q2.u ?? 0, heel: q2.heel ?? 0, motoring: !!b.motoring, ...BUSY_HULL, ref: b }); }
    const T = tour(); if (T?.active) { const g = T.boat; out.push({ id: 'glass', kind: 'glass', x: g.x, z: g.z, heading: g.heading, u: g.v ?? 0, ...GLASS }); for (const k of T.kayaks) out.push({ id: `gk${k.i}`, kind: 'kayak', x: k.x, z: k.z, heading: k.heading, L: 3.4, B: 0.85 }); }
    // the lake's kayakers (round B): each a bite target while upright (a pair: two targets); the glass boat's are only spooked
    const F = kayaks(); if (F) F.marks().forEach((m, i) => out.push({ id: `k:${m.id ?? i}`, kind: 'kayak', x: m.x, z: m.z, heading: m.heading ?? 0, L: 3.4, B: 0.85, bite: !m.busy && !!F.bite }));
    // the stand-up paddleboards (South Lake): splashed and spooked only, never a target (v2/sim/tessieHits.js 'sup')
    const Sp = sups(); if (Sp) for (const m of Sp.marks()) out.push({ id: `s:${m.id}`, kind: 'sup', x: m.x, z: m.z, heading: m.heading ?? 0, L: 3.35, B: 0.76 });
    // South Lake's traffic (the paddle-wheeler, the runabouts, the jet ski): each sim's own entries, the sim kept for the hit
    for (const T2 of traffic() ?? []) if (T2) for (const e of T2.targets()) { e.sim = T2; out.push(e); }
    // the RPG, phase 6: the boats at anchor (knocked down at anchor) and a race's Regatta rivals (whenever a source lists them)
    if (bounty) {
      const A = anchored(); if (A?.active !== false && A?.targets) for (const e of A.targets()) out.push(e);
      for (const e of rivals?.() ?? []) if (e) out.push({ ...e, kind: 'rival', L: e.L ?? BUSY_HULL.L, B: e.B ?? BUSY_HULL.B });
    }
    return out;
  }
  // the hull the sim holds her outside this frame: the nearest of the Halcyon and the lake's sailboats (posed as drawn)
  plugin.boatFor = (b0) => {
    const n = nose(); if (!n) return b0;
    let best = b0, bd = b0 ? Math.hypot(b0.x - n.x, b0.z - n.z) : Infinity;
    const L = busy();
    if (L?.active) for (const b of L.liveBoats) {
      const s = b.phys.state, d = Math.hypot(s.x - n.x, s.z - n.z);
      if (d < bd && d < PLAYER.holdNearM) { const f = b.float ?? {}; bd = d; best = { x: s.x, z: s.z, heading: s.heading, speed: s.u ?? 0, heel: (s.heel ?? 0) + (f.roll ?? 0), pitch: f.pitch ?? 0, heave: f.heave ?? 0, boomAngle: s.boomAngle ?? 0, jibAngle: s.jibAngle ?? 0 }; }
    }
    return best;
  };
  // she has shown herself (any part above the water), and the boat's distance to her nearest part
  function sighting() {
    const st = sim.state, s = B.state;
    if (!st.visible || !st.spine) return { shown: false, distM: Infinity };
    const sp = st.spine, N = sp.length / 8, ds = sim.L / (N - 1);
    let top = -Infinity, d = Infinity;
    for (let i = 0; i < N; i += 2) { top = Math.max(top, sp[i * 8 + 1] + tessieHeightAt(i * ds, sim.L)); d = Math.min(d, Math.hypot(sp[i * 8] - s.x, sp[i * 8 + 2] - s.z)); }
    return { shown: top > 0.05, distM: d };
  }
  // where she rises for the menu's and the chart's entries: 150 m abeam of the boat in deep water, swimming the boat's way
  function spotBy(s) {
    for (const R of [PLAYER.offM, 120, 180, 100, 220]) for (const sg of [1, -1]) {
      const a = s.heading + sg * Math.PI / 2, x = s.x + Math.sin(a) * R, z = s.z - Math.cos(a) * R;
      if (depthAt(x, z) < 12) continue;
      let ok = true; for (let k = 10; k <= 50 && ok; k += 10) ok = depthAt(x + Math.sin(s.heading) * k, z - Math.cos(s.heading) * k) >= 8;
      if (ok) return { x, z, heading: s.heading };
    }
    return { x: s.x + Math.sin(s.heading + Math.PI / 2) * 60, z: s.z - Math.cos(s.heading + Math.PI / 2) * 60, heading: s.heading };
  }
  // the reach: within 10 s of a menu or chart entry, one of the lake's sailboats 80–125 m ahead of her in a 40° cone. After a wreck
  // (near: m), the next boat: when no upright boat out of its grace is within near m of her, one laid R0 m ahead (cheat on where:
  // the swim between two wrecks was about 80 % of the time between them)
  function stageReach(R0 = PLAYER.reachM, near = null) {
    const n = nose(), L = busy(); if (!n || !L?.active) return true;
    let list = L.liveBoats.filter((b) => !b.knock?.capsized); if (!list.length) return false;   // never a capsized one (it would pop upright)
    if (near == null) { for (const b of list) { const s = b.phys.state, d = Math.hypot(s.x - n.x, s.z - n.z), off = Math.abs(Math.atan2(Math.sin(Math.atan2(s.x - n.x, -(s.z - n.z)) - n.psi), Math.cos(Math.atan2(s.x - n.x, -(s.z - n.z)) - n.psi))); if (d < 140 && off < PLAYER.reachConeDeg * DEG) return true; } }
    else {
      list = list.filter((b) => !b.knock && !graced(b.id) && !(clock - (wreckAt.get(b.id)?.at(-1) ?? -Infinity) < BOUNTY.repeatS));   // a fresh boat: not righting, not in its grace, not one just wrecked
      if (list.some((b) => Math.hypot(b.phys.state.x - n.x, b.phys.state.z - n.z) < near)) return true;
      if (!list.length) return false;
    }
    const eye = lastPose?.pos ?? [n.x, 0, n.z];
    const pick = [...list].sort((a, b) => Math.hypot(b.phys.state.x - eye[0], b.phys.state.z - eye[2]) - Math.hypot(a.phys.state.x - eye[0], a.phys.state.z - eye[2]))[0];
    const s = B.state, windFrom = (s.heading ?? 0) + (s.trueWind?.angle ?? 0);
    for (const R of R0) for (const off of [0, 8, -8, 15, -15]) {
      const a = n.psi + off * DEG, x = n.x + Math.sin(a) * R, z = n.z - Math.cos(a) * R;
      if (depthAt(x, z) < 6) continue;
      const hs = [n.psi + Math.PI / 2, n.psi - Math.PI / 2].sort((h1, h2) => Math.abs(Math.cos(h1 - windFrom)) - Math.abs(Math.cos(h2 - windFrom)));
      for (const h of hs) {
        if (Math.abs(Math.atan2(Math.sin(h - windFrom), Math.cos(h - windFrom))) < 60 * DEG) continue;
        let ok = true; for (let k = 15; k <= 90 && ok; k += 15) ok = depthAt(x + Math.sin(h) * k, z - Math.cos(h) * k) >= 4;
        if (ok && L.lay(pick.id, { x, z, heading: h, speed: 2.6 })) { log.reach = { id: pick.id, R, at: +clock.toFixed(1), ...(near != null ? { next: true } : {}) }; return true; }
      }
    }
    return false;
  }
  // a knockdown. mult: the dash bite's × 1.15; e: the contact (her jaw on the rail, the transom or the topsides, or her
  // back under the bottom; the owner's son, 2026-11-21: "attacking the water at the side of the sailboat, not really the boat"): the boat is
  // jolted at that point, shoved and heeled away from her (lifted from below), its crew letting the sheets fly (the sails shake)
  function knock(r, mult = 1, e = null, ctx = null) {   // ctx: the strike's record for the bounty (the Tail Surge's own; null: the bite's)
    const b = r.hit; let ok = false;
    const away = e ? -r.side : r.side;   // a bite pushes it over away from her; a fall's weight on the rail (a breach) rolls it toward her
    let bump = null;
    if (e) {
      const dx = b.x - e.x, dz = b.z - e.z, dl = Math.hypot(dx, dz) || 1, fx = Math.sin(b.heading ?? 0), fz = -Math.cos(b.heading ?? 0);
      const along = (e.x - b.x) * fx + (e.z - b.z) * fz, under = e.where === 'bottom';
      bump = { px: dx / dl * (under ? 0.2 : 0.45) * mult, pz: dz / dl * (under ? 0.2 : 0.45) * mult, roll: away * (under ? 0.22 : 0.14) * mult, pitch: Math.max(-1, Math.min(1, along / 4)) * (e.where === 'stern' ? 0.12 : 0.05), heave: under ? 0.55 : 0 };
    }
    if (b.kind === 'sail') ok = !!busy()?.knock(b.id, { K: H.rollK(b.ref.phys.P, away) * mult, holdS: H.K.holdS, bump });
    else if (b.kind === 'glass') ok = !!tour()?.knock(away);
    else if (b.kind === 'halcyon') { const P = B.phys?.P; if (P) { B.shove({ K: H.rollK(P, away) * mult }); ok = true; } }
    else if (b.kind === 'kayak' && b.bite) ok = !!kayaks()?.bite?.(b.id.slice(2), e ? { x: e.x, z: e.z } : {});   // round B: over, a swim, righted, away
    else if (b.kind === 'anchored') ok = !!anchored()?.knock?.(b.id, away);   // the RPG, phase 6: knocked down at anchor
    else if (b.kind === 'rival') ok = !!b.knock?.(away);   // a Regatta rival (its race's own knockdown)
    else if (b.sim) ok = !!b.sim.hit(b.id, hitRule(b.kind), away, { flee: r.flee ?? -r.side });   // South Lake: a runabout knocked down; the jet ski's rider and the paddle-wheeler splashed only (she runs off away from her)
    if (ok) H.mark(b.id, clock, b.kind);   // every knockdown starts its 45 s grace (a bite's and a fall's already have: the slap's and the beside-wave's here)
    const scored = ok ? scoreWreck(b, ctx) : null;
    if (ok && b.kind === 'paddle') paddleSoak(b, e ?? r.at ?? nose(), scored);
    if (ok && bounty) nextAt = clock + PLAYER.nextDelayS;   // the RPG: the next boat, if none is near (stageReach)
    if (ok) { focus.start(b, clock, [...held]); pullShare = frameK(b); }   // the wreck look: her head and the eye turn to it (input ends it at once)
    if (ok) { pullUntil = clock + 5; knockTotal++; try { storage?.setItem(COUNT_KEY, String(knockTotal)); } catch { /* */ } log.knocks.push({ id: b.id, kind: b.kind, side: r.side, at: +clock.toFixed(1), d: r.d }); }
    return ok;
  }

  // the paddle-wheeler soaked: a sheet of water up her side at the strike and in over her deck, the hull's spray, the white water
  // at the rail, and the skipper's line that names her (every hit; the sim rolls her, stops her wheel, sounds her horn: sim/paddleWheeler.js)
  function paddleSoak(b, at, scored) {
    const fx = Math.sin(b.heading ?? 0), fz = -Math.cos(b.heading ?? 0), rx = -fz, rz = fx, px = (at?.x ?? b.x) - b.x, pz = (at?.z ?? b.z) - b.z;
    // the sheet's middle on her hull proper (from the transom to the bow, PADDLE_HIT's box less the wheel), half its length in from each end
    const half = (b.L ?? 46) / 2, aft = -half + PADDLE.wheel.z + PADDLE.wheel.r - PADDLE.transomZ, along = Math.max(aft + 8, Math.min(half - 8, px * fx + pz * fz)), sd = px * rx + pz * rz >= 0 ? 1 : -1;
    const cx = b.x + fx * along + rx * sd * (b.B ?? 10) / 2, cz = b.z + fz * along + rz * sd * (b.B ?? 10) / 2, u = b.u ?? 0;
    spray('paddle', 'sheet', { x: cx, z: cz, nx: -rx * sd, nz: -rz * sd, len: 16, vx: fx * u, vz: fz * u, edges: PADDLE_DECKS, railY: PADDLE.decks[0] + 1.05, s: 1 });
    // the foam on the water at her side: the churn where the sheet left it, rings spreading off the hull along the strike
    wave('paddle', 'churn', cx + rx * sd * 1.5, cz + rz * sd * 1.5, SKILL_FX.leap.churn, SKILL_FX.leap.churnS);
    for (const k of [-6, 0, 6]) { if (fxOn) sim.ring?.(cx + fx * k + rx * sd * 1.2, cz + fz * k + rz * sd * 1.2, 0.9); }
    hintSvc()?.note?.(capLine(PADDLE_LINE.text(scored ? scored.xp : null)), '', null, { kind: PADDLE_LINE.kind });
    log.paddle = { at: +clock.toFixed(1), x: +cx.toFixed(1), z: +cz.toFixed(1), side: sd, xp: scored?.xp ?? null, line: PADDLE_LINE.text(scored ? scored.xp : null) };
  }
  // her leader out of the paddle-wheeler's hull (a 46 m box the spine's hold alone cannot keep her nose out of): pushed to its nearer
  // side or end while she swims near the surface (deeper she passes under; a strike carries her itself and its hold sets her head)
  function holdLeader(list) {
    const n = nose(); if (!n || !sim.nudge || C.state.lunge || C.state.bite || (C.state.nose ?? 0) > PADDLE_HOLD.underM) return 0;
    let most = 0;
    for (const b of list) {
      if (b.kind !== 'paddle') continue;
      const fx = Math.sin(b.heading ?? 0), fz = -Math.cos(b.heading ?? 0), dx = n.x - b.x, dz = n.z - b.z, a = dx * fx + dz * fz, c = dx * -fz + dz * fx;
      const A = (b.L ?? 46) / 2 + PADDLE_HOLD.marginM, Cc = (b.B ?? 10) / 2 + PADDLE_HOLD.marginM, oa = A - Math.abs(a), oc = Cc - Math.abs(c);
      if (oa <= 0 || oc <= 0) continue;
      const [ex, ez] = oa < oc ? [fx * Math.sign(a || 1) * oa, fz * Math.sign(a || 1) * oa] : [-fz * Math.sign(c || 1) * oc, fx * Math.sign(c || 1) * oc];
      sim.nudge(ex, ez); most = Math.max(most, Math.hypot(ex, ez));
    }
    return most;
  }
  const graced = (id) => H.grace(id, clock);   // knocked down within the last 45 s: no target, never over again
  // the wreck where it lies now (the focus): a capsized boat is no target, so the lake's sailboats are read from the busy lake itself
  function wreckPos(id, list) {
    const e = list.find((b) => b.id === id); if (e) return e;
    if (id === 'halcyon') return B.state;
    if (id === 'glass') return tour()?.boat ?? null;
    const b = busy()?.boats?.find?.((o) => o.id === id); return b ? b.phys.state : null;
  }
  // ---- the RPG: a wreck and a splash into her bounty ----
  function scoreWreck(b, ctx = null) {
    const kind = bounty ? RPG.kinds[b.kind] ?? null : null; if (!kind) return null;
    const st = ctx ?? strike ?? { depthM: C.state.nose, hidden: !!C.state.hidden, seen: null, skill: null };
    const splash = splashType(kind);   // the jet ski's rider and the paddle-wheeler's decks are splashed, never wrecked
    const times = (wreckAt.get(b.id) ?? []).filter((t) => clock - t < BOUNTY.repeatS); times.push(clock); wreckAt.set(b.id, times);   // the same boat again
    const r = bounty.score({ kind, depthM: st.depthM, hidden: st.hidden, seen: !!st.seen?.has(b.id), skill: st.skill, splash, sinceS: sinceSkill(b.id), repeat: times.length - 1, marked: markedNow(b.id) }, { day: day() });
    if (r?.repeat) tip(REPEAT_LINE.kind, REPEAT_LINE.text);   // the first time the same boat pays less: why (once ever)
    if (r?.marked) tip(MARKED_LINE.kind, MARKED_LINE.text);   // the first time a marked or lured boat pays more: why (once ever)
    if (r?.first && FIRST_LINES[kind]) firstWait.push(kind);   // its first of a type: a line once ever (after a level line it reached)
    if (r) { log.bounty.push({ kind, ...(splash ? { splash } : {}), xp: r.xp, first: r.first, levels: r.levels, ...(r.repeat ? { repeat: r.repeat } : {}), ...(r.marked ? { marked: true } : {}), at: +clock.toFixed(1) }); if (log.bounty.length > 8) log.bounty.shift(); hud?.level(bounty.legend()); leveled(r); }
    return r;
  }
  // ---- the RPG, phase 2: the level-up moment, the five slots, the Dash's rank ----
  // a score that reached a level: the line asks at once; the halo and the ranks follow
  function leveled(r) {
    if (r?.levels?.length) levelUp?.levelUp();
    if (r?.set) { const S = SETS.find((x) => x.id === r.set); if (S) { tip(S.kind, S.legend); log.sets = [...(log.sets ?? []), { id: S.id, at: +clock.toFixed(1) }]; } }   // phase 6: its legend line, once
    rpgSync(true);
  }
  // the save read at most every RPG.readS (now: force): the Dash's numbers by its rank, the pips, the legend's lines, the halo
  function rpgSync(force = false) {
    if (!bounty || (!force && clock - rpgReadT < RPG.readS)) return;
    rpgReadT = clock;
    const s = bounty.state(); rpgLevel = s.level; C.grow(growthOf(s.level));   // her body grows with her level
    const key = SKILL_ORDER.map((id) => `${s.ranks[id]}.${s.trials?.[id] ?? ''}`).join();
    if (key !== rpgRanks) {
      rpgRanks = key; C.skills.rank('dash', s.ranks.dash); hud?.ranks(s.ranks, s.trials);
      nimbleRank = s.ranks.nimble ?? 0; C.nimble(NIMBLE_RANKS[nimbleRank] ?? null);   // skills v2's Nimble
      pounceRank = (s.ranks.pounce ?? 0) > 0 ? s.ranks.pounce : (s.trials?.pounce ?? 0) > 0 ? 1 : 0; if (pounceRank) R.rank('pounce', pounceRank);   // a free try acts as rank 1
    }
    if (s.moved > 0 && W.as === 'tessie' && !movedAsked) { movedAsked = true; tip(MOVED_LINE.kind, MOVED_LINE.text(s.moved)); }   // an older save's ranks came back as points: said once
    if (s.points !== rpgPoints) { rpgPoints = s.points; hud?.level(bounty.legend()); }   // a point spent or earned: the badge's count
    const halo = levelUp.halo().join();
    if (halo !== rpgHalo) { rpgHalo = halo; hud?.halo(levelUp.halo()); hud?.grow(levelUp.halo()); }
  }
  // the cheat on or off: no cooldowns, every skill at rank 4 (the bounty's memory copy), said on the skipper's line
  function setCheat(on, say = true) {
    if (!bounty) return false;
    cheatOn.v = !!on; C.skills.free(cheatOn.v); R?.free(cheatOn.v); rpgRanks = null; rpgSync(true);
    if (say) { cheatOn.said = true; hintSvc()?.note?.(cheatOn.v ? CHEAT.on : CHEAT.off, '', null, { kind: CHEAT.kind }); }
    log.cheat = [...(log.cheat ?? []), { on: cheatOn.v, at: +clock.toFixed(1) }].slice(-8);
    return cheatOn.v;
  }
  // the ▲ above a slot (a click, a tap, Enter, or Alt or Ctrl + its number key): spends a point on that skill; a slot press never does
  function growSkill(id) {
    const p = levelUp?.spend(id);
    if (!p?.ok) return null;
    log.picks = [...(log.picks ?? []), { id, rank: p.rank, at: +clock.toFixed(1) }].slice(-8);
    if (!p.points) hintSvc()?.drop?.(LEVEL_UP.kind);   // the last point spent: the line's work is done
    rpgSync(true);
    hud?.grew(id);
    return p;
  }
  // a slot pressed (its number key, a click, a tap): always the skill itself
  function pressSlot(id) {
    if (id === 'dash') { dashPulse = true; return 'fire'; }
    if (isPassive(id)) {   // skills v2: a passive's slot does nothing (no sound, no error); the first press ever says one line
      log.passive = (log.passive ?? 0) + 1;
      if (!passiveSaid) { passiveSaid = true; tip(PASSIVE_LINE.kind, PASSIVE_LINE[id]); }
      return 'idle';
    }
    // the other skills: their behaviour at the rank (a locked one with free trials left: rank 1); a trial is spent only by a real use
    const u = useSkill({ bounty, id, run: (sid, rank) => SKILL_RUN[sid]?.(rank) ?? false });
    if (u.line) tip(u.line.kind, u.line.text);   // the first trial's line, the last one's (once ever each: the lean skipper)
    if (u.trial && u.spent) { log.trials = [...(log.trials ?? []), { id, left: u.left, at: +clock.toFixed(1) }].slice(-8); rpgSync(true); }
    if (!u.used) log.idle = (log.idle ?? 0) + 1;   // nothing happened: a quiet no-op
    if (u.why === 'locked') tip(SKILL_LINES.locked.kind, SKILL_LINES.locked.text(SKILL_NAMES[id]));   // no free try left: why (once ever)
    return u.used ? 'fire' : 'idle';
  }
  // a slot let go (its key up, the press on it lifted): nothing holds a slot since skills v2 (the Breach's hold is gone)
  function releaseSlot() { return false; }
  // each step while she is played: the level-up line (asked through the lean skipper), the halo, the ranks
  function rpgStep(dt) {
    if (!levelUp) return;
    if (cheatOn.v && !cheatOn.said && clock - entryT > 1) setCheat(true);   // ?tessiecheat=1: said once she is played
    const moving = has('KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight') || Math.hypot(touchIn.x, touchIn.y) > 0.25;
    const still = !moving && !C.state.dash && !C.state.bite && !C.state.lunge && C.state.speed <= PLAY.drift + RPG.stillV;
    const h = hintSvc(), st = levelUp.state;
    const lineUp = !st.open || st.t - st.lineAt < 1.5 || !h || h.current === 'note';   // the note shows 0.6 s after it is taken (lineAt is the level-up's own clock, not hers)
    levelUp.step(dt, { still, lineUp, say: (text) => {
      if (!h?.note) return false;
      const count = () => { const c = h.phoneQuiet?.state?.counts; return c ? c[LEVEL_UP.kind] ?? 0 : null; };   // null: no lean to ask
      const c0 = count();
      h.note(capLine(text), '', null, { kind: LEVEL_UP.kind });   // the glowing slots' keys as the line's key caps
      const c1 = count();
      const ok = c0 == null || c1 > c0;   // the lean counted it (no lean: taken)
      if (ok) log.lines = (log.lines ?? 0) + 1;
      return ok;
    } });
    if (firstWait.length && !levelUp.state.want) for (const k of firstWait.splice(0)) tip(firstKind(k), FIRST_LINES[k]);   // the level line first
    rpgSync();
  }
  // a breach, a fall or a surfacing at (x, z): one splash for the kayaks it spooks (a pair: one), none twice within RPG.splashS
  function scoreSplash(x, z, list, reach = null) {   // reach: the splash's own reach (the Breach's rank 3+: 30 m), else sim/tessieHits.js spookM
    if (!bounty) return null;
    const ids = (reach == null ? H.splash(x, z, list) : list.filter((o) => o.kind === 'kayak' && Math.hypot(o.x - x, o.z - z) <= reach).map((o) => o.id)).filter((id) => list.find((o) => o.id === id)?.kind === 'kayak');
    const fresh = ids.filter((id) => !(clock - (splashAt.get(id) ?? -Infinity) < RPG.splashS));
    if (!fresh.length) return null;
    for (const id of ids) splashAt.set(id, clock);
    const since = fresh.map(sinceSkill).filter(Number.isFinite);   // a lured kayak splashed: the fastest record too
    const r = bounty.score({ kind: 'kayak', splash: true, depthM: 0, hidden: false, seen: false, marked: fresh.some(markedNow), ...(since.length ? { sinceS: Math.min(...since) } : {}) }, { day: day() });
    if (r?.marked) tip(MARKED_LINE.kind, MARKED_LINE.text);
    if (r?.first) firstWait.push('kayak');
    if (r) { log.bounty.push({ kind: 'kayak', splash: true, xp: r.xp, first: r.first, levels: r.levels, ...(r.marked ? { marked: true } : {}), at: +clock.toFixed(1) }); if (log.bounty.length > 8) log.bounty.shift(); hud?.level(bounty.legend()); leveled(r); }
    return r;
  }
  // the strike's start (a bite or a rise begun this step): her depth, HIDDEN and the boats that had seen her, kept for its hit
  function watchStrike(nose0, hidden0) {
    const bt = C.state.bite, ln = C.state.lunge;
    const fresh = (bt && bt !== biteWas) || (ln && ln !== lungeWas);
    if (fresh) {
      const seen = new Set(); for (const [id, t] of sawAt) if (clock - t <= RPG.seenS) seen.add(id);
      strike = { at: clock, depthM: nose0, hidden: hidden0, seen, skill: bt && bt !== biteWas ? (bt.kind === 'dash' ? 'dash' : null) : ln?.kind === 'skill' ? 'pounce' : 'rise' };
    }
    biteWas = bt; lungeWas = ln;
  }
  function watchSeen(list, n) {
    const th = self.threat(); if (!th || !n) return;
    for (const b of list) if (b.kind !== 'kayak' && b.kind !== 'sup' && Math.hypot(b.x - n.x, b.z - n.z) <= th.seeM) {
      const fresh = !(clock - (sawAt.get(b.id) ?? -Infinity) <= RPG.seenS);
      sawAt.set(b.id, clock);
      if (fresh && b.kind !== 'anchored' && wary().chatter && chatter()) { const c = chatterLine(n, tipSeen); if (c) { tip(c.kind, c.text); log.chatter = { kind: c.kind, at: +clock.toFixed(1), by: b.id }; } }   // phase 6: the lookout's radio
      if (b.ref?.curious) busy()?.lure?.(b.id, null);   // a curious boat that sees her forgets the lure (her evade wins)
      if (b.kind === 'halcyon') halcyonLure = null;
    }
  }
  // ---- the RPG, phase 3: Lure and Sonar (each true when it really fired: a free trial is spent only then) ----
  // skills v2's Lure (curiosity, never a pull): her tail flicks a boil of jumping fish LURE.boilM off her side; the rank's nearest
  // boats that have not seen her each notice it after 1.5–4 s (seeded by their id: lureNotice) and come over by themselves to look from
  // the rank's look distance for its look time (the busy lake's sailboats sail a passing course: sim/curious.js lookCourse; the glass
  // boat slows to 2 kn; the Halcyon's skipper at rank 4; rank 3+ tack once from upwind); the kayakers within range paddle in to the
  // rank's kayak distance and drift, looking. The boil lasts while any of them looks (at most LURE.boilS). No line on the screen: the
  // only cue is a "?" on their blips in the sonar dial
  function runLure(rank) {
    const row = LURE_RANKS[rank], n = nose(); if (!R || !row || !n || W.as !== 'tessie' || !sim.state.spine) return false;
    R.rank('lure', rank); if (!R.press('lure')) return false;
    const s = row.curiousS, ids = [], noticed = new Map(), list = targets();
    const picks = lureTargets({ x: n.x, z: n.z }, list, { rangeM: row.rangeM, seen: seenRecently, halcyon: row.halcyon && !wary().halcyonFlees }).filter((t) => t.kind !== 'kayak').slice(0, row.boats);   // 13+: he flees at the first ring
    // the boil: LURE.boilM off her middle, on the side of the nearest boat it calls (so the boats come by in front of her eye)
    const c = sim.state.centre ?? [n.x, n.z], rx = Math.cos(n.psi), rz = Math.sin(n.psi), first = picks.length ? list.find((o) => o.id === picks[0].id) : null;
    const sd = first && (first.x - c[0]) * rx + (first.z - c[1]) * rz < 0 ? -1 : 1, boil = { x: c[0] + rx * sd * LURE.boilM, z: c[1] + rz * sd * LURE.boilM };
    for (const t of picks) {
      const wait = lureNotice(t.id), o = { x: boil.x, z: boil.z, s, notice: wait, lookM: row.lookM, tack: row.tack };
      let ok = false;
      if (t.kind === 'glass') ok = !!tour()?.lure?.(boil.x, boil.z, s, row.rangeM, { lookM: row.lookM, wait });
      else if (t.kind === 'halcyon') { halcyonLure = { x: boil.x, z: boil.z, from: clock + wait, until: clock + wait + s, lookM: row.lookM, side: null }; ok = true; }
      else ok = !!busy()?.lure?.(t.id, o);   // the busy lake's sailboats
      if (ok) { ids.push(t.id); noticed.set(t.id, { from: clock + wait, until: clock + wait + (t.kind !== 'glass' && t.kind !== 'halcyon' ? CURIOUS.approachS : 0) + s }); }   // a sailboat's look time runs from her first pass
    }
    for (const id of kayaks()?.lure?.(boil.x, boil.z, row.rangeM, s, { arriveM: row.kayakM, wait: (kid) => lureNotice(`k:${kid}`) }) ?? []) {   // the kayakers judge their own sighting (the watch, the wariness)
      const k = `k:${id}`, wait = lureNotice(k); ids.push(k); noticed.set(k, { from: clock + wait, until: clock + wait + s });
    }
    for (const [id, w] of noticed) skillAt.set(id, { t: clock, until: w.until });
    const lastUntil = Math.max(clock + LURE.ringS, ...[...noticed.values()].map((w) => w.until));
    lureFx = { x: boil.x, z: boil.z, t0: clock, n: 0, w: 0, ids: ids.slice(), noticed, until: Math.min(clock + LURE.boilS, lastUntil), hopT: clock };
    sim.emit?.('flick', 'tail'); fxNote('lure', 'flick');
    casts.push({ type: 'lure', x: boil.x, z: boil.z });
    log.lure = { at: +clock.toFixed(1), rank, rangeM: row.rangeM, curiousS: s, lookM: row.lookM, boats: row.boats, boil: { x: +boil.x.toFixed(1), z: +boil.z.toFixed(1) }, ids, notice: Object.fromEntries([...noticed].map(([k, w]) => [k, +(w.from - clock).toFixed(2)])) };
    return ids.length ? true : SKILL_EMPTY;   // nothing turned toward it: no free trial spent
  }
  // a boat's crew notices the boil after 1.5–4 s, seeded by its id (no Math.random)
  function lureNotice(id) { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return LURE.noticeS[0] + (LURE.noticeS[1] - LURE.noticeS[0]) * ((h >>> 0) % 1000) / 999; }
  // a lured boat is looking now (it noticed, its look time not over, it has not seen her since): its blip's "?" on the sonar dial
  const lureLooking = (id) => {
    const w = lureFx?.noticed?.get(id); if (!w || clock < w.from || clock > w.until || clock - (sawAt.get(id) ?? -Infinity) <= 1) return false;
    const b = busy()?.boats?.find?.((o) => o.id === id); return b ? !!b.curious : true;   // a sailboat: while her own curiosity lasts
  };
  function runSonar(rank) {
    const row = SONAR_RANKS[rank], n = nose(); if (!R || !row || !n || W.as !== 'tessie') return false;
    R.rank('sonar', rank); if (!R.press('sonar')) return false;
    const found = sonarPing({ x: n.x, z: n.z }, targets(), { rangeM: row.rangeM });
    marks.clear(); for (const m of found) { marks.set(m.id, clock + row.markS); skillAt.set(m.id, { t: clock, until: clock + row.markS }); }
    ping = { rangeM: row.rangeM, until: clock + row.markS, tail: row.tail, seen: row.seen, at: clock, x: n.x, z: n.z, psi: n.psi, d: new Map(found.map((m) => [m.id, m.d])), n: found.length };
    pingArg.found = found.length;
    fxNote('sonar', 'pulse');
    rimT = -1;
    const heard = C.state.hidden ? [] : found.filter((m) => m.d <= SONAR.hearM && m.kind !== 'kayak').map((m) => m.id);   // a ping from HIDDEN keeps her hidden
    for (const id of heard) sawAt.set(id, clock);
    casts.push({ type: 'ping', echoes: found.slice(0, 6).map((m) => m.d), ticks: sonarTicks(found, row.rangeM), rangeM: row.rangeM });   // one deep ping, a tick as the ring reaches each boat
    hintSvc()?.note?.(capLine(sonarLine(found.length, row.markS)), '', null, { kind: 'tessie.sonar' });   // "Sonar: 6 boats found for 8 s."
    log.sonar = { at: +clock.toFixed(1), rank, rangeM: row.rangeM, markS: row.markS, ids: found.map((m) => m.id), heard, line: sonarLine(found.length, row.markS) };
    return found.length ? true : SKILL_EMPTY;   // nothing marked: no free trial spent
  }
  // ---- skills v2: Pounce (a passive: it fires itself) ----
  // her back half on the water (her middle to her tail's tip), sampled every other frame
  const backPts = [];
  function backHalf() {
    const sp = sim.state.spine; backPts.length = 0; if (!sp) return backPts;
    const N = sp.length / 8; for (let i = Math.floor(N / 2); i < N; i += 2) backPts.push([sp[i * 8], sp[i * 8 + 2]]);
    return backPts;
  }
  // each step while she is played: the leap or the slap when their rules hold, one at a time, then the cooldown
  function pounceStep(list, n) {
    pounceCue = null;
    if (!R || !pounceRank || !n || race() || isRace(mode())) return;
    const row = POUNCE_RANKS[pounceRank], st = C.state, ready = R.state('pounce')?.phase === 'ready';
    const busyNow = !!surgeFx || !!breachFx || !!st.lunge || (!!st.bite && st.phase !== 'recover');
    const water = depthAt(n.x, n.z), her = { x: n.x, z: n.z, psi: n.psi, speed: n.speed };
    const solid = list.filter((b) => b.kind !== 'kayak' && b.kind !== 'sup');
    if (ready && !busyNow) {
      const lined = leapLined(her, solid, row, { nose: st.nose, water, grace: graced });
      if (lined && (st.dash || C.skills.state('dash')?.phase === 'ready')) pounceCue = lined.b;   // the corners amber, a small arc
    }
    if (!ready || busyNow) return;
    const leap = pounceLeap(her, solid, row, { dashing: !!st.dash, sinceDash: st.dash ? 0 : C.sinceDash ?? Infinity, nose: st.nose, water, grace: graced });
    const slap = leap ? null : pounceSlap(backHalf(), solid, row, { nose: st.nose, her, grace: graced });
    const pick = leap ? { move: 'leap', b: leap.b } : slap ? { move: 'slap', b: slap.b } : null;
    if (!pick) return;
    const u = useSkill({ bounty, id: 'pounce', run: (sid, rank) => (pick.move === 'leap' ? startLeap(rank, pick.b) : startSlap(rank, pick.b)) });
    if (!u.used) return;
    if (u.line) tip(u.line.kind, u.line.text);
    if (u.trial && u.spent) { log.trials = [...(log.trials ?? []), { id: 'pounce', left: u.left, at: +clock.toFixed(1) }].slice(-8); rpgSync(true); }
    tip(POUNCE_LINE.kind, POUNCE_LINE.text);   // the first time it fires (once ever)
    log.pounce = { move: pick.move, target: pick.b.id, rank: u.rank, at: +clock.toFixed(1) };
  }
  // the slap: her tail lifts POUNCE.liftS (rings on her water), then the Tail Surge's swell at Pounce's rank
  function startSlap(rank, b) {
    const row = POUNCE_RANKS[rank]; if (!row || !sim.state.spine) return false;
    R.rank('pounce', rank); if (!R.press('pounce')) return false;
    const tl = tailAt();
    surgeFx = { rank, row, t0: clock, liftS: POUNCE.liftS, slapAt: null, x: tl.x, z: tl.z, due: [], ctx: null, stir: 0, target: b.id };
    sim.emit?.('flick', 'tail'); fxNote('pounce', 'flick');   // her tail lifts: its drops and its sound
    log.slap = { at: +clock.toFixed(1), rank, target: b.id, ringM: row.ringM, knockM: row.knockM, heelDeg: row.heelDeg, slap: null };
    return true;
  }
  // m from a boat's middle to the nearest frame of her spine (the Tail Surge's knock radius counts from her whole body)
  // m from the nearest frame of her spine to a boat's hull (the slap's reach on the paddle-wheeler's rail, not its far middle)
  function hullD(b) { const sp = sim.state.spine; if (!sp) return Infinity; let d = Infinity; for (let i = 0; i < sp.length; i += 16) d = Math.min(d, hullDist(sp[i], sp[i + 2], b)); return Math.max(0, d); }
  function bodyD(b) { const sp = sim.state.spine; if (!sp) return Infinity; let d = Infinity; for (let i = 0; i < sp.length; i += 16) d = Math.min(d, Math.hypot(sp[i] - b.x, sp[i + 2] - b.z)); return d; }
  // her tail's tip and her body's middle on the water
  function tailAt() { const sp = sim.state.spine, o = (sp.length / 8 - 1) * 8; return { x: sp[o], z: sp[o + 2] }; }
  // the boats as the wave sees them: the sailboats' and the Halcyon's heel now and the wind at them
  function surgeList() {
    return targets().map((b) => {
      if (b.kind === 'sail') { const q = b.ref.phys.state; return { ...b, heelDeg: (q.heel ?? 0) / DEG, twsMs: q.trueWind?.speed }; }
      if (b.kind === 'halcyon') return { ...b, heelDeg: (B.state.heel ?? 0) / DEG, twsMs: B.state.trueWind?.speed };
      return b;
    });
  }
  // the slap: the splash, the ring at full amplitude, the plan of who heels, who goes over, which kayaks are splashed
  function surgeSlap(fx) {
    const c = sim.state.centre ?? [fx.x, fx.z], tl = tailAt();
    fx.slapAt = clock; fx.x = c[0]; fx.z = c[1];
    sim.emit?.('slap', 'tail', 1.6); fxNote('pounce', 'slap');
    // the swell: one raised crest rolling out from her middle to the ring radius on the wave's clock; the slap's white water at her tail
    const K = SKILL_FX.slap, speed = fx.row.ringM / SURGE.waveS;
    wave('pounce', 'swell', c[0], c[1], { speed, maxR: fx.row.ringM, amp: K.amp, width: K.width }, SURGE.waveS + 0.8);
    wave('pounce', 'churn', tl.x, tl.z, K.churn, K.churnS);
    fx.crestT = -1;
    const list = surgeList(), plan = surgeResolve({ x: c[0], z: c[1] }, list, fx.row, { grace: graced, bodyD, hullD }), by = new Map(list.map((b) => [b.id, b]));
    const seen = new Set(); for (const [id, t] of sawAt) if (clock - t <= RPG.seenS) seen.add(id);
    fx.ctx = { depthM: Math.max(0, C.state.nose ?? 0), hidden: false, seen, skill: 'pounce' };   // the slap shows her: never an unseen wreck
    fx.due = [...plan.heels.map((h) => ({ ...h, b: by.get(h.id) })), ...(plan.knock ? [{ ...plan.knock, knock: true, b: by.get(plan.knock.id) }] : []), ...plan.splashes.map((h) => ({ ...h, splash: true, b: by.get(h.id) }))].sort((a, b) => a.atS - b.atS);
    // the kayakers within SURGE.kayakM: splashed (scored once, as a breach's) and spooked
    const near = list.filter((b) => b.kind === 'kayak' || b.kind === 'sup');
    const kay = plan.kayaks.length ? scoreSplash(c[0], c[1], near) : null;
    spookAt(c[0], c[1], SURGE.kayakM);
    casts.push({ type: 'surge', x: c[0], z: c[1] });   // its sound: the Tail Surge's hiss
    if (!plan.knock && plan.light) tip(SURGE_LINES.light.kind, SURGE_LINES.light.text);   // why nothing went over (once ever each)
    else if (!plan.knock && plan.upright) tip(SURGE_LINES.upright.kind, SURGE_LINES.upright.text);
    log.slap.slap = { at: +clock.toFixed(1), x: +c[0].toFixed(1), z: +c[1].toFixed(1), heels: plan.heels.map((h) => ({ id: h.id, d: +h.d.toFixed(1), lean: +h.lean.toFixed(1), heelDeg: +h.heelDeg.toFixed(1), side: h.side })),
      knock: plan.knock ? { id: plan.knock.id, d: +plan.knock.d.toFixed(1), lean: +plan.knock.lean.toFixed(1), side: plan.knock.side } : null, light: plan.light, upright: plan.upright, kayaks: plan.kayaks, splashXp: kay?.xp ?? 0, seen: plan.seen, over: [] };
  }
  // the wave reaching a boat: its heel (or the one boat's knockdown), and she is seen
  function surgeReach(fx, h) {
    const b = h.b; if (!b) return;
    if (b.kind !== 'kayak' && b.kind !== 'sup') spray('pounce', 'hull', { x: b.x, z: b.z, fx: fx.x, fz: fx.z, s: b.kind === 'glass' ? 1.3 : 1 });   // the wave meets the hull: a sheet up its side
    if (h.knock && graced(b.id)) h = { ...h, knock: false, heelDeg: fx.row.heelDeg, side: surgeAway(b, fx) };   // knocked down since the slap (a bite): it only heels
    if (h.splash) {   // the paddle-wheeler soaked by the swell: a hit (scored), never knocked down; she rolls and runs away from the slap
      const tl = tailAt(), ok = !graced(b.id) && knock({ hit: b, side: h.side, flee: h.side, d: h.d, at: tl }, 1, null, fx.ctx);
      if (ok) { soundKnocks.push({ hit: true, boat: b.kind, x: b.x, z: b.z, where: 'rail', mult: 1 }); log.slap.slap.over.push(b.id); }
    } else if (h.knock) {
      const ok = knock({ hit: b, side: h.side, d: h.d }, 1, null, fx.ctx);
      if (ok) { soundKnocks.push({ hit: true, boat: b.kind, x: b.x, z: b.z, where: 'rail', mult: 1 }); log.slap.slap.over.push(b.id); }
    } else {
      const heel = h.side * h.heelDeg * DEG;
      if (b.kind === 'sail') busy()?.wave?.(b.id, { heel });
      else if (b.kind === 'halcyon') B.wave?.({ heel });
      else if (b.kind === 'glass') tour()?.knock?.(h.side, h.heelDeg);
    }
    if (b.kind !== 'kayak' && b.kind !== 'sup') sawAt.set(b.id, clock);   // the slap reveals her
  }
  function surgeStep() {
    const fx = surgeFx; if (!fx) return;
    const u = clock - fx.t0;
    if (fx.slapAt == null) {
      if (fx.stir === 0 && u >= fx.liftS * 0.5) { fx.stir = 1; const t = tailAt(); wave('pounce', 'churn', t.x, t.z, SKILL_FX.slap.stir, SKILL_FX.slap.stirS); }   // the water churns at her tail as it lifts
      if (u >= fx.liftS) surgeSlap(fx);
      return;
    }
    const v = clock - fx.slapAt;
    // the spume off the swell's crest as it runs (stopped once it has reached the ring radius)
    const rr = fx.row.ringM * v / SURGE.waveS;
    if (rr < fx.row.ringM && rr > 1.5 && (fx.crestT < 0 || v - fx.crestT >= SKILL_FX.slap.crestEveryS)) { fx.crestT = v; spray('pounce', 'crest', { x: fx.x, z: fx.z, r: rr, speed: fx.row.ringM / SURGE.waveS, n: Math.round(SKILL_FX.slap.crestN * Math.min(1.6, 0.5 + rr / 30)) }); }
    while (fx.due.length && v >= fx.due[0].atS) surgeReach(fx, fx.due.shift());
    if (v > SURGE.waveS + SURGE.fadeS && !fx.due.length) surgeFx = null;
  }
  // ---- Pounce's leap: the Breach's arc and landing ----
  // the leap at b from where she is (no run, no hold): her climb, then the 1.6 s arc onto the strike spot off its near rail
  function startLeap(rank, b) {
    const row = POUNCE_RANKS[rank], n = nose(); if (!row || !n || !sim.state.spine) return false;
    R.rank('pounce', rank); if (R.state('pounce')?.phase !== 'ready') return false;
    if (!C.leap(b, { offM: PLAY.strikeOffM }) || !R.press('pounce')) return false;
    breachFx = { rank, row, t0: clock, targetId: b.id, kind: b.kind, seen: null, launch: null, fall: null, released: null };
    log.leap = { at: +clock.toFixed(1), rank, windowM: row.windowM, target: b.id, kind: b.kind, d: +Math.hypot(b.x - n.x, b.z - n.z).toFixed(1), hidden: !!C.state.hidden, launch: null, fall: null };
    return true;
  }
  // the target as she is told of it this step: its entry; once its crew has seen the run (before the launch: the V) she is told no more,
  // and runs at where it was then (it bears away: she lands behind it)
  function breachTrack(list) {
    const fx = breachFx; if (!fx) return null;
    const b = list.find((o) => o.id === fx.targetId) ?? null;
    if (!fx.seen && C.state.lunge?.phase === 'run' && (sawAt.get(fx.targetId) ?? -Infinity) > fx.t0) fx.sawT ??= clock;   // the crew sees the V ...
    if (!fx.seen && fx.sawT != null && C.state.lunge?.phase === 'run' && clock - fx.sawT >= BREACH.reactS) {   // ... and bears away BREACH.reactS later
      fx.seen = b ? { ...b, u: 0 } : true; if (log.leap) { log.leap.seen = +clock.toFixed(1); if (b) log.leap.seenAt = { x: +b.x.toFixed(1), z: +b.z.toFixed(1) }; }
    }
    return fx.seen ? (fx.seen === true ? null : fx.seen) : b;
  }
  // her front lands: on the rail within the window (a knockdown), beside it (the wave), by a kayak (4 m off it, a splash only)
  function breachFall(e, list) {
    const fx = breachFx, row = fx?.row ?? POUNCE_RANKS[1];
    const land = breachLanding(e, list);
    const r = H.fall(land, list.filter((b) => b.kind !== 'kayak' && b.kind !== 'sup'), clock, { hitM: row.windowM });
    let ok = r.hit ? knock(r) : false, beside = null;
    if (!r.hit) {
      beside = breachBeside(land, surgeList(), row, { grace: graced });
      const b = beside ? list.find((o) => o.id === beside.id) : null;
      if (b && beside.knock) ok = knock({ hit: b, side: beside.side, d: beside.d });   // rank 4: a boat already leaning goes over
      else if (b) {
        const heel = beside.side * beside.heelDeg * DEG;
        if (b.kind === 'sail') busy()?.wave?.(b.id, { heel });
        else if (b.kind === 'halcyon') B.wave?.({ heel });
        else if (b.kind === 'glass') tour()?.knock?.(beside.side, beside.heelDeg);
      }
      if (b) sawAt.set(b.id, clock);
    }
    if (ok) { log.hits++; soundKnocks.push({ hit: true, boat: (r.hit ?? list.find((o) => o.id === beside?.id))?.kind, x: land.x, z: land.z, where: 'rail', mult: 1 }); }
    spookAt(land.x, land.z, row.spookM); scoreSplash(land.x, land.z, list, row.spookM);
    // her landing's look: a tall column and its crown, a short heavy landing wave, the white water (the Surge's swell is long and low)
    spray('pounce', 'column', { x: land.x, z: land.z, s: 1 });
    wave('pounce', 'swell', land.x, land.z, SKILL_FX.leap.swell, SKILL_FX.leap.swellS);
    wave('pounce', 'churn', land.x, land.z, SKILL_FX.leap.churn, SKILL_FX.leap.churnS);
    const fl = { x: +land.x.toFixed(1), z: +land.z.toFixed(1), moved: +land.moved.toFixed(2), hit: r.hit?.id ?? null, d: r.d ?? null, beside: beside ? { id: beside.id, d: +beside.d.toFixed(1), heelDeg: beside.heelDeg, side: beside.side, knock: beside.knock, lean: +beside.lean.toFixed(1) } : null, ok, at: +clock.toFixed(1) };
    if (fx) { fx.fall = fl; fx.launch = 'done'; }
    if (log.leap) log.leap.fall = fl;
    log.lastFall = { x: fl.x, z: fl.z, hit: fl.hit, d: fl.d, at: fl.at };
    C.result(ok);
  }
  // the two nearest lured sailboats looking now: a crew member stands in each cockpit and points at the boil (render/lureCrew.js)
  const crewOut = [];
  function lureCrewList() {
    crewOut.length = 0;
    const L = busy(), eye = W.as === 'tessie' ? lastPose?.pos : lastBoatPose?.pos;
    if (lureFx && L?.active && eye) {
      for (const b of L.liveBoats) {
        if (b.knock || !b.curious || !lureLooking(b.id)) continue;
        const q = b.phys.state, f = b.float ?? {};
        crewOut.push({ id: b.id, x: q.x, z: q.z, heading: q.heading, heel: (q.heel ?? 0) + (f.roll ?? 0), pitch: f.pitch ?? 0, heave: f.heave ?? 0, at: { x: lureFx.x, z: lureFx.z }, d: Math.hypot(q.x - eye[0], q.z - eye[2]) });
      }
      crewOut.sort((p, q) => p.d - q.d); crewOut.length = Math.min(crewOut.length, 2);
    }
    plugin.lureCrew = crewOut.length ? crewOut : null;
    log.lureCrew = crewOut.map((c) => c.id);
  }
  // each step while she is played: the two rings' clocks, the lure's splashes, the marks running out
  function skillsStep(dt) {
    if (!R) return;
    R.step(dt);
    surgeStep();
    if (lureFx) {
      const u = clock - lureFx.t0, k = u / LURE_CAST_S;
      // the flick: ripples closing in on the boil (LURE.ripples trains), never an outward ring
      while (lureFx.w < LURE.ripples && u >= lureFx.w * LURE.rippleEveryS) {
        wave('lure', 'inward', lureFx.x, lureFx.z, { r0: LURE.rippleR0, speed: LURE.rippleV, amp: SKILL_FX.lure.amp, width: SKILL_FX.lure.width }, LURE.rippleR0 / LURE.rippleV);
        lureFx.w++;
      }
      if (u < SKILL_FX.lure.shimmerS) spray('lure', 'shimmer', { x: lureFx.x, z: lureFx.z, r0: 4, r1: 16, dt });
      // the school: fish flicking out of the water at the boil over the cast, then one every LURE.boilEveryS while anyone looks
      while (lureFx.n < LURE.hops && k >= lureFx.n / LURE.hops) {
        if (lureFx.n === 0) lureHops(lureFx.x, lureFx.z, LURE.hops, splashPts);
        const p = splashPts[lureFx.n];
        spray('lure', 'hop', { x: p[0], z: p[1], tx: lureFx.x, tz: lureFx.z });
        if (fxOn) sim.ring?.(p[0], p[1], SKILL_FX.lure.plop);
        if (lureFx.n === Math.floor(LURE.hops / 2)) sim.emit?.('flick', 'tail');
        lureFx.n++;
      }
      if (lureFx.n >= LURE.hops && clock - lureFx.hopT >= LURE.boilEveryS && clock < lureFx.until) {
        lureFx.hopT = clock; lureFx.b = (lureFx.b ?? 0) + 1;
        const a = lureFx.b * 2.39996, r = 1.5 + (lureFx.b * 7 % 5), px = lureFx.x + Math.sin(a) * r, pz = lureFx.z - Math.cos(a) * r;
        spray('lure', 'hop', { x: px, z: pz, tx: lureFx.x + Math.sin(a + 1) * 3, tz: lureFx.z - Math.cos(a + 1) * 3 }); fxNote('lure', 'boil');
        if (fxOn) sim.ring?.(px, pz, SKILL_FX.lure.plop);
      }
      if (clock > lureFx.until && u > LURE.ringS) lureFx = null;
    }
    lureCrewList();
    if (halcyonLure && clock > halcyonLure.until) halcyonLure = null;
    if (ping && clock > ping.until) { ping = null; marks.clear(); rimT = -1; }
  }

  // each step while she is played: the Dash's look (a boil as it starts, the bow's spray, her stronger V and a churned trail while she
  // runs at the surface) and the Breach's run-up V seen on the water over her
  function fxStep(dt) {
    const st = C.state, nz = st.nose ?? 0, sp = sim.state.spine;
    if (st.dash && !dashFx) {
      dashFx = { trailT: -1, t0: clock };
      const n = nose();
      if (n && nz < SKILL_FX.dash.boilNose) { spray('dash', 'boil', { x: n.x, z: n.z, s: nz < 1.2 ? 1 : 0.6 }); wave('dash', 'churn', n.x, n.z, SKILL_FX.dash.boil, SKILL_FX.dash.boilS); }
      sim.wakeGain?.(SKILL_FX.dash.wakeK); fxNote('dash', 'wake');
    } else if (!st.dash && dashFx) { dashFx = null; sim.wakeGain?.(1); }
    if (dashFx && sp && nz < SKILL_FX.dash.bowNose && fxOn) {
      const b = bowAt(), n = nose();
      if (b && n) {
        spray('dash', 'bow', { x: b.x, z: b.z, psi: n.psi, speed: st.speed, dt, r: b.r });
        if (dashFx.trailT < 0 || clock - dashFx.trailT >= SKILL_FX.dash.trailEveryS) { dashFx.trailT = clock; wave('dash', 'churn', b.x, b.z, SKILL_FX.dash.trail, SKILL_FX.dash.trailS); }
      }
    }
    const ghost = st.lunge?.kind === 'skill' && (st.lunge.phase === 'run' || st.lunge.phase === 'climb');
    if (ghost !== ghostOn) { ghostOn = ghost; sim.ghostWake?.(ghost ? 1 : 0); if (ghost) fxNote('pounce', 'runV'); }
  }
  // where her neck cuts the water (the first spine frame from her nose whose back is under the surface): the bow's spray comes off it
  function bowAt() {
    const sp = sim.state.spine; if (!sp) return null;
    const N = sp.length / 8, d = sim.L / (N - 1);
    for (let i = 1; i < Math.min(N, 24); i++) if (sp[i * 8 + 1] + tessieHeightAt(i * d, sim.L) < 0.15) return { x: sp[i * 8], z: sp[i * 8 + 2], r: reachAt(i * d, sim.L) * 0.8 };
    return null;
  }

  // ---- the swap ----
  function apply(on) {
    plugin.playing = on;
    const H2 = doc?.documentElement;
    if (H2) H2.toggleAttribute('data-tessie-play', on);
    if (!on) { plugin.playDip = 1; plugin.sound?.played?.({ on: false }); surgeFx = null; breachFx = null; slowK = 1; plugin.playK = 1; dashFx = null; ghostOn = false; sim.wakeGain?.(1); sim.ghostWake?.(0); }   // a surge or a breach under way ends with her play
    if (dom()) {
      q('.tp-dial').hidden = !on; q('.tp-touch').hidden = !on || !touch(); q('.tp-aim').hidden = true;
      layoutKey = ''; hud?.show(on); if (on) placeHud();
      if (world) world.el.toggleAttribute('hidden', !on);   // (an svg element has no hidden property: the attribute)
      if (!on) q('.tp-ghost').toggleAttribute('hidden', true);
    }
    if (on) topSwitch();
    (svc()?.get?.('hint') ?? svc()?.get?.('controls')?.hint)?.hush?.(on);   // the skipper's sail lines say nothing while you are her (notes pass: her own lines, tip())
    svc()?.get?.('vesselPick')?.set?.(on ? 'tessie' : 'halcyon', { quiet: true });
    if (!on) svc()?.get?.('calm')?.wake?.('all');   // given back: the boat's HUD returns awake (BOAT_HUD), not faded by the Calm HUD's idle clock
  }
  function veilSwap(fn) { if (veil) { veil(1, PLAYER.veilOut); veilT = { t: PLAYER.veilOut + 0.05, fn }; } else fn(); }
  const self = {
    get active() { return W.as === 'tessie'; }, get as() { return W.as; }, get pill() { return W.pill; }, beLine, ctl: C, hits: H, swap: W, cam,
    get knocks() { return knockTotal; },
    get bounty() { return bounty; },   // the RPG's (null without ?tessierpg=1)
    get hud() { return hud; },   // her HUD (v2/ui/tessieHud.js mountHud), for the page tests and stills
    get levelUp() { return levelUp; },   // the RPG's level-up moment (null without ?tessierpg=1)
    pressSlot: (id) => (bounty ? pressSlot(id) : null),
    growSkill: (id) => (bounty ? growSkill(id) : null),
    cheat: (on) => (bounty ? setCheat(on == null ? !cheatOn.v : on) : false),   // the cheat mode toggled as the typed code would   // the RPG: a slot pressed as its key or a tap would
    releaseSlot: (id) => (bounty ? releaseSlot(id) : null),   // the RPG: a slot let go (the Breach launches)
    skillRun: SKILL_RUN,   // the RPG: the skills' behaviours by id (phases 3–5; the page test registers a stub)
    // the door: the Logbook on its Tessie page (the dials' click; the RPG only)
    openLog() { const L = svc()?.get?.('logbook')?.logbook; if (!bounty || !L?.show) return false; L.show('tessie'); return true; },
    girthAt: (i, N) => reachAt(i * sim.L / Math.max(1, N - 1), sim.L),   // phase 2b: her body's reach at spine frame i of N (m: her bubbles leave her skin)
    // a fixed pose (tools/v2-perf.mjs, the evidence): her nose held at `nose` m (E / Q as the keys would), the look held at `look` rad (+ down),
    // swim: W held (her body follows her nose's path; at a drift it lags it by tens of seconds); sprint: Shift held; chase: W toward the
    // nearest of the lake's sailboats (chase: '<id>': that target) and Space once it is in reach; breach: the run kept while she climbs (a running climb breaches); yaw: the camera held that many rad round her (+ to her left);
    // null hands her back to the player
    pin(p = null) { pinned = p && Number.isFinite(p.nose) ? { nose: Math.max(0, p.nose), look: Number.isFinite(p.look) ? p.look : null, swim: !!p.swim, sprint: !!p.sprint, chase: !!p.chase, chaseId: typeof p.chase === 'string' ? p.chase : null, nobite: !!p.nobite, breach: !!p.breach, yaw: Number.isFinite(p.yaw) ? p.yaw : null } : null; return pinned; },
    get pinned() { return pinned; },
    get view() { return view; }, setView(v) { view = v === 'first' ? 'first' : 'third'; return view; },   //'s own state; tests and captures)
    ctx() { return { on: true, mode: mode(), race: !!race(), knocked: !!knocked(), card: cardUp(), revenge: !!plugin.revenge?.active }; },
    become(entry = 'swap', at = null) {
      if (W.as === 'tessie') return { ok: false, why: 'already' };
      const why = W.can(entry, self.ctx()); if (why) return { ok: false, why };
      if (!plugin.render?.ready) { if (entry !== 'swap') pendingEntry = entry; return { ok: false, why: 'loading' }; }   // the menu's or the chart's entry waits for her model
      const s = B.state, place = entry === 'swap' ? null : at ?? spotBy(s);
      const go = () => {
        W.become(entry);
        if (entry === 'swap') beLine.hide();   // T or the line's tap: the line goes for this sighting; the next sighting asks again (owner, 2026-12-01)
        if (place) { sim.ambush(place.x, place.z, place.heading, PLAY.drift); }
        C.begin(place);
        // the skipper takes the Halcyon and sails away from her (unless an autopilot already has her: Cruise, AUTO)
        if (!B.driven) { flee ??= createFlee({ B, depthAt, her: () => { const n = nose(); return n ? { x: n.x, z: n.z } : null; }, lure: () => (halcyonLure && clock >= halcyonLure.from ? halcyonLure : null) }); B.drive(flee.drive); fleeOn = true; }
        cam.reset(); entryT = clock; reachDone = entry === 'swap';
        apply(true);
        holdTip = 0.8;   // her first tip asks the skipper's line after 0.8 s (once ever: the lean store)
        log.swaps.push({ in: entry, at: +clock.toFixed(1) });
      };
      if (entry === 'swap') {
        // the glide under 120 m (the rig's first pose against the camera now); else, or under reduced motion, the veil
        const n = nose(); if (!n) return { ok: false, why: 'unseen' };
        const probe = createTessieCam().step(1 / 60, { spine: sim.state.spine, L: sim.L, psi: n.psi, nose: 0, reduced: reduced() });
        if (lastBoatPose && !needsVeil(lastBoatPose, probe, { reduced: reduced() })) { go(); glide.start(lastBoatPose); }
        else { veilSwap(() => {}); holdCamUntil = clock + PLAYER.veilOut + 0.05; go(); }   // she is yours at once; the camera cuts under the veil
      } else go();
      return { ok: true, entry };
    },
    back({ cut = false } = {}) {
      if (W.as !== 'tessie') return false;
      W.back(); C.end(); focus.cancel('back');
      if (fleeOn) { if (B.drivenBy?.(flee.drive)) B.drive(null); fleeOn = false; }   // only if her flee still owns the hook (Cruise's autopilot survives)
      apply(false); held.clear(); touchIn.x = touchIn.y = 0; touchIn.id = null; touchIn.dive = touchIn.lunge = touchIn.up = touchIn.down = touchIn.dash = false;   // the view C chose stays for the rest of the visit (open question 2)
      if (!cut && lastPose && lastBoatPose && !needsVeil(lastPose, lastBoatPose, { reduced: reduced() })) glide.start(lastPose);
      else if (!cut) { glide.stop(); veilSwap(() => {}); }
      log.swaps.push({ out: true, at: +clock.toFixed(1) });
      return true;
    },
    // the chart's "Be Tessie": the boat moved to her water under the veil (the birthplace's move), she rises 150 m off it.
    // id: the flagged pin's row (the card's ref); else the row that carries her mark (her own row folded into Off Fannette)
    async fromChart(id = null) {
      const why = W.can('chart', self.ctx()); if (why && why !== 'card') return { ok: false, why };
      if (W.as === 'tessie') self.back({ cut: true });
      const rows = birthplaces?.list?.() ?? [];
      const to = (id && rows.some((r) => r.id === id) ? id : null) ?? rows.find((r) => r.mark)?.id ?? id;
      const r = birthplaces ? await birthplaces.moveTo(to) : { ok: true };
      if (!r?.ok) return r ?? { ok: false, why: 'unknown' };
      pendingChart = true;
      svc()?.get?.('menu')?.close?.();
      return { ok: true };
    },
    // the busy lake's escape: her as a threat the boats keep clear of, only once they see her
    threat() {
      if (W.as !== 'tessie' || !sim.state.visible) return null;
      const n = nose(); if (!n) return null;
      const nz = C.state.nose, L = C.state.lunge, warned = !!L?.deep && L.phase === 'rise';   // 2c: the warning rings: the boats near them see her coming, at any depth
      const runUp = L?.kind === 'skill' && (L.phase === 'run' || L.phase === 'climb');   // phase 5: the Breach's run-up, a dark shape and a V
      const seeM = warned ? PLAY.warn.seeM : runUp ? Math.max(BREACH.seeM, nz < 2.5 ? wary().seeM : 0) : nz < 2.5 ? wary().seeM : nz <= PLAY.hiddenM ? 15 : 0;   // phase 6: 60 m, 90 m from level 6   //: 1–8 m 15 m, deeper never (HIDDEN on the dial)
      return seeM ? { x: n.x, z: n.z, heading: n.psi, u: n.speed, m: 120, seeM, warn: warned || runUp } : null;
    },
    step(dt) {
      if (!(dt > 0)) return;
      clock += dt;
      if (!provided) { const S = svc(); if (S?.provide) { S.provide('tessiePlay', self); provided = true; } }
      if (veilT) { veilT.t -= dt; if (veilT.t <= 0) { const f = veilT.fn; veilT = null; f?.(); veil?.(0, PLAYER.veilIn); } }
      // the menu's Boat plate: closing the card applies the pick (Dive in, Resume)
      const card = cardUp();
      if (prevCard && !card) {
        const pick = svc()?.get?.('vesselPick');
        const want = pick?.get?.();
        if (pendingChart) { pendingChart = false; self.become('chart'); }
        else if (want === 'tessie' && W.as === 'boat') self.become('menu');
        else if (want === 'halcyon' && W.as === 'tessie') self.back({ cut: true });
      }
      prevCard = card;
      if (W.as === 'tessie' && (race() || isRace(mode()))) self.back({ cut: true });
      if (pendingEntry && W.as === 'boat' && !card && plugin.render?.ready) { const e = pendingEntry; pendingEntry = null; self.become(e); }
      const sg = sighting();
      W.step(dt, { ...self.ctx(), shown: sg.shown, distM: sg.distM });
      beLine.step(dt, W.pill && W.as === 'boat');   // "Tessie's up. [T] to be her." on the skipper's line (createBeLine)
      if (holdTip > 0) { holdTip -= dt; if (holdTip <= 0) tip('tip.tessie.swim', touch() ? PLAY_LINES.tipTouch : PLAY_LINES.tip); }
      stepTips(dt);
      // phase 2a's two lines, each once: the first dive's (at the surface in water deep enough, after the tip), the first time past 6 m
      if (W.as === 'tessie' && underOn && sim.state.visible) {
        const nz = C.state.nose;
        surfaceT = nz < 1.2 && C.state.way != null && holdTip <= 0 && C.state.lim > 0 ? surfaceT + dt : 0;   //: swimming at the surface (a way held) in water deep enough to dive
        if (surfaceT > PLAYER.fastS) tip('tip.tessie.dive', touch() ? PLAY_LINES.fastTouch : PLAY_LINES.fast);
        if (nz > PLAYER.lookUpM) tip('tip.tessie.look', PLAY_LINES.look);
      }
      if (bounty) { const F = kayaks(), m = W.as === 'tessie' ? wary().kayakBerthM : 0; if (F?.berth && F.berthM !== m) F.berth(m); }   // phase 6: the kayaks' berth, only while she is played
      if (bounty && W.as !== 'tessie') lureCrewList();   // the lured boats look on (their crews standing) after you swap back
      if (W.as !== 'tessie' || !sim.state.visible) return;
      const list = targets(), n = nose();
      // the corners (kept with hysteresis) and the lock-on: amber means locked, at the surface and under the water
      const tg = H.aim(n, list, clock);
      const lk = H.lock(n, list, clock, { nose: C.state.nose, way: C.state.way, tablet: !!touch(), dt });
      lastLock = lk ? { id: lk.id, k: lk.k, x: lk.x, z: lk.z } : null;
      if (tg) tg.locked = !!lk?.id && lk.id === tg.id;
      if (lk?.id && lk.id !== lockWas) lockAt = clock;   // the corners close in once on a new lock
      lockWas = lk?.id ?? null;
      pinTg = tg; lastTg = tg;
      const nose0 = C.state.nose, hidden0 = !!C.state.hidden;
      if (bounty) watchSeen(list, n);
      // phase 5: her play clock 0.5x about the Breach's apex (her own step only: the controller here, her body through plugin.playK)
      const slowOff = !slowBreach() || !!race() || isRace(mode());
      slowK = breachSlowK(C.state.lunge, { off: slowOff });
      const hh = cardUp() ? {} : hands();
      if (focus.on) { focus.input({ keys: [...held], stick: Math.hypot(touchIn.x, touchIn.y) > 0.25, press: !!((hh.bite && !has('Space')) || hh.dash || touchIn.up || touchIn.down), pinned: !!pinned }, clock); if (focus.on) focus.track(wreckPos(focus.id, list), clock); }
      C.step(dt * slowK, hh, { target: tg, lock: lk, track: breachFx ? breachTrack(list) : undefined, face: focus.face });
      plugin.playK = slowK = breachSlowK(C.state.lunge, { off: slowOff });
      if (bounty) watchStrike(nose0, hidden0);
      for (const e of C.events) {
        if (e.type === 'contact') {
          // a bite's hit test: her head within 3.0 m of the locked hull (2.0 m otherwise)
          log.bites = (log.bites ?? 0) + 1;
          const r = H.contact(e.kind === 'rising' ? { ...e, y: 0 } : e, list, clock);   // the rising strike: her head under the hull's bottom
          log.lastContact = { x: +e.x.toFixed(1), z: +e.z.toFixed(1), kind: e.kind, locked: !!e.locked, hit: r.hit?.id ?? null, d: r.d ?? null, at: +clock.toFixed(1) };
          const km = (e.kind === 'dash' ? C.skills.state('dash')?.bite : null) ?? e.knock ?? 1;   // the RPG: the Dash's rank 4 bites × 1.25 (no rank set: the bite's own)
          const ok = r.hit ? knock(r, km, e) : false; if (ok) log.hits++;
          if (ok) soundKnocks.push({ hit: true, boat: r.hit.kind, x: e.x, z: e.z, where: e.where, mult: km });   // the knock's sound (v2/audio/tessieMix.js): the hull's material, the creak, the sails
          C.result(ok);
        } else if (e.type === 'launch') {   // phase 5: the Breach launches: the eye eases back and up (the knockdown's)
          pullUntil = clock + 5; if (breachFx) breachFx.launch = e.why; if (log.leap) log.leap.launch = { why: e.why, at: +clock.toFixed(1) };
        } else if (e.type === 'fall' && e.skill) {
          log.falls++; breachFall(e, list);
        } else if (e.type === 'fall') {
          log.falls++;
          const r = H.fall(e, list, clock, { hitM: e.locked ? H.K.lock.footM : H.K.hitM });   // the rising strike's fall: 3.5 m while locked
          log.lastFall = { x: +e.x.toFixed(1), z: +e.z.toFixed(1), hit: r.hit?.id ?? null, d: r.d ?? null, at: +clock.toFixed(1) };
          const ok = r.hit ? knock(r) : false; if (ok) log.hits++;
          spookAt(e.x, e.z, H.K.spookM); log.spooks += r.spooked.length; scoreSplash(e.x, e.z, list);
          C.result(ok);
        } else if (e.type === 'surfaced') { spookAt(e.x, e.z, H.K.spookM); scoreSplash(e.x, e.z, list); }
      }
      for (const e of sim.state.events) if (e.type === 'breach' || e.type === 'break') { spookAt(e.x, e.z, H.K.spookM); scoreSplash(e.x, e.z, list); }
      if (bounty && !C.state.bite && !C.state.lunge) strike = null;
      if (breachFx && C.state.lunge?.kind !== 'skill') breachFx = null;   // the leap over (its landing judged)
      rpgStep(dt);
      skillsStep(dt);
      if (bounty) pounceStep(list, n);
      fxStep(dt);
      // the kayaks and the glass boat are solid to her (the sailboats: the sim's own hold)
      // (round B: not the kayak she is biting: her jaw meets its hull, not the water beside it)
      const biting = C.state.bite?.target?.id ?? C.state.lunge?.target?.id ?? null;
      H.holdOff(sim.state.spine, sim.L, biting ? list.filter((b) => b.id !== biting || b.kind !== 'kayak') : list, (s) => reachAt(s, sim.L));
      holdLeader(list);
      if (!reachDone && clock - entryT > PLAYER.reachDelayS) reachDone = stageReach() || clock - entryT > 10;
      if (nextAt != null && clock >= nextAt) { nextAt = null; stageReach(PLAYER.nextM, PLAYER.nextNearM); }   // the RPG: a fresh boat after a wreck
      // the sound and the beds under the surface
      // her sound (v2/living/tessie-sound.js played): the rush by speed and gait (the top 19 m/s), the world's low-pass by the eye's depth,
      // the water's ambience, the engines, the one-shots from this frame's events
      const eyeUnder = underOn && lastUnder ? lastUnder.depth : null, pp = lastPose?.pos, pt = lastPose?.target;
      if (n) plugin.sound?.played?.({ on: true, speedK: C.state.speed / PLAY.top, speed: C.state.speed, nose: C.state.nose, dash: !!C.state.dash, eyeDepth: eyeUnder, boats: list, her: n, dt,
        cam: pp && pt ? { x: pp[0], z: pp[2], yaw: Math.atan2(pt[0] - pp[0], -(pt[2] - pp[2])) } : { x: n.x, z: n.z, yaw: n.psi }, events: C.events, knocks: soundKnocks, skill: C.skills.state('dash'), phase: C.state.phase, bite: C.state.bite, lunge: C.state.lunge, lockId: lastLock?.id ?? null, casts });
      soundKnocks.length = 0; casts.length = 0;
      plugin.playDip = (eyeUnder != null ? eyeUnder > 0.3 : C.state.nose >= 2) ? 0.55 : 1;
      // a leap lined up (Pounce ready, a boat 10 m to its reach in ±20° ahead): the corners sit on it, amber, with a small arc
      const pc = pounceCue && list.find((b) => b.id === pounceCue.id);
      paint(pc ? { id: pc.id, x: pc.x, z: pc.z, d: Math.max(0, Math.hypot(pc.x - n.x, pc.z - n.z) - (pc.L ?? 8.5) / 2), locked: true, pounce: true } : tg, list, dt);
    },
    camera(dt, c, orbit = null) {
      // the boat's own camera, tracked in place (no per-frame allocation) in both modes: the swap-back judges the veil against where the boat is NOW
      if (c) { const b = boatPose; b.pos[0] = c.pos[0]; b.pos[1] = c.pos[1]; b.pos[2] = c.pos[2]; b.target[0] = c.target[0]; b.target[1] = c.target[1]; b.target[2] = c.target[2]; b.fov = c.fov; lastBoatPose = b; }
      if (W.as !== 'tessie') return glide.active && c ? (lastPose = glide.apply(dt, c)) : c;
      const n = nose(); if (!n) return c;
      // the look: the mouse's drag (the page's orbit) or the tablet's look drag; it follows in behind her while she swims and nobody drags
      const inv = prefs.get('invert') ? -1 : 1;   // phase 2a: Invert up/down (Settings; off)
      const lo = pinned ? [pinned.yaw != null ? Math.atan2(Math.sin(cam.yaw - (n.psi + pinned.yaw)), Math.cos(cam.yaw - (n.psi + pinned.yaw))) : 0, 0] : [(orbit?.[0] ?? 0) + touchLook[0], ((orbit?.[1] ?? 0) + touchLook[1]) * inv]; touchLook[0] = 0; touchLook[1] = 0;   // a pose's yaw: the camera held that far round her
      if (pinned?.look != null) cam.setLook(pinned.look);   // the pose's look, held (no assist)
      const dragging = !!(lo[0] || lo[1]); if (lo[0]) dragYaw -= lo[0];
      if (dragging && !pinned) focus.cancel('look');   // the player's look always wins, at once
      const moving = has('KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight') || Math.hypot(touchIn.x, touchIn.y) > 0.25 || !!(pinned?.swim || pinned?.chase);
      const keysHeld = moving || has('KeyE', 'KeyQ') || touchIn.up || touchIn.down || !!pinned;
      //: one continuous camera: the controller's strike state shapes its goal, the lock pulls its aim (never a mode switch)
      const live = cam.step(dt, { spine: sim.state.spine, L: sim.L, psi: n.psi, nose: C.state.nose, speed: C.state.speed, strike: C.state.strike, lock: lastLock, view, reduced: reduced(), orbit: dragging ? lo : null, follow: moving, pull: clock < pullUntil ? pullShare : 0, focus: focus.view,
        followOn: prefs.get('follow') !== false, limit: !!C.state.limit, resting: !keysHeld, waterAt, floorAt, underOn });
      lastUnder = live.under;
      if (clock < holdCamUntil && lastBoatPose) return c;
      const out = glide.apply(dt, { ...live, pos: [...live.pos], target: [...live.target], near: live.under?.medium === 'water' || live.under?.crossing || live.viewK > 0.01 ? 0.1 : 0.5 });   // first person: the 0.1 m near plane (her crown is about 0.25 m under the eye)   // phase 2a: a near plane inside the lens's band while under or crossing
      lastPose = out;
      return out;
    },
    stats() {
      return { as: W.as, entry: W.entry, pill: W.pill, view, viewK: cam.state.viewK, fleeOn, knocks: knockTotal, under: lastUnder ? { ...lastUnder } : null, look: +cam.look.toFixed(4), eye: lastPose?.pos ? lastPose.pos.map((v) => +v.toFixed(2)) : null, ctl: { ...C.state, lunge: C.state.lunge ? { phase: C.state.lunge.phase, kind: C.state.lunge.kind, t: +C.state.lunge.t.toFixed(2), target: C.state.lunge.target?.id ?? null } : null, bite: C.state.bite ? { kind: C.state.bite.kind, t: +C.state.bite.t.toFixed(2), target: C.state.bite.target?.id ?? null, locked: C.state.bite.locked, hit: C.state.bite.hit } : null, strike: C.state.strike }, lock: lastLock ? { ...lastLock, k: +lastLock.k.toFixed(2) } : null, bite: sim.biteState ? { kind: sim.biteState.kind, phase: sim.biteState.phase, t: +sim.biteState.t.toFixed(2), gape: +(sim.state.gape ?? 0).toFixed(3) } : null,
        focus: focus.stats(), log: { ...log, knocks: log.knocks.slice(-8), swaps: log.swaps.slice(-8) }, tipsWant: tips.waiting, beLine: { waiting: beLine.waiting, shown: beLine.shown }, glide: glide.active, aim: lastAim,
        rpg: levelUp ? { ...levelUp.state, halo: levelUp.halo(), level: rpgLevel, cheat: cheatOn.v, wary: { ...wary() }, waiting: tips.waiting, dash: C.skills.state('dash'), sonar: R.state('sonar'), lure: R.state('lure'), pounce: R.state('pounce'), slowK,
          leapFx: breachFx ? { rank: breachFx.rank, phase: C.state.lunge?.kind === 'skill' ? C.state.lunge.phase : 'done', t: +(clock - breachFx.t0).toFixed(2), target: breachFx.targetId, launch: breachFx.launch, windowM: breachFx.row.windowM } : null,
          slapFx: surgeFx ? { phase: surgeFx.slapAt == null ? 'lift' : 'wave', t: +(clock - surgeFx.t0).toFixed(2), ringM: surgeFx.row.ringM, due: surgeFx.due.length, target: surgeFx.target } : null,
          pounceRank, nimbleRank, nimble: { ...C.nimbleK, tight: !!C.state.tight }, cue: pounceCue?.id ?? null,
          marks: [...marks.keys()], ping: ping ? { rangeM: ping.rangeM, left: +(ping.until - clock).toFixed(2), tail: ping.tail } : null, lureRing: !!lureFx, boil: lureFx ? { x: +lureFx.x.toFixed(1), z: +lureFx.z.toFixed(1), left: +(lureFx.until - clock).toFixed(1) } : null, looking: lureFx ? lureFx.ids.filter(lureLooking) : [], halcyonLure: !!halcyonLure } : null };
    },
  };
  let lastLock = null, lastTg = null, lockWas = null, lockAt = -Infinity;   //: the lock this step, the corners' close-in clock
  const soundKnocks = [];   // this frame's contacts that hit, for her sound
  let nextAt = null;   // the RPG: when to look for the next boat after a wreck (stageReach's near rule)
  let pendingChart = false, holdTip = 0, lastAim = null, pendingEntry = null, pullUntil = -1, lastUnder = null, hud = null, layoutKey = '', outT = 0, world = null, sonarEls = null;
  let pullShare = 1;   // the knockdown ease's pull-back share for the struck boat (tessieFit.js frameK)
  const focus = createWreckFocus();
  // the HUD's places for this window: a desktop's bottom corners and row, a tablet's top corners
  function placeHud() {
    const w = globalThis.innerWidth ?? 1280, h = globalThis.innerHeight ?? 720, tab = !!touch(), k = `${w}x${h}${tab}`;
    if (!hud || k === layoutKey) return;
    layoutKey = k;
    const bar = parseFloat(globalThis.getComputedStyle?.(doc.documentElement)?.getPropertyValue('--lk-bar-b')) || 58;
    hud.place(hudLayout({ w, h, tablet: tab, barB: bar, slots: bounty ? RPG_SLOT_COUNT : HUD.slots }), q('.tp-dial'));   // the RPG: five slots
  }
  // phase 3: the world's marks, projected onto the water each frame (pooled elements; no allocation but the projection's own)
  const pA = [0, 0, 0], pB = [0, 0, 0], RING_FLAT = 0.3, LURE_SEGS = 40;
  // the lure's ring as the true circle on the water, projected point by point (she is near the eye: an ellipse would not hold); only
  // while it shows (LURE.ringS after a cast)
  // (segs, near: the Tail Surge's wider ring passes under the eye: finer, and cut nearer than near m so no chord dives off the frame)
  function circleAt(e, x, z, r, segs = LURE_SEGS, near = 0.5) {
    let d = '', pen = false;
    for (let k = 0; k <= segs; k++) {
      const a = k / segs * 2 * Math.PI, p = project(x + Math.sin(a) * r, 0, z - Math.cos(a) * r, pA);
      if (!p || !(p[2] > near)) { pen = false; continue; }
      d += `${pen ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`; pen = true;
    }
    if (!d) return false;
    e.setAttribute('d', d);
    return true;
  }
  const vis = (i, e, on) => { if (world.on[i] !== (on ? 1 : 0)) { world.on[i] = on ? 1 : 0; e.setAttribute('visibility', on ? 'visible' : 'hidden'); } };
  // a circle of radius r on the water at (x, z) as an ellipse: its centre projected, rx from the focal length, ry squashed by the eye's height
  // over the distance, never flatter than RING_FLAT of rx (a grazing ring would read as a line: cheat on the look, the place is true)
  function ringAt(e, x, z, r) {
    const p = project(x, 0, z, pA); if (!p || !(p[2] > 0.5)) return false;
    const eye = lastPose?.pos, h = eye ? Math.max(0.5, eye[1]) : 3, d = eye ? Math.hypot(x - eye[0], z - eye[2]) : 50;
    const rx = r * focal() / p[2], ry = rx * Math.max(RING_FLAT, Math.min(1, h / Math.hypot(h, d)));
    if (!(rx > 1.2)) return false;
    e.setAttribute('cx', p[0].toFixed(1)); e.setAttribute('cy', p[1].toFixed(1)); e.setAttribute('rx', rx.toFixed(1)); e.setAttribute('ry', ry.toFixed(1));
    return true;
  }
  // the HUD's boxes cut out of the marks' mask, read twice a second while a mark shows (a few rects; the HUD moves only on a resize)
  const HUD_BOXES = '#lk-tplay .tp-keys:not([hidden]) .kl, #lk-tplay .tp-sonar, #lk-tplay .tp-dial, #lk-tplay .tp-skills .tp-slot, #lk-tplay .tp-skills .nm, #lk-tplay .tp-lv:not([hidden]) .bd, #lk-tplay .tp-lv:not([hidden]) .bar, .lk-view, .lk-hint .row.in';
  function cutHud() {
    if (clock - world.cutT < 0.5 && world.cutT >= 0) return;
    world.cutT = clock;
    let h = '';
    for (const e of doc.querySelectorAll(HUD_BOXES)) { const r = e.getBoundingClientRect(); if (r.width > 0 && r.height > 0) h += `<rect x="${(r.left - 4).toFixed(0)}" y="${(r.top - 4).toFixed(0)}" width="${(r.width + 8).toFixed(0)}" height="${(r.height + 8).toFixed(0)}" rx="6" fill="#000"/>`; }
    if (world.cut.innerHTML !== h) world.cut.innerHTML = h;
    world.el.dataset.cuts = String(world.cut.childElementCount);
  }
  // a boat's box on the screen (its hull at the water to its mast's top, projected): { on (inside the frame), x0, y0, x1, y1, cx, cy, behind }
  const HB = [0, 0, 0];
  function hullBox(b, vw, vh) {
    const fx = Math.sin(b.heading ?? 0), fz = -Math.cos(b.heading ?? 0), L2 = (b.L ?? 8.5) / 2, B2 = (b.B ?? 3) / 2, H = MARK_H[b.kind] ?? 4;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = false;
    for (const [a, c, y] of [[L2, 0, 0], [-L2, 0, 0], [0, B2, 0], [0, -B2, 0], [0, 0, H], [L2 * 0.3, 0, H * 0.5]]) {
      const p = project(b.x + fx * a - fz * c, y, b.z + fz * a + fx * c, HB);
      if (!p || !(p[2] > 0.5)) { behind = true; continue; }
      x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]);
    }
    const c = project(b.x, H * 0.4, b.z, HB), cx = c ? c[0] : vw / 2, cy = c ? c[1] : vh / 2;
    if (c && !(c[2] > 0.5)) behind = true;
    const on = !behind && x1 > 8 && x0 < vw - 8 && y1 > 70 && y0 < vh - 8;
    return { on, x0, y0, x1, y1, cx, cy, behind };
  }
  // a marker's pin: its type glyph and range (written only when they change)
  function setPin(k, e, G, range, kind) {
    const key = `${kind}|${range}`; if (sonarEls.key[k] === key) return; sonarEls.key[k] = key;
    const p = e.querySelector('b svg path'); p.setAttribute('d', blipPath(G.shape)); p.setAttribute('transform', `scale(${G.s})`); p.setAttribute('class', G.hollow ? 'o' : '');
    e.querySelector('b span').textContent = range;
  }
  const showSm = (k, on) => { if (sonarEls.on[k] === (on ? 1 : 0)) return; sonarEls.on[k] = on ? 1 : 0; (k < SONAR.max ? sonarEls.sm[k] : sonarEls.se[k - SONAR.max]).hidden = !on; };
  function paintWorld(list) {
    if (!world || !project) return;
    const pu = ping ? (clock - ping.at) / SONAR.pulseS : 2;   // the ping's pulse: 0 … 1 while it runs
    if (ping) cutHud(); else world.cutT = -1;
    let i = 0, ne = 0;
    // skills v2's Sonar: each boat the ring has reached gets cyan corner brackets round it, a cyan glow at its waterline and a pin with
    // its type glyph and range; a boat off screen an arrow at the screen's edge (its glyph and range); rank 2 an eye on a boat that has
    // seen her, rank 3 heading dots; all fade over the marks' last SONAR.fadeS
    const pr = ping ? pulseR(ping.rangeM, pu) : 0, n0 = nose();
    const vw = globalThis.innerWidth ?? 1280, vh = globalThis.innerHeight ?? 720;
    const found = [];
    if (ping && n0) for (const b of list) {
      if (!marks.has(b.id)) continue;
      const dAt = ping.d.get(b.id) ?? 0; if (dAt > pr) continue;   // the ring has not reached it yet
      found.push({ b, dAt, d: Math.hypot(b.x - n0.x, b.z - n0.z) });
    }
    found.sort((p, q) => p.d - q.d);
    const pins = [], edges = [];
    for (const f of found) {
      const b = f.b, since = clock - ping.at - SONAR.pulseS * pulseU(ping.rangeM, f.dAt);   // s since the ring reached it
      const op = Math.max(0, Math.min(1, (ping.until - clock) / SONAR.fadeS, since / 0.15));
      const range = `${Math.round(f.d)} m`, G = blipGlyph(b.kind), box = hullBox(b, vw, vh);
      if (box.on && i < SONAR.max) {
        const close = 1 + 0.6 * Math.max(0, 1 - since / SONAR.flashS), pad = 6 * close, e = sonarEls.sm[i];
        const w = Math.max(18, box.x1 - box.x0) + 2 * pad, h = Math.max(14, box.y1 - box.y0) + 2 * pad, x = box.x0 - pad, y = box.y0 - pad;
        e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; e.style.width = `${w.toFixed(0)}px`; e.style.height = `${h.toFixed(0)}px`; e.style.setProperty('--o', op.toFixed(2));
        // its pin above the brackets, lifted clear of a nearer boat's pin (the nearer one keeps its place)
        const pw = 30 + 7 * range.length, cx = x + w / 2; let lift = 0;
        // a small craft beside a nearer found boat (the glass boat's paddlers): its brackets only, no pin of its own
        const quiet = (b.kind === 'kayak' || b.kind === 'sup') && pins.some((q) => Math.abs(q.cx - cx) < q.w / 2 + 30 && Math.abs(q.top - y) < 90);
        if (!quiet) {
          for (let k = 0; k < 6; k++) { const top = y - 6 - 20 - lift; if (!pins.some((q) => Math.abs(q.cx - cx) < (q.w + pw) / 2 + 4 && Math.abs(q.top - top) < 22)) break; lift += 22; }
          pins.push({ cx, w: pw, top: y - 26 - lift });
        }
        e.toggleAttribute('data-quiet', quiet);
        const dx = Math.min(0, vw - 8 - (cx + pw / 2)) + Math.max(0, 8 - (cx - pw / 2));   // the pin kept inside the frame
        e.style.setProperty('--lift', `${lift}px`); e.style.setProperty('--dx', `${dx.toFixed(0)}px`);
        setPin(i, e, G, range, b.kind);
        e.toggleAttribute('data-seen', !!ping.seen && seenRecently(b.id));
        const glow = ringAt(world.mk[i], b.x, b.z, markRing(b.L) * 1.25);
        if (glow) world.mk[i].style.opacity = op.toFixed(2);
        let tail = false;
        if (glow && ping.tail) {   // rank 3+: heading dots ahead of its bow
          const fx = Math.sin(b.heading ?? 0), fz = -Math.cos(b.heading ?? 0), r0 = (b.L ?? 8.5) / 2 + 2, a = project(b.x + fx * r0, 0, b.z + fz * r0, pA), c = a && project(b.x + fx * r0 * (1 + SONAR.tailK), 0, b.z + fz * r0 * (1 + SONAR.tailK), pB);
          if (a && c && a[2] > 0.5 && c[2] > 0.5) { const t = world.tl[i]; t.setAttribute('x1', a[0].toFixed(1)); t.setAttribute('y1', a[1].toFixed(1)); t.setAttribute('x2', c[0].toFixed(1)); t.setAttribute('y2', c[1].toFixed(1)); t.style.opacity = op.toFixed(2); tail = true; }
        }
        showSm(i, true); vis(i, world.mk[i], !!glow); vis(SONAR.max + i, world.tl[i], tail);
        i++;
      } else if (!box.on && edges.length < SONAR.edgeMax) {   // off screen: an arrow at the edge, toward it (the nearest few)
        const m = 44, top = 96, bot = 180;
        let dx = box.cx - vw / 2, dy = box.cy - vh / 2; if (box.behind) { dx = -dx; dy = -dy; }
        if (Math.abs(dx) < 1e-3 && Math.abs(dy) < 1e-3) dy = 1;
        const kx = dx > 0 ? (vw - m - vw / 2) / dx : dx < 0 ? (m - vw / 2) / dx : Infinity, ky = dy > 0 ? (vh - bot - vh / 2) / dy : dy < 0 ? (top - vh / 2) / dy : Infinity, k = Math.min(kx, ky);
        edges.push({ b, G, range, op, x: vw / 2 + dx * k, y: vh / 2 + dy * k, ang: Math.atan2(dx, -dy), side: kx <= ky ? (dx > 0 ? 'r' : 'l') : dy > 0 ? 'b' : 't' });
      }
    }
    // the edge arrows spread along their edge (never on top of each other), then drawn
    for (const sd of ['l', 'r', 't', 'b']) {
      const g = edges.filter((e) => e.side === sd), ax = sd === 'l' || sd === 'r' ? 'y' : 'x', gap = ax === 'y' ? 46 : 96;
      g.sort((p, q) => p[ax] - q[ax]);
      for (let k = 1; k < g.length; k++) if (g[k][ax] - g[k - 1][ax] < gap) g[k][ax] = g[k - 1][ax] + gap;
    }
    for (const ed of edges) {
      const e = sonarEls.se[ne];
      e.style.transform = `translate(${ed.x.toFixed(1)}px,${ed.y.toFixed(1)}px)`; e.style.setProperty('--o', ed.op.toFixed(2));
      e.querySelector('.ar').style.transform = `rotate(${(ed.ang / DEG).toFixed(0)}deg)`;
      e.dataset.side = ed.side;
      setPin(SONAR.max + ne, e, ed.G, ed.range, ed.b.kind);
      showSm(SONAR.max + ne, true); ne++;
    }
    for (let j = i; j < SONAR.max; j++) { vis(j, world.mk[j], false); vis(SONAR.max + j, world.tl[j], false); showSm(j, false); }
    for (let j = ne; j < SONAR.max; j++) showSm(SONAR.max + j, false);
    world.el.dataset.marks = String(i); world.el.dataset.edge = String(ne);
    // the ping: one bright cyan ring sweeping out over the water to the range in SONAR.pulseS, a soft band behind it, fading at the end
    const pon = !!ping && pu < 1 && pr > 2 && circleAt(world.sa, ping.x, ping.z, pr, 120, 2);
    if (pon) { const op = Math.min(1, 1.6 * (1 - pu)).toFixed(2); world.sa.setAttribute('stroke-opacity', op); circleAt(world.sp, ping.x, ping.z, Math.max(1, pr - 4), 120, 2); world.sp.setAttribute('stroke-opacity', op); }
    vis(SONAR.max * 2 + LURE_LINES, world.sp, pon); vis(SONAR.max * 2 + LURE_LINES + 1, world.sa, pon);
    world.el.dataset.pulse = pon ? String(Math.round(pr)) : '';
    // the Tail Surge's swell runs on the water itself (her map); its radius on the wave's clock for the tests
    const F = surgeFx, v = F?.slapAt != null ? clock - F.slapAt : -1;
    world.el.dataset.surge = v >= 0 && v <= SURGE.waveS + SURGE.fadeS ? String(Math.round(F.row.ringM * Math.min(1, v / SURGE.waveS))) : '';
  }
  function paint(tg, list = [], dt = 0) {
    if (!el) return;
    const st = C.state;
    //: the sonar (her heading up, the corners' boat at full ink, the locked one ringed amber, a tick on those that have
    // seen her), the DASH slot's ring, the legend's levels; the dash's line once ever, after a boat sits in her corners out of reach for 2 s
    placeHud();
    const th = self.threat(), n0 = nose();
    hudStates.dash = C.skills.state('dash');
    if (R) { hudStates.sonar = R.state('sonar'); hudStates.lure = R.state('lure'); hudStates.pounce = R.state('pounce'); hudStates.nimble = nimbleState; nimbleState.on = !!st.tight && nimbleRank > 0; }
    // the ping's rim (10 Hz: the dial's own rate): a tick at each marked boat's bearing
    if (ping && n0 && (rimT < 0 || clock - rimT >= 0.1)) { rimT = clock; rimMarks(n0, list, (id) => marks.has(id), rimOut); pingArg.rangeM = ping.rangeM; pingArg.at = ping.at; pingArg.until = ping.until; }
    hud?.paint({ t: clock, states: hudStates, her: n0, boats: list, targetId: tg?.id ?? null, lockId: lastLock?.id ?? null, seen: (b, d) => !!th && b.kind !== 'kayak' && d <= th.seeM, hidden: st.hidden, ping: ping ? pingArg : null, curious: lureLooking });
    paintWorld(list);
    outT = tg && !tg.locked ? outT + dt : 0;
    if (outT > PLAYER.dashLineS && holdTip <= 0) tip('tip.tessie.dash', touch() ? PLAY_LINES.dashTouch : PLAY_LINES.dash);
    // the dial (HIDDEN deeper than 8 m: the boats cannot see her; owner, 2026-11-20: "hide herself"): her nose's depth on the 0–20 m arc, her word, the speed chevrons (the breath ring went with the stamina run); a ▲ or ▼ while she climbs or
    // sinks faster than 0.2 m/s (the player sees a look is steering her)
    const dial = q('.tp-dial'), floorM = n0 ? depthAt(n0.x, n0.z) : null;
    paintDive(dial, diveReading({ nose: st.nose, floor: floorM, hidden: st.hidden, word: st.word, psi: n0?.psi ?? 0, climb: st.climb, arrowV: PLAYER.arrowV }), { on: PLAYER.chevV.map((v) => st.speed > v), dash: !!st.dash });
    q('.tp-up')?.toggleAttribute('data-dim', st.nose < 1.0);
    q('.tp-dn')?.toggleAttribute('data-dim', st.lim <= 0 || st.nose >= st.lim - 0.3);
    // the speed chevrons in the dial's foot: one lit swimming, two past 6.5 m/s (under the water), three past 15 m/s, amber on the dash
    q('.tp-lunge')?.toggleAttribute('data-rest', st.rest > 0 || !!st.lunge || (!!st.bite && st.phase !== 'recover'));
    // the outline aid: while the water hides her (a dive), a faint cream line of her own body, 25 % (no other mark)
    const gh = q('.tp-ghost');
    if (project && st.nose > 2.5 && !(underOn && (lastUnder?.medium === 'water' || lastUnder?.crossing))) {   // phase 2a: gone while the eye is under (she is in plain view)
      const sp = sim.state.spine, N = sp.length / 8; let d = '', wsum = 0, nw = 0;
      for (let i = 0; i < N; i += 3) { const p = project(sp[i * 8], sp[i * 8 + 1], sp[i * 8 + 2]); if (!p) continue; d += `${d ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`; if (i > 6 && i < N - 12) { wsum += 1.4 * focal() / p[2]; nw++; } }
      gh.toggleAttribute('hidden', !d); if (d) { const w = Math.max(4, Math.min(60, wsum / Math.max(1, nw))), o = gh.querySelector('.o'), i = gh.querySelector('.i'); o.setAttribute('d', d); i.setAttribute('d', d); o.setAttribute('stroke-width', w.toFixed(1)); i.setAttribute('stroke-width', Math.max(1, w - 3).toFixed(1)); }   // her outline only: a 1.5 px cream edge
    } else gh.toggleAttribute('hidden', true);
    // the corners: four quiet cream corners round the boat ahead, amber inside the lunge's reach, its distance
    const aim = q('.tp-aim');
    lastAim = tg ? { id: tg.id, d: +tg.d.toFixed(1), reach: !!tg.locked, locked: !!tg.locked, ...(tg.pounce ? { pounce: true } : {}) } : null;
    if (!tg || !project) { aim.hidden = true; return; }
    const p = project(tg.x, underOn && lastUnder?.medium === 'water' ? -0.5 : 1.4, tg.z);   // phase 2a: under the water the corners sit on her hull's underbody
    if (!p || !(p[2] > 0)) { aim.hidden = true; return; }
    // the lock: the corners turn amber and close in once (1.15 → 1.0 over 0.25 s)
    const close = tg.locked ? 1 + 0.15 * (1 - Math.min(1, Math.max(0, (clock - lockAt) / 0.25))) : 1;
    const size = Math.max(44, Math.min(280, 11 * focal() / p[2])) * close;
    aim.hidden = false; aim.toggleAttribute('data-reach', !!tg.locked); aim.toggleAttribute('data-pounce', !!tg.pounce);
    aim.style.left = `${(p[0] - size / 2).toFixed(1)}px`; aim.style.top = `${(p[1] - size * 0.55).toFixed(1)}px`; aim.style.width = `${size.toFixed(0)}px`; aim.style.height = `${(size * 0.8).toFixed(0)}px`;
    aim.querySelector('b').textContent = `${Math.round(tg.d)} m`;
  }
  return self;
}
