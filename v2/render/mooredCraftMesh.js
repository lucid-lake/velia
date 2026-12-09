// The boats lying in the marinas' slips and on the buoy fields (render/mooredCraft.js draws them; v2/sim/mooredFleet.js places them),
// all by code. The runabouts (bowrider, covered, wake, cruiser) are render/runaboutMesh.js's kits at its four levels (L0 to L3); the
// pontoon boats, the small sloops and the mooring balls are built here in two levels (near and far). No names, no lettering: the
// hull's, the stripe's and the cover's colours are the instance's. Pure: plain arrays, no GPU.
// Frame (every boat's): x starboard, y up from her waterline, z aft (the bow at −z), metres; a boat is drawn at her kind's own length
// and scaled per instance. A vertex: position (3), normal (3), the material slot (1).
import { builder, VF } from './tourBoatMesh.js';
import { BOAT_SLOT, hull, hullAt, zAt, pillow, sring } from './loft.js';
import { buildRunabout, DIMS as RB_DIMS, RUNABOUT_LOD, lodBand } from './runaboutMesh.js';
import { buildShape, SHAPE_KINDS, C28, TRITOON } from './boatShapes.js';

export { VF };
export const SLOT = BOAT_SLOT;
export const MOORED_KINDS = Object.freeze(['bowrider', 'covered', 'wake', 'pontoon', 'cruiser', 'sloop', 'ball']);
export const RUNABOUT_KINDS = Object.freeze(['bowrider', 'covered', 'wake', 'cruiser']);   // the kinds that are runabout kits
export const LOD_M = 260, LOD_HYST = 0.08;   // m: the near mesh of the pontoon, the sloop and the ball within this; its hysteresis (a share)
// a kind drawn in the runabouts' four levels (shapes: the page draws the new shapes, ?boatshapes=1: the sloop and the pontoon too)
export const bandedKind = (kind, shapes = false) => RUNABOUT_KINDS.includes(kind) || (shapes && kind in SHAPE_KINDS);
// each kind's levels (their run keys' suffixes, nearest first)
export const levelsOf = (kind, shapes = false) => (bandedKind(kind, shapes) ? ['L0', 'L1', 'L2', 'L3'] : ['near', 'far']);

// the sloop's hull (render/loft.js hullAt's shape): a 25 ft sloop (a round bilge, a low freeboard, a cabin trunk); stripe: the band's
// heights (m over the waterline)
export const HULLS = Object.freeze({
  sloop: Object.freeze({ L: 7.6, B: 2.5, sheer: 0.74, sheerBow: 0.24, sheerRun: 0.7, keel: -0.45, forefoot: 0.4, footRun: 0.25, deadrise: 14, deadriseBow: 40, chine: 0.78, entry: 0.48, chineEntry: 0.62, rake: 0.6, round: 0.28, crown: 0.07, stripe: Object.freeze([0.56, 0.64]), well: Object.freeze({ u0: 0.7, u1: 0.95, depth: 0.42, cap: 0.16 }) }),
});
// the pontoon: two 25 in aluminium tubes, a deck at 0.5 m, a fence to 0.78 m over it (its panels the hull's colour, a stripe band)
export const PONTOON = Object.freeze({ L: 7.2, B: 2.55, tubeR: 0.32, tubeX: 0.86, tubeY: 0.08, deckY: 0.5, fenceH: 0.78, stripe: Object.freeze([0.78, 0.98]) });
// the sloop's rig: the mast (step at u, top over the water), the boom's height over the deck and its length, the spreaders
export const RIG = Object.freeze({ mastU: 0.36, top: 10.4, mastR: 0.07, boomY: 1.05, boomL: 3.1, spreader: 0.62, stayR: 0.009 });
// each kind's length (m, the mesh's), its beam, and the band the shader paints (m over the waterline; a runabout's stripe is its own
// slot, the cruiser's band her boot stripe)
export const DIMS = Object.freeze({
  ...Object.fromEntries(RUNABOUT_KINDS.map((k) => [k, Object.freeze({ L: RB_DIMS[k].L, B: RB_DIMS[k].B, stripe: RB_DIMS[k].band })])),
  pontoon: Object.freeze({ L: PONTOON.L, B: PONTOON.B, stripe: PONTOON.stripe }),
  sloop: Object.freeze({ L: HULLS.sloop.L, B: HULLS.sloop.B, stripe: HULLS.sloop.stripe }),
  ball: Object.freeze({ L: 0.6, B: 0.6, stripe: Object.freeze([0.1, 0.25]) }),
});
// a moored boat's level at d m (its last one for the hysteresis; noL0: a device that never draws L0): a runabout's band, else near/far
export function levelFor(kind, d, last = null, noL0 = false, shapes = false) {
  if (bandedKind(kind, shapes)) return lodBand(d, last, { noL0 });
  return d < LOD_M * (last === 0 ? 1 + LOD_HYST : last == null ? 1 : 1 - LOD_HYST) ? 0 : 1;
}
// the L0 cap: of the runabouts that want L0 (cands: row indices, d their distances), only the nearest RUNABOUT_LOD.cap0 keep it; the rest
// draw at L1. Sorts cands in place by distance; returns how many keep L0
export function capL0(cands, d) {
  cands.sort((a, b) => d[a] - d[b]);
  return Math.min(cands.length, RUNABOUT_LOD.cap0);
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

// a foil under the hull (the sloop's fin keel, its spade rudder), seen through the clear water: a tapered slab from its root (y0, centred
// at z0, chord c0) to its tip (y1, z1, chord c1), t thick at the root; a rounded leading edge at near (a sixth face), its tip closed
function foil(B, [y0, z0, c0], [y1, z1, c1], t, near) {
  const r = (y, z, c, k) => { const w = t * k / 2; return near ? [[0, y, z - c / 2], [w, y, z - c * 0.3], [w * 0.6, y, z + c * 0.2], [0, y, z + c / 2], [-w * 0.6, y, z + c * 0.2], [-w, y, z - c * 0.3]] : [[0, y, z - c / 2], [w, y, z], [0, y, z + c / 2], [-w, y, z]]; };
  const a = r(y0, z0, c0, 1), b = r(y1, z1, c1, 0.6), n = a.length;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.quad(a[i], a[j], b[j], b[i], SLOT.hull); }
  for (let i = 1; i < n - 1; i++) B.tri(b[0], b[i + 1], b[i], SLOT.hull);
}
// the sloop's fin (a 25 ft sloop's 1.4 m draft) and her spade rudder (m, the hull frame)
export const SLOOP_FOILS = Object.freeze({ fin: Object.freeze([[-0.36, 0.05, 1.25], [-1.4, 0.32, 0.8], 0.12]), rudder: Object.freeze([[-0.18, 3.05, 0.42], [-1.05, 3.12, 0.3], 0.05]) });

// the sloop's forestay (m, the hull frame): from the stem head to the hounds; the furled jib wraps it (render/mooredCraft.js paints
// its UV strip and the leech's spiral)
const SH = HULLS.sloop;
export const SLOOP_STAY = Object.freeze({ stem: Object.freeze([0, hullAt(SH, 0).ys + 0.05, zAt(SH, 0) - 0.05]), head: Object.freeze([0, RIG.top - 0.5, zAt(SH, RIG.mastU)]) });
// the jib rolled on its furler round the forestay from t0 to t1 of its length: thickest a hand over the drum (r0, the foot's rolls),
// tapering to the head (r1), the wraps lying a little off the stay's axis in a slow spiral (each turn of the cloth a lump), n rings
function furledJib(B, a, b, { t0 = 0.03, t1 = 0.93, r0 = 0.05, r1 = 0.011, n = 18, seg = 7 } = {}) {
  const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...e), ax = e.map((c) => c / L), u = [1, 0, 0], w = [0, ax[2], -ax[1]];
  const rings = [];
  for (let i = 0; i <= n; i++) {
    const t = t0 + (t1 - t0) * i / n, k = (t - t0) / (t1 - t0), r = r1 + (r0 - r1) * (1 - k) ** 1.3 * (0.75 + 0.25 * Math.min(1, k * 12)), sp = k * 9.0, off = r * 0.22;
    const c = [a[0] + e[0] * t + (u[0] * Math.cos(sp) + w[0] * Math.sin(sp)) * off, a[1] + e[1] * t + (u[1] * Math.cos(sp) + w[1] * Math.sin(sp)) * off, a[2] + e[2] * t + (u[2] * Math.cos(sp) + w[2] * Math.sin(sp)) * off];
    rings.push(Array.from({ length: seg }, (_, j) => { const th = j / seg * Math.PI * 2, rr = r * (1 + 0.12 * Math.cos(th * 2 - sp)); return [c[0] + (u[0] * Math.cos(th) + w[0] * Math.sin(th)) * rr, c[1] + (u[1] * Math.cos(th) + w[1] * Math.sin(th)) * rr, c[2] + (u[2] * Math.cos(th) + w[2] * Math.sin(th)) * rr]; }));
  }
  B.loft(rings, SLOT.sail, { capEnd: true });
  // the furling drum at the tack
  const d = [a[0] + e[0] * (t0 - 0.012), a[1] + e[1] * (t0 - 0.012), a[2] + e[2] * (t0 - 0.012)], d1 = [a[0] + e[0] * (t0 + 0.004), a[1] + e[1] * (t0 + 0.004), a[2] + e[2] * (t0 + 0.004)];
  B.cyl(d, d1, 0.055, seg + 1, SLOT.spar, { cap: true });
}

function sloop(B, near) {
  const H = HULLS.sloop, R = RIG;
  hull(B, H, { n: near ? 26 : 6, detail: near ? 2 : 0, wells: near ? [H.well] : [] });
  for (const k of ['fin', 'rudder']) { const [a, b, t] = SLOOP_FOILS[k]; foil(B, a, b, t, near); }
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
  const stem = [...SLOOP_STAY.stem], head = [...SLOOP_STAY.head], stern = [0, hullAt(H, 1).ys, H.L / 2 - 0.05];
  if (near) {
    B.cyl(stem, head, R.stayR, 4, SLOT.stay); B.cyl(stern, [0, R.top - 0.05, zm + 0.02], R.stayR, 4, SLOT.stay);
    const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
    furledJib(B, stem, head);
    const ys = y0 + (R.top - y0) * R.spreader;
    B.cyl([-0.75, ys, zm], [0.75, ys, zm], 0.022, 5, SLOT.spar);
    for (const sx of [-1, 1]) { const cp = [sx * (qm.hb - 0.08), qm.ys, zm + 0.1]; B.cyl(cp, [sx * 0.75, ys, zm], R.stayR, 4, SLOT.stay); B.cyl([sx * 0.75, ys, zm], [0, R.top - 0.6, zm], R.stayR, 4, SLOT.stay); }
    // the pulpit and the stern rail, a small outboard on its bracket
    for (const sx of [-1, 1]) { const pts = [0.02, 0.08, 0.15].map((u) => { const q = hullAt(H, u); return [sx * (q.hb - 0.06), q.ys + 0.55, zAt(H, u)]; }); B.tube(pts, 0.013, 5, SLOT.metal); B.cyl([pts[2][0], pts[2][1] - 0.55, pts[2][2]], pts[2], 0.012, 5, SLOT.metal); }
    outboard(B, H.sheer - 0.25, H.L / 2, 0.55);
    cleats(B, H);
  } else {
    B.cyl(stem, head, 0.024, 3, SLOT.sail, { r1: 0.01 });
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
  if (RUNABOUT_KINDS.includes(kind)) return buildRunabout(kind, { lod: +String(lod).slice(1), use: 'moored' });
  const B = builder(), near = lod === 'near';
  if (kind === 'pontoon') pontoon(B, near);
  else if (kind === 'sloop') sloop(B, near);
  else ball(B, near);
  return new Float32Array(B.v);
}

// shapes: the sloop and the pontoon as the new shapes (render/boatShapes.js: the Catalina 28, the tri-toon) in four levels
export function buildMooredMeshes({ shapes = false } = {}) {
  const parts = {};
  for (const k of MOORED_KINDS) for (const lod of levelsOf(k, shapes)) parts[`${k}-${lod}`] = shapes && k in SHAPE_KINDS ? buildShape(k, +lod.slice(1), { use: 'moored' }) : buildMoored(k, { lod });
  const total = Object.values(parts).reduce((n, a) => n + a.length, 0), data = new Float32Array(total), runs = {};
  let o = 0;
  for (const [k, a] of Object.entries(parts)) { data.set(a, o); runs[k] = { first: o / VF, count: a.length / VF }; o += a.length; }
  return { data, runs };
}

// the sizes and lines the moored pipeline reads for a kind, by whether the page draws the new shapes: the length, beam and the stripe
// band (DIMS), the sloop's forestay (its furled jib's strip) and her truck's height, the top of each kind's well, the pontoon's deck
// and tubes, and the old pontoon's own outboard clamp (none on the tri-toon: its outboard is the runabouts')
export function mooredGeom(shapes = false) {
  if (!shapes) return { DIMS, stay: SLOOP_STAY, mastTop: RIG.top, sloopWell: HULLS.sloop.sheer, pontoon: { deckY: PONTOON.deckY, tubeY: PONTOON.tubeY, fenceH: PONTOON.fenceH, outboard: [PONTOON.L / 2, PONTOON.deckY - 0.1] }, shapes };
  return {
    DIMS: Object.freeze({ ...DIMS, sloop: Object.freeze({ L: C28.L, B: C28.B, stripe: C28.stripe }), pontoon: Object.freeze({ L: TRITOON.L, B: TRITOON.B, stripe: TRITOON.stripe }) }),
    stay: C28.stay, mastTop: C28.top, sloopWell: C28.sheer,
    pontoon: { deckY: TRITOON.deckY, tubeY: TRITOON.tubeY, fenceH: TRITOON.fenceH, outboard: null }, shapes,
  };
}
