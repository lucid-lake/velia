// The busy lake's row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER).
import { createBusyLake, BUSY } from '../busyLake.js';
import { packArt } from '../../render/sailArt.js';
import { createRivalFloats } from '../../regatta/rivalFloat.js';
import { DEG } from '../../engine/math.js';
import { listBirthplaces } from '../../sim/birthplace.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';
import { mooredSeen } from './shared.js';
import { lakeOf, fillLake } from './lake.js';

// the busy lake (owner, 2026-11-18: "make it natural; it's a busy lake"; v2/living/busyLake.js; src/core/features.js busyLake):
// sailboats cruising the birthplace regions round the player on v1's physics and skipper, stepped in the boat's tick; near the eye on
// the rival slots (shared with the boats at anchor, nearest first), farther as Regatta's lite and far boats (raceProps' lake layer)
const busyTier = (c) => (c.B && c.boatR ? c.feature('busyLake').tier : 'off');
const BUSY_SIDE = new WeakMap();   // its tick's records (the others it keeps clear of, reused)
export const BUSY_LAKE = {
  id: 'busy', createAt: 'anchorage', statsAt: 'lake',
  on: (c) => busyTier(c) !== 'off',
  create: (c) => {
    const { startPose, windField, P, boatR } = c, anchored = c.plugins.get('anchored');
    const starts = [[startPose.x, startPose.z], ...(CURRENT_WATERS.start ? [[CURRENT_WATERS.start.x, CURRENT_WATERS.start.z]] : [])];
    const windO = { vx: 0, vz: 0 }, windAt = (x, z, t) => { const w = windField.sample(x, z, t); if (w.vx != null) { windO.vx = w.vx; windO.vz = w.vz; } else { const to = (w.dirDeg + 180) * DEG; windO.vx = Math.sin(to) * w.speed; windO.vz = -Math.cos(to) * w.speed; } return windO; };   // the lake's wind (WindField: no player's staged gust)
    const anch = anchored ? anchored.boats.map((b) => ({ x: b.ax, z: b.az })) : [];
    const busy = createBusyLake({ seed: P.seed, birthplaces: listBirthplaces(CURRENT_WATERS), depthAt: (x, z) => -c.terrain.field.height(x, z), windAt, tier: busyTier(c), starts, anchored: anch, onBump: (e) => c.beds?.cue('thud', { v: e.speed, mat: 'wood' }) });
    const k = lakeOf(c);
    k.floats = createRivalFloats({ heightAt: (x, z, o) => c.water.heightAt(x, z, o), now: () => c.clock.t });
    // their mainsails (busyLake.js REGIONS sail; render/sailArt.js): the near boats' records after Regatta's five (boat.js setRivalArt:
    // records 6 on, so a race's numbers never move), the lite and far boats' packed print on the props' lake layer
    if (boatR?.setRivalArt) {
      const list = [null, null, null, null, null];
      for (const b of busy.boats) if (b.row.sail) { list.push(b.row.sail); k.art.set(b.id, { i: list.length, packed: packArt(b.row.sail) }); }
      boatR.setRivalArt(list);
    }
    // the glass boat and the lake's boats keep clear of each other: hers and her kayaks' places in the lake's others (always kept clear),
    // the lake's boats in her yield (v2/sim/tourBoat.js setOthers: rule 18, she is the power-driven one)
    const others = [];
    BUSY_SIDE.set(busy, { ctx: { eye: [0, 0, 0], hour: 12, race: false, show: false, anchored: anchored ? anchored.boats : [], others }, others, pool: [], states: [], kay: null, kayT: -1e9 });
    return busy;
  },
  at: {
    boat: (busy, c) => {
      const { B } = c, s = BUSY_SIDE.get(busy), { others, pool, states } = s, bc = s.ctx;
      if (!B?.sea?.addPost) return;
      const otherAt = (i, x, z, heading, u, m, seeM = null) => { const o = (pool[i] ??= {}); o.x = x; o.z = z; o.heading = heading; o.u = u; o.m = m; o.seeM = seeM; others.push(o); };
      B.sea.addPost((st, dt, t) => {
        // fwd: a capsized boat rights only out of the camera's view; in a race the lake's boats stand down (they were stepped unseen,
        // their contacts live, while Regatta's rivals held the slots); show stays false: the show falls after the DAY hours
        bc.eye = c.eye; bc.fwd = c.fwd; bc.hour = c.clock.hour; bc.race = !!c.regatta?.on;
        others.length = 0;
        const T = c.plugins.get('tour')?.sim;
        let nO = 0;
        if (T?.active) { const g = T.boat; otherAt(nO++, g.x, g.z, g.heading, g.v ?? 0, BUSY.avoid.tourM); for (const k of T.kayaks) otherAt(nO++, k.x, k.z, k.heading ?? 0, k.a?.v ?? 0, BUSY.avoid.kayakM); }
        const PW = c.plugins.get('paddle')?.sim; if (PW?.routed) otherAt(nO++, PW.boat.x, PW.boat.z, PW.boat.heading, PW.boat.v, BUSY.avoid.paddleM);   // the paddle-wheeler: right of way (the sailboats keep clear)
        const K = c.plugins.get('kayaks'); if (K?.fleet && (t - s.kayT > 0.5 || !s.kay)) { s.kayT = t; s.kay = K.fleet.marks(); }   // the kayakers (the regions' and v1's), read twice a second
        if (s.kay) for (const k of s.kay) otherAt(nO++, k.x, k.z, k.heading ?? 0, 1.2, BUSY.avoid.kayakM);
        if (K?.sup) for (const m of K.sup.marks()) otherAt(nO++, m.x, m.z, m.heading, 0.85, BUSY.avoid.kayakM);   // the paddleboarders: kept clear as the kayakers are
        for (const q of mooredSeen(c, s, t)) otherAt(nO++, q.x, q.z, q.heading, 0, q.m);   // the moored fleet: kept clear as a boat at anchor
        { const th = c.player.threat(); if (th) otherAt(nO++, th.x, th.z, th.heading, th.u, th.m, th.seeM); }   // the played thing (Tessie): the boats bear away from it once they see it
        busy.post(st, dt, t, bc);
        if (T?.setOthers) { states.length = 0; if (busy.active) for (const b of busy.boats) if (b.live) states.push(b.phys.state); if (PW?.routed) states.push(PW.boat); T.setOthers(states); }   // the glass boat yields to the paddle-wheeler too
      });
    },
    'fill.boats': (busy, c, f) => { if (!c.plugins.has('anchored')) fillLake(c, f); },   // the anchored boats' row fills both when it is on
  },
  stats: (busy, c) => { const n = lakeOf(c).n; return { busy: busy ? { tier: busyTier(c), live: busy.stats.live, near: n.near, mid: n.mid, far: n.far, stepUs: +busy.stats.stepUs.toFixed(1), evades: busy.stats.evades, contacts: busy.stats.contacts } : null }; },
  hook: (busy, c) => ({ busy: { get lake() { return busy; }, get tier() { return busyTier(c); }, get bands() { return lakeOf(c).n; }, get boats() { return busy ? busy.liveBoats.map((b) => ({ id: b.id, region: b.region, x: b.phys.state.x, z: b.phys.state.z, heading: b.phys.state.heading, u: b.phys.state.u, bare: b.bare, motoring: b.motoring })) : []; } } }),
};
