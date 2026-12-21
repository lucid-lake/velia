// Vikingsholm at the head of Emerald Bay, as the landmarks' parts (v2/render/landmarks.js draws them; tools/v2-landmarks-bake.mjs
// bakes them into v2/assets/towns/landmarks.json in place of v1's single stone box). Pure: no DOM, no GPU, no three.js.
// What it is (Wikipedia "Vikingsholm"; California State Parks, parks.ca.gov/?page_id=1158): a 38-room Scandinavian house of 1929,
// four wings round a courtyard, its granite quarried behind the house. Its look is from public photos (looked at, not traced; no
// published plan gives its dimensions), Wikimedia Commons: "Vikingsholm.jpg" (from the lake, public domain), "Vikingsholm from
// shore.jpg" and "Vikingsholm turret from shore.jpg" (Kevin Payravi, CC BY-SA 4.0), "Vikingsholmemerald.jpg" (Laloer, CC BY-SA
// 4.0), "Vikingsholm Castle, Lake Tahoe, CA.jpg" (DASH713, CC BY-SA 4.0), "Sod roof on Vikingsholm, California, US.jpg" (Clyde
// Charles Brown, CC BY-SA 4.0), "Emerald Bay State Park, California, USA30.jpg" (dconvertini, CC BY-SA 2.0), "Vikingsholm, Lake
// Tahoe (33807221128).jpg" (Mike McBey, CC BY 2.0). What they show:
//   the east wing to the lake: two storeys of pale grey granite boulders in light mortar (a few rust-tan stones), under a steep
//     hipped roof of grey shakes with dormers; big arched openings on the ground floor with carved sunburst fans in them; a
//     carved timber oriel on the upper floor; at its north end a square tower, granite to the second floor and a timber storey of
//     windows over it under a low hipped roof; at its south end a round turret, a corbelled band of little arches round it, a
//     conical roof of shakes
//   the north and south wings: long low walls of dark hewn timber between carved posts on a granite foot, under sod roofs of
//     grass (green with dry straw, lumpy, hanging over the eaves), red brick chimneys with tiled caps; the north wing's range runs
//     on north past the square tower, set back from it, its long wall and its turf to the lake (from the lake: "Vikingsholm.jpg";
//     the same range, its red chimney and vent on the turf, from the path in front: "Vikingsholm Castle, Lake Tahoe, CA.jpg")
//   the west wing: shingled, its carved barge boards crossing at the gable peaks and ending in dragon heads turned out (the
//     sod-roof photo); no lake photo shows a dragon head, the east wing hides the west wing from the water
//   the grounds: old Jeffrey pines tower right in front of the house and round it, their crowns high over the roofs, young pines
//     and firs by its walls, shrubs at its foot, a lawn and a meadow between it and the beach behind a split-rail fence, a sand
//     path from the house across the lawn and onto the beach's sand
// The duplex (now the visitor centre) is a two-storey square house of false-log walls with a mortared stone porch, on its own
// footprint south of the house (OpenStreetMap way 855154112, ODbL).
//   VIKINGSHOLM (module)            the sizes (m), the materials (the landmarks' neutral-lit kinds: 6 plain, 7 logs, 8 boulders, 9 sod,
//                                   10 the path's sand, 11 shakes), the trees (frame u, v; height m; the forest's data layer)
//   vikingsholmParts(terrain)       → [{ who: 'house' | 'grounds', kind, a, b, rough, double, fine, pos, nrm, idx }] on the terrain
//                                     (heightAt, shoreDistance) at its landmark spot (terrain.landmarks.house), its front to the
//                                     water; fine: a detail a phone leaves out (render/landmarks.js landmarkParts)
//   vikingsholmTrees(terrain)       → [{ x, z, h, r, layer, fixed: true }] the trees and shrubs round it (the forest's yard:
//                                     render/forest.js setYard)

const VIKINGSHOLM = Object.freeze({
  // the east wing along the shore (u runs south, v toward the lake): two granite storeys under a steep hipped roof
  front: Object.freeze({ u0: -13, u1: 12, dep: 10, stone: 7.0, rise: 6.2, dormers: 3 }),
  tower: Object.freeze({ u: -16.2, v: 0.6, w: 7.2, stone: 8.2, timber: 2.7, rise: 3.0 }),     // the square tower at its north end
  turret: Object.freeze({ u: 15.4, v: 1.2, r: 3.9, n: 14, stone: 7.4, band: 4.1, rise: 5.6 }),  // the round turret at its south end
  oriel: Object.freeze({ u: -7.5, w: 3.4, out: 0.9, y0: 3.6, h: 2.5 }),                         // the carved timber oriel, upper floor
  arches: Object.freeze([-2.5, 1.0, 4.5]),                                                      // the arched glazed doors' centres (u), ground floor
  wing: Object.freeze({ wid: 8, len: 22, stone: 1.1, logs: 3.3, rise: 3.1 }),                   // the north and south wings, under sod
  wingsU: Object.freeze([-16.2, 13.2]),
  // the north wing's range past the square tower: its ends (u), its lake wall (v), its windows, its chimney and red vent (u)
  // (no granite storey over its floor: the ground falls to the lake under it and bares a metre of its foot there)
  north: Object.freeze({ u0: -37.5, u1: -19.6, front: 0.6, windows: 6, chimney: -24.5, vent: -30.5, stone: 0 }),
  back: Object.freeze({ dep: 7, stone: 0.9, logs: 2.8, rise: 2.9, cross: Object.freeze({ w: 5.2, out: 2.4, rise: 3.0 }) }),   // the west wing, its cross gable to the courtyard
  // the turf: its grid (m a cell), lumps (m), the mid-span sag (m), the fringe hanging past the eaves (m)
  sod: Object.freeze({ cell: 1.8, rows: 5, lump: 0.24, sag: 0.12, fringe: 0.38 }),
  // the duplex on its footprint (world m: OSM's centre, 10.5 by 7.5 m, its long side along world x), two log storeys over a granite
  // foot, its stone porch toward the lake
  duplex: Object.freeze({ at: Object.freeze([-538.0, 325.3]), len: 10.5, dep: 7.5, stone: 0.9, logs: 5.2, rise: 3.0, porch: Object.freeze({ w: 3.6, dep: 2.4, stone: 2.6, rise: 1.8 }) }),
  // the grounds: the path from the door (u) across the lawn, its width, its rows' spacing, the beach's sand line on its line (v:
  // where the ground photo's lawn gives way to the beach's sand, measured from above on the drawn ground), how far it runs on
  // onto the sand (m), narrowing over its last taper rows; the fence along the lawn's lake edge (v), its ends (u) and its gap
  // for the path, post spacing, rail heights
  path: Object.freeze({ u: 1.0, w: 2.2, step: 2.0, sand: 36.0, onto: 2.5, taper: 3 }),
  fence: Object.freeze({ v: 23, u0: -19, u1: 26, gap: 2.4, step: 3.0, rails: Object.freeze([0.45, 0.95]), post: 1.15 }),
  // the trees round it (u, v, height m, the forest's data layer: 10 the old Jeffrey pine, its bare trunk to half its height,
  // 0 a pine, 2 a white fir, 4 an incense cedar): the old pines in front where the lake photo has their trunks (by the oriel,
  // the north tower, the turret, the north range), out on the lawn 7 m and more from the walls (the forest's far card draws a
  // trunk a few m behind itself: nearer, a wall cut it off), young pines and firs by the walls, firs and cedars round the wings
  trees: Object.freeze([
    [-5.3, 13.5, 40, 10], [-12.7, 13.0, 38, 10], [14.9, 12.5, 34, 10], [21.5, 10.0, 36, 10], [-22.6, 8.5, 36, 10], [-31.0, 7.5, 32, 0],
    [-21.0, 15.5, 6.5, 0], [8.8, 13.0, 5.2, 0], [-2.2, 16.0, 4.2, 2], [17.5, 15.5, 7.5, 2],
    [27.0, -6.0, 31, 4], [-27.0, -16.0, 34, 2], [24.0, -30.0, 38, 0], [-10.0, -38.0, 36, 2], [36.0, 30.0, 24, 2],
  ]),
  // the shrubs at its foot (u, v, height m; the forest's manzanita, data layer 6): under the arched windows, by the turret,
  // along the north range (the lake photos' bushes against the walls)
  shrubs: Object.freeze([
    [-8.8, 7.1, 1.42], [-7.7, 6.75, 0.98], [-13.1, 6.7, 1.8], [-14.3, 6.45, 1.16],
    [11.2, 6.9, 1.09], [13.5, 7.35, 1.58], [18.3, 5.6, 1.07], [21.8, 3.1, 1.17],
    [-5.0, 6.5, 1.2], [-10.6, 6.2, 1.0], [6.8, 6.3, 0.9], [12.4, 6.8, 1.3], [19.6, 4.6, 1.5],
    [-23.8, 2.2, 1.6], [-29.2, 2.0, 1.3], [-34.6, 2.5, 1.8],
  ]),
  eave: 0.7, sodT: 0.3, foot: 0.5,
  mat: Object.freeze({
    stone: Object.freeze({ kind: 8, a: 0x7d7972, b: 0x53504a, rough: 0.92 }),    // pale grey granite boulders in light mortar (the shader's), a few rust-tan
    logs: Object.freeze({ kind: 7, a: 0x5a4130, b: 0x2a1d13, rough: 0.88 }),     // hand-hewn pine and fir, a weathered brown stain, dark between the courses
    sod: Object.freeze({ kind: 9, a: 0x4b5c2b, b: 0x7a6c48, rough: 1 }),          // the turf: green grass (a) and dry straw (b), in patches and tufts
    fringe: Object.freeze({ kind: 9, a: 0x6b6a35, b: 0x7f6c43, rough: 1, fine: true }),   // the grass hanging over the eaves, drier
    shingle: Object.freeze({ kind: 11, a: 0x4d4943, b: 0x34312d, rough: 0.95 }),  // the weathered grey shakes on the east wing, the towers, the west wing (in courses)
    reveal: Object.freeze({ kind: 6, a: 0x302317, rough: 0.94, fine: true }),
    soffit: Object.freeze({ kind: 6, a: 0x33271c, rough: 0.9 }),                  // the boards under the eaves, the barge boards
    timber: Object.freeze({ kind: 6, a: 0x4a3322, rough: 0.85 }),                 // the north tower's timber storey, the oriel's frame
    carve: Object.freeze({ kind: 6, a: 0x52291a, rough: 0.8, fine: true }),       // the carved boards, fans, posts and dragon heads, a dark red-brown stain
    fan: Object.freeze({ kind: 6, a: 0x8a5a36, rough: 0.8, fine: true }),         // the sunburst fans' lighter rays
    glass: Object.freeze({ kind: 6, a: 0x161a1e, rough: 0.5 }),
    trim: Object.freeze({ kind: 6, a: 0x5a3222, rough: 0.8, fine: true }),        // the painted frames round the windows and doors
    door: Object.freeze({ kind: 6, a: 0x4a2a1c, rough: 0.85 }),
    brick: Object.freeze({ kind: 6, a: 0x7a3e2e, rough: 0.9 }),                   // the wings' red brick chimneys
    vent: Object.freeze({ kind: 6, a: 0x9c3420, rough: 0.6 }),                    // the north range's vent, painted a bright red (the path photo)
    copper: Object.freeze({ kind: 6, a: 0x3f5a4c, rough: 0.6 }),                  // the turret's finial, weathered
    path: Object.freeze({ kind: 10, a: 0x7d7053, b: 0x625741, rough: 1, who: 'grounds' }),   // the path's packed granite sand, the beach's own tan
    rail: Object.freeze({ kind: 6, a: 0x6f665a, rough: 0.95, fine: true, who: 'grounds' }),  // the split-rail fence, grey with weather
  }),
});

const r3 = (v) => Math.round(v * 1000) / 1000 + 0;
const r4 = (v) => Math.round(v * 10000) / 10000 + 0;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };
// a lattice hash in 0..1 (the turf's lumps, the fringe's ragged edge): deterministic, no Math.random
const hash = (i, j, k = 0) => { const s = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453; return s - Math.floor(s); };

// the house's frame at its landmark spot: its front to the water, down the shore distance's slope; u along the shore, v toward the lake
function frameOf(terrain) {
  const H = terrain.landmarks.house;
  const e = 2, gx = terrain.shoreDistance(H.x + e, H.z) - terrain.shoreDistance(H.x - e, H.z), gz = terrain.shoreDistance(H.x, H.z + e) - terrain.shoreDistance(H.x, H.z - e);
  const gl = Math.hypot(gx, gz) || 1, fv = [-gx / gl, -gz / gl];
  return { x: H.x, z: H.z, fu: [-fv[1], fv[0]], fv };
}
const toWorld = (O, u, v) => [O.x + O.fu[0] * u + O.fv[0] * v, O.z + O.fu[1] * u + O.fv[1] * v];

export function vikingsholmTrees(terrain, K = VIKINGSHOLM) {
  const O = frameOf(terrain), at = (u, v) => toWorld(O, u, v).map(r3);
  const trees = K.trees.map(([u, v, h, layer]) => { const [x, z] = at(u, v); return { x, z, h, r: r3((0.9 + 0.09 * h) * 1.1), layer, fixed: true }; });
  const shrubs = K.shrubs.map(([u, v, h]) => { const [x, z] = at(u, v); return { x, z, h, r: r3(0.6 * h + 0.2), layer: 6, fixed: true }; });   // a mound a little wider than tall
  return [...trees, ...shrubs].filter((t) => terrain.shoreDistance(t.x, t.z) > 4);
}

export function vikingsholmParts(terrain, K = VIKINGSHOLM) {
  let O = frameOf(terrain);
  const W = (u, y, v) => { const [x, z] = toWorld(O, u, v); return [x, y, z]; };
  const N = (nu, ny, nv) => [O.fu[0] * nu + O.fv[0] * nv, ny, O.fu[1] * nu + O.fv[1] * nv];
  const parts = new Map();
  const part = (name) => {
    if (!parts.has(name)) { const { who = 'house', fine = false, ...m } = K.mat[name]; parts.set(name, { who, ...m, b: m.b ?? m.a, double: false, fine, pos: [], nrm: [], idx: [] }); }
    return parts.get(name);
  };
  // a flat face: corners (u, y, v) in order round it, its normal (u, y, v)
  // (wound counter-clockwise seen from the normal's side: the landmarks' shader turns a back face's normal round)
  const face = (name, q0, n) => {
    const p = part(name), base = p.pos.length / 3, wn = N(...n), l = Math.hypot(...wn);
    const w = q0.map((c) => W(...c)), g = cross(sub(w[1], w[0]), sub(w[2], w[0]));
    const q = g[0] * wn[0] + g[1] * wn[1] + g[2] * wn[2] < 0 ? [...w].reverse() : w;
    for (const c of q) { p.pos.push(...c.map(r3)); p.nrm.push(...wn.map((x) => r4(x / l))); }
    if (q.length === 4) p.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else p.idx.push(base, base + 1, base + 2);
  };
  // a grid of points (u, y, v) rows × cols, its normals from its own neighbours turned to up's side: a lumpy surface
  const grid = (name, G) => {
    const p = part(name), base = p.pos.length / 3, R = G.length, C = G[0].length;
    for (let i = 0; i < R; i++) for (let j = 0; j < C; j++) {
      const a = G[Math.min(R - 1, i + 1)][j], b = G[Math.max(0, i - 1)][j], c = G[i][Math.min(C - 1, j + 1)], d = G[i][Math.max(0, j - 1)];
      let n = unit(cross(sub(a, b), sub(c, d))); if (n[1] < 0) n = n.map((x) => -x);
      const wn = N(...n);
      p.pos.push(...W(...G[i][j]).map(r3)); p.nrm.push(...wn.map(r4));
    }
    for (let i = 0; i + 1 < R; i++) for (let j = 0; j + 1 < C; j++) {
      const k = base + i * C + j, t1 = [k, k + C, k + C + 1], t2 = [k, k + C + 1, k + 1];
      for (const t of [t1, t2]) {   // each triangle wound to its first corner's normal
        const P = t.map((x) => p.pos.slice(3 * x, 3 * x + 3)), g = cross(sub(P[1], P[0]), sub(P[2], P[0])), n = p.nrm.slice(3 * t[0], 3 * t[0] + 3);
        p.idx.push(...(g[0] * n[0] + g[1] * n[1] + g[2] * n[2] < 0 ? [t[0], t[2], t[1]] : t));
      }
    }
  };
  // a box in the frame: centre (u, v), half sizes (hu, hv), from y0 to y1
  const box = (name, u, v, hu, hv, y0, y1, { top = true, bottom = false } = {}) => {
    const c = (su, y, sv) => [u + su * hu, y, v + sv * hv];
    if (top) face(name, [c(-1, y1, -1), c(-1, y1, 1), c(1, y1, 1), c(1, y1, -1)], [0, 1, 0]);
    if (bottom) face(name, [c(-1, y0, -1), c(1, y0, -1), c(1, y0, 1), c(-1, y0, 1)], [0, -1, 0]);
    face(name, [c(-1, y0, 1), c(1, y0, 1), c(1, y1, 1), c(-1, y1, 1)], [0, 0, 1]);
    face(name, [c(1, y0, -1), c(-1, y0, -1), c(-1, y1, -1), c(1, y1, -1)], [0, 0, -1]);
    face(name, [c(1, y0, 1), c(1, y0, -1), c(1, y1, -1), c(1, y1, 1)], [1, 0, 0]);
    face(name, [c(-1, y0, -1), c(-1, y0, 1), c(-1, y1, 1), c(-1, y1, -1)], [-1, 0, 0]);
  };
  // a beam from a to b (u, y, v), w wide and h deep (h along up's side of it): a carved board, a rail, a dragon's neck
  const beam = (name, a, b, w, h, up = [0, 1, 0], ends = true) => {
    const d = unit(sub(b, a)), s = unit(cross(d, up)), t = cross(s, d);
    const P = (p, ks, kt) => [p[0] + s[0] * ks * w / 2 + t[0] * kt * h / 2, p[1] + s[1] * ks * w / 2 + t[1] * kt * h / 2, p[2] + s[2] * ks * w / 2 + t[2] * kt * h / 2];
    for (const [n, q] of [[s, [[1, -1], [1, 1]]], [s.map((x) => -x), [[-1, 1], [-1, -1]]], [t, [[1, 1], [-1, 1]]], [t.map((x) => -x), [[-1, -1], [1, -1]]]]) {
      face(name, [P(a, ...q[0]), P(b, ...q[0]), P(b, ...q[1]), P(a, ...q[1])], n);
    }
    if (!ends) return;
    face(name, [P(b, -1, -1), P(b, 1, -1), P(b, 1, 1), P(b, -1, 1)], d);
    face(name, [P(a, -1, -1), P(a, -1, 1), P(a, 1, 1), P(a, 1, -1)], d.map((x) => -x));
  };
  // the ground under a footprint (its highest and lowest point on a grid)
  const ground = (u, v, hu, hv) => {
    let lo = Infinity, hi = -Infinity;
    for (let a = -hu; a <= hu + 1e-6; a += Math.max(1, hu / 6)) for (let b = -hv; b <= hv + 1e-6; b += Math.max(1, hv / 4)) { const [x, , z] = W(u + a, 0, v + b); const y = terrain.heightAt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    return { lo, hi };
  };
  const floorOf = (u, v, hu, hv) => { const g = ground(u, v, hu, hv); return { y: g.hi + 0.15, foot: g.lo - K.foot }; };
  // the turf over one slope (s along the ridge, d from the ridge out to the eave): a grid of lumps and a sag between the gables,
  // laid t over the boards; its fringe of grass hanging past the eave, ragged
  const turf = (P, n3, sd, hs, hd, yR, slope, t) => {
    const S = K.sod, ns = Math.max(4, Math.round(2 * hs / S.cell)), nd = S.rows, G = [];
    for (let i = 0; i <= nd; i++) {
      const d = hd * i / nd, row = [];
      for (let j = 0; j <= ns; j++) {
        const s = -hs + 2 * hs * j / ns, edge = j === 0 || j === ns;
        const lump = edge ? 0 : S.lump * (hash(j, i, sd) - 0.5) * (i === 0 ? 0.4 : 1) - S.sag * Math.sin(Math.PI * j / ns) * (0.5 + 0.5 * i / nd);
        row.push(P(s, yR - d * slope + t + lump, sd * d));
      }
      G.push(row);
    }
    grid('sod', G);
    const yE = yR - hd * slope;
    for (let j = 0; j < ns; j++) {   // the fringe: each cell's strip of grass hanging from the turf's edge, its own length
      const s0 = -hs + 2 * hs * j / ns, s1 = -hs + 2 * hs * (j + 1) / ns, f0 = S.fringe * (0.6 + 0.6 * hash(j, 7, sd)), f1 = S.fringe * (0.6 + 0.6 * hash(j + 1, 7, sd));
      face('fringe', [P(s0, yE + t, sd * (hd + 0.02)), P(s1, yE + t, sd * (hd + 0.02)), P(s1, yE + t - f1, sd * (hd + 0.12)), P(s0, yE + t - f0, sd * (hd + 0.12))], n3(0, 0.3, sd));
    }
  };
  // a gabled roof over a block (ridge along u when alongU, else along v), of sod (the lumpy turf, the boards under, the turf's edge,
  // the barge boards) or shingle (thin slopes); the gable ends in the wall's material down to the eaves
  const roof = (u, v, hu, hv, yE, rise, alongU, { cover = 'sod', gableMat = 'logs', ends = [-1, 1] } = {}) => {
    const o = K.eave, t = cover === 'sod' ? K.sodT : 0.08;
    const hs = (alongU ? hu : hv) + o * 0.8, hd = (alongU ? hv : hu) + o;
    const P = (s, y, d) => (alongU ? [u + s, y, v + d] : [u + d, y, v + s]);
    const n3 = (ns, ny, nd) => (alongU ? [ns, ny, nd] : [nd, ny, ns]);
    const slope = rise / (hd - o), yEave = yE - o * slope, yR = yE + rise;
    for (const sd of [-1, 1]) {
      const nl = Math.hypot(1, slope), n = n3(0, 1 / nl, sd * slope / nl);
      if (cover === 'sod') turf(P, n3, sd, hs, hd, yR, slope, t);
      else face(cover, [P(-hs, yEave + t, sd * hd), P(hs, yEave + t, sd * hd), P(hs, yR + t, 0), P(-hs, yR + t, 0)], n);
      face('soffit', [P(-hs, yEave, sd * hd), P(-hs, yR, 0), P(hs, yR, 0), P(hs, yEave, sd * hd)], n3(0, -1 / nl, -sd * slope / nl));
      face(cover, [P(-hs, yEave, sd * hd), P(hs, yEave, sd * hd), P(hs, yEave + t, sd * hd), P(-hs, yEave + t, sd * hd)], n3(0, 0, sd));
      for (const ss of [-1, 1]) face('soffit', [P(ss * hs, yEave, sd * hd), P(ss * hs, yR, 0), P(ss * hs, yR + t, 0), P(ss * hs, yEave + t, sd * hd)], n3(ss, 0, 0));
    }
    const ws = alongU ? hu : hv, wd = alongU ? hv : hu;
    for (const ss of ends) face(gableMat, [P(ss * ws, yE, -wd), P(ss * ws, yE, wd), P(ss * ws, yE + rise * wd / (hd - o), 0)], n3(ss, 0, 0));
    return { P, hs, hd, yR, yEave, slope, t };
  };
  // a hipped roof of shingles over a block, its eaves overhanging, the ridge along u (short of the ends by the hips)
  const hip = (u, v, hu, hv, yE, rise, { o = K.eave } = {}) => {
    const a = hu + o, b = hv + o, slope = rise / hv, yEave = yE - o * slope, yR = yE + rise, r = Math.max(0, hu - hv);
    const c = (su, sv) => [u + su * a, yEave, v + sv * b], R0 = [u - r, yR, v], R1 = [u + r, yR, v];
    const l = Math.hypot(1, slope);
    face('shingle', [c(-1, 1), c(1, 1), R1, R0], [0, 1 / l, slope / l]);
    face('shingle', [c(1, -1), c(-1, -1), R0, R1], [0, 1 / l, -slope / l]);
    face('shingle', [c(1, 1), c(1, -1), R1], [slope / l, 1 / l, 0]);
    face('shingle', [c(-1, -1), c(-1, 1), R0], [-slope / l, 1 / l, 0]);
    face('soffit', [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)], [0, -1, 0]);
    return { yEave, yR, slope, a, b };
  };
  // a round wall (n sides) from y0 to y1, radius r round (u, v); a conical roof of shingles over it, its finial
  const ring = (name, u, v, r, n, y0, y1) => {
    for (let k = 0; k < n; k++) {
      const a0 = 2 * Math.PI * k / n, a1 = 2 * Math.PI * (k + 1) / n, am = (a0 + a1) / 2;
      const c = (a, y) => [u + r * Math.cos(a), y, v + r * Math.sin(a)];
      face(name, [c(a0, y0), c(a1, y0), c(a1, y1), c(a0, y1)], [Math.cos(am), 0, Math.sin(am)]);
    }
  };
  const cone = (u, v, r, n, yE, rise) => {
    const o = K.eave * 0.8, ro = r + o, slope = rise / r, yEave = yE - o * slope, apex = [u, yE + rise, v], l = Math.hypot(1, slope);
    for (let k = 0; k < n; k++) {
      const a0 = 2 * Math.PI * k / n, a1 = 2 * Math.PI * (k + 1) / n, am = (a0 + a1) / 2;
      const c = (a, rr, y) => [u + rr * Math.cos(a), y, v + rr * Math.sin(a)];
      face('shingle', [c(a0, ro, yEave), c(a1, ro, yEave), apex], [slope * Math.cos(am) / l, 1 / l, slope * Math.sin(am) / l]);
      face('soffit', [c(a0, ro, yEave), c(a0, r, yE), c(a1, r, yE), c(a1, ro, yEave)], [0, -1, 0]);
    }
    box('copper', u, v, 0.1, 0.1, yE + rise - 0.2, yE + rise + 1.0, {});
  };
  // a flat carving: an outline (x, y) in a plane, cut from a board w thick; at(x, y, k) the point k of the half thickness off
  // the plane. The faces' cut by ear clipping (the outline need not be convex), its edges' sides square to it
  const carving = (name, outline, at, w) => {
    const Q = (i, k) => at(...outline[i], k * w / 2), n = outline.length;
    const up = unit(sub(Q(0, 1), Q(0, -1)));
    let area = 0; for (let i = 0; i < n; i++) { const [a, b] = outline[i], [c, d] = outline[(i + 1) % n]; area += a * d - c * b; }
    const left = (i, j, k) => { const [a, b] = outline[i], [c, d] = outline[j], [e, f] = outline[k]; return Math.sign(area) * ((c - a) * (f - b) - (d - b) * (e - a)); };
    const inside = (m, i, j, k) => left(i, j, m) > 0 && left(j, k, m) > 0 && left(k, i, m) > 0;
    const ring = [...outline.keys()];
    while (ring.length > 3) {
      const at3 = ring.findIndex((j, r) => { const i = ring[(r + ring.length - 1) % ring.length], k = ring[(r + 1) % ring.length];
        return left(i, j, k) > 1e-9 && !ring.some((m) => m !== i && m !== j && m !== k && inside(m, i, j, k)); });
      const r = at3 < 0 ? 0 : at3, i = ring[(r + ring.length - 1) % ring.length], j = ring[r], k = ring[(r + 1) % ring.length];
      for (const sk of [-1, 1]) face(name, [Q(i, sk), Q(j, sk), Q(k, sk)], up.map((x) => x * sk));
      ring.splice(r, 1);
    }
    for (const sk of [-1, 1]) face(name, ring.map((i) => Q(i, sk)), up.map((x) => x * sk));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n, e = sub(Q(j, 0), Q(i, 0)), out = unit(cross(e, up)).map((x) => x * Math.sign(area));
      face(name, [Q(i, -1), Q(j, -1), Q(j, 1), Q(i, 1)], out);
    }
  };
  // a carved dragon's head and neck, in the barge board's plane (x out past the apex, y up from the ridge, m): the neck rising
  // from the board's end with a saw-toothed crest down its back, the head turned out level, a curled snout over open jaws, the
  // lower jaw's tip curled up, a brow and a horn swept back (the Norse stave churches' gable dragons, the sod-roof photo's)
  const DRAGON = [[0.42, 0.48], [0.62, 0.7], [0.74, 0.88], [0.86, 0.94], [1.1, 0.9], [1.32, 0.88], [1.46, 0.95], [1.48, 1.03],
    [1.36, 1.0], [1.12, 1.04], [1.0, 1.08], [1.14, 1.12], [1.4, 1.14], [1.56, 1.18], [1.63, 1.28], [1.55, 1.33], [1.4, 1.3],
    [1.22, 1.33], [1.08, 1.41], [1.02, 1.56], [0.86, 1.63], [0.9, 1.5], [0.8, 1.4], [0.64, 1.34], [0.66, 1.18], [0.5, 1.1],
    [0.53, 0.93], [0.38, 0.84], [0.41, 0.67]];
  // the dragon heads at a gable's peak (the sod-roof photo): the two barge boards run up the slopes, cross at the apex and stand
  // on past it, each ending in a carved dragon's head (DRAGON) turned out, a painted eye standing proud on each side; all in the
  // gable's plane (s), so the pair reads as an X with two heads against the sky
  const dragons = (P, s, yR, hd, slope, t) => {
    for (const sd of [-1, 1]) {
      const k = (d, dy, ds = 0) => P(s + ds, yR + t + dy, -sd * d), d0 = hd * 0.6;
      beam('carve', k(-d0, 0.05 - d0 * slope), k(0.5, 0.6), 0.1, 0.28);   // the barge board, up its slope and past the apex
      carving('carve', DRAGON, (x, y, ds) => k(x, y, ds), 0.12);
      beam('fan', k(1.17, 1.24, -0.11), k(1.17, 1.24, 0.11), 0.07, 0.07);   // the eyes, through the head, in the fans' lighter paint
    }
  };
  // a point on a wall: along it at s, y up, out from its face; the wall's plane at c (sign sv), along u when alongU
  const onWall = (alongU, c, sv) => (s, y, out) => (alongU ? [s, y, c + sv * out] : [c + sv * out, y, s]);
  const wallN = (alongU, sv) => (alongU ? [0, 0, sv] : [sv, 0, 0]);
  // windows on a wall: n of them, centred at y, along the wall at c (sign sv) from s0 to s1; carved: a serpent board over each
  const windows = (alongU, c, s0, s1, sv, y, n, { w = 0.9, h = 1.15, carved = false } = {}) => {
    const at = onWall(alongU, c, sv), nn = wallN(alongU, sv);
    for (let k = 0; k < n; k++) {
      const s = s0 + (s1 - s0) * (k + 0.5) / n;
      const P = (ds, dy, out) => at(s + ds, y + dy, out);
      const quad = (name, hw, hh, out, dy = 0) => face(name, [P(-hw, dy - hh, out), P(hw, dy - hh, out), P(hw, dy + hh, out), P(-hw, dy + hh, out)], nn);
      quad('trim', w / 2 + 0.12, h / 2 + 0.12, 0.04); quad('glass', w / 2, h / 2, 0.06);
      for (const dy of [-h / 2 - 0.12, 0]) quad('trim', w / 2 + 0.12, 0.035, 0.07, dy);   // the sill and the transom bar
      quad('trim', 0.035, h / 2, 0.07);   // the mullion
      // Projecting boards shade the return and protect the end grain.
      if (alongU && sv === 1) {
        box('reveal', s, c + 0.13, w / 2 + 0.20, 0.13, y - h / 2 - 0.18, y - h / 2 - 0.07);
        for (const side of [-1, 1]) {
          const d = side * w / 2;
          face('trim', [P(d,-h/2,0.06),P(d,h/2,0.06),P(d,h/2,0.19),P(d,-h/2,0.19)], [-side,0,0]);
          const e = d + side * 0.10;
          face('trim', [P(d,-h/2,0.19),P(d,h/2,0.19),P(e,h/2,0.19),P(e,-h/2,0.19)], nn);
        }
      }
      if (carved) { quad('carve', w / 2 + 0.3, 0.09, 0.09, h / 2 + 0.26); face('carve', [P(-w / 2 - 0.2, h / 2 + 0.35, 0.09), P(w / 2 + 0.2, h / 2 + 0.35, 0.09), P(0, h / 2 + 0.62, 0.09)], nn); }
    }
  };
  // an arched opening on a wall at s: its door or glass from y0 up h, a half-round head of width w, the carved sunburst fan in
  // the head (rays in two paints), a stone-coloured frame round it
  const arch = (alongU, c, sv, s, y0, w, h, fill = 'glass') => {
    const at = onWall(alongU, c, sv), nn = wallN(alongU, sv), r = w / 2, yS = y0 + h - r, n = 7;
    face('trim', [at(s - r - 0.14, y0, 0.03), at(s + r + 0.14, y0, 0.03), at(s + r + 0.14, yS, 0.03), at(s - r - 0.14, yS, 0.03)], nn);
    // Masonry reveals around the recessed doors and their fanlights.
    for (const sign of [-1, 1]) {
      box('stone', s + sign * (r + 0.145), c + 0.119, 0.135, 0.126, y0, yS, {});
      box('reveal', s + sign * (r + 0.145), c + 0.14, 0.188, 0.16, yS - 0.105, yS, {});
    }
    face(fill, [at(s - r, y0, 0.06), at(s + r, y0, 0.06), at(s + r, yS, 0.06), at(s - r, yS, 0.06)], nn);
    for (let k = 0; k < n; k++) {
      const a0 = Math.PI * k / n, a1 = Math.PI * (k + 1) / n;
      const pt = (a, rr, out) => at(s + rr * Math.cos(a), yS + rr * Math.sin(a), out);
      face('trim', [pt(a0, r, 0.03), pt(a0, r + 0.14, 0.03), pt(a1, r + 0.14, 0.03), pt(a1, r, 0.03)], nn);
      const c0 = a0 + 0.007, c1 = a1 - 0.007, ext = 0.23 + 0.045 * hash(k, s);
      const rr = r + (k === 3 ? 0.39 : 0.285);
      face('stone', [pt(c0,r,ext),pt(c0,rr,ext),pt(c1,rr,ext),pt(c1,r,ext)], nn);
      face('reveal', [pt(c0,r,0.055),pt(c0,r,ext),pt(c1,r,ext),pt(c1,r,0.055)], [-Math.cos((a0+a1)/2),-Math.sin((a0+a1)/2),0]);
      face(k % 2 ? 'fan' : 'carve', [at(s, yS, 0.07), pt(a0, r, 0.07), pt(a1, r, 0.07)], nn);
    }
    face('trim', [at(s - r, yS - 0.05, 0.08), at(s + r, yS - 0.05, 0.08), at(s + r, yS + 0.05, 0.08), at(s - r, yS + 0.05, 0.08)], nn);   // the fan's sill
    for (const k of [-1 / 3, 1 / 3]) face('trim', [at(s + k * w - 0.05, y0, 0.08), at(s + k * w + 0.05, y0, 0.08), at(s + k * w + 0.05, yS, 0.08), at(s + k * w - 0.05, yS, 0.08)], nn);   // the frame's two mullions
    face('trim', [at(s - r, (y0 + yS) / 2 + 0.3, 0.08), at(s + r, (y0 + yS) / 2 + 0.3, 0.08), at(s + r, (y0 + yS) / 2 + 0.4, 0.08), at(s - r, (y0 + yS) / 2 + 0.4, 0.08)], nn);   // its transom
  };
  // a block: a granite storey (or a granite foot), log storeys over it, its gabled roof; windows on its long faces
  const block = (u, v, hu, hv, B, alongU, { winFront = 0, winBack = 0, winEnds = 0, carved = false, roofO = {} } = {}) => {
    const F = floorOf(u, v, hu, hv), yS = F.y + B.stone, yE = yS + (B.logs ?? 0);
    box('stone', u, v, hu, hv, F.foot, yS, { top: false });
    if (B.logs > 0) { box('logs', u, v, hu + 0.08, hv + 0.08, yS, yE, { top: false }); box('soffit', u, v, hu + 0.14, hv + 0.14, yS - 0.12, yS + 0.06, { top: false }); }   // the sill log over the granite
    const R = roof(u, v, hu, hv, yE, B.rise, alongU, { gableMat: B.logs > 0 ? 'logs' : 'stone', ...roofO });
    const L = alongU ? hu : hv, D = alongU ? hv : hu, c = alongU ? v : u, s = alongU ? u : v;
    for (let y = F.y + 1.6; y < yE - 1.0; y += 3.0) {
      const off = y > yS ? 0.08 : 0;
      if (winFront) windows(alongU, c + D + off, s - L + 1.5, s + L - 1.5, 1, y, winFront, { carved });
      if (winBack) windows(alongU, c - D - off, s - L + 1.5, s + L - 1.5, -1, y, winBack);
      if (winEnds) for (const se of [-1, 1]) windows(!alongU, s + se * (L + off), c - D + 1, c + D - 1, se, y, winEnds);
    }
    return { F, yE, R };
  };
  // log corner posts: the notched log ends standing out at a log block's corners
  const corners = (u, v, hu, hv, y0, y1) => { for (const su of [-1, 1]) for (const sv of [-1, 1]) box('logs', u + su * (hu + 0.1), v + sv * (hv + 0.1), 0.16, 0.16, y0, y1, {}); };
  // a brick chimney with its tiled cap
  const chimney = (u, v, y0, y1) => { box('brick', u, v, 0.45, 0.45, y0, y1, {}); box('brick', u, v, 0.6, 0.6, y1, y1 + 0.18, {}); box('shingle', u, v, 0.32, 0.32, y1 + 0.18, y1 + 0.55, {}); };

  const Fr = K.front, Tw = K.tower, Tu = K.turret, Or = K.oriel, Wg = K.wing, Bk = K.back;
  // the east wing: its long side to the lake (v > 0): two granite storeys, the hipped roof with its dormers to the lake
  const eu = (Fr.u0 + Fr.u1) / 2, ehu = (Fr.u1 - Fr.u0) / 2, ehv = Fr.dep / 2;
  const EF = floorOf(eu, 0, ehu, ehv), eyE = EF.y + Fr.stone;
  box('stone', eu, 0, ehu, ehv, EF.foot, eyE, { top: false });
  box('soffit', eu, 0, ehu + 0.1, ehv + 0.1, eyE - 0.25, eyE, { top: false });   // the eaves' board
  // A dark fascia, a drip ledge and rafter tails below the lake eaves.
  box('trim', eu, ehv+0.12, ehu, 0.18, eyE-0.46, eyE-0.35, { bottom:true });
  for (let i = 0; i < 23; i++) {
    box('reveal', Fr.u0 + 0.55 + 1.09*i, ehv + 0.3, 0.081, 0.3, eyE - 0.34, eyE - 0.06, { top:false, bottom:true });
  }
  const ER = hip(eu, 0, ehu, ehv, eyE, Fr.rise);
  for (let k = 0; k < Fr.dormers; k++) {   // the dormers: a small gabled window on the lake's slope
    const du = Fr.u0 + 4 + (Fr.u1 - Fr.u0 - 8) * k / (Fr.dormers - 1), dv = ehv - 1.6, y0 = eyE + (ehv - dv) * ER.slope, hw = 0.8;
    box('shingle', du, dv + 0.4, hw, 0.9, eyE + 0.3, y0 + 1.1, { top: false });
    roof(du, dv + 0.4, hw, 0.9, y0 + 1.1, 0.7, false, { cover: 'shingle', gableMat: 'shingle', ends: [1] });
    windows(true, dv + 1.32, du - 0.5, du + 0.5, 1, y0 + 0.6, 1, { w: 0.7, h: 0.7 });
  }
  const front = ehv;   // the lake face (v)
  // ground floor: the three arched doors in the middle, arched windows each side; upper floor: windows with serpent boards
  for (const s of K.arches) arch(true, front, 1, s, EF.y, 2.4, 3.3, 'glass');
  for (const s of [-10.5, 9.0]) arch(true, front, 1, s, EF.y + 0.7, 2.0, 2.4);
  windows(true, front, -3.5, 6.0, 1, EF.y + 4.9, 3, { w: 1.3, h: 1.3, carved: true });
  windows(true, front, 7.5, 11.0, 1, EF.y + 4.9, 1, { w: 1.1, h: 1.2, carved: true });
  windows(true, -front, Fr.u0 + 1.5, Fr.u1 - 1.5, -1, EF.y + 1.8, 6);
  windows(true, -front, Fr.u0 + 1.5, Fr.u1 - 1.5, -1, EF.y + 4.9, 6);
  // the oriel: a carved timber box out from the upper floor, its windows on three faces, carved panels under them, a little roof
  {
    const y0 = EF.y + Or.y0, y1 = y0 + Or.h, v0 = front, v1 = front + Or.out, hu = Or.w / 2;
    box('timber', Or.u, (v0 + v1) / 2, hu, Or.out / 2, y0, y1, { bottom: true, top: false });
    beam('carve', [Or.u - hu + 0.2, y0, v1 - 0.1], [Or.u - hu + 0.2, y0 - 0.7, v0 + 0.05], 0.18, 0.18);   // the carved brackets under it
    beam('carve', [Or.u + hu - 0.2, y0, v1 - 0.1], [Or.u + hu - 0.2, y0 - 0.7, v0 + 0.05], 0.18, 0.18);
    windows(true, v1, Or.u - hu + 0.2, Or.u + hu - 0.2, 1, y0 + 1.6, 3, { w: 0.6, h: 0.9 });
    face('carve', [[Or.u - hu + 0.15, y0 + 0.2, v1 + 0.04], [Or.u + hu - 0.15, y0 + 0.2, v1 + 0.04], [Or.u + hu - 0.15, y0 + 0.9, v1 + 0.04], [Or.u - hu + 0.15, y0 + 0.9, v1 + 0.04]], [0, 0, 1]);
    for (const se of [-1, 1]) windows(false, Or.u + se * hu, v0 + 0.2, v1 - 0.2, se, y0 + 1.6, 1, { w: 0.4, h: 0.9 });
    const l = Math.hypot(1, 0.6);
    face('shingle', [[Or.u - hu - 0.15, y1 - 0.05, v1 + 0.25], [Or.u + hu + 0.15, y1 - 0.05, v1 + 0.25], [Or.u + hu + 0.15, y1 + 0.5, v0], [Or.u - hu - 0.15, y1 + 0.5, v0]], [0, 1 / l, 0.6 / l]);
  }
  // the square tower at the north end: granite to the second floor, the timber storey of windows over it, its low hipped roof
  {
    const F = floorOf(Tw.u, Tw.v, Tw.w / 2, Tw.w / 2), yS = F.y + Tw.stone, yE = yS + Tw.timber, h = Tw.w / 2;
    box('stone', Tw.u, Tw.v, h, h, F.foot, yS, { top: false });
    box('trim', Tw.u, Tw.v, h + 0.12, h + 0.12, yS - 0.3, yS, { top: false });   // the string course under the timber storey
    for (const off of [-.54, 0.04, 2.45]) {
      box('trim', Tw.u, Tw.v, h+0.24, h+0.24, yS+off, yS+off+0.085, { bottom:true });
    }
    box('timber', Tw.u, Tw.v, h + 0.15, h + 0.15, yS, yE, { top: false });
    for (const [alongU, c, sv] of [[true, Tw.v + h + 0.15, 1], [true, Tw.v - h - 0.15, -1], [false, Tw.u - h - 0.15, -1], [false, Tw.u + h + 0.15, 1]]) {
      const s = alongU ? Tw.u : Tw.v;
      windows(alongU, c, s - h + 0.4, s + h - 0.4, sv, yS + Tw.timber / 2, 4, { w: 0.95, h: 1.4 });
    }
    windows(true, Tw.v + h, Tw.u - h + 1, Tw.u + h - 1, 1, F.y + 4.9, 1, { w: 1.3, h: 1.4, carved: true });
    arch(true, Tw.v + h, 1, Tw.u, F.y + 0.6, 2.6, 2.4);
    for (const se of [-1, 1]) windows(false, Tw.u + se * h, Tw.v - h + 1, Tw.v + h - 1, se, F.y + 4.9, 1, { w: 1.0, h: 1.3 });
    hip(Tw.u, Tw.v, h + 0.15, h + 0.15, yE, Tw.rise, { o: 1.0 });
  }
  // the round turret at the south end: granite, its corbelled band of little arches, small windows above and below, the cone
  {
    const F = floorOf(Tu.u, Tu.v, Tu.r, Tu.r), yE = F.y + Tu.stone, yb = F.y + Tu.band;
    ring('stone', Tu.u, Tu.v, Tu.r, Tu.n, F.foot, yE);
    ring('stone', Tu.u, Tu.v, Tu.r + 0.22, Tu.n, yb, yb + 0.75);   // the corbelled band
    ring('trim', Tu.u, Tu.v, Tu.r + 0.24, Tu.n, yb + 0.75, yb + 0.85);
    for (let k = 0; k < Tu.n; k++) {   // its little arches under the band: dark half-rounds
      const a = 2 * Math.PI * (k + 0.5) / Tu.n, cu = Tu.u + (Tu.r + 0.02) * Math.cos(a), cv = Tu.v + (Tu.r + 0.02) * Math.sin(a), tu = -Math.sin(a), tv = Math.cos(a);
      const P = (ds, dy) => [cu + tu * ds, yb + dy, cv + tv * ds];
      face('soffit', [P(-0.32, -0.5), P(0.32, -0.5), P(0.32, -0.12), P(-0.32, -0.12)], [Math.cos(a), 0, Math.sin(a)]);
      face('soffit', [P(-0.32, -0.12), P(0.32, -0.12), P(0, 0.08)], [Math.cos(a), 0, Math.sin(a)]);
    }
    for (const a of [-0.6, 0.4, 1.2, 1.9]) for (const y of [F.y + 2.2, yb + 1.9]) {   // the windows facing the lake and the south
      const nu = Math.cos(a), nv = Math.sin(a), tu = -nv, tv = nu, X = (ds, dy, o) => [Tu.u + (Tu.r + o) * nu + tu * ds, y + dy, Tu.v + (Tu.r + o) * nv + tv * ds];
      face('trim', [X(-0.55, -0.65, 0.03), X(0.55, -0.65, 0.03), X(0.55, 0.65, 0.03), X(-0.55, 0.65, 0.03)], [nu, 0, nv]);
      face('glass', [X(-0.42, -0.52, 0.06), X(0.42, -0.52, 0.06), X(0.42, 0.52, 0.06), X(-0.42, 0.52, 0.06)], [nu, 0, nv]);
    }
    cone(Tu.u, Tu.v, Tu.r + 0.1, Tu.n, yE, Tu.rise);
    box('stone', Tu.u - 2.4, Tu.v - 3.2, 0.6, 0.6, yE - 1, yE + Tu.rise + 0.4, {});   // the chimney behind it
  }
  // a sod wing: dark timber over a granite foot between carved posts, under sod, red brick chimneys through the turf; centred at
  // (cs, cc) in (along, across) of its ridge (along u when alongU), half its length hl and its width hw, n windows on its outer
  // face (side so across the ridge), its gable ends, its chimneys (along, across the ridge); B its storeys (the wings')
  const sodWing = (cs, cc, hl, hw, alongU, so, n, ends, chims, B = Wg) => {
    const uv = (s, c) => (alongU ? [s, c] : [c, s]), [cu, cv] = uv(cs, cc), [hu, hv] = alongU ? [hl, hw] : [hw, hl];
    const Wb = block(cu, cv, hu, hv, B, alongU, { roofO: { ends } });
    corners(cu, cv, hu, hv, Wb.F.y + B.stone, Wb.yE);
    const out = cc + so * (hw + 0.08);
    windows(alongU, out, cs - hl + 1.5, cs + hl - 1.0, so, Wb.F.y + B.stone + 1.6, n);
    for (let j = 0; j <= n; j++) {   // the carved posts between the bays
      const [pu, pv] = uv(cs - hl + 0.5 + (2 * hl - 1.5) * j / n, out + so * 0.06), [qu, qv] = alongU ? [0.16, 0.1] : [0.1, 0.16];
      box('carve', pu, pv, qu, qv, Wb.F.y + B.stone, Wb.yE - 0.1, {});
    }
    for (const [s, c] of chims) chimney(...uv(s, c), Wb.yE + 1.0, Wb.R.yR + 1.3);
    return Wb;
  };
  // the north and south wings back from the east wing's ends, windows on their outer faces
  for (const [k, wu] of K.wingsU.entries()) {
    const wv = -ehv - Wg.len / 2 + 0.5;
    sodWing(wv, wu, Wg.len / 2, Wg.wid / 2, false, k ? 1 : -1, 5, [-1], [[wv - 4.5, wu + 0.5], [wv + 5.5, wu + 0.5]]);
  }
  // the north wing's range on past the square tower, set back from its face: its long wall, windows and turf to the lake, its
  // gable to the north, its south end run into the tower; the brick chimney and the red-painted vent on the lake's slope
  {
    const Nr = K.north, nu = (Nr.u0 + Nr.u1) / 2, nv = Nr.front - Wg.wid / 2;
    const Nb = sodWing(nu, nv, (Nr.u1 - Nr.u0) / 2, Wg.wid / 2, true, 1, Nr.windows, [-1], [[Nr.chimney, nv + 0.9]], { ...Wg, stone: Nr.stone });
    // the vent: a squat painted box halfway down the lake's slope, its foot in the turf, dark louvres across its lake face, under
    // a dark board cap
    const R = Nb.R, d = 2.2, yT = R.yR + R.t - R.slope * d;
    box('vent', Nr.vent, nv + d, 0.42, 0.3, yT - 0.4, yT + 0.85, {});
    for (const y of [0.2, 0.42, 0.64]) box('soffit', Nr.vent, nv + d + 0.31, 0.34, 0.025, yT + y, yT + y + 0.08, {});
    box('soffit', Nr.vent, nv + d, 0.52, 0.4, yT + 0.85, yT + 0.97, {});
  }
  // the west wing between them: logs under shingles; its cross gable to the courtyard, the carved beams ending in dragon heads
  const bv = -ehv - Wg.len + Bk.dep / 2 + 0.5, bu0 = K.wingsU[0] + Wg.wid / 2, bu1 = K.wingsU[1] - Wg.wid / 2, bu = (bu0 + bu1) / 2, bhu = (bu1 - bu0) / 2;
  const Bw = block(bu, bv, bhu, Bk.dep / 2, Bk, true, { winFront: 5, roofO: { cover: 'shingle' } });
  {
    const X = Bk.cross, cv = bv + Bk.dep / 2 + X.out / 2 - 0.3;
    box('logs', bu, cv, X.w / 2, X.out / 2, Bw.F.y + Bk.stone, Bw.yE, { top: false });
    const R = roof(bu, cv, X.w / 2, X.out / 2, Bw.yE, X.rise, false, { cover: 'shingle', ends: [1] });
    dragons(R.P, R.hs, R.yR, R.hd, R.slope, R.t);
    windows(true, cv + X.out / 2 + 0.08, bu - X.w / 2 + 1, bu + X.w / 2 - 1, 1, Bw.yE - 1.3, 2, { carved: true });
  }
  // the dragon heads at the west wing's own gables, over the wings' roofs
  for (const su of [-1, 1]) dragons(Bw.R.P, su * Bw.R.hs, Bw.R.yR, Bw.R.hd, Bw.R.slope, Bw.R.t);
  // the east wing's stone chimneys through its roof
  for (const u of [-9, 6]) box('stone', u, -2.0, 0.75, 0.75, eyE, eyE + Fr.rise + 0.4, {});

  // the grounds: the sand path from the arched doors down across the lawn, laid a hand over the ground, its rows fixed in number
  // by its length: it runs on past the beach's sand line and narrows to a point on the sand, in the sand's own tone, so its end
  // goes into the beach; the split-rail fence along the lawn's lake edge with its gap for the path
  {
    const Pa = K.path, v0 = front + 0.3, v1 = Pa.sand + Pa.onto, rows = Math.ceil((v1 - v0) / Pa.step), G = [];
    for (let k = 0; k <= rows; k++) {
      const v = v0 + (v1 - v0) * k / rows, narrow = Math.min(1, 0.15 + 0.85 * (rows - k) / Pa.taper);
      const row = [-1, 0, 1].map((q) => { const u = Pa.u + q * narrow * Pa.w / 2 * (1 + 0.15 * Math.sin(v * 0.7 + q)), [x, z] = toWorld(O, u, v); return [u, terrain.heightAt(x, z) + 0.06, v]; });
      G.push(row);
    }
    grid('path', G);
  }
  {
    const Fe = K.fence, posts = [];
    for (let u = Fe.u0; u <= Fe.u1 + 1e-6; u += Fe.step) if (Math.abs(u - K.path.u) > Fe.gap) posts.push(u);
    const yAt = (u) => { const [x, z] = toWorld(O, u, Fe.v); return terrain.heightAt(x, z); };
    for (const u of posts) box('rail', u, Fe.v, 0.07, 0.07, yAt(u) - 0.3, yAt(u) + Fe.post, {});
    for (let i = 0; i + 1 < posts.length; i++) {
      const a = posts[i], b = posts[i + 1];
      if (b - a > Fe.step + 1e-6) continue;   // the path's gap
      for (const h of Fe.rails) beam('rail', [a, yAt(a) + h, Fe.v + 0.05], [b, yAt(b) + h, Fe.v + 0.05], 0.09, 0.12, [0, 1, 0], false);
    }
  }
  // the duplex on its own footprint: its long side along world x, its front (+v) toward the lake (down the shore distance's slope)
  {
    const D = K.duplex, [x, z] = D.at, s = terrain.shoreDistance(x, z + 3) - terrain.shoreDistance(x, z - 3) > 0 ? -1 : 1;
    O = { x, z, fu: [1, 0], fv: [0, s] };
    const Db = block(0, 0, D.len / 2, D.dep / 2, D, true, { winFront: 3, winBack: 3, winEnds: 1 });
    corners(0, 0, D.len / 2, D.dep / 2, Db.F.y + D.stone, Db.yE);
    const Q = D.porch, Pb = block(0, D.dep / 2 + Q.dep / 2 - 0.1, Q.w / 2, Q.dep / 2, { stone: Q.stone, logs: 0, rise: Q.rise }, false, { roofO: { ends: [1], gableMat: 'stone' } });
    box('door', 0, D.dep / 2 + 0.06, 0.6, 0.05, Pb.F.y, Pb.F.y + 2.0, {});
  }
  return [...parts.values()].filter((p) => p.idx.length);
}
