// The forest floor from the air (air mode only, inside the canopy map's window: render/canopyMap.js): the ground a 30 to 300 m eye
// reads between the crowns, at its 1 to 10 m scale (render/terrain.js calls these where the floor, the open ground and the granite are
// drawn; each feature fades to its mean as a pixel grows past it, so nothing shimmers from higher up):
//   under the stand    needle duff, warm brown and uneven, darker under the crowns; manzanita clumps (dark olive, 3 to 8 m); granite
//                      boulders breaking through (2 to 5 m: warm lichen grey, a lit and a shaded side, a shadow on the duff); fallen
//                      logs (6 to 15 m long, weathered brown-grey, round: lit on the sun's side, a shadow beside, tapered ends)
//   in the clearings   dry meadow grass (straw, greener in its hollows) with bare decomposed-granite patches and a footpath winding
//                      through
//   on the granite     small pines rooted in its cracks: dark crowns 2 to 3 m across, along the joints
// The colours are albedos (linear), in the floor's own range (render/terrain.js ALBEDO.floor, understory, rock).
export const AIR_FLOOR = Object.freeze({
  duff: Object.freeze([[0.088, 0.066, 0.044], [0.128, 0.098, 0.064]]),
  manzanita: Object.freeze([0.040, 0.054, 0.028]),
  boulder: Object.freeze([0.14, 0.12, 0.088]),   // lichen-dark granite under the trees (warm: the sky's blue in the shade cools it)
  log: Object.freeze([0.105, 0.088, 0.064]),   // weathered brown-grey, darker than the duff's light patches
  logCell: 16,          // m: one log a cell at most
  logShare: 0.35,       // of the cells
  meadow: Object.freeze([[0.122, 0.104, 0.064], [0.088, 0.094, 0.048]]),
  bare: Object.freeze([0.165, 0.145, 0.108]),   // decomposed granite, never pale enough to read as snow from the air
  path: Object.freeze([0.16, 0.14, 0.104]),
  pathW: 0.8,           // m: the footpath's width
  pathSlope: 100,       // m per unit of the path's noise (its mean slope's inverse: the distance from its contour)
  crackPine: Object.freeze([0.028, 0.042, 0.030]),
  pineCell: 7,          // m: one small pine a cell at most, on rock
  stand: Object.freeze([0.08, 0.4]),   // the canopy grid's cover over which the floor is a stand's: duff and understory, in shade
  pool: 0.5,            // a lone crown's own shade pool: its weight over the stand's (duff and the dark, at most this share)
  poolAt: Object.freeze([0.3, 0.9]),   // the map's shade at the pixel over which the pool grows
  standDark: 0.55,      // the floor's value in a closed stand (its albedo × this)
  // the stand's gaps from the air: the understory and the lower crowns (c, a dark conifer green), their share w from a pixel's
  // footprint fp[0] to fp[1] m (near, the duff between the crowns shows; from high up the stand reads closed)
  under: Object.freeze({ c: Object.freeze([0.014, 0.022, 0.011]), w: Object.freeze([0.6, 1.0]), fp: Object.freeze([0.1, 0.6]) }),
  // the open ground's grade from the air: the share graded, the dark and the pale patches' value, their warm tint, the noise's cut
  open: Object.freeze({ dark: 1.0, low: 0.45, high: 0.78, tint: Object.freeze([0.9, 0.8, 0.68]), patch: Object.freeze([0.42, 0.58]) }),
  // the canopy surface from the air (render/terrain.js, the canopy blanket: past the cards, and under them from high up): two layers of
  // conifer crowns, each a jittered grid (big: cells of crownM[0] m, radii rBig of a cell, 4.6 to 7 m across; small: crownM[1] m,
  // rSmall, 1.9 to 3.8 m across), warped by the clumps' own noise (warp m) so no row runs straight; a cell holds its crown by the
  // cover and the clumps (15 to 40 m: groups, and openings between them; hold: the cover each layer's crowns start at, the share a unit
  // of cover and of the clumps' noise adds). Each crown a cone, the tallest the widest: the highest wins, so crowns
  // meet in a crease. Its side away from the sun and its skirt in shade, the lit part of its top toward the sun (no lit disc at its
  // middle), its tone its own (± tone), needle tufts on its face while a pixel is under tuftFp m; the gaps between crowns dark in a
  // closed stand (gap), the floor in an open one (cover under sparse[0] to sparse[1]: duff and rock between the crowns); all fading to
  // the mean (mean: the crowns' and gaps' mean value, divided out) over farFade m of a pixel's footprint. gain: the canopy's value
  // from the air (the blanket's albedo is a far slope's, under the air's haze), olive its tint there (the orthomosaic's red over blue)
  crownM: Object.freeze([5.5, 3.2]),
  rBig: Object.freeze([0.42, 0.64]),
  rSmall: Object.freeze([0.3, 0.6]),
  warp: 4.5,
  lobe: 0.5,            // the outline's lobes (± of the radius)
  boughFp: Object.freeze([0.25, 0.9]),   // m of a pixel's footprint over which the boughs' star fades
  hold: Object.freeze({ big: 0.26, small: 0.45, cover: 3.5, clump: 1.6 }),
  slope: 0.6,           // the cone's slope (its tilt)
  skirt: 0.5,           // the crown's value on its skirt and its side away from the sun
  shadowH: 1.2,         // a crown's height over its radius, for its shadow
  shadowK: 0.55,        // the shadow's darkness on the floor
  tone: 0.3,
  gap: 0.35,
  gapCover: 0.5,        // the gaps' cover in a closed stand (the lower crowns; the rest the floor in their shade)
  sparse: Object.freeze([0.27, 0.52]),
  tuft: 1.1,            // m: the boughs' clumps on a crown's face
  tuftFp: Object.freeze([0.6, 2.0]),
  farFade: Object.freeze([3, 9]),
  mean: 0.55,
  gain: 3.0,
  olive: Object.freeze([1.0, 0.9, 0.92]),
  oliveAt: Object.freeze([1500, 4000]),   // m from the eye over which the olive falls to none
  gainAt: Object.freeze([350, 900]),   // m from the eye over which the gain falls to none (the far hills keep their look)
  lowSun: 0.8,          // and under a low sun (its sine 0.1 to 0.35) up to 1 + this: the crowns' lit tops, not a slope's mean (render/forest.js airLift)
  bedFloor: 0.35,       // under the cards: the floor's share in a closed stand (the cards' duff between their crowns)
  bed: 0.75,           // under the cards: the surface's value (the stand's lower crowns, in their shade: a dark bed, no crowns painted)
});
const v3 = (a) => `vec3f(${a.map((x) => x.toFixed(3)).join(', ')})`;
const v2 = (a) => `vec2f(${a.map((x) => x.toFixed(3)).join(', ')})`;
// fp: the pixel's footprint (m); a feature of size s keeps its edge while fp is under s and fades to its area's mean past it
export const AIR_FLOOR_WGSL = `
fn afEdge(x: f32, a: f32, b: f32, fp: f32, s: f32) -> f32 { let w = 0.5 * fp / s; return smoothstep(a - w, b + w, x); }
// a value noise (render/terrain.js vnoise) and its gradient: (value, d/dx, d/dy), from the same four hashes
fn afNoiseG(p: vec2f) -> vec3f {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f); let du = 6.0 * f * (1.0 - f);
  let a = hash(i); let b = hash(i + vec2f(1.0, 0.0)); let c = hash(i + vec2f(0.0, 1.0)); let d = hash(i + vec2f(1.0, 1.0));
  let k = a - b - c + d;
  return vec3f(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y, du * vec2f(b - a + k * u.y, c - a + k * u.x));
}
fn afSeg(p: vec2f, a: vec2f, b: vec2f) -> f32 { let ba = b - a; let t = clamp(dot(p - a, ba) / dot(ba, ba), 0.0, 1.0); return length(p - a - ba * t); }
// the floor under the stand at xz: its albedo; shade: the crowns' shade over it (the canopy map's r); sd: the sun's level direction
// (toward it, its length the sun's level share: a high sun lights the boulders' and logs' tops, a low one their sides)
fn airDuff(xz: vec2f, fp: f32, shade: f32, sd: vec2f) -> vec3f {
  let sl = length(sd); let su = select(vec2f(1.0, 0.0), sd / max(sl, 1e-4), sl > 1e-4);
  // the boulders' field (below) and, turned over, the duff's 3 m mottle: a boulder sits in its darkest patch (one noise for both)
  let bg = afNoiseG(xz / 3.7 + vec2f(1.7, 6.1));
  let n1 = 1.0 - bg.x; let n2 = vnoise(xz / 13.0 + vec2f(2.1, 7.7));
  var n3 = 0.5; if (fp < 1.0) { n3 = mix(vnoise(xz / 0.9), 0.5, fp); }   // (the finest grain only while a pixel is under a metre)
  var c = mix(${v3(AIR_FLOOR.duff[0])}, ${v3(AIR_FLOOR.duff[1])}, n2) * (0.84 + 0.3 * mix(n1, 0.5, saturate(fp / 3.0)) + 0.1 * n3);
  c *= 1.0 - 0.25 * shade;   // under a crown: needles thicker and damp
  let mz = afEdge(vnoise(xz / 6.5 + vec2f(9.1, 3.3)) * 0.75 + n1 * 0.25, 0.6, 0.68, fp, 5.0);
  c = mix(c, ${v3(AIR_FLOOR.manzanita)} * (0.8 + 0.4 * n3), mz * (1.0 - 0.6 * shade));
  // boulders: few, broken outlines (the grain cuts their edge), each its own tone; a dome on the boulder's field: lit where the
  // field falls toward the sun, shaded where it falls away (read only on a boulder's own field), and its shadow on the duff away from
  // the sun (gone past a 3 m pixel); both from the field's gradient toward the sun (its value that far along the sun, to first order)
  let bf = bg.x * 0.75 + n3 * 0.25; let bSun = dot(bg.yz, su) * (0.75 / 3.7);
  let bd = afEdge(bf, 0.74, 0.78, fp, 3.0);
  var bl = 1.0;
  if (fp < 3.0) {
    let fade = 1.0 - smoothstep(1.0, 3.0, fp);
    let bsh = afEdge(bf + bSun * (0.6 + 1.6 * sl), 0.74, 0.78, fp, 3.0) * (1.0 - bd);
    c *= 1.0 - 0.45 * bsh * sl * fade;
    bl = 1.0 + clamp(-bSun * 3.6, -0.45, 0.3) * sl * fade;
  }
  c = mix(c, ${v3(AIR_FLOOR.boulder)} * (0.7 + 0.5 * n2) * bl, bd);
  // the fallen logs: a cell's log by its hash (its centre, its angle, its length), the log's width 0.6 m; gone past a 1.2 m pixel
  // (no cells read there). A log is at most 7.5 m from its cell's centre, so the cell and its nearer neighbours hold every log here
  var lg = 0.0; var lgLit = 1.0; var lgSh = 0.0;
  if (fp < 1.2) {
    let cell = floor(xz / ${AIR_FLOOR.logCell.toFixed(1)});
    let nb = select(vec2f(-1.0), vec2f(1.0), fract(xz / ${AIR_FLOOR.logCell.toFixed(1)}) > vec2f(0.5));
    for (var k = 0; k < 4; k++) {
      let q = cell + vec2f(select(0.0, nb.x, (k & 1) == 1), select(0.0, nb.y, (k & 2) == 2)); let h = hash(q * 1.37 + vec2f(3.1, 7.9));
      if (h > ${AIR_FLOOR.logShare.toFixed(2)}) { continue; }
      let c0 = (q + vec2f(hash(q + vec2f(1.1, 0.0)), hash(q + vec2f(0.0, 2.3)))) * ${AIR_FLOOR.logCell.toFixed(1)};
      let an = hash(q + vec2f(5.5, 5.5)) * 3.1416; let half = 3.0 + 4.5 * hash(q + vec2f(8.8, 1.2));
      let au = vec2f(cos(an), sin(an)); let ax = au * half;
      // the log's width tapers to its ends (a broken top, a root end), its cross-section a cylinder: across it, the side toward the
      // sun lit, the far side shaded; beside it on the far side its shadow
      let rel = xz - c0; let al = clamp(dot(rel, au) / half, -1.0, 1.0); let w = 0.3 * (1.0 - 0.45 * al * al);
      let side = dot(rel, vec2f(-au.y, au.x)) / w;
      let d0 = afSeg(xz, c0 - ax, c0 + ax);
      if (d0 > w + 1.0 + fp) { continue; }   // (its shadow reaches 0.75 m past it)
      let cov = saturate(0.5 - (d0 - w) / max(fp, 0.05));
      if (cov > lg) { lg = cov; lgLit = 1.0 + 0.45 * clamp(side * dot(vec2f(-au.y, au.x), su), -1.0, 1.0) * sl; }
      lgSh = max(lgSh, saturate(0.5 - (afSeg(xz + su * (0.25 + 0.5 * sl), c0 - ax, c0 + ax) - w) / max(fp, 0.05)));
    }
    let fade = 1.0 - smoothstep(0.4, 1.2, fp);
    lg *= fade; lgSh *= fade * (1.0 - lg);
  }
  c *= 1.0 - 0.4 * lgSh * sl;
  return mix(c, ${v3(AIR_FLOOR.log)} * (0.85 + 0.3 * n3) * lgLit, lg);
}
// a clearing's dry meadow at xz: straw grass, greener in its hollows, bare patches and a footpath
fn airMeadow(xz: vec2f, fp: f32) -> vec3f {
  let n1 = vnoise(xz / 5.0 + vec2f(4.4, 2.2)); let n2 = vnoise(xz / 23.0 + vec2f(7.1, 9.3));
  var n3 = 0.5; if (fp < 1.0) { n3 = mix(vnoise(xz / 1.3), 0.5, fp); }
  var c = mix(${v3(AIR_FLOOR.meadow[0])}, ${v3(AIR_FLOOR.meadow[1])}, smoothstep(0.55, 0.8, n2)) * (0.82 + 0.3 * mix(n1, 0.5, saturate(fp / 4.0)) + 0.12 * n3);
  c = mix(c, ${v3(AIR_FLOOR.bare)} * (0.85 + 0.25 * n3), afEdge(vnoise(xz / 8.0 + vec2f(3.9, 0.7)) * 0.8 + n1 * 0.2, 0.7, 0.76, fp, 6.0));
  // the path: a contour of a slow noise (a line that winds and never closes in a few hundred metres), where another noise allows one;
  // its width from the noise's mean slope (about 1 / 100 a metre), read only while a pixel is under 4 m
  if (fp >= 4.0) { return c; }
  let dist = abs(vnoise(xz / 70.0 + vec2f(11.0, 3.0)) - 0.5) * ${AIR_FLOOR.pathSlope.toFixed(1)};
  let on = smoothstep(0.45, 0.6, vnoise(xz / 160.0 + vec2f(1.0, 9.0)));
  let pw = saturate(0.5 - (dist - ${(AIR_FLOOR.pathW / 2).toFixed(2)}) / max(fp, 0.05)) * on * (1.0 - smoothstep(1.0, 4.0, fp));
  return mix(c, ${v3(AIR_FLOOR.path)} * (0.9 + 0.2 * n3), pw);
}
// a small pine rooted in the granite's cracks at xz, for a pixel of footprint fp and the sun's reach per metre of height k (the
// shadow's offset, render/canopyMap.js shadowReach): (its crown's cover, its shadow's cover on the rock), each 0..1; an uneven crown
// (a noise on its edge), 2 to 5 m tall, its shadow cast from its top
fn airCrackPine(xz: vec2f, fp: f32, k: vec2f) -> vec2f {
  let cell = floor(xz / ${AIR_FLOOR.pineCell.toFixed(1)}); let h = hash(cell * 2.13 + vec2f(0.7, 4.1));
  let crack = smoothstep(0.35, 0.55, vnoise(xz / 9.0 + vec2f(6.0, 2.0)));   // the joints' bands: pines only along them
  if (h > 0.45 * crack) { return vec2f(0.0); }
  let c0 = (cell + 0.2 + 0.6 * vec2f(hash(cell + vec2f(3.3, 0.0)), hash(cell + vec2f(0.0, 7.7)))) * ${AIR_FLOOR.pineCell.toFixed(1)};
  let u = hash(cell + vec2f(9.9, 9.9)); let r = 0.8 + 0.6 * u; let ht = 2.0 + 3.0 * u;
  let rr = r * (0.8 + 0.4 * vnoise((xz - c0) * 2.5 + c0));
  let crown = saturate(0.5 - (length(xz - c0) - rr) / max(fp, 0.05));
  let sh = saturate(0.5 - (afSeg(xz, c0, c0 + k * ht) - 0.7 * r) / max(fp, 0.05)) * (1.0 - crown);
  // (from a low eye a painted crown reads flat: they show from about 100 m up, where a real one is a few pixels)
  return vec2f(crown, sh) * smoothstep(0.08, 0.2, fp) * (1.0 - smoothstep(2.0, 6.0, fp));
}
// one layer of the canopy surface's crowns (AIR_FLOOR: the cells' grid in q, a cell's crown held under hold, its radius rr of a cell,
// m the cell's metres, which salt the layer's hashes too): the cell and its three neighbours toward the point's quarter hold every crown
// that reaches it (a centre within 0.35 of its cell's middle, a radius under 0.65 of a cell); the highest cone wins → best: (the offset
// over the radius x, z, the height, the radius in m: its id too)
fn acLayer(q: vec2f, hold: f32, rr: vec2f, m: f32, best: ptr<function, vec4f>) {
  let cell = floor(q);
  let nb = select(vec2f(-1.0), vec2f(1.0), fract(q) > vec2f(0.5));
  for (var k = 0; k < 4; k++) { {
    let c = cell + vec2f(select(0.0, nb.x, (k & 1) == 1), select(0.0, nb.y, (k & 2) == 2)); let hc = c + m;
    if (hash(hc * 0.37 + vec2f(2.2, 9.1)) > hold) { continue; }
    let ctr = c + 0.5 + 0.7 * (vec2f(hash(hc + vec2f(1.3, 7.1)), hash(hc + vec2f(5.9, 2.4))) - 0.5);
    let r = mix(rr.x, rr.y, hash(hc + vec2f(3.7, 3.7)));
    let o = (q - ctr) / r; let hgt = (1.0 - length(o)) * r * m;   // a cone (a fir's or a pine's spire); the wider, the taller
    if (hgt > (*best).z) { *best = vec4f(o, hgt, r * m); }
  } }
}
// the canopy surface from the air (render/terrain.js: the canopy blanket; AIR_FLOOR above): xz, the stand's cover from above there, fp
// the pixel's footprint (m), s the sun's direction → the crown's tilt (x, z), its share of the pixel (1: a crown, 0: a gap), its
// value (a gap's own where it is one), in a gap the shadow of the crown beside it (0..1), and how open the stand is there (its gaps
// the floor: the cover under sparse[0] to sparse[1], and the clumps' openings)
struct AirCrown { tilt: vec2f, inside: f32, val: f32, shadow: f32, open: f32 }
fn airCrowns(xz: vec2f, cover: f32, fp: f32, s: vec3f) -> AirCrown {
  let sd = s.xz;
  // the clumps (two octaves, 11 and 23 m: groups of 15 to 40 m and the openings between) warp the grids too
  let g1 = vnoise(xz / 23.0 + vec2f(4.1, 8.3)); let g2 = vnoise(xz / 11.0 + vec2f(7.3, 2.9));
  let clump = 0.6 * g1 + 0.4 * g2;
  let w = xz + (vec2f(g1, g2) - 0.5) * ${AIR_FLOOR.warp.toFixed(1)};
  var best = vec4f(2.0, 2.0, 0.0, 1.0);   // (no crown held round here: a gap)
  let hc = (clump - 0.5) * ${AIR_FLOOR.hold.clump.toFixed(2)};
  acLayer(w / ${AIR_FLOOR.crownM[0].toFixed(1)}, saturate((cover - ${AIR_FLOOR.hold.big.toFixed(2)}) * ${AIR_FLOOR.hold.cover.toFixed(2)} + hc), ${v2(AIR_FLOOR.rBig)}, ${AIR_FLOOR.crownM[0].toFixed(1)}, &best);
  acLayer(w / ${AIR_FLOOR.crownM[1].toFixed(1)}, saturate((cover - ${AIR_FLOOR.hold.small.toFixed(2)}) * ${AIR_FLOOR.hold.cover.toFixed(2)} + hc), ${v2(AIR_FLOOR.rSmall)}, ${AIR_FLOOR.crownM[1].toFixed(1)}, &best);
  let o = best.xy; let id = vec2f(best.w, best.w * 7.13); let w0 = fract(best.w * 3.71);
  // a conifer from above: its boughs a star round the tip (7 to 11, twisting a little outward), lit along their tops and dark between,
  // biting into the outline; the outline in lobes too (a noise on the crown's own frame): never a disc. The boughs fade once a pixel
  // spans one (about boughFp m)
  let r0 = length(o);
  let sp = 0.5 + 0.5 * cos((7.0 + floor(5.0 * fract(w0 * 17.3))) * atan2(o.y, o.x) + w0 * 40.0 + 2.5 * r0);
  let bw = smoothstep(0.2, 0.65, r0) * (1.0 - smoothstep(${AIR_FLOOR.boughFp[0].toFixed(2)}, ${AIR_FLOOR.boughFp[1].toFixed(2)}, fp));
  var d = r0 * (1.0 + ${AIR_FLOOR.lobe.toFixed(2)} * (vnoise(o * 1.8 + id * 13.0) - 0.5)) * (1.0 + 0.15 * (1.0 - sp) * bw);
  var tilt = o * ${AIR_FLOOR.slope.toFixed(2)} / max(r0, 0.35);   // the cone's slope (rounded at its tip)
  var val = (1.0 + ${AIR_FLOOR.tone.toFixed(2)} * (2.0 * hash(id + vec2f(8.1, 0.6)) - 1.0)) * mix(1.0, 0.7 + 0.3 * sp, bw);
  // the boughs' clumps (about tuft m): lit and dark patches on its face and a ragged edge, while a pixel is under tuftFp m
  let tw = 1.0 - smoothstep(${AIR_FLOOR.tuftFp[0].toFixed(2)}, ${AIR_FLOOR.tuftFp[1].toFixed(2)}, fp);
  if (tw > 0.0) { let t = afNoiseG(xz / ${AIR_FLOOR.tuft.toFixed(2)} + id * 3.1); tilt += t.yz * 0.3 * tw; val *= 1.0 + (t.x - 0.5) * 0.8 * tw; d += (t.x - 0.5) * 0.35 * tw; }
  // and the needles' tufts on them (a third of that), while a pixel is under one
  let nw = 1.0 - smoothstep(0.15, 0.5, fp);
  if (nw > 0.0) { val *= 1.0 + (vnoise(xz / ${(AIR_FLOOR.tuft / 3).toFixed(2)} + id * 5.7) - 0.5) * 0.8 * nw; }
  // the lit part of the top leans toward the sun; the far side and the skirt in shade
  val *= mix(1.0, ${AIR_FLOOR.skirt.toFixed(2)}, smoothstep(0.2, 1.0, length(o - sd * 0.5)));
  let e = 0.5 * fp / best.w;   // (the edge a pixel wide)
  // its shadow on the ground away from the sun (the crown about shadowH of its radius tall; at most 1.5 radii off, inside the cells read)
  let sh = 1.0 - smoothstep(0.75, 1.1, length(o + sd / max(s.y, 0.2) * min(${AIR_FLOOR.shadowH.toFixed(2)}, 1.5 * s.y / max(length(sd), 1e-3))));
  let inside = 1.0 - smoothstep(1.0 - e, 1.05 + e, d);
  // a gap's own value: the lower boughs and the understory in the crowns' shade, uneven (about 1.6 m), darker in a crown's shadow
  let gv = ${AIR_FLOOR.gap.toFixed(2)} * (0.55 + 0.9 * vnoise(xz / 1.6 + vec2f(3.3, 5.1))) * (1.0 - 0.4 * sh);
  let open = 1.0 - smoothstep(${AIR_FLOOR.sparse[0].toFixed(2)}, ${AIR_FLOOR.sparse[1].toFixed(2)}, cover + (clump - 0.5) * 0.6);
  return AirCrown(tilt, inside, mix(gv, val, inside), sh, open);
}`;
export const AIR_FLOOR_PINE = v3(AIR_FLOOR.crackPine);
