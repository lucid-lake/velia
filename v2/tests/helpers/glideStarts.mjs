// The hands-off sweep (v2/tests/glider-play.test.mjs runs its sample, SAMPLE, in the fast suite; the whole sweep runs in
// v2/tests/slow/glider-handsoff.slow.mjs): each craft hands off in calm air (sim/glider/glide.js in sim/glider/lift.js LIFT, noon),
// from each start's launch (findLaunch at noon) and from 25 m over the water there on four headings (0, 90, 180, 270°) at its trim
// speed, until it is down or 4 minutes have flown. Hands off the ground guard levels and flares the wing, so every run that comes down
// on the ground or the water does so softly.
// flyStart(id, birthId, start) → { tag, touchedAt (s, null if never), vDown (m/s at the touch), groundMs (m/s over the ground) }
import { readFileSync } from 'node:fs';
import { createCraft, stepFrame, trimMs } from '../../sim/glider/glide.js';
import { POLARS } from '../../sim/glider/polars.js';
import { createAir, LIFT } from '../../sim/glider/lift.js';
import { createThermals } from '../../sim/thermals.js';
import { createSun } from '../../sim/sun.js';
import { findLaunch } from '../../sim/glider/launch.js';
import { createCover } from '../../sim/glider/cover.js';
import { gliderSitesOf } from '../../sim/regions.js';
import { LANDING } from '../../sim/glider/landing.js';
import { heightAt } from '../../../src/sim/terrain.js';

const DT = 1 / 60;
const waters = JSON.parse(readFileSync(new URL('../../../src/waters/tahoe-emerald.json', import.meta.url), 'utf8'));
const cover = createCover(JSON.parse(readFileSync(new URL('../../sim/glider/cover.json', import.meta.url), 'utf8')));
const towns = waters.regions.flatMap((r) => r.names ?? []), sites = gliderSitesOf(waters), sun = createSun();
const g = (x, z) => Math.max(0, heightAt(x, z)), calm = { sample: () => ({ vx: 0, vz: 0, speed: 0 }) };
export const CRAFTS = ['para', 'hang', 'sailplane'], STARTS = ['launch', 0, 1, 2, 3], SECS = 240;
export const BIRTHS = waters.regions.flatMap((r) => r.birthplaces ?? []);

export function flyStart(id, birthId, start, { secs = SECS } = {}) {
  const b = BIRTHS.find((x) => x.id === birthId), thermals = createThermals({ seed: 1, height: heightAt });
  let tR = 0;
  const air = createAir({ windField: calm, height: heightAt, thermals, sun: () => sun.sunAt(12), hour: () => 12, tReal: () => tR, seed: 1, L: LIFT });
  const L = start === 'launch' ? findLaunch({ from: b, hour: 12, height: heightAt, sunAt: (h) => ({ ...sun.sunAt(h) }), cover, towns, sites, thermals, polar: POLARS[id] }) : null;
  const y = L ? L.at.p.y : g(b.x, b.z) + 25 + POLARS[id].footM;
  const at = L ? L.at : { p: { x: b.x, y, z: b.z }, heading: (start * Math.PI) / 2 };
  const c = createCraft(id, { p: at.p, heading: at.heading, speedMs: trimMs(id, at.p.y), w: { x: 0, y: 0, z: 0 } }), rec = {}, hands = { pitch: 0, roll: 0, brake: 0 };
  for (let i = 0; i < secs * 60; i++) {
    air.frame(c.p, POLARS[id]); air.feel(c.p, c.heading, c.bank, POLARS[id], rec);
    stepFrame(c, hands, rec, g, DT); tR += DT;
    if (c.contact.touched || c.ground) return { tag: `${id} from ${birthId} ${start}`, touchedAt: i * DT, vDown: c.contact.hit, groundMs: c.contact.groundSpeed };
  }
  return { tag: `${id} from ${birthId} ${start}`, touchedAt: null, vDown: 0, groundMs: 0 };
}

// the fast suite's sample: each craft over the water from two starts and its lowest launch (fannette's), and over the steepest shore
export const SAMPLE = [
  ['hang', 'sand-harbor', 3], ['para', 'ski-run', 0], ['sailplane', 'narrows', 3], ['hang', 'fannette', 2], ['para', 'harbour', 1],
  ['para', 'fannette', 'launch'], ['hang', 'fannette', 'launch'], ['sailplane', 'fannette', 'launch'],
];
// the whole sweep: every craft, every start, its launch and the four headings over the water
export const ALL = CRAFTS.flatMap((id) => BIRTHS.flatMap((b) => STARTS.map((s) => [id, b.id, s])));
// each run flown → the ones that came down harder than a clean landing, as `<tag>: <v> m/s down at <t> s`
export const hard = (runs) => runs.map(([id, b, s]) => flyStart(id, b, s)).filter((r) => r.touchedAt != null && r.vDown > LANDING.clean.down)
  .map((r) => `${r.tag}: ${r.vDown.toFixed(2)} m/s down at ${r.touchedAt.toFixed(1)} s`);
