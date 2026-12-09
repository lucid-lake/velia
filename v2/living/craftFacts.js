// The craft tables Tessie's Boats guide reads (v2/sim/tessieGuide.js): the sailboats' hours (busyLake.js BUSY.day), the kayakers'
// (KAYAK_LIFE.hours), a runabout's rock (powerTraffic.js POWER.rock), and the timetabled craft's day (v2/sim/lakeLife.js castFacts:
// the cast rows of the lake this page sails). Pure: no DOM, no GPU.
import { BUSY, KAYAK_LIFE, laneDay } from './busyLake.js';
import { POWER } from './powerTraffic.js';
import { castFacts } from '../sim/lakeLife.js';
import { castOf } from '../sim/regions.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

// the kayakers' hours: their sessions' first departure to their last return (the cast's kayak rows), else the day's
function kayakHours(waters) {
  const lanes = new Map((waters?.regions ?? []).flatMap((r) => (r.kayaks ?? []).map((k) => [k.id, k]))), w = [];
  for (const c of castOf(waters)) if (c.drives === 'kayak' && lanes.has(c.id)) for (const r of laneDay(lanes.get(c.id), c).life.runs) w.push(r.dep, r.end);
  return w.length ? Object.freeze([Math.min(...w), Math.max(...w)]) : KAYAK_LIFE.hours;
}
export const craftFacts = (waters = CURRENT_WATERS) => Object.freeze({ day: BUSY.day, kayakHours: kayakHours(waters), rockDeg: POWER.rock.rockDeg, cast: castFacts(waters) });
