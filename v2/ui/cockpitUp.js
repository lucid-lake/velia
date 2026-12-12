// "The cockpit is up": the one rule for what asks for the desktop's 3D cockpit (the helm line, through ui/sail.js). Up means the drawn cockpit is the
// station's form and on screen (no menu, page, logbook or keys list over it: station.js hidden), the player has not folded it (the
// fold tab), the HUD preset is not Clear or Instruments, the mode shows the dials (Sail, Regatta; not Cruise) and nothing is
// played in the boat's place (Tessie) or on its way in (sail.js passes the activity switch's entering: a reload that carried the glider
// enters Sail first while its chunk and pipelines come in). The helm view counts as up: the player hid nothing and the boat's own cockpit is on screen
// (the Calm HUD sinks the drawn one there, but the column stayed in the helm view by an earlier owner decision).
//   cockpitUp({ form, stationShown, fold, preset, modeDials, played }) → boolean
export function cockpitUp({ form = null, stationShown = false, fold = false, preset = 'full', modeDials = false, played = false } = {}) {
  return form === 'cockpit' && !!stationShown && !fold && preset !== 'clear' && preset !== 'instruments' && !!modeDials && !played;
}
