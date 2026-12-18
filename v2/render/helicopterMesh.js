// The sightseeing helicopter's model (v2/sim/helicopter.js): a Robinson R44 Raven II from its published figures (type certificate
// data: 11.66 m long with the rotors, 1.28 m hull width, 3.28 m tall, a 10.06 m main and a 1.47 m tail rotor; the flight manual's
// 10 in blade chord), its side, plan and front profiles traced from photographs of the type in flight (the tall round bubble with the
// twin landing lights low in its nose, the tall narrow mast pylon and the exposed mast over it, the swept fins, the skids on cross
// tubes that bend down and out). The figures here (the cabin's profile, the cone, the pylon, the fins, the skids, the lamps) are the
// one source: tools/helicopter/r44_spec.mjs samples them into the cage that headless Blender lofts, smooths and exports
// (tools/helicopter/build.py → v2/assets/helicopter/r44.glb, named parts under the near, mid and far roots), and the shaders
// (render/helicopter.js: the glass, the livery, the cabin behind the glass) read the same profile.
//   HELI_FILE                         the model's URL
//   buildHeliMeshes(glb)              the GLB's triangles as the game's vertices: { data, runs (the bodies), discRuns (the rotors'
//                                     discs, which the shader cuts into blades and their blur), vertices, triangles, parts }
//   lodFor(d, prev, { lite })         the LOD for a distance
// No operator, no registration, no marks.
// Frame: x starboard, y up from the skids' bottom, z aft (the nose at −z), the mast's axis at x = z = 0; metres.
// A vertex: position (3), normal (3), the material slot (1) (the glass boat's layout: render/tourBoatMesh.js VF).
import { VF } from './tourBoatMesh.js';
import { readModel } from './craftModels.js';

export { VF };
export const HELI_FILE = new URL('../assets/helicopter/r44.glb', import.meta.url);
// body: the paint with the glass painted on (mid and far); hull: the paint with the windows open (near: the glass and the cabin's
// inside are meshes); glass: the windows (drawn see-through with the rotors); dark: the gearbox, the mast, the tail rotor's hub;
// metal: skids, tubes, tailpipe; red: the fins (the livery's colour); head: the rotor head (turns with the blades); lamp: the lenses;
// the cabin's inside: interior (floor, console, panel), seat, skin, shirt (the pilot's navy), jacket (the passenger's red), headset,
// pants; rotor and tail: the rotors' discs
export const SLOT = Object.freeze({ body: 0, dark: 1, metal: 2, red: 3, head: 4, lamp: 5, shoe: 6, hull: 7, seat: 8, glass: 9, rotor: 10, tail: 11,
  interior: 12, skin: 13, shirt: 14, jacket: 15, headset: 16, pants: 17 });
// the blended run's slots (drawn after the opaque bodies, no depth written)
export const BLENDED = Object.freeze([SLOT.rotor, SLOT.tail, SLOT.glass]);
export const LOD_M = Object.freeze({ near: 250, mid: 1600, hyst: 0.08 });   // m: the near LOD within near, mid within mid, far beyond
export const DRAW_M = Object.freeze({ full: 6000, lite: 4000 });           // m: drawn this far
// the main rotor's plane (m up), its coning (m up per m out), the swashplate's top
export const HUB = Object.freeze({ y: 3.12, cone: 0.012, swash: 2.97 });
export const TAIL_HUB = Object.freeze([-0.2, 1.98, 5.895]);                  // the tail rotor's hub (left side of the tail)

// a monotone cubic through (xs, ys) (Fritsch-Carlson): smooth profiles with no overshoot
function pchip(xs, ys) {
  const n = xs.length, h = [], d = [], m = new Array(n).fill(0);
  for (let i = 0; i < n - 1; i++) { h[i] = xs[i + 1] - xs[i]; d[i] = (ys[i + 1] - ys[i]) / h[i]; }
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (3 * (h[i - 1] + h[i])) / ((2 * h[i] + h[i - 1]) / d[i - 1] + (h[i] + 2 * h[i - 1]) / d[i]);
  return (x) => {
    if (x <= xs[0]) return ys[0]; if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0; while (x > xs[i + 1]) i++;
    const t = (x - xs[i]) / h[i], t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h[i] * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h[i] * m[i + 1];
  };
}

// the cabin and engine bay's profile: z, the top, the bottom, the half-width, the height of the widest line. The nose a blunt round
// bubble (its tip at 1.12 m, the windscreen's arc rising fast to the roof), the cabin tall (1.7 m of bubble over a 0.55 m belly),
// the aft body narrowing up into the cone
export const PROFILE = Object.freeze([
  [-2.45, 1.13, 1.11, 0.02, 1.12], [-2.43, 1.33, 0.93, 0.2, 1.12], [-2.37, 1.52, 0.81, 0.33, 1.13], [-2.25, 1.71, 0.71, 0.45, 1.15],
  [-2.05, 1.89, 0.63, 0.55, 1.18], [-1.8, 2.03, 0.58, 0.61, 1.21], [-1.5, 2.12, 0.555, 0.638, 1.24], [-1.05, 2.17, 0.545, 0.645, 1.26],
  [-0.4, 2.19, 0.545, 0.645, 1.27], [0.3, 2.19, 0.55, 0.64, 1.28], [0.75, 2.17, 0.58, 0.615, 1.31], [1.0, 2.13, 0.72, 0.56, 1.38],
  [1.3, 2.08, 1.0, 0.45, 1.5], [1.75, 2.04, 1.28, 0.34, 1.62], [2.3, 2.01, 1.5, 0.26, 1.73], [2.8, 1.99, 1.64, 0.2, 1.8],
  [3.1, 1.99, 1.67, 0.19, 1.82],
]);
const col = (k) => pchip(PROFILE.map((r) => r[0]), PROFILE.map((r) => r[k]));
export const prof = Object.freeze({ top: col(1), bot: col(2), hw: col(3), sh: col(4) });
export const BOOM = Object.freeze({ z0: 2.95, z1: 6.12, y0: 1.83, y1: 1.985, r0: 0.195, r1: 0.072 });

// the cabin's section at z: n points round (from starboard, up over the roof), a rounder bubble above the widest line, a flatter
// belly below it; the nose rounder still
export function section(z, n) {
  const top = prof.top(z), bot = prof.bot(z), hw = prof.hw(z), sh = prof.sh(z);
  const nk = Math.min(1, Math.max(0, (z - PROFILE[0][0]) / 0.9));   // 0 at the tip, 1 by the windscreen's foot
  const eT = 2.0 + 0.35 * nk, eB = 2.0 + 0.9 * nk;
  return Array.from({ length: n }, (_, i) => {
    const t = (i / n) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t), e = s >= 0 ? eT : eB;
    const x = hw * Math.sign(c) * Math.abs(c) ** (2 / e);
    const y = s >= 0 ? sh + (top - sh) * Math.abs(s) ** (2 / e) : sh - (sh - bot) * Math.abs(s) ** (2 / e);
    return [x, y, z];
  });
}
// the mast's pylon and the cowl behind it: z, the half-width, the top (a tall narrow fairing round the mast up to the swashplate's
// foot, then sloping back down into the cone's top)
export const PYLON = Object.freeze([
  [-0.4, 0.05, 2.22], [-0.36, 0.12, 2.6], [-0.3, 0.155, 2.8], [-0.16, 0.17, 2.88], [0.06, 0.17, 2.9], [0.24, 0.16, 2.84], [0.4, 0.15, 2.66],
  [0.62, 0.17, 2.42], [1.0, 0.2, 2.3], [1.6, 0.2, 2.2], [2.3, 0.16, 2.08], [2.8, 0.11, 2.03], [3.0, 0.08, 2.0],
]);
// the fins (leading and trailing edges per span station, thickness): the upper swept back and tall, the lower over the tail
// rotor's guard, the small stabiliser across the cone; the guard's tube
export const FINS = Object.freeze({
  upper: Object.freeze([{ le: [0, 1.96, 5.36], te: [0, 1.98, 6.18], t: 0.08 }, { le: [0, 2.45, 5.8], te: [0, 2.45, 6.32], t: 0.06 }, { le: [0, 2.98, 6.2], te: [0, 2.98, 6.48], t: 0.045 }]),
  lower: Object.freeze([{ le: [0, 1.93, 5.6], te: [0, 1.93, 6.16], t: 0.06 }, { le: [0, 1.12, 5.98], te: [0, 1.12, 6.24], t: 0.04 }]),
  stab: Object.freeze([{ le: [-0.6, 1.965, 5.3], te: [-0.6, 1.965, 5.64], t: 0.035 }, { le: [0, 1.965, 5.22], te: [0, 1.965, 5.72], t: 0.05 }, { le: [0.6, 1.965, 5.3], te: [0.6, 1.965, 5.64], t: 0.035 }]),
  guard: Object.freeze([[0, 1.14, 6.05], [0, 1.05, 6.25], [0, 1.07, 6.45], [0, 1.2, 6.6]]),
});
// the skids: each tube's side profile (y, z: the curled toe forward), radius; the cross tubes' stations, radius, where they bend down
// (x), their saddles' height; the belly's height at z (the cross tubes run level just under it)
export const SKID = Object.freeze({
  toe: Object.freeze([[0.36, -2.05], [0.27, -2.0], [0.16, -1.92], [0.08, -1.8], [0.045, -1.64], [0.038, -1.4], [0.038, 1.45], [0.05, 1.6], [0.09, 1.7]]),
  r: 0.038, cross: Object.freeze([-0.75, 0.95]), crossR: 0.04, bendX: 0.5, saddleY: 0.07,
  belly: (z) => prof.bot(z) - 0.03,
});
// the lamps (name, centre, radius): the red beacon on the cone's top, the position lights low on the cabin's sides (red port, green
// starboard), the tail light, the nose's twin landing lights
export const LAMPS = Object.freeze([
  ['lamp_beacon', [0, 2.06, 3.6], 0.06], ['lamp_port', [-0.47, 0.66, 0.2], 0.03], ['lamp_starboard', [0.47, 0.66, 0.2], 0.03],
  ['lamp_tail', [0, 1.99, 6.18], 0.025], ['lamp_landing_left', [-0.075, 0.98, -2.41], 0.042], ['lamp_landing_right', [0.075, 0.98, -2.41], 0.042],
]);

// the GLB's triangles as the game's vertices: the bodies by LOD (every part under its root) and the blended run (the glass, then the
// rotors' discs) apart, each LOD's run of vertices in one buffer
export function buildHeliMeshes(glb) {
  const { groups } = readModel(glb, 'helicopter', SLOT);
  const bodies = {}, discs = {};
  for (const lod of ['near', 'mid', 'far']) {
    const src = groups[lod]; if (!src) throw new Error(`helicopter model: no ${lod}`);
    const b = [], d = [];
    for (let i = 0; i < src.length; i += 10) {
      const out = BLENDED.includes(src[i + 6]) ? d : b;
      out.push(src[i], src[i + 1], src[i + 2], src[i + 3], src[i + 4], src[i + 5], src[i + 6]);
    }
    // the glass first, the discs over it (one blended draw, in vertex order)
    const dd = [], dr = [];
    for (let i = 0; i < d.length; i += VF) (d[i + 6] === SLOT.glass ? dd : dr).push(...d.slice(i, i + VF));
    bodies[lod] = b; discs[lod] = dd.concat(dr);
  }
  const parts = [], runs = {}, discRuns = {};
  let at = 0;
  for (const lod of ['near', 'mid', 'far']) { parts.push(bodies[lod]); runs[lod] = { first: at, count: bodies[lod].length / VF }; at += bodies[lod].length / VF; }
  for (const lod of ['near', 'mid', 'far']) { parts.push(discs[lod]); discRuns[lod] = { first: at, count: discs[lod].length / VF }; at += discs[lod].length / VF; }
  const data = new Float32Array(at * VF);
  let o = 0; for (const v of parts) { data.set(v, o); o += v.length; }
  return { data, runs, discRuns, vertices: at, triangles: Object.fromEntries(Object.entries(runs).map(([k, r]) => [k, r.count / 3])) };
}

// the cabin's inside (near): boxes (name, corner, corner), the floor's height, and the two people: their hip (seat) point, lean (m
// forward per m up), clothes and where their hands rest (e: −1 left, 1 right)
export const CABIN = Object.freeze({
  floorY: 0.6,
  boxes: Object.freeze([
    ['floor', [-0.6, 0.56, -1.75], [0.6, 0.6, 1.0]],
    ['seat_front_right_back', [0.08, 0.9, -0.14], [0.56, 1.68, -0.04]], ['seat_front_left_back', [-0.56, 0.9, -0.14], [-0.08, 1.68, -0.04]],
    ['seat_front_right_pan', [0.08, 0.82, -0.62], [0.56, 0.92, -0.12]], ['seat_front_left_pan', [-0.56, 0.82, -0.62], [-0.08, 0.92, -0.12]],
    ['seat_rear_back', [-0.58, 0.95, 0.86], [0.58, 1.62, 0.96]], ['seat_rear_pan', [-0.58, 0.85, 0.42], [0.58, 0.95, 0.86]],
    ['console', [-0.12, 0.6, -1.55], [0.12, 1.02, -1.0]], ['panel', [-0.36, 1.0, -1.62], [0.36, 1.2, -1.42]],
  ]),
  people: Object.freeze([
    Object.freeze({ name: 'pilot', hip: [0.32, 0.92, -0.3], lean: 0.08, cloth: 'shirt', hands: (e, x, y, z) => (e < 0 ? [0.06, 1.0, z - 0.5] : [x + 0.12, y + 0.12, z - 0.42]) }),
    Object.freeze({ name: 'passenger', hip: [-0.32, 0.92, -0.3], lean: 0.1, cloth: 'jacket', hands: (e, x, y, z) => [x + e * 0.1, y + 0.14, z - 0.4] }),
  ]),
});

// the LOD for a distance (m) with a little hysteresis on the way back (prev: the last LOD); lite never takes near
export function lodFor(d, prev = null, { lite = false } = {}) {
  const h = LOD_M.hyst, nearM = prev === 'near' ? LOD_M.near * (1 + h) : LOD_M.near * (1 - h), midM = prev === 'far' ? LOD_M.mid * (1 - h) : LOD_M.mid * (1 + h);
  if (!lite && d < nearM) return 'near';
  return d < midM ? 'mid' : 'far';
}
