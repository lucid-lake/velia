// The live chart's model (Phase 2a): the view (centre, metres per pixel, north up), the three sizes,
// the zoom classes and the names' fades, the points of interest with their one action, hit-testing, the Tab walk, the labels' layout.
// Plain JS: no DOM, no canvas, no Math.random, no wall clock; the chart component (v2/ui/chart/liveChart.js) and the node tests read it.
//   chartView({ cx, cz, mpp, w, h })          → { toPx(x, z), toWorld(px, py), … }: world (x east, z south, m) ↔ px, north up
//   zoomAbout(view, px, py, mpp)               → { cx, cz, mpp }: the world point under (px, py) stays under it
//   panBy(view, dx, dy)                        → { cx, cz, mpp }: the map moves with a drag of (dx, dy) px
//   clampView(v, { w, h, size, box, insets })  → v inside the size's zoom range and the extent (ground.js EXTENT.box; the free part past insets)
//   frameBirthplaces(list, { w, h, insets, size, card, near })  → { center: { x, z }, mpp }: the entrance's first view, every birthplace
//                                              (where the chart draws it) within FRAME.nearM of near (the start's) inside what the insets
//                                              leave, with a margin
//   sheetWanted(sheet, v, { w, h, lit })      a lazy sheet's fetch: the view on it at its loadMpp or closer, or the start on it
//   pastExtent(v, w, h, ins)                   the view's free part shows ground past the extent (the far ground's fetch)
//   FAR_NAMES, STATE_LINE, FAR_NAME_MPP        the far ground's names and the state line, at the whole-lake zooms
//   classVisible(cls, mpp, maxClass)           A always, B at mpp ≤ 6, C at mpp ≤ 2.5 (the size's maxClass caps it)
//   poiShown(row, mpp, maxClass)               its class shows at this zoom, or it is lit (the chosen pin) or picked (its chip)
//   fadeTo(a, target, dt)                      a name's alpha one step toward its target (0.2 s for the whole way)
//   buildPois(src, { mode })                   → [{ id, kind, x, z, name, place, line, zoomClass, action }]
//   placeLabels(rows, mpp, kr)                 the whole lake's pin names: one per place, off its pins (liveChart.js names, past OVERVIEW_MPP)
//   LAKE_NAME                                  the lake's own name: its middle, its own style
//   actionFor(kind, mode)                      → 'sail' | 'target' | 'startNear' | 'anchor' | 'race' | null
//   hitTest(rows, toPx, px, py, r, mpp, maxClass, rOf) → the nearest shown row within r px (rOf(row): its own), or null
//   nearestStart(list, p)                      → the birthplace nearest p (Start nearby and sail here)
//   walkOrder(rows, cx, cz, mpp)               → the shown rows, nearest the centre first (the Tab walk)
//   layoutLabels(labels, toPx, measure, o)     → [{ id, x, y, w, h, shown, lead }]: by class, then by distance to the centre, no overlaps, clear of o.left (the panel);
//                                              o.clear(label, box): a spot's own test (a resort's name only on land)
//                                              o.even(label, box, pad): its ink's worst contrast there; a spot under o.evenMin waits for the others
//   ease(t)                                    cubic-bezier(.2, 0, 0, 1), the zoom's and the glide's curve
import { GROUND, EXTENT } from './ground.js';
import { LAKE_BOX } from '../lakeBox.js';
import { edgePoint, farName, farLine } from './edge.js';   // a pin past the paper (a region the chart's sheets do not cover) at its edge
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';
import { regionsOf, regionLabelsOf, regionNamesOf } from '../../sim/regions.js';
import { startPinSpots } from './startPin.js';   // a start's name spots off its teardrop pin

// metres per pixel of each zoom class's threshold: a name of class B shows at mpp ≤ 6, class C at mpp ≤ 2.5
export const ZOOM_CLASS = Object.freeze({ A: Infinity, B: 6, C: 2.5 });
const RANK = { A: 0, B: 1, C: 2 };
export const FADE_S = 0.2;
// the three sizes of the one component: the card's map, the full-window menu map, the in-play chart.
//   minMpp, maxMpp   the zoom range (1.2 m a pixel: a cove, the tea house about 4 px; the widest: the card and the menu out to every
//                    birthplace, the bay to South Lake, kept inside the paper; in play the whole bay)
//   maxClass         the closest names this size shows (the card: A and B, as a phone's)
//   follow           the view follows the boat until a pan (in play)
//   bayWide          the widest zoom is the bay's ground's (in play: the whole bay at most, as before the sheets; it pans the paper)
export const SIZES = Object.freeze({
  card: Object.freeze({ minMpp: 2.5, maxMpp: 160, maxClass: 'B', follow: false }),   // 160: the whole lake (41.5 km tall) in a phone's box
  menu: Object.freeze({ minMpp: 1.2, maxMpp: 160, maxClass: 'C', follow: false }),
  play: Object.freeze({ minMpp: 1.2, maxMpp: 6.5, maxClass: 'C', follow: true, bayWide: true }),
});
// the names' alphas over their outline (ground.js GROUND_INK: navy on cream or cream on navy, picked by the ground under the name): 92 %
// on the water and the land, 100 % when lifted (hover or focus) or lit; the soundings at 82 % on a 60 % outline (quieter than the names);
// v2/tests/live-chart.test.mjs checks every one at 4.5:1 or better against its outline
export const INK = Object.freeze({ water: 0.92, land: 0.92, lifted: 1, sounding: 0.82, soundingHalo: 0.6 });
export const HIT_PX = Object.freeze({ mouse: 16, touch: 24, anchorage: Object.freeze({ mouse: 9, touch: 16 }) });   // anchorage: about its glyph, fixed on screen (a click near but off it is the water's)
export const ACTION_WORDS = Object.freeze({ sail: 'Start here', target: 'Set as target', anchor: 'Anchor here', race: 'Start a race here', raceHere: 'Race here', beTessie: 'Be Tessie', startNear: 'Start nearby and sail here',
  // beTessie: her water's card in play; swim: Tessie's lens; launchNear: the glider's at the entrance, launchHere in flight; backToBoat: both (chartLenses.js)
  swim: 'Dive in here', launchNear: 'Launch near here', launchHere: 'Launch here', backToBoat: 'Back to the boat' });

import { clampT as clamp } from '../../../src/sim/core/math.js';

export function chartView({ cx = 0, cz = 0, mpp = 4, w = 800, h = 600 } = {}) {
  const k = 1 / mpp, ox = w / 2, oy = h / 2;
  return {
    cx, cz, mpp, w, h,
    toPx(x, z, out = [0, 0]) { out[0] = ox + (x - cx) * k; out[1] = oy + (z - cz) * k; return out; },
    toWorld(px, py, out = [0, 0]) { out[0] = cx + (px - ox) * mpp; out[1] = cz + (py - oy) * mpp; return out; },
    dirPx(bearing) { return [Math.sin(bearing), -Math.cos(bearing)]; },   // a bearing (rad, clockwise from north) as a px direction
  };
}
export function zoomAbout(v, px, py, mpp) {
  const [wx, wz] = chartView(v).toWorld(px, py);
  return { cx: wx - (px - v.w / 2) * mpp, cz: wz - (py - v.h / 2) * mpp, mpp };
}
export const panBy = (v, dx, dy) => ({ cx: v.cx - dx * v.mpp, cz: v.cz - dy * v.mpp, mpp: v.mpp });

// the widest mpp at which a w × h view still lies inside the box
const fitAll = (w, h, box = EXTENT.box) => Math.max((box.x1 - box.x0) / Math.max(1, w), (box.z1 - box.z0) / Math.max(1, h));   // the widest at which the whole box is in view
const fitMpp = (w, h, box = EXTENT.box) => Math.min((box.x1 - box.x0) / Math.max(1, w), (box.z1 - box.z0) / Math.max(1, h));
// insets (the menu's panel on the left: insets.left px): the free part of the map, the only part held inside the box (the panel's
// side may show the navy paper under the panel, never past the extent where the eye is)
const freeW = (w, insets) => Math.max(1, w - (insets?.left ?? 0) - (insets?.right ?? 0));
// cover: the box of ground the chart draws (coverBox, with the resorts'); the widest zoom is never wider than the one at which that box fills the
// free part, so no paper shows on any side: min(the whole lake's fit, the cover's fill). Where the cover is wider than the lake's fit (a
// desktop's far ground) the two agree and the range is as it was.
export function zoomRange(w, h, size = 'play', box = EXTENT.box, insets = null, cover = null) {
  // the widest zoom shows the whole extent (lake, shore, Heavenly) in the free part; the far ground drawn past it fills the longer side;
  // in play (bayWide) the bay's ground fills the view as before
  const S = SIZES[size] ?? SIZES.play, whole = insets ? fitAll(freeW(w, insets), h, box) : fitMpp(w, h, box);
  const fill = cover ? fitMpp(freeW(w, insets), h, cover) : Infinity;
  const hi = Math.min(S.maxMpp, fill, S.bayWide ? Math.min(fitMpp(w, h, box), fitMpp(w, h, GROUND.box)) : whole);
  return { min: Math.min(S.minMpp, hi), max: hi };
}
// pan: a wider box the view may pan over at closer zooms (the resorts past the extent on a device with the far ground: liveChart.js);
// the zoom range stays the extent's.
// The view always holds inside the pan box: the extent, widened to the ground the chart really draws (coverBox: the far ground; the resorts'
// box too), so a pan stops at the drawn ground's edge on every side and no paper shows. A view wider than the box on an axis sits centred.
// coverBox: the drawn coverage from a far-ground bake's box: its west and east edges less the fade, its north and south the extent's
// (the far ground fades into the paper over the strip past them).
export const coverBox = (bake, fadeM, E = EXTENT.box) => (bake ? { x0: Math.min(E.x0, bake.x0 + fadeM), z0: E.z0, x1: Math.max(E.x1, bake.x1 - fadeM), z1: E.z1 } : { ...E });
// the pan box: the cover, widened east and west to take in each resort's box (m past it) where it lies outside
export const panBoxFor = (cover, resorts = [], m = 600) => resorts.reduce((b, B) => ({ ...b, x0: Math.min(b.x0, B.x0 - m), x1: Math.max(b.x1, B.x1 + m) }), { ...cover });
export function clampView(v, { w, h, size = 'play', box = EXTENT.box, insets = null, pan = null } = {}) {
  const P = pan ?? box, r = zoomRange(w, h, size, box, insets, pan), mpp = clamp(v.mpp, r.min, r.max);
  const fw = freeW(w, insets), off = (((insets?.left ?? 0) - (insets?.right ?? 0)) / 2) * mpp;   // the free part's centre, world m east of cx
  const hw = (fw / 2) * mpp, hh = (h / 2) * mpp;
  // c: the centre now; half: the view's half size; [p0, p1]: the pan box; mid: where a view too wide for the box sits
  const axis = (c, half, p0, p1, mid) => {
    const lo = p0 + half, hi = p1 - half;
    return lo <= hi ? clamp(c, lo, hi) : mid;
  };
  const fx = axis(v.cx + off, hw, Math.min(box.x0, P.x0), Math.max(box.x1, P.x1), (box.x0 + box.x1) / 2);
  const cz = axis(v.cz, hh, Math.min(box.z0, P.z0), Math.max(box.z1, P.z1), (box.z0 + box.z1) / 2);
  return { cx: fx - off, cz, mpp };
}
// the centre that puts the world point (x, z) at the middle of what the insets leave (a panel on the left: insets.left px)
export function centreFor(x, z, mpp, insets = {}) {
  const l = insets.left ?? 0, r = insets.right ?? 0, t = insets.top ?? 0, b = insets.bottom ?? 0;
  return { cx: x - ((l - r) / 2) * mpp, cz: z - ((t - b) / 2) * mpp };
}

// the boat as the chart draws her: where she is on the paper (the whole lake); past it (a pose past the shores) at the paper's
// edge on the line toward her, 400 m in so the glyph shows whole, with far, km and dir for the note beside her and trueX, trueZ.
// The follow view, the glyph, the press on her and the map's boat layer all read this, so she is never off the canvas
export function boatMark(b, box = EXTENT.box) {
  if (!b || !Number.isFinite(b.x) || !Number.isFinite(b.z)) return b ?? null;
  const e = edgePoint(b.x, b.z, box, 400);
  return e.far ? { ...b, x: e.x, z: e.z, far: true, km: Math.max(1, e.km), dir: e.dir, trueX: b.x, trueZ: b.z } : { ...b, far: false };
}

// The entrance's first view (owner, 2026-11-24: the default chart view includes every birthplace): the birthplaces of every region row
// (list: [{ x, z, locked? }], the service's), each where the chart draws it (a pin past the paper at its edge), framed in what the insets
// leave less a margin a side, 12 % more round them, at the size's zoom range; centred in that free part. The margins (px):
//   panel   the desktop's and the tablet's map beside the panel: 95 each side for the names, 75 top and bottom (the layer bar, the fact)
//   card    a phone's box: 24 on the left, 76 on the right (its layers, + and − column, 44 px buttons), 28 top and bottom
// With the whole lake (2026-12-02) the frame holds the starts near the chosen one
// (near: { x, z }, within nearM, FRAME.nearM 13 km unless a lens sets its own): Off Fannette's
// view is the south half's (the bay's two, Off Ski Run and Lakeside Marina; Zephyr Cove, 13.9 km, past it); a north or east start frames
// the starts near it (Off Tahoe City and Sand Harbor, 17 km apart, each alone); a zoom out shows the rest. No near: every start
export const FRAME = Object.freeze({ panel: Object.freeze({ l: 95, r: 95, t: 75, b: 75 }), card: Object.freeze({ l: 24, r: 76, t: 28, b: 28 }), k: 1.12, nearM: 13000 });
export function frameBirthplaces(list, {
  w, h, insets = {}, size = 'menu', card = false, box = EXTENT.box, near = null, nearM = FRAME.nearM, cover = null, range = null,
} = {}) {
  const ok = (list ?? []).filter((r) => !r.locked && Number.isFinite(r.x) && Number.isFinite(r.z));
  const close = near && Number.isFinite(near.x) && Number.isFinite(near.z) ? ok.filter((r) => Math.hypot(r.x - near.x, r.z - near.z) <= nearM) : ok;
  const pts = (close.length ? close : ok).map((r) => edgePoint(r.x, r.z, box));
  if (!pts.length || !w) return null;
  const m = card ? FRAME.card : FRAME.panel;
  const ins = { left: (insets.left ?? 0) + m.l, right: (insets.right ?? 0) + m.r, top: (insets.top ?? 0) + m.t, bottom: (insets.bottom ?? 0) + m.b };
  const freeW = Math.max(120, w - ins.left - ins.right), freeH = Math.max(120, h - ins.top - ins.bottom);
  const xs = pts.map((p) => p.x), zs = pts.map((p) => p.z);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
  const { min, max } = range ?? zoomRange(w, h, size, box, insets, cover);
  const want = Math.max((x1 - x0) / freeW, (z1 - z0) / freeH, 0.001) * FRAME.k;
  // the starts near the chosen one do not fit at the widest zoom (the drawn ground fills the box): the widest, centred on the chosen start
  // (the view then holds inside the drawn ground)
  const wide = !!near && Number.isFinite(near.x) && Number.isFinite(near.z) && want > max, mpp = clamp(want, min, max);
  const at = wide ? edgePoint(near.x, near.z, box) : null;
  const c = centreFor(at ? at.x : (x0 + x1) / 2, at ? at.z : (z0 + z1) / 2, mpp, ins);
  return { center: { x: c.cx, z: c.cz }, mpp };
}

// The opening view on a desktop or a tablet (owner, 2026-12-05: a new user sees everything): the whole lake, its own box (lakeBox.js, the
// water's bounding box) centred left-right and top-bottom in the free part: what the panel on the left and the control column on the right
// (CONTROLS_PX) leave. It is the whole-lake zoom (the range's widest), or a little closer where the lake's centre would otherwise push the
// view past the drawn ground (the extent's z is not the lake's: 850 m off), so the chart's own clamp never moves it. null on a map whose
// whole-lake fit does not fit the drawn coverage (a phone's card): that one keeps its frame (frameBirthplaces, near the chosen start).
export const CONTROLS_PX = 64;
export function wholeLakeView({ w, h, insets = {}, size = 'menu', box = EXTENT.box, cover = null, lake = LAKE_BOX, range = null } = {}) {
  if (!(w > 0) || !(h > 0)) return null;
  const l = insets.left ?? 0, r = (insets.right ?? 0) + CONTROLS_PX, fw = Math.max(1, w - l);
  const whole = fitAll(fw, h, box), { min, max } = range ?? zoomRange(w, h, size, box, { left: l }, cover);
  if (max < whole - 1e-9) return null;   // the drawn ground does not allow the whole lake's zoom (a phone's card)
  const P = cover ? { x0: Math.min(box.x0, cover.x0), x1: Math.max(box.x1, cover.x1), z0: Math.min(box.z0, cover.z0), z1: Math.max(box.z1, cover.z1) } : box;
  const x = (lake.x0 + lake.x1) / 2, z = (lake.z0 + lake.z1) / 2;
  // the view (the free part plus the shift of the controls' share) lies inside the drawn ground on each side
  // (east and west only where the drawn cover is known; the range's widest already holds the cover's fill)
  const ew = cover ? Math.min((x - P.x0) / (fw / 2 + r / 2), (P.x1 - x) / (fw / 2 + r / 2)) : Infinity;
  const reach = Math.min(ew, (z - P.z0) / (h / 2), (P.z1 - z) / (h / 2));
  const mpp = clamp(Math.min(max, reach), min, max), c = centreFor(x, z, mpp, { left: l, right: r });
  return { center: { x: c.cx, z: c.cz }, mpp };
}

// a lazy sheet (ground.js SHEETS.south) is fetched when the view (w × h px) overlaps its box at its loadMpp or closer, or when the lit
// birthplace (the start: lit { x, z }) is on it; never for a view of the whole lake or a start elsewhere
export function sheetWanted(sheet, v, { w = 0, h = 0, lit = null } = {}) {
  if (!sheet?.lazy) return true;
  const B = sheet.box, inB = (x, z) => x >= B.x0 && x <= B.x1 && z >= B.z0 && z <= B.z1;
  if (lit && Number.isFinite(lit.x) && inB(lit.x, lit.z)) return true;
  if (!v || !(v.mpp <= (sheet.loadMpp ?? Infinity))) return false;
  const hw = (w / 2) * v.mpp, hh = (h / 2) * v.mpp;
  return v.cx + hw > B.x0 && v.cx - hw < B.x1 && v.cz + hh > B.z0 && v.cz - hh < B.z1;
}

// the far ground (ground.js WIDE) is fetched when the view's free part (w × h px less the insets: the panel) shows ground past the
// extent's rectangle on any side (the ground under the panel does not count: the first view reaches past the extent there)
export function pastExtent(v, w, h, ins = null, E = EXTENT.box) {
  if (!v || !(w > 0) || !(h > 0)) return false;
  const l = ins?.left ?? 0, r = ins?.right ?? 0, t = ins?.top ?? 0, b = ins?.bottom ?? 0, m = v.mpp;
  const x0 = v.cx + (l - w / 2) * m, x1 = v.cx + (w / 2 - r) * m, z0 = v.cz + (t - h / 2) * m, z1 = v.cz + (h / 2 - b) * m;
  return x0 < E.x0 - m || x1 > E.x1 + m || z0 < E.z0 - m || z1 > E.z1 + m;
}

export const classVisible = (cls, mpp, maxClass = 'C') => RANK[cls] <= RANK[maxClass] && mpp <= ZOOM_CLASS[cls];
export function fadeTo(a, target, dt, T = FADE_S) {
  const s = dt / T;
  return a < target ? Math.min(target, a + s) : Math.max(target, a - s);
}

// ---- the names set into the land and the water: world m, the class, water (italic) or land (upright); angle: the
// text's turn in degrees (the bay's name along its axis) ----
// The lake's own name: at the lake's visual middle (its water spans x -5400 to 15000, z -32600 to 2800), else at the spot on its water
// nearest the free chart's middle (nearest: a closer view of the south shows it in the south basin or off the bay's mouth), wholly on
// the water (pistes.js onLand's clear). lake: its own
// style, light white capitals widely spaced (liveChart.js nameSprite), so it never reads as a point's label
export const LAKE_NAME = Object.freeze({ id: 'n-tahoe', x: 4800, z: -15400, lake: true, nearest: true,
  alt: Object.freeze([[4800, -18500], [4800, -21500], [5000, -24500], [5500, -27500], [4800, -12500], [4800, -9500], [5500, -6500], [7000, -3500], [9000, -3000],
    [3600, -5000], [3050, -2250], [2900, -1700]].map((p) => Object.freeze(p))) });
// the regions' own names first: each region row's label in the lake profile's region table (v2/sim/regions.js; refactor round 3 C5)
export const NAMES = Object.freeze([
  ...regionLabelsOf(CURRENT_WATERS).map((n) => (n.id === LAKE_NAME.id ? Object.freeze({ ...n, ...LAKE_NAME }) : n)),
  ...regionNamesOf(CURRENT_WATERS),   // the regions' towns and marinas (South Lake's: Ski Run, Tahoe Keys, Camp Richardson)
  { id: 'n-fannette', text: 'Fannette Island', x: 0, z: 110, cls: 'A', kind: 'land', place: 'sight', pri: -1, alt: [[0, -85], [-250, -110], [-40, 135], [40, -105], [-260, 120], [0, -175]] },   // the last, well north: the whole bay (6.5 m/px) with the boat at the Off Fannette start, where her box and the two pins cover the nearer spots
  { id: 'n-vikingsholm', text: 'Vikingsholm', x: -640, z: 330, cls: 'B', kind: 'land', place: 'sight' },
  { id: 'n-falls', text: 'Eagle Falls', x: -960, z: 250, cls: 'B', kind: 'land', place: 'sight' },
  { id: 'n-emerald-pt', text: 'Emerald Point', x: 1180, z: -1520, cls: 'B', kind: 'land', place: 'point' },
  { id: 'n-eagle-pt', text: 'Eagle Point', x: 1950, z: -980, cls: 'B', kind: 'land', place: 'point' },
  { id: 'n-narrows', text: 'The narrows', x: 1010, z: -900, cls: 'B', kind: 'water' },
  // the inland lakes the sailor layer draws as water (sailor.bin: NLCD still water above the lake): water names on their own surface
  { id: 'n-fallen-leaf', text: 'Fallen Leaf Lake', x: 3560, z: 5100, cls: 'B', kind: 'water', place: 'pond', alt: [[3300, 5800], [3700, 4400], [3100, 6300]] },
  { id: 'n-cascade-lake', text: 'Cascade Lake', x: 740, z: 1530, cls: 'B', kind: 'water', place: 'pond' },
  { id: 'n-beach', text: 'the beach', x: -600, z: 160, cls: 'C', kind: 'land', place: 'sight' },
]);

// The far ground's names and the state line (the wide map, phase 3): set into the country past the lake's sheet, quieter than the
// lake's own names, only at the whole-lake zooms (mpp ≥ FAR_NAME_MPP) and only where the far ground is drawn (a desktop's or a
// tablet's; ground.js FAR). Towns at their places (Wikipedia's coordinates, read 2026-12-02, in the world frame); the areas (Carson
// Valley, the Sierra Nevada, the two states, Desolation's west half) set by hand on their ground. Last in the layout (pri 3): the lake's
// names and the pins win a clash. Truckee and Donner Lake lie north of the far ground's 44 km strip and are not named.
export const FAR_NAME_MPP = 14;
export const FAR_NAMES = Object.freeze([
  { id: 'f-carson-city', text: 'Carson City', x: 28825, z: -23398 },
  { id: 'f-minden', text: 'Minden', x: 28717, z: -269 },
  { id: 'f-genoa', text: 'Genoa', x: 21936, z: -5613 },
  { id: 'f-dayton', text: 'Dayton', x: 46484, z: -33167 },
  { id: 'f-foresthill', text: 'Foresthill', x: -63313, z: -5929 },
  { id: 'f-washoe', text: 'Washoe Lake', x: 25858, z: -33400, kind: 'land' },   // a small pale far lake: its name navy beside it (the layout's ring of spots), like a town's (the one exception to water names on water)
  { id: 'f-granite-chief', text: 'Granite Chief', x: -16888, z: -21698 },
  { id: 'f-pine-nut', text: 'Pine Nut Mountains', x: 47667, z: -12141 },
  { id: 'f-desolation', text: 'Desolation Wilderness', x: -12500, z: 3000 },
  { id: 'f-carson-valley', text: 'Carson Valley', x: 33500, z: -9500 },
  { id: 'f-sierra', text: 'Sierra Nevada', x: -42000, z: -19000 },
  { id: 'f-california', text: 'California', x: -32000, z: 4500 },
  { id: 'f-nevada', text: 'Nevada', x: 58000, z: -22000 },
].map((n) => Object.freeze({ kind: 'land', ...n, cls: 'A', pri: 3, far: true, place: 'country' })));
// the California-Nevada line in the world frame: the 120th meridian north of 39° N, then the oblique line toward the Colorado River at
// 35° N, 114° 38' W (a geodesic, sampled every 5 km), both past the far ground's edges
export const STATE_LINE = Object.freeze([[8654, -49502], [8666, -38399], [8678, -27297], [8691, -16195], [8703, -5094], [12465, -1801], [16228, 1492],
  [19990, 4785], [23753, 8078], [27515, 11372]].map((p) => Object.freeze(p)));

// a start's place: its region's name (Off Fannette and The narrows: Emerald Bay; Off Ski Run and Lakeside Marina: South Lake Tahoe), the
// name the whole-lake view gives its pin (liveChart.js names)
const PLACES = new Map(regionsOf(CURRENT_WATERS).map((r) => [r.id, r.name]));
// the chart's own words for itself, built from the regions that have starts on it (Emerald Bay and South Lake Tahoe, ...; the lake's open water has none)
export const chartRegions = (waters = CURRENT_WATERS) => regionsOf(waters).filter((r) => r.birthplaces?.length).map((r) => r.name);
export function chartAriaLabel(names = chartRegions()) {
  const of = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names[0] ?? 'the lake';
  return `Chart of ${of}: drag, W A S D or the arrow keys to pan, wheel or plus and minus to zoom, Tab walks the places, Enter opens one`;
}
export const placeOf = (b) => (b?.region && PLACES.get(b.region)) || b?.name || '';
// one name a place (owner, 2026-11-18): a static name whose place is also a birthplace (Vikingsholm) gives way to the pin's own label
// The whole lake's pin names (the overview, past OVERVIEW_MPP m a pixel): each start named by its place (row.place: Tahoe City, Sand Harbor,
// Zephyr Cove; one name for a place's starts: Emerald Bay, South Lake Tahoe), set off past the place's pins' own marks (kr(row): a mark's
// radius px, the harbour's ring the widest), before every other name (pri -2.5, the lit start's place -3, in amber); a three-word place
// may fall back to its first two words (South Lake) where the whole name fits no spot. pois: the pins it names (a hover on one lifts it)
export function placeLabels(rows, mpp, kr = () => 8, kindOf = () => 'land', pin = null) {
  const groups = new Map();
  for (const r of rows) if (r.kind === 'birthplace') { const k = r.place || r.name; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(r); }
  const out = [];
  for (const [text, rs] of groups) {
    const x = rs.reduce((a, r) => a + r.x, 0) / rs.length, z = rs.reduce((a, r) => a + r.z, 0) / rs.length, lit = rs.some((r) => r.lit);
    const o = 8 + Math.max(...rs.map((r) => Math.abs(r.x - x) / mpp + kr(r))), oy = 17 + Math.max(...rs.map((r) => Math.abs(r.z - z) / mpp + kr(r)));
    const words = text.split(' ');
    let spots = pinSpots(o, oy), nearDy = 0, dx = o, near = START_NEAR;
    if (pin) {   // the teardrop pins (startPin.js): the name beside the head of the group's pins, none under a tip; spread: how far the pins lie from the middle
      const spread = Math.max(...rs.map((r) => Math.abs(r.x - x) / mpp)), north = Math.max(0, ...rs.map((r) => (z - r.z) / mpp));
      spots = startPinSpots(pin.s, pin.fs).map(([sx, sy, al]) => [al === 'left' ? sx + spread : al === 'right' ? sx - spread : sx, al === 'center' ? sy - north : sy, al]);
      nearDy = -(pin.s.H - pin.s.R); dx = spots[0][0]; near += spread;   // the name stands off the group's outer pin, so its reach grows by the spread
    }
    out.push({ id: `n-place-${text.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`, text, ...(words.length > 2 ? { short: words.slice(0, 2).join(' ') } : {}), x, z, cls: 'A', pri: lit ? -3 : -2.5, kind: kindOf(x, z), near, lit, pois: rs.map((r) => r.id),
      must: true, dx, dy: pin ? spots[0][1] : 0, align: 'left', ...(nearDy ? { nearDy } : {}), altPx: spots });
  }
  return out;
}
// The lake's deepest point (the bed's deepest sounding, sailor.bin: 497 m on the game's grid; the lake's published maximum is 501 m, USGS
// 1,645 ft, the number the lake fact gives): one quiet water note with the Depth layer on, from the Wide zoom in (24 m/px)
export const DEEPEST = Object.freeze({ id: 'n-deepest', text: '501 m \u00b7 deepest point', x: 7616, z: -24512, cls: 'A', kind: 'water', pri: 1, plain: true, mpp: 24, alt: [[7616, -23750], [7616, -25250], [9100, -24512], [6100, -24512]] });   // the lake's own name stands on the same spot at the Wide zoom: the note slides below it, then above
// a hunt's corners show while that hunt is on: the Regatta hub (the cups' page), or a hunt under way (one corner found, not all); else none
export function activeCorners(cs, mode) {
  const f = new Map();
  for (const c of cs) { const e = f.get(c.hunt) ?? [0, 0]; e[0] += c.found ? 1 : 0; e[1]++; f.set(c.hunt, e); }
  return cs.filter((c) => { const [a, n] = f.get(c.hunt); return mode === 'hub' || (a > 0 && a < n); });
}
// px: a start's name is set within this of its pin's edge (chartModel.js layoutLabels' tiers); the second tier allows twice it
export const START_NEAR = 16;
// a start's name's reaches, in START_NEAR: [scale, reach]: near (whole size, then 0.85, then twice as far), far (3 times), wide (5 times:
// a narrow cove's name on its own ground past the ridge; it then carries a leader to its pin, out.lead, drawn by liveChart.js)
export const START_TIERS = Object.freeze({ near: [[1, 1], [0.85, 1], [1, 2], [0.85, 2]], far: [[1, 3], [0.85, 3]], wide: [[1, 5]] });
export const namesFor = (birthplaces = []) => { const bp = new Set(birthplaces.map((b) => String(b.name).toLowerCase())); return NAMES.filter((n) => !bp.has(n.text.toLowerCase())); };

// ---- the points of interest: one list from what the page has ----
// kind → its zoom class and its line when the source gives none
const KINDS = Object.freeze({
  birthplace: { cls: 'A' }, anchorage: { cls: 'B' },   // anchorage: from the middle zoom up, fading in (owner 2026-12-01, replacing every zoom: the wide view keeps only the big things); the Anchorages chip shows them all at any zoom
  place: { cls: 'B' }, area: { cls: 'B' }, channel: { cls: 'B' },
  buoy: { cls: 'C' }, barge: { cls: 'A' }, raceMark: { cls: 'A' }, racePin: { cls: 'A' }, corner: { cls: 'B' },
  second: { cls: 'A' },   // Tessie's lens: the boat as her quiet second mark
  service: { cls: 'A' },   // the Services layer's sites (services.js): at every zoom while the layer is on, thinned where they would touch (placeServices)
});
// the one action each kind offers, by where the chart is open: 'entrance' (the first card: no lake yet), 'play' (Sail, Cruise), 'hub'
// (Regatta's hub). At the entrance (no boat yet) an anchorage or a place offers one action, Start nearby and sail here (the nearest start,
// then Sail here to it); anchoring, targets and racing wait for play and the hub
export function actionFor(kind, mode = 'play') {
  switch (kind) {
    case 'birthplace': return mode === 'hub' ? null : 'sail';
    case 'anchorage': return mode === 'play' ? 'anchor' : mode === 'entrance' ? 'startNear' : null;
    case 'place': case 'area': case 'channel': case 'barge': case 'service': return mode === 'hub' ? null : mode === 'entrance' ? 'startNear' : 'target';
    case 'raceMark': return mode === 'hub' ? 'race' : null;
    case 'racePin': return mode === 'entrance' ? null : 'raceHere';   // a place race's pin: Race here, in play and in the hub; the entrance has no lake yet
    default: return null;   // a buoy: a card only
  }
}
// src: { birthplaces: [{ id, name, x, z, why, region?, berth? }] (region: its place's name, row.place; berth: the harbour's slip, its pin drawn as the harbour symbol: row.harbour), current, anchorages: [{ x, z, name, depth }], places: [{ id, name, x, z, line }],
// beTessie: true where she can be played (desktop and tablet, never in a race): the flagged pin's card (Off Fannette) adds "Be Tessie" in play
// areas: [{ id, name, x, z, r, line }], aids: [{ id, x, z, number, lightText, colour }], channel: { pts, line } | null,
// barges: [{ x, z, line, at: { x, z } }], raceMarks: [{ id, x, z, line }], racePins: [{ id, name, x, z, no, line }],
// corners: [{ id, hunt, name, x, z, found, line }] (the cups' hunts, v2/regatta/hunts.js: ◇ until found, filled after; a card only),
// services: [{ id, name, x, z, kinds, line, at? }] (services.js SERVICE_SITES with their approach, while the Services layer is on) }
export function buildPois(src = {}, { mode = 'play' } = {}) {
  const rows = [];
  const add = (r) => rows.push({ ...r, zoomClass: r.zoomClass ?? KINDS[r.kind].cls, action: actionFor(r.kind, mode) });
  // a birthplace past the chart's paper (a region its sheets do not cover yet; South Lake's is on the paper) stands at the paper's edge
  // toward it, its name with the continuation mark; a tap picks it as any pin (the service moves her to the real place)
  for (const b of src.birthplaces ?? []) { const e = edgePoint(b.x, b.z, EXTENT.box); add({ id: `bp-${b.id}`, ref: b.id, kind: 'birthplace', x: e.x, z: e.z, name: e.far ? farName(b.name) : b.name, place: placeOf(b), line: e.far ? farLine(b.why, e) : b.why ?? '', ...(b.mark ? { mark: b.mark } : {}), ...(b.berth ? { harbour: true } : {}), ...(b.mark && src.beTessie && mode === 'play' ? { actions: [actionFor('birthplace', mode), 'beTessie'] } : {}), lit: b.id === src.current, ...(e.far ? { far: true, at: [b.x, b.z] } : {}) }); }
  for (const a of src.anchorages ?? []) add({ id: `an-${Math.round(a.x)}-${Math.round(a.z)}`, kind: 'anchorage', x: a.x, z: a.z, name: a.name,
    line: a.depth != null ? `${Math.round(a.depth)} m deep. A good spot to anchor.` : 'A good spot to anchor.', lit: !!a.lit });   // lit: the boat is inside it (the anchorage cue)
  for (const p of src.places ?? []) add({ id: `pl-${p.id}`, ref: p.id, kind: 'place', x: p.x, z: p.z, name: p.name, line: p.line ?? '', zoomClass: p.zoomClass });
  for (const a of src.areas ?? []) add({ id: `ar-${a.id}`, ref: a.id, kind: 'area', x: a.x, z: a.z, r: a.r ?? 0, name: a.name, line: a.line ?? '', ...(a.actions && mode === 'play' ? { actions: [actionFor('area', mode), ...a.actions] } : {}) });   // actions: more on its card (Be Tessie, in play)
  for (const m of src.aids ?? []) add({ id: `bu-${m.id}`, ref: m.id, kind: 'buoy', x: m.x, z: m.z, colour: m.colour ?? null, name: m.number ? `Buoy "${m.number}"` : 'Buoy',
    line: m.lightText ? `"${m.number}" ${m.lightText}` : m.colour === 'white' ? 'No wake: 5 mph inside.' : 'Unlit.' });
  if (src.channel?.pts?.length) {
    const p = src.channel.pts, mid = p[Math.floor(p.length / 2)];
    add({ id: 'ch-mouth', kind: 'channel', x: mid[0], z: mid[1], name: 'The channel', line: src.channel.line ?? '36 m wide, 4 m deep. Keep right.', at: { x: p[p.length - 1][0], z: p[p.length - 1][1] } });
  }
  for (const [i, b] of (src.barges ?? []).entries()) add({ id: `bg-${i}`, kind: 'barge', x: b.x, z: b.z, name: 'The show barges', line: b.line ?? '', at: b.at ?? null });
  for (const m of src.racePins ?? []) add({ id: `rp-${m.id}`, ref: m.id, kind: 'racePin', x: m.x, z: m.z, name: m.name, no: m.no ?? null, line: m.line ?? '' });
  for (const m of src.raceMarks ?? []) add({ id: `rm-${m.id}`, ref: m.id, kind: 'raceMark', x: m.x, z: m.z, name: m.name ?? 'Mark', line: m.line ?? '' });
  for (const m of src.services ?? []) add({ id: `sv-${m.id}`, ref: m.id, kind: 'service', x: m.x, z: m.z, name: m.name, line: m.line, kinds: m.kinds, ...(m.at ? { at: m.at } : {}) });
  for (const c of src.corners ?? []) add({ id: `cn-${c.id}`, ref: c.id, kind: 'corner', x: c.x, z: c.z, name: c.name, line: c.line ?? '', found: !!c.found, hunt: c.hunt ?? null });
  return rows;
}
// the place races' pins from places.js listCups(): one per available race, at its start line's middle, numbered in its cup; the card's
// line is its length, minutes and best ("0.72 km · about 5 min · best 2:58 · gold"), its name the race's own
const mmss = (t) => `${Math.floor(t / 60)}:${(t - Math.floor(t / 60) * 60).toFixed(1).padStart(4, '0')}`;
export function racePins(cups = []) {
  const out = [];
  for (const c of cups) c.races.filter((r) => r.available && r.at).forEach((r, i) => out.push({ id: r.id, name: r.name, x: r.at[0], z: r.at[1], no: i + 1, cup: c.name,
    line: `${r.km.toFixed(2)} km · about ${r.mins} min${r.best ? ` · best ${mmss(r.best.timeS)}${r.best.medal ? ` · ${r.best.medal}` : ''}` : ''}` }));
  return out;
}
// where an action aims: an area at its edge nearest the boat, the channel at its mouth, a barge at its viewing spot, else the point
export function aimOf(row, boat = null) {
  if (row.kind === 'area' && row.r > 0 && boat) {
    const dx = boat.x - row.x, dz = boat.z - row.z, d = Math.hypot(dx, dz) || 1;
    return d <= row.r ? { x: boat.x, z: boat.z } : { x: row.x + (dx / d) * row.r, z: row.z + (dz / d) * row.r };
  }
  return row.at ? { x: row.at.x, z: row.at.z } : { x: row.x, z: row.z };
}
export const poiShown = (row, mpp, maxClass = 'C') => row.lit || row.picked || classVisible(row.zoomClass, mpp, row.zoomClass === 'A' ? 'A' : maxClass);

// rOf(row): a row's own radius in px (null: r), e.g. the anchorage's small one
// offOf(row) → dy px: the hit point's offset from the row's point (a start's pin: its body's middle, above the tip)
export function hitTest(rows, toPx, px, py, r = HIT_PX.mouse, mpp = 1, maxClass = 'C', rOf = null, offOf = null) {
  let hit = null, hd = Infinity;
  const q = [0, 0];
  for (const row of rows) {
    if (!poiShown(row, mpp, maxClass)) continue;
    toPx(row.x, row.z, q);
    const d = Math.hypot(q[0] - px, q[1] + (offOf?.(row) ?? 0) - py);
    if (d >= (rOf?.(row) ?? r)) continue;
    if (d < hd || (d === hd && hit && row.zoomClass < hit.zoomClass)) { hd = d; hit = row; }
  }
  return hit;
}
// the start nearest a spot (Start nearby and sail here): the birthplace list's own points ({ id, x, z }), the nearest by distance
export function nearestStart(list, p) {
  let best = null, bd = Infinity;
  for (const b of list ?? []) { if (!Number.isFinite(b?.x) || !Number.isFinite(b?.z)) continue; const d = Math.hypot(b.x - p.x, b.z - p.z); if (d < bd || (d === bd && b.id < best.id)) { bd = d; best = b; } }
  return best;
}
export const walkOrder = (rows, cx, cz, mpp, maxClass = 'C') => rows.filter((r) => poiShown(r, mpp, maxClass))
  .map((r) => [r, Math.hypot(r.x - cx, r.z - cz)]).sort((a, b) => a[1] - b[1] || (a[0].id < b[0].id ? -1 : 1)).map((e) => e[0]);

// px past the view's edges inside which a name can still be laid out (no name is wider): layoutLabels' far skip; namesNear's cull
export const NEAR_PX = 600;
// the names of a list whose spot lies inside the view (w × h px at v.mpp about v.cx, v.cz) plus margin px: the far ground's and the
// resorts' names join the layout only then (a name outside never shows; it would only cost the sort and the far skip each frame)
export function namesNear(list, v, w, h, margin = NEAR_PX) {
  if (!v || !list?.length) return [];
  const hx = (w / 2 + margin) * v.mpp, hz = (h / 2 + margin) * v.mpp;
  return list.filter((n) => Math.abs(n.x - v.cx) <= hx && Math.abs(n.z - v.cz) <= hz);
}

// the names' layout: each shown class's names in class order, then nearest the view's centre first, at their own spot, or at their
// alternative spots in order (alt: [[x, z], …]: an island's name under it, else over it; pri: first within its class); a name that overlaps a placed one, a kept box
// (a pin, the boat) or the edge at every spot waits; nearest: its spots tried nearest the free chart's middle first. measure(name) → { w, h } in px (unturned; a turned name is a row of boxes on its line);
// clear(name, box) → false: that spot is not the name's (a resort's name over the lake's water); short: the name's shorter words, laid
// out at every spot when the whole name fits none (the result's text then); even(name, box, pad) → the worst contrast its ink can have
// over the ground under that spot: a name with other spots takes the first free one at evenMin or more, else the free one that reads
// best (a spot straddling deep water and pale land reads on neither with one ink)
// the spots round a land name's point (px: dx, dy, align) tried after its own, nearest first, so a name on the shore finds the land side
const LAND_RING = Object.freeze([[16, 0, 'left'], [-16, 0, 'right'], [0, -16, 'center'], [0, 16, 'center'], [30, -14, 'left'], [30, 14, 'left'], [-30, -14, 'right'], [-30, 14, 'right'], [50, 0, 'left'], [-50, 0, 'right'], [0, 32, 'center'], [-30, 32, 'right'], [0, 50, 'center'], [-30, 50, 'right']].map((e) => Object.freeze(e)));
// even(l, box, pad, relaxed) → the worst contrast of the name's ink over the ground at a spot (Infinity: no judgement). A start's name
// (l.must with l.near) takes a spot that reads at evenMin or more before any that does not: shrunk to 0.85 first, then moved
// a segment a → b crosses or lies inside the box [x0, y0, x1, y1] (Liang-Barsky)
export function segHitsBox(a, b, o) {
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  for (const [p, d] of [[-dx, a[0] - o[0]], [dx, o[2] - a[0]], [-dy, a[1] - o[1]], [dy, o[3] - a[1]]]) {
    if (p === 0) { if (d < 0) return false; continue; }
    const t = d / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return true;
}
export function layoutLabels(labels, toPx, measure, { w, h, left = 0, mpp, maxClass = 'C', keep = [], cx = 0, cz = 0, pad = 4, clear = null, even = null, evenMin = 3, lines = [] } = {}) {
  const boxes = keep.map((b) => [...b]), boxOf = boxes.map(() => -1), out = [], q = [0, 0], pq = [0, 0];   // boxOf: the out index of the name a box is, -1 a kept box
  const cand = labels.filter((l) => classVisible(l.cls, mpp, maxClass))
    .map((l) => [l, Math.hypot(l.x - cx, l.z - cz)]).sort((a, b) => RANK[a[0].cls] - RANK[b[0].cls] || (a[0].pri ?? 0) - (b[0].pri ?? 0) || a[1] - b[1]).map((e) => e[0]);
  const FAR = NEAR_PX;   // px: a name whose every spot lies this far past the view can never fit on it (no name is this wide); it is not measured
  const hits = (p, o) => p[0] < o[2] && p[2] > o[0] && p[1] < o[3] && p[3] > o[1];
  // lines: px polylines (the passage route) no name may cross, kept while a name has another spot; a start's name that fits nowhere
  // else takes a spot on the line (the last try, linesOn false) so it never goes
  let linesOn = true;
  const onLine = (p) => {
    if (!linesOn) return false;
    for (const ln of lines) for (let i = 1; i < ln.length; i++) if (segHitsBox(ln[i - 1], ln[i], p)) return true;
    return false;
  };
  // one name's spot search: its spots in order, the first free one (judged by its ground when even is given). mode 1 (evict): a must
  // name (a start's) may take a spot whose only blockers are lesser names (the fewest of them); mode 2 (swap): its blockers may be other
  // starts' names too (never a kept box), every such spot listed fewest blockers first
  function place(l, m, mode = 0, maxD = Infinity) {
    const a = ((l.angle ?? 0) * Math.PI) / 180, bw = Math.abs(m.w * Math.cos(a)) + Math.abs(m.h * Math.sin(a)), bh = Math.abs(m.w * Math.sin(a)) + Math.abs(m.h * Math.cos(a));
    // the world spots (alt), then, for a pin's name, the other sides of its mark (altPx: [dx, dy, align]: right, below, left, above)
    const spots = [[l.x, l.z, l.dx ?? 0, l.dy ?? 0, l.align], ...(l.alt ?? []).map(([x, z]) => [x, z, l.dx ?? 0, l.dy ?? 0, l.align]), ...(l.altPx ? l.altPx : clear && l.kind === 'land' && !l.alt ? LAND_RING : []).map(([dx, dy, al]) => [l.x, l.z, dx, dy, al])];   // a land name on the shore: the spots round its point, the land side among them
    if (l.nearest) {   // the spot nearest the free chart's middle first (the lake's name: in the middle of the water in view)
      const mx = (left + w) / 2, my = h / 2, d = (sp) => { toPx(sp[0], sp[1], q); return Math.hypot(q[0] + sp[2] - mx, q[1] + sp[3] - my); };
      spots.sort((a2, b2) => d(a2) - d(b2));
    }
    const judge = even && spots.length > 1 && !a;
    let best = null, first = null;   // judge: the free spot whose ground reads best, taken when no spot reads well
    const list = [];
    for (const [x, z, ddx, ddy, align] of spots) {
      toPx(x, z, q);
      q[0] += ddx; q[1] += ddy;   // a pin's name: set off its mark by (dx, dy) px, its left edge there (align 'left')
      first ??= [q[0], q[1]];
      const lx = align === 'left' ? q[0] : align === 'right' ? q[0] - bw : q[0] - bw / 2;
      const b = [lx - pad, q[1] - bh / 2 - pad, lx + bw + pad, q[1] + bh / 2 + pad];
      if (b[0] < left || b[2] > w || b[1] < 0 || b[3] > h) continue;   // wholly on the free chart, never cut by its edge or under the panel (left px)
      if (maxD < Infinity) { toPx(l.x, l.z, pq); pq[1] += l.nearDy ?? 0; if (Math.hypot(Math.max(b[0] + pad - pq[0], 0, pq[0] - (b[2] - pad)), Math.max(b[1] + pad - pq[1], 0, pq[1] - (b[3] - pad))) > maxD) continue; }   // a start's name within maxD px of its pin
      if (clear && !relaxed.has(l.id) && !clear(l, b)) continue;
      if (wholeOnly && clear?.same && !clear.same(b, pad)) continue;   // a start's name off its own ground: wholly on water or wholly on land, never across the shore
      const np = Math.max(1, Math.ceil(m.w / m.h));
      const parts = a ? Array.from({ length: np }, (_, i) => {
        const t = ((i + 0.5) / np - 0.5) * m.w, px = q[0] + Math.cos(a) * t, py = q[1] + Math.sin(a) * t, r = m.h / 2 + pad;
        return [px - r, py - r, px + r, py + r];
      }) : [b];
      const by = new Set();
      let blocked = lines.length > 0 && parts.some(onLine);
      for (let i = 0; i < boxes.length && !blocked; i++) if (parts.some((p) => hits(p, boxes[i]))) { const o = boxOf[i]; if (!mode || o < 0 || (mode === 1 && out[o].must)) blocked = true; else by.add(o); }
      if (blocked) continue;
      const c = judge ? even(l, b, pad, relaxed.has(l.id)) : Infinity;
      const s = { c, parts, at: [q[0], q[1], align], by };
      if (mode === 2) { list.push(s); continue; }
      if (!mode && c >= evenMin) return { ...s, first };
      if (mode ? !best || by.size < best.by.size || (by.size === best.by.size && c >= evenMin && best.c < evenMin) : !best || c > best.c) best = s;
    }
    if (mode === 2) return { list: list.sort((p1, p2) => p1.by.size - p2.by.size), first };
    return best ? { ...best, first } : { first };
  }
  let wholeOnly = false;
  const relaxed = new Set();   // a start's name that fits no land spot: tried once more on any ground, so it never goes
  const dropped = [], byId = new Map(cand.map((l) => [l.id, l]));
  function drop(o) {
    for (let i = boxes.length - 1; i >= 0; i--) if (boxOf[i] === o) { boxes.splice(i, 1); boxOf.splice(i, 1); }
    Object.assign(out[o], { shown: false, x: NaN, y: NaN });
    if (!out[o].must) dropped.push(o);
  }
  function put(idx, l, text, m, r) {
    delete out[idx].text; delete out[idx].relaxed; delete out[idx].scale; delete out[idx].lead;
    Object.assign(out[idx], { x: r.at[0], y: r.at[1], w: m.w, h: m.h, shown: true, align: r.at[2], ...(m.scale ? { scale: m.scale } : {}),
      ...(r.lead ? { lead: true } : {}), ...(relaxed.has(l.id) ? { relaxed: true } : {}), ...(text !== l.text ? { text } : {}) });
    for (const p of r.parts) { boxes.push(p); boxOf.push(idx); }
  }
  // a name at out[idx]: the whole name at its spots; a must name (a start's) then by moving lesser names off, then by moving another
  // start's name to another of its spots (swap: only when that name still shows in the words it had; else all is put back); short:
  // its shorter words, the same way, only when the whole name fits none of that. only: the one text to try (a moved name's)
  function settle(l, idx, swap, only = null) {
    const texts = only ? [only] : l.short ? [l.text, l.short] : [l.text];
    // the swap: each spot whose blockers are names (fewest first), the blockers moved; a moved start keeps its words (soft: or its
    // shorter ones, the last try, so that both still show); else all is put back
    function swapAt(t, m, soft) {
      for (const s of place(l, m, 2).list.slice(0, 8)) {
        const snap = { boxes: boxes.slice(), boxOf: boxOf.slice(), out: out.map((o) => ({ ...o })), dl: dropped.length };
        const moved = [...s.by].filter((o) => out[o].must).map((o) => [o, out[o].text ?? byId.get(out[o].id).text]);
        for (const o of s.by) drop(o);
        put(idx, l, t, m, s);
        if (moved.every(([o, was]) => settle(byId.get(out[o].id), o, false, soft ? null : was))) return true;
        boxes.length = 0; boxes.push(...snap.boxes); boxOf.length = 0; boxOf.push(...snap.boxOf);
        snap.out.forEach((o, i) => { out[i] = o; }); dropped.length = snap.dl;
      }
      return false;
    }
    if (l.must) { toPx(l.x, l.z, q); if (q[0] < left || q[0] > w || q[1] < 0 || q[1] > h) return false; }   // a start's name only beside its pin in view
    // a start's name off its own ground: first wholly on one ground (water or land), then anywhere; fn tries the tiers
    const offGround = (fn) => {
      relaxed.add(l.id);
      for (const w of [true, false]) { wholeOnly = w; const ok = fn(0) || (w && sized.length > 1 && fn(1)); wholeOnly = false; if (ok) return true; }   // wholly on one ground: its shorter words too
      relaxed.delete(l.id);
      return false;
    };
    const sized = texts.map((t) => [t, measure(t === l.text ? l : { ...l, text: t })]);
    // a start's name stays at its pin (l.near px, the layout's tiers): whole size close in, then 0.85 size close in, then wider; only then
    // the spots further out. mode 0 (free spots) across the tiers first, then mode 1 (moving a lesser name off)
    // strict: only a spot where the ink reads (evenMin); the first pass is strict, the last takes the best reading spot there is
    const nearTiers = (strict = false, reach = 'near', ti = 0) => {
      for (const mode of [0, 1]) for (const [sc, k] of START_TIERS[reach]) {
        const mm = sc === 1 ? sized[ti][1] : { ...measure({ ...l, ...(ti ? { text: sized[ti][0] } : {}), scale: sc }), scale: sc }, r = place(l, mm, mode, l.near * k);
        if (r.at && (!strict || r.c >= evenMin)) { for (const o of r.by) drop(o); put(idx, l, sized[ti][0], mm, { ...r, lead: reach === 'wide' }); return true; }
      }
      return false;
    };
    if (l.must && l.near && !only) {   // on its own ground first; else on any ground, still at the pin (the ink then follows the ground)
      if (even && nearTiers(true)) return true;   // on its own ground where the ink reads
      if (even && clear && !relaxed.has(l.id) && offGround((t) => nearTiers(true, 'near', t))) return true;   // else on any ground where the ink that fits it reads
      if (even && nearTiers(true, 'far')) return true;   // else a little further out where it reads (3 times the reach)
      if (even && clear && !relaxed.has(l.id) && offGround((t) => nearTiers(true, 'far', t))) return true;
      if (even && nearTiers(true, 'wide')) return true;   // a narrow cove: on its own ground past the ridge, where it reads, a leader to its pin
      if (nearTiers()) return true;
      if (clear && !relaxed.has(l.id) && offGround((t) => nearTiers(false, 'near', t))) return true;
    }
    for (const [t, m] of sized) {
      for (const mode of l.must ? [0, 1] : [0]) {
        const r = place(l, m, mode);
        out[idx].first ??= r.first;
        if (r.at) { for (const o of r.by) drop(o); put(idx, l, t, m, r); return true; }
      }
      if (l.must && swap && swapAt(t, m, false)) return true;
    }
    if (l.must && swap) for (const [t, m] of sized) if (swapAt(t, m, true)) return true;
    if (l.must && clear && !relaxed.has(l.id)) { relaxed.add(l.id); return settle(l, idx, swap, only); }
    return false;
  }
  for (const l of cand) {
    const far = [[l.x, l.z], ...(l.alt ?? [])].every(([x, z]) => { toPx(x, z, q); return q[0] < left - FAR || q[0] > w + FAR || q[1] < -FAR || q[1] > h + FAR; });
    if (far) { out.push({ id: l.id, x: NaN, y: NaN, w: 0, h: 0, shown: false }); continue; }   // the whole lake's far names: no sprite, no spot search
    const idx = out.length;
    out.push({ id: l.id, x: NaN, y: NaN, w: 0, h: 0, shown: false, align: l.align, ...(l.must ? { must: true } : {}) });
    if (settle(l, idx, true)) continue;
    if (l.must && lines.length) { linesOn = false; relaxed.delete(l.id); const ok = settle(l, idx, true); linesOn = true; if (ok) continue; }
    const m = measure(l), at = out[idx].first ?? [NaN, NaN];
    Object.assign(out[idx], { x: at[0], y: at[1], w: m.w, h: m.h });
  }
  // a name a start's name moved off: tried once more at its other spots
  for (const o of new Set(dropped)) if (!out[o].shown) settle(byId.get(out[o].id), o, false);
  for (const o of out) { delete o.must; delete o.first; }
  const seen = new Set(out.map((o) => o.id));
  for (const l of labels) if (!seen.has(l.id)) out.push({ id: l.id, x: NaN, y: NaN, w: 0, h: 0, shown: false });
  return out;
}

// a start pin's name spots off its mark (o px to the side, oy px above or below its middle; liveChart.js and placeLabels): right, below,
// above, the right corners, left, the left corners; then slid along the side (10 and 20 px up or down) and further out (12 and 24 px),
// none more than 40 px past the mark's edge, so a start's name always has somewhere near its pin to go
export function pinSpots(o, oy) {
  const out = [[0, oy, 'center'], [0, -oy, 'center'], [o, oy, 'left'], [o, -oy, 'left'], [-o, 0, 'right'], [-o, oy, 'right'], [-o, -oy, 'right']];
  for (const dy of [10, -10, 20, -20]) out.push([o, dy, 'left'], [-o, dy, 'right']);
  const vy = (e) => Math.min(oy + e, Math.max(oy, 40));
  for (const e of [12, 24]) {
    out.push([o + e, 0, 'left'], [-o - e, 0, 'right'], [0, vy(e), 'center'], [0, -vy(e), 'center']);
    out.push([o + e, oy, 'left'], [o + e, -oy, 'left'], [-o - e, oy, 'right'], [-o - e, -oy, 'right']);
  }
  const seen = new Set();
  return out.filter((s) => { const k = s.join(); if (seen.has(k)) return false; seen.add(k); return true; });
}
// a start's shorter name, the last resort when the whole one fits nowhere near its pin: "Off Ski Run" → "Ski Run", "Lakeside Marina"
// → "Lakeside"; a one-word name has none
export function shortName(text) {
  const ws = String(text).split(' ');
  if (ws.length < 2) return null;
  if (/^(off|the)$/i.test(ws[0])) return ws.length > 2 ? ws.slice(1).join(' ') : null;
  return ws[0];
}

// cubic-bezier(.2, 0, 0, 1): x(s) = 3(1−s)²s·0.2 + s³ solved for s by Newton, then y(s) = 3(1−s)s² + s³
export function ease(t) {
  if (t <= 0) return 0; if (t >= 1) return 1;
  let s = t;
  for (let i = 0; i < 8; i++) {
    const x = 0.6 * (1 - s) * (1 - s) * s + s * s * s - t, dx = 0.6 * (1 - s) * (1 - 3 * s) + 3 * s * s;
    if (Math.abs(dx) < 1e-6) break;
    s = clamp(s - x / dx, 0, 1);
  }
  return 3 * (1 - s) * s * s + s * s * s;
}
