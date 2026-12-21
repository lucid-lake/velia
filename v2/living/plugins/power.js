import { tenderOf } from '../skyActivity.js';
// The power traffic's row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER).
import { createPowerPlugin } from '../powerBoats.js';
import { trafficOf } from '../../sim/regions.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';
import { birthIn, mooredSeen } from './shared.js';
import { spectatorBoats } from '../../regatta/spectators.js';

// South Lake's power traffic (phase C; living/powerBoats.js, living/powerTraffic.js): two runabouts out of the Tahoe Keys and a jet ski
// off Ski Run on the busy lake's rules, made only for a start in their region (the region's level loaded: a bay start makes nothing);
// one pipeline, an instanced draw per kind and LOD; their wakes in the paddle-wheeler's vessels' map (their own when she has none);
// the nearest one's engine heard (src/core/features.js powerBoats: 3 boats on a desktop or a tablet at L0-L1, 2 at L2-L3, none on a phone)
// the start's region's rows (the bay's level: Emerald Bay's own; a region with a level of its own: its rows)
const regionOfLevel = (k) => (k === 'bay' || k === 'tahoe-west' ? 'emerald-bay' : k);   // the mouth's level sees the bay's day boats (and its place races' spectators)
export const powerRows = (c) => trafficOf(CURRENT_WATERS).filter((r) => r.region === regionOfLevel(c.levelKey) && (r.kind === 'power' || r.kind === 'jetski'));
const POWER_SIDE = new WeakMap();
export const POWER_BOATS = {
  id: 'power', group: 'boatfx', createAt: 'living', statsAt: 'lake',
  on: (c) => c.boatOn && c.feature('powerBoats').tier !== 'off' && powerRows(c).length > 0,
  create: (c) => createPowerPlugin({ device: c.device, reg: c.reg, frameBGL: c.frameBGL, frameStruct: c.frameStruct, sky: c.sky, shadow: c.shadow, hdrTarget: c.hdrTarget, msaa: c.P.msaa, depthFormat: c.depthFormat, tier: c.feature('powerBoats').tier, kayaks: c.plugins.get('kayaks'), rows: powerRows(c), anchored: c.feature('anchoredBoats').on, wake: c.wake, ownWake: !c.plugins.get('paddle')?.hasWake, headless: !!c.P.headless }),
  at: {
    boat: (p, c) => {
      const { B } = c;
      if (!B) return;
      p.tender = () => tenderOf(c.plugins);
      p.attach({ seed: c.P.seed, hour: c.clock.hour, birth: birthIn(c, c.levelKey), depthAt: (x, z) => -c.terrain.field.height(x, z), onBump: (e) => c.beds?.cue('thud', { v: e.speed, mat: 'wood' }) });
      // what they give way to: the paddle-wheeler (her right of way), the lake's sailboats (power gives way to sail), the kayakers, Tessie seen
      const side = { others: [], pool: [], kay: null, kayT: -1e9 }; POWER_SIDE.set(p, side);
      const A = p.K.avoid;
      B.sea?.addPost?.((st, dt, t) => {
        const { others, pool } = side; others.length = 0; let n = 0;
        const put = (x, z, heading, u, m, seeM = null) => { const o = (pool[n++] ??= {}); o.x = x; o.z = z; o.heading = heading; o.u = u; o.m = m; o.seeM = seeM; others.push(o); };
        const sortie = tenderOf(c.plugins);
        if (sortie?.on) { const q = sortie.boat; put(q.x, q.z, q.heading, q.v, A.paddleM); }
        const PW = c.plugins.get('paddle')?.sim; if (PW?.routed) put(PW.boat.x, PW.boat.z, PW.boat.heading, PW.boat.v, A.paddleM);
        const L = c.plugins.get('busy'); if (L?.active) for (const b of L.liveBoats) { const q = b.phys.state; put(q.x, q.z, q.heading, Math.max(0, q.u ?? 0), A.boatM); }
        const K = c.plugins.get('kayaks'); if (K?.fleet && (t - side.kayT > 0.5 || !side.kay)) { side.kayT = t; side.kay = K.fleet.marks(); }
        if (side.kay) for (const k of side.kay) put(k.x, k.z, k.heading ?? 0, 1.2, A.kayakM);
        for (const q of mooredSeen(c, side, t)) put(q.x, q.z, q.heading, 0, q.m);   // the moored fleet: kept clear
        p.post(st, dt, t, { hour: c.clock.hour, race: !!c.regatta?.on, others, windFromDeg: (x, z) => c.windField.dirAt(x, z, t) });
      });
    },
    'audio.late': (p, c, audio) => p.setAudio(audio),
    'compute.water': (p, c, pass, cc) => { if (c.PG.boatfx) p.runWater(pass, cc); },   // their own map (only when the paddle-wheeler has none)
    'fill.boats': (p, c, f) => p.fill(f.eye, { focal: f.focal, heightAt: (x, z, options) => c.water.heightAt(x, z, options), time: c.clock.t, race: f.race, spectators: f.race && c.regatta?.placeRace && c.feature('anchoredBoats').on ? spectatorBoats(c.regatta.placeRace.id, (x, z) => c.windField.dirAt(x, z, c.clock.t)) : null, wakeBusy: !!c.plugins.get('tour')?.wakeStats?.on || !!c.plugins.get('paddle')?.hasWake }),
    'scene.solid3': (p, c, pass, cc, s) => { if (c.PG.boatfx) p.draw(pass, cc); },   // in a race: the spectators only (fill's race list)
    'scene.water': (p, c, pass, cc, s) => { if (c.PG.boatfx && c.L.water && !s.uw) p.drawContact(pass, cc); },   // their contact with the surface
    'night.lights': (p, c, n, out, o) => (o.on && p.sim ? n + p.sim.lights(out, n * 8, { sunElevDeg: o.sunElevDeg, heightAt: o.heightAt }) : n),   // the boats at anchor's riding lights (0 by day)
  },
  stats: (p) => ({ power: p?.stats() ?? null }),
  hook: (p) => ({ power: p }),
};
