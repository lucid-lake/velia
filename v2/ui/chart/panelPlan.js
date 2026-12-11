// The panel's float plan (owner, 2026-11-18: "the left side is blank … we need a good, scalable design for the left side card"; the
// pick of renders/panel-scalable option A). On the desktop and tablet panel (mapScreen.js, data-map-card=panel) the voyage line
// becomes a short ledger of rows, one thing a player may change per row, each with its own small mark instead of a label:
//   ⛵ SAIL      ~ TESSIE     the activity row: quiet engraved tabs (Sail, Tessie, the glider on a second row of the same grid), each
//     a 28 ft sloop  the lake monster   its icon, its name in the chart's small caps and its line in italic; the chosen one at full ink
//   △ GLIDER                 with its icon in a small amber disc; a press picks at once (no plate). A tab shows only where its
//     silent flight over the lake   activity is offered (offers(id)); where only Sail is (a phone) Halcyon alone, a plain label
//   JUST SAIL · CRUISE · REGATTA   the sub-modes: three small-caps words on one hairline, the chosen one with an amber pip (the shared
//                            shell's mode picks, moved here and relabelled inside the panel only)
//   ⌖ Off Fannette ›        the start: the Start plate (a pick selects its pin on the map, like a click on it)
//   ◷ 4 Jul · 15:00 · Fair · 16 kn S ›   the conditions (owner, 2026-11-20: one row for the clock, the weather and the wind; a narrow
//                            panel drops the wind's speed, then its word): the conditions plate (Time of day · Weather · Wind)
// The start and conditions rows open a plate of the chart's sand paper beside the panel (the plates' words and markup are
// panelPlates.js): Start an engraved list of the starts, the conditions the in-game sheet's three strips (condChart.js: the sun arc
// with its four marks, the weather symbols, the rose and the wind's feathers). One plate at a time; it closes on Esc, a press outside,
// a second press on its row, or a pick that completes it (start; the conditions stay for more than one pick). Later rows join by data,
// never by a new screen: a tab in the activity row for each activity, the lake word growing to "Lake Tahoe · Emerald Bay"
// when a second region opens.
// The panel's art also lives here: the N3 card's gold compass rose (top right) and its lighthouse coast (bottom left, sized to the
// free gap between the page links and the foot, gone when the gap is short), both behind the glass and clear of the text.
//   const plan = mountPanelPlan({ root, services, chart });  plan.paint(), plan.escTaken(), plan.contains(el), plan.dispose()
// offers: (id) → bool, whether the activity row shows that activity's tab (ui/sail.js reads engine/activities.js listed).
// deepAt(x, z) → m of water: with Tessie picked the Start plate offers only the pins in DEEP_M or more.
// The glider picked: the pill's row holds its crafts (CRAFTS: HANG GLIDER · PARAGLIDER · SAILPLANE, the sub-modes' widget: small caps on one
// hairline, the chosen one's amber pip); a press picks at once, saved as the settings' glider (the next Launch flies it; in play it
// launches when the card closes: living/gliderPlayer.js).
// Another activity than Sail picked (one way to play, no sub-modes): its caption (CAPTIONS) holds the pill's row (place, time and the
// button do not move), the go button reads its word (Dive in, Launch: front.js goWord; Sail is the mode under it); back on Sail the pill
// returns with the mode lit before; the pick is the service 'vesselPick' ({ get(), set(id), mode() }): the play's swap reads it when
// the card closes and sets it when T swaps.
// services: 'conditions' (v2/ui/sail.js: { hour(), date(), wind(), level(), setLevel(n), levels, weather: { current(), pick(id), rows },
// time: { rows, current(), pick(id) } }), 'birthplace'. Without 'conditions' the two rows stay hidden.
import { shipClock } from '../../../src/ui/shipClock.js';
import { plateHtml, KIND_OF } from './panelPlates.js';
import { drawSky, drawRose, sunDrag, MARK_HOURS } from './condChart.js';
import { MARKS as ACT } from '../activityMarks.js';
import { PANEL_ON } from './panelCss.js';
import { pageSettings } from '../settingsStore.js';

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const compass8 = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
const ART = '/brand/card/card-art-navy-1.webp';
const ART_MIN_GAP = 64;   // px: under this the lighthouse coast stays away (a short window)
// each sub-mode's one plain line (the pill cell's title, shown on a long press, and its aria-description; Just sail needs none)
export const SUB_LINES = Object.freeze({ cruise: 'Autopilot and music. Just watch.', regatta: 'Race other boats.', school: 'Learn to sail, step by step.' });
export const PILL_WORDS = Object.freeze({ sail: 'Just sail' });   // the pill's words in the panel (the shell keeps Sail)
// each activity's line in the pill's row while it is picked (Sail's row is its sub-modes)
export const CAPTIONS = Object.freeze({ tessie: 'Swims in water 10 m deep or more.' });
// the glider's crafts in the pill's row (the settings' glider ids, src/ui/settings.js GLIDERS), in the order they read
export const CRAFTS = Object.freeze([Object.freeze(['hang', 'Hang glider']), Object.freeze(['para', 'Paraglider']), Object.freeze(['sailplane', 'Sailplane'])]);
export const DEEP_M = 10;            // m: the pins Tessie may start from (her behaviours' depth)

const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const MARKS = {
  ...ACT,   // the activities' marks (../activityMarks.js), shared with the top bar's activity button and the wheel
  place: ic('<circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'),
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
${P} .lk-ledger .lr{pointer-events:auto}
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
${P} .lk-card::before{inset:auto;left:calc(var(--lk-panel) * -.557);top:calc(var(--lk-panel) * -.37);width:calc(var(--lk-panel) * 1.86);-webkit-mask-image:radial-gradient(circle at 81% 20.5%,#000 0 10.5%,rgba(0,0,0,.55) 15%,rgba(0,0,0,.18) 22%,transparent 30%);mask-image:radial-gradient(circle at 81% 20.5%,#000 0 10.5%,rgba(0,0,0,.55) 15%,rgba(0,0,0,.18) 22%,transparent 30%)}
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
${P} .lk-links{grid-template-columns:repeat(4,max-content)!important;justify-content:space-between!important;column-gap:0!important;padding:16px 1.5em 1em!important;grid-template-rows:auto auto 1fr!important}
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
${T} .lk-card .lk-links .lk-link:not(.lk-go){min-height:44px!important;height:44px!important}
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
/* the activity menu: one set of edges. Every row of the card shares the content box's left and right edges: the activity tabs, the
   sub-modes, the start and the conditions. The activities are a two-column grid of quiet engraved tabs (a third and fourth activity
   wrap to a second row of the same grid, never a narrower tab); the sub-modes run the grid's full width in three equal thirds under it.
   The chart's language: small caps names, italic lines, no box and no fill; one amber mark for the chosen (the icon's disc, the word's
   pip); Set sail stays the card's one amber fill; a 2 px navy focus ring (never amber). */
${P} .lk-ledger{display:contents}
${P} .lk-ledger .lr.vs:first-child{margin-top:11px}   /* the grid's buttons sit 18 px under the header (11 + the row's 1 px rule and 6 px padding) */
${P} .lk-ledger .lr[data-lr=vessel],${P} .lk-ledger .lr[data-lr=vessel1]{order:4}
${P} .lk-sheet .lk-row.plan{order:5;display:block!important;margin:0 0 8px!important;padding:0!important;position:relative;min-height:36px;width:100%}
${P} .lk-sheet .lk-row.plan > .k,${P} .lk-sheet .lk-row.plan > .ch{display:none!important}
${P} .lk-ledger .lr[data-lr=place]{order:6}
${P} .lk-ledger .lr[data-lr=cond]{order:7}
${P} .lk-ledger .lr.vs{display:grid;align-items:stretch;grid-template-columns:auto auto;justify-content:space-between;grid-auto-rows:48px;
  column-gap:8px;row-gap:6px;
  padding:6px 0;min-height:0;border-top:0}
${P} .lk-ledger .lr.vs .vb{all:unset;box-sizing:border-box;display:grid;grid-template-columns:26px auto;grid-template-rows:auto auto;column-gap:7px;
  row-gap:3px;align-content:center;height:48px;padding:0 4px 0 0;cursor:pointer;color:rgb(28 35 64 / .8);text-align:left;border-radius:6px}
${P} .lk-ledger .lr.vs .vb svg{grid-row:1 / 3;grid-column:1;align-self:center;box-sizing:border-box;width:26px;height:26px;margin:0;padding:3px;
  border-radius:50%;
  fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;opacity:1;transition:background-color .25s}
${P} .lk-ledger .lr.vs .vb .nm{display:contents}
${P} .lk-ledger .lr.vs .vb .nm b{grid-row:1;grid-column:2;font:500 15px/1 var(--lk-font);font-variant:small-caps;letter-spacing:.09em;white-space:nowrap}
${P} .lk-ledger .lr.vs .vb small{grid-row:2;grid-column:2;font:italic 400 13px/1.1 var(--lk-font);letter-spacing:.02em;opacity:.8;white-space:nowrap;
  overflow:hidden;
  text-overflow:ellipsis}
${P} .lk-ledger .lr.vs .vb:hover{color:rgb(28 35 64)}
${P} .lk-ledger .lr.vs .vb[aria-checked=true]{color:rgb(28 35 64)}
${P} .lk-ledger .lr.vs .vb[aria-checked=true] svg{background:rgb(var(--lk-amber))}
${P} .lk-ledger .lr.vs .vb:focus-visible,${P} .lk-ledger .lr:focus-visible,${P} .lk-card .lk-pick:focus-visible{outline:2px solid var(--navy)!important;outline-offset:2px!important}
${T} .lk-ledger .lr.vs .vb{min-height:44px}
${P} .lk-ledger .lr.vs .vb[hidden]{display:none}   /* an activity this device does not offer */
${P} .lk-ledger .lr.vs .vb:nth-child(3){grid-column:1 / -1}   /* the third tab alone on its row: the row's full width, so its line reads whole */
${P} .lk-sheet .lk-row.plan .v.picks{display:flex!important;align-items:stretch!important;gap:0;box-sizing:border-box;width:100%!important;
  max-width:100%;height:36px!important;
  margin:0!important;padding:0!important;border:0!important;border-bottom:1px solid rgb(28 35 64 / .22)!important;border-radius:0!important;
  background:none!important}
${P} .lk-sheet .lk-row.plan .lk-pick{flex:1 1 0;min-width:0;display:flex!important;align-items:center;justify-content:center;gap:7px;
  min-height:0!important;height:auto!important;
  margin:0!important;padding:0!important;border:0!important;border-radius:0!important;background:none!important;box-shadow:none!important;
  color:rgb(28 35 64 / .8)!important;
  font:500 14px/1 var(--lk-font)!important;font-variant:small-caps!important;letter-spacing:.09em!important;text-transform:none!important}
${P} .lk-sheet .lk-row.plan .lk-pick:hover:not([disabled]){color:rgb(28 35 64)!important}
${P} .lk-sheet .lk-row.plan .lk-pick[aria-checked=true]{color:rgb(28 35 64)!important}
${P} .lk-sheet .lk-row.plan .lk-pick[aria-checked=true]::before{content:''!important;display:block!important;position:static!important;flex:none;
  width:6px;height:6px;
  border-radius:50%;background:rgb(var(--lk-amber));box-shadow:0 0 0 1px rgb(28 35 64 / .55)}
${T} .lk-sheet .lk-row.plan .v.picks{height:44px!important}
${P} .lk-sheet .lk-row.plan .lk-sep{display:none!important}
/* another activity than Sail: the pill's row keeps its height and holds its caption, so place, time and the button do not move */
${P}[data-vessel-own] .lk-sheet .lk-row.plan{display:block!important}
${P}[data-vessel-own] .lk-sheet .lk-row.plan > :not(.tcap){visibility:hidden}
${P} .lk-sheet .lk-row.plan > .tcap{display:none;position:absolute;left:0;top:50%;transform:translateY(-50%);margin:0;font:italic 400 14px/1.2 var(--lk-font);letter-spacing:.02em;color:var(--navy);opacity:.84;white-space:nowrap}
${P}[data-vessel-own] .lk-sheet .lk-row.plan > .tcap{display:block}
${P}[data-vessel-own] .lk-sheet .lk-row.plan > .tcap.craft{display:flex;left:0;right:0;height:36px;pointer-events:auto;align-items:stretch;
  font:500 14px/1 var(--lk-font);opacity:1;border-bottom:1px solid rgb(28 35 64 / .22)}
${T} .lk-sheet .lk-row.plan > .tcap.craft{height:44px}
${P} .lk-sheet .lk-row.plan > .tcap .lk-craft{all:unset;flex:1 1 auto;display:flex;align-items:center;justify-content:center;gap:7px;cursor:pointer;
  color:rgb(28 35 64 / .8);font:500 14px/1 var(--lk-font);font-variant:small-caps;letter-spacing:.09em}
${P} .lk-sheet .lk-row.plan > .tcap .lk-craft:hover,
${P} .lk-sheet .lk-row.plan > .tcap .lk-craft[aria-checked=true]{color:rgb(28 35 64)}
${P} .lk-sheet .lk-row.plan > .tcap .lk-craft[aria-checked=true]::before{content:'';display:block;flex:none;width:6px;height:6px;border-radius:50%;
  background:rgb(var(--lk-amber));box-shadow:0 0 0 1px rgb(28 35 64 / .55)}
${P} .lk-sheet .lk-row.plan > .tcap .lk-craft:focus-visible{outline:2px solid var(--navy);outline-offset:2px}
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

// the ledger's markup, one source for the page's first paint (tools/loading_shell.py) and the mount: the activity row (Sail lit, its tab
// stop), the phone's plain boat label (hidden), the start and the conditions. place and cond: the rows' first words (paint() sets the live ones)
export function ledgerHtml({ place = '', cond = '' } = {}) {
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const POP = ' aria-haspopup="true" aria-expanded="false" aria-controls="lk-cond"';
  const row = (id, label, v = '') => `<button class="lr" type="button" data-lr="${id}" aria-label="${label}"${POP}${v ? '' : ' hidden'}>${MARKS[id === 'cond' ? 'time' : id]}<span class="v">${esc(v)}</span><i class="ch" aria-hidden="true">›</i></button>`;
  // the vessel: a radio group of the activities' buttons (one tab stop, ← → move, Space or Enter picks); a phone: Halcyon, a plain label
  const vb = (id, mark, name, sub, on) => `<button type="button" class="vb" role="radio" data-vb="${id}" aria-label="${name}, ${sub}" aria-checked="${on}" tabindex="${on ? 0 : -1}">${MARKS[mark]}<span class="nm"><b>${name}</b><small>${sub}</small></span></button>`;
  const vessel = `<div class="lr vs" data-lr="vessel" role="radiogroup" data-own-keys="arrows" aria-label="Activity">${vb('halcyon', 'vessel', 'Sail', 'a 28 ft sloop', true)}${vb('tessie', 'tessie', 'Tessie', 'the lake monster', false)}${vb('glider', 'glider', 'Glider', 'silent flight over the lake', false)}</div><div class="lr lbl" data-lr="vessel1" role="note" aria-label="Boat" hidden>${MARKS.vessel}<span class="v"></span><i aria-hidden="true"></i></div>`;
  return `<div class="lk-ledger" role="group" aria-label="Voyage">${vessel}${row('place', 'Where she starts', place)}${row('cond', 'Conditions', cond)}</div>`;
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
  const IDS = ['place', 'cond'];
  const pill = plan.querySelector('.lk-row.plan');
  let led = plan.querySelector(':scope > .lk-ledger');
  const own = !led;   // drawn here (a page without the first paint's ledger): dispose() takes it away again
  if (own) {
    const box = doc.createElement('div'); box.innerHTML = ledgerHtml(); led = box.firstElementChild;
    plan.insertBefore(led, pill);
  }
  const R = (id) => led.querySelector(`[data-lr=${id}]`);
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
    const word = PILL_WORDS[b.dataset.mode]; if (word) b.textContent = word;
    const line = SUB_LINES[b.dataset.mode]; if (line) { b.title = line; b.setAttribute('aria-description', line); }
  }
  const tcap = pill ? doc.createElement('div') : null;
  if (tcap) { tcap.className = 'tcap'; pill.appendChild(tcap); }
  // the row's words: the glider's crafts (a radio group, the chosen one lit), else the activity's caption
  function paintCaption() {
    if (!tcap) return;
    const crafts = boat === 'glider';
    tcap.classList.toggle('craft', crafts);
    if (!crafts) { tcap.removeAttribute('role'); tcap.removeAttribute('aria-label'); tcap.textContent = CAPTIONS[boat] ?? ''; return; }
    const on = store()?.get?.('glider') ?? 'hang';
    tcap.setAttribute('role', 'radiogroup'); tcap.setAttribute('aria-label', 'Glider');
    tcap.innerHTML = CRAFTS.map(([id, word]) => `<button type="button" class="lk-craft" role="radio" data-craft="${id}" aria-checked="${id === on}"`
      + ` tabindex="${id === on ? 0 : -1}">${word}</button>`).join('');
  }
  tcap?.addEventListener('click', (e) => {
    const b = e.target.closest?.('button[data-craft]'); if (!b) return;
    e.stopPropagation(); store()?.set?.('glider', b.dataset.craft); paintCaption();
    tcap.querySelector(`[data-craft=${b.dataset.craft}]`)?.focus({ preventScroll: true });
  });
  tcap?.addEventListener('keydown', (e) => {
    const b = e.target.closest?.('button[data-craft]'); if (!b || !/^Arrow(Left|Right|Up|Down)$/.test(e.key)) return;
    const all = [...tcap.querySelectorAll('button[data-craft]')];
    const o = all[(all.indexOf(b) + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? all.length - 1 : 1)) % all.length];
    e.preventDefault(); e.stopPropagation(); o.click();
  });
  { const links = root.querySelector('.lk-card .lk-links'), at = links?.querySelector(':scope > .lk-foot') ?? null;   // after the go button and the (hidden) Chart, before the foot
    for (const sel of ['[data-go=settings]', '[data-go=keys]', '.lk-pb', '[data-go=logbook]']) { const el = links?.querySelector(`:scope > ${sel}`); if (el && el !== at) moveTo(el, links, at); } }   // each in front of the same anchor: Setup, Keys, Photobook, Logbook

  // the side plate: one element, rebuilt for the row that opens it (start · conditions)
  const pl = doc.createElement('div'); pl.className = 'lk-cond cc'; pl.id = 'lk-cond'; pl.hidden = true; pl.setAttribute('role', 'group'); pl.setAttribute('aria-label', 'Conditions');
  root.appendChild(pl);
  let opener = null, boat = 'halcyon', modeBefore = null, offDrag = null;   // modeBefore: the mode lit when another activity was picked (back on the Halcyon)
  const deepOk = (r) => !deepAt || !(Number.isFinite(r.x)) || deepAt(r.x, r.z) >= DEEP_M;
  const LABEL = { start: 'Start', cond: 'Conditions' };
  function buildPlate(k) {
    const c = cond();
    const births = (bp()?.list?.() ?? []).filter((r) => !r.locked)
      .map((r) => ({ id: r.id, name: r.name, region: r.region, harbour: !!r.berth, mark: r.mark ?? '', disabled: boat === 'tessie' && !deepOk(r) }));
    const d = { births };
    if (k === 'cond') {
      if (!c) return false;
      d.times = (c.time?.rows ?? []).filter((r) => r.id !== 'fireworks');
      d.weather = c.weather?.rows ?? [];
      d.levels = c.levels ?? [];
    }
    if (k === 'start' && !d.births.length) return false;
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
  // a pick on the Start plate: the pin is selected like a click on it (at the entrance that picks it and lights it; in play it opens its
  // card), never a start
  function pickStart(id) {
    const s = bp(); if (!s) return;
    if (!chart?.focus?.(id)) s.pick(id);
  }
  pl.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-pc]'); if (!b || b.disabled) return;
    const [k, id] = b.dataset.pc.split(':');
    if (k === 'start') { closePlate(false); pickStart(id); return; }
    pickCond(k, id);
  });
  // arrows move inside a plate's group, as a radio group does (the start list, each conditions strip)
  pl.addEventListener('keydown', (e) => {
    const g = e.target.closest?.('[role=radiogroup]'); if (!g || !/^Arrow/.test(e.key)) return;
    const all = [...g.querySelectorAll('button:not([disabled])')], i = all.indexOf(e.target.closest('button'));
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    all[(i + d + all.length) % all.length]?.focus({ preventScroll: true }); e.preventDefault(); e.stopPropagation();
  });

  // the activity picked: another than Sail reads its go word, no mode pill, its caption; Tessie her deep pins only; the pick is the
  // service 'vesselPick'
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
    }
    paint();
    services?.get?.('menu')?.paint?.();   // the go button's word follows the pick (Dive in, Launch)
    onLens?.(boat, { quiet });   // the chart's lens follows the activity (mapScreen.js: the glide to its frame)
  }
  services?.provide?.('vesselPick', { get: () => boat, set: (id, o) => setBoat(id, o) });
  // Dive in or Launch at the entrance: Sail is the mode under it (selected first, then the go button's own press starts it)
  const goBtn = root.querySelector('.lk-links .lk-go');
  goBtn?.addEventListener('click', () => { if (boat !== 'halcyon' && root.dataset.state === 'home') root.querySelector('.lk-pick[data-mode=sail]:not([aria-checked=true])')?.click?.(); }, true);

  // a row opens (or closes) its plate; the rows carry no page link; the activity row's buttons pick at once (setBoat)
  led.addEventListener('click', (e) => {
    const v = e.target.closest?.('button[data-vb]');
    if (v) { e.stopPropagation(); closePlate(); if (v.dataset.vb !== boat) setBoat(v.dataset.vb); return; }
    const b = e.target.closest?.('button[data-lr]'); if (!b) return;
    e.stopPropagation(); openPlate(b);
  });
  led.addEventListener('keydown', (e) => {
    const v = e.target.closest?.('button[data-vb]'); if (!v || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    const all = [...led.querySelectorAll('button[data-vb]:not([hidden])')], o = all[(all.indexOf(v) + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? all.length - 1 : 1)) % all.length];
    e.preventDefault(); e.stopPropagation(); for (const b of all) b.tabIndex = b === o ? 0 : -1; o.focus({ preventScroll: true });
  });
  // a press anywhere else closes the plate (not the rows that open it)
  const onDown = (e) => { if (pl.hidden) return; if (pl.contains(e.target) || led.contains(e.target)) return; closePlate(); };
  doc.addEventListener('pointerdown', onDown, true);
  win.document?.fonts?.load?.("34px 'Velia Script'", 'The real Lake Tahoe, in your browser.')?.catch?.(() => {});
  // the Set sail ring is for a keyboard player: any key sets the flag, a press clears it (the first focus on load shows no ring)
  const onKey = () => root.setAttribute('data-kbd', ''), onPtr = () => root.removeAttribute('data-kbd');
  doc.addEventListener('keydown', onKey, true); doc.addEventListener('pointerdown', onPtr, true);

  // the words: the hidden voyage line keeps the waters, vessel and place (home.js paint); the clock and the wind from 'conditions'
  const text = (sel) => sum?.querySelector(sel)?.textContent?.trim() ?? '';
  function paint() {
    const set = (id, v) => { const el = R(id); if (!el) return; el.hidden = !v; const s = el.querySelector('.v'); if (s.textContent !== v) s.textContent = v; };
    // the vessel: a button per activity offered, the chosen one filled; where Sail alone is offered, Halcyon, a plain label
    { const seg = R('vessel'), one = R('vessel1'), tabs = [...seg.querySelectorAll('[data-vb]')];
      for (const b of tabs) b.hidden = b.dataset.vb !== 'halcyon' && !offers?.(b.dataset.vb);
      const two = tabs.filter((b) => !b.hidden).length > 1;
      seg.hidden = !two; one.hidden = two; one.querySelector('.v').textContent = text('[data-v=vessel]') || 'Halcyon';
      for (const b of tabs) { const on = b.dataset.vb === boat; b.setAttribute('aria-checked', String(on)); if (doc.activeElement?.parentNode !== seg) b.tabIndex = on ? 0 : -1; } }
    const place = text('[data-v=place]') || bp()?.name?.() || '';
    set('place', place);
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
    R('place').setAttribute('aria-label', `Where she starts: ${place}`);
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
  const ro = win.ResizeObserver ? new win.ResizeObserver(() => { fitArt(); if (!pl.hidden) placePlate(); }) : null;
  ro?.observe(card); { const ln = root.querySelector('.lk-links'); if (ln) ro?.observe(ln); }
  const offPick = bp()?.on?.('pick', paint) ?? null, offMoved = bp()?.on?.('moved', paint) ?? null;
  // the clock reads live in the menu (once a second while the panel shows)
  const tick = win.setInterval?.(() => { const s = root.dataset.state; if (s === 'home' || s === 'menu') { paint(); fitArt(); } else closePlate(); }, 1000);   // fitArt too: the panel lays out after it mounts, and the card's own size never changes
  // the keyboard starts on Set sail at the entrance (the panel mounts after the card went live, so home.js's first focus missed it)
  const go = () => root.querySelector('.lk-links .lk-go');
  const focusGo = () => { const g = go(), a = doc.activeElement; if (root.dataset.state !== 'home' || root.dataset.pg || !g || !g.getClientRects().length || g.closest('[inert]')) return; if (!a || a === doc.body || a === doc.documentElement) g.focus({ preventScroll: true }); };
  const so = win.MutationObserver ? new win.MutationObserver(() => win.setTimeout(focusGo, 60)) : null;
  so?.observe(root, { attributes: true, attributeFilter: ['data-state'] });
  win.setTimeout(focusGo, 60);
  paint(); fitArt();
  return {
    el: led, plate: pl, paint, fitArt, get boat() { return boat; }, setBoat,
    escTaken: () => closePlate(true),
    contains: (t) => pl.contains(t),
    dispose() { offDrag?.(); mo?.disconnect(); so?.disconnect(); ro?.disconnect(); win.clearInterval?.(tick); doc.removeEventListener('pointerdown', onDown, true); doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('pointerdown', onPtr, true); offPick?.(); offMoved?.(); tcap?.remove(); root.removeAttribute('data-vessel-own'); for (const [b, t, ti, ad] of words0) { b.textContent = t; if (ti == null) b.removeAttribute('title'); else b.title = ti; if (ad == null) b.removeAttribute('aria-description'); else b.setAttribute('aria-description', ad); } for (const [el, par, nx] of order0.reverse()) { try { par.insertBefore(el, nx && nx.parentNode === par ? nx : null); } catch { /* gone */ } } if (own) led.remove(); pl.remove(); root.removeAttribute('data-art'); root.removeAttribute('data-art-low'); },
  };
}
