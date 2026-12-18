// The trees as a surface the glider meets: the crowns' top at a point, from the very records the forest draws (render/forest.js
// readTrees: the lidar's crowns, the rules' trees and the yards', each with its ground, height and crown), so a wing touches a
// crown where a crown is drawn. Pure: no DOM, no GPU; the caller hands in the records.
//   const top = createCanopyTop({ height, cover });   height(x, z) → m above the lake; cover: sim/glider/cover.js createCover
//   top.setTrees(recs)   recs: Uint32Array of GPU records (4 words a tree: f32 x, f32 z, f32 ground y, u32 packed, forest/format.js);
//                        the shrubs, the snags (no crown) and the invalid slots are left out; null drops them (the fallback again)
//   top.at(x, z) → m above the lake: the highest crown over the point, else the ground (the lake's surface over water)
//   top.crown(x, z) → the crown's height over the point (m above the lake), or −Infinity where no crown stands
//   top.trees   the trees indexed (0: the fallback alone)
// A crown is the card's outline seen from the side: its top at the stem (the record's height less the card's sink, render/forest.js
// vs: 0.25 m + 1.5 %), falling to CONE of that height at its rim, crownK × its radius (the cards' and the canopy's CROWN_K, at most
// rMax). The lidar's 8 m canopy grid (render/canopy.js) is too coarse for a wingtip: its texel's top was within 3 m of the crowns
// under it for only a third of them. Where no record is indexed (before the read lands, past the forest's region): a cover's
// forest share of 0.5 or more stands fallbackM × that share tall (the terrain's far canopy tops out at fallbackM: forest/canopy.js
// fallbackTop). crownK, rMax and fallbackM are the forest's own CANOPY numbers (sim cannot import forest/; glider-canopy.test
// holds them equal).

const SNAG = 5;   // forest/format.js LAYERS.snag: a bare stem, no crown
export const CANOPY_TOP = Object.freeze({ cellM: 16, crownK: 1.35, rMax: 12, cone: 0.65, sink: Object.freeze([0.25, 0.015]), fallbackM: 16, forestMin: 0.5 });
const K = CANOPY_TOP;

// a crown's surface d metres from its stem: top at the stem, CONE of its height at its rim; −Infinity past the rim
const crownRadius = (r) => Math.min(K.rMax, Math.max(0.5, K.crownK * r));
export function crownAt(base, h, r, d) {
  const R = crownRadius(r);
  if (d >= R) return -Infinity;
  const hd = h - (K.sink[0] + K.sink[1] * h);
  return base + hd * (1 - (1 - K.cone) * (d / R));
}

export function createCanopyTop({ height, cover }) {
  const cv = {};
  let idx = null;   // { x0, z0, nx, nz, start (Uint32Array nx·nz + 1), list (Uint32Array: record indices), f (Float32Array of the records), u }
  const self = {
    get trees() { return idx ? idx.list.length : 0; },
    setTrees(recs) {
      if (!recs || !recs.length) { idx = null; return; }
      const u = recs, f = new Float32Array(u.buffer, u.byteOffset, u.length), n = u.length >> 2;
      let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity, m = 0;
      const keep = new Uint8Array(n);
      for (let q = 0; q < n; q++) {
        const b = u[4 * q + 3], layer = (b >>> 18) & 15;   // the GPU record's bits (forest/format.js packBits): h, r, layer, shrub, valid
        if (!((b >>> 23) & 1) || (b >>> 22) & 1 || layer === SNAG || !(b & 1023) || !Number.isFinite(f[4 * q]) || !Number.isFinite(f[4 * q + 1])) continue;
        keep[q] = 1; m++;
        const x = f[4 * q], z = f[4 * q + 1];
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z;
      }
      if (!m) { idx = null; return; }
      const C = K.cellM, nx = Math.floor((x1 - x0) / C) + 1, nz = Math.floor((z1 - z0) / C) + 1, start = new Uint32Array(nx * nz + 1), list = new Uint32Array(m);
      const cell = (q) => Math.floor((f[4 * q + 1] - z0) / C) * nx + Math.floor((f[4 * q] - x0) / C);
      for (let q = 0; q < n; q++) if (keep[q]) start[cell(q) + 1]++;
      for (let k = 0; k < nx * nz; k++) start[k + 1] += start[k];
      const fill = start.slice(0, nx * nz);
      for (let q = 0; q < n; q++) if (keep[q]) list[fill[cell(q)]++] = q;
      idx = { x0, z0, x1, z1, nx, nz, start, list, f, u };
    },
    crown(x, z) {
      if (!idx) return -Infinity;
      const C = K.cellM, i = Math.floor((x - idx.x0) / C), j = Math.floor((z - idx.z0) / C);
      let best = -Infinity;
      for (let b = j - 1; b <= j + 1; b++) {
        if (b < 0 || b >= idx.nz) continue;
        for (let a = i - 1; a <= i + 1; a++) {
          if (a < 0 || a >= idx.nx) continue;
          const k = b * idx.nx + a;
          for (let s = idx.start[k], e = idx.start[k + 1]; s < e; s++) {
            // Cull against the individual crown's box before measuring distance. Preserve the exact cone and rim test.
            const q = 4 * idx.list[s], bits = idx.u[q + 3], r = ((bits >>> 10) & 255) / 10;
            const R = crownRadius(r), dx = idx.f[q] - x, dz = idx.f[q + 1] - z;
            if (Math.abs(dx) >= R || Math.abs(dz) >= R) continue;
            const y = crownAt(idx.f[q + 2], (bits & 1023) / 10, r, Math.hypot(dx, dz));
            if (y > best) best = y;
          }
        }
      }
      return best;
    },
    at(x, z) {
      const terrain = height(x, z), g = Math.max(0, terrain);
      const inside = idx && x >= idx.x0 - K.rMax && x <= idx.x1 + K.rMax && z >= idx.z0 - K.rMax && z <= idx.z1 + K.rMax;
      if (inside) return Math.max(g, self.crown(x, z));
      cover.coverOf(x, z, cv);
      return terrain >= 0 && cv.forest >= K.forestMin ? g + K.fallbackM * cv.forest : g;
    },
  };
  return self;
}
