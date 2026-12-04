// v2's keys and on-screen controls in one table: every key the v2 page acts on, read from its handlers, and the controls the Keys
// page's picture points at. The Keys page (Menu › Keys, ui/keysPage.js), the keys panel (ui/keyHelp.js, its rows by id: KEY_PANEL), the
// cockpit's pills (ui/controlTips.js) and the tests read it, so they say the same words. The LEAN set: a key stays only where a hand is already on the keyboard mid-manoeuvre. The handlers:
// sim/controls.js (A/D ←/→ the helm, W/S ↑/↓ both sheets; Pro only: R/F the jib's own sheet, Q/E, Z/X, Shift+Z/X the trims),
// ui/keys.js (C, Space, P, 1–5), ui/seamanship.js (I, + −, 0, J, Y, M), ui/captain.js (B), src/ui/home.js (Esc),
// engine/activitySwitch.js (T), cruise/index.js (Cruise's C, [ ], P), ui/keyHelp.js (H, a global of the focus stack).
// Off the keyboard, on the picture only: the round key, NAV, the winches, the switch panel and the throttle (KEY_SCREEN); a phone's
// flat controls (KEY_FLAT); the double-click mark (KEY_MARK). Obvious ways (drag to look, the wheel to zoom, the top bar) are not listed.
// A row: k the caps shown, codes the KeyboardEvent codes it stands for ('Shift+KeyZ' for a shifted one), alt more caps for the row's
// title (the arrows), v a short verb (plain words; only the Pro trims carry words.js glossary markup), g a plain note on the row's title.
// modes: where it acts ('sail' covers Regatta); pro: true only in Pro; act: the activity whose own number keys the row is
// (engine/activities.js keys): 1–5 belong to an activity, never to the whole page, and T to the switch alone.
import { KEY_PAN } from './chart/edgePan.js';
import { PILOT_LABEL as NAV } from './pilotLabel.js';   // the autopilot button's name

const SR = ['sail'], ALL = ['sail', 'cruise'];
// the cameras C steps through, by mode (the view row's title)
const CAMERAS = Object.freeze({ sail: ['Chase', 'Helm', 'Action'], cruise: ['Auto', 'Cinematic', 'Chase', 'Helm', 'Action'] });
const KEY_GROUPS = [
  { id: 'helm', title: 'Helm', rows: [
    { id: 'steer', k: ['A', 'D'], codes: ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'], alt: ['←', '→'], v: 'steer', g: `a hand on the helm lets ${NAV} go`, modes: SR },
    { id: 'tack', k: ['Space'], codes: ['Space'], v: 'tack or gybe', g: 'the round key: Tack upwind, Gybe downwind; Free out of irons, Refloat aground; again cancels', modes: SR },
    { id: 'points', k: ['1–5'], codes: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'], v: 'point of sail',
      g: '1 close-hauled, 2 beam reach, 3 broad reach, 4 heave to, 5 hold this wind angle', modes: SR, act: 'sail' },
  ] },
  { id: 'sails', title: 'Sails', rows: [
    { id: 'sheets', k: ['W', 'S'], codes: ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'], alt: ['↑', '↓'], v: 'both sails in, out', g: 'both sheets together', modes: SR },
    { id: 'furl', k: ['Y'], codes: ['KeyY'], v: 'sails up, down', modes: SR },
  ] },
  // Pro (the PRO lever): always shown, so a player sees what Pro adds; the header's PRO tag lights while it is on
  { id: 'pro', title: 'Pro trim', pro: true, note: 'Pro on: the PRO lever', rows: [
    { id: 'jib', k: ['R', 'F'], codes: ['KeyR', 'KeyF'], v: 'jib or gennaker in, out',
      g: 'Pro only: the jib alone, or the gennaker while it flies. Hold F 1 s at the jib\'s full ease to hoist the gennaker; hold R 1 s at its full trim to douse it', modes: SR, pro: true },
    { id: 'trav', k: ['Q', 'E'], codes: ['KeyQ', 'KeyE'], v: '{traveller} down, up', modes: SR, pro: true },
    { id: 'twist', k: ['Z', 'X'], codes: ['KeyZ', 'KeyX'], v: '{twist} open, closed', modes: SR, pro: true },
    { id: 'backstay', k: ['⇧Z', '⇧X'], codes: ['Shift+KeyZ', 'Shift+KeyX'], v: '{backstay} ease, on', modes: SR, pro: true },
  ] },
  { id: 'engine', title: 'Engine, moor', rows: [
    { id: 'engine', k: ['I'], codes: ['KeyI'], v: 'engine on, off', modes: SR },
    { id: 'throttle', k: ['+', '−'], codes: ['Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract'], v: 'ahead, astern', g: 'held: a notch every 0.3 s; out of neutral it starts the engine', modes: SR },
    { id: 'neutral', k: ['0'], codes: ['Digit0'], v: 'neutral', modes: SR },
    { id: 'anchor', k: ['J'], codes: ['KeyJ'], v: 'anchor down, up',
      g: 'at any speed: the crew sounds the bottom; a good spot, they stop her and let go; too deep or no room, the skipper says where', modes: SR },
    { id: 'moor', k: ['M'], codes: ['KeyM'], v: 'moor or let go',
      g: 'at any speed: a free mooring ball within about 60 m or a pier near, the crew slows her, brings her in and makes her fast; '
        + 'farther, the skipper names the nearest ball; a hand on the helm or the lever stops them', modes: SR },
  ] },
  { id: 'view', title: 'View', rows: [
    { id: 'view', k: ['C'], codes: ['KeyC'], v: 'next camera', cams: CAMERAS, modes: ALL },
    { id: 'photo', k: ['P'], codes: ['KeyP'], v: 'photo', g: 'a clean frame, no buttons, saved as a PNG', modes: ALL, feature: 'photo' },
    { id: 'bino', k: ['B'], codes: ['KeyB'], v: 'binoculars', g: 'up, and again down; the mouse aims, scroll zooms, a click sails there', modes: ALL },
  ] },
  // Cruise (the autopilot sails): its own two keys; the header's note says how to take the helm back
  { id: 'cruise', title: 'Cruise', note: 'any boat key takes the helm back', rows: [
    { id: 'c-play', k: ['['], codes: ['BracketLeft'], v: 'music pause, play', modes: ['cruise'] },
    { id: 'c-next', k: [']'], codes: ['BracketRight'], v: 'next piece', modes: ['cruise'] },
  ] },
];
// the two columns of the Sail tab
const KEY_COLUMNS = Object.freeze([['helm', 'sails', 'pro'], ['engine', 'view', 'cruise']]);
// the foot of both key tabs: the menu, then the activity switch where more than one activity is offered
const KEY_FOOT = [
  { id: 'menu', k: ['Esc'], codes: ['Escape'], v: 'menu', g: 'first it closes whatever is open on top; the menu and the chart are one screen', modes: ALL },
  { id: 'help', k: ['H'], codes: ['KeyH'], v: 'keys panel', g: 'opens or closes the keys on the right edge, over any card; or click its tab', modes: ALL },
];
// the activity switch (engine/activitySwitch.js): T, everywhere in play, and nothing else ever binds it
export const KEY_SWITCH = { id: 'switch', k: ['T'], codes: ['KeyT'], v: 'activity',
  g: 'a tap: back and forth between Sail and Tessie; hold T: the activity wheel', modes: ['sail', 'cruise', 'tessie'] };
// the map's own keys (ui/chart/edgePan.js KEY_PAN; ui/chart/liveChart.js + −) and the book's (ui/book.js BOOK_KEYS): the foot's quiet line
export const BOOK_KEYS = Object.freeze({ KeyA: 'ArrowLeft', KeyD: 'ArrowRight', KeyW: 'ArrowUp', KeyS: 'ArrowDown' });   // W A S D are the book's arrows
const KEY_MAP = { id: 'map', title: 'On the map', rows: [
  { id: 'map-move', k: ['W', 'A', 'S', 'D'], codes: Object.keys(KEY_PAN), v: 'move', modes: ['map'] },
  { id: 'map-zoom', k: ['+', '−'], codes: ['Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract'], v: 'zoom', modes: ['map'] },
] };
const bookCodes = (dir) => Object.entries(BOOK_KEYS).filter(([, a]) => dir.test(a)).flatMap(([k, a]) => [k, a]);
const KEY_BOOK = { id: 'book', title: 'In a book', rows: [
  { id: 'book-page', k: ['A', 'D'], codes: bookCodes(/Left|Right/), v: 'turn the page', modes: ['book'] },
  { id: 'book-tab', k: ['W', 'S'], codes: bookCodes(/Up|Down/), v: 'change tab', modes: ['book'] },
] };
// Play as Tessie (living/tessiePlayer.js TESSIE_KEYS): her own tab, only where feature('playTessie') is on; the boat's keys do
// nothing while you are her. T is the activity switch's, not hers. book: the line under her keys (her Book's tabs, ui/tessieLog.js)
export const KEY_TESSIE = { id: 'tessie', title: 'Tessie', book: 'Her dials open her Book: bounty, Boats, Skills.', rows: [
  { id: 't-swim', k: ['W', 'A', 'S', 'D'], codes: ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], alt: ['↑', '↓', '←', '→'], v: 'swim',
    g: 'about the camera: W away from it', modes: ['tessie'] },
  { id: 't-dash', k: ['1', '⇧'], codes: ['Digit1', 'ShiftLeft', 'ShiftRight'], v: 'dash', g: 'a burst of speed, then a cooldown', modes: ['tessie'], act: 'tessie' },
  { id: 't-bite', k: ['Space', 'click'], codes: ['Space'], v: 'bite', g: 'Space, or a left click on the water', modes: ['tessie'] },
  { id: 't-updown', k: ['E', 'Q'], codes: ['KeyE', 'KeyQ'], v: 'up, down', g: 'held', modes: ['tessie'] },
  { id: 't-view', k: ['C'], codes: ['KeyC'], v: 'first or third person', modes: ['tessie'] },
] };

// The keys panel (ui/keyHelp.js): per context, the rows it shows, each the Keys page's row by id (its caps and codes) with the panel's
// short word. gap: the 12 px group gap before it; lit: the moment that lights its cap ('bino' a landmark ahead, 'shore' the shore near);
// pro: a Pro row, shown whether Pro is on or not (its PRO tag lights while on); feature: shown only where that feature is on; 'mark':
// the double-click (KEY_MARK), the one mouse row. Nine rows at most. The contexts: the boat (Sail, a race too), the passenger (Cruise), Tessie, the menu's map, the binoculars, and any other card
// (Esc closes it; a book and Setup open over the live lake, where the panel steps out of the boat's way).
export const KEY_PANEL = Object.freeze({
  boat: [{ ref: 'sheets', word: 'sails' }, { ref: 'tack', word: 'tack' }, { ref: 'view', word: 'view' }, { ref: 'mark', word: 'target' },
    { ref: 'bino', word: 'binoculars', gap: true, lit: 'bino' }, { ref: 'engine', word: 'engine', lit: 'shore' }, { ref: 'anchor', word: 'anchor', lit: 'shore' }, { ref: 'moor', word: 'moor' },
    { ref: 'jib', word: 'jib', gap: true, pro: true }],
  passenger: [{ ref: 'steer', word: 'helm' }, { ref: 'view', word: 'view' }, { ref: 'mark', word: 'target' }, { ref: 'photo', word: 'photo', feature: 'photo' },
    { ref: 'c-play', word: 'music' }, { ref: 'c-next', word: 'next' }, { ref: 'bino', word: 'binoculars', gap: true }],
  tessie: [{ ref: 't-swim', word: 'swim' }, { ref: 't-bite', word: 'bite' }, { ref: 't-updown', word: 'up, down' }, { ref: 't-view', word: 'view' },
    { ref: 'switch', word: 'Halcyon', gap: true }],
  map: [{ ref: 'map-move', word: 'move' }, { ref: 'map-zoom', word: 'zoom' }, { ref: 'menu', word: 'close', gap: true }],
  bino: [{ ref: 'bino', word: 'lower' }, { ref: 'menu', word: 'close' }],
  dialog: [{ ref: 'menu', word: 'close' }],
});

// The picture (Keys › On screen): the desktop and tablet cockpit's five numbered controls. tip: the CONTROL_TIPS rows whose elements
// the dot marks (one box round them all), or sel: a selector of its own (the winches carry no pill); side: where the dot stands off
// the box (l left, r right, t above), so it never covers the control or a neighbour's dot; key: the key row whose caps a keyboard
// hand also sees; mouse / touch: the one line under the name for that hand.
export const KEY_SCREEN = Object.freeze([
  { n: 1, id: 'assist', side: 'l', tip: ['assist'], name: 'Round key', key: 'tack',
    mouse: 'Says what it will do: Tack, Gybe, Free, Refloat. Click it.', touch: 'Says what it will do: Tack, Gybe, Free, Refloat. Tap it.' },
  { n: 2, id: 'nav', side: 'r', tip: ['nav'], name: NAV, key: null, mouse: 'Holds her course, or sails to your mark.', touch: 'Holds her course, or sails to your mark.' },
  { n: 3, id: 'winch', side: 'r', at: 0.72, sel: '.lk-helm .pad.winch[data-w=main]', name: 'Winches', key: 'sheets',
    mouse: 'Drag down to pull in, up to ease. The jib\'s own winch trims the jib alone.', touch: 'Drag down to pull in, up to ease. The jib\'s own winch trims the jib alone.' },
  { n: 4, id: 'switches', side: 'r', gap: 10, tip: ['sails', 'moorSwitch', 'anchor', 'reef'], name: 'Switches', key: null, mouse: 'SAILS · MOOR · ANCHOR · REEF. Flip one to act.',
    touch: 'SAILS · MOOR · ANCHOR · REEF. Flip one to act.' },
  { n: 5, id: 'lever', side: 'l', tip: ['throttle'], name: 'Throttle', key: 'throttle', also: ['engine'],
    mouse: 'Push or pull. The button starts the engine.', touch: 'Slide it. The button starts the engine.' },
]);
// a phone's flat controls (ui/flat.js FLAT_TARGETS): four numbered controls, a finger only
export const KEY_FLAT = Object.freeze([
  { n: 1, id: 'flat-tack', side: 'r', tip: ['tack'], name: 'Round key', touch: 'Tack, Gybe, Free, Refloat. Tap it.' },
  { n: 2, id: 'flat-auto', side: 'l', tip: ['auto'], name: NAV, touch: 'Holds her course, or sails to your mark.' },
  { n: 3, id: 'flat-steer', side: 'r', tip: ['steer'], name: 'Steer ring', touch: 'Drag round the corner.' },
  { n: 4, id: 'flat-sheet', side: 'l', tip: ['sheet'], name: 'Sheet ring', touch: 'Drag up to pull in, down to ease. Under engine it is the throttle.' },
]);
// the double-click: the inset's caption, by hand, and its row on the keys panel (TARGET: a mouse cap "2×", no key code)
export const KEY_MARK = Object.freeze({ id: 'mark', k: ['2×'], codes: [], gesture: 'dblclick', mouse: `Double-click the water or the chart: a mark. ${NAV} sails there.`,
  touch: `Double-tap the water or the chart: a mark. ${NAV} sails there.` });
// the filled caps: the first keys a new sailor learns
export const ESSENTIAL_IDS = Object.freeze(['steer', 'sheets', 'tack', 'menu']);

// the Keys page's table for this device: the activity switch and Tessie's tab only where she is playable (src/core/features.js playTessie)
export const keyTable = ({ tessie = false } = {}) => ({ groups: KEY_GROUPS, columns: KEY_COLUMNS, foot: tessie ? [...KEY_FOOT, KEY_SWITCH] : KEY_FOOT,
  quiet: [KEY_MAP, KEY_BOOK], tessie: tessie ? KEY_TESSIE : null });
// every key the boat's page binds, as listed (the keys-help test holds it to the handlers)
export const KEY_ROWS = [...KEY_GROUPS.flatMap((g) => g.rows), ...KEY_FOOT];
// every row any table can show (the reserved-key test reads it)
export const ALL_KEY_ROWS = [...KEY_ROWS, KEY_SWITCH, ...KEY_TESSIE.rows, ...KEY_MAP.rows, ...KEY_BOOK.rows];
// one lookup over every key row and every picture callout; an unknown id throws (a stale reader)
const BY_ID = new Map();
for (const r of [...ALL_KEY_ROWS, ...KEY_SCREEN, ...KEY_FLAT, KEY_MARK]) { if (BY_ID.has(r.id)) throw new Error(`keyMap: '${r.id}' twice`); BY_ID.set(r.id, r); }
export function rowById(id) {
  const r = BY_ID.get(id);
  if (!r) throw new Error(`keyMap: no row '${id}'`);
  return r;
}
