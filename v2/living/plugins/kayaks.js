// The kayaks' row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER; the contract: engine/plugins.js).
import { createKayaksPlugin } from '../kayaks.js';
import { actById } from '../../stage/acts.js';
import { REGIONS, residentKayaks, regionsWithBirthplaces, regionLoaded } from '../busyLake.js';
import { supsLoaded } from '../sup.js';
import { polyline } from '../../../src/sim/kayaks/routes.js';
import { listBirthplaces } from '../../sim/birthplace.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';

export const KAYAKS = {
  id: 'kayaks', group: 'kayaks', createAt: 'living', statsAt: 'living',
  // the living lake: v1's fleet and its first pair in view at the start, v1's paddlers and strokes (?kayaks=0 off: create → null); a phone has none (kayaksTier)
  on: (c) => c.boatOn && c.feature('kayaksTier').tier !== 'off',
  create: (c) => createKayaksPlugin({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, shadow: c.shadow, hdrTarget: c.hdrTarget, msaa: c.P.msaa, depthFormat: c.depthFormat, errors: c.errors, flags: c.flags, P: c.P, tBase: c.tBase, manifest: c.manifest, terrain: c.terrain, mirrors: c.feature('boatMirrors').tier === 'all', under: c.under, contact: c.feature('craftContact').on,
    sup: c.feature('paddleboards').tier !== 'off' && supsLoaded(c.levelKey) ? { tier: c.feature('paddleboards').tier, loaded: c.levelKey } : null }),   // the paddleboarders: only a start in a region with its own level and boards (South Lake), on a tier that has them
  at: {
    // round B: the shore launch (v2/living/kayakLaunch.js); the kayakers watch Tessie; birth: Sail's first birth pose (busyLake.js
    // birthLane: a pair passes within a minute; fixed now, a move never re-places them); its downloads wait for its group too;
    // L2: v1's fleet.js storm (no day kayakers while a storm runs); v1's fleet.js EVENING: the show's evening, no first pair
    attach: (k, c) => {
      if (!c.B) return;
      const { B, clock, P, sailBirth, startPose, birthRow } = c;
      k.attach({ B, vessel: c.wake?.vessel, water: c.water, clock, windField: c.windField, ui: () => c.m4.ui, start: startPose,
        evening: () => c.plugins.has('fireworks') && clock.hour > 20.5 && clock.hour < 22.67, storm: () => !!c.storm.running,
        firstPair: () => !!actById('kayaks')?.opening, hold: () => !c.cockpitIn || !c.pipeQ.has('kayaks'),
        residents: c.feature('regionKayaks').on ? ((birth) => (hour) => residentKayaks(REGIONS, listBirthplaces(CURRENT_WATERS), { seed: P.seed, hour, polyline, birth, loaded: c.levelKey }))(sailBirth ? { x: startPose.x, z: startPose.z, headingDeg: startPose.headingDeg, speed: startPose.speed, region: birthRow.region, hour: clock.hour } : null) : null,
        launch: { regions: regionsWithBirthplaces(REGIONS, listBirthplaces(CURRENT_WATERS)).filter((r) => regionLoaded(r, c.levelKey)), race: () => !!c.regatta?.on, mode: () => c.modeNow(), player: () => c.player.pose() }, tessie: () => c.plugins.get('tessie')?.sim?.state ?? null });
    },
    audio: (k, c, audio) => k.setAudio(audio),   // a capsize's splash on the page's sound (v2/living/kayaks-sound.js)
    'fill.living': (k, c, f) => { if (!f.race) k.fill(f.eye, f.focal); },   // the palettes and the instance records (a race cuts them)
    'scene.solid': (k, c, pass, cc, s) => { if (c.L.kayaks && !s.race && c.PG.kayaks) k.draw(pass, cc); },   // opaque, before the water (the boat's order)
    'scene.water': (k, c, pass, cc, s) => { if (c.L.kayaks && c.L.water && !s.race && c.PG.kayaks && !s.uw) k.drawContact(pass, cc); },   // the kayaks' and boards' contact with the surface
    'scene.mirror': (k, c, pass, cc, s) => { if (c.L.water && !s.race && c.PG.kayaks && !s.uw) k.drawMirror(pass, cc); },   // the kayakers' mirrors
    'sim.living': (k, c, dt) => { if (!c.regatta?.on) k.step(dt, c.kView()); },   // v1 paddles on the wall clock (not Sail's 2 ×), after the camera
  },
  // the shore grids and the asset in, the fleet made, the first pair laid in view (v1's capture start); a live page streams its own
  prime: { stage: 'boat', paths: ['capture', 'filmui'], run: (k, c) => k.prime(c.kView()) },
  stats: (k) => ({ kayaks: k?.stats() ?? null }),
  hook: (k) => ({ kayaks: k }),   // the fleet (stats, live, draws) and its renderer
};
