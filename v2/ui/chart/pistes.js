// The chart's ski runs and lifts (the wide map's resorts, 2026-12-02): OpenStreetMap's downhill pistes and aerialways round the
// resorts inside the chart's drawn range (tools/v2-chart-pistes.py → v2/assets/chart/pistes.json; pistesData.js PISTE_BAKE), in a trail
// map's language printed quietly: runs as fine lines in muted difficulty tones (green, blue, black; double black a little heavier),
// lifts as thin navy lines with small end ticks; off-piste runs (backcountry, freeride) dashed; a run mapped as an area a faint fill. Drawn into the chart's kept ground layer (liveChart.js drawGround: no per-frame cost),
// under the names and the pins; the resorts' names are place names (resortNames) at every zoom, the whole lake too (most people know
// Tahoe by its ski resorts). Plain JS: no DOM.
//   PISTE                                   the zoom rules and the look
//   pistesWanted(v, w, h, bake)             the geometry's fetch: the view at PISTE.loadMpp or closer over a resort's box
//   decodePistes(json)                      → [{ id, runs: [{ d, pts: Float64Array }], lifts: [Float64Array] }] (world m)
//   drawPistes(g, v, resorts, { w, h, glass }) the runs and lifts in view (v.toPx; the caller checks PISTE.runMpp)
//   resortNames(bake, mpp, box)             → the resorts' name rows for the chart's names (those whose spot lies in box, the drawn ground)
//   resortLabels(bake, mpp, { box, fs })    → the same rows laid out as the chart sets them: the peak tick on the spot, the name's sides and fallbacks
//   onLand(heightAt, view)                  → the layout's clear test: a land name (a town, a start, a resort, a point) only where no point of its glyphs lies on the lake, a water name only on water (a far one: the far ground has no depth)
//   fullGround(box, fadeM)                  the far ground's box less its fade into the paper (where a resort's name may stand)
//   peakW(fs), peakDx(fs, side)             the peak tick's width and the name's anchor off its spot (px)
//   peakFit(peak, fs, w), drawPeak(…)       the tick in a name's sprite: the letters' shift and the tick's x; the tick drawn (liveChart nameSprite)
export const PISTE = Object.freeze({
  runMpp: 12,      // m a pixel: the runs and lifts drawn at this zoom or closer (Heavenly about 700 px across)
  loadMpp: 12,     // the geometry fetched once the view rests this close over a resort (where the runs would draw)
  farMpp: 14,      // at this zoom or wider (the whole-lake zooms) a resort's name goes before the towns' in the layout; closer, after the lake's own
  lakeX: 4600,     // m east: the lake's middle; a resort west of it sets its name west of its peak, an east one east (away from the water)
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
  const P = [0, 0], b = viewBox(v, w, h), lw = Math.min(2.8, Math.max(1, 19 / v.mpp));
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
        if (any) {
          const width = off ? lw * 0.8 : lw;
          if (v.mpp <= 14) {
            g.strokeStyle = rgba([255, 252, 231], 0.83 * glass);
            g.lineWidth = width + 1.65; g.stroke();
          }
          g.strokeStyle = rgba(PISTE.colours[d], PISTE.runA * glass);
          g.lineWidth = width; g.stroke();
        }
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
    if (v.mpp <= 14) {
      g.strokeStyle = rgba([255, 252, 231], 0.9 * glass);
      g.lineWidth = 2.8; g.stroke();
    }
    g.strokeStyle = rgba(PISTE.lift, PISTE.liftA * glass); g.lineWidth = v.mpp <= 14 ? 1.45 : 1; g.stroke();
    // Square terminals distinguish lifts from runs at trail scale. Keep
    // short feeder lines clear when the two stations would crowd each other.
    if (v.mpp <= 12) {
      g.beginPath();
      for (const p of r.lifts) {
        const last = p.length - 2;
        if (Math.hypot(p[last]-p[0],p[last+1]-p[1]) < 30*v.mpp) continue;
        for (const index of [0,last]) {
          v.toPx(p[index],p[index+1],P);
          const x = P[0], y = P[1];
          g.moveTo(x-2.3,y-2.3); g.lineTo(x+2.3,y-2.3);
          g.lineTo(x+2.3,y+2.3); g.lineTo(x-2.3,y+2.3); g.closePath();
        }
      }
      g.fillStyle = rgba(PISTE.lift,glass); g.fill();
      g.strokeStyle = rgba([255,252,231],glass); g.lineWidth = 1.1; g.stroke();
    }
  }
  g.restore();
  return n;
}

// the resorts' names: place names (upright, class A), each with a small peak tick on its spot and the name set off it on the side away
// from the lake (else the other side); at the whole-lake zooms (farMpp or wider) before the towns' names in the layout (pri -0.5: after
// the pins), closer after the lake's own (pri 2). box: the drawn ground (a resort whose spot lies past it is skipped)
export function resortNames(bake, mpp, box = null) {
  if (!bake?.resorts || !(mpp > 0)) return [];
  const pri = mpp >= PISTE.farMpp ? -0.5 : 2;
  return bake.resorts.filter((r) => !box || (r.x >= box.x0 && r.x <= box.x1 && r.z >= box.z0 && r.z <= box.z1))
    .map((r) => ({ id: `ski-${r.id}`, text: r.name, x: r.x, z: r.z, cls: 'A', pri, kind: 'land', place: 'resort', resort: true, side: r.x < PISTE.lakeX ? 'w' : 'e', box: r.box }));
}

// the peak tick (nameSprite's, liveChart.js): its width at a font size, and the name's anchor off its spot so the tick is centred on it
export const peakW = (fs) => Math.round(fs * 0.72);
export const peakDx = (fs, side) => (side === 'r' ? 1 : -1) * (2 + peakW(fs) / 2);
// a name w px wide with its tick: the letters' x (tx), the tick's x (px) and the new width; peak '' leaves the name as it is
export function peakFit(peak, fs, w) {
  if (!peak) return { tx: 0, px: 0, w };
  const pw = peakW(fs), gap = Math.round(fs * 0.4);
  return peak === 'l' ? { tx: pw + gap, px: 0, w: w + pw + gap } : { tx: 0, px: w + gap, w: w + pw + gap };
}
// the tick: a small filled triangle at x on the name's middle line cy, outlined as the letters (halo: the outline's colour, or null)
export function drawPeak(g, x, cy, fs, ink, halo = null, haloW = Math.max(2.5, fs * 0.2)) {
  const pw = peakW(fs), ph = Math.round(fs * 0.62);
  g.beginPath(); g.moveTo(x, cy + ph / 2); g.lineTo(x + pw / 2, cy - ph / 2); g.lineTo(x + pw, cy + ph / 2); g.closePath();
  if (halo) { g.strokeStyle = halo; g.lineWidth = haloW; g.lineJoin = 'round'; g.stroke(); }
  g.fillStyle = ink; g.fill();
}
export const fullGround = (B, fadeM) => ({ x0: B.x0 + fadeM, x1: B.x1 - fadeM, z0: B.z0, z1: B.z1 });
// px offsets the tick may move to when no side of its spot fits (a phone's small whole lake: the tick alone reaches the shore): up to 12 px
// away from the lake, or 10 px north or south, never more than SLACK_M past the resort's own runs (its box)
const SHIFTS = Object.freeze([[0, 0], [6, 0], [12, 0], [0, -10], [0, 10], [6, -10], [6, 10]]), SLACK_M = 500;
export function resortLabels(bake, mpp, { box = null, fs = 15 } = {}) {
  return resortNames(bake, mpp, box).map((n) => {
    const e = n.side === 'e', out = e ? 1 : -1, B = n.box, spots = [];
    for (const [ox, oy] of SHIFTS) {
      const x = n.x + out * ox * mpp, z = n.z + oy * mpp;
      if (B && (x < B.x0 - SLACK_M || x > B.x1 + SLACK_M || z < B.z0 - SLACK_M || z > B.z1 + SLACK_M)) continue;
      spots.push([out * ox, oy]);
    }
    const at = (side, align) => spots.map(([ox, oy]) => [ox + peakDx(fs, side), oy, align]);
    const near = at(e ? 'l' : 'r', e ? 'left' : 'right'), far = at(e ? 'r' : 'l', e ? 'right' : 'left');
    return { ...n, peak: e ? 'l' : 'r', dx: near[0][0], dy: near[0][1], align: near[0][2], altPx: [...near.slice(1), ...far] };
  });
}
// the layout's clear test for a resort's name: 6 x 3 points over its glyphs (the box less the layout's 4 px pad) on land (the terrain's
// height 0 or over, or unknown); the lake's own name (n.lake) the other way, every point on its water (under 0, or unknown); any other
// name passes
export function onLand(heightAt, view, pad = 4) {
  return (n, bx) => {
    if (n.lake) return onWater(heightAt, view, bx, pad);
    if (n.kind === 'water') return n.far || n.place === 'pond' || onWater(heightAt, view, bx, pad);   // a water name only on water (a far one: the far ground has no depth)
    if (n.island) return true;   // an island's name (chartNames.js buildNames) sets over the water round it
    const x0 = bx[0] + pad, x1 = bx[2] - pad, y0 = bx[1] + pad, y1 = bx[3] - pad;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) {
      const [x, z] = view.toWorld(x0 + ((x1 - x0) * i) / 5, y0 + ((y1 - y0) * j) / 2);
      let h; try { h = heightAt(x, z); } catch { h = NaN; }
      if (h < 0) return false;
    }
    return true;
  };
}
function onWater(heightAt, view, bx, pad) {
  const x0 = bx[0] + pad, x1 = bx[2] - pad, y0 = bx[1] + pad, y1 = bx[3] - pad;
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) {
    const [x, z] = view.toWorld(x0 + ((x1 - x0) * i) / 5, y0 + ((y1 - y0) * j) / 2);
    let h; try { h = heightAt(x, z); } catch { h = NaN; }
    if (h >= 0) return false;
  }
  return true;
}
