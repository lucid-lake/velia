// The panel's side plates: two ledger rows open a plate beside the panel, drawn as the chart is (sand paper, navy ink, hairlines, the
// chart's names in small caps, amber only for what is chosen). This file is the plates' words and markup (pure: strings in, strings
// out, no DOM); panelPlan.js mounts them.
//   start    Start: an engraved list, one row per start: its pin as the chart draws it (the harbour's cleat at a berth start; the chosen
//            pin's head amber), its name as on the map, its shore in italic; a pick selects its pin, it never starts the sail
//   cond     Time of day · Weather · Wind: the in-game Conditions sheet's three strips (condChart.js), the same drawing
//   course   the glider's courses (sim/flightCourses.js): Free flight, then each course: a ring (amber round it when chosen), its name,
//            its kind in italic, and its medal in each flight under the plate's Arcade and Sim heads (the best won with the craft
//            picked in that flight: a filled disc in its metal, else an empty ring); a pick is flown when the card closes
export const KIND_OF = Object.freeze({ place: 'start', cond: 'cond', course: 'course' });   // cond: the one conditions row; the activity row has no plate
export const CAPTIONS = Object.freeze({ start: 'Start', time: 'Time of day', weather: 'Weather', wind: 'Wind', course: 'Course' });
// a course row's italic: its kind, or the crafts it allows when the craft picked is not one of them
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

// a course's row: its ring, its name, its kind (or the crafts it flies), its medal in each flight (FLIGHT_MODES' order; none for free
// flight); { id ('' free flight), name, kind, medals: [medal | null] | null }
// one flight's medal column: medal a metal, '' none yet (an empty ring), null no medals at all (free flight: the cell kept, unseen)
const medalCell = (m, medal) => `<i class="mw" data-fm="${m}"${medal ? ` data-medal="${esc(medal)}"` : ''}`
  + `${medal == null ? ' data-none' : ''} aria-hidden="true"></i>`;
const medalWords = (ms) => FLIGHT_MODES.map(([, w], i) => `${w}: ${ms[i] ? `${ms[i]} medal` : 'no medal'}`).join(', ');
const courseRow = (r) => `<button type="button" role="radio" class="st cs" ${attr('course', r.id)} aria-checked="false"`
  + `${r.medals ? ` aria-description="${esc(medalWords(r.medals))}"` : ''}>`
  + `<i class="md"${r.id ? '' : ' data-free'} aria-hidden="true"></i>`
  + `<span class="nm">${esc(r.name)}</span><i class="rg">${esc(r.kind)}</i>`
  + FLIGHT_MODES.map(([m], i) => medalCell(m, r.medals ? r.medals[i] ?? '' : null)).join('') + '</button>';
// the course plate's head: Course, then the flights' words over their medal columns
const courseHead = () => `<h3 class="ch"><span>${esc(CAPTIONS.course)}</span>`
  + `${FLIGHT_MODES.map(([m, w]) => `<span class="fh" data-fm="${m}">${esc(w)}</span>`).join('')}</h3>`;

// kind: 'start' | 'cond' | 'course'; d: { births: [{ id, name, region, harbour, mark, disabled }], times, weather, levels } (the
// conditions rows as the plan reads them: levels [{ name, range }]), courses: [{ id, name, kind, medal }] (the course plate's)
export function plateHtml(kind, d = {}) {
  if (kind === 'start') {
    return `<div class="grp">${head('start', CAPTIONS.start)}<div class="sts" role="radiogroup" data-own-keys="arrows" aria-label="Where she starts">`
      + `${(d.births ?? []).map(startRow).join('')}</div></div>`;
  }
  if (kind === 'course') {
    return `<div class="grp">${courseHead()}<div class="sts" role="radiogroup" data-own-keys="arrows" aria-label="Course">`
      + `${(d.courses ?? []).map(courseRow).join('')}</div></div>`;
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
${L}[data-kind=course]{width:400px}
/* the course rows: the ring, the name, the kind, then one medal column per flight under its word in the head */
${L} .st.cs{grid-template-columns:22px minmax(0,1fr) auto 52px 52px}
${L} .ch{display:grid;grid-template-columns:minmax(0,1fr) 52px 52px;align-items:end}
${L} .ch .fh{justify-self:center}
${L} .st .md,${L} .st .mw{justify-self:center;width:12px;height:12px;box-sizing:border-box;border-radius:50%;border:1.5px solid rgb(28 35 64 / .55)}
${L} .st .md[data-free]{border-style:dashed}
${L} .st .mw[data-none]{visibility:hidden}
${L} .st .mw[data-medal]{border-color:rgb(28 35 64 / .7)}
${L} .st .mw[data-medal=gold]{background:#E2B24A}
${L} .st .mw[data-medal=silver]{background:#C3C7CC}
${L} .st .mw[data-medal=bronze]{background:#B87A4B}
${L} .st[aria-checked=true] .md{box-shadow:0 0 0 3px #F7C060}
html[data-hand=touch] ${L} .st{height:44px}
${COND_CSS}`;
