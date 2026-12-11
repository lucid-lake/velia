// The menu card's activity vignettes: a chart legend's symbol column (NOAA Chart No. 1), one engraved scene per activity in an oval
// cartouche (the double hairline of Tessie's chart mark), in the loading line's hand turned for sand paper: paper-filled shapes with a
// navy outline, navy hatching, one gold line. Each scene comes in two cuts on the same 48 x 32 frame:
//   fine  the engraved scene, for a dense screen (2x and the iPad): hatching, the gold line, the swell
//   bold  the 1x cut: fewer, heavier strokes (1.7 px navy), no hatching, so it reads at 56 x 37 px on a 1x screen
// The panel's rules (chart/panelPlan.js PLAN_CSS) show one cut by the screen's density and swap the gold to navy on the chosen (amber)
// cartouche. A row with no scene here and no `art` of its own shows its 24 px glyph (activityMarks.js) in the cartouche, else its
// initial, so a new activity row needs no card code.
//   vignette(row) → '<svg class="vg" …>'
import { MARKS } from './activityMarks.js';

// classes: s paper fill + navy line; k navy hatching; w, w2 the water's lines; g a gold line; e navy dot; nf navy fill
export const ART = Object.freeze({
  sail: Object.freeze({
    fine: '<path class="w" d="M6 28.6h7M17 29.6h12M32 28.6h8"/><path class="s" d="M24 4.5V22.5H33.5Q31.5 12 24 4.5Z"/><path class="s" d="M22.4 8 13.6 22.5H21Q21.8 14 22.4 8Z"/><path class="k" d="M24 11h3.4M24 16.4h6.4M21.6 14.6l-2.4.8"/><path class="s" d="M12.5 23.6H35.5L34 26.8H17Q13.8 26.8 12.5 23.6Z"/><path class="g" d="M15 25.2H33.6"/>',
    bold: '<path class="w" d="M10 29.4h28"/><path class="s" d="M24.6 5V22.4H34Q32 12.2 24.6 5Z"/><path class="s" d="M22.6 8.6 14.4 22.4H21.2Q21.9 14.2 22.6 8.6Z"/><path class="s" d="M12.4 23.8H35.6L34 27H17Q13.8 27 12.4 23.8Z"/>',
  }),
  tessie: Object.freeze({
    fine: '<path class="w" d="M5 27.8h9M18 28.8h11M33 27.8h9"/><g transform="translate(44.7 2.8) scale(-1.42 1.42)"><path class="s" d="M10.6 14C10.3 10.5 9 7.6 7.2 6C5.8 4.8 3.6 4.7 2.2 5.6C1.2 6.3 1.3 7.4 2.6 7.6C4 7.8 5.3 8.3 5.9 9.6C6.5 11 6.8 12.6 6.9 14ZM12.4 14C13.2 9.8 15 8.4 16.6 8.4C18.4 8.4 20 10 20.8 14ZM23 14C23.6 11.2 24.6 10.2 25.6 10.2C26.8 10.2 27.6 11.4 28 14Z"/><path class="k" d="M18 10l1.6 2.6M19 9.6l1.4 3M26.4 11l.9 2"/><circle class="e" cx="3.3" cy="6.3" r=".45"/></g><path class="w2" d="M3 22.7h41"/>',
    // her neck and head rising on the right, two humps as solid navy swells ahead of her, one water line
    bold: '<path class="nf" d="M6 23.6C6.6 20.4 8 19 9.6 19S12.6 20.4 13.2 23.6ZM16 23.6C16.7 18.8 18.9 16.8 21.3 16.8S25.9 18.8 26.6 23.6Z"/><path class="s" d="M31.6 23.6C32 17.4 33.2 12.6 35.8 9.8 37.6 7.9 40.5 7.8 41.9 9.4 42.8 10.5 42 11.8 40.5 11.8 38.9 11.8 37.7 12.7 37.2 14.6 36.6 17.2 36.5 20.4 36.5 23.6Z"/><circle class="e" cx="40.1" cy="9.7" r=".8"/><path class="w2" d="M3 23.8h42"/>',
  }),
  glider: Object.freeze({
    fine: '<path class="k" d="M7 26.4l3-2M12.6 24.6l2.6-1.8M26.6 22.4l3 2.4M31 25.6l2.2 1.6"/><path class="w" d="M2.5 29.5 12 22.6 17 25.8 25 19.6 33.2 26 38 23.6 45.5 29.5"/><path class="s" d="M24 6.2 8.4 14.6C13.6 13.7 18.8 13.5 24 14.3 29.2 13.5 34.4 13.7 39.6 14.6Z"/><path class="g" d="M8.4 14.6 24 6.2 39.6 14.6"/><path class="k" d="M24 6.2V14.3M16 11.4l-1 2.6M32 11.4l1 2.6"/><path class="s" d="M24 14.3 20.8 20.6H27.2Z"/><path class="s" d="M21.4 19.2H27.6Q28.6 19.8 27.6 20.4H21.4Z"/>',
    // the delta wing from below and ahead, its keel, the control frame's triangle; the ridge under it in one light line
    bold: '<path class="w" d="M3 29.6 12.6 23 17.6 26 25.6 20 34.6 27 39 25 45 29.6"/><path class="s" d="M24 6 7.6 15C13.2 13.9 18.6 13.7 24 14.5 29.4 13.7 34.8 13.9 40.4 15Z"/><path class="s" d="M24 14.5 20.4 21.4H27.6Z"/><path class="n" d="M24 6.4V14.4"/>',
  }),
});
// the glider's crafts each drawn in the Glider row's cartouche (the craft picked on the card: chart/panelPlan.js CRAFTS); a craft with
// no scene of its own keeps the hang glider's
export const CRAFT_ART = Object.freeze({
  para: Object.freeze({
    // the canopy's arc from below and ahead, its cells, the lines down to the seated pilot; the ridge under it in one light line
    fine: '<path class="w" d="M2.5 29.5 12 22.6 17 25.8 25 19.6 33.2 26 38 23.6 45.5 29.5"/><path class="s" d="M8.6 14.4C13 7.6 35 7.6 39.4 14.4L37.2 15.4C33 10.6 15 10.6 10.8 15.4Z"/><path class="g" d="M8.6 14.4C13 7.6 35 7.6 39.4 14.4"/><path class="k" d="M14.4 10.6l1.2 2M19 8.9l.6 2.2M24 8.4v2.2M29 8.9l-.6 2.2M33.6 10.6l-1.2 2M10.8 15.4 23.2 21.8M37.2 15.4 24.8 21.8M17.6 12.2 23.4 21.6M30.4 12.2 24.6 21.6"/><path class="s" d="M22.8 21.4h2.4l.4 2.6h-3.2Z"/>',
    bold: '<path class="w" d="M3 29.6 12.6 23 17.6 26 25.6 20 34.6 27 39 25 45 29.6"/><path class="s" d="M8 14.6C12.6 7 35.4 7 40 14.6L37.4 15.8C33 10.4 15 10.4 10.6 15.8Z"/><path class="n" d="M10.8 15.6 23.4 22M37.2 15.6 24.6 22"/><path class="nf" d="M22.6 21.4h2.8l.4 2.8h-3.6Z"/>',
  }),
  sailplane: Object.freeze({
    // the sailplane from ahead and a little below: the long thin wing with its dihedral, the fuselage's nose and canopy, the fin and the
    // T-tail's stabiliser over it; the ridge under it in one light line
    fine: '<path class="w" d="M2.5 29.5 12 22.6 17 25.8 25 19.6 33.2 26 38 23.6 45.5 29.5"/><path class="s" d="M2.6 11.4 22 14.2H26L45.4 11.4 45.4 12.4 26 15.8H22L2.6 12.4Z"/><path class="g" d="M2.6 11.4 22 14.2M26 14.2 45.4 11.4"/><path class="k" d="M24 13.4V7.6M20 7.6H28"/><path class="s" d="M21.6 15.2C21.6 12.6 26.4 12.6 26.4 15.2 26.4 17.8 21.6 17.8 21.6 15.2Z"/><path class="g" d="M22.6 14.4C23.2 13.4 24.8 13.4 25.4 14.4"/>',
    bold: '<path class="w" d="M3 29.6 12.6 23 17.6 26 25.6 20 34.6 27 39 25 45 29.6"/><path class="s" d="M2.4 11.2 22 14H26L45.6 11.2 45.6 12.6 26 16H22L2.4 12.6Z"/><path class="n" d="M24 13.4V7.4M19.8 7.4H28.2"/><path class="nf" d="M21.4 15.2C21.4 12.4 26.6 12.4 26.6 15.2 26.6 18 21.4 18 21.4 15.2Z"/>',
  }),
});
export const craftArt = (id) => CRAFT_ART[id] ?? ART.glider;

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// the glyph's own drawing, set in the cartouche's middle on its 24 px grid (no transform: the stroke keeps its weight)
function glyphArt(row) {
  const m = /^<svg[^>]*>([^]*)<\/svg>$/.exec(MARKS[row.glyph] ?? '');
  if (m) return `<svg class="m" x="12" y="4" width="24" height="24" viewBox="0 0 24 24">${m[1]}</svg>`;
  return `<text class="ini" x="24" y="21" text-anchor="middle">${esc(row.label.charAt(0))}</text>`;
}

export function vignette(row) {
  const a = row.art ?? ART[row.id] ?? null;
  const scene = a ? `<g class="f">${a.fine ?? a.bold}</g><g class="b">${a.bold ?? a.fine}</g>` : glyphArt(row);
  const clip = `lgc-${row.id}`;
  return `<svg class="vg" viewBox="0 0 48 32" aria-hidden="true"><defs><clipPath id="${clip}"><ellipse cx="24" cy="16" rx="21.4" ry="13.6"/></clipPath></defs>`
    + '<ellipse class="cart" cx="24" cy="16" rx="23.2" ry="15.2"/><ellipse class="cart2" cx="24" cy="16" rx="21.4" ry="13.6"/>'
    + `<g clip-path="url(#${clip})">${scene}</g></svg>`;
}
