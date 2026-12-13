// v2's activity table: one row per thing the player can be on the lake, built like the mode table (engine/modes.js). Sail is a row
// with no chunk (the page itself); Tessie, the lake monster, is a row whose player is its own lazy chunk (living/tessiePlay.js): it
// is fetched only when she is picked (T, the menu's Dive in, the chart's Be Tessie), never by the first paint, Sail or a phone.
// The glider is a third row built like hers (living/gliderPlay.js), listed only where its policy is on.
// Everything that lists or tells the activities apart reads this table: the activity switch (engine/activitySwitch.js: T and the
// number keys while T is held), the Keys page (ui/keyMap.js keyTable), the chart's lenses (lensOf), the per-device list (listed).
//   id        stable: flags, storage and tests use it
//   label     the button's word; sub: its italic line on the menu card's legend; glyph: its 24 px mark (ui/activityMarks.js: the top bar,
//             the wheel, and the legend's fallback for a row with no engraved vignette in ui/activityArt.js)
//   caption   the menu card's one line while it is picked (the slot Sail's sub-modes take; the glider's slot shows its crafts, ui/chart/
//             panelPlan.js CRAFTS, and its caption is their group's description); go: the go button's word (Set sail, Dive in)
//   art       optional { fine, bold }: the row's own engraved vignette markup (ui/activityArt.js's frame); a row without it and without
//             an entry in ui/activityArt.js ART shows its glyph in the cartouche
// The table's order is each activity's fixed slot: the card, the wheel and the number keys list them in it, and a new row is appended,
// never inserted, so nothing a player knows moves.
//   feature   a src/core/features.js policy name, or null (every device). Off: the row is not listed and its chunk never fetched
//   chunk     () → the activity's chunk (a dynamic import); null for Sail
//   played    the played seam's id while it is active (engine/player.js: 'boat' is the boat)
//   keys      the number keys 1–5 without T held: { Digit1: action id, … } (the activity's own; T is the switch's alone; Sail has none)
//   dials     the two top-corner dials (ui/activityDials.js): { left, right } words of what each shows
//   chart     the chart's lens for it (the chart reads lensOf(id))
//   modes     the mode-table rows it runs (sub-modes); under: the mode that runs under it
//   pipes     pipeline groups only it needs
//   home      true: the activity a page starts in and a race returns to
//   veiled    true: its entry is a cut under the veil, lowered over the scene and the HUD at the pick, before its chunk loads, and lifted
//             by its played thing on its first frame (engine/activitySwitch.js), so nothing of the boat shows while it loads
import { loadAirPack } from '../living/airPack.js';   // the glider's chunk: the air pack, its import retried on a dropped line

const ROWS = [
  { id: 'sail', label: 'Sail', sub: 'a 28 ft sloop', glyph: 'vessel', go: 'Set sail', feature: null, chunk: null, played: 'boat',
    dials: { left: 'chart', right: 'coach' }, chart: 'sail', modes: ['sail', 'cruise', 'regatta'], pipes: [], home: true },
  { id: 'tessie', label: 'Tessie', sub: 'the lake monster', caption: 'Swims in water 10\u00a0m deep or more.', glyph: 'tessie', go: 'Dive in', feature: 'playTessie', chunk: () => import('../living/tessiePlay.js'), played: 'tessie',
    keys: { Digit1: 'dash', Digit2: 'sonar', Digit3: 'lure', Digit4: 'nimble', Digit5: 'pounce' },   // her skills' slots (sim/tessieSkills.js)
    dials: { left: 'sonar', right: 'depth' }, chart: 'tessie', modes: [], under: 'sail', pipes: [] },
  { id: 'glider', label: 'Glider', sub: 'silent flight over the lake', caption: 'Launches over the hills near your start.', glyph: 'glider', go: 'Launch', feature: 'playGlider', chunk: () => loadAirPack(), played: 'glider',
    dials: { left: 'chart', right: null }, chart: 'glider', modes: [], under: 'sail', pipes: ['glider'], veiled: true },
];
const KEYS = new Set(['id', 'label', 'sub', 'caption', 'art', 'glyph', 'go', 'feature', 'chunk', 'played', 'keys', 'dials', 'chart', 'modes', 'under', 'pipes', 'home', 'veiled']);
export const NUMBER_KEYS = Object.freeze(['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5']);
export const SWITCH_KEY = 'KeyT';   // the activity switch's key: reserved, nothing else binds it (v2/tests/activity-keys.test.mjs)

// throws on a malformed row (an unknown key, a key map off 1–5 or on T, a duplicate id or played id)
export function checkActivity(r, rows = ACTS) {
  const where = `v2 activity row ${JSON.stringify(r?.id)}`;
  if (!r || typeof r.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(r.id)) throw new Error(`${where}: id must be a lower-case word`);
  for (const k of Object.keys(r)) if (!KEYS.has(k)) throw new Error(`${where}: unknown key '${k}'`);
  if (rows.some((x) => x !== r && x.id === r.id)) throw new Error(`${where}: duplicate id`);
  if (rows.some((x) => x !== r && x.played === r.played)) throw new Error(`${where}: played id '${r.played}' taken`);
  if (typeof r.label !== 'string' || !r.label) throw new Error(`${where}: a label`);
  if (typeof r.played !== 'string') throw new Error(`${where}: a played id`);
  if (r.chunk != null && typeof r.chunk !== 'function') throw new Error(`${where}: chunk must be a function`);
  if (r.feature != null && typeof r.feature !== 'string') throw new Error(`${where}: feature must be a policy name or null`);
  for (const k of Object.keys(r.keys ?? {})) if (!NUMBER_KEYS.includes(k)) throw new Error(`${where}: its own keys are 1–5 only (${k}; T is the switch's)`);
  if (!Array.isArray(r.pipes) || !Array.isArray(r.modes)) throw new Error(`${where}: pipes and modes must be lists`);
  return r;
}
const ACTS = [];
for (const r of ROWS) { const j = { keys: {}, dials: null, chart: null, modes: [], pipes: [], ...r }; ACTS.push(checkActivity(j, [...ACTS, j])); }

// a new row at run time (a test's fake activity): the readers list it, unedited
export function addActivity(row) { const r = { keys: {}, dials: null, chart: null, modes: [], pipes: [], ...row }; checkActivity(r, [...ACTS, r]); ACTS.push(r); return r; }

export const activityRows = () => ACTS;
export const activityRow = (id) => ACTS.find((r) => r.id === id) ?? null;
export const homeActivity = () => ACTS.find((r) => r.home);
export const activityOfPlayed = (played) => ACTS.find((r) => r.played === played) ?? homeActivity();
// the mode a mode-table row belongs to: Regatta and Cruise are Sail's
export const activityOf = (modeId) => ACTS.find((r) => r.modes.includes(modeId)) ?? homeActivity();
// the activities this device offers, in the table's order (the number key while T is held is the place in this list + 1). feature: the
// page's src/core/features.js reader; a phone lists Sail alone (playTessie is off there: no Tessie code is fetched)
export const listed = (feature) => ACTS.filter((r) => r.feature == null || !!feature?.(r.feature)?.on);
// the chart's lens for an activity (an unknown id: Sail's)
export const lensOf = (id) => (activityRow(id) ?? homeActivity()).chart;
