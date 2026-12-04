// The keys Sail's UI owns on v2 (M4), beside the boat's own two verbs (v2/sim/controls.js: A/D ←/→ the helm, W/S ↑/↓ the
// sheets): C the view, Space the assist (the round key: the tack upwind, the gybe downwind), P Photo and 1–5 Sail's points of sail
// (engine/activities.js, ui/sailPoints.js); Shift+C steps the cameras back, as in Cruise. The LEAN set: 1–4 (the wind level: Conditions),
// K (the reef: the REEF switch), a gybe key and a chart key (Menu on the top bar opens the chart) have none on v2. H is the Calm HUD's own
// (calmHud.js: a tap folds the cockpit); M (moor) is the seamanship's (ui/seamanship.js). Pure: the tests hold it to the Keys page
// (ui/keyMap.js). T is the activity switch's alone (engine/activitySwitch.js).
import { numberAction, homeActivity } from '../engine/activities.js';
export const UI_KEYS = Object.freeze({ view: 'KeyC', tack: 'Space', fold: 'KeyH', photo: 'KeyP' });

// e: { code, shiftKey, repeat, ctrlKey, metaKey, typing } → an action or null
export function keyAction({ code, shiftKey = false, repeat = false, ctrlKey = false, metaKey = false, typing = false } = {}) {
  if (ctrlKey || metaKey || repeat) return null;
  if (code === UI_KEYS.view) return { view: shiftKey ? 'back' : 'next' };   // C the next camera, Shift+C the last
  if (code === UI_KEYS.tack && !typing) return { tack: true };
  if (typing || shiftKey) return null;
  if (code === UI_KEYS.photo) return { photo: true };   // P: Photo (desktop and tablet only: the page gates it by src/core/features.js 'photo')
  const point = numberAction(homeActivity().id, code);   // Sail's own number keys
  return point ? { point } : null;
}
