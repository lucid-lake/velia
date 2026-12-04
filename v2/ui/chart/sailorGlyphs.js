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

// the Services layer's marks (services.js), one hand with the rest: a marina, a pier's spine with three fingers (14 px); a boat ramp, the slip
// running down into a wave (12 px); fuel, the filled pump of a road sign with its window and hose (12 px), the one companion a marina's mark
// carries up close; the Coast Guard station, "CG" as US charts print it. Each in the ground's ink on its halo; s scales the mark
export function drawService(g, kind, x, y, k, s = 1, font = 'sans-serif') {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
  const lw = 1.3 / s;
  g.beginPath();
  if (kind === 'marina') { g.moveTo(-7, 4); g.lineTo(7, 4); for (const fx of [-5, 0, 5]) { g.moveTo(fx, 4); g.lineTo(fx, -5); } }
  else if (kind === 'ramp') { g.moveTo(-6, -4.5); g.lineTo(2, 1.5); g.moveTo(-6, -1); g.lineTo(-1, 2.8); g.moveTo(-6, 4.2); g.bezierCurveTo(-4, 2.6, -2, 2.6, 0, 4.2); g.bezierCurveTo(2, 5.8, 4, 5.8, 6, 4.2); }
  if (kind === 'fuel') {   // the pump's body filled, its window knocked out in the halo, the hose up its side to the nozzle, on a base
    g.moveTo(-5, 6); g.lineTo(-5, -4.6); g.quadraticCurveTo(-5, -6, -3.6, -6); g.lineTo(-0.4, -6); g.quadraticCurveTo(1, -6, 1, -4.6); g.lineTo(1, 6); g.closePath();
    g.moveTo(-6.2, 6); g.lineTo(2.2, 6);
    g.moveTo(1, 0); g.lineTo(2.6, 0); g.lineTo(2.6, 3.4); g.quadraticCurveTo(2.6, 4.6, 3.7, 4.6); g.quadraticCurveTo(4.8, 4.6, 4.8, 3.4); g.lineTo(4.8, -3); g.lineTo(3.4, -4.6);
    g.strokeStyle = rgba(k.halo, 0.65); g.lineWidth = lw + 2.4 / s; g.stroke();
    g.strokeStyle = rgba(k.ink, 0.92); g.lineWidth = lw; g.stroke();
    g.beginPath(); g.moveTo(-5, 6); g.lineTo(-5, -4.6); g.quadraticCurveTo(-5, -6, -3.6, -6); g.lineTo(-0.4, -6); g.quadraticCurveTo(1, -6, 1, -4.6); g.lineTo(1, 6); g.closePath();
    g.fillStyle = rgba(k.ink, 0.92); g.fill();
    g.fillStyle = rgba(k.halo, 0.95); g.fillRect(-3.6, -4.5, 3.2, 2.8);
  } else if (kind === 'cg') {
    g.font = `500 ${11 / s}px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 3 / s; g.strokeStyle = rgba(k.halo, 0.7); g.strokeText('CG', 0, 0.5); g.fillStyle = rgba(k.ink, 0.92); g.fillText('CG', 0, 0.5);
  } else { g.strokeStyle = rgba(k.halo, 0.65); g.lineWidth = lw + 2.4 / s; g.stroke(); g.strokeStyle = rgba(k.ink, 0.92); g.lineWidth = lw; g.stroke(); }
  g.restore();
}
