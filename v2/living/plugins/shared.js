// What several rows of the living lake's plug-in list share: a first birth in a region, the moored fleet the traffic keeps clear of.

// a first birth in the region: where the player starts (the paddle-wheeler's and the runabouts' first pass)
export const birthIn = (c, region) => (c.sailBirth && c.birthRow?.region === region ? { x: c.startPose.x, z: c.startPose.z, headingDeg: c.startPose.headingDeg ?? 0, look: c.birthRow.look ?? null } : null);

// the moored fleet's hulls near the eye (v2/sim/mooredBodies.js near): the traffic keeps clear of them as of a boat at anchor; read
// twice a second (they barely move), the same list for every tick between
export const MOORED_KEEP = Object.freeze({ rangeM: 1500, everyS: 0.5, hullM: 14, ballM: 6 });
export const mooredSeen = (c, side, t) => {
  const MB = c.mooredBodies, eye = c.eye;
  if (!MB || !eye) return side.moored ?? (side.moored = []);
  if (!side.moored || t - (side.mooredT ?? -1e9) > MOORED_KEEP.everyS || t < side.mooredT) { side.mooredT = t; side.moored = MB.near(eye[0], eye[2], MOORED_KEEP.rangeM, []).map((e) => ({ x: e.x, z: e.z, heading: e.heading, m: e.kind === 'ball' ? MOORED_KEEP.ballM : MOORED_KEEP.hullM })); }
  return side.moored;
};
