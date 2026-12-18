// The glider activity's crafts, in the order the menu card's strip and the end card read them: [id, word]. The ids are the settings'
// gliders (src/ui/settings.js GLIDERS) and the flight model's rows (sim/glider/polars.js POLARS); a new craft adds its row here.
export const CRAFTS = Object.freeze([Object.freeze(['hang', 'Hang glider']), Object.freeze(['sailplane', 'Sailplane']), Object.freeze(['para', 'Paraglider'])]);   // the two heroes first
// each craft's own mark (ui/activityMarks.js MARKS): the top bar's craft control, its chase view and the chart's mark of the craft
// (ui/chart/liveChart.js, turned to its heading); the activity's own mark is the hang glider seen from ahead
export const CRAFT_MARKS = Object.freeze({ hang: 'hangglider', para: 'paraglider', sailplane: 'sailplane' });
