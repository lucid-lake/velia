// The chart's ski runs and lifts (the wide map's resorts, 2026-12-02): OpenStreetMap's downhill pistes and aerialways round the
// resorts inside the chart's drawn range (tools/v2-chart-pistes.py → v2/assets/chart/pistes.json; pistesData.js PISTE_BAKE), in a trail
// map's language printed quietly: runs as fine lines in muted difficulty tones (green, blue, black; double black a little heavier),
// lifts as thin navy lines with small end ticks; off-piste runs (backcountry, freeride) dashed; a run mapped as an area a faint fill. Drawn into the chart's kept ground layer (liveChart.js drawGround: no per-frame cost),
// under the names and the pins; the resorts' names are place names (resortNames), on the overview and closer. Plain JS: no DOM.
//   PISTE                                   the zoom rules and the look
//   pistesWanted(v, w, h, bake)             the geometry's fetch: the view at PISTE.loadMpp or closer over a resort's box
//   decodePistes(json)                      → [{ id, runs: [{ d, pts: Float64Array }], lifts: [Float64Array] }] (world m)
//   drawPistes(g, v, resorts, { w, h, glass }) the runs and lifts in view (v.toPx; the caller checks PISTE.runMpp)
//   resortNames(bake, mpp)                  → the resorts' name rows for the chart's names (empty past PISTE.nameMpp)
export const PISTE = Object.freeze({
  runMpp: 12,      // m a pixel: the runs and lifts drawn at this zoom or closer (Heavenly about 700 px across)
  loadMpp: 12,     // the geometry fetched once the view rests this close over a resort (where the runs would draw)
  nameMpp: 45,     // the resorts' names at this zoom or closer (the whole lake on a 1920 or wider window; not at 1280's 58 m a pixel)
  colours: Object.freeze([[86, 132, 92], [60, 96, 148], [38, 42, 54], [38, 42, 54], [118, 110, 96]]),   // easy, intermediate, advanced, expert, unrated
  runA: 0.82, liftA: 0.78, areaA: 0.12, dash: Object.freeze([4, 3]), lift: Object.freeze([28, 35, 64]), tickPx: 3,
});

const overlaps = (B, x0, z0, x1, z1, m = 0) => B.x1 + m > x0 && B.x0 - m < x1 && B.z1 + m > z0 && B.z0 - m < z1;
const viewBox = (v, w, h) => ({ x0: v.cx - (w / 2) * v.mpp, x1: v.cx + (w / 2) * v.mpp, z0: v.cz - (h / 2) * v.mpp, z1: v.cz + (h / 2) * v.mpp });

export function pistesWanted(v, w, h, bake) {
  if (!v || !bake?.resorts?.length || !(v.mpp <= PISTE.loadMpp)) return false;
  const b = viewBox(v, w, h);
  return bake.resorts.some((r) => overlaps(r.box, b.x0, b.z0, b.x1, b.z1, 1000));
}

const unflat = (f, o) => {
  const n = (f.length - o) / 2, pts = new Float64Array(n * 2);
  let x = f[o], z = f[o + 1]; pts[0] = x; pts[1] = z;
  for (let k = 1; k < n; k++) { x += f[o + 2 * k]; z += f[o + 2 * k + 1]; pts[2 * k] = x; pts[2 * k + 1] = z; }
  return pts;
};
// a run's code: its difficulty (0 easy … 3 expert, 4 unrated) + 8 off-piste + 16 an area
export function decodePistes(json) {
  return (json?.resorts ?? []).map((r) => ({ id: r.id, runs: r.runs.map((f) => ({ d: f[0] & 7, off: !!(f[0] & 8), area: !!(f[0] & 16), pts: unflat(f, 1) })), lifts: r.lifts.map((f) => unflat(f, 0)) }));
}

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
export function drawPistes(g, v, resorts, { w, h, glass = 1, boxes = null } = {}) {
  const P = [0, 0], b = viewBox(v, w, h), lw = Math.min(2.2, Math.max(0.9, 9 / v.mpp));
  let n = 0;
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
  for (const r of resorts) {
    const B = boxes?.[r.id];
    if (B && !overlaps(B, b.x0, b.z0, b.x1, b.z1, 200)) continue;
    const path = (p, close) => { for (let k = 0; k < p.length; k += 2) { v.toPx(p[k], p[k + 1], P); if (k) g.lineTo(P[0], P[1]); else g.moveTo(P[0], P[1]); } if (close) g.closePath(); };
    // the runs mapped as areas (a bowl, a glade): a faint fill in their difficulty's tone, no outline
    for (const run of r.runs) {
      if (!run.area) continue;
      g.beginPath(); path(run.pts, true); g.fillStyle = rgba(PISTE.colours[run.d], PISTE.areaA * glass); g.fill(); n++;
    }
    // the runs by difficulty, the unrated and the easiest first (the harder ones cross over them); off-piste dashed
    for (const off of [false, true]) {
      g.setLineDash(off ? PISTE.dash : []);
      for (const d of [4, 0, 1, 2, 3]) {
        g.beginPath();
        let any = false;
        for (const run of r.runs) {
          if (run.area || run.d !== d || run.off !== off) continue;
          path(run.pts, false); n++; any = true;
        }
        if (any) { g.strokeStyle = rgba(PISTE.colours[d], PISTE.runA * glass); g.lineWidth = off ? lw * 0.8 : lw; g.stroke(); }
      }
    }
    g.setLineDash([]);
    // the lifts: a thin navy line, a small tick across each end
    g.beginPath();
    for (const p of r.lifts) {
      const m = p.length;
      v.toPx(p[0], p[1], P); const ax = P[0], ay = P[1]; g.moveTo(ax, ay);
      for (let k = 2; k < m; k += 2) { v.toPx(p[k], p[k + 1], P); g.lineTo(P[0], P[1]); }
      const bx = P[0], by = P[1], L = Math.hypot(bx - ax, by - ay) || 1, tx = (-(by - ay) / L) * PISTE.tickPx, ty = ((bx - ax) / L) * PISTE.tickPx;
      g.moveTo(ax - tx, ay - ty); g.lineTo(ax + tx, ay + ty); g.moveTo(bx - tx, by - ty); g.lineTo(bx + tx, by + ty);
      n++;
    }
    g.strokeStyle = rgba(PISTE.lift, PISTE.liftA * glass); g.lineWidth = 1; g.stroke();
  }
  g.restore();
  return n;
}

// the resorts' names: place names (upright), after the lake's own and the pins in the layout (pri 2), at the overview and closer
export function resortNames(bake, mpp) {
  if (!bake?.resorts || !(mpp <= PISTE.nameMpp)) return [];
  return bake.resorts.map((r) => ({ id: `ski-${r.id}`, text: r.name, x: r.x, z: r.z, cls: 'A', pri: 2, kind: 'land', resort: true }));
}
