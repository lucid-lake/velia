// The activities' marks, as the chart pairs them on a start's card (liveChart.js: sailGlyphSvg beside tessieGlyphSvg): Sail's sloop
// (mast, mainsail and jib over the hull line: chart/sailGlyph.js) and Tessie (her neck and head over two humps on a wave line:
// chart/tessieGlyph.js), both open line drawings in one hand, so neither reads heavier than the other. Here on the 24 px grid (the
// stroke from the button's own rules: 1.7, round caps and joins, currentColor): Tessie at her own units, the sloop at 1.5 of its own,
// so its sails stay open under that stroke (at 1.2 they closed into a solid shape). One source for the top bar's activity button, the
// wheel (activityWheel.js), the menu card's boat label and its legend's fallback cartouche (activityArt.js); small, so the resident
// wheel does not pull the panel into the boot bundle.
import { SAIL_GLYPH } from './chart/sailGlyph.js';
import { TESSIE_GLYPH } from './chart/tessieGlyph.js';

// the sloop's absolute M/L path scaled by k and moved by (dx, dy), so the stroke keeps the grid's weight (no scaling transform)
const SLOOP_D = SAIL_GLYPH.d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g,
  (_, x, y) => `${+(x * 1.5 + 1.5).toFixed(2)} ${+(y * 1.5 + 0.8).toFixed(2)}`);

export const MARKS = Object.freeze({
  vessel: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SLOOP_D}"/></svg>`,
  tessie: `<svg viewBox="0 0 24 24" aria-hidden="true"><path transform="translate(0 5)" d="${TESSIE_GLYPH.d}"/></svg>`,
  // the hang glider seen from below and ahead: the delta wing (its nose, the swept leading edges, the scalloped trailing edge), the
  // keel, and the control frame's triangle hanging under it, in the same open line
  glider: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6 2 11.5c3.2-.6 6.5-.7 10-.2 3.5-.5 6.8-.4 10 .2Z"/><path d="M12 6v5.3M12 11.3 9.4 18h5.2Z"/></svg>',
});
