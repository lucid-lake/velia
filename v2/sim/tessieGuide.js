// Tessie's Boats tab (the book's field guide; behind ?tessierpg=1), phase G1: one entry per boat type on the water today, plus the
// cruiser kit, which has no craft yet. Pure data and text, no DOM: ui/tessieLog.js draws it.
//   An entry is unseen (a dashed outline, its timetable hint, no position: she finds a boat by Sonar, never by this page), seen
//   (the story shows) or met (she has wrecked or splashed one: the count and the records, moved here from the Bounty tab).
//   `type` is the bounty type the entry reads its counts from (null: no craft of its own yet).
//   seen ids are kept in the bounty save (`seen`, additive); SEEN_KIND maps a target's kind to the entry it marks.
export const SEEN_KIND = Object.freeze({ sail: 'sail', halcyon: 'halcyon', anchored: 'still', power: 'runabout', glass: 'glass', paddle: 'paddle', kayak: 'kayak', jetski: 'jetski', pontoon: 'pontoon', sup: 'sup' });
export const NEAR_SEEN_M = 60;   // m: a boat this close, with her at the surface, is seen (the aim corners' reach)
export const ENTRIES = Object.freeze([
  { id: 'sail', name: 'Lake sailboats', kind: 'Sailboat · Catalina 28 class', size: '8.5 m', sketch: 'sailboat', type: 'sail',
    hint: 'Out 09:00–19:00 · every start', can: 'Knock her down: past 60°, she rights in 90 s', story: 'Weekend sloops, tacking along the shore with a sandwich in hand.' },
  { id: 'halcyon', name: 'Your Halcyon', kind: 'Sailboat · your boat', size: '8.5 m', sketch: 'sailboat', type: 'halcyon', always: true,
    hint: 'Yours · wherever you left her', can: 'Knock her down', story: 'Your own boat. She will forgive you, eventually.' },
  { id: 'still', name: 'Boats at anchor', kind: 'Sailboat · at anchor', size: '8.5 m', sketch: 'sailboat', type: 'still',
    hint: 'At anchor all day · Emerald Bay', can: 'Knock her down on her rode', story: 'Swinging on their hooks, quite sure of the weather.' },
  { id: 'runabout', name: 'Runabouts', kind: 'Runabout · bowrider', size: '6.6 m', sketch: 'runabout', type: 'runabout',
    hint: 'Out 10:30–17:00 · South Lake, Tahoe City', can: 'Rock her: she heels up to 22°', story: 'Day boats with the engine loud and the bimini up.' },
  { id: 'cruiser', name: 'Cruiser kit', kind: 'Runabout · charter', size: '8.8 m', sketch: 'cruiser', type: null,
    hint: 'Out 06:00–20:30 · Ski Run', can: 'Rock her: she heels up to 15°', story: 'Rods out at first light, drinks out at sunset.' },
  { id: 'pontoon', name: 'Pontoons', kind: 'Pontoon · rental', size: '7.2 m', sketch: 'pontoon', type: 'pontoon', ph: true,
    hint: 'Out 10:00–19:30 · Zephyr Cove', can: 'Soak her: her bow deck scoops a sheet, up to 10°', story: 'Three tubes, one cooler, no hurry at all.' },
  { id: 'glass', name: 'Velia Travel', kind: 'Tour pontoon', size: '12.2 m', sketch: 'pontoon', type: 'glass', ph: true,
    hint: 'Tours 09:00 · 12:15 · 15:30, sunset run 18:45 · Emerald Bay', can: 'Soak her: a sheet over the bow, up to 5°', story: 'Glass-bottomed and glowing after dark.' },
  { id: 'paddle', name: 'Paddle-wheelers', kind: 'Paddle-wheeler · three deck', size: '46 m', sketch: 'paddlewheel', type: 'paddle', ph: true,
    hint: 'Out 11:00–20:00 · Zephyr Cove', can: 'Soak her: water over the lower deck, the horn, 4°', story: 'Three decks of dinner, and a wheel that never stops.' },
  { id: 'kayak', name: 'Kayak pairs', kind: 'Kayak', size: '3.4 m', sketch: 'kayak', type: 'kayak',
    hint: 'Out 09:00–19:45 · every start', can: 'Tip her over, or splash a guided group', story: 'Two paddles in step, until they are not.' },
  { id: 'sup', name: 'Paddleboards', kind: 'Stand-up paddleboard', size: '3.4 m', sketch: 'sup', type: 'sup',
    hint: 'Slow loops off the beaches · Ski Run, Tahoe City', can: 'Splash her: the paddler kneels, never in the water', story: 'One paddle, one pose, and a firm opinion about balance.' },
  { id: 'jetski', name: 'Jet skis', kind: 'Jet ski', size: '3.2 m', sketch: 'jetski', type: 'jetski', ph: true,
    hint: 'Out 09:00–18:00 · South Lake', can: 'Splash the rider (never in the water)', story: 'One hour on the hire sheet, all of it at full throttle.' },
]);
const DAYS = ['', 'JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
// 'YYYY-MM-DD' → { d: '4', m: 'JUL' } (null if it is not a date)
export function stampOf(day) {
  const m = /^\d{4}-(\d\d)-(\d\d)$/.exec(day ?? ''); if (!m || !DAYS[+m[1]]) return null;
  return { d: String(+m[2]), m: DAYS[+m[1]] };
}
// one entry's state in a save: 'met' (a wreck or a splash), 'seen' (marked or passed close, or always), else 'unseen'
export function stateOf(e, s) {
  const r = e.type ? s.byType?.[e.type] : null;
  if (r && (r.wrecked ?? 0) + (r.splashed ?? 0) > 0) return 'met';
  return e.always || (s.seen ?? []).includes(e.id) ? 'seen' : 'unseen';
}
const recordsOf = (r) => {
  const out = [];
  if (r.deepestM) out.push(`deepest from ${r.deepestM.toFixed(1)} m`);
  if (r.unseen) out.push(`${r.unseen} unseen`);
  if (r.fastestS != null) out.push(`fastest ${r.fastestS.toFixed(1)} s`);
  return out;
};
// the data a page draws: { id, name, kind, hint, state, can, story (seen and met only), count, records[], stamp, ph }
export function guideEntries(s, splash = (id) => false) {
  return ENTRIES.map((e) => {
    const state = stateOf(e, s), r = e.type ? s.byType?.[e.type] : null;
    const n = r ? (r.wrecked ?? 0) + (r.splashed ?? 0) : 0;
    return { id: e.id, name: e.name, kind: `${e.kind} · ${e.size}`, hint: e.hint, state, can: e.can, sketch: e.sketch, ph: !!e.ph,
      story: state === 'unseen' ? null : e.story,
      count: n ? `${n} ${splash(e.type) ? 'splashed' : 'wrecked'}` : null,
      records: n ? recordsOf(r) : [], stamp: n ? stampOf(r.first) : null, first: n ? r.first ?? null : null, soon: !e.type };
  });
}
// the player's two hooks (kept here, not in the player): a Sonar ping marks its finds; once a second, a boat within NEAR_SEEN_M is
// seen while she is at the surface. `bounty` may be null (no RPG) or a cheat view (its see() does nothing under the cheat)
export const markFound = (bounty, found) => { for (const m of found) { const k = SEEN_KIND[m.kind]; if (k) bounty?.see(k); } };
export function createSeenSweep(bounty) {
  let at = -9;
  return (clock, tessie, hidden, n, list) => {
    if (!bounty || clock - at < 1 || !tessie || hidden || !n) return;
    at = clock;
    for (const t of list()) { const k = SEEN_KIND[t.kind]; if (k && Math.hypot(t.x - n.x, t.z - n.z) <= NEAR_SEEN_M) bounty.see(k); }
  };
}
