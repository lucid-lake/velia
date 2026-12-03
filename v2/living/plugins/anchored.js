// The boats at anchor's row of the living lake's plug-in list (living/lakePlugins.js holds the list and ORDER).
import { createAnchoredBoats, ANCHORED_BOATS } from '../../sim/anchoredBoats.js';
import { lakeOf, fillLake } from './lake.js';

// boats at anchor (src/core/features.js anchoredBoats: desktop and tablet): swung to the wind in the boat's tick, drawn on
// the boat's rival slots while no race holds them, their riding lights on the night's list
export const ANCHORED = {
  id: 'anchored', createAt: 'anchorage', statsAt: 'lake',
  on: (c) => !!c.B && !!c.boatR && c.feature('anchoredBoats').on,
  create: (c) => createAnchoredBoats(ANCHORED_BOATS, { depthAt: (x, z) => -c.terrain.field.height(x, z), balls: c.ballBodies.bodies, onBump: (e) => c.beds?.cue('thud', { v: e.speed, mat: 'wood' }) }),   // a bump on a neighbour: the hull's thud
  at: {
    boat: (a, c) => { if (c.B?.sea?.addPost) c.B.sea.addPost((st, dt, t) => a.post(st, dt, t, (x, z) => c.windField.dirAt(x, z, t))); },
    'fill.boats': (a, c, f) => fillLake(c, f),
    'night.lights': (a, c, n, out, o) => (o.on && a.active ? n + a.lights(out, n * 8, { sunElevDeg: o.sunElevDeg, heightAt: o.heightAt, mastHead: o.mastHead }) : n),   // the riding light (0 by day)
  },
  stats: (a, c) => ({ anchored: { boats: a?.boats.length ?? 0, shown: lakeOf(c).anchoredShown, bumps: a?.stats.bumps ?? 0 } }),
  hook: (a, c) => ({ anchored: { get boats() { return a?.boats ?? []; }, get shown() { return lakeOf(c).anchoredShown; }, get stats() { return a?.stats ?? null; }, get on() { return !!a; } } }),
};
