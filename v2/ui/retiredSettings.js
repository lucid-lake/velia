// The stored keys v2 no longer asks the player: whatever the shared store holds (an old Setup choice, or v1's own), v2 reads the
// value v2's code decides on. The store (localStorage 'lakeshore.settings.v1') is shared with /classic/ on the same origin, so a value
// is read differently here and never cleared or rewritten. `sound` is not here: Conditions' mute writes it, so it is read as stored.
//   RETIRED_KEYS            key → the value v2 reads
//   v2Settings(settings)    the store as v2 reads it (settingsStore.js wraps the page's one store; setup.js applies it too)
export const RETIRED_KEYS = Object.freeze({
  edgeInstruments: 'auto',   // the nav column follows Pro
  crewTrim: true,            // v1's default is off; an old "off" must not keep the crew's hands off the sheets
  shoalAssist: true,         // an old "off" would leave the shore unguarded with no row to undo it
  music: true,               // an old "off" would silence the music bus with no switch left (Conditions' play button leaves the bus alone)
  effects: true,             // the same for the boat's and the controls' sounds
  hints: true, skipperVoice: true, tips: true, keyHints: true,
  words: 'both', display: 'auto', hud: 'auto', lang: 'en', gennaker: 'auto', boatRadio: false,
  profile: 'new',            // nothing asks it on v2: the skill model learns the player, the PRO switch is "I race"
});
// a value one key may hold that v2 reads as another (v1's Balanced card: v2 has no such card)
const REMAP = Object.freeze({ quality: (v) => (v === 'balanced' ? 'auto' : v) });
const read = (settings, k) => (k in RETIRED_KEYS ? RETIRED_KEYS[k] : REMAP[k] ? REMAP[k](settings.get(k)) : settings.get(k));
export function v2Settings(settings) {
  if (!settings) return settings;
  if (settings.v2) return settings;
  const all = () => { const a = { ...settings.all?.(), ...RETIRED_KEYS }; for (const k of Object.keys(REMAP)) if (k in a) a[k] = REMAP[k](a[k]); return a; };
  return { ...settings, v2: true, get: (k) => read(settings, k), all };
}
