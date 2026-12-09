// Compatibility shim: the stored keys v2 no longer asks the player. The store (localStorage 'lakeshore.settings.v1') is shared with
// /classic/ on the same origin, and the shared src/ code v2 runs still reads these keys, so a value an old Setup or v1 saved is read as
// the one v2 decides on, and never cleared or rewritten. Only keys that code still reads are listed.
// Delete this file (and its use in settingsStore.js and setup.js) once those readers take the values as constants, or v1 is retired.
//   RETIRED_KEYS            key → the value v2 reads
//   v2Settings(settings)    the store as v2 reads it (settingsStore.js wraps the page's one store)
import { feature } from '../../src/core/features.js';

export const RETIRED_KEYS = Object.freeze({
  crewTrim: true,            // src/ui/profile.js nextSuggestion, the thumb: the crew trims from the start (v1's default is off)
  edgeInstruments: 'auto',   // src/ui/navColumn.js: the nav column follows Pro
  keyHints: true,            // src/ui/keyLegend.js: the key legend is always on
  hud: 'auto',               // src/ui/calmHud.js: Calm in Sail and Cruise, Full in Regatta and School
  music: true,               // src/musicControl.js: an old "off" must not silence the music with no switch left
  profile: 'new',            // src/ui/firstSailGuide.js, sim/wind.js: the skill model learns the player; the PRO switch is "I race"
});
// a value `quality` may hold that v2 reads as another (v1's Balanced card: v2 has no such card); none saved: the device's default
// (src/core/features.js qualityDefault: Battery on a phone or a tablet, owner 2026-12-08)
const quality = (settings) => { if (settings.chosen && !settings.chosen('quality')) return feature('qualityDefault').tier; const v = settings.get('quality'); return v === 'balanced' ? 'auto' : v; };
const read = (settings, k) => (k in RETIRED_KEYS ? RETIRED_KEYS[k] : k === 'quality' ? quality(settings) : settings.get(k));
export function v2Settings(settings) {
  if (!settings) return settings;
  if (settings.v2) return settings;
  return { ...settings, v2: true, get: (k) => read(settings, k) };
}
