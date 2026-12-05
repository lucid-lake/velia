// The boat's moments, shared by the two key displays (v1's key legend, src/ui/keyLegend.js, and v2's keys panel, v2/ui/keyHelp.js): the
// facts the keys depend on (wind builds, running, near the shore or a harbour, a landmark ahead), their thresholds with hysteresis and
// a minimum on-time, and the reader of those facts from the live boat and the lake. One flag set: reef, shake, wing, shore, bino.
//   momentFlags(facts, was)           // pure: which moments are on, with hysteresis from the moments on a moment ago
//   stepMoments(state, facts, now)    // pure: the moments with hysteresis and the minimum on-time
//   landmarkSignal(boat, places, was, los)   // pure: is a named landmark ahead at a useful distance
//   shoreDistance(heightAt, x, z)     // pure: the nearest land on rings round the boat (m), Infinity when none
//   readMoments(services)             // () => the boat's moment facts now (or null), read from the live boat and the lake
import { placesFrom, terrainLos } from '../sail/discoveries.js';

const KN = 0.514444;              // m/s per knot

// ---- the moments (ruling 2026-11-07) ----
// Thresholds, each from the code it follows. Wind: the crew reefs on its own from the heel and a boat that starts in 20 kn starts
// reefed (src/boat.js reefTarget, halcyon.json reefStartKt [20, 26]); the legend asks from 17 kn, so the key is known before the
// crew needs it, and lets go below 14. Wing on wing: the boat's own auto rule engages past 160 deg off the true wind and releases
// under 150 deg (src/boat.js, auto wing-on-wing); the legend shows from 150 and lets go under 140. Shore: the anchor drops in
// 3 to 20 m of water (src/boat/tackle.js dropDepth); the legend shows within 150 m of the shore, in under 10 m of water or
// within 150 m of a mooring ball or a pier, and lets go past 220 m and over 14 m. Binoculars: a named landmark (waterfall,
// house, ruin) 400 to 3000 m away, within 30 deg of the bow, with clear sight over the terrain (discoveries.js SIGHT).
export const MOMENT = {
  reefOnKn: 17, reefOffKn: 14, shakeKn: 12, wingOnDeg: 150, wingOffDeg: 140,
  shoreOnM: 150, shoreOffM: 220, depthOnM: 10, depthOffM: 14, harbourM: 150,
  binoMinM: 400, binoMaxM: 3000, binoOffMinM: 300, binoOffMaxM: 3500, binoOnDeg: 30, binoOffDeg: 40,
  minOnS: 10, maxContext: 2,
};
// the moments on now (facts: windKn, reefed, twaDeg, shoreM, depthM, harbour, landmarkInView); was: the moments on a moment ago (hysteresis)
export function momentFlags(f, was = {}) {
  const M = MOMENT, kn = f.windKn ?? 0, twa = Math.abs(f.twaDeg ?? 0), reefed = !!f.reefed;
  const reef = !reefed && kn >= (was.reef ? M.reefOffKn : M.reefOnKn);
  const shake = reefed && kn < (was.shake ? M.reefOffKn : M.shakeKn);
  const wing = twa >= (was.wing ? M.wingOffDeg : M.wingOnDeg);
  const shoreM = f.shoreM ?? Infinity, depthM = f.depthM ?? Infinity, harbour = !!f.harbour;
  const shore = was.shore ? (shoreM <= M.shoreOffM || depthM <= M.depthOffM || harbour) : (shoreM < M.shoreOnM || depthM < M.depthOnM || harbour);
  return { reef, shake, wing, shore, bino: !!f.landmarkInView };
}
// one step: the flags with the minimum on-time. state: { on, since } (since: the time each moment came on)
export function stepMoments(state, f, now) {
  const raw = momentFlags(f, state?.on), on = {}, since = { ...(state?.since ?? {}) };
  for (const k of Object.keys(raw)) {
    const held = state?.on?.[k] && now - (since[k] ?? now) < MOMENT.minOnS;
    on[k] = raw[k] || !!held;
    if (on[k] && !state?.on?.[k]) since[k] = now;
    if (!on[k]) delete since[k];
  }
  return { on, since };
}
// The bino signal: a named landmark ahead. boat: { x, z, heading }; places: { id: { x, z, y } } (discoveries.js placesFrom);
// was: the signal a moment ago; los(eye, place): clear sight.
export function landmarkSignal(boat, places, was = false, los = () => true) {
  const M = MOMENT, fx = Math.sin(boat.heading), fz = -Math.cos(boat.heading);
  for (const id of ['waterfall', 'house', 'ruin']) {
    const p = places?.[id]; if (!p) continue;
    const dx = p.x - boat.x, dz = p.z - boat.z, d = Math.hypot(dx, dz);
    if (d < (was ? M.binoOffMinM : M.binoMinM) || d > (was ? M.binoOffMaxM : M.binoMaxM)) continue;
    const off = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / d))) * 180 / Math.PI;
    if (off > (was ? M.binoOffDeg : M.binoOnDeg)) continue;
    if (los({ x: boat.x, y: 3, z: boat.z }, p)) return true;
  }
  return false;
}
// the distance to the shore (m): the nearest land on rings round the boat; Infinity when none within the last ring
export function shoreDistance(heightAt, x, z, rings = [40, 80, 120, 160, 220, 300], dirs = 16) {
  for (const r of rings) for (let i = 0; i < dirs; i++) { const a = (i / dirs) * 2 * Math.PI; if (heightAt(x + Math.sin(a) * r, z - Math.cos(a) * r) > 0) return r; }
  return Infinity;
}

// the boat's moment facts (momentFlags' input), read from the live boat and the lake; null while either is missing
export function readMoments(services) {
  let places, los, bino = false;
  return () => {
    const s = services.get('player')?.phys?.state, terrain = services.get('terrain');
    if (!s || !terrain?.heightAt) return null;
    if (places === undefined) { try { places = placesFrom({ terrain, shoreline: null, harbour: null }); los = terrainLos(terrain.heightAt); } catch { places = null; } }
    const tk = services.get('seamanship')?.tackle;
    const ball = tk?.nearestBall?.(s)?.d ?? 1e9, pier = tk?.state?.pierGap ?? 1e9;
    bino = places ? landmarkSignal(s, places, bino, los) : false;
    return { windKn: (s.trueWind?.speed ?? 0) / KN, reefed: (s.reef ?? 0) > 0, twaDeg: (s.trueWind?.angle ?? 0) * 180 / Math.PI,
      shoreM: shoreDistance(terrain.heightAt, s.x, s.z), depthM: -terrain.heightAt(s.x, s.z), harbour: Math.min(ball, pier) < MOMENT.harbourM, landmarkInView: bino };
  };
}
