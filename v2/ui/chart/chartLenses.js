// The chart's lenses: one chart of the whole lake, and each activity a lens on it (its key area, its two pills, its pins and its one card
// verb). Picking an activity glides the chart to its frame (mapScreen.js setLens); the page still opens on Sail with nothing gliding.
// Pure data and small reads: no DOM, no canvas, no imports from the activities (the chart gets a lens as data through its sources).
//   LENSES[id]          { id, name, line, frame, pills, kinds, glyph, vector, wind, routes, second, deepOnly, actions }
//     frame             null: the starts near the chosen one (chartModel.js frameBirthplaces, today's first view); else a world box
//                       { x0, x1, z0, z1 } (m) fitted into what the panel leaves
//     pills             the bar's two chips (mapUx.js): { id, word, kinds }
//     kinds             the point kinds the lens draws (null: every kind, as before lenses); a lit point always shows
//     glyph             the player's mark: 'sloop' (today's) or 'tessie' (a top view: a head and three humps, turning with her heading)
//     vector, wind      the one-minute vector and the wind arrow
//     routes            Sail here, the route's line and its stops
//     second            another thing drawn as a quiet mark ('boat': the sloop while you are Tessie), its card "Back to the boat"
//     deepOnly          a start shallower than deepM is not hers: hidden, and no card offers it
//     actions(kind, mode, row, env)   the card's action, or undefined to keep chartModel.js actionFor; env { depth(x, z), deepM }
//   lensOf(activity)    'halcyon' | 'boat' → LENSES.sail (its id 'boat': the played seam's word); 'tessie' → LENSES.tessie; else LENSES.sail
//   lensRows(rows, lens, env)   the rows the lens draws (its kinds; deepOnly drops shallow starts), each with the lens's action
//   frameBox(box, { w, h, insets, size })   → { center, mpp } for a lens with a box frame (chartModel.js zoomRange caps it)
//   OVERVIEW_MPP        past this many metres a pixel the chart is the overview: each start named by its place, no activity logo
export const OVERVIEW_MPP = 30;
export const DEEP_M_DEFAULT = 10;

const deepEnough = (row, env) => {
  const d = env?.depth?.(row.at ? row.at[0] : row.x, row.at ? row.at[1] : row.z);
  return Number.isFinite(d) && d >= (env?.deepM ?? DEEP_M_DEFAULT);
};

export const LENSES = Object.freeze({
  sail: Object.freeze({
    id: 'boat', name: 'Sail', frame: null,
    pills: Object.freeze([
      Object.freeze({ id: 'birthplaces', word: 'Starts', kinds: Object.freeze(['birthplace']) }),
      Object.freeze({ id: 'anchorages', word: 'Anchorages', kinds: Object.freeze(['anchorage']) }),
    ]),
    kinds: null, glyph: 'sloop', vector: true, wind: true, routes: true, second: null, deepOnly: false,
    actions: () => undefined,
  }),
  tessie: Object.freeze({
    id: 'tessie', name: 'Tessie', frame: Object.freeze({ x0: -900, x1: 1700, z0: -1300, z1: 500 }),   // Emerald Bay, about 3.3 m a pixel beside the panel
    pills: Object.freeze([
      Object.freeze({ id: 'dive', word: 'Dive spots', kinds: Object.freeze(['birthplace']) }),
      Object.freeze({ id: 'seen', word: 'Sightings', kinds: Object.freeze([]) }),   // her sightings are notes on the chart, not points: the chip shows them alone
    ]),
    kinds: Object.freeze(['birthplace', 'place', 'second']),
    glyph: 'tessie', vector: false, wind: false, routes: false, second: 'boat', deepOnly: true,
    // one verb: "Dive in here" on her deep starts (the entrance picks it and dives in; in play the chart's way in); the boat's card goes back
    actions: (kind, mode, row, env) => {
      if (mode === 'hub') return null;
      if (kind === 'birthplace') return deepEnough(row, env) ? 'swim' : null;
      if (kind === 'second') return mode === 'play' ? 'backToBoat' : null;
      return null;   // a place: a card only (the point form of her way in waits on her own code)
    },
  }),
});

export function lensOf(activity) {
  return activity === 'tessie' ? LENSES.tessie : LENSES.sail;
}

export function lensRows(rows, lens, env = {}, mode = 'play') {
  if (!lens || lens === LENSES.sail || !lens.kinds) return rows;
  const out = [];
  for (const r of rows) {
    if (!lens.kinds.includes(r.kind)) continue;
    if (lens.deepOnly && r.kind === 'birthplace' && !deepEnough(r, env)) continue;
    const a = lens.actions(r.kind, mode, r, env);
    if (a === undefined) { out.push(r); continue; }
    const { actions: _drop, ...rest } = r;
    out.push({ ...rest, action: a });
  }
  return out;
}

export function frameBox(B, { w, h, insets = {}, range = null, margin = 24 } = {}) {
  if (!B || !w || !h) return null;
  const l = (insets.left ?? 0) + margin, r = (insets.right ?? 0) + margin, t = (insets.top ?? 0) + margin + 40, b = (insets.bottom ?? 0) + margin;   // 40: the pill bar
  const fw = Math.max(120, w - l - r), fh = Math.max(120, h - t - b);
  let mpp = Math.max((B.x1 - B.x0) / fw, (B.z1 - B.z0) / fh);
  if (range) mpp = Math.min(range.max, Math.max(range.min, mpp));
  const cx = (B.x0 + B.x1) / 2 - ((l - r) / 2) * mpp, cz = (B.z0 + B.z1) / 2 - ((t - b) / 2) * mpp;
  return { center: { x: cx, z: cz }, mpp };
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

// the legend's rows: what the chart draws now (the kinds of its shown points, the player's mark, the boat), in a fixed order
export const LEGEND = Object.freeze([
  ['you-sloop', 'You'], ['you-tessie', 'You, as Tessie'], ['second', 'The boat'],
  ['birthplace', 'A start'], ['dive', 'A dive spot, 10 m or deeper'], ['seen', 'Tessie seen here'],
  ['anchorage', 'An anchorage'], ['racePin', 'A race'], ['place', 'A place'], ['buoy', 'A buoy'], ['corner', 'A hunt\'s corner'],
]);
export function legendRows({ kinds = [], lens = LENSES.sail, player = false, second = false, notes = false } = {}) {
  const have = new Set();
  for (const k of kinds) {
    if (k === 'birthplace') have.add(lens.id === 'tessie' ? 'dive' : 'birthplace');
    else if (k === 'area' || k === 'channel' || k === 'barge' || k === 'raceMark') continue;
    else have.add(k);
  }
  if (player) have.add(lens.glyph === 'tessie' ? 'you-tessie' : 'you-sloop');
  if (second) have.add('second');
  if (notes) have.add('seen');
  return LEGEND.filter(([id]) => have.has(id)).map(([id, word]) => ({ id, word }));
}
