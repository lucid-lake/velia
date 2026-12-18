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
// the crafts' own icons on the card's craft row (chart/panelPlan.js craftsHtml, through optionIcon), drawn for 30 x 20 px:
// one plain silhouette per craft, no ground line, so the three tell apart at a glance
//   hang       the delta wing from ahead, its keel, the A-frame under it and the pilot lying prone across it, head forward
//   sailplane  from above: the long straight wing, the slim fuselage with its canopy, the tailplane on the fin's top (the T-tail)
//   para       the arched canopy with its cells, the lines down to the pilot sitting in the harness
export const CRAFT_ICONS = Object.freeze({
  hang: Object.freeze({
    fine: '<path class="s" d="M24 5.4 6 15.2C12.4 14 18.2 13.8 24 14.6 29.8 13.8 35.6 14 42 15.2Z"/>'
      + '<path class="g" d="M6 15.2 24 5.4 42 15.2"/><path class="k" d="M24 5.8V14.6M15.4 11.2l-.9 2.4M32.6 11.2l.9 2.4"/>'
      + '<path class="s" d="M24 14.6 17.8 25H30.2Z"/>'
      + '<path class="nf" d="M19.6 20.4H29.4C30.4 20.4 30.4 22.2 29.4 22.2H19.6Z"/><circle class="nf" cx="17.9" cy="21.3" r="1.6"/>',
    bold: '<path class="s" d="M24 5.2 5.6 15.4C12.2 14.1 18.2 13.9 24 14.7 29.8 13.9 35.8 14.1 42.4 15.4Z"/><path class="n" d="M24 5.6V14.6"/>'
      + '<path class="s" d="M24 14.7 17.6 25.2H30.4Z"/>'
      + '<path class="nf" d="M19.6 20.2H29.4C30.6 20.2 30.6 22.4 29.4 22.4H19.6Z"/><circle class="nf" cx="17.8" cy="21.3" r="1.9"/>',
  }),
  sailplane: Object.freeze({
    fine: '<path class="s" d="M4.4 13C10 12.1 38 12.1 43.6 13L43.6 14C38 14.7 10 14.7 4.4 14Z"/><path class="g" d="M4.4 13C10 12.1 38 12.1 43.6 13"/>'
      + '<path class="s" d="M24 5C25.3 5 25.7 7.6 25.6 10.6L25 26.8H23L22.4 10.6C22.3 7.6 22.7 5 24 5Z"/>'
      + '<path class="k" d="M23.4 7.4C23.6 6.6 24.4 6.6 24.6 7.4V9.6H23.4Z"/><path class="s" d="M18.6 25.2H29.4L29 26.8H19Z"/>',
    bold: '<path class="s" d="M4.2 12.9C10 11.9 38 11.9 43.8 12.9L43.8 14.2C38 15 10 15 4.2 14.2Z"/>'
      + '<path class="s" d="M24 4.8C25.4 4.8 25.9 7.6 25.8 10.6L25.2 27H22.8L22.2 10.6C22.1 7.6 22.6 4.8 24 4.8Z"/>'
      + '<path class="nf" d="M23.2 7.2C23.5 6.2 24.5 6.2 24.8 7.2V9.8H23.2Z"/><path class="s" d="M18.2 25H29.8L29.4 27H18.6Z"/>',
  }),
  para: Object.freeze({
    fine: '<path class="s" d="M7.6 12.6C12.4 4.8 35.6 4.8 40.4 12.6L38 13.8C33.4 8.6 14.6 8.6 10 13.8Z"/>'
      + '<path class="g" d="M7.6 12.6C12.4 4.8 35.6 4.8 40.4 12.6"/>'
      + '<path class="k" d="M13.8 8.6l1.2 2.2M18.8 6.8l.6 2.4M24 6.2v2.4M29.2 6.8l-.6 2.4M34.2 8.6l-1.2 2.2"/>'
      + '<path class="k" d="M10 13.8 22.8 21M38 13.8 25.2 21M17.2 10.4 23.2 20.8M30.8 10.4 24.8 20.8"/>'
      + '<circle class="s" cx="24" cy="21.4" r="1.4"/><path class="s" d="M22.2 22.8H25.8L26.4 25.6H21.6Z"/><path class="k" d="M26.2 25.4l2.8.8"/>',
    bold: '<path class="s" d="M7.2 12.8C12 4.6 36 4.6 40.8 12.8L38.2 14.2C33.4 8.4 14.6 8.4 9.8 14.2Z"/><path class="n" d="M10 14 22.8 21.2M38 14 25.2 21.2"/>'
      + '<circle class="nf" cx="24" cy="21.2" r="1.6"/><path class="nf" d="M22 22.8H26L26.6 25.8H21.4Z"/><path class="n" d="M26.2 25.4l3 .9"/>',
  }),
});

// Sail's modes as the card's mode row shows them (chart/panelPlan.js), in the crafts' hand: a sloop under sail (Just sail), the compass
// with a course laid across it (Cruise: the pilot holds a course), a race mark on its start line (Regatta)
export const MODE_ICONS = Object.freeze({
  sail: Object.freeze({
    fine: '<path class="s" d="M24 4.5V22.5H33.5Q31.5 12 24 4.5Z"/><path class="s" d="M22.4 8 13.6 22.5H21Q21.8 14 22.4 8Z"/>'
      + '<path class="k" d="M24 11h3.4M24 16.4h6.4M21.6 14.6l-2.4.8"/><path class="s" d="M12.5 23.6H35.5L34 26.8H17Q13.8 26.8 12.5 23.6Z"/>'
      + '<path class="g" d="M15 25.2H33.6"/>',
    bold: '<path class="s" d="M24.6 5V22.4H34Q32 12.2 24.6 5Z"/><path class="s" d="M22.6 8.6 14.4 22.4H21.2Q21.9 14.2 22.6 8.6Z"/>'
      + '<path class="s" d="M12.4 23.8H35.6L34 27H17Q13.8 27 12.4 23.8Z"/>',
  }),
  cruise: Object.freeze({
    fine: '<circle class="s" cx="24" cy="16" r="10.6"/><path class="k" d="M24 6.6v2.2M24 23.2v2.2M14.6 16h2.2M31.2 16h2.2"/>'
      + '<path class="g" d="M16.6 23.4 31.4 8.6"/><path class="nf" d="M24 9.4 26.2 16 24 22.6 21.8 16Z"/>',
    bold: '<circle class="s" cx="24" cy="16" r="10.6"/><path class="n" d="M17 23 31 9"/><path class="nf" d="M24 9 26.6 16 24 23 21.4 16Z"/>',
  }),
  regatta: Object.freeze({
    fine: '<path class="s" d="M24 5.4 17.4 22.4H30.6Z"/><path class="k" d="M20.2 15.2h7.6M21.6 11.6h4.8"/><path class="g" d="M18.6 19.2h10.8"/>'
      + '<path class="w" d="M4.6 26.4h7M15 26.4h6M27 26.4h6M36.4 26.4h7"/>',
    bold: '<path class="s" d="M24 5 17 22.6H31Z"/><path class="n" d="M19.4 17.4h9.2"/><path class="n" d="M4.6 26.6h7M15 26.6h6M27 26.6h6M36.4 26.6h7"/>',
  }),
});
// an option's icon (a mode's, a craft's): the scene alone, no cartouche, cropped to its middle (the option row's cells are small)
export const optionIcon = (art) => `<svg class="vg op" viewBox="4 3 40 26" aria-hidden="true"><g class="f">${art.fine ?? art.bold}</g>`
  + `<g class="b">${art.bold ?? art.fine}</g></svg>`;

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
