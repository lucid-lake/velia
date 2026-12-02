// The July 4th viewers' bake (v2/sim/fireworksViewers.json): where the south shore's crowds stand, where the campground fires burn
// and where the spectators' boats lie at anchor for South Lake's show ("Lights on the Lake", barges off Stateline). Read off the
// south-lake region's own desktop grids (tools/birthplace-check.mjs regionDepth: the heights and the shore distance), so every
// crowd point stands on the beach's strip just above the waterline, every fire in the campground's trees behind its beach, and every
// boat in water deep enough to anchor, clear of the barges' fallout ring, the marina's way out and the paddle-wheeler's route.
// Deterministic (a hash, no Math.random): the same file on every run.
//   node tools/v2-fireworks-viewers.mjs [--check]     writes the file (--check: exits 1 when the file on disk differs)
import { readFileSync, writeFileSync } from 'node:fs';
import { inflate, unpredict, metres } from '../v2/terrain/decode.js';
import { CURRENT_WATERS } from '../src/sim/waters/current.js';
import { lonLatToWorld } from '../src/sim/geo.js';
import { southSite } from '../v2/sim/fireworksSite.js';
import { MARINA_ROUTE } from '../v2/sim/sailOut.js';
import { trafficOf } from '../v2/sim/regions.js';

const OUT = new URL('../v2/sim/fireworksViewers.json', import.meta.url);

// the viewing places (Visit Lake Tahoe's fireworks page, KTVU 2026-06-28: Lakeview Commons / El Dorado Beach, Nevada Beach, Camp
// Richardson, the Tallac site; Lakeside Beach and Pope and Baldwin beaches are the other public beaches on that shore): a guess of the
// beach's middle (lat, lon), its half length along the shore (m), the people drawn (desktop; the phone tier keeps half)
export const BEACHES = [
  { id: 'lakeview', name: 'Lakeview Commons and El Dorado Beach', lat: 38.9442, lon: -119.9780, half: 260, n: 90 },
  { id: 'lakeside', name: 'Lakeside Beach', lat: 38.9660, lon: -119.9470, half: 160, n: 60 },
  { id: 'nevada', name: 'Nevada Beach', lat: 38.9806, lon: -119.9525, half: 420, n: 80 },
  { id: 'timber-cove', name: 'Timber Cove', lat: 38.9475, lon: -119.9660, half: 140, n: 30 },
  { id: 'pope', name: 'Pope Beach', lat: 38.9395, lon: -120.0275, half: 380, n: 40 },
  { id: 'camp-richardson', name: 'Camp Richardson', lat: 38.9355, lon: -120.0405, half: 260, n: 50 },
  { id: 'tallac', name: 'Tallac Historic Site', lat: 38.9395, lon: -120.0485, half: 220, n: 30 },
  { id: 'baldwin', name: 'Baldwin Beach', lat: 38.9435, lon: -120.0585, half: 380, n: 40 },
];
// the campground fires (campfire rings in the campgrounds behind the beaches, not on the sand): near which beach, how many
export const CAMPS = [{ beach: 'camp-richardson', n: 8 }, { beach: 'nevada', n: 6 }];
// the points' height over the ground (m): a phone or lantern held at about head height, a fire's flames
export const PERSON_Y = 1.5, FIRE_Y = 0.4;
export const FLEET = Object.freeze({ n: 56, ringM: [330, 1000], depthM: 4, sepM: 38, marinaM: 160, paddleM: 160, shoreM: 60 });

const h01 = (a, b) => { let h = (Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x5bd1e995, 0x85ebca6b)) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const segDist = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); };
const lineDist = (p, pts) => Math.min(...pts.slice(1).map((b, i) => segDist(p, pts[i], b)));
const r1 = (v) => Math.round(v * 10) / 10;

// the terrain's own grids, finest first: South Lake's 4 m level, then the lake file's basin (10 m) and lake (32 m) levels; heights in
// metres over the lake (depthAt: positive under water), the signed shore distance (shoreAt: positive on land)
export async function terrainSampler(dir = new URL('../terrain/', import.meta.url)) {
  const read = (f) => readFileSync(new URL(f, dir));
  const levels = [];
  const add = async (manifest, sub, pick) => {
    const M = JSON.parse(read(manifest)), L = M.levels.find(pick);
    const H = unpredict(await inflate(read(sub + L.height)), L.w, L.h), D = unpredict(await inflate(read(sub + L.distance)), L.dw, L.dh);
    levels.push({ L, H, D, M, ds: L.step * L.dk });
  };
  await add('south/south.json', 'south/', (l) => l.name === 'south');
  await add('tahoe.json', '', (l) => l.name === 'basin');
  await add('tahoe.json', '', (l) => l.name === 'lake');
  const bil = (g, w, h, x0, z0, step, x, z) => {
    const fx = (x - x0) / step, fz = (z - z0) / step;
    if (fx < 1 || fz < 1 || fx > w - 2 || fz > h - 2) return null;
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * w + i;
    return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + w] * (1 - u) + g[k + w + 1] * u) * v;
  };
  const at = (x, z, f) => { for (const lv of levels) { const q = f(lv); if (q != null) return q; } return null; };
  return {
    depthAt: (x, z) => at(x, z, ({ L, H, M }) => { const q = bil(H, L.w, L.h, L.x0, L.z0, L.step, x, z); return q == null ? null : -metres(q, M.height); }) ?? 0,
    shoreAt: (x, z) => at(x, z, ({ L, D, M, ds }) => { const q = bil(D, L.dw, L.dh, L.x0, L.z0, ds, x, z); return q == null ? null : (q - 32768) * M.distance.step; }) ?? 0,
  };
}

export async function bake() {
  const { depthAt, shoreAt } = await terrainSampler();
  const heightAt = (x, z) => -depthAt(x, z);
  // a beach's strip: land 0.3–5 m over the lake, 3–40 m from the waterline, within half (+ 120 m inland slack) of its middle
  const strip = (b, { minShore = 3, maxShore = 40, maxH = 5, slack = 0 } = {}) => {
    const [gx, gz] = lonLatToWorld(b.lon, b.lat), ok = (x, z) => { const h = heightAt(x, z), s = shoreAt(x, z); return h > 0.3 && h < 5 && s >= 3 && s <= 40; };
    // the guess snapped to the nearest beach strip within 700 m (a lat/lon guess can sit in the trees or on the water)
    let cx = gx, cz = gz, bd = Infinity;
    for (let x = gx - 700; x <= gx + 700; x += 10) for (let z = gz - 700; z <= gz + 700; z += 10) { const d = Math.hypot(x - gx, z - gz); if (d < bd && ok(x, z)) { bd = d; cx = x; cz = z; } }
    const R = b.half + slack, out = [];
    for (let x = cx - R; x <= cx + R; x += 4) for (let z = cz - R; z <= cz + R; z += 4) {
      const h = heightAt(x, z), s = shoreAt(x, z);
      if (h > 0.3 && h < maxH && s >= minShore && s <= maxShore && Math.hypot(x - cx, z - cz) <= R) out.push([x, z, h, s]);
    }
    return { cx, cz, out };
  };
  const beaches = BEACHES.map((b, bi) => {
    const { out } = strip(b);
    if (out.length < b.n) throw new Error(`${b.id}: ${out.length} strip points for ${b.n} people`);
    // the people: a seeded pick, nearer the water more often (the crowd sits toward the waterline), 3 m apart at least
    const pick = [], taken = [];
    const order = out.map((p, k) => ({ p, w: h01(bi * 7919 + k, 11) * (0.5 + p[3] / 80) })).sort((a, c) => a.w - c.w);
    for (const { p } of order) {
      if (pick.length >= b.n) break;
      if (taken.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 3)) continue;
      taken.push(p); pick.push([r1(p[0]), r1(p[2] + PERSON_Y), r1(p[1])]);
    }
    return { id: b.id, name: b.name, people: pick };
  });
  const campfires = [];
  for (const c of CAMPS) {
    const b = BEACHES.find((q) => q.id === c.beach), { out } = strip(b, { minShore: 90, maxShore: 260, maxH: 30, slack: 150 });
    const order = out.map((p, k) => ({ p, w: h01(k, 4243 + campfires.length) })).sort((a, q) => a.w - q.w), mine = [];
    for (const { p } of order) {
      if (mine.length >= c.n) break;
      if (mine.some((q) => Math.hypot(q[0] - p[0], q[2] - p[1]) < 45)) continue;
      mine.push([r1(p[0]), r1(p[2] + FIRE_Y), r1(p[1])]);
    }
    campfires.push(...mine);
  }
  // the spectators' boats off Stateline: outside FLEET.ringM[0] of each barge (the fallout ring), within ringM[1] of the show's middle
  const site = southSite(), F = FLEET;
  const marina = [MARINA_ROUTE.entrance, ...MARINA_ROUTE.points];
  const paddle = (trafficOf(CURRENT_WATERS, 'paddle')[0]?.route ?? []).map((e) => (Array.isArray(e) ? e : e.at));
  const boats = [];
  for (let k = 0; k < 6000 && boats.length < F.n; k++) {
    const a = h01(k, 31) * Math.PI * 2, d = F.ringM[0] + Math.sqrt(h01(k, 37)) * (F.ringM[1] - F.ringM[0]);
    const x = site.centre[0] + Math.sin(a) * d, z = site.centre[1] - Math.cos(a) * d;
    if (site.barges.some((b) => Math.hypot(b.x - x, b.z - z) < F.ringM[0])) continue;
    if (depthAt(x, z) < F.depthM || shoreAt(x, z) > -F.shoreM) continue;
    if (lineDist([x, z], marina) < F.marinaM || (paddle.length > 1 && lineDist([x, z], paddle) < F.paddleM)) continue;
    if (boats.some((q) => Math.hypot(q[0] - x, q[1] - z) < F.sepM)) continue;
    boats.push([r1(x), r1(z), Math.round(h01(k, 41) * 360)]);
  }
  return { version: 1, site: 'south', beaches, campfires, boats };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const data = await bake(), text = JSON.stringify(data) + '\n';
  if (process.argv.includes('--check')) {
    const now = readFileSync(OUT, 'utf8');
    if (now !== text) { console.error('fireworksViewers.json differs from the bake: run node tools/v2-fireworks-viewers.mjs'); process.exit(1); }
    console.log('fireworksViewers.json: up to date');
  } else {
    writeFileSync(OUT, text);
    console.log(`fireworksViewers.json: ${data.beaches.map((b) => `${b.id} ${b.people.length}`).join(', ')}; ${data.campfires.length} fires; ${data.boats.length} boats`);
  }
}
