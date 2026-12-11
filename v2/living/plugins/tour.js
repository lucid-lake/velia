// The glass boat's row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER).
import { createTourBoatPlugin } from '../tourBoat.js';
import { castOf } from '../../sim/regions.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';
import { routeLoop, pointAt } from '../../sim/tourBoat.js';
import { startCentre } from './shared.js';

// made only where her tour comes within 6 km of the start's region's centre: Zephyr Cove and the north shore never make her
const TOUR_SEEN_M = 6000;
const tourNear = (c) => { const at = startCentre(c); if (!at) return true; const L = routeLoop(); for (let s = 0; s < L.length; s += 50) { const p = pointAt(L, s); if (Math.hypot(p.x - at[0], p.z - at[1]) <= TOUR_SEEN_M) return true; } return false; };

// the glass boat (owner, 2026-11-18): a tour pontoon and her clear kayaks on a natural schedule through the bay; two
// pipelines in the boat effects' group, her paddlers on the kayaks' skin pipeline; a phone never makes her (src/core/features.js glassBoat)
const glassOn = (c, s) => (!s.race || c.regatta.glassRace) && c.PG.boatfx;   // nothing in a race but Glass Boat Chase
export const TOUR = {
  id: 'tour', group: 'boatfx', createAt: 'living', statsAt: 'lake',
  on: (c) => c.boatOn && c.feature('glassBoat').tier !== 'off' && tourNear(c),
  create: (c) => createTourBoatPlugin({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, shadow: c.shadow, hdrTarget: c.hdrTarget, msaa: c.P.msaa, depthFormat: c.depthFormat, kayaks: c.plugins.get('kayaks'), P: c.P, flags: c.flags, tier: c.feature('glassBoat').tier, mirrors: c.feature('boatMirrors').tier !== 'off', mirrorKayaks: c.feature('boatMirrors').tier === 'all', contact: c.feature('craftContact').on, errors: c.errors, wake: c.wake, cast: castOf(CURRENT_WATERS).find((r) => r.id === 'glass') ?? null, under: c.under, caustics: c.caustics }),
  at: {
    // a first birth places her to be seen within a minute (sim/tourBoat.js birthPhase); a later move never re-places her; her run,
    // the yield, the bump in the boat's tick
    boat: (t, c) => {
      const { B } = c;
      if (!B || !c.boatR) return;
      t.attach({ B, water: c.water, terrain: c.terrain, windField: c.windField, clock: c.clock, onBump: (e) => c.beds?.cue('thud', { v: e.speed, mat: 'wood' }), birth: c.sailBirth ? { x: c.birthRow.x, z: c.birthRow.z } : null });
      B.sea?.addPost?.((st, dt, tt) => t.post(st, dt, tt));
    },
    'audio.late': (t, c, audio) => t.setAudio(audio),
    'compute.water': (t, c, pass, cc) => { if (c.PG.boatfx && (!c.regatta?.on || c.regatta.glassRace)) t.runWater(pass, cc); },   // her wake map
    'fill.boats': (t, c, f) => t.fill(f.eye, f.focal, f.sun.elevDeg, f.race && !c.regatta.glassRace, [f.sun.x, f.sun.y, f.sun.z]),   // her records
    'night.lights': (t, c, n, out, o) => (o.on && (!c.regatta?.on || c.regatta.glassRace) ? n + t.lights(out, n * 8, { sunElevDeg: o.sunElevDeg, heightAt: o.heightAt }) : n),   // her nav lights (0 by day)
    'scene.solid3': (t, c, pass, cc, s) => { if (glassOn(c, s)) t.drawSolid(pass, cc, c.plugins.has('kayaks') && c.PG.kayaks); },   // the pontoon, the kayaks' rims and seats, her paddlers (opaque)
    'scene.water': (t, c, pass, cc, s) => { if (glassOn(c, s) && c.L.water && !s.uw) { t.drawContact(pass, cc); t.drawMirror(pass, cc); } },   // her logs' contact, then her mirror in the surface
    'scene.clear': (t, c, pass, cc, s) => { if (glassOn(c, s) && !s.uw) t.drawClear(pass, cc); },   // the clear hulls, the windows, the LEDs' pools, her wake
  },
  prime: { stage: 'boat', paths: ['capture', 'filmui'], run: (t) => t.prime() },   // her paddlers' asset in
  stats: (t) => ({ tour: t?.stats() ?? null }),
  hook: (t) => ({ tour: t }),
};
