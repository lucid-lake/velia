// The north shore's two-deck paddle-wheeler (v2/sim/paddleWheeler.js PADDLE_TWO; Tahoe City's row, variant '2deck'): a generic,
// unnamed 19.6 m excursion boat, built by code in the 46 m boat's layout and slots
// (render/paddleWheelerMesh.js), three LODs in one vertex set, each drawn in one call:
//   near  (within LOD_TWO.near): the hull lofted through 28 stations with her sheer rising to a full bow, the rub rail, the main deck's
//         saloon with its window band (open foredeck ahead of it), the top deck over it reaching forward on two posts, the pilot house
//         and saloon forward on the top deck with its window band and roof, the twin stacks either side of it with flared crowns, the
//         signal mast, the stairs from the foredeck, the gangway boom and its ramp, the railings as posts and two rails, the stern
//         flag, and a decorative wheel on each quarter (12 buckets, two rims, spokes) turned with her speed; alongside her pier her
//         fenders over the port rail and her bow and stern lines to the pier (folded away under way)
//   mid   the same massing coarser; the railings as bands (the shader cuts them), the wheels' buckets and one rim
//   far   a few hundred triangles: the hull, the saloon, the top deck, the pilot house, the stacks and a disc for each wheel
// Proportions from photographs of the class on the lake (reference only, nothing traced): the black hull about 1.2 m out of the
// water, the saloon about 2.3 m tall to the top deck at 3.6 m, the pilot house about 2.5 m on it, the stacks' crowns about 9.5 m over
// the water, the wheels about 2.9 m across at four fifths of her length. No name, no lettering.
// Frame (every boat's): x starboard, y up from her waterline, z aft (the bow at −z), metres. The wheels' vertices (slots >= SLOT.wheel)
// turn about their common axle (x through PADDLE_TWO.wheel y, z) in the vertex shader.
import { PADDLE_TWO } from '../sim/paddleWheeler.js';
import { geo, railing, sring, SLOT } from './paddleWheelerMesh.js';

const P = PADDLE_TWO, W = P.wheel;
// m: the near LOD within near, mid within mid (the 46 m boat's bands scaled by her length: 19.6 / 46), far beyond (drawn as far as the
// 46 m boat: DRAW_M); the triangle budget of each (the tests hold every build under it)
export const LOD_TWO = Object.freeze({ near: 140, mid: 700, hyst: 0.06, budget: Object.freeze({ near: 7500, mid: 1600, far: 450 }) });
// her massing (m, her frame)
export const SHAPE_TWO = Object.freeze({
  sheerMid: 1.2, sheerBow: 1.6, sheerStern: 1.28,
  rub: Object.freeze({ y0: 1.02, y1: 1.24 }),
  cabin1: Object.freeze({ a: 2.92, b: 7.05, zc: 2.45, e: 9, y0: 1.24, y1: 3.48, win: Object.freeze([1.95, 3.05]) }),
  deck2: Object.freeze({ a: 3.05, b: 8.15, zc: 1.6, e: 9, y0: 3.48, y1: 3.64 }),
  pilot: Object.freeze({ a: 2.2, b: 2.2, zc: -4.1, e: 7, y0: 3.64, y1: 6.1, win: Object.freeze([4.5, 5.6]) }),
  pilotRoof: Object.freeze({ a: 2.42, b: 2.42, zc: -4.1, e: 7, y0: 6.1, y1: 6.26 }),
  stacks: Object.freeze({ x: 2.62, z: -4.5, y0: 3.64, y1: 9.1, r: 0.24, crown: 0.38, crownH: 0.42 }),
  mast: Object.freeze({ z: -4.4, y0: 6.26, y1: 8.1, r: 0.05 }),
  flag: Object.freeze({ z: 9.55, y0: 3.64, y1: 6.6, w: 1.3, h: 0.8 }),
  posts: Object.freeze({ z: -6.35, x: 2.75 }),
  railH: 1.0,
  // alongside the Lighthouse pier, her port side to it (its face 4.4 m off her middle line, the bull rail's top 1.43 m over the lake):
  // the fenders' z, their foot and top, their radius; her lines (from her rail to the pier's rail) and their sag
  alongside: Object.freeze({ fenders: Object.freeze([-6.2, -3.1, 0, 2.9]), fenderY: Object.freeze([0.3, 1.0]), fenderR: 0.11, sag: 0.22,
    lines: Object.freeze([Object.freeze([Object.freeze([-1.6, 2.0, -8.4]), Object.freeze([-4.45, 1.43, -11.8])]), Object.freeze([Object.freeze([-2.7, 1.4, 9.3]), Object.freeze([-4.45, 1.43, 12.2])])]) }),
});
export const WINDOW_BANDS_TWO = Object.freeze([SHAPE_TWO.cabin1.win, SHAPE_TWO.pilot.win]);
export const RAIL_DECKS_TWO = Object.freeze([SHAPE_TWO.sheerMid, SHAPE_TWO.deck2.y1]);

// the hull's half-beam and sheer along her: a full, barge-like bow (a third of her length to full beam), straight sides, a square stern
const U = (z) => (z - P.bowZ) / (P.transomZ - P.bowZ);
function hullHalfBeamTwo(z) {
  const u = Math.max(0, Math.min(1, U(z))), B = P.hullBeam / 2;
  if (u < 0.32) return B * (0.08 + 0.92 * Math.sin((u / 0.32) * Math.PI / 2) ** 0.62);
  return B;
}
function hullSheerTwo(z) {
  const u = Math.max(0, Math.min(1, U(z))), S = SHAPE_TWO;
  let s = S.sheerMid;
  if (u < 0.4) s += (S.sheerBow - S.sheerMid) * (1 - u / 0.4) ** 2;
  if (u > 0.7) s += (S.sheerStern - S.sheerMid) * ((u - 0.7) / 0.3) ** 2;
  return s;
}

export function buildPaddleTwo({ lod = 'near' } = {}) {
  const G = geo(), { B } = G, S = SHAPE_TWO;
  const near = lod === 'near', far = lod === 'far';
  // --- the hull: two sheets from her sheer to just under the waterline, stations closer at the bow; the foredeck at her sheer; the transom
  const NS = near ? 28 : far ? 6 : 12;
  const zs = Array.from({ length: NS + 1 }, (_, i) => P.bowZ + (P.transomZ - P.bowZ) * (1 - Math.cos(i / NS * Math.PI / 2)) ** 0.8);
  const prof = near ? [1, 0.82, 0.55, 0.25, 0, -0.25] : far ? [1, 0, -0.25] : [1, 0.5, 0, -0.25];
  const sideRows = (sgn) => zs.map((z) => { const b = hullHalfBeamTwo(z), s = hullSheerTwo(z); return prof.map((k) => { const y = k > 0 ? s * k : k; const flare = y > 0 ? 1 + 0.03 * (y / s) : 1 - 0.08 * (-y / 0.25); return [sgn * b * flare, y, z]; }); });
  G.sheet(sideRows(1), SLOT.hull); G.sheet(sideRows(-1), SLOT.hull);
  G.sheet(zs.map((z) => { const b = hullHalfBeamTwo(z) * 1.03, s = hullSheerTwo(z); return [[-b, s, z], [0, s + 0.05, z], [b, s, z]]; }), SLOT.deck);
  { const b = hullHalfBeamTwo(P.transomZ) * 1.03, s = hullSheerTwo(P.transomZ), z = P.transomZ; G.fan([[-b, s, z], [b, s, z], [b * 0.95, -0.25, z], [-b * 0.95, -0.25, z]], SLOT.hull); }
  // the rub rail: a fascia band round her at the sheer (the main deck's edge)
  if (!far) for (const sx of [-1, 1]) G.sheet(zs.map((z) => { const b = hullHalfBeamTwo(z) * 1.03 + 0.06, s = hullSheerTwo(z); return [[sx * b, s - (S.rub.y1 - S.rub.y0), z], [sx * b, s, z]]; }), SLOT.guard);
  // --- the main deck's saloon with its window band, the top deck over it, its forward posts
  const nC = near ? 40 : far ? 12 : 16;
  G.wall(S.cabin1, S.cabin1.y0, S.cabin1.win[0], nC, SLOT.cabin); G.wall(S.cabin1, S.cabin1.win[0], S.cabin1.win[1], nC, SLOT.window); G.wall(S.cabin1, S.cabin1.win[1], S.cabin1.y1, nC, SLOT.cabin);
  G.slab(S.deck2, near ? 48 : far ? 12 : 16, SLOT.deck, SLOT.guard, SLOT.under);
  if (!far) for (const sx of [-1, 1]) B.box(sx * S.posts.x - 0.06, S.sheerMid + 0.1, S.posts.z - 0.06, sx * S.posts.x + 0.06, S.deck2.y0, S.posts.z + 0.06, SLOT.guard, { top: false, bottom: false });
  // --- the pilot house and saloon forward on the top deck, its roof
  const nP = near ? 28 : far ? 8 : 14;
  G.wall(S.pilot, S.pilot.y0, S.pilot.win[0], nP, SLOT.cabin); G.wall(S.pilot, S.pilot.win[0], S.pilot.win[1], nP, SLOT.window); G.wall(S.pilot, S.pilot.win[1], S.pilot.y1, nP, SLOT.cabin);
  G.slab(S.pilotRoof, nP, SLOT.under, SLOT.guard, SLOT.under);
  // --- the twin stacks either side of the pilot house, their flared crowns; the signal mast on the roof
  const sseg = near ? 14 : far ? 5 : 8;
  for (const sx of [-1, 1]) {
    const x = sx * S.stacks.x;
    B.cyl([x, S.stacks.y0, S.stacks.z], [x, S.stacks.y1, S.stacks.z], S.stacks.r, sseg, SLOT.stack, { cap: far });
    if (!far) B.cyl([x, S.stacks.y1, S.stacks.z], [x, S.stacks.y1 + S.stacks.crownH, S.stacks.z], S.stacks.r, sseg, SLOT.crown, { cap: true, r1: S.stacks.crown });
  }
  if (!far) {
    B.cyl([0, S.mast.y0, S.mast.z], [0, S.mast.y1, S.mast.z], S.mast.r, near ? 6 : 4, SLOT.rail, { r1: S.mast.r * 0.6 });
    B.cyl([-0.9, S.mast.y1 - 0.5, S.mast.z], [0.9, S.mast.y1 - 0.5, S.mast.z], 0.035, near ? 5 : 3, SLOT.rail);   // the signal yard
  }
  // --- the wheels on her quarters (turned about the axle in the vertex shader): buckets at the rim, rims, spokes, the hub; each on a
  // short beam from the hull
  const R = W.r, ax = (x, r, t) => [x, W.y + r * Math.sin(t), W.z + r * Math.cos(t)];
  for (const sx of [-1, 1]) {
    const xc = sx * W.x, hw = hullHalfBeamTwo(W.z);
    if (far) { B.cyl([xc - W.halfW, W.y, W.z], [xc + W.halfW, W.y, W.z], R * 0.95, 8, SLOT.wheel, { cap: true }); continue; }
    G.obox([sx * (hw + W.x - W.halfW) / 2 + (sx > 0 ? 0 : 0), W.y, W.z], [Math.abs(W.x - W.halfW - hw) / 2 + 0.05, 0, 0], [0, 0.11, 0], [0, 0, 0.11], SLOT.wheelDark);   // the shaft from the hull
    const NB = W.buckets;
    for (let i = 0; i < NB; i++) {
      const t = i / NB * Math.PI * 2, rd = [0, Math.sin(t), Math.cos(t)], tg = [0, Math.cos(t), -Math.sin(t)], r = R - 0.2;
      G.obox([xc, W.y + rd[1] * r, W.z + rd[2] * r], [W.halfW, 0, 0], [0, rd[1] * 0.2, rd[2] * 0.2], [0, tg[1] * 0.03, tg[2] * 0.03], SLOT.wheel);
    }
    const rseg = near ? 28 : 10;
    for (const x of near ? [xc - W.halfW + 0.03, xc + W.halfW - 0.03] : [xc + sx * (W.halfW - 0.03)]) {
      const ring = Array.from({ length: rseg + 1 }, (_, i) => ax(x, R - 0.4, i / rseg * Math.PI * 2));
      B.tube(ring, near ? 0.04 : 0.06, 4, SLOT.wheel);
      const ns = near ? NB : NB / 2;
      for (let i = 0; i < ns; i++) {
        const t = (i + 0.5) / ns * Math.PI * 2, rd = [0, Math.sin(t), Math.cos(t)], tg = [0, Math.cos(t), -Math.sin(t)], r0 = 0.16, r1 = R - 0.38;
        G.obox([x, W.y + rd[1] * (r0 + r1) / 2, W.z + rd[2] * (r0 + r1) / 2], [0.03, 0, 0], [0, rd[1] * (r1 - r0) / 2, rd[2] * (r1 - r0) / 2], [0, tg[1] * 0.035, tg[2] * 0.035], SLOT.wheel);
      }
    }
    B.cyl([xc - W.halfW - 0.05, W.y, W.z], [xc + W.halfW + 0.05, W.y, W.z], 0.16, near ? 10 : 6, SLOT.wheel, { cap: true });   // the hub
  }
  if (far) return new Float32Array(B.v);
  // --- the railings: the foredeck's (ahead of the saloon, round the bow), the top deck's (all round), the stairs' handrail
  const rn = near ? 56 : 20, zc0 = S.cabin1.zc - S.cabin1.b;
  for (const sx of [-1, 1]) railing(G, zs.filter((z) => z < zc0 + 0.3).map((z) => [sx * (hullHalfBeamTwo(z) * 1.03 - 0.05), hullSheerTwo(z), z]), { lod, closed: false, step: 1.2 });
  railing(G, sring(0, S.deck2.y1, S.deck2.zc, S.deck2.a - 0.05, S.deck2.b - 0.05, S.deck2.e, rn), { lod, step: 1.2 });
  // the stairs from the foredeck to the top deck, up along the saloon's front on her port side (a flight of treads under one stringer pair)
  const st0 = [-1.5, S.sheerMid + 0.05, zc0 - 2.25], st1 = [-1.5, S.deck2.y0, zc0 - 0.1];
  if (near) {
    const n = 11; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = st0[1] + (st1[1] - st0[1]) * t, z = st0[2] + (st1[2] - st0[2]) * t; B.box(-2.05, y - 0.03, z - 0.13, -0.95, y + 0.02, z + 0.13, SLOT.deck); }
    for (const x of [-2.08, -0.92]) G.obox([x, (st0[1] + st1[1]) / 2, (st0[2] + st1[2]) / 2], [0.025, 0, 0], [0, (st1[1] - st0[1]) / 2, (st1[2] - st0[2]) / 2], [0, -0.1, 0.06], SLOT.guard);
    for (const x of [-2.08, -0.92]) B.tube([[x, st0[1] + 0.9, st0[2]], [x, st1[1] + 0.9, st1[2]]], 0.025, 4, SLOT.rail);
  } else G.obox([-1.5, (st0[1] + st1[1]) / 2, (st0[2] + st1[2]) / 2], [0.55, 0, 0], [0, (st1[1] - st0[1]) / 2, (st1[2] - st0[2]) / 2], [0, -0.1, 0.06], SLOT.guard);
  // the gangway boom: a spar from the top deck's front out over the bow, its ramp stowed under it (the operator's photos)
  if (near) {
    // the boom rises forward from the saloon's front to a head over the water ahead of her bow; the ramp hangs from its head to the bow
    const a = [0.6, S.sheerMid + 1.6, S.posts.z + 0.3], b = [0.6, S.sheerBow + 3.9, P.bowZ - 1.4];
    B.cyl(a, b, 0.08, 6, SLOT.rail, { r1: 0.055 });
    const ra = [0.6, S.sheerBow + 0.08, P.bowZ + 1.0], r1 = [0.6, S.sheerBow + 1.25, P.bowZ - 1.3], rc = ra.map((v, i) => (v + r1[i]) / 2), rh = ra.map((v, i) => (r1[i] - v) / 2), rl = Math.hypot(rh[1], rh[2]);
    G.obox(rc, [0.5, 0, 0], rh, [0, -rh[2] / rl * 0.04, rh[1] / rl * 0.04], SLOT.deck);
    B.cyl(b, r1, 0.015, 4, SLOT.rail);   // the ramp's fall from the boom's head
  }
  // --- the sidelights on the pilot house's sides, the masthead and stern lenses (her nav lights: v2/sim/paddleWheeler.js LENS)
  for (const sx of [-1, 1]) B.ball([sx * (S.pilot.a + 0.1), 5.0, -4.9], 0.07, sx > 0 ? SLOT.lensG : SLOT.lensR, near ? 6 : 4);
  B.ball([0, S.mast.y1, S.mast.z - 0.08], 0.08, SLOT.lensW, near ? 6 : 4);
  B.ball([0, S.deck2.y1 + 1.2, P.transomZ - 0.3], 0.08, SLOT.lensW, near ? 6 : 4);
  // --- alongside her pier (drawn only while she lies there: the shader folds them away under way): four fenders hung over her port
  // rail along her side, and her bow and stern lines out to the pier's bull rail, each sagging a little (the pier's face SHAPE_TWO.pier
  // m off her middle line, its rail's top at railY over the lake)
  if (near) {
    const D = S.alongside, xs = -(hullHalfBeamTwo(0) * 1.03 + 0.06 + D.fenderR);
    for (const z of D.fenders) {
      B.cyl([xs, D.fenderY[0], z], [xs, D.fenderY[1], z], D.fenderR, 8, SLOT.fender, { cap: true });
      B.tube([[xs, D.fenderY[1], z], [xs + D.fenderR * 0.6, hullSheerTwo(z) + 0.95, z]], 0.008, 3, SLOT.line);   // its lanyard up to the rail
    }
    for (const [a, b] of D.lines) {
      const pts = Array.from({ length: 7 }, (_, i) => { const t = i / 6; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - D.sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; });
      B.tube(pts, 0.016, 4, SLOT.line);
    }
  }
  // --- the stern flag on its staff (plain, no ensign, no marks: the 46 m boat's)
  const F = S.flag;
  B.cyl([0, F.y0, F.z], [0, F.y1, F.z], 0.035, near ? 6 : 4, SLOT.rail, { r1: 0.025 });
  const NF = near ? 6 : 3, fl = [];
  for (let i = 0; i <= NF; i++) { const t = i / NF, z = F.z + 0.04 + t * F.w, x = Math.sin(t * 5.5) * 0.08 * t; fl.push([[x, F.y1 - 0.06 - F.h, z], [x, F.y1 - 0.06, z]]); }
  G.sheet(fl, SLOT.flag);
  return new Float32Array(B.v);
}

// the LOD for a distance (m), with hysteresis about the last one; lite (a phone, a weak GPU): never the near LOD
export function lodForTwo(d, last = null, { lite = false } = {}) {
  const h = LOD_TWO.hyst, nearM = lite ? -1 : LOD_TWO.near;
  const k = (b, lo) => (last === lo ? b * (1 + h) : last == null ? b : b * (1 - h));
  if (d < k(nearM, 'near')) return 'near';
  if (d < k(LOD_TWO.mid, 'mid')) return 'mid';
  return 'far';
}
