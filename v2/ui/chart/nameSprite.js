// The chart's names as sprites (liveChart.js draws them): each name drawn once into its own small canvas, kept by the chart.
import { FONT } from '../../../src/ui/tokens.js';
import { peakFit, drawPeak } from './pistes.js';
import { drawTessieGlyph, tessieGlyphWidth } from './tessieGlyph.js';
import { drawSailGlyph, sailGlyphWidth } from './sailGlyph.js';

const rgba = (c, a) => `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0} / ${(+a).toFixed(3)})`;
const canvas2d = (w, h) => (typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h }));

// a name drawn once into a sprite, quiet so the map stays the picture: plain upright small caps (each word's first letter full
// height, the rest at 0.78), letter-spaced 0.08 em, one ink, with a soft wide paper glow (no rim, no shadow) only where the relief under a land name is busy (the ink is the one that reads on the ground under the name); strong: the chosen
// start's name, a heavier weight in the same ink. The chart draws the sprite at the name's alpha. peak 'l' or 'r': a ski resort's small peak tick before (l) or after
// (r) the name, on its spot (pistes.js peakW, peakDx).
// mark: a start's activity logo after its name ('Sail': the sloop's, 'Tessie': hers). lake: the lake's own name, set apart from every
// point's: light upright capitals, widely spaced, no small caps (a chart's water name, never read as a label to press)
// glow: a land name's paper-coloured halo, soft and wide (no crisp edge), 0 to 1: how busy the ground under the name is (nameRoom.js); a
// water name has none. weight: the name's font weight (a start's 500, the chosen start's 600, the rest 400)
const GLOW_A = 0.7;   // the glow's peak alpha (at glow 1), drawn twice
export function nameSprite(text, { fs, italic, ink, dpr, halo = null, glow = 0, mark = '', plain = false, peak = '', lake = false, strong = false, weight = 0 }) {
  const sc = lake ? 1 : 0.78, track = (lake ? 0.5 : 0.08) * fs, font = (s) => `${italic && !lake ? 'italic ' : ''}${lake ? 300 : strong ? 600 : weight || 400} ${s}px ${FONT}`;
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
  const h = Math.ceil(fs * 1.4), blur = glow > 0 && !lake ? Math.max(4, fs * 0.6) : 0, pad = blur ? Math.ceil(blur * 1.5) : 0;   // pad: css px of room round the sprite for the glow
  const cv = canvas2d(Math.ceil((w + 4 + 2 * pad) * dpr), Math.ceil((h + 2 * pad) * dpr)), g = cv.getContext('2d');
  g.scale(dpr, dpr); g.translate(pad, pad); g.textBaseline = 'alphabetic'; g.fillStyle = rgba(ink, 1);
  if (halo && lake) { g.shadowColor = rgba(halo, 0.6); g.shadowBlur = Math.max(3, fs * 0.3); }   // the lake's name: a soft shadow, no rim
  else if (blur) {   // a very soft, wide paper glow behind the letters (no stroke, no offset): lifts them off busy relief without an edge
    g.save(); g.shadowColor = rgba(halo, GLOW_A * glow); g.shadowBlur = blur * dpr; g.fillStyle = rgba(halo, 0.01);
    for (let k = 0; k < 2; k++) for (const q of glyphs) { g.font = font(q.s); g.fillText(q.c, 2 + tx + q.x, fs * 1.05); }
    g.restore(); g.fillStyle = rgba(ink, 1);
  }
  for (const q of glyphs) { g.font = font(q.s); g.fillText(q.c, 2 + tx + q.x, fs * 1.05); } if (peak) drawPeak(g, 2 + pk.px, h / 2, fs, rgba(ink, 1), null, 0);
  if (mark) drawMark(g, 2 + gx, fs * 1.05, gh, rgba(ink, 0.95));
  return { cv, w: w + 4, h, pad, dw: w + 4 + 2 * pad, dh: h + 2 * pad };
}
