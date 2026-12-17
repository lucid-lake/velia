// The glider activity's crafts, in the order the menu card's strip and the end card read them: [id, word]. The ids are the settings'
// gliders (src/ui/settings.js GLIDERS) and the flight model's rows (sim/glider/polars.js POLARS); a new craft adds its row here.
export const CRAFTS = Object.freeze([Object.freeze(['hang', 'Hang glider']), Object.freeze(['sailplane', 'Sailplane']), Object.freeze(['para', 'Paraglider'])]);   // the two heroes first
// each craft's own mark (ui/activityMarks.js MARKS): the top bar's craft control, its chase view and the chart's mark of the craft
// (ui/chart/liveChart.js, turned to its heading); the activity's own mark is the hang glider seen from ahead
export const CRAFT_MARKS = Object.freeze({ hang: 'hangglider', para: 'paraglider', sailplane: 'sailplane' });
// The glider's two flights, in the order the menu card's strip and the top bar's craft menu read them: [id, word, icon paths (24 px)].
// One setting holds the pick, Setup's proMode (the boat's PRO recess writes it too): 'pro' the real polar (sim/glider/flight.js), shown as
// Sim (PRO stays the sailing word); 'arcade' the arcade's flight (sim/glider/arcade.js). A pick flies from the next launch or retry. The
// courses' bests are kept per flight (ui/gliderGame.js bestKey).
export const FLIGHT_MODES = Object.freeze([
  Object.freeze(['arcade', 'Arcade', '<path d="M4 18c3-1 4-4 5-7s3-6 6-6"/><path d="M12 5h3.5v3.5"/><path d="M14 19c1.5-2 3-3 6-3"/>']),   // a climb out of the lift and a skim low
  Object.freeze(['pro', 'Sim', '<path d="M4.5 16.5a7.5 7.5 0 1 1 15 0"/><path d="M12 16.5l3.6-4.2"/><path d="M6.6 11.3l1 .8M12 9v1.3M17.4 11.3l-1 .8"/>']),   // an airspeed dial's arc and needle
]);
export const flightOf = (pro) => (pro ? 'pro' : 'arcade');
export const flightWord = (id) => FLIGHT_MODES.find((r) => r[0] === id)?.[1] ?? FLIGHT_MODES[0][1];
// the top bar's craft menu's flight rows: lit by the flight the next launch flies (wanted(): ?pro, else the proMode setting, as the
// glider reads it: ui/modeSwitch.js proWanted); none where Pro is off (a phone) or a ?pro flag pins the flight (a pick would change nothing)
export const flightMenu = ({ proOk, pinned, wanted, set }) => ({
  flights: () => (proOk && !pinned ? FLIGHT_MODES : []), flight: () => flightOf(proOk && !!wanted()), fly: (id) => set(id === 'pro'),
});
