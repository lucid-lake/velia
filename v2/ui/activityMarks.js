// The activities' marks, as the chart pairs them on a start's card (liveChart.js: sailGlyphSvg beside tessieGlyphSvg): Sail's sloop
// (mast, mainsail and jib over the hull line: chart/sailGlyph.js) and Tessie (her neck and head over two humps on a wave line:
// chart/tessieGlyph.js), both open line drawings in one hand, so neither reads heavier than the other. Here on the 24 px grid (the
// stroke from the button's own rules: 1.7, round caps and joins, currentColor): Tessie at her own units, the sloop at 1.5 of its own,
// so its sails stay open under that stroke (at 1.2 they closed into a solid shape). One source for the top bar's activity control, the
// wheel (activityWheel.js), the menu card's boat label and its legend's fallback cartouche (activityArt.js); small, so the resident
// wheel does not pull the panel into the boot bundle.
import { SAIL_GLYPH } from './chart/sailGlyph.js';
import { TESSIE_GLYPH } from './chart/tessieGlyph.js';

// the sloop's absolute M/L path scaled by k and moved by (dx, dy), so the stroke keeps the grid's weight (no scaling transform)
const SLOOP_D = SAIL_GLYPH.d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g,
  (_, x, y) => `${+(x * 1.5 + 1.5).toFixed(2)} ${+(y * 1.5 + 0.8).toFixed(2)}`);

// a mark at px on a chart card (a start's card under the glider's lens, liveChart.js): its stroke and ink set on the svg
const LINE = 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
export const cardMark = (id, cls, px) => MARKS[id].replace('<svg ', `<svg class="${cls}" width="${px}" height="${px}" ${LINE} `);
export const MARKS = Object.freeze({
  vessel: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${SLOOP_D}"/></svg>`,
  tessie: `<svg viewBox="0 0 24 24" aria-hidden="true"><path transform="translate(0 5)" d="${TESSIE_GLYPH.d}"/></svg>`,
  // the hang glider seen from below and ahead: the delta wing (its nose, the swept leading edges, the scalloped trailing edge), the
  // keel, and the control frame's triangle hanging under it, in the same open line
  glider: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6 2 11.5c3.2-.6 6.5-.7 10-.2 3.5-.5 6.8-.4 10 .2Z"/><path d="M12 6v5.3M12 11.3 9.4 18h5.2Z"/></svg>',
  // the hang glider seen from above, as the other crafts' marks (the top bar's craft control and its chase view; the activity's own mark
  // above is the glider seen from ahead): the wide delta's leading edges from the nose to the tips, its trailing edge's shallow V, the keel
  hangglider: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 7 1.5 15.4c3.8-.4 7.2.1 10.5 1.5 3.3-1.4 6.7-1.9 10.5-1.5Z"/><path d="M12 7v11"/></svg>',
  // the paraglider seen from behind: the canopy's arc (its tips turned down), the lines gathering to the pilot under it; the flight
  // dials' map draws it at the craft (ui/aircraftDial.js)
  paraglider: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10.5C4.6 6.6 8 4.8 12 4.8s7.4 1.8 9 5.7"/><path d="M4.6 9.6 11 18.4M19.4 9.6 13 18.4M12 18.6h0"/></svg>',
  // the sailplane seen from above: the long straight wing tapering to its tips, the slim fuselage from the nose to the fin, the T-tail's
  // stabiliser across its top; the flight dials' map draws it at the craft (ui/aircraftDial.js)
  sailplane: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M1.5 10.6 12 9.6l10.5 1M1.5 10.6l10.5.4 10.5-.4"/><path d="M12 5.2v14.6M9.2 19.6h5.6"/></svg>',
});
