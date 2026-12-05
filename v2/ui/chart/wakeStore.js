// The wake store: a pure module (no DOM, no canvas), so the keep-the-last-3-voyages rule is tested in node on a fake storage
// (v2/tests/wake-store.test.mjs), not by page reloads. The live recorder is the sail frame's sample(x, z) call; its test seams are
// the injected storage and clock. The map draws what voyages holds (mapUx.js drawWake).
export const WAKE = Object.freeze({ stepM: 12, jumpM: 90, maxPts: 8000, saveEvery: 20, voyages: 3 });

// the wake, by voyage: only the last 3 voyages are kept. A voyage is one page session's sailing: it begins when the session
// has sailed one step (12 m; the idle boat's first sample at the start screen is only a pending point, and a move before she sails drops it),
// so a bare reload cannot push a real voyage out; it holds segments of [x, z]
// points (whole metres), a point each wakeStepM sailed. A move to another birthplace in play starts a new segment of the SAME voyage (a
// jump of more than wakeJumpM). The newest wakeVoyages voyages are kept, oldest first; older ones are dropped from storage. Storage
// 'lakeshore.wake.v2' = { v: 2, voyages: [{ t, s: segments }] }; the v1 key (a bare array of segments, no times) is read once as one old
// voyage and removed on the next save. The point cap (max) is over all voyages, the oldest voyage's oldest points going first.
export function createWakeStore({
  storage = null, key = 'lakeshore.wake.v2', oldKey = 'lakeshore.wake.v1', max = WAKE.maxPts, keep = WAKE.voyages, now = () => Date.now(),
} = {}) {
  const sailed = (o) => o.segs.some((s) => s.length >= 2);   // a voyage that never made a step is not one
  const goodPoint = (p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]);
  const clean = (list) => (Array.isArray(list)
    ? list.filter((s) => Array.isArray(s)).map((s) => s.filter(goodPoint).map(([x, z]) => [Math.round(x), Math.round(z)])).filter((s) => s.length)
    : []);
  let vs = [];   // [{ t, segs }], oldest first
  try {
    const raw = storage?.getItem(key);
    if (raw) {
      const v = JSON.parse(raw);
      if (Array.isArray(v?.voyages)) vs = v.voyages.map((o) => ({ t: Number(o?.t) || 0, segs: clean(o?.s) })).filter(sailed);
    } else {
      const old = storage?.getItem(oldKey);
      if (old) {   // v1: everything stored is one old voyage
        const segs = clean(JSON.parse(old));
        if (segs.some((s) => s.length >= 2)) vs = [{ t: 0, segs }];
      }
    }
  } catch { vs = []; }
  vs = vs.slice(-keep);
  // started: this session has its own voyage yet; pend: its first point before the second
  let started = false, pend = null, unsaved = 0, version = 0, last = null;
  const count = () => vs.reduce((n, o) => n + o.segs.reduce((m, s) => m + s.length, 0), 0);
  function save() {
    unsaved = 0;
    try {
      storage?.setItem(key, JSON.stringify({ v: 2, voyages: vs.map((o) => ({ t: o.t, s: o.segs })) }));
      storage?.removeItem?.(oldKey);
    } catch { /* full or blocked: the wake lives for this visit */ }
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
        if (!pend || Math.hypot(p[0] - pend[0], p[1] - pend[1]) > WAKE.jumpM) { pend = p; return true; }
        if (Math.hypot(p[0] - pend[0], p[1] - pend[1]) < WAKE.stepM) return false;
        started = true; vs.push({ t: now(), segs: [[pend]] }); while (vs.length > keep) vs.shift(); last = pend; pend = null;
      }
      const cur = vs.at(-1);
      if (last) { const d = Math.hypot(p[0] - last[0], p[1] - last[1]); if (d < WAKE.stepM) return false; if (d > WAKE.jumpM) cur.segs.push([]); }
      cur.segs.at(-1).push(p); last = p; version++;
      trim();
      if (++unsaved >= WAKE.saveEvery) save();
      return true;
    },
    // a list of segments is one voyage; seedVoyages takes a list of those, oldest first
    seed(list) { this.seedVoyages([list]); },
    seedVoyages(lists) {
      vs = lists.map((l) => ({ t: 0, segs: clean(l) })).filter((o) => o.segs.length).slice(-keep);
      started = false; pend = null; last = null; version++; trim(); save();
    },
    clear() { vs = []; started = false; pend = null; last = null; version++; save(); },
    save,
  };
}
