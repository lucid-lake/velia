// South Lake Tahoe's and Stateline's land-use map for the air pack: the streets, the car parks, the airfield's paving and the
// buildings' footprints as one raster of the towns' mask (v2/towns/format.js RASTER.TOWN), so the ground paints asphalt and paving
// and the forest keeps off them.
//   node tools/v2-town-bake.mjs [--check]                     data/geo/south-town.json → v2/assets/towns/town-south.vtm.gz
//   node tools/v2-town-bake.mjs --reduce <overpass.json>      an Overpass answer (highways motorway to service, amenity=parking,
//                                                              aeroway runway, taxiway, apron) → data/geo/south-town.json
// The data file is a derivative database of OpenStreetMap (ODbL): lines and rings in UTM 10N integer metres from the towns' origin,
// a class and a width a road, no names or ids. The footprints are the towns' own boxes (data/geo/tahoe-towns.json buildings).
// --check (and v2/tests/townSouth.test.mjs) compares the decoded raster byte for byte, not the gzip bytes.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync, gunzipSync } from 'node:zlib';
import { encodeMask, RASTER, TOWN_FOOT } from '../v2/towns/format.js';
import { KIND } from '../v2/towns/buildings.js';
import { toUTM, fromUTM } from '../src/sim/geo/utm.js';
import { makeGeo } from '../src/sim/geo.js';
import { CURRENT_WATERS } from '../src/sim/waters/current.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = resolve(ROOT, 'data/geo/south-town.json'), OUT = resolve(ROOT, 'v2/assets/towns/town-south.vtm.gz');
const TOWNS = resolve(ROOT, 'data/geo/tahoe-towns.json');

// the classes kept, in order (a road's c), and each one's paved width (m) when OSM gives no lanes: two lanes and shoulders on a
// street, one wide lane on a service road (a driveway or a car park's aisle narrower), the airport's runway its published 150 ft;
// lanes × laneM when tagged; a street at most maxW
export const ROAD = Object.freeze({
  classes: Object.freeze(['trunk', 'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'link', 'taxiway', 'runway']),
  width: Object.freeze({ trunk: 16, primary: 14, secondary: 11, tertiary: 9, unclassified: 7, residential: 7, living_street: 6, service: 4.5, link: 7, taxiway: 15, runway: 45.7 }),
  laneM: 3.6, driveway: 3.2, maxW: 24,
});
// the raster: 4 m a texel (a street two texels wide: its edge kept by the coverage's ramp, sharpened in the reader) over a world box
// [x0, z0, x1, z1] (m) from the Tahoe Keys and the airport's south end to Stateline and Kingsbury Grade's foot; a footprint grown by
// footPad m (a house none: its walls stand on its footprint; a commercial block the strip's car parks round its walls where
// OpenStreetMap draws none)
export const GRID = Object.freeze({ cell: 4, sub: 4, footPad: Object.freeze([0, 9]), box: Object.freeze([5600, -2400, 15300, 8500]) });

const round = (v) => Math.round(v);
export function reduce(osm, origin) {
  const [E0, N0] = origin, roads = [], lots = [];
  const line = (geom) => geom.flatMap((g) => { const u = toUTM(g.lat, g.lon); return [round(u.e - E0), round(u.n - N0)]; });
  for (const e of osm.elements) {
    if (e.type !== 'way' || !e.geometry) continue;
    const t = e.tags ?? {};
    if (t.amenity === 'parking' || t.aeroway === 'apron') { if (e.geometry.length >= 4) lots.push({ k: t.aeroway === 'apron' ? 1 : 0, r: line(e.geometry) }); continue; }
    let cls = t.aeroway ?? t.highway;
    if (cls?.endsWith('_link')) cls = 'link';
    if (cls === 'motorway') cls = 'trunk';
    const c = ROAD.classes.indexOf(cls);
    if (c < 0) continue;
    const lanes = parseFloat(t.lanes), tagged = parseFloat(t.width);
    let w = Number.isFinite(tagged) && cls !== 'runway' ? tagged : Number.isFinite(lanes) && c < 5 ? lanes * ROAD.laneM : ROAD.width[cls];
    if (cls === 'service' && (t.service === 'driveway' || t.service === 'parking_aisle')) w = ROAD.driveway;
    roads.push({ c, w: cls === 'runway' ? w : Math.min(ROAD.maxW, Math.round(w * 2) / 2), p: line(e.geometry) });
  }
  roads.sort((a, b) => a.c - b.c || a.p[0] - b.p[0] || a.p[1] - b.p[1]);
  lots.sort((a, b) => a.k - b.k || a.r[0] - b.r[0] || a.r[1] - b.r[1]);
  return { roads, lots };
}

// the raster's bytes from the data: ch 0 the road's coverage (asphalt: streets, the runway and taxiways), ch 1 the paving's (car
// parks, the apron, a commercial block's footprint; a house's footprint at TOWN_FOOT: kept out, never painted); each the mean of
// the texel's 4 × 4 samples, a sample's own share exact (a road's by its distance to the line, a ring's by its area over four
// scanlines), so an edge's coverage runs smooth along it and the reader's 0.5 line has no 1 m steps
export function bake(town, towns) {
  const geo = makeGeo(CURRENT_WATERS), [E0, N0] = towns.origin;
  const toW = (e, n) => { const q = fromUTM(e + E0, n + N0); return geo.lonLatToWorld(q.lon, q.lat); };
  const roads = town.roads.map((r) => { const xz = []; for (let i = 0; i < r.p.length; i += 2) xz.push(...toW(r.p[i], r.p[i + 1])); return { w: r.w, xz }; });
  const lots = town.lots.map((l) => { const xz = []; for (let i = 0; i < l.r.length; i += 2) xz.push(...toW(l.r[i], l.r[i + 1])); return xz; });
  const G = GRID, cell = G.cell, [x0, z0, x1, z1] = G.box;
  const w = Math.round((x1 - x0) / cell), h = Math.round((z1 - z0) / cell);
  const S = G.sub, sw = w * S, sh = h * S, ss = cell / S;
  const road = new Uint8Array(sw * sh), lot = new Uint8Array(sw * sh), house = new Uint8Array(sw * sh);
  // a sample (i, j) is the square [x0 + i · ss, x0 + (i + 1) · ss] (and the same in z); a road's share of it by the distance from
  // its centre to the line, the edge a sample wide
  const stroke = (xz, hw) => {
    for (let k = 0; k + 3 < xz.length; k += 2) {
      const ax = xz[k], az = xz[k + 1], bx = xz[k + 2], bz = xz[k + 3], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1;
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - hw - x0) / ss) - 1), i1 = Math.min(sw - 1, Math.ceil((Math.max(ax, bx) + hw - x0) / ss) + 1);
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - hw - z0) / ss) - 1), j1 = Math.min(sh - 1, Math.ceil((Math.max(az, bz) + hw - z0) / ss) + 1);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const px = x0 + (i + 0.5) * ss - ax, pz = z0 + (j + 0.5) * ss - az, u = Math.max(0, Math.min(1, (px * dx + pz * dz) / L2));
        const v = Math.round(255 * Math.max(0, Math.min(1, (hw - Math.hypot(px - dx * u, pz - dz * u)) / ss + 0.5))), q = j * sw + i;
        if (v > road[q]) road[q] = v;
      }
    }
  };
  // a ring's share of each sample (even-odd, four scanlines a sample row, each span's exact length in x) into out, the higher kept
  const acc = new Float32Array(sw), SUB = 4;
  const fill = (xz, out) => {
    let zlo = Infinity, zhi = -Infinity;
    for (let i = 1; i < xz.length; i += 2) { zlo = Math.min(zlo, xz[i]); zhi = Math.max(zhi, xz[i]); }
    const j0 = Math.max(0, Math.floor((zlo - z0) / ss)), j1 = Math.min(sh - 1, Math.floor((zhi - z0) / ss)), n = xz.length / 2;
    for (let j = j0; j <= j1; j++) {
      let lo = sw, hi = -1;
      for (let r = 0; r < SUB; r++) {
        const z = z0 + (j + (r + 0.5) / SUB) * ss, xs = [];
        for (let a = 0, b = n - 1; a < n; b = a++) {
          const za = xz[2 * a + 1], zb = xz[2 * b + 1];
          if ((za > z) !== (zb > z)) xs.push(xz[2 * a] + (z - za) / (zb - za) * (xz[2 * b] - xz[2 * a]));
        }
        xs.sort((p, q) => p - q);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const ia = Math.max(0, Math.floor((xs[k] - x0) / ss)), ib = Math.min(sw - 1, Math.floor((xs[k + 1] - x0) / ss));
          for (let i = ia; i <= ib; i++) acc[i] += (Math.min(xs[k + 1], x0 + (i + 1) * ss) - Math.max(xs[k], x0 + i * ss)) / (ss * SUB);
          lo = Math.min(lo, ia); hi = Math.max(hi, ib);
        }
      }
      for (let i = lo; i <= hi; i++) { const v = Math.round(255 * Math.min(1, acc[i])), q = j * sw + i; if (v > out[q]) out[q] = v; acc[i] = 0; }
    }
  };
  for (const r of roads) stroke(r.xz, r.w / 2);
  for (const l of lots) fill(l, lot);
  // the footprints: the towns' oriented boxes (e, n, len × 2, wid × 2, yaw × 10 deg from east, CCW) inside the raster
  const HOUSE_KINDS = new Set([KIND.house, KIND.lodge, KIND.boathouse]);
  const B = towns.buildings, F = towns.buildingFields.length;
  for (let b = 0; b < B.length; b += F) {
    const [cx, cz] = toW(B[b], B[b + 1]);
    if (cx < x0 || cz < z0 || cx > x0 + w * cell || cz > z0 + h * cell) continue;
    const isHouse = HOUSE_KINDS.has(B[b + 7]), pad = G.footPad[isHouse ? 0 : 1], hl = B[b + 2] / 4 + pad, hd = B[b + 3] / 4 + pad, yaw = (B[b + 4] / 10) * Math.PI / 180;
    const ux = Math.cos(yaw), uz = -Math.sin(yaw), vx = -uz, vz = ux;   // UTM's north is world −z
    fill([cx + ux * hl + vx * hd, cz + uz * hl + vz * hd, cx - ux * hl + vx * hd, cz - uz * hl + vz * hd,
      cx - ux * hl - vx * hd, cz - uz * hl - vz * hd, cx + ux * hl - vx * hd, cz + uz * hl - vz * hd], isHouse ? house : lot);
  }
  const data = new Uint8Array(w * h * 2);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    let a = 0, p = 0;
    for (let b = 0; b < S; b++) for (let c = 0; c < S; c++) { const k = (j * S + b) * sw + i * S + c; a += road[k]; p += Math.max(lot[k], TOWN_FOOT * house[k]); }
    data[(j * w + i) * 2] = Math.round(a / (S * S)); data[(j * w + i) * 2 + 1] = Math.round(p / (S * S));
  }
  return { kind: RASTER.TOWN, x0, z0, cell, w, h, ch: 2, data, roads: roads.length, lots: lots.length };
}

export function packTown() {
  const town = JSON.parse(readFileSync(DATA, 'utf8')), towns = JSON.parse(readFileSync(TOWNS, 'utf8'));
  const r = bake(town, towns);
  return { raster: r, bytes: encodeMask([r]) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const a = process.argv.slice(2);
  if (a[0] === '--reduce') {
    const osm = JSON.parse(readFileSync(a[1], 'utf8')), towns = JSON.parse(readFileSync(TOWNS, 'utf8'));
    const out = { meta: { source: 'OpenStreetMap via the Overpass API', licence: 'ODbL 1.0, © OpenStreetMap contributors (openstreetmap.org/copyright)', crs: 'EPSG:32610 (UTM 10N); integer metres relative to origin',
      built: 'tools/v2-town-bake.mjs --reduce', osmBase: osm.osm3s?.timestamp_osm_base ?? null }, origin: towns.origin, classes: ROAD.classes, ...reduce(osm, towns.origin) };
    writeFileSync(DATA, JSON.stringify(out));
    console.log(`${out.roads.length} roads, ${out.lots.length} lots → ${DATA}`);
  } else {
    const { raster: r, bytes } = packTown();
    if (a[0] === '--check') {
      const same = Buffer.compare(gunzipSync(readFileSync(OUT)), Buffer.from(bytes)) === 0;
      console.log(same ? 'town-south: up to date' : 'town-south: differs from the data (run node tools/v2-town-bake.mjs)');
      process.exit(same ? 0 : 1);
    }
    const gz = gzipSync(bytes, { level: 9 });
    writeFileSync(OUT, gz);
    console.log(`town-south: ${r.w} × ${r.h} at ${r.cell} m from (${r.x0}, ${r.z0}); ${r.roads} roads, ${r.lots} lots; ${bytes.length} B raw, ${gz.length} B gzip`);
  }
}
