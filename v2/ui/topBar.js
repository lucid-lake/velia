// The new top bar (owner, 2026-11-15), the default since the owner's OK (2026-11-15)
// for one release. It re-lays v1's bar
// (src/ui/viewSwitch.js, frozen) from the v2 side, as v2 patches v1 elsewhere: the same buttons and menus, moved and parked, never
// rewritten. Five things, left to right, by how often a player reaches for them:
//   Sail     Menu · Full · Photo │ ⛵ Sail ▾ │ ⎈ Just sail ▾ │ 📷 Chase ▾ │ Conditions   (the activity: ui/activityWheel.js; the camera: Chase · Helm · Action)
//   Cruise   Menu · Full · Photo │ ⛵ Sail ▾ │ ◎ Cruise ▾ │ 📷 Auto ▾ │ Conditions   (Auto · Cinematic · Chase · Helm · Action; Photo: a clean frame, as Full
//            an icon and its word; in Sail too; none on a phone: src/core/features.js 'photo')
//   Glider   Menu · Full · Photo │ ✈ Glider ▾ │ ✈ Hang glider ▾ │ 📷 Chase ▾ │ Conditions   (the craft in the sub-mode's place: the craft flown; its menu
//            the crafts, ui/crafts.js order, the one flown lit)
// The activity, the sub-mode, the craft and the camera are one kind of control (ui/barPick.js): a glyph, the current pick on a cream pill,
// a ▾, in one bordered group; a press opens the bar's menu of the others under it.
// The sub-mode switches in place (v2/ui/modeSwitch.js swap); in a race it is not shown.
// Parked (in the DOM, hidden, their keys and code untouched): Setup (the Menu card's Setup row), Music, Wind, Weather, the clock (all in
// the Conditions sheet now), Take the helm (the Menu card's Sail, A / D, the ` key) and the Locker (its rows: Chart on the bar, Glasses
// on B, Photo on the bar, VHF in the sheet's Sound row, Logbook on the Menu card).
// The Conditions pill reads the world now, sky → water → ear ("18:50 ☁ · 16 kn S · ♪": the time, the weather beside it, the wind, the
// note only while music plays; no caret: the whole pill is the button) and opens one sheet in the same order, drawn as the chart is
// (navy paper, cream ink, hairlines; the drawings are ui/chart/condChart.js, shared with the home card's conditions plate):
// Time of day (the engraved sun arc: its four marks Dawn · Midday · Golden · Night, the fireworks' starburst at the show's hour, the moon
// pair Tonight's moon · Full moon at the night end; drag anywhere in five-minute steps), Weather (three engraved symbols),
// Wind (the rose with the wind's arrow, four Beaufort feathers), Sound (mute, play / pause, next as round buttons, the volume on a
// hairline; Cruise's VHF a round button with a pip). Each header shows its value on the right. Every control calls the same api the old
// buttons called.
//
//   const bar = mountTopBar(viewSwitch, { mode: 'sail', chart: { go, lit }, hour, date, wind: () => ({ kn, fromDeg }), windPick,
//                                         weather, clockMenu, music: () => player, radio: { on, toggle } | null, photo: { go } | null });
//   bar.update(dt) (wrapped into viewSwitch.update); bar.open() / bar.close() / bar.isOpen; bar.dispose()
// Pure parts (condWords, compass8, fwMark): v2/tests/top-bar.test.mjs; the page: v2/tests/pages/topBar.page.mjs.
import { WEATHER_ICONS, WIND_LEVELS } from '../../src/ui/viewSwitch.js';
import { MODE_NAMES } from '../../src/modes/rows.js';
import { grpHtml, paintGrp, pickMenu, barCloser } from './barPick.js';
import { skyHtml, weatherHtml, windHtml, drawSky, drawRose, iconSvg, COND_CSS } from './chart/condChart.js';
import { ICONS } from '../../src/ui/toolDock.js';
import { sharedTips } from '../../src/ui/tips.js';
import { bindTimeArc, STEP_MIN } from './timeScrub.js';
import { minuteOfDay, shipClock } from '../../src/ui/shipClock.js';
import { setTouchLine, setHintLine } from '../../src/ui/controlsHint.js';
import { SHOW_START_HOUR } from '../../src/features/timeRows.js';
import { pageFocus } from '../../src/ui/focusStack.js';

export const BAR_ORDER = { sail: ['menu', 'fullscreen', 'photo', 'act', 'mode', 'views', 'cond'], cruise: ['menu', 'fullscreen', 'photo', 'act', 'mode', 'views', 'cond'] };
export const PARKED = ['settings', 'sound', 'wind', 'weather', 'clock', 'take', 'locker'];
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compass8 = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
// the pill's words: the time (always), then the wind as a sailor says it ("15 kn SW": the speed and where it blows from)
export function condWords({ hour, date = null, kn = null, fromDeg = null } = {}) {
  const time = Number.isFinite(hour) ? shipClock({ hour, date }).time : '';
  const wind = Number.isFinite(kn) ? `${Math.round(kn)} kn${Number.isFinite(fromDeg) ? ` ${compass8(fromDeg)}` : ''}` : '';
  return { time, wind, label: `Conditions · ${[time, wind].filter(Boolean).join(' · ')}` };
}
// the fireworks' mark on the sun arc: the show's clock time and its words
export function fwMark(hour = SHOW_START_HOUR) {
  const m = Math.round(hour * 60), time = `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
  return { hour, time, label: `Fireworks ${time}` };
}

const svg = (ic, cls = '') => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24" aria-hidden="true">${ic}</svg>`;
// the sub-modes a bar switches in place, [[id, word, icon]]: the home first (Just sail: the helm's wheel, you sail her), then its swap
// partner (Cruise: the autopilot's compass card, its lubber line on the course it holds); home, other: mode ids (other null: none)
const AUTOPILOT = '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v3M12 17.5v3M3.5 12h3M17.5 12h3"/><path d="M12 8.2l2.4 6.3L12 13.2l-2.4 1.3Z"/>';
export const subRows = (home, other) => [[home, 'Just sail', ICONS.helm], ...(other ? [[other, MODE_NAMES.find((r) => r.id === other)?.label ?? other, AUTOPILOT]] : [])];
const NOTE = '<path d="M9 18V6l10-2v12"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="16" r="2.5"/>';
// the sound row's icons, in the layer icons' hand (a 20-unit drawing; condChart.js iconSvg scales it to the 24 px grid)
const SI = { play: '<path d="M6.8 4.4v11.2L15.8 10Z"/>', pause: '<path d="M7.2 4.6v10.8M12.8 4.6v10.8"/>', next: '<path d="M4.8 4.6v10.8l7.6-5.4ZM15.2 4.6v10.8"/>',
  vol: '<path d="M3.4 8h2.8l3.8-3.3v10.6L6.2 12H3.4Z"/><path d="M12.8 7.6a3.4 3.4 0 0 1 0 4.8M14.8 5.6a6.2 6.2 0 0 1 0 8.8"/>',
  mute: '<path d="M3.4 8h2.8l3.8-3.3v10.6L6.2 12H3.4Z"/><path d="M13 8l3.6 4M16.6 8 13 12"/>',
  radio: '<path d="M5.4 7.6 14.6 3.6"/><rect x="3.4" y="7.6" width="13.2" height="9" rx="1.6"/><circle cx="12.6" cy="12.1" r="2.1"/><path d="M5.8 10.6h3.2M5.8 13.6h3.2"/>' };

const CSS = `
.lk-view .nb-park{display:none!important}
/* an upright phone's two circles stand under the bar's foot, notch included (tokens.css put them at a fixed 66 px, so on a phone with a
   top inset the bar slid down over them; v1's helmStation sets these from its layout, v2's station does not) */
:root[data-screen~=portrait]:where([data-screen~=compact]).lk-cpanel .lk-chart .small{top:var(--lk-chart-t,var(--lk-cap-top,66px))}
:root[data-screen~=portrait]:where([data-screen~=compact]).lk-cpanel .lk-cv{top:var(--lk-dial-t,var(--lk-cap-top,66px))}
:root[data-screen~=portrait]:where([data-screen~=compact]).lk-cpanel .lk-hint{top:calc(var(--lk-circ-b,calc(var(--lk-cap-top,66px) + 114px)) + 8px)}   /* the skipper's line under them (180 px with no inset, as before) */
.lk-view.nb.sheet{z-index:var(--lk-z-page,12)}   /* the open sheet sits over the phone's trim and dock buttons */
.lk-view.nb .xt[data-x=cond]{gap:.45em;padding:0 .8em;background:rgb(255 255 255 / .08);box-shadow:inset 0 0 0 var(--lk-line) rgb(255 255 255 / .22)}
.lk-view.nb .xt[data-x=cond]:hover,.lk-view.nb .xt[data-x=cond][aria-expanded=true]{background:rgb(255 255 255 / .16)}
.lk-view.nb .xt[data-x=cond] .ct{font-weight:inherit;font-variant-numeric:tabular-nums}
.lk-view.nb .xt[data-x=cond] .w{font-variant-numeric:tabular-nums;opacity:.9;min-width:4.6em}
.lk-view.nb .xt[data-x=cond] .ns{display:inline-flex;align-items:center;gap:.45em;opacity:.9}
.lk-view.nb .xt[data-x=cond] .ns[hidden]{display:none}
.lk-view.nb .xt[data-x=cond] .nt{width:round(1.05em,1px);height:round(1.05em,1px)}
.lk-view.nb .xt[data-x=mode][hidden],.lk-view.nb .xt[data-x=craft][hidden],.lk-view.nb .dv[hidden]{display:none!important}
/* the grouped controls (the camera ▾, the activity, the sub-mode, the craft: ui/barPick.js): one rounded track led by a glyph, the current
   pick on a cream pill, a ▾; a press opens its menu (a radiogroup pill, .pill.cam, takes the same track with a sliding thumb) */
.lk-view.nb .pill.cam,.lk-view.nb .xt.grp{position:relative;display:inline-flex;align-items:center;gap:0;padding:3px 3px 3px 0;border-radius:999px;background:rgb(255 255 255 / .07);box-shadow:inset 0 0 0 var(--lk-line,1px) rgb(255 255 255 / .28)}
.lk-view.nb .pill.cam .ci,.lk-view.nb .xt.grp .ci{display:inline-flex;align-items:center;padding:0 .45em 0 .7em;opacity:.8}
.lk-view.nb .pill.cam .ci svg,.lk-view.nb .xt.grp .ci svg{width:1.05em;height:1.05em;fill:none;stroke:currentColor;stroke-width:1.7px;stroke-linecap:round;stroke-linejoin:round}
.lk-view.nb .pill.cam .thumb{position:absolute;top:3px;bottom:3px;left:0;width:0;border-radius:999px;background:var(--lk-chrome-ink);transition:transform .18s cubic-bezier(.2,0,0,1),width .18s cubic-bezier(.2,0,0,1);pointer-events:none}
.lk-view.nb .pill.cam .seg{position:relative;z-index:1;background:none!important;box-shadow:none!important;opacity:1;border-radius:999px;padding:0 .8em;transition:color .18s}
.lk-view.nb .pill.cam .seg svg{display:none}
.lk-view.nb .pill.cam .seg:not(.on){color:var(--lk-chrome-ink);opacity:.78}
.lk-view.nb .pill.cam .seg:not(.on):hover{opacity:1}
.lk-view.nb .pill.cam .seg.on{color:var(--lk-chrome-bg)}
.lk-view.nb .xt.grp > svg{display:none}
.lk-view.nb .xt.grp .w{display:inline-flex;align-items:center;height:calc(100% - 0px);padding:0 .8em;border-radius:999px;background:var(--lk-chrome-ink);color:var(--lk-chrome-bg)}
.lk-view.nb .xt.grp .cv{margin:0 .3em 0 .35em;opacity:.75;font-size:.8em}
@media (prefers-reduced-motion:reduce){.lk-view.nb .pill.cam .thumb{transition:none}}
/* the sheet: navy under the pill, the top bar's own colour, flush to its right edge; four strips in the pill's order (sky → water → ear), parted
   by hairlines (the strips' own look: condChart.js COND_CSS) */
.lk-cond{position:absolute;top:calc(100% + .5em);z-index:8;box-sizing:border-box;width:min(328px,calc(100vw - 16px));max-height:calc(100dvh - var(--lk-edge-gap,12px) - 56px);
  overflow:auto;padding:12px 16px 14px;border-radius:14px;pointer-events:auto;text-align:left;display:grid;grid-template-columns:minmax(0,1fr);gap:10px;align-content:start}
/* the navy paper and cream ink only in game: the home card's plate is also .lk-cond.cc and stays sand */
.lk-view .lk-cond{--cc-ink:239 230 210;--cc-paper:28 35 64;--cc-state:239 230 210;--cc-on-state:28 35 64;background:rgb(var(--cc-paper));border:1px solid rgb(var(--cc-ink) / .28);box-shadow:0 6px 24px rgb(8 12 28 / .55)}
.lk-cond[hidden]{display:none}
:is(#lk-load,.lk-view) .lk-cond.cc .time-step{display:flex;align-items:center;gap:2px;margin:-7px 0;flex:none;letter-spacing:normal}
:is(#lk-load,.lk-view) .lk-cond.cc .time-step button{width:36px;height:32px;display:grid;place-items:center;font:18px/1 var(--lk-ui);border-radius:6px}
:is(#lk-load,.lk-view) .lk-cond.cc .time-step button:is(:hover,:active){background:rgb(var(--ink) / .15)}
:is(#lk-load,.lk-view) .lk-cond.cc .time-step .tnow{opacity:1;font-variant-numeric:tabular-nums}
.lk-view .lk-cond .arc:active{cursor:grabbing}
@media(max-height:520px) and (max-width:740px){:is(#lk-load,.lk-view) .lk-cond.cc [data-s=time] h3{gap:2px;flex-wrap:wrap}}
/* The chart sizes its own touch targets. The slim bar's absolute hit extension would span the entire
   sheet on static buttons, letting Next song intercept Storm. The VHF indicator below owns its own dot. */
.lk-view .lk-cond button::after{content:none;inset:auto;transform:none}
.lk-cond section{display:grid;grid-template-columns:minmax(0,1fr);gap:4px;min-width:0;align-content:start}
/* the sound row: mute, play / pause, next as the chart's round buttons, the volume on a hairline; Cruise's VHF a round button, a pip when on */
.lk-cond .snd{display:flex;align-items:center;gap:8px}
.lk-cond .snd .rb.mt[aria-checked=false] svg{opacity:.55}
.lk-cond .snd .vhf{position:relative}
.lk-cond .snd .vhf[aria-checked=true]::after{content:'';position:absolute;top:-1px;right:-1px;width:7px;height:7px;border-radius:50%;background:rgb(var(--cc-state,247 192 96));
  box-shadow:0 0 0 1px rgb(var(--paper))}
.lk-cond input[type=range]{-webkit-appearance:none;appearance:none;flex:1;min-width:60px;width:auto;height:32px;margin:0 4px;background:none;cursor:pointer;touch-action:none}
.lk-cond input[type=range]::-webkit-slider-runnable-track{height:1px;background:linear-gradient(90deg,rgb(var(--ink)) var(--v,100%),rgb(var(--ink) / .3) var(--v,100%))}
.lk-cond input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;width:12px;height:12px;margin-top:-5.5px;border-radius:50%;background:rgb(var(--ink));border:0}
.lk-cond input[type=range]::-moz-range-track{height:1px;background:rgb(var(--ink) / .3)}
.lk-cond input[type=range]::-moz-range-progress{height:1px;background:rgb(var(--ink))}
.lk-cond input[type=range]::-moz-range-thumb{width:12px;height:12px;border-radius:50%;background:rgb(var(--ink));border:0}
.lk-cond input[type=range]:focus-visible{outline:2px solid rgb(var(--ink));outline-offset:2px}
:where(:root[data-f-finger-targets=on]) .lk-cond input[type=range]{height:44px}
/* a short window (a sideways phone, 390 px tall): the strips side by side as equal columns under the bar, hairlines between, so the
   sheet never scrolls and no column stands empty (a phone has no Weather: time · wind · sound) */
@media (max-height:520px) and (min-width:600px){
  .lk-cond{width:min(880px,calc(100vw - 16px));grid-template-columns:none;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);column-gap:24px;padding:10px 16px 12px}
  :is(#lk-load,.lk-view) .lk-cond.cc section+section{border-top:0;padding-top:0;position:relative}
  .lk-cond section+section::before{content:'';position:absolute;top:0;bottom:0;left:-12px;border-left:1px solid var(--rule)}
  .lk-cond section[data-s=wind] .wnd{grid-template-columns:64px minmax(0,1fr);gap:8px}.lk-cond section[data-s=wind] .rose{width:64px;height:64px}
  .lk-cond section[data-s=sound] .snd{flex-wrap:wrap}.lk-cond section[data-s=sound] input[type=range]{flex-basis:100%;margin:4px 0 0}
  .lk-cond section[data-s=sound] h3 b{white-space:normal;text-align:right}
  /* four strips (a tablet has Weather) are too many columns for a phone-sized frame: three columns, the top row in the pill's order
     (Time · Weather · Wind) and Sound under Weather, so the hours' names, the wind's names and the song's title keep their full words;
     the sheet then spans the frame, the help's tabs and plate at the right edge included, so it sits over them while open (they sit
     over the book and the menu, at z card + 2) */
  .lk-view.nb.sheet:has(.lk-cond:not([hidden]) > section[data-s=weather]){z-index:calc(var(--lk-z-card,20) + 3)}
  .lk-view .lk-cond:has(> section[data-s=weather]){grid-auto-flow:row;grid-template-columns:minmax(0,1.3fr) minmax(0,1.1fr) minmax(0,1.1fr);
    grid-template-areas:"time weather wind" "time sound wind";grid-template-rows:auto 1fr;row-gap:10px}
  .lk-view .lk-cond:has(> section[data-s=weather]) section[data-s=time]{grid-area:time}
  .lk-view .lk-cond:has(> section[data-s=weather]) section[data-s=weather]{grid-area:weather}
  .lk-view .lk-cond:has(> section[data-s=weather]) section[data-s=wind]{grid-area:wind}
  :is(#lk-load,.lk-view) .lk-cond.cc:has(> section[data-s=weather]) section[data-s=sound]{grid-area:sound;border-top:1px solid var(--rule);padding-top:10px}
  .lk-view .lk-cond:has(> section[data-s=weather]) section[data-s=sound]::before{content:none}
  .lk-view .lk-cond:has(> section[data-s=weather]) section[data-s=sound] .snd{flex-wrap:nowrap}
  .lk-view .lk-cond:has(> section[data-s=weather]) section[data-s=sound] input[type=range]{flex:1 1 0;margin:0 4px}
  .lk-view .lk-cond:has(> section[data-s=weather]) section[data-s=sound] .rb{flex:none}}
`;

const wxRows0 = (weather) => (weather?.rows ?? []).length;

export function mountTopBar(vs, { mode = 'sail', swap = null, hour = () => null, date = () => null, wind = () => null, windPick = null, weather = null,
  clockMenu = null, music = () => null, radio = null, sound = null, photo = null, craft = null, doc = globalThis.document } = {}) {   // craft: { now() → id | null, list() → [[id, word, icon paths]], go(id) } | null: the flown craft's menu   // sound: { muted, toggle } | null: the sheet's sound on/off (M went); photo: { go } | null: Photo after Full
  const el = vs.el, lay = el.querySelector('.lay.full');
  if (!doc.getElementById('lk-topbar-css')) { const st = doc.createElement('style'); st.id = 'lk-topbar-css'; st.textContent = CSS + COND_CSS; doc.head.appendChild(st); }
  el.classList.add('nb'); el.dataset.bar = 'new';
  // the touch lines that named v1's bar ("Tap Wind, top bar", "Tap the chart, top right") say where this bar has them (audit 2026-11-15)
  setTouchLine('wind', 'Want a different breeze? Tap the weather and time, top bar');
  setHintLine('wind', 'Want a different breeze? Open the weather and time, top bar');   // no 1–4 keys any more
  setTouchLine('chart', 'Lost? Tap Menu, top bar');   // Menu opens the chart (owner, 2026-11-18)
  const q = (s) => lay.querySelector(s);
  const park = doc.createElement('div'); park.className = 'nb-park'; park.setAttribute('aria-hidden', 'true'); el.appendChild(park);
  // the old buttons that leave the bar: parked, so their own code (the clock's ticks, the music's song caption) runs on unseen
  const old = { settings: q('.xt[data-x=settings]'), sound: q('.mus'), wind: q('.xt[data-x=wind]'), weather: q('.xt[data-x=weather]'),
    clock: q('.clk'), clockDv: q('.clkdv'), take: q('.xt[data-x=take]'), locker: q('.xt[data-x=locker]') };
  for (const n of Object.values(old)) if (n) { park.appendChild(n); for (const b of n.matches?.('button') ? [n] : n.querySelectorAll('button')) b.tabIndex = -1; }
  for (const d of [...lay.querySelectorAll('.dv')]) d.remove();
  const menuBtn = q('.mn'), fsBtn = q('.xt[data-x=fullscreen]'), where = q('.pill') ?? q('.xt[data-x=views]');
  const mk = (html) => { const t = doc.createElement('span'); t.innerHTML = html; return t.firstElementChild; };
  const dv = () => mk('<span class="dv"></span>');
  // the sub-mode (Sail's: Just sail · Cruise, the mode table's home and its in-place partner) and, in its place while a craft is flown, the
  // craft: grouped controls as the camera ▾ (ui/barPick.js), the current one's glyph and word, a menu of the others under it
  const modeBtn = mk(grpHtml({ x: 'mode' }));
  const modeDv = dv();
  const craftBtn = craft ? mk(grpHtml({ x: 'craft' })) : null;
  if (craftBtn) craftBtn.hidden = true;
  // sky → water → ear: the time, the weather beside it, the wind, the note only while music plays; no caret (the pill is the button,
  // aria-expanded says the sheet is open)
  const condBtn = mk(`<button type="button" class="xt" data-x="cond" aria-haspopup="dialog" aria-expanded="false" aria-label="Conditions"><b class="ct"></b>${svg(WEATHER_ICONS.fair, 'wx')}<span class="w"></span><span class="ns" hidden>·${svg(NOTE, 'nt')}</span></button>`);
  if (!wxRows0(weather)) condBtn.querySelector('.wx').style.display = 'none';   // no Weather rows (a phone, owner 2026-11-21): no sky icon in the pill
  // Photo (Sail and Cruise; not a phone): Full's style, an icon and its word, right after Full
  const photoBtn = photo ? mk(`<button type="button" class="xt" data-x="photo" aria-label="Photo" data-tip="Photo: a clean frame, no buttons">${svg(ICONS.photo)}<span class="w">Photo</span></button>`) : null;
  // Menu · Full · Photo │ the mode │ the view │ Conditions
  const order = [menuBtn, fsBtn, photoBtn, ...(swap || craftBtn ? [modeDv, ...(swap ? [modeBtn] : []), craftBtn] : []), ...(where ? [dv(), where] : []), dv(), condBtn].filter(Boolean);
  for (const n of order) lay.appendChild(n);
  // the camera switch (Sail's Boat | Helm, Cruise's camera button): reads as a camera, not an activity
  const CAM = '<svg class="cis" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 8.5h3l1.6-2.3h7.8l1.6 2.3h3v10h-17z"/><circle cx="12" cy="13.3" r="3.4"/></svg>';
  const camPill = lay.querySelector('.pill');
  let thumb = null;
  if (camPill) {
    camPill.classList.add('cam'); camPill.setAttribute('role', 'radiogroup'); camPill.setAttribute('data-own-keys', 'arrows'); camPill.setAttribute('aria-label', 'Camera');
    camPill.insertAdjacentHTML('afterbegin', `<span class="ci" aria-hidden="true">${CAM}</span><span class="thumb" aria-hidden="true"></span>`);
    thumb = camPill.querySelector('.thumb');
    for (const sg of camPill.querySelectorAll('.seg')) sg.setAttribute('role', 'radio');
  }
  const camBtn = lay.querySelector('.xt[data-x=views]');
  // the camera icon after the button's own (hidden) view icon: the views' paint (src/ui/viewSwitch.js paintVw) repaints the button's first
  // svg with the view on screen, so the camera icon stays the camera whatever the view (a flown craft's chase wears its mark)
  if (camBtn) { camBtn.classList.add('grp'); const own = camBtn.querySelector('svg'); if (own) own.insertAdjacentHTML('afterend', `<span class="ci" aria-hidden="true">${CAM}</span>`); else camBtn.insertAdjacentHTML('afterbegin', `<span class="ci" aria-hidden="true">${CAM}</span>`); camBtn.insertAdjacentHTML('beforeend', '<span class="cv" aria-hidden="true">▾</span>'); }
  let thumbKey = '';
  const paintCam = () => {
    if (!thumb) return;
    const on = camPill.querySelector('.seg.on'); if (!on || !on.offsetWidth) return;
    for (const sg of camPill.querySelectorAll('.seg')) sg.setAttribute('aria-checked', String(sg === on));
    const k = `${on.offsetLeft}|${on.offsetWidth}`; if (k === thumbKey) return; thumbKey = k;
    thumb.style.width = `${on.offsetWidth}px`; thumb.style.transform = `translateX(${on.offsetLeft}px)`;
  };
  const tips = sharedTips(doc);
  for (const b of [modeBtn, craftBtn, condBtn, photoBtn]) if (b) tips.add(b, { side: 'down' });
  const eaten = (b) => !!tips.consumed?.(b);
  // the menus: Just sail · Cruise (a pick of the other swaps in place: the same boat, Sail ⇄ Cruise), the flown thing's crafts (a pick flies it
  // from where the craft is); a race, the one sub-mode that cannot start mid-sail, is not listed (it starts from the menu card or a race pin)
  const subs = () => (swap?.home ? subRows(mode, swap.to?.()) : subRows(swap?.to?.(), mode));   // swap.home: this bar's own mode is the home (Sail's bar)
  const modeM = pickMenu({ button: modeBtn, host: el, name: 'Mode', doc, rows: subs, current: () => mode, pick: () => swap?.go?.(), eaten });
  const craftM = craftBtn ? pickMenu({ button: craftBtn, host: el, name: 'Craft', doc,
    rows: () => craft.list?.() ?? [],
    current: () => craft.now?.() ?? null,
    pick: (id) => craft.go?.(id), eaten }) : null;
  const offCloser = barCloser(() => { vs.closeMenus?.(); close(); });   // a pick menu opening closes the camera menu and the sheet
  if (photoBtn) {
    photoBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    photoBtn.addEventListener('click', (e) => { e.stopPropagation(); if (eaten(photoBtn)) return; close(); photoBtn.blur(); photo.go?.(); });
  }
  for (const ev of ['pointerenter', 'focus', 'touchstart']) modeBtn.addEventListener(ev, () => swap?.warm?.(), { passive: true, once: true });   // Cruise's chunk and lake load before the press
  let modeKey = '';
  const paintMode = () => {
    const now = craft?.now?.() ?? null, list = now ? craft.list?.() ?? [] : [], at = list.findIndex((r) => r[0] === now);
    const show = !!swap && (swap.show ? !!swap.show() : true), k = `${show}|${now}`;
    if (k === modeKey) return;
    modeKey = k;
    modeDv.hidden = !show && at < 0;
    if (craftBtn) {
      craftBtn.hidden = at < 0;
      if (at < 0) craftM.close();
      else { const [, word, icon] = list[at]; paintGrp(craftBtn, { icon: icon ?? '', word, label: `Craft · ${word}` }); craftBtn.dataset.craft = now; }
    }
    modeBtn.hidden = !show;   // a race, another thing played, a phone (no swap): not shown
    if (!show) { modeM.close(); return; }
    const r = subs().find((x) => x[0] === mode);
    if (r) { paintGrp(modeBtn, { icon: r[2], word: r[1], label: `Mode · ${r[1]}` }); modeBtn.dataset.mode = mode; }
  };

  // ---- the sheet ----
  const sheet = doc.createElement('div'); sheet.className = 'lk-cond'; sheet.hidden = true;
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'Conditions');
  sheet.classList.add('cc');
  const timeRows = clockMenu?.rows ?? [], wxRows = weather?.rows ?? [];
  const hourRows = timeRows.filter((r) => r.id !== 'fireworks'), fw = timeRows.some((r) => r.id === 'fireworks') ? fwMark() : null;
  const moonRows = clockMenu?.moon?.rows ?? [];   // the Moon pick (the day clock's menu.moon): the real phase or a full moon's night
  const ATTR = { time: 'data-t', moon: 'data-m', weather: 'data-w', wind: 'data-l' }, attr = (k, id) => `${ATTR[k]}="${id}"`;
  const rb = (cls, label, icon, extra = '') => `<button type="button" class="rb ${cls}" ${extra} aria-label="${label}">${iconSvg(icon)}</button>`;
  sheet.innerHTML = `
    <section data-s="time"><h3><span>Time of day</span> <span class="time-step">
      <button type="button" data-step="-1" aria-label="5 minutes earlier">−</button>
      <b class="tnow"></b>
      <button type="button" data-step="1" aria-label="5 minutes later">+</button>
    </span></h3>${skyHtml({ times: hourRows, attr, fireworks: fw, moon: moonRows })}</section>
    ${wxRows.length ? `<section data-s="weather"><h3><span>Weather</span> <b class="xnow"></b></h3>${weatherHtml(wxRows, attr)}</section>` : ''}
    <section data-s="wind"><h3><span>Wind</span> <b class="wnow"></b></h3>${windHtml(WIND_LEVELS, attr)}</section>
    <section data-s="sound"><h3><span>Sound</span> <b class="snow"></b></h3>
      <div class="snd">
        ${sound ? rb('mt', 'sound on or off', SI.vol, 'role="switch" aria-checked="true"') : ''}${rb('pp', 'pause music', SI.pause)}${rb('nx', 'next song (])', SI.next)}
        <input type="range" min="0" max="100" step="1" value="100" aria-label="music volume">
        ${radio ? rb('vhf', 'VHF weather forecast', SI.radio, 'role="switch" aria-checked="false" data-tip="VHF: the weather forecast"') : ''}</div></section>`;
  el.appendChild(sheet);
  const $ = (s) => sheet.querySelector(s), $$ = (s) => [...sheet.querySelectorAll(s)];
  const fwBtn = $('.fw'), skyEl = $('.sky');
  for (const b of [fwBtn, ...$$('.moon .rb'), $('.vhf')]) if (b) tips.add(b, { side: 'down' });
  for (const b of $$('.moon .rb')) b.dataset.tip = b.getAttribute('aria-label');
  for (const ev of ['pointerdown', 'wheel']) sheet.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  sheet.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') e.stopPropagation();   // the sheet's own, not the boat's (Space tacks)
    if (/^Arrow/.test(e.code) && e.target.closest?.('[role=radiogroup]')) {   // arrows move inside a group, as a radio group does
      const g = [...e.target.closest('[role=radiogroup]').querySelectorAll('button')], i = g.indexOf(e.target.closest('button'));
      const d = e.code === 'ArrowRight' || e.code === 'ArrowDown' ? 1 : -1;
      g[(i + d + g.length) % g.length]?.focus(); e.preventDefault(); e.stopPropagation();
    }
  });
  // a jump (the four hours, or the show from the strip's ✳: a short fade to dark, the clock set straight there, the fade back in; the ✳
  // closes the sheet; no beacon; the boat, the helm and the camera stay: v2/ui/dayClock.js)
  for (const b of $$('[data-t]')) b.addEventListener('click', (e) => { e.stopPropagation(); if (b === fwBtn && eaten(b)) return; clockMenu?.pick?.(b.dataset.t); if (b.dataset.t === 'fireworks') close(); else paint(true); });
  for (const b of $$('[data-m]')) b.addEventListener('click', (e) => { e.stopPropagation(); clockMenu?.moon?.pick?.(b.dataset.m); paint(true); });
  for (const b of $$('[data-l]')) b.addEventListener('click', (e) => { e.stopPropagation(); windPick?.set?.(+b.dataset.l); paint(true); });
  for (const b of $$('[data-w]')) b.addEventListener('click', (e) => { e.stopPropagation(); weather?.pick?.(b.dataset.w); paint(true); });
  $('.pp').addEventListener('click', (e) => { e.stopPropagation(); music()?.toggle?.(); paint(true); });
  $('.nx').addEventListener('click', (e) => { e.stopPropagation(); const m = music(); if (!m) return; if (m.off) m.turnOn?.(); m.next?.(); paint(true); });
  const vol = $('input[type=range]'), paintVol = () => vol.style.setProperty('--v', `${vol.value}%`);
  vol.addEventListener('input', () => { music()?.setVolume?.(vol.value / 100); paintVol(); });
  $('.vhf')?.addEventListener('click', (e) => { e.stopPropagation(); radio?.toggle?.(); paint(true); });
  $('.mt')?.addEventListener('click', (e) => { e.stopPropagation(); sound?.toggle?.(); paint(true); });

  let previewMinute = null;
  const selectedMinute = () => previewMinute ?? clockMenu?.pendingMinute?.() ?? null;
  function commitMinute(minute) {
    previewMinute = null;
    clockMenu?.pickMinute?.(minute);
    paint(true);
  }
  const arc = bindTimeArc(skyEl.querySelector('.arc'), {
    fireworks: fw,
    preview(minute) {
      if (previewMinute === minute) return;
      previewMinute = minute;
      paint(true);
    },
    commit: commitMinute,
    show() { clockMenu.pick('fireworks'); close(); },
  });
  for (const b of $$('[data-step]')) b.addEventListener('click', () => {
    arc.cancel();
    const minute = selectedMinute() ?? minuteOfDay(hour());
    commitMinute((minute + Number(b.dataset.step) * STEP_MIN + 1440) % 1440);
  });
  const rose = $('.rose');

  // ---- painting: the pill each frame (text only on a change), the sheet while open ----
  let key = '', sheetKey = '', acc = 1;
  function paint(force = false) {
    const w = wind?.() ?? null, hr = hour?.(), d = date?.();
    const cw = condWords({ hour: hr, date: d, kn: w?.kn, fromDeg: w?.fromDeg });
    const wx = weather?.current?.() ?? 'fair', m = music?.(), playing = !!m && !m.paused && !m.off;
    const k = `${cw.time}|${cw.wind}|${wx}|${playing}`;
    if (k !== key || force) {
      key = k;
      condBtn.querySelector('.wx').innerHTML = WEATHER_ICONS[wx] ?? WEATHER_ICONS.fair;
      condBtn.querySelector('.ct').textContent = cw.time;
      condBtn.querySelector('.w').textContent = cw.wind ? `· ${cw.wind}` : '';
      condBtn.querySelector('.ns').hidden = !playing;
      const wxName = !wxRows.length ? '' : wxRows.find((r) => r.id === wx)?.name ?? (wx ? wx[0].toUpperCase() + wx.slice(1) : '');
      const label = `${cw.label}${wxName ? ` · ${wxName}` : ''}${m ? ` · music ${playing ? 'on' : 'paused'}` : ''}`;
      condBtn.setAttribute('aria-label', label); condBtn.dataset.tip = label;
    }
    paintMode();
    if (sheet.hidden) return;
    const lv = windPick?.level?.() ?? null, tnow = clockMenu?.current?.() ?? null;
    const mnow = clockMenu?.moon?.current?.() ?? null;
    const selected = selectedMinute();
    const sk = `${selected}|${k}|${lv}|${tnow}|${mnow}|${m?.title}|${radio?.on?.()}|${Math.round(w?.fromDeg ?? 0)}|${skyEl.clientWidth}`;
    if (sk === sheetKey && !force) return;
    sheetKey = sk;
    $('.tnow').textContent = selected == null ? cw.time : shipClock({ hour: selected / 60 }).time;
    for (const b of $$('[data-t]')) { const on = selected == null && b.dataset.t === tnow; b.classList.toggle('on', on); if (b !== fwBtn) b.setAttribute('aria-checked', String(on)); }
    for (const b of $$('[data-m]')) { const on = b.dataset.m === mnow; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    if (fwBtn) { const show = selected == null && tnow === 'fireworks'; fwBtn.classList.toggle('on', show); fwBtn.textContent = show ? 'Fireworks now' : fw.label; }
    drawSky(skyEl, { hour: selected == null ? hr : selected / 60, chosen: selected == null ? tnow : null,
      show: selected == null && tnow === 'fireworks', fw: fw?.hour ?? null });
    $('.wnow').textContent = cw.wind ? `${cw.wind.replace(/ (\w+)$/, ' from $1')}` : '';
    drawRose(rose, { fromDeg: w?.fromDeg, kn: w?.kn });
    for (const b of $$('[data-l]')) { const on = +b.dataset.l === lv; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    const wxName = wxRows.find((r) => r.id === wx)?.name ?? '';
    const xn = $('.xnow'); if (xn) xn.textContent = wxName;   // no Weather section on a phone
    for (const b of $$('[data-w]')) { const on = b.dataset.w === wx; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
    $('.snow').textContent = m?.title || (m ? '' : 'The lake'); $('.snow').title = m?.title ?? '';
    const pp = $('.pp'), paused = !playing; pp.innerHTML = iconSvg(paused ? SI.play : SI.pause); pp.setAttribute('aria-label', paused ? 'play music' : 'pause music');
    const mt = $('.mt'); if (mt) { const on = !sound.muted(); mt.setAttribute('aria-checked', String(on)); mt.innerHTML = iconSvg(on ? SI.vol : SI.mute); }
    const vhf = $('.vhf'); if (vhf) vhf.setAttribute('aria-checked', String(!!radio.on()));
  }
  const place = () => {
    const br = condBtn.getBoundingClientRect(), vw = doc.documentElement.clientWidth, w = sheet.offsetWidth;
    sheet.style.left = `${Math.round(Math.max(8, Math.min(vw - w - 8, br.right - w)))}px`;   // right edge under the pill's, never off screen
  };
  function open({ focus = false } = {}) {
    if (!sheet.hidden) return;
    sheet.hidden = false; condBtn.setAttribute('aria-expanded', 'true'); el.classList.add('sheet');
    const m = music?.(); vol.value = String(Math.round(100 * (Number.isFinite(m?.volume) ? m.volume : +vol.value / 100))); paintVol();
    paint(true); place();
    if (focus) (sheet.querySelector('button.on') ?? sheet.querySelector('button'))?.focus();
  }
  function close({ refocus = false } = {}) {
    if (sheet.hidden) return;
    arc.cancel();
    sheet.hidden = true; condBtn.setAttribute('aria-expanded', 'false'); el.classList.remove('sheet');
    if (refocus) condBtn.focus();
  }
  condBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
  condBtn.addEventListener('click', (e) => { e.stopPropagation(); if (eaten(condBtn)) return; if (sheet.hidden) open({ focus: e.detail === 0 }); else close(); if (e.detail > 0) condBtn.blur(); });
  // the open sheet: the focus stack's modal 'sheet' layer (Esc closes it, a press outside closes it and goes on; its own rows keep
  // their keys); no stack (a unit test): the window's listeners
  const inSheet = (t) => sheet.contains(t) || condBtn.contains(t);
  const focus = pageFocus();
  let offSheet;
  if (focus) offSheet = focus.add({ id: 'conditions', at: 'sheet', modal: true, keys: [], active: () => !sheet.hidden, inside: inSheet, outside: 'dismiss',
    onEsc: () => { close({ refocus: sheet.contains(doc.activeElement) }); return true; }, close: () => close() }).remove;
  else {
    const onDown = (e) => { if (!sheet.hidden && !inSheet(e.target)) close(); };
    const onKey = (e) => { if (e.code === 'Escape' && !sheet.hidden) { close({ refocus: sheet.contains(doc.activeElement) }); e.stopImmediatePropagation(); e.preventDefault(); } };
    addEventListener('pointerdown', onDown, true); addEventListener('keydown', onKey, true);
    offSheet = () => { removeEventListener('pointerdown', onDown, true); removeEventListener('keydown', onKey, true); };
  }
  addEventListener('resize', () => { if (!sheet.hidden) place(); });
  // the music's song caption belongs to the parked segment now: it never squeezes the bar (no .tight, no .song on the bar)
  const unsqueeze = () => {
    if (el.classList.contains('tight') || el.classList.contains('song')) { el.classList.remove('tight', 'song'); for (const n of lay.children) { n.style.width = ''; n.style.flexShrink = ''; } }
  };
  const update0 = vs.update;
  const bar = {
    el: sheet, pill: condBtn, mode: modeBtn, craft: craftBtn, photo: photoBtn, order: () => [...lay.children].filter((n) => n.matches('button,.pill')).map((n) => n.dataset.x ?? (n.classList.contains('pill') ? 'view' : n.classList.contains('mn') ? 'menu' : '?')),
    open, close, get isOpen() { return !sheet.hidden; }, paint,
    update(dt) {
      unsqueeze(); paintCam();
      if (el.classList.contains('off')) { close(); modeM.close(); craftM?.close(); }
      acc += dt; if (acc >= 0.25 || !sheet.hidden) { acc = 0; paint(); }   // the pill's words four times a second (the minute and the knots)
    },
    dispose() { offSheet(); arc.dispose(); offCloser(); modeM.dispose(); craftM?.dispose(); sheet.remove(); park.remove(); tips.forget?.(modeBtn); if (craftBtn) tips.forget?.(craftBtn); tips.forget?.(condBtn); if (photoBtn) tips.forget?.(photoBtn); },
  };
  vs.update = (dt) => { update0(dt); bar.update(dt); };
  vs.topBar = bar;
  paint(true);
  dispatchEvent(new Event('resize'));   // the bar measures itself again (its words, its width)
  return bar;
}
