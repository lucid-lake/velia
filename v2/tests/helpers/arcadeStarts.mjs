// The arcade's "never stuck" sweep (v2/tests/glider-arcade.test.mjs runs its sample, sampleStarts, in the fast suite; the whole sweep
// runs in v2/tests/slow/glider-arcade-stuck.slow.mjs): each craft hands off for 3 minutes in calm air with the arcade's lift, from
// each start's launch (findLaunch at noon) and from 25 m over the water there on four headings (0, 90, 180, 270°) at the floor speed.
// flyStart(id, birthId, start) → { tag, touchedAt (s, null if never), minFeetM (least height of the feet over the ground), minAtS }
import { readFileSync } from 'node:fs';
import { arcadeSpeeds, createCraft, stepFrame, ARC } from '../../sim/glider/arcade.js';
import { POLARS } from '../../sim/glider/polars.js';
import { createAir, ARCADE_LIFT } from '../../sim/glider/lift.js';
import { createThermals } from '../../sim/thermals.js';
import { createSun } from '../../sim/sun.js';
import { findLaunch } from '../../sim/glider/launch.js';
import { createCover } from '../../sim/glider/cover.js';
import { gliderSitesOf } from '../../sim/regions.js';
import { heightAt } from '../../../src/sim/terrain.js';

const DT = 1 / 60;
const waters = JSON.parse(readFileSync(new URL('../../../src/waters/tahoe-emerald.json', import.meta.url), 'utf8'));
const cover = createCover(JSON.parse(readFileSync(new URL('../../sim/glider/cover.json', import.meta.url), 'utf8')));
const towns = waters.regions.flatMap((r) => r.names ?? []), sites = gliderSitesOf(waters), sun = createSun();
const g = (x, z) => Math.max(0, heightAt(x, z)), calm = { sample: () => ({ vx: 0, vz: 0, speed: 0 }) };
export const CRAFTS = ['para', 'hang', 'sailplane'], STARTS = ['launch', 0, 1, 2, 3], SECS = 180;
export const BIRTHS = waters.regions.flatMap((r) => r.birthplaces ?? []);

export function flyStart(id, birthId, start, { secs = SECS } = {}) {
  const b = BIRTHS.find((x) => x.id === birthId), thermals = createThermals({ seed: 1, height: heightAt });
  let tR = 0;
  const air = createAir({ windField: calm, height: heightAt, thermals, sun: () => sun.sunAt(12), hour: () => 12, tReal: () => tR, seed: 1, L: ARCADE_LIFT });
  const L = start === 'launch' ? findLaunch({ from: b, hour: 12, height: heightAt, sunAt: (h) => ({ ...sun.sunAt(h) }), cover, towns, sites, thermals, polar: POLARS[id] }) : null;
  const at = L ? L.at : { p: { x: b.x, y: g(b.x, b.z) + 25, z: b.z }, heading: (start * Math.PI) / 2, speedMs: arcadeSpeeds(id).floorMs };
  const c = createCraft(id, { p: at.p, heading: at.heading, speedMs: at.speedMs, w: { x: 0, y: 0, z: 0 } }), rec = {}, hands = { pitch: 0, roll: 0 };
  let minFeetM = Infinity, minAtS = 0, touchedAt = null;
  for (let i = 0; i < secs * 60; i++) {
    const t = i * DT;
    air.frame(c.p, POLARS[id]); air.feel(c.p, c.heading, c.bank, POLARS[id], rec);
    const over = c.p.y - c.polar.footM - g(c.p.x, c.p.z);
    rec.near = over < ARC.flowM ? over : Infinity;
    stepFrame(c, hands, rec, g, DT); tR += DT;
    const h = c.p.y - c.polar.footM - g(c.p.x, c.p.z);
    if (h < minFeetM) { minFeetM = h; minAtS = t; }
    if (c.contact.touched || c.ground) { touchedAt = t; break; }
  }
  return { tag: `${id} from ${birthId} ${start}`, touchedAt, minFeetM, minAtS };
}

// the fast suite's sample of the sweep: the runs nearest each rule's edge. Hands off, the craft is kept up by the guard alone (with the
// floor of lift taken out, all 105 runs still fly the 3 minutes; with the guard's turn taken out too), and every run over the water
// settles at the guard's water line (the feet 10.9 to 13.0 m over the lake, guard.waterM 12 over it), so the plain margin is flat; the
// edge is found by moving each rule's line in and seeing which runs touch first (measured on the whole sweep):
//   water: guard.waterM cut to 1 m touches 41 runs, first hang and para from sand-harbor 3 and narrows 2 and ski-run 0 at 29 to 31 s;
//          cut to -2 m the sailplane's first are sand-harbor 3 and ski-run 0 at 38 s
//   land:  guard.landM cut to 5 m touches 14 runs, first para from narrows 3 (42 s), sailplane from fannette 1 and narrows 3 (47, 51 s),
//          hang from fannette 2 (55 s)
//   path:  the guard's path taken out touches 84 runs, first sailplane from narrows 3 and 0 (12, 15 s), hang from narrows 3 and
//          fannette 3 (18 s), para from harbour 1 (21 s)
//   launch: every launch flies the 3 minutes 284 m or more over the ground; the sample keeps each craft's lowest (fannette's), so
//          findLaunch's pose stays in it
export const SAMPLE = [
  ['hang', 'sand-harbor', 3], ['hang', 'narrows', 2], ['para', 'sand-harbor', 3], ['para', 'ski-run', 0], ['sailplane', 'sand-harbor', 3], ['sailplane', 'ski-run', 0],
  ['para', 'narrows', 3], ['sailplane', 'fannette', 1], ['sailplane', 'narrows', 3], ['hang', 'fannette', 2],
  ['sailplane', 'narrows', 0], ['hang', 'narrows', 3], ['para', 'harbour', 1],
  ['para', 'fannette', 'launch'], ['hang', 'fannette', 'launch'], ['sailplane', 'fannette', 'launch'],
];
// the whole sweep: every craft, every start, its launch and the four headings over the water
export const ALL = CRAFTS.flatMap((id) => BIRTHS.flatMap((b) => STARTS.map((s) => [id, b.id, s])));
// each run flown → the ones that touched the ground, as `<tag>: touched the ground at <t> s`
export const touched = (runs) => runs.map(([id, b, s]) => flyStart(id, b, s)).filter((r) => r.touchedAt != null).map((r) => `${r.tag}: touched the ground at ${r.touchedAt.toFixed(1)} s`);
