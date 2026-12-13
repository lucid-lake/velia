// The forest floor from the air (air mode only, inside the canopy map's window: render/canopyMap.js): the ground a 30 to 300 m eye
// reads between the crowns, at its 1 to 10 m scale (render/terrain.js calls these where the floor, the open ground and the granite are
// drawn; each feature fades to its mean as a pixel grows past it, so nothing shimmers from higher up):
//   under the stand    needle duff, warm brown and uneven, darker under the crowns; manzanita clumps (dark olive, 3 to 8 m); granite
//                      boulders breaking through (2 to 5 m); fallen logs (6 to 15 m long, silver-grey, a few a hectare)
//   in the clearings   dry meadow grass (straw, greener in its hollows) with bare decomposed-granite patches and a footpath winding
//                      through
//   on the granite     small pines rooted in its cracks: dark crowns 2 to 3 m across, along the joints
// The colours are albedos (linear), in the floor's own range (render/terrain.js ALBEDO.floor, understory, rock).
export const AIR_FLOOR = Object.freeze({
  duff: Object.freeze([[0.088, 0.066, 0.044], [0.128, 0.098, 0.064]]),
  manzanita: Object.freeze([0.040, 0.054, 0.028]),
  boulder: Object.freeze([0.12, 0.11, 0.092]),   // lichen-dark granite under the trees
  log: Object.freeze([0.13, 0.115, 0.095]),   // weathered grey-brown
  logCell: 16,          // m: one log a cell at most
  logShare: 0.35,       // of the cells
  meadow: Object.freeze([[0.122, 0.104, 0.064], [0.088, 0.094, 0.048]]),
  bare: Object.freeze([0.165, 0.145, 0.108]),   // decomposed granite, never pale enough to read as snow from the air
  path: Object.freeze([0.16, 0.14, 0.104]),
  pathW: 0.8,           // m: the footpath's width
  crackPine: Object.freeze([0.028, 0.042, 0.030]),
  pineCell: 7,          // m: one small pine a cell at most, on rock
  crownM: 8,            // m: the far canopy's crown spacing from the air
  farFade: Object.freeze([4, 10]),   // m of a pixel's footprint over which the far crowns fade to their mean
  farMean: 0.75,        // the crowns' and gaps' mean tone (divided out, so the blanket's mean holds as they fade)
});
const v3 = (a) => `vec3f(${a.map((x) => x.toFixed(3)).join(', ')})`;
// fp: the pixel's footprint (m); a feature of size s keeps its edge while fp is under s and fades to its area's mean past it
export const AIR_FLOOR_WGSL = `
fn afEdge(x: f32, a: f32, b: f32, fp: f32, s: f32) -> f32 { let w = 0.5 * fp / s; return smoothstep(a - w, b + w, x); }
fn afSeg(p: vec2f, a: vec2f, b: vec2f) -> f32 { let ba = b - a; let t = clamp(dot(p - a, ba) / dot(ba, ba), 0.0, 1.0); return length(p - a - ba * t); }
// the floor under the stand at xz: its albedo; shade: the crowns' shade over it (the canopy map's r)
fn airDuff(xz: vec2f, fp: f32, shade: f32) -> vec3f {
  let n1 = vnoise(xz / 3.1 + vec2f(5.3, 1.9)); let n2 = vnoise(xz / 13.0 + vec2f(2.1, 7.7)); let n3 = vnoise(xz / 0.9);
  var c = mix(${v3(AIR_FLOOR.duff[0])}, ${v3(AIR_FLOOR.duff[1])}, n2) * (0.84 + 0.3 * mix(n1, 0.5, saturate(fp / 3.0)) + 0.1 * mix(n3, 0.5, saturate(fp)));
  c *= 1.0 - 0.25 * shade;   // under a crown: needles thicker and damp
  let mz = afEdge(vnoise(xz / 6.5 + vec2f(9.1, 3.3)) * 0.75 + vnoise(xz / 2.1) * 0.25, 0.6, 0.68, fp, 5.0);
  c = mix(c, ${v3(AIR_FLOOR.manzanita)} * (0.8 + 0.4 * mix(n3, 0.5, saturate(fp))), mz * (1.0 - 0.6 * shade));
  // boulders: few, broken outlines (a fine noise cuts their edge), each its own tone
  let bd = afEdge(vnoise(xz / 3.7 + vec2f(1.7, 6.1)) * 0.6 + vnoise(xz / 0.8) * 0.4, 0.74, 0.78, fp, 3.0);
  c = mix(c, ${v3(AIR_FLOOR.boulder)} * (0.7 + 0.5 * vnoise(xz / 2.3 + vec2f(4.0, 4.0))), bd);
  // the fallen logs: a cell's log by its hash (its centre, its angle, its length), the log's width 0.6 m
  let cell = floor(xz / ${AIR_FLOOR.logCell.toFixed(1)}); var lg = 0.0;
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
    let q = cell + vec2f(f32(i), f32(j)); let h = hash(q * 1.37 + vec2f(3.1, 7.9));
    if (h > ${AIR_FLOOR.logShare.toFixed(2)}) { continue; }
    let c0 = (q + vec2f(hash(q + vec2f(1.1, 0.0)), hash(q + vec2f(0.0, 2.3)))) * ${AIR_FLOOR.logCell.toFixed(1)};
    let an = hash(q + vec2f(5.5, 5.5)) * 3.1416; let half = 3.0 + 4.5 * hash(q + vec2f(8.8, 1.2));
    let ax = vec2f(cos(an), sin(an)) * half;
    lg = max(lg, saturate(0.5 - (afSeg(xz, c0 - ax, c0 + ax) - 0.3) / max(fp, 0.05)));
  } }
  lg *= 1.0 - smoothstep(0.6, 2.5, fp);   // past a pixel a log's width, gone (its share of the ground is small)
  return mix(c, ${v3(AIR_FLOOR.log)} * (0.85 + 0.3 * n3), lg);
}
// a clearing's dry meadow at xz: straw grass, greener in its hollows, bare patches and a footpath
fn airMeadow(xz: vec2f, fp: f32) -> vec3f {
  let n1 = vnoise(xz / 5.0 + vec2f(4.4, 2.2)); let n2 = vnoise(xz / 23.0 + vec2f(7.1, 9.3)); let n3 = vnoise(xz / 1.3);
  var c = mix(${v3(AIR_FLOOR.meadow[0])}, ${v3(AIR_FLOOR.meadow[1])}, smoothstep(0.55, 0.8, n2)) * (0.82 + 0.3 * mix(n1, 0.5, saturate(fp / 4.0)) + 0.12 * mix(n3, 0.5, saturate(fp)));
  c = mix(c, ${v3(AIR_FLOOR.bare)} * (0.85 + 0.25 * n3), afEdge(vnoise(xz / 8.0 + vec2f(3.9, 0.7)) * 0.8 + n1 * 0.2, 0.7, 0.76, fp, 6.0));
  // the path: a contour of a slow noise (a line that winds and never closes in a few hundred metres), where another noise allows one
  let pn = vnoise(xz / 70.0 + vec2f(11.0, 3.0));
  let g = max(length(vec2f(vnoise((xz + vec2f(1.0, 0.0)) / 70.0 + vec2f(11.0, 3.0)), vnoise((xz + vec2f(0.0, 1.0)) / 70.0 + vec2f(11.0, 3.0))) - pn), 1.0 / 140.0);   // per metre
  let dist = abs(pn - 0.5) / g;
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
  return vec2f(crown, sh) * (1.0 - smoothstep(2.0, 6.0, fp));
}
// the far forest from the air (past the cards: the canopy blanket, render/terrain.js): round crowns at about crownM m (a jittered
// grid's nearest centre, each its own size), the crown a dome whose normal the sun lights (its far side in its own shade), the gaps
// between them dark; the clumps at about 30 m in the cover. xz, the blanket's cover there; → (the dome's tilt x, z, its share of the
// pixel 0..1 (1: a crown, 0: a gap), the clump's cover factor)
fn airCrowns(xz: vec2f, cover: f32) -> vec4f {
  let q = xz / ${AIR_FLOOR.crownM.toFixed(1)}; let cell = floor(q);
  var best = 9.0; var off = vec2f(0.0); var rad = 0.5;
  for (var j = -1; j <= 1; j++) { for (var i = -1; i <= 1; i++) {
    let c = cell + vec2f(f32(i), f32(j));
    let ctr = c + 0.15 + 0.7 * vec2f(hash(c + vec2f(1.3, 7.1)), hash(c + vec2f(5.9, 2.4)));
    let r = 0.42 + 0.22 * hash(c + vec2f(3.7, 3.7));
    let d = length(q - ctr) / r;
    if (d < best) { best = d; off = (q - ctr) / r; rad = r; }
  } }
  let clump = smoothstep(0.25, 0.75, vnoise(xz / 30.0 + vec2f(4.1, 8.3)));
  let inside = (1.0 - smoothstep(0.75, 1.0, best)) * step(hash(cell * 0.37 + vec2f(2.2, 9.1)), mix(0.55, 1.0, cover));
  return vec4f(off * 0.9, inside, mix(0.75, 1.1, clump));
}`;
export const AIR_FLOOR_PINE = v3(AIR_FLOOR.crackPine);
