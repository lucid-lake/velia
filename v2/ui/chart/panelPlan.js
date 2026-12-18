// The panel's float plan (owner, 2026-11-18: "the left side is blank … we need a good, scalable design for the left side card"; the
// pick of renders/panel-scalable option A). On the desktop and tablet panel (mapScreen.js, data-map-card=panel) the voyage line
// becomes a short ledger of rows, one thing a player may change per row, each with its own small mark instead of a label:
//    (◯)  |  (◯)   |  (◯)      the activities: a chart legend, one row of equal columns, one per activity this device offers, built
//    SAIL | TESSIE | GLIDER    from engine/activities.js in its fixed order: an engraved vignette in an oval cartouche (ui/activityArt.js)
//   · JUST SAIL · CRUISE · REGATTA   over the name in small caps, its italic line the column's title (a hover) and part of its name for a
//                   screen reader. The chosen column: its cartouche filled amber, its name at full ink (no plate). Under the legend, across
//                   the card, the chosen one's strip: Sail's sub-modes (three small-caps words, the chosen with an amber pip; the shared
//                   shell's mode picks, moved here and relabelled inside the panel only), another activity's one-line caption or the
//                   glider's crafts in the same slot. From FOLD_AT activities the legend folds into two columns of cartouche and name,
//                   the chosen one's italic in a caption under them; where only Sail is offered (a phone) the boat's name, a plain label.
//   ⌖ Off Fannette ›        the start: the Start plate (a pick selects its pin on the map, like a click on it)
//   ◷ 4 Jul · 15:00 · Fair · 16 kn S ›   the conditions (owner, 2026-11-20: one row for the clock, the weather and the wind; a narrow
//                            panel drops the wind's speed, then its word): the conditions plate (Time of day · Weather · Wind)
// The start and conditions rows open a plate of the chart's sand paper beside the panel (the plates' words and markup are
// panelPlates.js): Start an engraved list of the starts, the conditions the in-game sheet's three strips (condChart.js: the sun arc
// with its four marks, the weather symbols, the rose and the wind's feathers). One plate at a time; it closes on Esc, a press outside,
// a second press on its row, or a pick that completes it (start; the conditions stay for more than one pick). Later rows join by data,
// never by a new screen: a row of the legend for each activity, the lake word growing to "Lake Tahoe · Emerald Bay"
// when a second region opens.
// The panel's art also lives here: the N3 card's gold compass rose (top right) and its lighthouse coast (bottom left, sized to the
// free gap between the page links and the foot, gone when the gap is short), both behind the glass and clear of the text.
//   const plan = mountPanelPlan({ root, services, chart });  plan.paint(), plan.escTaken(), plan.contains(el), plan.dispose()
// offers: (id) → bool, whether the legend shows that activity's row (ui/sail.js reads engine/activities.js listed).
// deepAt(x, z) → m of water: with Tessie picked the Start plate offers only the pins in DEEP_M or more.
// The glider picked: the strip holds its crafts (CRAFTS: HANG GLIDER · SAILPLANE · PARAGLIDER, the sub-modes' widget: small caps on one
// hairline, the chosen one's amber pip); a press picks at once, saved as the settings' glider (the next Launch flies it; in play it
// launches when the card closes: living/gliderPlayer.js). Under them the courses, listed on the card as an event list (panelPlates.js
// coursesHtml): a head with the flight switch (FLIGHT_MODES: ARCADE | SIM, saved as Setup's proMode, which the boat's PRO recess shares;
// flown from the next launch or retry), then a tile per course (its name, its kind and the shore it is flown over, the medal and the
// best in the flight lit), Free flight last. A course's tile is its place too: the pick selects its start's pin on the map, and the Start
// row shows only under Free flight, the one flight that starts where the player picks. The go button names the pick (Fly The Narrows).
// Another activity than Sail picked (one way to play, no sub-modes): its row's caption holds the strip, the go button reads its row's
// word (Dive in, Launch: front.js goWord; Sail is the mode under it); back on Sail the pill returns with the mode lit before; the pick
// is the service 'vesselPick' ({ get(), set(id), mode() }; Sail's id there is 'halcyon', the boat): the play's swap reads it when the card
// closes and sets it when T swaps.
// services: 'conditions' (v2/ui/sail.js: { hour(), date(), wind(), level(), setLevel(n), levels, weather: { current(), pick(id), rows },
// time: { rows, current(), pick(id) } }), 'birthplace'. Without 'conditions' the two rows stay hidden.
import { shipClock } from '../../../src/ui/shipClock.js';
import { plateHtml, KIND_OF, COURSE_KINDS, SHORES, coursesHtml, startsHtml } from './panelPlates.js';
import { drawSky, drawRose, sunDrag, MARK_HOURS } from './condChart.js';
import { MARKS as ACT } from '../activityMarks.js';
import { vignette, craftArt, CRAFT_ICONS, MODE_ICONS, optionIcon } from '../activityArt.js';
import { activityRows, activityRow, homeActivity } from '../../engine/activities.js';
import { PANEL_ON } from './panelCss.js';
import { homeId, isRace, swapRow } from '../../engine/modes.js';
import { pageSettings } from '../settingsStore.js';
import { CRAFTS, flightOf } from '../crafts.js';
import { COURSES, courseOf, medalOf } from '../../sim/flightCourses.js';
import { bestKey, resultWords } from '../gliderGame.js';

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const compass8 = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
const ART = '/brand/card/card-art-navy-1.webp';
const ART_MIN_GAP = 64;   // px: under this the lighthouse coast stays away (a short window)
// each sub-mode's one plain line (the pill cell's title, shown on a long press, and its aria-description; Just sail needs none)
export const SUB_LINES = Object.freeze({ cruise: 'Autopilot and music. Just watch.', regatta: 'Race other boats.', school: 'Learn to sail, step by step.' });
export const PILL_WORDS = Object.freeze({ sail: 'Just sail' });   // the pill's words in the panel (the shell keeps Sail)
// the legend folds into two columns from this many activities on: one planned reflow, before the row outgrows the card (four columns
// would cut Helicopter's name on the 300 px panel; two columns of 8 are about 200 px)
export const FOLD_AT = 4;
// the legend's heights (px): a column of the one row (cartouche over name), a folded row
const COL_H = 74, ROW_H2 = 42, CAP_AIR = 8;   // CAP_AIR: px between a caption's last line and the next rule
const STRIP_H = 50;   // the option row's height: a small icon over its word (the same on touch: 44 px or more)
// the pick's id for a row: Sail's is the boat's, 'halcyon' (the 'vesselPick' service and its readers carry it); an id back to its row
export const pickId = (r) => (r.home ? 'halcyon' : r.id);
export const pickRow = (id) => (id === 'halcyon' ? homeActivity() : activityRow(id));
// the glider's crafts' strip (ui/crafts.js CRAFTS): the option row's radio buttons, each its small icon over its name (activityArt.js
// CRAFT_ICONS), the chosen one lit and the tab stop
export const craftsHtml = (on) => CRAFTS.map(([id, word]) => `<button type="button" class="lk-craft" role="radio" data-craft="${id}"`
  + ` aria-checked="${id === on}" tabindex="${id === on ? 0 : -1}">${optionIcon(CRAFT_ICONS[id] ?? craftArt(id))}<span>${esc(word)}</span></button>`).join('');
export const gliderStripHtml = (craft) => `<div class="crs" role="radiogroup" data-own-keys="arrows" aria-label="Craft">${craftsHtml(craft)}</div>`;
export const DEEP_M = 10;            // m: the pins Tessie may start from (her behaviours' depth)

const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const MARKS = {
  vessel: ACT.vessel,   // the boat's label where Sail alone is offered: Sail's mark (../activityMarks.js)
  time: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  sky: ic('<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>'),
};

const P = `${PANEL_ON} #lk-load:not([data-pg])`;
const T = `${PANEL_ON}[data-hand=touch] #lk-load:not([data-pg])`;   // the same, on a finger
const F = `${P} .lk-card .lk-links .lk-foot`;   // the foot: specific enough to beat the front door's own rules (v2/index.html)
// the panel's rules (with panelPlates.js PLATES_CSS): written into v2/index.html's first paint by tools/loading_shell.py, never injected
export const PLAN_CSS = `#lk-load .lk-ledger{display:none}
${P} .lk-row.lk-sum{display:none!important}
${P} .lk-ledger{order:3;display:flex;flex-direction:column;margin:20px 0 0}
${P} .lk-sheet .lk-row.plan{margin-top:20px!important}
${P} .lk-ledger .lr{all:unset;box-sizing:border-box;display:grid;grid-template-columns:22px 1fr auto;align-items:center;column-gap:12px;min-height:40px;padding:0;cursor:pointer;
  border-top:1px solid rgb(var(--ink3) / .14);border-radius:6px;color:var(--navy);font:400 max(1em,15px)/1.2 var(--lk-ui);letter-spacing:.01em}
${P} .lk-ledger .lr:first-child{border-top-color:transparent}
${P} .lk-ledger .lr[hidden]{display:none}
${P}:not([data-state=out]) .lk-ledger .lr{pointer-events:auto}   /* gone out, the card takes no tap */
${P} .lk-ledger .lr svg{width:20px;height:20px;margin-left:-2px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;opacity:.78}
${P} .lk-ledger .lr .v{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-variant-numeric:tabular-nums}
${P} .lk-ledger .lr .ch{font-size:20px;line-height:1;opacity:.8;padding-bottom:2px}
${P} .lk-ledger .lr.lbl{cursor:default}
${P} .lk-ledger .lr.lbl:hover{background:none}
${P} .lk-ledger .lr.vs{cursor:default}
${P} .lk-ledger .lr.vs:hover{background:none}
${P} .lk-ledger .lr:hover,${P} .lk-ledger .lr[aria-expanded=true]{background:rgb(var(--ink3) / .1)}
${P} .lk-ledger .lr:focus-visible{outline:2px solid var(--navy);outline-offset:-2px}
${P} .lk-card::before,${P} .lk-card::after{content:'';display:block;position:absolute;z-index:0;pointer-events:none;border:0;opacity:0;background:url(${ART}) no-repeat 0 0 / 100% auto;aspect-ratio:880 / 1180;transition:opacity .8s var(--lk-ease)}
${P}[data-art] .lk-card::before{opacity:.22}
${P}[data-art] .lk-card::after{opacity:.66}
${P} .lk-card::before{inset:auto;left:calc(var(--lk-panel) * -.557);top:calc(var(--lk-panel) * -.37);transform:translateY(-56px);width:calc(var(--lk-panel) * 1.86);-webkit-mask-image:radial-gradient(circle at 81% 20.5%,#000 0 10.5%,rgba(0,0,0,.55) 15%,rgba(0,0,0,.18) 22%,transparent 30%);mask-image:radial-gradient(circle at 81% 20.5%,#000 0 10.5%,rgba(0,0,0,.55) 15%,rgba(0,0,0,.18) 22%,transparent 30%)}
${P} .lk-card::after{inset:auto;left:-3%;bottom:var(--lk-art-b,44px);width:var(--lk-art-w,124%);-webkit-mask-image:radial-gradient(ellipse 46% 26% at 16% 86%,#000 0 50%,transparent 100%);mask-image:radial-gradient(ellipse 46% 26% at 16% 86%,#000 0 50%,transparent 100%)}
${P}[data-art-low] .lk-card::after{display:none}
${P} .lk-card > .lk-sheet,${P} .lk-card > .lk-links{z-index:1}
#lk-load .lk-hero{display:none}
@font-face{font-family:'Velia Script';font-style:normal;font-weight:400;font-display:swap;src:url(/fonts/pinyon-script-400.woff2) format('woff2')}
${P} .lk-hero{display:block;order:2;margin:8px 0 0;color:var(--navy)}
/* the header, one type set (owner, 2026-11-24): three faces across the block, the brand's two and the UI's.
   VELIA and the slogan's second line in Jost (the wordmark's face: tracked capitals, so the two caps lines bracket the script), the first
   line in the copperplate script (Pinyon Script, the slogan's pick A, 2026-11-19), the rows under it in Atkinson. "Free · no sign-up" left
   the card. One rhythm: 8 px VELIA to the script, 6 to the wave, 8 to the caps, 20 to the rows (the ledger's own margin) */
${P} .lk-hero .hs1{display:block;font:400 calc(var(--lk-panel) * .102)/1.05 'Velia Script','Snell Roundhand',Georgia,serif;font-style:italic;font-synthesis:none;letter-spacing:.01em;white-space:nowrap}
${P} .lk-hero .hs2{display:block;font:var(--lk-brand) calc(var(--lk-panel) * .039)/1 var(--lk-font);letter-spacing:.3em;text-transform:uppercase;white-space:nowrap;opacity:.9}
${P} .lk-hero .hw{display:block;width:calc(var(--lk-panel) * .45);height:9px;margin:6px 0 8px 2px;fill:none;stroke:var(--brass);stroke-width:1;stroke-linecap:round;opacity:.9;overflow:visible}
${P} .lk-by{display:none!important}
/* the foot (owner, 2026-11-19: "four different design languages, quite messy"): four actions in one quiet system, the extras row's tracked
   type, hairline dividers, no pill, caret or chevron; Support Velia keeps one accent, a small brass dot; the source link carries the GitHub mark
   (14 px, the text's ink), the one icon, so a player knows the link. Order: Support, GitHub, v0.8, About */
${F}{display:flex;align-items:center;justify-content:space-between;gap:0;margin:4px 0 0!important;padding:4px 0 0}   /* spread across the content width like the extras row; --xg (fitArt) is the gap, so each divider sits at its middle */
${F} > *{flex:none;display:flex;align-items:center;justify-content:center;position:relative;min-width:0;margin:0;padding:0;background:none}
${F} .lk-supl,${F} .lk-sup .lk-cup,${F} .lk-news .t i{display:none!important}
${F} .lk-sup,${F} .lk-gh,${F} .lk-ver,${F} .lk-news{all:unset;box-sizing:border-box;display:inline-flex;align-items:center;justify-content:center;gap:.5em;min-height:40px;padding:0!important;cursor:pointer;white-space:nowrap;font:400 14px/1 var(--lk-ui,var(--lk-font));letter-spacing:.04em;color:var(--navy);opacity:.86;border-radius:4px}
${F} .lk-news .t{font:inherit;letter-spacing:inherit}
${F} .lk-supc{order:1}
${F} .lk-gh{order:2;gap:.45em}
${F} .lk-gh .lk-ghm{width:14px;height:14px}
${F} .lk-ver{order:3}
${F} .lk-news{order:4}
${F} .lk-ver{font-size:0}
${F} .lk-gh::before,${F} .lk-ver::before,${F} .lk-news::before{content:''!important;position:absolute;left:calc(var(--xg,18px) / -2);top:28%;bottom:28%;width:1px;height:auto;margin:0!important;background:rgb(var(--ink3) / .34)}
${F} .lk-gh,${F} .lk-ver,${F} .lk-news{position:relative}
${F} .lk-ver::after{content:attr(data-short)!important;font:400 14px/1 var(--lk-ui,var(--lk-font));letter-spacing:.04em;font-variant-numeric:tabular-nums}
${F} .lk-sup::before{content:'';flex:none;width:6px;height:6px;border-radius:50%;background:var(--brass)}
${F} .lk-sup:hover,${F} .lk-gh:hover,${F} .lk-ver:hover,${F} .lk-news:hover,${F} .lk-sup:focus-visible,${F} .lk-gh:focus-visible,${F} .lk-ver:focus-visible,${F} .lk-news:focus-visible{opacity:1;background:none;color:var(--navy);text-decoration:underline;text-underline-offset:.3em;text-decoration-thickness:1px}
${F} .lk-sup:focus-visible,${F} .lk-gh:focus-visible,${F} .lk-ver:focus-visible,${F} .lk-news:focus-visible{outline:2px solid var(--navy);outline-offset:1px}
html[data-hand=touch] ${F} .lk-sup,html[data-hand=touch] ${F} .lk-gh,html[data-hand=touch] ${F} .lk-ver,html[data-hand=touch] ${F} .lk-news{min-height:44px}
${P} .lk-links{grid-template-columns:repeat(4,max-content)!important;justify-content:space-between!important;column-gap:10px!important;padding:16px 1.5em 1em!important;grid-template-rows:auto auto 1fr!important}
${P} .lk-card .lk-links .lk-link[data-go=chart]{display:none!important}
${P} .lk-card .lk-links .lk-link.lk-pb{display:inline-flex!important}
${P} .lk-card .lk-links .lk-link[data-go=settings]{order:1}
${P} .lk-card .lk-links .lk-link[data-go=settings]::before{content:none!important}
${P} .lk-card .lk-links .lk-link[data-go=keys]{order:2}
${P} .lk-card .lk-links .lk-link.lk-pb{order:3}
${P} .lk-card .lk-links .lk-link[data-go=logbook]{order:4}
${P} .lk-card .lk-links .lk-link[data-go=logbook]::before,${P} .lk-card .lk-links .lk-link[data-go=keys]::before,${P} .lk-card .lk-links .lk-link.lk-pb::before{content:''!important}
${P} .lk-card .lk-links .lk-link:not(.lk-go){font-size:15px!important;letter-spacing:.05em!important;padding-left:0!important;padding-right:0!important;white-space:nowrap;min-height:40px!important;height:40px!important}
${P} .lk-card .lk-links .lk-link:not(.lk-go)::before{left:calc(var(--xg,18px) / -2)!important}
${T} .lk-card .lk-links .lk-link:not(.lk-go){min-height:44px!important;height:44px!important;font-size:12px!important;letter-spacing:0!important}
/* the finger's longer words (Controls) on the 300 px panel: 12 px untracked leaves 12 px or more between words, the divider 6 px or more from each */
${T} .lk-links{column-gap:12px!important}
${P} .lk-card .lk-links .lk-foot{order:9;contain:inline-size}
${P} .lk-card .lk-links .lk-link.lk-go{contain:inline-size}   /* the spanning go button and foot add no width to the four columns */
${P} .lk-card .lk-links .lk-link:not(.lk-go){justify-self:start}
${PANEL_ON}[data-lk-theme=night] #lk-load:not([data-pg])[data-state=menu] .lk-card{filter:brightness(.86)!important}
${P} .lk-card .lk-links .lk-link.lk-go{display:inline-flex!important;grid-column:1 / -1;order:-1;height:48px;min-height:48px;margin:0 0 20px!important;padding:0 1em!important;border:0!important;border-radius:999px!important;background:var(--navy)!important;color:var(--paper)!important;opacity:1!important;
  font:500 max(1.05em,16px)/1 var(--lk-ui)!important;letter-spacing:.2em!important;text-transform:uppercase;text-shadow:none}
${P} .lk-card .lk-links .lk-link.lk-go::before{content:none!important}
${P} .lk-card .lk-links .lk-link.lk-go{outline:none!important}
${P} .lk-card .lk-links .lk-link.lk-go:hover{background:var(--navy2)!important}
${P}[data-kbd] .lk-card .lk-links .lk-link.lk-go:focus-visible{background:var(--navy2)!important;outline:2px solid var(--navy)!important;outline-offset:3px!important}
${P} .lk-card .lk-links .lk-link.lk-go + .lk-link{padding-left:.4em!important}
${P} .lk-card .lk-links .lk-link.lk-go + .lk-link::before{content:none!important}
${P} .lk-sheet .lk-row.plan .v.picks{padding:3px;box-sizing:border-box;height:auto}
/* the activity legend: one set of edges. Every row of the card shares the content box's left and right edges: the legend, its strip,
   the start and the conditions. The chart's language: small caps names, italic lines, hairlines under the terms only (never through a
   cartouche), no box and no fill; one amber mark for the chosen (its cartouche; the sub-mode's pip); a 2 px navy focus ring (never amber). */
${P} .lk-ledger{display:contents}
${P} .lk-ledger .lr[data-lr=vessel],${P} .lk-ledger .lr[data-lr=vessel1]{order:4}
${P} .lk-sheet .lk-row.plan{order:5;display:block!important;margin:0 0 8px!important;padding:0!important;position:relative;
  min-height:var(--lk-strip);width:100%}
${P} .lk-sheet .lk-row.plan > .k,${P} .lk-sheet .lk-row.plan > .ch{display:none!important}
/* the glider's courses (shown with the glider picked) under its strip, above the start; without an order they led the card, over the title */
${P} .lk-ledger .lr[data-lr=course],
${P} .lk-ledger .lr[data-lr=place]{order:6}
/* the courses: an event list in the legend's language. The head: Courses in small caps, the flight switch at its right (two cells on a
   navy hairline, the lit one amber: the medals and bests below are that flight's). Each tile: its ring (amber when chosen), its name in
   small caps over its kind and shore in italic, its best and medal at the right; hairlines between the tiles, the chosen one on a soft
   amber wash. Free flight last, its ring dashed; its start row sits under it, indented to the names. */
${P} .lk-ledger .lr.cl{display:block;min-height:0;margin:2px 0 4px;padding:0;border-top:0;cursor:default}
${P} .lk-ledger .lr.cl:hover{background:none}
${P} .lk-ledger .lr.cl[hidden]{display:none}
${P} .lk-ledger .cl .ct{display:flex;align-items:center;justify-content:space-between;height:36px}
${P} .lk-ledger .cl .cap{font:500 14px/1 var(--lk-font);font-variant:small-caps;letter-spacing:.09em;color:rgb(28 35 64 / .8)}
${P} .lk-ledger .cl .fms{display:flex;height:28px;box-sizing:border-box;border:1px solid rgb(28 35 64 / .55);border-radius:999px;overflow:hidden}
${P} .lk-ledger .cl .lk-fm{all:unset;box-sizing:border-box;display:flex;align-items:center;padding:0 14px;cursor:pointer;white-space:nowrap;
  color:rgb(28 35 64 / .82);font:500 14px/1 var(--lk-font);font-variant:small-caps;letter-spacing:.08em}
${P} .lk-ledger .cl .lk-fm + .lk-fm{border-left:1px solid rgb(28 35 64 / .55)}
${P} .lk-ledger .cl .lk-fm:hover{color:rgb(28 35 64)}
${P} .lk-ledger .cl .lk-fm[aria-checked=true]{background:rgb(var(--lk-amber));color:rgb(28 35 64)}
${P} .lk-ledger .cl .lk-fm:focus-visible{outline:2px solid var(--navy);outline-offset:-4px;border-radius:999px}
${T} .lk-ledger .cl .ct{height:48px}
${T} .lk-ledger .cl .fms{height:46px}   /* its cells 44 px inside the hairline */
${P} .lk-ledger .cl .css{display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}   /* fitLists */
${P} .lk-ledger .cl .cs{all:unset;box-sizing:border-box;position:relative;display:grid;grid-template-columns:22px minmax(0,1fr) auto;
  align-items:center;column-gap:10px;
  flex:none;height:42px;padding:0 6px 0 0;cursor:pointer;border-radius:6px;color:rgb(28 35 64 / .82)}
${P} .lk-ledger .cl .cs + .cs::before{content:'';position:absolute;left:32px;right:0;top:0;height:1px;background:rgb(28 35 64 / .16)}
${P} .lk-ledger .cl .cs:hover{color:rgb(28 35 64);background:rgb(var(--ink3) / .1)}
${P} .lk-ledger .cl .cs[aria-checked=true]{color:rgb(28 35 64);background:rgb(var(--lk-amber) / .24)}
${P} .lk-ledger .cl .cs[aria-checked=true]::before,${P} .lk-ledger .cl .cs[aria-checked=true] + .cs::before{content:none}
${P} .lk-ledger .cl .cs:focus-visible{outline:2px solid var(--navy);outline-offset:-2px}
${T} .lk-ledger .cl .cs{height:46px}
${P} .lk-ledger .cl .md{justify-self:center;width:12px;height:12px;box-sizing:border-box;border-radius:50%;border:1.5px solid rgb(28 35 64 / .55)}
${P} .lk-ledger .cl .md[data-free]{border-style:dashed}
${P} .lk-ledger .cl .cs[aria-checked=true] .md{border:1.5px solid rgb(28 35 64);background:rgb(var(--lk-amber));box-shadow:0 0 0 1px rgb(28 35 64 / .25)}
${P} .lk-ledger .cl .nm{display:flex;flex-direction:column;gap:4px;min-width:0}
${P} .lk-ledger .cl .nm b{font:500 15px/1 var(--lk-font);font-variant:small-caps;letter-spacing:.09em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${P} .lk-ledger .cl .nm i{font:italic 400 13px/1.1 var(--lk-font);letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.86}
${P} .lk-ledger .cl .cs[data-off] .nm{opacity:.62}
${P} .lk-ledger .cl .rs{display:flex;align-items:center;gap:7px;font:400 14px/1 var(--lk-ui);font-variant-numeric:tabular-nums;letter-spacing:.01em}
${P} .lk-ledger .cl .mw{flex:none;width:11px;height:11px;box-sizing:border-box;border-radius:50%;border:1.5px solid rgb(28 35 64 / .7)}
${P} .lk-ledger .cl .mw[data-medal=gold]{background:#E2B24A}
${P} .lk-ledger .cl .mw[data-medal=silver]{background:#C3C7CC}
${P} .lk-ledger .cl .mw[data-medal=bronze]{background:#B87A4B}
/* the starts: tiles in the courses' language (hairlines between, a soft amber wash on the chosen), each the start's pin as the chart
   draws it (its head amber when chosen) beside its name over its shore; under the glider's Free flight indented to the courses' names; a
   long list scrolls inside the card (fitLists) */
${P} .lk-ledger .lr.sl{display:block;min-height:0;margin:0 0 4px;padding:0;border-top:1px solid rgb(var(--ink3) / .14);cursor:default}
${P} .lk-ledger .lr.sl:hover{background:none}
${P} .lk-ledger .lr.sl[hidden]{display:none}
${P} .lk-ledger .lr.sl[data-sub]{margin-left:32px;border-top-color:transparent}
${P} .lk-ledger .sl .sts{display:flex;flex-direction:column;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
${P} .lk-ledger .sl .st,${P} .lk-ledger .sl .sfx{all:unset;box-sizing:border-box;position:relative;display:grid;grid-template-columns:22px minmax(0,1fr);
  align-items:center;column-gap:10px;flex:none;height:42px;padding:0 6px 0 0;border-radius:6px;color:rgb(28 35 64 / .82)}
${P} .lk-ledger .sl .st{cursor:pointer}
${P} .lk-ledger .sl .st + .st::before{content:'';position:absolute;left:32px;right:0;top:0;height:1px;background:rgb(28 35 64 / .16)}
${P} .lk-ledger .sl .st:hover{color:rgb(28 35 64);background:rgb(var(--ink3) / .1)}
${P} .lk-ledger .sl .st[aria-checked=true]{color:rgb(28 35 64);background:rgb(var(--lk-amber) / .24)}
${P} .lk-ledger .sl .st[aria-checked=true]::before,${P} .lk-ledger .sl .st[aria-checked=true] + .st::before{content:none}
${P} .lk-ledger .sl .st[aria-checked=true] .pn path:first-child{fill:#F7C060}
${P} .lk-ledger .sl .st:focus-visible{outline:2px solid var(--navy);outline-offset:-2px}
${T} .lk-ledger .sl .st{height:46px}
${P} .lk-ledger .sl .pn{width:auto;height:20px;justify-self:center}
${P} .lk-ledger .sl .nm{display:flex;flex-direction:column;gap:4px;min-width:0}
${P} .lk-ledger .sl .nm b{font:500 15px/1 var(--lk-font);font-variant:small-caps;letter-spacing:.09em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${P} .lk-ledger .sl .nm i{font:italic 400 13px/1.1 var(--lk-font);letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;opacity:.86}
${P} .lk-ledger .sl .tg{display:inline-block;width:auto;vertical-align:-1px;margin-left:.15em}
${P} .lk-ledger .lr[data-lr=cond]{order:7}
/* one row: equal columns, a hairline between them (never through a cartouche), each its cartouche over its name */
${P} .lk-ledger .lr.vs{display:grid;grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);align-items:stretch;gap:0;
  margin-top:8px;padding:0 0 6px;min-height:0;border-top:0;cursor:default}
${P} .lk-ledger .lr.vs:hover{background:none}
${P} .lk-ledger .lr.vs .vb{all:unset;box-sizing:border-box;position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;
  gap:7px;height:${COL_H}px;min-width:0;cursor:pointer;color:rgb(28 35 64 / .82);text-align:center;border-radius:6px}
${P} .lk-ledger .lr.vs .vb:hover{background:rgb(var(--ink3) / .1)}
${P} .lk-ledger .lr.vs .vb[hidden]{display:none}   /* an activity this device does not offer */
${P} .lk-ledger .lr.vs .vb + .vb::before{content:'';position:absolute;left:0;top:14px;bottom:14px;width:1px;background:rgb(28 35 64 / .16)}
${P} .lk-ledger .lr.vs .vb .nm{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:0;max-width:100%}
${P} .lk-plan[data-legend="1"] .lk-ledger .lr.vs .vb .nm i{display:none}
${P} .lk-ledger .lr.vs .vb .nm b{font:500 15px/1 var(--lk-font);font-variant:small-caps;letter-spacing:.09em;white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis}
${P} .lk-ledger .lr.vs .vb .nm i{font:italic 400 15px/1.1 var(--lk-font);letter-spacing:.01em;white-space:nowrap;
  overflow:hidden;text-overflow:ellipsis;opacity:.86}
${P} .lk-ledger .lr.vs .vb:hover,${P} .lk-ledger .lr.vs .vb[aria-checked=true]{color:rgb(28 35 64)}
${P} .lk-ledger .lr.vs .vb[aria-checked=true] .nm i{opacity:1}
${P} .lk-ledger .lr.vs .vb:focus-visible,${P} .lk-ledger .lr:focus-visible,${P} .lk-card .lk-pick:focus-visible{outline:2px solid var(--navy)!important;outline-offset:2px!important}
/* the vignette (ui/activityArt.js): the cartouche's double hairline, the scene clipped inside; the bold cut on a 1x screen, the fine one denser */
${P} .lk-ledger .lr.vs .vb svg.vg{display:block;width:56px;height:37px;margin:0;overflow:visible;opacity:1;fill:none;stroke:none}
${P} .lk-ledger .vg *{vector-effect:non-scaling-stroke;stroke-linecap:round;stroke-linejoin:round}
${P} .lk-ledger .vg .f{display:none}
@media (min-resolution:1.5dppx){${P} .lk-ledger .vg .f{display:inline}${P} .lk-ledger .vg .b{display:none}}
${P} .lk-ledger .vg .cart{fill:none;stroke:rgb(28 35 64 / .7);stroke-width:.9}
${P} .lk-ledger .vg .cart2{fill:none;stroke:rgb(28 35 64 / .24);stroke-width:.7}
${P} .lk-ledger .vg .s{fill:var(--paper,#E4DAC6);stroke:#1c2340;stroke-width:1.15}
${P} .lk-ledger .vg .k{fill:none;stroke:#1c2340;stroke-width:.8;opacity:.6}
${P} .lk-ledger .vg .w{fill:none;stroke:#1c2340;stroke-width:.9;opacity:.7}
${P} .lk-ledger .vg .w2{fill:none;stroke:#1c2340;stroke-width:1;opacity:.75}
${P} .lk-ledger .vg .n{fill:none;stroke:#1c2340;stroke-width:1.3}
${P} .lk-ledger .vg .g{fill:none;stroke:var(--brass,#9a7636);stroke-width:1.5}
${P} .lk-ledger .vg .e,${P} .lk-ledger .vg .nf{fill:#1c2340}
${P} .lk-ledger .vg .b .s{stroke-width:1.7}
${P} .lk-ledger .vg .b .w,${P} .lk-ledger .vg .b .w2{stroke-width:1.2}
${P} .lk-ledger .vg .nf{stroke:#1c2340;stroke-width:1}
${P} .lk-ledger .vg .m{fill:none;stroke:#1c2340;stroke-width:1.6;overflow:visible}
${P} .lk-ledger .vg .ini{fill:#1c2340;font:500 15px var(--lk-font);font-variant:small-caps;letter-spacing:0}
/* the chosen: the cartouche filled amber with its ring at full ink; the scene's paper turns amber with it and its gold turns navy, so
   no line drowns in the fill */
${P} .lk-ledger :is(.vb,.lk-craft)[aria-checked=true] .vg .cart{fill:rgb(var(--lk-amber));stroke:#1c2340;stroke-width:1.2}
${P} .lk-ledger :is(.vb,.lk-craft)[aria-checked=true] .vg .cart2{stroke:rgb(28 35 64 / .45)}
${P} .lk-ledger :is(.vb,.lk-craft,.lk-pick)[aria-checked=true] .vg .s{fill:rgb(var(--lk-amber))}
${P} .lk-ledger :is(.vb,.lk-craft,.lk-pick)[aria-checked=true] .vg .g{stroke:#1c2340;stroke-width:1.2}
${T} .lk-ledger .lr.vs .vb{min-height:44px}
/* the strip's slot: the sub-modes' 36 px (44 on touch), or the tallest caption an offered row may show plus its air (--lk-cap-h, measured
   by paint), so a wrapped caption never meets the next rule and place, time and the go button stay put whichever row is picked; the
   glider's crafts fit the same slot */
${P} .lk-plan{--lk-strip0:${STRIP_H}px;--lk-strip:max(var(--lk-strip0),var(--lk-cap-h,0px))}
/* one row: Sail's sub-modes under it end on the start row's own hairline (no second rule over it) */
${P} .lk-sheet .lk-plan[data-legend="1"] .lk-row.plan .v.picks{border-bottom:0!important}
/* two columns (FOLD_AT or more): cartouche beside name in ruled rows, the chosen one's line in the caption under them */
${P} .lk-plan[data-legend="2"] .lk-ledger .lr.vs{grid-auto-flow:row;grid-template-columns:repeat(2,minmax(0,max-content));justify-content:space-between;
  column-gap:10px;row-gap:0;margin-top:6px;padding-bottom:4px}   /* each column as wide as its longest name: Helicopter or Seaplane whole */
${P} .lk-plan[data-legend="2"] .lk-ledger .lr.vs .vb{display:grid;grid-template-columns:42px minmax(0,1fr);column-gap:8px;align-items:center;
  text-align:left;height:${ROW_H2}px}
${P} .lk-plan[data-legend="2"] .lk-ledger .lr.vs .vb .nm{align-items:flex-start}
${T} .lk-plan[data-legend="2"] .lk-ledger .lr.vs .vb{height:44px}
${P} .lk-plan[data-legend="2"] .lk-ledger .lr.vs .vb::before{left:50px;right:0;top:0;bottom:auto;width:auto;height:1px}
${P} .lk-plan[data-legend="2"] .lk-ledger .lr.vs .vb:nth-of-type(2)::before{content:none}
${P} .lk-plan[data-legend="2"] .lk-ledger .lr.vs .vb svg.vg{width:42px;height:28px}
${P} .lk-plan[data-legend="2"] .lk-ledger .lr.vs .vb .nm b{letter-spacing:.05em}
${P} .lk-plan[data-legend="2"] .lk-ledger .lr.vs .vb .nm i{display:none}
${P} .lk-ledger .lr.vs .lgcap{display:none}
${P} .lk-plan[data-legend="2"] .lk-ledger .lr.vs .lgcap{display:block;grid-column:1 / -1;margin:6px 0 2px;
  font:italic 400 15px/1.2 var(--lk-font);color:var(--navy);opacity:.9;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${P} .lk-ledger .lr.vs .lgcap b{font:500 15px/1 var(--lk-font);font-style:normal;font-variant:small-caps;letter-spacing:.09em}
/* the option row: the chosen activity's options (Sail's modes, the glider's crafts) as one segmented control under the legend, so they
   read as choices of that activity, not more activities: a rounded box on a navy hairline, three equal cells parted by hairlines, each a
   small borderless icon over its word, the chosen cell amber; a caret on its top edge under the chosen activity's column ties it to it */
${P} .lk-sheet .lk-row.plan .v.picks,${P} .lk-sheet .lk-row.plan > .tcap.craft > .crs{display:flex!important;align-items:stretch!important;gap:0;
  box-sizing:border-box;width:100%!important;max-width:100%;height:${STRIP_H}px!important;margin:0!important;padding:0!important;
  border:1px solid rgb(28 35 64 / .5)!important;border-radius:12px!important;background:none!important;overflow:hidden}
${P} .lk-sheet .lk-row.plan .lk-pick,${P} .lk-sheet .lk-row.plan > .tcap .lk-craft{all:unset;flex:1 1 0;min-width:0;box-sizing:border-box;
  display:flex!important;flex-direction:column;align-items:center;justify-content:center;gap:4px;height:auto!important;min-height:0!important;
  margin:0!important;padding:0 2px!important;border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important;
  cursor:pointer;white-space:nowrap;color:rgb(28 35 64 / .8)!important;
  font:500 13px/1 var(--lk-font)!important;font-variant:small-caps!important;letter-spacing:.06em!important;text-transform:none!important}
${P} .lk-sheet .lk-row.plan .lk-pick + .lk-pick,${P} .lk-sheet .lk-row.plan > .tcap .lk-craft + .lk-craft{border-left:1px solid rgb(28 35 64 / .25)!important}
${P} .lk-sheet .lk-row.plan :is(.lk-pick,.lk-craft) > span{max-width:100%;overflow:hidden;text-overflow:ellipsis}
${P} .lk-sheet .lk-row.plan :is(.lk-pick,.lk-craft) svg.op{display:block;flex:none;width:30px;height:20px;overflow:visible;fill:none;stroke:none}
${P} .lk-sheet .lk-row.plan :is(.lk-pick,.lk-craft):hover:not([disabled]){color:rgb(28 35 64)!important;background:rgb(var(--ink3) / .1)!important}
${P} .lk-sheet .lk-row.plan :is(.lk-pick,.lk-craft)[aria-checked=true]{color:rgb(28 35 64)!important;background:rgb(var(--lk-amber))!important}
${P} .lk-sheet .lk-row.plan .lk-pick[aria-checked=true]::before{content:none!important}
${P} .lk-sheet .lk-row.plan :is(.lk-pick,.lk-craft):focus-visible{outline:2px solid var(--navy)!important;outline-offset:-3px!important}
${P} .lk-sheet .lk-plan[data-opts]:not([data-legend="2"]) .lk-row.plan::after{content:'';position:absolute;z-index:1;top:-6px;
  left:calc(var(--lk-notch,16.7%) - 6px);border:6px solid transparent;border-top:0;border-bottom-color:rgb(28 35 64 / .5);pointer-events:none}
${P} .lk-sheet .lk-row.plan .lk-sep{display:none!important}
/* another activity than Sail: the pill's row keeps its height and holds its caption, so place, time and the button do not move */
${P}[data-vessel-own] .lk-sheet .lk-row.plan{display:block!important}
${P}[data-vessel-own] .lk-sheet .lk-row.plan > :not(.tcap){visibility:hidden}
/* the caption: the same 15 px italic in a quieter voice than the row's own line (.7 ink, 5 px of air above it), so the row's name and
   line read first and the caption as the note under them */
${P} .lk-sheet .lk-row.plan > .tcap{display:none;position:absolute;left:0;right:0;top:0;margin:0;padding:5px 0 0;box-sizing:border-box;
  font:italic 400 15px/18px var(--lk-font);letter-spacing:.01em;color:var(--navy);opacity:.7;text-wrap:balance}
${P}[data-vessel-own] .lk-sheet .lk-row.plan > .tcap{display:block}
/* the glider's crafts: the option row (above); the slot is measured (fitCaption), so nothing moves */
${P} .lk-sheet .lk-row.plan > .tcap.craft{left:0;right:0;padding:0;pointer-events:auto;flex-wrap:wrap;justify-content:space-between;align-items:stretch;
  column-gap:8px;row-gap:0;font:500 14px/1 var(--lk-font);opacity:1}
${P}[data-vessel-own] .lk-sheet .lk-row.plan > .tcap.craft{display:flex}
/* the header (2026-12-02): one lockup, VELIA over LAKE TAHOE SIM, both in Jost's
   tracked capitals on one left edge; the script hero and its wave leave the card (they stay on the loading screen, the share card and
   the site). The caps line is tracked so its ink ends near VELIA's last letter: one block, not two lines. */
${P} .lk-hero{display:block!important;margin:8px 0 0!important}
${P} .lk-hero .hs1,${P} .lk-hero .hw{display:none!important}
${P} .lk-hero .hs2{display:block;margin:0;font-size:calc(var(--lk-panel) * .039);letter-spacing:.3em;opacity:.92}
#lk-load .lk-cond{position:absolute;z-index:5;left:calc(var(--lk-panel-px,330px) + 10px);top:var(--lk-cond-y,200px);width:300px;box-sizing:border-box;padding:12px 14px 14px;
  display:flex;flex-direction:column;gap:10px;background:rgb(228 218 198 / .97);border:1px solid rgb(28 35 64 / .55);border-radius:14px;
  box-shadow:0 6px 24px rgb(60 48 28 / .5);color:#1c2340;pointer-events:auto;animation:lk-condin .24s cubic-bezier(.2,0,0,1) both}
#lk-load .lk-cond[hidden]{display:none}
#lk-load[data-pg] .lk-livechart .lkc-fact{visibility:hidden}   /* a page open (Setup, Keys, Photobook, About): the map is its backdrop; its fact line sat over the wide pages' edge and the scale (2026-12-02) */
@keyframes lk-condin{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
#lk-load[data-help] .pg[data-page=keys] .tabs{gap:.1em}#lk-load[data-help] .pg[data-page=keys] .tabs .tab{padding:0 .5em;letter-spacing:.02em}   /* the Keys page's tabs where Tessie and the glider are playable: they keep clear of the page's title */
${T} .lk-ledger .lr{min-height:44px}
${P} .lk-card{container:lk-panel / inline-size}
@container lk-panel (max-width:320px){${P} .lk-card .lk-links .lk-link:not(.lk-go){font-size:14px!important;letter-spacing:.02em!important}}   /* the narrowest panel (300 px): the four extras keep one row with air round the ticks */
@media (prefers-reduced-motion:reduce){#lk-load .lk-cond{animation:none}}`;

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// the legend's rows: a radio button per activity in the table's order (one tab stop, the arrows move, Space or Enter picks), then the
// folded legend's caption (hidden in one column; its words are each button's own label)
export function legendHtml(rows = activityRows(), chosen = 'halcyon') {
  const vb = (r) => { const id = pickId(r), on = id === chosen, label = r.sub ? `${r.label}, ${r.sub}` : r.label;
    return `<button type="button" class="vb" role="radio" data-vb="${id}" aria-label="${esc(label)}"${r.sub ? ` title="${esc(r.sub)}"` : ''} aria-checked="${on}" tabindex="${on ? 0 : -1}">${vignette(r)}<span class="nm"><b>${esc(r.label)}</b>${r.sub ? `<i>${esc(r.sub)}</i>` : ''}</span></button>`; };
  return rows.map(vb).join('') + '<p class="lgcap" aria-hidden="true"></p>';
}

// the ledger's markup, one source for the page's first paint (tools/loading_shell.py) and the mount: the activity legend (Sail lit, its
// tab stop), the phone's plain boat label (hidden), the glider's courses (filled and shown with the glider picked), the start and the
// conditions.
// place and cond: the rows' first words (paint() sets the live ones)
export function ledgerHtml({ cond = '' } = {}) {
  const POP = ' aria-haspopup="true" aria-expanded="false" aria-controls="lk-cond"';
  const row = (id, label, v = '') => `<button class="lr" type="button" data-lr="${id}" aria-label="${label}"${POP}${v ? '' : ' hidden'}>${MARKS[id === 'cond' ? 'time' : id]}<span class="v">${esc(v)}</span><i class="ch" aria-hidden="true">›</i></button>`;
  // the activities: the legend; a phone: Halcyon, a plain label
  const vessel = `<div class="lr vs" data-lr="vessel" role="radiogroup" data-own-keys="arrows Home End" aria-label="Activity">${legendHtml()}</div><div class="lr lbl" data-lr="vessel1" role="note" aria-label="Boat" hidden>${MARKS.vessel}<span class="v"></span><i aria-hidden="true"></i></div>`;
  const courses = '<div class="lr cl" data-lr="course" role="group" aria-label="Courses" hidden></div>';
  const starts = '<div class="lr sl" data-lr="place" role="group" aria-label="Where she starts" hidden></div>';   // filled by paint
  return `<div class="lk-ledger" role="group" aria-label="Voyage">${vessel}${courses}${starts}`
    + `${row('cond', 'Conditions', cond)}</div>`;
}

export function mountPanelPlan({ root, services, chart = null, offers = () => false, onLens = null, deepAt = null, settings = null,
  doc = root?.getRootNode?.() ?? globalThis.document } = {}) {
  const store = () => settings ?? pageSettings();
  if (!root) return null;
  const card = root.querySelector('.lk-card'), plan = root.querySelector('.lk-plan'), sum = root.querySelector('.lk-sum');
  if (!card || !plan) return null;
  const cond = () => services?.get?.('conditions') ?? null;
  const bp = () => services?.get?.('birthplace') ?? null;
  const win = doc.defaultView ?? globalThis;

  // the ledger, before the mode row (the voyage line stays in the DOM for v1's page code and the phone, hidden on the panel)
  // the page's first paint carries the ledger already (tools/loading_shell.py writes ledgerHtml into v2/index.html): it is taken as it is
  const IDS = ['cond'];
  const pill = plan.querySelector('.lk-row.plan');
  let led = plan.querySelector(':scope > .lk-ledger');
  const own = !led;   // drawn here (a page without the first paint's ledger): dispose() takes it away again
  if (own) {
    const box = doc.createElement('div'); box.innerHTML = ledgerHtml(); led = box.firstElementChild;
    plan.insertBefore(led, pill);
  }
  const R = (id) => led.querySelector(`[data-lr=${id}]`);
  // the legend follows the activity table: a row the first paint did not know (a new or a test's row) redraws it, unedited
  { const seg = R('vessel'), rows = activityRows().filter((r) => r.home || offers?.(r.id)), want = rows.map(pickId).join();
    if (seg && [...seg.querySelectorAll('[data-vb]')].filter((b) => !b.hidden).map((b) => b.dataset.vb).join() !== want) seg.innerHTML = legendHtml(rows); }
  // the DOM in the drawn order (2026-12-02), so Tab and the arrows walk what the eye reads: the activity row, the sub-mode pill (Just sail
  // first), the start, the conditions; the links row Setup · Keys · Photobook · Logbook. dispose() puts the shared shell's order back.
  const order0 = [];
  const moveTo = (el, parent, before = null) => { if (!el || !parent) return; order0.push([el, el.parentNode, el.nextSibling]); parent.insertBefore(el, before); };
  if (pill) moveTo(pill, led, R('place'));
  { const picks = pill?.querySelector('.v.picks'), sail = picks?.querySelector('.lk-pick[data-mode=sail]'); if (sail) moveTo(sail, picks, picks.firstChild); }
  // the pill's words inside the panel only (the shared shell and v1 keep Cruise · Sail · Regatta): Sail reads Just sail; Cruise and
  // Regatta carry their plain line as title (a long press shows it) and aria-description; Tessie's caption holds the row while she is picked
  const words0 = [];
  for (const b of pill?.querySelectorAll('.lk-pick[data-mode]') ?? []) {
    words0.push([b, b.textContent, b.getAttribute('title'), b.getAttribute('aria-description')]);
    const word = PILL_WORDS[b.dataset.mode] ?? b.textContent.trim(), art = MODE_ICONS[b.dataset.mode];
    if (art) b.innerHTML = `${optionIcon(art)}<span>${esc(word)}</span>`; else b.textContent = word;
    const line = SUB_LINES[b.dataset.mode]; if (line) { b.title = line; b.setAttribute('aria-description', line); }
  }
  const tcap = pill ? doc.createElement('div') : null;
  if (tcap) { tcap.className = 'tcap'; pill.appendChild(tcap); }
  // the row's words: the glider's crafts (a radio group, the chosen one lit, its row's caption their description), else the activity's caption
  function paintCaption() {
    if (!tcap) return;
    const crafts = boat === 'glider';
    tcap.classList.toggle('craft', crafts);
    const cap = boat === 'halcyon' ? '' : pickRow(boat)?.caption ?? '';
    if (!crafts) { for (const a of ['role', 'aria-label', 'aria-description']) tcap.removeAttribute(a); tcap.textContent = cap; return; }
    tcap.setAttribute('role', 'group'); tcap.setAttribute('aria-label', 'Glider'); tcap.setAttribute('aria-description', cap);
    tcap.innerHTML = gliderStripHtml(craftOn());
  }
  const craftOn = () => store()?.get?.('glider') ?? CRAFTS[0][0];   // the settings refuse an unknown craft (src/ui/settings.js GLIDERS)
  const flightOn = () => flightOf(!!store()?.get?.('proMode'));   // Arcade or Sim: the one setting the boat's PRO recess shares
  // the Glider row's cartouche shows the craft picked (ui/activityArt.js craftArt), so the pick reads from the legend too
  function paintCraftArt() {
    const b = led.querySelector('[data-vb=glider]'), row = activityRow('glider'), svg = b?.querySelector('svg.vg');
    if (!svg || !row) return;
    const id = craftOn();
    if (svg.dataset.craft === id) return;
    const box = doc.createElement('div'); box.innerHTML = vignette({ ...row, art: craftArt(id) });
    const next = box.firstElementChild; next.dataset.craft = id; svg.replaceWith(next);
  }
  tcap?.addEventListener('click', (e) => {
    const b = e.target.closest?.('button[data-craft]'); if (!b) return;
    e.stopPropagation();
    store()?.set?.('glider', b.dataset.craft);
    paintCaption(); paintCraftArt(); paint(); goPaint();
    tcap.querySelector(`[data-craft=${b.dataset.craft}]`)?.focus({ preventScroll: true });
  });
  // a radio group's arrows (the crafts, the flights, the courses): the next one is picked, as a radio group does
  const arrows = (e) => {
    const b = e.target.closest?.('button[data-craft],button[data-fm],button[data-cs],button[data-st]');
    if (!b || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
    const all = [...b.closest('[role=radiogroup]').querySelectorAll('button')];
    const o = all[(all.indexOf(b) + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? all.length - 1 : 1)) % all.length];
    e.preventDefault(); e.stopPropagation(); o.click();
  };
  tcap?.addEventListener('keydown', arrows);
  { const links = root.querySelector('.lk-card .lk-links'), at = links?.querySelector(':scope > .lk-foot') ?? null;   // after the go button and the (hidden) Chart, before the foot
    for (const sel of ['[data-go=settings]', '[data-go=keys]', '.lk-pb', '[data-go=logbook]']) { const el = links?.querySelector(`:scope > ${sel}`); if (el && el !== at) moveTo(el, links, at); } }   // each in front of the same anchor: Setup, Keys, Photobook, Logbook

  // the side plate: one element, rebuilt for the row that opens it (start · conditions)
  const pl = doc.createElement('div'); pl.className = 'lk-cond cc'; pl.id = 'lk-cond'; pl.hidden = true; pl.setAttribute('role', 'group'); pl.setAttribute('aria-label', 'Conditions');
  root.appendChild(pl);
  let opener = null, boat = 'halcyon', modeBefore = null, offDrag = null;   // modeBefore: the mode lit when another activity was picked (back on the Halcyon)
  const deepOk = (r) => !deepAt || !(Number.isFinite(r.x)) || deepAt(r.x, r.z) >= DEEP_M;
  const LABEL = { cond: 'Conditions' };
  // the glider's courses as the card lists them: each course (its kind and shore, its medal and best in the craft it is flown in and
  // the flight lit), then Free flight. A craft a course does not allow: its tile names the crafts it does (a pick flies the first)
  const courseOn = () => courseOf(store()?.get?.('gliderCourse') ?? '')?.id ?? '';
  const shoreOf = (birth) => SHORES[(bp()?.list?.() ?? []).find((r) => r.id === birth)?.region] ?? '';
  function courseRows() {
    const craft = craftOn(), flight = flightOn(), bests = store()?.get?.('gliderBests') ?? {};
    return [...COURSES.map((c) => {
      const ok = c.crafts.includes(craft), flown = ok ? craft : c.crafts[0];
      const line = ok ? [COURSE_KINDS[c.type], shoreOf(c.birth)].filter(Boolean).join(' · ')
        : CRAFTS.filter(([id]) => c.crafts.includes(id)).map(([, w]) => w).join(', ');
      const best = bests[bestKey(c.id, flown, flight)] ?? null;
      return { id: c.id, name: c.name, line, off: !ok, medal: medalOf(c, flown, best) ?? '', best: best == null ? '' : resultWords(c, best) };
    }), { id: 'free', name: 'Free flight', line: COURSE_KINDS.free, medal: null, best: '' }];
  }
  // the course list, drawn again only when its words change (the craft, the flight, the pick, a best)
  let listKey = '';
  function paintCourses(show) {
    const el = R('course'); if (!el) return;
    el.hidden = !show;
    if (!show) return;
    const html = coursesHtml({ flight: flightOn(), chosen: courseOn() || 'free', rows: courseRows() });
    if (html === listKey) return;
    const f = el.contains(doc.activeElement) ? doc.activeElement : null;
    const fk = f?.dataset.cs != null ? `[data-cs="${f.dataset.cs}"]` : f?.dataset.fm ? `[data-fm=${f.dataset.fm}]` : null;
    listKey = html; el.innerHTML = html;
    if (fk) el.querySelector(fk)?.focus({ preventScroll: true });
  }
  // a course's tile is its place: its start's pin selected on the map (the chart's lens follows the start; a start on another level is
  // only saved and the page reloads into it on Launch), never a move for a free flight (its Start row picks)
  function courseStart() {
    const c = courseOf(courseOn()), s = bp(); if (!c || !s || (s.chosen === c.birth && (s.current ?? c.birth) === c.birth)) return;
    if (s.list?.().some((r) => r.id === c.birth && !r.locked)) s.pick(c.birth);
  }
  function pickCourse(id) {
    store()?.set?.('gliderCourse', id === 'free' ? '' : id);   // flown on Launch, or when the card closes in flight
    courseStart(); paint(); goPaint();
  }
  function buildPlate(k) {
    const c = cond(); if (!c) return false;
    const d = { times: (c.time?.rows ?? []).filter((r) => r.id !== 'fireworks'), weather: c.weather?.rows ?? [], levels: c.levels ?? [] };
    offDrag?.(); offDrag = null;
    pl.innerHTML = plateHtml(k, d); pl.dataset.kind = k; pl.setAttribute('aria-label', LABEL[k]);
    const sky = pl.querySelector('.sky');
    const ids = () => d.times.map((r) => r.id).filter((id) => MARK_HOURS[id] != null);
    if (sky) offDrag = sunDrag(sky, { ids, state: skyState, pick: (id) => pickCond('time', id) });
    return true;
  }
  const skyState = () => { const c = cond(); return { hour: c?.hour?.(), chosen: c?.time?.current?.() ?? null }; };
  let drawn = '';
  function paintPlate() {
    if (pl.hidden) return;
    const c = cond(), s = bp();
    const now = { time: c?.time?.current?.() ?? null, weather: c?.weather?.current?.() ?? null, wind: String(c?.level?.() ?? ''), boat,
      start: s ? (s.current ?? (s.chosen)) : null };
    for (const b of pl.querySelectorAll('[data-pc]')) { const [k, id] = b.dataset.pc.split(':'); b.setAttribute('aria-checked', String(now[k] === id)); }
    const sky = pl.querySelector('.sky'), rose = pl.querySelector('.rose'), w = c?.wind?.(), st = skyState();
    const key = [pl.dataset.kind, Math.round((st.hour ?? 0) * 60), st.chosen, Math.round(w?.fromDeg ?? 0), Math.round(w?.kn ?? 0), sky?.clientWidth].join('|');
    if (key === drawn) return;
    drawn = key;
    if (sky) drawSky(sky, st);
    if (rose) drawRose(rose, { fromDeg: w?.fromDeg, kn: w?.kn });
  }
  function pickCond(k, id) {
    const c = cond(); if (!c) return;
    if (k === 'time') c.time?.pick?.(id);
    else if (k === 'weather') c.weather?.pick?.(id);
    else if (k === 'wind') c.setLevel?.(+id);
    setTimeout(() => { drawn = ''; paintPlate(); paint(); }, 30);
  }
  function placePlate() {
    const cr = card.getBoundingClientRect(), rr = (opener ?? R('cond')).getBoundingClientRect(), hr = root.getBoundingClientRect();
    root.style.setProperty('--lk-panel-px', `${Math.round(cr.right - hr.left)}px`);
    const h = pl.offsetHeight || 140, top = Math.max(8, Math.min(rr.top - hr.top - 6, hr.height - h - 8));
    root.style.setProperty('--lk-cond-y', `${Math.round(top)}px`);
  }
  function openPlate(btn) {
    const k = KIND_OF[btn.dataset.lr];
    if (!pl.hidden && opener === btn) { closePlate(true); return; }
    if (!buildPlate(k)) return;
    opener = btn; pl.hidden = false; drawn = '';
    for (const id of IDS) R(id).setAttribute('aria-expanded', String(R(id) === btn));
    placePlate(); paintPlate();
    const sel = k === 'cond' ? '[data-pc^="time:"]' : '[data-pc]';
    const first = pl.querySelector(`${sel}[aria-checked=true]`) ?? pl.querySelector(`${sel}:not([disabled])`);
    if (btn.matches(':focus-visible')) first?.focus({ preventScroll: true });
  }
  function closePlate(focusBack = false) {
    if (pl.hidden) return false;
    pl.hidden = true;
    for (const id of IDS) R(id).setAttribute('aria-expanded', 'false');
    if (focusBack) opener?.focus({ preventScroll: true });
    opener = null; return true;
  }
  // a start's tile: the pin is selected like a click on it (at the entrance that picks it and lights it; in play it opens its card),
  // never a start
  function pickStart(id) {
    const s = bp(); if (!s) return;
    if (!chart?.focus?.(id)) s.pick(id);
  }
  pl.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-pc]'); if (!b || b.disabled) return;
    const [k, id] = b.dataset.pc.split(':');
    pickCond(k, id);
  });
  // arrows move inside a plate's group, as a radio group does (each conditions strip)
  pl.addEventListener('keydown', (e) => {
    const g = e.target.closest?.('[role=radiogroup]'); if (!g || !/^Arrow/.test(e.key)) return;
    const all = [...g.querySelectorAll('button:not([disabled])')], i = all.indexOf(e.target.closest('button'));
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    all[(i + d + all.length) % all.length]?.focus({ preventScroll: true }); e.preventDefault(); e.stopPropagation();
  });

  // the activity picked: another than Sail reads its row's go word, no mode pill, its row's caption; Tessie her deep pins only; the pick
  // is the service 'vesselPick'
  function setBoat(id, { quiet = false } = {}) {
    if (id !== 'halcyon' && !offers?.(id)) id = 'halcyon';
    boat = id;
    const own = boat !== 'halcyon', was = root.hasAttribute('data-vessel-own');
    root.toggleAttribute('data-vessel-own', own);
    paintCaption();
    if (!quiet && !own && was && modeBefore && root.dataset.state === 'home') { root.querySelector(`.lk-pick[data-mode=${modeBefore}]:not([aria-checked=true])`)?.click?.(); modeBefore = null; }   // the remembered mode lit again
    if (!quiet && own && root.dataset.state === 'home') {
      // its go word starts Sail under it (Sail selected under the hidden pill, the mode lit before kept for the way back)
      if (!was) modeBefore = root.querySelector('.lk-pick[aria-checked=true]')?.dataset.mode ?? null;
      root.querySelector('.lk-pick[data-mode=sail]:not([aria-checked=true])')?.click?.();
      // Tessie: a shallow pin moves to her water
      const s = bp(), cur = s?.list?.().find((r) => r.id === (s.current ?? s.chosen));
      if (boat === 'tessie' && s && cur && !deepOk(cur)) { const deep = s.list().find((r) => !r.locked && deepOk(r)); if (deep) pickStart(deep.id); }
      if (boat === 'glider') courseStart();   // the course lit (The Narrows on a first visit): its start's pin
    }
    paint();
    goPaint();
    onLens?.(boat, { quiet });   // the chart's lens follows the activity (mapScreen.js: the glide to its frame)
  }
  const goPaint = () => services?.get?.('menu')?.paint?.();   // the go button's word follows the pick (Dive in, Fly The Narrows)
  // the glider's go word: the course lit (Fly The Narrows), else the row's own (Launch); changed: in flight, the card's pick differs from
  // the one it opened with (the go button then names the new flight instead of Resume)
  const flightPick = () => `${courseOn()}|${craftOn()}|${flightOn()}`;
  let openedWith = null;
  const goWord = () => { if (boat !== 'glider') return null; const c = courseOf(courseOn()); return c ? `Fly ${c.name}` : null; };
  services?.provide?.('vesselPick', { get: () => boat, set: (id, o) => setBoat(id, o), go: goWord,
    changed: () => boat === 'glider' && openedWith != null && openedWith !== flightPick() });
  // Dive in or Launch at the entrance: Sail is the mode under it (selected first, then the go button's own press starts it)
  const goBtn = root.querySelector('.lk-links .lk-go');
  goBtn?.addEventListener('click', () => { if (boat !== 'halcyon' && root.dataset.state === 'home') root.querySelector('.lk-pick[data-mode=sail]:not([aria-checked=true])')?.click?.(); }, true);

  // a row opens (or closes) its plate; the rows carry no page link; the legend's buttons pick at once (setBoat)
  led.addEventListener('click', (e) => {
    const v = e.target.closest?.('button[data-vb]');
    if (v) { e.stopPropagation(); closePlate(); if (v.dataset.vb !== boat) setBoat(v.dataset.vb); return; }
    const st = e.target.closest?.('button[data-st]');
    if (st) {
      e.stopPropagation(); closePlate(); pickStart(st.dataset.st); paint();
      R('place').querySelector(`[data-st="${st.dataset.st}"]`)?.focus({ preventScroll: true }); return;
    }
    const cs = e.target.closest?.('button[data-cs]');
    if (cs) {
      e.stopPropagation(); closePlate(); pickCourse(cs.dataset.cs);
      R('course').querySelector(`[data-cs="${cs.dataset.cs}"]`)?.focus({ preventScroll: true }); return;
    }
    const fm = e.target.closest?.('button[data-fm]');
    if (fm) {
      e.stopPropagation(); closePlate(); store()?.set?.('proMode', fm.dataset.fm === 'pro'); paint(); goPaint();
      R('course').querySelector(`[data-fm=${fm.dataset.fm}]`)?.focus({ preventScroll: true }); return;
    }
    const b = e.target.closest?.('button[data-lr]'); if (!b) return;
    e.stopPropagation(); openPlate(b);
  });
  led.addEventListener('keydown', (e) => {
    if (e.target.closest?.('button[data-cs],button[data-fm],button[data-st]')) { arrows(e); return; }
    // the legend's arrows walk the table's order (in two columns too: ← ↑ back, → ↓ on, wrapping); Home and End its ends
    const v = e.target.closest?.('button[data-vb]'), step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!v || (step == null && e.key !== 'Home' && e.key !== 'End')) return;
    const all = [...led.querySelectorAll('button[data-vb]:not([hidden])')], n = all.length;
    const o = e.key === 'Home' ? all[0] : e.key === 'End' ? all[n - 1] : all[(all.indexOf(v) + step + n) % n];
    e.preventDefault(); e.stopPropagation(); for (const b of all) b.tabIndex = b === o ? 0 : -1; o.focus({ preventScroll: true });
  });
  // a press anywhere else closes the plate (not the rows that open it)
  const onDown = (e) => { if (pl.hidden) return; if (pl.contains(e.target) || led.contains(e.target)) return; closePlate(); };
  doc.addEventListener('pointerdown', onDown, true);
  win.document?.fonts?.load?.("34px 'Velia Script'", 'The real Lake Tahoe, in your browser.')?.catch?.(() => {});
  // the Set sail ring is for a keyboard player: any key sets the flag, a press clears it (the first focus on load shows no ring)
  const onKey = () => root.setAttribute('data-kbd', ''), onPtr = () => root.removeAttribute('data-kbd');
  doc.addEventListener('keydown', onKey, true); doc.addEventListener('pointerdown', onPtr, true);

  // the strip's slot as tall as the tallest caption an offered row may show (CAP_AIR below it), measured on the strip's own width in its
  // own font, again when the width, the rows, the font's load or the glider's pick change; only the glider's flights' line grows it with
  // the glider picked, so Sail and Tessie keep one slot and nothing under it moves between them
  let capKey = '';
  function fitCaption(live) {
    if (!tcap) return;
    const caps = live.map((b) => (b.dataset.vb === 'halcyon' ? '' : pickRow(b.dataset.vb)?.caption ?? '')).filter(Boolean);
    const crafts = live.some((b) => b.dataset.vb === 'glider');
    const key = `${pill.clientWidth}|${doc.fonts?.status ?? ''}|${caps.join('|')}|${crafts}`;
    if (key === capKey) return;
    capKey = key;
    let h = 0;
    if (pill.clientWidth && (caps.length || crafts)) {
      const m = tcap.cloneNode(); m.style.cssText = 'display:block;visibility:hidden'; m.setAttribute('aria-hidden', 'true');
      m.classList.remove('craft'); pill.appendChild(m);
      for (const c of caps) { m.textContent = c; h = Math.max(h, m.getBoundingClientRect().height); }
      // the crafts' strip: its own height (one line, or two beside a third craft), no air under it (the next row's hairline is its edge)
      if (crafts) {
        m.classList.add('craft'); m.style.display = 'flex'; m.innerHTML = gliderStripHtml('');
        h = Math.max(h, m.getBoundingClientRect().height - CAP_AIR);
      }
      m.remove();
    }
    const v = h ? `${Math.ceil(h + CAP_AIR)}px` : '';
    if (plan.style.getPropertyValue('--lk-cap-h') !== v) { if (v) plan.style.setProperty('--lk-cap-h', v); else plan.style.removeProperty('--lk-cap-h'); }
  }
  // the starts on the card: only those the activity and its mode can use (the mode table, engine/modes.js). Sail's home mode every start;
  // its swap partner (Cruise) every start but a berth (the harbour's slip is Sail's: main.js cruiseBirth); a race none to pick (its race
  // sets the start: one fixed line); Tessie the starts in DEEP_M of water or more; the glider's Free flight every start (its launch is that
  // start's own), a course none (its tile is its place)
  const sailMode = () => root.querySelector('.lk-pick[aria-checked=true]')?.dataset.mode ?? homeId();
  const RACE_START = Object.freeze({ name: 'The race\u2019s own start line', line: 'Set by the race you pick in Regatta' });
  function startRows() {
    const all = (bp()?.list?.() ?? []).filter((r) => !r.locked)
      .map((r) => ({ id: r.id, name: r.name, region: r.region, harbour: !!r.berth, mark: r.mark ?? '', x: r.x, z: r.z }));
    if (boat === 'glider') return courseOn() ? null : { rows: all };
    if (boat === 'tessie') return { rows: all.filter(deepOk) };
    if (boat !== 'halcyon') return { rows: all };
    const m = sailMode();
    return isRace(m) ? { fixed: RACE_START } : m === swapRow()?.id ? { rows: all.filter((r) => !r.harbour) } : { rows: all };
  }
  let startsKey = '';
  function paintStarts() {
    const el = R('place'); if (!el) return;
    const d = startRows(), s = bp();
    el.hidden = !d;
    el.toggleAttribute('data-sub', boat === 'glider');
    if (!d) { fitLists(); return; }
    const html = startsHtml({ ...d, chosen: s ? (s.current ?? s.chosen) : null });
    if (html !== startsKey) {
      const f = el.contains(doc.activeElement) ? doc.activeElement?.dataset?.st : null;
      startsKey = html; el.innerHTML = html;
      if (f) el.querySelector(`[data-st="${f}"]`)?.focus({ preventScroll: true });
    }
    fitLists();   // each paint: the rows above it change with the activity, the mode and the course
  }
  // the card's lists never push the go button, the page links or the foot off the card: past the room the start tiles scroll inside
  // their own area (down to one tile), then the courses' (down to two), so the whole card shows at 1280 x 720 in every activity and mode
  function fitLists() {
    const lists = [[R('place'), '.sts', 1], [R('course'), '.css', 2]]
      .map(([el, sel, n]) => [el && !el.hidden ? el.querySelector(sel) : null, n]).filter(([l]) => l);
    const links = [...root.querySelectorAll('.lk-links > .lk-link:not(.lk-go)')].filter((x) => x.getClientRects().length).pop();
    const foot = root.querySelector('.lk-foot'); if (!lists.length || !links || !foot) return;
    // the room: above the foot, and the foot itself inside the card (a tall list pushes the foot past the card's bottom before it is fitted).
    // Measured with the cuts in place (each list's hidden part added back), so a fitted list keeps its height and its scroll from paint to paint
    const fr = foot.getBoundingClientRect(), bottom = Math.min(card.getBoundingClientRect().bottom, win.innerHeight || Infinity);
    let over = Math.ceil(links.getBoundingClientRect().bottom - (Math.min(fr.top, bottom - fr.height - 12) - 8))
      + lists.reduce((a, [l]) => a + (l.style.maxHeight ? l.scrollHeight - l.clientHeight : 0), 0);
    for (const [l, n] of lists) {
      const floor = Math.round((l.firstElementChild?.offsetHeight || 42) * n);
      const cut = over > 0 ? Math.min(over, Math.max(0, l.scrollHeight - floor)) : 0, want = cut > 0 ? `${l.scrollHeight - cut}px` : '';
      if (l.style.maxHeight !== want) l.style.maxHeight = want;
      over -= cut;
    }
    // the chosen tile in view: once each time a list's room or its pick changes (a player's own scroll is left alone between)
    for (const [l] of lists) {
      const lit = l.querySelector('[aria-checked=true]'), key = `${l.style.maxHeight}|${lit?.dataset.cs ?? lit?.dataset.st ?? ''}`;
      if (l.dataset.fit === key) continue;
      l.dataset.fit = key;
      if (!lit) continue;
      const lr = l.getBoundingClientRect(), tr = lit.getBoundingClientRect();
      if (tr.top < lr.top) l.scrollTop -= lr.top - tr.top; else if (tr.bottom > lr.bottom) l.scrollTop += tr.bottom - lr.bottom;
    }
  }
  // the words: the hidden voyage line keeps the waters, vessel and place (home.js paint); the clock and the wind from 'conditions'
  const text = (sel) => sum?.querySelector(sel)?.textContent?.trim() ?? '';
  function paint() {
    const set = (id, v) => { const el = R(id); if (!el) return; el.hidden = !v; const s = el.querySelector('.v'); if (s.textContent !== v) s.textContent = v; };
    // the legend: a column per activity offered, the chosen one lit; where Sail alone is offered, Halcyon, a plain label. data-legend on
    // the plan: 1 one row of columns, 2 folded, 0 no legend
    { const seg = R('vessel'), one = R('vessel1'), tabs = [...seg.querySelectorAll('[data-vb]')];
      for (const b of tabs) b.hidden = b.dataset.vb !== 'halcyon' && !offers?.(b.dataset.vb);
      const live = tabs.filter((b) => !b.hidden), two = live.length > 1;
      seg.hidden = !two; one.hidden = two; one.querySelector('.v').textContent = text('[data-v=vessel]') || 'Halcyon';
      for (const b of tabs) { const on = b.dataset.vb === boat; if (b.getAttribute('aria-checked') !== String(on)) b.setAttribute('aria-checked', String(on)); }
      // the one tab stop: the focused row while the keys walk the legend, else the chosen one
      const f = live.includes(doc.activeElement) ? doc.activeElement : live.find((b) => b.dataset.vb === boat);
      for (const b of tabs) { const t = b === f ? 0 : -1; if (b.tabIndex !== t) b.tabIndex = t; }
      const fold = !two ? '0' : live.length >= FOLD_AT ? '2' : '1';
      if (plan.dataset.legend !== fold) plan.dataset.legend = fold;
      // the option row's caret under the chosen column (Sail's modes, the glider's crafts; an activity with none shows its caption)
      const at = live.findIndex((b) => b.dataset.vb === boat), notch = `${(((at + 0.5) / Math.max(1, live.length)) * 100).toFixed(2)}%`;
      plan.toggleAttribute('data-opts', boat === 'halcyon' || boat === 'glider');
      if (plan.style.getPropertyValue('--lk-notch') !== notch) plan.style.setProperty('--lk-notch', notch);
      const cap = seg.querySelector('.lgcap'), r = pickRow(boat), h = r ? `<b>${esc(r.label)}</b>${r.sub ? `, <i>${esc(r.sub)}</i>` : ''}` : '';
      if (cap && cap.innerHTML !== h) cap.innerHTML = h;
      paintCraftArt(); fitCaption(live); }
    // a craft picked elsewhere (the end card, the top bar); the list follows a flight picked elsewhere too (the top bar's craft menu,
    // the boat's PRO recess) and a best won
    if (boat === 'glider' && tcap?.querySelector('[data-craft][aria-checked=true]')?.dataset.craft !== craftOn()) paintCaption();
    paintCourses(boat === 'glider');
    paintStarts();
    const c = cond();
    const clock = c ? shipClock({ hour: c.hour?.(), date: c.date?.() }) : null;
    // the one conditions row: the clock, the weather and the wind; a narrow panel drops the wind's speed, then its word
    const w = c?.wind?.(), sky = c ? (c.weather?.rows ?? []).find((r) => r.id === c.weather?.current?.())?.name ?? '' : '';
    const kn = w && Number.isFinite(w.kn) ? `${Math.round(w.kn)} kn` : '', dir = w && Number.isFinite(w.fromDeg) ? compass8(w.fromDeg) : '';
    const tries = [[clock?.full, sky, [kn, dir].filter(Boolean).join(' ')], [clock?.full, sky, dir], [clock?.full, sky]].map((a) => a.filter(Boolean).join(' · '));
    const el = R('cond'), v = el.querySelector('.v');
    set('cond', tries[0]);
    for (const t of tries) { if (v.textContent !== t) v.textContent = t; if (!(v.scrollWidth > v.clientWidth + 1)) break; }
    el.setAttribute('aria-label', `Conditions: ${[clock?.label, sky, [kn, dir].filter(Boolean).join(' ')].filter(Boolean).join(', ')}`);
    paintPlate();
  }
  // the art: the coast fills the free gap between the links and the foot (gone when it is short); the rose is always in its corner
  function fitArt() {
    const links = root.querySelector('.lk-links'), foot = root.querySelector('.lk-foot');
    const lastLink = [...(links?.querySelectorAll(':scope > .lk-link') ?? [])].pop();
    if (!lastLink || !foot) return;
    const cr = card.getBoundingClientRect(), gap = foot.getBoundingClientRect().top - lastLink.getBoundingClientRect().bottom - 8;
    const foot0 = cr.bottom - foot.getBoundingClientRect().top;
    root.toggleAttribute('data-art-low', gap < ART_MIN_GAP);
    // the coast is the art's lower third: its width sets its height (1180/880 × 0.34 of it is the coast); never taller than the gap
    const w = Math.max(cr.width * 0.72, Math.min(cr.width * 1.6, gap / (1180 / 880 * 0.34)));
    root.style.setProperty('--lk-art-w', `${Math.round(w)}px`); root.style.setProperty('--lk-art-b', `${Math.round(foot0 + 2)}px`);
    root.setAttribute('data-art', '');
    // the gap between the items of a spread row, so each divider sits in the middle of its gap (extras row and foot)
    const spread = (el, items) => {
      const live = items.filter((i) => i.getClientRects().length); if (!el || live.length < 2) return;
      const cs = win.getComputedStyle(el), inner = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const xg = Math.max(8, (inner - live.reduce((a, i) => a + i.getBoundingClientRect().width, 0)) / (live.length - 1));
      el.style.setProperty('--xg', `${xg.toFixed(1)}px`);
    };
    spread(links, [...(links?.querySelectorAll(':scope > .lk-link:not(.lk-go)') ?? [])]);
    spread(foot, [...foot.children]);
  }
  const mo = win.MutationObserver && sum ? new win.MutationObserver(paint) : null;
  mo?.observe(sum, { subtree: true, childList: true, characterData: true });
  const ro = win.ResizeObserver ? new win.ResizeObserver(() => { fitLists(); fitArt(); if (!pl.hidden) placePlate(); }) : null;
  const onMode = () => win.setTimeout(paint, 0);   // a mode picked: its starts
  pill?.addEventListener('click', onMode);
  ro?.observe(card); { const ln = root.querySelector('.lk-links'); if (ln) ro?.observe(ln); }
  const offPick = bp()?.on?.('pick', paint) ?? null, offMoved = bp()?.on?.('moved', paint) ?? null;
  // the clock reads live in the menu (once a second while the panel shows)
  const tick = win.setInterval?.(() => { const s = root.dataset.state; if (s === 'home' || s === 'menu') { paint(); fitArt(); } else closePlate(); }, 1000);   // fitArt too: the panel lays out after it mounts, and the card's own size never changes
  // the keyboard starts on Set sail at the entrance (the panel mounts after the card went live, so home.js's first focus missed it)
  const go = () => root.querySelector('.lk-links .lk-go');
  const focusGo = () => { const g = go(), a = doc.activeElement; if (root.dataset.state !== 'home' || root.dataset.pg || !g || !g.getClientRects().length || g.closest('[inert]')) return; if (!a || a === doc.body || a === doc.documentElement) g.focus({ preventScroll: true }); };
  // the flight the menu opened over: the go button names a changed pick (openedWith: null outside the menu)
  const onState = () => { openedWith = root.dataset.state === 'menu' ? openedWith ?? flightPick() : null; win.setTimeout(focusGo, 60); };
  const so = win.MutationObserver ? new win.MutationObserver(onState) : null;
  so?.observe(root, { attributes: true, attributeFilter: ['data-state'] });
  win.setTimeout(focusGo, 60);
  paint(); fitArt();
  return {
    el: led, plate: pl, paint, fitArt, get boat() { return boat; }, setBoat,
    escTaken: () => closePlate(true),
    contains: (t) => pl.contains(t),
    dispose() { pill?.removeEventListener('click', onMode); offDrag?.(); mo?.disconnect(); so?.disconnect(); ro?.disconnect(); win.clearInterval?.(tick); doc.removeEventListener('pointerdown', onDown, true); doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('pointerdown', onPtr, true); offPick?.(); offMoved?.(); tcap?.remove(); root.removeAttribute('data-vessel-own'); delete plan.dataset.legend; plan.removeAttribute('data-opts'); plan.style.removeProperty('--lk-notch'); plan.style.removeProperty('--lk-cap-h'); for (const [b, t, ti, ad] of words0) { b.textContent = t; if (ti == null) b.removeAttribute('title'); else b.title = ti; if (ad == null) b.removeAttribute('aria-description'); else b.setAttribute('aria-description', ad); } for (const [el, par, nx] of order0.reverse()) { try { par.insertBefore(el, nx && nx.parentNode === par ? nx : null); } catch { /* gone */ } } if (own) led.remove(); pl.remove(); root.removeAttribute('data-art'); root.removeAttribute('data-art-low'); },
  };
}
