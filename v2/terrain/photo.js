// The ground photo as tiles (M5c): v1's NAIP albedo (src/naip-layout.js: the bay's 5.6 × 3.6 km box at 2 m, the region's
// whole lake and rim at 32 m; on a phone 4 m and 64 m) cut into 256² WebP tiles (tools/v2-photo-tiles.mjs → v2/photo/),
// streamed after the first frame nearest the eye first and uploaded into one array texture (a layer a level; render/
// ground.js); the bake's class albedo stays the base until a tile lands and past the photo's edges. Plain JS, no DOM:
// the tool, render/ground.js and the tests. Row 0 of every image is the north edge (z0), as v1's.
import { NAIP_EXTENT, NAIP_FILES } from '../../src/naip-layout.js';

export const TILE = 256;
const level = (name, texel) => { const [file, w, h] = NAIP_FILES[name][texel], E = NAIP_EXTENT[name]; return Object.freeze({ name, texel, file, w, h, x0: E.x0, z0: E.z0, x1: E.x1, z1: E.z1 }); };
// the sets: full (desktop) and phone; the bay is layer 0, the region layer 1 of the array texture
export const PHOTO_SETS = Object.freeze({
  full: Object.freeze({ bay: level('bay', 2), region: level('region', 32) }),
  phone: Object.freeze({ bay: level('bay', 4), region: level('region', 64) }),
});
export const LAYER = Object.freeze({ bay: 0, region: 1 });
// the air drape (air mode on a desktop: render/ground.js loadDrape; tools/ground/build_drape.py → v2/photo/air/): the glider's ground as the
// real aerial photo (NAIP 2022, colour-graded, the cars and the lake taken out), a pyramid of tiers, finest first (0.6 m, the imagery's
// own, to 20 m: the manifest's). Every tier is one grid of tile² px tiles from the basin box's north-west corner and holds a tile only
// where it has ground to show. On the GPU a tier is a layer after the two above (layer0 + its index), a window of span × span tiles
// round the eye; a tile's place in it is its index modulo span, so the window moves by whole tiles and a tile that leaves gives its
// place to the one that enters (the GPU's bytes are fixed, whatever the drape weighs on the wire). The coarsest tier fits a window
// whole: it is fetched first and never moves, so every pixel of the basin has a photo under it within a few files.
//   tiers: the shader's record count (render/terrain.js M5cU.drape); bytes: the ceiling on the wire, all tiers; albedo: the shader's
//   gain from the tiles' photo brightness to the ground's albedo (the build's GRADE.gain); fade: texels over which a window's weight
//   falls to nothing at its edge (the tier under it shows there); hold: tiles the eye's aim may move from a window's middle before the
//   window follows; leadS, leadMax: the aim sits this many seconds of the flight's mean velocity ahead of the eye, at most this share of
//   a window's span; tauS: the mean's time (a thermal's circles average out), cutM: a frame's move past which it starts again (a cut);
//   ring: the stream's rings, in texels (below); lanes: the fetches in flight
export const DRAPE = Object.freeze({ dir: 'photo/air/', manifest: 'photo/air/manifest.json', tile: 512, span: 8, tiers: 5, layer0: 2, bytes: 84e6, albedo: 0.55,
  fade: 128, hold: 1, leadS: 20, leadMax: 0.25, tauS: 20, cutM: 400, ring: 1024, lanes: 6 });
export const drapeTileUrl = (T, t) => `${DRAPE.dir}${T.name}/${t.tx}-${t.ty}.webp`;
const mod = (a, n) => ((a % n) + n) % n;
// a tier's window for an aim at (x, z): { tx0, ty0, nx, ny } in tiles. A tier that fits a window whole stays put; another keeps prev
// (its last window) while the aim is within hold tiles of its middle on an axis, and centres on the aim's nearest tile edge past it
export function drapeWindow(man, T, x, z, prev = null) {
  const n = DRAPE.span;
  if (T.cols <= n && T.rows <= n) return { tx0: 0, ty0: 0, nx: T.cols, ny: T.rows };
  const S = man.tile * T.texel, cx = (x - man.x0) / S, cz = (z - man.z0) / S;
  const axis = (c, p) => (p != null && Math.abs(c - (p + n / 2)) <= DRAPE.hold ? p : Math.round(c - n / 2));
  return { tx0: axis(cx, prev?.tx0), ty0: axis(cz, prev?.ty0), nx: n, ny: n };
}
// the tiles a tier holds in a window: its index, its place in the layer (px), its world box
export function drapeTiles(man, T, win) {
  const out = [], S = man.tile * T.texel, n = DRAPE.span;
  for (let ty = win.ty0; ty < win.ty0 + win.ny; ty++) for (let tx = win.tx0; tx < win.tx0 + win.nx; tx++) {
    if (T.files[`${tx}-${ty}`] == null) continue;
    out.push({ tx, ty, key: `${tx}-${ty}`, slot: mod(ty, n) * n + mod(tx, n), px: mod(tx, n) * man.tile, py: mod(ty, n) * man.tile, x0: man.x0 + tx * S, z0: man.z0 + ty * S, x1: man.x0 + (tx + 1) * S, z1: man.z0 + (ty + 1) * S });
  }
  return out;
}
// the stream order of the windows' tiles from the aim: the tier that never moves whole (the basin's coarse photo), then ring by ring
// outward, a ring being DRAPE.ring texels of each tier's own (so the ground near the eye sharpens through every tier before the far
// ground starts), the coarser tier first inside a ring, the nearer tile first inside a tier; deterministic
export function drapeOrder(man, wins, x, z) {
  const out = [];
  man.tiers.forEach((T, i) => {
    const fixed = T.cols <= DRAPE.span && T.rows <= DRAPE.span;
    for (const t of drapeTiles(man, T, wins[i])) { const d2 = tileDist2(t, x, z); out.push({ ...t, tier: i, texel: T.texel, d2, ring: fixed ? -1 : Math.floor(Math.sqrt(d2) / (DRAPE.ring * T.texel)) }); }
  });
  return out.sort((a, b) => a.ring - b.ring || b.texel - a.texel || a.d2 - b.d2 || a.slot - b.slot);
}
// Reconsider the visible arc only when a network lane opens. Keep the
// basin first. One request per batch goes to the oldest surviving window
// even if a turn keeps bringing new tiles into the near rings.
export function nextDrapeTile(order, eye, fwd, oldest) {
  if (order.length < 2 || order[0].ring < 0) return 0;
  const len = fwd && Math.hypot(fwd[0], fwd[2]);
  if (!oldest && !(len > 0.1)) return 0;
  let best = 0, cost = Infinity;
  for (let i = 0; i < order.length; i++) {
    const t = order[i];
    if (oldest) {
      if (t.since < order[best].since) best = i;
      continue;
    }
    if (t.ring !== order[0].ring || t.tier !== order[0].tier) break;
    const x = (t.x0 + t.x1) / 2 - eye[0], z = (t.z0 + t.z1) / 2 - eye[2];
    const facing = (x * fwd[0] + z * fwd[2]) / (len * Math.max(1, Math.hypot(x, z)));
    const score = Math.sqrt(t.d2) + (1 - facing) * (t.x1 - t.x0) * 0.5;
    if (score < cost) { best = i; cost = score; }
  }
  return best;
}

// a tier's shader record (render/terrain.js DrapeL): the layer's texel origin (a whole number of windows from the grid's corner, at or
// before the window), 1 / texel, the layer; the window's world box, grown by the fade where the tier never moves (its own edge is in
// its tiles' alpha). on false: an empty box, the tier unread
export function drapeRecord(man, T, i, win, on = true) {
  const S = man.tile * T.texel, n = DRAPE.span, W = n * S, pad = win.nx === T.cols && win.ny === T.rows && T.cols <= n && T.rows <= n ? DRAPE.fade * T.texel : 0;
  const ox = man.x0 + Math.floor(win.tx0 / n) * W, oz = man.z0 + Math.floor(win.ty0 / n) * W;
  const x0 = man.x0 + win.tx0 * S - pad, z0 = man.z0 + win.ty0 * S - pad;
  return on ? [ox, oz, 1 / T.texel, DRAPE.layer0 + i, x0, z0, man.x0 + (win.tx0 + win.nx) * S + pad, man.z0 + (win.ty0 + win.ny) * S + pad] : [ox, oz, 1 / T.texel, DRAPE.layer0 + i, 0, 0, 0, 0];
}
// the drape's array on the GPU: the base's two layers and a window a tier, rgba8 with every mip (bytes)
export const drapeGpuBytes = (tiers = DRAPE.tiers) => Math.round((DRAPE.layer0 + tiers) * (DRAPE.tile * DRAPE.span) ** 2 * 4 * 4 / 3);
export const BUDGET_BYTES = 4 * 1048576;   // the full set's tiles, in all (the deliverable: about 3–4 MB)

// a level's tiles: pixel origin and size (the last column and row may be partial), tile index, world box
export function tilesOf(L, tile = TILE) {
  const out = [];
  const cols = Math.ceil(L.w / tile), rows = Math.ceil(L.h / tile);
  for (let ty = 0; ty < rows; ty++) for (let tx = 0; tx < cols; tx++) {
    const px = tx * tile, py = ty * tile, w = Math.min(tile, L.w - px), h = Math.min(tile, L.h - py);
    out.push({ tx, ty, px, py, w, h, x0: L.x0 + px * L.texel, z0: L.z0 + py * L.texel, x1: L.x0 + (px + w) * L.texel, z1: L.z0 + (py + h) * L.texel });
  }
  return out;
}
export const tileFile = (set, levelName, tx, ty) => `${set}/${levelName}/${tx}-${ty}.webp`;
// a tile's path from the page: the level's own folder (a region's level: L.base, v2/terrain/region.js regionPhotoLevel) or photo/
export const tileUrl = (set, L, t) => `${L.base ?? 'photo/'}${tileFile(set, L.name, t.tx, t.ty)}`;
// a set with a region's level in the bay's place (layer 0): the region's photo instead of the bay's
export const withRegion = (set, regionLevel) => (regionLevel ? Object.freeze({ ...set, bay: regionLevel }) : set);
// the array texture's size for a set: the larger of its levels in each axis
export function textureSize(set) { const Ls = Object.values(set); return [Math.max(...Ls.map((L) => L.w)), Math.max(...Ls.map((L) => L.h))]; }

// the squared distance from a point to a tile's box (0 inside)
export function tileDist2(t, x, z) {
  const dx = x < t.x0 ? t.x0 - x : x > t.x1 ? x - t.x1 : 0, dz = z < t.z0 ? t.z0 - z : z > t.z1 ? z - t.z1 : 0;
  return dx * dx + dz * dz;
}
// the stream order for a set from the eye's spot: the bay's tiles nearest first (the ground the camera stands on), then
// the region's nearest first (the far shores: coarse, and each covers 8 km); ties by index, so the order is deterministic
export function streamOrder(set, x, z, tile = TILE) {
  const out = [];
  for (const levelName of ['bay', 'region']) {
    const L = set[levelName]; if (!L) continue;
    const ts = tilesOf(L, tile).map((t, i) => ({ ...t, level: levelName, layer: LAYER[levelName], i, d2: tileDist2(t, x, z) }));
    ts.sort((a, b) => a.d2 - b.d2 || a.i - b.i);
    out.push(...ts);
  }
  return out;
}
// the tiles a camera at (x, z) needs first: within reach m of it (the bay) plus every region tile (the far shores); the
// rest of the bay follows (a live page streams them all; this is the order's head the first frames wait on)
export function nearTiles(order, x, z, reach = 1500) { return order.filter((t) => t.level !== 'bay' || tileDist2(t, x, z) <= reach * reach); }
