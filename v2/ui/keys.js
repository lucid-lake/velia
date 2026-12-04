// The keys Sail's UI owns on v2 (M4), beside the boat's own verbs (v2/sim/controls.js: A/D ←/→ the helm, W/S ↑/↓ the main's
// sheet, R/F the jib's): C the view, Space the assist (the round key: the tack upwind, the gybe downwind), N NAV (the autopilot's
// button: ui/autopilot.js) and P Photo. The LEAN set: no number keys (the wind level is Conditions', the points of sail went), no K
// (the reef: the REEF switch), no gybe key and no chart key (Menu on the top bar opens the chart). H is the keys panel's (ui/keyHelp.js,
// a focus-stack global); M (moor) is the seamanship's (ui/seamanship.js). Pure: the tests hold it to the Keys page (ui/keyMap.js).
// T is the activity switch's alone (engine/activitySwitch.js). Shift is free only on the chord rows (the trims): no Shift+key here.
export const UI_KEYS = Object.freeze({ view: 'KeyC', tack: 'Space', nav: 'KeyN', photo: 'KeyP' });

// e: { code, shiftKey, repeat, ctrlKey, metaKey, typing } → an action or null
export function keyAction({ code, shiftKey = false, repeat = false, ctrlKey = false, metaKey = false, typing = false } = {}) {
  if (ctrlKey || metaKey || repeat || shiftKey) return null;
  if (code === UI_KEYS.view) return { view: true };   // C the next camera (C alone steps them)
  if (code === UI_KEYS.tack && !typing) return { tack: true };
  if (typing) return null;
  if (code === UI_KEYS.nav) return { nav: true };   // N: NAV on or off (holds her course, or sails to the target)
  if (code === UI_KEYS.photo) return { photo: true };   // P: Photo (desktop and tablet only: the page gates it by src/core/features.js 'photo')
  return null;
}
