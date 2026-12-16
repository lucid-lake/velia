// The boats' wakes as an eye at height reads them: the long trail behind every moving boat on the lake, 300 to 800 m of it, which the
// boat-centred wake maps (render/wake.js, vesselWake.js: 128 to 256 m round one boat, made to be seen from the deck) do not hold. Each
// boat's recorded track (living/farWakes.js: a point every 25 m or 20 s, 16 points) is drawn analytically by the water (render/water.js,
// with the lake from above: render/waterAir.js, so never at a boat's eye):
//   the slick   the water the hull and its wash stirred: short waves damped (the roughness × FAR_WAKE.slickM), a band from the beam
//               widening with age, fading over minutes: a pale or dark line (the sky it mirrors) hundreds of metres long;
//   the arms    a fast boat's Kelvin V: its divergent crests along the 19.5° cusp lines (each at 0.354 × the run since the boat passed),
//               roughened, fading in about a minute; none under a sailboat's speed;
//   the wash    a powered boat's white water close behind it, fading in seconds, and every boat's pale line down the slick's middle
//               (the bubbles its hull and wash left in the water), fading over a minute or two.
// One small uniform (FAR_WAKE_ROWS × 4 floats) the water reads; while no eye is high it is zero (n = 0: nothing evaluated).
//   const fw = createFarWake(device)   fw.buffer (FAR_WAKE_BYTES)   fw.put(trails) packs and uploads (living/farWakes.js trails); fw.off()
//   packFarWake(trails, rows) → rows   (the layout: row 0 (n), rows 1.. n's boxes, then 16 points a boat (x, z, age s, speed m/s); a free
//   point's age is −1)
//   farWakeAt(rows, x, z) → [slick, arms, wash] (0..1)   the WGSL's twin (the tests)
//   FAR_WAKE_WGSL(group, binding)   the uniform and fwAt(xz) → vec3f (slick, arms, wash)
import { smooth } from '../../src/sim/core/math.js';

export const FAR_WAKE = Object.freeze({
  boats: 8, points: 16,          // the boats drawn (the nearest moving ones) and the points of each track
  stepM: 25, stepS: 20,          // a new point once the boat has run this far, or this long
  slickW: 3, slickGrow: 0.08,    // the slick's half width at the hull (m) and its widening (m a second)
  slickLife: 240, slickM: 0.2,   // its e-folding time (s) and its roughness at full share
  armK: 0.354, armW: 2.5, armGrow: 0.04, armLife: 60, armV: Object.freeze([2.5, 7]), armM: 2.5,   // the V: tan 19.47°, its band (m, m/s), life (s), the speeds it shows over (m/s), its roughness
  washW: 2.5, washLife: 12, washV: Object.freeze([3, 8]),   // the white wash: its half width (m), life (s), the speeds it shows over (m/s)
  pale: 0.14, paleLife: 100, paleV: Object.freeze([0.5, 6]), // the pale line: its share at full speed, life (s), the speeds it grows over (m/s)
});
const FW = FAR_WAKE;
export const FAR_WAKE_ROWS = 1 + FW.boats + FW.boats * FW.points, FAR_WAKE_BYTES = FAR_WAKE_ROWS * 16;

// the box a track's wake can reach: its points ± the widest slick or arm it carries
const reach = (age, v) => Math.max(FW.slickW + FW.slickGrow * Math.min(age, 3 * FW.slickLife), age < 3 * FW.armLife ? FW.armK * v * age + FW.armW + FW.armGrow * age : 0);
export function packFarWake(trails, rows = new Float32Array(FAR_WAKE_ROWS * 4)) {
  rows.fill(0);
  const n = Math.min(trails.length, FW.boats);
  rows[0] = n;
  for (let i = 0; i < n; i++) {
    const pts = trails[i];
    let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
    for (let k = 0; k < FW.points; k++) {
      const o = (1 + FW.boats + i * FW.points + k) * 4;
      if (k >= pts.length) { rows[o + 2] = -1; continue; }
      const [x, z, age, v] = pts[k], r = reach(age, v);
      rows[o] = x; rows[o + 1] = z; rows[o + 2] = age; rows[o + 3] = v;
      x0 = Math.min(x0, x - r); z0 = Math.min(z0, z - r); x1 = Math.max(x1, x + r); z1 = Math.max(z1, z + r);
    }
    rows.set([x0, z0, x1, z1], (1 + i) * 4);
  }
  return rows;
}

// one track's wake at a point: the nearest segment's distance, the age and the speed there
function shares(d, t, v) {
  const w = FW.slickW + FW.slickGrow * t;
  const slick = Math.exp(-t / FW.slickLife) * (1 - smooth(0.5 * w, w, d));
  const off = FW.armK * v * t, aw = FW.armW + FW.armGrow * t;
  const arms = Math.exp(-t / FW.armLife) * smooth(FW.armV[0], FW.armV[1], v) * (1 - smooth(0, aw, Math.abs(d - off)));
  const wash = Math.max(Math.exp(-t / FW.washLife) * smooth(FW.washV[0], FW.washV[1], v) * (1 - smooth(0.4 * FW.washW, FW.washW, d)),
    FW.pale * Math.exp(-t / FW.paleLife) * smooth(FW.paleV[0], FW.paleV[1], v) * (1 - smooth(0.15 * w, 0.5 * w, d)));
  return [slick, arms, wash];
}
export function farWakeAt(rows, x, z) {
  const out = [0, 0, 0], n = rows[0];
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
    const s = shares(best, bt, bv);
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
    put(trails) { packFarWake(trails, rows); device.queue.writeBuffer(buffer, 0, rows); live = true; },
    off() { if (!live) return; rows.fill(0); device.queue.writeBuffer(buffer, 0, rows, 0, 4); live = false; },
  };
}

const f = (v) => (Number.isInteger(v) ? `${v}.0` : String(v));
export const FAR_WAKE_WGSL = (group, binding) => `
struct FarWake { r: array<vec4f, ${FAR_WAKE_ROWS}> }
@group(${group}) @binding(${binding}) var<uniform> FWK: FarWake;
// the boats' long wakes at a rest point (render/farWake.js): the slick, the V's arms and the white wash (0..1 each)
fn fwAt(xz: vec2f) -> vec3f {
  var o = vec3f(0.0);
  let n = i32(FWK.r[0].x);
  for (var i = 0; i < n; i++) {
    let bb = FWK.r[1 + i];
    if (xz.x < bb.x || xz.y < bb.y || xz.x > bb.z || xz.y > bb.w) { continue; }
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
    let slick = exp(-bt / ${f(FW.slickLife)}) * (1.0 - smoothstep(0.5 * w, w, best));
    let off = ${f(FW.armK)} * bv * bt; let aw = ${f(FW.armW)} + ${f(FW.armGrow)} * bt;
    let arms = exp(-bt / ${f(FW.armLife)}) * smoothstep(${f(FW.armV[0])}, ${f(FW.armV[1])}, bv) * (1.0 - smoothstep(0.0, aw, abs(best - off)));
    let wash = max(exp(-bt / ${f(FW.washLife)}) * smoothstep(${f(FW.washV[0])}, ${f(FW.washV[1])}, bv) * (1.0 - smoothstep(${f(0.4 * FW.washW)}, ${f(FW.washW)}, best)),
      ${f(FW.pale)} * exp(-bt / ${f(FW.paleLife)}) * smoothstep(${f(FW.paleV[0])}, ${f(FW.paleV[1])}, bv) * (1.0 - smoothstep(0.15 * w, 0.5 * w, best)));
    o = max(o, vec3f(slick, arms, wash));
  }
  return o;
}
// the roughness the wakes leave: the slick's calm, the arms' chop
fn fwRough(fw: vec3f) -> f32 { return mix(1.0, ${f(FW.slickM)}, fw.x) * (1.0 + ${f(FW.armM - 1)} * fw.y); }
`;
