// A name's leader: a hairline from its mark to the name's near edge, in the name's ink on its outline (rim). Plain canvas, no DOM.
//   drawLeader(g, [sx, sy], L, { ink, rim, alpha, r, dash, cross })
//     L: the laid name ({ x, y, h, align }); r: px the line starts off the mark, toward the name; dash: a note's fine dashes, to the
//     name's nearer half row (else a solid line to its middle row); cross: a small cross at the mark (a sighting's spot). A start's name
//     past a narrow cove's ridge (chartModel.js START_TIERS.wide) takes a solid line from its pin's head.
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
export function drawLeader(g, [sx, sy], L, { ink, rim, alpha = 1, r = 4, dash = false, cross = false }) {
  const ex = L.align === 'right' ? L.x + 2 : L.align === 'left' ? L.x - 2 : L.x, ey = dash ? L.y + (L.y < sy ? L.h * 0.3 : -L.h * 0.3) : L.y;
  const d = Math.hypot(ex - sx, ey - sy) || 1;
  const both = (path, w0, w1, a0, a1) => { path(); g.strokeStyle = rgba(rim, a0); g.lineWidth = w0; g.stroke(); g.strokeStyle = rgba(ink, a1); g.lineWidth = w1; g.stroke(); };
  g.save(); g.globalAlpha = alpha; g.lineCap = 'round';
  g.setLineDash(dash ? [2, 3] : []);
  const [x0, y0] = dash ? [sx + (ex > sx ? r : -r), sy + (ey > sy ? r : -r)] : [sx + ((ex - sx) / d) * r, sy + ((ey - sy) / d) * r];   // off the cross's arms
  both(() => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(ex, ey); }, 2.6, 1, 0.55, 0.9);
  g.setLineDash([]);
  if (cross) both(() => { g.beginPath(); g.moveTo(sx - 2.6, sy - 2.6); g.lineTo(sx + 2.6, sy + 2.6); g.moveTo(sx + 2.6, sy - 2.6); g.lineTo(sx - 2.6, sy + 2.6); }, 3, 1.2, 0.6, 0.95);
  g.restore();
}
