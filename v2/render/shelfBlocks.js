// The granite blocks of the shelf round Fannette Island: jointed Sierra granite, not rounded domes. Inside the shelf's zone
// (a disc over the island and its shallow shelf; the deep water round it holds no stones, so the edge is never seen) every
// stone of the bed (the painted layers of render/bed.js, their 3D twins and the waterline blocks of render/rocks.js) and
// every shore rock on the island is a block: a convex body cut from the unit ball by eleven planes (four near-upright sides at
// a block's own turn, a tilted flat top, four corner breaks, two breaks across the top), each stone its own from a small
// seed. The painted twin draws the same planes from above (the footprint, the flat top, the bevels, the cast shadow), so
// a painted block and its 3D twin agree. The stones stand in clusters with open sand between them (a value noise on the
// stone's cell), each shrunk by its own share, the big ones rarer. Outside the zone nothing here changes a number.
//   SHELF                      the zone, the clusters, the shrink, the granite's colours
//   SHELF_ZONE_WGSL            shelfZone(p) → 1 inside the zone
//   SHELF_KEEP_WGSL            shelfKeep(c, r) → the share of a cell's stone kept (needs hash2: render/bed.js BED_HASH_WGSL)
//   BLOCK_WGSL                 bkPlanes(seed), bkCut(dir, planes) (the 3D vertex), bkTop(p2, planes) (the paint)
//   SHELF_ROCK_WGSL            shelfRock(...) the granite's albedo over and under the water (needs vnoise(vec2f))
//   SHELF_PAINT_WGSL           shelfBlock(...) the painted block, shelfPaintAlbedo(...) (needs bedCellAt, BL, vnoise)
//   blockPlanes, blockCut, shelfZone   the JS twins (the tests)
export const SHELF = Object.freeze({
  zone: Object.freeze([-50, 45, 165]),          // x, z, r (m): Fannette Island and its shelf (the mainland's shoals lie outside)
  shrink: Object.freeze([0.35, 1.0]),            // a stone's radius × its own share between these (many middling, few full size)
  fit: 1.25,                                    // × r: the room a block's corners need inside its cell
  cluster: Object.freeze({ m: [22, 8], on: [0.38, 0.54], gap: 0.0 }),   // the clusters' two noise scales (m), the threshold's span, the share kept in the gaps
  big: Object.freeze({ r: [1.0, 2.6], share: 0.8 }),
  shallow: Object.freeze([0.8, 1.6, 0.9]),      // m of water, m, the share kept: the wash keeps its stones whatever the clusters say   // stones from r[0] to r[1] m thin to this share (big blocks are rarer)
  foot: 1.12,                                   // the 3D stone's footprint over its radius (render/rocks.js ROCK_BED_WGSL's scale)
  tall: Object.freeze([0.7, 1.6]),              // a waterline block's height × its own share between these (flat shelves to tall split blocks)
  // linear albedo: the granite's grey, white and buff (each block its own), the tan periphyton film under water, the dark
  // olive-grey of the wet rock at the waterline
  grey: Object.freeze([0.38, 0.38, 0.37]), white: Object.freeze([0.53, 0.53, 0.51]), buff: Object.freeze([0.50, 0.45, 0.37]),
  film: Object.freeze([0.48, 0.39, 0.24]), algae: Object.freeze([0.085, 0.085, 0.06]),
});
export const BLOCK_PLANES = 11;
const f = (x, d = 4) => x.toFixed(d);
const v3 = (a) => `vec3f(${a.map((x) => f(x)).join(', ')})`;

// --- the JS twins ---
export const shelfZone = (x, z, S = SHELF) => (Math.hypot(x - S.zone[0], z - S.zone[1]) < S.zone[2] ? 1 : 0);
const bkU = (x) => { let h = x >>> 0; h ^= h >>> 16; h = Math.imul(h, 0x7feb352d) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x846ca68b) >>> 0; h ^= h >>> 16; return h >>> 0; };
export const blockRand = (seed, i) => (bkU((Math.imul(seed >>> 0, 747796405) + Math.imul(i, 2891336453) + 12345) >>> 0) >>> 8) / 16777216;
const mix = (a, b, t) => a + (b - a) * t;
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
// a block's planes: [nx, ny, nz, d] × 11 (the unit ball's points with n · p <= d for every plane)
export function blockPlanes(seed) {
  const yaw = blockRand(seed, 0) * Math.PI * 2, out = [];
  for (let k = 0; k < BLOCK_PLANES; k++) {
    const a = blockRand(seed, 3 * k + 1), b = blockRand(seed, 3 * k + 2), c = blockRand(seed, 3 * k + 3);
    let ang, ny, d;
    if (k < 4) { ang = yaw + k * Math.PI / 2 + (a - 0.5) * 0.9; ny = mix(0.08, 0.5, b); d = k % 2 ? mix(0.36, 0.7, c) : mix(0.48, 0.85, c); }
    else if (k === 4) { out.push([...unit([(a - 0.5) * 0.7, 1, (b - 0.5) * 0.7]), mix(0.55, 0.9, c)]); continue; }
    else if (k < 9) { ang = yaw + Math.PI / 4 + (k - 5) * Math.PI / 2 + (a - 0.5) * 0.6; ny = mix(0.1, 0.7, b); d = mix(0.55, 0.9, c); }
    else { ang = a * Math.PI * 2; ny = k === 9 ? mix(0.45, 0.9, b) : mix(0.9, 1.6, b); d = mix(0.55, 0.85, c); }
    out.push([...unit([Math.cos(ang), ny, Math.sin(ang)]), d]);
  }
  return out;
}
// the block's radius along a unit direction (at most 1: the ball) and the face's normal there
export function blockCut(dir, planes) {
  let rho = 1, n = dir;
  for (const [nx, ny, nz, d] of planes) { const c = nx * dir[0] + ny * dir[1] + nz * dir[2]; if (c > 1e-3 && d / c < rho) { rho = d / c; n = [nx, ny, nz]; } }
  return { rho, n };
}

// --- the WGSL ---
export const SHELF_ZONE_WGSL = `
fn shelfZone(p: vec2f) -> f32 { return step(distance(p, vec2f(${f(SHELF.zone[0], 1)}, ${f(SHELF.zone[1], 1)})), ${f(SHELF.zone[2], 1)}); }`;
export const SHELF_KEEP_WGSL = `
fn sbNoise(p: vec2f) -> f32 {
  let i = floor(p); let w = fract(p); let u = w * w * (3.0 - 2.0 * w);
  return mix(mix(hash2(i).x, hash2(i + vec2f(1.0, 0.0)).x, u.x), mix(hash2(i + vec2f(0.0, 1.0)).x, hash2(i + vec2f(1.0, 1.0)).x, u.x), u.y);
}
// the share of the stone at cell centre c (radius r m before its shrink) that the shelf keeps: clusters with open sand between
fn shelfKeep(c: vec2f, r: f32) -> f32 {
  let n = sbNoise(c / ${f(SHELF.cluster.m[0], 1)}) * 0.65 + sbNoise(c / ${f(SHELF.cluster.m[1], 1)} + vec2f(7.3, 2.9)) * 0.35;
  return mix(${f(SHELF.cluster.gap, 3)}, 1.0, smoothstep(${f(SHELF.cluster.on[0], 3)}, ${f(SHELF.cluster.on[1], 3)}, n)) * mix(1.0, ${f(SHELF.big.share, 3)}, smoothstep(${f(SHELF.big.r[0], 2)}, ${f(SHELF.big.r[1], 2)}, r));
}
// in the wash (under shallow[0] m of water, easing out by shallow[1]) nearly every stone stays: the half-drowned blocks at the island's foot
fn shelfShallow(keep: f32, dep: f32) -> f32 { return max(keep, ${f(SHELF.shallow[2], 2)} * (1.0 - smoothstep(${f(SHELF.shallow[0], 2)}, ${f(SHELF.shallow[1], 2)}, dep))); }`;
export const BLOCK_WGSL = `
fn bkU(x: u32) -> u32 { var h = x; h ^= h >> 16u; h *= 0x7feb352du; h ^= h >> 15u; h *= 0x846ca68bu; h ^= h >> 16u; return h; }
fn bkR(seed: u32, i: u32) -> f32 { return f32(bkU(seed * 747796405u + i * 2891336453u + 12345u) >> 8u) / 16777216.0; }
// a painted stone's seed and its 3D twin's: the stretch and the tone as the 3D record packs them (4 bits each)
fn bkSeed(st: f32, tone: f32) -> u32 { return min(u32(clamp((st - 0.78) / 0.44, 0.0, 1.0) * 15.0 + 0.5), 15u) | (min(u32(tone * 15.0 + 0.5), 15u) << 4u); }
fn bkPlane(seed: u32, k: u32) -> vec4f {
  let yaw = bkR(seed, 0u) * 6.2831853;
  let a = bkR(seed, 3u * k + 1u); let b = bkR(seed, 3u * k + 2u); let c = bkR(seed, 3u * k + 3u);
  var ang = 0.0; var ny = 0.0; var d = 0.0;
  if (k < 4u) { ang = yaw + f32(k) * 1.5707963 + (a - 0.5) * 0.9; ny = mix(0.08, 0.5, b); d = select(mix(0.48, 0.85, c), mix(0.36, 0.7, c), (k & 1u) == 1u); }
  else if (k == 4u) { return vec4f(normalize(vec3f((a - 0.5) * 0.7, 1.0, (b - 0.5) * 0.7)), mix(0.55, 0.9, c)); }
  else if (k < 9u) { ang = yaw + 0.7853982 + f32(k - 5u) * 1.5707963 + (a - 0.5) * 0.6; ny = mix(0.1, 0.7, b); d = mix(0.55, 0.9, c); }
  else { ang = a * 6.2831853; ny = select(mix(0.9, 1.6, b), mix(0.45, 0.9, b), k == 9u); d = mix(0.55, 0.85, c); }
  return vec4f(normalize(vec3f(cos(ang), ny, sin(ang))), d);
}
fn bkPlanes(seed: u32) -> array<vec4f, ${BLOCK_PLANES}> {
  var pl: array<vec4f, ${BLOCK_PLANES}>;
  for (var k = 0u; k < ${BLOCK_PLANES}u; k++) { pl[k] = bkPlane(seed, k); }
  return pl;
}
// a face's own shade (each split face of a block weathers apart): from its normal
fn bkFace(n: vec3f) -> f32 { return mix(0.86, 1.08, fract(sin(dot(floor(n * 6.0 + 0.5), vec3f(12.9898, 78.233, 37.719))) * 43758.5453)); }
// the joints through a block at lp (its unit frame): x the rock's shade across them, y the dark of the lines themselves
fn bkJoints(lp: vec3f, seed: u32) -> vec2f {
  let a1 = bkR(seed, 50u) * 6.2831853; let j1 = dot(lp, normalize(vec3f(cos(a1), (bkR(seed, 51u) - 0.5) * 0.6, sin(a1)))) - (bkR(seed, 52u) - 0.5) * 0.5;
  let a2 = a1 + 1.2 + bkR(seed, 53u); let j2 = dot(lp, normalize(vec3f(cos(a2), (bkR(seed, 54u) - 0.5) * 0.9, sin(a2)))) - (bkR(seed, 55u) - 0.5) * 0.7;
  return vec2f(mix(0.88, 1.08, step(0.0, j1)) * mix(0.94, 1.04, step(0.0, j2)), max((1.0 - smoothstep(0.0, 0.035, abs(j1))) * 0.62, (1.0 - smoothstep(0.0, 0.025, abs(j2))) * 0.4));
}
// the block along unit direction d: xyz the face's normal, w the radius (at most 1: the ball, so a stone's top keeps its clearance)
fn bkCut(d: vec3f, pl: array<vec4f, ${BLOCK_PLANES}>) -> vec4f {
  var o = vec4f(d, 1.0);
  for (var k = 0u; k < ${BLOCK_PLANES}u; k++) { let c = dot(pl[k].xyz, d); if (c > 1e-3 && pl[k].w / c < o.w) { o = vec4f(pl[k].xyz, pl[k].w / c); } }
  return o;
}
// the block from above at p2 (the unit disc): its height, the face's normal, the distance inside its footprint (under 0: outside)
struct BkTop { h: f32, n: vec3f, edge: f32 }
fn bkTop(p2: vec2f, pl: array<vec4f, ${BLOCK_PLANES}>) -> BkTop {
  var o: BkTop; let r2 = dot(p2, p2);
  o.h = sqrt(max(1.0 - r2, 0.0)); o.n = vec3f(p2.x, o.h + 1e-3, p2.y); o.edge = 1.0 - sqrt(r2);
  for (var k = 0u; k < ${BLOCK_PLANES}u; k++) {
    let s = pl[k].w - dot(pl[k].xz, p2);
    if (s / pl[k].y < o.h) { o.h = s / pl[k].y; o.n = pl[k].xyz; }
    o.edge = min(o.edge, s / max(length(pl[k].xz), 0.2));
  }
  return o;
}`;
// the granite on a block (the 3D stones, the shore rocks): p the world point, n its normal, lp the point in the block's own unit
// frame, seed its seed, tq its tone (0-1), near: x 1 where the grain resolves, y where the joints do
// shelfNear(p, R): those two from the pixel's footprint on a stone of footprint radius R m
export const SHELF_ROCK_WGSL = `
const SB_GREY = ${v3(SHELF.grey)}; const SB_WHITE = ${v3(SHELF.white)}; const SB_BUFF = ${v3(SHELF.buff)}; const SB_FILM = ${v3(SHELF.film)}; const SB_ALGAE = ${v3(SHELF.algae)};
fn shelfNear(p: vec3f, R: f32) -> vec2f { let fp = max(length(dpdx(p)), length(dpdy(p))); return vec2f(1.0 - smoothstep(0.004, 0.015, fp), 1.0 - smoothstep(0.012, 0.05, fp / max(R, 0.05))); }
// a block's own granite: grey, white or buff by its tone, lighter or darker
fn shelfTone(tq: f32) -> vec3f {
  let k = fract(tq * 7.31);
  return mix(mix(SB_GREY, SB_WHITE, smoothstep(0.28, 0.42, k)), SB_BUFF, smoothstep(0.6, 0.74, k)) * mix(0.72, 1.06, fract(tq * 3.71));
}
fn shelfRock(p: vec3f, n: vec3f, lp: vec3f, seed: u32, tq: f32, near: vec2f) -> vec3f {
  var g = shelfTone(tq) * bkFace(n);
  // a joint through the block: a thin dark line, the rock a shade apart on its two sides; a second, fainter one across it
  let jt = bkJoints(lp, seed); g *= jt.x * (1.0 - jt.y * near.y);
  // a faint weathered mottle and the salt-and-pepper grain (three octaves, each fading where a pixel no longer resolves it)
  let q = p.xz + p.y * vec2f(0.83, 0.61);
  let fp = max(length(dpdx(p)), length(dpdy(p)));
  g *= 0.84 + 0.32 * vnoise(q * 1.9 + vec2f(tq * 31.0, 0.0));
  let sp = (vnoise(q * 9.0) - 0.5) * (1.0 - smoothstep(0.03, 0.11, fp)) * 0.5 + (vnoise(q * 23.0 + vec2f(3.1, 7.7)) - 0.5) * (1.0 - smoothstep(0.012, 0.045, fp)) * 0.4 + (vnoise(q * 61.0 + vec2f(9.2, 1.4)) - 0.5) * near.x * 0.5;
  g *= 1.0 + sp;
  if (p.y >= 0.0) {
    // over the water: the dry rock weathered over the lake's high level, dark streaks down its steep faces
    let hb = p.y + (vnoise(p.xz * 1.3 + vec2f(tq * 9.0, 0.0)) - 0.5) * 0.25;
    let upper = smoothstep(0.9, 1.5, hb);
    let streak = smoothstep(0.55, 0.85, vnoise(vec2f((p.x + p.z) * 2.6, p.y * 0.35 + tq * 5.0))) * (1.0 - smoothstep(0.35, 0.7, n.y)) * upper;
    g *= mix(1.0, 0.8 + 0.2 * vnoise(q * 0.8 + vec2f(tq * 7.0, 1.0)), upper) * (1.0 - streak * 0.35);
    // the wet rock: darker toward the water, a soft gradient to about 0.9 m (the wash), olive-grey and darkest at the surface
    let wet = 1.0 - smoothstep(0.0, 0.9, hb + (vnoise(q * 3.0) - 0.5) * 0.35);
    g = mix(g, g * 0.4, wet);
    g = mix(g, SB_ALGAE, wet * 0.9 * smoothstep(0.15, 0.7, wet));
  } else {
    // under it the same rock goes on down: the wet band's dark to 0.35 m, then a tan periphyton film on the faces that look up,
    // patchy, thinning with depth (lit tops, the bare grey rock down the sides)
    let d = -p.y;
    let film = (0.4 + 0.6 * smoothstep(0.2, 0.75, n.y)) * (0.5 + 0.5 * smoothstep(0.3, 0.65, vnoise(q * 1.1 + vec2f(tq * 17.0, 0.0))));
    g = mix(g * 0.85, SB_FILM, film * mix(0.9, 0.6, smoothstep(0.8, 5.0, d)));
    g = mix(g, SB_ALGAE * 2.0, (1.0 - smoothstep(0.05, 0.35, d)) * 0.5);
  }
  return g;
}`;
// the painted block (render/bed.js bigLayer calls it inside the zone): the cell's stone as render/rocks.js places its 3D twin
// (bedCellAt), its planes from the same seed, read from above: a hard polygon outline, a flat tilted top, bevelled sides, the
// outline's own shadow on the sand away from the sun, a tight contact line. tone + 2 tells rockAlbedo it is a shelf block
export const SHELF_PAINT_WGSL = `
const SB_FOOT = ${f(SHELF.foot, 3)};
fn shelfBlock(p: vec2f, cell: f32, rMin: f32, rMax: f32, flat: f32, salt: f32, density: f32, sunU: vec3f, soft: f32, dep: f32) -> BL {
  let id = floor(p / cell);
  let bc = bedCellAt(id, cell, rMin, rMax, salt);
  let none = BL(0.0, 0.0, vec3f(0.0, 1.0, 0.0), 2.0, 0.0, 0.0, 1.0);
  if (bc.hx >= density * shelfShallow(bc.keep, dep)) { return none; }
  let R = bc.r * SB_FOOT; let a = bc.r * flat / 1.1;
  let off = vec2f(sunU.x, sunU.z) / sunU.y * (a * 0.7);
  let q0 = p - bc.c;
  let reach = R * 1.3 + length(off) + 0.3;
  if (dot(q0, q0) > reach * reach) { return none; }
  let tone = min(floor(hash2(id + salt + 5.7).x * 15.0 + 0.5), 15.0) / 15.0;
  let pl = bkPlanes(bkSeed(bc.st, tone));
  let t = bkTop(vec2f(q0.x * bc.st, q0.y / bc.st) / R, pl);
  let e = max(0.05, soft / R);   // the edge as wide as the pixel's blur, centred on the outline (a far block stays a filled shape)
  let m = smoothstep(-0.5 * e, 0.5 * e, t.edge);
  let n = normalize(vec3f(t.n.x * bc.st / SB_FOOT, t.n.y * 1.1 / flat, t.n.z / (bc.st * SB_FOOT)));
  let ts = bkTop(vec2f((q0.x + off.x) * bc.st, (q0.y + off.y) / bc.st) / R, pl);
  let shadeC = smoothstep(-0.5 * e, 0.5 * e, ts.edge) * (1.0 - m);
  let contact = (1.0 - smoothstep(0.0, 0.06, -t.edge)) * (1.0 - m) * 0.5 * (1.0 - smoothstep(0.05, 0.12, e));   // a thin dark line at the foot, near only (a ring all round reads as an outline)
  let jt = bkJoints(vec3f(q0.x * bc.st / R, max(t.h, 0.0), q0.y / (bc.st * R)), bkSeed(bc.st, tone));
  return BL(m, max(t.h, 0.0) * a * step(0.0, t.edge), n, tone + 2.0, shadeC, contact, jt.x * (1.0 - jt.y * (1.0 - smoothstep(0.012, 0.05, soft / R))));
}
const SB_GREY = ${v3(SHELF.grey)}; const SB_WHITE = ${v3(SHELF.white)}; const SB_BUFF = ${v3(SHELF.buff)}; const SB_FILM = ${v3(SHELF.film)};
fn shelfPaintAlbedo(p: vec2f, tq: f32, n: vec3f, blur: f32, dep: f32) -> vec3f {
  let near = 1.0 - smoothstep(0.3, 1.0, blur);
  let k = fract(tq * 7.31);
  var g = mix(mix(SB_GREY, SB_WHITE, smoothstep(0.28, 0.42, k)), SB_BUFF, smoothstep(0.6, 0.74, k)) * mix(0.72, 1.06, fract(tq * 3.71)) * bkFace(n);
  g *= 1.0 + (vnoise(p * 1.9 + vec2f(tq * 31.0, 0.0)) - 0.5) * 0.14 * near;
  let film = (0.4 + 0.6 * smoothstep(0.2, 0.75, n.y)) * mix(0.75, 0.5 + 0.5 * smoothstep(0.3, 0.65, vnoise(p * 1.1 + vec2f(tq * 17.0, 0.0))), near);
  return mix(g * 0.85, SB_FILM, film * mix(0.9, 0.6, smoothstep(0.8, 5.0, dep)));
}`;
