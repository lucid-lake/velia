// Mooring fields (owner, 2026-11-18: "real sailors see props, signs, infrastructure"): the Boat Camp's
// 22 white balls with a blue band on Emerald Bay's north shore, from one data file (v2/sim/moorings.json). Each ball is a light body on
// its own short rode (v2/sim/channelMarks.js createMarkBodies: it bobs, a bump shoves it and it swings back), drawn on the channel
// buoys' pipeline (render/navAids.js 'mooringBall'), and read by the tackle (src/sim/boat/tackle.js: a free ball near the bow is
// picked up; v2's crew reaches further than v1's boathook, MOOR_V2). Pure: no DOM, no GPU.
//   resolveMoorings(data, { waters }) → [{ id, field, number, x, z, shape: 'mooring', face }]
//   layBalls(campBodies, fleetRows): the world's ball registry; worldHulls({ fleet, anchored }): the hulls round a point
//   MOOR_V2: the tackle's mooring numbers on v2 (pickM, pickMs: the crew's reach and the speed they can pick up at)
//   DOCK_V2: the tackle's dock numbers on v2 (tieM, tieMs: the crew's lines' reach and the speed they can make them fast at)
import { MOORING, DOCK } from '../../src/sim/boat/tackle.js';
import { phaseOf } from './channelMarks.js';
import { createBallRegistry } from './ballRegistry.js';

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
// the world's ball registry (v2/sim/ballRegistry.js) as the balls are laid: the Boat Camp's bodies (their live, bobbing selves) and the
// moored fleet's empty balls (v2/sim/mooredFleet.js rows of kind 'ball': the south shore's, Zephyr Cove's and Tahoe City's buoy fields)
//   layBalls(campBodies, fleetRows) → the registry
export function layBalls(campBodies = [], fleetRows = []) {
  const reg = createBallRegistry();
  for (const b of campBodies) reg.add(b);
  let n = 0;
  for (const r of fleetRows) if (r.kind === 'ball') reg.add({ id: `fleet-${n++}`, x: r.x, z: r.z, fleet: true });
  return reg;
}
// the hulls round a point the crew looks at (v2/sim/seaCrew.js, on a press only): the moored fleet's (fleet: v2/sim/mooredBodies.js, null where
// it is not laid; its empty balls are the ball registry's) and the boats at anchor (anchored(): their rows, each about 5 m round)
//   worldHulls({ fleet, anchored }) → (x, z, r) => [{ x, z, r }]
export function worldHulls({ fleet = null, anchored = () => [] } = {}) {
  const pool = [];
  return (x, z, r) => {
    const out = [];
    if (fleet) for (const e of fleet.near(x, z, r, pool)) if (e.kind !== 'ball') out.push({ x: e.x, z: e.z, r: e.r });
    for (const a of anchored()) if (a.at && Math.hypot(a.at[0] - x, a.at[1] - z) < r) out.push({ x: a.at[0], z: a.at[1], r: 5 });
    return out;
  };
}
