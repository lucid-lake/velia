// The boats lying in the marinas' slips and on the buoy fields (render/mooredCraft.js draws them; v2/sim/mooredFleet.js places them),
// all by code: the July fleet of a Tahoe marina and its buoy field, as the public photos and the slip limits show it (16 to 25 ft):
// mostly bowriders and runabouts in white gelcoat with one coloured stripe, some under their snap-on mooring cover, wake boats with a
// tower, pontoon boats with a fence and the bimini folded, a few express cruisers, and small sloops on the buoys (the mast is what
// the eye finds first). Pure: plain arrays, no GPU (the tests and render/mooredCraft.js build them once). Two LODs each in one
// vertex set: near (the lofted hull of render/smallCraftMesh.js with its rubrail, deck, cockpit well and fittings) and far (a few
// dozen triangles: the hull, a deck block, the screen, the mast). No names, no lettering: the hull's, the stripe's and the cover's
// colours are the instance's.
// Frame (every boat's, as render/smallCraftMesh.js): x starboard, y up from her waterline, z aft (the bow at −z), metres; a boat
// is drawn at her kind's own length and scaled per instance. A vertex: position (3), normal (3), the material slot (1).
import { builder, VF } from './tourBoatMesh.js';
import { SLOT as CRAFT_SLOT, HULLS as CRAFT_HULLS, hull, hullAt, pillow, sring, buildCraft } from './smallCraftMesh.js';

export { VF };
// the slots: the runabout's (render/smallCraftMesh.js SLOT), then the canvas (the instance's cover colour), the spars (anodised
// aluminium), the furled sail's cloth, the standing rigging, the mooring ball, the pontoon's tubes
export const SLOT = Object.freeze({ ...CRAFT_SLOT, canvas: 17, spar: 18, sail: 19, stay: 20, ball: 21, tube: 22 });
export const MOORED_KINDS = Object.freeze(['bowrider', 'covered', 'wake', 'pontoon', 'cruiser', 'sloop', 'ball']);
export const LOD_M = 260;   // m: the near mesh within this (hysteresis in render/mooredCraft.js)

// the hulls (render/smallCraftMesh.js hullAt's shape; L, B in m): a 21 ft bowrider is the runabout's own; a 23 ft wake boat (a
// fuller, higher bow, a deeper well, an inboard's swim platform); a 29 ft express cruiser (a deep hull, the cabin forward, the
// cockpit aft); a 25 ft sloop (a round bilge, a low freeboard, a cabin trunk). stripe: the band's heights (m over the waterline)
export const HULLS = Object.freeze({
  bowrider: CRAFT_HULLS.power,
  wake: Object.freeze({ L: 7.0, B: 2.6, sheer: 0.96, sheerBow: 0.22, sheerRun: 0.55, keel: -0.4, forefoot: 0.42, footRun: 0.3, deadrise: 21, deadriseBow: 46, chine: 0.9, entry: 0.5, chineEntry: 0.62, rake: 0.45, round: 0.12, crown: 0.06, stripe: Object.freeze([0.3, 0.62]), well: Object.freeze({ u0: 0.2, u1: 0.86, depth: 0.56, cap: 0.14 }) }),
  cruiser: Object.freeze({ L: 8.9, B: 2.95, sheer: 1.2, sheerBow: 0.3, sheerRun: 0.6, keel: -0.55, forefoot: 0.62, footRun: 0.32, deadrise: 18, deadriseBow: 50, chine: 0.88, entry: 0.42, chineEntry: 0.58, rake: 0.7, round: 0.13, crown: 0.08, stripe: Object.freeze([0.78, 0.9]), well: Object.freeze({ u0: 0.6, u1: 0.9, depth: 0.66, cap: 0.18 }) }),
  sloop: Object.freeze({ L: 7.6, B: 2.5, sheer: 0.74, sheerBow: 0.24, sheerRun: 0.7, keel: -0.45, forefoot: 0.4, footRun: 0.25, deadrise: 14, deadriseBow: 40, chine: 0.78, entry: 0.48, chineEntry: 0.62, rake: 0.6, round: 0.28, crown: 0.07, stripe: Object.freeze([0.56, 0.64]), well: Object.freeze({ u0: 0.7, u1: 0.95, depth: 0.42, cap: 0.16 }) }),
});
// the pontoon: two 25 in aluminium tubes, a deck at 0.5 m, a fence to 0.78 m over it (its panels the hull's colour, a stripe band)
export const PONTOON = Object.freeze({ L: 7.2, B: 2.55, tubeR: 0.32, tubeX: 0.86, tubeY: 0.08, deckY: 0.5, fenceH: 0.78, stripe: Object.freeze([0.78, 0.98]) });
// the sloop's rig: the mast (step at u, top over the water), the boom's height over the deck and its length, the spreaders
export const RIG = Object.freeze({ mastU: 0.36, top: 10.4, mastR: 0.07, boomY: 1.05, boomL: 3.1, spreader: 0.62, stayR: 0.009 });
// each kind's length (m, the mesh's), its beam, and the stripe band the shader paints (m over the waterline)
export const DIMS = Object.freeze({
  bowrider: Object.freeze({ L: HULLS.bowrider.L, B: HULLS.bowrider.B, stripe: HULLS.bowrider.stripe }),
  covered: Object.freeze({ L: HULLS.bowrider.L, B: HULLS.bowrider.B, stripe: HULLS.bowrider.stripe }),
  wake: Object.freeze({ L: HULLS.wake.L, B: HULLS.wake.B, stripe: HULLS.wake.stripe }),
  pontoon: Object.freeze({ L: PONTOON.L, B: PONTOON.B, stripe: PONTOON.stripe }),
  cruiser: Object.freeze({ L: HULLS.cruiser.L, B: HULLS.cruiser.B, stripe: HULLS.cruiser.stripe }),
  sloop: Object.freeze({ L: HULLS.sloop.L, B: HULLS.sloop.B, stripe: HULLS.sloop.stripe }),
  ball: Object.freeze({ L: 0.6, B: 0.6, stripe: Object.freeze([0.1, 0.25]) }),
});

const zAt = (H, u) => -H.L / 2 + u * H.L;
const uAt = (H, z) => (z + H.L / 2) / H.L;

// a wrap-around windscreen at z (its front panes' foot), in two halves either side of the walk-through (render/smallCraftMesh.js's)
function windscreen(B, H, zf, { h = 0.4, walk = 0.14 } = {}) {
  for (const sx of [-1, 1]) {
    const base = [[walk, zf], [0.55, zf + 0.06], [0.9, zf + 0.24], [0.97, zf + 0.64]], hs = [h, h * 0.95, h * 0.8, h * 0.5];
    const bot = base.map(([f, z]) => { const q = hullAt(H, uAt(H, z)); return [sx * Math.min(f * q.hb, q.hb - 0.05), q.ys + 0.01, z]; });
    const top = bot.map((p, k) => [p[0] - sx * 0.05 * k / 3, p[1] + hs[k], p[2] + hs[k] * (0.85 - 0.35 * k / 3)]);
    for (let k = 0; k < 3; k++) B.quad(bot[k], bot[k + 1], top[k + 1], top[k], SLOT.glass);
    B.tube(top, 0.016, 6, SLOT.metal); B.tube(bot, 0.022, 4, SLOT.dark);
  }
}
// an outboard on the transom (zt: the transom's z, y0 its mounting height), s its size (1: a 150 hp)
function outboard(B, y0, zt, s = 1) {
  const yo = y0 + 0.05 * s, zo = zt + 0.36 * s;
  pillow(B, [0, yo + 0.5 * s, zo + 0.02 * s], [0.26 * s, 0.23 * s, 0.36 * s], SLOT.dark, { e: 2.8, n: 14, m: 7 });
  pillow(B, [0, yo + 0.25 * s, zo], [0.22 * s, 0.06 * s, 0.33 * s], SLOT.metal, { e: 3, n: 14, m: 5 });
  pillow(B, [0, yo + 0.06 * s, zo - 0.04 * s], [0.18 * s, 0.16 * s, 0.28 * s], SLOT.dark, { e: 2.6, n: 12, m: 5 });
  B.loft([0.0, -0.25, -0.45].map((y, k) => sring(0, yo - 0.08 * s + y * s, zo + 0.02 * s, (0.07 - 0.012 * k) * s, (0.17 - 0.02 * k) * s, 2.2, 10)), SLOT.dark);
  B.box(-0.12 * s, y0 - 0.25 * s, zt, 0.12 * s, y0 + 0.12 * s, zt + 0.12 * s, SLOT.metal);
}
// cleats at the bow and the stern each side
function cleats(B, H) {
  for (const sx of [-1, 1]) for (const u of [0.1, 0.93]) { const q = hullAt(H, u), c = [sx * (q.hb - 0.07), q.ys + 0.01, zAt(H, u)]; B.box(c[0] - 0.015, c[1], c[2] - 0.08, c[0] + 0.015, c[1] + 0.04, c[2] + 0.08, SLOT.metal); }
}
// the stern bench and its backrest across the well's after end (u at its middle), the cushions' piping
function bench(B, H, u, { back = true } = {}) {
  const W = H.well, z = zAt(H, u), q = hullAt(H, u), sole = q.ys - W.depth, hb = q.hb - W.cap - 0.04;
  B.box(-hb, sole, z - 0.3, hb, sole + 0.3, z + 0.3, SLOT.liner);
  pillow(B, [0, sole + 0.36, z], [hb, 0.065, 0.29], SLOT.seat, { e: 4, n: 16, m: 6, pipe: SLOT.seatDark });
  if (back) pillow(B, [0, sole + 0.66, z + 0.3], [hb - 0.04, 0.22, 0.07], SLOT.seat, { e: 4, n: 16, m: 5, tilt: -0.18, pipe: SLOT.seatDark });
}
// side lounges along the well (u0 to u1) each side: a seat cushion and a backrest against the liner
function lounges(B, H, u0, u1) {
  const W = H.well;
  for (const sx of [-1, 1]) {
    const um = (u0 + u1) / 2, q = hullAt(H, um), sole = q.ys - W.depth, x = sx * (q.hb - W.cap - 0.3), len = (u1 - u0) * H.L / 2;
    B.box(x - 0.24, sole, zAt(H, um) - len, x + 0.24, sole + 0.3, zAt(H, um) + len, SLOT.liner, { bottom: false });
    pillow(B, [x, sole + 0.36, zAt(H, um)], [0.24, 0.06, len], SLOT.seat, { e: 4, n: 14, m: 6, pipe: SLOT.seatDark });
    pillow(B, [x + sx * 0.24, sole + 0.62, zAt(H, um)], [0.06, 0.2, len - 0.04], SLOT.seat, { e: 4, n: 12, m: 5 });
  }
}
// a snap-on mooring cover over the open boat from the bow to the transom: hugging the sheer, peaked over the windscreen and a pole
// aft (the rain runs off), sagging a little between; slot canvas
function cover(B, H, { zPeak = -0.5, peak = 0.5, u0 = 0.04, n = 18, m = 9 } = {}) {
  const rows = [];
  for (let i = 0; i <= n; i++) {
    const u = u0 + (1 - u0) * i / n, q = hullAt(H, u), z = zAt(H, u), dz = (z - zPeak) / H.L;
    const rise = peak * Math.exp(-dz * dz * 9) + 0.32 * Math.exp(-((u - 0.78) ** 2) * 160) + 0.06;   // over the screen; the support pole aft
    const sag = 0.025 * Math.sin(i * 1.7) ** 2;
    rows.push(Array.from({ length: m + 1 }, (_, j) => { const a = Math.PI * j / m, cx = -Math.cos(a), w = (q.hb + 0.03) * cx, lift = Math.sin(a) ** 0.7; return [w, q.ys - 0.03 + (rise - sag) * lift + 0.02 * (1 - lift), z]; }));
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) B.quad(rows[i][j], rows[i + 1][j], rows[i + 1][j + 1], rows[i][j + 1], SLOT.canvas);
  // its hem down the topsides (the snaps under the rubrail) and the transom's end
  for (const j of [0, m]) for (let i = 0; i < n; i++) { const a = rows[i][j], b = rows[i + 1][j]; B.quad(a, b, [b[0] * 0.995, b[1] - 0.07, b[2]], [a[0] * 0.995, a[1] - 0.07, a[2]], SLOT.canvas); }
  const t = rows[n], c = [0, t[0][1], t[0][2]];
  for (let j = 0; j < m; j++) B.tri(c, t[j], t[j + 1], SLOT.canvas);
}

function bowrider(B, near, covered) {
  const H = HULLS.bowrider;
  if (!covered) { for (const x of buildCraft('power', { lod: near ? 'near' : 'far', figure: false })) B.v.push(x); return; }
  hull(B, H, near ? 24 : 6, near);
  cover(B, H, { zPeak: -0.55, peak: 0.52, n: near ? 18 : 5, m: near ? 9 : 3 });
  if (near) { outboard(B, H.sheer + 0.05, H.L / 2); cleats(B, H); }
  else B.box(-0.25, H.sheer, H.L / 2, 0.25, H.sheer + 0.8, H.L / 2 + 0.6, SLOT.dark);
}

function wakeBoat(B, near) {
  const H = HULLS.wake, W = H.well;
  hull(B, H, near ? 26 : 6, near);
  const ut = 0.44, qt = hullAt(H, ut), zt = zAt(H, ut);
  if (near) {
    windscreen(B, H, zAt(H, 0.34), { h: 0.42 });
    // the helm console (starboard): moulded, its dark dash; the observer's seat to port
    const zc = zAt(H, 0.38), ys0 = hullAt(H, 0.38).ys, s0 = ys0 - W.depth;
    pillow(B, [0.62, (s0 + ys0 + 0.2) / 2, zc], [0.3, (ys0 + 0.2 - s0) / 2, 0.3], SLOT.hull, { e: 7, n: 14, m: 6 });
    B.quad([0.36, ys0 + 0.22, zc - 0.16], [0.88, ys0 + 0.22, zc - 0.16], [0.88, ys0 + 0.1, zc + 0.12], [0.36, ys0 + 0.1, zc + 0.12], SLOT.dark);
    lounges(B, H, 0.5, 0.78); bench(B, H, 0.82);
    const qb = hullAt(H, 0.17); pillow(B, [0, qb.ys - 0.18, zAt(H, 0.17)], [qb.hb * 0.55, 0.07, 0.42], SLOT.seat, { e: 4, n: 14, m: 6, pipe: SLOT.seatDark });   // the bow's lounge
    // the tower: two raked legs each side from the gunwale amidships to a crown 2.05 m over the sheer, a rack and two speaker cans
    const yTop = qt.ys + 2.05, zf = zt - 0.45, za = zt + 0.55, xw = qt.hb - 0.08, xt = 0.62;
    for (const sx of [-1, 1]) {
      B.tube([[sx * xw, qt.ys, zf], [sx * (xw - 0.12), qt.ys + 1.2, zf + 0.25], [sx * xt, yTop, zt]], 0.045, 8, SLOT.dark);
      B.tube([[sx * xw, qt.ys, za], [sx * (xw - 0.12), qt.ys + 1.2, za - 0.2], [sx * xt, yTop, zt]], 0.045, 8, SLOT.dark);
      B.cyl([sx * (xt - 0.05), yTop - 0.05, zt + 0.05], [sx * (xt - 0.05), yTop - 0.28, zt + 0.32], 0.11, 10, SLOT.dark, { cap: true });
    }
    B.cyl([-xt, yTop, zt], [xt, yTop, zt], 0.05, 8, SLOT.dark);
    B.box(-0.5, yTop + 0.03, zt - 0.32, 0.5, yTop + 0.07, zt + 0.12, SLOT.dark);
    // the swim platform aft (teak-look mat on it) and the inboard's rudder under it
    B.box(-1.05, 0.2, H.L / 2, 1.05, 0.28, H.L / 2 + 0.75, SLOT.deck);
    B.box(-1.0, 0.281, H.L / 2 + 0.05, 1.0, 0.285, H.L / 2 + 0.7, SLOT.mat);
    cleats(B, H);
  } else {
    B.box(-0.95, qt.ys, zAt(H, 0.34), 0.95, qt.ys + 0.36, zAt(H, 0.34) + 0.12, SLOT.glass);
    for (const sx of [-1, 1]) { B.cyl([sx * (qt.hb - 0.1), qt.ys, zt - 0.4], [sx * 0.62, qt.ys + 2.05, zt], 0.07, 3, SLOT.dark); B.cyl([sx * (qt.hb - 0.1), qt.ys, zt + 0.5], [sx * 0.62, qt.ys + 2.05, zt], 0.07, 3, SLOT.dark); }
    B.box(-0.65, qt.ys + 2.0, zt - 0.1, 0.65, qt.ys + 2.1, zt + 0.1, SLOT.dark);
    B.box(-1.0, 0.2, H.L / 2, 1.0, 0.28, H.L / 2 + 0.7, SLOT.deck);
  }
}

function pontoon(B, near) {
  const P = PONTOON, z0 = -P.L / 2, z1 = P.L / 2, seg = near ? 14 : 5;
  // the tubes: a long cylinder each, a raked nose cone rising to the deck at the bow, a cap at the stern
  for (const sx of [-1, 1]) {
    const x = sx * P.tubeX, zn = z0 + 1.0;
    B.cyl([x, P.tubeY, z1 - 0.05], [x, P.tubeY, zn], P.tubeR, seg, SLOT.tube);
    B.cyl([x, P.tubeY, zn], [x, P.tubeY + 0.22, z0 + 0.15], P.tubeR, seg, SLOT.tube, { r1: 0.06 });
    B.cyl([x, P.tubeY, z1], [x, P.tubeY, z1 - 0.05], P.tubeR, seg, SLOT.tube, { cap: true });
  }
  // the deck and its skirt (the panels under the deck's edge, the hull's colour), the fence round it with a gate at the bow
  const hw = P.B / 2, dy = P.deckY, fy = dy + P.fenceH;
  B.box(-hw, dy - 0.06, z0 + 0.2, hw, dy, z1, SLOT.deck, { bottom: false });
  B.box(-hw + 0.02, dy - 0.2, z0 + 0.25, hw - 0.02, dy - 0.06, z1 - 0.02, SLOT.dark, { top: false, bottom: false });
  const zf = z0 + 0.55, za = z1 - 0.9;   // the fence runs from just aft of the bow's gate to the stern's sun deck
  const panel = (a, b) => { const d = [b[0] - a[0], 0, b[2] - a[2]], l = Math.hypot(d[0], d[2]) || 1, n = [d[2] / l * 0.012, 0, -d[0] / l * 0.012]; B.quad(a, b, [b[0], fy, b[2]], [a[0], fy, a[2]], SLOT.hull); B.quad([b[0] + n[0], dy, b[2] + n[2]], [a[0] + n[0], dy, a[2] + n[2]], [a[0] + n[0], fy, a[2] + n[2]], [b[0] + n[0], fy, b[2] + n[2]], SLOT.liner); };
  for (const sx of [-1, 1]) {
    const x = sx * (hw - 0.04);
    panel([x, dy, sx > 0 ? za : zf], [x, dy, sx > 0 ? zf : za]);
    panel([sx * 0.35, dy, zf - 0.02], [x, dy, zf]);   // the bow's corner panels either side of the gate
    if (near) B.tube([[sx * 0.35, fy + 0.02, zf - 0.02], [x, fy + 0.02, zf], [x, fy + 0.02, za], [sx * 0.55, fy + 0.02, za]], 0.022, 6, SLOT.metal);
  }
  panel([-0.55, dy, za], [-hw + 0.04, dy, za]); panel([hw - 0.04, dy, za], [0.55, dy, za]);
  if (near) {
    // the lounges: a U of couches round the bow and down both sides, a back-to-back pair aft; the helm console starboard
    for (const sx of [-1, 1]) {
      pillow(B, [sx * (hw - 0.34), dy + 0.22, -0.4], [0.26, 0.18, 1.7], SLOT.seat, { e: 5, n: 14, m: 6, pipe: SLOT.seatDark });
      pillow(B, [sx * (hw - 0.12), dy + 0.55, -0.4], [0.07, 0.24, 1.66], SLOT.seat, { e: 4, n: 12, m: 5 });
    }
    pillow(B, [0, dy + 0.22, zf + 0.3], [hw - 0.6, 0.18, 0.26], SLOT.seat, { e: 5, n: 14, m: 6, pipe: SLOT.seatDark });
    B.box(0.45, dy, 1.25, 1.05, dy + 0.95, 1.8, SLOT.liner); B.quad([0.47, dy + 0.96, 1.3], [1.03, dy + 0.96, 1.3], [1.03, dy + 0.85, 1.6], [0.47, dy + 0.85, 1.6], SLOT.dark);
    pillow(B, [0.75, dy + 0.5, 2.2], [0.24, 0.07, 0.24], SLOT.seat, { e: 4, n: 12, m: 5, pipe: SLOT.seatDark });
    // the bimini folded aft: its frame's bows laid down in a boot (canvas) across the stern, the struts to the fence
    B.cyl([-hw + 0.1, fy + 0.15, za + 0.25], [hw - 0.1, fy + 0.15, za + 0.25], 0.12, 10, SLOT.canvas, { cap: true });
    for (const sx of [-1, 1]) B.cyl([sx * (hw - 0.15), fy + 0.15, za + 0.25], [sx * (hw - 0.06), dy, za + 0.5], 0.02, 6, SLOT.metal);
    outboard(B, dy - 0.1, z1, 1.0);
  } else {
    B.box(-hw + 0.1, dy, -2.2, hw - 0.1, dy + 0.55, 1.4, SLOT.seat, { bottom: false });
    B.box(-hw + 0.1, fy + 0.05, za + 0.15, hw - 0.1, fy + 0.27, za + 0.37, SLOT.canvas);
    B.box(-0.25, dy - 0.1, z1, 0.25, dy + 0.7, z1 + 0.55, SLOT.dark);
  }
}

function cruiser(B, near) {
  const H = HULLS.cruiser;
  hull(B, H, near ? 30 : 6, near);
  // the cabin's trunk forward: from u 0.17 to the well's front, its sides rising inside the sheer and drawn in to the top, a sloped
  // front; a band of dark windows along each side; the windscreen on its after end; a radar arch over the cockpit
  const u0 = 0.17, u1 = HULLS.cruiser.well.u0, n = near ? 10 : 3, up = 0.5, rows = [];
  for (let i = 0; i <= n; i++) {
    const u = u0 + (u1 - u0) * i / n, q = hullAt(H, u), z = zAt(H, u), f = Math.min(1, (u - u0) / 0.12), w = (q.hb - 0.32) * (0.6 + 0.4 * f), h = up * (0.35 + 0.65 * f);
    rows.push([[-w, q.ys, z], [-w * 0.92, q.ys + h, z], [w * 0.92, q.ys + h, z], [w, q.ys, z]]);
  }
  for (let i = 0; i < n; i++) {
    const a = rows[i], b = rows[i + 1];
    B.quad(a[0], b[0], b[1], a[1], SLOT.hull); B.quad(a[2], b[2], b[3], a[3], SLOT.hull); B.quad(a[1], b[1], b[2], a[2], SLOT.deck);
  }
  B.quad(rows[0][0], rows[0][1], rows[0][2], rows[0][3], SLOT.hull);
  // the windows: a dark band on each side a little proud of the trunk, long and swept
  const wi0 = Math.round(n * 0.3), wi1 = n;
  for (let i = wi0; i < wi1; i++) for (const s of [-1, 1]) {
    const a = rows[i], b = rows[i + 1], k = s < 0 ? 0 : 3, kk = s < 0 ? 1 : 2, lerp = (p, q, t) => [p[0] + (q[0] - p[0]) * t + s * 0.012, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    B.quad(lerp(a[k], a[kk], 0.38), lerp(b[k], b[kk], 0.38), lerp(b[k], b[kk], 0.78), lerp(a[k], a[kk], 0.78), SLOT.glass);
  }
  const ql = hullAt(H, u1), zs = zAt(H, u1), wl = (ql.hb - 0.32), top = ql.ys + up;
  if (near) {
    // the windscreen: raked, in three panes, from the trunk's top at its after end; a bright frame
    const bot = [[-wl * 0.92, top, zs - 0.55], [-0.3, top, zs - 0.75], [0.3, top, zs - 0.75], [wl * 0.92, top, zs - 0.55]], tp = bot.map((p) => [p[0] * 0.98, p[1] + 0.42, p[2] + 0.38]);
    for (let k = 0; k < 3; k++) B.quad(bot[k], bot[k + 1], tp[k + 1], tp[k], SLOT.glass);
    B.tube(tp, 0.018, 6, SLOT.metal);
    B.quad(rows[n][1], rows[n][2], [wl * 0.92, ql.ys - 0.1, zs], [-wl * 0.92, ql.ys - 0.1, zs], SLOT.liner);   // the trunk's after face into the well
    // the helm and its seat, the cockpit's lounge; the radar arch (moulded, the hull's colour); the swim platform and the stern drive
    const W = H.well, sole = ql.ys - W.depth;
    B.box(0.35, sole, zs + 0.1, 1.0, ql.ys + 0.25, zs + 0.6, SLOT.liner); B.quad([0.37, ql.ys + 0.26, zs + 0.15], [0.98, ql.ys + 0.26, zs + 0.15], [0.98, ql.ys + 0.12, zs + 0.5], [0.37, ql.ys + 0.12, zs + 0.5], SLOT.dark);
    pillow(B, [0.65, sole + 0.55, zs + 1.1], [0.3, 0.07, 0.25], SLOT.seat, { e: 4, n: 12, m: 5, pipe: SLOT.seatDark });
    bench(B, H, 0.86); lounges(B, H, 0.66, 0.8);
    const ua = 0.7, qa = hullAt(H, ua), za = zAt(H, ua), ya = qa.ys + 1.35;
    for (const sx of [-1, 1]) B.tube([[sx * (qa.hb - 0.12), qa.ys, za + 0.35], [sx * (qa.hb - 0.2), qa.ys + 0.9, za + 0.1], [sx * (qa.hb - 0.45), ya, za]], 0.08, 8, SLOT.liner);
    B.box(-(qa.hb - 0.45), ya - 0.07, za - 0.18, qa.hb - 0.45, ya + 0.07, za + 0.18, SLOT.liner);
    B.box(-1.2, 0.22, H.L / 2, 1.2, 0.3, H.L / 2 + 0.8, SLOT.deck);
    B.box(-0.12, -0.04, H.L / 2 + 0.05, 0.12, 0.22, H.L / 2 + 0.45, SLOT.dark);
    // a rail round the foredeck
    for (const sx of [-1, 1]) { const pts = [0.04, 0.1, 0.18, 0.28, 0.4].map((u) => { const q = hullAt(H, u); return [sx * (q.hb - 0.07), q.ys + 0.55, zAt(H, u)]; }); B.tube(pts, 0.015, 6, SLOT.metal); for (const p of pts) B.cyl([p[0], p[1] - 0.55, p[2]], p, 0.012, 5, SLOT.metal); }
    cleats(B, H);
  } else {
    B.box(-wl * 0.9, top, zs - 0.7, wl * 0.9, top + 0.38, zs - 0.4, SLOT.glass);
    const qa = hullAt(H, 0.7); B.box(-(qa.hb - 0.3), qa.ys + 1.25, zAt(H, 0.7) - 0.15, qa.hb - 0.3, qa.ys + 1.38, zAt(H, 0.7) + 0.15, SLOT.liner);
    B.box(-1.2, 0.22, H.L / 2, 1.2, 0.3, H.L / 2 + 0.8, SLOT.deck);
  }
}

function sloop(B, near) {
  const H = HULLS.sloop, R = RIG;
  hull(B, H, near ? 26 : 6, near);
  // the cabin trunk (u 0.28 to the well), low, with its ports; the hatch and the companionway
  const u0 = 0.28, u1 = H.well.u0, n = near ? 8 : 2, up = 0.42, rows = [];
  for (let i = 0; i <= n; i++) {
    const u = u0 + (u1 - u0) * i / n, q = hullAt(H, u), z = zAt(H, u), f = Math.min(1, (u - u0) / 0.1), w = (q.hb - 0.3) * (0.7 + 0.3 * f), h = up * (0.5 + 0.5 * f);
    rows.push([[-w, q.ys + 0.02, z], [-w * 0.9, q.ys + h, z], [w * 0.9, q.ys + h, z], [w, q.ys + 0.02, z]]);
  }
  for (let i = 0; i < n; i++) { const a = rows[i], b = rows[i + 1]; B.quad(a[0], b[0], b[1], a[1], SLOT.hull); B.quad(a[2], b[2], b[3], a[3], SLOT.hull); B.quad(a[1], b[1], b[2], a[2], SLOT.deck); }
  B.quad(rows[0][0], rows[0][1], rows[0][2], rows[0][3], SLOT.hull);
  const ql = hullAt(H, u1), zs = zAt(H, u1);
  B.quad(rows[n][1], rows[n][2], [rows[n][3][0], ql.ys - H.well.depth, zs], [rows[n][0][0], ql.ys - H.well.depth, zs], SLOT.liner);
  if (near) for (let i = 2; i < n - 1; i += 2) for (const s of [-1, 1]) {   // the ports: dark ovals (a box each) on the trunk's sides
    const a = rows[i], b = rows[i + 1], k = s < 0 ? 0 : 3, kk = s < 0 ? 1 : 2, m = (p, q) => [(p[0] + q[0]) / 2 + s * 0.012, (p[1] + q[1]) / 2 + 0.03, (p[2] + q[2]) / 2];
    const c = m(a[k], a[kk]), d = m(b[k], b[kk]); B.quad([c[0], c[1] - 0.07, c[2]], [d[0], d[1] - 0.07, d[2]], [d[0], d[1] + 0.07, d[2]], [c[0], c[1] + 0.07, c[2]], SLOT.glass);
  }
  // the rig: the mast stepped on the trunk, its spreaders; the boom with its sail cover (the canvas) to the stern; the forestay with
  // the furled jib round it (its UV strip the canvas), the backstay; the shrouds to the chainplates
  const zm = zAt(H, R.mastU), qm = hullAt(H, R.mastU), y0 = qm.ys + up, seg = near ? 10 : 4;
  B.cyl([0, y0, zm], [0, R.top, zm], R.mastR, seg, SLOT.spar, { cap: true, r1: R.mastR * 0.7 });
  const yb = y0 + R.boomY, zb1 = zm + R.boomL;
  B.cyl([0, yb, zm + 0.08], [0, yb, zb1], 0.05, seg, SLOT.spar, { cap: true });
  B.cyl([0, yb + 0.16, zm + 0.12], [0, yb + 0.08, zb1 - 0.2], 0.17, near ? 12 : 4, SLOT.canvas, { cap: true, r1: 0.1 });
  const stem = [0, hullAt(H, 0).ys + 0.05, zAt(H, 0) - 0.05], head = [0, R.top - 0.5, zm], stern = [0, hullAt(H, 1).ys, H.L / 2 - 0.05];
  if (near) {
    B.cyl(stem, head, R.stayR, 4, SLOT.stay); B.cyl(stern, [0, R.top - 0.05, zm + 0.02], R.stayR, 4, SLOT.stay);
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    B.cyl(lerp(stem, head, 0.03), lerp(stem, head, 0.93), 0.065, 8, SLOT.canvas, { cap: true, r1: 0.02 });
    const ys = y0 + (R.top - y0) * R.spreader;
    B.cyl([-0.75, ys, zm], [0.75, ys, zm], 0.022, 5, SLOT.spar);
    for (const sx of [-1, 1]) { const cp = [sx * (qm.hb - 0.08), qm.ys, zm + 0.1]; B.cyl(cp, [sx * 0.75, ys, zm], R.stayR, 4, SLOT.stay); B.cyl([sx * 0.75, ys, zm], [0, R.top - 0.6, zm], R.stayR, 4, SLOT.stay); }
    // the pulpit and the stern rail, a small outboard on its bracket
    for (const sx of [-1, 1]) { const pts = [0.02, 0.08, 0.15].map((u) => { const q = hullAt(H, u); return [sx * (q.hb - 0.06), q.ys + 0.55, zAt(H, u)]; }); B.tube(pts, 0.013, 5, SLOT.metal); B.cyl([pts[2][0], pts[2][1] - 0.55, pts[2][2]], pts[2], 0.012, 5, SLOT.metal); }
    outboard(B, H.sheer - 0.25, H.L / 2, 0.55);
    cleats(B, H);
  } else {
    B.cyl(stem, head, 0.03, 3, SLOT.canvas);
  }
}

// the mooring ball (empty, or ahead of a boat on the buoy fields): a 0.6 m white ball riding a third under, its blue band
function ball(B, near) {
  const r = 0.3, cy = 0.17, seg = near ? 8 : 3;
  for (let i = 0; i < seg; i++) for (let j = 0; j < seg * 2; j++) {
    const P = (a, b) => [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
    const a0 = i / seg * Math.PI, a1 = (i + 1) / seg * Math.PI, b0 = j / (seg * 2) * 2 * Math.PI, b1 = (j + 1) / (seg * 2) * 2 * Math.PI;
    const d = [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)], q = d.map((v) => [v[0] * r, cy + v[1] * r, v[2] * r]);
    B.squad(q[0], q[1], q[2], q[3], d[0], d[1], d[2], d[3], SLOT.ball);
  }
}

export function buildMoored(kind, { lod = 'near' } = {}) {
  const B = builder(), near = lod === 'near';
  if (kind === 'bowrider' || kind === 'covered') bowrider(B, near, kind === 'covered');
  else if (kind === 'wake') wakeBoat(B, near);
  else if (kind === 'pontoon') pontoon(B, near);
  else if (kind === 'cruiser') cruiser(B, near);
  else if (kind === 'sloop') sloop(B, near);
  else ball(B, near);
  return new Float32Array(B.v);
}

export function buildMooredMeshes() {
  const parts = {}; for (const k of MOORED_KINDS) for (const lod of ['near', 'far']) parts[`${k}-${lod}`] = buildMoored(k, { lod });
  const total = Object.values(parts).reduce((n, a) => n + a.length, 0), data = new Float32Array(total), runs = {};
  let o = 0;
  for (const [k, a] of Object.entries(parts)) { data.set(a, o); runs[k] = { first: o / VF, count: a.length / VF }; o += a.length; }
  return { data, runs };
}
