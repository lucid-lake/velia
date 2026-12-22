// The towns' mask on the GPU (v2/towns/format.js mask.vtm, bound as one read-only storage buffer of u32): the reader, the
// terrain's paint (v1's src/towns.js ground hook: the ski runs' summer meadow and their last snow, Hwy 89's asphalt, the
// cut's decomposed granite) and the forest's keep-out (v1's keepOut and the runs' thinning). The buffer before the data
// lands is 16 zero bytes: no rasters, no paint, nothing kept out.
import { COVER } from './coverage.js';
import { KEEP, RASTER, SKI_FOREST, SKI_RUN, TOWN_EDGE, TOWN_LOOK, RUNWAY } from './format.js';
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
// a town raster's two bytes at texel (a, q) of level 0 (0 outside): one word read unless the pair straddles two
fn twPair(o: u32, a: i32, q: i32) -> vec2f {
  let w = i32(TWN[o + 3u]);
  if (a < 0 || q < 0 || a >= w || q >= i32(TWN[o + 4u])) { return vec2f(0.0); }
  let b = TWN[o + 8u] + u32(q * w + a) * 2u; let sh = (b & 3u) * 8u; let w0 = TWN[b >> 2u];
  return vec2f(f32((w0 >> sh) & 255u), f32(select((w0 >> (sh + 8u)) & 255u, TWN[(b >> 2u) + 1u] & 255u, sh == 24u)));
}
// a town raster's two channels at level 0 by the cubic B-spline over 4 × 4 texels: near the eye a kerb or a lot's edge runs smooth
// (bilinear's bends at every texel line wobbled a street's 0.5 line about 0.15 m round its true edge, Catmull-Rom's more; this
// about 0.05 m)
fn twBspline(t: f32) -> vec4f { let s = 1.0 - t; return vec4f(s * s * s, (3.0 * t - 6.0) * t * t + 4.0, ((-3.0 * t + 3.0) * t + 3.0) * t + 1.0, t * t * t) / 6.0; }
fn twCubic(r: u32, x: f32, z: f32) -> vec2f {
  let o = 4u + 16u * r; let cell = twF(o + 2u);
  let fx = (x - twF(o)) / cell - 0.5; let fz = (z - twF(o + 1u)) / cell - 0.5;
  let i = i32(floor(fx)) - 1; let j = i32(floor(fz)) - 1;
  let wu = twBspline(fract(fx)); let wv = twBspline(fract(fz));
  var t = vec2f(0.0);
  for (var b = 0; b < 4; b++) {
    var row = vec2f(0.0);
    for (var a = 0; a < 4; a++) { row += twPair(o, i + a, j + b) * wu[a]; }
    t += row * wv[b];
  }
  return t / 255.0;
}
fn twInside(r: u32, x: f32, z: f32) -> bool {
  let o = 4u + 16u * r; let c = twF(o + 2u);
  let x0 = twF(o); let z0 = twF(o + 1u);
  return x >= x0 - c && z >= z0 - c && x <= x0 + f32(TWN[o + 3u] + 1u) * c && z <= z0 + f32(TWN[o + 4u] + 1u) * c;
}
// the ground's marks at (x, z): x road (asphalt), y cut, z ski, w paving (a town's car parks, apron and commercial footprints); fp
// the pixel's footprint (m): the level's mean by it, two levels blended (0: the finest level; the keep-out's reads). A town raster
// reads by fpT, the pixel's short footprint (a street seen along its length from a wing keeps its width, not the long axis's blur):
// near the eye (a texel over a pixel) its level 0 by the cubic B-spline, and its coverage (4 m texels) a ramp round TOWN_EDGE.at a pixel
// wide (a street keeps its kerb line), the plain mean once a texel is under a pixel
var<private> twAged: f32 = 0.0;   // the last twMarks' town road share (its asphalt is the towns' aged grey, not Hwy 89's)
var<private> twFoot: f32 = 0.0;   // the last twMarks' raw paving share (a car park or a footprint, a house's at TOWN_FOOT): the keep-out's
fn twMarks(x: f32, z: f32, fp: f32, fpT: f32) -> vec4f {
  var m = vec4f(0.0); twAged = 0.0; twFoot = 0.0;
  let n = min(TWN[1], 4u);
  for (var r = 0u; r < n; r++) {
    if (!twInside(r, x, z)) { continue; }
    let o = 4u + 16u * r; let levels = TWN[o + 6u]; let kind = TWN[o + 7u];
    let f = select(fp, fpT, kind == ${RASTER.TOWN}u);
    let lf = clamp(log2(max(f / twF(o + 2u), 1.0)), 0.0, f32(levels - 1u));
    let l0 = u32(floor(lf)); let l1 = min(l0 + 1u, levels - 1u);
    var s = twSample(r, l0, x, z);
    if (l1 != l0 && lf > f32(l0)) { s = mix(s, twSample(r, l1, x, z), lf - f32(l0)); }
    if (kind == ${RASTER.FINE}u) { m.x = max(m.x, s.x); m.y = max(m.y, s.y); }
    else if (kind == ${RASTER.TOWN}u) {
      let k = f / twF(o + 2u);
      if (k > 0.0 && k < 1.0) { s = mix(twCubic(r, x, z), s, smoothstep(0.5, 1.0, k)); }
      let t = clamp((s - ${TOWN_EDGE.at}) / clamp(k, ${TOWN_EDGE.ramp}, 1.0) + 0.5, vec2f(0.0), vec2f(1.0));
      m.x = max(m.x, t.x); m.w = max(m.w, t.y); twAged = max(twAged, t.x); twFoot = max(twFoot, s.y);
    } else { m.z = max(m.z, s.x); }
  }
  return m;
}
${CLEARINGS_WGSL}
// v1's keep-out (src/towns-layout.js makeQueries keepOut; a town's car parks and footprints by their raw share) and the runs' thinning; the clearings
// (towns/clearings.js: the glider's launch slots)
fn twKeepOut(x: f32, z: f32) -> bool {
  if (twClearing(x, z)) { return true; }
  let m = twMarks(x, z, 0.0, 0.0);
  return m.z > ${KEEP.ski} || m.x > ${KEEP.road} || m.y > ${KEEP.cut} || twFoot > ${KEEP.foot};
}
// v2's cards draw a crown 1.35 × the lidar's radius (render/forest.js): a crown whose edge reaches the road or the cut
// would close the corridor v1 clears, so the road and the cut are also tested at four points KEEP.reach × r out (format.js)
fn twKeepOutR(x: f32, z: f32, r: f32) -> bool {
  if (twKeepOut(x, z)) { return true; }
  let d = r * ${KEEP.reach};
  for (var k = 0; k < 4; k++) {
    let a = f32(k) * 1.5707963;
    let m = twMarks(x + cos(a) * d, z + sin(a) * d, 0.0, 0.0);
    if (m.x > ${KEEP.road} || m.y > ${KEEP.cut}) { return true; }
  }
  return false;
}
fn twSkiKeep(x: f32, z: f32) -> f32 { return 1.0 - ${KEEP.thinShare} * smoothstep(${KEEP.thinA}, ${KEEP.thinB}, twMarks(x, z, 0.0, 0.0).z); }`;

// the terrain's paint (v1's src/towns.js groundFn, cut to the runs and the bay's road): over the photo's colour, before the
// detail's grain (which then rides on it, as v1's `grain`) and the forest floor (the paint takes the forest's share).
// p the world point, n the ground's normal, fp the footprint; vnoise (0–1) is the terrain's (NOISE_WGSL)
export const TOWNS_PAINT_WGSL = `
fn twN(q: vec2f) -> f32 { return vnoise(q) * 2.0 - 1.0; }
// the runway's paint (format.js RUNWAY) at p: its share of the pixel (0 off the runway), each mark box-filtered over the footprint fp
const RW_L = ${Math.hypot(RUNWAY.b[0] - RUNWAY.a[0], RUNWAY.b[1] - RUNWAY.a[1]).toFixed(2)};
fn rwBand(d: f32, hw: f32, fp: f32) -> f32 { let f = max(fp, 0.05); return clamp((min(d + hw, 0.5 * f) - max(d - hw, -0.5 * f)) / f, 0.0, 1.0); }
// The club yard and its spur to the parallel taxiway. Evaluate in runway
// metres on the terrain itself so the paint follows the apron at every LOD.
// Keep the pavement and markings aligned with the physical runway at all drape levels.
fn fieldRunway(p: vec2f, fp: f32, A: ptr<function, vec3f>) {
  let origin = vec2f(${RUNWAY.a[0].toFixed(1)}, ${RUNWAY.a[1].toFixed(1)});
  let dir = (vec2f(${RUNWAY.b[0].toFixed(1)}, ${RUNWAY.b[1].toFixed(1)}) - origin) / RW_L;
  let u = dot(p-origin, dir);
  let v = dot(p-origin, vec2f(-dir.y, dir.x));
  let f = clamp(fp, 0.025, 3.0);
  let edge = max(abs(v) - ${(RUNWAY.w/2).toFixed(2)}, max(-u,u-RW_L));
  if (edge > f) { return; }
  let grain = twN(p*1.09) + twN(p*5.38)*(1.0-smoothstep(.06,.23,f));
  let wear = twN(p*.026) + twN(vec2f(u*.14,v*.39));
  let rubber = (1.0-smoothstep(1.15,4.8,abs(abs(v)-2.6+0.45*grain)))*(1.0-smoothstep(170.,550.,abs(min(u,RW_L-u)-320.)));
  // Broad resurfaced strips and longitudinal wear stay legible from the air.
  let sector = twN(floor(vec2f(u / 135., (v + 2.) / 8.)) * 4.);
  let weathered = .07 * sector + .042 * twN(vec2f(u * .016, v * .145));
  let strip = vec3f(.097,.099,.101) * (1.0 + weathered + .065*wear + .11*grain - .40*rubber);
  let ink = ${v3(RUNWAY.paint)} * (.83 + .14*wear + .14*grain - .15*rubber);
  let surface = mix(strip, ink, runwayPaint(p, f));
  *A = mix(*A, surface, 1.0-smoothstep(-f,f,edge));
}
fn clubPaving(p: vec2f, fp: f32, A: ptr<function, vec3f>) {
  let origin = vec2f(${RUNWAY.a[0].toFixed(1)}, ${RUNWAY.a[1].toFixed(1)});
  let dir = (vec2f(${RUNWAY.b[0].toFixed(1)}, ${RUNWAY.b[1].toFixed(1)}) - origin) / RW_L;
  let q = vec2f(dot(p-origin, dir), dot(p-origin, vec2f(-dir.y, dir.x)));
  let r = q - vec2f(2352.0,-189.0);
  if (abs(r.x)>109.0 || abs(r.y)>98.0) { return; }
  let f = clamp(fp, 0.05, 2.0);
  let d = abs(r) - vec2f(77.0,43.0);
  let ramp = length(max(d, vec2f(0.0))) + min(max(d.x,d.y),0.0) - 3.0;
  // Flare the connector into the parallel taxiway and blend into the survey texture.
  let turn = smoothstep(72.0,94.0,r.y);
  let spur = max(abs(r.x)-10.5-10.0*turn, abs(r.y-66.0)-28.0);
  let mask = (1.0 - smoothstep(-f, f, min(ramp, spur))) * (1.0 - smoothstep(81.0,94.0,r.y));
  if (mask <= 0.0) { return; }
  let cell = r / 6.0;
  let seam = abs(fract(cell) - vec2f(0.5)) * 6.0;
  let slab = 0.9 + 0.18 * vnoise(floor(cell)*2.19);
  let wear = 0.9 + 0.12 * twN(p*0.14) + 0.06 * twN(p*0.85) + 0.04 * twN(p*4.7);
  let joint = rwBand(min(seam.x,seam.y),0.035,f);
  var surf = mix(vec3f(0.096,0.095,0.093),vec3f(.206,.193,.168)*slab*(1.0-0.49*joint),1.0-smoothstep(-0.7,0.0,ramp));
  let pad = r - vec2f(-26.0,15.0);
  let disk = length(pad);
  surf = mix(surf, vec3f(.069,.074,.074), 1.0-smoothstep(13.0-f,13.0+f,disk));
  let letter = max(rwBand(abs(pad.y)-2.5,0.48,f)*rwBand(pad.x,4.15,f),rwBand(pad.x,0.50,f)*rwBand(pad.y,2.5,f));
  let white = max(letter,rwBand(disk-10.5,0.29,f));
  let stand = r.x-24.0*round(r.x/24.0);
  let lines = max(rwBand(r.x,0.16,f)*rwBand(r.y-47.0,47.0,f), rwBand(r.y,0.16,f)*rwBand(r.x,68.0,f));
  let bays = max(rwBand(stand,0.12,f)*rwBand(r.y+12.5,12.5,f),rwBand(r.y+25.0,0.16,f)*rwBand(stand,3.0,f));
  let edge = rwBand(abs(r.x)-9.25-10.0*turn,0.115,f)*rwBand(r.y-69.0,22.0,f);
  let yellow = max(max(lines, bays),edge);
  surf = mix(surf,vec3f(.84,.54,.045),yellow);
  surf = mix(surf,vec3f(.82,.8,.72),white);
  *A = mix(*A,surf*wear,mask);
  twPaved = max(twPaved,mask);
}
fn runwayPaint(xz: vec2f, fp: f32) -> f32 {
  let a = vec2f(${RUNWAY.a[0].toFixed(1)}, ${RUNWAY.a[1].toFixed(1)}); let ax = (vec2f(${RUNWAY.b[0].toFixed(1)}, ${RUNWAY.b[1].toFixed(1)}) - a) / RW_L;
  let q = xz - a; let u = dot(q, ax); let v = dot(q, vec2f(-ax.y, ax.x));
  if (u < -5.0 || u > RW_L + 5.0 || abs(v) > ${(RUNWAY.w / 2 + 2).toFixed(1)}) { return 0.0; }
  let e = min(u, RW_L - u);   // from the nearer threshold
  let hw = ${(RUNWAY.w / 2).toFixed(2)};
  var c = max(rwBand(v - (hw - ${(RUNWAY.side / 2 + 0.6).toFixed(2)}), ${(RUNWAY.side / 2).toFixed(2)}, fp), rwBand(v + (hw - ${(RUNWAY.side / 2 + 0.6).toFixed(2)}), ${(RUNWAY.side / 2).toFixed(2)}, fp));
  // the piano keys: 12 stripes across, 6 each side of the centre line
  let kAlong = rwBand(e - ${(RUNWAY.keys.in + RUNWAY.keys.len / 2).toFixed(2)}, ${(RUNWAY.keys.len / 2).toFixed(2)}, fp);
  let pitch = ${((RUNWAY.w - 6) / RUNWAY.keys.n).toFixed(3)}; let kv = abs(v) - 1.5;
  let kAcross = select(rwBand(kv - (floor(kv / pitch) + 0.5) * pitch, ${(RUNWAY.keys.w / 2).toFixed(3)}, fp), 0.0, kv < 0.0 || kv > pitch * ${RUNWAY.keys.n / 2}.0);
  c = max(c, kAlong * kAcross);
  // the aiming point's two bars
  c = max(c, rwBand(e - ${(RUNWAY.aim.in + RUNWAY.aim.len / 2).toFixed(2)}, ${(RUNWAY.aim.len / 2).toFixed(2)}, fp) * rwBand(abs(v) - ${(RUNWAY.aim.off + RUNWAY.aim.w / 2).toFixed(2)}, ${(RUNWAY.aim.w / 2).toFixed(2)}, fp));
  // the centre line's dashes, past the keys and short of the far ones
  let per = ${(RUNWAY.dash.len + RUNWAY.dash.gap).toFixed(2)}; let du = u - ${(RUNWAY.keys.in + RUNWAY.keys.len + 30).toFixed(2)};
  let dash = rwBand(du - (floor(du / per) + 0.5) * per, ${(RUNWAY.dash.len / 2).toFixed(2)}, fp) * select(1.0, 0.0, e < ${(RUNWAY.keys.in + RUNWAY.keys.len + 20).toFixed(2)});
  c = max(c, dash * rwBand(v, ${(RUNWAY.dash.w / 2).toFixed(2)}, fp));
  return c;
}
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
// the paved share of the pixel townsPaint last painted (a road, a car park, a roof's footprint): the terrain's later layers (the
// cover's forest floor, air mode's floor) keep off it
var<private> twPaved: f32 = 0.0;
// stand: the ski areas' stand tone weight here (skiForest(p.xz).y, the caller's): how far the runs take the stand's shade
// fpT the pixel's short footprint (twMarks' town read)
fn townsPaint(p: vec3f, n: vec3f, fp: f32, fpT: f32, stand: f32, A: ptr<function, vec3f>, fshare: ptr<function, f32>) {
  twRun = 0.0; twPaved = 0.0;
  if (TWN[1] == 0u) { return; }
  if (TWN[3] != 0u && max(fp, fpT) < ${COVER.fp}.0) {
    let cell = floor((p.xz - vec2f(${COVER.x}.0, ${COVER.z}.0)) / ${COVER.step}.0);
    if (all(cell >= vec2f(0.0)) && all(cell < vec2f(${COVER.side}.0))) {
      let bit = u32(cell.y) * ${COVER.side}u + u32(cell.x);
      if ((TWN[TWN[3] + (bit >> 5u)] & (1u << (bit & 31u))) == 0u) { return; }
    }
  }
  let m = twMarks(p.x, p.z, fp, fpT);
  if (max(max(m.x, m.w), max(m.y, m.z)) < 0.004) { return; }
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
  // the town's paving under the roofs and in the car parks: pale worn concrete and grey lot asphalt, patched; its streets the sun's
  // aged grey asphalt, a darker worn line down the lanes (town-south.vtm: the air pack's land-use map)
  let n4 = twN(p.xz * 0.11 + vec2f(7.7, 3.3));
  let pave = mix(${v3(TOWN_LOOK.lot[0])}, ${v3(TOWN_LOOK.lot[1])}, smoothstep(-0.4, 0.6, n3 * 0.6 + n4 * 0.4)) * (0.93 + 0.07 * n2);
  o = mix(o, pave, m.w); w = max(w, m.w);
  let aged = mix(${v3(TOWN_LOOK.road[0])}, ${v3(TOWN_LOOK.road[1])}, smoothstep(-0.5, 0.5, n4)) * (0.95 + 0.05 * n2);
  o = mix(o, mix(asphalt, aged, twAged), m.x); w = max(w, m.x);
  o = mix(o, ${v3(RUNWAY.paint)} * (0.9 + 0.1 * n2), runwayPaint(p.xz, fpT) * twAged);
  twPaved = clamp(max(m.x, m.w), 0.0, 1.0);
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
