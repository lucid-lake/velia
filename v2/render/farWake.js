// The boats' wakes as an eye at height reads them: the V and the trail behind every moving boat on the lake, which the boat-centred wake
// maps (render/wake.js, vesselWake.js: 128 to 256 m round one boat, made to be seen from the deck) do not carry. Each boat's recorded
// track (living/farWakes.js: a point every 25 m or 20 s) is drawn analytically by the water (render/water.js, with the lake from above:
// render/waterAir.js, so never at a boat's eye):
//   the V       the Kelvin arms of every boat under way: its divergent crests along the 19.5° cusp lines (each at 0.354 × the run since
//               the boat passed), roughened, widening and fading in about a minute, so the V tapers, and broken into short crests (a
//               fine noise); white while young (the bow's wash) outside the hull, more for a faster boat;
//   the slick   the water the hull and its wash stirred: short waves damped, a band widening with age and fading over minutes, as
//               strong as the boat is fast (a drifting boat leaves none);
//               (the boat-centred maps' crests and foam give way to these from above: render/water.js);
//   the wash    a powered boat's white water from its stern, about its beam wide and spreading, fading in seconds.
// All of it breaks up on the water as it ages (a 40 m noise fixed to the lake: the wake's water stays where the boat laid it; whole at the
// hull, broken from a minute or so), so no part reads as a ruled line. The white is foam, not a tint: a crest noise of two octaves
// (6 and 1.8 m) sets where it holds, and as the white's strength fades the foam shrinks to the crests and is gone (a threshold through a
// soft band, so each patch thins to a ragged edge), so the arms and the wash break into patches along their length.
// One small uniform (FAR_WAKE_ROWS × 4 floats) the water reads; while no eye is high it is zero (n = 0: nothing evaluated).
//   const fw = createFarWake(device)   fw.buffer (FAR_WAKE_BYTES)   fw.put(tracks, t) packs and uploads; fw.off()
//   packFarWake(tracks, t, rows) → rows   tracks: living/farWakes.js's ({ pts: Float32Array of (x, z, t0 s, speed m/s), newest first; n });
//                      the layout: row 0 (n), rows 1.. the boxes, then FAR_WAKE.points points a boat (x, z, age s, speed); a free
//                      point's age −1
//   farWakeAt(rows, x, z) → [slick, arms, foam] (0..1)   the WGSL's twin (the tests)
//   FAR_WAKE_WGSL(group, binding)   the uniform and fwAt(xz) → vec3f (slick, arms, foam) (needs render/waterAir.js's awNoise)
import { smooth } from '../../src/sim/core/math.js';
import { airNoise } from './waterAir.js';

export const FAR_WAKE = Object.freeze({
  boats: 8, points: 16,          // the boats drawn (the nearest moving ones) and the points of each track
  stepM: 25, stepS: 20,          // a new point once the boat has run this far, or this long
  layBack: 3,                    // a boat first seen under way: its track laid back this many steps along its heading
  slickW: 3, slickGrow: 0.06,    // the slick's half width at the hull (m) and its widening (m a second)
  slickLife: 200, slickM: 0.45, slickV: Object.freeze([0.4, 4]),   // its e-folding time (s), its roughness at full share, the speeds it grows over (m/s)
  armK: 0.354, armW: 2.5, armGrow: 0.12, armLife: 35, armV: Object.freeze([0.8, 4]), armM: 1.7,   // the V: tan 19.47°, its band (m, m/s), life (s), the speeds it grows over (m/s), its roughness
  bowLife: 6, bowV: Object.freeze([2, 8]), bow: 0.75,            // the V's white while young: life (s), the speeds it grows over (m/s), its share
  // the white wash astern: its half width (m) and widening (m a second), life (s), the speeds it shows over (m/s), its share, and its
  // start (s behind the bow: the stern)
  washW: 1.4, washGrow: 0.3, washLife: 6, washV: Object.freeze([3, 8]), wash: 0.85, washAft: Object.freeze([0.3, 1]),
  bowOut: Object.freeze([1, 3]),                                  // m off the track: the bow's white shows outside the hull
  breakM: 40, breakK: Object.freeze([0.6, 0.5]),                  // the breakup: its noise (m) and how much of each share (slick, arms) it can take
  // the crests: a noise of two octaves (m, amplitude) that takes up to this share of the arms and sets where the white holds
  crestM: Object.freeze([6, 1.8]), crestA: Object.freeze([0.5, 0.75]), crest: 0.65,
  foamEdge: 0.22, foamTop: 0.9,                                   // the white's threshold: its soft band (a ragged edge, never a cut-out patch), and the strength it reads at its freshest (so the troughs stay clear from the start)
  laceM: 0.8, lace: 0.3,                                          // the white's lace: a fine noise (m) and its share of the crests the white reads, so its edge frays
  breakAge: Object.freeze([10, 90]),                              // the age over which it grows on the slick and the arms (s)
});
const FW = FAR_WAKE;
const FAR_WAKE_ROWS = 1 + FW.boats + FW.boats * FW.points, FAR_WAKE_BYTES = FAR_WAKE_ROWS * 16;

// the box a track's wake can reach: its points ± the widest slick or arm it carries
const reach = (age, v) => Math.max(FW.slickW + FW.slickGrow * Math.min(age, 3 * FW.slickLife), age < 3 * FW.armLife ? FW.armK * v * age + FW.armW + FW.armGrow * age : 0);
export function packFarWake(tracks, t, rows = new Float32Array(FAR_WAKE_ROWS * 4)) {
  rows.fill(0);
  const n = Math.min(tracks.length, FW.boats);
  rows[0] = n;
  for (let i = 0; i < n; i++) {
    const { pts, n: np } = tracks[i];
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < FW.points; k++) {
      const o = (1 + FW.boats + i * FW.points + k) * 4;
      if (k >= np) { rows[o + 2] = -1; continue; }
      const x = pts[4 * k], z = pts[4 * k + 1], age = Math.max(0, t - pts[4 * k + 2]), v = pts[4 * k + 3], r = reach(age, v);
      rows[o] = x; rows[o + 1] = z; rows[o + 2] = age; rows[o + 3] = v;
      x0 = Math.min(x0, x - r); z0 = Math.min(z0, z - r); x1 = Math.max(x1, x + r); z1 = Math.max(z1, z + r);
    }
    const b = (1 + i) * 4;
    rows[b] = x0; rows[b + 1] = z0; rows[b + 2] = x1; rows[b + 3] = z1;
  }
  return rows;
}

// one track's wake at a point: the nearest segment's distance, the age and the speed there
function shares(d, t, v, broken, crestN, laceN) {
  const crest = 1 - FW.crest * (1 - crestN);
  const w = FW.slickW + FW.slickGrow * t;
  const slick = smooth(FW.slickV[0], FW.slickV[1], v) * Math.exp(-t / FW.slickLife) * (1 - smooth(0.4 * w, w, d));
  const off = FW.armK * v * t, band = 1 - smooth(0, FW.armW + FW.armGrow * t, Math.abs(d - off));
  const arms = smooth(FW.armV[0], FW.armV[1], v) * Math.exp(-t / FW.armLife) * band * crest;
  const bow = smooth(FW.bowV[0], FW.bowV[1], v) * Math.exp(-t / FW.bowLife) * band ** 4 * smooth(FW.bowOut[0], FW.bowOut[1], off);
  const wash = Math.exp(-t / FW.washLife) * smooth(FW.washV[0], FW.washV[1], v) * smooth(FW.washAft[0], FW.washAft[1], t) * (1 - smooth(0.4, 1, d / (FW.washW + FW.washGrow * t)));
  const b = broken * smooth(FW.breakAge[0], FW.breakAge[1], t);
  return [slick * (1 - FW.breakK[0] * b), arms * (1 - FW.breakK[1] * b), Math.max(foamOf(bow, laceN) * FW.bow, foamOf(wash, laceN) * FW.wash)];
}
// the white at a strength c (0..1) where the crest noise is n: foam only where the crests hold it (c over 1 − n), so it breaks up as it fades
const foamOf = (c, n) => c * smooth(1 - n - FW.foamEdge, 1 - n + FW.foamEdge, FW.foamTop * c);
// how broken the wake's water is at a point (0..1), before its age
const brokenAt = (x, z) => Math.min(1, Math.max(0, 0.5 - airNoise(x / FW.breakM, z / FW.breakM) * 1.1));
// the crests at a point (0..1): the arms keep 1 − FAR_WAKE.crest × (1 − n) of their share; the white holds where n is high
const crestAt = (x, z) => Math.min(1, Math.max(0, 0.5 + airNoise(x / FW.crestM[0] + 5.1, z / FW.crestM[0] + 2.3) * FW.crestA[0]
  + airNoise(x / FW.crestM[1] + 1.7, z / FW.crestM[1] + 8.2) * FW.crestA[1]));
// the crests the white reads: the crests frayed by the lace's fine noise
const laceAt = (x, z, cn) => Math.min(1, Math.max(0, cn + FW.lace * airNoise(x / FW.laceM + 3.3, z / FW.laceM + 6.1)));
export function farWakeAt(rows, x, z) {
  const out = [0, 0, 0], n = rows[0];
  let broken = -1, cn = 1, ln = 1;
  for (let i = 0; i < n; i++) {
    const b = (1 + i) * 4;
    if (x < rows[b] || z < rows[b + 1] || x > rows[b + 2] || z > rows[b + 3]) continue;
    let best = Infinity, bt = 0, bv = 0;
    for (let k = 0; k < FW.points - 1; k++) {
      const a = (1 + FW.boats + i * FW.points + k) * 4, c = a + 4;
      if (rows[c + 2] < 0) break;
      const abx = rows[c] - rows[a], abz = rows[c + 1] - rows[a + 1], px = x - rows[a], pz = z - rows[a + 1];
      const h = Math.min(1, Math.max(0, (px * abx + pz * abz) / Math.max(abx * abx + abz * abz, 1e-4)));
      const d = Math.hypot(px - abx * h, pz - abz * h);
      if (d < best) { best = d; bt = rows[a + 2] + (rows[c + 2] - rows[a + 2]) * h; bv = rows[a + 3] + (rows[c + 3] - rows[a + 3]) * h; }
    }
    if (best === Infinity) continue;
    if (broken < 0) { broken = brokenAt(x, z); cn = crestAt(x, z); ln = laceAt(x, z, cn); }
    const s = shares(best, bt, bv, broken, cn, ln);
    for (let j = 0; j < 3; j++) out[j] = Math.max(out[j], s[j]);
  }
  return out;
}

export function createFarWake(device) {
  const buffer = device.createBuffer({ label: 'far-wake', size: FAR_WAKE_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const rows = new Float32Array(FAR_WAKE_ROWS * 4);
  let live = false;
  return {
    buffer,
    put(tracks, t) { packFarWake(tracks, t, rows); device.queue.writeBuffer(buffer, 0, rows); live = true; },
    off() { if (!live) return; rows.fill(0); device.queue.writeBuffer(buffer, 0, rows, 0, 4); live = false; },
  };
}

const f = (v) => (Number.isInteger(v) ? `${v}.0` : String(v));
export const FAR_WAKE_WGSL = (group, binding) => `
struct FarWake { r: array<vec4f, ${FAR_WAKE_ROWS}> }
@group(${group}) @binding(${binding}) var<uniform> FWK: FarWake;
// the white at a strength c where the crests are n (foamOf)
fn fwFoamOf(c: f32, n: f32) -> f32 { return c * smoothstep(1.0 - n - ${f(FW.foamEdge)}, 1.0 - n + ${f(FW.foamEdge)}, ${f(FW.foamTop)} * c); }
// the boats' wakes at a rest point (render/farWake.js): the slick, the V's arms and the white water (0..1 each)
fn fwAt(xz: vec2f) -> vec3f {
  var o = vec3f(0.0); var broken = -1.0; var crest = 1.0; var cn = 1.0; var ln = 1.0;
  let n = i32(FWK.r[0].x);
  for (var i = 0; i < n; i++) {
    let bb = FWK.r[1 + i];
    if (xz.x < bb.x || xz.y < bb.y || xz.x > bb.z || xz.y > bb.w) { continue; }
    if (broken < 0.0) {
      broken = clamp(0.5 - awNoise(xz / ${f(FW.breakM)}) * 1.1, 0.0, 1.0);
      cn = clamp(0.5 + awNoise(xz / ${f(FW.crestM[0])} + vec2f(5.1, 2.3)) * ${f(FW.crestA[0])} + awNoise(xz / ${f(FW.crestM[1])} + vec2f(1.7, 8.2)) * ${f(FW.crestA[1])}, 0.0, 1.0);
      crest = 1.0 - ${f(FW.crest)} * (1.0 - cn);
      ln = clamp(cn + ${f(FW.lace)} * awNoise(xz / ${f(FW.laceM)} + vec2f(3.3, 6.1)), 0.0, 1.0);
    }
    var best = 1e9; var bt = 0.0; var bv = 0.0;
    let base = ${1 + FW.boats} + i * ${FW.points};
    for (var k = 0; k < ${FW.points - 1}; k++) {
      let a = FWK.r[base + k]; let c = FWK.r[base + k + 1];
      if (c.z < 0.0) { break; }
      let ab = c.xy - a.xy; let p = xz - a.xy;
      let h = clamp(dot(p, ab) / max(dot(ab, ab), 1e-4), 0.0, 1.0);
      let d = length(p - ab * h);
      if (d < best) { best = d; bt = mix(a.z, c.z, h); bv = mix(a.w, c.w, h); }
    }
    let w = ${f(FW.slickW)} + ${f(FW.slickGrow)} * bt;
    let slick = smoothstep(${f(FW.slickV[0])}, ${f(FW.slickV[1])}, bv) * exp(-bt / ${f(FW.slickLife)}) * (1.0 - smoothstep(0.4 * w, w, best));
    let off = ${f(FW.armK)} * bv * bt; let band = 1.0 - smoothstep(0.0, ${f(FW.armW)} + ${f(FW.armGrow)} * bt, abs(best - off));
    let arms = smoothstep(${f(FW.armV[0])}, ${f(FW.armV[1])}, bv) * exp(-bt / ${f(FW.armLife)}) * band * crest;
    let bow = smoothstep(${f(FW.bowV[0])}, ${f(FW.bowV[1])}, bv) * exp(-bt / ${f(FW.bowLife)}) * pow(band, 4.0) * smoothstep(${f(FW.bowOut[0])}, ${f(FW.bowOut[1])}, off);
    let wash = exp(-bt / ${f(FW.washLife)}) * smoothstep(${f(FW.washV[0])}, ${f(FW.washV[1])}, bv) * smoothstep(${f(FW.washAft[0])}, ${f(FW.washAft[1])}, bt)
      * (1.0 - smoothstep(0.4, 1.0, best / (${f(FW.washW)} + ${f(FW.washGrow)} * bt)));
    let br = broken * smoothstep(${f(FW.breakAge[0])}, ${f(FW.breakAge[1])}, bt);
    let wh = max(fwFoamOf(bow, ln) * ${f(FW.bow)}, fwFoamOf(wash, ln) * ${f(FW.wash)});
    o = max(o, vec3f(slick * (1.0 - ${f(FW.breakK[0])} * br), arms * (1.0 - ${f(FW.breakK[1])} * br), wh));
  }
  return o;
}
// the roughness the wakes leave: the slick's calm, the arms' chop
fn fwRough(fw: vec3f) -> f32 { return mix(1.0, ${f(FW.slickM)}, fw.x) * (1.0 + ${f(FW.armM - 1)} * fw.y); }
`;
