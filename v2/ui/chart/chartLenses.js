// The chart's lenses: one chart of the whole lake, and each activity a lens on it (its key area, its pins and its one card
// verb). Picking an activity glides the chart to its frame (mapScreen.js setLens); the page still opens on Sail with nothing gliding.
// Pure data and small reads: no DOM, no canvas, no imports from the activities (the chart gets a lens as data through its sources).
//   LENSES[id]          { id, name, line, nearM, kinds, glyph, vector, wind, routes, flight, second, deepOnly, actions }
//                       (every lens frames by one rule: the padded box of its own starts near the chosen one, chartModel.js
//                       frameBirthplaces over lensStarts; no lens holds a box of its own)
//     nearM             how far from the chosen start its frame reaches, m (absent: chartModel.js FRAME.nearM; Tessie's: a dive spot's neighbours in her bay)
//     menuMpp           the in-play menu's first zoom, m a px (absent: the map screen's, a bay about the boat; the glider's wider: its reach is km)
//     (the bar's chips and toggles are not here: the layer table, layerIcons.js LAYERS, lists the lens ids each layer shows in)
//     kinds             the point kinds the lens draws (null: every kind, as before lenses), or (mode) → them; a lit point always shows
//     glyph             the player's mark: 'sloop' (today's), 'tessie' (a top view: a head and three humps, turning with her heading) or
//                       'craft' (the flown craft's top view, ui/crafts.js CRAFT_MARKS, turning with its heading)
//     vector, wind      the one-minute vector and the wind arrow
//     routes            Sail's own layers: Sail here, the route's line and its stops, the pilot's line, Sail's mark, your wake, the boat's
//                       track (a lens without them draws its player's own track, sources.trail)
//     flight            the glider's air (flightLayer.js: its lift, its fields, its launch, the glide's reach) and its heights under its mark
//     second            another thing drawn as a quiet mark ('boat': the sloop while you are Tessie), its card "Back to the boat"
//     deepOnly          a start shallower than deepM is not hers: hidden, and no card offers it
//     depthLine         a start's card reads its water ("31 m of water.": Tessie's dive); else no line (the glider's: a flight, not a sail).
//                       Sail's cards keep their own line; a 'craft' glyph puts the glider's mark beside the pin, not the sloop's
//     actions(kind, mode, row, env)   the card's action, or undefined to keep chartModel.js actionFor; env { depth(x, z), deepM }
//   lensOf(activity)    'halcyon' | 'boat' → LENSES.sail (its id 'boat': the played seam's word); 'tessie' → LENSES.tessie; 'glider' →
//                       LENSES.glider; else LENSES.sail
//   lensRows(rows, lens, env)   the rows the lens draws (its kinds; deepOnly drops shallow starts), each with the lens's action
//   lensStarts(list, lens, env)   the starts the lens frames: every one, or only the deep ones for a deepOnly lens
//   startMarks(lens, row)  a start's card marks (its pin, then the activity's: the sloop, the glider's under a 'craft' lens; Tessie's
//                          beside the sloop where the row offers her), as HTML
//   startLine(lens, row, depth)  a start's card line under a lens other than Sail's: its water for a depthLine lens, else none
//   OVERVIEW_MPP        past this many metres a pixel the chart is the overview: each start named by its place, no activity logo
import { startPinSvg } from './startPin.js';
import { sailGlyphSvg } from './sailGlyph.js';
import { tessieGlyphSvg } from './tessieGlyph.js';
import { cardMark } from '../activityMarks.js';
export const OVERVIEW_MPP = 30;
const GLIDER_ENTRANCE = Object.freeze(['birthplace', 'place']), GLIDER_PLAY = Object.freeze(['birthplace', 'place', 'second']);
export const DEEP_M_DEFAULT = 10;

const deepEnough = (row, env) => {
  const d = env?.depth?.(row.at ? row.at[0] : row.x, row.at ? row.at[1] : row.z);
  return Number.isFinite(d) && d >= (env?.deepM ?? DEEP_M_DEFAULT);
};

export const LENSES = Object.freeze({
  sail: Object.freeze({
    id: 'boat', name: 'Sail',
    kinds: null, glyph: 'sloop', vector: true, wind: true, routes: true, flight: false, second: null, deepOnly: false,
    actions: () => undefined,
  }),
  tessie: Object.freeze({
    id: 'tessie', name: 'Tessie', nearM: 2500,
    kinds: Object.freeze(['birthplace', 'place', 'second']),
    glyph: 'tessie', vector: false, wind: false, routes: false, flight: false, second: 'boat', deepOnly: true, depthLine: true,
    // one verb: "Dive in here" on her deep starts (the entrance picks it and dives in; in play the chart's way in); the boat's card goes back
    actions: (kind, mode, row, env) => {
      if (mode === 'hub') return null;
      if (kind === 'birthplace') return deepEnough(row, env) ? 'swim' : null;
      if (kind === 'second') return mode === 'play' ? 'backToBoat' : null;
      return null;   // a place: a card only (the point form of her way in waits on her own code)
    },
  }),
  // the glider: at the entrance the starts it launches near ("Launch near here": the pick and the go button, Launch) and the places; in
  // flight the starts ("Launch here": the boat moved there and a fresh Launch near it, in the craft picked: living/gliderPlayer.js
  // fromStart), the places and the boat as a quiet second mark, its card "Back to the boat": no Sail verb, no route, no boat speed
  glider: Object.freeze({
    id: 'glider', name: 'Glider', menuMpp: 6,
    kinds: (mode) => (mode === 'entrance' ? GLIDER_ENTRANCE : GLIDER_PLAY),
    glyph: 'craft', vector: false, wind: false, routes: false, flight: true, second: 'boat', deepOnly: false,
    actions: (kind, mode) => {
      if (mode === 'hub') return null;
      if (kind === 'birthplace') return mode === 'entrance' ? 'launchNear' : 'launchHere';
      if (kind === 'second') return mode === 'play' ? 'backToBoat' : null;
      return null;   // a place: a card only
    },
  }),
});

export function lensOf(activity) {
  return activity === 'tessie' ? LENSES.tessie : activity === 'glider' ? LENSES.glider : LENSES.sail;
}

export function lensRows(rows, lens, env = {}, mode = 'play') {
  if (!lens || lens === LENSES.sail || !lens.kinds) return rows;
  const out = [], kinds = typeof lens.kinds === 'function' ? lens.kinds(mode) : lens.kinds;
  for (const r of rows) {
    if (!kinds.includes(r.kind)) continue;
    if (lens.deepOnly && r.kind === 'birthplace' && !deepEnough(r, env)) continue;
    const a = lens.actions(r.kind, mode, r, env);
    if (a === undefined) { out.push(r); continue; }
    const { actions: _drop, ...rest } = r;
    out.push({ ...rest, action: a });
  }
  return out;
}

export function startMarks(lens, r) {
  const act = lens?.glyph === 'craft' ? cardMark('glider', 'cg', 24) : sailGlyphSvg('sg', 17);
  return `${startPinSvg('pn', 20, { lit: !!r.lit, harbour: !!r.harbour })}${act}${r.mark ? tessieGlyphSvg('tg', 17, 1.5) : ''}`;
}
export function startLine(lens, r, depth) {
  if (!lens?.depthLine) return '';
  return depth ? `${Math.round(depth(r.at ? r.at[0] : r.x, r.at ? r.at[1] : r.z))} m of water.` : r.line;
}

// the starts a lens frames (list: [{ x, z, ... }], the service's): all of them, or for a deepOnly lens the dive spots (deep enough)
export function lensStarts(list, lens, env = {}) {
  return lens?.deepOnly ? (list ?? []).filter((r) => deepEnough(r, env)) : (list ?? []);
}

// Tessie's sightings as notes written on the chart (no point, no card, no hit): [{ x, z, text? }] → [{ id, x, z, text }]; the words
// "Tessie seen here · today" for a sighting this session (when: 'today'), else as given ("Tessie often seen here")
export function sightingNotes(list = []) {
  return (list ?? []).filter((t) => Number.isFinite(t?.x) && Number.isFinite(t?.z))
    .map((t, i) => ({ id: `note-${i}`, x: t.x, z: t.z, text: t.text ?? (t.when ? `Tessie seen here · ${t.when}` : 'Tessie seen here') }));
}

// The fireworks' places as notes with a starburst (Sail and Cruise): [{ id, x, z, text }] → notes; the words are the show's
// ("Fireworks · 4 Jul, 21:45", its real start), a class B note (the words come in at 6 m a pixel or closer, as a place's) while the
// starburst shows at any zoom (liveChart.js drawBurst)
export function showNotes(list = []) {
  return (list ?? []).filter((t) => Number.isFinite(t?.x) && Number.isFinite(t?.z) && t.text)
    .map((t) => ({ id: `fw-${t.id}`, x: t.x, z: t.z, text: t.text, cls: 'B', sym: true }));
}
