// Cruise's scenic round from any birthplace (2026-12-01): the waters file's `rounds` (one per part of the lake: the stops in
// order, the birthplaces it serves). The voyage takes the round nearest the start, so she sails a loop of the highlights near
// where she is, never a 12 km passage back to Emerald Bay. Each stop is a key of the file's `stops` (the bay's own, as the
// navigator's scenicRoute reads them) or its own { key, at, look, name }; each is jittered ± 50 m by the seed and snapped to
// the clearest water within 200 m, as scenicRoute's. A round counts only when every stop lands in plan-safe water on this
// chart (v1's bay chart has no Rubicon cliffs: there the bay's own scenicRoute stands). The navigator loops the round
// (leg % length) and picks the first leg from where she is (pickNearest). Pure: no DOM, no Math.random.
//   roundStops(waters, id, chart, { seed })      → [{ key, name, look, at }] or null (a stop off this chart)
//   roundFor(waters, chart, { x, z, birth, seed }) → { id, name, route } or null (no rounds, or none fits this chart)
import { snapToClear, hash01 } from '../../src/sim/modes/chill/navigator.js';

export const ROUND = Object.freeze({ jitterM: 100, snapM: 200, minMarginM: 20 });

export function roundStops(waters, id, chart, { seed = 1 } = {}) {
  const R = waters?.rounds?.[id];
  if (!R) return null;
  const out = [];
  for (let i = 0; i < R.stops.length; i++) {
    const k = R.stops[i];
    const S = typeof k === 'string' ? (k === 'island' ? (hash01(seed, 3) < 0.5 ? waters.stops.islandS : waters.stops.islandE) : waters.stops[k]) : k;
    if (!S) return null;
    const snapM = S.snapM ?? ROUND.snapM, J = ROUND.jitterM * snapM / ROUND.snapM;
    const p = [S.at[0] + (hash01(seed, 10 + i) - 0.5) * J, S.at[1] + (hash01(seed, 20 + i) - 0.5) * J];
    const at = snapToClear(chart, p, snapM);
    if (!(chart.marginAt(at[0], at[1]) >= ROUND.minMarginM)) return null;
    out.push({ key: typeof k === 'string' ? k : S.key, name: S.name, look: S.look, at });
  }
  return out;
}

// the round for a start: the birthplace's own (birth: its id), else the one whose nearest stop is closest to (x, z)
export function roundFor(waters, chart, { x, z, birth = null, seed = 1 } = {}) {
  const ids = Object.keys(waters?.rounds ?? {});
  if (!ids.length) return null;
  const near = (id) => Math.min(...waters.rounds[id].stops.map((k) => { const S = typeof k === 'string' ? waters.stops[k === 'island' ? 'islandE' : k] : k; return S ? Math.hypot(S.at[0] - x, S.at[1] - z) : Infinity; }));
  const own = birth ? ids.find((id) => waters.rounds[id].births?.includes(birth)) : null;
  const order = [...(own ? [own] : []), ...ids.filter((id) => id !== own).sort((a, b) => near(a) - near(b))];
  // the birthplace's own round first; a start with no row (?start=, a hand-back mid-lake) takes the nearest that fits
  for (const id of own ? [own] : order) {
    const route = roundStops(waters, id, chart, { seed });
    if (route) return { id, name: waters.rounds[id].name, route };
  }
  return null;
}
