// The forest's LOD and its per-frame tile pick (M5b). Plain JS, no DOM: render/forest.js and the node tests.
//
// Three sources of trees, all in world-anchored tiles:
//   lidar   v1's real crowns in the bay box (v2/forest/format.js): 64 m tiles, the trees' and the shrubs' ranges
//   region  the rules' trees round the box (v2/forest/scatter.js, on the GPU): 256 m tiles of 20 × 20 cells of 12.8 m, a
//           fixed slot a cell (an empty slot is flagged invalid), out to v1's TREE_RULES.region (≈ 5–6 km from the bay)
//   (past `far`: the terrain's canopy layer, T3: render/canopy.js splats these same trees into a grid the terrain draws)
// Per frame the CPU picks the tiles in range and in the frustum (≈ 7 k box tests, ≤ 0.15 ms) and writes their
// (first, count, source) records; the GPU culls every instance of those tiles (render/forest.js CULL_WGSL) with the
// rule below, and draws the survivors with one indirect draw.
//
// The rule (the cull's, mirrored by keepAt for the tests): past `thin` m a tree is kept when its hash < (thin / d)² and
// drawn up to wmax × wider (v1's THIN: the cover holds while the count falls); from `fade` to `far` the kept share falls
// to 0 (a dither per tree, so no ring pops); shrubs to `shrubFar` (their last 30 % faded); a card under a pixel tall is
// dropped. The terrain shows the forest floor where trees are drawn and blends to the canopy layer as they thin
// (render/terrain.js forestNear), so the slope's tone holds from the boat to the far shore.
// T3: the cards thin sooner (thin 2,500 → 2,000 m desktop, 1,200 → 1,000 m phone: the canopy takes the
// share they leave, so the far slopes' wallpaper goes) and end sooner (desktop fade / far 6,000 / 8,000 → 3,500 / 5,000 m, phone 3,500 / 4,500 →
// 2,000 / 2,800 m) and widen less (wmax 2 → 1.5: fewer equal blobs); the canopy carries the far forest.
export const FOREST = Object.freeze({
  desktop: Object.freeze({ thin: 2000, fade: 3500, far: 5000, wmax: 1.5, shrubFar: 450, cap: 262144, frame: [128, 256], shrubs: true }),
  phone: Object.freeze({ thin: 1000, fade: 2000, far: 2800, wmax: 1.5, shrubFar: 0, cap: 65536, frame: [64, 128], shrubs: false }),
});
// yard: the trees beside the buildings (render/forest.js setYard), drawn to the ground's reach (yardL) from the air too: a cabin's own
// pines, never a dark box on the canopy surface past the cards
export const SOURCE = Object.freeze({ trees: 0, shrubs: 1, region: 2, fill: 3, yard: 4 });
export const MAX_TILES = 8192;
// the rules' region: v1's TREE_RULES.region (−4500..5900, −6000..5700) on a 256 m grid that the bay box's edges fall on
export const REGION = Object.freeze({ x0: -4608, z0: -6144, tile: 256, tw: 41, th: 47, n: 20, cell: 12.8 });
export const REGION_SLOTS = REGION.tw * REGION.th * REGION.n * REGION.n;
// The rules' region follows the start's detail level (South Lake's look): a page that starts on a region level (v2/terrain/
// region.js) scatters the rules' trees over a box of the same tile count round that shore, so the slot count, the instance
// buffer and the scatter's dispatch are the bay's to the byte; the bay's region is unchanged. A start in the bay (or anywhere
// without a level) keeps REGION. south: Camp Richardson's east edge to Heavenly's summit (x 6,656 to 17,152, z −3,072 to 8,960).
// The south's desktop cells are finer (28 a tile, 9.14 m: 1.96 × the slots, a 24 MB instance buffer): Heavenly's face is the hero
// view at 1.5–4 km, where the lidar's 305 trees a hectare round the bay read as a forest and 12.8 m cells read as dots on a
// green wall; a phone keeps the bay's 20 (its reach ends at 2.8 km, its memory is the tighter budget).
export const REGIONS = Object.freeze({   // by the level's key (v2/terrain/region.js levelKeyOfBirth: the region's id, or 'bay')
  bay: REGION,
  // the west shore's start (Rubicon Point): the bay's box and rules, its near slope's heights kept (no stand age) and its stems
  // nearly straight (forest/variety.js knobs)
  'tahoe-west': Object.freeze({ ...REGION, variety: Object.freeze({ hStand: 0, lean: 0.02 }) }),
  // Move twelve mostly open-water rows to the airport end. Keep the same
  // buffer and the old cells' seeds in the overlapping part of the grid.
  'south-lake': Object.freeze({ x0: 6656, z0: -3072, tile: 256, tw: 41, th: 47, n: 28, cell: 256 / 28, seedRows: 12, valley: true }),
  // the north shore's two starts (the whole lake): the same tile count round each, the bay's 20 cells a tile
  // Tahoe City: the south's finer cells and a town under tall pines (Jeffrey and sugar pines 25-40 m over the roofs and the
  // lawns: from the water the shore reads as one dark canopy with the houses under it, not as cones on a green lawn)
  'tahoe-city': Object.freeze({ x0: -8192, z0: -29696, tile: 256, tw: 41, th: 47, n: 28, cell: 256 / 28,        // x -8,192 to 2,304, z -29,696 to -17,664
    rules: Object.freeze({ keep: Object.freeze([0.6, 0.45]), h: Object.freeze([9, 30, 1.25]), stand: 1.3, dev: Object.freeze([0.85, 0.9]),
      // the town's open ground along N Lake Blvd (the 2022 aerial: shops, lots and parking with a few pines between, from the
      // dam to the Boatworks building and on past the marina): a band each side of the highway's line keeps a quarter of the stand
      // above 6 m over the lake (the bank and the strand below keep their shore pines and aspens, as the aerial's tree line does)
      open: Object.freeze([Object.freeze([-3700, -23700, -3380, -24060, 70, 0.25, 6]), Object.freeze([-3380, -24060, -3080, -24330, 75, 0.25, 6]), Object.freeze([-3080, -24330, -2900, -24520, 55, 0.35, 6])]) }),
    // species: a denser mixed conifer stand (USFS Lake Tahoe Basin: Jeffrey pine with white fir, the firs' dark cones among the pines'
    // open crowns), so the white fir's share × 2.4 and a closer stand (keepK; 0.92 since its outcrops stand only on the steep faces: the
    // trees they no longer cut, thinned evenly, keep the stand's count and its frame cost)
    species: Object.freeze([1.0, 0.35, 2.4, 1.0, 0.6]), keepK: 0.92,
    // the stand's variety (forest/variety.js): aspen groves on the wet shore and the creek mouths (the reference photos' pale
    // gold-green crowns along the town's shore), fewer openings so the ridge reads as a dense dark stand to its top, but with
    // granite knobs on the hills' steep faces (outcrop), crowns of their own colour and height, grey red-brown stems
    variety: Object.freeze({ aspen: 0.5, aspenM: 45, gaps: 0.25, clump: 0.25, clumpM: 30, hStand: 0.15, jeffrey: 0.5, jeffreyR: Object.freeze([1.0, 1.1, 1.3]), yardThin: 0.15, under: 0.49,
      outcrop: Object.freeze([0.95, 260, 60, 0.6]), hJit: 0.4, snagExtra: 0.03, firPatch: 0.7, crownVar: 0.18, bark: Object.freeze([0.58, 0.66, 0.8]) }) }),
  'incline-village': Object.freeze({ x0: 7680, z0: -37632, tile: 256, tw: 41, th: 47, n: 20, cell: 12.8 }),    // x 7,680 to 18,176, z -37,632 to -25,600 (Diamond Peak)
  // Sand Harbor: its hills stand 200 m to 2 km from the start, inside the cards' near range, so the rules' stand there is the
  // look (the canopy's far colour never takes over): a smaller box (5.1 x 6.1 km: the shore and the ridge east of the harbour) at 6.4 m cells, the bay's
  // slot count or fewer (20 x 24 x 40² = 768,000 against 770,800); keepK 1.1: the Carson Range's east-shore stand reads dense from the
  // water (the photos: a dark green wall over pale granite), not the rules' open stand; forestFloor 0.55: the Jeffrey pines on Sand
  // Point's knoll and round the park (the NAIP aerial: a closed canopy there), where the 30 m cover reads open park or the water's edge;
  // species: the east shore's low slopes are Jeffrey pine with cedar (the park's photos: orange bark, open crowns), few firs;
  // slopeThin: an open stand on the steep granite (24-39 deg: 70 % fewer), the slabs showing between the pines; variety: the Carson face
  // open (granite breaks from 17 deg, more and wider openings, coarser clumps), little shore lodgepole on its dry sand, no aspen (no creek)
  // open: Sand Point's west-face pile stands under a sparse stand (the photos: a few tall pines rooted in the cracks, the sky between)
  'sand-harbor': Object.freeze({ x0: 13312, z0: -30208, tile: 256, tw: 20, th: 24, n: 40, cell: 6.4, keepK: 1.25, forestFloor: 0.75, h: Object.freeze([4, 38, 1.5]), open: Object.freeze([Object.freeze([14378, -27076, 46, 0.35]), Object.freeze([14398, -27028, 38, 0.45])]), species: [2.6, 0.5, 0.45, 0.6, 1.2], slopeThin: [0.55, 0.95, 0.4],
    variety: Object.freeze({ rock: 0.7, rockSlope: Object.freeze([0.34, 0.8]), gaps: 0.5, clump: 0.5, clumpM: 22, lodgeShore: 0.1, hStand: 0.3, crownJit: 0.25, snagExtra: 0.04, jeffrey: 0.9, jeffreyR: Object.freeze([1.1, 1.35, 1.6]), yardThin: 0.2, under: 0.94,
      hJit: 0.3, crownVar: 0.12, bark: Object.freeze([0.58, 0.66, 0.8]) }) }),          // x 13,312 to 18,432, z -30,208 to -24,064 (the lake west of it holds no tree)
  // Zephyr Cove on the east shore: the same tile count, Stateline to past Cave Rock; the south's finer cells (28 a tile): the pine
  // wall behind the cove's beach is the start's hero view at 0.6-1 km, where the bay's 12.8 m cells read as a thin stand. h: its
  // own height spread (forest/scatter.js: a + b u^c m): the cove's old Jeffrey and sugar pines stand 30-45 m among younger ones (the
  // public photos from the pier): 4 to 48 m nearly evenly, median about 25 m, against the lidar's 13 m round the bay (a wide spread, so
  // the stand never reads as one cloned height)
  // variety (forest/variety.js): an open, grainy Jeffrey pine stand on dry decomposed granite (the public photos from the pier: big
  // pines in clumps with gaps and bare trunks, granite crowning the hill behind the cove), so more openings and grain, outcrops on the
  // steep faces, few lodgepoles on the dry sand shore, four in five of the firs and cedars Jeffrey pines, wider crowns' spread, no aspen.
  // The granite breaks keep the default slope band: the hills behind the cove are 88 % forest and 0 % bare rock in the land cover
  // (NLCD 2021), and the aerial photo shows a closed stand there, so a break on their gentler faces read from a wing as a pale patch.
  // keepK 0.86: the trees the dropped breaks and clearings left standing, thinned evenly (one in seven), so the stand's count and its
  // frame cost stay as they were
  'zephyr-cove': Object.freeze({ x0: 6656, z0: -12032, tile: 256, tw: 41, th: 47, n: 28, cell: 256 / 28, h: Object.freeze([4, 44, 1.05]), keepK: 0.86,   // x 6,656 to 17,152, z -12,032 to 0
    variety: Object.freeze({ gaps: 0.62, clump: 0.5, clumpM: 26, lodgeShore: 0.15, pine: 0.8, hStand: 0.25, lean: 0.04, crownJit: 0.25, snagExtra: 0.03, jeffrey: 0.9, jeffreyR: Object.freeze([1.1, 1.35, 1.6]), yardThin: 0.3, under: 0.45,
      outcrop: Object.freeze([0.85, 90, 30]), hJit: 0.35, crownVar: 0.14, bark: Object.freeze([0.58, 0.66, 0.8]) }) }),
});
const PHONE_N = 20;
export const forestRegion = (levelKey, variant = 'full') => {
  const R = REGIONS[levelKey] ?? REGION;
  return variant === 'phone' && R.n !== PHONE_N ? Object.freeze({ ...R, n: PHONE_N, cell: R.tile / PHONE_N }) : R;
};
export const regionSlots = (R = REGION) => R.tw * R.th * R.n * R.n;
export const TREE_TOP = 60;    // m: the tallest crown a tile's box allows above its ground (lidar max 59 m)

// Air mode thins by the footprint too: seen from above, a widened card does not close the gap a thinned tree leaves (from the side the
// cards overlap in depth), so a crown px across or more on the screen is never thinned; under it the share falls as its footprint²
export const AIR_THIN = Object.freeze({ px: 6 });
// the cull's per-tree rule at distance d (m) from the eye; u: the tree's hash in [0, 1). → widen (> 0: drawn), or 0. air: air mode's
// footprint, { crownPx } (the crown's width on the screen, px), else null
export function keepAt(d, u, L, shrub = false, air = null) {
  if (shrub) { if (d >= L.shrubFar) return 0; const f = (L.shrubFar - d) / (0.3 * L.shrubFar); return u < f ? 1 : 0; }
  if (d >= L.far) return 0;
  let keep = d > L.thin ? (L.thin / d) ** 2 : 1;
  if (air) keep = Math.max(keep, Math.min(1, (air.crownPx / AIR_THIN.px) ** 2));
  const widen = Math.min(L.wmax, 1 / Math.sqrt(keep));
  if (d > L.fade) keep *= 1 - (d - L.fade) / (L.far - L.fade);
  return u < keep ? widen : 0;
}
// From the air the forest is the terrain's canopy surface where the eye looks down on it (render/terrain.js: the aerial photo, or
// crowns and gaps lit by the land's slope, as the far hills'), and the cards where it sees the trees from the side. Each tree takes
// its own weight from the view's elevation to its foot (airViewK: the sine of the angle under the eye, AIR_VIEW.sin), and its reach
// falls by that weight from the ground's (L) to fade / far m (airReach, by the same share a metre). So the weight of a tree moves
// only as the angle to it does: a shore seen from a low glide keeps the ground's reach, a slope seen from above is the photo, and
// a climb or a descent never moves one edge for the whole land at once (an eye-height weight swept the cards' edge from 240 m to
// 8 km in two seconds of a descent). The cull and the terrain's floor ↔ canopy blend read the same weight.
export const AIR_CARDS = Object.freeze({ fade: 140, far: 240 });
// sin: the sine of the angle under the eye over which a tree is seen from above (0 to 1, smooth); side: a tree whose side still
// stands in the view (its height across the line of sight over its distance, rad: 0.007 to 0.018, about 7 to 18 px at 1080p, so
// the hand-over lands far off, a 20 m pine 1,100 to 2,850 m away)
// stays a tree, so a stand beside and ahead of a low wing keeps its trees, unless it is seen from high above (top: the sine of
// the angle, 0.44 to 0.76: straight down the photo is the stand whatever a crown's size); hRef: the tree the terrain
// assumes at a point (it has no tree's own height: the stands' typical crown)
export const AIR_VIEW = Object.freeze({ sin: Object.freeze([0.07, 0.2]), side: Object.freeze([0.007, 0.018]), top: Object.freeze([0.44, 0.76]), hRef: 18 });
// in air mode a tree the eye's move hands over (its view's angle, its distance, the thinning, the fill's edge) never appears or
// goes at once: each tree's share eases toward its rule's over s seconds (the card's dissolve), and inside margin of its hash
// either side of the rule's share its target stays where it was, so an edge the eye keeps crossing never flickers (render/forest.js
// decide, a state per instance)
export const AIR_FADE = Object.freeze({ s: 2.5, margin: 0.04, stale: 120, settle: 90 });   // stale, settle: frames (render/forest.js decide)
// one frame of it: was { share, target } (null: a tree new to the cull, which takes its target at once), u its hash, kk the rule's
// share, hard the rules its hash does not decide, dt the frame (s; 0: a capture, or air mode's first AIR_FADE.settle frames) → { share, target }
export function airFadeStep(was, u, kk, hard, dt) {
  let target = hard && u < kk - AIR_FADE.margin ? 1 : 0;
  if (was && dt > 0 && hard && Math.abs(u - kk) <= AIR_FADE.margin) target = was.target;
  if (!was || !(dt > 0)) return { share: target, target };   // (a tree new to the cull: its tile just come into the view at its edge)
  const st = dt / AIR_FADE.s;
  return { share: Math.min(1, Math.max(0, was.share + Math.min(st, Math.max(-st, target - was.share)))), target };
}
// the air weight of a tree h m tall whose foot is dy m under the eye at distance d m (0: seen from the side, the ground's reach;
// 1: from above): the view's steepness, less where the tree's side still stands tall in the view
export function airViewK(dy, d, h = AIR_VIEW.hRef) {
  const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const sn = dy / Math.max(d, 1), side = h * Math.sqrt(Math.max(0, 1 - Math.min(1, sn * sn))) / Math.max(d, 1);
  return sm(AIR_VIEW.sin[0], AIR_VIEW.sin[1], sn) * (1 - sm(AIR_VIEW.side[0], AIR_VIEW.side[1], side) * (1 - sm(AIR_VIEW.top[0], AIR_VIEW.top[1], sn)));
}
// the reach drawn at weight k (into out): thin, fade, far and shrubFar; wmax and cap the ground's; air: k (the terrain's canopy
// surface takes the ground under the cards by it). flying: air mode, at any height: no shrubs (shrubFar 0: seen from above a
// shrub's card is a dark disc on open ground, which the aerial photo already shows as brush)
export function airReach(L, k, out = {}, flying = false) {
  const g = (a, b) => a * (b / a) ** k;
  out.fade = g(L.fade, AIR_CARDS.fade); out.far = g(L.far, AIR_CARDS.far); out.thin = Math.min(g(L.thin, AIR_CARDS.fade), out.fade);
  out.shrubFar = flying ? 0 : Math.min(L.shrubFar, out.far); out.flying = flying; out.wmax = L.wmax; out.cap = L.cap; out.air = k;
  return out;
}
// the share of the ground the drawn cards still cover at d (relative to near): the terrain's floor ↔ canopy weight
export function coverNear(d, L) {
  if (d >= L.far) return 0;
  const k = d > L.thin ? (L.thin / d) ** 2 : 1;
  const c = Math.min(1, k * Math.min(L.wmax, 1 / Math.sqrt(k)));   // the cards widen, they do not grow taller
  return d > L.fade ? c * (1 - (d - L.fade) / (L.far - L.fade)) : c;
}

// the tile picker. sources: { trees, shrubs } decoded files (v2/forest/format.js; either may be null) and region (bool:
// the GPU scatter has run). ground(x0, z0, x1, z1, out) → out = [lo, hi] (m) of the terrain over a box, or lo > hi
// when no grid holds it. Returns { out (Uint32Array MAX_TILES × 4), count, pick(eye, planes, boundsVersion) → count, tested }
// offsets: where the shrubs and the region's slots start in the one instance buffer (render/forest.js CAP); region: the rules'
// box (REGION, or the start level's: forestRegion); yardL: the yard trees' reach (the ground's, where L is air mode's: airReach)
export function createTilePicker({ L, yardL = L, ground, boxInFrustum, offsets = { shrubs: 0, region: 0 }, region = REGION }) {
  const out = new Uint32Array(MAX_TILES * 4), gb = new Float64Array(2);
  const src = { trees: null, shrubs: null, region: false, yard: null, fill: null };
  let count = 0, tested = 0, overflow = 0;
  let far2 = 0, shrub2 = 0;   // read from L at each pick (a quality level may change the reach live)
  function push(first, n, s) { if (count >= MAX_TILES) { overflow++; return; } const o = count * 4; out[o] = first; out[o + 1] = n; out[o + 2] = s; out[o + 3] = 0; count++; }
  // air mode: a box every tree of which the eye sees from above past the air reach (airViewK 1 at its farthest corner and highest
  // ground, so at every tree in it) holds no card to draw
  function above(eye, x0, z0, x1, z1, top) {
    if (!L.flying) return false;
    const dy = eye[1] - top; if (!(dy > 0)) return false;
    const dx = Math.max(Math.abs(eye[0] - x0), Math.abs(eye[0] - x1)), dz = Math.max(Math.abs(eye[2] - z0), Math.abs(eye[2] - z1));
    // (with room for a tree still fading out: AIR_FADE.s of flight at 60 m/s past the reach, and 30 m of the eye's fall)
    const dyS = dy - 30; if (!(dyS > 0)) return false;
    return d2box(eye[0], eye[2], x0, z0, x1, z1) > (AIR_CARDS.far + 90) ** 2 && airViewK(dyS, Math.hypot(dx, dz, dyS), TREE_TOP) >= 1;
  }
  function d2box(ex, ez, x0, z0, x1, z1) { const dx = ex < x0 ? x0 - ex : ex > x1 ? ex - x1 : 0, dz = ez < z0 ? z0 - ez : ez > z1 ? ez - z1 : 0; return dx * dx + dz * dz; }
  // Source grids and cell lists are replaced as a unit. Cache height ranges only,
  // including empty cells, until the next terrain bounds merge or a new source.
  function cache() { return { source: null, version: -1, values: new Float64Array(0) }; }
  const lidar = cache(), scatter = cache(), yard = cache(), fill = cache();
  function ranges(c, source, n, version) {
    if (c.source !== source || c.version !== version) {
      if (c.values.length < 2 * n) c.values = new Float64Array(2 * n);
      c.values.fill(NaN);
      c.source = source; c.version = version;
    }
    return c.values;
  }
  function readGround(a, k, x0, z0, x1, z1) {
    const i = 2 * k;
    if (Number.isNaN(a[i])) {
      ground(x0, z0, x1, z1, gb);
      a[i] = gb[0]; a[i + 1] = gb[1];
    } else { gb[0] = a[i]; gb[1] = a[i + 1]; }
  }
  function pickCells(cells, cache, ex, ez, planes, version) {
    if (!cells) { cache.source = null; return; }
    const a = ranges(cache, cells, cells.length, version);
    for (let i = 0; i < cells.length; i++) {
      const c = cells[i];
      if (d2box(ex, ez, c.x0, c.z0, c.x1, c.z1) > (c.fill ? far2 : yardL.far * yardL.far)) continue;
      readGround(a, i, c.x0, c.z0, c.x1, c.z1);
      if (!(gb[0] <= gb[1])) continue;
      tested++;
      if (!boxInFrustum(planes, c.x0, gb[0] - 1, c.z0, c.x1, gb[1] + TREE_TOP, c.z1)) continue;
      push(c.first, c.count, c.fill ? SOURCE.fill : SOURCE.yard);
    }
  }
  return {
    out, src,
    get count() { return count; }, get tested() { return tested; }, get overflow() { return overflow; },
    pick(eye, planes, boundsVersion = 0) {
      count = 0; tested = 0; overflow = 0;
      far2 = L.far * L.far; shrub2 = L.shrubFar * L.shrubFar;
      const ex = eye[0], ez = eye[2];
      const lid = src.trees ?? src.shrubs;
      if (lid) {
        const { x0, z0, tile, tw, th } = lid, T = src.trees, S = src.shrubs;
        const heights = ranges(lidar, lid, tw * th, boundsVersion);
        // only the tile rows and columns within `far` of the eye
        const i0 = Math.max(0, Math.floor((ex - L.far - x0) / tile)), i1 = Math.min(tw - 1, Math.floor((ex + L.far - x0) / tile));
        const j0 = Math.max(0, Math.floor((ez - L.far - z0) / tile)), j1 = Math.min(th - 1, Math.floor((ez + L.far - z0) / tile));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const k = j * tw + i, nt = T ? T.start[k + 1] - T.start[k] : 0, ns = S ? S.start[k + 1] - S.start[k] : 0;
          if (!nt && !ns) continue;
          const bx0 = x0 + i * tile, bz0 = z0 + j * tile, d2 = d2box(ex, ez, bx0, bz0, bx0 + tile, bz0 + tile);
          if (d2 > far2) continue;
          readGround(heights, k, bx0, bz0, bx0 + tile, bz0 + tile);
          if (!(gb[0] <= gb[1])) continue;
          tested++;
          if (above(eye, bx0, bz0, bx0 + tile, bz0 + tile, gb[1])) continue;
          if (!boxInFrustum(planes, bx0, gb[0] - 1, bz0, bx0 + tile, gb[1] + TREE_TOP, bz0 + tile)) continue;
          if (nt) push(T.start[k], nt, SOURCE.trees);
          if (ns && d2 < shrub2) push(S.start[k] + offsets.shrubs, ns, SOURCE.shrubs);
        }
      }
      // the yard trees beside the buildings (render/forest.js setYard) and air mode's fill (scatter.js AIR_FILL): their cells in range
      // and view, as the region's tiles
      pickCells(src.yard, yard, ex, ez, planes, boundsVersion);
      pickCells(src.fill, fill, ex, ez, planes, boundsVersion);
      if (src.region) {
        const R = region, per = R.n * R.n, base = offsets.region;
        const heights = ranges(scatter, R, R.tw * R.th, boundsVersion);
        const i0 = Math.max(0, Math.floor((ex - L.far - R.x0) / R.tile)), i1 = Math.min(R.tw - 1, Math.floor((ex + L.far - R.x0) / R.tile));
        const j0 = Math.max(0, Math.floor((ez - L.far - R.z0) / R.tile)), j1 = Math.min(R.th - 1, Math.floor((ez + L.far - R.z0) / R.tile));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
          const bx0 = R.x0 + i * R.tile, bz0 = R.z0 + j * R.tile;
          if (inBox(bx0 + 1, bz0 + 1)) continue;   // the lidar's own tiles
          if (d2box(ex, ez, bx0, bz0, bx0 + R.tile, bz0 + R.tile) > far2) continue;
          readGround(heights, j * R.tw + i, bx0, bz0, bx0 + R.tile, bz0 + R.tile);
          if (!(gb[0] <= gb[1]) || gb[1] < 2.5) continue;   // no data, or all lake: no rule tree stands there
          tested++;
          if (above(eye, bx0, bz0, bx0 + R.tile, bz0 + R.tile, gb[1])) continue;
          if (!boxInFrustum(planes, bx0, gb[0] - 1, bz0, bx0 + R.tile, gb[1] + TREE_TOP, bz0 + R.tile)) continue;
          push(base + (j * R.tw + i) * per, per, SOURCE.region);
        }
      }
      return count;
    },
  };
}
// the bay box (v2/forest/format.js BOX): the lidar's; the rules stay out of it
const BX = { x0: -2304, z0: -1792, x1: 3328, z1: 1792 };
export const inBox = (x, z) => x >= BX.x0 && x < BX.x1 && z >= BX.z0 && z < BX.z1;
