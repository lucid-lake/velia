// The page's one settings store (v1's src/ui/settings.js, format 2, as it is: localStorage 'lakeshore.settings.v1'), shared by
// the front door (front.js: the home card's Setup page, the welcome, the first visit's profile) and Sail's UI (sail.js: the Calm
// HUD's preset), however their chunks arrive. v1's shell makes the same one store (src/shell.js createSettings).
import { createSettings } from '../../src/ui/settings.js';
import { v2Settings } from './retiredSettings.js';   // the store as v2 reads it: a retired key reads v2's value

let store = null;
export const pageSettings = () => (store ??= v2Settings(createSettings()));

// Conditions' mute (the top bar's sound switch: sail.js, cruise/index.js) is saved, so a mute lasts across loads; the music's own
// listener (audio/music.js) follows the store. muted: the state the switch just reached; returns it.
export function saveMute(muted, settings = null) {
  try { (settings ?? pageSettings())?.set?.('sound', !muted); } catch { /* blocked storage: this page only */ }
  return muted;
}
