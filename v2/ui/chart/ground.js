// The live chart's ground (Phase 2a): Emerald Bay drawn as a sunlit chart from the game's own terrain heights (the lidar land and the
// multibeam bed, the carved entrance channel in it). Plain JS: no DOM, no GPU, no Math.random, no wall clock; the bake tool
// (tools/v2-chart-bake.mjs), the node tests and the chart component (v2/ui/chart/liveChart.js) run it.
//   relief    a soft hillshade lit from the north-west, 45° up (the slope over ±3 pixels, exaggerated 1.6×)
//   granite   warm granite where the slope is steep (over about 30°) or above the tree line (the island, the north wall, the points)
//   forest    a muted sage elsewhere on the land (no dot pattern)
//   sand      pale sand on the low, flat land at the water's edge (the bay's head beach, the coves)
//   water     depth as soft tone from pale aqua over the sand through cobalt to a deep blue; no contour lines (the sailor layer draws them as vectors: sailor.js);
//             the carved entrance channel a little lighter than its banks; the coast a navy line; faint land contours every 100 m
// The ground is baked into an RGBA raster over GROUND.box at a fixed metres-per-pixel: the phones ship it as a WebP (GROUND.shipW
// wide; tools/v2-chart-bake.mjs); a desktop bakes it live at GROUND.liveMpp in ≤ 4 ms slices.
//   groundSize(mpp)                                 → { w, h, mpp } over GROUND.box
//   groundSteps({ heightAt, mpp, palette, out })    a generator: paints out (RGBA, w·h·4) a few rows a step (the live bake's slices)
//   bakeGround({ heightAt, mpp, palette })          → { w, h, mpp, data }: the same, at once (the tool, the tests)
//   soundings(heightAt)                             → [[x, z, depth m], …]: the chart's depth numerals (the closest zoom only)
//   GROUND_PALETTES.sunlit, GROUND_INK, groundTone(h), groundLum(h), inkFor(L): the palette and the names' inks over it
import { channelAt, CHANNEL } from '../../terrain/channel.js';

export const GROUND = Object.freeze({
  // the ground's frame in world metres (x east, z south; Fannette Island's summit 0, 0): the bay, its walls, the mouth and the open
  // lake past it, so the widest zoom (the whole bay) never shows past the paper's edge
  box: Object.freeze({ x0: -2400, z0: -3000, x1: 4000, z1: 1400 }),
  shipW: 1024,          // px: the phones' WebP (1024 × 704, 6.25 m a pixel)
  liveMpp: 3.2,         // m a pixel: a desktop's live bake (2000 × 1375)
  contours: Object.freeze([3, 10, 30]),   // m of depth: the faint contours
  landContourM: 100,    // m: the faint land contours
  treelineM: 1000,      // m over the lake (the waters file's treeline 2,900 m less the 1,898 m surface)
  relief: 1.6,          // the hillshade's slope exaggeration
  sounding: Object.freeze({ step: 200, minDepth: 4 }),
});

// The sheets past the bay (the chart from Emerald Bay to South Lake): the same painting over the lake-wide grids and South Lake's own
// detail level (terrain/south), baked by tools/v2-chart-bake.mjs into WebPs (v2/assets/chart/<id>-sunlit.webp; sheetData.js). The
// chart draws them under the bay's ground, which stays as it is where it was:
//   lake    the overview: the bay to South Lake and the mountains round them, so the entrance's view of every birthplace (the bay's
//           five and Off Ski Run, chartModel.js frameBirthplaces) lies on paper at every landscape size; shipped with the bay's
//   south   South Lake at the bay's own scale (6.25 m a pixel): fetched only when the view comes to it close up or the start is
//           there (chartModel.js sheetWanted), the region-load rule
//   rubicon Rubicon Point and the D.L. Bliss shore (terrain/rubicon) at the same scale, by the same rule
// The chart's extent: one straight rectangle round the whole lake (the full-lake map, 2026-12-02; it was the south half's crop,
// x -2,860 to 14,800, z -9,600 to 6,280): x -6,800 (the west shore's towns, Homewood and Tahoma) to 16,000 (Heavenly's runs, Sand
// Harbor and Diamond Peak above Incline Village), z -35,200 (the north shore, Diamond Peak and room above them for the names) to 7,100 (Lake Tahoe Airport, 820 m
// past the old south edge). World m (x east, z south; Fannette Island's summit 0, 0). The sheets stay whole; the live chart crops
// every raster to it and clamps the view to it.
export const EXTENT = Object.freeze({ box: Object.freeze({ x0: -6800, z0: -35200, x1: 16000, z1: 7100 }) });
// each sheet's row: its id, its file in v2/assets/chart (asset), its box and m a pixel, lazy (fetched only when wanted: chartModel.js
// sheetWanted at loadMpp)
export const SHEETS = Object.freeze({
  lake: Object.freeze({ id: 'lake', asset: 'lake-sunlit.webp', box: Object.freeze({ x0: -9600, z0: -9600, x1: 16000, z1: 8000 }), mpp: 16, lazy: false }),
  south: Object.freeze({ id: 'south', asset: 'south-sunlit.webp', box: Object.freeze({ x0: 4000, z0: -1600, x1: 14600, z1: 3200 }), mpp: 6.25, lazy: true, loadMpp: 12 }),
  rubicon: Object.freeze({ id: 'rubicon', asset: 'rubicon-sunlit.webp', box: Object.freeze({ x0: -1600, z0: -6600, x1: 2400, z1: -3000 }), mpp: 6.25, lazy: true, loadMpp: 12 }),
  // the whole lake (2026-12-02): the north half at the overview's scale, 64 m over the lake sheet's edge (no seam), fetched when the view reaches it (no soundings: the detail
  // sheets carry them), and the north shore's two starts at the bay's scale, by the south's rule
  north: Object.freeze({ id: 'north', asset: 'north-sunlit.webp', box: Object.freeze({ x0: -9600, z0: -35200, x1: 16000, z1: -9536 }), mpp: 16, lazy: true, soundings: false }),
  tahoecity: Object.freeze({ id: 'tahoecity', asset: 'tahoecity-sunlit.webp', box: Object.freeze({ x0: -4600, z0: -25000, x1: -1400, z1: -22400 }), mpp: 6.25, lazy: true, loadMpp: 12 }),
  incline: Object.freeze({ id: 'incline', asset: 'incline-sunlit.webp', box: Object.freeze({ x0: 11000, z0: -33000, x1: 14600, z1: -30400 }), mpp: 6.25, lazy: true, loadMpp: 12 }),
});
// the paper: the widest box the chart covers, every sheet and the extent (the view's clamp, the zoom-out's limit, where a pin counts as
// past the chart: edge.js)
export const PAPER = Object.freeze(Object.values(SHEETS).reduce((b, S) => ({ x0: Math.min(b.x0, S.box.x0), z0: Math.min(b.z0, S.box.z0), x1: Math.max(b.x1, S.box.x1), z1: Math.max(b.z1, S.box.z1) }), { ...EXTENT.box }));

// The far ground (the wide map, phase 1, 2026-12-02): on a window wider than the lake's portrait sheet the chart's paper does not end
// in a line. Past the extent lies the ground the game already holds (the lake grid, terrain/lake-h.lsh, 32 m: 41 km wide), printed in
// the same palette and light, mixed toward the paper's sand as it leaves the extent (0 % at its edge, 36 % by 7 km out, then on toward
// 52 % by 60 km), and faded into the paper over its last fadeM on the west and east (on the north and south over the strip past the
// extent). Drawn under every sheet and outside the extent's clip; fetched only when the view shows ground past the extent
// (chartModel.js pastExtent). A phone (src/core/features.js chartFarGround) takes the same raster box-filtered to phoneMpp: a few kB.
// The grid clamps land below the lake's surface to 0.05 m (Carson Valley's floor, Truckee): it reads as flat sand, inside the fade.
export const WIDE = Object.freeze({
  id: 'wide', box: Object.freeze({ x0: -13984, z0: -36000, x1: 26976, z1: 8000 }), mpp: 32, phoneMpp: 128,
  mute: Object.freeze({ nearM: 7000, near: 0.36, farM: 60000, far: 0.52 }), fadeM: 4000,
});
// the far ground's sand share at a distance d (m) past the extent
export const wideMute = (d, M = WIDE.mute) => (d <= 0 ? 0 : M.near * smooth(0, M.nearM, d) + (M.far - M.near) * clamp((d - M.nearM) / (M.farM - M.nearM), 0, 1));
// mute and fade a baked far raster in place (RGBA w × h over box at mpp m a pixel) toward the paper
export function muteFar(data, w, h, { box = WIDE.box, mpp = WIDE.mpp, extent = EXTENT.box, paper = GROUND_PALETTES[PALETTE].sand, fadeM = WIDE.fadeM } = {}) {
  const fN = extent.z0 - box.z0, fS = box.z1 - extent.z1;
  for (let y = 0; y < h; y++) {
    const z = box.z0 + (y + 0.5) * mpp, dz = Math.max(extent.z0 - z, z - extent.z1, 0);
    const fz = smooth(0, fN, z - box.z0) * smooth(0, fS, box.z1 - z);
    for (let x = 0; x < w; x++) {
      const wx = box.x0 + (x + 0.5) * mpp, dx = Math.max(extent.x0 - wx, wx - extent.x1, 0);
      const k = 1 - (1 - wideMute(Math.hypot(dx, dz))) * smooth(0, fadeM, wx - box.x0) * smooth(0, fadeM, box.x1 - wx) * fz;
      if (k <= 0) continue;
      const o = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) data[o + c] = Math.round(data[o + c] + (paper[c] - data[o + c]) * k);
    }
  }
  return data;
}
// a raster box-filtered n× down (the phone's far ground): RGBA w × h → { w, h, data }
export function shrink(data, w, h, n) {
  const W = Math.floor(w / n), H = Math.floor(h / n), out = new Uint8ClampedArray(W * H * 4), nn = n * n;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const s = [0, 0, 0, 0];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const o = ((y * n + j) * w + x * n + i) * 4; s[0] += data[o]; s[1] += data[o + 1]; s[2] += data[o + 2]; s[3] += data[o + 3]; }
    const o = (y * W + x) * 4; for (let c = 0; c < 4; c++) out[o + c] = Math.round(s[c] / nn);
  }
  return { w: W, h: H, data: out };
}

// The far ground (the wide map, phase 2, 2026-12-02): the country round the lake to a 32:9 window's edge, 160 km wide, from its own
// public-domain fetch (tools/terrain/build_far.py: USGS 3DEP at 50 m, NLCD 2021 cover) with true heights (Carson Valley and Truckee
// keep theirs, far under the lake's surface) and NLCD's water as the water mask (a height under 0 is not water here). Painted by
// bakeFar in the chart's palette and light; near the extent by the chart's own rule (forest to granite by height), from 1 to 6 km out
// by the cover (forest sage, the Nevada valleys' shrub and grass a dry buff, towns a warm grey); still water one pale blue with the
// navy coast line. Then muted and faded as WIDE (muteFar), over fadeM at its west and east ends. It replaces WIDE's 32 m sheet on a
// desktop (mpp) and a tablet (tabletMpp, the same box-filtered: src/core/features.js chartFarGround); a phone keeps WIDE's small copy.
export const FAR = Object.freeze({
  id: 'far', box: Object.freeze({ x0: -80000, z0: -36000, x1: 79984, z1: 8016 }), mpp: 48, tabletMpp: 96, fadeM: 9000,
  coverM: Object.freeze([1000, 6000]),   // m past the extent: the chart's own rule to the cover's tones
  reliefM: Object.freeze([2000, 10000]),   // m past the extent: the sheets' sharp relief to the far ground's soft one
  buff: Object.freeze([218, 207, 182]), urban: Object.freeze([208, 200, 188]), still: Object.freeze([164, 214, 228]),
});
// The seam (the far ground against the lake's sheets at the extent's west and east edges): a band SEAM.m wide inside each edge, the
// far ground with its alpha 1 at the edge to 0 inward (0 on water: the sheets' own lake shows), drawn over the sheets, so the sheets'
// relief passes into the far ground's with no step at any zoom
export const SEAM = Object.freeze({ m: 1500 });
// a seam band from a muted far raster (RGBA w × h over box at mpp) and its cover: side 'e' or 'w' → { w, h, box, mpp, data }
export function seamBand(data, cls, w, h, side, { box = FAR.box, mpp = FAR.mpp, extent = EXTENT.box, m = SEAM.m } = {}) {
  const ex = side === 'e' ? extent.x1 : extent.x0, bx0 = side === 'e' ? ex - m : ex, i0 = Math.round((bx0 - box.x0) / mpp), bw = Math.round(m / mpp);
  const out = new Uint8ClampedArray(bw * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < bw; x++) {
    const s = (y * w + i0 + x) * 4, o = (y * bw + x) * 4, wx = box.x0 + (i0 + x + 0.5) * mpp;
    out[o] = data[s]; out[o + 1] = data[s + 1]; out[o + 2] = data[s + 2];
    const k = smooth(0, 1, 1 - Math.abs(wx - ex) / m);
    out[o + 3] = cls[y * w + i0 + x] === 1 ? 0 : Math.round(255 * k);
  }
  return { w: bw, h, mpp, box: { x0: box.x0 + i0 * mpp, z0: box.z0, x1: box.x0 + (i0 + bw) * mpp, z1: box.z0 + h * mpp }, data: out };
}
// a resort's sharp ground patch (12 m, painted by bakeFar): muted as the far ground by its distance past the extent, its alpha 0 at
// its own edges (edgeM) and on Tahoe's water inside the extent (the lake's sheet shows its depths), so it melts into what lies under it
export function finishPatch(data, cls, w, h, { box, mpp, extent = EXTENT.box, paper = GROUND_PALETTES[PALETTE].sand, edgeM = 400 }) {
  for (let y = 0; y < h; y++) {
    const z = box.z0 + (y + 0.5) * mpp, dz = Math.max(extent.z0 - z, z - extent.z1, 0), ez = Math.min(z - box.z0, box.z1 - z);
    for (let x = 0; x < w; x++) {
      const wx = box.x0 + (x + 0.5) * mpp, dx = Math.max(extent.x0 - wx, wx - extent.x1, 0), o = (y * w + x) * 4;
      const k = wideMute(Math.hypot(dx, dz));
      for (let c = 0; c < 3; c++) data[o + c] = Math.round(data[o + c] + (paper[c] - data[o + c]) * k);
      const inside = dx === 0 && dz === 0, a = smooth(0, edgeM, Math.min(ez, wx - box.x0, box.x1 - wx));
      data[o + 3] = inside && cls[y * w + x] === 1 ? 0 : Math.round(255 * a);
    }
  }
  return data;
}
// one far raster: heights hgt (m over the lake, true), cover cls (build_tahoe.py's classes: 1 water, 2 urban, 3 open, 4 rock,
// 5 forest, 6 shrub, 7 grass, 8 wet, 9 snow), w × h over box at mpp → RGBA (opaque), not yet muted
// nearSoftM: the near relief's slope distance (the sheets' 48 m; a resort's patch a finer 24 m: its edges fade, it need not match them)
export function bakeFar({ hgt, cls, w, h, mpp = FAR.mpp, box = FAR.box, palette = PALETTE, G = GROUND, extent = EXTENT.box, F = FAR, nearSoftM = null }) {
  // the relief: near the extent its slope over the sheets' own ground distance (their soft pixels at the lake sheet's 16 m: ±48 m), so
  // its light matches theirs at the extent's edge (no seam); from F.reliefM out the palette's soft pixels at this scale (softer: distance)
  const pal = typeof palette === 'string' ? GROUND_PALETTES[palette] : palette, L = pal.lightDir;
  const Rn = Math.max(1, Math.round((nearSoftM ?? (pal.soft ?? 1) * SHEETS.lake.mpp) / mpp)), Rf = Math.max(1, pal.soft ?? 1);
  const out = new Uint8ClampedArray(w * h * 4), inv2 = 1 / (2 * mpp);
  const H = (x, y) => hgt[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)];
  const W = (x, y) => cls[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)] === 1;
  for (let y = 0; y < h; y++) {
    const z = box.z0 + (y + 0.5) * mpp, dz = Math.max(extent.z0 - z, z - extent.z1, 0);
    for (let x = 0; x < w; x++) {
      const wx = box.x0 + (x + 0.5) * mpp, dx = Math.max(extent.x0 - wx, wx - extent.x1, 0);
      const hv = H(x, y), k = cls[y * w + x];
      let c;
      if (k === 1) {
        c = [...F.still];
        if (!W(x - 1, y) || !W(x + 1, y) || !W(x, y - 1) || !W(x, y + 1)) c = mix(c, pal.shore, pal.shoreA);   // the coast: the water's edge texel
      } else {
        const kf = smooth(F.reliefM[0], F.reliefM[1], Math.hypot(dx, dz));
        const sl = (r) => [(H(x + r, y) - H(x - r, y)) / (2 * r * mpp), (H(x, y + r) - H(x, y - r)) / (2 * r * mpp)];
        const [nx, nz] = sl(Rn), [fx, fz] = Rn === Rf ? [nx, nz] : sl(Rf);
        const sx = nx + (fx - nx) * kf, sz = nz + (fz - nz) * kf;
        const ex = sx * G.relief, ez = sz * G.relief, n = 1 / Math.hypot(ex, 1, ez);
        const lit = (-ex * L[0] + L[1] - ez * L[2]) * n - L[1], gs = Math.hypot(sx, sz);
        const rock = hv > G.treelineM ? pal.alpine : pal.granite;
        const gr = Math.max(smooth(0.5, 0.9, gs), smooth(G.treelineM - 80, G.treelineM + 80, hv));
        // the chart's own rule (the sheets' look at the extent's edge): forest to granite, pale sand on low flat land by the lake only
        const sand = (1 - smooth(1.5, 4.5, hv)) * smooth(-1, 0, hv) * (1 - smooth(0.1, 0.28, gs));
        const own = mix(mix(pal.forest, rock, gr), pal.sand, sand);
        // the cover's tones
        const base = k === 5 || k === 8 ? pal.forest : k === 2 || k === 3 ? F.urban : k === 9 ? pal.alpine : F.buff;
        const cov = mix(base, rock, gr * (k === 5 || k === 8 ? 1 : 0.6));
        c = mix(own, cov, smooth(F.coverM[0], F.coverM[1], Math.hypot(dx, dz)));
        const rk = pal.relief * (lit < 0 ? 0.8 : 1);
        c = [c[0] * (1 + lit * rk) + lit * pal.reliefAdd, c[1] * (1 + lit * rk) + lit * pal.reliefAdd, c[2] * (1 + lit * rk) + lit * pal.reliefAdd * 0.9];
        const hx = (H(x + 1, y) - H(x - 1, y)) * inv2, hz = (H(x, y + 1) - H(x, y - 1)) * inv2, g = Math.hypot(hx, hz);
        const m = ((hv % G.landContourM) + G.landContourM) % G.landContourM, f = Math.min(m, G.landContourM - m);
        const a = lineA(f, g, mpp, 0.55) * pal.landContourA;
        if (a > 0) c = mix(c, pal.landContour, a);
      }
      const o = (y * w + x) * 4;
      out[o] = clamp(Math.round(c[0]), 0, 255); out[o + 1] = clamp(Math.round(c[1]), 0, 255); out[o + 2] = clamp(Math.round(c[2]), 0, 255); out[o + 3] = 255;
    }
  }
  return out;
}

import { clampT as clamp } from '../../../src/sim/core/math.js';
import { smooth } from '../../../src/sim/core/math.js';
const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

// The palette (sunlit; the menu's three-colour rule: the brand navy's blue family, one warm neutral, the binnacle amber as the accent
// only): the water in the lake's own depth tones, pale aqua over the sand to cobalt to a deep blue (#214888) that stays lighter than
// the panel's navy; the land a soft hillshade (a stencil of R pixels each side, no stipple) in warm granite (#CCC2B0) with the forest a
// muted sage (#B2B39C) and pale sand at the water's edge; the coast a navy line. One palette for the day and the night (the chart is
// paper: it keeps its colours under a night sky)
export const GROUND_PALETTES = Object.freeze({
  sunlit: Object.freeze({
    soft: 3, lightDir: Object.freeze([-0.5, 0.70710678, -0.5]),
    water: [[0, [198, 230, 234]], [1.5, [164, 214, 228]], [5, [104, 174, 212]], [14, [46, 108, 178]], [40, [38, 90, 160]], [120, [34, 78, 144]], [300, [33, 72, 136]]],
    granite: [204, 194, 176], forest: [178, 179, 156], sand: [228, 218, 198], alpine: [214, 207, 194],
    relief: 0.75, reliefAdd: 24, shore: [28, 35, 64], shoreA: 0.55, contour: [236, 244, 246], contourA: 0, landContour: [120, 112, 98], landContourA: 0.1,
    channelLift: 10,
  }),
});
export const PALETTE = 'sunlit';

// The names' two inks over this ground (liveChart.js): navy with a cream outline on light ground, cream with a navy outline on deep
// water. Picked ahead of the draw from the ground's tone where the name sits (groundLum: the palette's own colour at a height, the
// hillshade left out), never read back from the canvas. split: the relative luminance where the two inks give the same contrast
// (sqrt((Lc + 0.05)(Ln + 0.05)) − 0.05); haloA: the outline's alpha
export const GROUND_INK = Object.freeze({ dark: Object.freeze([14, 26, 66]), light: Object.freeze([239, 230, 210]), split: 0.19, haloA: 0.9 });
const lin = (u) => { u /= 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; };
export const relLum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
// the palette's colour at a height h (m over the lake; the bed negative): the water's depth tone, or the land's forest (low, flat)
// to granite (high); the sand at the edge
export function groundTone(h, pal = GROUND_PALETTES[PALETTE]) {
  if (!Number.isFinite(h)) return pal.water.at(-1)[1];
  if (h < 0) return waterTone(pal.water, -h);
  const t = smooth(0, 1, h / GROUND.treelineM), c = mix(pal.forest, pal.granite, t * 0.5);
  return mix(c, pal.sand, 1 - smooth(1.5, 4.5, h));
}
export const groundLum = (h, pal) => relLum(groundTone(h, pal));
// the ink pair for a ground of luminance L: { ink, halo }
export const inkFor = (L) => (L > GROUND_INK.split ? { ink: GROUND_INK.dark, halo: GROUND_INK.light } : { ink: GROUND_INK.light, halo: GROUND_INK.dark });
// a name's ink over the ground under it (ls: the luminances of its sample points): the ink with the better contrast over the whole name
// (each sample's contrast capped at NAME_EVEN_C, so a little of the ground read very well never outweighs much of it read poorly), and
// min: that ink's worst contrast there. min under NAME_EVEN_C: the name straddles grounds no one ink reads on (layoutLabels' even)
export const NAME_EVEN_C = 3;
const LUM_DARK = relLum(GROUND_INK.dark), LUM_LIGHT = relLum(GROUND_INK.light);
const contrast = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
// only: 'light' or 'dark' reads the one ink alone (a start's name by its kind): its worst contrast in min
export function nameInk(ls, only = null) {
  if (only && ls?.length) {
    let m = Infinity;
    for (const L of ls) m = Math.min(m, contrast(L, only === 'light' ? LUM_LIGHT : LUM_DARK));
    return only === 'light' ? { ink: GROUND_INK.light, halo: GROUND_INK.dark, min: m } : { ink: GROUND_INK.dark, halo: GROUND_INK.light, min: m };
  }
  if (!ls?.length) return { ink: GROUND_INK.dark, halo: GROUND_INK.light, min: Infinity };
  let sd = 0, sl = 0, md = Infinity, ml = Infinity;
  for (const L of ls) { const d = contrast(L, LUM_DARK), l = contrast(L, LUM_LIGHT); sd += Math.min(d, NAME_EVEN_C); sl += Math.min(l, NAME_EVEN_C); md = Math.min(md, d); ml = Math.min(ml, l); }
  return sd >= sl ? { ink: GROUND_INK.dark, halo: GROUND_INK.light, min: md } : { ink: GROUND_INK.light, halo: GROUND_INK.dark, min: ml };
}

export function groundSize(mpp, box = GROUND.box) {
  return { w: Math.round((box.x1 - box.x0) / mpp), h: Math.round((box.z1 - box.z0) / mpp), mpp };
}

function waterTone(stops, d) {
  if (d <= stops[0][0]) return stops[0][1];
  for (let k = 1; k < stops.length; k++) {
    const [d1, c1] = stops[k];
    if (d < d1) { const [d0, c0] = stops[k - 1]; return mix(c0, c1, smooth(0, 1, (d - d0) / (d1 - d0))); }
  }
  return stops[stops.length - 1][1];
}
// the channel's box (its line ± its half-width and sides), so channelAt runs only near it
const CH = (() => {
  const r = CHANNEL.coreHalfM + CHANNEL.sideM, xs = CHANNEL.pts.map((p) => p[0]), zs = CHANNEL.pts.map((p) => p[1]);
  return { x0: Math.min(...xs) - r, x1: Math.max(...xs) + r, z0: Math.min(...zs) - r, z1: Math.max(...zs) + r, r };
})();
// an ink line's coverage at a pixel: the field's distance to the level in pixels from its value f (m) and its gradient g (m per m)
const lineA = (f, g, mpp, halfW) => (g > 1e-5 ? clamp(1 - Math.abs(f) / (g * mpp) / halfW, 0, 1) : 0);

// one row y of the w × h raster out (RGBA). rows[k] holds the heights of row y − R + k, each w + 2R wide (pixel x at index x + R)
function paintRow(out, w, y, rows, R, mpp, pal, box, G) {
  const z = box.z0 + (y + 0.5) * mpp, inv2 = 1 / (2 * mpp), invR = 1 / (2 * R * mpp), L = pal.lightDir;
  const H0 = rows[R - 1], H1 = rows[R], H2 = rows[R + 1], Hn = rows[0], Hs = rows[2 * R];
  for (let x = 0; x < w; x++) {
    const i = x + R, h = H1[i], hx = (H1[i + 1] - H1[i - 1]) * inv2, hz = (H2[i] - H0[i]) * inv2, g = Math.hypot(hx, hz);
    const wx = box.x0 + (x + 0.5) * mpp;
    let c;
    if (h < 0) {
      const d = -h;
      c = waterTone(pal.water, d);
      if (wx > CH.x0 && wx < CH.x1 && z > CH.z0 && z < CH.z1) {   // the carved entrance channel a little lighter than its banks
        const cd = channelAt(wx, z).d, k = 1 - smooth(CHANNEL.coreHalfM, CH.r, cd);
        if (k > 0) c = [c[0] + pal.channelLift * k, c[1] + pal.channelLift * k, c[2] + pal.channelLift * k * 0.6];
      }
      let a = 0;
      for (const cd of G.contours) a = Math.max(a, lineA(d - cd, g, mpp, 0.6) * pal.contourA);
      if (a > 0) c = mix(c, pal.contour, a);
    } else {
      // the soft relief: the slope over ±R pixels (the lidar's fine roughness smoothed away)
      const sx = (H1[i + R] - H1[i - R]) * invR, sz = (Hs[i] - Hn[i]) * invR;
      const ex = sx * G.relief, ez = sz * G.relief, n = 1 / Math.hypot(ex, 1, ez);
      const lit = (-ex * L[0] + L[1] - ez * L[2]) * n - L[1];   // − the flat ground's own
      const gs = Math.hypot(sx, sz);
      const gr = Math.max(smooth(0.5, 0.9, gs), smooth(G.treelineM - 80, G.treelineM + 80, h));
      const sand = (1 - smooth(1.5, 4.5, h)) * (1 - smooth(0.1, 0.28, gs));
      c = mix(mix(pal.forest, h > G.treelineM ? pal.alpine : pal.granite, gr), pal.sand, sand);
      const rk = pal.relief * (lit < 0 ? 0.8 : 1);
      c = [c[0] * (1 + lit * rk) + lit * pal.reliefAdd, c[1] * (1 + lit * rk) + lit * pal.reliefAdd, c[2] * (1 + lit * rk) + lit * pal.reliefAdd * 0.9];
      const m = ((h % G.landContourM) + G.landContourM) % G.landContourM, f = Math.min(m, G.landContourM - m);
      const a = lineA(f, g, mpp, 0.55) * pal.landContourA;
      if (a > 0) c = mix(c, pal.landContour, a);
    }
    const sa = lineA(h, Math.max(g, 0.05), mpp, 0.8) * pal.shoreA;   // the coast's navy line over both sides
    if (sa > 0) c = mix(c, pal.shore, sa);
    const o = (y * w + x) * 4;
    out[o] = clamp(Math.round(c[0]), 0, 255); out[o + 1] = clamp(Math.round(c[1]), 0, 255); out[o + 2] = clamp(Math.round(c[2]), 0, 255); out[o + 3] = 255;
  }
}

// The bake in steps (the live bake's slices): rowsPerStep rows a step; heightAt(x, z) is the terrain's height (m over the lake, the bed
// negative). out: a Uint8ClampedArray (or Uint8Array) of w·h·4
export function* groundSteps({ heightAt, mpp = GROUND.liveMpp, palette = PALETTE, out, box = GROUND.box, rowsPerStep = 6, G = GROUND } = {}) {
  const { w, h } = groundSize(mpp, box), pal = typeof palette === 'string' ? GROUND_PALETTES[palette] : palette;
  if (!pal) throw new Error(`ground: no palette ${palette}`);
  if (!out || out.length < w * h * 4) throw new Error(`ground: an out of ${w * h * 4} bytes is needed`);
  const R = Math.max(1, pal.soft ?? 1);
  const row = (y) => {   // the heights of row y (clamped R rows past the raster's own at the edges), w + 2R wide
    const r = new Float32Array(w + 2 * R), z = box.z0 + (clamp(y, -R, h - 1 + R) + 0.5) * mpp;
    for (let i = 0; i < w + 2 * R; i++) r[i] = heightAt(box.x0 + (i - R + 0.5) * mpp, z);
    return r;
  };
  const rows = [];
  for (let k = -R; k <= R; k++) rows.push(row(k));
  for (let y = 0; y < h; y++) {
    paintRow(out, w, y, rows, R, mpp, pal, box, G);
    rows.shift(); rows.push(row(y + R + 1));
    if ((y + 1) % rowsPerStep === 0) yield y + 1;
  }
  return h;
}
// The lake's unsurveyed shelf (the survey's gaps near the north shore, filled in the lake grid by fans of straight triangles: pale
// wedges in a sheet): the bed under shelfM of water, where no finer level than the lake grid holds it (coarse(x, z)), averaged over
// r m round each point (25 samples, land counted as 0 m), fading back to the bed's own height by fadeM; water stays water (under
// -0.05 m) and land stays land. Only the sheets' paint reads it; the game's bed, the soundings and the contours keep their heights.
export const SHELF = Object.freeze({ shelfM: 12, fadeM: 20, r: 220 });
export function smoothShelf(heightAt, coarse, { shelfM = SHELF.shelfM, fadeM = SHELF.fadeM, r = SHELF.r } = {}) {
  const ring = [[0, 0]];
  for (const k of [1 / 3, 2 / 3, 1]) for (let a = 0; a < 8; a++) ring.push([Math.cos((a * Math.PI) / 4) * r * k, Math.sin((a * Math.PI) / 4) * r * k]);
  return (x, z) => {
    const h = heightAt(x, z);
    if (!(h < 0) || -h >= fadeM || !coarse(x, z)) return h;
    let s = 0;
    for (const [dx, dz] of ring) s += Math.min(0, heightAt(x + dx, z + dz));
    const t = smooth(fadeM, shelfM, -h);   // 1 under shelfM, 0 at fadeM
    return Math.min(-0.05, h + (s / ring.length - h) * t);
  };
}
export function bakeGround({ heightAt, mpp = GROUND.liveMpp, palette = PALETTE, box = GROUND.box } = {}) {
  const { w, h } = groundSize(mpp, box), data = new Uint8ClampedArray(w * h * 4);
  const it = groundSteps({ heightAt, mpp, palette, out: data, box, rowsPerStep: 1e9 });
  while (!it.next().done) { /* run it out */ }
  return { w, h, mpp, data };
}

// the soundings: a depth numeral every GROUND.sounding.step m on a grid over the box (offset half a step), where the water is at least
// minDepth deep and clear of the shore (every neighbour a quarter step away is water); whole metres
export function soundings(heightAt, { box = GROUND.box, step = GROUND.sounding.step, minDepth = GROUND.sounding.minDepth } = {}) {
  const out = [], q = step / 4;
  for (let z = box.z0 + step / 2; z < box.z1; z += step) {
    for (let x = box.x0 + step / 2; x < box.x1; x += step) {
      const d = -heightAt(x, z);
      if (!(d >= minDepth)) continue;
      if ([[q, 0], [-q, 0], [0, q], [0, -q]].some(([dx, dz]) => heightAt(x + dx, z + dz) >= 0)) continue;
      out.push([x, z, Math.round(d)]);
    }
  }
  return out;
}
