// The chart's sailor marks, each one a thing a captain knows from a paper chart (US Chart No. 1), drawn by one hand: a rock under
// water (a cross), a rock awash (the cross ringed with dots), a wreck (a hull line and three masts), a lateral buoy and beacon in port
// red and starboard green, a warning buoy (cream, an orange band), a mooring buoy (an open ring). Plain canvas 2D, no DOM.
// Every glyph draws at (x, y) in css px on its own cream halo; ink and halo are the ground's pair (ground.js inkFor).
import { TOKENS } from '../../../src/ui/tokens.js';

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const ORANGE = Object.freeze([232, 128, 40]);
const haloed = (g, k, lw, a, halo = 0.6) => { g.strokeStyle = rgba(k.halo, halo); g.lineWidth = lw + 2.2; g.stroke(); g.strokeStyle = rgba(k.ink, a); g.lineWidth = lw; g.stroke(); };

// a rock under water: a "+" 7 px, 1.2 px stroke (Chart No. 1 K13)
export function drawRock(g, x, y, k, awash = false) {
  g.lineCap = 'round'; g.setLineDash([]);
  g.beginPath(); g.moveTo(x - 3.5, y); g.lineTo(x + 3.5, y); g.moveTo(x, y - 3.5); g.lineTo(x, y + 3.5);
  haloed(g, k, 1.2, 0.9);
  if (awash) {   // K11: the cross with four dots
    g.fillStyle = rgba(k.ink, 0.9);
    for (const [dx, dy] of [[-4.6, -4.6], [4.6, -4.6], [-4.6, 4.6], [4.6, 4.6]]) { g.beginPath(); g.arc(x + dx, y + dy, 0.8, 0, Math.PI * 2); g.fill(); }
  }
}
// a wreck: a 12 px hull line with three short masts (K29)
export function drawWreck(g, x, y, k) {
  g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
  g.beginPath(); g.moveTo(x - 6, y + 1); g.lineTo(x - 4.4, y + 3); g.lineTo(x + 4.4, y + 3); g.lineTo(x + 6, y + 1); g.closePath();
  g.moveTo(x - 3.2, y + 1); g.lineTo(x - 3.2, y - 4); g.moveTo(x, y + 1); g.lineTo(x, y - 5.5); g.moveTo(x + 3.2, y + 1); g.lineTo(x + 3.2, y - 4);
  haloed(g, k, 1.1, 0.85);
}
// a lateral buoy: the chart's leaning body in port red or starboard green on a small ring (the chart's buoy point)
export function drawLateralBuoy(g, x, y, green, k, lit = false) {
  const col = green ? TOKENS.stbd : TOKENS.port;
  g.beginPath(); g.moveTo(x + 0.6, y); g.lineTo(x + 3.6, y - 6.5); g.lineTo(x + 5.2, y - 5.8); g.lineTo(x + 2.4, y + 0.4); g.closePath();
  g.strokeStyle = rgba(k.halo, 0.7); g.lineWidth = 2; g.lineJoin = 'round'; g.stroke(); g.fillStyle = rgba(col, 0.95); g.fill();
  g.beginPath(); g.arc(x, y, 1.4, 0, Math.PI * 2); g.fillStyle = rgba(k.halo, 0.9); g.fill(); g.strokeStyle = rgba(k.ink, 0.85); g.lineWidth = 0.8; g.stroke();
  if (lit) { g.beginPath(); g.arc(x + 4.4, y - 7.6, 1.2, 0, Math.PI * 2); g.fillStyle = rgba(col, 0.95); g.fill(); }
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
  g.beginPath(); g.moveTo(x + 0.6, y); g.lineTo(x + 3.6, y - 6.5); g.lineTo(x + 5.2, y - 5.8); g.lineTo(x + 2.4, y + 0.4); g.closePath();
  g.strokeStyle = rgba(k.ink, 0.8); g.lineWidth = 1; g.lineJoin = 'round'; g.stroke(); g.fillStyle = rgba(TOKENS.cream, 0.96); g.fill();
  g.beginPath(); g.moveTo(x + 1.5, y - 2.8); g.lineTo(x + 4.1, y - 2.2); g.strokeStyle = rgba(ORANGE, 0.98); g.lineWidth = 1.5; g.stroke();
  g.beginPath(); g.arc(x, y, 1.4, 0, Math.PI * 2); g.fillStyle = rgba(k.halo, 0.9); g.fill(); g.strokeStyle = rgba(k.ink, 0.85); g.lineWidth = 0.8; g.stroke();
}
// a mooring buoy: an open circle 2.4 px at the closest zoom, a 1.6 px dot at B
export function drawMooring(g, x, y, k, close) {
  g.beginPath(); g.arc(x, y, close ? 2.4 : 0.8, 0, Math.PI * 2);
  if (close) { g.strokeStyle = rgba(k.ink, 0.55); g.lineWidth = 1; g.stroke(); } else { g.fillStyle = rgba(k.ink, 0.45); g.fill(); }
}
