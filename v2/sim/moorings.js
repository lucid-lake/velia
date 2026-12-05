// Mooring fields (owner, 2026-11-18: "real sailors see props, signs, infrastructure"): the Boat Camp's
// 22 white balls with a blue band on Emerald Bay's north shore, from one data file (v2/sim/moorings.json). Each ball is a light body on
// its own short rode (v2/sim/channelMarks.js createMarkBodies: it bobs, a bump shoves it and it swings back), drawn on the channel
// buoys' pipeline (render/navAids.js 'mooringBall'), and read by the tackle (src/sim/boat/tackle.js: a free ball near the bow is
// picked up; v2's crew reaches further than v1's boathook, MOOR_V2). Pure: no DOM, no GPU.
//   resolveMoorings(data, { waters }) → [{ id, field, number, x, z, shape: 'mooring', face }]
//   worldHulls(...sources): the hulls round a point, read live from the bodies that lay them (no row table)
//   alongside(tackle): she lies by a pier (the tackle's pierGap under ALONGSIDE_M): the show's "docking", the hints' "MOOR is the thing"
//   MOOR_V2: the tackle's mooring numbers on v2 (pickM, pickMs: the crew's reach and the speed they can pick up at)
//   DOCK_V2: the tackle's dock numbers on v2 (tieM, tieMs: the crew's lines' reach and the speed they can make them fast at)
import { MOORING, DOCK } from '../../src/sim/boat/tackle.js';
import { phaseOf } from './channelMarks.js';

// v1's boathook takes the ball within 3 m of the bow under 0.6 m/s. On v2 the bow is 8 m ahead of the eye and below the cockpit's
// coaming: the crew lean out with a long hook and a pennant, so the ball counts within 6 m of the bow under 0.8 m/s (1.6 kn); the
// pennant is then shortened to its 4 m (the tackle's own ease). Cheat on where, not on motion: she still has to come up slowly.
export const MOOR_V2 = Object.freeze({ ...MOORING, pickM: 6, pickMs: 0.8 });
// v1 ties up within 1 m of a pier under 0.3 m/s. On v2 the crew step off with the lines or throw them: within 3 m of the face, under
// 0.5 m/s, the lines go on and the tackle's own take-in brings her alongside (cheat on where, not on motion)
export const DOCK_V2 = Object.freeze({ ...DOCK, tieM: 3, tieMs: 0.5 });

export function resolveMoorings(data, { waters = 'tahoe-emerald' } = {}) {
  const W = data?.waters?.[waters], out = [];
  for (const f of W?.fields ?? []) {
    (f.balls ?? []).forEach(([x, z], i) => {
      const id = `${f.id}-${i + 1}`;
      out.push({ id, field: f.id, number: i + 1, name: `${f.name} ${i + 1}`, x, z, shape: 'mooring', face: phaseOf(id) * 2 * Math.PI, phase: phaseOf(id) });
    });
  }
  return out;
}
// the hulls round a point the crew looks at (v2/sim/seaCrew.js, on a press only), from the bodies that lay them as they lie now: each
// source() answers the body set or null (not laid, not made yet, off), and a body set answers near(x, z, r, out) with its hulls (the
// moored fleet's, v2/sim/mooredBodies.js; the boats at anchor, on a ball and in a slip, v2/sim/anchoredBoats.js). Balls are not hulls:
// the crew reads them from the ball registry (v2/sim/ballRegistry.js)
//   worldHulls(...sources) → (x, z, r) => [{ x, z, r }]
export function worldHulls(...sources) {
  const pool = [];
  return (x, z, r) => {
    const out = [];
    for (const src of sources) { const set = src(); if (set) for (const e of set.near(x, z, r, pool)) out.push({ x: e.x, z: e.z, r: e.r }); }
    return out;
  };
}
// alongside a pier: her hull this near one (m, the tackle's pierGap: its smallest gap to any pier); the one rule for "by a pier" (the
// crew's own reach to a pier it can bring her alongside is theirs: v2/sim/moorAssist.js MOOR_ASSIST.pierM)
export const ALONGSIDE_M = 15;
export const alongside = (tackle) => (tackle?.state?.pierGap ?? Infinity) < ALONGSIDE_M;
