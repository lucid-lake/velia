// The harbour's pin (docking phase 1): a mooring cleat in a ring, the chart's own hand: the birthplace pin's navy disc and
// cream ring, a 1.3 px round-capped stroke, amber when lit. It marks the birthplace that starts tied up in a slip (a row with a
// `berth`: the harbour by Camp Richardson). One definition for every surface that draws the pin: the live chart's canvas (the
// home card's chart and the in-game map: drawHarbourGlyph) and the first card's mini chart (harbourGlyphSvg).
export const HARBOUR_GLYPH = Object.freeze({
  box: 24,             // the drawing's own units (a square)
  stroke: 1.3,         // px at any size (the anchorage's and the birthplace's weight)
  ring: 1,             // px: the ring round it (the birthplace pin's tick weight)
  title: 'Harbour',
  // the cleat seen from the side: the horns' bar curling up at both ends, its two legs, the deck under it (centred on 12, 12)
  d: 'M3.2 8.8 Q4.6 11.6 8.6 11.6 H15.4 Q19.4 11.6 20.8 8.8 M9.4 11.6 L8.4 15.2 M14.6 11.6 L15.6 15.2 M5.6 15.2 H18.4',
});
// the ring's radius for a glyph px tall (the disc and the ring sit 1.5 px outside the drawing's box)
export const harbourRingR = (px) => px / 2 + 1.5;

// the canvas pin: centred at (x, y), px tall; ink: the stroke colour (cream, amber lit); disc: the navy behind it
export function drawHarbourGlyph(g, x, y, px, ink, disc) {
  const G = HARBOUR_GLYPH, r = harbourRingR(px), s = px / G.box;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = disc; g.fill();
  g.lineWidth = G.ring; g.strokeStyle = ink; g.stroke();
  if (typeof Path2D === 'undefined') return r;
  g.save(); g.translate(x - px / 2, y - px / 2); g.scale(s, s);
  g.lineWidth = G.stroke / s; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = ink;
  g.stroke(new Path2D(G.d)); g.restore();
  return r;
}

// the DOM mark: the cleat's path alone in the 24-unit box (the pin's own ring and disc are the card's), in the text's ink
export const harbourGlyphSvg = (cls = 'hg', px = 16) => {
  const G = HARBOUR_GLYPH;
  return `<svg class="${cls}" viewBox="0 0 ${G.box} ${G.box}" width="${px}" height="${px}" role="img" aria-label="${G.title}" focusable="false"><title>${G.title}</title><path d="${G.d}" fill="none" stroke="currentColor" stroke-width="${G.stroke}" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>`;
};
