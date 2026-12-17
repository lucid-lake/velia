// The glider's ground cover near the starts, from the baked table (tools/v2-glider-cover-bake.mjs → cover.json). Pure: the
// caller passes the parsed table (the chunk imports the JSON).
//   const cover = createCover(table);   cover.cellM: the cell (m)
//   cover.coverOf(x, z, out) → out { urban, forest, rock (0..1), known }   known false outside every region's box
//   cover.inLevel(x, z) → true inside a region's detailed level (its 4 m level, or the bay's 2 m grid)
//   beachAt(height, x, z, slope, urban) → 0..1   the beach at the point: coverAt's rule (src/sim/terrain.js), low gentle ground at the water
//   groundKind(height, slope, c, beach) → 'sand' | 'meadow' | 'trees' | 'rock' | 'town' | 'water'   (c from coverOf, beach from beachAt)
//   fieldAt(fields, x, z) → the authored landing field holding the point, or null   fields: [{ id, name, kind, centre: [x, z],
//     into (deg, the landing direction), lengthM, widthM }] (the region rows: regions.js gliderSitesOf)
//   createKindAt({ height, cover, fields }) → (x, z) → the ground kind there: an authored field's own kind on dry ground, else
//     groundKind on the slope over ±20 m, the cover and the beach
import { smooth } from '../../../src/sim/core/math.js';

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
function decode(s) {
  const out = new Uint8Array(Math.floor((s.replace(/=+$/, '').length * 3) / 4));
  let bits = 0, acc = 0, k = 0;
  for (const ch of s) {
    if (ch === '=') break;
    acc = (acc << 6) | B64.indexOf(ch); bits += 6;
    if (bits >= 8) { bits -= 8; out[k++] = (acc >> bits) & 255; }
  }
  return out;
}

export function createCover(table) {
  const C = table.cellM;
  const regions = table.regions.map((r) => ({ ...r, bytes: decode(r.data) }));
  return {
    cellM: C,
    coverOf(x, z, out) {
      const i = Math.floor(x / C), j = Math.floor(z / C);
      for (const r of regions) {
        const a = i - r.i0, b = j - r.j0;
        if (a < 0 || b < 0 || a >= r.ni || b >= r.nj) continue;
        const o = (b * r.ni + a) * 3;
        out.urban = r.bytes[o] / 255; out.forest = r.bytes[o + 1] / 255; out.rock = r.bytes[o + 2] / 255;
        out.known = true;
        return out;
      }
      out.urban = 0; out.forest = 0; out.rock = 0; out.known = false;
      return out;
    },
    inLevel(x, z) {
      return regions.some((r) => r.level && x >= r.level.x0 && x <= r.level.x1 && z >= r.level.z0 && z <= r.level.z1);
    },
  };
}

// the beach at (x, z), as src/sim/terrain.js coverAt has it: 0 to 2.5 m over the lake, gentle (full under a 0.08 slope, none past
// 0.22), at the water, none in a town. coverAt reads the traced shore (full within 15 m, none past 35 m); here the water is found on
// the height (8 bearings, 5 m steps), whose zero line lies up to 15 m past the traced shore on a gentle beach (Sand Harbor's boat
// ramp beach: 10 m to the shore, 25 m to the height's water), so the ramp runs 5 m further: full within 20 m, none past 40 m
export const BEACH_TOP_M = 2.5;
// the ground's slope (m per m) at (x, z): a central difference e m either way, as the touchdown grades it
export const slopeAt = (height, x, z, e = 20) => Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e);
const SHORE_DIRS = Array.from({ length: 8 }, (_, k) => [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)]);
export function beachAt(height, x, z, slope, urban = 0) {
  const h = height(x, z);
  if (!(h >= 0 && h < BEACH_TOP_M) || slope >= 0.22) return 0;
  let d = Infinity;
  for (let r = 5; r < 40 && d === Infinity; r += 5) for (const [dx, dz] of SHORE_DIRS) if (height(x + dx * r, z + dz * r) < 0) { d = r; break; }
  return smooth(0.22, 0.08, slope) * smooth(40, 20, d) * (1 - urban);
}

// the ground under a touchdown: water below the lake, rock past 30°, the beach where it holds (beachAt), then the cover's largest
// claim; outside the table meadow
export function groundKind(height, slope, c, beach = 0) {
  if (height < 0) return 'water';
  if (slope > 0.6) return 'rock';
  if (beach >= 0.5) return 'sand';
  if (!c.known) return 'meadow';
  if (c.urban > 0.3) return 'town';
  if (c.forest > 0.5) return 'trees';
  if (c.rock > 0.5) return 'rock';
  return 'meadow';
}

// an authored field is a box along its landing direction: the cover's 200 m cells blur a beach tens of metres wide into the lodge
// and the houses behind it, so the field says what the ground under it is
export function fieldAt(fields, x, z) {
  for (const f of fields ?? []) {
    const b = (f.into * Math.PI) / 180, dx = x - f.centre[0], dz = z - f.centre[1];
    const along = dx * Math.sin(b) - dz * Math.cos(b), across = dx * Math.cos(b) + dz * Math.sin(b);
    if (Math.abs(along) <= f.lengthM / 2 && Math.abs(across) <= f.widthM / 2) return f;
  }
  return null;
}

export function createKindAt({ height, cover, fields = [] }) {
  const cv = {};
  return (x, z) => {
    const h = height(x, z);
    if (h >= 0) { const f = fieldAt(fields, x, z); if (f) return f.kind; }
    const sl = slopeAt(height, x, z);
    cover.coverOf(x, z, cv);
    return groundKind(h, sl, cv, beachAt(height, x, z, sl, cv.urban));
  };
}
