// Tessie's tiny pin logo (owner, 2026-11-25): a lake monster's head and neck and two humps over a wave line, about 11 px tall, drawn in
// the ink around it (currentColor in the DOM; the chart's name ink on the canvas). One definition for every surface that draws a pin:
// the live chart's name sprites (Path2D of TESSIE_GLYPH.d), the Start plate, the card's mini chart and the phone card (tessieGlyphSvg).
// A pin has it when its row carries `mark` (the flag; Off Fannette's row today).
export const TESSIE_GLYPH = Object.freeze({
  w: 24, h: 14,        // the drawing's own units
  stroke: 1.25,        // px at any size (non-scaling in the DOM; divided by the scale on the canvas)
  title: "Tessie's water",
  d: 'M7 10 C6.4 6.6 6.8 4.2 5.7 3.1 C4.6 2.2 3 2.5 2.3 3.7 L3.7 4.3 M9.6 10 C9.9 6.5 13.3 6.5 13.6 10 M15.2 10 C15.5 7.5 18.1 7.5 18.4 10 M1 11.7 q1.9 -1.5 3.8 0 t3.8 0 t3.8 0 t3.8 0 t3.8 0 t3.8 0',
});
// the DOM mark: an inline svg 11 px tall in the text's ink, titled and labelled for assistive tech
export const tessieGlyphSvg = (cls = 'tg', hPx = 11, sw = 1.25) => {
  const G = TESSIE_GLYPH;
  return `<svg class="${cls}" viewBox="0 0 ${G.w} ${G.h}" width="${+(hPx * G.w / G.h).toFixed(1)}" height="${hPx}" role="img" aria-label="${G.title}" focusable="false"><title>${G.title}</title><path d="${G.d}" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
};
// the canvas mark: drawn at (x, y) = the glyph's left and baseline-bottom, hPx tall, in the context's current stroke style; returns its
// width. lwPx: the stroke's width in px (a wider one under it: the name's outline)
export function drawTessieGlyph(g, x, y, hPx, style = null, lwPx = TESSIE_GLYPH.stroke) {
  const G = TESSIE_GLYPH, s = hPx / G.h, w = G.w * s;
  if (typeof Path2D === 'undefined') return w;
  g.save(); if (style) g.strokeStyle = style;
  g.translate(x, y - hPx); g.scale(s, s); g.lineWidth = lwPx / s; g.lineCap = 'round'; g.lineJoin = 'round';
  g.stroke(new Path2D(G.d)); g.restore();
  return w;
}
export const tessieGlyphWidth = (hPx) => (hPx * TESSIE_GLYPH.w) / TESSIE_GLYPH.h;

// Tessie from above about (0, 0), head up: a head dot and three humps trailing behind it on her spine, about the sloop's length, amber
// over the same dark under-stroke (edge: its colour) (a top view that turns with her heading; no ring, no notch)
export function drawTessieTop(g, k, edge, A) {
  const spine = () => { g.beginPath(); g.moveTo(0, -6.5 * k); g.quadraticCurveTo(0.9 * k, -1 * k, 0, 7.5 * k); };
  const humps = [[-1.6, 1.9, 1.25], [2.3, 1.7, 1.1], [5.6, 1.35, 0.95]];
  spine(); g.lineCap = 'round'; g.strokeStyle = edge; g.lineWidth = 3.4; g.stroke();
  for (const [y, w, hh] of humps) { g.beginPath(); g.ellipse(0.3 * k, y * k, w * k, hh * k * 1.25, 0, 0, Math.PI * 2); g.lineWidth = 3.2; g.stroke(); }
  g.beginPath(); g.arc(0, -6.6 * k, 1.7 * k, 0, Math.PI * 2); g.lineWidth = 3.2; g.stroke();
  spine(); g.strokeStyle = A(0.95); g.lineWidth = 1.2; g.stroke();
  for (const [y, w, hh] of humps) { g.beginPath(); g.ellipse(0.3 * k, y * k, w * k, hh * k * 1.25, 0, 0, Math.PI * 2); g.fillStyle = A(0.35); g.fill(); g.strokeStyle = A(1); g.lineWidth = 1.4; g.stroke(); }
  g.beginPath(); g.arc(0, -6.6 * k, 1.7 * k, 0, Math.PI * 2); g.fillStyle = A(1); g.fill();
}
