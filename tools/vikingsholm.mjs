// Vikingsholm at the head of Emerald Bay, as the landmarks' parts (v2/render/landmarks.js draws them; tools/v2-landmarks-bake.mjs
// bakes them into v2/assets/towns/landmarks.json in place of v1's single stone box). Pure: no DOM, no GPU, no three.js.
// What it is (Wikipedia "Vikingsholm", California State Parks): a 38-room Scandinavian house of 1929, its wings round a courtyard
// behind the front range, a three-storey and a two-storey tower, gabled sod roofs with their grass, granite boulder walls below and
// dark hand-hewn timber above, small-paned windows; a separate duplex (now the visitor centre) beside it, all set back among the trees
// behind the beach. The massing is ours from public photos (looked at, not traced): no published plan gives its dimensions.
//   VIKINGSHOLM (module)           the sizes (m) and the materials (the landmarks' kinds: 0 plain, 1 stone, 2 sod)
//   vikingsholmParts(terrain)      → [{ who: 'house', kind, a, b, rough, double, pos, nrm, idx }] on the terrain (heightAt,
//                                    shoreDistance) at its landmark spot (terrain.landmarks.house), its front to the water

const VIKINGSHOLM = Object.freeze({
  front: Object.freeze({ len: 40, dep: 9.5, stone: 3.4, timber: 3.0, rise: 3.3, split: 4 }),   // the front range along the shore: two storeys north of
  // split (u), a lower storey and a half south of it, set back; a gabled porch over the door
  low: Object.freeze({ stone: 3.2, timber: 1.7, rise: 3.0, back: 1.2 }),
  porch: Object.freeze({ u: -6, w: 4.2, dep: 3.2, stone: 2.7, timber: 0, rise: 2.2 }),
  wing: Object.freeze({ wid: 8, len: 22, stone: 3.2, timber: 2.4, rise: 2.9 }),      // a wing back from each end of it
  back: Object.freeze({ dep: 7, stone: 2.8, timber: 0, rise: 2.6 }),                  // the back range closing the courtyard: one storey
  towers: Object.freeze([
    Object.freeze({ u: -17.5, v: 6.2, w: 6.2, stone: 3.6, timber: 7.4, rise: 4.6 }),   // the three-storey tower at the front's north end
    Object.freeze({ u: 15.5, v: -6.8, w: 5.0, stone: 3.4, timber: 3.6, rise: 3.8 }),   // the two-storey tower where the south wing meets the front
  ]),
  duplex: Object.freeze({ u: 40, v: -8, len: 15, dep: 8, stone: 0.9, timber: 2.8, rise: 2.6 }),   // the separate duplex beside the house
  eave: 0.7, sodT: 0.32, foot: 0.5,
  mat: Object.freeze({
    stone: Object.freeze({ kind: 1, a: 0x6d685e, b: 0x3a3631, rough: 0.92 }),    // granite boulders, grey with dark joints
    timber: Object.freeze({ kind: 0, a: 0x231810, rough: 0.9 }),                  // hand-hewn logs, dark-stained
    sod: Object.freeze({ kind: 2, a: 0x58633a, b: 0x3a4628, rough: 1 }),          // the turf on the roofs in July
    soffit: Object.freeze({ kind: 0, a: 0x2e231a, rough: 0.9 }),                  // the boards under the eaves, the barge boards
    glass: Object.freeze({ kind: 0, a: 0x121416, rough: 0.6 }),
    trim: Object.freeze({ kind: 0, a: 0x5a2a22, rough: 0.8 }),                    // the painted frames round the windows and doors
    door: Object.freeze({ kind: 0, a: 0x4a3426, rough: 0.85 }),
  }),
});

const r3 = (v) => Math.round(v * 1000) / 1000 + 0;
const r4 = (v) => Math.round(v * 10000) / 10000 + 0;

export function vikingsholmParts(terrain, K = VIKINGSHOLM) {
  const H = terrain.landmarks.house;
  // its front to the water: down the shore distance's slope at the spot; u along the shore, v toward the lake
  const e = 2, gx = terrain.shoreDistance(H.x + e, H.z) - terrain.shoreDistance(H.x - e, H.z), gz = terrain.shoreDistance(H.x, H.z + e) - terrain.shoreDistance(H.x, H.z - e);
  const gl = Math.hypot(gx, gz) || 1, fv = [-gx / gl, -gz / gl], fu = [-fv[1], fv[0]];
  const W = (u, y, v) => [H.x + fu[0] * u + fv[0] * v, y, H.z + fu[1] * u + fv[1] * v];
  const N = (nu, ny, nv) => [fu[0] * nu + fv[0] * nv, ny, fu[1] * nu + fv[1] * nv];
  const parts = new Map();
  const part = (name) => { if (!parts.has(name)) parts.set(name, { who: 'house', ...K.mat[name], b: K.mat[name].b ?? K.mat[name].a, double: false, pos: [], nrm: [], idx: [] }); return parts.get(name); };
  // a flat face: corners (u, y, v) in order round it, its normal (u, y, v)
  // (wound counter-clockwise seen from the normal's side: the landmarks' shader turns a back face's normal round)
  const face = (name, q0, n) => {
    const p = part(name), base = p.pos.length / 3, wn = N(...n), l = Math.hypot(...wn);
    const w = q0.map((c) => W(...c)), d1 = [0, 1, 2].map((k) => w[1][k] - w[0][k]), d2 = [0, 1, 2].map((k) => w[2][k] - w[0][k]);
    const g = [d1[1] * d2[2] - d1[2] * d2[1], d1[2] * d2[0] - d1[0] * d2[2], d1[0] * d2[1] - d1[1] * d2[0]];
    const q = g[0] * wn[0] + g[1] * wn[1] + g[2] * wn[2] < 0 ? [...w].reverse() : w;
    for (const c of q) { p.pos.push(...c.map(r3)); p.nrm.push(...wn.map((x) => r4(x / l))); }
    if (q.length === 4) p.idx.push(base, base + 1, base + 2, base, base + 2, base + 3); else p.idx.push(base, base + 1, base + 2);
  };
  // a box in the house's frame: centre (u, v), half sizes (hu, hv), from y0 to y1; sides: which faces (top, bottom, the four walls)
  const box = (name, u, v, hu, hv, y0, y1, { top = true, bottom = false } = {}) => {
    const c = (su, y, sv) => [u + su * hu, y, v + sv * hv];
    if (top) face(name, [c(-1, y1, -1), c(-1, y1, 1), c(1, y1, 1), c(1, y1, -1)], [0, 1, 0]);
    if (bottom) face(name, [c(-1, y0, -1), c(1, y0, -1), c(1, y0, 1), c(-1, y0, 1)], [0, -1, 0]);
    face(name, [c(-1, y0, 1), c(1, y0, 1), c(1, y1, 1), c(-1, y1, 1)], [0, 0, 1]);
    face(name, [c(1, y0, -1), c(-1, y0, -1), c(-1, y1, -1), c(1, y1, -1)], [0, 0, -1]);
    face(name, [c(1, y0, 1), c(1, y0, -1), c(1, y1, -1), c(1, y1, 1)], [1, 0, 0]);
    face(name, [c(-1, y0, -1), c(-1, y0, 1), c(-1, y1, 1), c(-1, y1, -1)], [-1, 0, 0]);
  };
  // the ground under a footprint (its highest and lowest point on a 2 m grid)
  const ground = (u, v, hu, hv) => {
    let lo = Infinity, hi = -Infinity;
    for (let a = -hu; a <= hu + 1e-6; a += Math.max(1, hu / 6)) for (let b = -hv; b <= hv + 1e-6; b += Math.max(1, hv / 4)) { const [x, , z] = W(u + a, 0, v + b); const y = terrain.heightAt(x, z); lo = Math.min(lo, y); hi = Math.max(hi, y); }
    return { lo, hi };
  };
  const floorOf = (u, v, hu, hv) => { const g = ground(u, v, hu, hv); return { y: g.hi + 0.15, foot: g.lo - K.foot }; };
  // a gabled sod roof over a block (ridge along u when alongU, else along v): two thick turf slopes with their boards under, the
  // turf's edge and the barge boards; the gable ends in timber down to the eaves
  const roof = (u, v, hu, hv, yE, rise, alongU) => {
    const o = K.eave, t = K.sodT;
    // in the roof's own frame: s along the ridge (half length hs), d across it (half depth hd)
    const hs = (alongU ? hu : hv) + o * 0.8, hd = (alongU ? hv : hu) + o;
    const P = (s, y, d) => (alongU ? [u + s, y, v + d] : [u + d, y, v + s]);
    const n3 = (ns, ny, nd) => (alongU ? [ns, ny, nd] : [nd, ny, ns]);
    const slope = rise / (hd - o), yEave = yE - o * slope, yR = yE + rise;
    for (const sd of [-1, 1]) {
      const nl = Math.hypot(1, slope), n = n3(0, 1 / nl, sd * slope / nl);
      face('sod', [P(-hs, yEave + t, sd * hd), P(hs, yEave + t, sd * hd), P(hs, yR + t, 0), P(-hs, yR + t, 0)], n);   // the turf
      face('soffit', [P(-hs, yEave, sd * hd), P(-hs, yR, 0), P(hs, yR, 0), P(hs, yEave, sd * hd)], n3(0, -1 / nl, -sd * slope / nl));   // the boards under
      face('sod', [P(-hs, yEave, sd * hd), P(hs, yEave, sd * hd), P(hs, yEave + t, sd * hd), P(-hs, yEave + t, sd * hd)], n3(0, 0, sd));   // the turf's edge at the eave
      for (const ss of [-1, 1]) face('soffit', [P(ss * hs, yEave, sd * hd), P(ss * hs, yR, 0), P(ss * hs, yR + t, 0), P(ss * hs, yEave + t, sd * hd)], n3(ss, 0, 0));   // the barge boards
    }
    const ws = alongU ? hu : hv, wd = alongU ? hv : hu;
    for (const ss of [-1, 1]) {   // the gable ends: timber from the eaves to the ridge
      const q = [P(ss * ws, yE, -wd), P(ss * ws, yE, wd), P(ss * ws, yE + rise * wd / (hd - o), 0)];
      face('timber', q, n3(ss, 0, 0));
    }
  };
  // windows on a wall: n of them, centred at y, along the wall at v (sign sv) from u0 to u1 (or along u at fixed u when side)
  const windows = (alongU, c, s0, s1, sv, y, n, w = 0.9, h = 1.15) => {
    for (let k = 0; k < n; k++) {
      const s = s0 + (s1 - s0) * (k + 0.5) / n;
      const P = (ds, dy, out) => (alongU ? [s + ds, y + dy, c + sv * out] : [c + sv * out, y + dy, s + ds]);
      const nn = alongU ? [0, 0, sv] : [sv, 0, 0];
      const quad = (name, hw, hh, out) => { const q = [P(-hw, -hh, out), P(hw, -hh, out), P(hw, hh, out), P(-hw, hh, out)]; face(name, q, nn); };
      quad('trim', w / 2 + 0.12, h / 2 + 0.12, 0.04); quad('glass', w / 2, h / 2, 0.06);
      for (const dy of [-h / 2 - 0.12, 0]) quad('trim', w / 2 + 0.12, 0.035, 0.07);   // the sill and the transom bar
      quad('trim', 0.035, h / 2, 0.07);   // the mullion
    }
  };
  // a block of the house: granite storey, timber storeys over it, the roof; windows on its long faces
  const block = (u, v, hu, hv, B, alongU, { winFront = 0, winBack = 0, winEnds = 0 } = {}) => {
    const F = floorOf(u, v, hu, hv), yS = F.y + B.stone, yE = yS + B.timber;
    box('stone', u, v, hu, hv, F.foot, yS, { top: false });
    if (B.timber > 0) { box('timber', u, v, hu + 0.08, hv + 0.08, yS, yE, { top: false }); box('soffit', u, v, hu + 0.14, hv + 0.14, yS - 0.12, yS + 0.06, { top: false }); }   // the sill log over the granite
    roof(u, v, hu, hv, B.timber > 0 ? yE : yS, B.rise, alongU);
    const L = alongU ? hu : hv, D = alongU ? hv : hu, c = alongU ? v : u, s = alongU ? u : v;
    const levels = [F.y + B.stone * 0.55, ...(B.timber > 0 ? [yS + Math.min(B.timber, 3) * 0.55] : []), ...(B.timber > 4 ? [yS + 3 + (B.timber - 3) * 0.5] : [])];
    for (const y of levels) {
      const off = y > yS ? 0.08 : 0;
      if (winFront) windows(alongU, c + D + off, s - L + 1.5, s + L - 1.5, 1, y, winFront);
      if (winBack) windows(alongU, c - D - off, s - L + 1.5, s + L - 1.5, -1, y, winBack);
      if (winEnds) for (const se of [-1, 1]) windows(!alongU, s + se * (L + off), c - D + 1, c + D - 1, se, y, winEnds);
    }
    return F;
  };
  const Fr = K.front, Wg = K.wing, Bk = K.back;
  // the front range: its long side to the lake (v > 0): the two-storey part, the lower part set back, the porch and its door
  const uA0 = -Fr.len / 2, uA1 = Fr.split, uB1 = Fr.len / 2, Lo = K.low, Po = K.porch;
  const F0 = block((uA0 + uA1) / 2, 0, (uA1 - uA0) / 2, Fr.dep / 2, Fr, true, { winFront: 6, winBack: 5 });
  block((uA1 + uB1) / 2, -Lo.back / 2, (uB1 - uA1) / 2, Fr.dep / 2 - Lo.back / 2, Lo, true, { winFront: 4, winBack: 3 });
  const Fp = block(Po.u, Fr.dep / 2 + Po.dep / 2 - 0.2, Po.w / 2, Po.dep / 2, Po, false, {});
  box('door', Po.u, Fr.dep / 2 + Po.dep - 0.15, 0.75, 0.05, Fp.y, Fp.y + 2.1, {});
  box('trim', Po.u, Fr.dep / 2 + Po.dep - 0.12, 0.9, 0.04, Fp.y + 2.1, Fp.y + 2.3, {});
  // the two wings back from its ends, the back range between them round the courtyard
  for (const su of [-1, 1]) block(su * (Fr.len / 2 - Wg.wid / 2), -Fr.dep / 2 - Wg.len / 2 + 0.5, Wg.wid / 2, Wg.len / 2, Wg, false, { winFront: 0, winBack: 0, winEnds: 0, ...(su > 0 ? {} : {}) });
  block(0, -Fr.dep / 2 - Wg.len + Bk.dep / 2 + 0.5, Fr.len / 2 - Wg.wid, Bk.dep / 2, Bk, true, { winFront: 5 });
  // the wings' windows on their outer faces (u = ±): along v
  for (const su of [-1, 1]) {
    const uo = su * (Fr.len / 2), Fw = floorOf(su * (Fr.len / 2 - Wg.wid / 2), -Fr.dep / 2 - Wg.len / 2, Wg.wid / 2, Wg.len / 2);
    for (const y of [Fw.y + Wg.stone * 0.55, Fw.y + Wg.stone + Wg.timber * 0.55]) windows(false, uo + su * (y > Fw.y + Wg.stone ? 0.08 : 0), -Fr.dep / 2 - Wg.len + 1.5, -Fr.dep / 2 - 1, su, y, 4);
  }
  // the towers: square, a steep gabled sod roof each, small windows on every storey and face
  for (const T of K.towers) block(T.u, T.v, T.w / 2, T.w / 2, { stone: T.stone, timber: T.timber, rise: T.rise }, T.u < 0, { winFront: 1, winBack: 1, winEnds: 1 });
  // the stone chimneys through the front range's roof
  for (const u of [-12, -1]) { const yE = F0.y + Fr.stone + Fr.timber; box('stone', u, -1.2, 0.7, 0.7, yE, yE + Fr.rise + 1.6, {}); }
  // the duplex beside it: one timber storey on a granite foot under its sod roof
  const D = K.duplex;
  block(D.u, D.v, D.len / 2, D.dep / 2, D, true, { winFront: 4, winBack: 3, winEnds: 1 });
  return [...parts.values()];
}
