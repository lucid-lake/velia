// v2's keys and on-screen controls in one table: every key the v2 page acts on, read from its handlers, and the controls the Keys
// page's picture points at. The Keys page (Menu › Keys, ui/keysPage.js), the keys panel (ui/keyHelp.js, its rows by id: KEY_PANEL), the
// cockpit's pills (ui/controlTips.js), the first sail's lines (ui/firstHints.js) and the tests read it, so they say the same words. The
// LEAN set: a key stays only where a hand is already on the keyboard mid-manoeuvre. Every key works with PRO on or off: PRO shows the
// PRO recess and its dial, nothing more. The handlers:
// sim/controls.js (A/D ←/→ the helm, W/S ↑/↓ the main's sheet; R/F the jib's own sheet, Shift+R/F the jib lead, Q/E, Z/X, Shift+Z/X the
// trims), ui/keys.js (C, Space, N, P), ui/seamanship.js (I, + −, J, Y, M), ui/captain.js (B), src/ui/home.js (Esc),
// engine/activitySwitch.js (T), cruise/index.js (Cruise's C, [ ], P), ui/keyHelp.js (H, a global of the focus stack).
// Off the keyboard, on the picture only: the round key, NAV, the winches, the switch panel, the throttle, the PRO recess and the
// binoculars (KEY_SCREEN); a phone's flat controls (KEY_FLAT); the double-click target (KEY_MARK). Obvious ways (drag to look, the wheel
// to zoom, the top bar) are not listed.
// A row: k the caps shown, codes the KeyboardEvent codes it stands for ('Shift+KeyZ' for a shifted one; the arrows ride with W A S D),
// v a short verb (plain words; only the trims carry words.js glossary markup), g a quiet line under the row on the Keys page (only what
// a player would not guess). modes: where it acts ('sail' covers Regatta); act: the activity whose own number keys the
// row is (engine/activities.js keys): her number keys belong to Tessie, never to the whole page, and T to the switch alone.
import { KEY_PAN, KEY_ZOOM } from './chart/edgePan.js';
import { PILOT_LABEL as NAV } from './pilotLabel.js';   // the autopilot button's name

const SR = ['sail'], ALL = ['sail', 'cruise'];
const KEY_GROUPS = [
  { id: 'helm', title: 'Helm', rows: [
    { id: 'steer', k: ['A', 'D'], codes: ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'], v: 'steer', modes: SR },
    { id: 'tack', k: ['Space'], codes: ['Space'], v: 'tack or gybe', g: 'again cancels', modes: SR },
    { id: 'nav', k: ['N'], codes: ['KeyN'], v: `${NAV} on, off`, modes: SR },
  ] },
  { id: 'sails', title: 'Sails', rows: [
    { id: 'main', k: ['W', 'S'], codes: ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'], v: 'main in, out', modes: SR },
    { id: 'jib', k: ['R', 'F'], codes: ['KeyR', 'KeyF'], v: 'jib in, out', g: 'hold F eased out: gennaker', modes: SR },
    { id: 'furl', k: ['Y'], codes: ['KeyY'], v: 'sails up, down', modes: SR },
  ] },
  // the trims of the PRO recess: the keys work with PRO off too; the keys panel lists them while PRO is on
  { id: 'pro', title: 'PRO', rows: [
    { id: 'trav', k: ['Q', 'E'], codes: ['KeyQ', 'KeyE'], v: '{traveller} down, up', modes: SR },
    { id: 'twist', k: ['Z', 'X'], codes: ['KeyZ', 'KeyX'], v: '{twist} open, closed', modes: SR },
    { id: 'backstay', k: ['⇧Z', '⇧X'], codes: ['Shift+KeyZ', 'Shift+KeyX'], v: '{backstay} ease, on', modes: SR },
    { id: 'lead', k: ['⇧R', '⇧F'], codes: ['Shift+KeyR', 'Shift+KeyF'], v: '{jib-lead} fore, aft', modes: SR },
  ] },
  { id: 'engine', title: 'Engine, moor', rows: [
    { id: 'engine', k: ['I'], codes: ['KeyI'], v: 'engine on, off', modes: SR },
    { id: 'throttle', k: ['+', '−'], codes: ['Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract'], v: 'ahead, astern', modes: SR },
    { id: 'anchor', k: ['J'], codes: ['KeyJ'], v: 'anchor down, up', modes: SR },
    { id: 'moor', k: ['M'], codes: ['KeyM'], v: 'moor, let go', g: 'the crew brings her in', modes: SR },
  ] },
  { id: 'view', title: 'View', rows: [
    { id: 'view', k: ['C'], codes: ['KeyC'], v: 'next camera', modes: ALL },
    { id: 'photo', k: ['P'], codes: ['KeyP'], v: 'photo', modes: ALL, feature: 'photo' },
    { id: 'bino', k: ['B'], codes: ['KeyB'], v: 'binoculars', modes: ALL },
  ] },
  // Cruise (the autopilot sails): its own two keys; the header's line says how to take the helm back
  { id: 'cruise', title: 'Cruise', note: 'a boat key takes the helm', rows: [
    { id: 'c-play', k: ['['], codes: ['BracketLeft'], v: 'music pause, play', modes: ['cruise'] },
    { id: 'c-next', k: [']'], codes: ['BracketRight'], v: 'next piece', modes: ['cruise'] },
  ] },
];
// the two columns of the Sail tab
const KEY_COLUMNS = Object.freeze([['helm', 'sails', 'pro'], ['engine', 'view', 'cruise']]);
// the foot of both key tabs: the menu, then the activity switch where more than one activity is offered
const KEY_FOOT = [
  { id: 'menu', k: ['Esc'], codes: ['Escape'], v: 'menu and chart', modes: ALL },
  { id: 'help', k: ['H'], codes: ['KeyH'], v: 'keys panel', modes: ALL },
];
// the activity switch (engine/activitySwitch.js): T, everywhere in play, and nothing else ever binds it
export const KEY_SWITCH = { id: 'switch', k: ['T'], codes: ['KeyT'], v: 'activity, hold: wheel', modes: ['sail', 'cruise', 'tessie', 'glider'] };
// the map's own keys (ui/chart/edgePan.js KEY_PAN and KEY_ZOOM, the map layer's) and the book's (ui/book.js BOOK_KEYS): the foot's quiet line
export const BOOK_KEYS = Object.freeze({ KeyA: 'ArrowLeft', KeyD: 'ArrowRight', KeyW: 'ArrowUp', KeyS: 'ArrowDown' });   // W A S D are the book's arrows
const KEY_MAP = { id: 'map', title: 'On the map', rows: [
  { id: 'map-move', k: ['W', 'A', 'S', 'D'], codes: Object.keys(KEY_PAN), v: 'move', modes: ['map'] },
  { id: 'map-zoom', k: ['+', '−'], codes: Object.keys(KEY_ZOOM), v: 'zoom', modes: ['map'] },
] };
const bookCodes = (dir) => Object.entries(BOOK_KEYS).filter(([, a]) => dir.test(a)).flatMap(([k, a]) => [k, a]);
const KEY_BOOK = { id: 'book', title: 'In a book', rows: [
  { id: 'book-page', k: ['A', 'D'], codes: bookCodes(/Left|Right/), v: 'turn the page', modes: ['book'] },
  { id: 'book-tab', k: ['W', 'S'], codes: bookCodes(/Up|Down/), v: 'change tab', modes: ['book'] },
] };
// Play as Tessie (living/tessiePlayer.js TESSIE_KEYS): her own tab, only where feature('playTessie') is on; the boat's keys do
// nothing while you are her. T is the activity switch's, not hers. book: the line under her keys (her Book's tabs, ui/tessieLog.js)
export const KEY_TESSIE = { id: 'tessie', title: 'Tessie', book: 'Her dials open her Book: bounty, Boats, Skills.', rows: [
  { id: 't-swim', k: ['W', 'A', 'S', 'D'], codes: ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], v: 'swim', g: 'W away from the camera', modes: ['tessie'] },
  { id: 't-dash', k: ['1', '⇧'], codes: ['Digit1', 'ShiftLeft', 'ShiftRight'], v: 'dash', modes: ['tessie'], act: 'tessie' },
  { id: 't-bite', k: ['Space'], codes: ['Space'], v: 'bite', g: 'or a left click on the water', modes: ['tessie'] },
  { id: 't-updown', k: ['E', 'Q'], codes: ['KeyE', 'KeyQ'], v: 'up, down', modes: ['tessie'] },
  { id: 't-view', k: ['C'], codes: ['KeyC'], v: 'first or third person', modes: ['tessie'] },
] };
// The glider (living/gliderPlayer.js GLIDER_KEYS; its key ramp sim/gliderInput.js): its own tab, only where feature('playGlider') is on.
// The boat's keys do nothing while you fly; T is the switch's. W and S point the nose (sim/glider/glide.js), Space is the craft's own
// way down (glide.js DESCENT). The quiet lines are the things a player would not guess: the wing levels when let go, S flares near the
// ground, W with a full bank is the spiral, R tries again after a crash. touch: a
// finger's way (a tablet: the flying finger, feature gliderTouch); pad: a gamepad's
export const KEY_GLIDER = { id: 'glider', title: 'Glider',
  touch: 'A finger on the right half flies: sideways banks, up dives, down climbs and flares near the ground. A second finger comes down (airbrakes, drogue, big ears). A drag on the left looks.',
  pad: 'Left stick flies, left trigger comes down (airbrakes, drogue, big ears), right stick looks, Y the camera, A tries again after a crash, B skips its replay, d-pad up the activity.', rows: [
  { id: 'g-bank', k: ['A', 'D'], codes: ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'], v: 'bank', g: 'let go and the wing levels; with W held: the spiral', modes: ['glider'] },
  { id: 'g-pitch', k: ['W', 'S'], codes: ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'], v: 'dive, climb', g: 'a dive buys speed, a climb spends it; near the ground, S flares', modes: ['glider'] },
  { id: 'g-brake', k: ['Space'], codes: ['Space'], v: 'come down', g: 'the sailplane\'s airbrakes, the hang glider\'s drogue, the paraglider\'s big ears', modes: ['glider'] },
  { id: 'g-view', k: ['C'], codes: ['KeyC'], v: 'next camera', modes: ['glider'] },
  { id: 'g-smoke', k: ['G'], codes: ['KeyG'], v: 'wingtip smoke', g: 'or the craft menu\'s row; off until you turn it on; your pick is kept', modes: ['glider'] },
  { id: 'g-again', k: ['R'], codes: ['KeyR'], v: 'try again', g: 'after a crash: back 5 s, on the same line', modes: ['glider'] },
] };

// The keys panel (ui/keyHelp.js): per context, the rows it shows, each the Keys page's row by id (its caps and codes) with the panel's
// short word. gap: the group gap before it; lit: the moment that lights its cap ('shore' the shore near);
// pro: true listed only while PRO is on (the key works either way), false only while it is off; craft: listed only while that glider
// craft is flown (the Space row names each craft's own way down); feature: shown only where that feature is on; 'mark': the double-click
// (KEY_MARK), the one mouse row; tip: a line of help with no key (the glider's: how to read its flight dial, ui/aircraftDial.js).
// HELP.maxRows at most (keyHelp.js throws past it). The contexts: the boat (Sail, a race too), the passenger (Cruise), Tessie, the
// glider, the menu's map, the binoculars, and any other card. No row says Esc closes: every card closes on Esc, so a card with no keys of
// its own has no rows and the panel steps out of its way (a book and Setup open over the live lake).
// The boat's panel: STEER first; no BINOCULARS row (B works, on the Keys page), so the rows fit.
export const KEY_PANEL = Object.freeze({
  boat: [{ ref: 'steer', word: 'steer' }, { ref: 'main', word: 'main' }, { ref: 'jib', word: 'jib' }, { ref: 'furl', word: 'sails up' }, { ref: 'tack', word: 'tack/gybe' }, { ref: 'view', word: 'view' },
    { ref: 'throttle', word: 'throttle', gap: true }, { ref: 'nav', word: 'nav' }, { ref: 'anchor', word: 'anchor', lit: 'shore' },
    { ref: 'moor', word: 'moor', lit: 'shore' }, { ref: 'mark', word: 'target' },
    { ref: 'trav', word: 'traveller', gap: true, pro: true }, { ref: 'twist', word: 'twist', pro: true }, { ref: 'backstay', word: 'backstay', pro: true }, { ref: 'lead', word: 'jib lead', pro: true }],
  passenger: [{ ref: 'steer', word: 'helm' }, { ref: 'view', word: 'view' }, { ref: 'mark', word: 'target' }, { ref: 'photo', word: 'photo', feature: 'photo' },
    { ref: 'c-play', word: 'music' }, { ref: 'c-next', word: 'next' }, { ref: 'bino', word: 'binoculars', gap: true }],
  tessie: [{ ref: 't-swim', word: 'swim' }, { ref: 't-dash', word: 'dash' }, { ref: 't-bite', word: 'bite' }, { ref: 't-updown', word: 'up, down' }, { ref: 't-view', word: 'view' },
    { ref: 'switch', word: 'back to the boat', gap: true }],
  glider: [{ ref: 'g-bank', word: 'bank' }, { ref: 'g-pitch', word: 'dive, climb' },
    { ref: 'g-brake', word: 'airbrakes', craft: 'sailplane' }, { ref: 'g-brake', word: 'drogue', craft: 'hang' }, { ref: 'g-brake', word: 'big ears', craft: 'para' },
    { ref: 'g-view', word: 'view' }, { ref: 'g-smoke', word: 'smoke' }, { ref: 'g-again', word: 'try again' }, { ref: 'switch', word: 'back to the boat', gap: true },
    { tip: 'Climb in amber: you are in lift. Circle in it.', gap: true }, { tip: 'Keep the speed needle on the solid arc.' },
    { tip: 'Land into the wind, on a beach or a field.' }],
  map: [{ ref: 'map-move', word: 'move' }, { ref: 'map-zoom', word: 'zoom' }],
  bino: [{ ref: 'bino', word: 'lower' }],
  dialog: [],
});

// The picture (Keys › On screen): the desktop and tablet cockpit's numbered controls (one page for both: a tablet runs the desktop's cockpit). tip: the CONTROL_TIPS rows whose elements the dot
// marks (one box round them all), or sel: a selector of its own; side: where the dot stands off the box (l left, r right, t above), so it
// never covers the control or a neighbour's dot; key: the key row whose caps a keyboard hand also sees, also: more rows' caps after
// them; mouse: the one line under the name (tap: a finger's, on a tablet, where it differs); keysOnly: shown only where the binoculars are (a finger-only tablet has none). One drag direction: down
// pulls a sheet in, here and on a phone.
export const KEY_SCREEN = Object.freeze([
  { n: 1, id: 'assist', side: 'l', tip: ['assist'], name: 'Round key', key: 'tack',
    mouse: 'Says what it will do: Tack, Gybe, Free, Refloat. Click it.', tap: 'Says what it will do: Tack, Gybe, Free, Refloat. Tap it.' },
  { n: 2, id: 'pilot', side: 'r', tip: ['nav'], name: NAV, key: 'nav', mouse: 'Holds her course, or sails to your target.' },
  { n: 3, id: 'winch', side: 'r', at: 0.72, sel: '.lk-helm .pad.winch[data-w=main]', name: 'Winches', key: 'main', also: ['jib'],
    mouse: 'MAIN, JIB. Drag down to pull in.' },
  { n: 4, id: 'switches', side: 't', at: 0.2, tip: ['sails', 'moorSwitch', 'anchor', 'reef'], name: 'Switches', key: 'furl', also: ['moor', 'anchor'],
    mouse: 'SAILS, MOOR, ANCHOR flip. REEF: push.' },
  { n: 5, id: 'lever', side: 'l', tip: ['throttle'], name: 'Throttle', key: 'throttle', mouse: 'Push or pull.' },
  { n: 6, id: 'pro', side: 't', at: 0.12, tip: ['pro'], name: 'PRO', key: null,
    mouse: 'Shows the trims. Their keys work with it off.', tap: 'Shows the trims: traveller, twist, backstay, jib lead.' },
  { n: 7, id: 'binos', side: 't', tip: ['binoculars'], name: 'Binoculars', key: 'bino', mouse: 'Up, and again down.', keysOnly: true },   // keysOnly: a finger has no binoculars (src/core/features.js)
]);
// a phone's flat controls (ui/flat.js FLAT_TARGETS): five numbered controls, a finger only
export const KEY_FLAT = Object.freeze([
  { n: 1, id: 'flat-tack', side: 'r', tip: ['tack'], name: 'Round key', touch: 'Tack, Gybe, Free, Refloat. Tap it.' },
  { n: 2, id: 'flat-auto', side: 'l', tip: ['auto'], name: NAV, touch: 'Holds her course, or sails to a target.' },
  { n: 3, id: 'flat-steer', side: 'r', tip: ['steer'], name: 'Steer ring', touch: 'Drag round the corner.' },
  { n: 4, id: 'flat-sheet', side: 'l', tip: ['sheet'], name: 'Sheet ring', touch: 'Drag down to pull in. Under engine: the throttle.' },
  { n: 5, id: 'flat-more', side: 'l', tip: ['more'], name: 'More', touch: 'Sails, engine, anchor, PRO.' },
]);
// the double-click: the inset's caption, by hand, and its row on the keys panel (TARGET: a mouse cap "2×", no key code)
export const KEY_MARK = Object.freeze({ id: 'mark', k: ['2×'], codes: [], gesture: 'dblclick', mouse: `Double-click the water or the chart: a target. ${NAV} sails there.`,
  touch: `Double-tap the water or the chart: a target. ${NAV} sails there.` });
// the filled caps: the first keys a new sailor learns
export const ESSENTIAL_IDS = Object.freeze(['steer', 'main', 'tack', 'menu']);

// the Keys page's table for this device: Tessie's and the glider's tabs only where each is playable (src/core/features.js playTessie,
// playGlider), and the activity switch where either is
export const keyTable = ({ tessie = false, glider = false } = {}) => ({ groups: KEY_GROUPS, columns: KEY_COLUMNS, foot: tessie || glider ? [...KEY_FOOT, KEY_SWITCH] : KEY_FOOT,
  quiet: [KEY_MAP, KEY_BOOK], tessie: tessie ? KEY_TESSIE : null, glider: glider ? KEY_GLIDER : null });
// every key the boat's page binds, as listed (the keys-help test holds it to the handlers)
export const KEY_ROWS = [...KEY_GROUPS.flatMap((g) => g.rows), ...KEY_FOOT];
// every row any table can show, the double-click target too (the reserved-key test reads it)
export const ALL_KEY_ROWS = [...KEY_ROWS, KEY_SWITCH, ...KEY_TESSIE.rows, ...KEY_GLIDER.rows, ...KEY_MAP.rows, ...KEY_BOOK.rows, KEY_MARK];
// the top bar's "(K)" in a mode (src/ui/viewSwitch.js keyCap): a cap a row binds there, else '' (no label names a key nothing acts on)
export function barCap(mode) {
  const caps = new Set(KEY_ROWS.filter((r) => r.modes.includes(mode)).flatMap((r) => r.k));
  return (k) => (caps.has(k) ? k : '');
}
// one lookup over every key row and every picture callout; an unknown id throws (a stale reader)
const BY_ID = new Map();
for (const r of [...ALL_KEY_ROWS, ...KEY_SCREEN, ...KEY_FLAT]) { if (BY_ID.has(r.id)) throw new Error(`keyMap: '${r.id}' twice`); BY_ID.set(r.id, r); }
export function rowById(id) {
  const r = BY_ID.get(id);
  if (!r) throw new Error(`keyMap: no row '${id}'`);
  return r;
}
