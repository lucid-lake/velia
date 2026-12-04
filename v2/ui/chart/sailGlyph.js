// Sail's tiny logo: a sloop's mast, mainsail and jib over its hull line, about the size of Tessie's (tessieGlyph.js), drawn in the
// ink around it. The map's name sprites no longer carry it (the pin and the name's size mark a start); the card that opens on a pin shows
// it beside the title (sailGlyphSvg), with Tessie's when the start offers her.
export const SAIL_GLYPH = Object.freeze({
  w: 14, h: 14,        // the drawing's own units
  stroke: 1.25,        // px at any size (divided by the scale on the canvas)
  title: 'A Sail start',
  d: 'M6.4 1 L6.4 10.4 M7.7 2.2 L12.6 9.6 L7.7 9.6 Z M5.1 3.6 L1.6 9.6 L5.1 9.6 Z M1 11.8 L13 11.8',
});
// the canvas mark: drawn at (x, y) = the glyph's left and baseline-bottom, hPx tall, in the given stroke style; returns its width
export function drawSailGlyph(g, x, y, hPx, style = null, lwPx = SAIL_GLYPH.stroke) {
  const G = SAIL_GLYPH, s = hPx / G.h, w = G.w * s;
  if (typeof Path2D === 'undefined') return w;
  g.save(); if (style) g.strokeStyle = style;
  g.translate(x, y - hPx); g.scale(s, s); g.lineWidth = lwPx / s; g.lineCap = 'round'; g.lineJoin = 'round';
  g.stroke(new Path2D(G.d)); g.restore();
  return w;
}
export const sailGlyphWidth = (hPx) => (hPx * SAIL_GLYPH.w) / SAIL_GLYPH.h;
// the DOM mark: an inline svg in the text's ink, labelled for assistive tech (no <title>: the card's name reads from its own element)
export const sailGlyphSvg = (cls = 'sg', hPx = 16) => {
  const G = SAIL_GLYPH;
  return `<svg class="${cls}" viewBox="0 0 ${G.w} ${G.h}" width="${+(hPx * G.w / G.h).toFixed(1)}" height="${hPx}" role="img" aria-label="${G.title}" focusable="false"><path d="${G.d}" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
};

// the sloop's outline about (0, 0), bow up, k px a unit (the player's mark and, at 0.7, the quiet second mark)
export function sloopPath(g, k) {
  g.beginPath(); g.moveTo(0, -7.5 * k); g.bezierCurveTo(3.6 * k, -3.5 * k, 3.4 * k, 3 * k, 2.4 * k, 5.5 * k); g.lineTo(-2.4 * k, 5.5 * k); g.bezierCurveTo(-3.4 * k, 3 * k, -3.6 * k, -3.5 * k, 0, -7.5 * k); g.closePath();
}
