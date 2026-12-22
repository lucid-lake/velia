// The harbour's geometry (docking phase 1): Lakeside Marina built from its plan (v2/assets/towns/harbour.json,
// tools/v2-harbour-bake.mjs) as one static mesh, every surface tagged with
// its part (the material v2/render/harbour.js shades procedurally: no texture). Pure: no DOM, no GPU (the tests build it).
//   Floating docks: a composite deck (its boards are the shader's, not geometry), a dark rub rail round the lip, the float's dark
//     body under it, 0.45 m of freeboard; an aluminium gangway with handrails from the bank to each main dock and from the fuel dock
//     up to the crib; the fixed public pier's timber deck.
//   Round piles from the bed with caps, their tops varied by up to ±0.18 m (the shader adds the wet band and the growth at the
//     waterline); a darker band where a pile passes the deck (the contact's occlusion).
//   Cleats on every finger (at its root and its tip, both edges; the lite tier: the tips), power and water pedestals on the main
//     docks (a lamp under the cap), white bumpers on the fingers' outer corners.
//   The rock walls as riprap (deformed icosahedra, 0.7–1.6 m, larger toward the toe, over a rubble core) and the sheet-pile crib
//     with its concrete cap; a light on each entrance head (the plan's colour: red right returning).
//   The fuel kiosk with its canopy and two pumps; the launch ramp's slab. The shore (the plan's `shore`): the beach grill's pavilion with its
//     lake patio, the marina office with its porch, the restrooms and snack bar, the beach grill's order window and patio; the gravel lane and
//     its angled parking with low-poly cars, the paths, the rental craft (render/rentalCraft.js: kayaks on timber racks and the sand,
//     paddles, the pedal boats, and the records of their contact shade on the sand; the pines are the forest's).
//   The neighbours' lines (their boats are the fleet's, v2/sim/anchoredBoats.js slip rows).
//   buildHarbour(H, { tier, neighbours }) → { origin: [x, z], V: ArrayBuffer (STRIDE bytes a vertex), I: Uint32Array, shadowCount
//     (the first indices: the buildings and the canopy, the shadow caster's), box: [x0, y0, z0, x1, y1, z1] world, counts }
//   dynamicHarbour(pose, lines, origin, toWorld, cap, scratch, mark) → the player's own lines, their cleats and the berth's dashed
//     outline on the water (a few hundred vertices, rebuilt a frame while she is tied up or the outline shows)

import { slipPose } from '../sim/berthMark.js';
import { rentalCraft, obox, CRAFT } from './rentalCraft.js';

export const STRIDE = 28;   // f32 × 3 position (from the origin), snorm8 × 4 normal, unorm8 × 4 (part, occlusion, code, 0), f32 × 2 uv (m)
export const PART = Object.freeze({
  deck: 0, rub: 1, float: 2, pile: 3, cap: 4, metal: 5, pedestal: 6, bumper: 7, line: 8, wall: 9, roof: 10, trim: 11, glass: 12,
  rail: 13, terrace: 14, pole: 15, canopy: 17, pump: 18, rock: 19, lamp: 20, gangway: 21, concrete: 22, sheet: 23,
  timber: 24, door: 25, soffit: 26, core: 27,
  car: 28, tyre: 29, gravel: 30, path: 31, hull: 32, berth: 33,
  cloth: 34, tube: 35, sign: 36,   // the other places' beach gear (render/placeMesh.js): a canopy's or a towel's fabric, a pole's or a frame's tube, a painted sign board
});
// the codes the shore's parts carry (their colours: render/harbour.js): a roof's and a wall's finish, a car's paint, a craft's hull
export const ROOF = Object.freeze({ charcoal: 0, brown: 1, grey: 2, green: 3 });
export const WALL = Object.freeze({ blue: 0, timber: 1, cream: 2, grey: 3, green: 4 });
// the detail of each tier (src/core/features.js harbourDetail): full on a desktop or a tablet, lite on a phone or a weak GPU
export const TIERS = Object.freeze({
  full: { pileSides: 10, rockDetail: 1, rockStep: 1.55, cleatsPerFinger: 4, pedestals: 2, bumpers: true, ropeSides: 5, ropeSegs: 10, neighbourLines: true, cars: 99, sheetPans: true },
  lite: { pileSides: 6, rockDetail: 0, rockStep: 1.9, cleatsPerFinger: 2, pedestals: 1, bumpers: false, ropeSides: 3, ropeSegs: 6, neighbourLines: false, cars: 8, sheetPans: false },
});
export const LAMP = Object.freeze({ green: 0, red: 1, white: 2, window: 3, shaded: 4 });   // the code byte of a lamp part
// Shielded path lamps beside shore.paths[1] at the plan's contour heights.
// Office lanterns sit on either side of the window in the lake-facing gable.
export const WALK_LIGHTS = [[12933.65, 2.09, -518.14], [12932.85, 1.48, -524.08], [12932.14, 0.84, -530.18]];
export const OFFICE_LIGHTS = [-3.65, 3.65];
export const HARBOUR = Object.freeze({
  freeboard: 0.45, deckT: 0.07, rubT: 0.2, rubOut: 0.04, floatIn: 0.1, floatBot: -0.35,
  gangwayM: 6, gangwayW: 1.2, railH: 0.95,
  pileR: 0.16, pileJit: 0.18, capR: 0.19,
  rockMin: 0.7, rockMax: 1.6, rockFloor: -2.4,
  headLightH: 2.6, deckY: 0.976,
});

// the dock lines' radius (m): a 16 mm line drawn at 22 mm so it reads from the start view (the Boat view's 36 m), in white braid
export const ROPE_R = 0.022;
// a deterministic hash in [0, 1)
const hash = (a, b = 0, c = 0) => { let h = Math.imul((a * 73856093) ^ (b * 19349663) ^ (c * 83492791), 0x27d4eb2d) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };
const norm3 = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

// the mesh being built: positions relative to the origin, parts, occlusion, codes, uvs; triangles wound counter-clockwise seen
// from the side the normal points to (tri() checks and flips, so the back faces cull)
function makeSink(ox, oz) {
  const P = [], N = [], A = [], U = [], I = [], G = [];
  // G: a house's ground and eave heights (world m; the eave negative on an end wall: TAG) on each of its vertices (0, 0 elsewhere): the shader's splash line, the eave's
  // occlusion and shadow, the drip streaks (S.tag = [ground, eave] while a house is built)
  const sink = { P, N, A, U, I, G, tag: null };
  const vert = (p, n, part, ao = 1, code = 0, u = 0, v = 0) => { P.push(p[0] - ox, p[1], p[2] - oz); N.push(n[0], n[1], n[2]); A.push(part, ao, code); U.push(u, v); G.push(sink.tag?.[0] ?? 0, sink.tag?.[1] ?? 0); return P.length / 3 - 1; };
  const tri = (a, b, c, nHint) => {
    const pa = [P[3 * a], P[3 * a + 1], P[3 * a + 2]], pb = [P[3 * b], P[3 * b + 1], P[3 * b + 2]], pc = [P[3 * c], P[3 * c + 1], P[3 * c + 2]];
    const g = cross(sub(pb, pa), sub(pc, pa)), n = nHint ?? [N[3 * a], N[3 * a + 1], N[3 * a + 2]];
    if (g[0] * n[0] + g[1] * n[1] + g[2] * n[2] >= 0) I.push(a, b, c); else I.push(a, c, b);
  };
  // a flat quad: corners in order round the face, its normal; uv per corner
  const quad = (q, n, part, uv = [[0, 0], [1, 0], [1, 1], [0, 1]], ao = [1, 1, 1, 1], code = 0) => {
    const k = q.map((p, i) => vert(p, n, part, ao[i], code, uv[i][0], uv[i][1]));
    tri(k[0], k[1], k[2], n); tri(k[0], k[2], k[3], n);
  };
  return Object.assign(sink, { vert, tri, quad });
}
// the tag bytes: the ground at 1/16 m (0 to 15.9 m), the eave at 1/8 m (0 to 15.9 m; negative: an end wall or a gable, whose
// value is the ridge: no eave over it); 0 eave: no house
export const TAG = Object.freeze({ groundK: 16, eaveK: 8 });

// a shore building's dressing at the ground: a drip bed of bark mulch round its foundation (from bedIn to ringOff out from the
// walls) on the ground's heights sampled round it (the plan's ring: one every ringStep m at ringOff, tools/v2-harbour-bake.mjs),
// The ring's points: counter-clockwise from the (−u, −v) corner, nW along each
// long side and nD along each end
export const DRESS = Object.freeze({ ringOff: 0.9, ringStep: 2.0, bedIn: 0.1, bedLift: 0.06 });
function ringUV(w, d, off, nW, nD) {
  const hw = w / 2 + off, hd = d / 2 + off, pts = [];
  for (let i = 0; i < nW; i++) pts.push([-hw + (2 * hw * i) / nW, -hd]);
  for (let i = 0; i < nD; i++) pts.push([hw, -hd + (2 * hd * i) / nD]);
  for (let i = 0; i < nW; i++) pts.push([hw - (2 * hw * i) / nW, hd]);
  for (let i = 0; i < nD; i++) pts.push([-hw, hd - (2 * hd * i) / nD]);
  return pts;
}
export function houseRing(b, off = DRESS.ringOff) {
  const nW = Math.max(1, Math.ceil((b.w + 2 * DRESS.ringOff) / DRESS.ringStep)), nD = Math.max(1, Math.ceil((b.d + 2 * DRESS.ringOff) / DRESS.ringStep));
  const e = b.dir, ez = [-e[1], e[0]], uv = ringUV(b.w, b.d, off, nW, nD);
  return { nW, nD, uv, world: uv.map(([u, v]) => [b.x + e[0] * u + ez[0] * v, b.z + e[1] * u + ez[1] * v]) };
}

// an oriented box: centre (x, z), floor y0 to top y1, the long axis e (unit [x, z]) with half length hl, half width hw. parts: { top,
// side, end, bottom } (null: that face left out); the uvs in metres (top: along, across; sides: along or across, y)
function box(S, x, z, y0, y1, e, hl, hw, parts, { ao = null, code = 0 } = {}) {
  const ex = [e[0], 0, e[1]], ez = [-e[1], 0, e[0]];
  const at = (sx, y, sz) => [x + ex[0] * hl * sx + ez[0] * hw * sz, y, z + ex[2] * hl * sx + ez[2] * hw * sz];
  const aoB = ao?.bottom ?? 1, aoT = ao?.top ?? 1;
  if (parts.top != null) S.quad([at(-1, y1, -1), at(1, y1, -1), at(1, y1, 1), at(-1, y1, 1)], [0, 1, 0], parts.top, [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]], undefined, code);
  if (parts.bottom != null) S.quad([at(-1, y0, -1), at(-1, y0, 1), at(1, y0, 1), at(1, y0, -1)], [0, -1, 0], parts.bottom, [[-hl, -hw], [-hl, hw], [hl, hw], [hl, -hw]], undefined, code);
  for (const sz of [-1, 1]) if (parts.side != null) S.quad([at(-1, y0, sz), at(1, y0, sz), at(1, y1, sz), at(-1, y1, sz)], [ez[0] * sz, 0, ez[2] * sz], parts.side, [[-hl, y0], [hl, y0], [hl, y1], [-hl, y1]], [aoB, aoB, aoT, aoT], code);
  for (const sx of [-1, 1]) if ((parts.end ?? parts.side) != null) S.quad([at(sx, y0, -1), at(sx, y0, 1), at(sx, y1, 1), at(sx, y1, -1)], [ex[0] * sx, 0, ex[2] * sx], parts.end ?? parts.side, [[-hw, y0], [hw, y0], [hw, y1], [-hw, y1]], [aoB, aoB, aoT, aoT], code);
}
// a steel sheet-pile face along a → b on the side sz (±1) of a wall of half width hw, from y0 to y1: the piles' pans in geometry
// (SHEET: a trapezoid every pitch, out at the face, in by depth, each facet its own normal; code 1: the shader adds no bend of its
// own), the wall's ends flat; uv: along (m), y
export const SHEET = Object.freeze({ pitch: 0.6, depth: 0.16, prof: [[0, 0], [0.14, 0], [0.3, 1], [0.44, 1], [0.6, 0]], from: -0.9 });
function sheetFace(S, a, b, y0, y1, hw, sz) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-6, e = [dx / L, dz / L], ez = [-e[1], e[0]];
  const n = Math.max(1, Math.round(L / SHEET.pitch)), pitch = L / n;
  const at = (s, d, y) => { const o = sz * (hw - d * SHEET.depth); return [a[0] + e[0] * s + ez[0] * o, y, a[1] + e[1] * s + ez[1] * o]; };
  const yB = Math.max(y0, Math.min(SHEET.from, y1));
  if (yB > y0) S.quad([at(0, 0, y0), at(L, 0, y0), at(L, 0, yB), at(0, 0, yB)], [ez[0] * sz, 0, ez[1] * sz], PART.sheet, [[0, y0], [L, y0], [L, yB], [0, yB]]);   // under the water: flat, silted
  for (let k = 0; k < n; k++) for (let j = 0; j + 1 < SHEET.prof.length; j++) {
    const [u0, d0] = SHEET.prof[j], [u1, d1] = SHEET.prof[j + 1], s0 = (k + u0 / SHEET.pitch) * pitch, s1 = (k + u1 / SHEET.pitch) * pitch;
    const ds = s1 - s0, dd = (d1 - d0) * SHEET.depth;   // the facet's run along and its step inward
    const nn = norm3([ez[0] * sz * ds + e[0] * dd * sz * sz, 0, ez[1] * sz * ds + e[1] * dd * sz * sz]);
    S.quad([at(s0, d0, yB), at(s1, d1, yB), at(s1, d1, y1), at(s0, d0, y1)], nn, PART.sheet, [[s0, yB], [s1, yB], [s1, y1], [s0, y1]], undefined, 1);
  }
}
// a box between two world points a, b (along), half width hw
function boxAB(S, a, b, y0, y1, hw, parts, o) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-6;
  box(S, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, y0, y1, [dx / L, dz / L], L / 2, hw, parts, o);
}
// a vertical cylinder: rings at ys (with their occlusion), r, sides; a cap disc on top when capPart != null
function cyl(S, x, z, ys, r, sides, part, { aos = null, capPart = null, code = 0, rTop = null } = {}) {
  const rings = ys.map((y, k) => {
    const rr = k === ys.length - 1 && rTop != null ? rTop : r;
    const out = [];
    for (let i = 0; i <= sides; i++) { const a = (i / sides) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); out.push(S.vert([x + c * rr, y, z + s * rr], [c, 0, s], part, aos ? aos[k] : 1, code, (i / sides) * Math.PI * 2 * r, y)); }
    return out;
  });
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < sides; i++) {
    const a = rings[k][i], b = rings[k][i + 1], c = rings[k + 1][i + 1], d = rings[k + 1][i];
    const am = (i + 0.5) / sides * Math.PI * 2, n = [Math.cos(am), 0, Math.sin(am)];
    S.tri(a, b, c, n); S.tri(a, c, d, n);
  }
  if (capPart != null) {
    const y = ys[ys.length - 1], rr = rTop ?? r, c0 = S.vert([x, y, z], [0, 1, 0], capPart, 1, code, 0, 0);
    const ring = []; for (let i = 0; i <= sides; i++) { const a = (i / sides) * Math.PI * 2; ring.push(S.vert([x + Math.cos(a) * rr, y, z + Math.sin(a) * rr], [0, 1, 0], capPart, 1, code, Math.cos(a) * rr, Math.sin(a) * rr)); }
    for (let i = 0; i < sides; i++) S.tri(c0, ring[i], ring[i + 1], [0, 1, 0]);
  }
}
// a timber pile as a real log: its section a little out of round, a slight taper and lean, every pile its own (seed); a ragged,
// sloped broken top with its end grain (part pile code 2) when ragged; code: 0 a dock pile (dark, treated), 1 an old piling
// (weathered silver)
function logPile(S, x, z, ys, r, sides, seed, { aos = null, lean = 0.02, taper = 0.9, ragged = 0, code = 0, endGrain = true } = {}) {
  const la = hash(seed, 31) * Math.PI * 2, lx = Math.cos(la) * lean, lz = Math.sin(la) * lean, y0 = ys[0];
  const rad = (i) => r * (0.94 + 0.12 * hash(seed, i % sides, 33));
  const top = ys[ys.length - 1], H = Math.max(top - y0, 0.1);
  const cut = (i) => (ragged ? (hash(seed, i % sides, 35) - 0.5) * ragged + Math.cos((i / sides) * Math.PI * 2 - hash(seed, 37) * 6.28) * ragged * 0.8 : 0);
  const P = (i, y, k) => { const a = (i / sides) * Math.PI * 2, t = (y - y0) / H, rr = rad(i) * (1 - (1 - taper) * t); return [x + Math.cos(a) * rr + lx * (y - y0), y, z + Math.sin(a) * rr + lz * (y - y0)]; };
  const rings = ys.map((y, k) => { const out = []; for (let i = 0; i <= sides; i++) { const yy = k === ys.length - 1 ? y + cut(i) : y; const a = (i / sides) * Math.PI * 2; out.push(S.vert(P(i, yy, k), [Math.cos(a), 0, Math.sin(a)], PART.pile, aos ? aos[k] : 1, code, (i / sides) * Math.PI * 2 * r, yy)); } return out; });
  for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < sides; i++) {
    const am = (i + 0.5) / sides * Math.PI * 2, n = [Math.cos(am), 0, Math.sin(am)];
    S.tri(rings[k][i], rings[k][i + 1], rings[k + 1][i + 1], n); S.tri(rings[k][i], rings[k + 1][i + 1], rings[k + 1][i], n);
  }
  if (ragged && endGrain) {   // the broken top: its end grain, following the ragged rim (full tier)
    const cx = x + lx * H, cz = z + lz * H, c0 = S.vert([cx, top + ragged * 0.2, cz], [0, 1, 0], PART.pile, 0.9, 2, 0, 0);
    const rim = []; for (let i = 0; i <= sides; i++) { const q = P(i, top + cut(i), ys.length - 1); rim.push(S.vert(q, [0, 1, 0], PART.pile, 0.8, 2, q[0] - cx, q[2] - cz)); }
    for (let i = 0; i < sides; i++) S.tri(c0, rim[i], rim[i + 1], [0, 1, 0]);
  }
}
// a tube along points (a rope): sides round it, radius r
function tube(S, pts, r, sides, part, code = 0) {
  let prev = null, along = 0;
  for (let k = 0; k < pts.length; k++) {
    const p = pts[k], q = pts[Math.min(k + 1, pts.length - 1)], o = pts[Math.max(k - 1, 0)];
    const t = norm3(sub(q, o)), up = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], b1 = norm3(cross(t, up)), b2 = cross(b1, t);
    if (k > 0) along += Math.hypot(...sub(p, pts[k - 1]));
    const ring = [];
    for (let i = 0; i <= sides; i++) { const a = (i / sides) * Math.PI * 2, n = [b1[0] * Math.cos(a) + b2[0] * Math.sin(a), b1[1] * Math.cos(a) + b2[1] * Math.sin(a), b1[2] * Math.cos(a) + b2[2] * Math.sin(a)]; ring.push(S.vert([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, part, 1, code, i / sides, along)); }
    if (prev) for (let i = 0; i < sides; i++) { S.tri(prev[i], prev[i + 1], ring[i + 1], null); S.tri(prev[i], ring[i + 1], ring[i], null); }
    prev = ring;
  }
}
// a sagging line from a to b (world), sag m at its middle, segs pieces
export function sagLine(a, b, sag, segs) {
  const out = [];
  for (let k = 0; k <= segs; k++) { const u = k / segs; out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u - sag * 4 * u * (1 - u), a[2] + (b[2] - a[2]) * u]); }
  return out;
}

// ---- the rock shapes: icosahedra (detail 0: 12 vertices; 1: 42), each vertex pushed out or in by a hash, flattened a little ----
const ICO = (() => {
  const t = (1 + Math.sqrt(5)) / 2;
  const v = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm3);
  const f = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  return { v, f };
})();
function icosphere(detail) {
  let v = ICO.v.map((p) => p.slice()), f = ICO.f.map((q) => q.slice());
  for (let d = 0; d < detail; d++) {
    const mid = new Map(), nf = [];
    const m = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (!mid.has(k)) { v.push(norm3([(v[a][0] + v[b][0]) / 2, (v[a][1] + v[b][1]) / 2, (v[a][2] + v[b][2]) / 2])); mid.set(k, v.length - 1); } return mid.get(k); };
    for (const [a, b, c] of f) { const ab = m(a, b), bc = m(b, c), ca = m(c, a); nf.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]); }
    f = nf;
  }
  return { v, f };
}
export const ROCK_SHAPES = 4;
function rockShapes(detail) {
  const base = icosphere(detail);
  return Array.from({ length: ROCK_SHAPES }, (_, s) => {
    const v = base.v.map((p, i) => { const k = 0.72 + 0.5 * hash(i, s, 7); const fl = 0.62 + 0.18 * hash(s, 3); return [p[0] * k, p[1] * k * fl, p[2] * k * (0.85 + 0.25 * hash(s, 5))]; });
    // smooth normals from the faces
    const n = v.map(() => [0, 0, 0]);
    for (const [a, b, c] of base.f) { const g = cross(sub(v[b], v[a]), sub(v[c], v[a])); for (const q of [a, b, c]) { n[q][0] += g[0]; n[q][1] += g[1]; n[q][2] += g[2]; } }
    return { v, n: n.map(norm3), f: base.f };
  });
}
function rock(S, shape, x, y, z, s, yaw, tilt) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt);
  const R = (p) => { const a = [p[0], p[1] * ct - p[2] * st, p[1] * st + p[2] * ct]; return [a[0] * cy - a[2] * sy, a[1], a[0] * sy + a[2] * cy]; };
  const k = shape.v.map((p, i) => { const q = R(p), n = R(shape.n[i]); return S.vert([x + q[0] * s, y + q[1] * s, z + q[2] * s], n, PART.rock, 1, 0, x + q[0] * s, y + q[1] * s); });
  for (const [a, b, c] of shape.f) {
    const pa = R(shape.v[a]), pb = R(shape.v[b]), pc = R(shape.v[c]);
    S.tri(k[a], k[b], k[c], cross(sub(pb, pa), sub(pc, pa)));
  }
}

// ---- the parts ----
// a floating dock (main, finger, fuel, the ramp's float): the deck, its rub rail, the float under it; from along a0 to a1 of a→b
function floatingDock(S, d, a0 = 0, a1 = null) {
  const H = HARBOUR, dx = d.b[0] - d.a[0], dz = d.b[1] - d.a[1], L = Math.hypot(dx, dz), e = [dx / L, dz / L];
  const s0 = a0, s1 = a1 ?? L;
  if (s1 - s0 < 0.2) return;
  const A = [d.a[0] + e[0] * s0, d.a[1] + e[1] * s0], B = [d.a[0] + e[0] * s1, d.a[1] + e[1] * s1], y = d.deckY ?? H.freeboard, hw = d.width / 2;
  boxAB(S, A, B, y - H.deckT, y, hw, { top: PART.deck, side: PART.rub, end: PART.rub });
  boxAB(S, A, B, y - H.deckT - H.rubT, y - H.deckT, hw + H.rubOut, { top: PART.rub, side: PART.rub, end: PART.rub }, { ao: { bottom: 0.55, top: 0.9 } });
  const iA = [A[0] + e[0] * H.floatIn, A[1] + e[1] * H.floatIn], iB = [B[0] - e[0] * H.floatIn, B[1] - e[1] * H.floatIn];
  boxAB(S, iA, iB, H.floatBot, y - H.deckT - H.rubT, Math.max(0.2, hw - H.floatIn), { top: null, side: PART.float, end: PART.float }, { ao: { bottom: 0.6, top: 0.25 } });
}
// a sloped walkway from p0 (y0) to p1 (y1), width w: treads (part gangway), side stringers, handrails on posts
function gangway(S, p0, y0, p1, y1, w, rails = true) {
  const dx = p1[0] - p0[0], dz = p1[1] - p0[1], L = Math.hypot(dx, dz) || 1e-6, e = [dx / L, dz / L], ez = [-e[1], e[0]], hw = w / 2;
  const at = (s, side, dy = 0) => [p0[0] + e[0] * s + ez[0] * hw * side, y0 + (y1 - y0) * (s / L) + dy, p0[1] + e[1] * s + ez[1] * hw * side];
  const n = norm3(cross([ez[0], 0, ez[1]], [e[0] * L, y1 - y0, e[1] * L]));
  const up = n[1] < 0 ? n.map((x) => -x) : n;
  S.quad([at(0, -1), at(L, -1), at(L, 1), at(0, 1)], up, PART.gangway, [[0, -hw], [L, -hw], [L, hw], [0, hw]]);
  S.quad([at(0, -1, -0.12), at(0, 1, -0.12), at(L, 1, -0.12), at(L, -1, -0.12)], up.map((x) => -x), PART.metal);
  for (const side of [-1, 1]) {
    S.quad([at(0, side, -0.12), at(L, side, -0.12), at(L, side, 0.05), at(0, side, 0.05)], [ez[0] * side, 0, ez[1] * side], PART.metal, [[0, 0], [L, 0], [L, 0.17], [0, 0.17]]);
    if (!rails) continue;
    const posts = Math.max(2, Math.round(L / 1.5) + 1);
    for (let k = 0; k < posts; k++) { const s = (k / (posts - 1)) * L, p = at(s, side * 0.97); box(S, p[0], p[2], p[1], p[1] + HARBOUR.railH, e, 0.025, 0.025, { top: PART.metal, side: PART.metal }); }
    const r0 = at(0, side * 0.97, HARBOUR.railH), r1 = at(L, side * 0.97, HARBOUR.railH);
    tube(S, [r0, r1], 0.025, 4, PART.metal);
  }
}
// a cleat on a deck at (x, y, z), its horns along e (m: 0.30 long)
// a horn cleat, cast aluminium, 0.28 m over its horns: a base plate, two splayed legs, the horn bar thickest at the middle and
// tapering to each horn's tip, which lifts a little
function cleat(S, x, y, z, e, lite = false) {
  box(S, x, z, y, y + 0.014, e, 0.09, 0.04, { top: PART.metal, side: PART.metal });
  const at = (s) => [x + e[0] * s, z + e[1] * s];
  for (const s of [-1, 1]) { const [lx, lz] = at(0.055 * s); box(S, lx, lz, y + 0.014, y + 0.062, e, 0.024, 0.026, { top: null, side: PART.metal }); }
  if (lite) { box(S, x, z, y + 0.06, y + 0.095, e, 0.14, 0.024, { top: PART.metal, side: PART.metal, bottom: PART.metal }); return; }
  box(S, x, z, y + 0.058, y + 0.1, e, 0.07, 0.03, { top: PART.metal, side: PART.metal, bottom: PART.metal });   // the middle, over the legs
  for (const s of [-1, 1]) {   // each horn: two pieces out from the middle, thinner, the tip lifted
    const [ax, az] = at(0.1 * s), [bx, bz] = at(0.128 * s);
    box(S, ax, az, y + 0.064, y + 0.098, e, 0.032, 0.024, { top: PART.metal, side: PART.metal, bottom: PART.metal });
    box(S, bx, bz, y + 0.072, y + 0.1, e, 0.014, 0.02, { top: PART.metal, side: PART.metal, bottom: PART.metal });
  }
}
// a power and water pedestal on a deck at (x, y, z), facing e
// Rescue station on a finger root. A galvanized post with a throw ring
// facing along the finger, with four reflective bands around the tube.
function rescueRing(S, x, y, z, e) {
  const at = (h, along, across) => [x + e[0]*along - e[1]*across, y+h, z + e[1]*along + e[0]*across];
  cyl(S,x,z,[y,y+1.56],0.05,6,PART.metal,{capPart:PART.metal});
  // A radial frame keeps the tube from twisting at the vertical tangents.
  const point = (i,j) => {
    const t=i*Math.PI/8, a=j*Math.PI*2/5, r=0.305+0.073*Math.cos(a);
    return at(1.12+r*Math.sin(t),0.126+0.073*Math.sin(a),r*Math.cos(t));
  };
  for (let i=0; i<16; i++) for (let j=0; j<5; j++) {
    const t=(i+0.5)*Math.PI/8, a=(j+0.5)*Math.PI*2/5;
    const radial=Math.cos(t)*Math.cos(a);
    const n=[e[0]*Math.sin(a)-e[1]*radial,Math.sin(t)*Math.cos(a),e[1]*Math.sin(a)+e[0]*radial];
    S.quad([point(i,j),point(i+1,j),point(i+1,j+1),point(i,j+1)],n,i%4===0?PART.pedestal:PART.hull,undefined,undefined,1);
  }
  tube(S,[at(1.48,0,0),at(1.48,0.147,0)],0.024,5,PART.metal);
}

function pedestal(S, x, y, z, e) {
  box(S, x, z, y, y + 0.82, e, 0.13, 0.11, { top: null, side: PART.pedestal });
  box(S, x, z, y + 0.74, y + 0.8, e, 0.12, 0.1, { top: null, side: PART.lamp, bottom: PART.lamp }, { code: LAMP.white });
  box(S, x, z, y + 0.8, y + 0.88, e, 0.17, 0.15, { top: PART.trim, side: PART.trim, bottom: PART.soffit });
}
// a house: footprint centre (x, z), floor y, the long axis e (w along it, d across), walls to h, a gable roof (ridge along e) with
// eaves (ohE) and rakes (ohR), pitch (rise / run), fascia; windows: { front: band | spaced, back, ends }; front is +ez
function house(S, x, z, y, e, w, d, h, { pitch = 0.3, ohE = 0.8, ohR = 0.5, flat = false, win = {}, door = null, roofPart = PART.roof, roofCode = 0, wallCode = 0, storeys = 1, base = null, detail = false, chimney = null, frameT = 1, cases = true, hip = false, bigEnd = null, stone = true } = {}) {   // stone: false: a detailed house on a deck (no foundation under it)
  const ex = [e[0], 0, e[1]], ez = [-e[1], 0, e[0]], hw = w / 2, hd = d / 2;
  const P = (u, yy, v) => [x + ex[0] * u + ez[0] * v, yy, z + ex[2] * u + ez[2] * v];
  // the tag: the ground (the walls' foot) and the eave line (the walls' top) on every vertex of the house; the end walls and the
  // gables carry the ridge as their eave (no eave over them: the rakes are up at the ridge line), so only the long walls get
  // the eave's shade and shadow
  const prevTag = S.tag, ridgeTop = flat ? y + h : y + h + hd * pitch;
  S.tag = [y - 0.6, y + h];
  const v0 = S.P.length / 3;
  // the walls (down to the ground's lowest corner: a plinth on a slope), a stone base band under the floor
  box(S, x, z, stone ? y - 0.6 : y - 0.05, y + h, e, hw, hd, { top: null, side: PART.wall, end: PART.wall }, { ao: { bottom: detail ? 0.62 : 0.7, top: 0.85 }, code: wallCode });
  if (detail) {
    // a fieldstone foundation (concrete code 1: the shader's stones), 8 cm proud, from the ground's lowest corner to 0.35 m over the
    // floor, dark where it meets the ground; corner boards (trim) up every corner
    if (stone) box(S, x, z, Math.min(base ?? y - 0.8, y - 0.8), y + 0.35, e, hw + 0.08, hd + 0.08, { top: PART.concrete, side: PART.concrete, end: PART.concrete }, { ao: { bottom: 0.45, top: 0.9 }, code: 1 });
    for (const su of [-1, 1]) for (const sv of [-1, 1]) { const c = P(su * (hw - 0.04), 0, sv * (hd - 0.04)); box(S, c[0], c[2], y + 0.35, y + h, e, 0.07, 0.07, { top: null, side: PART.trim, end: PART.trim }); }   // corner boards (thin: a wide pale board read as an outline)
  } else if (base != null && base < y - 0.6) box(S, x, z, base, y - 0.55, e, hw + 0.04, hd + 0.04, { top: null, side: PART.concrete, end: PART.concrete });
  const top = y + h;
  if (flat) {
    box(S, x, z, top, top + 0.25, e, hw + ohE, hd + ohE, { top: roofPart, side: PART.trim, bottom: PART.soffit }, { code: roofCode });
  } else if (hip) {
    // a hip roof: four slopes at one pitch, the ridge along e short of the ends by the half depth, the same eave all round (every
    // wall keeps its eave line); soffits under, fascia on all four eaves, a gutter with downspouts on the long ones
    const oh = ohE, eaveY = top - oh * pitch, ridgeY = top + hd * pitch, ru = Math.max(0, hw - hd);
    for (const sv of [-1, 1]) {
      const q = [P(-hw - oh, eaveY, sv * (hd + oh)), P(hw + oh, eaveY, sv * (hd + oh)), P(ru, ridgeY, 0), P(-ru, ridgeY, 0)];
      const n = norm3([ez[0] * sv * pitch, 1, ez[2] * sv * pitch]);
      S.quad(q, n, roofPart, [[-hw - oh, hd + oh], [hw + oh, hd + oh], [ru, 0], [-ru, 0]], undefined, roofCode);
      S.quad(q.map((p) => [p[0], p[1] - 0.12, p[2]]), n.map((c) => -c), PART.soffit);
      S.quad([P(-hw - oh, eaveY - 0.24, sv * (hd + oh)), P(hw + oh, eaveY - 0.24, sv * (hd + oh)), P(hw + oh, eaveY, sv * (hd + oh)), P(-hw - oh, eaveY, sv * (hd + oh))], [ez[0] * sv, 0, ez[2] * sv], PART.trim);
      // the hip's end slope (a triangle) and its fascia
      const su = sv, ne = norm3([ex[0] * su * pitch, 1, ex[2] * su * pitch]);
      const t = [P(su * (hw + oh), eaveY, -(hd + oh)), P(su * (hw + oh), eaveY, hd + oh), P(su * ru, ridgeY, 0)];
      const k = t.map((p, i) => S.vert(p, ne, roofPart, 1, roofCode, [-(hd + oh), hd + oh, 0][i], [hd + oh, hd + oh, 0][i] * 1));
      S.tri(k[0], k[1], k[2], ne);
      const ks = t.map((p, i) => S.vert([p[0], p[1] - 0.12, p[2]], ne.map((c) => -c), PART.soffit, 1, 0, 0, 0)); S.tri(ks[0], ks[2], ks[1], ne.map((c) => -c));
      S.quad([P(su * (hw + oh), eaveY - 0.24, -(hd + oh)), P(su * (hw + oh), eaveY - 0.24, hd + oh), P(su * (hw + oh), eaveY, hd + oh), P(su * (hw + oh), eaveY, -(hd + oh))], [ex[0] * su, 0, ex[2] * su], PART.trim);
      if (detail) {
        const gv = sv * (hd + oh + 0.07), gy = eaveY - 0.27, c = P(0, 0, gv);
        box(S, c[0], c[2], gy, gy + 0.14, e, hw + oh, 0.065, { top: PART.soffit, side: PART.trim, end: PART.trim, bottom: PART.trim });
        for (const sx of [-1, 1]) {
          const u = sx * (hw - 0.3), wv = sv * (hd + 0.09), a = P(u, 0, gv), w0 = P(u, 0, wv);
          boxAB(S, [a[0], a[2]], [w0[0], w0[2]], gy - 0.12, gy - 0.02, 0.045, { top: PART.trim, side: PART.trim, end: PART.trim, bottom: PART.trim });
          box(S, w0[0], w0[2], y - 0.32, gy - 0.02, e, 0.045, 0.045, { top: null, side: PART.trim, end: PART.trim });
        }
      }
    }
  } else {
    // the gables (wall part, over the end walls)
    S.tag = [y - 0.6, -ridgeTop];
    for (const su of [-1, 1]) { const n = [ex[0] * su, 0, ex[2] * su]; const k = [P(su * hw, top, -hd), P(su * hw, top, hd), P(su * hw, top + hd * pitch, 0)].map((p, i) => S.vert(p, n, PART.wall, 0.85, wallCode, [-hd, hd, 0][i], p[1])); S.tri(k[0], k[1], k[2], n); }
    S.tag = [y - 0.6, y + h];
    // the two slopes over the eaves and rakes, their undersides (the soffit), the fascia boards along the eaves and up the rakes
    for (const sv of [-1, 1]) {
      const eaveY = top - ohE * pitch, ridgeY = top + hd * pitch;
      const q = [P(-hw - ohR, eaveY, sv * (hd + ohE)), P(hw + ohR, eaveY, sv * (hd + ohE)), P(hw + ohR, ridgeY, 0), P(-hw - ohR, ridgeY, 0)];
      const n = norm3([ez[0] * sv * pitch, 1, ez[2] * sv * pitch]);
      S.quad(q, n, roofPart, [[-hw - ohR, hd + ohE], [hw + ohR, hd + ohE], [hw + ohR, 0], [-hw - ohR, 0]], undefined, roofCode);
      S.quad(q.map((p) => [p[0], p[1] - 0.12, p[2]]), n.map((c) => -c), PART.soffit);
      S.quad([P(-hw - ohR, eaveY - 0.24, sv * (hd + ohE)), P(hw + ohR, eaveY - 0.24, sv * (hd + ohE)), P(hw + ohR, eaveY, sv * (hd + ohE)), P(-hw - ohR, eaveY, sv * (hd + ohE))], [ez[0] * sv, 0, ez[2] * sv], PART.trim);
      for (const su of [-1, 1]) S.quad([P(su * (hw + ohR), eaveY - 0.24, sv * (hd + ohE)), P(su * (hw + ohR), ridgeY - 0.24, 0), P(su * (hw + ohR), ridgeY, 0), P(su * (hw + ohR), eaveY, sv * (hd + ohE))], [ex[0] * su, 0, ex[2] * su], PART.trim);
      if (detail) {
        // the gutter along the eave (a 13 cm painted box hung off the fascia, its open top dark) and a downspout near each end: an
        // elbow back under the soffit to the wall, down the wall to the ground, a kick-out at its foot
        const gv = sv * (hd + ohE + 0.07), gy = eaveY - 0.27, c = P(0, 0, gv);
        box(S, c[0], c[2], gy, gy + 0.14, e, hw + ohR, 0.065, { top: PART.soffit, side: PART.trim, end: PART.trim, bottom: PART.trim });
        for (const su of [-1, 1]) {
          const u = su * (hw - 0.3), wv = sv * (hd + 0.09);
          const a = P(u, 0, gv), w0 = P(u, 0, wv);
          boxAB(S, [a[0], a[2]], [w0[0], w0[2]], gy - 0.12, gy - 0.02, 0.045, { top: PART.trim, side: PART.trim, end: PART.trim, bottom: PART.trim });
          box(S, w0[0], w0[2], y - 0.32, gy - 0.02, e, 0.045, 0.045, { top: null, side: PART.trim, end: PART.trim });
          const k1 = P(u, 0, sv * (hd + 0.55));
          boxAB(S, [w0[0], w0[2]], [k1[0], k1[2]], y - 0.42, y - 0.32, 0.05, { top: PART.trim, side: PART.trim, end: PART.trim });
        }
      }
    }
  }
  // the windows: glass quads 3 cm proud of the wall; uv in the window's own metres (the shader draws the frame and the mullions)
  // with detail: the glass sits back in a casing (trim boxes 7 cm proud round it), a sill under it 12 cm proud, a head over it
  const casing = (c0, c1, y0, y1, faceAt, along, outN) => {
    if (!detail || !cases) return;
    const fw = 0.08, cx = (c0 + c1) / 2, hl = (c1 - c0) / 2;
    const at = (a, o) => faceAt(a, o);
    for (const [yy0, yy1, hh] of [[y0 - fw, y0, hl + fw], [y1, y1 + fw * 1.4, hl + fw * 1.6]]) { const c = at(cx, 0.035); box(S, c[0], c[2], yy0, yy1, along, hh, 0.07, { top: PART.trim, side: PART.trim, bottom: PART.trim }); }
    for (const a of [c0 - fw / 2, c1 + fw / 2]) { const c = at(a, 0.035); box(S, c[0], c[2], y0, y1, along, fw / 2, 0.07, { top: null, side: PART.trim, end: PART.trim }); }
    if (frameT > 0) { const c = at(cx, 0.07); box(S, c[0], c[2], y0 - fw - 0.05, y0 - fw + 0.01, along, hl + fw + 0.08, 0.12, { top: PART.trim, side: PART.trim, bottom: PART.soffit }); }   // the sill
  };
  const pane = (u0, u1, y0, y1, side, axis = 'front', bay = 1.6) => {
    const off = detail ? -0.0 + 0.012 : 0.03;
    if (axis === 'front' || axis === 'back') { const sg = axis === 'front' ? 1 : -1; casing(u0, u1, y0, y1, (a, o) => P(a, 0, sg * (hd + o)), e, sg); }
    else casing(u0, u1, y0, y1, (a, o) => P(side * (hw + o), 0, a), [ez[0], ez[2]], side);
    if (axis === 'front' || axis === 'back') {
      const v = (axis === 'front' ? 1 : -1) * (hd + off), n = [ez[0] * Math.sign(v), 0, ez[2] * Math.sign(v)];
      S.quad([P(u0, y0, v), P(u1, y0, v), P(u1, y1, v), P(u0, y1, v)], n, PART.glass, [[0, 0], [u1 - u0, 0], [u1 - u0, y1 - y0], [0, y1 - y0]], undefined, Math.round(bay * 10));
    } else {
      const u = side * (hw + off), n = [ex[0] * side, 0, ex[2] * side];
      S.quad([P(u, y0, u0), P(u, y0, u1), P(u, y1, u1), P(u, y1, u0)], n, PART.glass, [[0, 0], [u1 - u0, 0], [u1 - u0, y1 - y0], [0, y1 - y0]], undefined, Math.round(bay * 10));
    }
  };
  if (bigEnd) for (let a = -hd + 0.9; a < hd - 0.9 - 1e-6; a += (2 * hd - 1.8) / bigEnd.n) pane(a + 0.08, a + (2 * hd - 1.8) / bigEnd.n - 0.08, y + 0.45, y + h - 0.35, bigEnd.side, 'end', 1.0);
  if (win.band) pane(-hw * win.band, hw * win.band, y + h * 0.22, y + h * 0.82, 0, 'front', 1.6);
  const st = h / storeys;
  for (let k = 0; k < storeys; k++) {
    for (const [axis, every, ww, wh] of [['front', win.front, 1.2, 1.3], ['back', win.back, 1.2, 1.3]]) if (every) for (let u = -hw + every / 2; u < hw - 0.5; u += every) pane(u - ww / 2, u + ww / 2, y + k * st + 1.0, y + k * st + 1.0 + wh, 0, axis, ww);
    if (win.ends) for (const side of [-1, 1]) pane(-0.7, 0.7, y + k * st + 1.0, y + k * st + 2.3, side, 'end', 1.4);
    if (k > 0) box(S, x, z, y + k * st - 0.12, y + k * st + 0.08, e, hw + 0.05, hd + 0.05, { top: null, side: PART.trim });   // the floor band between storeys
  }
  if (door) {
    const sg = Math.sign(door.side ?? 1), v = sg * (hd + (detail ? 0.012 : 0.03)), n = [ez[0] * sg, 0, ez[2] * sg];
    S.quad([P(door.u - door.w / 2, y, v), P(door.u + door.w / 2, y, v), P(door.u + door.w / 2, y + door.h, v), P(door.u - door.w / 2, y + door.h, v)], n, PART.door, [[0, 0], [door.w, 0], [door.w, door.h], [0, door.h]]);
    if (detail) {
      const ft = frameT; frameT = 0; casing(door.u - door.w / 2, door.u + door.w / 2, y + 0.08, y + door.h, (a, o) => P(a, 0, sg * (hd + o)), e, sg); frameT = ft;
      if (stone) { const c = P(door.u, 0, sg * (hd + 0.7)); box(S, c[0], c[2], y - 0.6, y + 0.05, e, door.w / 2 + 0.5, 0.7, { top: PART.concrete, side: PART.concrete }, { code: 1 }); }   // the stoop
    }
  }
  if (chimney) {
    // a fieldstone chimney up the end wall and through the eave, a concrete cap with its flue
    const ridgeY = y + h + hd * pitch, cu = chimney.side * (hw + 0.45), cw = 0.75;
    const c = P(cu, 0, chimney.v ?? 0);
    box(S, c[0], c[2], Math.min(base ?? y - 0.8, y - 0.8), ridgeY + 1.1, e, 0.45, cw, { top: null, side: PART.concrete, end: PART.concrete }, { ao: { bottom: 0.5, top: 1 }, code: 1 });
    box(S, c[0], c[2], ridgeY + 1.1, ridgeY + 1.25, e, 0.55, cw + 0.1, { top: PART.concrete, side: PART.concrete, bottom: PART.soffit });
    cyl(S, c[0], c[2], [ridgeY + 1.25, ridgeY + 1.6], 0.12, 8, PART.metal);
  }
  // the end walls' vertices (normal along the ridge) take the ridge as their eave
  if (!hip) for (let k = v0; k < S.P.length / 3; k++) if (Math.abs(S.N[3 * k] * ex[0] + S.N[3 * k + 2] * ex[2]) > 0.9 && S.G[2 * k + 1] !== 0) S.G[2 * k + 1] = -ridgeTop;
  S.tag = prevTag;
  return { P, ex, ez };
}
// a timber railing along a → b at deck height y: 9 cm posts every 1.8 m, a 14 cm cap rail and a bottom rail, square balusters at
// 14 cm (full tier; a lite one keeps the posts and rails)
function railingTimber(S, a, b, y, balusters = true) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-6, e = [dx / L, dz / L], n = Math.max(2, Math.round(L / 1.8) + 1);
  for (let k = 0; k < n; k++) { const s = (k / (n - 1)) * L; box(S, a[0] + e[0] * s, a[1] + e[1] * s, y, y + 1.08, e, 0.045, 0.045, { top: PART.trim, side: PART.trim }); }
  boxAB(S, a, b, y + 1.0, y + 1.06, 0.07, { top: PART.trim, side: PART.trim, bottom: PART.trim });
  boxAB(S, a, b, y + 0.1, y + 0.16, 0.035, { top: PART.trim, side: PART.trim });
  if (balusters) for (let s = 0.14; s < L - 0.07; s += 0.14) box(S, a[0] + e[0] * s, a[1] + e[1] * s, y + 0.16, y + 1.0, e, 0.018, 0.018, { top: null, side: PART.trim });
}
// a railing along a → b at deck height y: posts every 1.5 m, a top rail and a mid rail
function railing(S, a, b, y, sides = 4) {
  const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-6, e = [dx / L, dz / L], n = Math.max(2, Math.round(L / 1.5) + 1);
  for (let k = 0; k < n; k++) { const s = (k / (n - 1)) * L; box(S, a[0] + e[0] * s, a[1] + e[1] * s, y, y + 1.0, e, 0.04, 0.04, { top: PART.rail, side: PART.rail }); }
  for (const h of [0.98, 0.5]) tube(S, [[a[0], y + h, a[1]], [b[0], y + h, b[1]]], h > 0.9 ? 0.035 : 0.02, sides, PART.rail);
}

// ---- the shore (the plan's `shore`: every height baked from South Lake's level) ----
// a strip draped on the baked ground (pts [x, z, y], width w), lifted a little over it: the gravel lane, a lot, a path
function strip(S, st, part, lift = 0.06) {
  const P = st.pts, hw = st.w / 2;
  let along = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-6, n = [-dz / L * hw, dx / L * hw];
    S.quad([[a[0] - n[0], a[2] + lift, a[1] - n[1]], [b[0] - n[0], b[2] + lift, b[1] - n[1]], [b[0] + n[0], b[2] + lift, b[1] + n[1]], [a[0] + n[0], a[2] + lift, a[1] + n[1]]], [0, 1, 0], part, [[along, -hw], [along + L, -hw], [along + L, hw], [along, hw]]);
    along += L;
  }
}
// a car (low poly: one extruded side profile, the glass the shader's over the waist, four wheels): at (x, y, z) facing yaw (rad,
// from +z toward +x: the plan's), paint code
const CAR = [[-2.2, 0.32], [2.2, 0.32], [2.25, 0.84], [1.3, 0.98], [0.62, 1.42], [-1.1, 1.44], [-1.95, 1.02], [-2.25, 0.9]];
function car(S, x, y, z, yaw, code) {
  const f = [Math.sin(yaw), Math.cos(yaw)], r = [f[1], -f[0]], hw = 0.88;
  const W = (u, h, s) => [x + f[0] * u + r[0] * s, y + h, z + f[1] * u + r[1] * s];
  for (const sd of [-1, 1]) {   // the two sides: a fan over the convex profile
    const n = [r[0] * sd, 0, r[1] * sd], k = CAR.map(([u, h]) => S.vert(W(u, h, sd * hw * (h > 1.05 ? 0.86 : 1)), n, PART.car, 1, code, u, h));
    for (let i = 1; i + 1 < k.length; i++) S.tri(k[0], k[i], k[i + 1], n);
  }
  for (let i = 0; i < CAR.length; i++) {   // round the profile: the hood, the glass, the roof, the boot, the ends, the floor
    const [u0, h0] = CAR[i], [u1, h1] = CAR[(i + 1) % CAR.length];
    const s0 = h0 > 1.05 ? 0.86 : 1, s1 = h1 > 1.05 ? 0.86 : 1;
    const q = [W(u0, h0, -hw * s0), W(u1, h1, -hw * s1), W(u1, h1, hw * s1), W(u0, h0, hw * s0)];
    const d = [u1 - u0, h1 - h0], nn = norm3([f[0] * d[1], -d[0], f[1] * d[1]]);
    S.quad(q, nn, PART.car, [[u0, h0], [u1, h1], [u1, h1], [u0, h0]], undefined, code);
  }
  for (const u of [-1.35, 1.35]) for (const sd of [-1, 1]) { const c = W(u, 0, sd * (hw - 0.05)); box(S, c[0], c[2], y, y + 0.64, f, 0.32, 0.12, { top: PART.tyre, side: PART.tyre }); }
}
// a picnic table and its benches on the patio (no umbrellas: none is recorded at the real grill)
function patioSet(S, x, y, z, e) {
  box(S, x, z, y + 0.7, y + 0.76, e, 0.9, 0.4, { top: PART.timber, side: PART.timber });
  for (const s of [-1, 1]) box(S, x - e[1] * 0.65 * s, z + e[0] * 0.65 * s, y + 0.42, y + 0.46, e, 0.9, 0.14, { top: PART.timber, side: PART.timber });
  for (const s of [-0.7, 0.7]) box(S, x + e[0] * s, z + e[1] * s, y, y + 0.7, e, 0.05, 0.3, { top: null, side: PART.timber });
}
// a marine fuel dispenser on the dock: a cast plinth, the enamelled cabinet (code 0: chalked off-white, its panel seams, a faded
// maroon band, grime and rust at the foot), the head over it (code 1: a dark bezel) with a display window either side (the lamp
// part: dark glass by day, softly lit after dusk), the nozzle's holster on one end and its black hose hanging in a loop (code 2)
function fuelPump(S, x, y, z, e, hoseRight, full) {
  const F = { o: [x, y, z], f: [e[0], 0, e[1]], u: [0, 1, 0], r: [-e[1], 0, e[0]] };
  obox(S, F, [0, 0, 0.05], 0.31, 0.21, 0.05, { top: PART.concrete, side: PART.concrete });
  obox(S, F, [0, 0, 0.1 + 0.53], 0.26, 0.17, 0.53, { top: PART.pump, side: PART.pump }, 0);
  obox(S, F, [0, 0, 1.16 + 0.18], 0.28, 0.19, 0.18, { top: PART.pump, side: PART.pump, bottom: PART.pump }, 1);
  for (const sr of [-1, 1]) obox(S, F, [0, sr * 0.192, 1.37], 0.17, 0.006, 0.08, { top: null, side: PART.lamp, end: PART.lamp }, LAMP.white);
  if (!full) return;
  const sa = hoseRight ? 1 : -1;
  obox(S, F, [sa * 0.285, 0, 0.98], 0.025, 0.06, 0.1, { top: PART.pump, side: PART.pump }, 2);   // the holster with the nozzle in it
  const pts = [[0.3, 0.06, 1.28], [0.36, 0.08, 1.05], [0.4, 0.09, 0.7], [0.42, 0.08, 0.42], [0.38, 0.05, 0.3], [0.33, 0.02, 0.5], [0.3, 0.0, 0.85]];
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const d = [sa * (b[0] - a[0]), b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d);
    const f = [(F.f[0] * d[0] + F.r[0] * d[1]) / L, d[2] / L, (F.f[2] * d[0] + F.r[2] * d[1]) / L], u = norm3(cross(cross(f, [0, 1, 0]), f));
    const G = { o: [x + F.f[0] * sa * mid[0] + F.r[0] * mid[1], y + mid[2], z + F.f[2] * sa * mid[0] + F.r[2] * mid[1]], f, u: Math.abs(f[1]) > 0.98 ? [F.f[0], 0, F.f[2]] : u, r: null };
    G.r = cross(G.f, G.u);
    obox(S, G, [0, 0, 0], L / 2 + 0.012, 0.014, 0.014, { top: PART.pump, bottom: PART.pump, side: PART.pump }, 2);
  }
}
// the ground's dressing round a shore building (DRESS): the drip bed on the plan's ring heights
function dressGround(S, b, T) {
  if (!b.ring) return;
  const R = houseRing(b), inner = ringUV(b.w, b.d, DRESS.bedIn, R.nW, R.nD), e = b.dir, ez = [-e[1], e[0]], n = R.uv.length;
  const W = (u, v) => [b.x + e[0] * u + ez[0] * v, b.z + e[1] * u + ez[1] * v];
  const g = (i) => b.ring[((i % n) + n) % n] + DRESS.bedLift;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n, a0 = W(...inner[i]), a1 = W(...inner[j]), b0 = R.world[i], b1 = R.world[j];
    S.quad([[a0[0], g(i), a0[1]], [a1[0], g(j), a1[1]], [b1[0], g(j), b1[1]], [b0[0], g(i), b0[1]]], [0, 1, 0], PART.path, [[0, 0], [1, 0], [1, 1], [0, 1]], [0.5, 0.5, 1, 1], 2);
  }
  // (the foundation shrubs are gone: smooth balls read as toy blobs, 2026-12-02)
}
function shoreBuildings(S, sh, T, counts, later = []) {
  if (!sh) return;
  const dress = (S, b, T) => later.push(() => dressGround(S, b, T));   // after the shadow casters: the ground's dressing casts none
  const wc = (w) => WALL[w] ?? 0, rc = (r) => ROOF[r] ?? 0;
  for (const b of sh.buildings) {
    const e = b.dir, ez = [-e[1], e[0]], o = { roofCode: rc(b.roof), wallCode: wc(b.wall), storeys: b.storeys, base: b.base };
    if (b.kind === 'pavilion') {
      // the beach grill's pavilion (NAIP's dark hip roof): one storey of board-and-batten on a stone base under a steep hip roof
      // (8/12, eaves 1.0 m all round), a stone chimney at the land end; its lake end (−e, toward the basin) a wall of glass doors
      // opening onto a timber patio with tables, railed on its three open sides
      const H = house(S, b.x, b.z, b.y, e, b.w, b.d, b.h, { ...o, detail: true, frameT: 1, cases: T.cleatsPerFinger >= 4, hip: true, pitch: 8 / 12, ohE: 1.0, chimney: { side: 1, v: -2.5 }, win: { front: 3.4, back: 3.0 }, bigEnd: { side: -1, n: 5 }, door: { u: b.w * 0.22, w: 1.8, h: 2.3, side: 1 } });
      const dep = 6.5, hw = b.w / 2, hd = b.d / 2 - 0.5, yP = b.y - 0.05;
      const c = H.P(-hw - dep / 2, 0, 0);
      box(S, c[0], c[2], Math.min(b.base, b.y - 0.6), yP, e, dep / 2, hd, { top: PART.terrace, side: PART.timber });
      const r0 = H.P(-hw - 0.1, 0, -hd + 0.06), r1 = H.P(-hw - dep + 0.06, 0, -hd + 0.06), r2 = H.P(-hw - dep + 0.06, 0, hd - 0.06), r3 = H.P(-hw - 0.1, 0, hd - 0.06);
      const full = T.cleatsPerFinger >= 4;
      railingTimber(S, [r0[0], r0[2]], [r1[0], r1[2]], yP, full);
      railingTimber(S, [r1[0], r1[2]], [r2[0], r2[2]], yP, full);
      railingTimber(S, [r2[0], r2[2]], [r3[0], r3[2]], yP, full);
      if (full) for (const [du, dv] of [[-2.0, -3.6], [-2.2, 0.2], [-2.0, 4.0], [-4.9, -1.8], [-4.9, 2.2]]) { const p = H.P(-hw + du, 0, dv); patioSet(S, p[0], yP, p[2], e); }
      dress(S, b, T);
      counts.buildings++;
    } else if (b.kind === 'restrooms') {
      // the restrooms and snack bar (NAIP's grey roof at the basin's corner): one storey, a steep gable (9/12) with deep eaves, two
      // doors on the walk side, the snack bar's window with its awning on the basin end, small high windows
      const H = house(S, b.x, b.z, b.y, e, b.w, b.d, b.h, { ...o, detail: true, frameT: 1, cases: T.cleatsPerFinger >= 4, pitch: 0.75, ohE: 0.9, ohR: 0.6, win: { back: 3.0 }, door: { u: -1.6, w: 1.0, h: 2.1, side: 1 } });
      { const sg = 1, d2 = H.P(2.2, 0, sg * (b.d / 2 + 0.012)); box(S, d2[0], d2[2], b.y, b.y + 2.1, e, 0.5, 0.012, { top: null, side: PART.door }); }
      { // the snack bar's window on the −e end: a counter under it, an awning over it
        const c = H.P(-b.w / 2 - 0.2, 0, 0), a = H.P(-b.w / 2 - 0.55, 0, 0), ee = [H.ez[0], H.ez[2]];
        box(S, c[0], c[2], b.y + 0.95, b.y + 1.02, ee, 1.3, 0.25, { top: PART.timber, side: PART.timber, bottom: PART.soffit });
        box(S, a[0], a[2], b.y + 2.25, b.y + 2.33, ee, 1.5, 0.6, { top: PART.roof, side: PART.trim, bottom: PART.soffit }, { code: rc(b.roof) });
      }
      dress(S, b, T);
      counts.buildings++;
    } else if (b.kind === 'office') {
      // the marina office and rentals: one storey, stained siding, a steep brown roof (9/12) with deep eaves; a covered porch on the
      // lake side with a bench
      const H = house(S, b.x, b.z, b.y, e, b.w, b.d, b.h, { ...o, detail: true, frameT: 1, cases: T.cleatsPerFinger >= 4, pitch: 0.75, ohE: 0.95, ohR: 0.6, win: { front: 2.6, back: 2.2, ends: true }, door: { u: b.w * 0.2, w: 1.8, h: 2.3, side: -1 } });
      if (T === TIERS.full) {
        for (const [x, base, z] of WALK_LIGHTS) {
          box(S, x, z, base - 0.25, base + 0.55, e, 0.072, 0.072, {side: PART.metal, top: PART.metal});
          box(S, x, z, base + 0.55, base + 0.62, e, 0.063, 0.063, {side: PART.lamp, top: PART.lamp}, {code: LAMP.shaded});
          box(S, x, z, base + 0.62, base + 0.69, e, 0.108, 0.108, {side: PART.metal, top: PART.metal});
        }
        const gable = (v, u, lo, hi, rw, rd, part, code = 0) => {
          const p = H.P(-b.w/2 - u, 0, v);
          box(S, p[0], p[2], b.y + lo, b.y + hi, e, rd, rw, {top: part, side: part, bottom: part}, {code});
        };
        const trim = PART.timber;
        // Closed gable louvre above the office window, sill with drip edge and rafter band.
        gable(0, 0.04, 4.23, 5.11, 0.69, 0.035, PART.door);
        for (let k = 0; k<7; k++) gable(0, 0.097, 4.25 + k * 0.12, 4.31 + k * 0.12, 0.67, 0.045, trim);
        for (const s of [-1, 1]) {
          gable(0.72 * s, 0.079, 4.16, 5.2, 0.05, 0.077, trim);
          gable(5.45 * s, 0.061, 0, 3.22, 0.088, 0.069, trim);
        }
        for (const y of [4.13, 5.13]) gable(0, 0.116, y, y + 0.108, 0.855, 0.118, trim);
        gable(0, 0.073, 3.13, 3.26, 5.53, 0.069, trim);
        // The sash, two small bronze lanterns with hoods.
        gable(0, 0.061, 0.994, 2.3, 0.03, 0.031, PART.trim);
        gable(0, 0.06, 1.75, 1.812, 0.706, 0.03, PART.trim);
        for (const v of OFFICE_LIGHTS) {
          const y = 2.47;
          gable(v, 0.034, y - 0.2, y + 0.2, 0.092, 0.05, PART.metal);
          gable(v, 0.162, y - 0.063, y + 0.115, 0.086, 0.091, PART.lamp, LAMP.shaded);
          gable(v, 0.164, y + 0.091, y + 0.151, 0.159, 0.153, PART.metal);
          gable(v, 0.164, y + 0.15, y + 0.21, 0.092, 0.09, PART.metal);
          gable(v, 0.16, y - 0.089, y - 0.055, 0.099, 0.1, PART.metal);
        }
      }
      const dep = 2.6, hd = b.d / 2, hw = b.w * 0.45, c = H.P(0, 0, -(hd + dep / 2));
      box(S, c[0], c[2], b.y - 0.6, b.y, e, hw, dep / 2, { top: PART.terrace, side: PART.timber });
      for (const u of [-hw + 0.2, -hw / 3, hw / 3, hw - 0.2]) { const p = H.P(u, 0, -(hd + dep - 0.2)); box(S, p[0], p[2], b.y, b.y + 2.6, e, 0.1, 0.1, { top: null, side: PART.timber }); }
      // the porch roof: a shed roof sloping off the wall (standing seam, its soffit and fascia)
      const s0 = H.P(-hw - 0.2, 0, -hd), s1 = H.P(hw + 0.2, 0, -hd), s2 = H.P(hw + 0.2, 0, -(hd + dep + 0.3)), s3 = H.P(-hw - 0.2, 0, -(hd + dep + 0.3));
      const yH = b.y + 3.2, yL = b.y + 2.6, pn = norm3([-H.ez[0] * 0.23, 1, -H.ez[2] * 0.23]);
      S.quad([[s3[0], yL, s3[2]], [s2[0], yL, s2[2]], [s1[0], yH, s1[2]], [s0[0], yH, s0[2]]], pn, PART.roof, [[-hw, dep + 0.3], [hw, dep + 0.3], [hw, 0], [-hw, 0]], undefined, rc(b.roof));
      S.quad([[s0[0], yH - 0.12, s0[2]], [s1[0], yH - 0.12, s1[2]], [s2[0], yL - 0.12, s2[2]], [s3[0], yL - 0.12, s3[2]]], pn.map((v) => -v), PART.soffit);
      boxAB(S, [s3[0], s3[2]], [s2[0], s2[2]], yL - 0.26, yL, 0.03, { top: PART.trim, side: PART.trim });
      const r0 = H.P(-hw + 0.1, 0, -(hd + dep - 0.15)), r1 = H.P(-0.9, 0, -(hd + dep - 0.15));
      railingTimber(S, [r0[0], r0[2]], [r1[0], r1[2]], b.y, T.cleatsPerFinger >= 4);
      dress(S, b, T);
      counts.buildings++;
    } else if (b.kind === 'grill') {
      // the Beach Patio and Grill: an order window in a small timber hut, its patio deck on the sand with tables
      const H = house(S, b.x, b.z, b.y, e, b.w, b.d, b.h, { ...o, detail: true, frameT: 1, cases: T.cleatsPerFinger >= 4, pitch: 0.75, ohE: 0.6, ohR: 0.4, win: { back: 2.0 }, door: { u: 1.6, w: 0.9, h: 2.1, side: 1 } });
      { // the order window: a wide opening with a hinged awning propped over it and a counter under it
        const w0 = -1.6, w1 = 0.8, sg = -1, c = H.P((w0 + w1) / 2, 0, sg * (b.d / 2 + 0.15));
        box(S, c[0], c[2], b.y + 0.95, b.y + 1.02, e, (w1 - w0) / 2 + 0.1, 0.25, { top: PART.timber, side: PART.timber, bottom: PART.soffit });
        const a = H.P((w0 + w1) / 2, 0, sg * (b.d / 2 + 0.5));
        box(S, a[0], a[2], b.y + 2.25, b.y + 2.33, e, (w1 - w0) / 2 + 0.2, 0.55, { top: PART.roof, side: PART.trim, bottom: PART.soffit }, { code: rc(b.roof) });
      }
      const c = H.P(0, 0, -(b.d / 2 + 4.5));
      // the patio: a low deck on the sand (its top 0.2 m over the footprint's lowest ground: it beds into the rise), a step along its edge
      const yP = b.base + 0.5;
      box(S, c[0], c[2], b.base - 0.2, yP, e, 6, 3.8, { top: PART.terrace, side: PART.timber });
      { const st = H.P(0, 0, -(b.d / 2 + 4.5 + 3.8 + 0.25)); box(S, st[0], st[2], b.base - 0.2, yP - 0.2, e, 2.0, 0.3, { top: PART.terrace, side: PART.timber }); }
      if (T.cleatsPerFinger >= 4) for (const [du, dv] of [[-3.8, -1.6], [0, -1.6], [3.8, -1.6], [-1.9, 1.5], [1.9, 1.5]]) { const p = H.P(du, 0, -(b.d / 2 + 4.5) + dv); patioSet(S, p[0], yP, p[2], e); }
      dress(S, b, T);
      counts.buildings++;
    } else { house(S, b.x, b.z, b.y, e, b.w, b.d, b.h, { ...o, detail: true, frameT: 0, pitch: 0.6, ohE: 0.35, ohR: 0.25, door: { u: 0, w: 1.0, h: 2.0, side: 1 } }); dress(S, b, T); }
  }
}
// the ground's objects (they cast no shadow: flat on the ground or small): the lane, the lots, the paths, the cars, the racks, the pedal boats
function shoreGround(S, sh, T, counts) {
  if (!sh) return null;
  strip(S, sh.lane, PART.gravel, 0.05);
  for (const l of sh.lots) strip(S, l, PART.gravel, 0.05);
  for (const p of sh.paths) strip(S, p, PART.path, 0.08);
  for (const [x, z, y, yaw, code] of sh.cars.slice(0, T.cars ?? sh.cars.length)) { car(S, x, y + 0.05, z, yaw, code); counts.cars = (counts.cars ?? 0) + 1; }
  // the rental craft: kayaks on the racks and the sand, paddles, the pedal boats (render/rentalCraft.js); their contact shade's records
  const rc = rentalCraft(S, sh, PART, { full: T.cleatsPerFinger >= 4 });
  Object.assign(counts, rc.counts);
  // the pine duff under each tree: a ragged disc of needles and dirt, a little over the ground (PART.path code 1: the shader's duff)
  for (const t of sh.trees) {
    const [x, z, hT, , g] = t; if (g == null) continue;
    const R = 2.2 + 0.09 * hT, n = 10, c0 = S.vert([x, g + 0.04, z], [0, 1, 0], PART.path, 0.8, 1, 0, 0), ring = [];
    for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI * 2, r = R * (0.75 + 0.4 * hash(Math.round(x * 10) + i % n, 7)); ring.push(S.vert([x + Math.cos(a) * r, g + 0.02, z + Math.sin(a) * r], [0, 1, 0], PART.path, 1, 1, Math.cos(a), Math.sin(a))); }
    for (let i = 0; i < n; i++) S.tri(c0, ring[i + 1], ring[i], [0, 1, 0]);
  }
  return rc;
}
// the slip pose of a boat in a slip of the plan: v2/sim/berthMark.js (the berth seen reads it too)
export { slipPose };

// the parts of the plan the build reads, in world metres
const mains = (H) => H.docks.filter((d) => d.kind === 'main');

export function buildHarbour(H, { tier = 'full', neighbours = [] } = {}) {
  const T = TIERS[tier] ?? TIERS.full, HB = HARBOUR;
  const [ox, oz] = H.frame.origin;
  const S = makeSink(ox, oz);
  const counts = { docks: 0, gangways: 0, piles: 0, cleats: 0, pedestals: 0, bumpers: 0, rocks: 0, lights: 0, buildings: 0, lines: 0 };

  // ---- the buildings first (the shadow caster draws the first shadowCount indices) ----
  const byKind = (k) => H.buildings.find((b) => b.kind === k);
  const club = byKind('club'), wing = byKind('clubWing'), bh = byKind('boathouse'), kiosk = byKind('kiosk');
  let terraceRail = null;
  if (club) {
    const C = house(S, club.x, club.z, club.y, club.dir, club.w, club.d, club.h, { pitch: 0.32, ohE: 0.9, ohR: 0.6, win: { band: 0.78, back: 3.2, ends: true }, door: { u: club.w * 0.42, w: 1.8, h: 2.3, side: -1 } });
    counts.buildings++;
    // the terrace on the water side (+ez): 4 m deep over 80 % of the front, at the floor, on its posts; a railing round its edge
    const hw = club.w * 0.4, hd = club.d / 2, dep = 4.2, yT = club.y;
    const cx = club.x + C.ez[0] * (hd + dep / 2), cz = club.z + C.ez[2] * (hd + dep / 2);
    box(S, cx, cz, yT - 0.18, yT, club.dir, hw, dep / 2, { top: PART.terrace, side: PART.trim });
    for (const su of [-1, -0.33, 0.33, 1]) for (const sv of [-1, 1]) { const p = C.P(su * (hw - 0.2), 0, hd + dep / 2 + sv * (dep / 2 - 0.2)); box(S, p[0], p[2], yT - 2.0, yT - 0.18, club.dir, 0.09, 0.09, { top: null, side: PART.trim }); }
    const c0 = C.P(-hw, 0, hd + dep), c1 = C.P(hw, 0, hd + dep), w0 = C.P(-hw, 0, hd), w1 = C.P(hw, 0, hd);
    terraceRail = [[c0[0], c0[2]], [c1[0], c1[2]], [w0[0], w0[2]], [w1[0], w1[2]]];
    railing(S, terraceRail[0], terraceRail[1], yT, T.ropeSides);
    railing(S, terraceRail[2], terraceRail[0], yT, T.ropeSides); railing(S, terraceRail[1], terraceRail[3], yT, T.ropeSides);
  }
  if (wing) { house(S, wing.x, wing.z, wing.y, wing.dir, wing.w, wing.d, wing.h, { pitch: 0.36, ohE: 0.7, ohR: 0.5, win: { front: 3.0, back: 3.0 } }); counts.buildings++; }
  if (bh) { house(S, bh.x, bh.z, bh.y, bh.dir, bh.w, bh.d, bh.h, { pitch: 0.42, ohE: 0.5, ohR: 0.35, win: { ends: true }, door: { u: 0, w: 6.5, h: 4.4, side: 1 }, roofPart: PART.roof }); counts.buildings++; }
  if (kiosk) {
    house(S, kiosk.x, kiosk.z, kiosk.y, kiosk.dir, kiosk.w, kiosk.d, kiosk.h, { flat: true, ohE: 0.35, win: { front: 1.6, back: 1.6, ends: true } });
    counts.buildings++;
    // the canopy over the pumps: four posts and a flat roof with its fascia band, 4 m along the fuel dock beside the kiosk
    const e = kiosk.dir, ez = [-e[1], e[0]], cx = kiosk.x + e[0] * 5.5, cz = kiosk.z + e[1] * 5.5, yb = kiosk.y;
    const pw = Math.min(1.5, kiosk.d / 2);   // the posts stand on the deck (a narrow dock's: 1 m either side)
    for (const su of [-1, 1]) for (const sv of [-1, 1]) box(S, cx + e[0] * su * 2.6 + ez[0] * sv * pw, cz + e[1] * su * 2.6 + ez[1] * sv * pw, yb, yb + 3.2, e, 0.07, 0.07, { top: null, side: PART.pole }, { code: 1 });   // code 1: the canopy's painted posts
    box(S, cx, cz, yb + 3.2, yb + 3.55, e, 3.2, 2.0, { top: PART.canopy, side: PART.canopy, bottom: PART.soffit }, { code: 1 });
    for (const sv of [-0.6, 0.6]) fuelPump(S, cx + ez[0] * sv, yb, cz + ez[1] * sv, e, sv > 0, T.cleatsPerFinger >= 4);
  }
  const dressing = [];
  shoreBuildings(S, H.shore, T, counts, dressing);   // the marina's shore buildings cast too
  const shadowCount = S.I.length;
  for (const f of dressing) f();   // their drip beds (no shadow)
  const craft = shoreGround(S, H.shore, T, counts);

  // ---- the floating docks, the fuel dock, the float; the main docks' gangways from the bank ----
  for (const d of H.docks) {
    if (d.kind === 'main') {
      const dx = d.b[0] - d.a[0], dz = d.b[1] - d.a[1], L = Math.hypot(dx, dz), e = [dx / L, dz / L];
      const g1 = [d.a[0] + e[0] * HB.gangwayM, d.a[1] + e[1] * HB.gangwayM];
      const yBank = Math.max(d.bedA ?? 1, 0.6) + 0.2;
      // the concrete abutment on the bank, then the gangway down to the float's deck
      boxAB(S, [d.a[0] - e[0] * 1.2, d.a[1] - e[1] * 1.2], [d.a[0] + e[0] * 0.3, d.a[1] + e[1] * 0.3], yBank - 1.4, yBank, HB.gangwayW / 2 + 0.5, { top: PART.concrete, side: PART.concrete });
      gangway(S, d.a, yBank, g1, d.deckY + 0.05, HB.gangwayW, true);
      floatingDock(S, d, HB.gangwayM + 0.3, null);
      counts.gangways++; counts.docks++;
    } else if (d.kind === 'finger' || d.kind === 'fuel' || d.kind === 'float') { floatingDock(S, d); counts.docks++; }
    else if (d.kind === 'gangway') {
      const dx = d.b[0] - d.a[0], dz = d.b[1] - d.a[1], L = Math.hypot(dx, dz), e = [dx / L, dz / L];
      gangway(S, d.a, d.deckY + 0.05, d.b, Math.max(0.6, d.bedB ?? 1.4) + 0.2, d.width, true); counts.gangways++;   // up to the bank
    } else if (d.kind === 'pier') {
      // the public pier: fixed timber on its piles, a stringer under the deck's edges
      boxAB(S, d.a, d.b, d.deckY - 0.16, d.deckY, d.width / 2, { top: PART.timber, side: PART.timber, end: PART.timber });
      boxAB(S, d.a, d.b, d.deckY - 0.42, d.deckY - 0.16, d.width / 2 - 0.15, { top: null, side: PART.rub, end: PART.rub }, { ao: { bottom: 0.6, top: 0.4 } });
      counts.docks++;
    }
  }
  // the fingers' cleats (root and tip, both edges; lite: the tips) and bumpers (the outer corners); the pedestals on the main docks
  const fingers = H.docks.filter((d) => d.kind === 'finger');
  fingers.forEach((d, i) => {
    const dx = d.b[0] - d.a[0], dz = d.b[1] - d.a[1], L = Math.hypot(dx, dz), e = [dx / L, dz / L], ez = [-e[1], e[0]], y = d.deckY, hw = d.width / 2;
    if (T.cleatsPerFinger >= 4 && i % 9 === 1) rescueRing(S, d.a[0]+e[0]*0.31, y, d.a[1]+e[1]*0.31, e);
    const spots = T.cleatsPerFinger >= 4 ? [1.3, L - 0.7] : [L - 0.7];
    for (const s of spots) for (const sv of [-1, 1]) { cleat(S, d.a[0] + e[0] * s + ez[0] * sv * (hw - 0.14), y, d.a[1] + e[1] * s + ez[1] * sv * (hw - 0.14), e, tier === 'lite'); counts.cleats++; }
    if (T.bumpers) for (const sv of [-1, 1]) { const bx = d.b[0] + ez[0] * sv * (hw + HB.rubOut), bz = d.b[1] + ez[1] * sv * (hw + HB.rubOut); cyl(S, bx, bz, [y - HB.deckT - HB.rubT - 0.05, y + 0.02], 0.075, 8, PART.bumper, { capPart: PART.bumper }); counts.bumpers++; }
    // a pedestal at every other finger's root (lite: every fourth), on the main dock's edge beside it
    if (i % (T.pedestals >= 2 ? 2 : 4) === 0) {
      const back = [d.a[0] - e[0] * 0.45 + ez[0] * 0.9, d.a[1] - e[1] * 0.45 + ez[1] * 0.9];
      pedestal(S, back[0], y, back[1], e); counts.pedestals++;
    }
  });
  // the main docks' cleats at their offshore ends
  for (const d of mains(H)) { const dx = d.b[0] - d.a[0], dz = d.b[1] - d.a[1], L = Math.hypot(dx, dz), e = [dx / L, dz / L], ez = [-e[1], e[0]]; for (const sv of [-1, 1]) { cleat(S, d.b[0] - e[0] * 0.5 + ez[0] * sv * (d.width / 2 - 0.15), d.deckY, d.b[1] - e[1] * 0.5 + ez[1] * sv * (d.width / 2 - 0.15), e, tier === 'lite'); counts.cleats++; } }

  // ---- the piles: from the bed (not under 6 m) to a varied top; a cap ----
  H.piles.forEach(([x, z, top, bed], i) => {
    const t = top + (hash(i, 11) - 0.5) * 2 * HB.pileJit, y0 = Math.max(bed ?? -4, -6) - 0.3;
    const ys = top > 1.45 ? [y0, -0.5, 0.25, HB.freeboard - 0.32, HB.freeboard + 0.05, HB.freeboard + 0.35, t] : [y0, -0.5, 0.25, t];
    const aos = top > 1.45 ? [1, 1, 1, 0.75, 0.6, 0.85, 1] : [1, 1, 1, 1];
    logPile(S, x, z, ys, HB.pileR, T.pileSides, i * 7 + 3, { aos, lean: 0.012, taper: 0.93 });
    { const la = hash(i * 7 + 3, 31) * Math.PI * 2, H = t - ys[0], cx = x + Math.cos(la) * 0.012 * H, cz = z + Math.sin(la) * 0.012 * H;   // the cap sits on the leaning top
      cyl(S, cx, cz, [t, t + 0.05, t + 0.1], HB.capR * 0.95, T.pileSides, PART.cap, { capPart: PART.cap, rTop: 0.08 }); }
    counts.piles++;
  });

  // ---- the old pier's pilings (Lakeside Pier's, outside the wall): bare weathered timber, uneven, no caps, from the bed ----
  (H.oldPiles ?? []).forEach(([x, z, top, bed], i) => {
    logPile(S, x, z, [Math.max(bed ?? -4, -6) - 0.3, -0.5, 0.25, top], 0.17 + 0.03 * hash(i, 41), Math.max(5, T.pileSides - 2), 500 + i, { lean: 0.02 + 0.05 * hash(i, 43), taper: 0.8, ragged: 0.14, code: 1, endGrain: T.sheetPans });
    counts.oldPiles = (counts.oldPiles ?? 0) + 1;
  });

  // ---- the breakwaters ----
  const shapes = rockShapes(T.rockDetail);
  for (const bw of H.breakwaters) {
    if (bw.kind === 'rock') {
      const bwid = bw.baseWidth ?? 18, cw = bw.crestWidth, slopeRun = (bwid - cw) / 2, drop = bw.crestY - bw.baseY;
      const prof = (v) => (Math.abs(v) <= cw / 2 ? bw.crestY : bw.crestY - (Math.abs(v) - cw / 2) * drop / slopeRun);
      const vMax = cw / 2 + (bw.crestY - HB.rockFloor) * slopeRun / drop;
      for (let k = 1; k < bw.path.length; k++) {
        const a = bw.path[k - 1], b = bw.path[k], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz), e = [dx / L, dz / L], ez = [-e[1], e[0]];
        // the core: the mound's slopes under the armour, 0.45 m below the rocks' tops (no gap shows between them)
        const C = (s, v, dy = -0.45) => [a[0] + e[0] * s + ez[0] * v, prof(v) + dy, a[1] + e[1] * s + ez[1] * v];
        for (const [v0, v1] of [[-vMax - 1, -cw / 2], [-cw / 2, cw / 2], [cw / 2, vMax + 1]]) {
          const q = [C(-1, v0), C(L + 1, v0), C(L + 1, v1), C(-1, v1)], n = norm3(cross(sub(q[1], q[0]), sub(q[3], q[0])));
          S.quad(q, n[1] < 0 ? n.map((c) => -c) : n, PART.core, [[0, v0], [L, v0], [L, v1], [0, v1]]);
        }
        // the armour: a jittered grid along and across, bigger toward the toe, kept over the floor (deeper is lost in the water)
        const st = T.rockStep;
        for (let s = 0; s < L; s += st) for (let v = -vMax; v <= vMax; v += st * 0.92) {
          const h1 = hash(k, Math.round(s * 10), Math.round(v * 10)), h2 = hash(Math.round(v * 10), k, Math.round(s * 10) + 3);
          const ss = s + (h1 - 0.5) * st * 0.7, vv = v + (h2 - 0.5) * st * 0.6, y = prof(vv);
          if (y < HB.rockFloor) continue;
          const toe = Math.min(1, Math.max(0, (bw.crestY - y) / 4));
          const size = (HB.rockMin + (HB.rockMax - HB.rockMin) * (0.35 * h1 + 0.35 * toe + 0.3 * h2)) * st / 1.35;
          const px = a[0] + e[0] * ss + ez[0] * vv, pz = a[1] + e[1] * ss + ez[1] * vv;
          rock(S, shapes[Math.floor(hash(k, Math.round(s * 7), Math.round(v * 7) + 9) * ROCK_SHAPES)], px, y - 0.3 * size, pz, size * 0.55, h1 * Math.PI * 2, (h2 - 0.5) * 0.5);
          counts.rocks++;
        }
      }
    } else {
      // the crib: sheet-pile walls (their pans are the shader's) and a concrete cap with a coping band
      for (let k = 1; k < bw.path.length; k++) {
        const a = bw.path[k - 1], b = bw.path[k];
        if (T.sheetPans) {
          for (const sz of [-1, 1]) sheetFace(S, a, b, bw.baseY, bw.crestY - 0.35, bw.crestWidth / 2, sz);
          boxAB(S, a, b, bw.baseY, bw.crestY - 0.35, bw.crestWidth / 2, { top: null, side: null, end: PART.sheet });
        } else boxAB(S, a, b, bw.baseY, bw.crestY - 0.35, bw.crestWidth / 2, { top: null, side: PART.sheet, end: PART.sheet });
        // the cap: a cast beam 0.35 m deep, its top edges chamfered 4 cm (they catch the light: a real pour, not a slab)
        const ch = 0.04, cw = bw.crestWidth / 2 + 0.12;
        boxAB(S, a, b, bw.crestY - 0.35, bw.crestY - ch, cw, { top: null, side: PART.concrete, end: PART.concrete });
        boxAB(S, a, b, bw.crestY - ch, bw.crestY, cw - ch, { top: PART.concrete, side: null, end: PART.concrete });
        { const dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-6, ez = [-dz / L, dx / L];
          for (const sz of [-1, 1]) {
            const o0 = sz * cw, o1 = sz * (cw - ch), P0 = (p, o, y) => [p[0] + ez[0] * o, y, p[1] + ez[1] * o];
            S.quad([P0(a, o0, bw.crestY - ch), P0(b, o0, bw.crestY - ch), P0(b, o1, bw.crestY), P0(a, o1, bw.crestY)], norm3([ez[0] * sz, 1, ez[1] * sz]), PART.concrete, [[0, o0], [L, o0], [L, o1], [0, o1]]);
          }
          // cast-iron bollards along a walking cap, every 10 m a little in from the basin side
          if (bw.walk && T.sheetPans) for (let s0 = 4; s0 < L - 2; s0 += 10) {
            const bx = a[0] + dx / L * s0 - ez[0] * (cw - 0.45), bz = a[1] + dz / L * s0 - ez[1] * (cw - 0.45);
            cyl(S, bx, bz, [bw.crestY, bw.crestY + 0.42], 0.11, 10, PART.tyre, { rTop: 0.09 });
            cyl(S, bx, bz, [bw.crestY + 0.42, bw.crestY + 0.5], 0.16, 10, PART.tyre, { capPart: PART.tyre, rTop: 0.14 });
          }
        }
      }
    }
    // the head's light (the plan's: red or green; none on an outer arm): a white post on a concrete base, the lantern, a cap
    if (!bw.light) continue;
    const hp = bw.path[bw.path.length - 1], pp = bw.path[bw.path.length - 2], segL = Math.hypot(hp[0] - pp[0], hp[1] - pp[1]);
    const back = bw.kind === 'rock' ? 3.0 : 0.8, lx = hp[0] - (hp[0] - pp[0]) / segL * back, lz = hp[1] - (hp[1] - pp[1]) / segL * back, y0 = bw.crestY;
    const e0 = [(hp[0] - pp[0]) / segL, (hp[1] - pp[1]) / segL];
    // a marina's entrance light: a 2.6 m galvanised post on a small plinth, a 0.3 m lantern, its cap
    const hl = HB.headLightH, pr = bw.free || bw.crestWidth < 1.5 ? 0.3 : 0.5;
    box(S, lx, lz, y0 - 0.2, y0 + 0.15, e0, pr, pr, { top: PART.concrete, side: PART.concrete });
    cyl(S, lx, lz, [y0 + 0.15, y0 + hl], 0.06, 8, PART.metal);
    cyl(S, lx, lz, [y0 + hl, y0 + hl + 0.3], 0.13, 10, PART.lamp, { code: bw.light === 'red' ? LAMP.red : LAMP.green });
    cyl(S, lx, lz, [y0 + hl + 0.3, y0 + hl + 0.37], 0.16, 10, PART.trim, { capPart: PART.trim, rTop: 0.05 });
    counts.lights++;
  }
  // the launch ramp's slab
  if (H.ramp) { const r = H.ramp; boxAB(S, r.a, r.b, Math.min(r.yA, r.yB) - 0.3, Math.min(r.yA, r.yB), r.width / 2, { top: null, side: PART.concrete }); gangwaySlab(S, r); }

  // ---- the neighbours' lines (bow and stern to the finger's cleats) ----
  for (const nb of neighbours) {
    const h = nb.headingDeg * Math.PI / 180, fwd = [Math.sin(h), -Math.cos(h)], stb = [Math.cos(h), Math.sin(h)];
    const P = (along, across, y) => [nb.x + fwd[0] * along + stb[0] * across, y, nb.z + fwd[1] * along + stb[1] * across];
    // her port side is to the finger (slipPose): the lines on the port side
    if (T.neighbourLines) {
      const tip = 4.9 - (H.fingerLen ?? 8.5) + 0.7;   // the finger's tip cleat, m along her from her middle (her bow 0.6 m off the dock)
      for (const [along, deckY, to] of [[3.6, 1.07, [4.6, -2.15]], [-3.8, 0.9, [tip, -2.15]]]) {
        const a = P(along, -1.1, deckY), b = P(to[0], to[1], HB.freeboard + 0.09);
        tube(S, sagLine(a, b, 0.16, T.ropeSegs), ROPE_R, T.ropeSides, PART.line); counts.lines++;
      }
    }
  }

  // ---- pack ----
  const { V: buf, verts: nv, box: bx } = packSink(S, ox, oz), lo = bx.slice(0, 3), hi = bx.slice(3);
  // the rental craft's contact shade (render/harbour.js): the ground grid under them (from the origin) and one record per craft
  let shade = null;
  if (craft?.grid && craft.shade.length) {
    const P = new Float32Array(craft.grid.P.length);
    for (let k = 0; k < P.length; k += 3) { P[k] = craft.grid.P[k] - ox; P[k + 1] = craft.grid.P[k + 1]; P[k + 2] = craft.grid.P[k + 2] - oz; }
    const R = new Float32Array(CRAFT.shadeMax * 8);
    craft.shade.forEach((q, i) => { R.set([q[0] - ox, q[1] - oz, q[2], q[3], q[4], q[5], q[6], q[7]], i * 8); });
    shade = { P, I: new Uint32Array(craft.grid.I), records: R, count: craft.shade.length };
  }
  return { origin: [ox, oz], V: buf, I: new Uint32Array(S.I), verts: nv, shadowCount, box: [...lo, ...hi], counts, parts: S.A.filter((_, i) => i % 3 === 0), shade };
}
// a sink's vertices packed for the GPU (STRIDE bytes each) and their world box: { V, verts, box: [x0, y0, z0, x1, y1, z1] }
export function packSink(S, ox, oz) {
  const nv = S.P.length / 3, buf = new ArrayBuffer(nv * STRIDE), f = new Float32Array(buf), b = new Uint8Array(buf), i8 = new Int8Array(buf);
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < nv; k++) {
    const o = k * STRIDE;
    f[o / 4] = S.P[3 * k]; f[o / 4 + 1] = S.P[3 * k + 1]; f[o / 4 + 2] = S.P[3 * k + 2];
    const n = norm3([S.N[3 * k], S.N[3 * k + 1], S.N[3 * k + 2]]);
    i8[o + 12] = Math.round(n[0] * 127); i8[o + 13] = Math.round(n[1] * 127); i8[o + 14] = Math.round(n[2] * 127); i8[o + 15] = Math.max(-127, Math.min(127, Math.round(S.G[2 * k + 1] * TAG.eaveK)));
    b[o + 16] = S.A[3 * k]; b[o + 17] = Math.round(Math.max(0, Math.min(1, S.A[3 * k + 1])) * 255); b[o + 18] = S.A[3 * k + 2] & 255; b[o + 19] = Math.max(0, Math.min(255, Math.round(S.G[2 * k] * TAG.groundK)));
    f[o / 4 + 5] = S.U[2 * k]; f[o / 4 + 6] = S.U[2 * k + 1];
    for (let c = 0; c < 3; c++) { const w = S.P[3 * k + c] + (c === 0 ? ox : c === 2 ? oz : 0); lo[c] = Math.min(lo[c], w); hi[c] = Math.max(hi[c], w); }
  }
  return { V: buf, verts: nv, box: [...lo, ...hi] };
}
// the builders the other places' meshes share (render/placeMesh.js: Zephyr Cove's beach and pier, Tahoe City's marina)
export const KIT = Object.freeze({ makeSink, box, boxAB, cyl, logPile, tube, sagLine, rescueRing, floatingDock, gangway, cleat, pedestal, house, railingTimber, railing, strip, car, patioSet, fuelPump, dressGround, hash, norm3, cross, sub });
// the ramp's slab as a sloped quad (part concrete; uv in metres)
function gangwaySlab(S, r) {
  const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], L = Math.hypot(dx, dz), e = [dx / L, dz / L], ez = [-e[1], e[0]], hw = r.width / 2;
  const q = [[r.a[0] - ez[0] * hw, r.yA, r.a[1] - ez[1] * hw], [r.b[0] - ez[0] * hw, r.yB, r.b[1] - ez[1] * hw], [r.b[0] + ez[0] * hw, r.yB, r.b[1] + ez[1] * hw], [r.a[0] + ez[0] * hw, r.yA, r.a[1] + ez[1] * hw]];
  const n = norm3(cross(sub(q[1], q[0]), sub(q[3], q[0])));
  S.quad(q, n[1] < 0 ? n.map((c) => -c) : n, PART.concrete, [[0, -hw], [L, -hw], [L, hw], [0, hw]]);
}

// ---- the player's own lines and their cleats (rebuilt a frame while tied up) ----
// pose: the drawn boat (x, z, heave, heading, heel, pitch); lines: the tackle's [{ px, py, cleat: [x, z] }] (body frame: x forward,
// y starboard); toWorld(pose, [x, y, z] hull frame) →
// world; out: a reused sink. mark: null or { segs: [[x0, z0, x1, z1] …] (v2/sim/berthMark.js dashSegments), width (m), y (x, z) → the
// water's height + its lift }: each dash a flat strip on the water (part berth). → { V: Float32Array view, verts, I: Uint32Array view, count }
export function dynamicHarbour(pose, lines, origin, toWorld, cap = { verts: 1024, idx: 4096 }, scratch = null, mark = null) {
  const S = makeSink(origin[0], origin[1]);
  for (const L of lines ?? []) {
    const deckY = L.px > 0 ? 1.07 : 0.9;
    const a = toWorld(pose, [L.py * 0.92, deckY, -L.px]), c = [L.cleat[0], HARBOUR.freeboard + 0.09, L.cleat[1]];
    const dx = c[0] - a[0], dz = c[2] - a[2], d = Math.hypot(dx, dz) || 1e-6;
    cleat(S, c[0], HARBOUR.freeboard, c[2], [dz / d, -dx / d]);
    tube(S, sagLine(a, c, Math.min(0.3, 0.04 + 0.06 * d), 12), ROPE_R, 6, PART.line);
  }
  if (mark) for (const [x0, z0, x1, z1] of mark.segs) {
    const dx = x1 - x0, dz = z1 - z0, L = Math.hypot(dx, dz) || 1e-6, hw = mark.width / 2, nx = -dz / L * hw, nz = dx / L * hw;
    const y0 = mark.y(x0, z0), y1 = mark.y(x1, z1);
    S.quad([[x0 - nx, y0, z0 - nz], [x1 - nx, y1, z1 - nz], [x1 + nx, y1, z1 + nz], [x0 + nx, y0, z0 + nz]], [0, 1, 0], PART.berth, [[0, -hw], [L, -hw], [L, hw], [0, hw]]);
  }
  const nv = Math.min(S.P.length / 3, cap.verts), buf = scratch?.V ?? new ArrayBuffer(cap.verts * STRIDE), f = new Float32Array(buf), b = new Uint8Array(buf), i8 = new Int8Array(buf);
  for (let k = 0; k < nv; k++) {
    const o = k * STRIDE, n = norm3([S.N[3 * k], S.N[3 * k + 1], S.N[3 * k + 2]]);
    f[o / 4] = S.P[3 * k]; f[o / 4 + 1] = S.P[3 * k + 1]; f[o / 4 + 2] = S.P[3 * k + 2];
    i8[o + 12] = Math.round(n[0] * 127); i8[o + 13] = Math.round(n[1] * 127); i8[o + 14] = Math.round(n[2] * 127); i8[o + 15] = 0;
    b[o + 16] = S.A[3 * k]; b[o + 17] = 255; b[o + 18] = S.A[3 * k + 2] & 255; b[o + 19] = 0;
    f[o / 4 + 5] = S.U[2 * k]; f[o / 4 + 6] = S.U[2 * k + 1];
  }
  const I = scratch?.I ?? new Uint32Array(cap.idx);
  let ni = 0;
  for (let k = 0; k + 2 < S.I.length && ni + 3 <= cap.idx; k += 3) { if (S.I[k] < nv && S.I[k + 1] < nv && S.I[k + 2] < nv) { I[ni++] = S.I[k]; I[ni++] = S.I[k + 1]; I[ni++] = S.I[k + 2]; } }
  return { V: buf, verts: nv, I, count: ni };
}
