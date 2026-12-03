// The panel's float plan (owner, 2026-11-18: "the left side is blank … we need a good, scalable design for the left side card"; the
// pick of renders/panel-scalable option A). On the desktop and tablet panel (mapScreen.js, data-map-card=panel) the voyage line
// becomes a short ledger of rows, one thing a player may change per row, each with its own small mark instead of a label:
//   (the waters)             no row while there is one lake (2026-12-02: the header names the lake; it was a plain label);
//                            WATERS_OPENS brings the Waters row and plate back when a second lake exists
//   [⛵ Sail    ] [~ Tessie          ]   the activity row (2026-12-02; was the vessel row): two 48 px two-line buttons, a mark, the
//   [a 28 ft sloop] [the lake monster ]   name and its line, the chosen one lit amber; a press picks at once (no plate). Where
//                            feature('playTessie') is off (a phone) Halcyon alone, a plain label
//   (Just sail · Cruise · Regatta)   the sub-mode pill (the shared shell's mode picks, moved here and relabelled inside the panel only)
//   ⌖ Off Fannette ›        the start: the Start plate (a pick selects its pin on the map, like a click on it)
//   ◷ 4 Jul · 15:00 · Fair · 16 kn S ›   the conditions (owner, 2026-11-20: one row for the clock, the weather and the wind; a narrow
//                            panel drops the wind's speed, then its word): the conditions plate (Time of day · Weather · Wind)
// The other rows open the same small glass plate beside the panel (owner, 2026-11-20; the plates' words and
// markup are panelPlates.js): Waters, Boat and Start each their own, the clock and weather rows the top bar's three quick picks (Time of
// day, Weather, Wind: one segmented bar each under a caption, the lit part amber). One plate at a time; it closes on Esc, a press
// outside, a second press on its row, or a pick that completes it (waters, boat, start; the conditions stay for more than one pick). Later rows join by data, never by a new screen: an activity row ("Sail · Kayak")
// when a second activity exists, the lake word growing to "Lake Tahoe · Emerald Bay" when a second region opens.
// The panel's art also lives here: the N3 card's gold compass rose (top right) and its lighthouse coast (bottom left, sized to the
// free gap between the page links and the foot, gone when the gap is short), both behind the glass and clear of the text.
//   const plan = mountPanelPlan({ root, services, chart });  plan.paint(), plan.escTaken(), plan.contains(el), plan.dispose()
// showTessie: () => bool, the Tessie cell on the Boat plate (mapScreen.js passes feature('playTessie').on); onBoat(id): a boat picked.
// deepAt(x, z) → m of water: with Tessie picked the Start plate offers only the pins in DEEP_M or more.
// Tessie picked (one way to play, no Swim · Hunt): her caption holds the pill's row (place, time and the button do not move), the
// go button reads Dive in (front.js goWord; Sail is the mode under her); back on Sail the pill returns with the mode lit before; the pick is
// the service 'vesselPick' ({ get(), set(id), mode() }): the play's swap reads it when the card closes and sets it when T swaps.
// services: 'conditions' (v2/ui/sail.js: { hour(), date(), wind(), level(), setLevel(n), levels, weather: { current(), pick(id), rows },
// time: { rows, current(), pick(id) } }), 'birthplace'. Without 'conditions' the two rows stay hidden.
import { shipClock } from '../../../src/ui/shipClock.js';
import { plateHtml, KIND_OF } from './panelPlates.js';
import { PANEL_ON } from './panelCss.js';

const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
const compass8 = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
const ART = '/brand/card/card-art-navy-1.webp';
const ART_MIN_GAP = 64;   // px: under this the lighthouse coast stays away (a short window)
const TIME_NAMES = { golden: 'Golden' };   // the top bar's segment names (topBar.js SEG_NAMES)
export const WATERS_OPENS = false;   // the Waters plate: back when a second lake exists (owner, 2026-11-20)
// each sub-mode's one plain line (the pill cell's title, shown on a long press, and its aria-description; Just sail needs none)
export const SUB_LINES = Object.freeze({ cruise: 'Autopilot and music. Just watch.', regatta: 'Race other boats.', school: 'Learn to sail, step by step.' });
export const PILL_WORDS = Object.freeze({ sail: 'Just sail' });   // the pill's words in the panel (the shell keeps Sail)
export const TESSIE_CAPTION = 'Swims in water 10 m deep or more.';   // her line in the pill's row while she is picked
export const DEEP_M = 10;            // m: the pins Tessie may start from (her behaviours' depth)

const ic = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
export const MARKS = {
  waters: ic('<path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2z"/><path d="M9 4v14M15 6v14"/>'),
  // the activity marks at 20 px (2026-12-02: the old ones read as a warning sign and a chart line): a sloop with a curved main and jib apart
  // from the mast and a rounded hull; Tessie's neck and head over two humps above a wave line
  vessel: ic('<path d="M11 3v14"/><path d="M12.2 4.2c3 2.6 5.2 6.4 5.9 10.8h-5.9z"/><path d="M9.8 6.8c-1.8 2.3-3.2 5.1-3.8 8.2h3.8z"/><path d="M3.5 17.5h17c-.9 2-2.7 3.2-4.8 3.2H8.3c-2.1 0-3.9-1.2-4.8-3.2z"/>'),
  tessie: ic('<path d="M14.6 17c-.1-4 .6-7.8 2.7-10 1-1.1 2.6-1.1 3.4-.1.5.6.2 1.4-.5 1.5l-1.5.3"/><path d="M3.6 17c.6-2.7 2-4.2 3.5-4.2s2.9 1.5 3.5 4.2"/><path d="M10.6 17c.5-1.9 1.4-2.9 2.3-2.9"/><path d="M2 20c1.3 0 2-.8 3.3-.8s2 .8 3.3.8 2-.8 3.3-.8 2 .8 3.3.8 2-.8 3.3-.8 2 .8 3.3.8" stroke-width="1.2" opacity=".6"/>'),
  place: ic('<circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>'),
  time: ic('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
  sky: ic('<path d="M3 8h11a3 3 0 1 0-3-3M3 12h15a3 3 0 1 1-3 3M3 16h7"/>'),
};

const P = `${PANEL_ON} #lk-load:not([data-pg])`;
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
/* the vessel row: Halcyon | Tessie, two buttons in the ledger's slot; the chosen one lit amber (decision D), the other outlined */
${P} .lk-ledger .lr.vs{cursor:default;grid-template-columns:1fr 1fr;column-gap:8px;padding:5px 0}
${P} .lk-ledger .lr.vs:hover{background:none}
${P} .lk-ledger .lr.vs .vb{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:8px;min-height:36px;padding:0 10px;cursor:pointer;border:1px solid rgb(var(--ink3) / .42);border-radius:999px;color:var(--navy);font:400 max(1em,15px)/1 var(--lk-ui);letter-spacing:.02em;white-space:nowrap}
${P} .lk-ledger .lr.vs .vb svg{width:20px;height:20px;margin:0;opacity:.9;flex:none}
${P} .lk-ledger .lr.vs .vb:hover{background:rgb(var(--ink3) / .1)}
${P} .lk-ledger .lr.vs .vb[aria-checked=true]{background:rgb(var(--lk-amber) / .12);border-color:rgb(var(--lk-amber) / .95);color:rgb(var(--lk-amber));font-weight:500}   /* the chosen one lit amber, as Conditions' lit part (the UI audit's decision D: amber for any on/lit choice) */
${P} .lk-ledger .lr.vs .vb:focus-visible{outline:2px solid var(--navy);outline-offset:2px}
html[data-hand=touch] ${P} .lk-ledger .lr.vs .vb{min-height:44px}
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
${P} .lk-card .lk-links .lk-link.lk-tut{display:inline-flex!important}
${P} .lk-card .lk-links .lk-link[data-go=settings]{order:1}
${P} .lk-card .lk-links .lk-link[data-go=settings]::before{content:none!important}
${P} .lk-card .lk-links .lk-link[data-go=keys]{order:2}
${P} .lk-card .lk-links .lk-link.lk-tut{order:3}
${P} .lk-card .lk-links .lk-link[data-go=logbook]{order:4}
${P} .lk-card .lk-links .lk-link[data-go=logbook]::before,${P} .lk-card .lk-links .lk-link[data-go=keys]::before,${P} .lk-card .lk-links .lk-link.lk-tut::before{content:''!important}
${P} .lk-card .lk-links .lk-link:not(.lk-go){font-size:15px!important;letter-spacing:.05em!important;padding-left:0!important;padding-right:0!important;white-space:nowrap;min-height:40px!important;height:40px!important}
${P} .lk-card .lk-links .lk-link:not(.lk-go)::before{left:calc(var(--xg,18px) / -2)!important}
html[data-hand=touch] ${P} .lk-card .lk-links .lk-link:not(.lk-go){min-height:44px!important;height:44px!important}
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
${P} .lk-card .lk-pick{border-radius:999px!important;box-shadow:none!important;border:0!important}
${P} .lk-card .lk-pick[aria-checked=true]{background:rgb(var(--lk-amber) / .12)!important;box-shadow:inset 0 0 0 1px rgb(var(--lk-amber) / .95)!important;color:rgb(var(--lk-amber))!important;font-weight:500}   /* the mode chosen: lit amber, as Conditions' lit part (decision D) */
${P} .lk-card .lk-pick[aria-checked=true]::before{content:none!important}
/* the activity menu (2026-12-02: the sub-mode row no longer sits right-shifted; room for more activities): one grid, one set of edges.
   Every row of the card shares the content box's left and right edges: the activity grid, the sub-mode pill, the
   start and the conditions. The activities are a two-column grid of 48 px two-line buttons (Sail / a 28 ft sloop, Tessie / the lake
   monster); a third and fourth activity wrap to a second row of the same grid (kayak, glider later), never a narrower button. The
   sub-mode pill (Just sail · Cruise · Regatta) runs the grid's full width in three equal thirds, 6 px under it. One amber for the
   selected at every level, a 2 px cream focus ring (never amber). */
${P} .lk-ledger{display:contents}
${P} .lk-ledger .lr[data-lr=waters]{order:3;margin-top:18px}
${P} .lk-ledger .lr.vs:first-child{margin-top:11px}   /* no waters row (one lake): the grid's buttons sit 18 px under the header (11 + the row's 1 px rule and 6 px padding) */
${P} .lk-ledger .lr[data-lr=vessel],${P} .lk-ledger .lr[data-lr=vessel1]{order:4}
${P} .lk-sheet .lk-row.plan{order:5;display:block!important;margin:0 0 8px!important;padding:0!important;position:relative;min-height:36px;width:100%}
${P} .lk-sheet .lk-row.plan > .k,${P} .lk-sheet .lk-row.plan > .ch{display:none!important}
${P} .lk-ledger .lr[data-lr=place]{order:6}
${P} .lk-ledger .lr[data-lr=cond]{order:7}
${P} .lk-ledger .lr.vs{align-items:stretch;grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-auto-rows:48px;column-gap:6px;row-gap:6px;padding:6px 0}
${P} .lk-ledger .lr.vs .vb,${P} .lk-ledger .lr.vs .vb[data-vb=tessie]{display:grid;grid-template-columns:20px 1fr;grid-template-rows:auto auto;column-gap:6px;row-gap:2px;align-content:center;justify-content:stretch;height:48px;min-height:48px;padding:0 6px 0 9px;border-radius:12px;text-align:left}
${P} .lk-ledger .lr.vs .vb svg,${P} .lk-ledger .lr.vs .vb[data-vb=tessie] svg{grid-row:1;grid-column:1;width:20px;height:20px;stroke-width:1.7;opacity:.94;align-self:center}
${P} .lk-ledger .lr.vs .vb .nm{display:contents}
${P} .lk-ledger .lr.vs .vb .nm b{grid-row:1;grid-column:2;font:inherit;font-size:15px;line-height:18px;opacity:.94}
${P} .lk-ledger .lr.vs .vb small{grid-row:2;grid-column:1 / 3;font:400 14px/18px var(--lk-ui);letter-spacing:0;opacity:.8;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${P} .lk-ledger .lr.vs .vb[aria-checked=true] .nm b,${P} .lk-ledger .lr.vs .vb[aria-checked=true] small{opacity:1;color:rgb(var(--lk-amber))}
${P} .lk-ledger .lr.vs .vb:focus-visible,${P} .lk-ledger .lr:focus-visible,${P} .lk-card .lk-pick:focus-visible,${P} .lk-card .lk-go:focus-visible{outline:2px solid rgb(var(--lk-cream))!important;outline-offset:2px!important}
${P} .lk-sheet .lk-row.plan .v.picks{display:flex!important;align-items:stretch!important;gap:0;box-sizing:border-box;width:100%!important;max-width:100%;height:36px!important;margin:0!important;padding:3px!important}
${P} .lk-sheet .lk-row.plan .lk-pick{flex:1 1 0;min-width:0;display:flex!important;align-items:center;justify-content:center;min-height:0!important;height:auto!important;margin:0!important;padding:0!important;font-size:14px!important;line-height:1!important;border-left:0!important}
html[data-hand=touch] ${P} .lk-sheet .lk-row.plan .v.picks{height:44px!important}
${P} .lk-sheet .lk-row.plan .lk-sep{display:none!important}
/* Tessie: the pill's row keeps its height and holds her caption, so place, time and the button do not move */
${P}[data-vessel-tessie] .lk-sheet .lk-row.plan{display:block!important}
${P}[data-vessel-tessie] .lk-sheet .lk-row.plan > :not(.tcap){visibility:hidden}
${P} .lk-sheet .lk-row.plan > .tcap{display:none;position:absolute;left:0;top:50%;transform:translateY(-50%);margin:0;font:400 15px/1.2 var(--lk-ui);color:var(--navy);opacity:.84;white-space:nowrap}
${P}[data-vessel-tessie] .lk-sheet .lk-row.plan > .tcap{display:block}
/* the header (2026-12-02): one lockup, VELIA over LAKE TAHOE SIM, both in Jost's
   tracked capitals on one left edge; the script hero and its wave leave the card (they stay on the loading screen, the share card and
   the site). The caps line is tracked so its ink ends near VELIA's last letter: one block, not two lines. */
${P} .lk-hero{display:block!important;margin:8px 0 0!important}
${P} .lk-hero .hs1,${P} .lk-hero .hw{display:none!important}
${P} .lk-hero .hs2{display:block;margin:0;font-size:calc(var(--lk-panel) * .039);letter-spacing:.3em;opacity:.92}
#lk-load .lk-cond{position:absolute;z-index:5;left:calc(var(--lk-panel-px,330px) + 10px);top:var(--lk-cond-y,200px);width:300px;box-sizing:border-box;padding:12px;display:flex;flex-direction:column;gap:10px;
  background:var(--lk-glass-dense);-webkit-backdrop-filter:var(--lk-glass-blur);backdrop-filter:var(--lk-glass-blur);border:1px solid var(--lk-glass-edge);border-radius:14px;box-shadow:0 8px 28px rgb(var(--lk-shade) / .45);
  color:var(--lk-ink);pointer-events:auto;font:400 15px/1 var(--lk-ui);animation:lk-condin .24s cubic-bezier(.2,0,0,1) both}
#lk-load .lk-cond[hidden]{display:none}
#lk-load[data-pg] .lk-livechart .lkc-fact{visibility:hidden}   /* a page open (Setup, Keys, Tutorial, About): the map is its backdrop; its fact line sat over the wide pages' edge and the scale (2026-12-02) */
@keyframes lk-condin{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}
#lk-load .lk-cond .seg{display:flex;border:1px solid rgb(var(--lk-cream) / .4);border-radius:10px;overflow:hidden}
#lk-load .lk-cond .seg button{all:unset;box-sizing:border-box;flex:1 1 0;display:flex;align-items:center;justify-content:center;min-height:36px;padding:0 4px;cursor:pointer;font:400 15px/1 var(--lk-ui);color:var(--lk-ink);white-space:nowrap}
#lk-load .lk-cond .seg button + button{border-left:1px solid rgb(var(--lk-cream) / .3)}
#lk-load .lk-cond .seg button:hover{background:rgb(var(--lk-cream) / .1)}
#lk-load .lk-cond .seg button:focus-visible{outline:2px solid rgb(var(--lk-cream));outline-offset:-3px}
#lk-load .lk-cond .seg button[aria-checked=true]{color:rgb(var(--lk-amber));background:rgb(var(--lk-amber) / .12);box-shadow:inset 0 0 0 1px rgb(var(--lk-amber) / .95);font-weight:500}
#lk-load[data-help] .pg[data-page=keys] .tabs{gap:.1em}#lk-load[data-help] .pg[data-page=keys] .tabs .tab{padding:0 .5em;letter-spacing:.02em}   /* five tabs where Tessie is playable: they keep clear of the page's title */
#lk-load .lk-cond .seg button[disabled]{cursor:not-allowed;opacity:.5}
html[data-hand=touch] #lk-load .lk-cond .seg button{min-height:44px}
html[data-hand=touch] ${P} .lk-ledger .lr{min-height:44px}
/* the route (owner, 2026-12-01, map-app-like): in the menu, while a route exists, its stops in the ledger, each with an x, and Sail route
   (while planned) and Clear route; the chart's cards add and change stops, this list shows and trims them */
${P} .lk-route{display:flex;flex-direction:column;gap:2px;margin:8px 0 0;padding:8px 0 0;border-top:1px solid rgb(var(--ink3) / .14);color:var(--navy);font:400 15px/1.2 var(--lk-ui);pointer-events:auto}
${P} .lk-route[hidden]{display:none}
${P} .lk-route .rh{display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin:0 0 4px;font-weight:500;letter-spacing:.02em}
${P} .lk-route .rh .rs{font-weight:400;font-size:14px;opacity:.75;font-variant-numeric:tabular-nums;white-space:nowrap}
${P} .lk-route ol{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;max-height:150px;overflow-y:auto}
${P} .lk-route li{display:grid;grid-template-columns:22px 1fr auto 32px;align-items:center;column-gap:8px;min-height:32px}
${P} .lk-route li .n{display:flex;align-items:center;justify-content:center;width:18px;height:18px;border:1.2px solid currentColor;border-radius:50%;font:500 11px/1 var(--lk-ui);font-style:normal}
${P} .lk-route li .v{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
${P} .lk-route li .d{font-size:14px;opacity:.75;font-variant-numeric:tabular-nums;white-space:nowrap}
${P} .lk-route li.past{opacity:.45}
${P} .lk-route li .x{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;cursor:pointer;font:400 20px/1 var(--lk-ui);opacity:.7}
${P} .lk-route li .x:hover{opacity:1;background:rgb(var(--ink3) / .1)}
${P} .lk-route .rb{display:flex;gap:8px;margin:6px 0 0}
${P} .lk-route .rb button{all:unset;box-sizing:border-box;flex:1 1 0;display:flex;align-items:center;justify-content:center;min-height:34px;padding:0 10px;cursor:pointer;border:1px solid rgb(var(--ink3) / .42);border-radius:999px;font:400 15px/1 var(--lk-ui);white-space:nowrap}
${P} .lk-route .rb button:hover{background:rgb(var(--ink3) / .1)}
${P} .lk-route .rb button.go{background:var(--navy);border-color:var(--navy);color:var(--paper);font-weight:500}
${P} .lk-route .rb button.go:hover{background:var(--navy2)}
${P} .lk-route :is(.x,.rb button):focus-visible{outline:2px solid var(--navy);outline-offset:2px}
html[data-hand=touch] ${P} .lk-route li .x{width:44px;height:44px}
html[data-hand=touch] ${P} .lk-route .rb button{min-height:44px}
${P} .lk-card{container:lk-panel / inline-size}
@container lk-panel (max-width:320px){${P} .lk-card .lk-links .lk-link:not(.lk-go){font-size:14px!important;letter-spacing:.02em!important}}   /* the narrowest panel (300 px): the four extras keep one row with air round the ticks */
@media (prefers-reduced-motion:reduce){#lk-load .lk-cond{animation:none}}`;

// the ledger's markup, one source for the page's first paint (tools/loading_shell.py) and the mount: the activity row (Sail lit, its tab
// stop), the phone's plain boat label (hidden), the start and the conditions. place and cond: the rows' first words (paint() sets the live ones)
export function ledgerHtml({ place = '', cond = '' } = {}) {
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const POP = ' aria-haspopup="true" aria-expanded="false" aria-controls="lk-cond"';
  const row = (id, label, v = '') => `<button class="lr" type="button" data-lr="${id}" aria-label="${label}"${POP}${v ? '' : ' hidden'}>${MARKS[id === 'cond' ? 'time' : id]}<span class="v">${esc(v)}</span><i class="ch" aria-hidden="true">›</i></button>`;
  // the vessel: a radio group of two buttons (one tab stop, ← → move, Space or Enter picks); a phone: Halcyon, a plain label
  const vb = (id, name, sub, on) => `<button type="button" class="vb" role="radio" data-vb="${id}" aria-label="${name}, ${sub}" aria-checked="${on}" tabindex="${on ? 0 : -1}">${MARKS[id === 'tessie' ? 'tessie' : 'vessel']}<span class="nm"><b>${name}</b><small>${sub}</small></span></button>`;
  const vessel = `<div class="lr vs" data-lr="vessel" role="radiogroup" aria-label="Activity">${vb('halcyon', 'Sail', 'a 28 ft sloop', true)}${vb('tessie', 'Tessie', 'the lake monster', false)}</div><div class="lr lbl" data-lr="vessel1" role="note" aria-label="Boat" hidden>${MARKS.vessel}<span class="v"></span><i aria-hidden="true"></i></div>`;
  return `<div class="lk-ledger" role="group" aria-label="Voyage">${WATERS_OPENS ? row('waters', 'Waters') : ''}${vessel}${row('place', 'Where she starts', place)}${row('cond', 'Conditions', cond)}</div>`;
}

export function mountPanelPlan({ root, services, chart = null, showTessie = () => false, onBoat = null, onLens = null, deepAt = null, route = null, boatAt = null, doc = root?.getRootNode?.() ?? globalThis.document } = {}) {
  if (!root) return null;
  const card = root.querySelector('.lk-card'), plan = root.querySelector('.lk-plan'), sum = root.querySelector('.lk-sum');
  if (!card || !plan) return null;
  const cond = () => services?.get?.('conditions') ?? null;
  const bp = () => services?.get?.('birthplace') ?? null;
  const win = doc.defaultView ?? globalThis;

  // the ledger, before the mode row (the voyage line stays in the DOM for v1's page code and the phone, hidden on the panel)
  // the page's first paint carries the ledger already (tools/loading_shell.py writes ledgerHtml into v2/index.html): it is taken as it is
  const IDS = WATERS_OPENS ? ['waters', 'place', 'cond'] : ['place', 'cond'];
  const pill = plan.querySelector('.lk-row.plan');
  let led = plan.querySelector(':scope > .lk-ledger');
  const own = !led;   // drawn here (a page without the first paint's ledger): dispose() takes it away again
  if (own) {
    const box = doc.createElement('div'); box.innerHTML = ledgerHtml(); led = box.firstElementChild;
    plan.insertBefore(led, pill);
  }
  const R = (id) => led.querySelector(`[data-lr=${id}]`);
  // the DOM in the drawn order (2026-12-02), so Tab and the arrows walk what the eye reads: the activity row, the sub-mode pill (Just sail
  // first), the start, the conditions; the links row Setup · Keys · Tutorial · Logbook. dispose() puts the shared shell's order back.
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
  const tcap = pill ? doc.createElement('p') : null;
  if (tcap) { tcap.className = 'tcap'; tcap.textContent = TESSIE_CAPTION; pill.appendChild(tcap); }
  { const links = root.querySelector('.lk-card .lk-links'), at = links?.querySelector(':scope > .lk-foot') ?? null;   // after the go button and the (hidden) Chart, before the foot
    for (const sel of ['[data-go=settings]', '[data-go=keys]', '.lk-tut', '[data-go=logbook]']) { const el = links?.querySelector(`:scope > ${sel}`); if (el && el !== at) moveTo(el, links, at); } }   // each in front of the same anchor: Setup, Keys, Tutorial, Logbook

  // the route list (menu only, while a route exists): route() → { pts, active, leg } | null (sail.js's chart source); the actions are
  // the chart target's (sail.js: removeStop, sailRoute, endRoute)
  const rte = doc.createElement('div'); rte.className = 'lk-route'; rte.hidden = true; rte.setAttribute('role', 'group'); rte.setAttribute('aria-label', 'Route');
  rte.innerHTML = '<div class="rh"><span>Route</span><span class="rs"></span></div><ol></ol><div class="rb"><button type="button" class="go" data-ra="go">Sail route</button><button type="button" data-ra="clear">Clear route</button></div>';
  led.appendChild(rte);
  let rteKey = '';
  const nm = (m) => { const n = m / 1852; return `${n.toFixed(n < 10 ? 2 : 1)} nm`; };
  function paintRoute() {
    let rt = null; try { rt = root.dataset.state === 'menu' ? route?.() ?? null : null; } catch { rt = null; }
    const pts = rt?.pts ?? [];
    rte.hidden = !pts.length;
    if (!pts.length) { rteKey = ''; return; }
    const from = rt.active ? Math.max(0, rt.leg ?? 0) : 0, b = boatAt?.() ?? null;
    let prev = b && Number.isFinite(b.x) ? b : null, total = 0;
    const rows = pts.map((p, i) => {
      const past = i < from, d = !past && prev ? Math.hypot(p.x - prev.x, p.z - prev.z) : null;
      if (!past) { if (d != null) total += d; prev = p; }
      return { i, past, name: p.name || (i === pts.length - 1 ? 'Destination' : `Stop ${i + 1}`), d: d == null ? '' : nm(d) };
    });
    const key = JSON.stringify([rows, !!rt.active, total.toFixed(0)]);
    if (key === rteKey) return;
    rteKey = key;
    const stops = pts.length - 1 - from;
    rte.querySelector('.rs').textContent = [stops > 0 ? `${stops} stop${stops > 1 ? 's' : ''}` : '', total ? nm(total) : ''].filter(Boolean).join(' \u00b7 ');
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    rte.querySelector('ol').innerHTML = rows.map((r) => `<li${r.past ? ' class="past"' : ''}><i class="n">${r.i + 1}</i><span class="v">${esc(r.name)}</span><span class="d">${r.d}</span>${r.past ? '<span></span>' : `<button type="button" class="x" data-ri="${r.i}" aria-label="Remove ${esc(r.name)}">\u00d7</button>`}</li>`).join('');
    rte.querySelector('[data-ra=go]').hidden = !!rt.active;
  }
  rte.addEventListener('click', async (e) => {
    const t = e.target.closest?.('button'); if (!t) return;
    const ct = services?.get?.('chartTarget'); if (!ct) return;
    if (t.dataset.ri != null) await ct.removeStop?.(+t.dataset.ri);
    else if (t.dataset.ra === 'go') await ct.sailRoute?.();
    else if (t.dataset.ra === 'clear') await ct.endRoute?.();
    rteKey = ''; paintRoute();
  });

  // the side plate: one element, rebuilt for the row that opens it (waters · boat · start · conditions)
  const pl = doc.createElement('div'); pl.className = 'lk-cond'; pl.id = 'lk-cond'; pl.hidden = true; pl.setAttribute('role', 'group'); pl.setAttribute('aria-label', 'Conditions');
  root.appendChild(pl);
  let opener = null, boat = 'halcyon', modeBefore = null;   // modeBefore: the mode lit when Tessie was picked (back on the Halcyon)
  const deepOk = (r) => !deepAt || !(Number.isFinite(r.x)) || deepAt(r.x, r.z) >= DEEP_M;
  const LABEL = { waters: 'Waters', boat: 'Boat', start: 'Start', cond: 'Conditions' };
  function buildPlate(k) {
    const c = cond();
    const d = { tessie: !!showTessie?.(), births: (bp()?.list?.() ?? []).filter((r) => !r.locked).map((r) => ({ id: r.id, name: r.name, mark: r.mark ?? '', disabled: boat === 'tessie' && !deepOk(r) })) };
    if (k === 'cond') {
      if (!c) return false;
      d.times = (c.time?.rows ?? []).filter((r) => r.id !== 'fireworks').map((r) => ({ id: r.id, name: TIME_NAMES[r.id] ?? r.name }));
      d.weather = c.weather?.rows ?? [];
      d.levels = (c.levels ?? []).map((l, i) => ({ id: String(i + 1), name: l.name }));
    }
    if (k === 'start' && !d.births.length) return false;
    pl.innerHTML = plateHtml(k, d); pl.dataset.kind = k; pl.setAttribute('aria-label', LABEL[k]);
    return true;
  }
  function paintPlate() {
    if (pl.hidden) return;
    const c = cond(), s = bp();
    const now = { time: c?.time?.current?.() ?? null, weather: c?.weather?.current?.() ?? null, wind: String(c?.level?.() ?? ''), waters: 'emerald', boat, start: s ? (s.current ?? (s.chosen)) : null };
    for (const b of pl.querySelectorAll('[data-pc]')) { const [k, id] = b.dataset.pc.split(':'); b.setAttribute('aria-checked', String(now[k] === id)); }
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
    opener = btn; pl.hidden = false;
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
    const [k, id] = b.dataset.pc.split(':'), c = cond();
    if (k === 'waters') { closePlate(true); return; }   // Emerald Bay is the one lake (the greyed cell is disabled)
    if (k === 'start') { closePlate(false); pickStart(id); return; }
    if (!c) return;
    if (k === 'time') c.time?.pick?.(id);
    else if (k === 'weather') c.weather?.pick?.(id);
    else if (k === 'wind') c.setLevel?.(+id);
    setTimeout(() => { paintPlate(); paint(); }, 30);
  });

  // the boat picked: Tessie reads Dive in, no mode pill, her deep pins only; the pick is the service 'vesselPick'
  function setBoat(id, { quiet = false } = {}) {
    if (id === 'tessie' && !showTessie?.()) id = 'halcyon';
    boat = id;
    const was = root.hasAttribute('data-vessel-tessie');
    root.toggleAttribute('data-vessel-tessie', boat === 'tessie');
    if (!quiet && boat !== 'tessie' && was && modeBefore && root.dataset.state === 'home') { root.querySelector(`.lk-pick[data-mode=${modeBefore}]:not([aria-checked=true])`)?.click?.(); modeBefore = null; }   // the remembered mode lit again
    if (!quiet && boat === 'tessie' && root.dataset.state === 'home') {
      // Dive in starts Sail as her (Sail selected under the hidden pill, the mode lit before kept for the way back); a shallow pin moves to her water
      if (!was) modeBefore = root.querySelector('.lk-pick[aria-checked=true]')?.dataset.mode ?? null;
      root.querySelector('.lk-pick[data-mode=sail]:not([aria-checked=true])')?.click?.();
      const s = bp(), cur = s?.list?.().find((r) => r.id === (s.current ?? s.chosen));
      if (s && cur && !deepOk(cur)) { const deep = s.list().find((r) => !r.locked && deepOk(r)); if (deep) pickStart(deep.id); }
    }
    paint();
    services?.get?.('menu')?.paint?.();   // the go button's word follows the pick (Dive in)
    onLens?.(boat, { quiet });   // the chart's lens follows the activity (mapScreen.js: the glide to its frame)
  }
  services?.provide?.('vesselPick', { get: () => boat, set: (id, o) => setBoat(id, o) });
  // Dive in at the entrance: Sail is the mode under her (selected first, then the go button's own press starts it)
  const goBtn = root.querySelector('.lk-links .lk-go');
  goBtn?.addEventListener('click', () => { if (boat === 'tessie' && root.dataset.state === 'home') root.querySelector('.lk-pick[data-mode=sail]:not([aria-checked=true])')?.click?.(); }, true);

  // a row opens (or closes) its plate; the rows carry no page link any more (the waters choice lives in its plate); the vessel's two
  // buttons pick at once (setBoat and onBoat, as the old plate's pick)
  led.addEventListener('click', (e) => {
    const v = e.target.closest?.('button[data-vb]');
    if (v) { e.stopPropagation(); closePlate(); if (v.dataset.vb !== boat) { setBoat(v.dataset.vb); onBoat?.(boat); } return; }
    const b = e.target.closest?.('button[data-lr]'); if (!b) return;
    e.stopPropagation(); openPlate(b);
  });
  led.addEventListener('keydown', (e) => {
    const v = e.target.closest?.('button[data-vb]'); if (!v || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    const all = [...led.querySelectorAll('button[data-vb]')], o = all[(all.indexOf(v) + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? all.length - 1 : 1)) % all.length];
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
    if (WATERS_OPENS) set('waters', text('[data-v=waters]'));
    // the vessel: the two buttons where Tessie may be played, the chosen one filled; else Halcyon, a plain label
    { const two = !!showTessie?.(), seg = R('vessel'), one = R('vessel1');
      seg.hidden = !two; one.hidden = two; one.querySelector('.v').textContent = text('[data-v=vessel]') || 'Halcyon';
      for (const b of seg.querySelectorAll('[data-vb]')) { const on = b.dataset.vb === boat; b.setAttribute('aria-checked', String(on)); if (doc.activeElement?.parentNode !== seg) b.tabIndex = on ? 0 : -1; } }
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
    paintRoute();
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
  const tick = win.setInterval?.(() => { const s = root.dataset.state; if (s === 'home' || s === 'menu') { paint(); fitArt(); } else { closePlate(); paintRoute(); } }, 1000);   // fitArt too: the panel lays out after it mounts, and the card's own size never changes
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
    dispose() { mo?.disconnect(); so?.disconnect(); ro?.disconnect(); win.clearInterval?.(tick); doc.removeEventListener('pointerdown', onDown, true); doc.removeEventListener('keydown', onKey, true); doc.removeEventListener('pointerdown', onPtr, true); offPick?.(); offMoved?.(); tcap?.remove(); for (const [b, t, ti, ad] of words0) { b.textContent = t; if (ti == null) b.removeAttribute('title'); else b.title = ti; if (ad == null) b.removeAttribute('aria-description'); else b.setAttribute('aria-description', ad); } for (const [el, par, nx] of order0.reverse()) { try { par.insertBefore(el, nx && nx.parentNode === par ? nx : null); } catch { /* gone */ } } if (own) led.remove(); else rte.remove(); pl.remove(); root.removeAttribute('data-art'); root.removeAttribute('data-art-low'); },
  };
}
