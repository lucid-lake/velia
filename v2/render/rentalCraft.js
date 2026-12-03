// The marina beach's rental craft (render/harbourMesh.js builds them into the harbour's mesh; render/harbour.js shades them): sit-on-top
// kayaks lofted from real sections (a flat, rockered bottom, rounded chines, a moulded seat well with its leg channel, a rear tank
// well, carry handles at both ends), 3.5 m by 0.79 m (Ocean Kayak's Malibu 11.5: 11 ft 5 in by 31 in); the timber beach racks
// (4×4 posts on skids, doubled 2×6 arms bolted either side of the posts, carpet pads, a cap rail tying the frames); a row of kayaks
// on the sand and the paddles (aluminium shafts, plastic blades) leaning on a rack or lying by them; the pedal boats (2.4 m by
// 1.65 m, Sun Dolphin's Sun Slider: a twin-sponson moulded hull, a cockpit tub with two moulded seats, the console and its
// steering bar, the paddle wheel's housing at the stern). Every craft sits on the beach's own ground (the plan's rentGround grid),
// pitched and rolled to it, and leaves a record for the contact shade (harbour.js: its occlusion and its sun shadow on the sand).
// Pure: no DOM, no GPU.
//   rentalCraft(S, shore, PART, { full }) → { counts, shade: [[cx, cz, ex, ez, hl, hw, h0, h1], …], grid: { P, I } | null }

// the hull material's code byte: bits 0–2 the colour (render/harbour.js CRAFT_HEX), bit 3 a sit-on-top kayak's deck, bit 4 a pedal boat,
// bit 5 a hard-used rental fleet's (duller, greyer: seasons on an open beach)
export const CRAFT = Object.freeze({ kayakL: 3.5, kayakB: 0.79, pedalL: 2.44, pedalB: 1.65, kayak: 8, pedal: 16,
  black: 6, white: 5, tan: 7, worn: 32, shadeMax: 40, shadeLift: 0.07 });

const norm = (v) => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const add = (...vs) => vs.reduce((s, v) => [s[0] + v[0], s[1] + v[1], s[2] + v[2]], [0, 0, 0]);
const mul = (v, k) => [v[0] * k, v[1] * k, v[2] * k];
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const win = (t, a, b, e) => ss(a, a + e, t) * (1 - ss(b - e, b, t));
const hash = (a, b = 0) => { let h = Math.imul((a * 73856093) ^ (b * 19349663), 0x27d4eb2d) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; return (h >>> 0) / 4294967296; };

// a local frame: o the origin, f forward, r right (lateral), u up; at(a, s, h) its point
const frame = (o, f, u) => { const ff = norm(f), uu = norm(add(u, mul(ff, -dot(u, ff)))); return { o, f: ff, u: uu, r: cross(ff, uu) }; };
const at = (F, a, s, h) => add(F.o, mul(F.f, a), mul(F.r, s), mul(F.u, h));

// an oriented box in a frame: centre (a, s, h) of the frame, half sizes along f, r, u; parts { top, bottom, side, end } (null: left
// out); uv: the sides (along, height from the box's foot), the ends (across, height), the top (along, across)
export function obox(S, F, c, hl, hw, hh, parts, code = 0) {
  const P = (sa, sr, su) => at(F, c[0] + sa * hl, c[1] + sr * hw, c[2] + su * hh);
  const q = (pts, n, part, uv) => { if (part != null) S.quad(pts, n, part, uv, undefined, code); };
  q([P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)], F.u, parts.top, [[-hl, -hw], [hl, -hw], [hl, hw], [-hl, hw]]);
  q([P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), P(1, -1, -1)], mul(F.u, -1), parts.bottom ?? null, [[-hl, -hw], [-hl, hw], [hl, hw], [hl, -hw]]);
  for (const sr of [-1, 1]) q([P(-1, sr, -1), P(1, sr, -1), P(1, sr, 1), P(-1, sr, 1)], mul(F.r, sr), parts.side, [[-hl, 0], [hl, 0], [hl, 2 * hh], [-hl, 2 * hh]]);
  for (const sa of [-1, 1]) q([P(sa, -1, -1), P(sa, 1, -1), P(sa, 1, 1), P(sa, -1, 1)], mul(F.f, sa), parts.end ?? parts.side, [[-hw, 0], [hw, 0], [hw, 2 * hh], [-hw, 2 * hh]]);
}
// a box from point a to point b (world), its cross section w × t, rolled so its width lies along side (world, roughly)
function beam(S, a, b, w, t, side, part, code) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d), f = norm(d);
  const u = norm(cross(side, f));
  const F = { o: mul(add(a, b), 0.5), f, u, r: cross(f, u) };
  obox(S, F, [0, 0, 0], L / 2, w / 2, t / 2, { top: part, bottom: part, side: part }, code);
  return F;
}

// a hull lofted through its stations: half(t) gives the section's half profile, keel centre to deck centre, as [s, h, uvY]; the ring
// mirrors it. Smooth normals from the grid's differences; both ends closed by a fan. stations: the t of each (0 stern, 1 bow)
function loft(S, F, L, stations, half, part, code) {
  // a crease point (the sheer, a well's rim) is doubled: each copy takes the normal of its own side, so the edge reads moulded
  const rings = stations.map((t) => {
    const hp = half(t), a = (t - 0.5) * L, ring = [];
    // q: [s, h, uvY, ao, doubled, sharp]: a doubled point is two copies (the ring's count stays the same at every station); sharp:
    // each copy takes its own side's normal, else both the smooth one
    const push = (q, s) => {
      const base = { a, s, h: q[1], v: q[2], ao: q[3] ?? 1 };
      if (!q[4]) { ring.push({ ...base, side: 0 }); return; }
      const sd = q[5] ? 1 : 0;
      ring.push({ ...base, side: -sd }); ring.push({ ...base, side: sd });
    };
    for (let i = 0; i < hp.length; i++) push(hp[i], hp[i][0]);
    for (let i = hp.length - 2; i >= 1; i--) push(hp[i], -hp[i][0]);
    return ring;
  });
  const M = rings[0].length, N = rings.length, pos = rings.map((rg) => rg.map((q) => [q.a, q.s, q.h]));
  // the normal at (k, j): across the ring × along the stations (local), its sign fixed once at the keel (points down); a crease
  // copy differences toward its own side only
  const nrm = (k, j) => {
    const p = pos[k], side = rings[k][j].side, same = (x, y) => Math.abs(p[x][1] - p[y][1]) < 1e-7 && Math.abs(p[x][2] - p[y][2]) < 1e-7;
    let j0 = j, j1 = j;
    if (side !== 1) { j0 = (j - 1 + M) % M; while (same(j0, j) && j0 !== j) j0 = (j0 - 1 + M) % M; }
    if (side !== -1) { j1 = (j + 1) % M; while (same(j1, j) && j1 !== j) j1 = (j1 + 1) % M; }
    const dj = [p[j1][0] - p[j0][0], p[j1][1] - p[j0][1], p[j1][2] - p[j0][2]];
    const k0 = Math.max(0, k - 1), k1 = Math.min(N - 1, k + 1), dk = [pos[k1][j][0] - pos[k0][j][0], pos[k1][j][1] - pos[k0][j][1], pos[k1][j][2] - pos[k0][j][2]];
    return norm(cross(dj, dk));
  };
  const mid = Math.floor(N / 2), sgn = nrm(mid, 0)[2] > 0 ? -1 : 1;
  const toW = (n) => norm(add(mul(F.f, n[0]), mul(F.r, n[1]), mul(F.u, n[2])));
  const ids = rings.map((rg, k) => rg.map((q, j) => S.vert(at(F, q.a, q.s, q.h), toW(mul(nrm(k, j), sgn)), part, q.ao, code, q.a, q.v)));
  // wound by the surface's own orientation (outward with the normals' sign; a mirrored frame turns it), not by each corner's normal:
  // at a crease the smooth normals of a quad's corners disagree
  const out = sgn * -dot(F.f, cross(F.r, F.u)) > 0;
  for (let k = 0; k + 1 < N; k++) for (let j = 0; j < M; j++) {
    const j2 = (j + 1) % M, eq = (kk) => pos[kk][j][1] === pos[kk][j2][1] && pos[kk][j][2] === pos[kk][j2][2];
    if (eq(k) && eq(k + 1)) continue;   // the zero-width strip between a doubled point's copies
    const a = ids[k][j], b = ids[k + 1][j], c = ids[k + 1][(j + 1) % M], d = ids[k][(j + 1) % M];
    if (out) S.I.push(a, b, c, a, c, d); else S.I.push(a, c, b, a, d, c);
  }
  for (const [k, sd] of [[0, -1], [N - 1, 1]]) {   // the ends: a fan from the ring's middle
    const rg = rings[k], cA = rg.reduce((s, q) => s + q.a, 0) / M, cH = rg.reduce((s, q) => s + q.h, 0) / M, n = mul(F.f, sd);
    const c = S.vert(at(F, cA + sd * 0.01, 0, cH), n, part, 1, code, cA, 0.2);   // (uvY 0.2: no keel wear or sand on the end)
    for (let j = 0; j < M; j++) S.tri(c, ids[k][j], ids[k][(j + 1) % M], n);
  }
  return M * (N - 1) * 2 + 2 * M;
}

// the sit-on-top kayak's half section at t: [s, h, uvY] (uvY: the height over the keel on the hull, 1 + |s| on the deck)
export function kayakHalf(t, B = CRAFT.kayakB) {
  const tp = t < 0.46 ? 0.5 * t / 0.46 : 0.5 + 0.5 * (t - 0.46) / 0.54;   // the widest a little aft of the middle
  const w = (B / 2) * Math.pow(Math.sin(Math.PI * Math.min(0.995, Math.max(0.005, tp))), 0.5), x = Math.abs(2 * t - 1);
  const hk = 0.15 * Math.pow(x, 2.4) * (t > 0.5 ? 1.15 : 0.8);       // the rocker: the bow lifts more
  const hs = 0.26 + 0.08 * Math.pow(x, 2.2), hc = hs + 0.065 - 0.02 * x * x;   // the sheer, the deck's crown
  const k = win(t, 0.33, 0.71, 0.05), k2 = win(t, 0.11, 0.29, 0.04);         // the seat well with its leg channel; the tank well
  const cw = 0.56 + (0.44 - 0.56) * ss(0.45, 0.68, t), hf = hk + 0.12 + 0.03 * ss(0.5, 0.7, t);
  const deckIn = hc + (hf - hc) * k - 0.05 * k2, shoulder = hc - 0.005 + (hs + 0.035 - (hc - 0.005)) * Math.max(k, k2 * 0.5);
  // [s fraction, h, crease]: a flat bottom, a firm chine, straight sides, the sheer's moulded edge, the gunwale, the deck or the well
  const pts = [[0, hk], [0.35, hk + 0.008], [0.7, hk + 0.02], [0.88, hk + 0.045], [0.965, hk + 0.095], [1.0, hk + Math.max(0.12, (hs - hk) * 0.5)], [0.985, hs, 1, 1], [0.88, hs + 0.03],
    [0.64, shoulder, 1, k > 0.3 ? 1 : 0], [0.33 + (cw - 0.33) * k, deckIn], [0, deckIn - 0.005 * k]];
  return pts.map(([f, h, d, sh], i) => [f * w, h, i <= 6 ? h - hk : 1 + f * w, i >= 9 ? 1 - 0.38 * k - 0.15 * k2 : i === 8 ? 1 - 0.2 * k : 1, d ? 1 : 0, sh ? 1 : 0]);
}
const KAYAK_ST = [0, 0.03, 0.08, 0.13, 0.18, 0.24, 0.3, 0.34, 0.38, 0.46, 0.56, 0.64, 0.68, 0.72, 0.8, 0.89, 0.96, 1];
// a sit-on-top kayak in frame F (its keel at the middle on F's origin; hull up: F upside down, the rails on the origin's plane)
function kayak(S, F, colour, PART) {
  let n = loft(S, F, CRAFT.kayakL, KAYAK_ST, (t) => kayakHalf(t), PART.hull, (colour & 39) | CRAFT.kayak);
  // the carry handles: a black toggle on a short cord at each end
  for (const t of [0.015, 0.985]) { const hp = kayakHalf(t); obox(S, F, [(t - 0.5) * CRAFT.kayakL + (t < 0.5 ? -0.05 : 0.05), 0, hp[10][1] - 0.02], 0.025, 0.06, 0.012, { top: PART.hull, bottom: PART.hull, side: PART.hull }, CRAFT.black); n += 12; }
  return n;
}
// the pedal boat's half section: twin sponsons under a moulded tunnel, near-vertical sides, a cockpit tub in the middle
export function pedalHalf(t, B = CRAFT.pedalB) {
  const x = Math.abs(2 * t - 1), w = (B / 2) * Math.pow(Math.sin(Math.PI * Math.min(0.99, Math.max(0.01, t))), 0.22);
  const hk = 0.06 * Math.pow(x, 3) * (t > 0.5 ? 1.6 : 1), hs = 0.42 + 0.05 * Math.pow(x, 2) * (t > 0.5 ? 1 : 0.3);
  const k = win(t, 0.2, 0.82, 0.06), hf = 0.17 + hk * 0.5;
  const pts = [[0, hk + 0.12], [0.22, hk + 0.12], [0.34, hk + 0.025], [0.55, hk], [0.82, hk + 0.04], [0.97, hk + 0.14], [1.0, hk + (hs - hk) * 0.55],
    [0.98, hs, 1, 1], [0.9, hs + 0.03, 1, k > 0.3 ? 1 : 0], [0.6 + 0.2 * k, hs + 0.05 + (hf - hs - 0.05) * k], [0, hs + 0.07 + (hf - hs - 0.07) * k]];
  return pts.map(([f, h, d, sh], i) => [f * w, h, i <= 7 ? h - hk : 1 + f * w, i >= 9 ? 1 - 0.3 * k : 1, d ? 1 : 0, sh ? 1 : 0]);
}
const PEDAL_ST = { full: [0, 0.03, 0.08, 0.15, 0.21, 0.27, 0.4, 0.55, 0.7, 0.76, 0.82, 0.9, 0.96, 1], lite: [0, 0.08, 0.2, 0.3, 0.5, 0.72, 0.82, 0.92, 1] };
function pedalBoat(S, F, colour, PART, full) {
  const code = (colour & 39) | CRAFT.pedal, L = CRAFT.pedalL, hf = 0.17, all = { top: PART.hull, bottom: null, side: PART.hull };
  let n = loft(S, F, L, full ? PEDAL_ST.full : PEDAL_ST.lite, (t) => pedalHalf(t), PART.hull, code);
  for (const sv of [-0.37, 0.37]) {   // the two moulded seats facing forward, their backs raked aft
    obox(S, F, [-0.18, sv, hf + 0.16], 0.24, 0.21, 0.08, all, code);
    const back = frame(at(F, -0.46, sv, hf + 0.48), add(mul(F.f, Math.cos(0.3)), mul(F.u, Math.sin(0.3))), add(mul(F.u, Math.cos(0.3)), mul(F.f, -Math.sin(0.3))));
    obox(S, back, [0, 0, 0], 0.045, 0.22, 0.27, all, code);
    n += 22;
  }
  obox(S, F, [0.05, 0, hf + 0.12], 0.38, 0.1, 0.12, all, code);   // the console between the seats
  if (full) {
    obox(S, F, [0.32, 0, hf + 0.4], 0.012, 0.012, 0.17, all, CRAFT.black);   // the steering lever
    obox(S, F, [-1.0, 0, 0.44], 0.22, 0.3, 0.07, all, code);   // the paddle wheel's housing at the stern
    n += 30;
  }
  return n + 10;
}

// a paddle from its lower blade's tip a along dir (world unit), 2.2 m; blade colour; the upper blade feathered 60°
function paddle(S, a, dir, side, colour, PART) {
  const f = norm(dir), b = add(a, mul(f, 2.2));
  const s0 = norm(add(side, mul(f, -dot(side, f)))), s1 = norm(add(mul(s0, Math.cos(1.05)), mul(cross(f, s0), Math.sin(1.05))));
  beam(S, add(a, mul(f, 0.4)), add(b, mul(f, -0.4)), 0.03, 0.03, s0, PART.hull, CRAFT.black);
  beam(S, a, add(a, mul(f, 0.46)), 0.18, 0.012, s0, PART.hull, colour);
  beam(S, add(b, mul(f, -0.46)), b, 0.18, 0.012, s1, PART.hull, colour);
  return 36;
}

// the ground's height (m) at (x, z) from the plan's grid (cm), bilinear; null without a grid
export function groundAt(G, x, z) {
  if (!G) return null;
  const fx = Math.min(G.nx - 1.001, Math.max(0, (x - G.x0) / G.step)), fz = Math.min(G.nz - 1.001, Math.max(0, (z - G.z0) / G.step));
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = (ii, jj) => G.cm[jj * G.nx + ii] / 100;
  return Math.max(0.3, (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v);
}
// a frame lying on the ground at (x, z) with its bow along d (horizontal unit [x, z]): pitched and rolled to the ground over its
// length L and beam B (the plane through its four ends), sunk by bed m
function onGround(G, x, z, y0, d, L, B, bed) {
  const g = (u, v) => groundAt(G, x + d[0] * u - d[1] * v, z + d[1] * u + d[0] * v) ?? y0;
  const gb = g(L * 0.32, 0), gs = g(-L * 0.32, 0), gl = g(0, B * 0.4), gr = g(0, -B * 0.4), y = (gb + gs + gl + gr) / 4;
  const f = norm([d[0] * L * 0.64, gb - gs, d[1] * L * 0.64]), side = norm([-d[1] * B * 0.8, gl - gr, d[0] * B * 0.8]);
  const u = norm(cross(side, f));
  return frame([x, y - bed, z], f, u[1] < 0 ? mul(u, -1) : u);
}
const flipped = (F, lift) => ({ o: add(F.o, mul(F.u, lift)), f: F.f, u: mul(F.u, -1), r: mul(F.r, -1) });

// the timber beach rack: two H frames along its axis (±0.95 m), three tiers of two kayaks; occupancy and hull-up by the plan's order
const RACK = Object.freeze({ half: 0.95, lat: 1.0, tiers: [0.5, 1.05, 1.6], slot: 0.47, top: 1.75 });
function rack(S, G, rk, idx, PART, shade) {
  const e = rk.dir, ez = [-e[1], e[0]], gF = [-RACK.half, RACK.half].map((a) => groundAt(G, rk.x + e[0] * a, rk.z + e[1] * a) ?? rk.y);
  const base = (gF[0] + gF[1]) / 2, F = frame([rk.x, base, rk.z], [e[0], 0, e[1]], [0, 1, 0]);
  const T = PART.timber, wood = { top: T, bottom: T, side: T }, W = 3;   // the rack's weathered grey timber (code 1 uprights, 3 across)
  let n = 0;
  [-RACK.half, RACK.half].forEach((a, fi) => {
    const g = gF[fi] - base;
    for (const s of [-RACK.lat, RACK.lat]) { obox(S, F, [a, s, (g - 0.25 + RACK.top) / 2], 0.045, 0.045, (RACK.top - g + 0.25) / 2, wood, 1); n += 12; }   // the 4×4 posts, set in the sand
    obox(S, F, [a, 0, g + 0.02], 0.07, RACK.lat + 0.25, 0.07, wood, W); n += 12;   // the skid on the sand
    for (const h of RACK.tiers) {
      for (const sa of [-1, 1]) { obox(S, F, [a + sa * 0.067, 0, h - 0.07], 0.02, RACK.lat + 0.12, 0.07, wood, W); n += 12; }   // the doubled 2×6 arms, bolted either side
      obox(S, F, [a, 0, h + 0.008], 0.095, RACK.lat - 0.08, 0.008, { top: PART.tyre, side: PART.tyre }, 0); n += 10;   // the carpet pad
    }
    shade.push([...xz(at(F, a, 0, 0)), e[0], e[1], 0.1, RACK.lat + 0.1, 0, RACK.top]);
  });
  for (const s of [-RACK.lat, RACK.lat]) { obox(S, F, [0, s + Math.sign(s) * 0.065, RACK.top - 0.09], RACK.half + 0.1, 0.02, 0.07, wood, W); n += 12; }   // the cap rails
  const occ = idx === 0 ? [[1, 1], [1, 1], [1, 0]] : [[1, 1], [0, 1], [1, 1]];
  const up = idx === 0 ? [[0, 0], [1, 1], [1, 0]] : [[0, 1], [0, 1], [1, 0]];
  let k = 0;
  RACK.tiers.forEach((h, ti) => [-1, 1].forEach((sd, si) => {
    if (!occ[ti][si]) return;
    const da = 0.18 * (hash(idx * 7 + k, 31) - 0.5), yaw = 0.035 * (hash(idx * 7 + k, 32) - 0.5), colour = rk.colours ? rk.colours[k % rk.colours.length] : [0, 1, 3, 2, 4, 3, 0, 2, 1, 4, 2, 0][(idx * 6 + k) % 12];
    const f = [e[0] * Math.cos(yaw) - e[1] * Math.sin(yaw), 0, e[1] * Math.cos(yaw) + e[0] * Math.sin(yaw)];
    const KF = frame(at(F, da, sd * RACK.slot, h + 0.018), f, [0, 1, 0]);
    n += kayak(S, up[ti][si] ? flipped(KF, 0.297) : KF, colour | (rk.colours ? CRAFT.worn : 0), PART);
    shade.push([...xz(KF.o), f[0], f[2], CRAFT.kayakL / 2 - 0.15, CRAFT.kayakB / 2, h + 0.02, h + 0.33]);
    k++;
  }));
  // three paddles leaning on the water end's frame, their blades in the sand
  const fe = -RACK.half, gE = groundAt(G, rk.x + e[0] * (fe - 0.75), rk.z + e[1] * (fe - 0.75)) ?? rk.y;
  [-0.62, -0.42, -0.18].forEach((s, i) => {
    const foot = at(F, fe - 0.75 - 0.06 * i, s, gE - base + 0.02), top = at(F, fe - 0.06, s + 0.05 * i, RACK.tiers[1] + 0.15);
    n += paddle(S, foot, norm([top[0] - foot[0], top[1] - foot[1], top[2] - foot[2]]), [ez[0], 0, ez[1]], [3, 0, 6][i], PART);
  });
  return n;
}
const xz = (p) => [p[0], p[2]];

export function rentalCraft(S, sh, PART, { full = true } = {}) {
  const counts = { kayaks: 0, pedalBoats: 0, paddles: 0, craftTris: 0 }, shade = [];
  if (!sh) return { counts, shade, grid: null };
  const G = sh.rentGround ?? null, worn = sh.worn ? CRAFT.worn : 0;
  if (full) sh.racks.forEach((rk, i) => { counts.craftTris += rack(S, G, rk, i, PART, shade); counts.kayaks += i === 0 ? 5 : 5; counts.paddles += 3; });
  if (full) for (const [x, z, y, dx, dz, colour, hullUp] of sh.sand ?? []) {
    const F = onGround(G, x, z, y, [dx, dz], CRAFT.kayakL, CRAFT.kayakB, 0.015);
    counts.craftTris += kayak(S, hullUp ? flipped(F, 0.297 + 0.015) : F, colour | worn, PART); counts.kayaks++;
    shade.push([x, z, dx, dz, CRAFT.kayakL / 2 - 0.12, CRAFT.kayakB / 2, 0, 0.33]);
  }
  if (full && sh.sand?.length >= 5) {   // a paddle across the second kayak's deck, one on the sand by the last
    const [x1, z1, y1, dx1, dz1] = sh.sand[1], F1 = onGround(G, x1, z1, y1, [dx1, dz1], CRAFT.kayakL, CRAFT.kayakB, 0.015);
    const a1 = at(F1, -1.25, 0.06, 0.39), b1 = at(F1, 0.95, -0.1, 0.36);   // laid along the deck, over the well
    counts.craftTris += paddle(S, a1, norm([b1[0] - a1[0], b1[1] - a1[1], b1[2] - a1[2]]), F1.r, 1, PART); counts.paddles++;
    const [x4, z4, , dx4, dz4] = sh.sand[4], p0 = [x4 - dz4 * 0.75 + dx4 * 0.6, 0, z4 + dx4 * 0.75 + dz4 * 0.6], p1 = [p0[0] - dx4 * 2.2 + dz4 * 0.25, 0, p0[2] - dz4 * 2.2 - dx4 * 0.25];
    p0[1] = (groundAt(G, p0[0], p0[2]) ?? y1) + 0.02; p1[1] = (groundAt(G, p1[0], p1[2]) ?? y1) + 0.02;
    counts.craftTris += paddle(S, p0, norm([p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]]), [-(p1[2] - p0[2]), 0, p1[0] - p0[0]], 4, PART); counts.paddles++;
  }
  const pd = sh.pedalDir ?? sh.racks?.[0]?.dir.map((v) => -v) ?? [1, 0];
  const pedalColours = sh.pedalColours ?? [CRAFT.tan, CRAFT.white, 3, CRAFT.tan, CRAFT.white];
  for (const [x, z, y, k, turn = 0] of sh.pedal ?? []) {   // turn: the boat's own yaw off the row's (rad: a looser beach)
    const yaw = 0.07 * (hash(k, 41) - 0.5) + turn, d = [pd[0] * Math.cos(yaw) - pd[1] * Math.sin(yaw), pd[1] * Math.cos(yaw) + pd[0] * Math.sin(yaw)];
    const F = onGround(G, x, z, y, d, CRAFT.pedalL, CRAFT.pedalB, 0.02);
    counts.craftTris += pedalBoat(S, F, pedalColours[k % pedalColours.length] | worn, PART, full); counts.pedalBoats++;
    shade.push([x, z, d[0], d[1], CRAFT.pedalL / 2 - 0.08, CRAFT.pedalB / 2 - 0.05, 0, full ? 0.95 : 0.9]);
  }
  // the contact shade's ground: the plan's grid, lifted a little over the sand (only the cells on land)
  let grid = null;
  if (G && shade.length) {
    const P = [], I = [], id = new Map();
    const v = (i, j) => { const key = j * G.nx + i; if (!id.has(key)) { id.set(key, P.length / 3); P.push(G.x0 + i * G.step, Math.max(0.3, G.cm[key] / 100) + CRAFT.shadeLift, G.z0 + j * G.step); } return id.get(key); };
    for (let j = 0; j + 1 < G.nz; j++) for (let i = 0; i + 1 < G.nx; i++) {
      const c = [G.cm[j * G.nx + i], G.cm[j * G.nx + i + 1], G.cm[(j + 1) * G.nx + i], G.cm[(j + 1) * G.nx + i + 1]];
      if (Math.max(...c) < 35) continue;
      const a = v(i, j), b = v(i + 1, j), cc = v(i + 1, j + 1), d = v(i, j + 1);
      I.push(a, d, cc, a, cc, b);   // up-facing seen from above (drawn without culling all the same)
    }
    grid = { P, I };
  }
  return { counts, shade: shade.slice(0, CRAFT.shadeMax), grid };
}
