// The two activities' marks, in the layer icons' hand (the 24 px grid, the stroke from the button's own rules: 1.7, round caps and joins,
// currentColor): the sloop (mast, curved main, jib, hull) and Tessie as the chart draws her on her pins (her neck and head over two humps
// on a wave line: chart/tessieGlyph.js), so she reads as the animal. One source for the card's activity tabs (chart/panelPlan.js), the
// top bar's activity button and the wheel (activityWheel.js); small, so the resident wheel does not pull the panel into the boot bundle.
import { TESSIE_GLYPH } from './chart/tessieGlyph.js';

export const MARKS = Object.freeze({
  vessel: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11.5 2.9V17.3"/><path d="M13 4.1C16.3 7.2 18.5 11.5 19 16.3H13Z"/>'
    + '<path d="M10.1 6.5C8.2 9.4 6.7 12.7 6 16.3H10.1Z"/><path d="M3.1 18.7H20.9L18.7 21.4H5.5Z"/></svg>',
  tessie: `<svg viewBox="0 0 24 24" aria-hidden="true"><path transform="translate(0 5)" d="${TESSIE_GLYPH.d}"/></svg>`,
});
