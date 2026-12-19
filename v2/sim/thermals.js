// The glider's thermals: house thermals on sunlit spurs, Allen's updraft profile, life on real seconds. Pure and seeded:
// a thermal is a function of (seed, cell, cycle, pins, hour, real time), so every reader gets the same air on any machine.
//   const th = createThermals({ seed, height, anchors });   height(x, z): m above the lake; anchors: [[x, z], …] (permanent)
//   th.near(x, z, r, tReal, hour, sun, env, out) → n     fills out[0..n) from a fixed pool: anchors, then pins, then cells
//   th.pin({ x, z, tReal, minLifeS, width }) → id;  th.pinSource(id) → { x, z } its source;  th.unpin(id);  th.clearPins()
//   th.cell(i, j) → the memoised heat cell or null (memoMax cells kept, the least recently read dropped);  th.stats → { cells, memoHits, visited } (work counts)
//   allenW(t, x, y, z, areaM2?) → m/s   the vertical air of one thermal record at a point (Allen 2006, as his Appendix B codes it)
//   dayCurve(hour), heat(row, sun), zTopAt(t, tReal)
// sun: { x, y, z, elevDeg } (unit vector, y up). env: { windAt(x, z) → { vx, vz } (the surface wind: a thermal's wind break and lean
// are its own source's, so a column keeps its shape wherever the wing reads it from), shade(x, y, z) → 0..1 (1 = sunlit),
// rainAt(x, z) → 0..1, ceilM, drift(id) → { x, z } (a pin's drift so far, m) } (one object per frame).
// The basin is cut into 500 m cells; a land cell holds one source on its proudest, best-heating inner lattice point (sources
// stay 250 m or more apart). A source fires in a per-cell cycle of 1,500–2,100 s with a chance set by its noon heating; a
// life is 300–1,200 s with 60 s fades and at least 120 s between lives. Existence runs on real seconds; strength follows
// the day clock and the sun on the slope live (w* = wPeak · day · heat · wind break · storm · amp). A young thermal grows
// from the ground up over 120 s; in its fade-out the bubble lets go from the bottom and drifts downwind. The column leans
// downwind as it rises; its lift fades out over the last 150 m under the ceiling (1,100 m above the lake: the far ground holds to
// about there), where a pilot tops out softly, and a source under 300 m from it never fires. A pin replaces a cell's thermal with a known one (the launch's): born at full amplitude, a long life
// and a strength floor while the sun is 3° up; its shape stays Allen's. A house thermal's column stands over its source and
// leans; the pin's column drifts with the air (env.drift: the flight integrates it), as a real thermal drifts, so a wing
// circling in the air mass stays in it (a column that only leans is left behind by a circling wing in any wind of a few m/s).
import { mulberry32 } from '../../src/sim/core/rng.js';
import { smooth, clamp01 } from '../../src/sim/core/math.js';

export const THERMALS = Object.freeze({
  cellM: 500, lattice: 125, minH: 15, landMin: 13,
  cycleS: [1500, 2100], lifeS: [300, 1200], fadeS: 60, gapS: 120, birthS: 120,
  pFire: [0.35, 0.5],                          // p = a + b · noon heating
  wPeak: 3.0, ziLo: 500, ziHi: 1400, ceilM: 1100, ceilFadeM: 150, minDepthM: 300,
  trigger: [9.75, 11.25], dusk: [16.5, 20.0],
  windBreak: { from: 7, to: 13, cut: 0.6 },
  lean: { max: 0.5, atMs: 8 }, releaseDrift: 0.8,
  pin: { lifeS: 900, w: [4.0, 5.0], elevDeg: [3, 15], zi: 900, max: 4, floorQ: 0.2 },   // floorQ: under this share of zi the pin keeps that height's width and strength
  cover: { rock: 1.0, alpine: 0.9, open: 0.7, forest: 0.55, snow: 0.2, steep: 1.0, openSteep: 0.12, openH: 60 },
  snowMsl: 3000, northDrop: 300, treelineMsl: 2900, lakeMsl: 1897.89,
  noonElevDeg: 73.8,
  memoMax: 4096, pool: 16,
});

// Appendix B's shape rows: r1/r2 midpoints pick the row; k4 is the code's column 4
const SHAPE_R = [0.14, 0.25, 0.36, 0.47, 0.58, 0.69, 0.80];
const K = [
  [1.5352, 2.5826, -0.0113, -0.1950], [1.5265, 3.6054, -0.0176, -0.1265], [1.4866, 4.8356, -0.0320, -0.0818],
  [1.2042, 7.7904, 0.0848, -0.0445], [0.8816, 13.9720, 0.3404, -0.0216], [0.7067, 23.9940, 0.5689, -0.0099],
  [0.6189, 42.7965, 0.7157, -0.0033],
];

export function dayCurve(hour, T = THERMALS) {
  return smooth(T.trigger[0], T.trigger[1], hour) * (1 - smooth(T.dusk[0], T.dusk[1], hour));
}

export const heat = (row, sun, T = THERMALS) =>
  (row.k * Math.max(0, row.nx * sun.x + row.ny * sun.y + row.nz * sun.z)) / Math.sin((T.noonElevDeg * Math.PI) / 180);

// how far up a thermal's lift reaches now: a young one grows from the ground over birthS; a pin is born full
export function zTopAt(t, tReal, T = THERMALS) {
  return t.kind === 'launch' || t.kind === 'anchor' ? t.zi : t.zi * smooth(t.born - T.fadeS, t.born + T.birthS, tReal);
}

// Allen 2006: the updraft at height y and radius r from the leaning core; the ring is sink only and scales with the mean,
// and outside r1 the profile stretches to meet the environment sink (Eq. 21 with one updraft in areaM2)
export function allenW(t, x, y, z, areaM2 = THERMALS.cellM * THERMALS.cellM) {
  const zt = y - t.sy;
  if (!(zt > 0) || !(t.wStar > 0)) return 0;
  const q = zt / t.zi;
  if (q >= 1 || zt > t.zTop || zt < t.zRel) return 0;
  const cx = t.cx + t.leanX * zt, cz = t.cz + t.leanZ * zt;
  const r = Math.hypot(x - cx, z - cz);
  const qs = Math.max(q, t.floorQ ?? 0), q3 = Math.cbrt(qs);   // the launch pin's floor: as wide and strong low down as at floorQ
  const wb = t.wStar * q3 * (1 - 1.1 * qs);
  // A broader source has a proportionally larger area of compensating
  // sink. Scale the catchment too so the updraft area fraction is stable.
  // The plume spreads aloft. Keep its original footprint on approach.
  const width = t.width > 1 ? 1 + (t.width - 1) * smooth(100, 350, zt) : 1;
  areaM2 *= width * width;
  const r2 = width * Math.max(10, 0.102 * q3 * (1 - 0.25 * qs) * t.zi);
  const r1 = r2 < 600 ? r2 * (0.0011 * r2 + 0.14) : 0.8 * r2;
  const swd = qs > 0.5 && qs <= 0.9 ? 2.5 * (qs - 0.5) : 0;
  const At = Math.PI * r2 * r2;
  const we = Math.min(0, -(At * wb * (1 - swd)) / (areaM2 - At));
  const rr = r / r2;
  if (rr > 2.2) return we;
  const wp = (3 * wb * (r2 * r2 * r2 - r2 * r2 * r1)) / (r2 * r2 * r2 - r1 * r1 * r1);
  const k = r1 / r2;
  let i = 0;
  while (i < 6 && k >= 0.5 * (SHAPE_R[i] + SHAPE_R[i + 1])) i++;
  const [k1, k2, k3, k4] = K[i];
  const ws = Math.max(0, 1 / (1 + Math.pow(k1 * Math.abs(rr + k3), k2)) + k4 * rr);
  const w1 = r > r1 && rr < 2 ? (Math.PI / 6) * Math.sin(Math.PI * rr) : 0;
  const w2 = wp * ws + Math.min(0, swd * w1) * wb;
  const w = r <= r1 ? w2 : w2 * (1 - we / wp) + we;
  return w > 0 && t.ceil != null ? w * (1 - smooth(t.ceil - THERMALS.ceilFadeM, t.ceil, y)) : w;   // the lift fades out under the ceiling
}

// a stateless 32-bit seed per (cell, cycle)
function cellSeed(i, j, c, seed) {
  let h = Math.imul(i | 0, 0x27d4eb2d) ^ Math.imul(j | 0, 0x165667b1) ^ Math.imul(c | 0, 0x9e3779b1) ^ Math.imul(seed | 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}

export function createThermals({ seed = 1, height, anchors = [], T = THERMALS }) {
  const memo = new Map(), stats = { cells: 0, memoHits: 0, visited: 0 };
  const pins = [];
  const pool = Array.from({ length: T.pool }, () => ({}));
  const C = T.cover, step = T.lattice, n = T.cellM / step + 1;   // a 5 × 5 lattice over the cell
  const hs = new Float64Array(n * n);
  const sinNoon = Math.sin((T.noonElevDeg * Math.PI) / 180), cosNoon = Math.cos((T.noonElevDeg * Math.PI) / 180);

  // the heating weight of a point from its height, slope and facing (forest below the treeline, rock above it and on steep
  // faces, snow over the map day's snow line, open ground on gentle low land)
  function coverK(h, nx, nz, steep) {
    if (steep >= C.steep) return C.rock;
    const msl = h + T.lakeMsl, north = -nz > Math.abs(nx) && steep > 0.05;
    if (msl > T.snowMsl - (north ? T.northDrop : 0)) return C.snow;
    if (msl > T.treelineMsl) return C.alpine;
    if (steep < C.openSteep && h < C.openH) return C.open;
    return C.forest;
  }
  function pointRow(x, z, h, spur) {
    const gx = (height(x + step, z) - height(x - step, z)) / (2 * step), gz = (height(x, z + step) - height(x, z - step)) / (2 * step);
    const l = Math.hypot(gx, 1, gz), nx = -gx / l, ny = 1 / l, nz = -gz / l, steep = Math.hypot(gx, gz);
    const k = coverK(h, nx, nz, steep);
    const hmax = (k * Math.max(0, ny * sinNoon + nz * cosNoon)) / sinNoon;   // the noon sun stands due south
    return { sx: x, sz: z, sy: h, nx, ny, nz, k, hmax, score: k * (0.6 + 0.4 * spur) };
  }
  function cell(i, j) {
    const key = i * 65536 + j;
    // least recently read first out: a hit moves to the end, a full memo drops its oldest cell, so a wing's sky scan (lives) keeps
    // its window and computes only the cells it newly reaches
    if (memo.has(key)) { stats.memoHits++; const r = memo.get(key); memo.delete(key); memo.set(key, r); return r; }
    if (memo.size >= T.memoMax) memo.delete(memo.keys().next().value);
    const x0 = i * T.cellM, z0 = j * T.cellM;
    let land = 0;
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const h = height(x0 + a * step, z0 + b * step); hs[b * n + a] = h; if (h >= T.minH) land++; }
    let row = null;
    if (land >= T.landMin) {
      for (let b = 1; b < n - 1; b++) for (let a = 1; a < n - 1; a++) {
        const h = hs[b * n + a];
        if (h < T.minH) continue;
        const mean = (hs[b * n + a - 1] + hs[b * n + a + 1] + hs[(b - 1) * n + a] + hs[(b + 1) * n + a]) / 4;
        const p = pointRow(x0 + a * step, z0 + b * step, h, clamp01((h - mean) / 40));
        if (!row || p.score > row.score) row = p;
      }
    }
    if (row) {
      const r = mulberry32(cellSeed(i, j, -1, seed));
      row.period = T.cycleS[0] + r() * (T.cycleS[1] - T.cycleS[0]);
      row.phase = r() * row.period;
    }
    memo.set(key, row); stats.cells++;
    return row;
  }
  // the house thermal's life in the cycle holding tReal (or in cycle c), or null when it does not fire in that cycle
  const cycleOf = (row, tReal) => Math.floor((tReal + row.phase) / row.period);
  const life = (i, j, row, tReal) => lifeIn(i, j, row, cycleOf(row, tReal));
  function lifeIn(i, j, row, c) {
    const r = mulberry32(cellSeed(i, j, c, seed));
    const L = T.lifeS[0] + r() * (T.lifeS[1] - T.lifeS[0]);
    const room = row.period - L - 2 * T.fadeS - T.gapS;
    const u = T.gapS / 2 + r() * room;
    const fires = r() < T.pFire[0] + T.pFire[1] * row.hmax;
    if (!fires) return null;
    return { c, born: c * row.period - row.phase + u + T.fadeS, L };
  }
  const amp = (born, L, t) => smooth(born - T.fadeS, born, t) * (1 - smooth(born + L, born + L + T.fadeS, t));

  // fill one pooled record; returns false when it gives no lift now
  function fill(o, kind, id, i, j, row, born, L, tReal, hour, sun, env) {
    const D = dayCurve(hour, T), a = L === Infinity ? 1 : amp(born, L, tReal);
    if (!(a > 0)) return false;
    const ceil = env?.ceilM ?? T.ceilM;
    if (ceil - row.sy < T.minDepthM) return false;
    const wd = env?.windAt ? env.windAt(row.sx, row.sz) : null, U = wd ? Math.hypot(wd.vx, wd.vz) : 0;
    const B = 1 - T.windBreak.cut * smooth(T.windBreak.from, T.windBreak.to, U);
    const shade = env?.shade ? env.shade(row.sx, row.sy, row.sz) : 1, rain = env?.rainAt ? env.rainAt(row.sx, row.sz) : 0;
    const S = smooth(0.3, 0.9, shade) * (1 - smooth(0.1, 0.4, rain));
    let wStar = T.wPeak * D * heat(row, sun, T) * B * S * a;
    let zi = T.ziLo + (T.ziHi - T.ziLo) * D;
    if (kind === 'launch' && sun.elevDeg >= T.pin.elevDeg[0]) {
      const floor = T.pin.w[0] + (T.pin.w[1] - T.pin.w[0]) * smooth(T.pin.elevDeg[0], T.pin.elevDeg[1], sun.elevDeg);
      wStar = Math.max(wStar, floor * a);
      zi = Math.max(zi, T.pin.zi);
    }
    if (!(wStar > 0)) return false;
    const lean = T.lean.max * Math.min(1, U / T.lean.atMs), dx = U > 0 ? wd.vx / U : 0, dz = U > 0 ? wd.vz / U : 0;
    const releasing = L !== Infinity && tReal > born + L;
    const rel = releasing ? tReal - (born + L) : 0, drift = T.releaseDrift * U * rel;
    o.id = id; o.kind = kind; o.i = i; o.j = j; o.sx = row.sx; o.sz = row.sz; o.sy = row.sy;
    o.width = row.width ?? 1;
    o.born = born; o.life = L; o.amp = a; o.wStar = wStar; o.zi = zi; o.ceil = ceil; o.floorQ = kind === 'launch' ? T.pin.floorQ : 0;
    const off = kind === 'launch' && env?.drift ? env.drift(id) : null;   // a pin's column drifts with the air (the flight's state)
    o.leanX = dx * lean; o.leanZ = dz * lean;
    o.cx = row.sx + dx * drift + (off?.x ?? 0); o.cz = row.sz + dz * drift + (off?.z ?? 0);
    o.releasing = releasing; o.zRel = rel * 0.5 * wStar;   // the bubble lets go from the bottom at about the column's mean rise
    o.zTop = zTopAt(o, tReal, T);
    return true;
  }

  const anchorRows = anchors.map(([x, z]) => pointRow(x, z, height(x, z), 0));
  const cellOf = (x, z) => [Math.floor(x / T.cellM), Math.floor(z / T.cellM)];
  // a life's record at its full strength (the clouds read a thermal's working strength through its birth and after its end)
  const putLife = (out, m, kind, id, i, j, row, born, L, tReal, hour, sun, env) => {
    const o = out[m] ?? (out[m] = {});
    const working = L === Infinity ? tReal : Math.min(Math.max(tReal, born), born + L);
    if (!fill(o, kind, id, i, j, row, born, L, working, hour, sun, env)) return false;
    o.ended = L === Infinity ? -Infinity : tReal - (born + L); o.hmax = row.hmax;
    return true;
  };

  return {
    T, stats,
    cell,
    pin({ x, z, tReal, minLifeS = T.pin.lifeS, width = 1 }) {
      const [i, j] = cellOf(x, z);
      const row = cell(i, j) ?? pointRow(x, z, height(x, z), 0);
      const draw = row.period ? life(i, j, row, tReal)?.L ?? 0 : 0;
      const id = ((i + 128) * 256 + (j + 128)) * 4096 + 4095;
      if (pins.length >= T.pin.max) pins.shift();
      pins.push({ id, i, j, row: width === 1 ? row : { ...row, width }, born: tReal - T.fadeS, L: Math.max(minLifeS, draw) });
      return id;
    },
    pinSource(id) { const q = pins.find((p) => p.id === id); return q ? { x: q.row.sx, z: q.row.sz } : null; },
    unpin(id) { const k = pins.findIndex((p) => p.id === id); if (k >= 0) pins.splice(k, 1); },
    clearPins() { pins.length = 0; },
    near(x, z, r, tReal, hour, sun, env, out) {
      let m = 0;
      const put = (...a) => { if (m < out.length && fill(out[m] ?? (out[m] = pool[m]), ...a)) m++; };
      for (let k = 0; k < anchorRows.length; k++) {
        const a = anchorRows[k];
        if (Math.hypot(a.sx - x, a.sz - z) <= r) { const [i, j] = cellOf(a.sx, a.sz); put('anchor', -1 - k, i, j, a, -Infinity, Infinity, tReal, hour, sun, env); }
      }
      for (const p of pins) {
        const off = env?.drift ? env.drift(p.id) : null, px = p.row.sx + (off?.x ?? 0), pz = p.row.sz + (off?.z ?? 0);
        if (Math.hypot(px - x, pz - z) <= r + T.cellM) put('launch', p.id, p.i, p.j, p.row, p.born, p.L, tReal, hour, sun, env);
      }
      const i0 = Math.floor((x - r) / T.cellM), i1 = Math.floor((x + r) / T.cellM), j0 = Math.floor((z - r) / T.cellM), j1 = Math.floor((z + r) / T.cellM);
      stats.visited = 0;
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        stats.visited++;
        if (pins.some((p) => p.i === i && p.j === j)) continue;
        if (anchorRows.some((a) => Math.floor(a.sx / T.cellM) === i && Math.floor(a.sz / T.cellM) === j)) continue;
        const row = cell(i, j);
        if (!row || Math.hypot(row.sx - x, row.sz - z) > r) continue;
        const l = life(i, j, row, tReal);
        if (l) put('house', ((i + 128) * 256 + (j + 128)) * 4096 + (((l.c % 4095) + 4095) % 4095), i, j, row, l.born, l.L, tReal, hour, sun, env);
      }
      return m;
    },
    // the lives a sky reads (sim/thermalClouds.js): every thermal within r of (x, z) that is alive now or ended under keepS ago (a
    // house cell's life in this cycle, else in the last one), each filled at its working strength (amp 1) at the hour, with
    // ended: seconds since its life ended (negative while it works; −Infinity for an anchor) and hmax: its source's noon heating.
    // Fills out[0..n); out grows as needed
    lives(x, z, r, tReal, hour, sun, env, out, keepS) {
      let m = 0;
      for (let k = 0; k < anchorRows.length; k++) {
        const a = anchorRows[k];
        if (Math.hypot(a.sx - x, a.sz - z) > r) continue;
        const [i, j] = cellOf(a.sx, a.sz);
        if (putLife(out, m, 'anchor', -1 - k, i, j, a, -Infinity, Infinity, tReal, hour, sun, env)) m++;
      }
      for (const p of pins) {
        const off = env?.drift ? env.drift(p.id) : null, px = p.row.sx + (off?.x ?? 0), pz = p.row.sz + (off?.z ?? 0);
        if (Math.hypot(px - x, pz - z) <= r + T.cellM && tReal - (p.born + p.L) < keepS && putLife(out, m, 'launch', p.id, p.i, p.j, p.row, p.born, p.L, tReal, hour, sun, env)) m++;
      }
      const i0 = Math.floor((x - r) / T.cellM), i1 = Math.floor((x + r) / T.cellM), j0 = Math.floor((z - r) / T.cellM), j1 = Math.floor((z + r) / T.cellM);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (pins.some((p) => p.i === i && p.j === j)) continue;
        if (anchorRows.some((a) => Math.floor(a.sx / T.cellM) === i && Math.floor(a.sz / T.cellM) === j)) continue;
        const row = cell(i, j);
        if (!row || Math.hypot(row.sx - x, row.sz - z) > r) continue;
        const c = cycleOf(row, tReal);
        let l = lifeIn(i, j, row, c);
        if (l && tReal < l.born - T.fadeS) l = null;   // this cycle's life is still to come: the last cycle's may still be fading
        l ??= lifeIn(i, j, row, c - 1);
        if (l && tReal - (l.born + l.L) >= keepS) l = null;
        if (l && putLife(out, m, 'house', ((i + 128) * 256 + (j + 128)) * 4096 + (((l.c % 4095) + 4095) % 4095), i, j, row, l.born, l.L, tReal, hour, sun, env)) m++;
      }
      return m;
    },
  };
}
