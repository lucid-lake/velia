// The crew's weight in the boat's roll (owner, 2026-12-01: the crew's weight is real physics). The two people aboard the player's
// sloop (the helmsman and the crew, drawn by render/boat/crew.js) move their mass across the deck; each adds a roll moment
// m · g · x · cos φ (x: their hips' offset from the centreline, m, + starboard; φ the heel), signed as the heel it adds (+ starboard
// down), as B.shove's outside moment is. The crew's place follows the choreography's own rules in a sim-side copy (the sim never reads
// render state; headless and deterministic): she sits on the windward side (the apparent wind's side between 12° and 110°, else away
// from the boom; with the jib furled, under engine, she sits on the engine seat CREW_ENGINE_SEAT (0.3 m off the centreline), as the choreography draws
// her), her hips at hipX outboard, out by hikeX more as the windward
// heel grows (from hikeDeg[0] to [1]) and in by lullX when nearly flat; a change of side moves her across in crossS. The helmsman stands
// at the wheel on the centreline, his hips dropping lowHipM to leeward as she heels. Only the lateral offset counts: the people's
// height (their share of the boat's centre of gravity) and their fore-and-aft place are left out (the sim has no pitch-trim term).
//   const W = createCrewWeight()
//   W.step(dt, state) → the roll moment (N·m) this step; state: the boat's { heel, boomAngle, apparentWind: { angle }, furl }
//   W.state → { side, x: { helm, crew } (m), M (N·m) }      W.reset()
// her seat under engine with the jib furled (HULL frame, m): on the companionway's sill just off the centreline, facing aft; the
// choreography draws her there (render/boat/crew.js 'centre') and the roll counts her weight there: one place for both
export const CREW_ENGINE_SEAT = Object.freeze({ x: 0.3, y: 1.15, z: 1.36, feetDz: 0.44 });   // x: 0.3 m to starboard of the centreline, so she shows beside the helmsman from astern
export const CREW_WEIGHT = Object.freeze({
  g: 9.81,
  helm: Object.freeze({ kg: 80, lowHipM: 0.07, lowDeg: Object.freeze([0, 15]) }),   // a standing adult at the wheel; his hips onto the low foot as the heel grows to 15°
  crew: Object.freeze({ kg: 60, hipX: 1.02, hikeX: 0.12, lullX: 0.1, hikeDeg: Object.freeze([3, 22]), lullDeg: Object.freeze([1, 5]), crossS: 3.3, hikeTau: 0.55, unhikeTau: 1.1, sideDeg: 4 }),
});
const DEG = Math.PI / 180;
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// where the crew's hips sit across the deck at rest on side s (± 1) at heel φ (rad): m from the centreline, signed
export function crewRestX(s, heel, K = CREW_WEIGHT.crew) {
  const up = -s * heel / DEG;
  return s * (K.hipX + K.hikeX * smooth(K.hikeDeg[0], K.hikeDeg[1], up) - K.lullX * (1 - smooth(K.lullDeg[0], K.lullDeg[1], up)));
}
// where the helmsman's hips sit across the deck at heel φ: dropped onto the low (leeward) foot as she heels; the choreography draws
// him there (render/boat/crew.js helm) and the roll counts him there
export const helmHipX = (heel, H = CREW_WEIGHT.helm) => Math.sign(heel) * H.lowHipM * smooth(H.lowDeg[0] * DEG, H.lowDeg[1] * DEG, Math.abs(heel));
// the roll moment of masses at offsets (N·m, + starboard down)
export const crewMoment = (heel, parts, g = CREW_WEIGHT.g) => parts.reduce((a, [kg, x]) => a + kg * g * x * Math.cos(heel), 0);

export function createCrewWeight(W = CREW_WEIGHT) {
  const st = { side: 0, x: { helm: 0, crew: 0 }, M: 0, hike: null, from: 0, u: 1 };
  function windward(s) {
    const aw = s.apparentWind?.angle, boom = s.boomAngle ?? 0;
    if (aw != null && Math.abs(aw) > 12 * DEG && Math.abs(aw) < 110 * DEG) return Math.sign(aw);
    return boom > W.crew.sideDeg * DEG ? -1 : boom < -W.crew.sideDeg * DEG ? 1 : st.side;
  }
  function step(dt, s) {
    const heel = s.heel ?? 0, K = W.crew;
    if (!st.side) { st.side = windward(s) || (heel > 0 ? -1 : 1); st.u = 1; }
    const furled = (s.furl ?? 0) >= 0.5, ww = windward(s);
    if (!furled && ww && ww !== st.side && st.u >= 1) { st.from = st.x.crew; st.side = ww; st.u = 0; }
    const rest = furled ? CREW_ENGINE_SEAT.x : crewRestX(st.side, heel, K);   // (under engine, the jib furled: on her engine seat, as drawn)
    if (st.hike == null) st.hike = rest;
    st.hike += (rest - st.hike) * Math.min(1, dt / (Math.abs(rest) > Math.abs(st.hike) ? K.hikeTau : K.unhikeTau));   // a body moving out or in
    if (st.u < 1) { st.u = Math.min(1, st.u + dt / K.crossS); const e = smooth(0, 1, st.u); st.x.crew = st.from + (st.hike - st.from) * e; }
    else st.x.crew = st.hike;
    st.x.helm = helmHipX(heel, W.helm);
    st.M = crewMoment(heel, [[W.helm.kg, st.x.helm], [K.kg, st.x.crew]], W.g);
    return st.M;
  }
  return { step, get state() { return st; }, reset() { st.side = 0; st.hike = null; st.u = 1; st.M = 0; st.x.helm = 0; st.x.crew = 0; } };
}
