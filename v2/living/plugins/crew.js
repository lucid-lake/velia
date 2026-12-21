// The crew's row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER). Its code is a dynamic import
// only: a static import here would put the crew in the main chunk (v2/tests/crew-chunk.test.mjs).

// the player's sloop crewed (living/crew.js): the helmsman and the crew on the kayaks' figure and skin pipeline,
// in every mode the boat sails (nearby rivals share the rig on full detail); hidden in the Helm view (src/core/features.js crew)
// what the crew can see (living/crew.js senseCrew): the boat, the wind field, the boats near her (the paddle-wheeler, the lake's
// sailboats, the runabouts, the race's rivals) and the marina's tackle
const CREW_WORLD = new WeakMap();
const crewWorld = (c) => {
  let w = CREW_WORLD.get(c);
  if (!w) {
    const list = [];
    w = {
      get B() { return c.B; }, get windField() { return c.windField; },
      get tackle() { return c.B?.sea?.tackle?.state ?? null; },
      // the manoeuvre the helm has called: the assist key's tack or gybe while it runs (Space presses it), or the pilot's own toward a mark
      call() { const sv = c.m4?.ui?.services, k = sv?.get?.('assist')?.assist?.kind ?? sv?.get?.('pilot')?.turning ?? null; return k === 'tack' || k === 'gybe' ? k : null; },
      boats() {
        list.length = 0;
        const PW = c.plugins.get('paddle')?.sim; if (PW?.routed) list.push({ x: PW.boat.x, z: PW.boat.z, heading: PW.boat.heading, u: PW.boat.v });
        const L = c.plugins.get('busy'); if (L?.active) for (const b of L.liveBoats) { const q = b.phys.state; list.push({ x: q.x, z: q.z, heading: q.heading, u: Math.max(0, q.u ?? 0) }); }
        const S = c.regatta?.on ? c.regatta.session : null; if (S?.rivals) for (const r of S.rivals) { const q = r.phys?.state; if (q) list.push({ x: q.x, z: q.z, heading: q.heading, u: q.u ?? 0 }); }
        const P = c.plugins.get('power')?.stats?.(); if (P?.boats) for (const b of P.boats) if (b.live) list.push({ x: b.x, z: b.z, heading: b.headingDeg * Math.PI / 180, u: b.kn * 0.514444 });
        return list;
      },
    };
    CREW_WORLD.set(c, w);
  }
  return w;
};
// its code (living/crew.js and the render/boat/crew*.js and render/boatCrew.js it pulls in, about 80 KB minified) is its own chunk,
// fetched by boot() early (fetch: plugins.js fetchChunks) only where feature('crew') is on, as the fireworks' is: a phone (crew
// off) downloads none of it; a desktop's create('living') awaits the chunk, already in by then, so the crew is made in the same
// boot step and is aboard from the first frame (v2/tests/crew-chunk.test.mjs)
export const CREW_ROW = {
  id: 'crew', group: 'kayaks', createAt: 'living', statsAt: 'living',
  fetch: (feature) => (feature('crew').tier !== 'off' ? import('../crew.js') : null),
  on: (c) => c.boatOn && c.chunks?.crew != null,
  load: (c) => c.chunks.crew.catch((e) => { c.errors.push(`crew chunk: ${e?.message ?? e}`); return null; }),   // a failed fetch: no crew, the page sails on
  create: (c, mod) => mod?.createCrewPlugin({ device: c.device, reg: c.reg, sky: c.sky, shadow: c.shadow, kayaks: c.plugins.get('kayaks'), tier: c.feature('crew').tier, errors: c.errors, headless: !!c.P.headless }),
  at: {
    'fill.living': (w, c, f) => {
      const frame = c.boatR && c.L.boat ? c.boatR.crewFrame : null;
      if (frame) frame.fleet = c.regatta?.on && c.regatta.placeRace?.id === 'wednesday-sail' ? c.boatR.crewHulls : null;
      w.fill({ frame, eye: f.eye, focal: f.focal, helmK: c.m4?.views?.k ?? 0, action: Math.max(c.m4?.views?.actionK ?? 0, c.cruise?.on ? c.cruise.actionK ?? 0 : 0), world: crewWorld(c) });   // action: the Action camera's share (its pole stands nearer than the on-board cut)
      c.boatR?.setCrewTail?.(w.tail);   // her hand on the jib sheet's tail: the boat draws the line next frame
    },
    'sim.living': (w, c, dt) => w.step(dt),   // people on the living clock (the kayakers' rule: real time, not Sail's 2 x)
    'scene.solid': (w, c, pass, cc, s) => { if (c.L.boat && c.PG.kayaks && !s.uw) w.draw(pass, cc); },   // opaque, before the water (the boat's order)
  },
  prime: { stage: 'boat', paths: ['capture', 'filmui'], run: (w) => w.prime() },   // the figure's asset in before the first frame
  stats: (w) => ({ crew: w?.stats() ?? null }),
  hook: (w) => ({ crew: w }),
};
