// The panel's side plates: two ledger rows open a plate beside the panel, drawn as the chart is (sand paper, navy ink, hairlines, the
// chart's names in small caps, amber only for what is chosen). This file is the plates' words and markup (pure: strings in, strings
// out, no DOM); panelPlan.js mounts them.
//   start    Start: an engraved list, one row per start: its pin as the chart draws it (the harbour's cleat at a berth start; the chosen
//            pin's head amber), its name as on the map, its shore in italic; a pick selects its pin, it never starts the sail
//   cond     Time of day · Weather · Wind: the in-game Conditions sheet's three strips (condChart.js), the same drawing
// The glider's courses are no plate: they are listed on the card itself under the crafts (coursesHtml below, mounted by panelPlan.js).
export const KIND_OF = Object.freeze({ place: 'start', cond: 'cond' });   // cond: the one conditions row; the activity row has no plate
export const CAPTIONS = Object.freeze({ start: 'Start', time: 'Time of day', weather: 'Weather', wind: 'Wind', courses: 'Courses' });
// a course's kind, its tile's italic (or the crafts it allows when the craft picked is not one of them)
export const COURSE_KINDS = Object.freeze({ free: 'Fly anywhere', ring: 'Ring run', prox: 'Proximity run', spot: 'Spot landing' });

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
import { tessieGlyphSvg } from './tessieGlyph.js';
import { FLIGHT_MODES } from '../crafts.js';
import { startPinSvg } from './startPin.js';
import { skyHtml, weatherHtml, windHtml, COND_CSS } from './condChart.js';
// each region's shore, the start list's second line (the region table's ids, v2/sim/regions.js)
export const SHORES = Object.freeze({ 'emerald-bay': 'Emerald Bay', 'south-lake': 'South Lake', 'zephyr-cove': 'East shore', 'tahoe-city': 'North shore',
  'sand-harbor': 'East shore' });
const attr = (k, id) => `data-pc="${esc(k)}:${esc(id)}"`;
const head = (k, label) => `<h3><span>${esc(label)}</span></h3>`;
// a start's row: its pin, its name (Tessie's tiny mark after Off Fannette's), its shore; disabled: a shallow pin while Tessie is picked
const pin = (r) => startPinSvg('pn', 20, { harbour: !!r.harbour }).replace(' role="img" aria-label="A start"', ' aria-hidden="true"');
const startRow = (r) => `<button type="button" role="radio" class="st" ${attr('start', r.id)} aria-checked="false"`
  + `${r.disabled ? ' disabled aria-disabled="true"' : ''}>${pin(r)}<span class="nm">${esc(r.name)}${r.mark ? ` ${tessieGlyphSvg('tg')}` : ''}</span>`
  + `${SHORES[r.region] ? `<i class="rg">${SHORES[r.region]}</i>` : ''}</button>`;

// the glider's courses on the card: the head (Courses, and the flight switch Arcade · Sim beside it: the medals and bests are the
// flight's), then one tile per course in the list's order, Free flight last. rows: [{ id ('free' for free flight), name, line (its kind
// and where it is flown), medal (a metal, '' none yet: no disc, null free flight), best (its words, '' none), off (the craft picked cannot fly it:
// a pick flies it in the first craft it allows) }]; flight: the FLIGHT_MODES id lit; chosen: the tile lit (its id)
const flightsHtml = (on) => FLIGHT_MODES.map(([id, word]) => `<button type="button" class="lk-fm" role="radio" data-fm="${id}"`
  + ` aria-checked="${id === on}" tabindex="${id === on ? 0 : -1}">${esc(word)}</button>`).join('');
const tileWords = (r, fw) => (r.medal == null ? '' : `${fw}: ${r.medal ? `${r.medal} medal` : 'no medal yet'}${r.best ? `, best ${r.best}` : ''}`);
const resultHtml = (r) => `<span class="bt">${esc(r.best || '')}</span>${r.medal ? `<i class="mw" data-medal="${esc(r.medal)}"></i>` : ''}`;
const tile = (r, on, fw) => `<button type="button" class="cs" role="radio" data-cs="${esc(r.id)}" aria-checked="${on}" tabindex="${on ? 0 : -1}"`
  + `${r.off ? ' data-off' : ''} aria-label="${esc(`${r.name}, ${r.line}`)}"${r.medal == null ? '' : ` aria-description="${esc(tileWords(r, fw))}"`}>`
  + `<i class="md"${r.medal == null ? ' data-free' : ''} aria-hidden="true"></i>`
  + `<span class="nm"><b>${esc(r.name)}</b><i>${esc(r.line)}</i></span>`
  + `<span class="rs" aria-hidden="true">${r.medal == null ? '' : resultHtml(r)}</span></button>`;
export function coursesHtml({ flight = FLIGHT_MODES[0][0], chosen = '', rows = [] } = {}) {
  const fw = FLIGHT_MODES.find(([id]) => id === flight)?.[1] ?? '';
  return `<div class="ct"><span class="cap">${esc(CAPTIONS.courses)}</span>`
    + `<div class="fms" role="radiogroup" data-own-keys="arrows" aria-label="Flight">${flightsHtml(flight)}</div></div>`
    + `<div class="css" role="radiogroup" data-own-keys="arrows" aria-label="Course">${rows.map((r) => tile(r, r.id === chosen, fw)).join('')}</div>`;
}

// kind: 'start' | 'cond'; d: { births: [{ id, name, region, harbour, mark, disabled }], times, weather, levels } (the conditions rows
// as the plan reads them: levels [{ name, range }])
export function plateHtml(kind, d = {}) {
  if (kind === 'start') {
    return `<div class="grp">${head('start', CAPTIONS.start)}<div class="sts" role="radiogroup" data-own-keys="arrows" aria-label="Where she starts">`
      + `${(d.births ?? []).map(startRow).join('')}</div></div>`;
  }
  if (kind === 'cond') {
    return (d.times?.length ? `<div class="grp">${head('time', CAPTIONS.time)}${skyHtml({ times: d.times, attr })}</div>` : '')
      + (d.weather?.length ? `<div class="grp">${head('weather', CAPTIONS.weather)}${weatherHtml(d.weather, attr)}</div>` : '')
      + (d.levels?.length ? `<div class="grp">${head('wind', CAPTIONS.wind)}${windHtml(d.levels, attr)}</div>` : '');
  }
  return '';
}

// the start list (the conditions' strips wear condChart.js COND_CSS; the plate's paper is panelPlan.js PLAN_CSS)
const L = '#lk-load .lk-cond.cc';
export const PLATES_CSS = `${L}[data-kind=start]{width:300px}
${L} .grp{display:flex;flex-direction:column;gap:2px}
${L} .sts{display:flex;flex-direction:column}
${L} .st{display:grid;grid-template-columns:22px minmax(0,1fr) auto;align-items:center;column-gap:10px;height:36px;padding:0 4px 0 2px;
  color:rgb(28 35 64 / .82)}
${L} .st+.st{border-top:1px solid rgb(28 35 64 / .16)}
${L} .st .pn{width:auto;height:20px;justify-self:center}
${L} .st .nm{font:500 15px/1 var(--lk-font);font-variant:small-caps;letter-spacing:.09em;white-space:nowrap}
${L} .st .tg{display:inline-block;width:auto;vertical-align:-1px;margin-left:.15em}
${L} .st .rg{font:italic 400 13px/1 var(--lk-font);letter-spacing:.02em;opacity:.8;white-space:nowrap}
${L} .st:hover{color:rgb(28 35 64)}
${L} .st[aria-checked=true]{color:rgb(28 35 64)}
${L} .st[aria-checked=true] .pn path:first-child{fill:#F7C060}
${L} .st[disabled]{cursor:not-allowed;opacity:.45}
html[data-hand=touch] ${L} .st{height:44px}
${COND_CSS}`;
