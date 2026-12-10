// The Tessie RPG's part of Tessie's Deep (phase 6b, ?tessierpg=1): the acts the player's Tessie ranks give the staged Tessie.
// Its own module, loaded with a dynamic import only when the flag is on and the race has her hooked (raceLoop.js fresh), so the
// Regatta's chunk, which a page without Tessie loads, carries none of the RPG's code (v2/tests/regatta-no-rpg.test.mjs walks its static imports).
//   actsOf(ranks) → null | [{ kind: 'dash' } | { kind: 'surge', row, waveS, heel, side } | { kind: 'breach', waveS, heel, side }]
//     (heel(d, row) → the wave's heel at d m, deg; side(b, at) → the side it heels the boat to: v2/sim/tessieSurge.js)
//     skills v2: Pounce rank 1+ gives the slap act (the Tail Surge's wave at Pounce's ring), rank 3+ the breach act
//   actsFrom(storage) → actsOf(the bounty save's ranks), read-only (v2/sim/tessieBounty.js readRanks)
import { SURGE, surgeHeel, awaySide } from '../sim/tessieSurge.js';
import { POUNCE_RANKS } from '../sim/tessiePounce.js';
import { readRanks } from '../sim/tessieBounty.js';
import { DEACT } from './tessieDeep.js';

export function actsOf(ranks) {
  if (!ranks) return null;
  const out = [];
  if ((ranks.dash ?? 0) >= DEACT.dashRank) out.push({ kind: 'dash' });
  const p = Math.min(4, ranks.pounce ?? 0);
  if (p >= 1) out.push({ kind: 'surge', row: POUNCE_RANKS[p], waveS: SURGE.waveS, heel: surgeHeel, side: awaySide });
  if (p >= 3) out.push({ kind: 'breach', waveS: DEACT.waveRiseS, heel: surgeHeel, side: awaySide });
  return out.length ? out : null;
}

export const actsFrom = (storage) => actsOf(readRanks(storage));
