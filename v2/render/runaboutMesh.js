// The runabout: the lake's one power-boat type, by code, in four levels of detail (L0 ≤ 60 m, L1 to 300 m, L2 to 1200 m, L3 to the
// draw distance). A 19–23 ft fibreglass bowrider with an outboard is the base; its kits are the same loft dressed differently:
//   bowrider  6.6 × 2.5 m: open bow seating, a walk-through screen, helm and companion consoles, buckets, a stern bench, an outboard
//   covered   the bowrider under its snap-on mooring cover (sagging between its bows, a ridge, a hem snapped under the rubrail)
//   wake      7.0 × 2.59 m inboard: a deeper hull, a tower, an L-lounge, a sun pad over the engine, a swim platform
//   cruiser   8.8 × 2.95 m: the hull stretched, a coachroof with side windows, a hatch and a wrap screen, a radar arch with a
//             radome, a bow pulpit, a cockpit with a U-lounge, a swim platform and a sterndrive
// Hardware you can count at L0: six horn cleats and a bow eye, the sidelights and a stern-light pole, bow grab rails, a swim ladder,
// a rubrail with a stainless insert, a framed tinted screen. Moored (use 'moored'): fenders and dock lines (a slip), a pennant to the
// ball (a buoy), the bimini up or folded in its boot, the drive tilted clear of the water: all built in, shown or folded per instance
// by render/runaboutShade.js (one mesh per kit and level). Under way (use 'run'): the skipper at the helm, the leg down.
// No names, no lettering: the hull's, the stripe's and the canvas's colours are the instance's.
// Frame: x starboard, y up from her waterline, z aft (the bow at −z), metres. A vertex: position (3), normal (3), slot (1).
import { builder, VF } from './tourBoatMesh.js';
import { BOAT_SLOT as SLOT, hullAt, hull, zAt, uAt, pillow, sring, linerInset } from './loft.js';

export { VF, SLOT };
export const KITS = Object.freeze(['bowrider', 'covered', 'wake', 'cruiser']);
export const RUN_KITS = Object.freeze(['bowrider', 'wake', 'classic']);   // the kits that go out under way (the cover is a mooring's)
const DEG = Math.PI / 180;

// the hulls (render/loft.js hullAt's shape); cove: the stripe 0.17 m under the sheer, 0.10 m wide (the cruiser's 0.16 m)
export const HULLS = Object.freeze({
  // Finer entry, a low transom and a narrower gold cove. The length and
  // beam keep the existing route's manoeuvring and contact envelope.
  classic: Object.freeze({ L: 6.6, B: 2.5, sheer: 0.69, sheerBow: 0.27, sheerRun: 0.68, keel: -0.32,
    forefoot: 0.48, footRun: 0.28, deadrise: 15, deadriseBow: 46, chine: 0.83, entry: 0.49, chineEntry: 0.66,
    rake: 0.6, round: 0.13, crown: 0.07, cove: Object.freeze([0.079, 0.112]), strakes: false }),
  bowrider: Object.freeze({ L: 6.6, B: 2.5, sheer: 0.78, sheerBow: 0.2, sheerRun: 0.62, keel: -0.3, forefoot: 0.5, footRun: 0.34, deadrise: 20, deadriseBow: 50, chine: 0.88, entry: 0.44, chineEntry: 0.6, rake: 0.8, round: 0.1, crown: 0.06, cove: Object.freeze([0.12, 0.22]), strakes: true }),
  wake: Object.freeze({ L: 7.0, B: 2.59, sheer: 0.9, sheerBow: 0.2, sheerRun: 0.55, keel: -0.34, forefoot: 0.46, footRun: 0.3, deadrise: 21, deadriseBow: 46, chine: 0.9, entry: 0.5, chineEntry: 0.62, rake: 0.5, round: 0.12, crown: 0.06, cove: Object.freeze([0.1, 0.2]), strakes: true }),
  cruiser: Object.freeze({ L: 8.8, B: 2.95, sheer: 1.05, sheerBow: 0.4, sheerRun: 0.6, keel: -0.5, forefoot: 0.62, footRun: 0.32, deadrise: 19, deadriseBow: 50, chine: 0.88, entry: 0.5, chineEntry: 0.66, rake: 0.7, round: 0.13, crown: 0.08, cove: Object.freeze([0.14, 0.3]), strakes: true }),
});
// the cruiser's radar arch: its station (a share of her length), its place along her (m, z aft), its crossbar's centre height (m over her
// waterline) and the crossbar's half length; Regatta's committee boat steps her signal mast on it (render/raceProps.js)
export const CRUISER_ARCH = Object.freeze({ u: 0.64, z: zAt(HULLS.cruiser, 0.64), y: hullAt(HULLS.cruiser, 0.64).ys + 1.38, half: hullAt(HULLS.cruiser, 0.64).hb - 0.46 });
export const HULL_OF = Object.freeze({ classic: 'classic', bowrider: 'bowrider', covered: 'bowrider', wake: 'wake', cruiser: 'cruiser' });
const WELLS = {
  classic: [{ u0: 0.335, u1: 0.87, depth: 0.52, cap: 0.13 }],
  bowrider: [{ u0: 0.08, u1: 0.27, depth: 0.48, cap: 0.12 }, { u0: 0.335, u1: 0.87, depth: 0.58, cap: 0.13 }],
  wake: [{ u0: 0.08, u1: 0.28, depth: 0.52, cap: 0.13 }, { u0: 0.335, u1: 0.84, depth: 0.64, cap: 0.14 }],
  cruiser: [{ u0: 0.47, u1: 0.9, depth: 0.55, cap: 0.16 }],
};
// Seat and sole of the race official on the cruiser's aft bench (cruiserKit).
export const CRUISER_BENCH = Object.freeze({
  z: zAt(HULLS.cruiser, .88), sole: hullAt(HULLS.cruiser, .88).ys - WELLS.cruiser[0].depth,
});
// each kit's length and beam (m, the mesh's) and its shader band (the cruiser's boot stripe over the water; none on the others)
export const DIMS = Object.freeze(Object.fromEntries(Object.keys(HULL_OF).map((k) => {
  const H = HULLS[HULL_OF[k]];
  return [k, Object.freeze({ L: H.L, B: H.B, band: k === 'cruiser' ? Object.freeze([0.04, 0.1]) : Object.freeze([-1, -1]) })];
})));

// the levels: their outer edges (m; the binoculars divide the distance by their power), the L0 cap (the nearest few only), the
// hysteresis, and each level's triangle budget (the base kits; the cruiser's)
export const RUNABOUT_LOD = Object.freeze({ edges: Object.freeze([60, 300, 1200]), cap0: 6, hyst: 0.08,
  budget: Object.freeze({ base: Object.freeze([9000, 2200, 400, 40]), cruiser: Object.freeze([10000, 2500, 400, 40]) }) });
// the level for a distance d (m) with hysteresis about the last one; noL0: a device that never draws L0 (a phone)
export function lodBand(d, last = null, { noL0 = false } = {}) {
  const E = RUNABOUT_LOD.edges, h = RUNABOUT_LOD.hyst;
  let b = 0; while (b < E.length && d >= E[b] * (last != null && last <= b ? 1 + h : last != null ? 1 - h : 1)) b++;
  return noL0 ? Math.max(1, b) : b;
}

// the drive moored: its pivot (y, z: the outboard's tilt tube, the sterndrive's gimbal) and the tilt (rad; negative: the leg swings
// aft and up, the cowl forward over the splashwell); a wake boat's inboard has none
export const MOTOR = Object.freeze({
  bowrider: Object.freeze({ pivot: Object.freeze([hullAt(HULLS.bowrider, 1).ys - 0.04, HULLS.bowrider.L / 2 + 0.12]), tilt: -72 * DEG }),
  covered: Object.freeze({ pivot: Object.freeze([hullAt(HULLS.bowrider, 1).ys - 0.04, HULLS.bowrider.L / 2 + 0.12]), tilt: -72 * DEG }),
  cruiser: Object.freeze({ pivot: Object.freeze([0.12, HULLS.cruiser.L / 2 + 0.08]), tilt: -55 * DEG }),
  wake: null,
});

// a rope from a to b sagging s (m) at its middle, r its radius
function rope(B, a, b, s, r, seg, slot, n = 8) {
  const pts = []; for (let i = 0; i <= n; i++) { const t = i / n; pts.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - 4 * s * t * (1 - t), a[2] + (b[2] - a[2]) * t]); }
  B.tube(pts, r, seg, slot);
}
// a horn cleat (0.2 m) on the gunwale at c, along z: two feet and the horns' bar with turned-up ends
function cleat(B, c, len = 0.2, lod = 0) {
  const h = len / 2;
  if (lod > 0) { B.box(c[0] - 0.012, c[1], c[2] - h, c[0] + 0.012, c[1] + 0.035, c[2] + h, SLOT.metal); return; }
  for (const s of [-0.35, 0.35]) B.cyl([c[0], c[1], c[2] + s * h * 2 * 0.5], [c[0], c[1] + 0.03, c[2] + s * h * 2 * 0.45], 0.013, 5, SLOT.metal, { r1: 0.009 });
  B.tube([[c[0], c[1] + 0.045, c[2] - h], [c[0], c[1] + 0.036, c[2] - h * 0.6], [c[0], c[1] + 0.034, c[2]], [c[0], c[1] + 0.036, c[2] + h * 0.6], [c[0], c[1] + 0.045, c[2] + h]], 0.009, 5, SLOT.metal);
  B.box(c[0] - 0.02, c[1], c[2] - h * 0.55, c[0] + 0.02, c[1] + 0.006, c[2] + h * 0.55, SLOT.metal);
}
// a wrap-around windscreen whose front panes stand at u (two halves either side of the walk-through, raked about 40°, lower toward
// the sides), tinted, a black aluminium frame round it at L0
function windscreen(B, H, uf, { h = 0.42, walk = 0.16, lod = 0 } = {}) {
  const zf = zAt(H, uf);
  for (const sx of [-1, 1]) {
    const base = [[walk, zf], [0.55, zf + 0.06], [0.9, zf + 0.24], [0.97, zf + 0.62]], hs = [h, h * 0.95, h * 0.8, h * 0.5];
    const bot = base.map(([f, z]) => { const q = hullAt(H, uAt(H, z)); return [sx * Math.min(f * q.hb, q.hb - 0.05), q.ys + 0.01, z]; });
    const top = bot.map((p, k) => [p[0] - sx * 0.05 * k / 3, p[1] + hs[k], p[2] + hs[k] * (0.85 - 0.35 * k / 3)]);
    if (lod >= 2) { B.quad(bot[0], bot[3], top[3], top[0], SLOT.glass); continue; }
    for (let k = 0; k < 3; k++) B.quad(bot[k], bot[k + 1], top[k + 1], top[k], SLOT.glass);
    B.tube(top, lod === 0 ? 0.018 : 0.02, lod === 0 ? 6 : 3, H === HULLS.classic ? SLOT.metal : SLOT.dark);
    if (lod === 0) { B.tube(bot, 0.022, 4, SLOT.dark); if (walk || sx > 0) B.cyl(bot[0], top[0], 0.016, 5, SLOT.dark); B.cyl(bot[3], top[3], 0.016, 5, SLOT.dark); }
  }
}

// the outboard on her transom, leg down (the moored tilt is the shader's, about MOTOR.pivot): the fixed clamp bracket; the cowling (a
// 150 hp class: 0.82 long, 0.48 wide, 0.62 high) lofted through superellipse rings, its lower cowl a hair inside it (the split line),
// the midsection and its shaft, the anti-ventilation plate, the gearcase with its skeg, a three-blade stainless prop (0.34 m)
// the outboard's cowling (the bowrider hull's, mesh m): its foot's height and its height (render/runaboutShade.js paints its band by them)
export const COWL = Object.freeze({ y0: hullAt(HULLS.bowrider, 1).ys + 0.08, h: 0.56 });
function outboard(B, H, lod) { outboardAt(B, H.L / 2, hullAt(H, 1).ys, lod); }
// the same outboard on any transom: zt its face's z, ys1 its top (the cowl's band is painted by height: COWL; a pontoon's bracket
// mounts it at the bowrider's height)
export function outboardAt(B, zt, ys1, lod) {
  const yb = ys1 + 0.08, zc = zt + 0.43, n = lod === 0 ? 20 : lod === 1 ? 10 : 4;
  if (lod >= 2) {
    if (lod === 3) { const a = [-0.22, yb, zt + 0.86], b = [0.22, yb, zt + 0.86], c = [0.22, yb + 0.58, zt + 0.86], d = [-0.22, yb + 0.58, zt + 0.86], e = [-0.22, yb + 0.58, zt + 0.08], f = [0.22, yb + 0.58, zt + 0.08]; B.quad(a, b, c, d, SLOT.cowl); B.quad(d, c, f, e, SLOT.cowl); return; }
    B.box(-0.22, yb, zt + 0.08, 0.22, yb + 0.58, zt + 0.86, SLOT.cowl, { bottom: false });
    if (lod === 2) B.box(-0.07, -0.04, zt + 0.22, 0.07, yb, zt + 0.42, SLOT.leg, { top: false, bottom: false });
    return;
  }
  // the clamp bracket (fixed to the transom) and the tilt tube
  B.box(-0.11, ys1 - 0.24, zt, -0.07, ys1 + 0.02, zt + 0.11, SLOT.dark); B.box(0.07, ys1 - 0.24, zt, 0.11, ys1 + 0.02, zt + 0.11, SLOT.dark);
  B.cyl([-0.12, ys1 - 0.04, zt + 0.12], [0.12, ys1 - 0.04, zt + 0.12], 0.026, lod === 0 ? 8 : 4, SLOT.leg, { cap: true });
  B.box(-0.065, ys1 - 0.32, zt + 0.12, 0.065, ys1 + 0.02, zt + 0.22, SLOT.leg);   // the swivel bracket
  // the cowling: rings by (height share, width share, length share), its top leaning a touch forward
  const prof = [[0, 0.86, 0.86], [0.12, 0.95, 0.95], [0.35, 1, 1], [0.6, 0.98, 0.98], [0.8, 0.9, 0.9], [0.92, 0.7, 0.76], [1, 0.32, 0.42]];
  const rows = lod === 0 ? prof : [prof[0], prof[2], prof[4], prof[6]];
  B.loft(rows.map(([h, a, b]) => sring(0, yb + 0.56 * h, zc - 0.05 * h, 0.21 * a, 0.36 * b, 2.8, n)), SLOT.cowl, { capEnd: true });
  // the lower cowl (a hair inside the cowling's foot) down to the transom's height, and the midsection's taper into the shaft
  B.loft([sring(0, yb + 0.03, zc, 0.175, 0.3, 2.6, n), sring(0, ys1 - 0.07, zc - 0.03, 0.16, 0.27, 2.4, n), sring(0, ys1 - 0.16, zt + 0.36, 0.085, 0.2, 2.3, n)], SLOT.leg, { capEnd: false });
  const lrows = lod === 0 ? [[ys1 - 0.16, 0.085, 0.2], [0.25, 0.062, 0.17], [-0.05, 0.052, 0.16], [-0.26, 0.048, 0.15]] : [[ys1 - 0.16, 0.085, 0.2], [-0.26, 0.048, 0.15]];
  B.loft(lrows.map(([y, a, b], k) => sring(0, y, zt + 0.36 - 0.01 * k, a, b, 2.2, lod === 0 ? 12 : 6)), SLOT.leg);
  B.box(-0.17, -0.145, zt + 0.16, 0.17, -0.128, zt + 0.6, SLOT.leg);   // the anti-ventilation plate
  // the gearcase (a torpedo along z), its skeg; the prop's hub and blades
  const yg = -0.31, gz = [0.16, 0.22, 0.34, 0.5, 0.63], gr = [0.02, 0.058, 0.074, 0.07, 0.05], gn = lod === 0 ? 12 : 6;
  const ring = (z, r) => Array.from({ length: gn }, (_, i) => { const a = i / gn * Math.PI * 2; return [Math.cos(a) * r, yg + Math.sin(a) * r * 1.1, zt + z]; });
  B.loft(gz.map((z, k) => ring(z, gr[k])), SLOT.leg, { capEnd: true });
  B.box(-0.007, yg - 0.2, zt + 0.42, 0.007, yg - 0.05, zt + 0.58, SLOT.leg);
  const hz = zt + 0.68; B.cyl([0, yg, zt + 0.62], [0, yg, zt + 0.76], 0.048, gn, SLOT.prop, { cap: true, r1: 0.036 });
  const RS = lod === 0 ? [0.045, 0.09, 0.135, 0.17] : [0.045, 0.17], CS = lod === 0 ? [-1, -0.33, 0.33, 1] : [-1, 1];
  for (let b = 0; b < 3; b++) {
    const a0 = b * 2 * Math.PI / 3, G = RS.map((r) => CS.map((c) => { const w = 0.5 * (1 - 0.55 * ((r - 0.045) / 0.125) ** 2), th = a0 + c * w + 0.15 * (r - 0.045) / 0.125; return [Math.cos(th) * r, yg + Math.sin(th) * r, hz + c * 0.035]; }));
    for (let i = 0; i < G.length - 1; i++) for (let j = 0; j < G[0].length - 1; j++) B.quad(G[i][j], G[i + 1][j], G[i + 1][j + 1], G[i][j + 1], SLOT.prop);
  }
}

// the cruiser's sterndrive under her swim platform, leg down (trimmed up moored: MOTOR.cruiser): the gimbal housing on the transom,
// the drive's foil-section leg, its plate, the gearcase and a four-blade prop
function sterndrive(B, H, lod) {
  const zt = H.L / 2, n = lod === 0 ? 12 : 6;
  if (lod === 3) return;
  if (lod === 2) { B.box(-0.09, -0.04, zt + 0.06, 0.09, 0.2, zt + 0.42, SLOT.leg, { bottom: false }); return; }
  B.box(-0.2, 0.02, zt - 0.02, 0.2, 0.22, zt + 0.06, SLOT.dark);
  B.loft([[0.2, 0.1, 0.2], [0.05, 0.085, 0.22], [-0.2, 0.06, 0.2], [-0.36, 0.055, 0.18]].map(([y, a, b], k) => sring(0, y, zt + 0.22 + 0.02 * k, a, b, 2.2, n)), SLOT.leg, { capEnd: true });
  B.box(-0.15, -0.165, zt + 0.08, 0.15, -0.15, zt + 0.48, SLOT.leg);
  const yg = -0.42, gz = [0.1, 0.18, 0.32, 0.46], gr = [0.02, 0.06, 0.07, 0.05];
  B.loft(gz.map((z, k) => Array.from({ length: n }, (_, i) => { const a = i / n * Math.PI * 2; return [Math.cos(a) * gr[k], yg + Math.sin(a) * gr[k], zt + z]; })), SLOT.leg, { capEnd: true });
  B.cyl([0, yg, zt + 0.46], [0, yg, zt + 0.6], 0.045, n, SLOT.prop, { cap: true, r1: 0.032 });
  for (let b = 0; b < 4; b++) { const a = b * Math.PI / 2, c = Math.cos(a), s = Math.sin(a), d = 0.4; B.quad([c * 0.04, yg + s * 0.04, zt + 0.5], [Math.cos(a + d) * 0.17, yg + Math.sin(a + d) * 0.17, zt + 0.53], [Math.cos(a - d) * 0.17, yg + Math.sin(a - d) * 0.17, zt + 0.57], [c * 0.04, yg + s * 0.04, zt + 0.56], SLOT.prop); }
}

// a bimini on two bows and four legs (legs: false, a tower's), its fabric top crowned and sagging a little between the bows, a valance
// round its edge; slots bimini (the canvas) and biminiTube (the frame): shown when the instance's bimini is up
function bimini(B, H, u0, u1, yTop, { legs = true, lod = 0, half = null } = {}) {
  const z0 = zAt(H, u0), z1 = zAt(H, u1), hw = half ?? Math.min(hullAt(H, u0).hb, hullAt(H, u1).hb) - 0.08;
  if (lod >= 2) { B.quad([-hw, yTop, z0], [hw, yTop, z0], [hw, yTop, z1], [-hw, yTop, z1], SLOT.bimini); if (lod === 2) B.box(-hw, yTop - 0.12, z0, hw, yTop, z0 + 0.02, SLOT.bimini, { top: false, bottom: false }); return; }
  const nx = lod === 0 ? 10 : 4, nz = lod === 0 ? 8 : 3, top = [];
  for (let i = 0; i <= nz; i++) { const t = i / nz, z = z0 + (z1 - z0) * t; top.push(Array.from({ length: nx + 1 }, (_, j) => { const x = -hw + 2 * hw * j / nx, f = x / hw; return [x, yTop + 0.05 * (1 - f * f) - 0.035 * Math.sin(Math.PI * t) * (1 - f * f * 0.6), z]; })); }
  for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) B.quad(top[i][j], top[i][j + 1], top[i + 1][j + 1], top[i + 1][j], SLOT.bimini);
  const edge = [...top[0], ...top.map((r) => r[nx]).slice(1), ...[...top[nz]].reverse().slice(1), ...top.map((r) => r[0]).reverse().slice(1)];
  for (let k = 0; k < edge.length - 1; k++) { const a = edge[k], b = edge[k + 1]; B.quad(a, b, [b[0], b[1] - 0.11, b[2]], [a[0], a[1] - 0.11, a[2]], SLOT.bimini); }
  const bowAt = (z) => { const pts = []; for (let j = 0; j <= 6; j++) { const x = -hw + 2 * hw * j / 6, f = x / hw; pts.push([x, yTop - 0.02 + 0.05 * (1 - f * f), z]); } return pts; };
  for (const z of [z0 + 0.12, z1 - 0.12]) B.tube(bowAt(z), 0.014, lod === 0 ? 5 : 3, SLOT.biminiTube);
  if (legs) for (const sx of [-1, 1]) for (const [u, z] of [[u0 + 0.06, z0 + 0.12], [u1 - 0.05, z1 - 0.12]]) {
    const q = hullAt(H, u); B.cyl([sx * (q.hb - 0.08), q.ys + 0.01, zAt(H, u)], [sx * hw, yTop - 0.02, z], 0.013, lod === 0 ? 5 : 3, SLOT.biminiTube);
  }
}
// the bimini folded in its boot: the canvas rolled across her at u, its frame laid aft; slots boot and bootTube
function boot(B, H, u, y, lod = 0) {
  const q = hullAt(H, u), z = zAt(H, u), hw = q.hb - 0.14;
  if (lod >= 2) { B.box(-hw, y, z - 0.08, hw, y + 0.14, z + 0.08, SLOT.boot, { bottom: false }); return; }
  pillow(B, [0, y + 0.06, z], [hw, 0.055, 0.075], SLOT.boot, { e: 2.4, n: lod === 0 ? 10 : 5, m: lod === 0 ? 6 : 2 });
  if (lod === 0) for (const sx of [-1, 1]) { B.cyl([sx * (q.hb - 0.1), q.ys + 0.01, z - 0.25], [sx * hw, y + 0.06, z], 0.013, 5, SLOT.bootTube); B.cyl([sx * (q.hb - 0.1), q.ys + 0.01, z + 0.2], [sx * hw, y + 0.06, z], 0.013, 5, SLOT.bootTube); }
}

// the snap-on mooring cover (the covered kit) from the bow to the transom: its ridge carried on the screen and a pole aft, sagging
// between them (8 cm), hollowing between the ridge and the rail, the hem down over the rubrail (the shader's snaps every 0.32 m)
function cover(B, H, lod) {
  const n = [30, 10, 3, 2][lod], m = [12, 5, 2, 2][lod];
  const sup = [[0.02, 0.04], [0.18, 0.2], [0.31, 0.47], [0.42, 0.47], [0.72, 0.4], [0.97, 0.12], [1.0, 0.05]];
  const env = (u) => { for (let k = 0; k < sup.length - 1; k++) { const [a, ya] = sup[k], [b, yb] = sup[k + 1]; if (u <= b) { const t = (u - a) / (b - a), s = t * t * (3 - 2 * t); return ya + (yb - ya) * s - (k === 3 ? 0.08 : k === 4 ? 0.06 : 0) * Math.sin(Math.PI * t); } } return 0.05; };
  const rows = [];
  for (let i = 0; i <= n; i++) {
    const u = 0.02 + 0.978 * i / n, q = hullAt(H, u), z = zAt(H, u), e = env(u);
    rows.push(Array.from({ length: m + 1 }, (_, j) => { const f = -1 + 2 * j / m, ax = Math.abs(f), x = f * (q.hb + 0.03), dome = (1 - ax * ax) ** 0.55; return [x, q.ys + 0.03 + e * dome - (lod < 2 ? 0.035 * Math.sin(Math.PI * ax) * (e > 0.15 ? 1 : e / 0.15) : 0), z]; }));
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) B.quad(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1], SLOT.canvas);
  if (lod < 2) for (const j of [0, m]) for (let i = 0; i < n; i++) { const a = rows[i][j], b = rows[i + 1][j], o = Math.sign(a[0]) * 0.03; B.quad(a, b, [b[0] + o, b[1] - 0.09, b[2]], [a[0] + o, a[1] - 0.09, a[2]], SLOT.canvas); }
  const t = rows[n], c = [0, t[0][1], t[0][2]]; for (let j = 0; j < m; j++) B.tri(c, t[j], t[j + 1], SLOT.canvas);
}

// a fender (0.55 × 0.20 m, navy vinyl) hung from the gunwale at u on side sx by its line; slots fender and line (a slip's)
function fender(B, H, u, sx, lod) {
  const q = hullAt(H, u), z = zAt(H, u), x = sx * (q.hb + 0.13), y0 = 0.08, y1 = 0.63;
  if (lod === 0) {
    const rings = []; for (let k = 0; k <= 6; k++) { const t = k / 6, y = y0 + (y1 - y0) * t, r = 0.1 * Math.sqrt(Math.max(0.04, 1 - (2 * t - 1) ** 8)); rings.push(Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; })); }
    B.loft(rings, SLOT.fender, { capEnd: true });
    B.cyl([x, y1, z], [x, y1 + 0.04, z], 0.018, 6, SLOT.fender, { cap: true });
  } else B.cyl([x, y0, z], [x, y1, z], 0.1, 6, SLOT.fender, { cap: true });
  rope(B, [x, y1 + 0.04, z], [sx * (q.hb - 0.06), q.ys + 0.04, z + 0.05], 0.02, 0.006, lod === 0 ? 4 : 3, SLOT.line, lod === 0 ? 4 : 1);
}
// a slip's lines: the bow lines crossed to the dock ahead, the springs from the midship cleats to its corners (8 cm sag)
function dockLines(B, H, lod) {
  const qb = hullAt(H, 0.07), qm = hullAt(H, 0.5), zd = -H.L / 2 - 0.45, seg = lod === 0 ? 4 : 3, n = lod === 0 ? 7 : 3;
  for (const sx of [-1, 1]) {
    rope(B, [sx * (qb.hb - 0.06), qb.ys + 0.05, zAt(H, 0.07)], [-sx * 0.75, 0.48, zd], 0.08, 0.008, seg, SLOT.line, n);
    rope(B, [sx * (qm.hb + 0.03), qm.ys + 0.02, zAt(H, 0.5)], [sx * 1.45, 0.48, zd], 0.08, 0.008, seg, SLOT.line, n);
  }
}
// a buoy's pennant: from the bow cleat over the stem head down to the ball's eye, 2.4 m ahead (render/mooredCraft.js draws the ball)
function pennant(B, H, lod) {
  const q = hullAt(H, 0.04), stem = [0, hullAt(H, 0).ys + 0.02, -H.L / 2 - 0.02];
  B.tube([[0, q.ys + 0.04, zAt(H, 0.04)], stem], 0.01, lod === 0 ? 5 : 3, SLOT.pennant);
  rope(B, stem, [0, 0.47, -H.L / 2 - 2.4 + 0.05], 0.22, 0.011, lod === 0 ? 4 : 3, SLOT.pennant, lod === 0 ? 8 : 3);
}

// the hardware every kit carries: six cleats and the bow eye, the sidelights at the bow and the stern-light pole, the bow grab rails
// (when the bow is open), a folding swim ladder over a stern step at x; at L1 the cleats as blocks and the pole
function hardware(B, H, lod, { rails = true, ladderX = -0.72, ladderY = 0.24, poleU = 0.95 } = {}) {
  const Z = (u) => zAt(H, u);
  for (const sx of [-1, 1]) for (const u of [0.07, 0.5, 0.93]) { const q = hullAt(H, u); cleat(B, [sx * (q.hb - 0.07), q.ys + 0.005, Z(u)], 0.2, lod); }
  const qp = hullAt(H, poleU), pole = [-(qp.hb - 0.1), qp.ys, Z(poleU)];
  B.cyl(pole, [pole[0], pole[1] + 1.05, pole[2]], lod === 0 ? 0.013 : 0.018, lod === 0 ? 6 : 3, SLOT.metal);
  if (lod === 0) B.ball([pole[0], pole[1] + 1.08, pole[2]], 0.032, SLOT.lensW, 4); else B.box(pole[0] - 0.03, pole[1] + 1.04, pole[2] - 0.03, pole[0] + 0.03, pole[1] + 1.1, pole[2] + 0.03, SLOT.lensW);
  if (lod > 0) return;
  const s0 = hullAt(H, 0), yE = 0.3, zE = -H.L / 2 + H.rake * (s0.ys - yE);   // the bow eye on the stem, 0.3 m over the water
  B.tube(Array.from({ length: 7 }, (_, k) => { const a = Math.PI * k / 6; return [0, yE + Math.cos(a) * 0.035, zE - Math.sin(a) * 0.035 - 0.01]; }), 0.008, 5, SLOT.metal);
  for (const sx of [-1, 1]) {   // the sidelights: a stainless housing each side of the stem head, its lens to the side and ahead
    const q = hullAt(H, 0.035), c = [sx * Math.max(0.08, q.hb * 0.55), q.ys + 0.035, Z(0.035)];
    B.box(c[0] - 0.035, c[1] - 0.02, c[2] - 0.07, c[0] + 0.035, c[1] + 0.02, c[2] + 0.07, SLOT.metal);
    B.box(c[0] + sx * 0.035, c[1] - 0.016, c[2] - 0.06, c[0] + sx * 0.042, c[1] + 0.016, c[2] + 0.04, sx > 0 ? SLOT.lensG : SLOT.lensR);
  }
  if (rails) for (const sx of [-1, 1]) {   // the bow grab rails: 0.09 m high on three stanchions
    const pts = [0.09, 0.17, 0.25].map((u) => { const q = hullAt(H, u); return [sx * (q.hb - 0.06), q.ys + 0.09, Z(u)]; });
    B.tube(pts, 0.011, 6, SLOT.metal); for (const p of pts) B.cyl([p[0], p[1] - 0.09, p[2]], p, 0.01, 5, SLOT.metal);
  }
  // the swim ladder folded on the stern step: two rails 0.28 m apart, three rungs, its grab hoop
  const zt = H.L / 2;
  for (const dx of [-0.14, 0.14]) B.tube([[ladderX + dx, ladderY + 0.03, zt + 0.02], [ladderX + dx, ladderY + 0.035, zt + 0.42]], 0.011, 5, SLOT.metal);
  for (const t of [0.12, 0.25, 0.38]) B.cyl([ladderX - 0.14, ladderY + 0.035, zt + t], [ladderX + 0.14, ladderY + 0.035, zt + t], 0.013, 5, SLOT.metal);
}

// a seated figure (the skipper under way): hips at (x, y, z) facing the bow; hands to (hx, hy, hz, spread)
function figure(B, { x, y, z, lean = 0.12, hands = null, lod = 0, floorY = null }) {
  const seg = lod === 0 ? 8 : lod === 1 ? 5 : 3, up = [0, Math.cos(lean), -Math.sin(lean)];
  const P = (h) => [x + up[0] * h, y + up[1] * h, z + up[2] * h];
  if (lod < 2) for (const sx of [-0.11, 0.11]) { B.cyl([x + sx, y + 0.06, z], [x + sx, y + 0.08, z - 0.42], 0.075, seg, SLOT.trunks); B.cyl([x + sx, y + 0.08, z - 0.42], [x + sx, floorY ?? y - 0.32, z - 0.5], 0.06, seg, SLOT.skin); }
  B.cyl(P(0.02), P(0.5), 0.17, seg, SLOT.rider, { cap: true, r1: 0.19 });
  if (lod < 2) B.cyl(P(0.5), P(0.6), 0.07, seg, SLOT.skin);
  B.ball(P(0.72), 0.115, SLOT.skin, lod === 0 ? 8 : 4);
  if (lod < 2) B.ball([P(0.75)[0], P(0.75)[1] + 0.03, P(0.75)[2] + 0.01], 0.118, SLOT.hair, lod === 0 ? 6 : 3);
  if (lod >= 2) return;
  const sh = P(0.46);
  for (const sx of [-1, 1]) {
    const s0 = [sh[0] + sx * 0.2, sh[1], sh[2]], h = hands ? [hands[0] + sx * hands[3], hands[1], hands[2]] : [s0[0], s0[1] - 0.25, s0[2] - 0.3];
    const el = [(s0[0] + h[0]) / 2 + sx * 0.06, (s0[1] + h[1]) / 2 - 0.08, (s0[2] + h[2]) / 2 + 0.05];
    B.cyl(s0, el, 0.05, seg, SLOT.rider); B.cyl(el, h, 0.045, seg, SLOT.skin);
  }
}

// a helm console at (cx, u) from the sole to under the screen: moulded, its dark dash sloped 30°, two gauges; the wheel on its tilted
// column and the throttle at the skipper's right hand (helm: true); returns the wheel's centre
function consoleAt(B, H, cx, u, sole, { helm = true, lod = 0, w = 0.3 } = {}) {
  const z = zAt(H, u), ys = hullAt(H, u).ys;
  if (lod === 1) { B.box(cx - w, sole, z - 0.28, cx + w, ys + 0.18, z + 0.28, SLOT.liner, { bottom: false }); B.quad([cx - w, ys + 0.181, z - 0.2], [cx + w, ys + 0.181, z - 0.2], [cx + w, ys + 0.1, z + 0.12], [cx - w, ys + 0.1, z + 0.12], helm ? SLOT.dark : SLOT.liner); return [cx, ys + 0.34, z + 0.3]; }
  pillow(B, [cx, (sole + ys + 0.2) / 2, z + 0.02], [w, (ys + 0.2 - sole) / 2, 0.3], SLOT.liner, { e: 7, n: 12, m: 6 });
  const dz0 = z - 0.18, dz1 = z + 0.26, dy0 = ys + 0.24, dy1 = ys + 0.06, dzm = helm ? dz0 + (dz1 - dz0) * 0.55 : dz1, dym = helm ? dy0 + (dy1 - dy0) * 0.55 : dy1;
  B.quad([cx - w + 0.05, dy0 + 0.002, dz0 + 0.02], [cx + w - 0.05, dy0 + 0.002, dz0 + 0.02], [cx + w - 0.05, dym + 0.002, dzm], [cx - w + 0.05, dym + 0.002, dzm], helm ? SLOT.dark : SLOT.liner);
  const wc = [cx, ys + 0.34, z + 0.3];
  if (!helm) return wc;
  for (const gx of [-0.1, 0.1]) B.cyl([cx + gx, dy0 - 0.06, dz0 + 0.14], [cx + gx, dy0 - 0.045, dz0 + 0.155], 0.05, 8, SLOT.metal, { cap: true });
  const tilt = 0.55, ring = [];
  for (let k = 0; k <= 20; k++) { const t = k / 20 * Math.PI * 2; ring.push([wc[0] + Math.cos(t) * 0.17, wc[1] + Math.sin(t) * 0.17 * Math.cos(tilt), wc[2] + Math.sin(t) * 0.17 * Math.sin(tilt)]); }
  B.tube(ring, 0.014, 6, SLOT.seatDark);
  for (const t of [Math.PI / 2, Math.PI * 7 / 6, Math.PI * 11 / 6]) B.cyl(wc, [wc[0] + Math.cos(t) * 0.16, wc[1] + Math.sin(t) * 0.16 * Math.cos(tilt), wc[2] + Math.sin(t) * 0.16 * Math.sin(tilt)], 0.01, 4, SLOT.metal);
  B.cyl([wc[0], wc[1] - 0.06, wc[2] - 0.1], wc, 0.03, 8, SLOT.dark, { cap: true });
  B.box(cx + 0.28, ys + 0.02, z + 0.05, cx + 0.34, ys + 0.1, z + 0.2, SLOT.dark); B.cyl([cx + 0.31, ys + 0.1, z + 0.12], [cx + 0.31, ys + 0.26, z + 0.18], 0.012, 6, SLOT.metal); B.ball([cx + 0.31, ys + 0.27, z + 0.185], 0.028, SLOT.seatDark, 6);
  return wc;
}
// a bucket seat on its pedestal at (x, z) over the sole
function bucket(B, x, z, sole, lod) {
  if (lod === 1) { B.box(x - 0.24, sole + 0.3, z - 0.23, x + 0.24, sole + 0.42, z + 0.23, SLOT.seat); B.box(x - 0.23, sole + 0.42, z + 0.2, x + 0.23, sole + 0.9, z + 0.3, SLOT.seat); return; }
  B.cyl([x, sole, z + 0.02], [x, sole + 0.3, z + 0.02], 0.05, 10, SLOT.metal);
  B.cyl([x, sole, z + 0.02], [x, sole + 0.02, z + 0.02], 0.16, 12, SLOT.dark, { cap: true });
  pillow(B, [x, sole + 0.36, z], [0.24, 0.06, 0.23], SLOT.seat, { e: 4, n: 12, m: 5, pipe: SLOT.seatDark });
  pillow(B, [x, sole + 0.66, z + 0.25], [0.23, 0.26, 0.06], SLOT.seat, { e: 4, n: 12, m: 4, tilt: -0.22 });
}
// a bench across the well at u (its moulded base, the cushion, the backrest aft) and side lounges along it (u0 to u1)
function bench(B, H, W, u, lod, { back = true } = {}) {
  const z = zAt(H, u), q = hullAt(H, u), sole = q.ys - W.depth, hb = q.hb - W.cap - 0.06;
  if (lod === 1) { B.box(-hb, sole, z - 0.3, hb, sole + 0.42, z + 0.3, SLOT.seat, { bottom: false }); if (back) B.box(-hb, sole + 0.42, z + 0.22, hb, sole + 0.84, z + 0.34, SLOT.seat, { bottom: false }); return; }
  B.box(-hb, sole, z - 0.3, hb, sole + 0.3, z + 0.3, SLOT.liner, { bottom: false });
  pillow(B, [0, sole + 0.36, z], [hb, 0.065, 0.3], SLOT.seat, { e: 4, n: 14, m: 5, pipe: SLOT.seatDark });
  if (back) pillow(B, [0, sole + 0.64, z + 0.3], [hb - 0.04, 0.2, 0.07], SLOT.seat, { e: 4, n: 14, m: 4, tilt: -0.18 });
}
function lounges(B, H, W, u0, u1, lod) {
  for (const sx of [-1, 1]) {
    const um = (u0 + u1) / 2, q = hullAt(H, um), sole = q.ys - W.depth, x = sx * (q.hb - W.cap - 0.3), len = (u1 - u0) * H.L / 2, z = zAt(H, um);
    if (lod === 1) { B.box(x - 0.24, sole, z - len, x + 0.24, sole + 0.42, z + len, SLOT.seat, { bottom: false }); continue; }
    B.box(x - 0.24, sole, z - len, x + 0.24, sole + 0.3, z + len, SLOT.liner, { bottom: false });
    pillow(B, [x, sole + 0.36, z], [0.24, 0.06, len], SLOT.seat, { e: 4, n: 12, m: 5, pipe: SLOT.seatDark });
    pillow(B, [x + sx * 0.24, sole + 0.62, z], [0.06, 0.2, len - 0.04], SLOT.seat, { e: 4, n: 10, m: 4 });
  }
}
// the bow's seating round the open bow well: a cushion and a backrest each side
function bowSeats(B, H, W, lod) {
  for (const sx of [-1, 1]) {
    // the seat's base stands inside the liner's wall along its whole length: the wall taken where the bow is narrowest under it (its
    // forward end), so the base's outboard corner never shows through the topsides
    const um = (W.u0 + W.u1) / 2 + 0.02, q = hullAt(H, um), sole = q.ys - W.depth, len = (W.u1 - W.u0) * H.L * 0.4, z = zAt(H, um);
    const wall = Math.min(...[0, 0.33, 0.66, 1].map((t) => { const u = uAt(H, z - len + 2 * len * t); return hullAt(H, u).hb - linerInset(H, u, W.depth, W.cap); })), x = sx * (wall - 0.26);
    if (lod === 1) { B.box(x - 0.2, sole, z - len, x + 0.2, sole + 0.4, z + len, SLOT.seat, { bottom: false }); continue; }
    B.box(x - 0.2, sole, z - len, x + 0.2, sole + 0.28, z + len, SLOT.liner, { bottom: false });
    pillow(B, [x, sole + 0.34, z], [0.2, 0.06, len], SLOT.seat, { e: 4, n: 12, m: 5, pipe: SLOT.seatDark });
    pillow(B, [x + sx * 0.2, q.ys - 0.12, z], [0.05, Math.max(0.08, (q.ys - 0.04 - sole - 0.4) / 2), len - 0.05], SLOT.seat, { e: 4, n: 10, m: 4 });
  }
}

// the open boat's cockpit: the bowrider's (consoles both sides, buckets, the stern bench, bow seats) or the wake boat's (the helm, a
// companion seat, L-lounges, the bench, the bow lounge, the sun pad over the engine); returns the helm's places for the skipper
function cockpit(B, kit, H, lod) {
  const wells = WELLS[HULL_OF[kit]], Wb = wells[0], Wm = wells.at(-1);
  const sole = (u) => hullAt(H, u).ys - Wm.depth, wake = kit === 'wake';
  const uc = wake ? 0.39 : 0.4, us = wake ? 0.5 : 0.535;
  windscreen(B, H, 0.3, { h: 0.42, walk: kit === 'classic' ? 0 : 0.16, lod });
  const wc = consoleAt(B, H, 0.6, uc, sole(uc), { helm: true, lod });
  consoleAt(B, H, -0.6, uc, sole(uc), { helm: false, lod });
  bucket(B, 0.6, zAt(H, us), sole(us), lod); bucket(B, -0.6, zAt(H, us), sole(us), lod);
  if (wake) { lounges(B, H, Wm, 0.6, 0.76, lod); bench(B, H, Wm, 0.8, lod, { back: false }); }
  else bench(B, H, Wm, 0.8, lod);
  if (kit !== 'classic') bowSeats(B, H, Wb, lod);
  else {
    // Closed foredeck, raised centre king plank and a low aft sun pad.
    // Keep the seat and controls on the same datum as the driver rig.
    const spine = [];
    for (let i = 0; i <= 8; i++) {
      const u = 0.035 + 0.26 * i / 8;
      const q = hullAt(H, u);
      spine.push([0, q.ys + H.crown * q.hb / (H.B / 2) + 0.006, zAt(H, u)]);
    }
    B.tube(spine, 0.016, 4, SLOT.metal);
    if (!lod) {
      // Instrument panel across the helm consoles, with recessed dials and
      // a grab rail on the passenger side.
      const y = hullAt(H, uc).ys, z = zAt(H, uc) + 0.33;
      B.cyl([wc[0], wc[1] - 0.18, wc[2] - 0.22], wc, 0.046, 12, SLOT.metal, { r1: 0.033 });
      B.box(-0.92, y - 0.07, z - 0.16, 0.92, y + 0.19, z, SLOT.deck);
      B.cyl([-0.91, y + 0.19, z], [0.91, y + 0.19, z], 0.018, 6, SLOT.metal);
      B.tube([[-0.82, y + 0.06, z], [-0.79, y + 0.06, z + 0.085],
        [-0.38, y + 0.06, z + 0.085], [-0.35, y + 0.06, z]], 0.018, 6, SLOT.metal);
      for (const x of [0.19, 0.34, 0.5, 0.65, 0.8]) {
        B.cyl([x, y + 0.08, z], [x, y + 0.08, z + 0.018], 0.061, 10, SLOT.metal, { cap: true });
        B.cyl([x, y + 0.08, z + 0.018], [x, y + 0.08, z + 0.022], 0.05, 10, SLOT.dark, { cap: true });
        B.cyl([x, y + 0.08, z + 0.024], [x + 0.02, y + 0.108, z + 0.024], 0.004, 4, SLOT.seat);
      }
    }
    // Split sun lounge on a varnished engine hatch with two louvred vents.
    const aft = zAt(H, 0.935);
    B.box(-0.967, H.sheer - 0.01, aft - 0.366, 0.967, H.sheer + 0.09, aft + 0.36, SLOT.deck);
    for (const sx of [-1, 1]) {
      pillow(B, [sx * 0.474, H.sheer + 0.16, aft], [0.466, 0.075, 0.35], SLOT.seat,
        { n: lod ? 8 : 18, m: lod ? 2 : 5, pipe: lod ? null : SLOT.seatDark });
      if (lod === 0) {
        const x = sx * 1.03;
        B.box(x - 0.057, 0.68, aft - 0.23, x + 0.057, 0.749, aft + 0.23, SLOT.dark);
        for (let j = -4; j <= 4; j++) {
          const z = aft + j * 0.049;
          B.cyl([x - 0.059, 0.751, z], [x + 0.059, 0.751, z], 0.011, 4, SLOT.metal);
        }
      }
    }
  }
  if ((kit === 'bowrider' || kit === 'classic') && lod === 0) {
    // Padded side bolsters and stainless grab handles follow the cockpit.
    for (const side of [-1, 1]) {
      const x = side * (hullAt(H, 0.62).hb - Wm.cap - 0.066);
      pillow(B, [x, sole(0.62) + 0.46, zAt(H, 0.62)], [0.069, 0.116, 0.77], SLOT.seat, { n: 10, m: 4 });
      const y = hullAt(H, 0.66).ys, z = zAt(H, 0.66);
      const rail = side * (hullAt(H, 0.66).hb - 0.075);
      B.tube([[rail, y, z - 0.19], [rail, y + 0.065, z - 0.14],
        [rail, y + 0.065, z + 0.14], [rail, y, z + 0.19]], 0.015, 6, SLOT.metal);
    }
  }
  const zs = zAt(H, us);
  return { seat: [0.6, sole(us) + 0.42, zs], sole: sole(us), wheel: wc, tilt: 0.55, rim: 0.17 };
}

// the wake boat's tower (two raked legs each side from the gunwale to a crown 2.05 m over the sheer), its speaker cans, the sun pad
// over the engine aft and the swim platform with its mat
function wakeGear(B, H, lod) {
  const ut = 0.47, qt = hullAt(H, ut), zt = zAt(H, ut), yTop = qt.ys + 2.05, zf = zt - 0.5, za = zt + 0.6, xw = qt.hb - 0.09, xt = 0.64;
  const seg = lod === 0 ? 8 : lod === 1 ? 4 : 3;
  for (const sx of [-1, 1]) {
    if (lod === 3) { B.quad([sx * xw, qt.ys, zf], [sx * xw, qt.ys, za], [sx * xt, yTop, zt + 0.06], [sx * xt, yTop, zt - 0.06], SLOT.dark); continue; }
    if (lod === 2) { B.cyl([sx * xw, qt.ys, zf], [sx * xt, yTop, zt], 0.06, 3, SLOT.dark); B.cyl([sx * xw, qt.ys, za], [sx * xt, yTop, zt], 0.06, 3, SLOT.dark); continue; }
    B.tube([[sx * xw, qt.ys, zf], [sx * (xw - 0.12), qt.ys + 1.2, zf + 0.25], [sx * xt, yTop, zt]], 0.045, seg, SLOT.dark);
    B.tube([[sx * xw, qt.ys, za], [sx * (xw - 0.12), qt.ys + 1.2, za - 0.2], [sx * xt, yTop, zt]], 0.045, seg, SLOT.dark);
    if (lod === 0) B.cyl([sx * (xt - 0.05), yTop - 0.05, zt + 0.05], [sx * (xt - 0.05), yTop - 0.28, zt + 0.32], 0.11, 10, SLOT.dark, { cap: true });
  }
  if (lod < 3) B.cyl([-xt, yTop, zt], [xt, yTop, zt], 0.05, seg, SLOT.dark);
  if (lod === 0) B.box(-0.5, yTop + 0.03, zt - 0.32, 0.5, yTop + 0.07, zt + 0.12, SLOT.dark);
  if (lod >= 2) { if (lod === 2) B.box(-0.95, 0.27, H.L / 2, 0.95, 0.355, H.L / 2 + 0.61, SLOT.mat, { bottom: false }); return yTop; }
  const qs = hullAt(H, 0.92); pillow(B, [0, qs.ys + 0.12, zAt(H, 0.92)], [qs.hb - 0.25, 0.1, 0.24], SLOT.seat, { e: 5, n: lod === 0 ? 16 : 8, m: lod === 0 ? 6 : 3, pipe: lod === 0 ? SLOT.seatDark : null });
  // Inboard swim step. Taper the aft corners around the folded ladder.
  const stern = H.L / 2;
  for (const x of [-0.77, -0.35, 0.35, 0.77]) {
    B.cyl([x, 0.082, stern - 0.025], [x, 0.285, stern + 0.49], 0.021, 5, SLOT.metal);
    B.box(x - 0.026, 0.25, stern - 0.025, x + 0.026, 0.31, stern + 0.575, SLOT.dark);
  }
  for (const [i, w] of [1.025, 1.02, 1.005, 0.978, 0.922, 0.823].entries()) {
    const z = stern + i * 0.102;
    B.box(-w, 0.3, z, w, 0.351, z + 0.094, SLOT.mat);
  }
  return yTop;
}

// the cruiser's kit on the stretched hull: the coachroof forward (0.58 m over the deck: its side windows, the berth hatch, the
// companionway door aft), the wrap screen on its after edge, the helm under it, the U-lounge, the radar arch and its radome, the bow
// pulpit on six stanchions a side, the swim platform; returns the arch's top (the bimini's after end)
function cruiserKit(B, H, lod) {
  const W = WELLS.cruiser[0], u0 = 0.12, u1 = W.u0, up = 0.58, n = [12, 5, 2, 1][lod], rows = [];
  // the coachroof's section: its sides leaning in a little (tumblehome), a rounded shoulder, a crowned top; smooth-shaded (a moulding,
  // not a box) above L1; P: the profile's points by (half-width share, height share), its normals by the profile's slope
  const P = lod <= 1 ? [[1, 0], [0.95, 0.55], [0.9, 0.84], [0.8, 0.97], [0.6, 1.02], [0, 1.06]] : lod === 2 ? [[1, 0], [0.9, 1], [0, 1]] : [[1, 0], [0, 1]];
  const side = lod <= 1 ? 3 : 1;   // the profile's first segments are the sides (gelcoat); the rest the top (non-skid panels)
  for (let i = 0; i <= n; i++) {
    const u = u0 + (u1 - u0) * i / n, q = hullAt(H, u), z = zAt(H, u), f = Math.min(1, (u - u0) / 0.14), w = (q.hb - 0.34) * (0.55 + 0.45 * f), h = up * (0.3 + 0.7 * Math.sqrt(f));
    const half = P.map(([a, b]) => [-w * a, q.ys + h * b, z]);
    rows.push([...half, ...half.slice(0, -1).reverse().map((p) => [-p[0], p[1], p[2]])]);
  }
  const M = rows[0].length, nrmAt = (r, j) => { const a = r[Math.max(0, j - 1)], b = r[Math.min(M - 1, j + 1)]; return B.norm([b[1] - a[1], -(b[0] - a[0]), 0]); };
  for (let i = 0; i < n; i++) for (let j = 0; j < M - 1; j++) {
    const a = rows[i], b = rows[i + 1], sl = j < side || j >= M - 1 - side ? SLOT.hull : SLOT.deck;
    if (lod <= 1) B.squad(a[j], b[j], b[j + 1], a[j + 1], nrmAt(a, j), nrmAt(b, j), nrmAt(b, j + 1), nrmAt(a, j + 1), sl); else B.quad(a[j], b[j], b[j + 1], a[j + 1], sl);
  }
  { const r0 = rows[0], c = [0, r0[(M - 1) / 2][1] * 0.5 + r0[0][1] * 0.5, r0[0][2]]; for (let j = 0; j < M - 1; j++) B.tri(c, r0[j], r0[j + 1], SLOT.hull); }
  const ql = hullAt(H, u1), zs = zAt(H, u1), wl = -rows[n][0][0], top = rows[n][(M - 1) / 2][1];
  const aft = rows[n]; for (let j = 0; j < M - 1; j++) B.quad(aft[j], aft[j + 1], [aft[j + 1][0], ql.ys - W.depth, zs], [aft[j][0], ql.ys - W.depth, zs], SLOT.liner);
  if (lod < 3) for (let i = Math.round(n * 0.4); i < n - (lod === 0 ? 1 : 0); i++) for (const s of [-1, 1]) {   // the side windows: a long swept band
    const a = rows[i], b = rows[i + 1], k = s < 0 ? 0 : M - 1, kk = s < 0 ? 1 : M - 2, L = (p, q, t) => [p[0] + (q[0] - p[0]) * t + s * 0.008, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    const t0 = lod <= 1 ? 0.3 : 0.25, t1 = lod <= 1 ? 0.92 : 0.5;
    B.quad(L(a[k], a[kk], t0), L(b[k], b[kk], t0), L(b[k], b[kk], t1), L(a[k], a[kk], t1), SLOT.glass);
  }
  // the wrap screen on the coachroof's after edge: 0.46 m high, raked 32°, curved round in one sweep (its panes the arc's facets), its
  // black frame along the top and the foot, the corner posts and two mullions at L0
  const na = [16, 8, 4, 1][lod], arc = Array.from({ length: na + 1 }, (_, k) => { const th = -Math.PI / 2 + Math.PI * k / na; return [Math.sin(th) * wl * 0.92, top, zs - 0.5 - 0.2 * Math.cos(th) ** 0.7]; });
  const tp = arc.map((p) => [p[0] * 0.95, p[1] + 0.46 * Math.cos(32 * DEG), p[2] + 0.46 * Math.sin(32 * DEG) * 0.9]);
  for (let k = 0; k < na; k++) B.quad(arc[k], arc[k + 1], tp[k + 1], tp[k], SLOT.glass);
  if (lod < 2) {
    B.tube(tp, 0.022, lod === 0 ? 6 : 3, SLOT.dark);
    if (lod === 0) { B.tube(arc.map((p) => [p[0], p[1] + 0.012, p[2]]), 0.018, 4, SLOT.dark); for (const k of [0, na / 2 - 2, na / 2 + 2, na]) B.cyl(arc[k], tp[k], k === 0 || k === na ? 0.022 : 0.012, 5, SLOT.dark); }
  }
  // the radar arch (moulded, the deck's colour) and its radome
  const ua = CRUISER_ARCH.u, qa = hullAt(H, ua), za = CRUISER_ARCH.z, ya = CRUISER_ARCH.y;
  if (lod === 3) return { top, ya, ua, zs };
  if (lod === 2) { B.box(-(qa.hb - 0.4), ya - 0.08, za - 0.16, qa.hb - 0.4, ya + 0.08, za + 0.16, SLOT.liner, { bottom: false }); for (const sx of [-1, 1]) B.box(sx * (qa.hb - 0.45) - 0.08, qa.ys, za - 0.1, sx * (qa.hb - 0.45) + 0.08, ya, za + 0.1, SLOT.liner, { top: false, bottom: false }); }
  else {
    for (const sx of [-1, 1]) B.tube([[sx * (qa.hb - 0.12), qa.ys, za + 0.4], [sx * (qa.hb - 0.2), qa.ys + 0.9, za + 0.1], [sx * (qa.hb - 0.46), ya, za]], 0.08, lod === 0 ? 8 : 4, SLOT.liner);
    B.box(-(qa.hb - 0.46), ya - 0.08, za - 0.18, qa.hb - 0.46, ya + 0.08, za + 0.18, SLOT.liner);
    B.cyl([0, ya + 0.08, za], [0, ya + 0.3, za], 0.3, lod === 0 ? 16 : 8, SLOT.liner, { cap: true, r1: 0.28 });
  }
  if (lod === 2) { B.box(-1.2, 0.22, H.L / 2, 1.2, 0.3, H.L / 2 + 0.6, SLOT.deck, { bottom: false }); return { top, ya, ua, zs }; }
  B.box(-1.2, 0.22, H.L / 2, 1.2, 0.3, H.L / 2 + 0.6, SLOT.deck); B.box(-1.15, 0.301, H.L / 2 + 0.04, 1.15, 0.305, H.L / 2 + 0.56, SLOT.mat);
  // the helm under the screen, its seat; the U-lounge aft with the transom door to port
  const sole = ql.ys - W.depth, uh = u1 + 0.03;
  consoleAt(B, H, 0.65, uh, sole, { helm: true, lod, w: 0.32 });
  bucket(B, 0.65, zAt(H, uh + 0.1), sole, lod);
  lounges(B, H, W, 0.72, 0.86, lod);
  bench(B, H, W, 0.88, lod, { back: true });
  if (lod === 1) return { top, ya, ua, zs };
  // the berth hatch on the coachroof (framed, tinted) and two portlights a side in the hull
  const uq = 0.24, qq = hullAt(H, uq), zq = zAt(H, uq), yq = qq.ys + 1.06 * up * (0.3 + 0.7 * Math.sqrt(Math.min(1, (uq - u0) / 0.14))) + 0.005;
  B.box(-0.27, yq, zq - 0.27, 0.27, yq + 0.04, zq + 0.27, SLOT.dark); B.box(-0.23, yq + 0.041, zq - 0.23, 0.23, yq + 0.045, zq + 0.23, SLOT.glass);
  for (const sx of [-1, 1]) for (const u of [0.19, 0.29]) {
    const s = hullAt(H, u), y = s.ys - 0.42, z = zAt(H, u), x = sx * (s.hb + 0.004);
    const pts = Array.from({ length: 10 }, (_, k) => { const a = k / 10 * Math.PI * 2; return [x, y + Math.sin(a) * 0.055, z + Math.cos(a) * 0.14]; });
    for (let k = 0; k < 10; k++) B.tri([x, y, z], pts[k], pts[(k + 1) % 10], SLOT.glass);
  }
  // the bow pulpit: six foot-plated stanchions a side, a top and a mid rail, joined at the stem
  const us = [0.03, 0.08, 0.14, 0.21, 0.29, 0.37];
  for (const sx of [-1, 1]) {
    const foot = us.map((u) => { const q = hullAt(H, u); return [sx * Math.max(0.05, q.hb - 0.07), q.ys, zAt(H, u)]; });
    const topR = [[0, foot[0][1] + 0.6, -H.L / 2 + 0.05], ...foot.map((p) => [p[0], p[1] + 0.6, p[2]])], mid = topR.map((p, k) => [p[0], (k === 0 ? foot[0][1] : foot[k - 1][1]) + 0.3, p[2]]);
    B.tube(topR, 0.013, 6, SLOT.metal); B.tube(mid, 0.01, 5, SLOT.metal);
    for (const p of foot) { B.cyl(p, [p[0], p[1] + 0.6, p[2]], 0.012, 5, SLOT.metal); B.box(p[0] - 0.035, p[1], p[2] - 0.035, p[0] + 0.035, p[1] + 0.01, p[2] + 0.035, SLOT.metal); }
  }
  return { top, ya, ua, zs };
}

// the low levels' open boat: a seat block over the deck where the cockpit is (L2) and the screen
function blockCockpit(B, H, kit, lod) {
  const W = WELLS[HULL_OF[kit]].at(-1), q0 = hullAt(H, W.u0), q1 = hullAt(H, W.u1);
  if (lod === 2) B.box(-(q1.hb - 0.25), q1.ys, zAt(H, W.u0 + 0.2), q1.hb - 0.25, q1.ys + 0.32, zAt(H, W.u1), SLOT.seat, { bottom: false });
  if (kit !== 'cruiser') windscreen(B, H, 0.3, { lod });
  return q0;
}

// the runabout of a kit at a level. use 'moored': the hidden-per-instance parts (fenders, dock lines, the pennant, the bimini up and
// folded; render/runaboutShade.js), no figure; 'run': the skipper at the helm, no mooring gear, the bimini down
export function buildRunabout(kit, { lod = 0, use = 'moored' } = {}) {
  const B = builder(), H = HULLS[HULL_OF[kit]], moored = use === 'moored', open = kit !== 'covered';
  const nRows = [28, 12, 5, 2][lod], detail = lod === 0 ? 2 : lod === 1 ? 1 : 0;
  const classic = kit === 'classic';
  const wells = open && lod < 2 ? WELLS[HULL_OF[kit]] : [];
  hull(B, H, { n: nRows, detail, wells, deck: !(kit === 'covered' && lod === 3) });
  let helm = null, ckit = null, tower = null;
  if (kit === 'cruiser') ckit = cruiserKit(B, H, lod);
  else if (kit === 'covered') cover(B, H, lod);
  else if (lod < 2) helm = cockpit(B, kit, H, lod);
  else blockCockpit(B, H, kit, lod);
  if (kit === 'wake') tower = wakeGear(B, H, lod);
  if (kit === 'cruiser' || classic) sterndrive(B, H, lod);
  else if (kit !== 'wake') outboard(B, H, lod);
  if (lod < 2) hardware(B, H, lod, { rails: open && !classic && kit !== 'cruiser',
    ladderX: kit === 'wake' || kit === 'cruiser' ? -0.75 : -0.72, ladderY: kit === 'wake' ? 0.32 : kit === 'cruiser' ? 0.27 : 0.24, poleU: kit === 'cruiser' ? 0.9 : 0.95 });
  if (lod < 2 && !classic && kit !== 'wake' && kit !== 'cruiser') for (const sx of [-1, 1]) {   // the outboard boat's stern steps either side of the motor
    const x0 = sx * 0.42, x1 = sx * 1.0, z0 = H.L / 2 - 0.02, z1 = H.L / 2 + 0.36, y0 = 0.1, y1 = 0.24, lo = Math.min(x0, x1), hi = Math.max(x0, x1);
    B.box(lo, y0, z0, hi, y1, z1, SLOT.hull, { top: false }); B.quad([lo, y1, z0], [lo, y1, z1], [hi, y1, z1], [hi, y1, z0], SLOT.deck);
  }
  if (classic && lod < 2) {
    const z = H.L / 2;
    // Exhaust bezels, towing eyes, a transom rail and teak step edging.
    for (const sx of [-1, 1]) {
      const x = sx * 0.75;
      B.cyl([x, 0.372, z - 0.04], [x, 0.372, z + 0.036], 0.078, 12, SLOT.metal, { cap: true });
      B.cyl([x, 0.372, z + 0.036], [x, 0.372, z + 0.04], 0.055, 12, SLOT.dark, { cap: true });
      if (!lod) B.tube([[x, 0.515, z], [x, 0.515, z + 0.07], [x + sx * 0.1, 0.515, z + 0.07],
        [x + sx * 0.1, 0.515, z]], 0.014, 6, SLOT.metal);
    }
    B.tube([[-0.42, 0.56, z], [-0.39, 0.56, z + 0.08], [0.39, 0.56, z + 0.08],
      [0.42, 0.56, z]], 0.019, 6, SLOT.metal);
    B.cyl([-1.02, 0.217, z + 0.42], [1.02, 0.217, z + 0.42], 0.018, 6, SLOT.metal);
    // Slatted swim step over the drive, tied back under both ladder rails.
    for (let j = 0; j < 4; j++) {
      const a = z + j * 0.106;
      B.box(-1.02, 0.21, a, 1.02, 0.24, a + 0.098, SLOT.deck);
    }
    for (const x of [-0.86, -0.58, 0.58, 0.86]) {
      B.cyl([x, 0.055, z], [x, 0.22, z + 0.39], 0.021, 4, SLOT.metal);
      if (x < 0 && !lod) B.cyl([x, 0.23, z + 0.055], [x, 0.275, z + 0.055], 0.021, 5, SLOT.metal);
    }
  }
  if (moored && lod < 3) {
    if (open) {   // the bimini up, and folded in its boot (one of them, or neither, per instance)
      if (kit === 'cruiser') { bimini(B, H, uAt(H, ckit.zs - 0.25), ckit.ua, ckit.ya + 0.05, { legs: false, lod, half: hullAt(H, ckit.ua).hb - 0.5 }); boot(B, H, ckit.ua, ckit.ya + 0.06, lod); }
      else if (kit === 'wake') { bimini(B, H, 0.4, 0.58, tower + 0.12, { legs: false, lod, half: 0.95 }); boot(B, H, 0.5, tower + 0.08, lod); }
      else { const yb = hullAt(H, 0.55).ys + 1.15; bimini(B, H, 0.37, 0.72, yb, { lod }); boot(B, H, 0.845, hullAt(H, 0.845).ys + 0.2, lod); }
    }
    if (lod < 2) {
      for (const sx of [-1, 1]) for (const u of [0.36, 0.63]) fender(B, H, u, sx, lod);
      dockLines(B, H, lod); pennant(B, H, lod);
    }
  }
  if (!moored && helm) figure(B, { x: helm.seat[0], y: helm.seat[1], z: helm.seat[2], lean: 0.1, hands: [helm.wheel[0], helm.wheel[1] + 0.02, helm.wheel[2] + 0.04, 0.15], lod, floorY: helm.sole });
  if (!moored && lod === 2) { const q = hullAt(H, 0.55); figure(B, { x: 0.6, y: q.ys + 0.02, z: zAt(H, 0.55), lod }); }
  return new Float32Array(B.v);
}

// the helm's places of the kits that go out (the skipper's seat, the sole, the wheel; render/smallCraft.js poses the kayakers'
// figure there): the same numbers the L0 cockpit is built from
export const HELM = Object.freeze(Object.fromEntries(RUN_KITS.map((k) => { const h = cockpit(builder(), k, HULLS[HULL_OF[k]], 0); return [k, Object.freeze({ seat: Object.freeze(h.seat), sole: h.sole, wheel: Object.freeze(h.wheel), tilt: h.tilt, rim: h.rim })]; })));

// the run key of a kit's level in a packed set
export const runKey = (kit, lod) => `${kit}-L${lod}`;
