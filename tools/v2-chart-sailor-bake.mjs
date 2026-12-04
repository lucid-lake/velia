// The chart's sailor layers bake: contours at 2, 5, 10, 30 and 100 m, spot soundings, the 5 mph line, hazards, marks and moorings, from
// the game's own lake bed (v2-chart-bake.mjs sheetHeightAt: the same grids the 3D bed and the old raster contours came from), OpenSeaMap
// seamarks (data/geo/tahoe-seamarks.json, ODbL) and TRPA's mooring buoys (data/geo/*-moorings.json). Writes
//   v2/assets/chart/sailor.bin        the data (v2/ui/chart/sailorCodec.js), fetched after the chart's first paint
//   v2/ui/chart/sailorData.js         SAILOR_BAKE: its sha-256, bytes and counts
//   node tools/v2-chart-sailor-bake.mjs            bake and write
//   node tools/v2-chart-sailor-bake.mjs --check    exit 1 if the committed file is stale
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodeSailor, ORIGIN } from '../v2/ui/chart/sailorCodec.js';
import { sheetSampler } from './v2-chart-bake.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const BIN = resolve(ROOT, 'v2/assets/chart/sailor.bin');
export const DATA = resolve(ROOT, 'v2/ui/chart/sailorData.js');
export const SAILOR = Object.freeze({
  box: Object.freeze({ x0: ORIGIN.x, z0: ORIGIN.z, x1: 16000, z1: 8000 }),
  step: 8,                                  // m: the sampling grid
  levels: Object.freeze([2, 5, 10, 30, 100]),
  tol: Object.freeze({ ring: 1.2, near: 2.5, far: 6 }),   // m: Douglas-Peucker tolerance by tier
  mphM: 182.9,                              // 600 ft
  minLoopM: 60,                             // closed contours shorter than this are noise
  minLoopArea: 40000,                       // m²: a closed contour round less is a false shoal or deep (a 200 m blob)
  feather: Object.freeze({ r: 3, passes: 3, shoreM: 25, shoreRampM: 60 }),   // the field's blur (cells) where the grids meet; off within shoreM of land, full 60 m farther out
  cells: Object.freeze({ ring: 100, near: 200, far: 600 }),   // m: the sounding cell by tier (the least)
  depthCells: Object.freeze([[10, 100], [30, 200], [100, 400], [Infinity, 800]]),   // [depth m under, cell m]: a sounding's cell also grows with depth
  thin: 0.6,                                // drop a sounding nearer than this × its cell to a shallower kept one
  keepOffContourM: 30, minShoreM: 60, minDepthM: 1.5,
  ringM: 2000, nearM: 6000,
  keys: Object.freeze({ x0: 6900, z0: 900, x1: 8800, z1: 2500 }),   // the Tahoe Keys channels: the survey does not resolve them, no soundings
});
// contour-map keys past the depth levels: other lines the file carries (closed rings and open lines in world m)
export const LINE_KEYS = Object.freeze({ shore: 9000, lakes: 9001, mooringFields: 9002, dangerSandHarbor: 9003 });
export const STARTS = Object.freeze([[210, 50], [800, -910], [11800, -875], [12897, -553], [12860, -6000], [-2650, -24075], [14300, -27175]]);
const sha = (b) => createHash('sha256').update(b).digest('hex');
const startDist = (x, z) => { let d = Infinity; for (const [sx, sz] of STARTS) d = Math.min(d, Math.hypot(x - sx, z - sz)); return d; };
export const tierAt = (x, z) => { const d = startDist(x, z); return d <= SAILOR.ringM ? 0 : d <= SAILOR.nearM ? 1 : 2; };
const tolAt = (x, z) => SAILOR.tol[['ring', 'near', 'far'][tierAt(x, z)]];

// the field: depth (m, positive under the lake's surface) on the grid; land is negative
export function sampleGrid(heightAt, { box = SAILOR.box, step = SAILOR.step } = {}) {
  const w = Math.floor((box.x1 - box.x0) / step) + 1, h = Math.floor((box.z1 - box.z0) / step) + 1, g = new Float32Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) g[j * w + i] = -heightAt(box.x0 + i * step, box.z0 + j * step);
  return { w, h, g, box, step };
}

// the field feathered where the grids meet: a separable box blur (r cells, a few passes) of the depth field with land held at -3 m, mixed back
// to the raw field within shoreM of land so the shore keeps its own line. One surface at every level boundary: the seams' right-angle notches go.
export function featherField(g, w, h, dist, { r, passes, shoreM, shoreRampM } = SAILOR.feather) {
  let a = Float32Array.from(g, (v) => Math.max(v, -3)), b = new Float32Array(w * h);
  const blur = (src, dst, len, stride, lines, lstride) => {
    for (let l = 0; l < lines; l++) {
      const o = l * lstride; let s = 0;
      for (let i = -r; i <= r; i++) s += src[o + Math.min(len - 1, Math.max(0, i)) * stride];
      for (let i = 0; i < len; i++) {
        dst[o + i * stride] = s / (2 * r + 1);
        s += src[o + Math.min(len - 1, i + r + 1) * stride] - src[o + Math.max(0, i - r) * stride];
      }
    }
  };
  for (let p = 0; p < passes; p++) { blur(a, b, w, 1, h, w); blur(b, a, h, w, w, 1); }
  const out = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) { const t = Math.min(1, Math.max(0, (dist[i] - shoreM) / shoreRampM)); out[i] = g[i] + (a[i] - g[i]) * t; }
  return out;
}
const polyArea = (p) => { let s = 0; const n = p.length / 2; for (let i = 0; i < n; i++) { const j = (i + 1) % n; s += p[2 * i] * p[2 * j + 1] - p[2 * j] * p[2 * i + 1]; } return Math.abs(s) / 2; };
// Chaikin corner cutting, once (a closed ring wraps; an open line keeps its ends)
export function chaikin(p, closed) {
  const n = p.length / 2, out = [];
  if (!closed) out.push(p[0], p[1]);
  const last = closed ? n : n - 1;
  for (let i = 0; i < last; i++) {
    const j = (i + 1) % n, ax = p[2 * i], az = p[2 * i + 1], bx = p[2 * j], bz = p[2 * j + 1];
    if (closed || i > 0) out.push(0.75 * ax + 0.25 * bx, 0.75 * az + 0.25 * bz);
    if (closed || i < n - 2) out.push(0.25 * ax + 0.75 * bx, 0.25 * az + 0.75 * bz);
  }
  if (!closed) out.push(p[2 * n - 2], p[2 * n - 1]);
  return out;
}

// marching squares: the polylines of f = level (f over the grid, w × h), in grid units; { closed, pts: [x, z, …] }
export function contourLines(f, w, h, level) {
  const adj = new Map(), pos = new Map();   // edge key → the segments' other ends; edge key → [x, z]
  const lerp = (a, b) => (level - a) / (b - a);
  const edge = (i, j, side) => {   // 0 top (i,j)-(i+1,j), 1 right (i+1,j)-(i+1,j+1), 2 bottom (i,j+1)-(i+1,j+1), 3 left (i,j)-(i,j+1)
    const ei = side === 1 ? i + 1 : i, ej = side === 2 ? j + 1 : j, horiz = side === 0 || side === 2, key = (ej * w + ei) * 2 + (horiz ? 0 : 1);
    if (!pos.has(key)) {
      const a = f[ej * w + ei], b = horiz ? f[ej * w + ei + 1] : f[(ej + 1) * w + ei], t = lerp(a, b);
      pos.set(key, horiz ? [ei + t, ej] : [ei, ej + t]);
    }
    return key;
  };
  const link = (a, b) => { (adj.get(a) ?? adj.set(a, []).get(a)).push(b); (adj.get(b) ?? adj.set(b, []).get(b)).push(a); };
  for (let j = 0; j < h - 1; j++) for (let i = 0; i < w - 1; i++) {
    const a = f[j * w + i], b = f[j * w + i + 1], c = f[(j + 1) * w + i + 1], d = f[(j + 1) * w + i];
    const m = (a >= level ? 1 : 0) | (b >= level ? 2 : 0) | (c >= level ? 4 : 0) | (d >= level ? 8 : 0);
    if (m === 0 || m === 15) continue;
    const T = () => edge(i, j, 0), Rr = () => edge(i, j, 1), B = () => edge(i, j, 2), L = () => edge(i, j, 3);
    switch (m) {
      case 1: case 14: link(L(), T()); break;
      case 2: case 13: link(T(), Rr()); break;
      case 3: case 12: link(L(), Rr()); break;
      case 4: case 11: link(Rr(), B()); break;
      case 6: case 9: link(T(), B()); break;
      case 7: case 8: link(L(), B()); break;
      case 5: case 10: {   // a saddle: the cell's mean picks which way the lines join
        const hi = (a + b + c + d) / 4 >= level;
        if ((m === 5) === hi) { link(L(), B()); link(T(), Rr()); } else { link(L(), T()); link(Rr(), B()); }
        break;
      }
      default: break;
    }
  }
  const seen = new Set(), out = [];
  const trace = (start) => {
    const keys = [start]; seen.add(start);
    let prev = -1, cur = start, closed = false;
    for (;;) {
      const nx = adj.get(cur).find((k) => k !== prev && !(seen.has(k) && k !== start));
      if (nx === undefined) break;
      if (nx === start && keys.length > 2) { closed = true; break; }
      if (seen.has(nx)) break;
      seen.add(nx); keys.push(nx); prev = cur; cur = nx;
    }
    return { keys, closed };
  };
  // open lines first (their ends have one neighbour), then the loops
  const ends = [...adj.keys()].filter((k) => adj.get(k).length === 1);
  const lines = [];
  for (const e of ends) if (!seen.has(e)) {
    const { keys } = trace(e);
    lines.push({ closed: false, keys });
  }
  for (const k of adj.keys()) if (!seen.has(k)) { const { keys, closed } = trace(k); lines.push({ closed, keys: closed ? [...keys, keys[0]] : keys }); }
  for (const L of lines) {
    const pts = []; for (const k of L.keys) pts.push(...pos.get(k));
    out.push({ closed: L.closed, pts });
  }
  return out;
}

// Douglas-Peucker with a tolerance that depends on where the farthest point lies (m; tol(x, z) over world points)
export function simplify(pts, tol) {
  const n = pts.length / 2, keep = new Uint8Array(n);
  keep[0] = keep[n - 1] = 1;
  const stack = [[0, n - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    if (b <= a + 1) continue;
    const ax = pts[2 * a], az = pts[2 * a + 1], dx = pts[2 * b] - ax, dz = pts[2 * b + 1] - az, L2 = dx * dx + dz * dz;
    let best = -1, bi = -1;
    for (let i = a + 1; i < b; i++) {
      const px = pts[2 * i] - ax, pz = pts[2 * i + 1] - az;
      const t = L2 > 0 ? Math.max(0, Math.min(1, (px * dx + pz * dz) / L2)) : 0, d = Math.hypot(px - dx * t, pz - dz * t);
      const e = d - tol(pts[2 * i], pts[2 * i + 1]);
      if (e > best) { best = e; bi = i; }
    }
    if (best > 0) { keep[bi] = 1; stack.push([a, bi], [bi, b]); }
  }
  const out = [];
  for (let i = 0; i < n; i++) if (keep[i]) out.push(pts[2 * i], pts[2 * i + 1]);
  return out;
}
const polyLen = (p) => { let s = 0; for (let i = 2; i < p.length; i += 2) s += Math.hypot(p[i] - p[i - 2], p[i + 1] - p[i - 1]); return s; };
// grid lines → world metres (whole), simplified, noise loops dropped
const inRing = (p, x, z) => { let c = false; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c; return c; };
// holds: islands, each a list of world points; a small closed ring round every point of one is its shelf, kept whatever its area
export function worldLines(lines, { box, step }, tol, minLoop = SAILOR.minLoopM, { minArea = 0, smooth = false, holds = [] } = {}) {
  const out = [];
  for (const L of lines) {
    const p = []; for (let i = 0; i < L.pts.length; i += 2) p.push(box.x0 + L.pts[i] * step, box.z0 + L.pts[i + 1] * step);
    if (L.closed && (polyLen(p) < minLoop || polyArea(p) < minArea) && !(holds.length && polyLen(p) >= minLoop && holds.some((q) => q.every(([x, z]) => inRing(p, x, z))))) continue;
    if (!L.closed && polyLen(p) < 24) continue;
    let s = simplify(p, tol);
    if (smooth && s.length >= 8) {
      if (L.closed) s = s.slice(0, -2);   // the ring's repeated end point
      s = chaikin(chaikin(s, L.closed), L.closed);
      if (L.closed) s.push(s[0], s[1]);
      s = simplify(s, () => 0.7);
    }
    const r = [];
    for (let i = 0; i < s.length; i += 2) {
      const x = Math.round(s[i]), z = Math.round(s[i + 1]);
      if (r.length && r[r.length - 2] === x && r[r.length - 1] === z) continue;
      r.push(x, z);
    }
    if (r.length >= 4) out.push({ closed: L.closed, pts: r });
  }
  return out;
}


// ---- lines that are not depth contours: the shore near the starts, inland lakes, mooring fields, Sand Harbor's danger line ----
// a field of influence round points: f = dilate − distance to the nearest point, on a local grid; its zero line is the outline round each cluster
export function pointOutlines(pts, { dilateM, linkM = 150, minPoints = 4, step = 15, tol = 3, minArea = 0 }) {
  const cell = linkM, hash = new Map(), key = (x, z) => `${Math.floor(x / cell)},${Math.floor(z / cell)}`;
  pts.forEach((p, i) => { const k = key(p[0], p[1]); (hash.get(k) ?? hash.set(k, []).get(k)).push(i); });
  const comp = new Int32Array(pts.length).fill(-1); let nc = 0;
  for (let i = 0; i < pts.length; i++) {
    if (comp[i] >= 0) continue;
    const stack = [i]; comp[i] = nc;
    while (stack.length) {
      const a = stack.pop(), gx = Math.floor(pts[a][0] / cell), gz = Math.floor(pts[a][1] / cell);
      for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (const b of hash.get(`${gx + dx},${gz + dz}`) ?? []) if (comp[b] < 0 && Math.hypot(pts[a][0] - pts[b][0], pts[a][1] - pts[b][1]) <= linkM) { comp[b] = nc; stack.push(b); }
    }
    nc++;
  }
  const out = [];
  for (let c = 0; c < nc; c++) {
    const P = pts.filter((_, i) => comp[i] === c);
    if (P.length < minPoints) continue;
    const m = dilateM + 2 * step, x0 = Math.min(...P.map((p) => p[0])) - m, z0 = Math.min(...P.map((p) => p[1])) - m, x1 = Math.max(...P.map((p) => p[0])) + m, z1 = Math.max(...P.map((p) => p[1])) + m;
    const w = Math.ceil((x1 - x0) / step) + 1, h = Math.ceil((z1 - z0) / step) + 1, f = new Float32Array(w * h).fill(-dilateM), r = Math.ceil(dilateM / step);
    for (const [px, pz] of P) {
      const ci = Math.round((px - x0) / step), cj = Math.round((pz - z0) / step);
      for (let j = Math.max(0, cj - r); j <= Math.min(h - 1, cj + r); j++) for (let i = Math.max(0, ci - r); i <= Math.min(w - 1, ci + r); i++) {
        const d = Math.hypot(x0 + i * step - px, z0 + j * step - pz); if (dilateM - d > f[j * w + i]) f[j * w + i] = dilateM - d;
      }
    }
    out.push(...worldLines(contourLines(f, w, h, 0), { box: { x0, z0 }, step }, () => tol, 0, { minArea, smooth: true }));
  }
  return out;
}
// the parts of lines (open polylines) within maxD m of a start
export function clipToStarts(lines, maxD) {
  const out = [];
  for (const L of lines) {
    let cur = [];
    for (let i = 0; i < L.pts.length; i += 2) {
      if (startDist(L.pts[i], L.pts[i + 1]) <= maxD) cur.push(L.pts[i], L.pts[i + 1]);
      else { if (cur.length >= 8) out.push({ closed: false, pts: cur }); cur = []; }
    }
    if (cur.length >= 8) out.push({ closed: false, pts: cur });
  }
  return out;
}
// still inland water (NLCD's pond class 10: Fallen Leaf, Cascade, the small lakes) inside the chart's extent, as rings from the cover grid
export function inlandLakes(cover, heightAt, { box = { x0: -8000, z0: -35600, x1: 16600, z1: 9600 }, step = 24, minArea = 40000 } = {}) {
  const w = Math.floor((box.x1 - box.x0) / step) + 1, h = Math.floor((box.z1 - box.z0) / step) + 1, f = new Float32Array(w * h), c = new Float32Array(11);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { cover(box.x0 + i * step, box.z0 + j * step, c); f[j * w + i] = c[10] - 0.5; }
  return worldLines(contourLines(f, w, h, 0), { box, step }, () => 5, 0, { minArea, smooth: true })
    .filter((L) => { if (!L.closed) return false; const hs = []; for (let i = 0; i < L.pts.length; i += 2) hs.push(heightAt(L.pts[i], L.pts[i + 1])); hs.sort((a, b) => a - b); return hs[hs.length >> 1] > 3; });   // a still surface above the lake: not Tahoe's own shelf
}

// the distance (m) to the nearest land cell (f < 0 on the grid): Felzenszwalb's exact transform
export function landDistance(f, w, h, step) {
  const BIG = 1e10, d = new Float32Array(w * h), n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), c = new Float64Array(n);
  for (let i = 0; i < w * h; i++) d[i] = f[i] < 0 ? 0 : BIG;
  const pass = (len, get, set) => {
    for (let q = 0; q < len; q++) c[q] = get(q);
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    const cut = (q, p) => ((c[q] + q * q) - (c[p] + p * p)) / (2 * q - 2 * p);
    for (let q = 1; q < len; q++) {
      let s = cut(q, v[k]);
      while (s <= z[k]) { k--; s = cut(q, v[k]); }
      k++; v[k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    k = 0;
    for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; const p = v[k]; set(q, (q - p) * (q - p) + c[p]); }
  };
  for (let i = 0; i < w; i++) pass(h, (j) => d[j * w + i], (j, val) => { d[j * w + i] = val; });
  for (let j = 0; j < h; j++) pass(w, (i) => d[j * w + i], (i, val) => { d[j * w + i] = val; });
  for (let i = 0; i < w * h; i++) d[i] = Math.sqrt(d[i]) * step;
  return d;
}

// the soundings: the shallowest point in each cell, kept off every contour and the shore. A cell grows with depth (a chart sounds the
// shoals close and the deep sparsely: 100 m under 10 m of water, 200 to 30, 400 to 100, 800 past), and never under the tier's own cell
// (ring 100, near 200, far 600). Ties break on a hash, not the scan's rows. Then thinned: none within 0.6 cells of a shallower one.
export function soundings({ g, w, h, box, step }, dist, bay) {
  const K = SAILOR.keys, hash = (x, z) => Math.imul(Math.imul((x / step) | 0, 73856093) ^ Math.imul((z / step) | 0, 19349663), 83492791) >>> 0;
  const classes = SAILOR.depthCells.map(([under, cell]) => ({ under, cell, best: new Map() }));
  for (let j = 1; j < h - 1; j++) {
    const z = box.z0 + j * step;
    for (let i = 1; i < w - 1; i++) {
      const x = box.x0 + i * step, d = g[j * w + i];
      if (d < SAILOR.minDepthM || dist[j * w + i] < SAILOR.minShoreM) continue;
      if (x > K.x0 && x < K.x1 && z > K.z0 && z < K.z1) continue;
      const gx = (g[j * w + i + 1] - g[j * w + i - 1]) / (2 * step), gz = (g[(j + 1) * w + i] - g[(j - 1) * w + i]) / (2 * step), gr = Math.max(Math.hypot(gx, gz), 1e-4);
      if (SAILOR.levels.some((L) => Math.abs(d - L) / gr < SAILOR.keepOffContourM)) continue;
      const tier = tierAt(x, z), c = classes.find((q) => d < q.under), cell = Math.max(c.cell, SAILOR.cells[['ring', 'near', 'far'][tier]]);
      const key = `${cell}|${Math.floor((z - box.z0) / cell)},${Math.floor((x - box.x0) / cell)}`, cur = c.best.get(key), hs = hash(x, z);
      if (!cur || d < cur.d - 0.05 || (Math.abs(d - cur.d) <= 0.05 && hs < cur.hs)) c.best.set(key, { x, z, d, tier, cell, hs });
    }
  }
  const all = classes.flatMap((c) => [...c.best.values()]).sort((a, b) => a.d - b.d || a.hs - b.hs), kept = [], grid = new Map(), G = 200;
  for (const s of all) {   // shallow first: a deeper one too near a kept shallower one goes
    const gx = Math.floor(s.x / G), gz = Math.floor(s.z / G), r = Math.ceil((SAILOR.thin * s.cell) / G);
    let near = false;
    for (let a = -r; a <= r && !near; a++) for (let b = -r; b <= r && !near; b++) for (const q of grid.get(`${gx + a},${gz + b}`) ?? []) if (Math.hypot(q.x - s.x, q.z - s.z) < SAILOR.thin * Math.min(s.cell, q.cell)) { near = true; break; }
    if (near) continue;
    kept.push(s); const k = `${gx},${gz}`; (grid.get(k) ?? grid.set(k, []).get(k)).push(s);
  }
  return kept.map((s) => ({ tier: s.tier, x: Math.round(s.x), z: Math.round(s.z), dm: s.d < 10 ? Math.round(s.d * 10) : Math.round(s.d) * 10, must: false })).sort((a, b) => a.z - b.z || a.x - b.x);
}

// the water of Emerald Bay inside its mouth: a flood from Fannette's lee over the water cells, walled by the mouth's line. Returns a
// Uint8Array (1 inside); throws if the wall leaks
export function bayMask({ g, w, h, box, step }, a, b, seed = [210, 50], maxCells = 400000) {
  const wall = new Uint8Array(w * h), len = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.ceil(len / (step / 2));
  for (let k = 0; k <= n; k++) {
    const x = a[0] + ((b[0] - a[0]) * k) / n, z = a[1] + ((b[1] - a[1]) * k) / n, i = Math.round((x - box.x0) / step), j = Math.round((z - box.z0) / step);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) wall[(j + dj) * w + i + di] = 1;
  }
  const mask = new Uint8Array(w * h), q = [Math.round((seed[1] - box.z0) / step) * w + Math.round((seed[0] - box.x0) / step)];
  mask[q[0]] = 1;
  for (let head = 0; head < q.length; head++) {
    const c = q[head], i = c % w, j = (c - i) / w;
    for (const nb of [c - 1, c + 1, c - w, c + w]) {
      if (nb < 0 || nb >= w * h || mask[nb] || wall[nb] || g[nb] < 0) continue;
      if ((nb === c - 1 && i === 0) || (nb === c + 1 && i === w - 1)) continue;
      mask[nb] = 1; q.push(nb);
    }
    if (q.length > maxCells) throw new Error('sailor bake: the bay mask leaked past the mouth');
  }
  return mask;
}

// the 5 mph line: 182.9 m off every shore, every cell of Emerald Bay inside it
export function mphLines(grid, dist, bay) {
  const { w, h } = grid, f = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) f[i] = bay[i] ? 0 : dist[i];
  const raw = contourLines(f, w, h, SAILOR.mphM);
  return worldLines(raw, grid, (x, z) => SAILOR.tol[['ring', 'near', 'far'][tierAt(x, z)]], 150);
}

// hazards from the bed (the chart's rule: a high point under 2 m with 4 m or more within 40 m, 60 m or more off the shore line,
// at least 100 m²): { kind 0 under water, 1 awash, x, z }
export function bedHazards({ g, w, h, box, step }, dist) {
  const shoal = (k) => g[k] > 0.05 && g[k] < 2 && dist[k] >= 60, seen = new Uint8Array(w * h), out = [], r = Math.ceil(40 / step);
  for (let s = 0; s < w * h; s++) {
    if (seen[s] || !shoal(s)) continue;
    const comp = [s]; seen[s] = 1;
    for (let head = 0; head < comp.length; head++) {
      const c = comp[head], i = c % w;
      for (const nb of [i > 0 ? c - 1 : -1, i < w - 1 ? c + 1 : -1, c - w, c + w]) if (nb >= 0 && nb < w * h && !seen[nb] && shoal(nb)) { seen[nb] = 1; comp.push(nb); }
    }
    if (comp.length * step * step < 100 || comp.length > 4000) continue;
    let best = comp[0], i0 = Infinity, i1 = -1, j0 = Infinity, j1 = -1;
    for (const c of comp) { if (g[c] < g[best]) best = c; const i = c % w, j = (c - i) / w; i0 = Math.min(i0, i); i1 = Math.max(i1, i); j0 = Math.min(j0, j); j1 = Math.max(j1, j); }
    let deep = false;
    for (let j = Math.max(0, j0 - r); j <= Math.min(h - 1, j1 + r) && !deep; j++) for (let i = Math.max(0, i0 - r); i <= Math.min(w - 1, i1 + r); i++) if (g[j * w + i] >= 4) { deep = true; break; }
    if (!deep) continue;
    const bi = best % w, bj = (best - bi) / w;
    out.push({ kind: g[best] < 0.3 ? 1 : 0, x: Math.round(box.x0 + bi * step), z: Math.round(box.z0 + bj * step), rule: 'bed' });
  }
  return out;
}

// Emerald Bay's mouth for the 5 mph rule: a line from the west shore across the bar to the east spit's tip (world m)
export const MOUTH = Object.freeze([[1250, -1280], [1835, -1250]]);
const readJson = (p) => JSON.parse(readFileSync(resolve(ROOT, p), 'utf8'));
const MOORING_FILES = ['data/geo/south-moorings.json', 'data/geo/tahoe-city-moorings.json', 'data/geo/zephyr-moorings.json'];

// the whole bake: { data (for encodeSailor), report }
export async function bakeSailor() {
  const sampler = await sheetSampler(), heightAt = sampler.height;
  const { lonLatToWorld } = await import('../src/sim/geo.js');
  const { CHANNEL } = await import('../v2/terrain/channel.js');
  const grid = sampleGrid(heightAt), { w, h, g } = grid;
  const dist = landDistance(g, w, h, grid.step);
  const wl = (lat, lon) => lonLatToWorld(lon, lat);
  const mouth = MOUTH;
  const bay = bayMask(grid, mouth[0], mouth[1]);
  const contours = new Map();
  const fg = featherField(g, w, h, dist);
  // an island is a closed land loop of the shore line at least 4,000 m² round; its shelf rings stay whatever their area
  const holds = []; for (const L of contourLines(g, w, h, 0)) { if (!L.closed) continue; const q = []; for (let i = 0; i < L.pts.length; i += 2) q.push(grid.box.x0 + L.pts[i] * grid.step, grid.box.z0 + L.pts[i + 1] * grid.step); if (polyArea(q) >= 4000 && polyArea(q) < 400000) holds.push(q.flatMap((v, i) => (i % 2 ? [] : [[v, q[i + 1]]]))); }
  // the bed's shelf is flat in places (the same profile along a run of rows): a 5 m line on it is a ruler-straight run with a square corner. The shelf
  // levels (2, 5 m) are traced on the field plus a soft deterministic wobble of 0.3 m (value noise, 200 m and 90 m waves), a hand-drawn generalisation
  const fw = Float32Array.from(fg), hash = (i, j) => { let n = (i * 374761393 + j * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967295; };
  const vnoise = (x, z, wl) => { const gx = x / wl, gz = z / wl, i = Math.floor(gx), j = Math.floor(gz), fx = gx - i, fz = gz - j, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz), a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1); return (a + (b - a) * sx) * (1 - sz) + (c + (d - c) * sx) * sz - 0.5; };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = grid.box.x0 + i * grid.step, z = grid.box.z0 + j * grid.step; if (fw[j * w + i] > 0 && fw[j * w + i] < 12) fw[j * w + i] += 0.3 * (vnoise(x, z, 200) * 1.2 + vnoise(x + 7000, z + 3000, 90) * 0.8); }
  for (const L of SAILOR.levels) contours.set(L, worldLines(contourLines(L <= 5 ? fw : fg, w, h, L), grid, tolAt, SAILOR.minLoopM, { minArea: SAILOR.minLoopArea, smooth: true, holds }));
  const shore = clipToStarts(worldLines(contourLines(g, w, h, 0), grid, (x, z) => (tierAt(x, z) === 0 ? 1.2 : 2.5), SAILOR.minLoopM, { smooth: true, minArea: 1500 }), SAILOR.nearM + 400);
  contours.set(LINE_KEYS.shore, shore);
  const lakes = inlandLakes(sampler.cover, heightAt);
  contours.set(LINE_KEYS.lakes, lakes);
  const mph = mphLines(grid, dist, bay);
  const snd = soundings(grid, dist, bay);
  // the sill's least depth: the channel's axis where it crosses the bar (nearest the mouth line's middle), forced
  const mid = [(MOUTH[0][0] + MOUTH[1][0]) / 2, (MOUTH[0][1] + MOUTH[1][1]) / 2];
  let sill = { d: Infinity, x: 0, z: 0, off: Infinity };
  for (let k = 1; k < CHANNEL.pts.length; k++) {
    const [ax, az] = CHANNEL.pts[k - 1], [bx, bz] = CHANNEL.pts[k], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 2);
    for (let q = 0; q <= n; q++) { const x = ax + ((bx - ax) * q) / n, z = az + ((bz - az) * q) / n, off = Math.hypot(x - mid[0], z - mid[1]); if (off < sill.off) sill = { d: -heightAt(x, z), x, z, off }; }
  }
  snd.push({ tier: 0, x: Math.round(sill.x), z: Math.round(sill.z), dm: Math.round(sill.d * 10), must: true });
  snd.sort((a, b) => a.z - b.z || a.x - b.x);
  // hazards: the bed rule, OSM rock nodes in the water, Sand Harbor's boulders in the water, the OSM wreck
  const hazards = bedHazards(grid, dist);
  const sea = readJson('data/geo/tahoe-seamarks.json');
  const depthAt = (x, z) => -heightAt(x, z);
  for (const [lat, lon] of sea.rocks) { const [x, z] = wl(lat, lon); if (depthAt(x, z) > 0.05) hazards.push({ kind: depthAt(x, z) < 0.3 ? 1 : 0, x: Math.round(x), z: Math.round(z), rule: 'osm-rock' }); }
  const { BOULDERS } = await import('../v2/render/places/sandHarborBoulders.js');
  // Sand Harbor's boulders: one dotted danger line round the field, and a few symbols inside (one a 40 m, the awash first)
  const stones = BOULDERS.filter(([, y, , r]) => y - r <= 0.2).map(([x, y, z, r]) => ({ x, z, top: y + r })).sort((a, b) => b.top - a.top);
  const shown = [];
  for (const q of stones) if (!shown.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < 40)) shown.push(q);
  for (const c of shown) hazards.push({ kind: c.top > -0.1 ? 1 : 0, x: Math.round(c.x), z: Math.round(c.z), rule: 'boulder' });
  contours.set(LINE_KEYS.dangerSandHarbor, pointOutlines(stones.map((q) => [q.x, q.z]), { dilateM: 45, linkM: 160, minPoints: 5, step: 10, tol: 2.5, minArea: 800 }));
  for (const [lat, lon] of sea.wrecks) { const [x, z] = wl(lat, lon); hazards.push({ kind: 2, x: Math.round(x), z: Math.round(z), rule: 'osm-wreck' }); }
  // marks: OSM laterals and warning buoys; Emerald Bay's own entrance buoys are the game's marks (the chart's points), not repeated
  const marks = [];
  for (const [lat, lon, kind, colour, lit] of sea.marks) {
    const [x, z] = wl(lat, lon);
    if (Math.hypot(x - 1500, z + 1150) < 400) continue;
    marks.push({ kind, x: Math.round(x), z: Math.round(z), green: colour === 'green', lit: !!lit, poi: false });
  }
  // moorings: TRPA's survey near the starts, Boat Camp's balls (the game's own field)
  const moorings = [];
  for (const f of MOORING_FILES) for (const [lat, lon] of readJson(f).points) { const [x, z] = wl(lat, lon); moorings.push([Math.round(x), Math.round(z)]); }
  const mo = readJson('v2/sim/moorings.json');
  for (const F of mo.waters['tahoe-emerald'].fields) for (const [x, z] of F.balls) moorings.push([Math.round(x), Math.round(z)]);
  moorings.sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  contours.set(LINE_KEYS.mooringFields, pointOutlines(moorings, { dilateM: 60, linkM: 150, minPoints: 6, step: 15, tol: 3, minArea: 3000 }));
  const data = { contours, mph, soundings: snd, marks, moorings, hazards };
  const bytes = encodeSailor(data);
  const count = (L) => L.reduce((s, l) => s + l.pts.length / 2, 0);
  const report = {
    contourPts: Object.fromEntries([...contours].map(([k, v]) => [k, { lines: v.length, pts: count(v) }])), mph: { lines: mph.length, pts: count(mph) },
    soundings: snd.length, tiers: [0, 1, 2].map((t) => snd.filter((s) => s.tier === t).length), marks: marks.length, moorings: moorings.length,
    hazards: hazards.map((x) => `${x.rule}:${x.kind}`).reduce((a, k) => ((a[k] = (a[k] ?? 0) + 1), a), {}), sill, bayCells: bay.reduce((s, v) => s + v, 0),
    bytes: bytes.length, gzip: gzipSync(bytes, { level: 9 }).length,
  };
  return { data, bytes, report };
}
export const dataText = (bytes, report) => `// The sailor layers' data file (tools/v2-chart-sailor-bake.mjs → v2/assets/chart/sailor.bin; format: sailorCodec.js). Do not edit by hand.
// sha: the file's sha-256; bytes: its size; gzip: its gzipped size; counts: what it holds.
export const SAILOR_BAKE = ${JSON.stringify({ sha: sha(bytes), bytes: bytes.length, gzip: report.gzip, counts: { contours: report.contourPts, mph: report.mph, soundings: report.soundings, marks: report.marks, moorings: report.moorings, hazards: report.hazards } })};
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { bytes, report } = await bakeSailor();
  if (process.argv.includes('--check')) {
    const stale = !(await import('node:fs')).existsSync(BIN) || sha(readFileSync(BIN)) !== sha(bytes) || readFileSync(DATA, 'utf8') !== dataText(bytes, report);
    console.log(stale ? 'sailor bake: STALE' : 'sailor bake: ok');
    process.exit(stale ? 1 : 0);
  }
  writeFileSync(BIN, bytes); writeFileSync(DATA, dataText(bytes, report));
  console.log(JSON.stringify(report, null, 1));
}
