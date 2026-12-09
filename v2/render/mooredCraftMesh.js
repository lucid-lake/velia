// The boats lying in the marinas' slips and on the buoy fields (render/mooredCraft.js draws them; v2/sim/mooredFleet.js places them),
// all by code. The runabouts (bowrider, covered, wake, cruiser) are render/runaboutMesh.js's kits, the sailboat the Catalina 28 and the
// pontoon the tri-toon (render/boatShapes.js), each at four levels (L0 to L3); the mooring balls are built here in two (near and far).
// No names, no lettering: the hull's, the stripe's and the cover's colours are the instance's. Pure: plain arrays, no GPU.
// Frame (every boat's): x starboard, y up from her waterline, z aft (the bow at −z), metres; a runabout is drawn at her kind's own
// length and scaled per instance (the Catalina 28 and the tri-toon at their own). A vertex: position (3), normal (3), the material slot (1).
import { builder, VF } from './tourBoatMesh.js';
import { BOAT_SLOT } from './loft.js';
import { buildRunabout, DIMS as RB_DIMS, RUNABOUT_LOD, lodBand } from './runaboutMesh.js';
import { buildShape, SHAPE_KINDS, C28, TRITOON } from './boatShapes.js';

export { VF };
export const SLOT = BOAT_SLOT;
export const MOORED_KINDS = Object.freeze(['bowrider', 'covered', 'wake', 'pontoon', 'cruiser', 'sloop', 'ball']);
export const RUNABOUT_KINDS = Object.freeze(['bowrider', 'covered', 'wake', 'cruiser']);   // the kinds that are runabout kits
export const LOD_M = 260, LOD_HYST = 0.08;   // m: the ball's near mesh within this; its hysteresis (a share)
// a kind drawn in the four levels: every boat (the runabout kits, the Catalina 28, the tri-toon); the ball in two
export const bandedKind = (kind) => RUNABOUT_KINDS.includes(kind) || kind in SHAPE_KINDS;
// each kind's levels (their run keys' suffixes, nearest first)
export const levelsOf = (kind) => (bandedKind(kind) ? ['L0', 'L1', 'L2', 'L3'] : ['near', 'far']);

// each kind's length (m, the mesh's), its beam, and the band the shader paints (m over the waterline; a runabout's stripe is its own
// slot, the cruiser's band her boot stripe, the Catalina's her boot stripe)
export const DIMS = Object.freeze({
  ...Object.fromEntries(RUNABOUT_KINDS.map((k) => [k, Object.freeze({ L: RB_DIMS[k].L, B: RB_DIMS[k].B, stripe: RB_DIMS[k].band })])),
  pontoon: Object.freeze({ L: TRITOON.L, B: TRITOON.B, stripe: TRITOON.stripe }),
  sloop: Object.freeze({ L: C28.L, B: C28.B, stripe: C28.stripe }),
  ball: Object.freeze({ L: 0.6, B: 0.6, stripe: Object.freeze([0.1, 0.25]) }),
});
// a moored boat's level at d m (its last one for the hysteresis; noL0: a device that never draws L0): a boat's band, the ball near/far
export function levelFor(kind, d, last = null, noL0 = false) {
  if (bandedKind(kind)) return lodBand(d, last, { noL0 });
  return d < LOD_M * (last === 0 ? 1 + LOD_HYST : last == null ? 1 : 1 - LOD_HYST) ? 0 : 1;
}
// the L0 cap: of the boats that want L0 (cands: row indices, d their distances), only the nearest RUNABOUT_LOD.cap0 keep it; the rest
// draw at L1. Sorts cands in place by distance; returns how many keep L0
export function capL0(cands, d) {
  cands.sort((a, b) => d[a] - d[b]);
  return Math.min(cands.length, RUNABOUT_LOD.cap0);
}

// the mooring ball (empty, or ahead of a boat on the buoy fields): a 0.6 m white ball riding a third under, its blue band
function ball(B, near) {
  const r = 0.3, cy = 0.17, seg = near ? 8 : 3;
  for (let i = 0; i < seg; i++) for (let j = 0; j < seg * 2; j++) {
    const P = (a, b) => [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)];
    const a0 = i / seg * Math.PI, a1 = (i + 1) / seg * Math.PI, b0 = j / (seg * 2) * 2 * Math.PI, b1 = (j + 1) / (seg * 2) * 2 * Math.PI;
    const d = [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)], q = d.map((v) => [v[0] * r, cy + v[1] * r, v[2] * r]);
    B.squad(q[0], q[1], q[2], q[3], d[0], d[1], d[2], d[3], SLOT.ball);
  }
}

export function buildMoored(kind, { lod = 'near' } = {}) {
  if (RUNABOUT_KINDS.includes(kind)) return buildRunabout(kind, { lod: +String(lod).slice(1), use: 'moored' });
  if (kind in SHAPE_KINDS) return buildShape(kind, +String(lod).slice(1), { use: 'moored' });
  const B = builder();
  ball(B, lod === 'near');
  return new Float32Array(B.v);
}

export function buildMooredMeshes() {
  const parts = {};
  for (const k of MOORED_KINDS) for (const lod of levelsOf(k)) parts[`${k}-${lod}`] = buildMoored(k, { lod });
  const total = Object.values(parts).reduce((n, a) => n + a.length, 0), data = new Float32Array(total), runs = {};
  let o = 0;
  for (const [k, a] of Object.entries(parts)) { data.set(a, o); runs[k] = { first: o / VF, count: a.length / VF }; o += a.length; }
  return { data, runs };
}

// the lines the moored pipeline reads beyond DIMS: the Catalina's forestay (her furled genoa's strip) and truck, her side deck (her
// well's top), the tri-toon's deck, tubes and fence
export const MOORED_GEOM = Object.freeze({ stay: C28.stay, mastTop: C28.top, sloopWell: C28.sheer, pontoon: Object.freeze({ deckY: TRITOON.deckY, tubeY: TRITOON.tubeY, fenceH: TRITOON.fenceH }) });
