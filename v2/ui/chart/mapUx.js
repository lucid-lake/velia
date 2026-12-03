// The map's cursor reading, layers and wake (2026-11-18, with the defaults): three ideas from the map screens of open-world and sailing games, in the chart's quiet manner:
//   cursor   the reading beside the pointer, as a chart plotter reads its cursor: bearing (true) and distance from the boat over the
//            position (at the entrance the position alone), two short lines in the chart's small figures; within 22 px of a shown
//            point it reads that point, under its name. No lines across the map and no lag (the full-width crosshair that eased
//            after the pointer is gone: the map now moves at its edge, edgePan.js, and the lines ran into those bands); hidden while
//            the map moves at its edge (the edge's chevron is the cue then). A mouse only: a finger has no hover.
//   where to?  the bar at the map's top edge, exactly two chips: Birthplaces · Anchorages (owner 2026-11-25: a sailor always finds a place to explore
//            and a place to rest; Regatta adds Races). Both kinds draw at every zoom. A chip shows its kind alone AND opens the card of the
//            one nearest the boat (the start screen: the current start; else the map's centre), Sail here first: one more tap sails
//            there. A second tap on the same chip goes to the next nearest. The normal view returns when the card closes (Esc, a tap on
//            the water, its own close). A phone's box: one round Layers button (44 px) opens the same chips.
//   wake     (no chip: always drawn) the last 3 voyages sailed (newest full, then 60 %, 30 %), kept per device (localStorage, try/catch: a private window simply forgets), drawn
//            as a soft wash with a fine core under today's track, on the start screen too: an exploring feeling, no fog of war.
//            Setup › Sail › your wake › forget clears it (ui/wakeRow.js).
// Plain JS; the DOM and canvas parts take their host. The model parts (snapTo, readout, readingAt, layerOf, createWakeStore) have no
// DOM and no wall clock: v2/tests/map-ux.test.mjs reads them.
import { worldToLonLat } from '../../../src/sim/geo.js';
import { HIT_PX } from './chartModel.js';

export const UX = Object.freeze({ snapPx: 22, wakeStepM: 12, wakeJumpM: 90, wakeMaxPts: 8000, wakeSaveEvery: 20, wakeVoyages: 3, wakeFade: [1, 0.6, 0.3] });
// the bar's own chips (owner 2026-11-25: "the bar only keeps these two"): Birthplaces and Anchorages, what a sailor always finds: a place to
// explore and a place to rest. Both draw at every zoom (chartModel KINDS: zoom class A). The other points (places, buoys, barges, Tessie's
// water...) draw as they did, by the zoom rules, and are in no chip. Your wake has no chip: it is always drawn.
export const LAYERS = Object.freeze([
  { id: 'birthplaces', word: 'Starts', kinds: ['birthplace'] },   // the words (2026-12-02): Starts · Anchorages; the ids stay
  { id: 'anchorages', word: 'Anchorages', kinds: ['anchorage'] },
]);
// the Races chip (owner 2026-11-19: only in Regatta): each place race's pin; it joins the bar while Regatta is the mode (setRaces(true))
export const RACES_LAYER = Object.freeze({ id: 'races', word: 'Races', kinds: ['racePin'] });
const KIND_LAYER = Object.fromEntries([...LAYERS, RACES_LAYER].flatMap((l) => l.kinds.map((k) => [k, l.id])));
export const layerOf = (kind, layers = null) => (layers ? layers.find((l) => l.kinds.includes(kind))?.id ?? null : KIND_LAYER[kind] ?? null);
// the chips in the bar, by mode: Sail and Cruise Birthplaces · Anchorages; Regatta adds Races. pills: the lens's two chips
// (chartLenses.js: Sail's Starts · Anchorages, Tessie's Dive spots · Sightings); Races joins only Sail's
export const barLayers = (regatta = false, pills = LAYERS) => (regatta && pills === LAYERS ? [...pills, RACES_LAYER] : [...pills]);
// "where to?": a tap on these chips also opens the nearest point's card
export const WHERE_TO = Object.freeze(['birthplaces', 'anchorages', 'races', 'dive']);   // Sightings opens no card: her notes alone (a second tap: the normal view)
// the nth nearest point of these kinds to ref (the boat, else the current start, else the map's centre): rows are the chart's, n wraps
// round (the second tap on a chip is the next one). Left out: the one she is at (lit), a place past the paper (far), the hunts' corners
// (a card only, nowhere to sail) and Tessie's water (a Place on the bar, never the first suggestion), and any row without a position.
// skip: the id of the card open now; a later tap that lands on it again (the list moved under her: she left an anchorage, so it
// joined the list, between the taps) takes the one after it, so every tap moves on
export function nearestOf(rows, kinds, ref, n = 0, skip = null) {
  const c = rows.filter((r) => kinds.includes(r.kind) && r.kind !== 'corner' && r.kind !== 'area' && !r.lit && !r.far && Number.isFinite(r.x) && Number.isFinite(r.z))
    .map((r) => ({ r, d: Math.hypot(r.x - ref.x, r.z - ref.z) })).sort((a, b) => a.d - b.d || (a.r.id < b.r.id ? -1 : 1));
  if (!c.length) return null;
  const at = (k) => c[((k % c.length) + c.length) % c.length].r;
  return skip != null && at(n).id === skip ? at(n + 1) : at(n);
}

// the magnet: the nearest shown point within r px of the pointer, else none (pts: [{ id, kind, px, py }]); an anchorage only within
// its own small radius (HIT_PX.anchorage: about its glyph), as a click takes it
export function snapTo(pts, px, py, r = UX.snapPx) {
  let best = null, bd = r;
  for (const p of pts) { const d = Math.hypot(p.px - px, p.py - py); if (p.kind === 'anchorage' && d > HIT_PX.anchorage.mouse) continue; if (d <= bd) { bd = d; best = p; } }
  return best;
}
const NM = 1852;
export function distWords(m) { return m < 0.1 * NM ? `${Math.round(m / 5) * 5} m` : `${(m / NM).toFixed(2)} nm`; }
export function dmLine(deg, pos, neg) {   // 38.95416 → 38°57.25′ N (minutes to 0.01: about 18 m)
  const a = Math.abs(deg); let d = Math.floor(a), m = +((a - d) * 60).toFixed(2);
  if (m >= 60) { d += 1; m = 0; }
  return `${d}°${m.toFixed(2).padStart(5, '0')}′ ${deg >= 0 ? pos : neg}`;
}
// what the cursor reads at world (x, z): from the boat, the true bearing and the distance; always the position
export function readout(x, z, boat = null) {
  const [lon, lat] = worldToLonLat(x, z), pos = `${dmLine(lat, 'N', 'S')}  ${dmLine(lon, 'E', 'W')}`;
  if (!boat) return { main: pos, sub: null };
  const dx = x - boat.x, dz = z - boat.z, d = Math.hypot(dx, dz);
  const brg = ((Math.atan2(dx, -dz) * 180) / Math.PI + 360) % 360;   // x east, z south: north is −z
  return { main: `${String(Math.round(brg) % 360).padStart(3, '0')}°T  ${distWords(d)}`, sub: pos };
}
// where the reading sits for a pointer at (px, py) in a w × h map whose free part starts at left: right of and below the pointer (under a
// snapped point's name: 24 px down), flipped left or up near the far edges. tw, th: the text block's size
export function readingAt(px, py, { w, h, left = 0, tw, th, snapped = false }) {
  let x = px + 16, y = py + (snapped ? 24 : 14);
  if (x + tw > w - 10) x = px - 16 - tw;
  if (x < left + 6) x = left + 6;
  if (y + th > h - 60) y = py - 14 - th;
  return { x, y };
}

// the wake, by voyage (owner, 2026-11-19: "keep only the last 3 voyages"). A voyage is one page session's sailing: it begins when the session
// has sailed one step (12 m; the idle boat's first sample at the start screen is only a pending point, and a move before she sails drops it),
// so a bare reload cannot push a real voyage out; it holds segments of [x, z]
// points (whole metres), a point each wakeStepM sailed. A move to another birthplace in play starts a new segment of the SAME voyage (a
// jump of more than wakeJumpM). The newest wakeVoyages voyages are kept, oldest first; older ones are dropped from storage. Storage
// 'lakeshore.wake.v2' = { v: 2, voyages: [{ t, s: segments }] }; the v1 key (a bare array of segments, no times) is read once as one old
// voyage and removed on the next save. The point cap (max) is over all voyages, the oldest voyage's oldest points going first.
export function createWakeStore({ storage = null, key = 'lakeshore.wake.v2', oldKey = 'lakeshore.wake.v1', max = UX.wakeMaxPts, keep = UX.wakeVoyages, now = () => Date.now() } = {}) {
  const sailed = (o) => o.segs.some((s) => s.length >= 2);   // a voyage that never made a step is not one
  const clean = (list) => (Array.isArray(list) ? list.filter((s) => Array.isArray(s)).map((s) => s.filter((p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])).map(([x, z]) => [Math.round(x), Math.round(z)])).filter((s) => s.length) : []);
  let vs = [];   // [{ t, segs }], oldest first
  try {
    const raw = storage?.getItem(key);
    if (raw) { const v = JSON.parse(raw); if (Array.isArray(v?.voyages)) vs = v.voyages.map((o) => ({ t: Number(o?.t) || 0, segs: clean(o?.s) })).filter(sailed); }
    else { const old = storage?.getItem(oldKey); if (old) { const segs = clean(JSON.parse(old)); if (segs.some((s) => s.length >= 2)) vs = [{ t: 0, segs }]; } }   // v1: everything stored is one old voyage
  } catch { vs = []; }
  vs = vs.slice(-keep);
  let started = false, pend = null, unsaved = 0, version = 0, last = null;   // started: this session has its own voyage yet; pend: its first point before the second
  const count = () => vs.reduce((n, o) => n + o.segs.reduce((m, s) => m + s.length, 0), 0);
  function save() {
    unsaved = 0;
    try { storage?.setItem(key, JSON.stringify({ v: 2, voyages: vs.map((o) => ({ t: o.t, s: o.segs })) })); storage?.removeItem?.(oldKey); } catch { /* full or blocked: the wake lives for this visit */ }
  }
  function trim() {
    let n = count();
    while (n > max && vs.length) {
      const o = vs[0], s = o.segs[0], cut = Math.min(s.length, n - max);
      s.splice(0, cut); n -= cut;
      if (!s.length) o.segs.shift();
      if (!o.segs.length) vs.shift();
    }
  }
  return {
    get voyages() { return vs; },   // [{ t, segs }], oldest first: the last is the newest (drawn at full strength)
    get segments() { return vs.flatMap((o) => o.segs); },
    get version() { return version; },
    get count() { return count(); },
    sample(x, z) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
      const p = [Math.round(x), Math.round(z)];
      if (!started || !vs.length) {   // no voyage of this session yet: the first point waits for the second
        if (!pend || Math.hypot(p[0] - pend[0], p[1] - pend[1]) > UX.wakeJumpM) { pend = p; return true; }
        if (Math.hypot(p[0] - pend[0], p[1] - pend[1]) < UX.wakeStepM) return false;
        started = true; vs.push({ t: now(), segs: [[pend]] }); while (vs.length > keep) vs.shift(); last = pend; pend = null;
      }
      const cur = vs.at(-1);
      if (last) { const d = Math.hypot(p[0] - last[0], p[1] - last[1]); if (d < UX.wakeStepM) return false; if (d > UX.wakeJumpM) cur.segs.push([]); }
      cur.segs.at(-1).push(p); last = p; version++;
      trim();
      if (++unsaved >= UX.wakeSaveEvery) save();
      return true;
    },
    // a list of segments is one voyage; seedVoyages takes a list of those, oldest first
    seed(list) { this.seedVoyages([list]); },
    seedVoyages(lists) { vs = lists.map((l) => ({ t: 0, segs: clean(l) })).filter((o) => o.segs.length).slice(-keep); started = false; pend = null; last = null; version++; trim(); save(); },
    clear() { vs = []; started = false; pend = null; last = null; version++; save(); },
    save,
  };
}

const CSS = `
.lkc .lkc-rd{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:1}
.lkc .lkc-layers{position:absolute;z-index:2;top:14px;left:calc(var(--lkc-in,0px) + (100% - var(--lkc-in,0px)) / 2);transform:translateX(-50%);display:flex;gap:2px;padding:3px 6px;
  background:var(--lk-glass-dense);border:1px solid var(--lk-glass-edge);border-radius:999px;white-space:nowrap}
.lkc .lkc-layers button{appearance:none;background:none;border:0;cursor:pointer;min-height:32px;padding:0 .75em;font:500 15px/1 var(--lk-ui);letter-spacing:.06em;
  color:rgb(var(--lk-cream) / .82);border-radius:999px;transition:color .12s,background .12s}
.lkc .lkc-layers button[aria-pressed=true]{color:#1c2340;background:rgb(var(--lk-amber))}
.lkc .lkc-layers button:hover{color:var(--lk-ink)}
.lkc .lkc-layers button:focus-visible{color:var(--lk-ink);outline:2px solid rgb(var(--lk-cream));outline-offset:-2px}
.lkc .lkc-layers .sep{width:1px;margin:7px 4px;background:var(--lk-glass-edge)}
.lkc .lkc-lyb{position:absolute;z-index:2;top:8px;right:8px;width:44px;height:44px;display:flex;align-items:center;justify-content:center;padding:0;cursor:pointer;
  color:var(--lk-ink);background:var(--lk-glass-dense);border:1px solid var(--lk-glass-edge);border-radius:50%}
.lkc .lkc-lyb[aria-expanded=true]{border-color:rgb(var(--lk-cream) / .6)}
.lkc .lkc-lyb svg{width:22px;height:22px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linejoin:round}
.lkc .lkc-layers[data-compact]{top:58px;left:auto;right:8px;transform:none;display:grid;grid-template-columns:1fr 1fr;gap:2px;padding:6px;border-radius:14px}
.lkc .lkc-layers[data-compact][hidden]{display:none}
.lkc .lkc-layers[data-compact] button{min-height:44px;text-align:left}
.lkc .lkc-layers[data-compact] .sep{display:none}
.lkc .lkc-layers .lkc-key{padding:0 .5em;display:flex;align-items:center}
.lkc .lkc-layers .lkc-key svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linejoin:round}
.lkc .lkc-layers[data-compact] .lkc-key{display:none}
.lkc .lkc-legend{position:absolute;z-index:2;top:58px;left:calc(var(--lkc-in,0px) + (100% - var(--lkc-in,0px)) / 2);transform:translateX(-50%);box-sizing:border-box;min-width:200px;padding:10px 14px 12px;
  color:var(--lk-ink);background:var(--lk-glass-dense);border:1px solid var(--lk-glass-edge);border-radius:14px;box-shadow:0 6px 24px rgb(var(--lk-shade) / .4)}
.lkc .lkc-legend[hidden]{display:none}
.lkc .lkc-legend b{display:block;margin:0 0 6px;font:500 12px/1.2 var(--lk-ui);letter-spacing:.16em;text-transform:uppercase;color:var(--lk-ink-soft)}
.lkc .lkc-legend ul{list-style:none;margin:0;padding:0;display:grid;gap:4px}
.lkc .lkc-legend li{display:flex;align-items:center;gap:9px;font:400 14px/1.25 var(--lk-ui);white-space:nowrap}
.lkc .lkc-legend li canvas{width:22px;height:22px;flex:none}
.lkc .lkc-legend li[data-lg=seen] span{font-style:italic}   /* a sighting is a note on the chart, written in italic */
.lkc .lkc-layers[data-compact] .lkc-legend-in{grid-column:1 / -1;border-top:1px solid var(--lk-glass-edge);margin-top:4px;padding:8px 4px 2px}
`;
const KEY_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:none;width:18px;height:18px"><circle cx="12" cy="12" r="8.5"/><path d="M12 11v6"/><circle cx="12" cy="7.6" r=".6" fill="currentColor"/></svg>';
const LYR_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" style="fill:none;width:22px;height:22px"><path d="M12 4l9 4.5-9 4.5-9-4.5z"/><path d="M3 12.5l9 4.5 9-4.5"/><path d="M3 16.5l9 4.5 9-4.5"/></svg>';

// the DOM half: mounted by createChart when ux is on. ctx gives it the chart's own reads.
//   ctx: { el, rgba, ink(), touch(), reduced(), insets(), boat(), panning() (the map moving at its edge), toWorld(px, py), points() → [{ id, px, py }], hover(id|null), redraw(), whereTo(kinds|null, n) }
export function mountMapUx(ctx, { wake = null, layers = true, cursor = true, compact = false } = {}) {   // compact: a phone's box (one Layers button opens the chips as a grid)
  const { el } = ctx;
  if (!document.getElementById('lk-mapux-css')) { const s = document.createElement('style'); s.id = 'lk-mapux-css'; s.textContent = CSS; document.head.appendChild(s); }
  let pills = LAYERS, races = false;   // the lens's two chips (chartLenses.js); races: Regatta's Races chip joins Sail's
  let active = barLayers(false);   // the chips in the bar now: Birthplaces, Anchorages; Regatta adds Races and Marks
  let only = null;   // null: the normal view; else the one chip's id (a layer alone); n: how many times that chip was tapped in a row (the nearest, the next nearest)
  let n = 0;
  // ---- the layers ----
  let bar = null, lyb = null;
  const btns = new Map();
  function setOpen(o) { if (!lyb || !bar) return; bar.hidden = !o; lyb.setAttribute('aria-expanded', String(!!o)); if (o) paintLegend(); }
  function syncBar() { for (const l of active) btns.get(l.id)?.setAttribute('aria-pressed', String(only === l.id)); }
  function fillBar() {   // the chips
    if (!bar) return;
    bar.replaceChildren(); btns.clear();
    const mk = (id, word) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = word; b.dataset.layer = id; btns.set(id, b); bar.appendChild(b); };
    for (const l of active) mk(l.id, l.word);
    // the legend (the map's key): a small button at the bar's end opens what is on the chart now; a phone's grid lists it under the chips
    if (ctx.legend) {
      if (compact) { legIn = document.createElement('div'); legIn.className = 'lkc-legend-in'; bar.appendChild(legIn); paintLegend(); }
      else {
        const k = document.createElement('button'); k.type = 'button'; k.className = 'lkc-key'; k.innerHTML = KEY_SVG; k.dataset.key = '';
        k.setAttribute('aria-label', 'On this chart'); k.title = 'On this chart'; k.setAttribute('aria-expanded', String(!!legOpen)); bar.appendChild(k); keyBtn = k;
      }
    }
    syncBar();
  }
  // ---- the legend: only what the chart draws now (chartLenses.js legendRows), each row its own small mark ----
  let legOpen = false, legEl = null, legIn = null, keyBtn = null, legKey = '';
  function legendHtml(rows) { return `<b>On this chart</b><ul>${rows.map((r) => `<li data-lg="${r.id}"><canvas width="44" height="44" aria-hidden="true"></canvas><span>${r.word}</span></li>`).join('')}</ul>`; }
  function paintLegend(force = false) {
    const host = legIn ?? legEl; if (!host || !ctx.legend) return;
    const rows = ctx.legend(), key = rows.map((r) => r.id).join(',');
    if (!force && key === legKey && host.firstChild) return;
    legKey = key; host.innerHTML = legendHtml(rows);
    for (const li of host.querySelectorAll('li')) { const c = li.querySelector('canvas'), g = c.getContext?.('2d'); if (g) { g.scale(2, 2); ctx.legendMark?.(g, li.dataset.lg, 11, 11); } }
  }
  function setLegend(o) {
    if (compact || !ctx.legend) return;
    legOpen = !!o;
    if (legOpen && !legEl) {
      legEl = document.createElement('div'); legEl.className = 'lkc-legend'; legEl.setAttribute('role', 'note'); legEl.setAttribute('aria-label', 'On this chart');
      for (const ty of ['pointerdown', 'pointerup', 'wheel', 'dblclick', 'click']) legEl.addEventListener(ty, (e) => e.stopPropagation(), { passive: ty !== 'wheel' });
      el.appendChild(legEl);
    }
    if (legEl) { legEl.hidden = !legOpen; if (legOpen) paintLegend(true); }
    keyBtn?.setAttribute('aria-expanded', String(legOpen));
  }
  if (layers) {
    bar = document.createElement('div'); bar.className = 'lkc-layers'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', 'Chart layers');
    fillBar();
    bar.addEventListener('click', (e) => {
      if (e.target?.closest?.('[data-key]')) { e.stopPropagation(); setLegend(!legOpen); return; }
      const id = e.target?.dataset?.layer; if (!id) return;
      e.stopPropagation();
      if (!WHERE_TO.includes(id) && only === id) { only = null; n = 0; syncBar(); ctx.redraw(); return; }   // a chip with no card (Sightings): a second tap ends it
      n = only === id ? n + 1 : 0; only = id;   // a chip shows its kind alone and opens the nearest card; the same chip again is the next nearest
      syncBar(); ctx.redraw();
      if (WHERE_TO.includes(id)) ctx.whereTo?.(active.find((l) => l.id === id).kinds, n, id !== 'races');   // Races: Race here, not Sail here
      else ctx.showNotes?.();   // Sightings: her notes alone, glided into view
    });
    for (const ty of ['pointerdown', 'pointerup', 'wheel', 'dblclick']) bar.addEventListener(ty, (e) => e.stopPropagation(), { passive: ty !== 'wheel' });
    el.appendChild(bar); syncBar();
    if (compact) {   // a phone: the grid sits behind one round Layers button (44 px) in the box's top-right corner; a press on the map folds it
      bar.dataset.compact = ''; bar.hidden = true;
      lyb = document.createElement('button'); lyb.type = 'button'; lyb.className = 'lkc-lyb'; lyb.innerHTML = LYR_SVG;
      lyb.setAttribute('aria-label', 'Chart layers'); lyb.setAttribute('aria-expanded', 'false');
      lyb.addEventListener('click', (e) => { e.stopPropagation(); setOpen(bar.hidden); });
      for (const ty of ['pointerdown', 'pointerup', 'wheel', 'dblclick']) lyb.addEventListener(ty, (e) => e.stopPropagation(), { passive: ty !== 'wheel' });
      el.appendChild(lyb);
      el.querySelector('canvas')?.addEventListener('pointerdown', () => setOpen(false));
    }
    el.querySelector('canvas')?.addEventListener('pointerdown', () => setLegend(false));
  }
  // ---- the cursor's reading: its own canvas over the chart's, so the chart's draw never runs for it ----
  const xc = document.createElement('canvas'); xc.className = 'lkc-rd'; xc.setAttribute('aria-hidden', 'true');
  el.querySelector('canvas')?.after(xc);
  let ptr = null, snap = null, lines = null, raf = 0, W = 0, H = 0, dpr = 1, shown = false;
  const wants = () => cursor && !ctx.touch();
  function size() {
    const w = el.clientWidth || 1, h = el.clientHeight || 1, d = Math.min(2, globalThis.devicePixelRatio || 1);
    if (w !== W || h !== H || d !== dpr) { W = w; H = h; dpr = d; xc.width = Math.round(w * d); xc.height = Math.round(h * d); }
  }
  function drawReading() {
    size();
    const g = xc.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    lines = null;
    if (!ptr || ctx.panning?.() || ctx.cardOpen?.()) return;   // hidden under an open card (owner, 2026-12-01)
    const at = snap ? { x: snap.px, y: snap.py } : ptr, w = ctx.toWorld(at.x, at.y), r = readout(w[0], w[1], ctx.boat());
    lines = [r.main, r.sub].filter(Boolean);
    const ink = ctx.ink(), ins = ctx.insets();
    g.font = `500 13px ${ctx.uiFont}`; g.textBaseline = 'top'; g.textAlign = 'left';
    const tw = Math.max(...lines.map((s) => g.measureText(s).width)), th = lines.length * 17;
    const p = readingAt(at.x, at.y, { w: W - (ins.right ?? 0), h: H, left: ins.left ?? 0, tw, th, snapped: !!snap });
    lines.forEach((s, i) => {   // the chart's own small figures over a soft dark halo
      g.lineWidth = 3; g.lineJoin = 'round'; g.strokeStyle = ctx.rgba(ctx.halo(), 0.7); g.strokeText(s, p.x, p.y + i * 17);
      g.fillStyle = ctx.rgba(ink, i === 0 ? 0.86 : 0.62); g.fillText(s, p.x, p.y + i * 17);
    });
  }
  function tick() {
    raf = 0;
    if (!shown) return;
    if (ptr && wants()) {
      const s = snapTo(ctx.points(), ptr.x, ptr.y);
      if ((s?.id ?? null) !== (snap?.id ?? null)) ctx.hover(s?.id ?? null);
      snap = s;
      drawReading();
      raf = requestAnimationFrame(tick);   // while the pointer is on the map: the map moves under it too (she sails, it follows her)
    } else { snap = null; drawReading(); }
  }
  const kick = () => { if (!raf && shown) raf = requestAnimationFrame(tick); };
  const cv = el.querySelector('canvas');
  const onMove = (e) => { if (e.pointerType === 'touch' || !wants()) return; const r = cv.getBoundingClientRect(); ptr = { x: e.clientX - r.left, y: e.clientY - r.top }; kick(); };
  const onLeave = () => { ptr = null; if (snap) ctx.hover(null); snap = null; kick(); };
  cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerleave', onLeave);
  return {
    // the chart's filter: false hides a point (and its name)
    visible: (row) => !only || layerOf(row.kind, active) === only,
    picked: (row) => !!only && layerOf(row.kind, active) === only,   // its chip is on: every one of its kind shows at any zoom
    wakeOn: () => !!wake,   // no chip: the wake is always drawn
    notesOn: () => !only || only === 'seen',   // Tessie's sighting notes: in the normal view and under Sightings
    wake,
    get layers() { return only ? [only] : active.map((l) => l.id); },   // the kinds shown now: one chip's, or all of them
    // the card closed (Esc, a tap on the water, its own close): the normal view returns
    cardClosed() { if (!only) return; only = null; n = 0; syncBar(); ctx.redraw(); },
    get bar() { return active.map((l) => l.id); },
    setLayers(ids) { only = ids?.length === 1 ? ids[0] : null; n = 0; syncBar(); ctx.redraw(); },
    // Regatta only: Races joins the bar (Birthplaces · Anchorages · Races); out of Regatta it leaves, and a view of it ends
    setRaces(yes) {
      yes = !!yes; if (yes === races) return;
      races = yes; active = barLayers(races, pills);
      if (only && !active.some((l) => l.id === only)) { only = null; n = 0; }
      fillBar();
    },
    // the lens's two chips (chartLenses.js): Sail's Starts · Anchorages (Regatta adds Races), Tessie's Dive spots · Sightings
    setPills(p) {
      const next = p?.length ? p : LAYERS;
      if (next === pills || (next.length === pills.length && next.every((l, i) => l.id === pills[i].id))) return;
      pills = next; active = barLayers(races, pills); only = null; n = 0; fillBar(); ctx.redraw();
    },
    get legendOpen() { return legOpen; },
    setLegend,
    paintLegend,   // the chart calls it after a draw (cheap: only a changed set of rows rebuilds the list)
    get snapped() { return snap?.id ?? null; },
    // where the reading points (the snapped point, else the pointer) and its lines; null while hidden (no pointer, a finger, the edge pan)
    get cursor() { const at = snap ? { x: snap.px, y: snap.py } : ptr; return at && lines ? { x: +at.x.toFixed(1), y: +at.y.toFixed(1), pointer: { ...ptr }, lines: [...lines] } : null; },
    setInset(px) { el.style.setProperty('--lkc-in', `${px}px`); },
    show(v) { shown = !!v; if (bar) bar.hidden = !shown || !!lyb; if (lyb) { lyb.hidden = !shown; setOpen(false); } if (!shown) setLegend(false); if (shown) kick(); else { ptr = null; snap = null; drawReading(); } },
    destroy() { shown = false; if (raf) cancelAnimationFrame(raf); cv.removeEventListener('pointermove', onMove); cv.removeEventListener('pointerleave', onLeave); xc.remove(); bar?.remove(); lyb?.remove(); legEl?.remove(); },
  };
}

// the wake on the chart: a broad soft wash (about 22 m wide, at least 3 px) with a fine cream core, under today's track. voyages: oldest
// first; the newest is drawn at the full style, the one before at 60 %, the oldest at 30 % (UX.wakeFade)
export function drawWake(g, v, voyages, { rgba, ink, deep, mpp }) {
  if (!voyages?.length) return;
  const P = [0, 0];
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
  const wide = Math.max(3, Math.min(16, 22 / mpp));
  // a soft cream wash over the sailed water and a fine cream core along it (owner, 2026-11-18: "a little more visible"); the deep navy
  // under the wash keeps it from greying the light shallows
  for (let k = 0; k < voyages.length; k++) {
    const age = voyages.length - 1 - k, f = UX.wakeFade[Math.min(age, UX.wakeFade.length - 1)], segs = voyages[k].segs ?? voyages[k];
    for (const [lw, c, a] of [[wide + 2, deep, 0.28], [wide, ink, 0.13], [Math.max(1.2, wide * 0.2), ink, 0.42]]) {
      g.lineWidth = lw; g.strokeStyle = rgba(c, a * f); g.beginPath();
      for (const s of segs) {
        if (s.length < 2) continue;
        v.toPx(s[0][0], s[0][1], P); g.moveTo(P[0], P[1]);
        for (let i = 1; i < s.length; i++) { v.toPx(s[i][0], s[i][1], P); g.lineTo(P[0], P[1]); }
      }
      g.stroke();
    }
  }
  g.restore();
}
