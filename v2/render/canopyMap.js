// The canopy map (air mode only): a top-down map round the eye of what the trees do to the ground under them, read by the terrain
// (render/terrain.js CANOPY_MAP_READ). Each tree the forest holds (the lidar's crowns, the rules' slots, the yard trees:
// the same records the cards draw; no shrubs: air mode draws none) is drawn into it as two soft shapes:
//   shade    (r) its crown's disc straight down: the ground under a crown is always in its shade (the sky's light too)
//   shadow   (g) its shadow along the sun: the crown, a cone from its base (the crown's widest) to its top, swept along the sun's
//            line over the ground at the tree's foot, and its stem from the foot to the crown; long at a low sun, at its foot at noon
// It is a render pass (the blend adds, the target saturates: overlapping shadows build up into solid shade), into a two-channel target, then packed into a buffer
// the terrain reads (its fragment's sampled textures are all taken). The map is centred a little ahead of the eye and re-made when
// the eye has moved an eighth of its extent, the sun has moved, or the trees have: the draws spread over `slices` frames into the
// target while the terrain keeps reading the last map, then the pack after a frame's draws and the record's swap at the next frame's
// update (so no frame reads the new window over the old map). The buffer holds two maps: the pack writes the half not shown, and
// on the swap the terrain fades from the old map to the new over `fade` frames (each read in its own window), so a new window, a
// new texel or a moved sun never steps the ground's shade in one frame; the next rebuild waits for the fade. Never in Sail:
// the forest calls it only in air mode, and the terrain's read is off until the first map is in.
//   const M = createCanopyMap({ device, reg, inst, tier })   tier: 'full' (1 m texels, 1,024²) | 'half' (2 m, 512²)
//   M.update({ eye, fwd, sun, agl, ranges, version, all }) → true when the terrain's record changed (a map packed last frame swapped in);
//                       agl: the eye over the ground (m): the texel grows with it (aglTexel), so a high eye sees a wider map, never one
//                       finer than its pixels
//   M.encode(enc, ts)   the frame's slice (a render pass) or the pack (a compute pass): the forest's own graph pass 'canopy-map' (ts: its
//                       timestamps); false when there is no work this frame
//   M.U                 the terrain's record: [x0, z0, texel, n,  on, old's weight, the shown half, 0,  the old's x0, z0, texel, 0]
//   M.buffer            the two packed maps, n² u32 each (a texel: shade | shadow << 8)
//   M.coarse(on)        the air step: 2 × the texel, the same texels (twice the reach, a quarter of the work)
//   M.probe(trees, sun) test only: a tree (or a few) drawn alone into a 256² map at 1 m round the first's foot, read back (makes
//                       its resources)
import { CANOPY } from '../forest/canopy.js';
import { SPECIES } from '../forest/trees.js';
import { N_LAYERS } from '../forest/format.js';

export const CANOPY_MAP = Object.freeze({
  full: Object.freeze({ n: 1024, texel: 1 }),
  half: Object.freeze({ n: 512, texel: 2 }),
  slices: 12,          // frames a rebuild's draws spread over (0.2 s at 60 fps)
  move: 0.125,         // re-made when the centre it wants is this share of the extent off
  sunMove: 0.012,      // or the shadow's reach per metre of height moved this much (m / m: a 30 m tree's tip steps 0.36 m)
  ahead: 0.3,          // the centre ahead of the eye along the view's level direction (× the extent × its level share)
  kMax: 3.5,           // the shadow's reach over the tree's height at most (a sun about 16° up): a lower sun's shadows stop growing
  stem: 0.35,          // m: the stem's half-width in its shadow
  penumbra: 0.0093,    // the shadow's edge widens by this per metre from the crown (the sun's 0.53 deg)
  tailThin: 0.35,      // and its far end keeps 1 - this of its darkness
  tipTexels: 0.6,      // the shadow's tip ends round, this many texels across its radius (a sharper one thins away between texels)
  ragged: 0.3,         // the shadow's edge wanders by this share of its local radius (the crown's lobes and gaps), and its core
  dapple: 0.25,        // lets through up to this share of the sun in small patches (the light between the branches; none at the
                       // shadow's far end: the crown's narrow top)
  edge: 0.15,          // the terrain's blend into the far rule over the map's edge, a share of its extent
  aglTexel: 125,       // m of the eye over the ground a texel's size doubles for (1, 2 or 4 × the tier's), with a margin each way
  fade: 16,            // frames the terrain fades from the old map to a new one over
  // the stand's mean shadow (cmapStand): what share of a stand's floor a low sun leaves lit, from the canopy grid's cover. A tree's
  // shadow on level ground covers its crown's disc plus a band 2 R wide and its crown's length × cot(sun) long, so the floor's lit share
  // is (1 - cover)^(1 + e · cot(sun) · top) with e = 2 · 0.6 / (π · 2.5 m): a closed stand under a low sun is dark floor and lit
  // crowns, its clearings lit, their edges shaded from the stand upsun (the cover read along the sun out to `reach` × cot(sun))
  stand: Object.freeze({ e: 0.153, reach: 14, k: 0.9, sun: Object.freeze([0.24, 0.42]), fp: Object.freeze([1.5, 3]),
    open: Object.freeze([0.03, 0.12]) }),   // the cover over which the ground is a stand, not open ground
});
// the texel's scale for an eye agl m over the ground, kept at `was` while the eye stays within a margin of its band
export function aglScale(agl, was = 1) {
  const r = Math.max(0, agl) / CANOPY_MAP.aglTexel;
  if (r >= was * 0.8 && r < was * 2.2) return was;
  return Math.min(4, Math.max(1, 2 ** Math.floor(Math.log2(Math.max(r, 1)))));
}
// the terrain's read: under a crown the sky's light falls by skyUnder (the crown hides part of the sky above it)
export const CANOPY_MAP_LOOK = Object.freeze({ skyUnder: 0.35 });
// the crowns' shape and opacity by the record's data layer (forest/format.js LAYERS, then the extra data layers): the crown base
// over the height (render/forest.js SHAPES cb), how much sun a crown stops (an open pine less than a dense fir; a snag little), and
// the widest the card draws its crown over the tree's height (render/forest.js: SXZ_MAX × rho; the snag 1.6 × rho); the shrub's layer is never
// drawn (the pine's row fills it)
const KIND = { pine: [0.4, 0.72, 0.42], lodgepole: [0.45, 0.7, 0.24], whitefir: [0.06, 0.88, 0.47], redfir: [0.07, 0.9, 0.43], cedar: [0.05, 0.86, 0.47],
  snag: [0.55, 0.25, 0.14], aspen: [0.36, 0.7, 0.46], jeffrey: [0.39, 0.72, 0.48] };
const kindOf = (id) => KIND[Object.keys(KIND).find((k) => id.startsWith(k))] ?? KIND.pine;
export const CROWN_OF = Object.freeze(Array.from({ length: 16 }, (_, dl) => {
  const s = dl < N_LAYERS ? SPECIES[dl] : SPECIES.find((x) => x.data === dl);
  return Object.freeze(kindOf(s?.id ?? 'pine'));
}));

const f = (x) => (Number.isInteger(x) ? `${x}.0` : String(x));
// the map's record: the window (x0, z0, its texel, n), the shadow's reach per metre of height along x and z
const COMMON = `
struct MU { x0: f32, z0: f32, texel: f32, n: f32, k: vec4f }   // k: the shadow's reach x, z; the half the pack writes (its first word)
@group(0) @binding(0) var<uniform> M: MU;`;

export const CANOPY_MAP_WGSL = `${COMMON}
@group(0) @binding(1) var<storage, read> inst: array<vec4f>;
var<private> CROWN: array<vec3f, 16> = array<vec3f, 16>(${CROWN_OF.map(([cb, a, w]) => `vec3f(${f(cb)}, ${f(a)}, ${f(w)})`).join(', ')});
struct MV { @builtin(position) pos: vec4f, @location(0) w: vec2f, @location(1) @interpolate(flat) a: vec4f, @location(2) @interpolate(flat) b: vec4f, @location(3) @interpolate(flat) kind: vec2f }
// a tree's two quads (6 vertices each): 0-5 its crown's disc (shade), 6-11 its shadow's capsule round the line from its foot to its
// top's shadow; a record not valid, a shrub's (air mode draws none: its shade would be a dark disc on the ground), or out of the
// window, is put off the target
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> MV {
  let rec = inst[ii]; let p = bitcast<u32>(rec.w);
  var o: MV; o.pos = vec4f(2.0, 2.0, 2.0, 1.0);
  if (((p >> 22u) & 3u) != 2u) { return o; }
  let h = f32(p & 1023u) * 0.1; let r = f32((p >> 10u) & 255u) * 0.1; let c = CROWN[(p >> 18u) & 15u];
  let R = clamp(${f(CANOPY.crownK)} * r, 0.5, min(${f(CANOPY.rMax)}, c.z * h));   // (no wider than its card draws it)
  let foot = rec.xy; let tip = foot + M.k.xy * h;
  let shadow = vi >= 6u; let q = vi % 6u;
  let corner = vec2f(select(-1.0, 1.0, q == 1u || q == 2u || q == 4u), select(-1.0, 1.0, q == 2u || q == 4u || q == 5u));
  let pad = M.texel;
  var w: vec2f;
  if (!shadow) { w = foot + corner * (R + pad); }
  else {
    // the quad round the segment foot → tip, R + a texel wide on every side
    let L = length(tip - foot); let ax = select(vec2f(1.0, 0.0), (tip - foot) / max(L, 1e-4), L > 1e-4); let side = vec2f(-ax.y, ax.x);
    w = foot + ax * (select(-R - pad, L + R + pad, corner.x > 0.0)) + side * corner.y * (R + pad);
  }
  let ext = M.texel * M.n;
  let uv = (w - vec2f(M.x0, M.z0)) / ext;
  o.pos = vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, 0.5, 1.0);
  o.w = w; o.a = vec4f(foot, foot + M.k.xy * h * c.x); o.b = vec4f(tip, R, h); o.kind = vec2f(select(0.0, 1.0, shadow), c.y);
  return o;
}
// value noise in [0, 1] on a unit grid (a hash per corner): the crowns' lobes and the dapples, fixed to the ground so a rebuild
// draws them where they were
fn cmH(q: vec2f) -> f32 {
  var h = (bitcast<u32>(vec2i(q).x) * 0x8da6b343u) ^ (bitcast<u32>(vec2i(q).y) * 0xd8163841u);
  h = (h ^ (h >> 15u)) * 0x2c1b3c6du; h = h ^ (h >> 12u);
  return f32(h & 65535u) / 65535.0;
}
fn cmNoise(x: vec2f) -> f32 {
  let i = floor(x); let u = x - i; let w = u * u * (3.0 - 2.0 * u);
  return mix(mix(cmH(i), cmH(i + vec2f(1.0, 0.0)), w.x), mix(cmH(i + vec2f(0.0, 1.0)), cmH(i + vec2f(1.0, 1.0)), w.x), w.y);
}
// the distance from p to a cone's shadow: a disc of radius r1 at a narrowing to a disc of radius r2 whose far edge is b (iq's uneven
// capsule; r2 about a texel, so the thin tip is not lost between texels and ends at b); a disc alone when the shadow is shorter
fn coneShadow(p: vec2f, a: vec2f, b: vec2f, r1: f32, r2: f32) -> f32 {
  let L0 = length(b - a);
  if (L0 <= r1) { return length(p - a) - r1; }
  let ax = (b - a) / L0; let L = L0 - r2;
  let q0 = vec2f(abs(dot(p - a, vec2f(-ax.y, ax.x))), dot(p - a, ax));
  let s = (r1 - r2) / L; let cs = sqrt(max(1.0 - s * s, 0.0));
  let k = dot(q0, vec2f(-s, cs));
  if (k < 0.0) { return length(q0) - r1; }
  if (k > cs * L) { return length(q0 - vec2f(0.0, L)) - r2; }
  return dot(q0, vec2f(cs, s)) - r1;
}
fn segDist(p: vec2f, a: vec2f, b: vec2f) -> f32 { let ba = b - a; let t = clamp(dot(p - a, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0); return length(p - a - ba * t); }
@fragment fn fs(v: MV) -> @location(0) vec4f {
  let foot = v.a.xy; let base = v.a.zw; let tip = v.b.xy; let R = v.b.z;
  var d: f32; var soft = M.texel; var k = v.kind.y;
  if (v.kind.x < 0.5) { d = length(v.w - foot) - 0.9 * R; soft = max(0.5 * R, M.texel); }   // (the shade's edge soft over half the crown)
  else {
    // away from the crown the shadow softens (the sun's disc: a penumbra of its angular width times the distance) and thins (the
    // light through the needles along a grazing ray); its tip ends round, as wide as its penumbra there, so it still ends at the
    // treetop's own shadow
    let L = max(length(tip - base), 1e-3); let along = clamp(dot(v.w - base, tip - base) / (L * L), 0.0, 1.0);
    let r2 = min(max(${f(CANOPY_MAP.tipTexels)} * M.texel, 0.5 * (M.texel + ${f(CANOPY_MAP.penumbra)} * L)), 0.5 * R);
    // the edge wanders by a share of the shadow's local radius (lobes about a third of the crown across), so a crown's shadow
    // reads ragged like the crown, not a capsule; the far end (the conifer's narrow spire) stays smooth, so the tip stays where the
    // sun puts it
    let rLoc = mix(R, r2, along) * (1.0 - smoothstep(0.6, 0.9, along));
    let lobe = (cmNoise(v.w / max(0.6 * R, 1.0)) - 0.5) * 2.0 * ${f(CANOPY_MAP.ragged)} * rLoc;
    d = min(coneShadow(v.w, base, tip, R, r2) + lobe, segDist(v.w, foot, base) - ${f(CANOPY_MAP.stem)});
    soft = M.texel + ${f(CANOPY_MAP.penumbra)} * along * L;
    k *= (1.0 - ${f(CANOPY_MAP.tailThin)} * along) * (1.0 - ${f(CANOPY_MAP.dapple)} * smoothstep(0.55, 0.85, cmNoise(v.w * 0.4 + vec2f(17.0, 3.0))) * (1.0 - smoothstep(0.6, 0.9, along)));
  }
  let cov = clamp(0.5 - d / soft, 0.0, 1.0) * k;
  if (cov <= 0.0) { discard; }
  return select(vec4f(cov, 0.0, 0.0, 0.0), vec4f(0.0, cov, 0.0, 0.0), v.kind.x > 0.5);
}`;
// the pack: the target's texels into the terrain's buffer (shade | shadow << 8)
export const CANOPY_PACK_WGSL = `${COMMON}
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> dst: array<u32>;
@compute @workgroup_size(8, 8) fn pack(@builtin(global_invocation_id) g: vec3u) {
  let n = u32(M.n);
  if (g.x >= n || g.y >= n) { return; }
  let t = textureLoad(src, vec2i(g.xy), 0);
  dst[u32(M.k.z) + g.y * n + g.x] = u32(round(saturate(t.r) * 255.0)) | (u32(round(saturate(t.g) * 255.0)) << 8u);
}`;

// the terrain's read: the map's shade and shadow at (x, z), bilinear, and its own weight there (1 inside, falling over its edge,
// 0 with the map off); cmapB: the two packed maps, TU.cmap the shown map's window (x0, z0, texel, n), TU.cmap2 (on, the old map's
// weight, the shown half), TU.cmap3 the old map's window (x0, z0, texel). A window w: (x0, z0, texel), its half's first word
export const CANOPY_MAP_READ = `
fn cmapTexel(i: i32, j: i32, at: u32) -> vec2f {
  let n = i32(TU.cmap.w); let q = clamp(vec2i(i, j), vec2i(0), vec2i(n - 1));
  let w = cmapB[at + u32(q.y * n + q.x)];
  return vec2f(f32(w & 255u), f32((w >> 8u) & 255u)) / 255.0;
}
fn cmapBil(xz: vec2f, win: vec3f, at: u32) -> vec2f {
  let fc = (xz - win.xy) / win.z - 0.5; let i = floor(fc); let u = fc - i; let ii = vec2i(i);
  return mix(mix(cmapTexel(ii.x, ii.y, at), cmapTexel(ii.x + 1, ii.y, at), u.x), mix(cmapTexel(ii.x, ii.y + 1, at), cmapTexel(ii.x + 1, ii.y + 1, at), u.x), u.y);
}
// one map's read: fp the pixel's footprint (m), sd the sun's level direction; once the footprint is over a texel, four reads across
// it (the map has no mips: a thin shadow would alias), spread twice as far along the sun as across it, so the shadows' long edges
// blur into shade as the eye climbs, not into a comb of light and dark streaks
fn cmapOne(xz: vec2f, fp: f32, sd: vec2f, win: vec3f, at: u32) -> vec2f {
  if (fp <= win.z) { return cmapBil(xz, win, at); }
  let o = 0.35 * min(fp, 8.0 * win.z);
  let a = select(vec2f(1.0, 0.0), normalize(sd), dot(sd, sd) > 1e-6) * o; let c = vec2f(-a.y, a.x);
  return 0.25 * (cmapBil(xz + 2.0 * a + 0.5 * c, win, at) + cmapBil(xz - 2.0 * a - 0.5 * c, win, at) + cmapBil(xz + c - a, win, at) + cmapBil(xz - c + a, win, at));
}
fn cmapEdge(xz: vec2f, win: vec3f) -> f32 {
  let lo = xz - win.xy; let hi = vec2f(win.z * TU.cmap.w) - lo;
  return smoothstep(0.0, ${f(CANOPY_MAP.edge)} * win.z * TU.cmap.w, min(min(lo.x, lo.y), min(hi.x, hi.y)));
}
// the shown map's half and the old's
fn cmapHalf(old: bool) -> u32 { let h = select(TU.cmap2.z, 1.0 - TU.cmap2.z, old); return u32(h) * u32(TU.cmap.w * TU.cmap.w); }
// the read: the shown map, faded from the old one while it goes (each in its own window); its weight (cmapIn) likewise
fn cmapAt(xz: vec2f, fp: f32, sd: vec2f) -> vec2f {
  let cur = cmapOne(xz, fp, sd, TU.cmap.xyz, cmapHalf(false));
  if (TU.cmap2.y <= 0.0) { return cur; }
  return mix(cur, cmapOne(xz, fp, sd, TU.cmap3.xyz, cmapHalf(true)), TU.cmap2.y);
}
// the stand's mean shadow at xz for the sun s (toward it): isotropic, from the canopy grid (render/canopy.js canopyAt: cover, top).
// The terrain takes it over the map's own shadows where those would comb: under a low sun every tree's shadow is as long (kMax), and
// the lit gaps between their rows run hundreds of metres along the sun; and where a pixel spans texels, the map's shadows alias
fn cmapStand(xz: vec2f, s: vec3f) -> vec2f {
  let lv = length(s.xz); let k = min(lv / max(s.y, 1e-3), ${f(CANOPY_MAP.kMax)});
  let u = select(vec2f(0.0), s.xz / max(lv, 1e-4), lv > 1e-4) * k * ${f(CANOPY_MAP.stand.reach)};
  let c0 = canopyAt(xz); let c1 = canopyAt(xz + 0.5 * u); let c2 = canopyAt(xz + u);
  let cov = clamp((c0.x + c1.x + c2.x) / 3.0, 0.0, 0.98); let top = max(max(c0.y, c1.y), max(c2.y, 8.0));
  return vec2f(${f(CANOPY_MAP.stand.k)} * (1.0 - pow(1.0 - cov, 1.0 + ${f(CANOPY_MAP.stand.e)} * k * top)), cov);
}
// the floor's shadow: the map's (cm: its shade and shadow at xz, fp the pixel's footprint), taken over by the stand's mean under a low
// sun or once a pixel spans the map's texels: inside a stand wholly (its rows' lit gaps were the comb), on open ground only where the
// mean is darker (a lone tree there keeps its own long shadow)
fn cmapShadow(cm: vec2f, xz: vec2f, fp: f32, s: vec3f) -> f32 {
  let w = max(1.0 - smoothstep(${f(CANOPY_MAP.stand.sun[0])}, ${f(CANOPY_MAP.stand.sun[1])}, s.y), smoothstep(${f(CANOPY_MAP.stand.fp[0])}, ${f(CANOPY_MAP.stand.fp[1])}, fp / TU.cmap.z));
  if (w <= 0.0) { return cm.y; }
  let st = cmapStand(xz, s);
  return mix(cm.y, mix(max(cm.y, st.x), st.x, smoothstep(${f(CANOPY_MAP.stand.open[0])}, ${f(CANOPY_MAP.stand.open[1])}, st.y)), w);
}
fn cmapIn(xz: vec2f) -> f32 {
  var w = cmapEdge(xz, TU.cmap.xyz);
  if (TU.cmap2.y > 0.0) { w = mix(w, cmapEdge(xz, TU.cmap3.xyz), TU.cmap2.y); }
  return w * TU.cmap2.x;
}`;

// the shadow's reach per metre of height on level ground, along x and z, for the sun direction s (toward the sun), capped at kMax
export function shadowReach(s) {
  const y = Math.max(s[1], 1e-3), kx = -s[0] / y, kz = -s[2] / y, l = Math.hypot(kx, kz), c = l > CANOPY_MAP.kMax ? CANOPY_MAP.kMax / l : 1;
  return [kx * c, kz * c];
}

export function createCanopyMap({ device, reg, inst, tier = 'full' }) {
  const T = CANOPY_MAP[tier] ?? CANOPY_MAP.full, n = T.n;
  let coarseK = 1, aglK = 1;   // the air step's factor, the eye's height's (aglScale)
  const target = device.createTexture({ label: 'canopy-map-draw', size: [n, n], format: 'rg8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const buffer = device.createBuffer({ label: 'canopy-map', size: 2 * n * n * 4, usage: GPUBufferUsage.STORAGE });
  const ubuf = device.createBuffer({ label: 'canopy-map-u', size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const V = GPUShaderStage.VERTEX, FR = GPUShaderStage.FRAGMENT, C = GPUShaderStage.COMPUTE;
  const dbgl = device.createBindGroupLayout({ label: 'canopy-map-draw', entries: [{ binding: 0, visibility: V | FR, buffer: { type: 'uniform' } },
    { binding: 1, visibility: V, buffer: { type: 'read-only-storage' } }] });
  const pbgl = device.createBindGroupLayout({ label: 'canopy-map-pack', entries: [{ binding: 0, visibility: C, buffer: { type: 'uniform' } },
    { binding: 1, visibility: C, texture: { sampleType: 'float' } }, { binding: 2, visibility: C, buffer: { type: 'storage' } }] });
  const dbg = device.createBindGroup({ layout: dbgl, entries: [{ binding: 0, resource: { buffer: ubuf } }, { binding: 1, resource: { buffer: inst } }] });
  const pbg = device.createBindGroup({ layout: pbgl, entries: [{ binding: 0, resource: { buffer: ubuf } }, { binding: 1, resource: target.createView() }, { binding: 2, resource: { buffer } }] });
  const mD = reg.shader('canopy-map', CANOPY_MAP_WGSL), mP = reg.shader('canopy-map-pack', CANOPY_PACK_WGSL);
  const blend = { color: { operation: 'add', srcFactor: 'one', dstFactor: 'one' }, alpha: { operation: 'add', srcFactor: 'one', dstFactor: 'one' } };
  reg.add('canopy-map', { layout: device.createPipelineLayout({ bindGroupLayouts: [dbgl] }), vertex: { module: mD, entryPoint: 'vs' },
    fragment: { module: mD, entryPoint: 'fs', targets: [{ format: 'rg8unorm', blend }] }, primitive: { topology: 'triangle-list', cullMode: 'none' } });
  reg.add('canopy-map-pack', { layout: device.createPipelineLayout({ bindGroupLayouts: [pbgl] }), compute: { module: mP, entryPoint: 'pack' } });

  const U = [0, 0, T.texel, n, 0, 0, 0, 0, 0, 0, T.texel, 0];   // the terrain's record: the map shown, on, the fade, the old map
  const uData = new Float32Array(8);
  let job = null;   // the rebuild under way: { x0, z0, k, draws: [[first, count]], at, perSlice, packed }
  let shown = null; // the map shown: { cx, cz, k, version, texel }
  let half = 1, fading = 0;   // the half the shown map is in (the next pack writes the other); the fade's frames left
  const stats = { builds: 0, draws: 0, trees: 0 };
  const writeU = (x0, z0, texel, k) => { uData.set([x0, z0, texel, n, k[0], k[1], (1 - half) * n * n, 0]); device.queue.writeBuffer(ubuf, 0, uData); };
  function drawSlice(enc, draws, first, ts) {
    const rp = enc.beginRenderPass({ label: 'canopy-map', colorAttachments: [{ view: target.createView(), loadOp: first ? 'clear' : 'load', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }],
      ...(ts ? { timestampWrites: ts } : {}) });
    rp.setPipeline(reg.get('canopy-map')); rp.setBindGroup(0, dbg);
    for (const [a, c] of draws) { rp.draw(12, c, 0, a); stats.draws++; stats.trees += c; }
    rp.end();
  }
  function pack(enc, ts) {
    const cp = enc.beginComputePass({ label: 'canopy-map-pack', ...(ts ? { timestampWrites: ts } : {}) });
    cp.setPipeline(reg.get('canopy-map-pack')); cp.setBindGroup(0, pbg); cp.dispatchWorkgroups(Math.ceil(n / 8), Math.ceil(n / 8));
    cp.end();
  }
  return {
    U, buffer, stats,
    get extent() { return U[2] * n; },
    get busy() { return !!job; },
    // the frame's ask: eye and fwd (the view's direction), sun (toward the sun), ranges(x0, z0, x1, z1) → [[first, count]] of the
    // records whose tiles touch the window, version (changes when the trees moved). A rebuild starts when the map is off from
    // what the eye wants
    update({ eye, fwd, sun, agl = 0, ranges, version, all = false }) {
      if (job?.packed) {
        // the old map (if one shows) fades out over `fade` frames from here
        const was = U[4] === 1;
        U[8] = U[0]; U[9] = U[1]; U[10] = U[2];
        U[0] = job.x0; U[1] = job.z0; U[2] = job.texel; U[3] = n; U[4] = 1; half = 1 - half; U[6] = half;
        fading = was ? CANOPY_MAP.fade : 0; U[5] = fading / CANOPY_MAP.fade;
        shown = { cx: job.cx, cz: job.cz, k: job.k, version: job.version, texel: job.texel };
        job = null; stats.builds++;
        return true;
      }
      if (fading > 0) { fading = all ? 0 : fading - 1; U[5] = fading / CANOPY_MAP.fade; return true; }
      if (job) return false;
      aglK = aglScale(agl, aglK);
      const texel = T.texel * coarseK * aglK, ext = texel * n, lv = Math.hypot(fwd[0], fwd[2]), a = CANOPY_MAP.ahead * ext * lv;
      const cx = eye[0] + (lv > 1e-6 ? fwd[0] / lv : 0) * a, cz = eye[2] + (lv > 1e-6 ? fwd[2] / lv : 0) * a;
      const k = shadowReach(sun);
      const due = !shown || shown.version !== version || shown.texel !== texel || Math.hypot(cx - shown.cx, cz - shown.cz) > CANOPY_MAP.move * ext
        || Math.hypot(k[0] - shown.k[0], k[1] - shown.k[1]) > CANOPY_MAP.sunMove;
      if (!due) return false;
      const snap = texel * 8, x0 = Math.round((cx - ext / 2) / snap) * snap, z0 = Math.round((cz - ext / 2) / snap) * snap;
      const reach = Math.hypot(k[0], k[1]) * 64;   // a tall tree's shadow (64 m: the lidar's tallest) reaches in from past the edge
      const draws = ranges(x0 - reach, z0 - reach, x0 + ext + reach, z0 + ext + reach);
      job = { x0, z0, k, version, cx, cz, texel, draws, at: 0, perSlice: Math.max(1, all ? draws.length : Math.ceil(draws.length / CANOPY_MAP.slices)), drawn: false, packed: false };
      return false;
    },
    // on the frame's encoder: the next slice of the rebuild's draws, then the pack (the next update swaps the terrain's record)
    encode(enc, ts) {
      if (!job || job.packed) return false;
      if (!job.drawn) {
        writeU(job.x0, job.z0, job.texel, job.k);
        drawSlice(enc, job.draws.slice(job.at, job.at + job.perSlice), job.at === 0, ts);
        job.at += job.perSlice;
        if (job.at >= job.draws.length) job.drawn = true;
        return true;
      }
      pack(enc, ts);
      job.packed = true;
      return true;
    },
    // the air step (engine/quality.js 'canopyMap'): coarse texels, the same count; the next update re-makes the map
    coarse(on) { coarseK = on ? 2 : 1; job = null; },
    off() { const was = U[4]; U[4] = 0; U[5] = 0; fading = 0; shown = null; job = null; return was !== 0; },
    // test only (tests/pages/canopyMap.page.mjs): a tree { x, z, y, h, r, layer, shrub } or an array of them drawn alone, round the first,
    // sun toward the sun; → { x0, z0, texel, n, shade, shadow } (arrays, row-major from x0, z0)
    async probe(trees, sun, { size = 256, at = 1 } = {}) {
      const { packBits } = await import('../forest/format.js');
      const list = Array.isArray(trees) ? trees : [trees], tree = list[0];
      const one = device.createBuffer({ size: 16 * list.length, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      list.forEach((t, i) => {
        device.queue.writeBuffer(one, 16 * i, new Float32Array([t.x, t.z, t.y ?? 0, 0]));
        device.queue.writeBuffer(one, 16 * i + 12, new Uint32Array([packBits(t.h, t.r, t.layer ?? 0, !!t.shrub)]));
      });
      const u = device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      const k = shadowReach(sun), x0 = tree.x - size * at / 2, z0 = tree.z - size * at / 2;
      device.queue.writeBuffer(u, 0, new Float32Array([x0, z0, at, size, k[0], k[1], 0, 0]));
      const tex = device.createTexture({ size: [size, size], format: 'rg8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
      const bg = device.createBindGroup({ layout: dbgl, entries: [{ binding: 0, resource: { buffer: u } }, { binding: 1, resource: { buffer: one } }] });
      const bpr = Math.ceil(size * 2 / 256) * 256, rb = device.createBuffer({ size: bpr * size, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      const enc = device.createCommandEncoder();
      const rp = enc.beginRenderPass({ colorAttachments: [{ view: tex.createView(), loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 0 } }] });
      rp.setPipeline(reg.get('canopy-map')); rp.setBindGroup(0, bg); rp.draw(12, list.length, 0, 0); rp.end();
      enc.copyTextureToBuffer({ texture: tex }, { buffer: rb, bytesPerRow: bpr }, [size, size]);
      device.queue.submit([enc.finish()]);
      await rb.mapAsync(GPUMapMode.READ);
      const src = new Uint8Array(rb.getMappedRange()), shade = new Float32Array(size * size), shadow = new Float32Array(size * size);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) { shade[y * size + x] = src[y * bpr + x * 2] / 255; shadow[y * size + x] = src[y * bpr + x * 2 + 1] / 255; }
      rb.unmap(); for (const r of [rb, tex, u, one]) r.destroy();
      return { x0, z0, texel: at, n: size, k, shade: Array.from(shade), shadow: Array.from(shadow) };
    },
  };
}
