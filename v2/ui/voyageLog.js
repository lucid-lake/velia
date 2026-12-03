// The voyage log: each voyage written down as it happens, with no typing. A row is an event of the voyage, as in a ship's log:
//   cast off       where the boat first makes way (the start's place, the wind, no course yet)
//   a place        the named place she comes up to or passes (the chart's names: "Eagle Falls", "off Emerald Point")
//   a find         a place reached or a moment from the logbook's finds ("First tack.", "Reached the waterfall.")
//   a corner       a cups' hunt corner found ("Found a corner: the tea house in the glasses.")
//   tack, gybe     the wind crossing the bow or the stern, held 4 s (at most one row a minute and a half)
//   anchor         dropped and weighed (the seamanship service's anchoredNow)
//   under way      a plain row when 15 minutes of the voyage pass without one
// Each row keeps the hour (the game's clock), the place, the wind where she is (speed and where it blows from: the boat's true
// wind, the wind module's) and her course. The voyage keeps its line (a point each 6 s), its distance, its best speed and its time.
// A voyage begins when the boat makes way under the Sail book's activities and ends when another activity takes over (Tessie, the
// Menu's start again: a jump of the boat) or the page closes. Kept in the logbook's own save (local, versioned, capped).
//   const log = createVoyageLog({ store, state, hour, simT, date, active, paused, entries, corners, anchored });
//   each frame: log.update(); the book: log.list() (oldest first, the live one last)
const KN = 0.514444, D = 180 / Math.PI;
export const VOYAGE = Object.freeze({ key: 'voyages', v: 1, maxVoyages: 24, maxRows: 48, trackS: 6, maxTrack: 240, jumpM: 400, makeWay: 0.4,
  placeHold: 10, placeGap: 45, nearM: 450, offM: 2600, tackHold: 4, tackGap: 90, quietS: 900, idleEnd: 20, minS: 60, saveGap: 20 });
const COMPASS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const compass8 = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
const cap1 = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);

// the place a sailor would write: a water's name when she is in it ("The narrows"), "off" a name on land (a boat is always off the
// shore: "off Fannette Island"), with how far once she is out from it ("1.2 km off Ski Run"); past that, the region ("Lake Tahoe").
// key: the name alone, so a new row is written when the nearest name changes, not as the distance ticks
export function placeOf(x, z, names = [], { nearM = VOYAGE.nearM, offM = VOYAGE.offM } = {}) {
  let best = null, bd = Infinity, region = null, rd = Infinity;
  for (const n of names) {
    const d = Math.hypot(n.x - x, n.z - z);
    if (n.cls === 'A' && n.kind === 'water') { if (d < rd) { rd = d; region = n; } continue; }   // a water's own name (Emerald Bay): the region
    if (d < bd) { bd = d; best = n; }
  }
  if (best && bd < offM) {
    if (best.kind === 'water') return { key: best.text, text: bd < nearM ? best.text : `near ${best.text}` };
    return { key: best.text, text: bd < nearM ? `off ${best.text}` : `${(bd / 1000).toFixed(1)} km off ${best.text}` };
  }
  const r = region ? region.text : 'open water';
  return { key: r, text: r };
}
export const placeName = (x, z, names, o) => placeOf(x, z, names, o).text;
// the wind as written: "17 kn S"
export function windOf(s) {
  const tw = s?.trueWind; if (!tw) return { kn: null, from: '' };
  return { kn: tw.speed / KN, from: compass8((s.heading + tw.angle) * D) };
}
export const courseOf = (s) => ((Math.round(s.heading * D) % 360) + 360) % 360;
// a finished voyage worth keeping: more than a minute, or more than the cast off
export const keepVoyage = (v, minS = VOYAGE.minS) => !!v && (v.dur >= minS || v.rows.length > 1);
// the saved list, capped: the newest voyages, each row list and line capped
export function capList(list, K = VOYAGE) {
  return list.slice(-K.maxVoyages).map((v) => ({ ...v, rows: v.rows.slice(0, K.maxRows), track: v.track.length > K.maxTrack ? thin(v.track, K.maxTrack) : v.track }));
}
function thin(pts, max) { const k = Math.ceil(pts.length / max), out = pts.filter((_, j) => j % k === 0); if (out.at(-1) !== pts.at(-1)) out.push(pts.at(-1)); return out; }

export function createVoyageLog({
  store = null, state, hour = () => null, simT = () => 0, date = () => '', active = () => true, paused = () => false, names = [], entries = () => [], corners = () => [], anchored = () => false,
  K = VOYAGE,
} = {}) {
  // ---- the save ----
  let saved = { v: K.v, next: 1, list: [] };
  try { const j = store?.data?.(K.key); if (j && j.v === K.v && Array.isArray(j.list)) saved = { v: K.v, next: j.next ?? j.list.length + 1, list: j.list }; } catch { /* a bad record: start clean */ }
  let dirtyAt = null;
  const persist = () => { dirtyAt = null; try { store?.setData?.(K.key, { v: K.v, next: saved.next, list: capList(saved.list, K) }); } catch { /* full: kept in memory */ } };

  // ---- the voyage under way ----
  let cur = null, lastT = null, idle = 0, cand = null, candT = 0, lastPlace = null, side = 0, sideCand = 0, sideT = 0, lastTack = -Infinity, wasAnchored = false;
  let foundIds = null, cornerIds = null, checkT = -Infinity, ema = 0;
  const foundNow = () => { try { return new Set((entries() ?? []).filter((e) => e.foundAt).map((e) => e.id)); } catch { return new Set(); } };
  const cornersNow = () => { const m = new Map(); try { for (const h of corners() ?? []) for (const r of h.rows ?? []) if (r.foundAt != null) m.set(r.id, r.name); } catch { /* none */ } return m; };
  function row(s, rm = '', { course = true } = {}) {
    if (!cur || cur.rows.length >= K.maxRows) return;
    const w = windOf(s), h = hour();
    cur.rows.push({ h: Number.isFinite(h) ? +h.toFixed(4) : null, place: placeName(s.x, s.z, names), kn: w.kn == null ? null : +w.kn.toFixed(1), from: w.from, course: course ? courseOf(s) : null, rm });
    cur.lastRowT = cur.t1; dirtyAt ??= cur.t1;
  }
  function begin(s, t) {
    const h = hour();
    cur = { n: saved.next++, date: date(), start: Number.isFinite(h) ? +h.toFixed(4) : null, t0: t, t1: t, rows: [], track: [[Math.round(s.x), Math.round(s.z)]], lastTrackT: t, dist: 0, best: 0, dur: 0, finds: [], lastRowT: t };
    lastPlace = placeOf(s.x, s.z, names).key; cand = null; side = Math.sign(s.trueWind?.angle ?? 0); sideCand = side; wasAnchored = !!anchored(); ema = s.sog ?? 0;
    foundIds = foundNow(); cornerIds = cornersNow();
    row(s, 'Cast off.', { course: false });
  }
  function end() {
    if (!cur) return;
    const v = cur; cur = null;
    if (keepVoyage(v, K.minS)) { saved.list.push(strip(v)); saved.list = capList(saved.list, K); } else saved.next = Math.max(1, saved.next - 1);
    persist();
  }
  const strip = (v) => ({ n: v.n, date: v.date, start: v.start, h1: v.h1 ?? v.start, rows: v.rows, track: v.track, dist: Math.round(v.dist), best: +v.best.toFixed(2), dur: Math.round(v.dur), finds: v.finds });

  function update() {
    const s = state?.(), t = simT();
    if (!s) return;
    const on = !!active();
    if (lastT != null && t < lastT) { end(); lastT = t; return; }   // the clock went back: a new page
    const dt = lastT == null ? 0 : t - lastT; lastT = t;
    if (paused()) return;   // a card over the lake (the Menu, the home card): the voyage waits, never ends
    if (!cur) { if (on && (s.sog ?? 0) > K.makeWay) begin(s, t); return; }
    if (!on) { idle += dt; if (idle > K.idleEnd) end(); return; }
    idle = 0;
    // a jump of the boat (a new start, Tessie's water and back): this voyage ends where it was
    const last = cur.track.at(-1);
    if (Math.hypot(s.x - last[0], s.z - last[1]) > K.jumpM + (t - cur.lastTrackT) * 12) { end(); begin(s, t); return; }
    cur.t1 = t; cur.dur = t - cur.t0; { const h = hour(); if (Number.isFinite(h)) cur.h1 = +h.toFixed(4); }
    ema += (Math.min(1, dt / 3)) * ((s.sog ?? 0) - ema); cur.best = Math.max(cur.best, ema);
    if (t - cur.lastTrackT >= K.trackS) { cur.dist += Math.hypot(s.x - last[0], s.z - last[1]); cur.track.push([Math.round(s.x), Math.round(s.z)]); cur.lastTrackT = t; if (cur.track.length > K.maxTrack * 2) cur.track = thin(cur.track, K.maxTrack); }
    // a new named place, held a few seconds (no flicker at a border)
    const p = placeOf(s.x, s.z, names).key;
    if (p !== lastPlace) { if (p !== cand) { cand = p; candT = t; } else if (t - candT >= K.placeHold && t - cur.lastRowT >= K.placeGap) { lastPlace = p; cand = null; row(s); } }
    else cand = null;
    // tack and gybe: the true wind's side held
    const sd = Math.sign(s.trueWind?.angle ?? 0), twa = Math.abs(s.trueWind?.angle ?? 0);
    if (sd && sd !== side) { if (sd !== sideCand) { sideCand = sd; sideT = t; } else if (t - sideT >= K.tackHold) { side = sd; const tack = twa < 100 / D;
      // a tack is written once the logbook has her first one (its own row says "First tack."), so the log never tacks before its first
      if (t - lastTack >= K.tackGap && (!tack || foundIds?.has('tack'))) { lastTack = t; row(s, tack ? 'Tacked.' : 'Gybed.'); } } }
    else sideCand = side;
    // the anchor
    const an = !!anchored(); if (an !== wasAnchored) { wasAnchored = an; row(s, an ? 'Anchored.' : 'Weighed anchor.'); }
    // the finds and the corners, once a second
    if (t - checkT >= 1) {
      checkT = t;
      const f = foundNow();
      for (const e of entries() ?? []) if (f.has(e.id) && !foundIds.has(e.id)) { cur.finds.push(e.name); if (e.id !== 'anchor') row(s, e.kind === 'place' ? `Reached ${e.name}.` : `${cap1(e.name)}.`); }   // at anchor: the anchor's own row says it
      foundIds = f;
      const c = cornersNow();
      for (const [id, name] of c) if (!cornerIds.has(id)) row(s, `Found a corner: ${name}.`);
      cornerIds = c;
    }
    if (t - cur.lastRowT >= K.quietS) row(s);
    if (dirtyAt != null && t - dirtyAt >= K.saveGap) persist();
  }
  // the live voyage kept too (pagehide): saved as it stands, so the next visit shows it
  function flush() { if (cur) { const v = cur; if (keepVoyage(v, K.minS)) { const i = saved.list.findIndex((x) => x.n === v.n); const st = strip(v); if (i >= 0) saved.list[i] = st; else saved.list.push(st); } persist(); if (keepVoyage(v, K.minS)) { cur = null; } } }
  const onHide = () => flush();
  globalThis.addEventListener?.('pagehide', onHide);
  return {
    update, end, flush,
    list() { const out = saved.list.slice(); if (cur) out.push({ ...strip(cur), live: true }); return out; },
    get current() { return cur ? { ...strip(cur), live: true } : null; },
    dispose() { globalThis.removeEventListener?.('pagehide', onHide); },
  };
}
