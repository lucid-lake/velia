// Play as Tessie, Pounce (skills v2, slot 5: a passive, behind ?tessierpg=1). Pure: no DOM, no clock, no Math.random.
// Her attack fires itself; the player chooses it by how they swim. The rule the player learns: the mouth bites, the Dash leaps, the
// tail slaps. Space (or a tap) still bites, and Pounce never takes a boat in front of her mouth.
//   the leap   when the Dash runs (or ended under POUNCE.afterDashS ago), a boat (not a kayak) lies within ±POUNCE.coneDeg of her heading,
//              POUNCE.leapMinM to the rank's leap reach from her nose to its hull, she closes on it at POUNCE.closeV or more, her nose is
//              no deeper than POUNCE.noseMaxM over water of POUNCE.waterMinM or more: she leaps from where she is (the Breach's arc,
//              sim/tessiePlay.js leap(), and its landing: sim/tessieBreach.js breachLanding, breachBeside). Inside the rank's landing
//              window a knockdown; within BREACH.besideM a 35° heel wave; rank 4: that wave knocks a boat already heeled past 12°
//   the slap   when a hull lies within the rank's slap reach of her back half (her middle to her tail's tip), beside or behind her,
//              her nose no deeper than POUNCE.slapNoseM, and the boat is not inside the bite's ±POUNCE.biteConeDeg, POUNCE.biteM cone: her
//              tail lifts POUNCE.liftS, then the Tail Surge's swell runs out to the rank's ring (sim/tessieSurge.js surgeResolve: the
//              knock rule kept, the kayaks within 20 m splashed)
//   fair       one Pounce, then its cooldown; never on a kayak, a boat in its 45 s grace (grace(id)), or in a race (the caller's)
//   pounceLeap(her { x, z, psi, speed }, list, row, { dashing, sinceDash, nose, water, grace }) → { b, d, closeV } | null
//   pounceSlap(back [[x, z] … her back half], list, row, { nose, her { x, z, psi }, grace }) → { b, d } | null
//   leapLined(her, list, row, { nose, water, grace }) → the boat a Dash now would leap at (the aim's cue: the corners amber, a small arc)
import { HITS, hullDist } from './tessieHits.js';

const DEG = Math.PI / 180;
export const POUNCE = Object.freeze({
  afterDashS: 0.5,      // s: the leap still fires this long after the Dash ends
  leapMinM: 10,         // m from her nose to the hull: nearer, the bite's (never the leap's)
  coneDeg: 20,          // ° either side of her heading
  closeV: 8,            // m/s: she closes on it at least this fast
  noseMaxM: 10,         // m: no leap from deeper
  waterMinM: 6,         // m of water under her
  slapNoseM: 3,         // m: no slap from deeper
  biteConeDeg: 35, biteM: 6,   // the bite's cone: a boat there is the mouth's, never Pounce's
  liftS: 0.6,           // s: her tail lifts before the slap (the Tail Surge's wind-up was 1.2 s)
  activeS: 2.0,         // s: the slot's ring amber as it fires (then the cooling wipe)
  kinds: Object.freeze(['sail', 'halcyon', 'glass', 'power', 'pontoon', 'jetski', 'paddle', 'anchored', 'rival']),   // never a kayak or a board
});
// her ranks: leap reach 18/22/26/30 m, landing window 3/4/5/6 m, slap reach 8/10/12/14 m (the slap's knock radius too), heel
// 35/38/41/45°, the slap's swell 40/48/56/64 m, cooldown 20/17/14/12 s; rank 3+ the landing spooks the kayaks within 30 m; rank 4 the
// leap's beside-wave knocks a boat already heeled past 12°
const pounceRank = (leapM, windowM, slapM, heelDeg, ringM, everyS, spookM, besideKnock) =>
  Object.freeze({ leapM, windowM, slapM, knockM: slapM, heelDeg, ringM, everyS, spookM, besideKnock, activeS: POUNCE.activeS, cooldownS: everyS - POUNCE.activeS });
export const POUNCE_RANKS = Object.freeze([null,
  pounceRank(18, 3, 8, 35, 40, 20, HITS.spookM, false), pounceRank(22, 4, 10, 38, 48, 17, HITS.spookM, false),
  pounceRank(26, 5, 12, 41, 56, 14, 30, false), pounceRank(30, 6, 14, 45, 64, 12, 30, true)]);

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const bearing = (from, b) => Math.atan2(b.x - from.x, -(b.z - from.z));

// the boat a leap would take now (ignoring the Dash and the closing speed): the aim's cue reads it too
function leapPick(her, list, row, { nose = 0, water = Infinity, grace = null } = {}, K = POUNCE) {
  if (!her || !row || !(nose <= K.noseMaxM) || !(water >= K.waterMinM)) return null;
  let best = null;
  for (const b of list) {
    if (!K.kinds.includes(b.kind) || grace?.(b.id)) continue;
    const d = hullDist(her.x, her.z, b);
    if (!(d >= K.leapMinM && d <= row.leapM)) continue;
    if (Math.abs(wrap(bearing(her, b) - her.psi)) > K.coneDeg * DEG) continue;
    if (!best || d < best.d) best = { b, d };
  }
  return best;
}

export function pounceLeap(her, list = [], row, { dashing = false, sinceDash = Infinity, nose = 0, water = Infinity, grace = null } = {}, K = POUNCE) {
  if (!dashing && !(sinceDash < K.afterDashS)) return null;
  const p = leapPick(her, list, row, { nose, water, grace }, K); if (!p) return null;
  // her closing speed: her velocity less the boat's, along the line from her to it
  const a = bearing(her, p.b), ux = Math.sin(a), uz = -Math.cos(a), v = her.speed ?? 0, u = p.b.u ?? 0, h = p.b.heading ?? 0;
  const closeV = (Math.sin(her.psi) * v - Math.sin(h) * u) * ux + (-Math.cos(her.psi) * v + Math.cos(h) * u) * uz;
  return closeV >= K.closeV ? { ...p, closeV } : null;
}

export const leapLined = (her, list, row, o = {}, K = POUNCE) => leapPick(her, list, row, o, K);

export function pounceSlap(back = [], list = [], row, { nose = 0, her = null, grace = null } = {}, K = POUNCE) {
  if (!row || !back.length || !(nose <= K.slapNoseM)) return null;
  let best = null;
  for (const b of list) {
    if (!K.kinds.includes(b.kind) || grace?.(b.id)) continue;
    if (her && hullDist(her.x, her.z, b) <= K.biteM && Math.abs(wrap(bearing(her, b) - her.psi)) <= K.biteConeDeg * DEG) continue;   // the mouth's
    let d = Infinity; for (const p of back) d = Math.min(d, hullDist(p[0], p[1], b));
    if (d <= row.slapM && (!best || d < best.d)) best = { b, d };
  }
  return best;
}
