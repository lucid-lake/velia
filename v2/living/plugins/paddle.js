// The paddle-wheeler's row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER).
import { createPaddlePlugin } from '../paddleWheeler.js';
import { trafficOf } from '../../sim/regions.js';
import { paddleRowFor } from '../../sim/paddleWheeler.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';
import { birthIn } from './shared.js';

// the paddle-wheeler (South Lake's birthplace, phase C): a generic 46 m stern-wheeler, one model for every paddle-wheeler on the lake;
// one pipeline and one draw in the boat effects' group, the vessels' wake map (hers or the nearest runabout's; yielding it to the glass
// boat when hers is live), her nav lights. In play she runs her route (the south-lake region's traffic row of kind 'paddle': Ski Run ↔
// off Emerald Bay) on every start, drawn wherever her route lies within the draw distance; a first birth in her region meets her
// within 2 minutes; ?paddle=x,z,heading[,kn] places her straight for review (src/core/features.js paddleWheeler: full on a desktop or
// a tablet at L0-L1; lite, the mid and far LODs only, at L2-L3 and on a phone)
// her row: the start's region's own paddle row when it has one (Zephyr Cove: her home pier there), else the first (South Lake's)
const paddleRow = (c = null) => paddleRowFor(trafficOf(CURRENT_WATERS, 'paddle'), c?.levelKey);
export const PADDLE = {
  id: 'paddle', group: 'boatfx', createAt: 'living', statsAt: 'lake',
  on: (c) => c.boatOn && c.feature('paddleWheeler').tier !== 'off',
  create: (c) => createPaddlePlugin({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, shadow: c.shadow, hdrTarget: c.hdrTarget, msaa: c.P.msaa, depthFormat: c.depthFormat, flags: c.flags, tier: c.feature('paddleWheeler').tier, wake: c.wake, row: paddleRow(c) }),
  at: {
    boat: (p, c) => {
      const { B } = c;
      if (!B) return;
      p.attach({ depthAt: (x, z) => -c.terrain.field.height(x, z), hour: c.clock.hour, seed: c.P.seed, birth: birthIn(c, paddleRow(c)?.region), onBump: (e) => c.beds?.cue('thud', { v: e.speed, mat: 'wood' }) });
      B.sea?.addPost?.((st, dt) => p.post(dt, st));
    },
    'compute.water': (p, c, pass, cc) => { if (c.PG.boatfx) p.runWater(pass, cc); },   // the vessels' map (after the glass boat's)
    // her fireworks cruise (sim/fireworksSite.js PADDLE_CRUISE): on the show's evening she holds off South Lake's barges; a cut of the
    // clock puts her there at once (cheat on where), a live clock steers her there and back
    'fill.boats': (p, c, f) => { p.hold(c.plugins.get('fireworks')?.paddleHold?.(c.clock.hour) ?? null, c.clock.cuts); p.fill(f.eye, f.sun.elevDeg, { heightAt: (x, z) => c.water.heightAt(x, z), race: f.race, wakeBusy: !!c.plugins.get('tour')?.wakeStats?.on, extra: (eye) => c.plugins.get('power')?.wakeEmitters(eye) ?? null }); },
    'night.lights': (p, c, n, out, o) => (o.on && !c.regatta?.on ? n + p.lights(out, n * 8, { sunElevDeg: o.sunElevDeg, heightAt: o.heightAt }) : n),   // her nav lights (0 by day)
    'scene.solid3': (p, c, pass, cc, s) => { if (!s.race && c.PG.boatfx) p.draw(pass, cc); },   // her hull, decks and wheel (opaque, one draw)
  },
  stats: (p) => ({ paddle: p?.stats() ?? null }),
  hook: (p) => ({ paddle: p }),
};
