// The craft tables Tessie's Boats guide reads from living/, as main.js passes them (createM4's `craft`).
import { BUSY, KAYAK_LIFE } from '../../living/busyLake.js';
import { POWER } from '../../living/powerTraffic.js';
export const CRAFT = Object.freeze({ day: BUSY.day, kayakHours: KAYAK_LIFE.hours, rockDeg: POWER.rock.rockDeg });
