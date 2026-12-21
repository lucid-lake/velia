// The other starts' places in the harbour's detail (render/places.js draws them through the harbour's pipeline): Zephyr Cove's
// beach, pier and resort buildings, Tahoe City's marina and Commons Beach, Emerald Bay's piers, each built from its plan (v2/assets/towns/place-*.json,
// tools/v2-places-bake.mjs) with the harbour's own kit (render/harbourMesh.js KIT) and parts. Pure: no DOM, no GPU.
//   A beach group is a family's spot: a beach umbrella (a two-part pole with its tilt joint, eight ribs, the cloth domed over them
//     and scalloped between, a valance, the underside), low sling chairs facing the water, towels lying on the sand's own slope, a
//     cooler; or a 3 m pop-up canopy on four legs over chairs; or towels alone. Real sizes (a 2 m umbrella, a 0.56 m chair, a 1.8 m
//     towel), sun-faded cloth, no two spots alike (the hash), none on a grid.
//   Each prop that stands over the sand leaves its outline for the cast shadow (render/places.js: every outline point slides down
//     the sun's way onto the group's ground plane), since the terrain's sun map is far too coarse for a 2 m umbrella.
//   The pier: a timber deck of planks on stringers and capped bents of log piles with cross braces, bull rails, mooring posts, lamp
//     posts; its head on its own piles with a railing, a ticket shed, benches and a flagpole; a floating dock off its south side
//     down a gangway.
//   Tahoe City's Lighthouse pier: the same timber walk out to an L head along its lake face, the slips' fingers off its shore side.
//   Emerald Bay's piers: the same timber walk alone (a park loading pier, private piers, Vikingsholm's worn one).
//   The marina's docks: OpenStreetMap's own outlines filled as floating decks (boards, a timber waler round the frame, the floats set
//     in under it), guide piles at some fingers' ends and the walkways' corners, the floating breakwater, the fuel dock (a pump island
//     under its canopy, the kiosk, a shed, a walkway to the dock); the waterfront's buildings behind it, each a plan of wings.
//   buildPlace(plan, { tier }) → { origin, V, I, verts, shadowCount (the first indices: what casts into the terrain's sun map),
//     farCount (the first indices drawn beyond PLACE.propsM: the buildings, decks, piles and rails, no beach gear), box, counts,
//     shade (the rental craft's contact shade, render/harbour.js) | null, cast: { V: Float32Array (CAST_FLOATS a vertex: x, height over the
//     plane, z, then the plane a + gx·x + gz·z, from the origin, then the share of the sun it stops), count } }
import { KIT, PART, ROOF, WALL, LAMP, HARBOUR, TIERS, packSink } from './harbourMesh.js';
import { rentalCraft, obox, CRAFT } from './rentalCraft.js';

const { makeSink, box, boxAB, cyl, logPile, floatingDock, gangway, cleat, pedestal, house, railingTimber, patioSet, fuelPump, dressGround, hash, norm3, cross, sub } = KIT;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const PLACE = Object.freeze({ propsM: 1400,   // beyond this the beach gear is not drawn (a 2 m umbrella is under two pixels)
  umbrella: Object.freeze({ R: [0.9, 1.08], H: [1.95, 2.2], joint: 1.25, depth: 0.34, tilt: [0.08, 0.36], sunAz: [165, 250], valance: 0.085 }),
  canopy: Object.freeze({ half: 1.5, eave: 2.02, peak: 0.72, valance: 0.2 }),
  chair: Object.freeze({ w: 0.56 }), towel: Object.freeze({ L: [1.5, 1.85], W: [0.75, 0.95] }) });
// the cloth part's code: bits 0-3 the colour (render/harbour.js CLOTH_HEX), bit 4 every other panel in canvas, bit 5 a towel
export const CLOTH = Object.freeze({ striped: 16, towel: 32, canvas: 1, popTop: 11 });
export const CAST_FLOATS = 7;   // a cast vertex: x, the height over the plane, z, the plane (a, gx, gz), the sun it stops
const PATCH_M = 3;   // a group's sand patch: nine heights on this grid (tools/v2-places-bake.mjs PATCH)
const UMBRELLA_COLOURS = [0, 0, 5, 2, 3, 4, 5, 6, 7, 9, 12, 15, 8, 10], CANOPY_COLOURS = [11, 0, 3, 8, 15, 10, 0, 14], TOWEL_COLOURS = [0, 2, 4, 6, 9, 10, 12, 13, 14, 15, 1, 8, 3, 10], CHAIR_COLOURS = [0, 2, 3, 4, 6, 8, 10, 12];
const COOLERS = [3, 2, 4, 3, 5, 4];   // the hull part's colours (render/harbour.js CRAFT_HEX): teal, red, an old white, olive

// the cast shadows' sink: a triangle per outline piece, each vertex its height over its group's ground plane
function makeCast(ox, oz) {
  const V = [];
  let G = null;
  return { V, set(g) { G = g; },
    plane(x, z) { return G ? G.g + G.gx * (x - G.cx) + G.gz * (z - G.cz) : 0; },
    // the sand's height at (x, z): the group's patch (nine heights on a PATCH_M grid, bilinear, held at its edge), else its plane
    y(x, z) {
      if (!G?.h) return this.plane(x, z);
      const fx = Math.min(1.999, Math.max(0, (x - G.cx) / PATCH_M + 1)), fz = Math.min(1.999, Math.max(0, (z - G.cz) / PATCH_M + 1)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, H = (a, b) => G.h[b * 3 + a] / 100;
      return (H(i, j) * (1 - u) + H(i + 1, j) * u) * (1 - v) + (H(i, j + 1) * (1 - u) + H(i + 1, j + 1) * u) * v;
    },
    // w: how much of the sun each vertex stops (1 a solid thing, less under cloth, 0 at a feathered rim)
    tri(a, b, c, w = [1, 1, 1]) { if (!G) return; const A = G.g - G.gx * (G.cx - ox) - G.gz * (G.cz - oz); [a, b, c].forEach((p, i) => V.push(p[0] - ox, Math.max(0, p[1] - this.plane(p[0], p[2])), p[2] - oz, A, G.gx, G.gz, w[i])); },
    quad(a, b, c, d, w = 1) { this.tri(a, b, c, [w, w, w]); this.tri(a, c, d, [w, w, w]); },
    // a canopy's outline (an apex and its rim): the cloth's shade, and a soft rim feathered out by `soft` m
    fan(apex, rim, w, soft = 0.09) {
      const n = rim.length, out = rim.map((p) => { const d = [p[0] - apex[0], 0, p[2] - apex[2]], l = Math.hypot(d[0], d[2]) || 1; return [p[0] + d[0] / l * soft, p[1], p[2] + d[2] / l * soft]; });
      for (let j = 0; j < n; j++) { const k = (j + 1) % n; this.tri(apex, rim[j], rim[k], [w, w, w]); this.tri(rim[j], out[j], out[k], [w, 0, 0]); this.tri(rim[j], out[k], rim[k], [w, 0, w]); }
    } };
}
// a thin square bar from a to b (world), half thickness r
function stick(S, a, b, r, part, code = 0) {
  const d = sub(b, a), L = Math.hypot(...d);
  if (L < 1e-4) return;
  const f = [d[0] / L, d[1] / L, d[2] / L], u = norm3(cross(Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], f)), rr = cross(f, u);
  obox(S, { o: mul(add(a, b), 0.5), f, u: cross(rr, f), r: rr }, [0, 0, 0], L / 2, r, r, { top: part, bottom: part, side: part, end: part }, code);
}
// cloth between four points, seen from both sides (the far side a little darker: its own shade)
function cloth(S, q, code, uv, away = null, aoBack = 0.62) {
  let g = cross(sub(q[1], q[0]), sub(q[3], q[0]));
  if (Math.hypot(...g) < 1e-9) g = cross(sub(q[1], q[0]), sub(q[2], q[0]));   // a quad closed to a triangle at the apex
  if (Math.hypot(...g) < 1e-9) g = cross(sub(q[2], q[1]), sub(q[3], q[1]));
  let n = norm3(g);
  if (away && dot(n, sub(q[0], away)) < 0) n = mul(n, -1); else if (!away && n[1] < 0) n = mul(n, -1);
  S.quad(q, n, PART.cloth, uv, undefined, code);
  const m = mul(n, -1), b = q.map((p) => add(p, mul(m, 0.004)));
  S.quad([b[0], b[3], b[2], b[1]], m, PART.cloth, [uv[0], uv[3], uv[2], uv[1]], [aoBack, aoBack, aoBack, aoBack], code);
}
// a tent of cloth from an apex down to a rim (a closed loop of points): rings between them, the cloth lifted (bulge > 0: an umbrella's
// dome over its ribs) or sagging (bulge < 0) along the axis; a valance hanging from the rim; panel(j): the rim point's panel coordinate
function tent(S, apex, rim, axis, { rings = 3, bulge = 0, code = 0, valance = 0, panel = (j) => j, inside }) {
  const n = rim.length, R = [];
  for (let k = 0; k <= rings; k++) {
    const t = k / rings, row = [];
    for (let j = 0; j <= n; j++) { const p = rim[j % n]; row.push(add(add(apex, mul(sub(p, apex), t)), mul(axis, bulge * 4 * t * (1 - t) * (1 - 0.35 * t)))); }
    R.push(row);
  }
  for (let k = 0; k < rings; k++) for (let j = 0; j < n; j++) {
    const t0 = k / rings, t1 = (k + 1) / rings, u0 = panel(j), u1 = panel(j + 1);
    cloth(S, [R[k][j], R[k + 1][j], R[k + 1][j + 1], R[k][j + 1]], code, [[u0, t0], [u0, t1], [u1, t1], [u1, t0]], inside);
  }
  if (valance > 0) for (let j = 0; j < n; j++) {
    const a = rim[j], b = rim[(j + 1) % n], u0 = panel(j), u1 = panel(j + 1);
    cloth(S, [add(a, mul(axis, -valance)), add(b, mul(axis, -valance)), b, a], code, [[u0, 0.99], [u1, 0.99], [u1, 0.9], [u0, 0.9]], inside, 0.7);
  }
}

// a beach umbrella at base (on the sand): o { R, H, az (rad: where it leans), tilt (rad), code, pole (the tube's code), full }
function umbrella(S, C, base, o) {
  const U = PLACE.umbrella, ax = [Math.sin(o.tilt) * Math.cos(o.az), Math.cos(o.tilt), Math.sin(o.tilt) * Math.sin(o.az)];
  const joint = add(base, [0, U.joint, 0]), hub = add(joint, mul(ax, o.H - U.joint));
  stick(S, add(base, [0, -0.3, 0]), joint, 0.017, PART.tube, o.pole);
  stick(S, joint, add(hub, mul(ax, 0.07)), 0.014, PART.tube, o.pole);
  stick(S, add(joint, [0, -0.05, 0]), add(joint, mul(ax, 0.07)), 0.022, PART.tube, 3);   // the tilt joint's collar
  const b1 = norm3(cross(ax, Math.abs(ax[0]) > 0.8 ? [0, 0, 1] : [1, 0, 0])), b2 = cross(ax, b1), ribs = 8, per = o.full ? 2 : 1, n = ribs * per, depth = o.R * U.depth, rim = [];
  for (let j = 0; j < n; j++) {
    const a = (j / n) * Math.PI * 2, mid = per === 2 && j % 2 === 1, rr = o.R * (mid ? 0.952 : 1), lift = mid ? 0.022 : 0;   // the cloth pulls in and up between two ribs
    rim.push(add(add(hub, mul(add(mul(b1, Math.cos(a)), mul(b2, Math.sin(a))), rr)), mul(ax, lift - depth)));
  }
  tent(S, hub, rim, ax, { rings: o.full ? 3 : 2, bulge: o.R * 0.085, code: o.code, valance: o.full ? U.valance : 0, panel: (j) => j / per, inside: add(hub, mul(ax, -depth * 1.4)) });
  stick(S, hub, add(hub, mul(ax, 0.1)), 0.02, PART.tube, 3);   // the finial
  C.fan(hub, rim, 0.8);
  { const d = norm3([ax[2], 0, -ax[0] + 1e-4]), w = 0.03; C.quad(add(base, mul(d, w)), add(base, mul(d, -w)), add(hub, mul(d, -w)), add(hub, mul(d, w))); }   // the pole's own thin shadow
  return hub;
}
// a 3 m pop-up shade canopy: four legs, the eave's bars, a peaked cloth top that sags a little between its corners, a valance
function popUp(S, C, base, yaw, code, full) {
  const K = PLACE.canopy, c = Math.cos(yaw), s = Math.sin(yaw), up = [0, 1, 0];
  const at = (u, v, y) => [base[0] + u * c - v * s, C.y(base[0] + u * c - v * s, base[2] + u * s + v * c) + y, base[2] + u * s + v * c];
  const top = Math.max(...[[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => at(a * K.half, b * K.half, 0)[1])) + K.eave;   // the frame stands level: the legs take the slope
  const P = (u, v, y) => { const p = at(u, v, 0); return [p[0], top + y, p[2]]; };
  const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const [a, b] of corners) { const g = at(a * K.half, b * K.half, -0.06); stick(S, g, P(a * K.half, b * K.half, 0), 0.016, PART.tube, 2); }
  for (let i = 0; i < 4; i++) { const [a0, b0] = corners[i], [a1, b1] = corners[(i + 1) % 4]; stick(S, P(a0 * K.half, b0 * K.half, -0.02), P(a1 * K.half, b1 * K.half, -0.02), 0.012, PART.tube, 2); }
  const rim = [];
  for (let i = 0; i < 4; i++) { const [a0, b0] = corners[i], [a1, b1] = corners[(i + 1) % 4]; rim.push(P(a0 * K.half, b0 * K.half, 0)); if (full) rim.push(P((a0 + a1) / 2 * K.half, (b0 + b1) / 2 * K.half, -0.035)); }
  const apex = P(0, 0, K.peak);
  tent(S, apex, rim, up, { rings: full ? 3 : 1, bulge: -0.035, code, valance: K.valance, panel: (j) => j / (full ? 2 : 1), inside: P(0, 0, -0.5) });
  if (full) stick(S, P(0, 0, K.peak - 0.02), P(0, 0, 0.02), 0.012, PART.tube, 2);   // the centre pole of the scissor frame
  C.fan(apex, rim, 0.78, 0.12);
}
// a low sling beach chair at (x, z) facing f (unit [x, z]): an aluminium frame, hardwood arms, the sling from the front bar down
// to the seat's low point and up the reclined back
function chair(S, C, x, z, f, code, full) {
  const r = [-f[1], f[0]], hw = PLACE.chair.w / 2, y0 = C.y(x, z);
  const P = (a, sd, h) => [x + f[0] * a + r[0] * sd, y0 + h, z + f[1] * a + r[1] * sd];
  const front = [0.2, 0.31], low = [-0.2, 0.19], backTop = [-0.5, 0.76];
  if (full) for (const sd of [-hw, hw]) {
    stick(S, P(0.26, sd, -0.02), P(backTop[0], sd, backTop[1]), 0.011, PART.tube, 0);
    stick(S, P(-0.36, sd, -0.02), P(front[0], sd, front[1]), 0.011, PART.tube, 0);
    stick(S, P(-0.36, sd, 0.47), P(0.18, sd, 0.45), 0.016, PART.tube, 1);   // the arm
    stick(S, P(0.14, sd, 0.26), P(0.14, sd, 0.45), 0.009, PART.tube, 0);
  }
  if (full) { stick(S, P(front[0], -hw, front[1]), P(front[0], hw, front[1]), 0.011, PART.tube, 0); stick(S, P(backTop[0], -hw, backTop[1]), P(backTop[0], hw, backTop[1]), 0.011, PART.tube, 0); }
  const sw = hw - 0.02, uv = (a) => [[0, a], [sw * 2 / 0.14, a], [sw * 2 / 0.14, a], [0, a]];
  cloth(S, [P(front[0], -sw, front[1]), P(front[0], sw, front[1]), P(low[0], sw, low[1]), P(low[0], -sw, low[1])], code, uv(0.4));
  cloth(S, [P(low[0], -sw, low[1]), P(low[0], sw, low[1]), P(backTop[0], sw, backTop[1]), P(backTop[0], -sw, backTop[1])], code, uv(0.5), P(-2, 0, 0.5));
  C.quad(P(front[0], -hw, front[1]), P(front[0], hw, front[1]), P(backTop[0], hw, backTop[1]), P(backTop[0], -hw, backTop[1]));
}
// a towel lying on the sand's slope as it was dropped: 2 cm of terry with a soft ridge or two across it where it was shaken out, one
// corner folded back over itself on some, a third of them kicked into a loose heap at one end; centre (x, z), its length along d.
// Its normals are the rumple's own (a flat normal reads as a painted tile).
function towel(S, C, x, z, d, L, W, code, seed, full = true) {
  const r = [-d[1], d[0]], nu = full ? 6 : 4, nv = full ? 3 : 2, k = [], hs = (q) => hash(seed, q, 31);
  const ra = (hs(1) - 0.5) * 1.8, rc = Math.cos(ra), rs = Math.sin(ra), ro = (hs(2) - 0.5) * L * 0.5, rh = 0.03 + 0.05 * hs(3);
  const fold = hs(4) < 0.45 ? 0.2 + 0.22 * hs(5) : 0, fu = hs(6) < 0.5 ? -1 : 1, fv = hs(7) < 0.5 ? -1 : 1;   // the folded corner's reach along its diagonal
  const heap = hs(8) < 0.3 ? 0.35 + 0.25 * hs(9) : 0;   // the share of its length bunched up at the far end
  const at = (i, j) => {
    let u = (i / nu - 0.5) * L, v = (j / nv - 0.5) * W, y = 0.02;
    const t = u * rc + v * rs - ro; y += rh * Math.exp(-t * t / 0.018) + 0.016 * Math.sin(u * 7.3 + seed) * Math.sin(v * 9.1 + seed * 1.7);
    if (heap) { const q = Math.max(0, (u / L + 0.5 - (1 - heap)) / heap); u -= q * q * heap * L * 0.55; y += 0.11 * Math.sin(Math.min(1, q) * Math.PI) * (0.6 + 0.4 * Math.sin(v * 11 + seed)) + 0.05 * q; }
    if (fold) { const cu = fu * L / 2, cv = fv * W / 2, e = [-fu * Math.SQRT1_2, -fv * Math.SQRT1_2], dist = (u - cu) * e[0] + (v - cv) * e[1]; if (dist < fold) { const over = 2 * (fold - dist); u += e[0] * over; v += e[1] * over; y += 0.022 + 0.03 * Math.min(1, over / 0.1); } }
    const px = x + d[0] * u + r[0] * v, pz = z + d[1] * u + r[1] * v;
    return [px, C.y(px, pz) + y, pz];
  };
  const P = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(at(i, j));
  const Q = (i, j) => P[Math.max(0, Math.min(nv, j)) * (nu + 1) + Math.max(0, Math.min(nu, i))];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const a = Q(i - 1, j), b = Q(i + 1, j), c = Q(i, j - 1), e = Q(i, j + 1); let n = cross([e[0] - c[0], e[1] - c[1], e[2] - c[2]], [b[0] - a[0], b[1] - a[1], b[2] - a[2]]); if (n[1] < 0) n = mul(n, -1);
    const edge = i === 0 || i === nu || j === 0 || j === nv ? 0.82 : 1, p = Q(i, j);
    k.push(S.vert(p, norm3(n), PART.cloth, edge * (0.8 + 0.2 * Math.min(1, (p[1] - C.y(p[0], p[2])) / 0.06)), code | CLOTH.towel, (i / nu) * L, (j / nv) * W));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, n = [0, 1, 0]; S.tri(k[a], k[a + nu + 1], k[a + nu + 2], n); S.tri(k[a], k[a + nu + 2], k[a + 1], n); }
  // its hem: the edge turned down to the sand (the towel has a thickness, and a dark line where it meets the ground)
  const hem = (a, b, n) => { const q = [[a[0], C.y(a[0], a[2]) - 0.01, a[2]], [b[0], C.y(b[0], b[2]) - 0.01, b[2]], b, a]; S.quad(q, n, PART.cloth, [[0, 0], [0.3, 0], [0.3, 0.02], [0, 0.02]], [0.35, 0.35, 0.8, 0.8], code | CLOTH.towel); };
  for (let i = 0; i < nu; i++) { hem(Q(i, 0), Q(i + 1, 0), [-r[0], 0.3, -r[1]]); hem(Q(i + 1, nv), Q(i, nv), [r[0], 0.3, r[1]]); }
  for (let j = 0; j < nv; j++) { hem(Q(0, j + 1), Q(0, j), [-d[0], 0.3, -d[1]]); hem(Q(nu, j), Q(nu, j + 1), [d[0], 0.3, d[1]]); }
}
// a cooler on the sand: a moulded body, a paler lid, its handles' recess a dark band
function cooler(S, C, x, z, d, colour) {
  const y = C.y(x, z) - 0.02, e = [d[0], d[1]];
  box(S, x, z, y, y + 0.33, e, 0.31, 0.18, { top: null, side: PART.hull, end: PART.hull }, { code: colour, ao: { bottom: 0.6, top: 1 } });
  box(S, x, z, y + 0.33, y + 0.4, e, 0.32, 0.19, { top: PART.tube, side: PART.tube, end: PART.tube }, { code: 4 });
  const P = (a, b, h) => [x + e[0] * a - e[1] * b, y + h, z + e[1] * a + e[0] * b];
  for (const sa of [-1, 1]) { const c = P(sa * 0.318, 0, 0); box(S, c[0], c[2], y + 0.2, y + 0.27, e, 0.012, 0.09, { top: PART.tube, side: PART.tube, end: PART.tube }, { code: 3 }); }   // the swing handles
  box(S, x, z, y + 0.31, y + 0.335, e, 0.322, 0.192, { top: null, side: PART.tube, end: PART.tube }, { code: 3 });   // the lid's gasket line
  C.quad(P(-0.31, -0.18, 0.4), P(0.31, -0.18, 0.4), P(0.31, 0.18, 0.4), P(-0.31, 0.18, 0.4));
}
// a canvas tote standing on the sand by a towel: a soft box of cloth, wider at its mouth, its two straps over the top
function tote(S, C, x, z, d, code) {
  const y = C.y(x, z), r = [-d[1], d[0]], P = (a, b, h) => [x + d[0] * a + r[0] * b, y + h, z + d[1] * a + r[1] * b];
  const foot = [[-0.17, -0.07], [0.17, -0.07], [0.17, 0.07], [-0.17, 0.07]], top = [[-0.22, -0.1], [0.22, -0.1], [0.22, 0.1], [-0.22, 0.1]];
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; cloth(S, [P(...foot[i], 0), P(...foot[j], 0), P(...top[j], 0.3), P(...top[i], 0.3)], code, [[0.2, 0.3], [0.8, 0.3], [0.8, 0.6], [0.2, 0.6]], P(0, 0, 0.15)); }
  for (const b of [-0.1, 0.1]) { stick(S, P(-0.09, b, 0.3), P(-0.05, b * 0.6, 0.42), 0.008, PART.cloth, code); stick(S, P(-0.05, b * 0.6, 0.42), P(0.05, b * 0.6, 0.42), 0.008, PART.cloth, code); stick(S, P(0.05, b * 0.6, 0.42), P(0.09, b, 0.3), 0.008, PART.cloth, code); }
  C.quad(P(...top[0], 0.3), P(...top[1], 0.3), P(...top[2], 0.3), P(...top[3], 0.3));
}

// a beach group: [x, z, ground, slope x, slope z, kind, the lake's bearing, seed]
function group(S, C, G, full, counts) {
  const [x, z, g, gx, gz, kind, lake, seed, patch] = G, h = (k) => hash(seed, k, 77);
  C.set({ g, gx, gz, cx: x, cz: z, h: patch ?? null });
  const f = [Math.cos(lake), Math.sin(lake)], r = [-f[1], f[0]];
  const at = (a, b) => [x + f[0] * a + r[0] * b, z + f[1] * a + r[1] * b];
  const turn = (d, a) => [d[0] * Math.cos(a) - d[1] * Math.sin(a), d[1] * Math.cos(a) + d[0] * Math.sin(a)];
  const pick = (L, k) => L[Math.floor(h(k) * L.length) % L.length];
  const chairs = (n, a0, spread, k0) => { for (let i = 0; i < n; i++) { const o = i - (n - 1) / 2, [cx, cz] = at(a0 - 0.22 * o * o + 0.7 * (h(k0 + i) - 0.5), o * spread * (1 + 0.5 * h(k0 + 3)) + 0.35 * (h(k0 + 5 + i) - 0.5)); chair(S, C, cx, cz, turn(f, -o * 0.28 + (h(k0 + 9 + i) - 0.5) * 0.9), pick(CHAIR_COLOURS, k0 + 13 + i) | (h(k0 + 17 + i) < 0.4 ? CLOTH.striped : 0), full); counts.chairs++; } };
  const towels = (n, a0, b0, k0) => { for (let i = 0; i < n; i++) { const T = PLACE.towel, [tx, tz] = at(a0 + 1.5 * (h(k0 + i) - 0.5), b0 + i * 1.35 * Math.sign(b0 || 1) + 0.6 * (h(k0 + 4 + i) - 0.5)); towel(S, C, tx, tz, turn(f, (h(k0 + 8 + i) - 0.5) * 1.4), T.L[0] + (T.L[1] - T.L[0]) * h(k0 + 12 + i), T.W[0] + (T.W[1] - T.W[0]) * h(k0 + 16 + i), pick(TOWEL_COLOURS, k0 + 20 + i), seed + i, full); counts.towels++; } };
  if (kind === 0) {
    const U = PLACE.umbrella, az = (U.sunAz[0] + (U.sunAz[1] - U.sunAz[0]) * h(1)) * Math.PI / 180;
    umbrella(S, C, [x, g, z], { R: U.R[0] + (U.R[1] - U.R[0]) * h(2), H: U.H[0] + (U.H[1] - U.H[0]) * h(3), az: Math.atan2(-Math.cos(az), Math.sin(az)), tilt: U.tilt[0] + (U.tilt[1] - U.tilt[0]) * h(4),
      code: pick(UMBRELLA_COLOURS, 5) | (h(6) < 0.36 ? CLOTH.striped : 0), pole: h(7) < 0.6 ? 0 : 1, full });
    counts.umbrellas++;
    chairs(h(8) < 0.2 ? 1 : h(8) < 0.88 ? 2 : 3, 0.75, 0.82, 20);
    towels(h(9) < 0.45 ? 1 : 2, -0.2, h(10) < 0.5 ? 1.7 : -1.7, 50);
    if (h(15) < 0.6) { const [bx, bz] = at(-0.5, (h(10) < 0.5 ? 1 : -1) * (0.75 + 0.3 * h(16))); tote(S, C, bx, bz, turn(f, h(17) * 3), pick(TOWEL_COLOURS, 18)); counts.bags++; }
    if (h(11) < 0.55) { const [cx, cz] = at(-0.45, 0.35 - 0.7 * h(12)); cooler(S, C, cx, cz, turn(f, h(13) * 3), pick(COOLERS, 14)); counts.coolers++; }
  } else if (kind === 1) {
    popUp(S, C, [x, g, z], lake + (h(1) - 0.5) * 0.5, pick(CANOPY_COLOURS, 2), full); counts.canopies++;
    chairs(2 + Math.floor(h(3) * 2.99), 0.55, 0.78, 20);
    { const [cx, cz] = at(-0.8, 0.6 - 1.2 * h(12)); cooler(S, C, cx, cz, turn(f, h(13) * 3), pick(COOLERS, 14)); counts.coolers++; }
    towels(1 + Math.floor(h(9) * 1.99), 2.3, 0.4, 50);
  } else {
    towels(2 + Math.floor(h(9) * 2.99), 0, 0.01, 50);
    if (h(15) < 0.75) { const [bx, bz] = at(-1.15, 0.9 + 1.2 * h(16)); tote(S, C, bx, bz, turn(f, h(17) * 3), pick(TOWEL_COLOURS, 18)); counts.bags++; }
    if (h(8) < 0.35) chairs(1, -1.0, 0.8, 20);
    if (h(11) < 0.3) { const [cx, cz] = at(-0.9, -0.9); cooler(S, C, cx, cz, turn(f, h(13) * 3), pick(COOLERS, 14)); counts.coolers++; }
  }
  C.set(null);
}

// ---- Zephyr Cove's pier ----
function pierOf(S, P, T, counts) {
  const e = P.dir, ez = [-e[1], e[0]], hw = P.width / 2, y = P.deckY, Lw = P.len - P.head.along;
  const at = (s, v) => [P.a[0] + e[0] * s + ez[0] * v, P.a[1] + e[1] * s + ez[1] * v];
  const wood = (code) => ({ code });
  // the deck (planks across the walk) and the head (planks along it), a fascia board down each edge
  boxAB(S, at(P.from, 0), at(Lw + 0.05, 0), y - 0.07, y, hw, { top: PART.timber, side: PART.timber, end: PART.timber }, wood(4));
  if (P.ramp) {   // the plank ramp from the deck's landward end down onto the sand, a stringer under each edge
    const a0 = at(P.from, 0), a1 = at(P.from - P.ramp.len, 0), y1 = P.ramp.y + 0.06, L = P.ramp.len, q = (v, yy0, yy1) => [[a0[0] + ez[0] * v, yy0, a0[1] + ez[1] * v], [a1[0] + ez[0] * v, yy1, a1[1] + ez[1] * v]];
    const [l0, l1] = q(-hw + 0.1, y, y1), [r0, r1] = q(hw - 0.1, y, y1), n = norm3([-e[0] * (y - y1), L, -e[1] * (y - y1)]);
    S.quad([l0, r0, r1, l1], n, PART.timber, [[0, -hw], [0, hw], [L, hw], [L, -hw]], undefined, 4);
    for (const sd of [-1, 1]) { const [b0, b1] = q(sd * (hw - 0.1), y - 0.02, y1 - 0.02); S.quad([[b0[0], b0[1] - 0.6, b0[2]], [b1[0], b1[1] - 0.25, b1[2]], b1, b0], [ez[0] * sd, 0, ez[1] * sd], PART.timber, [[0, 0], [L, 0], [L, 0.3], [0, 0.3]], undefined, 5); }
  }
  const H = P.head, hl = H.across / 2, hd = H.along / 2;
  box(S, H.c[0], H.c[1], y - 0.07, y, ez, hl, hd, { top: PART.timber, side: PART.timber, end: PART.timber }, wood(4));
  return () => {
    // the stringers under the deck's edges and its middle; a cap across each bent on its two log piles; a cross brace where the water is deep
    for (const v of [-hw + 0.03, -hw / 2, 0, hw / 2, hw - 0.03]) boxAB(S, at(P.from, v), at(Lw, v), Math.abs(v) > hw - 0.1 ? y - 0.45 : y - 0.37, y - 0.07, Math.abs(v) > hw - 0.1 ? 0.045 : 0.06, { top: null, side: PART.timber, end: PART.timber, bottom: PART.timber }, wood(5));
    { const hat0 = (u, v) => [H.c[0] + ez[0] * u + e[0] * v, H.c[1] + ez[1] * u + e[1] * v];   // the head's rim joists and its stringers
      for (const v of [-hd + 0.04, -hd / 2, 0, hd / 2, hd - 0.04]) boxAB(S, hat0(-hl, v), hat0(hl, v), y - 0.37, y - 0.07, 0.05, { top: null, side: PART.timber, end: PART.timber, bottom: PART.timber }, wood(5));
      for (const u of [-hl + 0.04, hl - 0.04]) boxAB(S, hat0(u, -hd), hat0(u, hd), y - 0.37, y - 0.07, 0.05, { top: null, side: PART.timber, end: PART.timber, bottom: PART.timber }, wood(5)); }
    P.bents.forEach(([s, bed], i) => {
      const post = i % 4 === 2 && s > 12;   // a mooring post: the pile stands outside the deck's edge and rises past it
      // a bent: a 30 cm cap across three log piles (a pair of mooring posts outside the deck's edge at every fourth), X-braced
      // where the water is deep
      boxAB(S, at(s, -hw - (post ? 0.35 : 0.08)), at(s, hw + (post ? 0.35 : 0.08)), y - 0.67, y - 0.37, 0.15, { top: PART.timber, side: PART.timber, end: PART.timber, bottom: PART.timber }, wood(5));
      for (const sd of [-1, 0, 1]) {
        const out = post && sd !== 0, [px, pz] = at(s + 0.22 * (hash(i, sd + 7) - 0.5), sd * (out ? hw + 0.22 : hw - 0.3) + 0.12 * (hash(i, sd + 11) - 0.5)), top = out ? y + 0.85 + 0.2 * hash(i, sd + 3) : y - 0.67;
        logPile(S, px, pz, [bed - 0.4, Math.min(-0.5, bed + 0.1), 0.25, top], 0.22 + 0.04 * hash(i, sd + 17), T.pileSides, 900 + i * 3 + sd, { lean: 0.008, taper: 0.94, ragged: out ? 0.03 : 0, endGrain: out, code: 1 });   // an old pier's piles: weathered silver
        counts.piles++;
      }
      if (bed < -0.9) for (const k of [1, -1]) { const a = at(s + 0.16 * k, k * (hw - 0.3)), b = at(s + 0.16 * k, -k * (hw - 0.3)); stick(S, [a[0], 0.35, a[1]], [b[0], y - 0.72, b[1]], 0.055, PART.timber, 5); }
    });
    // a timber railing down the north side (posts and two rails; the boats lie to the south side's bull rail)
    railingTimber(S, at(P.from + 0.6, hw - 0.3), at(Lw - 0.2, hw - 0.3), y, false);
    // the bull rails: a 14 cm timber along each edge on blocks
    for (const sd of [-1, 1]) {
      boxAB(S, at(P.from + 0.5, sd * (hw - 0.09)), at(Lw, sd * (hw - 0.09)), y + 0.09, y + 0.23, 0.07, { top: PART.timber, side: PART.timber, end: PART.timber, bottom: PART.timber }, wood(3));
      for (let s = P.from + 1; s < Lw; s += 1.8) { const [bx, bz] = at(s, sd * (hw - 0.09)); box(S, bx, bz, y, y + 0.09, e, 0.12, 0.06, { top: null, side: PART.timber, end: PART.timber }, wood(3)); }
    }
    // lamp posts along the walk: a dark steel post, a shaded lantern
    for (let s = 14, k = 0; s < Lw - 6; s += 22, k++) {
      const [lx, lz] = at(s, (k % 2 ? 1 : -1) * (hw - 0.22));
      cyl(S, lx, lz, [y, y + 2.9], 0.038, 6, PART.pole, { code: 1 });
      cyl(S, lx, lz, [y + 2.9, y + 3.12], 0.1, 8, PART.lamp, { code: LAMP.white });
      cyl(S, lx, lz, [y + 3.12, y + 3.17], 0.17, 8, PART.trim, { capPart: PART.trim, rTop: 0.05 });
      counts.lamps++;
    }
    // the head's piles (three rows), the outer row's every other one a mooring post; its railing on the shore side and the ends
    const hat = (u, v) => [H.c[0] + ez[0] * u + e[0] * v, H.c[1] + ez[1] * u + e[1] * v];
    let k = 0;
    for (let u = -hl + 0.6; u <= hl - 0.6 + 1e-6; u += P.bay, k++) for (const v of [-hd + 0.3, 0, hd - 0.3]) {
      const outer = v > 0 && k % 2 === 0, [px, pz] = hat(u, outer ? hd + 0.2 : v), top = outer ? y + 0.9 + 0.15 * hash(k, 9) : y - 0.07;
      logPile(S, px, pz, [H.bed - 0.4, -0.5, 0.25, top], 0.24, T.pileSides, 1200 + k * 3 + Math.round(v), { lean: 0.006, taper: 0.95, ragged: outer ? 0.03 : 0, endGrain: outer, code: 1 });
      counts.piles++;
    }
    const full = T.cleatsPerFinger >= 4, rail = (a, b) => railingTimber(S, a, b, y, full);
    rail(hat(-hl + 0.08, -hd + 0.08), hat(-hw - 0.1, -hd + 0.08)); rail(hat(hw + 0.1, -hd + 0.08), hat(hl - 0.08, -hd + 0.08));
    rail(hat(-hl + 0.08, -hd + 0.08), hat(-hl + 0.08, hd - 0.08)); rail(hat(hl - 0.08, -hd + 0.08), hat(hl - 0.08, hd - 0.08));
    for (const [u0, u1] of [[-hl + 0.3, -3], [3, hl - 0.3]]) boxAB(S, hat(u0, hd - 0.09), hat(u1, hd - 0.09), y + 0.09, y + 0.23, 0.07, { top: PART.timber, side: PART.timber, end: PART.timber, bottom: PART.timber }, wood(3));
    // two benches against the shore-side rail; a flagpole at the north end
    for (const u of [-8.2, -2.6]) { const [bx, bz] = hat(u, -hd + 0.55); box(S, bx, bz, y + 0.4, y + 0.46, ez, 0.85, 0.2, { top: PART.timber, side: PART.timber, end: PART.timber, bottom: PART.timber }, wood(3)); for (const du of [-0.7, 0.7]) { const [qx, qz] = hat(u + du, -hd + 0.55); box(S, qx, qz, y, y + 0.4, ez, 0.04, 0.17, { top: null, side: PART.timber, end: PART.timber }, wood(1)); } }
    // the floating dock off the south side: its gangway down from the walk, its guide piles, cleats along its outer edge
    const F = P.float, fd = { a: F.a, b: F.b, width: F.width, deckY: HARBOUR.freeboard };
    floatingDock(S, fd); counts.docks++;
    { const L = Math.hypot(F.b[0] - F.a[0], F.b[1] - F.a[1]), fe = [(F.b[0] - F.a[0]) / L, (F.b[1] - F.a[1]) / L], fz = [-fe[1], fe[0]];
      const sA = (F.a[0] - P.a[0]) * e[0] + (F.a[1] - P.a[1]) * e[1], g0 = at(sA + 1.2, -hw), g1 = [F.a[0] + fe[0] * 1.2 + fz[0] * 0.2, F.a[1] + fe[1] * 1.2 + fz[1] * 0.2];
      gangway(S, g0, y, g1, HARBOUR.freeboard + 0.05, 1.1, true); counts.gangways++;
      [3, L - 2].forEach((s, i) => { const px = F.a[0] + fe[0] * s + fz[0] * (F.width / 2 + 0.25), pz = F.a[1] + fe[1] * s + fz[1] * (F.width / 2 + 0.25), bed = i ? F.bedB : F.bedA;
        logPile(S, px, pz, [bed - 0.4, -0.5, 0.25, 1.9], HARBOUR.pileR, T.pileSides, 1500 + i, { lean: 0.012, taper: 0.93 }); cyl(S, px, pz, [1.9, 1.95, 2.0], HARBOUR.capR * 0.95, T.pileSides, PART.cap, { capPart: PART.cap, rTop: 0.08 }); counts.piles++; });
      for (let s = 2; s < L; s += 5) { cleat(S, F.a[0] + fe[0] * s - fz[0] * (F.width / 2 - 0.14), HARBOUR.freeboard, F.a[1] + fe[1] * s - fz[1] * (F.width / 2 - 0.14), fe, !full); counts.cleats++; } }
  };
}
// ---- Tahoe City's Lighthouse pier (the plan's lpier: tools/v2-places-bake.mjs lighthousePier) ----
// a timber walk out on capped bents of log piles (two each), stringers under its edges and its middle, a railing down its north side;
// at its end an L head running north-west along the lake face (the north-shore paddle-wheeler lies along it): planks along it on two
// rows of piles, a bull rail on the face and a railing round its far end, cleats on the face; the slips' fingers off its shore side,
// each on its own piles with cleats near the tip. Returns the far part (the framing, piles, rails), as pierOf does.
function lighthousePier(S, P, T, counts, near) {
  const e = P.dir, ez = [-e[1], e[0]], hw = P.width / 2, y = P.deckY, H = P.head, Lw = P.len - H.along;
  const at = (s, v) => [P.a[0] + e[0] * s + ez[0] * v, P.a[1] + e[1] * s + ez[1] * v];
  const hat = (u, w) => [H.face[0] + ez[0] * u - e[0] * w, H.face[1] + ez[1] * u - e[1] * w];   // w: in from the lake face
  const T5 = { top: PART.timber, side: PART.timber, end: PART.timber, bottom: PART.timber }, wood = (code) => ({ code });
  // the decks: the walk's planks across it, the head's and the fingers' along them
  boxAB(S, at(P.from, 0), at(Lw + 0.05, 0), y - 0.07, y, hw, { top: PART.timber, side: PART.timber, end: PART.timber }, wood(4));
  boxAB(S, hat(0, H.along / 2), hat(H.across, H.along / 2), y - 0.07, y, H.along / 2, { top: PART.timber, side: PART.timber, end: PART.timber }, wood(4));
  for (const [u] of H.fingers) boxAB(S, hat(u, H.along - 0.05), hat(u, H.along + H.fingerL), y - 0.07, y, H.fingerW / 2, { top: PART.timber, side: PART.timber, end: PART.timber }, wood(4));
  return () => {
    // the walk's stringers, its bents (a 30 cm cap on two log piles, X-braced where the water is deep)
    for (const v of [-hw + 0.03, 0, hw - 0.03]) boxAB(S, at(P.from, v), at(Lw, v), y - 0.37, y - 0.07, Math.abs(v) > 0.1 ? 0.045 : 0.06, { top: null, side: PART.timber, end: PART.timber, bottom: PART.timber }, wood(5));
    P.bents.forEach(([s, bed], i) => {
      boxAB(S, at(s, -hw - 0.08), at(s, hw + 0.08), y - 0.67, y - 0.37, 0.15, T5, wood(5));
      for (const sd of [-1, 1]) { const [px, pz] = at(s + 0.18 * (hash(i, sd + 7) - 0.5), sd * (hw - 0.25) + 0.1 * (hash(i, sd + 11) - 0.5)); logPile(S, px, pz, [bed - 0.4, Math.min(-0.5, bed + 0.1), 0.25, y - 0.67], 0.2 + 0.04 * hash(i, sd + 17), T.pileSides, 3100 + i * 3 + sd, { lean: 0.008, taper: 0.94, code: 1 }); counts.piles++; }
      if (bed < -0.9) for (const k of [1, -1]) { const a = at(s + 0.14 * k, k * (hw - 0.25)), b = at(s + 0.14 * k, -k * (hw - 0.25)); stick(S, [a[0], 0.35, a[1]], [b[0], y - 0.72, b[1]], 0.05, PART.timber, 5); }
    });
    near.push(() => {
      // Boarding steps and grab rails over the lake edge of the L head.
      // Metal joints and wet rungs break up the long run of timber.
      for (const u of [3.3, H.across - 3.3]) {
        const rung = (x, h) => { const [px,pz] = hat(x,-.26); return [px,h,pz]; };
        for (const side of [-.245,.245]) {
          const x = u + side, [px,pz] = hat(x,.14);
          stick(S, rung(x,-.64),rung(x,y+.59),.031,PART.tube);
          stick(S, rung(x,y+.59),[px,y+.69,pz],.031,PART.tube);
          stick(S, [px,y+.69,pz],[px,y,pz],.031,PART.tube);
        }
        for (let h = y-.12; h > -.58; h -= .29)
          stick(S,rung(u-.245,h),rung(u+.245,h),.027,PART.tube);
      }
      // Marina pennants on the landward rail, well clear of boarding.
      for (const [k,u] of [1.1,H.across*.5,H.across-1.1].entries()) {
        const [x,z] = hat(u,H.along-.18), high = y+3.65;
        cyl(S,x,z,[y,high+.065],.038,6,PART.pole,{code:1});
        const point = (t,h) => [x+t,high-h-.10*t*t,z-.4*t+.095*Math.sin(7*t)];
        for (let i=0;i<5;i++) {
          const a=i*.24,b=a+.24;
          cloth(S,[point(a,.55-.23*a),point(b,.55-.23*b),point(b,.21*b),point(a,.21*a)],
            [2,6,5][k],[[a,0],[b,0],[b,1],[a,1]]);
        }
      }
    });
    // the head's rim joists and stringers along it, its two rows of piles (every other one on the face a mooring post past the deck)
    for (const w of [0.04, H.along / 2, H.along - 0.04]) boxAB(S, hat(0, w), hat(H.across, w), y - 0.37, y - 0.07, 0.05, { top: null, side: PART.timber, end: PART.timber, bottom: PART.timber }, wood(5));
    H.piles.forEach(([u, w, bed], k) => {
      const post = w < 1 && k % 4 === 0, [px, pz] = hat(u, post ? -0.18 : w), top = post ? y + 0.85 + 0.2 * hash(k, 9) : y - 0.07;
      logPile(S, px, pz, [bed - 0.4, -0.5, 0.25, top], 0.22, T.pileSides, 3300 + k, { lean: 0.006, taper: 0.95, ragged: post ? 0.03 : 0, endGrain: post, code: 1 }); counts.piles++;
    });
    // the fingers: an edge stringer each side, a pile pair at the tip, two cleats near it
    const full = T.cleatsPerFinger >= 4, fe = [-e[0], -e[1]];
    H.fingers.forEach(([u, bed], k) => {
      const fw = H.fingerW / 2;
      for (const sv of [-1, 1]) boxAB(S, hat(u + sv * (fw - 0.04), H.along), hat(u + sv * (fw - 0.04), H.along + H.fingerL), y - 0.33, y - 0.07, 0.04, { top: null, side: PART.timber, end: PART.timber, bottom: PART.timber }, wood(5));
      for (const sv of [-1, 1]) { const [px, pz] = hat(u + sv * (fw + 0.12), H.along + H.fingerL - 0.2); logPile(S, px, pz, [bed - 0.4, -0.5, 0.25, y + 0.35 + 0.15 * hash(k, sv + 3)], 0.17, T.pileSides, 3500 + k * 5 + sv, { lean: 0.012, taper: 0.94, endGrain: true, code: 1 }); counts.piles++; }
      if (full || k % 2 === 0) for (const sv of [-1, 1]) { const [cx, cz] = hat(u + sv * (fw - 0.13), H.along + H.fingerL - 0.7); cleat(S, cx, y, cz, fe, !full); counts.cleats++; }
    });
    // a timber railing down the walk's north side and round the head's far end; the bull rail on the face (14 cm on blocks), a cleat
    // every 4.4 m along it
    railingTimber(S, at(P.from + 0.6, hw - 0.1), at(Lw - 0.1, hw - 0.1), y, false);   // posts and rails: a public pier's, no balusters
    railingTimber(S, hat(H.across - 0.08, 0.1), hat(H.across - 0.08, H.along - 0.1), y, false);
    boxAB(S, hat(0.3, 0.09), hat(H.across - 0.3, 0.09), y + 0.09, y + 0.23, 0.07, T5, wood(3));
    for (let u = 0.9; u < H.across - 0.5; u += 1.8) { const [bx, bz] = hat(u, 0.09); box(S, bx, bz, y, y + 0.09, ez, 0.12, 0.06, { top: null, side: PART.timber, end: PART.timber }, wood(3)); }
    for (let u = 2.2; u < H.across - 1; u += 4.4) { const [cx, cz] = hat(u, 0.35); cleat(S, cx, y, cz, ez, !full); counts.cleats++; }
  };
}
// ---- Emerald Bay's piers (the plan's piers: tools/v2-places-bake.mjs emeraldPlan) ----
// a plain timber walk on capped bents of two log piles (two short posts on a mudsill for a bent on the beach), three stringers under
// it, X-braces where the water is deep: no head, no railing, no lamps. A public loading pier (kind 'park') has a bull rail down each edge on blocks and a ladder at its end; a private
// pier a few cleats near its end and a ladder. A worn pier (wear 1: Vikingsholm's, "in a state of deterioration") has gaps where
// planks are gone (the stringers' tops showing through), broken pile tops standing proud, a bent whose cap has dropped.
// Returns the far part (the framing, piles, rails), as pierOf does.
function parkPier(S, P, T, counts) {
  const e = P.dir, ez = [-e[1], e[0]], hw = P.width / 2, y = P.deckY, L = P.len, worn = P.wear > 0;
  const at = (s, v) => [P.a[0] + e[0] * s + ez[0] * v, P.a[1] + e[1] * s + ez[1] * v];
  const T5 = { top: PART.timber, side: PART.timber, end: PART.timber, bottom: PART.timber }, deck = { top: PART.timber, side: PART.timber, end: PART.timber };
  // the deck's planks across the walk; a worn pier's in runs between missing boards (0.19 m each)
  if (!worn) boxAB(S, at(P.from, 0), at(L, 0), y - 0.07, y, hw, deck, { code: 4 });
  else {
    let s = P.from, k = 0;
    while (s < L - 0.2) {
      const run = 2.5 + 6 * hash(7700 + P.seed, k), e1 = Math.min(L, s + run);
      boxAB(S, at(s, 0), at(e1, 0), y - 0.07, y, hw, deck, { code: 4 });
      s = e1 + 0.19 * (1 + Math.floor(hash(7700 + P.seed, k + 50) * 3)); k++;
    }
  }
  return () => {
    for (const v of [-hw + 0.04, 0, hw - 0.04]) boxAB(S, at(P.from, v), at(L, v), y - 0.33, y - 0.07, Math.abs(v) > 0.1 ? 0.045 : 0.06, { top: worn ? PART.timber : null, side: PART.timber, end: PART.timber, bottom: PART.timber }, { code: 5 });
    P.bents.forEach(([s, bed], i) => {
      if (bed > y - P.landM) {   // a bent on the beach: a mudsill bedded in the sand, two 20 cm posts on it up to the stringers
        boxAB(S, at(s, -hw - 0.15), at(s, hw + 0.15), bed - 0.2, bed + 0.06, 0.14, T5, { code: 5 });
        for (const sd of [-1, 1]) { const [px, pz] = at(s, sd * (hw - 0.12)); box(S, px, pz, bed, y - 0.33, e, 0.1, 0.1, { top: null, side: PART.timber, end: PART.timber }, { code: 5 }); }
        counts.sleepers = (counts.sleepers ?? 0) + 1;
        return;
      }
      const drop = worn && hash(7900 + P.seed, i) < 0.18 ? 0.12 + 0.1 * hash(7900 + P.seed, i + 30) : 0;   // a cap that has slipped on its piles
      boxAB(S, at(s, -hw - 0.1), at(s, hw + 0.1), y - 0.62 - drop, y - 0.33 - drop, 0.13, T5, { code: 5 });
      for (const sd of [-1, 1]) {
        const proud = worn && hash(8000 + P.seed, i * 2 + sd) < 0.3, [px, pz] = at(s + 0.18 * (hash(i, sd + 7 + P.seed) - 0.5), sd * (hw - 0.22) + 0.1 * (hash(i, sd + 11 + P.seed) - 0.5));
        const top = proud ? y + 0.15 + 0.5 * hash(8100 + P.seed, i * 2 + sd) : y - 0.62 - drop;
        logPile(S, px, pz, [bed - 0.4, Math.min(-0.5, bed + 0.1), 0.25, top], 0.17 + 0.04 * hash(i, sd + 17 + P.seed), T.pileSides, 4100 + P.seed * 97 + i * 3 + sd,
          { lean: worn ? 0.02 : 0.008, taper: 0.94, ragged: proud ? 0.06 : 0, endGrain: proud, code: 1 });
        counts.piles++;
      }
      if (bed < -1.2) for (const k of [1, -1]) { const a = at(s + 0.14 * k, k * (hw - 0.22)), b = at(s + 0.14 * k, -k * (hw - 0.22)); stick(S, [a[0], Math.max(bed + 0.4, -1.6), a[1]], [b[0], y - 0.66 - drop, b[1]], 0.045, PART.timber, 5); }
    });
    if (P.kind === 'park' && !worn) for (const sd of [-1, 1]) {   // a loading pier's bull rails: a 14 cm timber along each edge on blocks
      boxAB(S, at(P.from + 0.5, sd * (hw - 0.09)), at(L - 0.2, sd * (hw - 0.09)), y + 0.09, y + 0.23, 0.07, T5, { code: 3 });
      for (let q = P.from + 1; q < L - 0.3; q += 1.8) { const [bx, bz] = at(q, sd * (hw - 0.09)); box(S, bx, bz, y, y + 0.09, e, 0.12, 0.06, { top: null, side: PART.timber, end: PART.timber }, { code: 3 }); }
    }
    if (P.kind === 'private' && !worn) for (const q of [L - 1.2, L - 6]) for (const sd of [-1, 1]) { const [cx, cz] = at(q, sd * (hw - 0.12)); cleat(S, cx, y, cz, e, T.cleatsPerFinger < 4); counts.cleats++; }
    if (!worn) {   // a ladder down the end into the water: two galvanised rails and their rungs
      const side = P.seed % 2 ? 1 : -1, [lx, lz] = at(L + 0.04, side * hw * 0.45);
      for (const dv of [-0.22, 0.22]) stick(S, [lx + ez[0] * dv, -0.9, lz + ez[1] * dv], [lx + ez[0] * dv, y + 0.75, lz + ez[1] * dv], 0.02, PART.metal);
      for (let ry = -0.6; ry < y; ry += 0.3) stick(S, [lx - ez[0] * 0.22, ry, lz - ez[1] * 0.22], [lx + ez[0] * 0.22, ry, lz + ez[1] * 0.22], 0.014, PART.metal);
    }
  };
}
// the pier head's ticket office (7.6 by 4.2 m: the cruises' window and waiting room): dark-stained boards under a brown metal roof
// with deep eaves, a service window toward the boarding side with its counter and a plank awning propped over it
function headShed(S, P) {
  const e = P.dir, ez = [-e[1], e[0]], H = P.head, c = [H.c[0] + ez[0] * (H.across / 2 - 5.2) - e[0] * 1.7, H.c[1] + ez[1] * (H.across / 2 - 5.2) - e[1] * 1.7], y = P.deckY + 0.02, w = 7.6, d = 4.2;
  const Hh = house(S, c[0], c[1], y, ez, w, d, 2.75, { detail: true, stone: false, pitch: 0.55, ohE: 0.75, ohR: 0.55, roofCode: ROOF.brown, wallCode: WALL.timber, win: { back: 2.5, front: 3.8, ends: true }, door: { u: 2.6, w: 0.9, h: 2.05, side: 1 } });
  const cc = Hh.P(-1.9, 0, d / 2 + 0.2), a = Hh.P(-1.9, 0, d / 2 + 0.6);
  box(S, cc[0], cc[2], y + 0.95, y + 1.02, ez, 1.3, 0.22, { top: PART.timber, side: PART.timber, bottom: PART.soffit });
  box(S, a[0], a[2], y + 2.2, y + 2.28, ez, 1.7, 0.65, { top: PART.roof, side: PART.trim, bottom: PART.soffit }, { code: ROOF.brown });
}
// Zephyr's two buildings: the marina's store (brown lap siding under a steep shingle roof, a glazed lake gable onto a railed deck
// with tables) and the rental shack on the beach (board and batten, an order window under its awning)
function zephyrBuildings(S, sh, T, counts, later) {
  const full = T.cleatsPerFinger >= 4;
  for (const b of sh.buildings) {
    const e = b.dir, o = { roofCode: ROOF[b.roof] ?? 0, wallCode: WALL[b.wall] ?? 0, storeys: 1, base: b.base, detail: true, frameT: 1, cases: full };
    if (b.kind === 'store') {
      const Hh = house(S, b.x, b.z, b.y, e, b.w, b.d, b.h, { ...o, pitch: 0.75, ohE: 0.9, ohR: 0.7, win: { front: 2.8, back: 2.8 }, bigEnd: { side: -1, n: 3 }, door: { u: b.w * 0.2, w: 1.1, h: 2.1, side: 1 }, chimney: { side: 1, v: -1.8 } });
      const dep = 4.2, hw = b.w / 2, hd = b.d / 2 + 0.6, yP = b.y - 0.05, c = Hh.P(-hw - dep / 2, 0, 0);
      box(S, c[0], c[2], Math.min(b.base, b.y - 0.6) - 0.5, yP, e, dep / 2, hd, { top: PART.terrace, side: PART.timber });
      const r0 = Hh.P(-hw - 0.1, 0, -hd + 0.06), r1 = Hh.P(-hw - dep + 0.06, 0, -hd + 0.06), r2 = Hh.P(-hw - dep + 0.06, 0, hd - 0.06), r3 = Hh.P(-hw - 0.1, 0, hd - 0.06);
      railingTimber(S, [r0[0], r0[2]], [r1[0], r1[2]], yP, full); railingTimber(S, [r1[0], r1[2]], [r2[0], r2[2]], yP, full); railingTimber(S, [r2[0], r2[2]], [r3[0], r3[2]], yP, full);
      if (full) for (const [du, dv, code] of [[-2.1, -2.6, 2], [-2.2, 2.4, 5]]) { const p = Hh.P(-hw + du, 0, dv); patioSet(S, p[0], yP, p[2], e, code); }
    } else {
      const Hh = house(S, b.x, b.z, b.y, e, b.w, b.d, b.h, { ...o, pitch: 0.7, ohE: 0.55, ohR: 0.4, win: { back: 2.2 }, door: { u: 1.9, w: 0.9, h: 2.05, side: -1 } });
      // the order window on the lake end: a counter under it, its plank awning propped over it
      const cc = Hh.P(-b.w / 2 - 0.2, 0, 0), a = Hh.P(-b.w / 2 - 0.55, 0, 0), ee = [Hh.ez[0], Hh.ez[2]];
      box(S, cc[0], cc[2], b.y + 0.95, b.y + 1.02, ee, 1.3, 0.25, { top: PART.timber, side: PART.timber, bottom: PART.soffit });
      box(S, a[0], a[2], b.y + 2.15, b.y + 2.23, ee, 1.5, 0.6, { top: PART.roof, side: PART.trim, bottom: PART.soffit }, { code: ROOF[b.roof] ?? 0 });
    }
    later.push(() => dressGround(S, b, T));
    counts.buildings++;
  }
}

// a plank boardwalk laid on the sand along pts [x, z, y] (width w): the planks' top a hand over the ground, a sleeper's edge down each side
function boardwalk(S, st, lift = 0.07) {
  const P = st.pts, hw = st.w / 2;
  let along = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-6, n = [-dz / L * hw, dx / L * hw];
    const q = [[a[0] - n[0], a[2] + lift, a[1] - n[1]], [b[0] - n[0], b[2] + lift, b[1] - n[1]], [b[0] + n[0], b[2] + lift, b[1] + n[1]], [a[0] + n[0], a[2] + lift, a[1] + n[1]]];
    S.quad(q, [0, 1, 0], PART.timber, [[along, -hw], [along + L, -hw], [along + L, hw], [along, hw]], undefined, 4);
    for (const [p0, p1, sg] of [[q[0], q[1], -1], [q[3], q[2], 1]]) S.quad([[p0[0], p0[1] - lift - 0.05, p0[2]], [p1[0], p1[1] - lift - 0.05, p1[2]], p1, p0], [n[0] / hw * sg, 0, n[1] / hw * sg], PART.timber, [[along, 0], [along + L, 0], [along + L, 0.16], [along, 0.16]], [0.7, 0.7, 1, 1], 3);
    along += L;
  }
}

// ---- Tahoe City's marina ----
// a simple polygon's triangles by ear clipping: ring [[x, z] …] → index triples into it
export function earClip(ring) {
  const n = ring.length, idx = ring.map((_, i) => i), out = [];
  let area = 0; for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = area > 0 ? 1 : -1, crs = (a, b, c) => ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) * sg;
  const inside = (p, a, b, c) => crs(a, b, p) > 1e-9 && crs(b, c, p) > 1e-9 && crs(c, a, p) > 1e-9;
  let guard = 0;
  while (idx.length > 3 && guard++ < 20000) {
    let cut = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i + idx.length - 1) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length], a = ring[ia], b = ring[ib], c = ring[ic];
      if (crs(a, b, c) < 1e-9) { if (Math.abs(crs(a, b, c)) < 1e-9) { idx.splice(i, 1); cut = true; break; } continue; }   // a reflex corner; a straight one is dropped
      if (idx.some((j) => j !== ia && j !== ib && j !== ic && inside(ring[j], a, b, c))) continue;
      out.push([ia, ib, ic]); idx.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (idx.length === 3) out.push([idx[0], idx[1], idx[2]]);
  return out;
}
// a floating dock from a to b (width w, its deck at y): the boards, a timber waler down each side and across the ends (the frame a
// boat's rail meets: a hand proud of the deck's edge), the floats' dark tubs set in under it; T: the frame's depth
function dockRun(S, a, b, w, y, T = 0.3) {
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.2) return;
  const e = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], hw = w / 2, i = (p, k) => [p[0] + e[0] * k, p[1] + e[1] * k];
  boxAB(S, a, b, y - 0.05, y, hw, { top: PART.deck, side: PART.timber, end: PART.timber }, { code: 6 });
  boxAB(S, i(a, -0.04), i(b, 0.04), y - T, y - 0.05, hw + 0.04, { top: PART.timber, side: PART.timber, end: PART.timber }, { ao: { bottom: 0.6, top: 1 }, code: 6 });
  boxAB(S, i(a, 0.15), i(b, -0.15), HARBOUR.floatBot, y - T, Math.max(0.2, hw - 0.14), { top: null, side: PART.float, end: PART.float }, { ao: { bottom: 0.6, top: 0.3 } });
}
// a dock drawn as OSM outlines it: the deck's top (boards across its longest run), the timber waler down its edge, the float under it
function dockPoly(S, ring, y) {
  const n = ring.length; let best = 0, e = [1, 0];
  for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L > best) { best = L; e = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; } }
  const k = ring.map(([x, z]) => S.vert([x, y, z], [0, 1, 0], PART.deck, 1, 0, x * e[0] + z * e[1], -x * e[1] + z * e[0]));
  for (const [a, b, c] of earClip(ring)) S.tri(k[a], k[b], k[c], [0, 1, 0]);
  return () => {
    let area = 0; for (let i = 0; i < n; i++) { const a = ring[i], b = ring[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
    const sg = area > 0 ? 1 : -1, H = HARBOUR;
    let along = 0;
    for (let i = 0; i < n; i++) {
      const a = ring[i], b = ring[(i + 1) % n], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-3) continue;
      const nn = [(b[1] - a[1]) / L * sg, 0, -(b[0] - a[0]) / L * sg], y1 = y - 0.3, o = [nn[0] * 0.04, nn[2] * 0.04], f = [-nn[0] * 0.14, -nn[2] * 0.14];
      S.quad([[a[0] + o[0], y1, a[1] + o[1]], [b[0] + o[0], y1, b[1] + o[1]], [b[0] + o[0], y - 0.04, b[1] + o[1]], [a[0] + o[0], y - 0.04, a[1] + o[1]]], nn, PART.timber, [[along, y1], [along + L, y1], [along + L, y], [along, y]], [0.6, 0.6, 1, 1], 6);
      S.quad([[a[0], y - 0.04, a[1]], [b[0], y - 0.04, b[1]], [b[0] + o[0], y - 0.04, b[1] + o[1]], [a[0] + o[0], y - 0.04, a[1] + o[1]]], [0, 1, 0], PART.timber, [[along, 0], [along + L, 0], [along + L, 0.04], [along, 0.04]], undefined, 6);
      S.quad([[a[0] + f[0], H.floatBot, a[1] + f[1]], [b[0] + f[0], H.floatBot, b[1] + f[1]], [b[0] + f[0], y1, b[1] + f[1]], [a[0] + f[0], y1, a[1] + f[1]]], nn, PART.float, [[along, H.floatBot], [along + L, H.floatBot], [along + L, y1], [along, y1]], [0.6, 0.6, 0.3, 0.3]);
      along += L;
    }
  };
}
// a painted sign on two posts at (x, z) on ground y, its board along d (2.4 by 0.9 m, its foot 1 m up): 14 cm posts with chamfered
// caps, the board both sides (part sign: uv in metres from its middle and its foot; code: its colour), a top rail over it
function postSign(S, [x, z, y, dx, dz, code]) {
  const d = [dx, dz], r = [-d[1], d[0]], W = 2.4, Hb = 0.9, y0 = y + 1.0, P = (a, b, h) => [x + d[0] * a + r[0] * b, h, z + d[1] * a + r[1] * b];
  for (const sa of [-1, 1]) { const c = P(sa * (W / 2 + 0.1), 0, 0); box(S, c[0], c[2], y - 0.3, y + 2.15, d, 0.07, 0.07, { top: PART.timber, side: PART.timber, end: PART.timber }, { code: 5, ao: { bottom: 0.7, top: 1 } }); }
  { const c = P(0, 0, 0); box(S, c[0], c[2], y0 + Hb + 0.02, y0 + Hb + 0.1, d, W / 2 + 0.25, 0.09, { top: PART.timber, side: PART.timber, end: PART.timber, bottom: PART.soffit }, { code: 5 }); }
  for (const sb of [-1, 1]) {
    const q = [P(-sb * W / 2, sb * 0.03, y0), P(sb * W / 2, sb * 0.03, y0), P(sb * W / 2, sb * 0.03, y0 + Hb), P(-sb * W / 2, sb * 0.03, y0 + Hb)];
    S.quad(q, [r[0] * sb, 0, r[1] * sb], PART.sign, [[-W / 2, 0], [W / 2, 0], [W / 2, Hb], [-W / 2, Hb]], undefined, code);
  }
  for (const [a0, a1, h0, h1] of [[-W / 2, W / 2, y0, y0], [-W / 2, W / 2, y0 + Hb, y0 + Hb]]) S.quad([P(a0, -0.03, h0), P(a1, -0.03, h1), P(a1, 0.03, h1), P(a0, 0.03, h0)], [0, h0 > y0 ? 1 : -1, 0], PART.timber, [[0, 0], [W, 0], [W, 0.06], [0, 0.06]], undefined, 5);
}
// a building's yard (the plan's `yard`, tools/v2-places-bake.mjs yardOf): loose patches of mown lawn toward the lake and of gravel
// behind, each a ragged disc laid on the terrain's own heights (the yard's grid, bilinear) a hand over it; patches overlap into
// one lawn with an uneven edge (the shader's pattern is the world's, so two patches over the same ground agree).
function yard(S, Y, full) {
  if (!Y) return;
  const e = Y.e, ez = [-e[1], e[0]];
  const Hy = (x, z) => {
    const dx = x - Y.o[0], dz = z - Y.o[1], fu = Math.max(0, Math.min(Y.nu - 1.001, (dx * e[0] + dz * e[1]) / Y.step)), fv = Math.max(0, Math.min(Y.nv - 1.001, (dx * ez[0] + dz * ez[1]) / Y.step));
    const i = Math.floor(fu), j = Math.floor(fv), a = fu - i, b = fv - j, k = j * Y.nu + i;
    return (Y.h[k] * (1 - a) + Y.h[k + 1] * a) * (1 - b) + (Y.h[k + Y.nu] * (1 - a) + Y.h[k + Y.nu + 1] * a) * b;
  };
  const patch = ([x, z, r, seed], part, code, lift) => {
    const n = full ? 10 : 6, rings = [0.55, 1], lawn = part === PART.path;
    const vert = (px, pz, t) => S.vert([px, Hy(px, pz) + lift, pz], [0, 1, 0], part, 1, code, lawn ? t : px, lawn ? 0 : 5 + pz);
    const c = vert(x, z, 1), k = rings.map((f, ri) => Array.from({ length: n }, (_, j) => { const a = (j + 0.5 * ri) / n * Math.PI * 2, rr = r * f * (1 + (ri ? 0.34 : 0.12) * (hash(seed, j, ri) - 0.5) * 2); return vert(x + Math.cos(a) * rr, z + Math.sin(a) * rr, 1 - f); }));
    for (let j = 0; j < n; j++) { const j1 = (j + 1) % n; S.tri(c, k[0][j1], k[0][j], [0, 1, 0]); S.tri(k[0][j], k[0][j1], k[1][j], [0, 1, 0]); S.tri(k[0][j1], k[1][j1], k[1][j], [0, 1, 0]); }
  };
  for (const g of Y.gravel) patch(g, PART.gravel, 0, 0.07);
  for (const l of Y.lawn) patch(l, PART.path, 3, 0.1);
  if (Y.sign) postSign(S, Y.sign);
}
// the waterfront's buildings (the plan's wings, tools/v2-places-bake.mjs lodgeWings): each wing a detailed house on a stone foot (the
// glass's frames are the shader's: no casings at this size), its deck toward the lake on posts with a railing and tables
function lodges(S, list, T, counts, later) {
  const full = T.cleatsPerFinger >= 4;
  for (const B of list ?? []) {
    for (const w of B.wings) {
      const e = w.dir, ez = [-e[1], e[0]], at = (u, v) => [w.x + e[0] * u + ez[0] * v, w.z + e[1] * u + ez[1] * v];
      if (w.storeys > 0 && w.ring) later.push(() => dressGround(S, w, T));   // the drip bed round its walls
      if (w.storeys > 0) house(S, w.x, w.z, w.y, e, w.w, w.d, w.h, { detail: true, cases: false, frameT: 0, storeys: w.storeys, base: w.base, pitch: w.pitch, ohE: 0.8, ohR: 0.55, roofCode: w.roof, wallCode: w.wall, win: w.win, bigEnd: w.bigEnd, door: w.door, chimney: w.chimney });
      if (w.balcony) {   // a first-floor balcony along the lake wall: boards on joists, posts to the ground, a railing
        const u0 = -w.w / 2 * w.balcony, u1 = w.w / 2 * w.balcony, v0 = w.d / 2, dep = 1.9, yB = w.y + w.h / w.storeys - 0.1, c = at(0, v0 + dep / 2);
        box(S, c[0], c[1], yB - 0.22, yB, e, (u1 - u0) / 2, dep / 2, { top: PART.terrace, side: PART.timber, end: PART.timber, bottom: PART.soffit }, { code: 5 });
        later.push(() => {
          for (let u = u0 + 0.1; u <= u1 - 0.05; u += (u1 - u0 - 0.2) / Math.max(2, Math.round((u1 - u0) / 3.4))) { const p = at(u, v0 + dep - 0.1); box(S, p[0], p[1], Math.min(w.base, w.y - 0.8), yB - 0.22, e, 0.07, 0.07, { top: null, side: PART.timber, end: PART.timber }, { code: 5 }); }
          const q = [at(u0 + 0.05, v0 + 0.1), at(u0 + 0.05, v0 + dep - 0.05), at(u1 - 0.05, v0 + dep - 0.05), at(u1 - 0.05, v0 + 0.1)];
          for (let i = 0; i < 3; i++) railingTimber(S, q[i], q[i + 1], yB, false);
        });
      }
      const D = w.deck; if (!D) continue;
      // the deck: boards on a timber skirt down to the ground, a railing on its three open sides, tables under market umbrellas
      const u0 = (D.u ?? 0) - D.w / 2, u1 = (D.u ?? 0) + D.w / 2, v0 = w.d / 2, v1 = w.d / 2 + D.dep, c = at((u0 + u1) / 2, (v0 + v1) / 2), yD = w.y - 0.05;
      box(S, c[0], c[1], Math.min(w.base, w.y - 0.8) - 0.4, yD, e, D.w / 2, D.dep / 2, { top: PART.terrace, side: PART.timber, end: PART.timber }, { ao: { bottom: 0.5, top: 0.95 }, code: 5 });
      later.push(() => {
        const q = [at(u0 + 0.06, v0 + 0.1), at(u0 + 0.06, v1 - 0.06), at(u1 - 0.06, v1 - 0.06), at(u1 - 0.06, v0 + 0.1)];
        for (let i = 0; i < 3; i++) railingTimber(S, q[i], q[i + 1], yD, false);
        if (full) for (let i = 0; i < D.tables; i++) { const t = (i + 0.5) / D.tables, row = D.dep > 7 ? (i % 2 ? 0.3 : 0.7) : 0.5, p = at(u0 + 1.6 + (D.w - 3.2) * t + 0.5 * (hash(i, 61) - 0.5), v0 + 1.3 + (D.dep - 2.6) * row); patioSet(S, p[0], yD, p[1], hash(i, 63) < 0.5 ? e : ez, 2 + Math.floor(hash(i, 67) * 4)); }
      });
    }
    later.push(() => yard(S, B.yard, full));
    counts.buildings++;
  }
}
function marina(S, M, T, counts, shadowParts, farParts, nearParts) {
  const HB = HARBOUR;
  lodges(S, M.buildings, T, counts, farParts);
  for (const ring of M.docks) { farParts.push(dockPoly(S, ring, M.deckY)); counts.docks++; }
  // the floating breakwater: a concrete attenuator, its kerbs, low in the water
  for (const bw of M.breakwater) for (let i = 0; i + 1 < bw.length; i++) {
    const a = bw[i], b = bw[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], a2 = [a[0] - d[0] * M.breakW * 0.3, a[1] - d[1] * M.breakW * 0.3], b2 = [b[0] + d[0] * M.breakW * 0.3, b[1] + d[1] * M.breakW * 0.3];
    boxAB(S, a2, b2, -0.5, 0.62, M.breakW / 2, { top: PART.concrete, side: PART.concrete, end: PART.concrete }, { ao: { bottom: 0.55, top: 1 } });
    farParts.push(() => {
      for (const sd of [-1, 1]) {
        const o = [-d[1] * sd * (M.breakW / 2 - 0.12), d[0] * sd * (M.breakW / 2 - 0.12)], w = [-d[1] * sd * (M.breakW / 2 + 0.07), d[0] * sd * (M.breakW / 2 + 0.07)];
        boxAB(S, [a2[0] + o[0], a2[1] + o[1]], [b2[0] + o[0], b2[1] + o[1]], 0.62, 0.78, 0.1, { top: PART.concrete, side: PART.concrete, end: PART.concrete });   // the kerb
        boxAB(S, [a2[0] + w[0], a2[1] + w[1]], [b2[0] + w[0], b2[1] + w[1]], 0.22, 0.52, 0.07, { top: PART.timber, side: PART.timber, end: PART.timber, bottom: PART.timber }, { code: 5 });   // the timber waler
        for (let s = 3; s < L; s += 9) { const bx = a[0] + d[0] * s + o[0] * 0.7, bz = a[1] + d[1] * s + o[1] * 0.7; cyl(S, bx, bz, [0.62, 0.98], 0.1, 8, PART.tyre, { rTop: 0.085 }); cyl(S, bx, bz, [0.98, 1.05], 0.15, 8, PART.tyre, { capPart: PART.tyre, rTop: 0.13 }); }
      }
    });
  }
  // the fuel dock: a heavy float off the outer dock, joined to it by a walkway; a pump island under a low canopy (two dispensers at
  // their real 1.5 m on a kerb, a hose reel and an extinguisher on the posts), the attendant's kiosk with its counter and awning, a
  // store shed, a price board on a post, dock boxes, a bin, a bench; fenders down its two fuelling faces, cleats, a railing on the
  // dock side and the ends
  const F = M.fuel, fe = F.dir, fz = [-fe[1], fe[0]], yb = M.deckY + 0.1, fullT = T.cleatsPerFinger >= 4;
  const B0 = (u, v) => [F.x + fe[0] * u + fz[0] * v, F.z + fe[1] * u + fz[1] * v], hl = F.len / 2, hw2 = F.wid / 2;
  const tm = () => ({ top: PART.timber, side: PART.timber, end: PART.timber, bottom: PART.timber }), kU = hl - 7.5, cU = -hl + 7.5, cV = -0.6;
  dockRun(S, B0(-hl, 0), B0(hl, 0), F.wid, yb, 0.42); counts.docks++;
  { const k = B0(kU, 0.9), sd = B0(-hl + 1.9, hw2 - 1.5);
    house(S, k[0], k[1], yb + 0.02, fe, 5.2, 3.4, 2.5, { detail: true, stone: false, pitch: 0.5, ohE: 0.65, ohR: 0.5, roofCode: ROOF.grey, wallCode: WALL.cream, win: { front: 1.7, back: 1.7, ends: true }, door: { u: 1.6, w: 0.9, h: 2.05, side: -1 } });
    house(S, sd[0], sd[1], yb + 0.02, fe, 2.6, 2.0, 2.0, { detail: true, stone: false, cases: false, pitch: 0.35, ohE: 0.3, ohR: 0.25, roofCode: ROOF.grey, wallCode: WALL.grey, door: { u: 0, w: 1.0, h: 1.9, side: -1 } });   // the store shed
    counts.buildings += 2;
    // the canopy: a steel frame on four posts, a navy fascia, a low hip roof in grey standing seam (a flat slab read as an empty frame)
    const c = B0(cU, cV), top = yb + 2.75;
    box(S, c[0], c[1], top, top + 0.36, fe, 3.4, 2.2, { top: null, side: PART.canopy, end: PART.canopy, bottom: PART.soffit }, { code: 1 });
    const Q = (u, v, yy) => { const q = B0(cU + u, cV + v); return [q[0], yy, q[1]]; }, rl = 3.55, rw = 2.35, y0 = top + 0.36, y1 = top + 1.15, ru = rl - rw;
    for (const sv of [-1, 1]) {
      S.quad([Q(-rl, sv * rw, y0), Q(rl, sv * rw, y0), Q(ru, 0, y1), Q(-ru, 0, y1)], norm3([fz[0] * sv * 0.34, 1, fz[1] * sv * 0.34]), PART.roof, [[-rl, rw], [rl, rw], [ru, 0], [-ru, 0]], undefined, ROOF.grey);
      const t = [Q(sv * rl, -rw, y0), Q(sv * rl, rw, y0), Q(sv * ru, 0, y1)], ne = norm3([fe[0] * sv * 0.34, 1, fe[1] * sv * 0.34]), kk = t.map((q, i) => S.vert(q, ne, PART.roof, 1, ROOF.grey, [-rw, rw, 0][i], [rw, rw, 0][i]));
      S.tri(kk[0], kk[1], kk[2], ne);
    }
    farParts.push(() => {
      for (const su of [-1, 1]) for (const sv of [-1, 1]) { const q = B0(cU + su * 2.7, cV + sv * 1.5); box(S, q[0], q[1], yb, top, fe, 0.07, 0.07, { top: null, side: PART.pole, end: PART.pole }, { code: 1 }); }
      // the island: a kerb, the two dispensers back to back along it, a bollard at each end
      { const q = B0(cU, cV); box(S, q[0], q[1], yb, yb + 0.12, fe, 2.1, 0.45, { top: PART.concrete, side: PART.concrete, end: PART.concrete }); }
      for (const su of [-0.85, 0.85]) { const q = B0(cU + su, cV); fuelPump(S, q[0], yb + 0.12, q[1], fz, su > 0, fullT);
        // a marine dispenser's hose mast: a steel post over the cabinet, the hose hung from its arm in a long loop down to the nozzle
        const m0 = B0(cU + su * 1.28, cV), sg = Math.sign(su), mast = (a, b, r = 0.022) => stick(S, a, b, r, PART.pump, 2);
        cyl(S, m0[0], m0[1], [yb + 0.12, yb + 2.45], 0.035, 8, PART.pole, { code: 1 });
        const arm = B0(cU + su * 1.28 + sg * 0.05, cV - 0.75), dip = B0(cU + su * 1.2, cV - 0.9), noz = B0(cU + su * 1.14, cV - 0.3);
        stick(S, [m0[0], yb + 2.4, m0[1]], [arm[0], yb + 2.4, arm[1]], 0.025, PART.tube, 3);
        mast([arm[0], yb + 2.38, arm[1]], [dip[0], yb + 0.75, dip[1]]); mast([dip[0], yb + 0.75, dip[1]], [noz[0], yb + 1.05, noz[1]]);
      }
      for (const su of [-2.0, 2.0]) { const q = B0(cU + su, cV); cyl(S, q[0], q[1], [yb, yb + 0.95], 0.07, 8, PART.pole, { code: 1, capPart: PART.pole }); }
      { // on the posts: a hose reel (a drum in its frame), a red extinguisher cabinet; by the island a spill kit's drum
        const r = B0(cU - 2.7, cV + 1.72), x = B0(cU + 2.7, cV - 1.72), d = B0(cU + 3.2, cV + 1.2);
        box(S, r[0], r[1], yb + 0.95, yb + 1.55, fe, 0.1, 0.3, { top: PART.pump, side: PART.pump, end: PART.pump, bottom: PART.pump }, { code: 2 });
        box(S, r[0], r[1], yb + 0.88, yb + 1.62, fe, 0.13, 0.04, { top: PART.pole, side: PART.pole, end: PART.pole }, { code: 1 });
        box(S, x[0], x[1], yb + 1.0, yb + 1.6, fe, 0.11, 0.17, { top: PART.hull, side: PART.hull, end: PART.hull, bottom: PART.hull }, { code: 2 });
        cyl(S, d[0], d[1], [yb, yb + 0.88], 0.29, 10, PART.tube, { code: 3, capPart: PART.tube });
      }
      { // the price board: a steel post at the fuelling face's end, a dark board with its header
        const q = B0(-hl + 1.1, -hw2 + 0.5);
        cyl(S, q[0], q[1], [yb, yb + 3.3], 0.05, 8, PART.pole, { code: 1 });
        box(S, q[0], q[1], yb + 1.9, yb + 3.2, fe, 0.05, 0.55, { top: PART.trim, side: PART.canopy, end: PART.trim, bottom: PART.trim }, { code: 1 });
        box(S, q[0], q[1], yb + 3.2, yb + 3.3, fe, 0.07, 0.6, { top: PART.trim, side: PART.trim, end: PART.trim });
      }
      // the kiosk's service side (toward the pumps): a counter under its window, a plank awning over it; a bench and a bin
      { const k0 = B0(kU - 2.85, 0.9), k1 = B0(kU - 3.2, 0.9), b0 = B0(kU, -1.5), t0 = B0(kU - 3.4, 3.0);
        box(S, k0[0], k0[1], yb + 0.97, yb + 1.04, fz, 1.2, 0.25, { top: PART.timber, side: PART.timber, end: PART.timber, bottom: PART.soffit });
        box(S, k1[0], k1[1], yb + 2.2, yb + 2.28, fz, 1.4, 0.6, { top: PART.roof, side: PART.trim, end: PART.trim, bottom: PART.soffit }, { code: ROOF.grey });
        box(S, b0[0], b0[1], yb + 0.4, yb + 0.46, fe, 0.85, 0.2, tm(), { code: 3 });
        for (const du of [-0.7, 0.7]) { const q = B0(kU + du, -1.5); box(S, q[0], q[1], yb, yb + 0.4, fe, 0.04, 0.17, { top: null, side: PART.timber, end: PART.timber }, { code: 1 }); }
        cyl(S, t0[0], t0[1], [yb, yb + 0.85], 0.26, 10, PART.tube, { code: 3, capPart: PART.tube }); }
      // dock boxes along the back rail; the railing itself (open where the walkway lands); the two ends' halves
      for (const u of [-hl + 4.6, -hl + 7.0, kU - 5.2]) { const q = B0(u, hw2 - 0.55); box(S, q[0], q[1], yb, yb + 0.55, fe, 0.6, 0.32, { top: null, side: PART.tube, end: PART.tube }, { ao: { bottom: 0.6, top: 1 }, code: 0 }); box(S, q[0], q[1], yb + 0.55, yb + 0.61, fe, 0.63, 0.35, { top: PART.tube, side: PART.tube, end: PART.tube }, { code: 0 }); counts.boxes++; }   // (grey: a pale box glows in the sun)
      const lu = F.link ? F.link[0] : 1e9, gap = 1.3, hr = hl - 0.12, vr = hw2 - 0.12;
      if (lu - gap > -hr + 1) railingTimber(S, B0(-hr, vr), B0(Math.min(hr, lu - gap), vr), yb, fullT);
      if (lu + gap < hr - 1) railingTimber(S, B0(Math.max(-hr, lu + gap), vr), B0(hr, vr), yb, fullT);
      railingTimber(S, B0(-hr, 0.8), B0(-hr, vr), yb, fullT); railingTimber(S, B0(hr, 0.8), B0(hr, vr), yb, fullT);
      // the fuelling faces: a fender board's rubber strips every 2.4 m down the water side and round the ends, cleats between them
      for (let u = -hl + 1.2; u < hl - 0.5; u += 2.4) { const q = B0(u, -hw2 - 0.07); box(S, q[0], q[1], yb - 0.4, yb + 0.03, fe, 0.07, 0.05, { top: PART.tyre, side: PART.tyre, end: PART.tyre }); }
      for (const su of [-1, 1]) for (let v = -hw2 + 1; v < 0.5; v += 2.4) { const q = B0(su * (hl + 0.07), v); box(S, q[0], q[1], yb - 0.4, yb + 0.03, fz, 0.07, 0.05, { top: PART.tyre, side: PART.tyre, end: PART.tyre }); }
      for (let u = -hl + 2.4; u < hl - 1; u += 4.8) { const q = B0(u, -hw2 + 0.18); cleat(S, q[0], yb, q[1], fe, !fullT); counts.cleats++; }
      // the walkway from the dock: a short float, a hinged ramp plate where it meets the higher fuel dock
      if (F.link) { const a = B0(F.link[0], hw2), b = B0(F.link[0], F.link[1]); dockRun(S, a, b, 1.8, M.deckY); counts.docks++;
        const r0 = B0(F.link[0], hw2 + 0.9); box(S, (a[0] + r0[0]) / 2, (a[1] + r0[1]) / 2, M.deckY, yb + 0.02, fz, 0.5, 0.8, { top: PART.gangway, side: PART.metal, end: PART.metal }); }
    }); }
  // the Commons pier's shed at its lake end: cedar boards under a brown metal roof
  { const h = M.hut; house(S, h.x, h.z, h.y + 0.02, h.dir, h.w, h.d, h.h, { detail: true, stone: false, pitch: 0.6, ohE: 0.45, ohR: 0.35, roofCode: ROOF.brown, wallCode: WALL.cream, win: { front: 2.4, ends: true }, door: { u: -1.4, w: 0.9, h: 2.0, side: -1 } }); counts.buildings++; }
  shadowParts.done();
  if (T.cleatsPerFinger >= 4) for (const [px, pz, py, dx, dz, code] of M.picnic ?? []) { farParts.push(() => patioSet(S, px, py, pz, [dx, dz], code)); counts.picnic = (counts.picnic ?? 0) + 1; }
  farParts.push(() => {
    for (const w of M.walks) for (let i = 0; i + 1 < w.length; i++) { dockRun(S, w[i], w[i + 1], M.walkW, M.deckY); counts.docks++; }
    const full = T.cleatsPerFinger >= 4;
    M.fingers.forEach(([ax, az, bx, bz], i) => {
      dockRun(S, [ax, az], [bx, bz], M.fingerW, M.deckY, 0.26); counts.fingers++;
      const L = Math.hypot(bx - ax, bz - az), e = [(bx - ax) / L, (bz - az) / L], ez = [-e[1], e[0]], hw = M.fingerW / 2, y = M.deckY;
      nearParts.push(() => {   // the small fittings: drawn with the near range only
      if (full && i % 27 === 2) KIT.rescueRing(S, ax+e[0]*0.29, y, az+e[1]*0.29, e);
      // a cleat each side near the tip (the lite tier: every other finger), a bumper on the tip's corners; at every third finger's root a
      // power pedestal, at every fifth a dock box (grey fibreglass, its lid proud)
      if (full || i % 2 === 0) for (const sv of [-1, 1]) { cleat(S, bx - e[0] * 0.6 + ez[0] * sv * (hw - 0.13), y, bz - e[1] * 0.6 + ez[1] * sv * (hw - 0.13), e, !full); counts.cleats++; }
      if (full) for (const sv of [-1, 1]) cyl(S, bx + ez[0] * sv * (hw + 0.05), bz + ez[1] * sv * (hw + 0.05), [y - 0.32, y + 0.01], 0.07, 8, PART.tyre, { capPart: PART.tyre });   // a black rubber corner roller
      if (i % 3 === 0) { pedestal(S, ax + e[0] * 0.25 + ez[0] * 0.75, y, az + e[1] * 0.25 + ez[1] * 0.75, e); counts.pedestals++; }   // on the walkway by the finger's root
      else if (full && i % 5 === 1) { const cx = ax + e[0] * 0.3 - ez[0] * 0.95, cz = az + e[1] * 0.3 - ez[1] * 0.95; box(S, cx, cz, y, y + 0.5, ez, 0.55, 0.3, { top: null, side: PART.pedestal, end: PART.pedestal }, { ao: { bottom: 0.6, top: 1 } }); box(S, cx, cz, y + 0.5, y + 0.56, ez, 0.58, 0.33, { top: PART.pedestal, side: PART.pedestal, end: PART.pedestal }); counts.boxes++; }
      });
    });
    M.piles.forEach(([x, z, top, bed], i) => {
      const t = top + (hash(i, 11) - 0.5) * 1.5, pr = HB.pileR * (1.15 + 0.5 * hash(i, 13));   // 0.37 to 0.53 m logs, their tops anywhere over 1.5 m
      logPile(S, x, z, [bed - 0.3, -0.5, 0.25, M.deckY + 0.3, t], pr, T.pileSides, 2000 + i * 7, { aos: [1, 1, 0.8, 0.85, 1], lean: 0.02, taper: 0.93, code: hash(i, 17) < 0.4 ? 1 : 0 });
      { const la = hash(2000 + i * 7, 31) * Math.PI * 2, Hh = t - (bed - 0.3); if (hash(i, 19) < 0.55) cyl(S, x + Math.cos(la) * 0.02 * Hh, z + Math.sin(la) * 0.02 * Hh, [t, t + 0.05, t + 0.1], pr * 1.12, T.pileSides, PART.cap, { capPart: PART.cap, rTop: 0.08 }); }   // about half keep a cap
      counts.piles++;
    });
  });
}

export function buildPlace(plan, { tier = 'full' } = {}) {
  const T = TIERS[tier] ?? TIERS.full, full = tier === 'full';
  const [ox, oz] = plan.frame.origin, S = makeSink(ox, oz), C = makeCast(ox, oz);
  const counts = { buildings: 0, docks: 0, fingers: 0, pedestals: 0, boxes: 0, gangways: 0, piles: 0, cleats: 0, lamps: 0, umbrellas: 0, canopies: 0, chairs: 0, towels: 0, coolers: 0, bags: 0 };
  const dressing = [], far = [], near = [];
  let shadowCount = 0;
  // ---- what casts into the sun map first: the buildings, the decks ----
  if (plan.shore) zephyrBuildings(S, plan.shore, T, counts, dressing);
  if (plan.pier) { headShed(S, plan.pier); counts.buildings++; far.push(pierOf(S, plan.pier, T, counts)); }
  if (plan.lpier) far.push(lighthousePier(S, plan.lpier, T, counts, near));
  for (const q of plan.piers ?? []) far.push(parkPier(S, q, T, counts));
  if (plan.docks) marina(S, plan, T, counts, { done() { shadowCount = S.I.length; } }, far, near);
  if (!shadowCount) shadowCount = S.I.length;
  // ---- seen from far: the framing, the piles, the rails ----
  for (const f of far) f();
  for (const f of dressing) f();
  if (plan.shore?.walk) boardwalk(S, plan.shore.walk);
  for (const sg of plan.signs ?? []) postSign(S, sg);
  let craft = null;
  const farCount = S.I.length;
  // ---- the beach gear and the rental craft (near only) ----
  for (const f of near) f();
  if (plan.shore) { craft = rentalCraft(S, plan.shore, PART, { full }); Object.assign(counts, craft.counts); }
  for (const G of plan.groups ?? []) group(S, C, G, full, counts);
  const { V, verts, box: bx } = packSink(S, ox, oz);
  let shade = null;
  if (craft?.grid && craft.shade.length) {
    const P = new Float32Array(craft.grid.P.length);
    for (let k = 0; k < P.length; k += 3) { P[k] = craft.grid.P[k] - ox; P[k + 1] = craft.grid.P[k + 1]; P[k + 2] = craft.grid.P[k + 2] - oz; }
    const R = new Float32Array(CRAFT.shadeMax * 8);
    craft.shade.forEach((q, i) => { R.set([q[0] - ox, q[1] - oz, q[2], q[3], q[4], q[5], q[6], q[7]], i * 8); });
    shade = { P, I: new Uint32Array(craft.grid.I), records: R, count: craft.shade.length };
  }
  return { id: plan.id, origin: [ox, oz], V, I: new Uint32Array(S.I), verts, shadowCount, farCount, box: bx, counts, shade, cast: { V: new Float32Array(C.V), count: C.V.length / CAST_FLOATS } };
}
