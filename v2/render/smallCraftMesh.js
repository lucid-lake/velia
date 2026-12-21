// The lake's small power craft under way (v2/living/powerTraffic.js), all by code: the runabout (render/runaboutMesh.js's kits that go
// out, the bowrider and the wake boat, with the skipper at the helm and the leg down) at its four levels, and a 3.2 m sit-down jet ski
// with its rider in two (near: a shaped hull, the two-tone deck, the bars, the cushion, the rider; far: a few hundred triangles). Pure:
// plain arrays, no GPU (the tests and render/smallCraft.js build them once), each kind, kit and level drawn in one call for every
// craft of it (instanced). No names, no lettering, no liveries: the hull's colour and its one stripe are the instance's (the region
// row's hull and stripe). The figures' slots (rider to glove) duck in the vertex shader when Tessie splashes them.
// Frame (every boat's): x starboard, y up from her waterline, z aft (the bow at −z), metres. A vertex: position (3), normal (3), the
// material slot (1) (render/tourBoatMesh.js VF).
import { builder, VF } from './tourBoatMesh.js';
import { BOAT_SLOT, pillow } from './loft.js';
import { buildRunabout, RUN_KITS, lodBand, runKey, DIMS as RB_DIMS } from './runaboutMesh.js';
import { buildTritoon, TRITOON } from './boatShapes.js';
import { POWER } from '../living/powerTraffic.js';

export { VF };
export const SLOT = BOAT_SLOT;
export const LOD_M = Object.freeze({ jetski: 200, hyst: 0.08 });       // m: the jet ski's near LOD within this (the runabout's levels: render/runaboutMesh.js)
export const DRAW_M = Object.freeze({ full: Object.freeze({ power: 4000, jetski: 2500 }), lite: Object.freeze({ power: 2000, jetski: 1200 }) });
export const KINDS = Object.freeze(['power', 'jetski']);
// the kits a power craft may go out in: the runabout's under-way kits, the cruiser (the charter: the runabout's cruiser kit, leg down)
// and the pontoon (the rentals and day boats: the tri-toon under way, render/boatShapes.js, at its four levels)
export const CRAFT_KITS = Object.freeze([...RUN_KITS, 'cruiser', 'pontoon']);
// a craft's kit (a power row may name its own: `kit`; the bowrider by default)
// The Tahoe launch uses the same footprint and turning envelope as the
// bowrider. Preserve explicit kits in every region and the shared v1 data.
export function kitOf(row) {
  if (CRAFT_KITS.includes(row?.kit)) return row.kit;
  return row?.id === 'runabout-b' ? 'classic' : 'bowrider';
}
// a kit's length and beam (m)
export const KIT_DIMS = Object.freeze(Object.fromEntries(CRAFT_KITS.map((k) => [k, Object.freeze(k === 'pontoon' ? { L: TRITOON.L, B: TRITOON.B } : { L: RB_DIMS[k].L, B: RB_DIMS[k].B })])));

export function buildCraft(kind, { lod = 'near', kit = 'bowrider' } = {}) {
  const l = typeof lod === 'number' ? lod : +String(lod).slice(1);
  if (kind === 'power' && kit === 'pontoon') return buildTritoon(l, { use: 'run' });
  if (kind === 'power') return buildRunabout(kit, { lod: l, use: 'run' });
  const B = builder();
  jetSki(B, lod === 'near');
  return new Float32Array(B.v);
}

// the jet ski (JET, her frame: the bow at −z): a shaped hull (a pointed bow, a chine, a sponson ledge, the gunwale's tumblehome), the
// two-tone deck (the hood and the seat's pedestal in the row's colour, the footwells' black mat, a grey rear deck), the steering
// column and raised bars with grips and a mirror pair, the cushion with piping, a grab handle, the pump's nozzle, and the rider:
// seated, knees bent, feet in the footwells, hands on the grips, a buoyancy aid and a helmet. near ≈ 2.1 k triangles, far ≈ 300.
export const JET = Object.freeze({ L: POWER.jetski.length, B: POWER.jetski.beam, sponsonY: 0.16, footY: 0.3, seatTop: 0.74, seatZ: 0.32, barY: 1.02, barZ: -0.52, nozzleY: 0.08 });
export function jetAt(u) {
  u = Math.max(0, Math.min(1, u));
  // the plan: a full rounded nose, widest just aft of it, the stern drawn in (a tapered stern); w0: the old plan's share, which sets the
  // V's heights (render/smallCraft.js draws the colour line from the same w0)
  const w0 = u < 0.45 ? Math.sin((u / 0.45) * Math.PI / 2) ** 0.62 : 1 - 0.1 * ((u - 0.45) / 0.55) ** 2;
  // the stern's corners rounded in plan over its last tenth (a moulded ski's, never a square box), the transom 0.7 of the run's width
  const tr = Math.max(0, (u - 0.9) / 0.1);
  const hb = JET.B / 2 * (u < 0.42 ? Math.sin((u / 0.42) * Math.PI / 2) ** 0.55 : 1 - 0.15 * ((u - 0.42) / 0.58) ** 1.6) * (1 - 0.3 * (1 - Math.sqrt(1 - tr * tr)));
  // the sheer sweeping up to the nose, a touch of rise toward the stern deck
  const ys = 0.42 + (u < 0.38 ? 0.24 * (1 - u / 0.38) ** 2 : 0) + 0.035 * Math.min(1, Math.max(0, (u - 0.62) / 0.38)) ** 2;
  const yk = -0.18 + (u < 0.42 ? 0.55 * (1 - u / 0.42) ** 2 : 0.03 * (u - 0.42));   // a long raked forefoot (the stem out of the water)
  const yc = yk + 0.19 * w0;   // a deep V (about 22° at the transom)
  const sp = 0.035 * Math.min(1, Math.max(0, (u - 0.45) / 0.25)) * (1 - Math.min(1, Math.max(0, (u - 0.96) / 0.04)));   // the sponsons, aft
  return { hb, ys, yk, yc, xc: hb * 0.74, ysp: yc + JET.sponsonY * w0, sp };
}
const jz = (u) => -JET.L / 2 + u * JET.L;
function jetSki(B, near) {
  const n = near ? 29 : 6;
  // the hull, each side in three sheets with a crease between them: the topsides (a rounded lip under the gunwale, a slight tumblehome
  // out to the spray rail), the rail's ledge (out over the sponson aft, then back in), the bottom (a chine, a lifting strake, the keel)
  const side = (u, sx) => {
    const q = jetAt(u), z = jz(u), X = (x) => sx * x;
    const P0 = [X(q.hb * 0.9), q.ys + 0.012, z], P1 = [X(q.hb * 0.975), q.ys - 0.014, z], P2 = [X(q.hb + 0.4 * q.sp), (q.ys + q.ysp) / 2 + 0.03, z], P3 = [X(q.hb + q.sp), q.ysp + 0.05, z];
    const P4 = [X(q.hb + q.sp), q.ysp + 0.02, z], P5 = [X(q.hb * 0.95), q.ysp, z];
    const P6 = [X(q.xc), q.yc, z], P7 = [X(q.xc * 0.55), q.yk + (q.yc - q.yk) * 0.5 - 0.012, z], P8 = [0, q.yk, z];
    return [[P0, P1, P2, P3], [P3, P4, P5], [P5, P6, P7, P8]];
  };
  const us = []; for (let i = 0; i <= n; i++) us.push((i / n) ** 1.1);
  if (near) { us.push(0.935, 0.955, 0.975, 0.99); us.sort((a, b) => a - b); }   // the rounded stern's turn
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const sheet = (rows, slot = SLOT.hull) => {
    const R = rows.length, N = rows[0].length;
    const nrm = (i, j) => B.norm(cross(sub(rows[Math.min(R - 1, i + 1)][j], rows[Math.max(0, i - 1)][j]), sub(rows[i][Math.min(N - 1, j + 1)], rows[i][Math.max(0, j - 1)])));
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < N - 1; j++) B.squad(rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j],
      nrm(i, j), nrm(i, j + 1), nrm(i + 1, j + 1), nrm(i + 1, j), slot);
  };
  for (const sx of [-1, 1]) { const S = us.map((u) => side(u, sx)); for (let k = 0; k < 3; k++) sheet(S.map((r) => r[k])); }
  // the transom: a fan from its middle over both sides' outline
  const tp = side(1, -1), ts = side(1, 1), outline = [...tp[0], ...tp[1].slice(1), ...tp[2].slice(1), ...[...ts[2]].reverse().slice(1), ...[...ts[1]].reverse().slice(1), ...[...ts[0]].reverse().slice(1)];
  const tc = [0, (jetAt(1).ys + jetAt(1).yk) / 2, jz(1)];
  for (let j = 0; j < outline.length - 1; j++) B.tri(tc, outline[j], outline[j + 1], SLOT.hull);
  B.tri(tc, outline[outline.length - 1], outline[0], SLOT.hull);
  // the hood: lofted over the bow from the gunwales to a rounded crown that peaks ahead of the bars
  const hood = [], hn = near ? 14 : 3;
  for (let i = 0; i <= hn; i++) {
    const u = 0.02 + 0.36 * i / hn, q = jetAt(u), z = jz(u), top = q.ys + 0.06 + 0.34 * Math.sin(Math.min(1, (i / hn) * 1.15) * Math.PI / 2);
    hood.push([[-q.hb * 0.95, q.ys, z], [-q.hb * 0.8, top - 0.09, z], [-q.hb * 0.45, top - 0.022, z], [0, top, z], [q.hb * 0.45, top - 0.022, z], [q.hb * 0.8, top - 0.09, z], [q.hb * 0.95, q.ys, z]]);
  }
  // Close the short stem between the pointed keel and the first hood ring.
  const tip = [0, jetAt(0).ys + 0.012, jz(0)];
  for (let i = 1; i < hood[0].length; i++) B.tri(tip, hood[0][i - 1], hood[0][i], SLOT.hood);
  {   // smooth across the crown (a moulded hood, not panels): each vertex's normal from its neighbours in the grid
    const HR = hood.length, HN = 7, nh = (i, j) => B.norm(cross(sub(hood[i][Math.min(HN - 1, j + 1)], hood[i][Math.max(0, j - 1)]), sub(hood[Math.min(HR - 1, i + 1)][j], hood[Math.max(0, i - 1)][j])));
    for (let i = 0; i < HR - 1; i++) for (let j = 0; j < HN - 1; j++) B.squad(hood[i][j], hood[i + 1][j], hood[i + 1][j + 1], hood[i][j + 1], nh(i, j), nh(i + 1, j), nh(i + 1, j + 1), nh(i, j + 1), SLOT.hood);
  }
  // the hood's back face down to the pedestal and the footwells' floor
  const hb0 = hood[hood.length - 1], zb = hb0[0][2], zp = zb + 0.1, py = JET.seatTop - 0.14;
  B.quad(hb0[2], hb0[4], [0.21, py, zp], [-0.21, py, zp], SLOT.hood);
  B.quad(hb0[1], hb0[2], [-0.21, py, zp], [-0.5, JET.footY, zp], SLOT.hood); B.quad(hb0[4], hb0[5], [0.5, JET.footY, zp], [0.21, py, zp], SLOT.hood);
  // the pedestal under the seat (the row's colour) between the footwells; the footwells' mat; their outer walls up to the gunwale
  const z1 = jz(0.86), zr = jz(1.0);
  if (near) pillow(B, [0, (JET.footY + py) / 2 + 0.01, (zp + z1) / 2], [0.22, (py - JET.footY) / 2 + 0.01, (z1 - zp) / 2], SLOT.hood, { e: 6, n: 16, m: 6 });   // moulded, its edges rounded
  else B.box(-0.21, JET.footY, zp, 0.21, py, z1, SLOT.hood, { bottom: false });
  for (const sx of [-1, 1]) {
    const a = sx < 0 ? -0.5 : 0.21, b = sx < 0 ? -0.21 : 0.5;
    B.quad([a, JET.footY, zp], [a, JET.footY, z1], [b, JET.footY, z1], [b, JET.footY, zp], SLOT.mat);
    const qf = jetAt(0.5), qr = jetAt(0.86), xf = sx * qf.hb * 0.93, xr = sx * qr.hb * 0.93;
    B.quad([sx * 0.5, JET.footY, zp], [xf, qf.ys, zp], [xr, qr.ys, z1], [sx * 0.5, JET.footY, z1], SLOT.hood);
    const corner = hb0[sx < 0 ? 0 : 6], floor = [sx * 0.5, JET.footY, zp];
    B.tri([xf, qf.ys, zp], corner, floor, SLOT.hood);
    B.tri(corner, hb0[sx < 0 ? 1 : 5], floor, SLOT.hood);
    B.tri([sx * 0.21, py, zp], floor, [sx * 0.21, JET.footY, zp], SLOT.mat);
  }
  // the rear deck (grey non-skid) and its step face down to the footwells
  const qr = jetAt(0.86), qt = jetAt(1.0);
  B.quad([-qr.hb * 0.95, qr.ys, z1], [qr.hb * 0.95, qr.ys, z1], [qt.hb * 0.95, qt.ys, zr], [-qt.hb * 0.95, qt.ys, zr], SLOT.deck);
  B.quad([-0.5, JET.footY, z1], [0.5, JET.footY, z1], [qr.hb * 0.95, qr.ys, z1], [-qr.hb * 0.95, qr.ys, z1], SLOT.hood);
  // the cushion: rounded rings along the pedestal, a pale piping at its foot
  const cs = [], cn = near ? 7 : 2, cm = near ? 8 : 4;
  for (let i = 0; i <= cn; i++) {
    const u = i / cn, z = zp + 0.03 + (z1 - zp - 0.1) * u, end = Math.sin(Math.max(0.2, Math.min(1, Math.min(u, 1 - u) * 6)) * Math.PI / 2);
    const w = 0.2 * end, h = 0.14 * (0.6 + 0.4 * end) + (u < 0.3 ? 0.03 * (1 - u / 0.3) : 0) + 0.06 * Math.min(1, Math.max(0, (u - 0.52) / 0.1)) ** 2 * (0.6 + 0.4 * end);   // a stepped seat: the passenger's part raised
    cs.push(Array.from({ length: cm }, (_, k) => { const a = Math.PI * k / (cm - 1); return [-Math.cos(a) * w, py + Math.sin(a) * h, z]; }));
  }
  sheet(cs, SLOT.seatDark);
  for (const ring of [cs[0], cs[cs.length - 1]]) for (let k = 1; k < cm - 1; k++) B.tri(ring[0], ring[k], ring[k + 1], SLOT.seatDark);
  if (near) for (const sx of [-1, 1]) B.tube(cs.map((r) => [sx * 0.205, py + 0.01, r[0][2]]), 0.012, 4, SLOT.seat);
  const seg = near ? 8 : 3;
  // the grab handle behind the seat; the steering column and the raised bars, the grips, the mirrors on the hood
  B.tube([[-0.16, py, z1 - 0.02], [-0.16, py + 0.16, z1 + 0.04], [0.16, py + 0.16, z1 + 0.04], [0.16, py, z1 - 0.02]], 0.016, near ? 6 : 3, SLOT.dark);
  const colA = [0, jetAt(0.3).ys + 0.36, jz(0.3)], colB = [0, JET.barY - 0.04, JET.barZ + 0.06];
  B.cyl(colA, colB, 0.045, seg, SLOT.dark, { cap: true, r1: 0.04 });
  B.box(-0.07, JET.barY - 0.07, JET.barZ - 0.02, 0.07, JET.barY + 0.01, JET.barZ + 0.1, SLOT.hood);   // the column's cowl over the clamp
  B.tube([[-0.36, JET.barY + 0.03, JET.barZ + 0.02], [-0.16, JET.barY, JET.barZ], [0.16, JET.barY, JET.barZ], [0.36, JET.barY + 0.03, JET.barZ + 0.02]], 0.014, near ? 6 : 3, SLOT.metal);
  for (const sx of [-1, 1]) {
    B.cyl([sx * 0.25, JET.barY + 0.02, JET.barZ + 0.01], [sx * 0.37, JET.barY + 0.03, JET.barZ + 0.02], 0.022, seg, SLOT.seatDark, { cap: true });
    if (near) {
      const m0 = [sx * 0.3, jetAt(0.22).ys + 0.27, jz(0.22)], m1 = [sx * 0.4, m0[1] + 0.1, m0[2] + 0.02];
      B.cyl(m0, m1, 0.008, 4, SLOT.dark);
      B.box(m1[0] - 0.05, m1[1] - 0.03, m1[2] - 0.012, m1[0] + 0.05, m1[1] + 0.03, m1[2] + 0.012, SLOT.dark);
      B.quad([m1[0] - 0.045, m1[1] - 0.025, m1[2] + 0.013], [m1[0] + 0.045, m1[1] - 0.025, m1[2] + 0.013], [m1[0] + 0.045, m1[1] + 0.025, m1[2] + 0.013], [m1[0] - 0.045, m1[1] + 0.025, m1[2] + 0.013], SLOT.glass);
    }
  }
  if (near) {
    const tail = qt.hb * 0.975;
    B.cyl([-tail, qt.ys - 0.011, zr], [tail, qt.ys - 0.011, zr], 0.024, 5, SLOT.dark);
    for (const z of [1.239, 1.311, 1.383, 1.455, 1.527]) {
      const y = qr.ys + (qt.ys - qr.ys) * (z - z1) / (zr - z1);
      B.cyl([-0.318, y, z], [0.318, y, z], 0.009, 4, SLOT.mat);
    }
    // Recessed instrument binnacle, stamped intake ribs, rub strips and a
    // folding boarding step. The rider's own accessories use figure slots.
    B.box(-0.14, 0.812, zb - 0.11, 0.14, 0.88, zb, SLOT.dark);
    B.quad([-0.112, 0.865, zb + 0.003], [0.112, 0.865, zb + 0.003],
      [0.112, 0.815, zb + 0.003], [-0.112, 0.815, zb + 0.003], SLOT.glass);
    for (const sx of [-1, 1]) {
      const rim = [0, 0.032, 0.08, 0.16, 0.25, 0.36, 0.5, 0.65, 0.8, 0.91, 0.97, 0.995, 1].map(u => {
        const q = jetAt(u);
        return [sx * q.hb * 0.975, q.ys - 0.011, jz(u)];
      });
      B.tube(rim, 0.024, 4, SLOT.dark);
      for (let i = 0; i < 4; i++) {
        const z = 0.58 + 0.087 * i;
        B.cyl([sx * 0.222, 0.385, z], [sx * 0.222, 0.52, z + 0.06], 0.017, 4, SLOT.dark);
      }
      B.cyl([sx * 0.236, 0.298, zr], [sx * 0.236, 0.277, zr + 0.09], 0.021, 6, SLOT.metal);
    }
    B.cyl([-0.25, 0.277, zr + 0.09], [0.25, 0.277, zr + 0.09], 0.029, 8, SLOT.mat);
    B.cyl([0, JET.nozzleY, zr + 0.16], [0, JET.nozzleY, zr + 0.164], 0.054, 8, SLOT.dark, { cap: true });
  }
  // the pump's nozzle and its ride plate at the stern
  B.cyl([0, JET.nozzleY, zr - 0.08], [0, JET.nozzleY, zr + 0.16], 0.08, seg, SLOT.metal, { cap: true, r1: 0.065 });
  if (near) B.box(-0.2, -0.02, zr - 0.25, 0.2, 0.0, zr + 0.06, SLOT.metal);
  // the rider: hips on the cushion, knees bent up and out, feet on the mat, the torso leaning to the bars, a buoyancy aid and a helmet
  const hipY = JET.seatTop + 0.04, hipZ = JET.seatZ, lean = 0.42, up = [0, Math.cos(lean), -Math.sin(lean)];
  const T = (h) => [0, hipY + up[1] * h, hipZ + up[2] * h];
  for (const sx of [-1, 1]) {
    const hip = [sx * 0.11, hipY + 0.02, hipZ], knee = [sx * 0.24, hipY + 0.08, hipZ - 0.44], foot = [sx * 0.33, JET.footY + 0.05, hipZ - 0.22];
    B.cyl(hip, knee, 0.088, seg, SLOT.trunks, { r1: 0.07 }); if (near) B.ball(knee, 0.07, SLOT.trunks, 6);
    B.cyl(knee, foot, 0.064, seg, SLOT.skin, { r1: 0.05 });
    if (near) B.box(foot[0] - 0.05, JET.footY, foot[2] - 0.12, foot[0] + 0.05, JET.footY + 0.07, foot[2] + 0.06, SLOT.glove);   // water shoes
  }
  B.cyl(T(0.0), T(0.22), 0.15, seg, SLOT.trunks, { r1: 0.15 });
  B.cyl(T(0.18), T(0.52), 0.185, seg, SLOT.vest, { cap: true, r1: 0.2 });   // the buoyancy aid over the chest
  if (near) for (const h of [0.27, 0.4]) {
    const c = T(h);
    B.tube(Array.from({ length: 9 }, (_, k) => {
      const a = Math.PI * 2 * k / 8;
      return [c[0] + Math.cos(a) * 0.192, c[1], c[2] + Math.sin(a) * 0.192];
    }), 0.012, 3, SLOT.glove);
  }
  B.cyl(T(0.52), T(0.62), 0.06, seg, SLOT.skin);
  const head = T(0.74); if (near) B.ball(head, 0.1, SLOT.skin, 8);
  B.ball([head[0], head[1] + 0.035, head[2] + 0.01], 0.125, SLOT.helmet, near ? 10 : 3);   // the helmet's shell
  if (near) B.box(-0.09, head[1] - 0.02, head[2] - 0.13, 0.09, head[1] + 0.04, head[2] - 0.09, SLOT.glove);   // its visor
  const sh = T(0.48);
  for (const sx of [-1, 1]) {
    const s0 = [sx * 0.21, sh[1], sh[2]], hand = [sx * 0.33, JET.barY + 0.03, JET.barZ + 0.02], el = [sx * 0.3, (s0[1] + hand[1]) / 2 - 0.06, (s0[2] + hand[2]) / 2 + 0.06];
    if (near) B.ball(s0, 0.075, SLOT.vest, 6);
    B.cyl(s0, el, 0.05, seg, SLOT.skin, { r1: 0.045 }); B.cyl(el, hand, 0.042, seg, SLOT.skin, { r1: 0.038 });
    if (near) B.ball(hand, 0.045, SLOT.glove, 6);
  }
}

// The Wednesday photographer's two-handed telephoto. Hull metres, matching
// the seated passenger's grip targets. Only draw it with the close figure.
function pressCamera() {
  const B = builder();
  const lens = t => [.377 + .792*t, 1.389 + .047*t, 1.95 - .611*t];
  B.cyl(lens(-.034), lens(.083), .098, 12, SLOT.dark, { cap: true });
  B.box(.335, 1.305, 1.852, .495, 1.451, 2.009, SLOT.dark);
  for (const [a, b, r, mat] of [
    [.08, .155, .064, SLOT.dark], [.155, .44, .067, SLOT.liner],
    [.19, .232, .071, SLOT.dark], [.335, .37, .071, SLOT.dark],
    [.423, .453, .076, SLOT.liner], [.453, .571, .087, SLOT.dark],
    [.569, .575, .078, SLOT.glass],
  ]) B.cyl(lens(a), lens(b), r, 18, mat, { cap: true });
  return new Float32Array(B.v);
}

// every kind's levels packed in one vertex set: the runabout's kits at L0..L3 (`power:<kit>-L<n>`), the jet ski near and far; kits and
// jetski narrow it (Regatta's committee boat: the cruiser alone, render/raceProps.js)
export function buildCraftMeshes({ kits = CRAFT_KITS, jetski = true, press = false } = {}) {
  const parts = {};
  if (press && kits.includes('wake')) parts.camera = pressCamera();
  for (const kit of kits) for (let l = 0; l < 4; l++) parts[`power:${runKey(kit, l)}`] = buildCraft('power', { lod: l, kit });
  if (jetski) for (const lod of ['near', 'far']) parts[`jetski-${lod}`] = buildCraft('jetski', { lod });
  const total = Object.values(parts).reduce((n, a) => n + a.length, 0), data = new Float32Array(total), runs = {};
  let o = 0;
  for (const [k, a] of Object.entries(parts)) { data.set(a, o); runs[k] = { first: o / VF, count: a.length / VF }; o += a.length; }
  return { data, runs };
}

// a craft's level at d m with hysteresis about the last one: the runabout's band (0..3; noL0: a device that never draws L0), the jet
// ski's 'near' or 'far'
export function lodFor(kind, d, last = null, { noL0 = false } = {}) {
  if (kind === 'power') return lodBand(d, last, { noL0 });
  const b = LOD_M[kind], k = last === 'near' ? b * (1 + LOD_M.hyst) : last == null ? b : b * (1 - LOD_M.hyst);
  return d < k ? 'near' : 'far';
}
// the run key of a craft's level in buildCraftMeshes' set
export const craftKey = (kind, kit, lod) => (kind === 'power' ? `power:${runKey(kit, lod)}` : `jetski-${lod}`);
