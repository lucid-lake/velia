// What several rows of the living lake's plug-in list share: a first birth in a region, the start's region's centre, the moored fleet
// the traffic keeps clear of.
import { regionsOf } from '../../sim/regions.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';

// the centre of the start's region (its level's key; the bay's level: the first region without a level of its own): where a craft
// that never comes near it is not made (her route out of sight of every start there costs nothing)
export const startCentre = (c) => { const rows = regionsOf(CURRENT_WATERS); return (rows.find((r) => r.id === c?.levelKey) ?? rows.find((r) => !r.level))?.centre ?? null; };

// a first birth: where the player starts (the paddle-wheeler's first-minute pass at any start she comes near); birthIn: only a first
// birth in that region (the runabouts' first pass)
export const firstBirth = (c) => (c.sailBirth ? { x: c.startPose.x, z: c.startPose.z, headingDeg: c.startPose.headingDeg ?? 0, look: c.birthRow?.look ?? null } : null);
export const birthIn = (c, region) => (c.birthRow?.region === region ? firstBirth(c) : null);

// the moored hulls near the eye (v2/sim/mooredBodies.js near) and the balls (the world's ball registry, v2/sim/ballRegistry.js: the
// only index of balls): the traffic keeps clear of them as of a boat at anchor; read twice a second (they barely move), the same list
// for every tick between
export const MOORED_KEEP = Object.freeze({ rangeM: 1500, everyS: 0.5, hullM: 14, ballM: 6 });
export const mooredSeen = (c, side, t) => {
  const MB = c.mooredBodies, eye = c.eye;
  if (!MB || !eye) return side.moored ?? (side.moored = []);
  if (!side.moored || t - (side.mooredT ?? -1e9) > MOORED_KEEP.everyS || t < side.mooredT) {
    side.mooredT = t;
    const out = side.moored = MB.near(eye[0], eye[2], MOORED_KEEP.rangeM, []).map((e) => ({ x: e.x, z: e.z, heading: e.heading, m: MOORED_KEEP.hullM }));
    if (c.worldBalls) for (const b of c.worldBalls.near(eye[0], eye[2], MOORED_KEEP.rangeM, [])) out.push({ x: b.x, z: b.z, heading: 0, m: MOORED_KEEP.ballM });
  }
  return side.moored;
};
