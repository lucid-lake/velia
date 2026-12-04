// The chart's names, built from what the page holds: pure, no DOM, no canvas (liveChart.js draws them, chartModel.js lays them out).
//   MARK                                 one row per point kind: its mark's radius r (px, the box no name covers), the gap from the mark
//                                        to its name, vy (the extra drop of a name above or below it), ring (the name may go round it) and
//                                        ink (its name a water or a land name; a kind with none draws no name of its own)
//   markSpots(kind)                      → { dx, dy, align, altPx }: a point's name beside its mark, then round it (the eight sides)
//   RANK, nameRank(n)                    one row per place kind (town, village, resort, point, sight, bay, pond, country): size, weight, ink
//   createIslandScan(heightAt, box, o)   → { step(ms), islands, done }: each land patch wholly ringed by the lake's water, under maxM2
//                                        ([{ x0, z0, x1, z1 }]), sensed a slice of rows at a time (step() with no budget: at once)
//   islandAt(islands, x, z, m)           the island whose box (grown by m) holds the spot, or null
//   islandSpots(isl, mpp, x, z)          the spots (px: dx, dy, align) round an island's box for a name at x, z on it
//   buildNames(o)                        → the name rows the layout takes (see below)
//   labelled(rows, names)                → Map(place row id → name id): the place points one of the names already names
import { namesFor, DEEPEST, classVisible, placeLabels, pinSpots, shortName, START_NEAR } from './chartModel.js';
import { startPinSpots } from './startPin.js';

export const MARK = Object.freeze({
  birthplace: Object.freeze({ r: 8 }),
  anchorage: Object.freeze({ r: 6, gap: 5, vy: 3, ring: true, ink: 'water' }),
  place: Object.freeze({ r: 4, gap: 5, ink: 'land' }),
  buoy: Object.freeze({ r: 5 }), raceMark: Object.freeze({ r: 5 }), barge: Object.freeze({ r: 6 }), second: Object.freeze({ r: 8 }),
  racePin: Object.freeze({ r: 10, gap: 4, vy: 6, ring: true, ink: 'water' }),
  corner: Object.freeze({ r: 8, gap: 1, vy: 4, ring: true, ink: 'water' }),
});
// a name beside its mark: right of it first; with ring, then left, below, above and the four corners, each the same gap off the mark
export function markSpots(kind) {
  const m = MARK[kind], o = m.r + m.gap, v = o + m.vy;
  const out = { dx: o, dy: 0, align: 'left' };
  if (m.ring) out.altPx = [[-o, 0, 'right'], [0, v, 'center'], [0, -v, 'center'], [o, -o, 'left'], [o, o, 'left'], [-o, -o, 'right'], [-o, o, 'right']];
  return out;
}

// the land names rank by what the place is (Imhof: size and weight rank a place): a town 13 px at weight 500, a village or resort 12,
// a point or sight 11 at a lighter ink, the far ground 11; the bay 13, an inland lake 14 on its deep tone. A start's name (14) stays the
// largest after the lake's. fs: [desktop, touch]
const VILLAGE = Object.freeze({ fs: Object.freeze([12, 12.5]), w: 400, ink: 1 }), POINT = Object.freeze({ fs: Object.freeze([11, 12]), w: 400, ink: 0.85 });
export const RANK = Object.freeze({
  town: Object.freeze({ fs: Object.freeze([13, 14]), w: 500, ink: 1 }),
  village: VILLAGE, resort: VILLAGE, point: POINT, sight: POINT,
  bay: Object.freeze({ fs: Object.freeze([13, 14]), w: 500, ink: 1 }),
  pond: Object.freeze({ fs: Object.freeze([14, 15]), w: 500, ink: 1 }),
  country: Object.freeze({ fs: Object.freeze([11, 12]), w: 400, ink: 1 }),
});
// → { fs, w, ink } or null: the lake's own name, a start's and a note keep their own sizes; a name with no place kind keeps its class's
export const nameRank = (n) => (n.lake || n.must || n.note ? null : RANK[n.place] ?? null);

// ---- islands, sensed from the terrain's heights: land (height 0 or over) cut off from every shore by the lake's water ----
// A coarse scan (step m) finds the small land patches the water rings (8-neighbour, never touching the scan's edge); each is measured
// again at fine m over its patch and a step round it, and kept when that patch is still ringed by water. The box is padded by pad m.
const ISLAND = Object.freeze({ step: 40, fine: 4, maxM2: 1e6, pad: 5 });
export function createIslandScan(heightAt, box, o = {}) {
  const { step, fine, maxM2, pad } = { ...ISLAND, ...o };
  const nx = Math.max(1, Math.floor((box.x1 - box.x0) / step)), nz = Math.max(1, Math.floor((box.z1 - box.z0) / step));
  const land = new Uint8Array(nx * nz), at = (x, z) => { let h; try { h = heightAt(x, z); } catch { h = NaN; } return !(h < 0); };
  let row = 0, islands = null;
  const finish = () => {
    const seen = new Uint8Array(nx * nz), out = [];
    for (let s = 0; s < nx * nz; s++) {
      if (!land[s] || seen[s]) continue;
      const stack = [s], cells = [];
      let edge = false; seen[s] = 1;
      while (stack.length) {
        const c = stack.pop(), i = c % nx, j = (c - i) / nx;
        cells.push(c);
        if (i === 0 || j === 0 || i === nx - 1 || j === nz - 1) edge = true;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
          const a = i + di, b = j + dj, k = b * nx + a;
          if (a >= 0 && b >= 0 && a < nx && b < nz && land[k] && !seen[k]) { seen[k] = 1; stack.push(k); }
        }
      }
      if (edge || cells.length * step * step > maxM2) continue;
      let i0 = nx, i1 = 0, j0 = nz, j1 = 0;
      for (const c of cells) { const i = c % nx, j = (c - i) / nx; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
      const b = refine(box.x0 + i0 * step - step, box.z0 + j0 * step - step, box.x0 + (i1 + 1) * step + step, box.z0 + (j1 + 1) * step + step);
      if (b) out.push(Object.freeze({ x0: b.x0 - pad, z0: b.z0 - pad, x1: b.x1 + pad, z1: b.z1 + pad }));
    }
    return Object.freeze(out);
  };
  // the patch's land at fine m over the window: its box, or null when that land reaches the window's edge (a shore, not an island)
  function refine(x0, z0, x1, z1) {
    const w = Math.round((x1 - x0) / fine), h = Math.round((z1 - z0) / fine);
    let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = x0 + (i + 0.5) * fine, z = z0 + (j + 0.5) * fine;
      if (!at(x, z)) continue;
      if (i === 0 || j === 0 || i === w - 1 || j === h - 1) return null;
      bx0 = Math.min(bx0, x - fine / 2); bx1 = Math.max(bx1, x + fine / 2); bz0 = Math.min(bz0, z - fine / 2); bz1 = Math.max(bz1, z + fine / 2);
    }
    return bx0 < bx1 ? { x0: bx0, z0: bz0, x1: bx1, z1: bz1 } : null;
  }
  return {
    step(ms = Infinity, clock = () => performance.now()) {
      if (islands) return true;
      const t0 = clock();
      while (row < nz) {
        const z = box.z0 + (row + 0.5) * step;
        for (let i = 0; i < nx; i++) land[row * nx + i] = at(box.x0 + (i + 0.5) * step, z) ? 1 : 0;
        row++;
        if (clock() - t0 >= ms) break;
      }
      if (row >= nz) islands = finish();
      return !!islands;
    },
    get islands() { return islands ?? Object.freeze([]); },
    get done() { return !!islands; },
  };
}
export const islandAt = (islands, x, z, m = 0) => islands.find((b) => x >= b.x0 - m && x <= b.x1 + m && z >= b.z0 - m && z <= b.z1 + m) ?? null;
// the spots round the island's box for a name whose point (x, z) lies on it: east, west, north, south of the box, 6 px off its side
// (12 px past its top or bottom: a line's half height and the gap)
export function islandSpots(b, mpp, x, z) {
  const e = (b.x1 - x) / mpp + 6, w = (x - b.x0) / mpp + 6, n = (z - b.z0) / mpp + 12, s = (b.z1 - z) / mpp + 12;
  return [[e, 0, 'left'], [-w, 0, 'right'], [0, -n, 'center'], [0, s, 'center']];
}

// ---- the name rows ----
// o: { rows (buildPois, after the lens and the layers), mpp, overview (the whole lake: each start named by its place), tessie (her lens:
// the dive spots' rings, no teardrop pins), entrance, pin ({ H, R }: the teardrop now), startFs (a start's name px), harbourR (her
// harbour ring px), kindAt(x, z) → 'water' | 'land', islands, notes (her sightings, the fireworks), near (the far ground's and the
// resorts' rows already near the view), deepest (the Depth layer on at its zoom) } → the rows layoutLabels takes. A place point whose
// name is one of NAMES' (Vikingsholm, the island) keeps that name; a name on an island or within its own box's size of it is an island
// name (pistes.js onLand: it may set over the island's water); a place on an island sets its name round the island's box
export function buildNames(o) {
  const { rows, mpp, overview = false, tessie = false, entrance = false, pin, startFs, harbourR = 10, kindAt = () => 'land' } = o;
  const { islands = [], notes = [], near = [], resorts = [], deepest = false } = o;
  const bp = new Set(rows.filter((r) => r.kind === 'birthplace').map((r) => String(r.name).toLowerCase()));
  const out = namesFor(rows.filter((r) => r.kind === 'birthplace')).map((n) => ({ ...n }));   // a name whose place is a start gives way to the pin's
  const named = labelled(rows, out);
  if (overview) {
    const pl = placeLabels(rows, mpp, (r) => (tessie ? (r.harbour ? harbourR : 10) : pin.R), kindAt, tessie ? null : { s: pin, fs: startFs });
    const have = new Set(pl.map((n) => n.text));
    for (let i = out.length - 1; i >= 0; i--) if (have.has(out[i].text)) out.splice(i, 1);
    out.push(...pl);
  }
  for (const r of rows) {
    if (named.has(r.id) || (overview && r.kind === 'birthplace')) continue;
    const base = { id: `n-${r.id}`, text: r.name, x: r.x, z: r.z, poi: r.id };
    if (r.kind === 'birthplace') {
      // a start's name beside its pin's head (the teardrop), else its other sides and further out, never under the tip; in Tessie's
      // view beside her dive spot's ring. Class A at the entrance (every start), the lit one first; in play class B but the lit one
      const sp = tessie ? null : startPinSpots(pin, startFs), o2 = MARK.birthplace.r + 10 + (tessie ? 1 : 0);
      out.push({ ...base, cls: r.lit || entrance || tessie ? 'A' : 'B', pri: r.lit ? -2 : entrance ? -1.5 : 0, kind: kindAt(r.x, r.z), near: START_NEAR,
        must: true, short: shortName(r.name), dx: sp ? sp[0][0] : o2, dy: sp ? sp[0][1] : 0, ...(sp ? { nearDy: -(pin.H - pin.R) } : {}), align: 'left',
        altPx: sp ?? pinSpots(o2, MARK.birthplace.r + 19) });
    } else if (r.kind === 'service') {
      if (!bp.has(String(r.name).toLowerCase())) out.push({ ...base, cls: 'C', pri: 2, ...o.serviceDx?.(r.kinds) });   // a start that is the site names it
    } else if (MARK[r.kind]?.ink) {
      const isl = r.kind === 'place' ? islandAt(islands, r.x, r.z) : null, sp = isl ? islandSpots(isl, mpp, r.x, r.z) : null;
      const cls = r.kind === 'anchorage' ? (r.picked ? 'A' : 'B') : r.kind === 'place' ? r.zoomClass : r.kind === 'racePin' ? 'A' : 'C';
      const at = sp ? { dx: sp[0][0], dy: 0, align: 'left', altPx: sp.slice(1), island: true } : markSpots(r.kind);
      out.push({ ...base, cls, kind: MARK[r.kind].ink, ...at });
    }
  }
  out.push(...near.map((n) => ({ ...n })));
  // one name a place: a resort the chart already names where it shows (Diamond Peak) keeps that name
  const shown = new Set(out.filter((n) => classVisible(n.cls, mpp)).map((n) => String(n.text).toLowerCase()));
  out.push(...resorts.filter((n) => !shown.has(n.text.toLowerCase())).map((n) => ({ ...n })));
  if (deepest) out.push({ ...DEEPEST });
  // a sighting's note: up and to the right of its spot (else the other corners), a dashed hairline back to the spot
  const NOTE_SPOTS = [[20, 18, 'left'], [-20, -18, 'right'], [-20, 18, 'right']];
  for (const t of notes) {
    const at = { dx: 20, dy: -18, align: 'left', altPx: NOTE_SPOTS };
    out.push({ id: `n-${t.id}`, text: t.text, x: t.x, z: t.z, cls: t.cls ?? 'A', pri: -1, kind: 'water', note: true, sym: !!t.sym, ...at });
  }
  for (const n of out) if (!n.island && n.kind === 'land' && islands.length && nearIsland(islands, n)) n.island = true;
  return out;
}
// the place points whose name is already one of the names (the same words): they draw no name of their own
export function labelled(rows, names) {
  const texts = new Map(names.map((n) => [String(n.text).toLowerCase(), n.id]));
  const key = (r) => String(r.name).toLowerCase();
  return new Map(rows.filter((r) => r.kind === 'place' && texts.has(key(r))).map((r) => [r.id, texts.get(key(r))]));
}
const nearIsland = (islands, n) => islands.some((b) => n.x >= 2 * b.x0 - b.x1 && n.x <= 2 * b.x1 - b.x0 && n.z >= 2 * b.z0 - b.z1 && n.z <= 2 * b.z1 - b.z0);
