// The conditions drawn the chart's way: one drawing for the two surfaces that set them, the in-game Conditions sheet (v2/ui/topBar.js)
// and the home card's conditions plate (panelPlates.js). Two papers by token: sand with navy ink (the home plate),
// navy with cream ink (the in-game sheet; --cc-ink, --cc-paper). Hairlines, the layer icons' hand,
// the state colour (amber on the sand plate, cream on navy: --cc-state) only for what is chosen. Three strips, sky → water:
//   time      an engraved sun arc over a 0–24 h horizon: hour ticks, the figures 00 06 12 18 24, the sun now on its arc, and the four
//             picks (Dawn · Midday · Golden · Night) as marks on the horizon at their hours, each a radio with its name in small caps
//             under it; the in-game sheet adds the fireworks' starburst at the show's hour and the moon pair at the night end
//   weather   the engraved symbols (Clear · Fair · Storm, and Wave where the glider flies), round buttons with their names under them
//   wind      a compass rose with the wind's arrow as the chart draws it, beside four Beaufort feathers (one to four barbs), a radio row
//             each: the feather, the level's name, its range in knots
// The markup is pure (strings in, strings out); drawSky and drawRose paint the two drawings into a mounted element. The caller names
// each choice's attribute (attr(kind, id)), so each surface keeps its own handlers: the sheet's data-t / data-m / data-w / data-l, the
// plate's data-pc="kind:id".
//   skyHtml({ times, attr, fireworks, moon })  weatherHtml(rows, attr)  windHtml(levels, attr)
//   drawSky(el, { hour, chosen, show, fw })     drawRose(svg, { fromDeg, kn })   pickNear(x, w, ids) → the nearest mark's id
// Pure parts: v2/tests/cond-chart.test.mjs.
import { TIME_ROWS } from '../../../src/ui/timeMenu.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const f1 = (n) => +n.toFixed(1);

// the sun's day at the lake on the highlight day (rise 05:40, set 20:29): the arc runs between them
export const SUN = Object.freeze({ rise: 5.6, set: 20.5 });
// the four picks' hours (src/ui/timeMenu.js TIME_ROWS: where a pick puts the clock)
export const MARK_HOURS = Object.freeze(Object.fromEntries(TIME_ROWS.filter((r) => Number.isFinite(r.hour)).map((r) => [r.id, r.hour])));
// the marks' short names: four sit under one 300 px horizon ("Golden hour" is "Golden" there; the clock menu keeps its names)
export const MARK_NAMES = Object.freeze({ golden: 'Golden' });
// the drawing's rows (px): the horizon's y, the arc's height over it, the figures' baseline under it, the svg's height
export const SKY = Object.freeze({ hz: 54, amp: 36, fig: 70, h: 76, pad: 6 });

// an hour → its x on a horizon w px wide (pad at each end) and the sun's point: on the arc between rise and set, else under the horizon
export function arcPoint(hour, w, S = SKY) {
  const hh = hour === 24 ? 24 : ((hour % 24) + 24) % 24, x = S.pad + (w - 2 * S.pad) * hh / 24;   // 24: the horizon's right end
  const day = (hh - SUN.rise) / (SUN.set - SUN.rise), up = day >= 0 && day <= 1;
  return { x, y: up ? S.hz - S.amp * Math.sin(Math.PI * day) : S.hz, up };
}
// names centred on their marks (in order, left to right), pushed apart until none touch (gap px between) and kept inside [lo, hi]: a
// pass rightward clears each from the one before, a pass leftward pulls back what ran past the right end; returns each name's centre
export function spreadMarks(cs, ws, lo, hi, gap = 8) {
  const n = cs.length, out = cs.slice(), need = (i) => (ws[i] + ws[i + 1]) / 2 + gap;
  for (let i = 0; i < n; i++) out[i] = Math.max(out[i], i ? out[i - 1] + need(i - 1) : lo + ws[0] / 2);
  for (let i = n - 1; i >= 0; i--) out[i] = Math.min(out[i], i < n - 1 ? out[i + 1] - need(i) : hi - ws[i] / 2);
  return out;
}
// a drag of the sun let go at x (of a horizon w px wide): the mark nearest that hour; hours: each id's hour (the four marks, plus the
// fireworks' burst at the show's hour where the strip draws it)
export function pickNear(x, w, ids, S = SKY, hours = MARK_HOURS) {
  const h = Math.max(0, Math.min(24, 24 * (x - S.pad) / (w - 2 * S.pad)));
  let best = null, bd = Infinity;
  for (const id of ids) { const d = Math.abs((hours[id] ?? NaN) - h); if (d < bd) { bd = d; best = id; } }
  return best;
}

// ---- the icons: the layer icons' hand (a 20-unit drawing on the 24 px grid, stroke 1.7 there, round caps and joins) ----
const RAYS = Array.from({ length: 8 }, (_, i) => {
  const a = i * Math.PI / 4, c = Math.cos(a), s = Math.sin(a);
  return `M${f1(10 + 5.6 * c)} ${f1(10 + 5.6 * s)}L${f1(10 + 7.8 * c)} ${f1(10 + 7.8 * s)}`;
}).join('');
const CLOUD = 'M5.4 16.6H14.4A3.3 3.3 0 0 0 14.9 10.04 4.6 4.6 0 0 0 6.2 9.2 3.7 3.7 0 0 0 5.4 16.6Z';
export const WX_ICONS = Object.freeze({
  clear: `<circle cx="10" cy="10" r="3.6"/><path d="${RAYS}"/>`,   // the sun: a disc and eight short rays
  fair: '<path d="M9.6 6.2A3.3 3.3 0 0 1 15.6 7.9"/><path d="M12.6 1.6V3M17.4 3.5 16.4 4.5M18.6 8.4H17.4M7.8 3.5 8.8 4.5"/>'
    + `<path d="${CLOUD}"/>`,   // the sun half behind a cloud
  storm: '<path d="M6.6 14.2H5.8A3.6 3.6 0 0 1 6.2 7.04 4.6 4.6 0 0 1 14.9 8.04 3.3 3.3 0 0 1 14.6 14.2H14"/><path d="M10.8 10.2 8.4 14.2H11.4L9.4 18.6"/>',
  // the wave: two lenticular clouds stacked over a range's crest
  wave: '<path d="M4.4 4.6C7.4 2.6 12.6 2.6 15.6 4.6 12.6 6.4 7.4 6.4 4.4 4.6Z"/><path d="M2.6 9.6C6.4 7.4 13.6 7.4 17.4 9.6 13.6 11.6 6.4 11.6 2.6 9.6Z"/>'
    + '<path d="M1.4 18.4 6.8 13.4 9.6 15.8 12 13.8 18.6 18.4"/>',
});
// a Beaufort feather: a staff with n barbs (Light one … Strong four), the wind's speed as a chart's wind barb draws it
export function featherPath(n) {
  let d = 'M6 18.4V2.6';
  for (let i = 0; i < n; i++) d += `M6 ${f1(2.6 + i * 3.4)}l8.4-2.6`;
  return d;
}
export const iconSvg = (inner, cls = '') => `<svg${cls ? ` class="${cls}"` : ''} viewBox="0 0 24 24" aria-hidden="true" focusable="false">`
  + `<g transform="scale(1.2)" fill="none" stroke="currentColor" stroke-width="1.417" stroke-linecap="round" stroke-linejoin="round">${inner}</g></svg>`;
// the fireworks' engraved starburst (12 units round its centre)
const BURST = '<path d="M0 -6.5V-2.6M0 2.6V6.5M-6.5 0H-2.6M2.6 0H6.5M-4.6 -4.6-1.9 -1.9M1.9 1.9 4.6 4.6M4.6 -4.6 1.9 -1.9M-1.9 1.9-4.6 4.6"/>';
// the moon pair's glyphs: a crescent (tonight's phase) and a disc (a full moon)
export const MOON_ICONS = Object.freeze({
  phase: '<path d="M12.6 3.4A6.8 6.8 0 1 0 16.6 15 5.4 5.4 0 0 1 12.6 3.4Z"/>',
  full: '<circle cx="10" cy="10" r="6.6"/>',
});

// ---- the markup ----
const radio = (attrs, label, inner, cls = '') => `<button type="button" role="radio" aria-checked="false"${cls ? ` class="${cls}"` : ''} ${attrs}`
  + ` aria-label="${esc(label)}">${inner}</button>`;
// the sky strip: times [{ id, name }] (the four picks; any other row is not a mark), fireworks: { label, time } | null, moon: [{ id, name }]
export function skyHtml({ times = [], attr, fireworks = null, moon = [] } = {}) {
  const marks = times.filter((r) => Number.isFinite(MARK_HOURS[r.id]));
  const ms = marks.map((r) => radio(`${attr('time', r.id)} data-mk="${esc(r.id)}"`, r.name, `<span>${esc(MARK_NAMES[r.id] ?? r.name)}</span>`, 'mk'))
    .join('');
  const fw = fireworks ? `<button type="button" class="fw" ${attr('time', 'fireworks')} aria-label="Jump to the fireworks, ${esc(fireworks.time)}"`
    + ` data-tip="Jump to the fireworks">${esc(fireworks.label)}</button>` : '';
  const mn = moon.length ? `<div class="moon" role="radiogroup" data-own-keys="arrows" aria-label="Moon">${moon.map((r, i) => radio(attr('moon', r.id),
    r.name, iconSvg(i ? MOON_ICONS.full : MOON_ICONS.phase), 'rb')).join('')}</div>` : '';
  return `<div class="sky${fw || mn ? '' : ' bare'}"><svg class="arc" aria-hidden="true" focusable="false"></svg>${fw}${mn}`
    + `<div class="mks" role="radiogroup" data-own-keys="arrows" aria-label="Time of day">${ms}</div></div>`;
}
export function weatherHtml(rows = [], attr) {
  return `<div class="wxs" role="radiogroup" data-own-keys="arrows" aria-label="Weather">${rows.map((r) => radio(attr('weather', r.id), r.name,
    `<span class="rb">${iconSvg(WX_ICONS[r.id] ?? '')}</span><span class="nm">${esc(r.name)}</span>`, 'wx')).join('')}</div>`;
}
// levels [{ name, range: '4–7 kn' }], picked by their number (1 … 4)
export function windHtml(levels = [], attr) {
  const rows = levels.map((l, i) => radio(attr('wind', String(i + 1)), `Wind ${i + 1} · ${l.name}${l.range ? `, ${l.range}` : ''}`,
    `<span class="fb">${iconSvg(`<path d="${featherPath(i + 1)}"/>`)}</span><span class="nm">${esc(l.name)}</span>`
    + `<b class="rg">${esc(String(l.range ?? '').replace(' kn', ''))}</b>`, 'lv')).join('');
  return `<div class="wnd"><svg class="rose" viewBox="0 0 76 76" aria-hidden="true" focusable="false">${ROSE}<g class="wa"></g></svg>`
    + `<div class="lvs" role="radiogroup" data-own-keys="arrows" aria-label="Wind">${rows}</div></div>`;
}
// the rose: the chart's north mark (an arrowhead and N), a hairline ring and eight points
const ROSE = '<circle cx="38" cy="40" r="25" fill="none" stroke="currentColor" stroke-opacity=".38" stroke-width="1"/>'
  + Array.from({ length: 8 }, (_, i) => {
    const a = i * Math.PI / 4, r0 = i % 2 ? 21.5 : 18.5, s = Math.sin(a), c = Math.cos(a);
    return `<path d="M${f1(38 + s * r0)} ${f1(40 - c * r0)}L${f1(38 + s * 25)} ${f1(40 - c * 25)}" class="pt"/>`;
  }).join('')
  + '<path d="M38 9.6 35.4 15H40.6Z" fill="currentColor"/><text x="38" y="7.6" text-anchor="middle" class="n">N</text>';

// ---- the drawings ----
// the sky: the horizon, the hours, the arc, the sun now, the fireworks' burst, the marks under their hours; the names spread so none
// touch. hour: the clock now; chosen: the lit pick's id; show: the fireworks play; fw: the show's hour or null
export function drawSky(el, { hour = null, chosen = null, show = false, fw = null, instrument = false } = {}) {
  const svg = el.querySelector('.arc'), mks = el.querySelector('.mks');
  const w = Math.round(el.clientWidth || 288), S = SKY, P = (h) => arcPoint(h, w, S);
  svg.setAttribute('viewBox', `0 0 ${w} ${S.h}`); svg.setAttribute('width', String(w)); svg.setAttribute('height', String(S.h));
  const arc = Array.from({ length: 41 }, (_, i) => { const p = P(SUN.rise + (SUN.set - SUN.rise) * i / 40); return `${i ? 'L' : 'M'}${f1(p.x)} ${f1(p.y)}`; });
  const ticks = Array.from({ length: 25 }, (_, h) => `M${f1(P(h).x)} ${S.hz}v${h % 6 ? 3 : 6}`).join('');
  const figs = ['00', '06', '12', '18', '24'].map((t, i) => `<text x="${f1(P(i * 6).x + (i === 0 ? -1 : i === 4 ? 1 : 0))}" y="${S.fig}"`
    + ` text-anchor="${i === 0 ? 'start' : i === 4 ? 'end' : 'middle'}">${t}</text>`).join('');
  let html = `<path class="hz" d="M${S.pad} ${S.hz}H${w - S.pad}"/><path class="tk" d="${ticks}"/>`
    + `<path class="sa" d="${arc.join('')}"/><g class="fg">${figs}</g>`;
  for (const b of mks.querySelectorAll('.mk')) {
    const id = b.dataset.mk;
    html += `<circle class="md${id === chosen ? ' on' : ''}" cx="${f1(P(MARK_HOURS[id]).x)}" cy="${S.hz}" r="${id === chosen ? 4.2 : 3}"/>`;
  }
  if (Number.isFinite(fw)) {
    const p = P(fw);
    html += `<g class="fwb${show ? ' on' : ''}" transform="translate(${f1(p.x)} ${S.hz - 10})">${show ? '<circle r="5.4"/>' : ''}${BURST}</g>`;
  }
  if (Number.isFinite(hour) && !show) {
    const p = P(hour), lit = !!chosen && Math.abs(((hour - (MARK_HOURS[chosen] ?? -99)) % 24 + 24) % 24) < 0.05;
    if (instrument && p.up) {
      html += `<path class="guide" d="M${f1(p.x)} ${f1(p.y)}V${S.hz}"/><circle class="halo" cx="${f1(p.x)}" cy="${f1(p.y)}" r="8"/>`;
    }
    html += p.up ? `<circle class="sun${lit ? ' on' : ''}" cx="${f1(p.x)}" cy="${f1(p.y)}" r="4.6"/>`
      : `<path class="mo" transform="translate(${f1(p.x - 6)} ${S.hz - 17}) scale(.6)" d="${MOON_ICONS.phase.match(/d="([^"]+)"/)[1]}"/>`;
  }
  svg.innerHTML = html;
  // the names under their marks, spread apart, never past the horizon's ends
  const bs = [...mks.querySelectorAll('.mk')], ws = bs.map((b) => b.offsetWidth || 50);
  const cs = bs.map((b) => P(MARK_HOURS[b.dataset.mk] ?? 12).x);
  const at = spreadMarks(cs, ws, 0, w, 6);
  bs.forEach((b, i) => { b.style.left = `${Math.round(at[i] - ws[i] / 2)}px`; });
}
// the wind's arrow on the rose, as the chart draws it: a small ring where it comes from, the shaft across, the head where it goes;
// the knots beside the shaft
export function drawRose(svg, { fromDeg = null, kn = null } = {}) {
  const g = svg.querySelector('.wa');
  if (!Number.isFinite(fromDeg)) { g.innerHTML = ''; return; }
  const a = fromDeg * Math.PI / 180, s = Math.sin(a), c = -Math.cos(a), r = 16;
  const tx = 38 + s * r, ty = 40 + c * r, hx = 38 - s * r, hy = 40 - c * r, ux = -s, uy = -c;   // tail (upwind), head, the way it blows
  const px = -uy, py = ux, l = 5.6, wgt = 3.4;
  const head = `M${f1(hx - ux * l + px * wgt)} ${f1(hy - uy * l + py * wgt)}L${f1(hx)} ${f1(hy)}L${f1(hx - ux * l - px * wgt)} ${f1(hy - uy * l - py * wgt)}`;
  const nx = 38 + px * 9.5, ny = 40 + py * 9.5 + 3.6;
  g.innerHTML = `<path d="M${f1(tx + ux * 2.4)} ${f1(ty + uy * 2.4)}L${f1(hx)} ${f1(hy)}${head}" fill="none" stroke="currentColor" stroke-width="1.6"`
    + ` stroke-linecap="round" stroke-linejoin="round"/><circle cx="${f1(tx)}" cy="${f1(ty)}" r="2.4" fill="none" stroke="currentColor" stroke-width="1.3"/>`
    + (Number.isFinite(kn) ? `<text x="${f1(nx)}" y="${f1(ny)}" text-anchor="middle" class="kn">${Math.round(kn)}</text>` : '');
}

// ---- the look: one set of rules for both surfaces (the in-game sheet sits in .lk-view, the plate in #lk-load: the :is() prefix gives the
// rules an id's weight there, past the card's own "#lk-load svg" and button rules) ----
const S = ':is(#lk-load,.lk-view) .cc';
export const COND_CSS = `${S}{--ink:var(--cc-ink,28 35 64);--paper:var(--cc-paper,228 218 198);
  --amb:var(--cc-state,247 192 96);--on-amb:var(--cc-on-state,28 35 64);
  --rule:rgb(var(--ink) / .22);color:rgb(var(--ink));
  font:400 14px/1.2 var(--lk-ui);letter-spacing:.02em}
${S} button{all:unset;box-sizing:border-box;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
${S} button:focus-visible{outline:2px solid rgb(var(--ink));outline-offset:2px;border-radius:6px}
${S} svg{display:block;width:auto;height:auto;fill:none}
${S} h3{all:unset;display:flex;align-items:baseline;justify-content:space-between;gap:12px;min-width:0;margin:0 0 6px}
${S} h3>span{flex:none;font:500 14px/1.2 var(--lk-font);font-variant:small-caps;letter-spacing:.09em}
${S} h3 b{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:400 14px/1.2 var(--lk-ui);font-variant-numeric:tabular-nums;opacity:.86}
${S} section+section,${S} .grp+.grp{border-top:1px solid var(--rule);padding-top:10px}
${S} .sky{position:relative;height:108px}
${S} .arc{position:absolute;left:0;top:0;overflow:visible;touch-action:none;cursor:grab}
${S} .arc .hz{stroke:rgb(var(--ink) / .5);stroke-width:1}
${S} .arc .tk{stroke:rgb(var(--ink) / .4);stroke-width:1}
${S} .arc .sa{fill:none;stroke:rgb(var(--ink) / .5);stroke-width:1}
${S} .arc .fg text{font:400 11px/1 var(--lk-ui);font-variant-numeric:tabular-nums;fill:rgb(var(--ink) / .8)}
${S} .arc .md{fill:rgb(var(--paper));stroke:rgb(var(--ink));stroke-width:1.2}
${S} .arc .md.on{fill:rgb(var(--amb))}
${S} .arc .sun{fill:rgb(var(--paper));stroke:rgb(var(--ink));stroke-width:1.4}
${S} .arc .sun.on{fill:rgb(var(--amb))}
${S} .arc .mo{fill:rgb(var(--ink) / .75)}
${S} .arc .fwb{stroke:rgb(var(--ink));stroke-width:1.2;stroke-linecap:round}
${S} .arc .fwb circle{fill:rgb(var(--amb));stroke:none}
${S} .mks{position:absolute;left:0;right:0;top:78px;height:28px}
${S} .sky.bare{height:94px}${S} .sky.bare .arc{top:-14px}${S} .sky.bare .mks{top:64px}
${S} .mk{position:absolute;top:0;height:28px;display:flex;align-items:center;padding:0 3px;white-space:nowrap;
  font:500 14px/1 var(--lk-font);font-variant:small-caps;letter-spacing:.09em;color:rgb(var(--ink) / .8)}
${S} .mk:hover{color:rgb(var(--ink))}
${S} .mk[aria-checked=true]{color:rgb(var(--ink))}
${S} .mk[aria-checked=true]::before{content:'';flex:none;width:6px;height:6px;margin-right:5px;border-radius:50%;background:rgb(var(--amb));
  box-shadow:0 0 0 1px rgb(var(--on-amb) / .55)}
${S} .fw{position:absolute;right:0;top:-2px;padding:2px 2px 4px;font:italic 400 13px/1.1 var(--lk-font);letter-spacing:.02em;
  color:rgb(var(--ink) / .8);white-space:nowrap}
${S} .fw:hover,${S} .fw.on{color:rgb(var(--ink))}
${S} .moon{position:absolute;left:0;top:0;display:flex;gap:6px}
${S} .rb{display:flex;align-items:center;justify-content:center;width:32px;height:32px;padding:0;border-radius:50%;
  box-shadow:inset 0 0 0 1px rgb(var(--ink) / .34);background:rgb(var(--paper) / .6);transition:background-color .25s}
${S} .rb svg{width:20px;height:20px}
${S} .moon .rb{width:28px;height:28px}${S} .moon .rb svg{width:18px;height:18px}
${S} button.rb:hover,${S} .wx:hover .rb{background:rgb(var(--ink) / .08)}
${S} button.rb[role=radio][aria-checked=true],${S} .wx[aria-checked=true] .rb{background:rgb(var(--amb));color:rgb(var(--on-amb));
  box-shadow:inset 0 0 0 1px rgb(var(--ink) / .55)}
${S} button.rb:focus-visible{border-radius:50%}
${S} .wxs{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:8px}
${S} .wx{display:flex;flex-direction:column;align-items:center;gap:5px;padding:2px 0}
${S} .wx .nm{font:500 14px/1 var(--lk-font);font-variant:small-caps;letter-spacing:.09em;opacity:.8}
${S} .wx[aria-checked=true] .nm{opacity:1}
${S} .wx:focus-visible{outline:none}${S} .wx:focus-visible .rb{outline:2px solid rgb(var(--ink));outline-offset:2px}
${S} .wnd{display:grid;grid-template-columns:76px minmax(0,1fr);gap:12px;align-items:center}
${S} .rose{width:76px;height:76px}
${S} .rose .pt{stroke:currentColor;stroke-opacity:.5;stroke-width:1}
${S} .rose .n,${S} .rose .kn{font:500 9px/1 var(--lk-font);fill:currentColor;stroke:none}
${S} .rose .kn{font:400 10px/1 var(--lk-ui);font-variant-numeric:tabular-nums}
${S} .lvs{display:flex;flex-direction:column}
${S} .lv{display:grid;grid-template-columns:24px minmax(0,1fr) auto;align-items:center;column-gap:8px;height:28px;padding:0 4px 0 0;color:rgb(var(--ink) / .8)}
${S} .lv .fb{display:flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:50%}
${S} .lv .fb svg{width:20px;height:20px}
${S} .lv .nm{font:500 14px/1 var(--lk-font);font-variant:small-caps;letter-spacing:.09em;white-space:nowrap;overflow:hidden;text-overflow:clip}
${S} .lv .rg{font:400 13px/1 var(--lk-ui);font-variant-numeric:tabular-nums;opacity:.9;white-space:nowrap}
${S} .lv:hover{color:rgb(var(--ink))}
${S} .lv[aria-checked=true]{color:rgb(var(--ink))}
${S} .lv[aria-checked=true] .fb{background:rgb(var(--amb));color:rgb(var(--on-amb))}
:where(html[data-hand=touch],:root[data-f-finger-targets=on]) ${S} .mk{height:44px}
:where(html[data-hand=touch],:root[data-f-finger-targets=on]) ${S} .sky{height:124px}
:where(html[data-hand=touch],:root[data-f-finger-targets=on]) ${S} .sky.bare{height:110px}
:where(html[data-hand=touch],:root[data-f-finger-targets=on]) ${S} .lv{height:40px}
:where(html[data-hand=touch],:root[data-f-finger-targets=on]) ${S} .rb{width:44px;height:44px}
:where(html[data-hand=touch],:root[data-f-finger-targets=on]) ${S} .moon .rb{width:36px;height:36px}
@media (prefers-reduced-motion:reduce){${S} .rb{transition:none}}`;
// drag the sun along its arc, or press the arc: it follows the pointer and lands on the nearest mark when let go (the same pick as a
// press on that mark). The fireworks' burst is a mark too where the strip draws it (state().fw, the show's hour): a press on the burst
// picks 'fireworks', never the Night mark beyond it. ids(): the marks' ids; pick(id): the surface's own pick; state(): drawSky's options
// now (to draw the sun back on a cancel)
export function sunDrag(el, { ids, pick, state = () => ({}) }) {
  const svg = el.querySelector('.arc');
  let on = false;
  const w = () => el.clientWidth || 288, x = (e) => e.clientX - svg.getBoundingClientRect().left;
  const hr = (e) => Math.max(0, Math.min(23.99, 24 * (x(e) - SKY.pad) / (w() - 2 * SKY.pad)));
  const near = (e) => {
    const fw = state().fw;
    return Number.isFinite(fw) ? pickNear(x(e), w(), [...ids(), 'fireworks'], SKY, { ...MARK_HOURS, fireworks: fw }) : pickNear(x(e), w(), ids());
  };
  const show = (e) => { const id = near(e); drawSky(el, { ...state(), hour: hr(e), chosen: id === 'fireworks' ? null : id, show: id === 'fireworks' }); };
  const down = (e) => { e.stopPropagation(); on = true; svg.setPointerCapture?.(e.pointerId); show(e); };
  const move = (e) => { if (on) show(e); };
  const up = (e) => { if (!on) return; on = false; const id = near(e); if (id) pick(id); else drawSky(el, state()); };
  const cancel = () => { if (!on) return; on = false; drawSky(el, state()); };
  svg.addEventListener('pointerdown', down); svg.addEventListener('pointermove', move);
  svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', cancel);
  return () => { svg.removeEventListener('pointerdown', down); svg.removeEventListener('pointermove', move); svg.removeEventListener('pointerup', up);
    svg.removeEventListener('pointercancel', cancel); };
}
