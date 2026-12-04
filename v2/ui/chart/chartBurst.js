// A fireworks mark on the chart: a small engraved starburst (eight rays, long and short, a dot at the heart) in the chart's ink on
// its outline; on the water the cream on navy, as a name on the water. p: the spot in px [x, y].
export function drawBurst(g, p, navy, cream, rgba, alpha) {
  const cx = p[0], cy = p[1];
  const rays = (r0, r1, r2) => { g.beginPath(); for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, r = i % 2 ? r2 : r1; g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); g.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); } };
  g.save(); g.globalAlpha = alpha; g.lineCap = 'round';
  rays(1.8, 6, 3.6); g.strokeStyle = rgba(navy, 0.6); g.lineWidth = 3; g.stroke();
  rays(1.8, 6, 3.6); g.strokeStyle = rgba(cream, 0.95); g.lineWidth = 1.1; g.stroke();
  g.beginPath(); g.arc(cx, cy, 1.1, 0, Math.PI * 2); g.fillStyle = rgba(cream, 0.95); g.fill();
  g.restore();
}
