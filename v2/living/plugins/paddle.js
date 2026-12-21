// The paddle-wheeler's row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER).
import { createPaddlePlugin } from '../paddleWheeler.js';
import { trafficOf, castOf } from '../../sim/regions.js';
import { paddleRowFor } from '../../sim/paddleWheeler.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';
import { firstBirth, startCentre } from './shared.js';

// the paddle-wheeler: a generic 46 m stern-wheeler, one model for every paddle-wheeler on the lake; one pipeline (one draw, two while her
// level cross-fades) in the boat effects' group, the vessels' wake map (hers or the nearest runabout's; yielding it to the glass boat when hers is live), her
// nav lights. In play she keeps her cast row's day (v2/sim/lakeLife.js: her home pier, her departures, her laps); a first birth at any
// start she comes near meets her within a minute when her run passes it; ?paddle=x,z,heading[,kn] places her straight for review (src/core/features.js
// paddleWheeler: full on a desktop or a tablet at L0-L1; lite, the mid and far LODs only, at L2-L3 and on a phone)
// her row: the start's region's own paddle row (her home pier there), else the row whose laps come within her draw distance of the
// start's region (Emerald Bay: Zephyr Cove's boat on her bay run), else none (Sand Harbor, Incline: nothing made); Tahoe City: its own
const paddleRow = (c = null) => paddleRowFor(trafficOf(CURRENT_WATERS, 'paddle'), c?.levelKey, startCentre(c));
const castRow = (row) => castOf(CURRENT_WATERS).find((r) => r.id === row?.id) ?? null;
export const PADDLE = {
  id: 'paddle', group: 'boatfx', createAt: 'living', statsAt: 'lake',
  on: (c) => c.boatOn && c.feature('paddleWheeler').tier !== 'off' && (c.flags?.paddle != null || !!paddleRow(c)),
  create: (c) => createPaddlePlugin({ cast: castRow(paddleRow(c)), device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, shadow: c.shadow, hdrTarget: c.hdrTarget, msaa: c.P.msaa, depthFormat: c.depthFormat, flags: c.flags, tier: c.feature('paddleWheeler').tier, wake: c.wake, row: paddleRow(c) }),
  at: {
    boat: (p, c) => {
      const { B } = c;
      if (!B) return;
      p.attach({ depthAt: (x, z) => -c.terrain.field.height(x, z), hour: c.clock.hour, seed: c.P.seed, birth: firstBirth(c), onBump: (e) => c.beds?.cue('thud', { v: e.speed, mat: 'wood' }) });
      B.sea?.addPost?.((st, dt) => p.post(dt, st, c.clock.hourUnwrapped));
    },
    'compute.water': (p, c, pass, cc) => { if (c.PG.boatfx) p.runWater(pass, cc); },   // the vessels' map (after the glass boat's)
    'fill.boats': (p, c, f) => p.fill(f.eye, f.sun.elevDeg, { head: c.plugins.get('tessie')?.sim?.state?.spine, dt: f.dt, heightAt: (x, z) => c.water.heightAt(x, z), race: f.race, wakeBusy: !!c.plugins.get('tour')?.wakeStats?.on, extra: (eye) => c.plugins.get('power')?.wakeEmitters(eye) ?? null }),
    'night.lights': (p, c, n, out, o) => (o.on && !c.regatta?.on ? n + p.lights(out, n * 8, { sunElevDeg: o.sunElevDeg, heightAt: o.heightAt }) : n),   // her nav lights (0 by day)
    'scene.solid3': (p, c, pass, cc, s) => { if (!s.race && c.PG.boatfx) p.draw(pass, cc); },   // her hull, decks and wheel (opaque; one draw, two while her level cross-fades)
    'scene.water': (p, c, pass, cc, s) => { if (!s.race && c.PG.boatfx && c.L.water && !s.uw) p.drawContact(pass, cc); },   // her contact with the surface
  },
  stats: (p) => ({ paddle: p?.stats() ?? null }),
  hook: (p) => ({ paddle: p }),
};
