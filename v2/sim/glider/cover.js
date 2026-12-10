// The glider's ground cover near the starts, from the baked table (tools/v2-glider-cover-bake.mjs → cover.json). Pure: the
// caller passes the parsed table (the chunk imports the JSON).
//   const cover = createCover(table);   cover.cellM: the cell (m)
//   cover.coverOf(x, z, out) → out { urban, forest, rock, beach (0..1), known }   known false outside every region's box
//   cover.inLevel(x, z) → true inside a region's detailed level (its 4 m level, or the bay's 2 m grid)
//   groundKind(height, slope, c) → 'sand' | 'meadow' | 'trees' | 'rock' | 'town' | 'water'   (c from coverOf)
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
        const o = (b * r.ni + a) * 4;
        out.urban = r.bytes[o] / 255; out.forest = r.bytes[o + 1] / 255; out.rock = r.bytes[o + 2] / 255; out.beach = r.bytes[o + 3] / 255;
        out.known = true;
        return out;
      }
      out.urban = 0; out.forest = 0; out.rock = 0; out.beach = 0; out.known = false;
      return out;
    },
    inLevel(x, z) {
      return regions.some((r) => r.level && x >= r.level.x0 && x <= r.level.x1 && z >= r.level.z0 && z <= r.level.z1);
    },
  };
}

// the ground under a touchdown: water below the lake, then the cover's largest claim; outside the table rock past 30°,
// else meadow
export function groundKind(height, slope, c) {
  if (height < 0) return 'water';
  if (slope > 0.6) return 'rock';
  if (!c.known) return 'meadow';
  if (c.urban > 0.3) return 'town';
  if (c.forest > 0.5) return 'trees';
  if (c.rock > 0.5) return 'rock';
  if (c.beach >= Math.max(c.urban, c.forest, c.rock)) return c.beach > 0 ? 'sand' : 'meadow';
  return 'meadow';
}
