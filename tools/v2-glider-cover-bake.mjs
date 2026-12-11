// The glider's ground cover near the starts (v2/sim/glider/cover.js reads it): v2 holds no cover on the CPU, so the
// launch search's town rule, its rock weight and the landing's ground kinds read a baked table. Per 200 m cell within
// 4 km of every birthplace of a region (one box per region), three bytes: the urban, forest and rock shares (0–255), each
// the mean of 4 × 4 samples of the lake-wide grids (src/sim/terrain.js coverAt, NLCD 2021). The beach, a strip tens of
// metres wide at the water, is not a cell's share: cover.js beachAt finds it at the point from the height. Each region's 4 m level
// box rides along (its manifest's box, else the bay's 2 m grid), so the search can prefer the start's detailed ground.
//   node tools/v2-glider-cover-bake.mjs            write v2/sim/glider/cover.json
//   node tools/v2-glider-cover-bake.mjs --check    exit 1 if the committed file differs from a fresh bake
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { coverAt } from '../src/sim/terrain.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const OUT = resolve(ROOT, 'v2/sim/glider/cover.json');
const CELL = 200, REACH = 4000, SUB = 4;

export function bakeCover() {
  const waters = JSON.parse(readFileSync(resolve(ROOT, 'src/waters/tahoe-emerald.json'), 'utf8'));
  const regions = [];
  // a region with no level of its own starts on the bay's 2 m grid (the lake manifest's 'bay' level)
  const bay = JSON.parse(readFileSync(resolve(ROOT, 'terrain/tahoe.json'), 'utf8')).levels.find((L) => L.name === 'bay');
  const bayBox = { x0: bay.x0, z0: bay.z0, x1: bay.x0 + bay.w * bay.step, z1: bay.z0 + bay.h * bay.step };
  for (const r of waters.regions) {
    const births = r.birthplaces ?? [];
    if (!births.length) continue;
    const i0 = Math.floor((Math.min(...births.map((b) => b.x)) - REACH) / CELL), i1 = Math.floor((Math.max(...births.map((b) => b.x)) + REACH) / CELL);
    const j0 = Math.floor((Math.min(...births.map((b) => b.z)) - REACH) / CELL), j1 = Math.floor((Math.max(...births.map((b) => b.z)) + REACH) / CELL);
    const ni = i1 - i0 + 1, nj = j1 - j0 + 1, bytes = new Uint8Array(ni * nj * 3);
    for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
      const s = [0, 0, 0];
      for (let b = 0; b < SUB; b++) for (let a = 0; a < SUB; a++) {
        const c = coverAt((i0 + i + (a + 0.5) / SUB) * CELL, (j0 + j + (b + 0.5) / SUB) * CELL);
        s[0] += c.urban; s[1] += c.forest; s[2] += c.rock;
      }
      for (let k = 0; k < 3; k++) bytes[(j * ni + i) * 3 + k] = Math.round((255 * s[k]) / (SUB * SUB));
    }
    const man = r.level ? resolve(ROOT, 'terrain', r.level.dir, r.level.full) : null;
    const level = man && existsSync(man) ? JSON.parse(readFileSync(man, 'utf8')).box : bayBox;
    regions.push({ id: r.id, i0, j0, ni, nj, level, data: Buffer.from(bytes).toString('base64') });
  }
  return `${JSON.stringify({ v: 2, cellM: CELL, regions })}\n`;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const fresh = bakeCover();
  if (process.argv.includes('--check')) {
    const same = existsSync(OUT) && readFileSync(OUT, 'utf8') === fresh;
    console.log(same ? 'v2/sim/glider/cover.json matches a fresh bake' : 'v2/sim/glider/cover.json differs from a fresh bake');
    process.exit(same ? 0 : 1);
  }
  writeFileSync(OUT, fresh);
  for (const r of JSON.parse(fresh).regions) console.log(`${r.id.padEnd(16)} ${r.ni} × ${r.nj} cells${r.level ? '  level box' : ''}`);
}
