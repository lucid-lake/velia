// The chart's title block (desktop and tablet; the phone's card prints its own credit): what the depths are measured in and from, and where the
// map's data comes from. Two quiet lines in the free map's lower corners, drawn by the chart (liveChart.js) over the ground in the ink that reads there.
//   titleBlock(ins, w, h)                       → { datum, credit: { text, x, y, align }, boxes }: the lines' places and the room each keeps from the names
//   drawTitleBlock(g, tb, inkOver, v, rgba)     the lines in the ground's ink (inkOver(points, v) → { ink, halo })
import { UI } from '../../../src/ui/tokens.js';

export const TITLE = Object.freeze({
  datum: 'Depths in metres below the lake surface. Not for navigation.',
  credit: 'Map data \u00a9 OpenStreetMap contributors \u00b7 USGS \u00b7 TRPA',
  fs: 11, datumA: 0.9, creditA: 0.8, edge: 18, base: 8,
});
export function titleBlock(ins, w, h) {
  const T = TITLE, y = h - (ins.bottom ?? 0) - T.base, xl = (ins.left ?? 0) + T.edge, xr = w - (ins.right ?? 0) - T.edge;
  const dw = T.datum.length * T.fs * 0.5, cw = T.credit.length * T.fs * 0.5;   // about: the keep boxes
  return {
    datum: { text: T.datum, x: xl, y, align: 'left' }, credit: { text: T.credit, x: xr, y, align: 'right' },
    boxes: [[xl - 4, y - T.fs - 3, xl + dw, y + 4], [xr - cw, y - T.fs - 3, xr + 4, y + 4]],
  };
}
export function drawTitleBlock(g, tb, inkOver, v, rgba) {
  const T = TITLE;
  g.save(); g.font = `italic 400 ${T.fs}px ${UI}`; g.textBaseline = 'alphabetic'; g.lineJoin = 'round';
  for (const [L, a] of [[tb.datum, T.datumA], [tb.credit, T.creditA]]) {
    const wd = g.measureText(L.text).width, x0 = L.align === 'right' ? L.x - wd : L.x;
    const k = inkOver([[x0, L.y - 4], [x0 + wd / 2, L.y - 4], [x0 + wd, L.y - 4]], v);
    g.textAlign = L.align; g.lineWidth = 2.6; g.strokeStyle = rgba(k.halo, 0.5); g.strokeText(L.text, L.x, L.y); g.fillStyle = rgba(k.ink, a); g.fillText(L.text, L.x, L.y);
  }
  g.restore();
}
