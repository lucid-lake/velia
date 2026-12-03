// Play as Tessie, the Lure (skills v2: curiosity, never a pull; behind ?tessierpg=1). Pure: no DOM, no clock, no Math.random.
// Her tail flick leaves a boil of jumping fish LURE.boilM off her side. The rank's nearest boats within its range that have NOT seen
// her each notice it after LURE.noticeS (seeded by their id) and come over by themselves to look: a course that passes the boil at the
// rank's look distance, a slow pass and round again while the look time lasts, then their own course (sim/curious.js lookCourse; the
// busy lake's sailboats never under 1.5 m/s, rank 3+ tack once from upwind; the glass boat slows to 2 kn; rank 4 the Halcyon's skipper
// too). The kayakers within range paddle in to the rank's kayak distance and drift, looking. A boat that saw her within LURE.seenS
// ignores it, and one that sees her while curious forgets it (her threat's evade wins). No line on the screen: a "?" on their blips.
//   lureTargets(her { x, z }, list [{ id, kind, x, z }], { rangeM, seen(id) → bool, halcyon }) → the ids lured, nearest first
//   curiousHeading(s { x, z, heading }, at { x, z }, windFrom, noGoDeg) → the heading toward the point, never inside the no-go cone
//   lureSplashes(x, z, n) → n points (seeded by index: the golden angle) for the small splashes round her, within LURE.splashM
//   lureHops(x, z, n) → n points (the golden angle) for the fish that flick out of the water toward her, LURE.hopM[0]–[1] m out
// Its look (no outward ring): ripples closing in on the boil from LURE.rippleR0 m (the creature map's inward train, sim/tessieWaves.js),
// small fish flicking out of the water there, her tail's flick; then a fish every LURE.boilEveryS while anyone looks (at most LURE.boilS)
import { CURIOUS, curiousHeading } from './curious.js';
export { curiousHeading };
export const LURE = Object.freeze({
  seenS: 45,          // s: a boat that saw her this recently ignores the lure (the RPG's seen window)
  ringM: 30,          // m: the call's reach on her water (the inward ripples start just inside it)
  ringGrowS: 1.5, ringS: 4,   // s: the flick's look lasts ringS (the ripples, the fish)
  ripples: 3, rippleR0: 21, rippleV: 7, rippleEveryS: 0.6,   // the inward trains: how many, from m out, at m/s, s apart
  hops: 10, hopM: Object.freeze([5, 18]),   // the fish flicking toward her over the cast, m out
  splashM: 9,         // m: the small splashes lie within this of her (a school's shimmer)
  splashes: 6,        // the creature-map rings over the cast (LURE_CAST_S)
  boilM: 15,          // m: the boil lies this far off her middle, on the side of the nearest boat it calls (10–20 m from her)
  boilS: 60, boilEveryS: 0.9,   // s: the boil lasts while anyone looks, at most this; a fish jumps there this often
  noticeS: Object.freeze([1.5, 4]),   // s: a boat's crew notices it after this long (seeded by its id)
  ...CURIOUS,         // arriveM, kayakArriveM, slowM, easeDeg, noGoDeg (sim/curious.js)
  kinds: Object.freeze(['sail', 'glass', 'kayak', 'halcyon']),   // what turns (the paddleboards and South Lake's traffic: not yet)
});

export function lureTargets(her, list = [], { rangeM = 120, seen = () => false, halcyon = false } = {}) {
  if (!her) return [];
  const out = [];
  for (const b of list) {
    if (!LURE.kinds.includes(b.kind) || (b.kind === 'halcyon' && !halcyon)) continue;
    const d = Math.hypot(b.x - her.x, b.z - her.z);
    if (!(d <= rangeM) || seen(b.id)) continue;
    out.push({ id: b.id, kind: b.kind, d });
  }
  out.sort((a, b) => a.d - b.d);
  return out;
}


export function lureSplashes(x, z, n = LURE.splashes, out = []) {
  out.length = 0;
  const GA = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < n; i++) { const r = LURE.splashM * Math.sqrt((i + 0.5) / n), a = i * GA; out.push([x + Math.sin(a) * r, z - Math.cos(a) * r]); }
  return out;
}

export function lureHops(x, z, n = LURE.hops, out = []) {
  out.length = 0;
  const GA = Math.PI * (3 - Math.sqrt(5)), [r0, r1] = LURE.hopM;
  for (let i = 0; i < n; i++) { const r = r0 + (r1 - r0) * Math.sqrt((i + 0.5) / n), a = i * GA + 0.7; out.push([x + Math.sin(a) * r, z - Math.cos(a) * r]); }
  return out;
}
