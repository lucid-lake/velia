// The glider's hill launch: the marina of the hang glider and the paraglider (the region rows' hills, regions.js gliderSitesOf). A hill
// has a ramp for each of its winds (Emerald Bay's: the north wall's for the afternoon's up-bay breeze from the south-south-west, the
// south wall's for the morning's down-bay drift from the north-north-east), each a timber deck down its slope with a windsock beside it (a
// shore flag's cloth, flown from the local wind: render/landmarks.js) and a small car park on the road above (tools/launchSite.mjs
// bakes them into the landmarks; the forest keeps the ramp's slot clear: towns/clearings.js). You arrive standing at the top of the ramp the wind blows up, the wing ready; you run its deck (held W, or
// a finger's or a stick's push), about three seconds, and the ground falls away under you at its lip. Pure: no DOM, no clock.
//   hillNear(hills, x, z, maxM) → the nearest hill with a ramp within maxM of (x, z), or null
//   rampFor(hill, wind) → the ramp the wind blows up (its facing nearest the wind's own direction: you run into it); wind { vx, vz } the
//     air's travel (m/s); a calm (under HILL.calmMs) takes the first
//   runAt(ramp, t, height, out) → out { x, y, z, heading, speed, k }: the pilot on the deck t s into the run (k: the run's share, 0..1);
//     the run accelerates evenly over HILL.runS to its lip; y the deck's top under the feet
//   releaseOf(ramp, height) → { feet: { x, y, z }, heading }: the pilot's feet at the lip, HILL.liftM over the deck: flying
//   clearingOf(ramp) → { a: [x, z], b: [x, z], r }: the slot the forest keeps clear, from the road through the ramp and aheadM down its line
// The deck: rampM long, falling deckDeg from its top (on the ground) along the ramp's facing; the slope under it falls faster, so its
// lip stands over the ground.
// backM: the ground kept clear behind the deck's top (nothing built there: the run's camera stands in it, living/gliderPlayer.js RUN_CAM)
export const HILL = Object.freeze({ runS: 3, rampM: 10, deckDeg: 12, liftM: 0.6, calmMs: 1, clearR: 60, aheadM: 90, backM: 14 });
const DEG = Math.PI / 180;
const fwd = (deg) => [Math.sin(deg * DEG), -Math.cos(deg * DEG)];

export function hillNear(hills, x, z, maxM) {
  let best = null, bd = maxM;
  for (const h of hills ?? []) for (const r of h.ramps ?? []) { const d = Math.hypot(r.at[0] - x, r.at[1] - z); if (d <= bd) { bd = d; best = h; } }
  return best;
}
export function rampFor(hill, wind) {
  const sp = Math.hypot(wind?.vx ?? 0, wind?.vz ?? 0);
  if (!(sp >= HILL.calmMs)) return hill.ramps[0];
  const into = Math.atan2(-wind.vx, wind.vz);   // the heading into the wind (where it comes from; heading 0 north, z south)
  let best = hill.ramps[0], bc = -Infinity;
  for (const r of hill.ramps) { const c = Math.cos(r.facingDeg * DEG - into); if (c > bc) { bc = c; best = r; } }
  return best;
}
const deckY = (ramp, height, s) => Math.max(0, height(ramp.at[0], ramp.at[1])) - s * Math.tan(HILL.deckDeg * DEG);
export function runAt(ramp, t, height, out = {}) {
  const k = Math.min(1, Math.max(0, t / HILL.runS)), s = HILL.rampM * k * k, [fx, fz] = fwd(ramp.facingDeg);
  out.x = ramp.at[0] + fx * s; out.z = ramp.at[1] + fz * s; out.y = deckY(ramp, height, s);
  out.heading = ramp.facingDeg * DEG; out.speed = (2 * HILL.rampM * k) / HILL.runS; out.k = k;
  return out;
}
export function releaseOf(ramp, height) {
  const [fx, fz] = fwd(ramp.facingDeg);
  return { feet: { x: ramp.at[0] + fx * HILL.rampM, y: deckY(ramp, height, HILL.rampM) + HILL.liftM, z: ramp.at[1] + fz * HILL.rampM }, heading: ramp.facingDeg * DEG };
}
export function clearingOf(ramp) {
  const [fx, fz] = fwd(ramp.facingDeg);
  return { a: [ramp.road[0], ramp.road[1]], b: [ramp.at[0] + fx * (HILL.rampM + HILL.aheadM), ramp.at[1] + fz * (HILL.rampM + HILL.aheadM)], r: HILL.clearR };
}
