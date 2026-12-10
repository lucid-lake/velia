// The moored and rental boat shapes, all by code in the small boats' vertex
// layout and slots (render/loft.js BOAT_SLOT): the moored sailboat as the Catalina 28 Mk II the player sails and races, and the pontoon
// as a 23 ft tri-toon with its bimini up. Each in four levels by distance (render/runaboutMesh.js lodBand: L0 to 60 m, the nearest six
// only; L1 to 300 m; L2 to 1,200 m; L3 beyond), each level under its triangle budget (SHAPE_LOD). Shape and proportion only: the
// materials are the pipelines' own. Pure: plain arrays, no GPU.
// Frame (every boat's): x starboard, y up from her waterline, z aft (the bow at −z), metres.
//   the Catalina 28  the regatta mid boat's hull, deck, dodger and spars (render/boat/midSloop.js: the near boat's own lines, from
//                    src/sim/boat/dims.js: 8.64 × 3.15 m, the mast step 1.46 m over the water, the truck 12.2 m) at L0 and L1, with
//                    the moored kit: the main under its sail cover on the boom, the genoa rolled on its furler, the fin keel (1.60 m
//                    draft) and the spade rudder seen through the water; at L0 the standing rigging, the pulpits, stanchions and
//                    double lifelines, the winches and cleats. No outboard: she has an inboard diesel. L2 and L3: her silhouette.
//   the tri-toon     three 25 in (0.635 m) aluminium tubes 6.78 m long under a 7.06 × 2.59 m deck (8 ft 6 in), its fence 0.8 m high
//                    with a bow gate and a stern gate, the bow's U lounge, a long port lounge, the helm console to starboard, a
//                    back-to-back bench aft, the boarding ladder on the stern deck, a 115-150 hp outboard on its bracket, the bimini
//                    up over the middle (about 2.3 × 3.0 m, 2 m over the deck). The moored use adds the fenders, dock lines and
//                    pennant (shown per instance: render/runaboutShade.js) and keeps the bimini in its own slots.
import { builder, VF } from './tourBoatMesh.js';
import { BOAT_SLOT as SLOT, pillow } from './loft.js';
import { outboardAt, HULLS as RB_HULLS } from './runaboutMesh.js';
import { hullAt } from './loft.js';
import { buildMidSloop, MID_SLOT, MID_PART } from './boat/midSloop.js';
import { hullShape, toHull } from './boat/hullShape.js';
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';
import { solveRig, sparsFor } from '../../src/boat/spars.js';

export { VF };
// each shape's triangle budget per level (L0 to L3), locked: the tests hold every build under it
export const SHAPE_LOD = Object.freeze({ c28: Object.freeze([4000, 1200, 300, 40]), tritoon: Object.freeze([7000, 1750, 400, 40]) });

// --- the Catalina 28 (src/sim/boat/dims.js; the rig's frame is the mast step's)
const D = DEFAULT_DIMS, H28 = D.HULL, RIG28 = D.RIG, R28 = solveRig(sparsFor(D)).S;
const STEP = [0, H28.mastStepY, H28.mastStepZ];
const rigToHull = (p) => [STEP[0] + p[0], STEP[1] + p[1], STEP[2] + p[2]];
export const C28 = Object.freeze({
  L: H28.loa, B: H28.beam,
  stripe: Object.freeze([0.13, 0.23]),                 // her boot stripe (m over the waterline, 10 cm): the instance's stripe colour
  sheer: H28.sideDeckY,                                // the side deck's height (her well's top for the shader's hollow)
  top: H28.mastStepY + R28.mastTop,                    // the truck over the water
  // the forestay from the furler's drum to the masthead tang (the shader's furled-jib strip runs along it)
  stay: Object.freeze({ stem: Object.freeze(rigToHull(RIG28.tack)), head: Object.freeze(rigToHull([0, RIG28.forestayTang, -H28.mastFrontZ])) }),
  // the fin keel (a 1.60 m draft from the canoe body's 0.5 m) and the spade rudder: [root y, z, chord], [tip y, z, chord], thickness
  fin: Object.freeze([[-0.48, -0.15, 1.45], [-H28.draft, 0.25, 0.85], 0.16]),
  rudder: Object.freeze([[-0.3, H28.rudderZ - 0.05, 0.5], [-1.25, H28.rudderZ + 0.1, 0.32], 0.06]),
});
const MID_TO_SLOT = { [MID_SLOT.hull]: SLOT.hull, [MID_SLOT.deck]: SLOT.deck, [MID_SLOT.cockpit]: SLOT.liner, [MID_SLOT.canvas]: SLOT.canvas, [MID_SLOT.spar]: SLOT.spar, [MID_SLOT.glass]: SLOT.glass };
let MID = null;   // the mid boat's geometry, built once
// the mid boat's fixed parts and its boom (laid fore and aft, on the gooseneck pin) into B in the small boats' layout; the sails left out
function midInto(B) {
  MID ??= buildMidSloop(D);
  const v = MID.verts, pin = rigToHull(MID.pin);
  for (let i = 0; i < v.length; i += 8) {
    const part = v[i + 7];
    if (part === MID_PART.node) continue;
    const boom = part === MID_PART.boom, p = boom ? [pin[0] + v[i], pin[1] + v[i + 1], pin[2] + v[i + 2]] : [v[i], v[i + 1], v[i + 2]];
    // the mid boat's hull normals face in (its own pipeline lights both faces); turned out here, so her topsides take their paint and
    // the sky by their real angle instead of the silhouette's grazing mirror
    const k = v[i + 6] === MID_SLOT.hull ? -1 : 1;
    B.push(p, [k * v[i + 3], k * v[i + 4], k * v[i + 5]], MID_TO_SLOT[v[i + 6]] ?? SLOT.hull);
  }
}
// a foil under the hull: a tapered slab from its root to its tip, rounded at its leading edge when fine (six sides), its tip closed
function foil(B, [y0, z0, c0], [y1, z1, c1], t, fine) {
  const r = (y, z, c, k) => { const w = t * k / 2; return fine ? [[0, y, z - c / 2], [w, y, z - c * 0.3], [w * 0.6, y, z + c * 0.2], [0, y, z + c / 2], [-w * 0.6, y, z + c * 0.2], [-w, y, z - c * 0.3]] : [[0, y, z - c / 2], [w, y, z], [0, y, z + c / 2], [-w, y, z]]; };
  const a = r(y0, z0, c0, 1), b = r(y1, z1, c1, 0.6), n = a.length;
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; B.quad(a[i], a[j], b[j], b[i], SLOT.hull); }
  for (let i = 1; i < n - 1; i++) B.tri(b[0], b[i + 1], b[i], SLOT.hull);
}
// the genoa rolled on its furler round the forestay: thickest over the drum, tapering to the head, its wraps in a slow spiral; the drum
function furled(B, a, b, { n, seg, r0 = 0.065, r1 = 0.014 }) {
  const e = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...e), ax = e.map((c) => c / L), u = [1, 0, 0], w = [0, ax[2], -ax[1]];
  const rings = [];
  for (let i = 0; i <= n; i++) {
    const t = 0.03 + 0.9 * i / n, k = i / n, r = r1 + (r0 - r1) * (1 - k) ** 1.3 * (0.75 + 0.25 * Math.min(1, k * 12)), sp = k * 9.0, off = r * 0.22;
    const c = [0, 1, 2].map((j) => a[j] + e[j] * t + (u[j] * Math.cos(sp) + w[j] * Math.sin(sp)) * off);
    rings.push(Array.from({ length: seg }, (_, j) => { const th = j / seg * Math.PI * 2, rr = r * (1 + 0.12 * Math.cos(th * 2 - sp)); return [0, 1, 2].map((q) => c[q] + (u[q] * Math.cos(th) + w[q] * Math.sin(th)) * rr); }));
  }
  B.loft(rings, SLOT.sail, { capEnd: true });
  if (seg >= 6) B.cyl([0, 1, 2].map((j) => a[j] + e[j] * 0.015), [0, 1, 2].map((j) => a[j] + e[j] * 0.032), 0.07, seg + 1, SLOT.spar, { cap: true });
}
// the main under its cover on the boom: a long canvas sausage over the boom from the mast to near the boom's end, its skirt wrapped
// down round the boom's sides to its foot (a cover sat on top of the boom left a pale line of spar under it, and at 60 m it read as
// a navy log floating over her), deeper forward where the sail's luff and headboard stack, a collar round the mast
function sailCover(B, n, seg) {
  const pin = rigToHull(MID.pin), L = R28.boom.length, y0 = pin[1] - R28.boom.depth * 0.45, rings = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, z = pin[2] + 0.02 + (L - 0.42) * t, h = 0.36 - 0.2 * t + R28.boom.depth * 0.95, w = 0.2 - 0.09 * t;
    rings.push(Array.from({ length: seg }, (_, j) => { const a = j / seg * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return [w * Math.sign(c) * Math.abs(c) ** 0.8, y0 + h / 2 + h / 2 * Math.sign(s) * Math.abs(s) ** 0.8, z]; }));
  }
  B.loft(rings, SLOT.canvas, { capEnd: true });
  const r0 = rings[0], c0 = r0.reduce((m, p) => [m[0] + p[0] / seg, m[1] + p[1] / seg, m[2] + p[2] / seg], [0, 0, 0]);
  for (let j = 0; j < seg; j++) B.tri(c0, r0[(j + 1) % seg], r0[j], SLOT.canvas);
  B.cyl([0, y0 + 0.05, STEP[2]], [0, y0 + 0.6, STEP[2]], 0.12, seg, SLOT.canvas, { cap: true, r1: 0.1 });   // the mast collar
}
// the standing rigging (thin wire): the forestay, the split backstay to the stern's corners, the cap shrouds over the spreaders and the
// lowers to the inboard chainplates
function rigging(B, seg) {
  const top = rigToHull([0, R28.mastTop - 0.1, -0.02]), tang = rigToHull([0, RIG28.capTang, 0]), r = 0.0045;
  B.cyl(C28.stay.stem, C28.stay.head, r, seg, SLOT.stay);
  const bs = rigToHull(RIG28.backstayPlate), split = rigToHull([0, 2.4, RIG28.backstayPlate[2] - 0.55]);
  B.cyl(top, split, r, seg, SLOT.stay);
  for (const sx of [-1, 1]) B.cyl(split, [sx * 0.7, bs[1], bs[2] - 0.05], r, seg, SLOT.stay);
  for (const sx of [-1, 1]) {
    const cp = rigToHull([sx * RIG28.chainplate[0], RIG28.chainplate[1], 0]), sp = R28.spreaders, s1 = rigToHull([sx * sp[0].len, sp[0].y, 0]), s2 = rigToHull([sx * sp[1].len, sp[1].y, 0]);
    B.tube([cp, s1, s2, tang], r, seg, SLOT.stay);
    for (const lc of RIG28.lowerChainplates) B.cyl(rigToHull([sx * lc[0], lc[1], lc[2]]), rigToHull([0, sp[0].y - 0.05, 0]), r, seg, SLOT.stay);
  }
}
// the deck's hardware: the bow pulpit, the stern pulpit, four stanchions a side with two lifelines, the primary winches on the coaming,
// the cabin-top winches, six cleats
function deckGear(B, S) {
  const Y = (y) => [S.halfBeamSheer(y), S.sheer(y)];   // the sheer's half-beam and height at the script's station y (forward +)
  const at = (y, inset, up) => { const [hb, ys] = Y(y); return toHull([hb - inset, y, ys + up]); };
  const bowY = S.P.yStem - 0.12, sternY = S.P.yTransom + 0.25, H = 0.62;
  for (const sx of [-1, 1]) {
    const X = (p) => [sx * p[0], p[1], p[2]];
    const pul = [bowY - 0.02, bowY - 0.4, bowY - 0.8].map((y, k) => X(at(y, 0.04 + 0.03 * k, H)));
    B.tube([[0, pul[0][1], pul[0][2] - 0.08], ...pul], 0.013, 5, SLOT.metal);
    for (const p of pul.slice(1)) B.cyl([p[0], p[1] - H, p[2]], p, 0.012, 5, SLOT.metal);
    const st = [0.9, -0.3, -1.5, -2.6].map((y) => X(at(y, 0.06, H)));
    for (const p of st) B.cyl([p[0], p[1] - H, p[2]], p, 0.012, 5, SLOT.metal);
    const sp = [sternY + 0.75, sternY + 0.35, sternY].map((y) => X(at(y, 0.06, H)));
    B.tube([...sp, [sx * 0.25, sp[2][1], sp[2][2] + 0.02]], 0.013, 5, SLOT.metal);
    for (const p of sp) B.cyl([p[0], p[1] - H, p[2]], p, 0.012, 5, SLOT.metal);
    for (const k of [1, 0.55]) B.tube([pul[2], ...st, sp[0]].map((p) => [p[0], p[1] - H + H * k, p[2]]), 0.004, 3, SLOT.stay);
    // the primary winches on the coaming by the helm, a cabin-top winch either side of the companionway
    for (const [y, inset, up] of [[-2.3, 0.5, 0.18], [-1.25, 0.95, 0.42]]) { const c = X(at(y, inset, 0)); B.cyl([c[0], c[1] + up - 0.16, c[2]], [c[0], c[1] + up, c[2]], 0.07, 8, SLOT.metal, { cap: true, r1: 0.055 }); }
    for (const y of [3.7, 0.2, -3.6]) { const c = X(at(y, 0.12, 0.01)); B.box(c[0] - 0.015, c[1], c[2] - 0.09, c[0] + 0.015, c[1] + 0.045, c[2] + 0.09, SLOT.metal); }
  }
}
// her silhouette at a few stations (L2, L3): the hull's sides from the sheer to the waterline and a little under, the deck at the
// sheer, the cabin trunk as a block, the mast, the boom under its cover and the furled genoa as slivers
function c28Far(B, lv) {
  const S = hullShape(D), P = S.P, ys = lv === 2 ? [0, 0.08, 0.25, 0.5, 0.75, 0.92, 1] : [0, 0.4, 1];
  const st = ys.map((t) => P.yTransom + (P.yStem - P.yTransom) * t);
  const rows = st.map((y) => { const hb = S.halfBeamSheer(y), sh = S.sheer(y), bw = Math.max(0.01, S.halfBeamWl(y)), kz = Math.min(-0.05, S.keel(y)); return lv === 2 ? [[hb, sh], [bw * 1.02, 0.02], [bw * 0.55, kz * 0.7]] : [[hb, sh], [bw * 0.8, kz * 0.5]]; });
  for (const sx of [-1, 1]) for (let i = 0; i < st.length - 1; i++) for (let j = 0; j < rows[i].length - 1; j++) {
    const p = (k, m) => toHull([sx * rows[k][m][0], st[k], rows[k][m][1]]);
    if (sx > 0) B.quad(p(i, j), p(i, j + 1), p(i + 1, j + 1), p(i + 1, j), SLOT.hull); else B.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), SLOT.hull);   // wound to face outboard
  }
  for (let i = 0; i < st.length - 1; i++) { const a = toHull([S.halfBeamSheer(st[i]), st[i], S.sheer(st[i])]), b = toHull([S.halfBeamSheer(st[i + 1]), st[i + 1], S.sheer(st[i + 1])]); B.quad([-a[0], a[1], a[2]], a, b, [-b[0], b[1], b[2]], SLOT.deck); }
  const z0 = -P.trunk[1], z1 = -P.trunk[0], yt = S.sheer(0) + P.trunkH, wt = 0.95;
  if (lv === 2) B.box(-wt, S.sheer(0), z0 + 0.4, wt, yt, z1, SLOT.deck, { bottom: false });
  const k = lv === 2 ? 4 : 3, m = R28.mastTop;
  for (let i = 0; i < k; i++) { const a0 = i / k * Math.PI * 2, a1 = (i + 1) / k * Math.PI * 2, r = 0.07; B.quad([STEP[0] + Math.cos(a0) * r, STEP[1], STEP[2] + Math.sin(a0) * r], [STEP[0] + Math.cos(a1) * r, STEP[1], STEP[2] + Math.sin(a1) * r], [STEP[0] + Math.cos(a1) * r * 0.7, STEP[1] + m, STEP[2] + Math.sin(a1) * r * 0.7], [STEP[0] + Math.cos(a0) * r * 0.7, STEP[1] + m, STEP[2] + Math.sin(a0) * r * 0.7], SLOT.spar); }
  const pin = rigToHull([0, R28.gooseneck, R28.goosenZ]), L = R28.boom.length;
  if (lv === 2) {
    B.box(-0.17, pin[1] - 0.07, pin[2], 0.17, pin[1] + 0.4, pin[2] + L - 0.3, SLOT.canvas, { bottom: false });
    const a = C28.stay.stem, b = C28.stay.head; B.quad([a[0] - 0.06, a[1], a[2]], [a[0] + 0.06, a[1], a[2]], [b[0] + 0.015, b[1], b[2]], [b[0] - 0.015, b[1], b[2]], SLOT.sail);
  } else B.quad([0, pin[1] - 0.05, pin[2]], [0, pin[1] + 0.35, pin[2]], [0, pin[1] + 0.2, pin[2] + L], [0, pin[1] - 0.05, pin[2] + L], SLOT.canvas);
}
// the dodger's front and sides down to the cabin top (the mid boat draws its canvas roof alone: render/boat/midSloop.js), its front's
// windows at L0. Its foot sits on the trunk's top along its edge (f of the half-beam in, the deck's own camber there), so no lake
// shows under it: set outboard of the trunk, over the side deck, it read as a navy box floating over her at 60 m
function dodger(B, lv) {
  const S = hullShape(D), f = 0.42, zf = 0.63, za = 1.38, zb = -0.2, zc = 1.15;   // zc: the foot's aft end (the trunk's top ends aft of it)
  const foot = (z, k) => { const y = -z, w = f * S.halfBeamSheer(y); return [k * w, S.deck(y, Math.abs(k) * f) - 0.005, z]; };
  const top = [[-0.95, 2.12], [-0.5, 2.18], [0, 2.2], [0.5, 2.18], [0.95, 2.12]].map(([x, y]) => [x * (foot(zf, 1)[0] + 0.12) / 0.95, y]);
  for (let j = 0; j < top.length - 1; j++) {
    const [x0, y0] = top[j], [x1, y1] = top[j + 1], b0 = foot(zb, x0 / top.at(-1)[0]), b1 = foot(zb, x1 / top.at(-1)[0]);
    B.quad(b0, b1, [x1, y1, zf], [x0, y0, zf], lv === 0 && j > 0 && j < 3 ? SLOT.glass : SLOT.canvas);
  }
  const wt = top.at(-1)[0];
  for (const sx of [-1, 1]) { const a = [sx * wt, 2.12, zf], b = [sx * wt, 2.12, za], c = foot(zc, sx), d = foot(zb, sx); if (sx > 0) B.quad(d, c, b, a, SLOT.canvas); else B.quad(a, b, c, d, SLOT.canvas); }
}
// what reads of her topsides and trunk at range: the long smoked windows down each side of the cabin trunk, the black rub rail under
// the sheer (each a strip a hair outside the surface it lies on)
function trimLines(B, lv) {
  const S = hullShape(D), P = S.P, n = lv === 0 ? 8 : 4;
  for (const sx of [-1, 1]) {
    const side = (pts, slot) => { for (let i = 0; i < pts.length - 1; i++) { const [a0, a1] = pts[i], [b0, b1] = pts[i + 1]; if (sx > 0) B.quad(a0, b0, b1, a1, slot); else B.quad(a0, a1, b1, b0, slot); } };
    const win = Array.from({ length: n + 1 }, (_, i) => { const y = -1.25 + 2.1 * i / n, bs = S.halfBeamSheer(y); return [0.525, 0.445].map((f) => { const q = toHull([sx * (f * bs + 0.012), y, S.deck(y, f)]); return q; }); });
    side(win, SLOT.glass);
    const m = lv === 0 ? 24 : 12;
    const rub = Array.from({ length: m + 1 }, (_, i) => { const y = P.yTransom + 0.04 + (P.yStem - P.yTransom - 0.1) * i / m, sh = S.sheer(y), bs = S.halfBeamSheer(y) + 0.008; return [sh - 0.075, sh - 0.015].map((z) => toHull([sx * bs, S.raked(y, z), z])); });
    side(rub, SLOT.dark);
  }
}
export function buildC28(lv) {
  const B = builder();
  if (lv >= 2) { c28Far(B, lv); return new Float32Array(B.v); }
  midInto(B); dodger(B, lv); trimLines(B, lv);
  foil(B, ...C28.fin, lv === 0); foil(B, ...C28.rudder, lv === 0);
  sailCover(B, lv === 0 ? 14 : 5, lv === 0 ? 12 : 6);
  furled(B, C28.stay.stem, C28.stay.head, lv === 0 ? { n: 18, seg: 7 } : { n: 7, seg: 4 });
  if (lv === 0) { rigging(B, 4); deckGear(B, hullShape(D)); }
  else { B.cyl(rigToHull([0, R28.mastTop - 0.1, -0.02]), rigToHull([0, 2.4, RIG28.backstayPlate[2] - 0.55]), 0.012, 3, SLOT.stay); B.cyl(rigToHull([0, 2.4, RIG28.backstayPlate[2] - 0.55]), [0, H28.sternDeckY, H28.transomZ - 0.05], 0.012, 3, SLOT.stay); }
  return new Float32Array(B.v);
}

// --- the tri-toon (a 22 ft class rental: 8 ft 6 in beam, 25 in tubes 22 ft 3 in long, a 23 ft 2 in deck; [est] the deck's and
// fence's heights, the tubes' spacing and the bimini's size, from the reference photos' proportions)
const OB_Y = hullAt(RB_HULLS.bowrider, 1).ys;   // the outboard's bracket top: the bowrider's transom height (the cowl's band is painted by height)
export const TRITOON = Object.freeze({
  L: 7.2, B: 2.59, deckL: 7.06, tubeL: 6.78, tubeR: 0.3175, tubeX: 1.0, tubeY: 0.06, centreY: 0.03,
  deckY: 0.53, fenceH: 0.8, stripe: Object.freeze([1.05, 1.22]),
  bimini: Object.freeze({ z0: -1.45, z1: 1.45, half: 1.15, y: 0.53 + 2.0 }),
  motor: Object.freeze({ zt: 3.56, ys1: OB_Y, pivot: Object.freeze([OB_Y - 0.04, 3.56 + 0.12]) }),
  gate: 0.36,
});
// a rope between two points sagging s m in the middle (n segments)
function rope(B, a, b, s, r, seg, slot, n) {
  const pts = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - s * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; });
  B.tube(pts, r, seg, slot);
}
export function buildTritoon(lv, { use = 'moored' } = {}) {
  const B = builder(), T = TRITOON, moored = use === 'moored', hw = T.B / 2, dy = T.deckY, fy = dy + T.fenceH, z0 = -T.deckL / 2, z1 = T.deckL / 2;
  const S = { tube: SLOT.tube, bimini: SLOT.bimini, frame: SLOT.biminiTube };
  if (lv === 3) {
    B.box(-hw, dy - 0.25, z0, hw, fy, z1 - 0.6, SLOT.hull, { bottom: false });
    B.quad([-T.bimini.half, T.bimini.y, T.bimini.z0], [T.bimini.half, T.bimini.y, T.bimini.z0], [T.bimini.half, T.bimini.y, T.bimini.z1], [-T.bimini.half, T.bimini.y, T.bimini.z1], S.bimini);
    B.box(-hw + 0.1, -0.1, z0 + 0.2, hw - 0.1, dy - 0.25, z1 - 0.2, S.tube, { top: false, bottom: false });
    return new Float32Array(B.v);
  }
  // the tubes: three, the middle one a touch lower; a raked nose cone rising to the deck, a cap astern
  const seg = [16, 8, 5][lv], tz0 = z0 + 0.08, tz1 = tz0 + T.tubeL;
  for (const [x, y] of [[-T.tubeX, T.tubeY], [0, T.centreY], [T.tubeX, T.tubeY]]) {
    const zn = tz0 + 0.95;
    B.cyl([x, y, tz1], [x, y, zn], T.tubeR, seg, S.tube, { cap: lv < 2 });
    if (lv < 2) B.cyl([x, y, zn], [x, y + 0.24, tz0], T.tubeR, seg, S.tube, { r1: 0.07 });
    else B.cyl([x, y, zn], [x, y + 0.2, tz0], T.tubeR, seg, S.tube, { r1: 0.12 });
  }
  // the deck, its skirt (the panels down to the tubes, the hull's colour) and the stern deck's edge
  B.box(-hw, dy - 0.07, z0, hw, dy, z1, SLOT.deck, { bottom: false });
  if (lv < 3) B.box(-hw + 0.02, dy - 0.22, z0 + 0.05, hw - 0.02, dy - 0.07, z1 - 0.02, SLOT.dark, { top: false, bottom: false });
  // the fence: panels the hull's colour (its stripe band the instance's), each face a quad; bow corners either side of the gate, the
  // sides back to the stern deck, the rear panels either side of the stern gate
  const zf = z0 + 0.5, za = z1 - 0.95, g = T.gate;
  const panel = (a, b) => { const d = [b[0] - a[0], b[2] - a[2]], l = Math.hypot(...d) || 1, n = [d[1] / l * 0.015, 0, -d[0] / l * 0.015]; B.quad(a, b, [b[0], fy, b[2]], [a[0], fy, a[2]], SLOT.hull); B.quad([b[0] + n[0], dy, b[2] + n[2]], [a[0] + n[0], dy, a[2] + n[2]], [a[0] + n[0], fy, a[2] + n[2]], [b[0] + n[0], fy, b[2] + n[2]], SLOT.liner); };
  const xs = hw - 0.04, xc = xs - 0.35;
  for (const sx of [-1, 1]) {
    const pts = [[sx * g, zf - 0.02], [sx * xc, zf], [sx * xs, zf + 0.35], [sx * xs, za], [sx * (g + 0.05), za]];
    for (let i = 0; i < pts.length - 1; i++) { const [a, b] = sx > 0 ? [pts[i + 1], pts[i]] : [pts[i], pts[i + 1]]; panel([a[0], dy, a[1]], [b[0], dy, b[1]]); }
    if (lv < 2) B.tube(pts.map(([x, z]) => [x, fy + 0.025, z]), [0.025, 0.02][lv], [6, 3][lv], SLOT.metal);   // the top rail
  }
  // the bimini up over the middle: its crowned top and valance on two bows, four legs to the fence's rail
  const Bm = T.bimini;
  if (lv === 2) { B.quad([-Bm.half, Bm.y, Bm.z0], [Bm.half, Bm.y, Bm.z0], [Bm.half, Bm.y, Bm.z1], [-Bm.half, Bm.y, Bm.z1], S.bimini); B.box(-Bm.half, Bm.y - 0.12, Bm.z0, Bm.half, Bm.y, Bm.z1, S.bimini, { top: false, bottom: false }); }
  else {
    const nx = lv === 0 ? 10 : 4, nz = lv === 0 ? 8 : 3, top = [];
    for (let i = 0; i <= nz; i++) { const t = i / nz, z = Bm.z0 + (Bm.z1 - Bm.z0) * t; top.push(Array.from({ length: nx + 1 }, (_, j) => { const x = -Bm.half + 2 * Bm.half * j / nx, f = x / Bm.half; return [x, Bm.y + 0.06 * (1 - f * f) - 0.04 * Math.sin(Math.PI * t) * (1 - f * f * 0.6), z]; })); }
    for (let i = 0; i < nz; i++) for (let j = 0; j < nx; j++) B.quad(top[i][j], top[i][j + 1], top[i + 1][j + 1], top[i + 1][j], S.bimini);
    const edge = [...top[0], ...top.map((r) => r[nx]).slice(1), ...[...top[nz]].reverse().slice(1), ...top.map((r) => r[0]).reverse().slice(1)];
    for (let k = 0; k < edge.length - 1; k++) { const a = edge[k], b = edge[k + 1]; B.quad(a, b, [b[0], b[1] - 0.12, b[2]], [a[0], a[1] - 0.12, a[2]], S.bimini); }
    for (const sx of [-1, 1]) for (const [zt, zb] of [[Bm.z0 + 0.12, Bm.z0 - 0.35], [Bm.z1 - 0.12, Bm.z1 + 0.35]]) B.cyl([sx * (xs - 0.02), fy + 0.02, zb], [sx * (Bm.half - 0.02), Bm.y - 0.02, zt], lv === 0 ? 0.014 : 0.018, lv === 0 ? 5 : 3, S.frame);
  }
  // the seats: the bow's U lounge, a long lounge down the port side, the helm console and its seat to starboard, the bench aft
  if (lv === 0) {
    for (const sx of [-1, 1]) pillow(B, [sx * (xs - 0.3), dy + 0.21, zf + 0.8], [0.26, 0.17, 0.62], SLOT.seat, { e: 5, n: 14, m: 6, pipe: SLOT.seatDark });
    pillow(B, [0, dy + 0.21, zf + 0.3], [xc - 0.25, 0.17, 0.25], SLOT.seat, { e: 5, n: 14, m: 6, pipe: SLOT.seatDark });
    pillow(B, [-(xs - 0.3), dy + 0.21, 0.35], [0.26, 0.17, 1.15], SLOT.seat, { e: 5, n: 14, m: 6, pipe: SLOT.seatDark });
    pillow(B, [-(xs - 0.1), dy + 0.55, 0.35], [0.07, 0.24, 1.1], SLOT.seat, { e: 4, n: 12, m: 5 });
    pillow(B, [0, dy + 0.21, za - 0.35], [xs - 0.35, 0.17, 0.24], SLOT.seat, { e: 5, n: 14, m: 6, pipe: SLOT.seatDark });
    pillow(B, [0, dy + 0.55, za - 0.12], [xs - 0.4, 0.24, 0.07], SLOT.seat, { e: 4, n: 12, m: 5 });
    B.box(0.55, dy, -0.2, 1.15, dy + 0.95, 0.35, SLOT.liner);
    B.quad([0.57, dy + 0.96, -0.15], [1.13, dy + 0.96, -0.15], [1.13, dy + 0.86, 0.15], [0.57, dy + 0.86, 0.15], SLOT.dark);
    B.quad([0.57, dy + 0.96, -0.2], [1.13, dy + 0.96, -0.2], [1.1, dy + 1.25, -0.3], [0.6, dy + 1.25, -0.3], SLOT.glass);   // the console's little screen
    B.cyl([0.85, dy + 0.88, 0.22], [0.85, dy + 0.98, 0.4], 0.17, 10, SLOT.dark, { r1: 0.17 });   // the wheel
    pillow(B, [0.85, dy + 0.48, 0.85], [0.24, 0.07, 0.24], SLOT.seat, { e: 4, n: 12, m: 5, pipe: SLOT.seatDark });
    B.cyl([0.85, dy, 0.85], [0.85, dy + 0.4, 0.85], 0.04, 6, SLOT.metal);
  } else {
    B.box(-xs + 0.05, dy, zf + 0.1, xs - 0.05, dy + 0.4, zf + 0.55, SLOT.seat, { bottom: false });
    B.box(-xs + 0.05, dy, -0.8, -xs + 0.6, dy + 0.75, 1.5, SLOT.seat, { bottom: false });
    B.box(-xs + 0.4, dy, za - 0.6, xs - 0.4, dy + 0.75, za - 0.1, SLOT.seat, { bottom: false });
    B.box(0.55, dy, -0.2, 1.15, dy + 0.95, 0.35, SLOT.liner, { bottom: false });
  }
  // the outboard on its bracket at the stern (its tilt when moored: the moored pipeline's, about TRITOON.motor.pivot)
  B.box(-0.3, dy - 0.25, z1, 0.3, OB_Y + 0.02, T.motor.zt, SLOT.dark, { bottom: false });
  outboardAt(B, T.motor.zt, OB_Y, lv);
  if (lv < 2) {
    // the boarding ladder folded on the stern deck to port, the cleats at the four corners, the bow and stern lights
    for (const dx of [-0.16, 0.16]) B.cyl([-0.7 + dx, dy + 0.02, z1 - 0.65], [-0.7 + dx, dy + 0.02, z1 - 0.05], 0.014, lv === 0 ? 5 : 3, SLOT.metal);
    if (lv === 0) for (const t of [0.15, 0.32, 0.5]) B.cyl([-0.86, dy + 0.03, z1 - t], [-0.54, dy + 0.03, z1 - t], 0.015, 5, SLOT.metal);
    for (const sx of [-1, 1]) for (const z of [z0 + 0.15, z1 - 0.15]) B.box(sx * (hw - 0.12) - 0.015, dy, z - 0.08, sx * (hw - 0.12) + 0.015, dy + 0.04, z + 0.08, SLOT.metal);
    B.cyl([xs - 0.05, fy, za + 0.05], [xs - 0.05, fy + 0.95, za + 0.05], 0.013, lv === 0 ? 6 : 3, SLOT.metal);
    if (lv === 0) { B.ball([xs - 0.05, fy + 0.98, za + 0.05], 0.03, SLOT.lensW, 4); B.box(-0.09, dy, z0 + 0.06, 0.09, dy + 0.06, z0 + 0.16, SLOT.metal); B.box(-0.1, dy + 0.01, z0 + 0.07, -0.08, dy + 0.05, z0 + 0.15, SLOT.lensR); B.box(0.08, dy + 0.01, z0 + 0.07, 0.1, dy + 0.05, z0 + 0.15, SLOT.lensG); }
  }
  // moored: two fenders a side on the fence, the dock lines from the bow cleats, the pennant from the bow to the ball 2.4 m ahead
  if (moored && lv < 2) {
    for (const sx of [-1, 1]) for (const z of [-1.4, 1.5]) {
      const x = sx * (hw + 0.13);
      if (lv === 0) { const rings = []; for (let k = 0; k <= 6; k++) { const t = k / 6, y = 0.12 + 0.55 * t, r = 0.1 * Math.sqrt(Math.max(0.04, 1 - (2 * t - 1) ** 8)); rings.push(Array.from({ length: 8 }, (_, i) => { const a = i / 8 * Math.PI * 2; return [x + Math.cos(a) * r, y, z + Math.sin(a) * r]; })); } B.loft(rings, SLOT.fender, { capEnd: true }); }
      else B.cyl([x, 0.12, z], [x, 0.67, z], 0.1, 6, SLOT.fender, { cap: true });
      rope(B, [x, 0.7, z], [sx * (xs - 0.02), fy + 0.02, z + 0.05], 0.03, 0.006, lv === 0 ? 4 : 3, SLOT.line, lv === 0 ? 4 : 1);
    }
    const zd = z0 - 0.45;
    for (const sx of [-1, 1]) rope(B, [sx * (hw - 0.12), dy + 0.04, z0 + 0.15], [-sx * 0.75, 0.48, zd], 0.08, 0.008, lv === 0 ? 4 : 3, SLOT.line, lv === 0 ? 7 : 3);
    rope(B, [0, dy + 0.02, z0 + 0.02], [0, 0.47, -T.L / 2 - 2.4 + 0.05], 0.22, 0.011, lv === 0 ? 4 : 3, SLOT.pennant, lv === 0 ? 8 : 3);
  }
  return new Float32Array(B.v);
}

// a shape's levels, nearest first, and its builder
export const SHAPE_KINDS = Object.freeze({ sloop: 'c28', pontoon: 'tritoon' });
export function buildShape(kind, lv, opts = {}) {
  const s = SHAPE_KINDS[kind] ?? kind;
  if (s === 'c28') return buildC28(lv);
  if (s === 'tritoon') return buildTritoon(lv, opts);
  throw new Error(`no shape ${kind}`);
}
export const triangles = (a) => a.length / VF / 3;
