// The chart's Services layer: the lake's public boating services (marinas, fuel, boat ramps, pump-outs and the Coast Guard station), one
// mark per site, each a real place. Positions are OpenStreetMap's (the feature named in `osm`, read 2026-12-04 through the Overpass API;
// ODbL 1.0, data/geo/NOTICE-ODbL.md); what each site offers is the public list in `src` (California State Parks, Division of Boating and
// Waterways, "Boating Facilities at Lake Tahoe", ohp.parks.ca.gov/BoatingFacilities/f/<id>, read 2026-12-04; the Nevada parks, TCPUD and
// Visit Lake Tahoe pages, and the state's CEQA record of the Coast Guard station, where the State Parks list has no row). Names as the sources give them; no logos.
//   SERVICE_SITES: [{ id, name, x, z, kinds, line, osm, src }]   kinds: the main mark first ('marina' | 'ramp' | 'cg'), then 'fuel', 'ramp', 'pumpout'
//   placeServices(rows, toPx, mpp, avoid) → Map(row id → { x, y, main, extra, box }): the marks to draw this frame, one per site, a far one
//     left out where it would touch a nearer-ranked one (the whole lake: Tahoe Vista's ramp under North Tahoe Marina); a fuel dock's pump
//     beside a marina's mark only at the closest zoom (mpp <= SERVICES.extraMpp). A marina's ramp and pump-out are in its card, not on the chart
//   drawSite(g, kinds, x, y, k, mpp, font): the main mark and, up close, its pump; nameDx(kinds): the name's spot past them
//   withApproach(sites, depth): each site with `at`, the nearest water SERVICES.approachM deep off it (where Sail here and Set as target aim)
import { lonLatToWorld } from '../../../src/sim/geo.js';
import { drawService } from './sailorGlyphs.js';

export const SERVICES = Object.freeze({ extraMpp: 2.5, mainPx: 14, extraPx: 12, gapPx: 3, minPx: 18, approachM: 4, approachMaxM: 600, approachStepM: 20 });
const CSP = (id) => `https://ohp.parks.ca.gov/BoatingFacilities/f/${id}`;
const RANK = { cg: 0, marina: 1, ramp: 2 };
// lat, lon: the OSM feature's centre (a way's centre, a node's position, or a pier's shore end for a marina whose basin OSM maps only as piers)
const ROWS = [
  // South Lake Tahoe
  { id: 'tahoe-keys', name: 'Tahoe Keys Marina', lat: 38.9344, lon: -120.0030, kinds: ['marina', 'fuel', 'ramp', 'pumpout'], osm: 'way/1389954346 (piers), way/1241897963 (slipway)', src: CSP(712) },
  { id: 'camp-richardson', name: 'Camp Richardson Marina', lat: 38.93836, lon: -120.03979, kinds: ['marina', 'fuel', 'ramp', 'pumpout'], osm: 'way/936320768', src: CSP(723) },
  { id: 'el-dorado', name: 'El Dorado Beach Boat Ramp', lat: 38.94495, lon: -119.97738, kinds: ['ramp'], osm: 'node/7258423166', src: CSP(709) },
  { id: 'timber-cove', name: 'Timber Cove Marina', lat: 38.94755, lon: -119.96673, kinds: ['marina', 'fuel'], osm: 'way/62149026 (pier)', src: CSP(713) },
  { id: 'ski-run', name: 'Ski Run Marina', lat: 38.95052, lon: -119.95939, kinds: ['marina', 'pumpout'], osm: 'way/63521255 (its basin), way/376286494 (pier)', src: CSP(711) },
  { id: 'lakeside', name: 'Lakeside Marina', lat: 38.95861, lon: -119.95144, kinds: ['marina', 'ramp', 'pumpout'], osm: 'way/441988178', src: CSP(710) },
  // the Nevada shore
  { id: 'zephyr-cove', name: 'Zephyr Cove Marina', lat: 39.00712, lon: -119.94886, kinds: ['marina', 'fuel'], osm: 'way/64861079 (pier)', src: 'https://visitlaketahoe.com/marinas/the-marina-at-zephyr-cove-resort' },
  { id: 'cave-rock', name: 'Cave Rock Boat Launch', lat: 39.04449, lon: -119.94878, kinds: ['ramp'], osm: 'way/824462920', src: 'https://parks.nv.gov/parks/cave-rock' },
  { id: 'sand-harbor', name: 'Sand Harbor Boat Ramp', lat: 39.20068, lon: -119.93054, kinds: ['ramp'], osm: 'node/4320621468', src: 'https://parks.nv.gov/parks/sand-harbor' },
  // the west shore and Tahoe City
  { id: 'meeks-bay', name: 'Meeks Bay Marina', lat: 39.03669, lon: -120.12276, kinds: ['marina', 'ramp', 'pumpout'], osm: 'way/433366517', src: CSP(1003) },
  { id: 'homewood', name: 'Homewood High & Dry Marina', lat: 39.0848, lon: -120.1589, kinds: ['marina', 'fuel', 'ramp', 'pumpout'], osm: 'way/1083423161 (pier)', src: CSP(729) },
  { id: 'obexers', name: "Obexer's Boat Company", lat: 39.08188, lon: -120.15763, kinds: ['marina', 'fuel', 'ramp', 'pumpout'], osm: 'way/339895548, node/3470988274 (fuel)', src: CSP(733) },
  { id: 'sunnyside', name: 'Sunnyside Marina', lat: 39.1391, lon: -120.15295, kinds: ['marina', 'fuel', 'ramp', 'pumpout'], osm: 'way/1068274318', src: CSP(718) },
  { id: 'tahoe-city', name: 'Tahoe City Marina', lat: 39.17169, lon: -120.13729, kinds: ['marina', 'fuel', 'ramp', 'pumpout'], osm: 'way/412835712, node/3474435334 (fuel), node/3474435333 (pump-out)', src: CSP(732) },
  { id: 'lake-forest', name: 'Lake Forest Boat Ramp', lat: 39.18141, lon: -120.11969, kinds: ['ramp'], osm: 'node/8017281345', src: 'https://tcpud.org/boatramp', note: 'Closed for dredging through the end of 2026.' },
  { id: 'coast-guard', name: 'Coast Guard Station Lake Tahoe', lat: 39.18172, lon: -120.11896, kinds: ['cg'], osm: 'way/860210249', src: 'https://ceqanet.lci.ca.gov/2020019027/2' },
  // the north shore
  { id: 'sierra-boat', name: 'Sierra Boat Company', lat: 39.22618, lon: -120.08121, kinds: ['marina', 'fuel', 'ramp', 'pumpout'], osm: 'way/551361993', src: CSP(725) },
  { id: 'north-tahoe', name: 'North Tahoe Marina', lat: 39.23741, lon: -120.04267, kinds: ['marina', 'fuel', 'ramp', 'pumpout'], osm: 'node/9751859697 (slipway)', src: CSP(717) },
  { id: 'tahoe-vista', name: 'Tahoe Vista Recreation Area', lat: 39.23899, lon: -120.04816, kinds: ['ramp'], osm: 'node/11091844880', src: CSP(719) },
  { id: 'kings-beach', name: 'Kings Beach Boat Launch', lat: 39.23459, lon: -120.02263, kinds: ['ramp'], osm: 'way/1322971839', src: CSP(730) },
];

const WORD = { fuel: 'fuel', ramp: 'a boat ramp', pumpout: 'a pump-out' };
// the card's one line: what the site is, then what it offers ("Marina. Fuel, a boat ramp and a pump-out.")
export function serviceLine(kinds, note = '') {
  const head = kinds[0] === 'cg' ? 'US Coast Guard station. Search and rescue on the lake.' : kinds[0] === 'marina' ? 'Marina.' : 'Boat ramp. Public.';
  const more = kinds.slice(1).map((k) => WORD[k]);
  const list = more.length > 1 ? `${more.slice(0, -1).join(', ')} and ${more.at(-1)}` : more[0] ?? '';
  return [head, list ? `${list[0].toUpperCase()}${list.slice(1)}.` : '', note].filter(Boolean).join(' ');
}

export const SERVICE_SITES = Object.freeze(ROWS.map((r) => {
  const [x, z] = lonLatToWorld(r.lon, r.lat);
  return Object.freeze({ id: r.id, name: r.name, x: Math.round(x), z: Math.round(z), kinds: Object.freeze([...r.kinds]), line: serviceLine(r.kinds, r.note), osm: r.osm, src: r.src });
}));

// the marks to draw: rows of kind 'service' (chartModel buildPois); toPx(x, z, out); avoid: boxes no mark may touch (each start pin, head to tip)
export function placeServices(rows, toPx, mpp, avoid = []) {
  const out = new Map(), P = [0, 0], extraOn = mpp <= SERVICES.extraMpp, S = SERVICES, h = S.mainPx / 2;
  const list = rows.filter((r) => r.kind === 'service').sort((a, b) => (RANK[a.kinds[0]] - RANK[b.kinds[0]]) || (b.kinds.length - a.kinds.length) || (a.id < b.id ? -1 : 1));
  const placed = [];
  for (const r of list) {
    toPx(r.x, r.z, P);
    const x = P[0], y = P[1];
    if (avoid.some((b) => x + h > b[0] && x - h < b[2] && y + h > b[1] && y - h < b[3])) continue;   // the mark's own square clear of a pin
    if (placed.some((q) => Math.hypot(q[0] - x, q[1] - y) < S.minPx)) continue;
    placed.push([x, y]);
    const extra = extraOn ? companions(r.kinds) : [];
    const right = x + h + (extra.length ? S.gapPx + extra.length * (S.extraPx + S.gapPx) : 0);
    out.set(r.id, { x, y, main: r.kinds[0], extra, box: [x - h - 2, y - h - 2, right + 2, y + h + 2] });
  }
  return out;
}

// what stands beside a site's mark up close: its fuel pump, the one service a skipper looks for on the chart
export const companions = (kinds) => (kinds.slice(1).includes('fuel') ? ['fuel'] : []);
// where the companions sit: the i-th one's centre, px right of the site's point
const extraAt = (i) => SERVICES.mainPx / 2 + SERVICES.gapPx + i * (SERVICES.extraPx + SERVICES.gapPx) + SERVICES.extraPx / 2;
export function drawSite(g, kinds, x, y, k, mpp, font) {
  drawService(g, kinds[0], x, y, k, 1, font);
  if (mpp <= SERVICES.extraMpp) companions(kinds).forEach((c, i) => drawService(g, c, x + extraAt(i), y, k, SERVICES.extraPx / 12, font));
}
// a name's spot, set into the land as the chart's land names are (wholly on land, so it never sits over the water's marks): past the
// companions (the names show at the closest zoom, where they are drawn), else left of the mark, over it, under it, then one step further
// out on each side and the corners
export function nameDx(kinds) {
  const n = companions(kinds).length, h = SERVICES.mainPx / 2, r = (n ? extraAt(n - 1) + SERVICES.extraPx / 2 : h) + 5, l = -(h + 5);
  return { kind: 'land', dx: r, dy: 0, align: 'left', altPx: [[l, 0, 'right'], [0, -(h + 9), 'center'], [0, h + 9, 'center'], [r, -14, 'left'], [r, 14, 'left'], [l, -14, 'right'], [l, 14, 'right'],
    [0, -(h + 25), 'center'], [0, h + 25, 'center'], [r + 16, 0, 'left'], [l - 16, 0, 'right']] };
}

// the approach: rings of 16 bearings every approachStepM out to approachMaxM, the first point at least approachM deep (depth(x, z): metres of
// water, 0 or less on land); none found (no bed loaded yet): the site keeps no `at` and is tried again on the next call. Found points are kept
const approaches = new WeakMap();
export function withApproach(sites, depth) {
  if (typeof depth !== 'function') return sites;
  let memo = approaches.get(depth);
  if (!memo) { memo = new Map(); approaches.set(depth, memo); }
  const S = SERVICES;
  return sites.map((st) => {
    if (!memo.has(st.id)) {
      search: for (let r = S.approachStepM; r <= S.approachMaxM; r += S.approachStepM) {
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2, x = st.x + Math.sin(a) * r, z = st.z - Math.cos(a) * r;
          let d = null; try { d = depth(x, z); } catch { d = null; }
          if (Number.isFinite(d) && d >= S.approachM) { memo.set(st.id, { x: Math.round(x), z: Math.round(z) }); break search; }
        }
      }
    }
    const at = memo.get(st.id);
    return at ? { ...st, at } : st;
  });
}
