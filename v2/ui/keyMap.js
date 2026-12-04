// v2's desktop keys in one table: every key the v2 page acts on, read from its handlers, so the Keys page (Menu › Keys,
// front.js keysPageHtml) and the key legend say the same thing and say all of it. The LEAN set: a key stays only where a hand is
// already on the keyboard and a trip to the mouse would lose the moment. The handlers: sim/controls.js (A/D ←/→ the helm, W/S ↑/↓
// both sheets; Pro only: R/F the jib's own sheet, Q/E, Z/X, Shift+Z/X the trims), ui/keys.js (C, Space, P, 1–5), ui/seamanship.js
// (I, + −, 0, J, Y, M), ui/captain.js (B), src/ui/calmHud.js (H: a tap folds the cockpit), src/ui/home.js (Esc), cruise/index.js
// (Cruise's C, Shift+C, [ ], P); P is Photo in Sail too (ui/keys.js; src/sail/keys.js CRUISE_KEYMAP carries it).
// Off the keyboard, on screen only: the jib's own sheet in basic (its winch), the chart (Menu on the top bar, the chart dial), L (the
// logbook), O (VHF), sound, ` (the top bar's Cruise ⇄ Sail), the wind level (the Conditions sheet; 1–5 are Sail's points of sail),
// K (REEF), WING (Pro); no key for the gennaker (the crew flies it; Pro's R/F trim it), none for a gybe alone (Space is the round key:
// the tack upwind, the gybe downwind). The AUTO button has no key (ui/autopilot.js); a steering key takes the helm back from it.
// A row: k the caps shown, codes the KeyboardEvent codes it stands for ('Shift+KeyC' for a shifted one), v a short verb
// (words.js markup glosses on hover), g a note on the row's title, a the mouse or touch way (the Mouse, touch tab).
// modes: where it acts ('sail' covers Regatta: a race is Sail's page); pro: true only in Pro, false only without; act: the activity whose
// own number keys the row is (engine/activities.js keys): 1–5 belong to an activity, never to the whole page, and T to the switch alone.
import { PILOT_LABEL } from './pilotLabel.js';   // the autopilot button's name (NAV)

const SR = ['sail'], ALL = ['sail', 'cruise'];
const KEY_GROUPS = [
  { id: 'helm', title: 'Helm', rows: [
    { id: 'steer', k: ['A', 'D'], codes: ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight'], alt: ['←', '→'], v: 'steer', g: `a hand on the helm lets ${PILOT_LABEL} go`, a: 'drag or scroll the wheel', modes: SR },
    { id: 'tack', k: ['Space'], codes: ['Space'], v: 'tack or gybe', g: 'the round key: the whole manoeuvre for you by her point of sail, Tack upwind, Gybe downwind (nothing on a beam reach); Free out of irons, Refloat aground; again cancels', a: 'the round key on the wheel\'s hub', modes: SR },
    { id: 'points', k: ['1–5'], codes: ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'], v: 'point of sail', g: '1 close-hauled, 2 beam reach, 3 broad reach, 4 heave to, 5 hold this wind angle; on the tack she is on, following the shifts; a hand on the helm takes over', modes: SR, act: 'sail' },
    { id: 'auto', k: ['click'], codes: [], v: PILOT_LABEL, g: 'the crescent beside the round key holds her course, or sails to a mark set; no key', a: `the ${PILOT_LABEL} crescent`, modes: SR },
  ] },
  { id: 'sails', title: 'Sails', rows: [
    { id: 'sheets', k: ['W', 'S'], codes: ['KeyW', 'KeyS', 'ArrowUp', 'ArrowDown'], alt: ['↑', '↓'], v: 'both sails in, out', g: 'trim: both sheets together', a: 'drag a {winch}', modes: SR },
    { id: 'furl', k: ['Y'], codes: ['KeyY'], v: 'sails up, down', modes: SR },
  ] },
  { id: 'engine', title: 'Engine, anchor, moor', rows: [
    { id: 'engine', k: ['I'], codes: ['KeyI'], v: 'engine on, off', modes: SR },
    { id: 'throttle', k: ['+', '−'], codes: ['Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract'], v: 'ahead, {astern|astern|back}', g: 'held: a notch every 0.3 s; out of neutral it starts the engine', a: 'the throttle lever', modes: SR },
    { id: 'neutral', k: ['0'], codes: ['Digit0'], v: 'neutral', modes: SR },
    { id: 'anchor', k: ['J'], codes: ['KeyJ'], v: '{anchor} down, up', g: 'at any speed: the crew looks at the bottom; a good spot, they stop her and let go; too deep or no room, the skipper says where', modes: SR },
    { id: 'moor', k: ['M'], codes: ['KeyM'], v: 'moor, let go', g: 'at any speed: the crew looks round; a free ball in sight within about 60 m or a pier near, they slow her, bring her in and make her fast; farther, the skipper names the nearest ball; a hand on the helm or the lever stops them; moored, again lets go', a: 'the MOOR switch; a phone\'s MOOR button', modes: SR },
  ] },
  { id: 'view', title: 'View', rows: [
    { id: 'view', k: ['C'], codes: ['KeyC'], v: 'next camera', g: 'Chase, {helm|Helm|wheel}, Action in turn', a: 'the camera on the top bar', modes: SR },
    { id: 'photo', k: ['P'], codes: ['KeyP'], v: 'photo', g: 'a clean frame, no buttons, saved as a PNG; a phone has no Photo', a: 'Photo on the top bar, after Full', modes: SR },
    { id: 'bino', k: ['B'], codes: ['KeyB'], v: 'binoculars', g: 'up, and again down; the mouse aims, scroll zooms, a click sails there, a right-click removes the mark', a: 'drag aims, pinch zooms, tap sails there', modes: ALL },
    { id: 'fold', k: ['H'], codes: ['KeyH'], v: 'cockpit down, up', g: 'a tap', modes: SR },
  ] },
];
// the foot of the Keys tab: the menu
const KEY_FOOT = [
  { id: 'menu', k: ['Esc'], codes: ['Escape'], v: 'menu and chart, as you left it; in the menu, back to the lake', g: 'first it closes whatever is open on top; the menu and the chart are one screen (on the map W A S D and the arrows move it)', a: 'Menu on the top bar, or the chart dial', modes: ALL },
];
// Pro (Setup › Sail › Pro, or the PRO button): the trims the crew keeps in basic, and the jib's own sheet (basic: its winch)
export const KEY_PRO = { id: 'pro', title: 'Pro trim', rows: [
  { id: 'jib', k: ['R', 'F'], codes: ['KeyR', 'KeyF'], v: '{jib} or {gennaker} in, out', g: 'Pro only: the jib alone, or the gennaker while it flies. Hold F 1 s at the jib\'s full ease (wind behind 80°) to hoist the gennaker; hold R 1 s at its full trim to douse it. In basic the jib\'s own winch; the jib lead is the PRO panel\'s slider', modes: SR, pro: true },
  { id: 'trav', k: ['Q', 'E'], codes: ['KeyQ', 'KeyE'], v: '{traveller} down, up', modes: SR, pro: true },
  { id: 'twist', k: ['Z', 'X'], codes: ['KeyZ', 'KeyX'], v: '{twist} open, closed', modes: SR, pro: true },
  { id: 'backstay', k: ['⇧Z', '⇧X'], codes: ['Shift+KeyZ', 'Shift+KeyX'], v: '{backstay} ease, on', modes: SR, pro: true },
] };
// Cruise (the autopilot sails): its own keys; a boat key (steer, sheets, trims, engine, anchor, sails) takes the helm back
const KEY_CRUISE = { id: 'cruise', title: 'Cruise', note: 'B binoculars and Esc work here too.', rows: [
  { id: 'c-helm', k: ['A', 'D'], codes: [], v: 'take the helm', g: 'any boat key does: W S, I, J, Y …', modes: ['cruise'] },
  { id: 'c-cam', k: ['C', '⇧C'], codes: ['KeyC', 'Shift+KeyC'], v: 'next, last camera', g: 'Auto, Cinematic, Chase, Helm, Action in turn', modes: ['cruise'] },
  { id: 'c-photo', k: ['P'], codes: ['KeyP'], v: 'photo', g: 'a clean frame, no buttons, saved as a PNG', a: 'Photo on the top bar, after Full', modes: ALL.filter((m) => !SR.includes(m)) },
  { id: 'c-next', k: [']'], codes: ['BracketRight'], v: 'next piece', modes: ['cruise'] },
  { id: 'c-play', k: ['['], codes: ['BracketLeft'], v: 'music pause, play', modes: ['cruise'] },
  { id: 'c-back', k: ['click'], codes: [], v: 'take the helm', a: 'tap Sail on the top bar', modes: ['cruise'] },
] };
// the hands' own ways (no key): on the Mouse, touch tab only. First the mouse, plain (the water, the chart), then what the
// audit moved off the keyboard, each with the control it keeps
export const KEY_HANDS = [
  { id: 'look', k: ['drag'], codes: [], v: 'look around', a: 'two fingers', modes: ALL },
  { id: 'zoom', k: ['wheel'], codes: [], v: 'zoom', a: 'pinch', modes: ALL },
  { id: 'mark', k: ['2×click'], codes: [], v: 'set the mark', g: `on the water or the chart; then click ${PILOT_LABEL} to sail there; on the mark: clear it`, a: `double-tap; then tap ${PILOT_LABEL}`, modes: SR },
  { id: 'jib-hand', k: ['drag'], codes: [], v: '{jib} alone in, out', a: 'the jib\'s own winch', modes: SR },
  { id: 'reef-hand', k: ['click'], codes: [], v: '{reef}', a: 'the REEF switch: A · 0 · 1 · 2', modes: SR },
  { id: 'wind-hand', k: ['click'], codes: [], v: 'wind level 1 to 4', a: 'Conditions on the top bar', modes: SR },
  { id: 'moor-hand', k: ['click'], codes: [], v: 'moor: ball or pier', a: 'the MOOR switch (down: moor, up: let go); a phone\'s MOOR button', modes: SR },
  { id: 'log-hand', k: ['click'], codes: [], v: 'logbook', a: 'Menu › Logbook', modes: ALL },
  { id: 'sound-hand', k: ['click'], codes: [], v: 'sound on, off', a: 'Conditions › Sound', modes: ALL },
  { id: 'cruise-hand', k: ['click'], codes: [], v: 'Cruise ⇄ Sail', a: 'Cruise ⇄ on the top bar', modes: ALL },
];
// the phone's Controls page (Help › Controls on the flat controls, v2/ui/flat.js; a finger, no keys): what is on its screen, never a
// wheel, a winch or a lever (fix 2026-11-18: it still read the cockpit's "drag the wheel", "drag a winch"). [what, how]
export const FLAT_ROWS = [
  ['Steer', 'drag the left ring'],
  ['{tack|Tack}, {gybe|gybe}', 'tap the bottom-right corner'],
  ['{trim|Trim}', 'drag the right ring: In or Ease'],
  [PILOT_LABEL, 'tap the bottom-left corner'],
  ['More', 'tap ⋯: sails, engine, anchor, Pro'],
  ['Moor', 'tap MOOR: the crew picks up a ball nearby, or names the nearest'],
  ['Look', 'drag the water; pinch to zoom'],
  ['Cruise', 'tap Cruise ⇄ on the top bar'],
  ['Menu, chart', 'tap Menu, top left: the chart is the menu'],
];
// Play as Tessie (living/tessiePlayer.js TESSIE_KEYS; the UI audit, owner 2026-11-21): her own tab, only where feature('playTessie') is on
// (front.js keyTable); the boat's keys do nothing while you are her. T is the activity switch's (KEY_SWITCH), not hers. The words are her legend's (ui/tessieHud.js LEGEND).
export const KEY_TESSIE = { id: 'tessie', title: 'Tessie', note: 'Drag to look. Esc opens the menu.', rows: [
  { id: 't-swim', k: ['WASD'], codes: ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], alt: ['↑', '↓', '←', '→'], v: 'swim', g: 'about the camera: W away from it', modes: ['tessie'] },
  { id: 't-dash', k: ['1', '⇧'], codes: ['Digit1', 'ShiftLeft', 'ShiftRight'], v: 'dash', g: 'a burst of speed, then a cooldown', modes: ['tessie'], act: 'tessie' },
  { id: 't-bite', k: ['Space', 'click'], codes: ['Space'], v: 'bite', g: 'Space, or a left click on the water', modes: ['tessie'] },   // no F (owner, 2026-11-24)
  { id: 't-updown', k: ['E', 'Q'], codes: ['KeyE', 'KeyQ'], v: 'up, down', g: 'held', modes: ['tessie'] },
  { id: 't-view', k: ['C'], codes: ['KeyC'], v: 'first or third person', modes: ['tessie'] },
] };
// the activity switch (engine/activitySwitch.js): T, everywhere in play, and nothing else ever binds it. Listed where more than one
// activity is offered (keyTable({ tessie }))
export const KEY_SWITCH = { id: 'switch', k: ['T'], codes: ['KeyT'], v: 'switch activity', g: 'a tap: back and forth between the last two (Sail, Tessie); hold T: the activity wheel, point at one and let go, or press its number (1 Sail, 2 Tessie); Esc cancels', modes: ['sail', 'cruise', 'tessie'] };
const KEY_COLUMNS = [['helm', 'sails', 'view'], ['engine']];
export const KEY_TABLE = { groups: KEY_GROUPS, columns: KEY_COLUMNS, foot: KEY_FOOT, pro: KEY_PRO, extra: [KEY_CRUISE], hands: KEY_HANDS };
// the Keys page's table for this device: Tessie's tab only where she is playable (src/core/features.js playTessie)
const KEY_ACTIVITY = { id: 'activity', title: 'Activity', rows: [KEY_SWITCH] };   // under the engine's group, in the second column's free room
export const keyTable = ({ tessie = false } = {}) => (tessie ? { ...KEY_TABLE, groups: [...KEY_TABLE.groups, KEY_ACTIVITY], columns: [KEY_COLUMNS[0], [...KEY_COLUMNS[1], KEY_ACTIVITY.id]], extra: [...KEY_TABLE.extra, KEY_TESSIE] } : KEY_TABLE);
export const KEY_ROWS = [...KEY_GROUPS.flatMap((g) => g.rows), ...KEY_FOOT, ...KEY_PRO.rows, ...KEY_CRUISE.rows, ...KEY_HANDS];
// every row any table can show (the reserved-key test reads it)
export const ALL_KEY_ROWS = [...KEY_ROWS, KEY_SWITCH, ...KEY_TESSIE.rows];
