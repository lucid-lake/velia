// The keys Sail's UI owns on v2 (M4), beside the boat's own two verbs (v2/sim/controls.js: A/D ←/→ the helm, W/S ↑/↓ the
// sheets): C the view and Space the assist. The LEAN set (owner, 2026-11-20): Shift+C (the chase camera), 1–4 (the wind
// level: Conditions), K (the reef: the REEF switch) and G (wing on wing: the Pro drawer's WING) have no key on v2. H is the Calm HUD's
// own (calmHud.js: a tap folds the cockpit). Pure: the tests hold it to the Keys page (ui/keyMap.js).
// No G for the gennaker: the gennaker is the crew's (round 2, 2026-11-21). G is the gybe now
// (Space stays the assist: the tack upwind, the gybe downwind); 1–5 are Sail's points of sail (engine/activities.js, ui/sailPoints.js).
// T is the activity switch's alone (engine/activitySwitch.js).
import { numberAction, homeActivity } from '../engine/activities.js';
export const UI_KEYS = Object.freeze({ view: 'KeyC', tack: 'Space', fold: 'KeyH', gybe: 'KeyG', photo: 'KeyP' });

// e: { code, shiftKey, repeat, ctrlKey, metaKey, typing } → an action or null
export function keyAction({ code, shiftKey = false, repeat = false, ctrlKey = false, metaKey = false, typing = false } = {}) {
  if (ctrlKey || metaKey || repeat) return null;
  if (code === UI_KEYS.view) return shiftKey ? null : { view: 'toggle' };
  if (code === UI_KEYS.tack && !typing) return { tack: true };
  if (typing || shiftKey) return null;
  if (code === UI_KEYS.gybe) return { gybe: true };
  if (code === UI_KEYS.photo) return { photo: true };   // P: Photo (desktop and tablet only: the page gates it by src/core/features.js 'photo')
  const point = numberAction(homeActivity().id, code);   // Sail's own number keys
  return point ? { point } : null;
}
