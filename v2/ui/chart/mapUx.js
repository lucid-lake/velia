// The map's cursor reading, layers and wake (2026-11-18, with the defaults): three ideas from the map screens of open-world and sailing games, in the chart's quiet manner:
//   cursor   the reading beside the pointer, as a chart plotter reads its cursor: bearing (true) and distance from the boat over the
//            position (at the entrance the position alone), two short lines in the chart's small figures; within 22 px of a shown
//            point it reads that point, under its name. No lines across the map and no lag (the full-width crosshair that eased
//            after the pointer is gone: the map now moves at its edge, edgePan.js, and the lines ran into those bands); hidden while
//            the map moves at its edge (the edge's chevron is the cue then). A mouse only: a finger has no hover.
//   where to?  the layers switch (one vertical switch over + and −): exactly two choices, Birthplaces · Anchorages (2026-11-25: a sailor always finds a place to explore
//            and a place to rest; Regatta adds Races). Both kinds draw at every zoom. A chip shows its kind alone AND opens the card of the
//            one nearest the boat (the start screen: the current start; else the map's centre), Sail here first: one more tap sails
//            there. A second tap on the same chip goes to the next nearest. The normal view returns when the card closes (Esc, a tap on
//            the water, its own close; Esc on the switch). Desktop and phone share it (44 px wide on a finger).
//   wake     (no chip: always drawn) the last 3 voyages sailed (newest full, then 60 %, 30 %), kept per device (localStorage, try/catch: a private window simply forgets), drawn
//            as a soft wash with a fine core under today's track, on the start screen too: an exploring feeling, no fog of war.
//            no Forget button: the last 3 voyages are all it keeps.
// Plain JS; the DOM and canvas parts take their host. The model parts (snapTo, readout, readingAt, layerOf, createWakeStore) have no
// DOM and no wall clock: v2/tests/map-ux.test.mjs reads them.
import { worldToLonLat } from '../../../src/sim/geo.js';
import { HIT_PX } from './chartModel.js';
import { layerIconSvg, LAYER_HINTS } from './layerIcons.js';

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
/* the layers switch: a column of round buttons in the + / − buttons' family (32 px, 44 on a finger; their ring, glass and shadow), 8 px
   apart: Starts · Anchorages (a choice: one lit at most, amber fill and navy ink), then Depth · Marks · Wind · Services (toggles: an amber pip when
   on, the icon at rest when off). Each button is its icon (layerIcons.js); its name and state sit in the label to its left (.lkc-tip). The
   colours follow what is under each button (liveChart.js tintCtl: .lkc-ctl button[data-under]) */
.lkc .lkc-lsw,.lkc .lkc-lsw .lkc-tg{display:flex;flex-direction:column;align-items:center;gap:8px}
.lkc .lkc-lsw{margin-bottom:4px}
.lkc .lkc-lsw[hidden],.lkc .lkc-lsw .lkc-tg[hidden],.lkc .lkc-lsw .lkc-tg[data-nofit]{display:none}
.lkc .lkc-lsw button{appearance:none;width:32px;height:32px;display:flex;align-items:center;justify-content:center;padding:0;margin:0;cursor:pointer;
  color:var(--lk-ink);background:var(--lk-glass-dense);border:1px solid var(--lk-glass-edge);border-radius:50%;box-shadow:0 2px 10px rgb(var(--lk-shade,0 0 0) / .3);
  transition:color .25s,background-color .25s,border-color .25s,box-shadow .2s}
.lkc .lkc-lsw button svg{display:block;overflow:visible;transition:opacity .18s}
.lkc .lkc-lsw button:focus-visible{outline:none}
.lkc .lkc-ctl .lkc-lsw button[aria-checked=true]{color:#1c2340;background:#F7C060;border-color:rgb(28 35 64 / .55)}
.lkc .lkc-lsw button[data-sailor]{position:relative}
.lkc .lkc-lsw button[aria-pressed=true]::after{content:'';position:absolute;top:-1px;right:-1px;width:7px;height:7px;border-radius:50%;
  background:#F7C060;box-shadow:0 0 0 1px rgb(28 35 64 / .7),0 0 4px rgb(247 192 96 / .55)}
.lkc[data-touch] .lkc-lsw button[aria-pressed=true]::after{width:9px;height:9px;top:0;right:0}
.lkc .lkc-lsw button[aria-pressed=false] svg{opacity:.55}
.lkc .lkc-lsw button[aria-pressed=false]:is(:hover,:focus-visible) svg{opacity:.85}
.lkc .lkc-lsw .lkc-tg button[hidden],.lkc .lkc-lsw .lkc-tg button[data-nofit]{display:none}
.lkc[data-touch] .lkc-lsw button{width:44px;height:44px}
.lkc[data-touch] .lkc-lsw button{--lsw-ic:26px}
/* the label: like a name on the chart. The layer's name in the chart's engraved small caps, what it shows in a quiet italic, its state
   (amber when on); cream ink on the navy glass pill, to the left of the button, its middle on the button's; a 150 ms fade and a 4 px drift */
.lkc .lkc-tip{position:absolute;z-index:3;top:0;right:0;display:flex;align-items:baseline;gap:7px;padding:7px 14px 8px 15px;border-radius:999px;white-space:nowrap;pointer-events:none;
  color:rgb(239 230 210);background:rgb(28 35 64 / .9);-webkit-backdrop-filter:blur(8px);backdrop-filter:blur(8px);
  box-shadow:inset 0 0 0 1px rgb(239 230 210 / .16),0 6px 18px rgb(14 20 40 / .3);opacity:0;transform:translate(4px,-50%);transition:opacity .15s ease,transform .15s ease}
.lkc .lkc-tip[data-on]{opacity:1;transform:translate(0,-50%)}
.lkc .lkc-tip b{font:500 14px/1 var(--lk-font);font-variant:small-caps;letter-spacing:.09em}
.lkc .lkc-tip .d{font:italic 400 13px/1 var(--lk-font);letter-spacing:.02em;color:rgb(239 230 210 / .72)}
.lkc .lkc-tip .d::before{content:'—';margin-right:7px;opacity:.45;font-style:normal}
.lkc .lkc-tip i{font:italic 400 12px/1 var(--lk-font);letter-spacing:.05em;color:rgb(239 230 210 / .5);margin-left:2px}
.lkc .lkc-tip i[data-lit]{color:#F7C060}
@media (prefers-reduced-motion:reduce){.lkc .lkc-tip{transition:none}}
`;
// the chart's own sailor layers, toggles under the two choices: Depth (contours, soundings) and Marks (buoys, rocks, the 5 mph line) from
// sailor.js, Wind (windStreaks.js), Services (services.js: marinas, fuel, ramps, pump-outs, the Coast Guard; off until turned on)
export const SAILOR_ROWS = Object.freeze([{ id: 'depth', word: 'Depth' }, { id: 'marks', word: 'Marks' }, { id: 'wind', word: 'Wind' }, { id: 'services', word: 'Services' }]);
export const SAILOR_KEY = 'lakeshore.chartLayers';
export const SAILOR_DEFAULT = Object.freeze({ depth: true, marks: true, wind: true, services: false });
// the remembered rows (storage may throw or hold rubbish: the defaults); a row never stored keeps its default
export function readSailorRows(storage) {
  try { const v = JSON.parse(storage?.getItem(SAILOR_KEY) ?? 'null'); return Object.fromEntries(Object.entries(SAILOR_DEFAULT).map(([k, d]) => [k, typeof v?.[k] === 'boolean' ? v[k] : d])); } catch { return { ...SAILOR_DEFAULT }; }
}

// the DOM half: mounted by createChart when ux is on. ctx gives it the chart's own reads.
//   ctx: { el, ctl (the + / − column: the layers switch joins its top), rgba, ink(), touch(), reduced(), insets(), boat(), panning() (the map moving at its edge), toWorld(px, py), points() → [{ id, px, py }], hover(id|null), redraw(), whereTo(kinds|null, n) }
export function mountMapUx(ctx, { wake = null, layers = true, cursor = true, sailor = true, storage = undefined } = {}) {
  const { el } = ctx;
  if (!document.getElementById('lk-mapux-css')) { const s = document.createElement('style'); s.id = 'lk-mapux-css'; s.textContent = CSS; document.head.appendChild(s); }
  let pills = LAYERS, races = false;   // the lens's two choices (chartLenses.js); races: Regatta's Races joins Sail's
  let active = barLayers(false);   // the choices now: Birthplaces, Anchorages; Regatta adds Races
  let only = null;   // null: the normal view; else the one choice's id (a layer alone); n: how many times it was tapped in a row (the nearest, the next nearest)
  let n = 0;
  // ---- the layers: a column of round buttons over + and − (desktop and phone alike), the lens's two choices then the toggles
  // Depth · Marks · Wind · Services, each its icon; the name and state in a label beside it (hover, keyboard focus, a tap's flash); no bar, no popover ----
  let sw = null, tgBox = null, tip = null, tipFor = null, tipTimer = 0, lastPtr = 'mouse';
  const store = storage === undefined ? (() => { try { return globalThis.localStorage ?? null; } catch { return null; } })() : storage;
  const cur = readSailorRows(store), tg = new Map();   // cur: the rows now (one object, never replaced)
  let tessie = false;   // Tessie's lens shows Depth alone
  const btns = new Map();
  const stop = (node) => { for (const ty of ['pointerdown', 'pointerup', 'wheel', 'dblclick']) node.addEventListener(ty, (e) => e.stopPropagation(), { passive: ty !== 'wheel' }); };
  function syncBar() {
    const i = active.findIndex((l) => l.id === only);
    for (const [id, b] of btns) b.setAttribute('aria-checked', String(only === id));
    if (sw) { if (i >= 0) { sw.dataset.on = ''; sw.style.setProperty('--i', String(i)); } else delete sw.dataset.on; }
    // one tab stop: the lit choice, else the first
    const lit = btns.get(only) ?? btns.values().next().value;
    for (const b of btns.values()) b.tabIndex = b === lit ? 0 : -1;
    if (tipFor) tipText(tipFor);
  }
  function fillBar() {
    if (!sw) return;
    const had = sw.contains(document.activeElement);
    for (const b of btns.values()) b.remove();
    btns.clear();
    for (const l of active) {   // the lens's two, stacked (Regatta adds Races as a third)
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.layer = l.id;
      b.setAttribute('aria-label', l.word); b.dataset.word = l.word;
      b.innerHTML = layerIconSvg(l.id);
      btns.set(l.id, b); sw.appendChild(b);
    }
    if (tgBox) sw.appendChild(tgBox);
    syncBar();
    if (had) (btns.get(only) ?? btns.values().next().value)?.focus();
  }
  function syncSailor() {
    for (const [id, b] of tg) { b.setAttribute('aria-pressed', String(!!cur[id])); b.hidden = id !== 'depth' && tessie; }
    fit();
    if (tipFor) tipText(tipFor);
  }
  // the toggle rows keep to what fits: a small map box (the phone card, 230 px tall) has room for the two choices and + / − first, so rows
  // leave from the bottom (Services, Wind, Marks, then Depth) until the column fits (their layers keep drawing as set); the full-screen map has room for all
  function fit() {
    if (!tgBox || !ctx.ctl) return;
    for (const b of tg.values()) b.removeAttribute('data-nofit');
    if (!(el.clientHeight > 0)) return;
    const room = el.clientHeight - (parseFloat(getComputedStyle(ctx.ctl).bottom) || 0), shown = [...tg.values()].filter((b) => !b.hidden);
    tgBox.removeAttribute('data-nofit');
    for (let i = shown.length - 1; i >= 0 && ctx.ctl.offsetHeight > room; i--) {
      shown[i].setAttribute('data-nofit', '');
      if (i === 0) tgBox.setAttribute('data-nofit', '');   // no row left: the hairline goes too
    }
  }
  // the label: one pill for the column, beside the button it names (its right edge 10 px left of the column, its middle on the button's)
  const stateOf = (b) => (b.dataset.sailor ? b.getAttribute('aria-pressed') === 'true' : b.getAttribute('aria-checked') === 'true');
  function tipText(b) {
    if (!tip) return;
    const on = stateOf(b), w = tip.firstChild, st = tip.lastChild;
    w.textContent = b.dataset.word ?? ''; tip.children[1].textContent = LAYER_HINTS[b.dataset.layer ?? b.dataset.sailor] ?? ''; st.textContent = on ? 'on' : 'off'; st.toggleAttribute('data-lit', on);
  }
  function showTip(b, ms = 0) {
    if (!tip || !b || b.hidden || !el.contains(b)) return;
    clearTimeout(tipTimer); tipTimer = 0;
    tipText(b); tipFor = b;
    const er = el.getBoundingClientRect(), br = b.getBoundingClientRect(), col = (ctx.ctl ?? sw).getBoundingClientRect();
    tip.style.top = `${(br.top + br.height / 2 - er.top).toFixed(1)}px`;
    tip.style.right = `${(er.right - Math.min(col.left, br.left) + 10).toFixed(1)}px`;
    tip.setAttribute('data-on', '');
    if (ms > 0) tipTimer = setTimeout(() => hideTip(b), ms);
  }
  function hideTip(b = null) {
    if (!tip || (b && tipFor !== b)) return;
    clearTimeout(tipTimer); tipTimer = 0; tipFor = null; tip.removeAttribute('data-on');
  }
  const btnOf = (e) => e.target?.closest?.('button[data-layer],button[data-sailor]') ?? null;
  function toggle(id) {
    cur[id] = !cur[id]; syncSailor();
    try { store?.setItem(SAILOR_KEY, JSON.stringify(cur)); } catch { /* blocked or full: the rows last for this visit */ }
    ctx.redraw();
  }
  function pick(id) {
    if (!WHERE_TO.includes(id) && only === id) { only = null; n = 0; syncBar(); ctx.redraw(); return; }   // a choice with no card (Sightings): a second tap ends it
    n = only === id ? n + 1 : 0; only = id;   // a choice shows its kind alone and opens the nearest card; the same one again is the next nearest
    syncBar(); ctx.redraw();
    if (WHERE_TO.includes(id)) ctx.whereTo?.(active.find((l) => l.id === id).kinds, n, id !== 'races');   // Races: Race here, not Sail here
    else ctx.showNotes?.();   // Sightings: her notes alone, glided into view
  }
  function clear() { if (!only) return false; only = null; n = 0; syncBar(); ctx.closeCard?.(); ctx.redraw(); return true; }   // the choice's card goes with it
  if (layers) {
    sw = document.createElement('div'); sw.className = 'lkc-lsw'; sw.setAttribute('role', 'radiogroup'); sw.setAttribute('aria-label', 'Chart layers');
    if (sailor) {
      tgBox = document.createElement('div'); tgBox.className = 'lkc-tg'; tgBox.setAttribute('role', 'group'); tgBox.setAttribute('aria-label', 'Chart marks');
      for (const r of SAILOR_ROWS) {
        const b = document.createElement('button'); b.type = 'button'; b.dataset.sailor = r.id; b.setAttribute('aria-label', r.word); b.dataset.word = r.word; b.tabIndex = -1;
        b.innerHTML = layerIconSvg(r.id);
        tg.set(r.id, b); tgBox.appendChild(b);
      }
      syncSailor();
    }
    fillBar();
    sw.addEventListener('click', (e) => {
      const b = btnOf(e), sid = b?.dataset?.sailor, id = b?.dataset?.layer;
      if (!b) return;
      e.stopPropagation();
      if (sid) toggle(sid); else pick(id);
      if (lastPtr === 'touch' || ctx.touch()) showTip(b, 1200);   // a finger has no hover: the label flashes
      else if (tipFor === b) tipText(b);
      lastPtr = 'mouse';
    });
    // the label on a pointer that hovers, and on keyboard focus
    sw.addEventListener('pointerdown', (e) => { lastPtr = e.pointerType || 'mouse'; }, { capture: true, passive: true });
    sw.addEventListener('pointerover', (e) => { const b = btnOf(e); if (b && e.pointerType !== 'touch' && !ctx.touch()) showTip(b); });
    sw.addEventListener('pointerout', (e) => { const b = btnOf(e); if (b && e.pointerType !== 'touch' && !b.contains(e.relatedTarget) && !b.matches(':focus-visible')) hideTip(b); });
    sw.addEventListener('focusin', (e) => { const b = btnOf(e); if (b && b.matches(':focus-visible')) showTip(b); });
    sw.addEventListener('focusout', (e) => { const b = btnOf(e); if (b && !b.matches(':hover')) hideTip(b); });
    // the keys: the arrows move between the two (focus only), Enter or Space picks (the button's own click), Esc clears (back to the
    // normal view; with nothing lit it goes on to the chart: the card's close, then the screen's)
    sw.addEventListener('keydown', (e) => {
      const list = [...btns.values(), ...[...tg.values()].filter((b) => !b.hidden && !b.hasAttribute('data-nofit'))], at = list.indexOf(document.activeElement);
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault(); e.stopPropagation();
        const k = (at + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length;
        for (const b of list) b.tabIndex = -1; list[k].tabIndex = 0; list[k].focus(); return;
      }
      if (e.key === 'Escape') { if (clear()) { e.preventDefault(); e.stopPropagation(); } return; }
      e.stopPropagation();   // Tab, Enter and Space are the switch's, not the chart's walk
    });
    stop(sw);
    const host = ctx.ctl ?? el;
    host.insertBefore(sw, host.firstChild);
    tip = document.createElement('div'); tip.className = 'lkc-tip'; tip.setAttribute('aria-hidden', 'true');
    tip.innerHTML = '<b></b><span class="d"></span><i></i>'; el.appendChild(tip);
    syncBar();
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
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => fit()) : null;
  ro?.observe(el);
  const onMove = (e) => { if (e.pointerType === 'touch' || !wants()) return; const r = cv.getBoundingClientRect(); ptr = { x: e.clientX - r.left, y: e.clientY - r.top }; kick(); };
  const onLeave = () => { ptr = null; if (snap) ctx.hover(null); snap = null; kick(); };
  cv.addEventListener('pointermove', onMove); cv.addEventListener('pointerleave', onLeave);
  return {
    // the chart's filter: false hides a point (and its name)
    visible: (row) => !only || layerOf(row.kind, active) === only,
    picked: (row) => !!only && layerOf(row.kind, active) === only,   // its chip is on: every one of its kind shows at any zoom
    // the sailor rows: null when the switch has none (?chartlayers=0); Tessie's lens keeps Depth alone
    get sailor() { return sailor ? { depth: cur.depth, marks: cur.marks && !tessie, wind: cur.wind && !tessie, services: cur.services && !tessie } : null; },
    setSailor(id, on) { if (id in cur && cur[id] !== !!on) toggle(id); },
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
      pills = next; tessie = next !== LAYERS; active = barLayers(races, pills); only = null; n = 0; fillBar(); syncSailor(); ctx.redraw();
    },
    // Esc from the screen's own key listener (home.js takes Esc in the capture phase): with focus on the switch and a layer lit, it clears
    escape() { if (!sw || !sw.contains(document.activeElement)) return false; return clear(); },
    get snapped() { return snap?.id ?? null; },
    // where the reading points (the snapped point, else the pointer) and its lines; null while hidden (no pointer, a finger, the edge pan)
    get cursor() { const at = snap ? { x: snap.px, y: snap.py } : ptr; return at && lines ? { x: +at.x.toFixed(1), y: +at.y.toFixed(1), pointer: { ...ptr }, lines: [...lines] } : null; },
    setInset(px) { el.style.setProperty('--lkc-in', `${px}px`); },
    show(v) { shown = !!v; if (sw) sw.hidden = !shown; if (shown) { fit(); kick(); } else { hideTip(); ptr = null; snap = null; drawReading(); } },
    get tip() { return tip?.hasAttribute('data-on') ? `${tip.firstChild.textContent} \u00b7 ${tip.lastChild.textContent}` : null; },   // the label's words while it shows
    destroy() { ro?.disconnect(); shown = false; if (raf) cancelAnimationFrame(raf); cv.removeEventListener('pointermove', onMove); cv.removeEventListener('pointerleave', onLeave); xc.remove(); sw?.remove(); hideTip(); tip?.remove(); },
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
