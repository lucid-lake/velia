// The spectator boats at a place race (v2/sim/racePlaces.js): three of the lake's runabouts and pontoons anchored outside the course,
// near its start (110-260 m off every leg, line and the shortcut's safe line; 6-45 m of water, 60 m off the shore, clear of the
// keep-outs, the channel's fairway and the glass boat's route: v2/tests/small-craft.test.mjs). Real regattas draw them. They are static:
// the race cut on moving lake life stands. Each lies head to the wind on her anchor (the boats at anchor's rule, without the swing: a
// race is minutes long). Drawn by the power craft's renderer (render/smallCraft.js) in a race only. Pure.
//   spectatorsOf(raceId) → [{ id, kit, at, hull, stripe }]
//   spectatorBoats(raceId, windFromDeg(x, z)) → the renderer's boats ({ id, kind, row, x, z, heading, docked })
const S = (kit, at, hull, stripe) => Object.freeze({ kit, at: Object.freeze(at), hull, stripe });
export const SPECTATORS = Object.freeze({
  'wednesday-sail': Object.freeze([
    S('wake', [-2250, -23382], '#29465c', '#ffedcd'),
    S('bowrider', [-2360, -23414], '#eee3cc', '#7a3030'),
    S('bowrider', [-2470, -23536], '#12394c', '#d2ac72'),
  ]),
  'tea-house-run': Object.freeze([S('bowrider', [-90, 190], '#f3f1ea', '#1d3557'), S('pontoon', [-90, 260], '#e9e6dc', '#2f5d50'), S('wake', [-20, 200], '#3a3d40', '#c9c4b6')]),
  'pass-the-channel': Object.freeze([S('bowrider', [1406, -880], '#f4f2ec', '#8e2a1e'), S('pontoon', [1216, -1060], '#ece9df', '#1f4e79'), S('bowrider', [1376, -810], '#f2f0e9', '#14344f')]),
  'tessies-deep': Object.freeze([S('bowrider', [110, -250], '#f3f1ea', '#5b1f1a'), S('pontoon', [-30, -130], '#e9e6dc', '#7a2e1f'), S('wake', [170, -290], '#3a3d40', '#c9c4b6')]),
  'glass-boat-chase': Object.freeze([S('bowrider', [-65, 175], '#f1efe8', '#1d3557'), S('pontoon', [-195, 205], '#e9e6dc', '#2f5d50'), S('bowrider', [-125, 215], '#f4f2ec', '#8e2a1e')]),
  'storm-run': Object.freeze([S('bowrider', [2280, -1290], '#f3f1ea', '#14344f'), S('pontoon', [2210, -1300], '#ece9df', '#1f4e79'), S('wake', [2340, -1250], '#3a3d40', '#c9c4b6')]),
  'lights-on-the-lake': Object.freeze([S('bowrider', [2040, -1400], '#f2f0e9', '#5b1f1a'), S('pontoon', [1970, -1370], '#e9e6dc', '#7a2e1f'), S('bowrider', [2110, -1380], '#f1efe8', '#1d3557')]),
});
export const spectatorsOf = (id) => SPECTATORS[id] ?? [];
export function spectatorBoats(id, windFromDeg = () => 270) {
  return spectatorsOf(id).map((s, i) => ({ id: `spectator-${id}-${i}`, kind: 'power', spectator: id === 'wednesday-sail',
    press: id === 'wednesday-sail' && s.kit === 'wake', row: { kit: s.kit, hull: s.hull, stripe: s.stripe }, x: s.at[0], z: s.at[1],
    heading: (windFromDeg(s.at[0], s.at[1]) + 8 * (i - 1)) * Math.PI / 180, v: 0, plane: 0, trim: 0, heel: 0, docked: true }));
}
