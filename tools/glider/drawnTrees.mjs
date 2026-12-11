// The trees the page draws, for the node runs of the glider (the flight log, the ridge line's tests): the crowns a wing meets
// (v2/sim/glider/canopyTop.js) from the same records the forest holds on the page, built on the CPU. The lidar's crowns in the bay's
// box (v2/forest/data/trees.vft, each on the ground under it, none in the lake: render/forest.js's place pass), and the rules'
// trees of the start's own region (v2/forest/lod.js forestRegion; v2/forest/scatter.js scatterSlot, the GPU scatter's JS twin over the
// same cover and season). The rules' slots are made per cell as a query reaches them (a flight touches a few thousand of a region's
// 770,000), so the surface is exact to the canopy's own rule without the whole region's scatter. Past the region and the box: the
// canopy's fallback (the cover's forest share × 16 m), as on the page before its trees are read. Not here: the yards' trees round
// the houses (render/buildings.js yardTrees, 20 to 35 m), which the page adds where the buildings stand; the page check covers them.
//   const t = drawnTrees({ birth, height })   birth: a birthplace id (its region level); height(x, z) the ground (m above the lake)
//   t.at(x, z) → the crowns' top there, else the ground (the lake's surface over water): canopyTop's at()
//   t.crown(x, z) → the highest crown over the point, or −Infinity
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decodeForest, unpackBits, LAYERS } from '../../v2/forest/format.js';
import { scatterSlot } from '../../v2/forest/scatter.js';
import { forestRegion } from '../../v2/forest/lod.js';
import { crownAt, CANOPY_TOP } from '../../v2/sim/glider/canopyTop.js';
import { createCover } from '../../v2/sim/glider/cover.js';
import { levelKeyOfBirth } from '../../v2/terrain/region.js';
import { makeSampler, loadTerrain } from '../../src/sim/terrain-data.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { pickDay } from '../../src/sim/day.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const K = CANOPY_TOP, LIDAR_MIN_Y = 1.0;   // render/forest.js LIDAR_MIN_Y: a crown under this is in the lake
const sampler = makeSampler(await loadTerrain('full'));
const season = pickDay(CURRENT_WATERS, 'highlight').season, Y0 = 1897.89;
const cover = createCover(JSON.parse(readFileSync(resolve(ROOT, 'v2/sim/glider/cover.json'), 'utf8')));
const F = decodeForest(gunzipSync(readFileSync(resolve(ROOT, 'v2/forest/data/trees.vft'))));

// the lidar's crowns by 16 m cell: [x, z, h, r] each, the shrubs and snags left out (canopyTop's rule)
const lidar = new Map(), C = K.cellM;
{
  const f = new Float32Array(F.inst.buffer);
  for (let q = 0; q < F.n; q++) {
    const b = unpackBits(F.inst[4 * q + 3]);
    if (b.shrub || b.layer === LAYERS.snag || !(b.h > 0)) continue;
    const x = f[4 * q], z = f[4 * q + 1], k = `${Math.floor(x / C)},${Math.floor(z / C)}`;
    if (!lidar.has(k)) lidar.set(k, []);
    lidar.get(k).push(x, z, b.h, b.r);
  }
}

export function drawnTrees({ birth, height }) {
  const R = forestRegion(levelKeyOfBirth(CURRENT_WATERS, birth)), slots = new Map(), tmp = new Float32Array(11);
  const ctx = { field: { height }, cover: (x, z) => Array.from(sampler.cover(x, z, tmp)), S: season, treeline: CURRENT_WATERS.treeline, y0: Y0 };
  const nx = R.tw * R.n, nz = R.th * R.n, cv = {};
  const slot = (ci, cj) => {
    const k = ci * 65536 + cj;
    let s = slots.get(k);
    if (s === undefined) { const t = scatterSlot(ci, cj, ctx, R); s = t.valid && !t.shrub && t.layer !== LAYERS.snag ? t : null; slots.set(k, s); }
    return s;
  };
  const inRegion = (x, z) => x >= R.x0 && x < R.x0 + nx * R.cell && z >= R.z0 && z < R.z0 + nz * R.cell;
  const self = {
    crown(x, z) {
      let best = -Infinity;
      const i = Math.floor(x / C), j = Math.floor(z / C);
      for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
        const L = lidar.get(`${a},${b}`); if (!L) continue;
        for (let q = 0; q < L.length; q += 4) {
          const d = Math.hypot(L[q] - x, L[q + 1] - z); if (d >= K.rMax) continue;
          const g = height(L[q], L[q + 1]); if (g < LIDAR_MIN_Y) continue;
          best = Math.max(best, crownAt(g, L[q + 2], L[q + 3], d));
        }
      }
      // the rules' slots whose tree could reach the point: within rMax, a slot's tree anywhere in its cell
      const reach = Math.ceil(K.rMax / R.cell) + 1, ci = Math.floor((x - R.x0) / R.cell), cj = Math.floor((z - R.z0) / R.cell);
      for (let b = Math.max(0, cj - reach); b <= Math.min(nz - 1, cj + reach); b++) for (let a = Math.max(0, ci - reach); a <= Math.min(nx - 1, ci + reach); a++) {
        const s = slot(a, b); if (!s) continue;
        const d = Math.hypot(s.x - x, s.z - z); if (d >= K.rMax) continue;
        best = Math.max(best, crownAt(s.y, Math.min(102.3, s.h), Math.min(25.5, s.r), d));
      }
      return best;
    },
    at(x, z) {
      const g = Math.max(0, height(x, z));
      if (inRegion(x, z)) return Math.max(g, self.crown(x, z));
      const c = self.crown(x, z);   // the lidar's box lies inside the bay's region; elsewhere only the fallback
      if (c > -Infinity) return Math.max(g, c);
      cover.coverOf(x, z, cv);
      return height(x, z) >= 0 && cv.forest >= K.forestMin ? g + K.fallbackM * cv.forest : g;
    },
  };
  return self;
}
