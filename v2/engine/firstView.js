// The first view's readiness gate: the loading card lifts only when everything the first view draws is drawn (the terrain's
// whole grids, her models, the crew and helmsman, the forest, the photo ground, the towns, the marina's docks, buildings and slip
// boats, the craft and kayakers on the lake), never onto a lake whose buildings and people pop in a second later. Each loader
// registers a check (a predicate polled once a frame, or a promise that settles); the gate opens when every check holds, or at the
// ceiling (maxMs after start: the card lifts anyway and the late checks are named). Pure: main.js feeds it and calls the loading
// card's ready() when it opens.
//   const fv = createFirstView({ maxMs });   fv.need('towns', () => townsDone);   fv.track('buildings', promise);
//   fv.start(now)   (the first frame)        fv.tick(now) → true once, on the frame it opens
//   fv.open  fv.landed / fv.total  fv.left(now)  fv.state() → { open, why: 'ready' | 'ceiling' | 'off', ms, late: [names], at: { name: ms after start } }
//   a check's own count (the caption's live line, the bar's share inside a check): fv.need('ground', fn, () => ({ done, total, unit }))
//   fv.items() → the pending checks [{ name, done, total, unit }] (no count: done and total null); fv.names() → every check, in order
export const FIRST_VIEW = Object.freeze({
  maxMs: 22000,   // the longest the card waits after the first frame (a loader that never lands: the card lifts, the log names it)
});

export function createFirstView({ maxMs = FIRST_VIEW.maxMs, warn = (m) => console.warn(m) } = {}) {
  const checks = new Map();   // name → () => boolean
  const counts = new Map();   // name → () => { done, total, unit } | null (a real count of the check's own work)
  const at = {};              // name → ms after start when it first held
  let t0 = null, open = false, why = null, ms = null, late = [];
  const api = {
    need(name, fn, count = null) { checks.set(name, fn); if (count) counts.set(name, count); else counts.delete(name); return api; },
    // a promise's settling (fulfilled or rejected: a failed load never holds the card)
    track(name, p) {
      let done = p == null;
      if (!done) Promise.resolve(p).then(() => { done = true; }, () => { done = true; });
      return api.need(name, () => done);
    },
    start(now) { if (t0 == null) t0 = now; if (!(maxMs > 0)) { open = true; why = 'off'; ms = 0; } return api; },
    tick(now) {
      if (open || t0 == null) return false;
      const t = now - t0;
      let all = true;
      for (const [name, fn] of checks) {
        if (at[name] != null) continue;
        let ok = false;
        try { ok = !!fn(); } catch { ok = false; }
        if (ok) at[name] = Math.round(t); else all = false;
      }
      if (all) { open = true; why = 'ready'; ms = Math.round(t); return true; }
      if (t >= maxMs) {
        open = true; why = 'ceiling'; ms = Math.round(t);
        late = [...checks.keys()].filter((n) => at[n] == null);
        warn(`first view: the card lifted at the ${maxMs} ms ceiling; late: ${late.join(', ')}`);
        return true;
      }
      return false;
    },
    extend(ms) { if (ms > maxMs) maxMs = ms; return api; },   // a longer ceiling (the whole build under the card: main.js held-compiler)
    get open() { return open; },
    get started() { return t0 != null; },
    get landed() { return Object.keys(at).length; },   // the checks that held so far (the voyage bar's share)
    get total() { return checks.size; },
    left: (now) => (t0 == null ? maxMs : Math.max(0, maxMs - (now - t0))),   // the ceiling's time left
    pending: () => [...checks.keys()].filter((n) => at[n] == null),
    names: () => [...checks.keys()],
    // a pending check's count now: { done, total, unit } with 0 ≤ done ≤ total, or null (none, or not known yet)
    count(name) {
      const f = counts.get(name); if (!f || at[name] != null) return null;
      let c = null; try { c = f(); } catch { c = null; }
      if (!c || !(c.total > 0) || !Number.isFinite(c.done)) return null;
      return { done: Math.max(0, Math.min(c.done, c.total)), total: c.total, unit: c.unit ?? '' };
    },
    items: () => api.pending().map((name) => { const c = api.count(name); return { name, done: c?.done ?? null, total: c?.total ?? null, unit: c?.unit ?? null }; }),
    state: () => ({ open, why, ms, late: [...late], at: { ...at }, pending: api.pending(), maxMs }),
  };
  return api;
}

// the pipeline groups the first view draws: every group of the build order but those that wait for their moment (the night, a
// storm, the fireworks, a race, the debug sweep, the view under the water), each of which joins when its moment is now
export const LATER_GROUPS = Object.freeze(['night', 'storm', 'fireworks', 'sweep', 'under']);
export function firstViewGroups(order, { later = LATER_GROUPS, modeGroups = [], now = {} } = {}) {
  const skip = new Set([...later, ...modeGroups]);
  for (const [g, on] of Object.entries(now)) if (on) skip.delete(g);
  return order.filter((g) => !skip.has(g));
}
