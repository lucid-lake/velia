// The chart's names as sprites (liveChart.js draws them): each name drawn once into its own small canvas, kept by the chart.
import { FONT } from '../../../src/ui/tokens.js';
import { peakFit, drawPeak } from './pistes.js';
import { drawTessieGlyph, tessieGlyphWidth } from './tessieGlyph.js';
import { drawSailGlyph, sailGlyphWidth } from './sailGlyph.js';

const rgba = (c, a) => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0} / ${(+a).toFixed(3)})`;
const canvas2d = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));

// a name drawn once into a sprite, quiet so the map stays the picture: plain upright small caps (each word's first letter full
// height, the rest at 0.78), letter-spaced 0.08 em, one ink with only a faint 1 px rim of the other ink (no shadow) so it reads over
// the relief; firm: a firmer rim, for a name that straddles land and deep water; strong: the chosen start's name, a heavier weight in
// the same ink. The chart draws the sprite at the name's alpha. peak 'l' or 'r': a ski resort's small peak tick before (l) or after
// (r) the name, on its spot (pistes.js peakW, peakDx).
// mark: a start's activity logo after its name ('Sail': the sloop's, 'Tessie': hers). lake: the lake's own name, set apart from every
// point's: light upright capitals, widely spaced, no small caps (a chart's water name, never read as a label to press)
const NAME_HALO_A = 0.45, NAME_HALO_W = 2;   // the names' rim: alpha, and its stroke width in css px (1 px past the glyph's edge)
const NAME_FIRM_A = 0.7, NAME_FIRM_W = 2;   // the rim of a name that straddles land and deep water (its ink must read on both)
export function nameSprite(text, { fs, italic, ink, dpr, halo = null, mark = '', plain = false, peak = '', lake = false, strong = false, firm = false }) {
  const HA = firm ? NAME_FIRM_A : NAME_HALO_A, HW = firm ? NAME_FIRM_W : NAME_HALO_W;
  const sc = lake ? 1 : 0.78, track = (lake ? 0.5 : 0.08) * fs, font = (s) => `${italic && !lake ? 'italic ' : ''}${lake ? 300 : strong ? 600 : 400} ${s}px ${FONT}`;
  const meas = canvas2d(1, 1).getContext('2d');
  const glyphs = [];
  let w = 0;
  // plain: a note written on the chart (Tessie seen here): italic, as written, no small caps and no letter-spacing
  if (plain) { meas.font = font(fs); glyphs.push({ c: String(text), s: fs, x: 0 }); w = meas.measureText(String(text)).width + track; }
  else for (const word of String(text).split(' ')) {
    if (glyphs.length) { meas.font = font(fs); w += meas.measureText(' ').width + track; }
    [...word].forEach((ch) => {
      const big = ch !== ch.toLowerCase() || /[0-9]/.test(ch), s = big ? fs : fs * sc, c = ch.toUpperCase();
      meas.font = font(s);
      const cw = meas.measureText(c).width;
      glyphs.push({ c, s, x: w }); w += cw + track;
    });
  }
  w = Math.max(1, w - track);
  // a start's activity logo after its name (Tessie's or the sloop's), about 0.8 of the name's size tall (11 to 14 px), a gap before it
  const sail = mark === 'Sail', drawMark = sail ? drawSailGlyph : drawTessieGlyph;
  const gh = Math.round(fs * 0.8), gx = mark ? w + fs * 0.5 : 0; if (mark) w = gx + (sail ? sailGlyphWidth(gh) : tessieGlyphWidth(gh));
  const pk = peakFit(peak, fs, w), tx = pk.tx; w = pk.w;   // a resort's peak tick: the letters move past it (l), or it follows them (r); drawn last
  const h = Math.ceil(fs * 1.4), cv = canvas2d(Math.ceil((w + 4) * dpr), Math.ceil(h * dpr)), g = cv.getContext('2d');
  g.scale(dpr, dpr); g.textBaseline = 'alphabetic'; g.fillStyle = rgba(ink, 1);
  if (halo && lake) { g.shadowColor = rgba(halo, 0.6); g.shadowBlur = Math.max(3, fs * 0.3); }   // the lake's name: a soft shadow, no rim
  else if (halo) {   // a faint 1 px rim of the other ink under every glyph, no shadow: enough to lift the name off the relief
    g.strokeStyle = rgba(halo, HA); g.lineWidth = HW; g.lineJoin = 'round';
    for (const q of glyphs) { g.font = font(q.s); g.strokeText(q.c, 2 + tx + q.x, fs * 1.05); }
  }
  for (const q of glyphs) { g.font = font(q.s); g.fillText(q.c, 2 + tx + q.x, fs * 1.05); } if (peak) drawPeak(g, 2 + pk.px, h / 2, fs, rgba(ink, 1), halo && !lake ? rgba(halo, HA) : null, HW);
  if (mark && halo) drawMark(g, 2 + gx, fs * 1.05, gh, rgba(halo, HA), 1 + HW);   // its rim, as the letters'
  if (mark) drawMark(g, 2 + gx, fs * 1.05, gh, rgba(ink, 0.95));
  return { cv, w: w + 4, h };
}
