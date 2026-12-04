// The Logbook as a bound book: one book per activity, two skins of one look.
//   the boat's (Just sail, Cruise, Regatta) reads "The Log of Halcyon": Voyages · Moments · Seamanship · Words.
//   Tessie reads "Tessie's Book": Bounty · Skills.
//   Both carry the common sections after a gap on the fore-edge: Places · Corners · The lake.
// Neither book shows the other's own pages: the activity is read at each open (the Menu card's pick while the card is up, else the
// one played). The skin follows the surface under the book: sand paper with navy ink over the Menu card or the chart, navy pages
// with cream ink over the live lake; it is set at each open and follows a chart that opens or closes under it (a 0.25 s fade).
//
// The book is sized from the window (at most about 70 % of its width and 80 % of its height, 760 × 520 px at the most, the page's
// proportion kept) and reflows live on a resize; below 720 px wide or 480 px tall (and on a phone) it shows one page at a time.
// Long lists scroll inside their page; the page itself never scrolls.
//
// Keys: Tab and Shift+Tab turn the pages through the whole book; ← → turn inside a section; ↑ ↓ walk the index tabs (or the
// page's buttons); Esc closes back to where it was. The book is a dialog; the tabs are a tablist; a polite live line says the page.
//
// It reads, never writes, the records the game keeps: the logbook's finds (src/ui/logbook.js entries), today's line, the skills
// mastered and the challenges' bests, the sailor's words, the cups' hunts (corners), Tessie's bounty and skills (her page source,
// ui/tessieLog.js), the lake's facts and the voyage log (ui/voyageLog.js) when there is one.
//   const book = createLogBook({ entries: () => core.entries, chart, track: () => pts, ... });
//   book.open() / book.close() / book.toggle() / book.show('places') / book.update() each frame
import { BOOK_CSS } from './bookCss.js';
import { SIL } from '../../src/ui/logbook.js';
import { MARGIN, SIGN } from '../../src/ui/skipper.js';
import { SKILLS } from '../../src/sail/skills.js';
import { CHALLENGES } from '../../src/sail/challenges.js';
import { closeOnOutside } from '../../src/ui/cardClose.js';
import { pageFocus } from '../../src/ui/focusStack.js';
import { shipClock } from '../../src/ui/shipClock.js';
import { uniqueFaces } from '../../src/ui/fontFaces.js';

const KN = 0.514444, NM = 1852;
export const BOOK = Object.freeze({ maxW: 760, maxH: 520, ratio: 760 / 520, wFrac: 0.7, hFrac: 0.8, oneBelowW: 720, oneBelowH: 480, oneMaxW: 680, oneMaxH: 520, tabW: 112, tabWOne: 92, minSpreadW: 680 });   // tabW, tabWOne: the level index tabs out of the fore-edge; under minSpreadW a page is too narrow for the log's five columns: one page

// ---- the sections ----
export const SECTIONS = Object.freeze({
  voyages: { name: 'Voyages', short: 'Voyages' }, moments: { name: 'Moments', short: 'Moments' }, seamanship: { name: 'Seamanship', short: 'Skills' }, words: { name: 'Words', short: 'Words' },
  bounty: { name: 'Bounty', short: 'Bounty' }, boats: { name: 'Boats', short: 'Boats' }, skills: { name: 'Skills', short: 'Skills' },
  places: { name: 'Places', short: 'Places', common: true }, corners: { name: 'Corners', short: 'Corners', common: true }, lake: { name: 'The lake', short: 'Lake', common: true },
});
const OWN = { boat: ['voyages', 'moments', 'seamanship', 'words'], tessie: ['bounty', 'boats', 'skills'] };
export const COMMON = Object.freeze(['places', 'corners', 'lake']);
export const sectionsFor = (book) => [...(OWN[book] ?? OWN.boat), ...COMMON];
// the old card's page names (the dials, the Menu, Tessie's door) to a section and its book
const ALIAS = { log: 'voyages', sea: 'seamanship', chart: 'lake', tessie: 'bounty' };
export function resolveShow(p, has = { tessie: true }) {
  const id = ALIAS[p] ?? p;
  if (id === 'bounty' || id === 'boats' && has.tessie || (p === 'skills' && has.tessie)) return has.tessie ? { book: 'tessie', section: id } : { book: 'boat', section: 'voyages' };
  if (SECTIONS[id]) return { book: COMMON.includes(id) ? null : 'boat', section: id };
  return { book: null, section: null };
}

// ---- the layout: from the window, live ----
// narrow: the device's screen is a phone's (data-screen~=narrow); menuRight: the Menu card's right edge when the book opens over it
export function bookLayout({ vw, vh, narrow = false, menuRight = null } = {}) {
  const B = BOOK, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let one = narrow || vw < B.oneBelowW || vh < B.oneBelowH, s, W, H;
  if (!one) {
    s = clamp(Math.min(vw / 1280, vh / 720), 0.86, 1);   // the type at 1 on a large window: the book is capped, its type with it
    W = Math.min(B.wFrac * vw, B.maxW * s); H = Math.min(B.hFrac * vh, B.maxH * s);
    if (W / H > B.ratio) W = H * B.ratio; else H = W / B.ratio;
    if (W < B.minSpreadW) one = true;
  }
  if (one) {
    s = clamp(Math.min(vw / 860, vh / 520), 0.84, 1);
    const tab = B.tabWOne * s;
    W = Math.max(240, Math.min(vw - 24 - tab, B.oneMaxW)); H = Math.max(220, Math.min(vh - 20, B.oneMaxH));
  }
  const tab = (one ? B.tabWOne : B.tabW) * s, total = W + tab;
  let x = (vw - total) / 2;
  if (menuRight != null && !one) { const room = vw - menuRight - 16 - 16; if (room >= total) x = menuRight + 16 + (room - total) / 2; }
  const y = Math.max(10, (vh - H) / 2);
  return { one, s: +s.toFixed(4), W: Math.round(W), H: Math.round(H), x: Math.round(Math.max(8, x)), y: Math.round(y) };
}

// ---- words for the page ----
const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const cap1 = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
export const dayOf = (date) => shipClock({ hour: 0, date })?.full.split(' · ')[0] ?? '';
export const timeOf = (hour) => (Number.isFinite(hour) ? shipClock({ hour }).time : '');
export function summaryLine(v) {
  if (!v) return '';
  const parts = [];
  // the time sailed (the voyage's own seconds: the day's clock runs faster than sailing time, so the rows' hours span more)
  if (v.dur > 0) parts.push(`${v.dur >= 3600 ? `${Math.floor(v.dur / 3600)} h ${Math.round((v.dur % 3600) / 60)} min` : `${Math.max(1, Math.round(v.dur / 60))} min`} sailed`);
  parts.push(`${((v.dist ?? 0) / NM).toFixed(1)} nm`);
  if (v.best > 0) parts.push(`best ${(v.best / KN).toFixed(1)} kn`);
  return parts.join(' · ');
}
const trackDist = (pts) => { let d = 0; for (let j = 1; j < pts.length; j++) d += Math.hypot(pts[j][0] - pts[j - 1][0], pts[j][1] - pts[j - 1][1]); return d; };

// ---- the chart sketch: the bay's shore in ink, the lines in blue, a few names (pure: a string of SVG) ----
const VB_W = 400, VB_H = 250;
// fit 'line': the frame around the line (at least minSpan m across), the shore and the names inside it; else the bay and every line
export function sketchSvg({ chart = null, lines = [], names = [], places = null, found = () => false, boat = null, w = VB_W, h = VB_H, fit = 'bay', minSpan = 1600 } = {}) {
  const B = chart?.bounds ?? { x0: -1150, x1: 1150, z0: -2000, z1: 2050 };
  const pts = lines.flatMap((l) => l.pts ?? []);
  let x0 = B.x0, x1 = B.x1, z0 = B.z0, z1 = B.z1;
  if (pts.length) {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    for (const [x, z] of pts) { a = Math.min(a, x); b = Math.max(b, x); c = Math.min(c, z); d = Math.max(d, z); }
    const inBay = a > B.x0 - 2500 && b < B.x1 + 2500 && c > B.z0 - 2500 && d < B.z1 + 2500;
    if (fit === 'line') { const span = Math.max(minSpan, b - a, (d - c) * w / h) / 2, cx = (a + b) / 2, cz = (c + d) / 2; x0 = cx - span; x1 = cx + span; z0 = cz - span * h / w; z1 = cz + span * h / w; }
    else if (inBay) { x0 = Math.min(x0, a); x1 = Math.max(x1, b); z0 = Math.min(z0, c); z1 = Math.max(z1, d); }
    else { const span = Math.max(1500, b - a, d - c) * 0.6, cx = (a + b) / 2, cz = (c + d) / 2; x0 = cx - span; x1 = cx + span; z0 = cz - span; z1 = cz + span; }
  }
  const pad = 0.06 * Math.max(x1 - x0, z1 - z0); x0 -= pad; x1 += pad; z0 -= pad; z1 += pad;
  // fit the world box into w × h, uniform, centred
  const k = Math.min(w / (x1 - x0), h / (z1 - z0)), ox = (w - (x1 - x0) * k) / 2 - x0 * k, oz = (h - (z1 - z0) * k) / 2 - z0 * k;
  const X = (x) => (x * k + ox).toFixed(1), Y = (z) => (z * k + oz).toFixed(1);
  const path = (list, minPx = 1.5) => { let out = '', lx = null, ly = null; for (const p of list) { const px = p[0] * k + ox, py = p[1] * k + oz; if (lx != null && Math.hypot(px - lx, py - ly) < minPx) continue; out += `${out ? 'L' : 'M'}${px.toFixed(1)} ${py.toFixed(1)}`; lx = px; ly = py; } return out; };
  let svg = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" aria-hidden="true">`;
  if (chart?.shore?.length) {
    // the shore's ink, broken where the ring runs along or off the frame (no chord across the water)
    let seg = [], d = '';
    const flush = () => { if (seg.length > 1) d += path(seg); seg = []; };
    chart.shore.forEach((p, j, a) => { if (j && Math.hypot(p[0] - a[j - 1][0], p[1] - a[j - 1][1]) > 400) flush(); seg.push(p); });
    flush();
    svg += `<path class="shore" d="${d}"/>`;
    if (chart.island?.length) svg += `<path class="isle" d="${path(chart.island, 1)}Z"/>`;
  }
  for (const l of lines) if ((l.pts?.length ?? 0) > 1) svg += `<path class="trk ${l.cls ?? ''}" d="${path(l.pts, 2)}"/>`;
  if (places) for (const [id, p] of Object.entries(places)) {
    if (!p) continue; const px = p.x * k + ox, py = p.z * k + oz; if (px < 0 || py < 0 || px > w || py > h) continue;
    svg += found(id) ? `<path class="pl" d="M${(px - 4).toFixed(1)} ${py.toFixed(1)}l4 -4 4 4 -4 4z"/>` : `<path class="pl no" d="M${(px - 3.5).toFixed(1)} ${py.toFixed(1)}l3.5 -3.5 3.5 3.5 -3.5 3.5z"/>`;
  }
  // a few names in the frame, none on top of another
  const placed = [];
  for (const n of names) {
    const px = n.x * k + ox, py = n.z * k + oz;
    if (px < 8 || py < 14 || px > w - 60 || py > h - 8) continue;
    if (placed.some(([qx, qy]) => Math.abs(qx - px) < 70 && Math.abs(qy - py) < 14)) continue;
    placed.push([px, py]); svg += `<text x="${(px + 6).toFixed(1)}" y="${(py + 4).toFixed(1)}">${esc(n.text)}</text>`;
    if (placed.length >= 6) break;
  }
  if (boat) svg += `<g transform="translate(${X(boat.x)} ${Y(boat.z)}) rotate(${((boat.heading ?? 0) * 180 / Math.PI).toFixed(1)})"><path class="boat" d="M0 -6L3.4 3.5H-3.4Z"/></g>`;
  // north and a scale bar of a round length
  const nice = [100, 200, 500, 926, 1852, 3704, 9260].find((m) => m * k > 40) ?? 9260, bar = nice * k;
  const word = nice >= 926 ? `${nice === 926 ? '½' : Math.round(nice / NM)} nm` : `${nice} m`;
  svg += `<path class="shore" d="M${(w - 12 - bar).toFixed(1)} ${h - 10}h${bar.toFixed(1)}"/><text class="sc" x="${w - 12}" y="${h - 15}" text-anchor="end">N ↑ · ${word}</text></svg>`;
  return svg;
}

// the stamp of one place or moment: its sketch, inked and cancelled with the day when reached, dashed and faint until then
function stampHtml(e, { date, picture = false }) {
  const got = !!e.foundAt, day = dayOf(date);
  const [dd, mon] = day.split(' ');
  const when = got ? `${e.kind === 'place' ? 'reached' : 'found'} ${day}${Number.isFinite(e.hour) ? `, ${timeOf(e.hour)}` : ''}` : (e.kind === 'place' ? 'not yet reached' : 'not yet');
  const pic = picture && got && e.image ? `<img alt="" src="${e.image}">` : '';
  return `<div class="lb-st${got ? '' : ' no'}" role="listitem"><div class="lb-stamp"><svg viewBox="0 0 160 100" aria-hidden="true"><path d="${SIL[e.id] ?? SIL.island}"/></svg>${pic}${got ? `<span class="lb-cancel" aria-hidden="true"><b>${esc(dd)}</b>${esc((mon ?? '').toUpperCase())}</span>` : ''}</div>`
    + `<div class="lb-stx"><div class="n">${esc(e.name)}</div>${(e.kind === 'place' ? PLACE_WHERE : MOMENT_HOW)[e.id] ? `<div class="w">${esc((e.kind === 'place' ? PLACE_WHERE : MOMENT_HOW)[e.id])}</div>` : ''}<div class="s${got ? '' : ' lb-hand'}">${esc(when)}</div>${got && e.sound ? `<span class="lb-snd"><span aria-hidden="true">♪</span> ${esc(e.sound)}</span>` : ''}</div></div>`;
}

// ---- plain words for a newcomer: where each place is, how each moment comes, what each skill and challenge asks ----
export const PLACE_WHERE = Object.freeze({
  island: 'Fannette Island, in the middle of Emerald Bay', waterfall: 'Eagle Falls, at the head of Emerald Bay', house: 'Vikingsholm, the stone house at the head of the bay',
  narrows: 'the narrow mouth of Emerald Bay', harbour: 'Lakeside Marina, by Ski Run in South Lake', light: 'the light by Eagle Point, at the mouth of the bay',
  ruin: 'the tea house ruin on top of Fannette Island; binoculars find it too',
});
export const MOMENT_HOW = Object.freeze({
  gust: 'a sudden stronger puff of wind', tack: 'turn the bow through the wind to the other side', round: 'sail all the way round Fannette Island',
  sunset: 'still sailing after the sun goes down', anchor: 'drop the anchor in a quiet spot', aground: 'the keel touches the bottom (best avoided)',
  milkyway: 'a clear dark night: look up', sail: 'another sailboat seen through the binoculars', fireworks: 'the Fourth of July show, seen from the water', kayak: 'a gentle bump with a kayak',
});
export const SKILL_GLOSS = Object.freeze({
  steering: 'hold a steady course with small turns of the wheel', trim: 'set the sail so the ribbons on it stream back', nogo: 'no boat sails straight into the wind: turn away from it',
  tacking: 'turn the bow through the wind to the other side', gybing: 'turn the stern through the wind, under control', gusts: 'spot the dark patches of stronger wind and ease through them',
  groove: 'sail close to the wind at full speed', heavy: 'sail in strong wind without being knocked flat', shifts: 'turn with the wind when it changes direction',
  surfing: 'ride the waves downwind for a burst of speed',
});
export const CHALLENGE_GLOSS = Object.freeze({
  round: 'sail round Fannette Island as fast as you can', beat: 'sail upwind from the mouth to the head of the bay', narrows: 'pass the narrows cleanly, clear of the shallows',
  surf: 'surf downwind at your best speed', sloop: 'finish ahead of another sloop', moor: 'dock at Lakeside Marina without a bump',
});
const chunk = (list, n) => { const out = []; n = Math.max(1, n); for (let k = 0; k < list.length; k += n) out.push(list.slice(k, k + n)); return out.length ? out : [[]]; };

// ---- the book ----
export function createLogBook({
  root = globalThis.document?.body, entries = () => [], chart = null, track = () => [], lastTrack = () => null, position = () => null,
  seamanship = null, words = null, corners = null, tessie = null, voyages = null, facts = [], names = [], notes = () => [],
  activity = () => 'boat', skin = () => 'navy', menuRight = () => null, boatName = 'Halcyon', date = () => '2026-07-04',
  onOpen = null, onClose = null, reducedMotion = null,
} = {}) {
  const doc = globalThis.document;   // the page's document (the book mounts on its body)
  if (!doc.getElementById('lb-book-css')) { const st = doc.createElement('style'); st.id = 'lb-book-css'; st.textContent = uniqueFaces(BOOK_CSS); doc.head.appendChild(st); }
  const rm = () => reducedMotion ?? (globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const el = doc.createElement('div'); el.className = 'lk-log lb'; el.dataset.state = 'closed'; el.dataset.skin = 'navy'; root.appendChild(el);
  el.innerHTML = `<div class="lb-book" role="dialog" aria-modal="false" tabindex="-1" aria-describedby="lb-keys"><div class="lb-cover"></div>
    <div class="lb-spread" id="lb-pages" role="tabpanel"></div><div class="lb-ribbon" aria-hidden="true"></div>
    <div class="lb-tabs" role="tablist" aria-orientation="vertical"></div>
    <button class="lb-close" type="button" data-close aria-label="close the logbook">×</button>
    <span class="lb-sr" id="lb-keys">Tab turns the page; the left and right arrows turn inside a section; the up and down arrows move between sections; Escape closes.</span><span class="lb-sr" aria-live="polite"></span></div>`;
  const bookEl = el.querySelector('.lb-book'), spread = el.querySelector('.lb-spread'), tabsEl = el.querySelector('.lb-tabs'), ribbon = el.querySelector('.lb-ribbon'), live = el.querySelector('[aria-live]');

  let state = 'closed', book = 'boat', secs = sectionsFor('boat'), sec = 0, sp = 0, lay = null, built = null, sig = '', sigT = 0, returnFocus = null, forced = null, lastSkin = null;
  const hasTessie = () => !!tessie;
  const title = () => (book === 'tessie' ? `${tessie?.name ?? 'Tessie'}’s Book` : `The Log of ${boatName}`);

  // ---- the sources, read afresh at each build ----
  const allEntries = () => { try { return entries() ?? []; } catch { return []; } };
  const seaState = () => { try { return seamanship?.state?.() ?? {}; } catch { return {}; } };
  const cornerPages = () => { try { return corners?.() ?? []; } catch { return []; } };
  const tessieViews = () => { try { return tessie?.views?.() ?? []; } catch { return []; } };
  const voyageList = () => { try { return voyages?.list?.() ?? null; } catch { return null; } };
  const nowTrack = () => { try { return (track() ?? []).map((p) => [p.x, p.z, p.v ?? 0]); } catch { return []; } };
  function signature() {
    const e = allEntries().filter((x) => x.foundAt).length, s = seaState(), m = Object.keys(s.mastered ?? {}).length + Object.keys(s.bests ?? {}).length;
    const c = cornerPages().reduce((n, h) => n + (h.found ?? 0), 0), w = words?.metCount ?? words?.met?.()?.length ?? 0;
    const t = book === 'tessie' ? tessieViews().map((v) => `${v.label}${(v.rows ?? []).map((r) => r.g).join()}`).join('|') : '';
    const v = (voyageList() ?? []).map((x) => `${x.n}:${x.rows?.length ?? 0}`).join(',');
    return `${e}|${m}|${c}|${w}|${t.length}:${t.slice(-80)}|${v}`;
  }

  // ---- the pages: each section a list of units (a voyage, a hunt), each unit a list of pages { head, body, foot, cls } ----
  function caps() {
    const s = lay.s, bodyH = lay.bodyH, pageW = lay.pageW;
    const cols = pageW > 470 ? 2 : 1;
    return {
      table: Math.max(4, Math.floor((bodyH - 26 * s) / (31 * s))),
      stamps: cols * Math.max(1, Math.floor((bodyH + 12 * s) / (94 * s))), cols,
      sea: Math.max(2, Math.floor(bodyH / (64 * s))),
      words: Math.max(2, Math.floor(bodyH / (70 * s))),
      rows: Math.max(3, Math.floor(bodyH / (34 * s))),
      facts: Math.max(2, Math.floor(bodyH / (52 * s))),
      sketchH: Math.max(120, Math.min(bodyH * 0.62, (pageW - 30) / 1.6)),
    };
  }
  const head = (h, meta = '', sc = '') => `<h3 class="lb-h">${h}${meta ? `<i>${meta}</i>` : ''}</h3>${sc ? `<span class="lb-sc">${sc}</span>` : ''}`;
  const scriptHead = (sc = '') => `<span class="lb-script">${esc(title())}</span>${sc ? `<span class="lb-sc">${sc}</span>` : ''}`;
  const blank = () => ({ head: '', body: '', foot: '', cls: 'blank' });

  function voyagePages(C) {
    const list = voyageList(), day = dayOf(date());
    const vs = list?.length ? list : [{ n: 1, today: true, date: date(), rows: [], track: nowTrack().map(([x, z]) => [x, z]), dist: trackDist(nowTrack()), best: nowTrack().reduce((m, p) => Math.max(m, p[2]), 0), dur: 0 }];
    const s = seaState(), mastered = SKILLS.map((k) => k.id).filter((id) => s.mastered?.[id]);
    const today = allEntries().filter((e) => e.foundAt && new Date(e.foundAt).toDateString() === new Date().toDateString()).map((e) => e.name);
    return vs.map((v) => {
      const rows = v.rows ?? [], parts = chunk(rows, C.table), vday = dayOf(v.date ?? date()) || day;
      const pages = parts.map((part, pi) => {
        const filler = Math.max(0, C.table - part.length - (rows.length ? 0 : 1));
        const tr = part.map((r) => `<tr><td>${esc(timeOf(r.h))}</td><td>${esc(r.place)}</td><td>${Number.isFinite(r.kn) ? `${esc(r.from ?? '')} ${Math.round(r.kn)}` : ''}</td><td>${Number.isFinite(r.course) ? `${String(Math.round(r.course) % 360).padStart(3, '0')}°` : '—'}</td><td class="rm">${esc(r.rm ?? '')}</td></tr>`).join('')
          + (rows.length ? '' : `<tr><td colspan="5" class="rm">${v.today ? 'The log writes itself as you sail.' : 'No entries.'}</td></tr>`)
          + '<tr aria-hidden="true"><td></td><td></td><td></td><td></td><td class="rm"></td></tr>'.repeat(filler);
        const hd = pi === 0 ? scriptHead(`Voyage ${v.n} · ${esc(vday)}`) : `<span class="lb-sc" style="margin-left:0">Voyage ${v.n} · continued</span>`;
        return { head: hd, body: `<table class="lb-log"><caption class="lb-sr">Voyage ${v.n}</caption><colgroup><col class="c-t"><col class="c-p"><col class="c-w"><col class="c-c"><col></colgroup><thead><tr><th scope="col">Time</th><th scope="col">Place</th><th scope="col" abbr="Wind in knots">Wind <span class="u">kn</span></th><th scope="col" abbr="Course"><span class="lg">Course</span><span class="sh">Co.</span></th><th scope="col">Remarks</th></tr></thead><tbody>${tr}</tbody></table>`, foot: v.today ? '' : summaryLine(v) };   // no voyage yet: no numbers
      });
      // the facing page: the day's chart in ink, the line dashed in blue, the skipper's margin note
      const note = mastered.length ? MARGIN[mastered[(v.n - 1) % mastered.length]] : null;
      const lines = [];
      if (v.today) { const lt = lastTrack(); if (lt?.length > 1) lines.push({ pts: lt.map(([x, z]) => [x, z]), cls: 'old' }); }
      lines.push({ pts: v.track ?? [] });
      const svg = sketchSvg({ chart, lines: v.today ? lines : lines.filter((l) => l.cls !== 'old'), names, places: chart?.places, found: (id) => allEntries().some((e) => e.id === id && e.foundAt), boat: v.live || v.today ? position() : null, fit: (v.track?.length ?? 0) > 1 ? 'line' : 'bay' });
      const finds = v.finds ?? (v.today ? today : []);
      const drawn = (v.track?.length ?? 0) > 1;
      // the ship's clock from cast off to now (the day runs faster than sailing: the foot gives the time sailed)
      const span = Number.isFinite(v.start) && Number.isFinite(v.h1) && v.h1 !== v.start ? `${timeOf(v.start)}–${timeOf(v.h1)}` : '';
      pages.push({ head: head('the chart', `${v.today || v.live ? 'today' : esc(vday)}${span ? `, ${span}` : ''}`),
        body: `<div class="lb-sketch" role="img" aria-label="${drawn ? `the chart with voyage ${v.n}'s line` : 'the chart of Emerald Bay'}" style="height:${Math.round(C.sketchH)}px">${svg}</div>${drawn ? '' : '<p class="lb-hand lb-none">Set sail: your line is drawn here as you go.</p>'}${note ? `<div class="lb-note"><div class="lb-hand">${esc(note)}</div><div class="lb-sig">${esc(SIGN)}</div></div>` : ''}${v.live || v.today ? movedHtml() : ''}`,
        foot: finds.length ? `new: ${esc(finds.slice(0, 4).join(', '))}` : '' });
      return pages;
    });
  }
  // the session's plain lines ("Moved to The narrows"), under today's chart
  const movedHtml = () => { let l = []; try { l = notes() ?? []; } catch { l = []; } return l.length ? `<p class="lb-hand lb-moved">${l.map(esc).join(' · ')}</p>` : ''; };
  function stampPages(kind, C) {
    const list = allEntries().filter((e) => e.kind === kind), got = list.filter((e) => e.foundAt).length;
    const parts = chunk(list, C.stamps);
    return [parts.map((part, pi) => ({
      head: pi === 0 ? head(kind === 'place' ? 'Places' : 'Moments', `${got} of ${list.length}`, kind === 'place' ? 'every book' : '') : '',
      body: `<div class="lb-stamps" role="list" style="--cols:${C.cols}">${part.map((e) => stampHtml(e, { date: date(), picture: kind === 'moment' })).join('')}</div>`,
      foot: kind === 'place' && pi === 0 ? 'reached by any boat or by Tessie' : '',
    }))];
  }
  function seaPages(C) {
    const s = seaState(), m = s.mastered ?? {}, b = s.bests ?? {};
    const one = (k, isCh) => { const got = isCh ? b[k.id] != null : !!m[k.id], note = !isCh && got ? MARGIN[k.id] : null;
      return `<div class="lb-sk${got ? '' : ' no'}" role="listitem"><svg viewBox="0 0 160 100" aria-hidden="true"><path d="${k.sil ?? SIL.island}"/></svg><div><span class="n">${esc(k.name)}</span>${isCh && got ? `<span class="lb-chip">${esc(b[k.id])}</span>` : ''}`
        + `${note ? `<span class="lb-hand">${esc(note)}<span class="sg">${esc(SIGN)}</span></span>` : `<span class="w">${esc((isCh ? CHALLENGE_GLOSS : SKILL_GLOSS)[k.id] ?? '')}${got ? '' : ' · not yet'}</span>`}</div></div>`; };
    const units = [];
    for (const [label, list, isCh] of [['Skills', seamanship?.skills ?? SKILLS, false], ['Challenges', seamanship?.challenges ?? CHALLENGES, true]]) {
      const got = list.filter((k) => (isCh ? b[k.id] != null : !!m[k.id])).length;
      units.push(chunk(list, C.sea).map((part, pi) => ({ head: pi === 0 ? head(label, `${got} of ${list.length}`) : '', body: `<div class="lb-sea" role="list">${part.map((k) => one(k, isCh)).join('')}</div>`, foot: label === 'Skills' && pi === 0 ? 'the skipper’s notes, in pencil' : '' })));
    }
    return [units.flat()];
  }
  function wordPages(C) {
    if (!words) return [[{ head: head('Sailor’s words'), body: '<p class="lb-hand lb-none">Words appear here as you meet them on the water.</p>', foot: '' }]];
    const met = (words.met?.() ?? []).slice().sort((a, b) => String(words.metAt?.(a.id) ?? '').localeCompare(String(words.metAt?.(b.id) ?? '')));
    const meta = `${met.length} of ${words.total ?? met.length} met`;
    if (!met.length) return [[{ head: head('Sailor’s words', meta), body: '<p class="lb-hand lb-none">Words appear here as you meet them on the water.</p>', foot: '' }]];
    const more = met.length < (words.total ?? met.length) ? '<p class="lb-hand lb-none">More words appear here as you meet them on the water: each one with what it means.</p>' : '';
    const wp = chunk(met, C.words);
    return [[...wp.map((part, pi) => ({ head: pi === 0 ? head('Sailor’s words', meta) : '',
      body: `<div class="lb-rows" role="list">${part.map((t) => { const w = words.gloss(t.id) ?? {}; return `<div class="lb-w" role="listitem"><span class="t">${esc(w.term ?? t.id)}</span><span class="g">${esc(w.gloss ?? '')}</span><span class="y lb-hand">${esc(w.why ?? '')}</span></div>`; }).join('')}</div>${pi === wp.length - 1 && part.length < C.words ? more : ''}`, foot: '' }))]];
  }
  function cornerPagesHtml(C) {
    const hs = cornerPages();
    if (!hs.length) return [[{ head: head('Corners', '', 'every book'), body: '<p class="lb-hand lb-none">Corners appear here as you find them.</p>', foot: 'found in any mode' }]];
    return hs.map((h) => chunk(h.rows ?? [], C.rows).map((part, pi) => ({ head: pi === 0 ? head(esc(h.name), `${h.found} of ${h.of} found`, 'every book') : '',
      body: `<div class="lb-rows" role="list">${part.map((r) => { const got = r.foundAt != null; return `<div class="lb-r${got ? '' : ' no'}" role="listitem"><span class="t">${got ? '◆' : '◇'} ${esc(r.name)}</span><span class="g${got ? '' : ' lb-hand'}">${got ? (r.foundAt ? `found ${esc(/^\d{4}-\d\d-\d\d$/.test(r.foundAt) ? dayOf(r.foundAt) : r.foundAt)}` : 'found') : esc(r.clue ?? '')}</span></div>`; }).join('')}</div>`,
      foot: 'found in any mode' })));
  }
  function lakePages(C) {
    const lines = [], lt = lastTrack();
    for (const v of voyageList() ?? []) if (v.track?.length > 1) lines.push({ pts: v.track, cls: 'other' });
    if (lt?.length > 1) lines.push({ pts: lt.map(([x, z]) => [x, z]), cls: 'old' });
    const t = nowTrack(); if (t.length > 1) lines.push({ pts: t.map(([x, z]) => [x, z]) });
    const svg = sketchSvg({ chart, lines, names, places: chart?.places, found: (id) => allEntries().some((e) => e.id === id && e.foundAt) });
    const out = [{ head: head('The lake', 'all your lines', 'every book'), body: `<div class="lb-sketch" role="img" aria-label="the chart with every line you have sailed" style="height:${Math.round(C.sketchH)}px">${svg}</div>${lines.length ? '' : '<p class="lb-hand lb-none">Your lines appear here after a sail.</p>'}<p class="lb-hand" style="margin-top:10px">${esc(facts[0] ?? '')}</p>`, foot: 'every voyage, in every book' }];
    chunk(facts.slice(1), C.facts).forEach((part, pi) => out.push({ head: pi === 0 ? head('Lake Tahoe', 'facts') : '', body: `<div class="lb-rows" role="list">${part.map((f) => `<div class="lb-fact lb-hand" role="listitem">${esc(f)}</div>`).join('')}</div>`, foot: '' }));
    return [out];
  }
  // one Boats entry: the side sketch, the lines, a cancel stamp once met; unseen is a dashed outline with the timetable hint only
  const entryHtml = (e) => `<div class="lb-en ${e.state}${e.ph ? ' ph' : ''}" role="listitem" data-entry="${esc(e.id)}" data-state="${e.state}"><div class="lb-es">${e.sketch}${e.stamp ? `<span class="lb-cancel" aria-hidden="true"><b>${esc(e.stamp.d)}</b>${esc(e.stamp.m)}</span>` : ''}</div>`
    + `<div class="lb-et"><span class="n">${esc(e.name)}</span><span class="k">${esc(e.kind)}</span><span class="h">${esc(e.hint)}</span><span class="c">${esc(e.can)}</span>`
    + `${e.story ? `<span class="s lb-hand">${esc(e.story)}</span>` : '<span class="s lb-hand">…</span>'}`
    + `${e.count ? `<span class="m">${esc([e.count, ...e.records, ...(e.first ? [`first ${e.first}`] : [])].join(' · '))}</span>` : e.soon ? '<span class="m">not on the water yet</span>' : ''}</div></div>`;
  // the entries' pages, filled by an estimate of each one's height (its lines wrap at the text column; a met entry carries its records)
  function fitEntries(list, C) {
    const s = lay.s, cpl = Math.max(14, Math.floor((lay.pageW - 114 * s) / (5.9 * s)));
    const rows = (t, k = 1) => Math.max(1, Math.ceil(String(t ?? '').length / (cpl * k)));
    const high = (e) => 17.5 * s * (1 + rows(e.kind) + rows(e.hint) + rows(e.can) + rows(e.story ?? '…', 0.86)
      + (e.count ? rows([e.count, ...e.records, e.first ? `first ${e.first}` : ''].join(' · ')) : e.soon ? 1 : 0)) + 14 * s;
    const pages = [[]]; let used = 0;
    for (const e of list) { const h = Math.max(100 * s, high(e)); if (used + h > lay.bodyH && pages.at(-1).length) { pages.push([]); used = 0; } pages.at(-1).push(e); used += h; }
    return pages;
  }
  function tessiePages(which, C) {
    const vs = tessieViews(), skills = vs.filter((v) => v.id === 'skills'), sets = vs.filter((v) => v.id !== 'skills' && v.id !== 'boats');
    const lead = vs[0]?.lead ? `<div class="lb-lead">${vs[0].lead}</div>` : '';
    const rowsHtml = (rows) => `<div class="lb-rows" role="list">${rows.map((r) => `<div class="lb-r${r.got ? '' : ' no'}" role="listitem" data-row="${esc(r.id)}"${r.press ? ' data-press tabindex="0"' : ''}><span class="t">${r.t}</span><span class="g">${r.g}</span></div>`).join('')}</div>`;
    const label = (l) => { const m = /^(.*?)<i>(.*)<\/i>$/.exec(l ?? ''); return m ? [m[1], m[2]] : [l ?? '', '']; };
    if (which === 'boats') {
      const g = vs.find((v) => v.id === 'boats'), list = g?.entries ?? [];
      if (!list.length) return [[{ head: head('Boats'), body: '<p class="lb-hand lb-none">Her field guide fills in as she finds the boats.</p>', foot: '' }]];
      const [, meta] = label(g.label);
      return [fitEntries(list, C).map((part, pi) => ({ head: pi === 0 ? head('Boats', meta, 'the lake’s field guide') : '',
        body: `<div class="lb-ens" role="list">${part.map(entryHtml).join('')}</div>`, foot: pi === 0 ? 'unseen boats show their timetable only' : '' }))];
    }
    if (which === 'bounty') {
      if (!sets.length) return [[{ head: scriptHead('the lake monster'), body: '<p class="lb-hand lb-none">Her bounty fills in as she meets the boats.</p>', foot: '' }]];
      return [sets.map((v, i) => { const [n, meta] = label(v.label);
        return { head: i === 0 ? scriptHead('the lake monster') : '', body: `${i === 0 ? lead : ''}<div class="lb-sub">${n}<i>${meta}</i></div>${rowsHtml(v.rows ?? [])}`, foot: i === 0 ? 'every boat she meets, by set' : '' }; })];
    }
    const v = skills[0];
    if (!v) return [[{ head: head('Skills'), body: '<p class="lb-hand lb-none">Her skills grow as she levels.</p>', foot: '' }]];
    const [, meta] = label(v.label);
    return [[{ head: head('Skills', meta), body: `${lead}${rowsHtml(v.rows ?? [])}`, foot: (v.rows ?? []).some((r) => r.press) ? 'press a lit row to spend a point' : 'points come with each level' }]];
  }
  function sectionPages(id, C) {
    switch (id) {
      case 'voyages': return voyagePages(C);
      case 'moments': return stampPages('moment', C);
      case 'places': return stampPages('place', C);
      case 'seamanship': return seaPages(C);
      case 'words': return wordPages(C);
      case 'corners': return cornerPagesHtml(C);
      case 'lake': return lakePages(C);
      case 'bounty': case 'boats': case 'skills': return tessiePages(id, C);
      default: return [[blank()]];
    }
  }
  // the spreads: two pages a spread on a desktop (each unit starts on a left page), one on a narrow window
  function build() {
    const C = caps();
    built = secs.map((id) => {
      const units = sectionPages(id, C);
      const pages = [], starts = [];
      for (const u of units) { const list = u.length ? u : [blank()]; starts.push(lay.one ? pages.length : Math.floor(pages.length / 2)); pages.push(...list); if (!lay.one && list.length % 2 && id === 'voyages') pages.push(blank()); }   // a voyage starts on a left page (its log faces its chart); hunts sit side by side
      const spreads = lay.one ? pages.map((p) => [p]) : chunk(pages, 2);
      return { id, spreads, starts };   // starts: each unit's first spread (a voyage opens on its log)
    });
    sig = signature();
  }

  // ---- drawing ----
  function pageHtml(p, side, pager) {
    return `<div class="lb-page ${side} ${p.cls ?? ''}"><div class="lb-ph">${p.head ?? ''}</div><div class="lb-body">${p.body ?? ''}</div>`
      + `<div class="lb-foot"><span>${p.foot ?? ''}</span>${pager ?? ''}</div></div>`;
  }
  function spreadHtml(si, pi) {
    const sp0 = built[si].spreads[pi], n = built[si].spreads.length;
    const pager = `<span class="lb-pg"><button class="lb-pv" type="button" data-step="-1" aria-label="previous page"${pi === 0 ? ' aria-disabled="true"' : ''}>‹</button><span>${pi + 1} of ${n}</span><button class="lb-pv" type="button" data-step="1" aria-label="next page"${pi === n - 1 ? ' aria-disabled="true"' : ''}>›</button></span>`;
    if (lay.one) return pageHtml(sp0[0], 'one', pager);
    return pageHtml(sp0[0], 'left', pager) + pageHtml(sp0[1] ?? blank(), 'right', '<span class="lb-kh">Tab · next page</span>');
  }
  function drawTabs() {
    const own = secs.filter((id) => !SECTIONS[id].common);
    tabsEl.setAttribute('aria-label', `${title()}: sections`);
    tabsEl.innerHTML = secs.map((id, i) => `${i === own.length ? '<span class="lb-tabgap" aria-hidden="true"></span>' : ''}<button class="lb-tab${SECTIONS[id].common ? ' common' : ''}" type="button" role="tab" id="lb-tab-${id}" data-tab="${id}" aria-controls="lb-pages" aria-selected="${i === sec}" tabindex="${i === sec ? 0 : -1}"><span class="lg">${SECTIONS[id].name}</span><span class="sh">${SECTIONS[id].short}</span></button>`).join('');
  }
  function draw(dir = 0) {
    if (!built) return;
    sec = Math.max(0, Math.min(sec, built.length - 1)); sp = Math.max(0, Math.min(sp, built[sec].spreads.length - 1));
    const id = secs[sec];
    const oldLeft = spread.querySelector('.lb-page.left'), oldRight = spread.querySelector('.lb-page.right');
    const leaf = (dir === 1 || dir === -1) && !lay.one && !rm() && state !== 'closed' && oldLeft && oldRight;
    const prev = leaf ? { l: oldLeft.outerHTML, r: oldRight.outerHTML } : null;
    spread.innerHTML = spreadHtml(sec, sp);
    spread.setAttribute('aria-labelledby', `lb-tab-${id}`);
    for (const t of tabsEl.querySelectorAll('[data-tab]')) { const on = t.dataset.tab === id; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; }
    el.dataset.section = id; el.dataset.book = book; el.dataset.spread = String(sp);
    live.textContent = `${SECTIONS[id].name}, ${lay.one ? 'page' : 'pages'} ${sp + 1} of ${built[sec].spreads.length}`;
    fitTabs();
    if (prev) turnLeaf(dir, prev);
    else if (dir && state !== 'closed') { spread.classList.remove('fade'); void spread.offsetWidth; spread.classList.add('fade'); }
  }
  // the tabs take their short names when the long ones do not fit the fore-edge (a short window)
  function fitTabs() {
    const fits = () => { const kids = [...tabsEl.children], gap = parseFloat(getComputedStyle(tabsEl).rowGap) || 0;
      return kids.reduce((n, c) => n + (c.classList.contains('lb-tab') ? c.scrollHeight : c.offsetHeight), 0) + gap * Math.max(0, kids.length - 1) <= tabsEl.clientHeight + 1; };
    // the long words on a spread when they fit the fore-edge's height; a one-page book and a short window take the short words
    for (const k of lay.one ? ['short', 'tight'] : ['long', 'short', 'tight']) { el.dataset.tabs = k; if (fits()) break; }
  }
  // a leaf turns from the spine: forward, the old right page over to the left showing the new left page on its back
  function turnLeaf(dir, prev) {
    for (const o of spread.querySelectorAll('.lb-leaf,.lb-under')) o.remove();
    const nl = spread.querySelector('.lb-page.left')?.outerHTML ?? '', nr = spread.querySelector('.lb-page.right')?.outerHTML ?? '';
    const under = doc.createElement('div'); under.className = 'lb-under'; under.style[dir > 0 ? 'left' : 'right'] = '0';
    under.innerHTML = dir > 0 ? prev.l : prev.r; spread.appendChild(under);   // the page the leaf has not reached yet
    const leaf = doc.createElement('div'); leaf.className = `lb-leaf ${dir > 0 ? 'fwd' : 'back'}`;
    leaf.innerHTML = dir > 0 ? `${prev.r}${nl.replace('lb-page left', 'lb-page left bk')}` : `${prev.l}${nr.replace('lb-page right', 'lb-page right bk')}`;
    for (const p of [under, leaf]) for (const q of p.querySelectorAll('.lb-page')) { q.style.position = 'absolute'; q.style.inset = '0'; }
    spread.appendChild(leaf);
    requestAnimationFrame(() => requestAnimationFrame(() => leaf.classList.add('go')));
    setTimeout(() => { under.remove(); leaf.remove(); }, 520);
  }

  // ---- the layout, from the window ----
  function layout() {
    const win = doc.defaultView ?? globalThis, vw = win.innerWidth || 1280, vh = win.innerHeight || 720;
    const narrow = (doc.documentElement.dataset.screen ?? '').split(/\s+/).includes('narrow');
    let mr = null; try { mr = menuRight(); } catch { mr = null; }
    const L = bookLayout({ vw, vh, narrow, menuRight: mr });
    el.style.setProperty('--s', String(L.s)); el.dataset.form = L.one ? 'one' : 'spread';
    Object.assign(bookEl.style, { left: `${L.x}px`, top: `${L.y}px`, width: `${L.W}px`, height: `${L.H}px` });
    ribbon.style.left = L.one ? `${Math.round(10 * L.s)}px` : `${Math.round(L.W / 2 - 6.5 * L.s)}px`;
    // the room a page's body has: the book less the board, the page's head and foot and padding
    const inner = L.H - 16 * L.s, pageW = (L.one ? L.W - 16 * L.s : (L.W - 16 * L.s) / 2) - 48 * L.s;
    const changed = !lay || lay.one !== L.one || lay.W !== L.W || lay.H !== L.H;
    lay = { ...L, bodyH: inner - 14 * L.s - 38 * L.s - 30 * L.s, pageW };
    el.dataset.pw = pageW < 360 ? 'narrow' : 'wide';   // a narrow page writes Course as Co., as a log's column does
    return changed;
  }

  // ---- input ----
  // dir: 1 or −1 a leaf turns (another section), 'fade' a cross-fade (inside one), 0 none
  function go(si, pi, dir) { const same = si === sec; sec = si; sp = pi; draw(same ? (dir ? 'fade' : 0) : (dir || 1)); }
  function step(d) {   // Tab: through the whole book, section by section
    let si = sec, pi = sp + d;
    if (pi >= built[si].spreads.length) { si = (si + 1) % built.length; pi = 0; }
    else if (pi < 0) { si = (si - 1 + built.length) % built.length; pi = built[si].spreads.length - 1; }
    go(si, pi, si === sec ? 0.5 * d : d);
  }
  function stepIn(d) { const n = built[sec].spreads.length, pi = sp + d; if (pi < 0 || pi >= n) return; go(sec, pi, 0.5 * d); }
  function toSection(id, dir = null) { const si = secs.indexOf(id); if (si < 0) return false; go(si, id === 'voyages' ? (built[si].starts.at(-1) ?? 0) : 0, dir ?? (si > sec ? 1 : si < sec ? -1 : 0)); return true; }   // the voyages: the newest
  el.addEventListener('click', (ev) => {
    const t = ev.target.closest?.('[data-tab],[data-step],[data-close],[data-press]'); if (!t) return;
    ev.stopPropagation();
    if (t.dataset.close != null) close();
    else if (t.dataset.tab) toSection(t.dataset.tab);
    else if (t.dataset.step && t.getAttribute('aria-disabled') !== 'true') stepIn(+t.dataset.step);
    else if (t.dataset.press != null) press(t.dataset.row);
  });
  bookEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());   // a press on the book is not a press on the water
  function press(id) { let ok = false; try { ok = !!tessie?.press?.(id); } catch { ok = false; } if (ok) refresh(); }
  const focusables = () => [...bookEl.querySelectorAll('[data-press],.lb-pv:not([aria-disabled=true]),.lb-close')];
  // W A S D are the arrows here: A ← and D → turn inside a section, W ↑ and S ↓ move between sections (or walk the focus on a page)
  const AS_ARROW = { KeyA: 'ArrowLeft', KeyD: 'ArrowRight', KeyW: 'ArrowUp', KeyS: 'ArrowDown' };
  const onKey = (e) => {
    if (!(state === 'open' || state === 'opening') || e.metaKey || e.ctrlKey || e.altKey) return;
    const a = doc.activeElement, onTab = !!a?.closest?.('.lb-tab'), code = AS_ARROW[e.code] ?? e.code;
    if (code === 'Tab') { e.preventDefault(); e.stopPropagation(); step(e.shiftKey ? -1 : 1); if (onTab) tabsEl.querySelector('[aria-selected=true]')?.focus(); }
    else if (code === 'ArrowRight' || code === 'ArrowLeft') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) stepIn(code === 'ArrowRight' ? 1 : -1); }
    else if (code === 'ArrowDown' || code === 'ArrowUp') {
      e.preventDefault(); e.stopPropagation(); const d = code === 'ArrowDown' ? 1 : -1;
      if (onTab || !bookEl.contains(a) || a === bookEl) { const si = (sec + d + secs.length) % secs.length; toSection(secs[si], d); tabsEl.querySelector('[aria-selected=true]')?.focus(); }
      else { const f = focusables(), k = f.indexOf(a); f[(k + d + f.length) % f.length]?.focus(); }
    }
    else if ((code === 'Enter' || code === 'Space') && a?.dataset?.press != null && bookEl.contains(a)) { e.preventDefault(); press(a.dataset.row); }
  };
  // the page's focus stack (src/ui/focusStack.js): the book is a modal layer while open or opening, so it owns W A S D, the arrows,
  // Tab, Enter and Space over the map and the boat; Esc and a press outside close it. No stack (a unit test): the window's listeners
  const focus = pageFocus();
  const isUp = () => state === 'open' || state === 'opening';
  let offKeys;
  if (focus) {
    const h = focus.add({ id: 'book', modal: true, active: isUp, keys: [...Object.keys(AS_ARROW), 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'Enter', 'Space'],
      onKey, close, inside: (t) => bookEl.contains(t), outside: 'close' });
    offKeys = () => h.remove();
  } else {
    addEventListener('keydown', onKey, true);
    const offOutside = closeOnOutside({ isOpen: isUp, inside: (t) => bookEl.contains(t), close, esc: true });
    offKeys = () => { removeEventListener('keydown', onKey, true); offOutside(); };
  }
  let rz = 0;
  const onResize = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { if (state === 'closed') { lay = null; return; } if (layout()) { build(); draw(0); } }); };
  addEventListener('resize', onResize);

  // ---- open, close, the skin ----
  function setSkin(s) { const v = s === 'sand' ? 'sand' : 'navy'; if (v !== lastSkin) { el.dataset.skin = v; lastSkin = v; } }
  function chooseBook() {
    let a = forced; if (!a) { try { a = activity(); } catch { a = 'boat'; } }
    const b = a === 'tessie' && hasTessie() ? 'tessie' : 'boat';
    if (b !== book || !built) { book = b; secs = sectionsFor(b); sec = 0; sp = 0; drawTabs(); return true; }
    return false;
  }
  let seen = null;   // the finds at the last close: a new one opens the book on its page
  function open({ section = null } = {}) {
    if (state === 'open' || state === 'opening') { if (section) toSection(section); return; }
    chooseBook();
    el.style.setProperty('--lb-t', '0s'); setSkin(skin()); void el.offsetWidth; el.style.removeProperty('--lb-t');   // set at the open, no fade
    bookEl.setAttribute('aria-label', title());
    layout(); build();
    const fresh = seen ? allEntries().find((e) => e.foundAt && !seen.has(e.id)) : null;
    if (section && secs.includes(section)) { sec = secs.indexOf(section); sp = 0; }
    else if (fresh) { sec = secs.indexOf(fresh.kind === 'place' ? 'places' : book === 'boat' ? 'moments' : 'places'); sp = Math.max(0, built[sec].spreads.findIndex((s) => s.some((p) => (p.body ?? '').includes(`>${esc(fresh.name)}<`)))); }
    else { sec = 0; sp = book === 'boat' ? (built[0].starts.at(-1) ?? 0) : 0; }   // the Sail book opens on its newest voyage
    returnFocus = doc.activeElement && doc.activeElement !== doc.body && !bookEl.contains(doc.activeElement) ? doc.activeElement : null;
    state = 'opening'; el.dataset.state = 'opening';
    draw(0);
    onOpen?.();
    requestAnimationFrame(() => { try { bookEl.focus({ preventScroll: true }); } catch { /* an old engine */ } });
    setTimeout(() => { if (state === 'opening') { state = 'open'; el.dataset.state = 'open'; } }, 340);
  }
  function close() {
    if (state === 'closed' || state === 'closing') return;
    state = 'closing'; el.dataset.state = 'closing'; forced = null;
    seen = new Set(allEntries().filter((e) => e.foundAt).map((e) => e.id));
    const back = returnFocus; returnFocus = null;
    if (bookEl.contains(doc.activeElement)) { try { if (back?.isConnected) back.focus({ preventScroll: true }); else doc.activeElement.blur(); } catch { /* fine */ } }
    onClose?.();
    setTimeout(() => { if (state === 'closing') { state = 'closed'; el.dataset.state = 'closed'; } }, 340);
  }
  const toggle = () => (state === 'open' || state === 'opening' ? close() : open());
  function show(p) {
    const r = resolveShow(p, { tessie: hasTessie() });
    if (r.book === 'tessie') { if (state !== 'closed' && book !== 'tessie') { close(); state = 'closed'; el.dataset.state = 'closed'; } forced = 'tessie'; }
    if (state === 'open' || state === 'opening') { if (r.section) toSection(r.section); return; }
    open({ section: r.section && (r.book == null || r.book === (forced ?? book) || COMMON.includes(r.section)) ? r.section : null });
  }
  function refresh() { if (!built || state === 'closed') return; const keep = [secs[sec], sp]; build(); sec = Math.max(0, secs.indexOf(keep[0])); sp = keep[1]; draw(0); }
  // each frame: the skin follows the surface; the pages redraw when a record changes (twice a second at most)
  function update(t = (globalThis.performance?.now?.() ?? 0) / 1000) {
    if (state === 'closed') return;
    let s; try { s = skin(); } catch { s = 'navy'; } setSkin(s);
    if (t - sigT > 0.5) { sigT = t; if (signature() !== sig) refresh(); }
  }
  function dispose() { offKeys(); removeEventListener('resize', onResize); el.remove(); }

  return {
    el, open, close, toggle, show, update, refresh, dispose,
    get isOpen() { return state === 'open' || state === 'opening'; }, get state() { return state; },
    get page() { return secs[sec]; }, set page(p) { if (state === 'open' || state === 'opening') show(p); },   // closed: the next open starts afresh
    get book() { return book; }, get section() { return secs[sec]; }, get spread() { return sp; }, get layout() { return lay; }, get skin() { return lastSkin; },
    get sections() { return secs.slice(); }, get spreads() { return built ? built[sec].spreads.length : 0; },
    turn: (d = 1) => step(d),
  };
}
