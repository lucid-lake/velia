// Play as Tessie, the Sonar, the "super radar" (the Tessie RPG, phase 3; behind ?tessierpg=1). Pure: no DOM, no clock, no Math.random.
// One ping (skills v2, made obvious): one bright cyan ring sweeps out over the water from her to the rank's range in SONAR.pulseS
// (r ∝ t^SONAR.pulseK); each boat it reaches is found for the rank's mark time: cyan corner brackets round it, a cyan glow at its
// waterline and a pin with its type glyph and range ("70 m"); a boat off screen an arrow at the screen's edge with its glyph and range
// (living/tessiePlayer.js draws them; rank 2 adds an eye on a boat that has seen her, rank 3 heading dots; they fade over their last
// SONAR.fadeS). Her SONAR dial rescales to the ping's range: a cyan glyph per found boat, each lit as the dial's ring passes, "N FOUND"
// in its middle (v2/ui/tessieHud.js pingBlips). One deep ping, then a soft tick as the ring reaches each boat (at most SONAR.ticks, by
// distance; higher for a small boat). Cyan is Sonar's alone. The boats within SONAR.hearM hear it (the seen tick) unless she pings
// from HIDDEN.
//   sonarPing(her { x, z }, list [{ id, kind, x, z }], { rangeM, max }) → [{ id, kind, d }] nearest first, at most max
//   rimMarks(her { x, z, psi }, list, has(id) → bool, out) → out: [{ id, a }] (a: rad clockwise from her heading, up = ahead)
//   markRing(L) → the ring's radius under a hull of length L (m)
export const SONAR = Object.freeze({
  max: 16,            // marks at once (the world's ring pool)
  hearM: 60,          // m: the boats this near hear the ping (they have seen her) unless she is HIDDEN
  ringK: 0.75,        // the ring's radius as a share of the hull's length
  ringMinM: 2.5,      // m: the smallest ring (a kayak's)
  tailK: 1.6,         // rank 3+: the heading dots' run as a share of the hull's length
  pulseK: 1.4,        // the ring's ease (its radius ∝ u^pulseK)
  pulseS: 1.6,        // s: the ring sweeps out to the range (one bright cyan ring over the water, a soft band behind it)
  flashS: 0.4,        // s: a boat's brackets close in as the ring reaches it
  fadeS: 2,           // s: the markers fade over the marks' last 2 s
  ticks: 8,           // the soft ticks at most (the nearest boats)
  edgeMax: 6,         // the arrows at the screen's edge at most (the nearest boats off screen)
  smallM: 5,          // m: a hull shorter than this ticks higher (a kayak, a jet ski)
});
// the boats' heights for their brackets (m over the water: the mast's top, a cabin's), by kind
export const MARK_H = Object.freeze({ sail: 11.5, halcyon: 12.5, rival: 11.5, anchored: 11.5, glass: 3.6, paddle: 9, power: 2.2, jetski: 1.4, kayak: 1.1, sup: 1.9 });
// the ping's line on the skipper's line: "Sonar: 6 boats found for 8 s." (its kind 'tessie.sonar': the answer to the player's own key)
export const sonarLine = (n, markS) => (n ? `Sonar: ${n} boat${n === 1 ? '' : 's'} found for ${Math.round(markS)} s.` : 'Sonar: no boats in range.');
// the soft ticks (pure): the found boats [{ d, L }] → [{ at (s after the ping), small }] for the nearest SONAR.ticks, as the ring reaches each
export const sonarTicks = (found = [], rangeM = 300) => found.slice(0, SONAR.ticks).map((m) => ({ at: +(SONAR.pulseS * pulseU(rangeM, m.d)).toFixed(3), small: (m.L ?? 8.5) < SONAR.smallM }));

export function sonarPing(her, list = [], { rangeM = 300, max = SONAR.max } = {}) {
  if (!her) return [];
  const out = [];
  for (const b of list) {
    if (b.kind === 'sup') continue;
    const d = Math.hypot(b.x - her.x, b.z - her.z);
    if (d <= rangeM) out.push({ id: b.id, kind: b.kind, d, L: b.L ?? 8.5 });
  }
  out.sort((a, b) => a.d - b.d);
  if (out.length > max) out.length = max;
  return out;
}

export function rimMarks(her, list = [], has = () => false, out = []) {
  out.length = 0;
  if (!her) return out;
  const c = Math.cos(her.psi), s = Math.sin(her.psi);
  for (const b of list) {
    if (!has(b.id)) continue;
    const dx = b.x - her.x, dz = b.z - her.z, ahead = dx * s - dz * c, right = dx * c + dz * s;
    out.push({ id: b.id, a: Math.atan2(right, ahead) });
  }
  return out;
}

// the ping's pulse: its radius u (0 … 1) of the way through SONAR.pulseS (slow round her, then racing out: the ring is seen leaving
// her before it nears the horizon), and the share of pulseS at which it reaches d m
export const pulseR = (rangeM, u) => rangeM * Math.pow(Math.max(0, Math.min(1, u)), SONAR.pulseK);
export const pulseU = (rangeM, d) => Math.pow(Math.max(0, Math.min(1, d / rangeM)), 1 / SONAR.pulseK);
export const markRing = (L = 8.5) => Math.max(SONAR.ringMinM, SONAR.ringK * (L || 8.5));
