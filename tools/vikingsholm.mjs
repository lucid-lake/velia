// Vikingsholm at the head of Emerald Bay, as the landmarks' parts (v2/render/landmarks.js draws them; tools/v2-landmarks-bake.mjs
// bakes them into v2/assets/towns/landmarks.json in place of v1's single stone box). Pure: no DOM, no GPU, no three.js.
// What it is (Wikipedia "Vikingsholm"; its National Register nomination; California State Parks): a 38-room Scandinavian house of
// 1929, four wings round a courtyard. The east wing faces the lake: its walls dark granite boulders in light mortar (after
// Olavinlinna), a square three-storey tower at its north end and a two-storey tower at its south end. The north and south wings
// carry gabled sod roofs (grass today) over pine and fir walls; the west wing's split-log roof is shingled now (a tree fell on it)
// and its carved beams end in dragon heads; serpent carvings over the door and the windows to the lake. The duplex (now the
// visitor centre) is a two-storey square house of false-log walls with a mortared stone porch, on its own footprint south of the
// house (OpenStreetMap way 855154112, ODbL). The massing is ours from public photos (looked at, not traced): no published plan
// gives its dimensions.
//   VIKINGSHOLM (module)           the sizes (m) and the materials (the landmarks' neutral-lit kinds: 6 plain, 7 logs, 8 boulders, 9 sod)
//   vikingsholmParts(terrain)      → [{ who: 'house', kind, a, b, rough, double, pos, nrm, idx }] on the terrain (heightAt,
//                                    shoreDistance) at its landmark spot (terrain.landmarks.house), its front to the water

const VIKINGSHOLM = Object.freeze({
  // the east wing along the shore: two granite storeys north of split (u), a lower granite storey under a log half storey south
  // of it, set back; a granite porch with a carved gable over the door
  front: Object.freeze({ len: 40, dep: 9.5, stone: 6.2, logs: 0, rise: 3.4, split: 4 }),
  low: Object.freeze({ stone: 3.3, logs: 1.8, rise: 3.0, back: 1.2 }),
  porch: Object.freeze({ u: -6, w: 4.2, dep: 3.2, stone: 2.8, logs: 0, rise: 2.4 }),
  wing: Object.freeze({ wid: 8, len: 22, stone: 1.1, logs: 4.2, rise: 3.0 }),      // the north and south wings: logs over a granite foot
  back: Object.freeze({ dep: 7, stone: 0.9, logs: 2.6, rise: 2.7, cross: Object.freeze({ w: 5.2, out: 2.4, rise: 3.0 }) }),   // the west wing, its cross gable to the courtyard
  towers: Object.freeze([
    Object.freeze({ u: -17.5, v: 6.2, w: 6.2, stone: 10.4, rise: 5.2 }),   // the three-storey tower at the east wing's north end
    Object.freeze({ u: 15.5, v: -6.8, w: 5.0, stone: 7.0, rise: 4.2 }),    // the two-storey tower at its south end
  ]),
  // the duplex on its footprint (world m: OSM's centre, 10.5 by 7.5 m, its long side along world x), two log storeys over a granite
  // foot, its stone porch toward the lake
  duplex: Object.freeze({ at: Object.freeze([-538.0, 325.3]), len: 10.5, dep: 7.5, stone: 0.9, logs: 5.2, rise: 3.0, porch: Object.freeze({ w: 3.6, dep: 2.4, stone: 2.6, rise: 1.8 }) }),
  eave: 0.7, sodT: 0.32, foot: 0.5, logM: 0.26,
  mat: Object.freeze({
    stone: Object.freeze({ kind: 8, a: 0x4f4943, b: 0x272421, rough: 0.92 }),    // dark granite boulders in light mortar (the shader's)
    logs: Object.freeze({ kind: 7, a: 0x5a4130, b: 0x2a1d13, rough: 0.88 }),     // hand-hewn pine and fir, a weathered brown stain, dark between the courses
    sod: Object.freeze({ kind: 9, a: 0x3e5320, b: 0x243318, rough: 1 }),          // the turf on the roofs in July
    shingle: Object.freeze({ kind: 6, a: 0x2f2a25, rough: 0.95 }),                // the west wing's and the towers' weathered shakes
    soffit: Object.freeze({ kind: 6, a: 0x33271c, rough: 0.9 }),                  // the boards under the eaves, the barge boards
    carve: Object.freeze({ kind: 6, a: 0x6b3a26, rough: 0.8 }),                   // the carved boards and the dragon heads, a red-brown paint
    glass: Object.freeze({ kind: 6, a: 0x121416, rough: 0.6 }),
    trim: Object.freeze({ kind: 6, a: 0x4f2c22, rough: 0.8 }),                    // the painted frames round the windows and doors
    door: Object.freeze({ kind: 6, a: 0x4a3426, rough: 0.85 }),
    copper: Object.freeze({ kind: 6, a: 0x3f5a4c, rough: 0.6 }),                  // the towers' finials, weathered
  }),
});

const r3 = (v) => Math.round(v * 1000) / 1000 + 0;
const r4 = (v) => Math.round(v * 10000) / 10000 + 0;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); };

export function vikingsholmParts(terrain, K = VIKINGSHOLM) {
  const H = terrain.landmarks.house;
  // its front to the water: down the shore distance's slope at the spot; u along the shore, v toward the lake. The frame (O) is the
  // house's; the duplex's is its own footprint's
  const e = 2, gx = terrain.shoreDistance(H.x + e, H.z) - terrain.shoreDistance(H.x - e, H.z), gz = terrain.shoreDistance(H.x, H.z + e) - terrain.shoreDistance(H.x, H.z - e);
  const gl = Math.hypot(gx, gz) || 1, fvH = [-gx / gl, -gz / gl];
  let O = { x: H.x, z: H.z, fu: [-fvH[1], fvH[0]], fv: fvH };
  const W = (u, y, v) => [O.x + O.fu[0] * u + O.fv[0] * v, y, O.z + O.fu[1] * u + O.fv[1] * v];
  const N = (nu, ny, nv) => [O.fu[0] * nu + O.fv[0] * nv, ny, O.fu[1] * nu + O.fv[1] * nv];
  const parts = new Map();
  const part = (name) => { if (!parts.has(name)) parts.set(name, { who: 'house', ...K.mat[name], b: K.mat[name].b ?? K.mat[name].a, double: false, pos: [], nrm: [], idx: [] }); return parts.get(name); };
  // a flat face: corners (u, y, v) in order round it, its normal (u, y, v)
  // (wound counter-clockwise seen from the normal's side: the landmarks' shader turns a back face's normal round)
  const face = (name, q0, n) => {
    const p = part(name), base = p.pos.length / 3, wn = N(...n), l = Math.hypot(...wn);
    const w = q0.map((c) => W(...c)), g = cross(sub(w[1], w[0]), sub(w[2], w[0]));
    const q = g[0] * wn[0] + g[1] * wn[1] + g[2] * wn[2] < 0 ? [...w].reverse() : w;
    for (const c of q) { p.pos.push(...c.map(r3)); p.nrm.push(...wn.map((x) => r4(x / l))); }
    if (q.length === 4) p.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else p.idx.push(base, base + 1, base + 2);
  };
  // a box in the frame: centre (u, v), half sizes (hu, hv), from y0 to y1
  const box = (name, u, v, hu, hv, y0, y1, { top = true, bottom = false } = {}) => {
    const c = (su, y, sv) => [u + su * hu, y, v + sv * hv];
    if (top) face(name, [c(-1, y1, -1), c(-1, y1, 1), c(1, y1, 1), c(1, y1, -1)], [0, 1, 0]);
    if (bottom) face(name, [c(-1, y0, -1), c(1, y0, -1), c(1, y0, 1), c(-1, y0, 1)], [0, -1, 0]);
    face(name, [c(-1, y0, 1), c(1, y0, 1), c(1, y1, 1), c(-1, y1, 1)], [0, 0, 1]);
    face(name, [c(1, y0, -1), c(-1, y0, -1), c(-1, y1, -1), c(1, y1, -1)], [0, 0, -1]);
    face(name, [c(1, y0, 1), c(1, y0, -1), c(1, y1, -1), c(1, y1, 1)], [1, 0, 0]);
    face(name, [c(-1, y0, -1), c(-1, y0, 1), c(-1, y1, 1), c(-1, y1, -1)], [-1, 0, 0]);
  };
  // a beam from a to b (u, y, v), w wide and h deep (h along up's side of it): a carved board, a dragon's neck
  const beam = (name, a, b, w, h, up = [0, 1, 0]) => {
    const d = unit(sub(b, a)), s = unit(cross(d, up)), t = cross(s, d);
    const P = (p, ks, kt) => [p[0] + s[0] * ks * w / 2 + t[0] * kt * h / 2, p[1] + s[1] * ks * w / 2 + t[1] * kt * h / 2, p[2] + s[2] * ks * w / 2 + t[2] * kt * h / 2];
    for (const [n, q] of [[s, [[1, -1], [1, 1]]], [s.map((x) => -x), [[-1, 1], [-1, -1]]], [t, [[1, 1], [-1, 1]]], [t.map((x) => -x), [[-1, -1], [1, -1]]]]) {
      face(name, [P(a, ...q[0]), P(b, ...q[0]), P(b, ...q[1]), P(a, ...q[1])], n);
    }
    face(name, [P(b, -1, -1), P(b, 1, -1), P(b, 1, 1), P(b, -1, 1)], d);
    face(name, [P(a, -1, -1), P(a, -1, 1), P(a, 1, 1), P(a, 1, -1)], d.map((x) => -x));
  };
  // the ground under a footprint (its highest and lowest point on a grid)
  const ground = (u, v, hu, hv) => {
    let lo = Infinity, hi = -Infinity;
    for (let a = -hu; a <= hu + 1e-6; a += Math.max(1, hu / 6)) for (let b = -hv; b <= hv + 1e-6; b += Math.max(1, hv / 4)) { const [x, , z] = W(u + a, 0, v + b); const y = terrain.heightAt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    return { lo, hi };
  };
  const floorOf = (u, v, hu, hv) => { const g = ground(u, v, hu, hv); return { y: g.hi + 0.15, foot: g.lo - K.foot }; };
  // a gabled roof over a block (ridge along u when alongU, else along v), of sod (two thick turf slopes, the boards under, the
  // turf's edge, the barge boards) or shingle (thin slopes); the gable ends in the wall's material down to the eaves
  const roof = (u, v, hu, hv, yE, rise, alongU, { cover = 'sod', gableMat = 'logs', ends = [-1, 1] } = {}) => {
    const o = K.eave, t = cover === 'sod' ? K.sodT : 0.08;
    const hs = (alongU ? hu : hv) + o * 0.8, hd = (alongU ? hv : hu) + o;
    const P = (s, y, d) => (alongU ? [u + s, y, v + d] : [u + d, y, v + s]);
    const n3 = (ns, ny, nd) => (alongU ? [ns, ny, nd] : [nd, ny, ns]);
    const slope = rise / (hd - o), yEave = yE - o * slope, yR = yE + rise;
    for (const sd of [-1, 1]) {
      const nl = Math.hypot(1, slope), n = n3(0, 1 / nl, sd * slope / nl);
      face(cover, [P(-hs, yEave + t, sd * hd), P(hs, yEave + t, sd * hd), P(hs, yR + t, 0), P(-hs, yR + t, 0)], n);
      face('soffit', [P(-hs, yEave, sd * hd), P(-hs, yR, 0), P(hs, yR, 0), P(hs, yEave, sd * hd)], n3(0, -1 / nl, -sd * slope / nl));
      face(cover, [P(-hs, yEave, sd * hd), P(hs, yEave, sd * hd), P(hs, yEave + t, sd * hd), P(-hs, yEave + t, sd * hd)], n3(0, 0, sd));
      for (const ss of [-1, 1]) face('soffit', [P(ss * hs, yEave, sd * hd), P(ss * hs, yR, 0), P(ss * hs, yR + t, 0), P(ss * hs, yEave + t, sd * hd)], n3(ss, 0, 0));
    }
    const ws = alongU ? hu : hv, wd = alongU ? hv : hu;
    for (const ss of ends) face(gableMat, [P(ss * ws, yE, -wd), P(ss * ws, yE, wd), P(ss * ws, yE + rise * wd / (hd - o), 0)], n3(ss, 0, 0));
    return { P, hs, hd, yR, yEave, slope, t };
  };
  // a steep pyramid roof of shingles over a square tower, its finial
  const pyramid = (u, v, h, yE, rise) => {
    const o = K.eave * 0.8, a = h + o, slope = rise / h, yEave = yE - o * slope, apex = [u, yE + rise, v];
    for (const [nu, nv] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const su = nv, sv = -nu, c0 = [u + nu * a - su * a, yEave, v + nv * a - sv * a], c1 = [u + nu * a + su * a, yEave, v + nv * a + sv * a];
      const l = Math.hypot(1, slope);
      face('shingle', [c0, c1, apex], [nu * slope / l, 1 / l, nv * slope / l]);
      face('soffit', [c0, [u + nu * h - su * h, yE, v + nv * h - sv * h], [u + nu * h + su * h, yE, v + nv * h + sv * h], c1], [0, -1, 0]);
    }
    box('copper', u, v, 0.12, 0.12, yE + rise - 0.2, yE + rise + 1.1, {});
    box('copper', u, v, 0.22, 0.22, yE + rise + 0.45, yE + rise + 0.6, {});
  };
  // a carved beam's end past the gable as a dragon's head: the ridge beam out past the barge boards, rising, the head turned
  // up and out, the jaw open (Norwegian stave-church dragons, the west wing's beams)
  const dragon = (P, s, yR, t, out = 1) => {
    const k = (ds, dy) => P(s * (ds), yR + t + dy, 0);
    const a = k(0, 0.05), b = k(0.55, 0.35), c = k(0.95, 0.85), hd = k(1.35, 1.05), jaw = k(1.25, 0.8);
    beam('carve', a, b, 0.16, 0.2); beam('carve', b, c, 0.14, 0.18); beam('carve', c, hd, 0.15, 0.22); beam('carve', c, jaw, 0.08, 0.08);
    beam('carve', k(0.9, 0.95), k(0.7, 1.35), 0.04, 0.12);   // the crest
    return out;
  };
  // crossed barge boards over a gable's apex (the carved ends standing past the ridge)
  const crossed = (P, s, yR, hd, slope, t) => {
    for (const sd of [-1, 1]) { const y0 = yR - (hd * 0.55) * slope; beam('carve', P(s, y0 + t + 0.05, sd * hd * 0.55), P(s, yR + t + 0.75, -sd * 0.45), 0.08, 0.26); }
  };
  // windows on a wall: n of them, centred at y, along the wall at c (sign sv) from s0 to s1; carved: a serpent board over each
  const windows = (alongU, c, s0, s1, sv, y, n, { w = 0.9, h = 1.15, carved = false } = {}) => {
    for (let k = 0; k < n; k++) {
      const s = s0 + (s1 - s0) * (k + 0.5) / n;
      const P = (ds, dy, out) => (alongU ? [s + ds, y + dy, c + sv * out] : [c + sv * out, y + dy, s + ds]);
      const nn = alongU ? [0, 0, sv] : [sv, 0, 0];
      const quad = (name, hw, hh, out, dy = 0) => face(name, [P(-hw, dy - hh, out), P(hw, dy - hh, out), P(hw, dy + hh, out), P(-hw, dy + hh, out)], nn);
      quad('trim', w / 2 + 0.12, h / 2 + 0.12, 0.04); quad('glass', w / 2, h / 2, 0.06);
      for (const dy of [-h / 2 - 0.12, 0]) quad('trim', w / 2 + 0.12, 0.035, 0.07, dy);   // the sill and the transom bar
      quad('trim', 0.035, h / 2, 0.07);   // the mullion
      if (carved) { quad('carve', w / 2 + 0.3, 0.09, 0.09, h / 2 + 0.26); face('carve', [P(-w / 2 - 0.2, h / 2 + 0.35, 0.09), P(w / 2 + 0.2, h / 2 + 0.35, 0.09), P(0, h / 2 + 0.62, 0.09)], nn); }
    }
  };
  // a block: a granite storey (or a granite foot), log storeys over it, its roof; windows on its long faces
  const block = (u, v, hu, hv, B, alongU, { winFront = 0, winBack = 0, winEnds = 0, carved = false, roofO = {} } = {}) => {
    const F = floorOf(u, v, hu, hv), yS = F.y + B.stone, yE = yS + (B.logs ?? 0);
    box('stone', u, v, hu, hv, F.foot, yS, { top: false });
    if (B.logs > 0) { box('logs', u, v, hu + 0.08, hv + 0.08, yS, yE, { top: false }); box('soffit', u, v, hu + 0.14, hv + 0.14, yS - 0.12, yS + 0.06, { top: false }); }   // the sill log over the granite
    const R = roof(u, v, hu, hv, yE, B.rise, alongU, { gableMat: B.logs > 0 ? 'logs' : 'stone', ...roofO });
    const L = alongU ? hu : hv, D = alongU ? hv : hu, c = alongU ? v : u, s = alongU ? u : v;
    const levels = [];
    for (let y = F.y + 1.6; y < yE - 1.0; y += 3.0) levels.push(y);
    for (const y of levels) {
      const off = y > yS ? 0.08 : 0;
      if (winFront) windows(alongU, c + D + off, s - L + 1.5, s + L - 1.5, 1, y, winFront, { carved });
      if (winBack) windows(alongU, c - D - off, s - L + 1.5, s + L - 1.5, -1, y, winBack);
      if (winEnds) for (const se of [-1, 1]) windows(!alongU, s + se * (L + off), c - D + 1, c + D - 1, se, y, winEnds);
    }
    return { F, yE, R };
  };
  // log corner posts: the notched log ends standing out at a log block's corners
  const corners = (u, v, hu, hv, y0, y1) => { for (const su of [-1, 1]) for (const sv of [-1, 1]) box('logs', u + su * (hu + 0.1), v + sv * (hv + 0.1), 0.16, 0.16, y0, y1, {}); };

  const Fr = K.front, Wg = K.wing, Bk = K.back, Lo = K.low, Po = K.porch;
  // the east wing: its long side to the lake (v > 0): the granite two storeys, the lower part set back, the porch and its door
  const uA0 = -Fr.len / 2, uA1 = Fr.split, uB1 = Fr.len / 2;
  const A = block((uA0 + uA1) / 2, 0, (uA1 - uA0) / 2, Fr.dep / 2, Fr, true, { winFront: 6, winBack: 5, carved: true });
  const B = block((uA1 + uB1) / 2, -Lo.back / 2, (uB1 - uA1) / 2, Fr.dep / 2 - Lo.back / 2, Lo, true, { winFront: 4, winBack: 3, carved: true });
  corners((uA1 + uB1) / 2, -Lo.back / 2, (uB1 - uA1) / 2, Fr.dep / 2 - Lo.back / 2, B.F.y + Lo.stone, B.yE);
  const Pc = block(Po.u, Fr.dep / 2 + Po.dep / 2 - 0.2, Po.w / 2, Po.dep / 2, Po, false, { roofO: { gableMat: 'stone' } });
  crossed(Pc.R.P, Pc.R.hs, Pc.R.yR, Pc.R.hd, Pc.R.slope, Pc.R.t);
  box('door', Po.u, Fr.dep / 2 + Po.dep - 0.15, 0.75, 0.05, Pc.F.y, Pc.F.y + 2.1, {});
  box('carve', Po.u, Fr.dep / 2 + Po.dep - 0.12, 1.0, 0.06, Pc.F.y + 2.1, Pc.F.y + 2.42, {});   // the serpent board over the door
  // the north and south wings back from the east wing's ends: logs over granite under sod; windows on their outer faces
  for (const su of [-1, 1]) {
    const wu = su * (Fr.len / 2 - Wg.wid / 2), wv = -Fr.dep / 2 - Wg.len / 2 + 0.5;
    const Wb = block(wu, wv, Wg.wid / 2, Wg.len / 2, Wg, false, { roofO: { ends: [-1] } });
    corners(wu, wv, Wg.wid / 2, Wg.len / 2, Wb.F.y + Wg.stone, Wb.yE);
    for (const y of [Wb.F.y + Wg.stone + 1.2, Wb.F.y + Wg.stone + 3.2]) windows(false, su * (Fr.len / 2 + 0.08), -Fr.dep / 2 - Wg.len + 1.5, -Fr.dep / 2 - 1, su, y, 4);
  }
  // the west wing between them: logs under shingles; its cross gable to the courtyard, the carved beams ending in dragon heads
  const bv = -Fr.dep / 2 - Wg.len + Bk.dep / 2 + 0.5, bhu = Fr.len / 2 - Wg.wid;
  const Bw = block(0, bv, bhu, Bk.dep / 2, Bk, true, { winFront: 5, roofO: { cover: 'shingle', ends: [] } });
  {
    const X = Bk.cross, cv = bv + Bk.dep / 2 + X.out / 2 - 0.3;
    box('logs', 0, cv, X.w / 2, X.out / 2, Bw.F.y + Bk.stone, Bw.yE, { top: false });
    const R = roof(0, cv, X.w / 2, X.out / 2, Bw.yE, X.rise, false, { cover: 'shingle', ends: [1] });
    dragon(R.P, R.hs, R.yR, R.t); crossed(R.P, R.hs, R.yR, R.hd, R.slope, R.t);
    windows(true, cv + X.out / 2 + 0.08, -X.w / 2 + 1, X.w / 2 - 1, 1, Bw.yE - 1.3, 2, { carved: true });
  }
  // the dragon heads at the west wing's own ridge ends, over the wings' roofs (the beams run out past its gables)
  for (const su of [-1, 1]) dragon(Bw.R.P, su * Bw.R.hs, Bw.R.yR, Bw.R.t);
  // the towers: granite to the eaves, a steep shingled pyramid and its finial, small windows on every storey and face
  for (const T of K.towers) {
    const F = floorOf(T.u, T.v, T.w / 2, T.w / 2), yE = F.y + T.stone;
    box('stone', T.u, T.v, T.w / 2, T.w / 2, F.foot, yE, { top: false });
    box('soffit', T.u, T.v, T.w / 2 + 0.12, T.w / 2 + 0.12, yE - 0.3, yE, { top: false });
    pyramid(T.u, T.v, T.w / 2, yE, T.rise);
    for (let y = F.y + 1.6; y < yE - 1.0; y += 3.1) {
      windows(true, T.v + T.w / 2, T.u - T.w / 2 + 1, T.u + T.w / 2 - 1, 1, y, 1, { w: 0.7, h: 1.0 });
      windows(true, T.v - T.w / 2, T.u - T.w / 2 + 1, T.u + T.w / 2 - 1, -1, y, 1, { w: 0.7, h: 1.0 });
      for (const se of [-1, 1]) windows(false, T.u + se * T.w / 2, T.v - T.w / 2 + 1, T.v + T.w / 2 - 1, se, y, 1, { w: 0.7, h: 1.0 });
    }
  }
  // the stone chimneys through the east wing's roof
  for (const u of [-12, -1]) { const yE = A.yE; box('stone', u, -1.2, 0.7, 0.7, yE, yE + Fr.rise + 1.6, {}); }
  // the duplex on its own footprint: its long side along world x, its front (+v) toward the lake (down the shore distance's slope)
  {
    const D = K.duplex, [x, z] = D.at, s = terrain.shoreDistance(x, z + 3) - terrain.shoreDistance(x, z - 3) > 0 ? -1 : 1;
    O = { x, z, fu: [1, 0], fv: [0, s] };
    const Db = block(0, 0, D.len / 2, D.dep / 2, D, true, { winFront: 3, winBack: 3, winEnds: 1 });
    corners(0, 0, D.len / 2, D.dep / 2, Db.F.y + D.stone, Db.yE);
    const Q = D.porch, Pb = block(0, D.dep / 2 + Q.dep / 2 - 0.1, Q.w / 2, Q.dep / 2, { stone: Q.stone, logs: 0, rise: Q.rise }, false, { roofO: { ends: [1], gableMat: 'stone' } });
    box('door', 0, D.dep / 2 + 0.06, 0.6, 0.05, Pb.F.y, Pb.F.y + 2.0, {});
  }
  return [...parts.values()];
}
