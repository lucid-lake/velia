// Two of the live chart's own strokes (liveChart.js draws them over the ground, under the names): the track and the wind's arrow.
//   drawTrack(g, v, tr, { keepN, I, E })   a thin cream line on a navy edge over the last keepN points, fading in four steps (oldest
//     faintest); a jump between two points (a new start, a move by the storm: chartActions.js trackJump) breaks the line, so no stroke
//     crosses water she never sailed. v: the chart's view (toPx); I(a), E(a): the ink and its edge
//   windArrow(g, v, wind, ax, ay)   the wind's arrow centred at (ax, ay), pointing where the wind blows (wind.fromRad): the path only,
//     stroked by the caller in the ink its ground picks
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
