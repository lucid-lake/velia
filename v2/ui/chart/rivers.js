// The chart's rivers, creeks and marshes (riversData.js: the USGS National Hydrography Dataset, tools/v2-chart-rivers.py), drawn into
// the kept ground layer over the sheets and under the sailor layers, the names and the pins. Plain JS: no DOM.
//   RIVER                               the zoom rules and the look
//   decodeRivers(bake)                  → { lines: [{ river, box, pts: Float64Array }], marshes: [{ box, pts }] } (world m)
//   drawRivers(g, v, rv, { w, h, glass }) → the count drawn: the marshes (a pale reed-green fill with rows of short tufts up close),
//                                        the rivers from the whole lake in, the creeks from RIVER.creekMpp in
export const RIVER = Object.freeze({
  riverMpp: 80,    // m a pixel: the rivers (the Upper Truckee) drawn at this zoom or closer (the whole lake too)
  creekMpp: 12,    // the creeks
  tuftMpp: 6,      // the marsh's tufts (the chart's reed symbol) at this zoom or closer
  ink: Object.freeze([70, 128, 182]), marsh: Object.freeze([120, 156, 128]),
  riverPx: 1.6, creekPx: 1, lineA: 0.85, fillA: 0.3, tuftA: 0.55, tuftPx: 14,
});

const boxOf = (pts) => {
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) { x0 = Math.min(x0, pts[i]); x1 = Math.max(x1, pts[i]); z0 = Math.min(z0, pts[i + 1]); z1 = Math.max(z1, pts[i + 1]); }
  return { x0, z0, x1, z1 };
};
const unflat = (f, o) => {
  const pts = new Float64Array(f.length - o);
  let x = f[o], z = f[o + 1]; pts[0] = x; pts[1] = z;
  for (let k = o + 2, i = 2; k < f.length; k += 2, i += 2) { x += f[k]; z += f[k + 1]; pts[i] = x; pts[i + 1] = z; }
  return pts;
};
export function decodeRivers(bake) {
  const lines = (bake?.lines ?? []).map((f) => { const pts = unflat(f, 1); return { river: f[0] === 1, box: boxOf(pts), pts }; });
  const marshes = (bake?.marshes ?? []).map((f) => { const pts = unflat(f, 0); return { box: boxOf(pts), pts }; });
  return { lines, marshes };
}

const rgba = (c, a) => `rgb(${c[0]} ${c[1]} ${c[2]} / ${a.toFixed(3)})`;
export function drawRivers(g, v, rv, { w, h, glass = 1 } = {}) {
  if (!rv || !(v.mpp <= RIVER.riverMpp)) return 0;
  const [wx0, wz0] = v.toWorld(0, 0), [wx1, wz1] = v.toWorld(w, h), P = [0, 0];
  const seen = (b) => b.x1 >= wx0 && b.x0 <= wx1 && b.z1 >= wz0 && b.z0 <= wz1;
  const path = (pts, close) => {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) { v.toPx(pts[i], pts[i + 1], P); if (i) g.lineTo(P[0], P[1]); else g.moveTo(P[0], P[1]); }
    if (close) g.closePath();
  };
  let n = 0;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
  for (const m of rv.marshes) {
    if (!seen(m.box)) continue;
    path(m.pts, true); g.fillStyle = rgba(RIVER.marsh, RIVER.fillA * glass); g.fill(); n++;
    if (v.mpp <= RIVER.tuftMpp) {   // rows of short tufts inside the marsh, on a fixed world grid so they hold still as the map pans
      g.save(); g.clip();
      const s = RIVER.tuftPx * v.mpp, b = m.box;
      g.beginPath();
      for (let z = Math.floor(b.z0 / s) * s, row = 0; z <= b.z1; z += s, row++) {
        for (let x = Math.floor(b.x0 / s) * s + (row % 2 ? s / 2 : 0); x <= b.x1; x += s) {
          v.toPx(x, z, P); g.moveTo(P[0] - 3, P[1]); g.lineTo(P[0] + 3, P[1]); g.moveTo(P[0], P[1]); g.lineTo(P[0], P[1] - 3.5);
          g.moveTo(P[0] - 2.2, P[1]); g.lineTo(P[0] - 3, P[1] - 2.5); g.moveTo(P[0] + 2.2, P[1]); g.lineTo(P[0] + 3, P[1] - 2.5);
        }
      }
      g.strokeStyle = rgba(RIVER.marsh, RIVER.tuftA * glass); g.lineWidth = 1; g.stroke(); g.restore();
    }
  }
  for (const l of rv.lines) {
    if (!(l.river || v.mpp <= RIVER.creekMpp) || !seen(l.box)) continue;
    path(l.pts, false); g.strokeStyle = rgba(RIVER.ink, RIVER.lineA * glass); g.lineWidth = l.river ? RIVER.riverPx : RIVER.creekPx; g.stroke(); n++;
  }
  g.restore();
  return n;
}
