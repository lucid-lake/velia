// The craft tables Tessie's Boats guide reads (v2/sim/tessieGuide.js): the sailboats' hours (busyLake.js BUSY.day), the kayakers'
// (KAYAK_LIFE.hours), a runabout's rock (powerTraffic.js POWER.rock), and the timetabled craft's day (v2/sim/lakeLife.js castFacts:
// the cast rows of the lake this page sails). Pure: no DOM, no GPU.
import { BUSY, KAYAK_LIFE } from './busyLake.js';
import { POWER } from './powerTraffic.js';
import { castFacts } from '../sim/lakeLife.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';

export const craftFacts = (waters = CURRENT_WATERS) => Object.freeze({ day: BUSY.day, kayakHours: KAYAK_LIFE.hours, rockDeg: POWER.rock.rockDeg, cast: castFacts(waters) });
