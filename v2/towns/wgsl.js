// The towns' mask on the GPU (v2/towns/format.js mask.vtm, bound as one read-only storage buffer of u32): the reader, the
// terrain's paint (v1's src/towns.js ground hook: the ski runs' summer meadow and their last snow, Hwy 89's asphalt, the
// cut's decomposed granite) and the forest's keep-out (v1's keepOut and the runs' thinning). The buffer before the data
// lands is 16 zero bytes: no rasters, no paint, nothing kept out.
import { KEEP, RASTER, SKI_FOREST, SKI_RUN } from './format.js';
import { CLEARINGS_WGSL } from './clearings.js';

const lin = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255].map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
const v3c = (c) => `vec3f(${c.map((x) => x.toFixed(3)).join(', ')})`;
const v3 = (h) => `vec3f(${lin(h).map((x) => x.toFixed(4)).join(', ')})`;

// the reader: `TWN` must be declared by the includer (TOWNS_BIND)
export const TOWNS_BIND = (g, b) => `@group(${g}) @binding(${b}) var<storage, read> TWN: array<u32>;`;
export const TOWNS_READ = `
fn twF(w: u32) -> f32 { return bitcast<f32>(TWN[w]); }
fn twB(b: u32) -> f32 { return f32((TWN[b >> 2u] >> ((b & 3u) * 8u)) & 255u); }
// raster r's two channels at level l, bilinear on the texel centres, 0 outside (v1's sampler; the JS twin: sampleRaster)
fn twSample(r: u32, l: u32, x: f32, z: f32) -> vec2f {
  let o = 4u + 16u * r;
  let s = f32(1u << l); let cell = twF(o + 2u) * s;
  let w = i32((TWN[o + 3u] + (1u << l) - 1u) >> l); let h = i32((TWN[o + 4u] + (1u << l) - 1u) >> l);
  let ch = TWN[o + 5u]; let base = TWN[o + 8u + l];
  let fx = (x - twF(o)) / cell - 0.5; let fz = (z - twF(o + 1u)) / cell - 0.5;
  let i = i32(floor(fx)); let j = i32(floor(fz)); let u = fx - floor(fx); let v = fz - floor(fz);
  var t = array<vec2f, 4>(vec2f(0.0), vec2f(0.0), vec2f(0.0), vec2f(0.0));
  for (var k = 0; k < 4; k++) {
    let a = i + (k & 1); let q = j + (k >> 1u);
    if (a >= 0 && q >= 0 && a < w && q < h) {
      let b = base + u32(q * w + a) * ch;
      t[k] = vec2f(twB(b), select(0.0, twB(b + 1u), ch > 1u));
    }
  }
  return (mix(t[0], t[1], u) * (1.0 - v) + mix(t[2], t[3], u) * v) / 255.0;
}
fn twInside(r: u32, x: f32, z: f32) -> bool {
  let o = 4u + 16u * r; let c = twF(o + 2u);
  let x0 = twF(o); let z0 = twF(o + 1u);
  return x >= x0 - c && z >= z0 - c && x <= x0 + f32(TWN[o + 3u] + 1u) * c && z <= z0 + f32(TWN[o + 4u] + 1u) * c;
}
// the ground's marks at (x, z): x road (asphalt), y cut, z ski; fp the pixel's footprint (m): the level's mean by it,
// two levels blended (0: the finest level)
fn twMarks(x: f32, z: f32, fp: f32) -> vec3f {
  var m = vec3f(0.0);
  let n = min(TWN[1], 4u);
  for (var r = 0u; r < n; r++) {
    if (!twInside(r, x, z)) { continue; }
    let o = 4u + 16u * r; let levels = TWN[o + 6u];
    let lf = clamp(log2(max(fp / twF(o + 2u), 1.0)), 0.0, f32(levels - 1u));
    let l0 = u32(floor(lf)); let l1 = min(l0 + 1u, levels - 1u);
    var s = twSample(r, l0, x, z);
    if (l1 != l0 && lf > f32(l0)) { s = mix(s, twSample(r, l1, x, z), lf - f32(l0)); }
    if (TWN[o + 7u] == ${RASTER.FINE}u) { m.x = max(m.x, s.x); m.y = max(m.y, s.y); } else { m.z = max(m.z, s.x); }
  }
  return m;
}
${CLEARINGS_WGSL}
// v1's keep-out (src/towns-layout.js makeQueries keepOut; the footprints wait for the buildings) and the runs' thinning; the clearings
// (towns/clearings.js: the glider's launch slots)
fn twKeepOut(x: f32, z: f32) -> bool {
  if (twClearing(x, z)) { return true; }
  let m = twMarks(x, z, 0.0);
  return m.z > ${KEEP.ski} || m.x > ${KEEP.road} || m.y > ${KEEP.cut};
}
// v2's cards draw a crown 1.35 × the lidar's radius (render/forest.js): a crown whose edge reaches the road or the cut
// would close the corridor v1 clears, so the road and the cut are also tested at four points KEEP.reach × r out (format.js)
fn twKeepOutR(x: f32, z: f32, r: f32) -> bool {
  if (twKeepOut(x, z)) { return true; }
  let d = r * ${KEEP.reach};
  for (var k = 0; k < 4; k++) {
    let a = f32(k) * 1.5707963;
    let m = twMarks(x + cos(a) * d, z + sin(a) * d, 0.0);
    if (m.x > ${KEEP.road} || m.y > ${KEEP.cut}) { return true; }
  }
  return false;
}
fn twSkiKeep(x: f32, z: f32) -> f32 { return 1.0 - ${KEEP.thinShare} * smoothstep(${KEEP.thinA}, ${KEEP.thinB}, twMarks(x, z, 0.0).z); }`;

// the terrain's paint (v1's src/towns.js groundFn, cut to the runs and the bay's road): over the photo's colour, before the
// detail's grain (which then rides on it, as v1's `grain`) and the forest floor (the paint takes the forest's share).
// p the world point, n the ground's normal, fp the footprint; vnoise (0–1) is the terrain's (NOISE_WGSL)
export const TOWNS_PAINT_WGSL = `
fn twN(q: vec2f) -> f32 { return vnoise(q) * 2.0 - 1.0; }
// the ski areas' stand (format.js SKI_FOREST): x the stand's weight (skiForestW: 1 inside a box, smooth over its warped rim),
// y its tone and share weight (skiToneW: faded in from past the rim, capped at the box's toneK)
fn skiForest(xz: vec2f) -> vec2f {
  let n = twN(xz / 700.0 + vec2f(1.7, 4.2)) * ${SKI_FOREST.warp.toFixed(1)};
  var w = vec2f(0.0);
${SKI_FOREST.boxes.map(([x0, z0, x1, z1, out, k]) => `  { let d = min(min(xz.x - ${x0.toFixed(1)}, ${x1.toFixed(1)} - xz.x), min(xz.y - ${z0.toFixed(1)}, ${z1.toFixed(1)} - xz.y)) + n;
    w = max(w, vec2f(smoothstep(0.0, ${SKI_FOREST.edge.toFixed(1)}, d), ${k.toFixed(3)} * smoothstep(${(-out).toFixed(1)}, ${SKI_FOREST.edge.toFixed(1)}, d))); }`).join('\n')}
  return w;
}
// the run's share of the pixel townsPaint last painted, in the ski areas' stand (the terrain reads it: a run there is meadow and
// soil, not the bare rock its missing forest share would make it)
var<private> twRun: f32 = 0.0;
// stand: the ski areas' stand tone weight here (skiForest(p.xz).y, the caller's): how far the runs take the stand's shade
fn townsPaint(p: vec3f, n: vec3f, fp: f32, stand: f32, A: ptr<function, vec3f>, fshare: ptr<function, f32>) {
  twRun = 0.0;
  if (TWN[1] == 0u) { return; }
  let m = twMarks(p.x, p.z, fp);
  if (max(m.x, max(m.y, m.z)) < 0.004) { return; }
  let n1 = twN(p.xz * 0.012); let n2 = twN(p.xz * 0.07); let n3 = twN(p.xz * 0.028 + vec2f(5.3, 2.1));
  // the runs in summer (South Lake's look, 2026-11-25): clearings in the forest, not painted lines. Low on the mountain a dry
  // mountain meadow (the grass gone to straw by July, greener in the swales); from ≈ 650 m above the lake thin soil over
  // decomposed granite with the grass in patches; worn dirt in patches (the cat tracks, the steep pitches); the winter's last
  // snow only well above the season's line, old and grey, in patches on the shaded top. The run's edge is ragged (a noise on
  // the mark's share), and the forest's keep-out (twSkiKeep) leaves the edge trees standing, so a run reads as a glade.
  let grass = mix(${v3(0x55613a)}, ${v3(0x6f7147)}, n1 * 0.5 + 0.5) * (n2 * 0.08 + 0.96);
  let straw = mix(${v3(0x7d7a4f)}, ${v3(0x8c8460)}, n3 * 0.5 + 0.5);
  let meadowLow = mix(grass, straw, smoothstep(0.0, 0.7, n3));
  let soil = mix(${v3(0x857b60)}, ${v3(0x726c58)}, n2 * 0.5 + 0.5);   // decomposed-granite soil
  let meadowHigh = mix(soil, meadowLow, smoothstep(0.1, 0.7, n1 * 0.6 + n2 * 0.4));
  var meadow = mix(meadowLow, meadowHigh, smoothstep(650.0, 1000.0, p.y + n1 * 60.0));
  let worn = smoothstep(0.5, 0.85, twN(p.xz * 0.05 + vec2f(3.1, 1.7))) * 0.6;
  meadow = mix(meadow, soil * 0.92, worn);
  // Homewood's and Diamond Peak's runs (format.js SKI_FOREST): seen from the lake the July runs are a dull
  // tan-green between the dark stands, not a pale stripe: the grass's own shade (the stems and the duff between them) takes the
  // meadow down toward the canopy, warmer and greener than it
  // outside a stand (Heavenly over South Lake) the same read from the lake, a smaller step: the grass's shade and its stems take the
  // straw toward a dull green-tan a little lighter than the forest round it, never a pale glyph on the mountain
  meadow *= mix(${v3c(SKI_RUN.lake)}, ${v3c(SKI_RUN.shade)}, stand);
  let north = clamp(-n.z * 3.0, 0.0, 1.0);
  let line = TU.season.x - TU.season2.w - north * TU.season.z;   // the season's snow line, m above the lake
  let snowW = smoothstep(line + 60.0, line + 200.0, p.y + n1 * 70.0) * smoothstep(0.1, 0.6, n2) * 0.8;
  let run = mix(meadow, ${v3(0xd4d8da)}, snowW);
  let asphalt = mix(${v3(0x2e2e2c)}, ${v3(0x45443f)}, (n2 * 0.5 + 0.5) * 0.6);
  // the ragged edge; in the ski areas' stand a narrower ramp of the mask's share (the run's edge against the trees) and its
  // fringe the duff under the edge trees, not bare dirt
  // the edge: ragged at two scales (the trees' own bites at 30 m, the glades' lobes at 120 m), wide outside a stand so the run melts
  // into the thinned trees at its sides
  let rag = 0.8 + 0.45 * (twN(p.xz * 0.035) * 0.5 + 0.5) + 0.3 * (1.0 - stand) * twN(p.xz * 0.009 + vec2f(2.3, 8.1));
  let sk = smoothstep(mix(${SKI_RUN.lakeEdge[0].toFixed(2)}, ${SKI_RUN.edge[0].toFixed(2)}, stand), mix(${SKI_RUN.lakeEdge[1].toFixed(2)}, ${SKI_RUN.edge[1].toFixed(2)}, stand), m.z * rag);
  var o = mix(mix(${v3(0x4c463c)}, run * 0.8, stand), run, sk); var w = sk;
  twRun = sk * (1.0 - m.x) * stand;
  o = mix(o, asphalt, m.x); w = max(w, m.x);
  *A = mix(*A, o, clamp(w, 0.0, 1.0));
  // the Hwy 89 cut: not a paint; the ground's own colour shifted toward weathered decomposed granite's warm buff and a
  // touch lighter; the scar reads by the missing forest (the keep-out) and this shift
  let cut = m.y * (1.0 - m.x) * 0.8;
  let dg = *A * vec3f(1.13, 1.05, 0.9) * mix(1.0, 1.12, smoothstep(-0.3, 0.5, n2));
  *A = mix(*A, dg, cut);
  *fshare = *fshare * (1.0 - clamp(max(w, cut), 0.0, 1.0));
}`;
// a start's own far stand (format.js START_STAND): its weight at xz, h m above the lake (startStandW); boxes empty: no function
export const startStandWgsl = (boxes) => (boxes.length ? `
fn startStand(xz: vec2f, h: f32) -> f32 {
  let n = twN(xz / 700.0 + vec2f(1.7, 4.2)) * ${SKI_FOREST.warp.toFixed(1)};
  var w = 0.0;
${boxes.map(([x0, z0, x1, z1, out, k, lowM]) => `  { let d = min(min(xz.x - ${x0.toFixed(1)}, ${x1.toFixed(1)} - xz.x), min(xz.y - ${z0.toFixed(1)}, ${z1.toFixed(1)} - xz.y)) + n;
    w = max(w, ${k.toFixed(3)} * smoothstep(${(-out).toFixed(1)}, ${SKI_FOREST.edge.toFixed(1)}, d) * smoothstep(${lowM.toFixed(1)}, ${(lowM + 15).toFixed(1)}, h)); }`).join('\n')}
  return w;
}` : '');
