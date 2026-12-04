// The chart's sailor marks, each one a thing a captain knows from a paper chart (US Chart No. 1), drawn by one hand: a rock under
// water (a cross), a rock awash (the cross ringed with dots), a wreck (a hull line and three masts), a lateral buoy and beacon in port
// red and starboard green, a warning buoy (cream, an orange band), a mooring buoy (an open ring). Plain canvas 2D, no DOM.
// Every glyph draws at (x, y) in css px on its own cream halo; ink and halo are the ground's pair (ground.js inkFor).
import { TOKENS } from '../../../src/ui/tokens.js';

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const ORANGE = Object.freeze([232, 128, 40]);
const haloed = (g, k, lw, a, halo = 0.6) => { g.strokeStyle = rgba(k.halo, halo); g.lineWidth = lw + 2.2; g.stroke(); g.strokeStyle = rgba(k.ink, a); g.lineWidth = lw; g.stroke(); };

// a rock under water: a "+" 7 px, 1.2 px stroke (Chart No. 1 K13)
export function drawRock(g, x, y, k, awash = false, r = 3.5) {
  g.lineCap = 'round'; g.setLineDash([]);
  g.beginPath(); g.moveTo(x - r, y); g.lineTo(x + r, y); g.moveTo(x, y - r); g.lineTo(x, y + r);
  haloed(g, k, 1.2, 0.9);
  if (awash) {   // K11: the cross with four dots
    g.fillStyle = rgba(k.ink, 0.9);
    for (const [dx, dy] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]].map(([a, b]) => [a * r * 1.0, b * r * 1.0])) { g.beginPath(); g.arc(x + dx, y + dy, 0.8, 0, Math.PI * 2); g.fill(); }
  }
}
// a wreck: a 12 px hull line with three short masts (K29)
export function drawWreck(g, x, y, k) {
  g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
  g.beginPath(); g.moveTo(x - 6, y + 1); g.lineTo(x - 4.4, y + 3); g.lineTo(x + 4.4, y + 3); g.lineTo(x + 6, y + 1); g.closePath();
  g.moveTo(x - 3.2, y + 1); g.lineTo(x - 3.2, y - 4); g.moveTo(x, y + 1); g.lineTo(x, y - 5.5); g.moveTo(x + 3.2, y + 1); g.lineTo(x + 3.2, y - 4);
  haloed(g, k, 1.1, 0.85);
}
// a lateral buoy: the chart's leaning body, 9 px tall and 3.5 wide, in port red or starboard green with an edge of its own darker colour (no
// hard outline), on a 1.4 px position ring at its base
const darker = (c, f = 0.55) => [c[0] * f, c[1] * f, c[2] * f];
// 9 px tall, 4.8 wide at the foot, 3.3 at the head
const buoyBody = (g, x, y) => {
  g.beginPath(); g.moveTo(x - 2.1, y - 0.4); g.lineTo(x + 2.7, y - 0.4); g.lineTo(x + 3.1, y - 9.2); g.lineTo(x - 0.2, y - 9.2); g.closePath();
};
export function drawLateralBuoy(g, x, y, green, k, lit = false) {
  const col = green ? TOKENS.stbd : TOKENS.port;
  buoyBody(g, x, y); g.strokeStyle = rgba(k.halo, 0.85); g.lineWidth = 3.4; g.lineJoin = 'round'; g.stroke();
  g.fillStyle = rgba(col, 1); g.fill(); g.strokeStyle = rgba(darker(col, 0.45), 0.95); g.lineWidth = 0.9; g.stroke();
  g.beginPath(); g.arc(x + 0.4, y, 2.2, 0, Math.PI * 2); g.fillStyle = rgba(k.halo, 0.55); g.fill(); g.strokeStyle = rgba(k.ink, 0.85); g.lineWidth = 1; g.stroke();
  if (lit) { g.beginPath(); g.arc(x + 3.6, y - 11.2, 1.4, 0, Math.PI * 2); g.fillStyle = rgba(col, 0.98); g.fill(); }
}
// a lateral beacon: a 7 px stake with a 3 px top in the side's colour
export function drawBeacon(g, x, y, green, k) {
  const col = green ? TOKENS.stbd : TOKENS.port;
  g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y - 7);
  g.strokeStyle = rgba(k.halo, 0.7); g.lineWidth = 3.4; g.stroke(); g.strokeStyle = rgba(k.ink, 0.9); g.lineWidth = 1.2; g.stroke();
  g.beginPath(); g.moveTo(x, y - 7); g.lineTo(x, y - 10);
  g.strokeStyle = rgba(k.halo, 0.7); g.lineWidth = 4.2; g.stroke(); g.strokeStyle = rgba(col, 0.98); g.lineWidth = 2.6; g.stroke();
}
// a warning (special-purpose) buoy: the no-wake buoy's body in cream with an orange band, no claimed meaning
export function drawSpecialBuoy(g, x, y, k) {
  buoyBody(g, x, y);
  g.strokeStyle = rgba(k.halo, 0.75); g.lineWidth = 2.6; g.lineJoin = 'round'; g.stroke(); g.fillStyle = rgba(TOKENS.cream, 0.98); g.fill(); g.strokeStyle = rgba(k.ink, 0.7); g.lineWidth = 0.7; g.stroke();
  g.beginPath(); g.moveTo(x + 1.5, y - 4.4); g.lineTo(x + 3.6, y - 4.0); g.strokeStyle = rgba(ORANGE, 0.98); g.lineWidth = 1.8; g.stroke();
  g.beginPath(); g.arc(x + 0.4, y, 2.2, 0, Math.PI * 2); g.fillStyle = rgba(k.halo, 0.55); g.fill(); g.strokeStyle = rgba(k.ink, 0.85); g.lineWidth = 1; g.stroke();
}
// a mooring buoy: a 3.6 px ring with a 1 px stalk on top (a plain circle reads as a bubble)
export function drawMooring(g, x, y, k) {
  g.beginPath(); g.arc(x, y, 1.8, 0, Math.PI * 2); g.moveTo(x, y - 1.8); g.lineTo(x, y - 4.4);
  g.strokeStyle = rgba(k.ink, 0.6); g.lineWidth = 1; g.lineCap = 'round'; g.stroke();
}

// the layer switch's two icons (liveChart.js legendMark): Depth, a contour's bends with the keel line dotted over a solid one; Marks, the
// lateral buoy's leaning body on its ring; Wind, three streaks
export function drawSailorIcon(g, id, x, y, ink) {
  g.lineCap = 'round'; g.strokeStyle = rgba(ink, 0.92); g.fillStyle = rgba(ink, 0.95);
  if (id === 'depth') {
    g.lineWidth = 1.3; g.beginPath(); g.moveTo(x - 9, y + 5); g.bezierCurveTo(x - 5, y - 1, x + 1, y + 7, x + 9, y + 1); g.stroke();
    g.setLineDash([1.8, 2.6]); g.lineWidth = 1.2; g.beginPath(); g.moveTo(x - 9, y - 2); g.bezierCurveTo(x - 5, y - 8, x + 1, y, x + 9, y - 6); g.stroke(); g.setLineDash([]);
  } else if (id === 'wind') {   // three streaks of unequal length, the longest bent
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x - 9, y - 5); g.lineTo(x + 5, y - 5); g.bezierCurveTo(x + 9, y - 5, x + 9, y - 10, x + 5, y - 10); g.stroke();
    g.beginPath(); g.moveTo(x - 9, y); g.lineTo(x + 9, y); g.stroke();
    g.beginPath(); g.moveTo(x - 9, y + 5); g.lineTo(x + 2, y + 5); g.stroke();
  } else {
    g.beginPath(); g.moveTo(x - 2, y + 7); g.lineTo(x + 3, y - 8); g.lineTo(x + 6.5, y - 6.6); g.lineTo(x + 1.6, y + 7.4); g.closePath(); g.fill();
    g.lineWidth = 1.4; g.beginPath(); g.arc(x - 3, y + 7.5, 2.6, 0, Math.PI * 2); g.stroke();
  }
}
