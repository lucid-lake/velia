// The lofted planing hull and the moulded shapes every small boat by code shares (render/runaboutMesh.js, render/mooredCraftMesh.js's
// sloop, render/smallCraftMesh.js's jet ski): the hull's plan and sections, its loft at a level of detail, a superellipse ring and a
// rounded cushion. Pure: plain arrays through render/tourBoatMesh.js's builder, no GPU.
// Frame (every boat's): x starboard, y up from her waterline, z aft (the bow at −z), metres; u runs 0 at the stem to 1 at the transom.

// The material slots of the small boats' pipelines (render/smallCraft.js, render/mooredCraft.js): one table, so a part keeps its
// slot whichever pipeline draws it. The figures' slots (rider to glove) duck with Tessie's splash; the moored-only parts (fender to
// bootTube) are shown or folded away per instance (render/runaboutShade.js).
export const BOAT_SLOT = Object.freeze({
  hull: 0, deck: 1, glass: 2, seat: 3, seatDark: 4, dark: 5, metal: 6, mat: 7, hood: 8, liner: 9,
  rider: 10, skin: 11, vest: 12, hair: 13, trunks: 14, helmet: 15, glove: 16,
  canvas: 17, spar: 18, sail: 19, stay: 20, ball: 21, tube: 22,
  stripe: 23, fender: 24, line: 25, pennant: 26, bimini: 27, boot: 28, cowl: 29, leg: 30, prop: 31, lensR: 32, lensG: 33, lensW: 34, biminiTube: 35, bootTube: 36,
});

// a hull's shape (H): length L, beam B, the sheer (ys) rising to the bow (sheerBow over sheerRun), the keel with its forefoot rising
// forward, the deadrise (deg) from the transom's to the entry's, the chine's half-width (a share of the sheer's) and its own fuller-aft
// entry (the topsides flare out above it at the bow), the stem's rake (m aft per m down at the stem), the chine's round (m), the deck's
// crown (m); optional: cove [d0, d1] (a stripe band d0 to d1 m under the sheer, its own slot), strakes (true: two lifting strakes)
export function hullAt(H, u) {
  u = Math.max(0, Math.min(1, u));
  const half = H.B / 2;
  const hb = half * (u < H.entry ? Math.sin((u / H.entry) * Math.PI / 2) ** 0.85 : 1 - 0.05 * ((u - H.entry) / (1 - H.entry)));
  const ys = H.sheer + (u < H.sheerRun ? H.sheerBow * (1 - u / H.sheerRun) ** 1.8 : -0.05 * (u - H.sheerRun) / (1 - H.sheerRun));
  const yk = H.keel + (u < H.footRun ? H.forefoot * (1 - u / H.footRun) ** 2 : 0);
  const xc = half * H.chine * (u < H.chineEntry ? Math.sin((u / H.chineEntry) * Math.PI / 2) ** 1.1 : 1 - 0.05 * ((u - H.chineEntry) / (1 - H.chineEntry)));
  const dr = (H.deadrise + (H.deadriseBow - H.deadrise) * Math.max(0, 1 - u / 0.65) ** 1.5) * Math.PI / 180;
  return { hb, ys, yk, yc: Math.min(ys - 0.12 * (hb / half), yk + xc * Math.tan(dr)), xc };
}
export const zAt = (H, u) => -H.L / 2 + u * H.L;
export const uAt = (H, z) => (z + H.L / 2) / H.L;

// a side's section at u (sx −1 port, +1 starboard) at a detail (2: the flared topsides, the cove stripe's edges, the chine's round and
// two lifting strakes; 1: the stripe's edges, a hard chine, one bottom point; 0: sheer, chine, keel), and the slot of each segment
// between its points. The stem is raked: the lower points drawn aft near the bow, so the stem leans forward from the forefoot.
function section(H, u, sx, detail) {
  const s = hullAt(H, u), z0 = zAt(H, u), w = Math.max(0, 1 - u / 0.3) ** 2;
  const P = (x, y) => [sx * x, y, z0 + H.rake * (s.ys - y) * w];
  if (detail === 0) return { pts: [P(s.hb, s.ys), P(s.xc, s.yc), P(0, s.yk)], slots: [BOAT_SLOT.hull, BOAT_SLOT.hull] };
  const C = [s.xc, s.yc], toS = [s.hb - s.xc, s.ys - s.yc], toK = [-s.xc, s.yk - s.yc];
  const lS = Math.hypot(...toS) || 1, lK = Math.hypot(...toK) || 1, r = Math.min(H.round, 0.3 * lS, 0.3 * lK);
  const cu = [C[0] + toS[0] / lS * r, C[1] + toS[1] / lS * r], cl = [C[0] + toK[0] / lK * r, C[1] + toK[1] / lK * r];
  // the topsides flared: bowed out between the sheer and the chine (more forward, where the bow flares), so they turn in the light
  const fl = detail === 2 ? 0.03 + 0.05 * Math.max(0, 1 - u / 0.45) : 0.02, F = (t) => [s.hb + (cu[0] - s.hb) * t + fl * Math.sin(Math.PI * t), s.ys + (cu[1] - s.ys) * t];
  const h = Math.max(0.05, s.ys - cu[1]), cove = H.cove ?? [0.12, 0.22];
  const tc0 = Math.min(0.8, Math.max(0.1, cove[0] / h)), tc1 = Math.min(0.9, Math.max(tc0 + 0.02, cove[1] / h));
  const st = H.cove ? BOAT_SLOT.stripe : BOAT_SLOT.hull;   // the cove band's slot where the hull has one
  const ts = detail === 2 ? [0, 0.07, tc0, tc1, tc1 + (1 - tc1) * 0.4, tc1 + (1 - tc1) * 0.75, 1] : [0, tc0, tc1, tc1 + (1 - tc1) * 0.5, 1];
  const top = ts.map((t) => P(...F(t))), tSlots = ts.slice(1).map((_, k) => (ts[k] === tc0 ? st : BOAT_SLOT.hull));
  const K = [0, s.yk], L = (f) => [cl[0] + (K[0] - cl[0]) * f, cl[1] + (K[1] - cl[1]) * f];
  if (detail === 1) return { pts: [...top, P(...cl), P(...L(0.5)), P(0, s.yk)], slots: [...tSlots, BOAT_SLOT.hull, BOAT_SLOT.hull, BOAT_SLOT.hull] };
  const cm = [C[0] * 0.45 + (cu[0] + cl[0]) / 2 * 0.55, C[1] * 0.45 + (cu[1] + cl[1]) / 2 * 0.55];
  // the lifting strakes: a step out and down from the bottom (2 cm) at a third and two thirds of the way to the keel
  const out = [-(K[1] - cl[1]) / (lK || 1), (K[0] - cl[0]) / (lK || 1)], dn = out[1] > 0 ? [-out[0], -out[1]] : out;
  const bottom = [];
  if (H.strakes) for (const f of [0.34, 0.66]) { const a = L(f), c = L(f + 0.05); bottom.push(a, [a[0] + dn[0] * 0.02 + (c[0] - a[0]) * 0.2, a[1] + dn[1] * 0.02 + (c[1] - a[1]) * 0.2], c); }
  else bottom.push(L(0.33), L(0.5), L(0.66));
  const pts = [...top, P(...cm), P(...cl), ...bottom.map((p) => P(...p)), P(0, s.yk)];
  return { pts, slots: [...tSlots, ...Array(pts.length - top.length).fill(BOAT_SLOT.hull)] };
}

// the liner's inset from the sheer at u for a well of depth and cap (m): the wall stands inside the hull's skin all the way down to the
// sole (the topsides tuck in below the sheer, more so forward), as hull() builds it
export function linerInset(H, u, depth, cap) {
  const pts = section(H, u, 1, 2).pts;
  return Math.max(cap, Math.abs(pts[0][0]) - skinX(pts, pts[0][1] - depth) + 0.05);
}
// a section's half width at height y (its points from the sheer down)
function skinX(pts, y) { for (let j = 0; j < pts.length - 1; j++) { const a = pts[j], b = pts[j + 1]; if ((a[1] - y) * (b[1] - y) <= 0) { const t = (y - a[1]) / ((b[1] - a[1]) || 1e-6); return Math.abs(a[0] + (b[0] - a[0]) * t); } } return Math.abs(pts[pts.length - 1][0]); }

// the hull's waterplane: n + 1 stations from the stem to the transom, each [z, half-beam, sheer height] where her skin crosses her
// waterline (y 0; the stem's rake moves the bow's crossing aft); a half-beam 0 where the keel is over the water
export function waterplane(H, n = 16) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const u = i / n, pts = section(H, u, 1, 2).pts, ys = hullAt(H, u).ys;
    for (let j = 0; j < pts.length - 1; j++) { const a = pts[j], b = pts[j + 1]; if (a[1] >= 0 && b[1] < 0) { const t = a[1] / ((a[1] - b[1]) || 1e-6); return [a[2] + (b[2] - a[2]) * t, Math.abs(a[0] + (b[0] - a[0]) * t), ys]; } }
    return [zAt(H, u), 0, ys];
  });
}

// the hull at a detail (2, 1 or 0) with n rows from the stem to the transom: each side a smooth sheet (sharp at the keel and the sheer),
// the cove band in its own slot; the deck between the sheers (crowned), the wells (each { u0, u1, depth, cap }: a gunwale cap along
// each side, the liner's walls down to the sole, a bulkhead at each end); the rubrail (detail ≥ 1): a dark vinyl rail along each sheer
// with a bright insert; the transom. S: the slots (BOAT_SLOT's hull, deck, liner, dark, metal by default)
export function hull(B, H, { n = 24, detail = 2, wells = [], deck = true, S = BOAT_SLOT } = {}) {
  const us = []; for (let i = 0; i <= n; i++) us.push((i / n) ** 1.15);
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const secs = [-1, 1].map((sx) => us.map((u) => section(H, u, sx, detail)));
  const sides = secs.map((L) => L.map((q) => q.pts)), segSlots = secs[0][0].slots;
  // the port side is the starboard side mirrored in x, which turns its handedness: its quads are wound the other way and its
  // normals negated, so both sides face outboard
  sides.forEach((rows, k) => {
    const R = rows.length, N = rows[0].length, sg = k === 0 ? -1 : 1;
    const nrm = (i, j) => B.norm(cross(sub(rows[Math.min(R - 1, i + 1)][j], rows[Math.max(0, i - 1)][j]), sub(rows[i][Math.min(N - 1, j + 1)], rows[i][Math.max(0, j - 1)])).map((c) => sg * c));
    for (let i = 0; i < R - 1; i++) for (let j = 0; j < N - 1; j++) {
      const sl = segSlots[j] === BOAT_SLOT.stripe ? S.stripe : S.hull;
      const a = rows[i][j], b = rows[i][j + 1], c = rows[i + 1][j + 1], d = rows[i + 1][j];
      if (detail === 0) { if (sg > 0) B.quad(a, d, c, b, sl); else B.quad(a, b, c, d, sl); }   // quad() takes its normal from the winding
      else if (sg > 0) B.squad(a, b, c, d, nrm(i, j), nrm(i, j + 1), nrm(i + 1, j + 1), nrm(i + 1, j), sl);
      else B.squad(a, d, c, b, nrm(i, j), nrm(i + 1, j), nrm(i + 1, j + 1), nrm(i, j + 1), sl);
    }
  });
  const [port, stbd] = sides, R = port.length, N = port[0].length;
  const wellOf = (i) => wells.find((W) => us[i] >= W.u0 && us[i] < W.u1) ?? null;
  const insetAt = (i, W) => Math.max(W.cap, Math.abs(port[i][0][0]) - skinX(port[i], port[i][0][1] - W.depth) + 0.05);
  const crownY = (p) => p[1] + H.crown * Math.abs(p[0]) / (H.B / 2);
  const inner = (p, sx, i, W) => [p[0] - sx * insetAt(Math.min(R - 1, i), W), p[1], p[2]];
  for (let i = 0; deck && i < R - 1; i++) {
    const a0 = port[i][0], a1 = stbd[i][0], b0 = port[i + 1][0], b1 = stbd[i + 1][0], W = detail > 0 ? wellOf(i) : null;
    if (W) {
      const pa = inner(a0, -1, i, W), pb = inner(b0, -1, i + 1, W), sa = inner(a1, 1, i, W), sb = inner(b1, 1, i + 1, W), dn = (p) => [p[0], p[1] - W.depth, p[2]];
      B.quad(a0, pa, pb, b0, S.deck); B.quad(sa, a1, b1, sb, S.deck);
      B.quad(pa, dn(pa), dn(pb), pb, S.liner); B.quad(sa, sb, dn(sb), dn(sa), S.liner);
      B.quad(dn(pa), dn(sa), dn(sb), dn(pb), S.liner);
      continue;
    }
    const ca = [0, crownY(a0), a0[2]], cb = [0, crownY(b0), b0[2]];
    if (detail > 0) { B.quad(a0, ca, cb, b0, S.deck); B.quad(ca, a1, b1, cb, S.deck); } else B.quad(a1, a0, b0, b1, S.deck);
  }
  if (detail > 0) for (const W of wells) for (const i of [us.findIndex((u) => u >= W.u0), us.findIndex((u) => u >= W.u1)]) {
    if (i < 0) continue;
    const Wi = wellOf(Math.min(R - 2, i)) ?? W, pa = inner(port[i][0], -1, i, Wi), sa = inner(stbd[i][0], 1, i, Wi), c = [0, crownY(port[i][0]), pa[2]], f = [0, pa[1] - W.depth, pa[2]];
    B.quad(pa, c, f, [pa[0], pa[1] - W.depth, pa[2]], S.liner); B.quad(c, sa, [sa[0], sa[1] - W.depth, sa[2]], f, S.liner);
  }
  if (detail > 0) for (const rows of sides) {
    const sg = Math.sign(rows[R >> 1][0][0]) || 1, pts = rows.map((r) => [r[0][0] + sg * 0.012, r[0][1] - 0.028, r[0][2]]);
    B.tube(pts, 0.036, detail === 2 ? 5 : 4, S.dark); if (detail === 2) B.tube(pts.map((q) => [q[0] + sg * 0.033, q[1], q[2]]), 0.009, 3, S.metal);
  }
  const tp = port[R - 1], ts = stbd[R - 1], ring = [...tp, ...ts.slice(0, N - 1).reverse()], c = [0, (tp[0][1] + tp[N - 1][1]) / 2, tp[0][2]];
  for (let j = 0; j < ring.length - 1; j++) B.tri(c, ring[j], ring[j + 1], S.hull);
  B.tri(c, ring[ring.length - 1], ring[0], S.hull);
  return { us, port, stbd };
}

// a superellipse ring of half sizes (a, b) in the x-z plane at height y
export const sring = (cx, y, cz, a, b, e = 2.6, n = 16) => Array.from({ length: n }, (_, i) => { const t = i / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [cx + a * Math.sign(c) * Math.abs(c) ** (2 / e), y, cz + b * Math.sign(s) * Math.abs(s) ** (2 / e)]; });
// a cushion or a moulding: a rounded box (half sizes h) about c, its sections superellipses (e: 2 round, larger squarer), lofted along
// z with rounded ends; tilt turns it about x (a backrest); pipe: a welt round its top edge in that slot
export function pillow(B, c, h, slot, { e = 4, n = 16, m = 6, tilt = 0, pipe = null } = {}) {
  const ct = Math.cos(tilt), st = Math.sin(tilt);
  const P = (x, y, z) => [c[0] + x, c[1] + y * ct - z * st, c[2] + y * st + z * ct];
  const se = (t) => Math.sign(t) * Math.abs(t) ** (2 / e);
  const rings = [];
  for (let k = 0; k <= m; k++) {
    const t = -1 + 2 * k / m, f = Math.max(0.02, (1 - Math.abs(t) ** e) ** (1 / e)), z = h[2] * se(Math.sin(t * Math.PI / 2));
    rings.push(Array.from({ length: n }, (_, i) => { const a = (i + 0.5) / n * Math.PI * 2; return P(h[0] * se(Math.cos(a)) * (0.55 + 0.45 * f), h[1] * se(Math.sin(a)) * (0.5 + 0.5 * f), z); }));
  }
  B.loft(rings, slot, { capEnd: true });
  const r0 = rings[0], cc = r0.reduce((m0, p) => [m0[0] + p[0] / n, m0[1] + p[1] / n, m0[2] + p[2] / n], [0, 0, 0]);
  for (let j = 0; j < n; j++) B.tri(cc, r0[(j + 1) % n], r0[j], slot);
  if (pipe != null) B.tube([...Array.from({ length: 11 }, (_, i) => { const a = i / 10 * Math.PI * 2; return P(h[0] * se(Math.cos(a)) * 0.98, h[1] * 0.35, h[2] * se(Math.sin(a)) * 0.98); })], 0.008, 3, pipe);
}
