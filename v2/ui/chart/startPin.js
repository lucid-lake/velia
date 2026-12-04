// The start pin: a teardrop in the chart's engraved hand, the way a map marks "start here". Cream fill, navy ink and a fine navy
// outline, so it reads on water and on land; a small pennant in its head (not the fireworks' starburst, Tessie's notes or the
// anchorage's anchor); the chosen start's head amber. Its tip stands on the start's point and its name beside the head, never under the
// tip. One definition for every surface that draws it: the live chart's canvas (the entrance, the menu and the in-game map:
// drawStartPin), the first card's mini chart and the point's card (startPinSvg). The harbour (a berth start) wears the same pin with its
// cleat (harbourGlyph.js) in the head in place of the pennant.
import { HARBOUR_GLYPH } from './harbourGlyph.js';

export const START_PIN = Object.freeze({
  mouse: Object.freeze({ H: 22, R: 7.2 }),   // px tall and the head's radius, on a pointer
  touch: Object.freeze({ H: 26, R: 8.5 }),   // a finger's (the hit area is 44 px wide and tall besides)
  navy: Object.freeze([14, 26, 66]), cream: Object.freeze([239, 230, 210]), amber: Object.freeze([247, 192, 96]),   // #F7C060 when chosen
  outline: 1.4,   // px
});
export const startPinSize = (touch) => (touch ? START_PIN.touch : START_PIN.mouse);
// the head's centre, px above the tip
export const startPinHead = (s) => s.H - s.R;
// the tangent points where the sides meet the head (px from the tip's x, up from the tip): ± tx at height ty
function geom(s) {
  const d = s.H - s.R, al = Math.acos(s.R / d);
  return { d, al, tx: s.R * Math.sin(al), ty: d - s.R * Math.cos(al) };
}
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

// the canvas pin: its tip at (x, y); s: startPinSize(); lit: the chosen start (amber head); a: alpha; harbour: the cleat in the head
export function drawStartPin(g, x, y, s, { lit = false, a = 1, harbour = false } = {}) {
  const { d, al, tx, ty } = geom(s), cy = y - d, ink = rgba(START_PIN.navy, a), k = s.R / 7.2;
  g.save(); g.setLineDash([]); g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath(); g.moveTo(x, y); g.lineTo(x - tx, y - ty); g.arc(x, cy, s.R, Math.PI / 2 + al, Math.PI * 2.5 - al, false); g.closePath();
  g.fillStyle = rgba(lit ? START_PIN.amber : START_PIN.cream, a); g.fill();
  g.lineWidth = START_PIN.outline; g.strokeStyle = ink; g.stroke();
  if (harbour) {
    if (typeof Path2D !== 'undefined') {
      const sc = (1.3 * s.R) / 17.6;
      g.translate(x - 12 * sc, cy - 12 * sc); g.scale(sc, sc); g.lineWidth = 1.25 / sc; g.stroke(new Path2D(HARBOUR_GLYPH.d));
    }
  } else {
    g.beginPath(); g.moveTo(x - 1.9 * k, cy + 3.5 * k); g.lineTo(x - 1.9 * k, cy - 3.7 * k); g.lineWidth = 1.2; g.stroke();
    g.beginPath(); g.moveTo(x - 1.9 * k, cy - 3.7 * k); g.lineTo(x + 3.5 * k, cy - 1.6 * k); g.lineTo(x - 1.9 * k, cy + 0.5 * k); g.closePath(); g.fillStyle = ink; g.fill();
  }
  g.restore();
}
// the DOM pin (the point's card, the first card's mini chart): px tall; the colours come from the svg's own classes (fill and stroke
// are set here so it reads anywhere), lit: amber
export function startPinSvg(cls = 'pn', px = 18, { lit = false, harbour = false } = {}) {
  const s = START_PIN.mouse, { d, al, tx, ty } = geom(s), w = 2 * s.R + 3, hgt = s.H + 3, f = (n) => +n.toFixed(2);
  const body = `M0 0 L${f(-tx)} ${f(-ty)} A${s.R} ${s.R} 0 1 1 ${f(tx)} ${f(-ty)} Z`;
  const NV = '#0E1A42', T = `${f(-d - 12 * 0.53)}`;
  const inner = harbour
    ? `<path d="${HARBOUR_GLYPH.d}" transform="translate(${f(-12 * 0.53)} ${T}) scale(.53)" fill="none" stroke="${NV}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`
    : `<path d="M-1.9 ${f(-d + 3.5)} V${f(-d - 3.7)}" stroke="${NV}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`
      + `<path d="M-1.9 ${f(-d - 3.7)} L3.5 ${f(-d - 1.6)} L-1.9 ${f(-d + 0.5)} Z" fill="${NV}" stroke="${NV}" stroke-width=".8" stroke-linejoin="round"/>`;
  const box = `${f(-w / 2)} ${f(-hgt + 1.5)} ${f(w)} ${f(hgt)}`;
  return `<svg class="${cls}" viewBox="${box}" width="${f((px * w) / hgt)}" height="${px}" role="img" aria-label="A start" focusable="false">`
    + `<path d="${body}" fill="${lit ? '#F7C060' : '#EFE6D2'}" stroke="${NV}" stroke-width="${START_PIN.outline}" stroke-linejoin="round"/>${inner}</svg>`;
}
// where a start's name sits off its pin (px, from the tip): beside the head (its middle on the head's), right then left, then above the
// head, then slid along the sides and further out; none under the tip. fs: the name's size
export function startPinSpots(s, fs) {
  const o = s.R + 5, hc = -(s.H - s.R), up = -s.H - fs / 2 - 4;
  const out = [[o, hc, 'left'], [-o, hc, 'right'], [0, up, 'center'], [o, hc - 10, 'left'], [-o, hc - 10, 'right'], [o, hc + 8, 'left'], [-o, hc + 8, 'right'], [o, hc - 20, 'left'], [-o, hc - 20, 'right'], [o - s.R, up - 2, 'left'], [-(o - s.R), up - 2, 'right']];
  for (const e of [12, 24]) out.push([o + e, hc, 'left'], [-o - e, hc, 'right'], [0, up - e, 'center'], [o + e, hc - 10, 'left'], [-o - e, hc - 10, 'right']);
  for (const e of [12, 24]) out.push([o - s.R, up - 2 - e, 'left'], [-(o - s.R), up - 2 - e, 'right']);   // above the head, slid up beside it (clear of a neighbour's name on the head's row)
  for (const e of [40]) out.push([o + e, hc, 'left'], [-o - e, hc, 'right'], [o + e, hc - 10, 'left'], [o + e, hc + 10, 'left']);   // out over the water a cove's land leaves (the last tries: the far tiers)
  for (const e of [56, 72]) out.push([o + e, hc, 'left'], [-o - e, hc, 'right']);   // on the head's row past a narrow cove's ridge (the widest tier: where it reads)
  return out;
}
