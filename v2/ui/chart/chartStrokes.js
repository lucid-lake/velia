// The live chart's own strokes (liveChart.js draws them over the ground): the track, the wind's arrow, the scale and the far word.
//   drawTrack(g, v, tr, { keepN, I, E })   a thin cream line on a navy edge over the last keepN points, fading in four steps (oldest
//     faintest); a jump between two points (a new start, a move by the storm: chartActions.js trackJump) breaks the line, so no stroke
//     crosses water she never sailed. v: the chart's view (toPx); I(a), E(a): the ink and its edge
//   windArrow(g, v, wind, ax, ay)   the wind's arrow centred at (ax, ay), pointing where the wind blows (wind.fromRad): the path only,
//     stroked by the caller in the ink its ground picks
//   drawScale(g, sc, k, rgba, stamp)   the scale bar in nautical miles and north beside it (liveChart.js scaleGeo: sc { nm, x0, x1, y, nx }),
//     in the ink pair k ({ ink, halo }) its ground picks; rgba(c, a) the colour, stamp(g, t, k, o, x, y) the chart's 11 px words
//   farWord(g, b, at, H, edge, ink)   the boat past the chart's edge (chartModel.js boatMark: b.far): how far and which way ("3 km NE ›"),
//     under her mark in the top half, over it in the bottom half
import { trackJump } from './chartActions.js';
import { UI } from '../../../src/ui/tokens.js';

const P = [0, 0];
export function drawTrack(g, v, tr, { keepN, I, E }) {
  const n = tr.length, keep = Math.min(n, keepN), parts = 4;
  g.setLineDash([]);
  for (let p = 0; p < parts; p++) {
    const a0 = n - keep + Math.floor((keep * p) / parts), a1 = n - keep + Math.floor((keep * (p + 1)) / parts);
    if (a1 - a0 < 1) continue;
    g.beginPath(); v.toPx(tr[Math.max(0, a0 - 1)].x, tr[Math.max(0, a0 - 1)].z, P); g.moveTo(P[0], P[1]);
    for (let i = a0; i < a1; i++) {
      const q = tr[Math.max(0, i - 1)]; v.toPx(tr[i].x, tr[i].z, P);
      if (trackJump(q, tr[i])) g.moveTo(P[0], P[1]); else g.lineTo(P[0], P[1]);
    }
    const ta = 0.18 + 0.5 * ((p + 1) / parts);
    g.strokeStyle = E(0.5 * ta); g.lineWidth = 3.2; g.stroke(); g.strokeStyle = I(ta + 0.15); g.lineWidth = 1.2; g.stroke();
  }
}

export function windArrow(g, v, wind, ax, ay) {
  const [ux, uy] = v.dirPx(wind.fromRad), L2 = 18;
  const bx = ax + ux * L2 / 2, by = ay + uy * L2 / 2, hx = ax - ux * L2 / 2, hy = ay - uy * L2 / 2, px = -uy, py = ux;
  g.beginPath(); g.moveTo(bx, by); g.lineTo(hx, hy);
  g.moveTo(hx + ux * 4.5 + px * 3.2, hy + uy * 4.5 + py * 3.2); g.lineTo(hx, hy); g.lineTo(hx + ux * 4.5 - px * 3.2, hy + uy * 4.5 - py * 3.2);
}

export function farWord(g, b, at, H, edge, ink) {
  const t = `${b.km} km ${b.dir} ›`, ty = at[1] < H / 2 ? at[1] + 26 : at[1] - 26;
  g.font = `500 11px ${UI}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 3; g.strokeStyle = edge; g.strokeText(t, at[0], ty); g.fillStyle = ink; g.fillText(t, at[0], ty);
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
}

export function drawScale(g, { nm, x0, x1, y, nx }, k, rgba, stamp) {
  const line = () => {
    g.lineJoin = 'round'; g.strokeStyle = rgba(k.halo, 0.8); g.lineWidth = 3.4; g.stroke(); g.strokeStyle = rgba(k.ink, 0.92); g.lineWidth = 1.2; g.stroke();
  };
  const text = (t, x, ty, align = 'center') => stamp(g, t, k, { size: 11, align }, x, ty);
  // the bar with ticks at 0, half and the end; '0' under its left end, the length under its right (11 px)
  g.beginPath(); g.moveTo(x0, y - 5); g.lineTo(x0, y); g.lineTo(x1, y); g.lineTo(x1, y - 5);
  g.moveTo((x0 + x1) / 2, y); g.lineTo((x0 + x1) / 2, y - 3); line();
  text('0', x0, y + 13); text(`${nm === 0.25 ? '¼' : nm === 0.5 ? '½' : nm} nm`, x1 + 6, y + 13, 'right');
  // north: a half-filled arrow (the compass rose's hand), the N above it
  const ny = y + 2, tip = [nx, ny - 14], bl = [nx - 4.5, ny], br = [nx + 4.5, ny], nt = [nx, ny - 4.5];
  g.beginPath(); g.moveTo(...tip); g.lineTo(...bl); g.lineTo(...nt); g.lineTo(...br); g.closePath(); line();
  g.beginPath(); g.moveTo(...tip); g.lineTo(...bl); g.lineTo(...nt); g.closePath(); g.fillStyle = rgba(k.ink, 0.92); g.fill();
  text('N', nx, ny - 17);
}
