// The chart's sailor layers, Depth and Marks (what a sailor reads on a paper chart, drawn in our own hand): contours at 2, 5, 10, 30
// and 100 m from the game's lake bed (the 2 m line dotted: the keel line), spot soundings (the shallowest point in each cell), the
// 5 mph line 600 ft off every shore with Emerald Bay inside it, OpenSeaMap's lateral buoys and beacons, TRPA's mooring buoys, rocks
// and a wreck where the data shows them. The data is one small file (v2/assets/chart/sailor.bin, sailorCodec.js) fetched after the
// chart's first paint. Lines and symbols are drawn into the chart's cached ground layer (zero cost per frame); the numerals are
// sprites stamped by the chart's draw (liveChart.js).
//   sailorWanted(mpp, layers, touch)      → what each layer shows at this zoom (the table below)
//   createSailor({ url, fetchFn })        → { ask(), data, version, ready }: the file, fetched once
//   drawSailorGround(g, v, w, h, S, want, { glass })   lines, marks and moorings into the ground layer; returns the work counts
//   soundingsIn(S, v, w, h, mode)         → the soundings to stamp in view: [{ x, z, dm, must }]
//   soundingSprite(dm, { dpr, canvas2d })  → { cv, w, h } (the numeral on its halo; under 10 m a small decimal)
//   markBoxes(S, v, w, h, want)           → [[x0, y0, x1, y1]] css px: no name sits over a mark
// Also drawn: inland lakes (Fallen Leaf, Cascade, the small ones: water, not land), the depth tint stepped by the contours' own polygons within
// 6 km of a start (the far lake keeps its smooth raster), the shore as a vector line from B, each mooring field as a dotted outline at B and each
// buoy at C, Sand Harbor's boulder field as a dotted danger line, and each contour's depth set in a gap in its line at C near the starts.
// Zoom (m per pixel): Lake > 24 shows the 10 and 100 m lines; Wide 6–24 adds 30 m (the 5 mph line from 12 m/px in: farther out it runs a few px off the shore); B ≤ 6 adds 2 m (dotted), 5 m,
// marks, rocks, the wreck, mooring dots and the ring tier's soundings (a 300 m cell); C ≤ 2.5 adds every sounding, mooring rings and
// the warning buoys. A finger's ring tier at B takes a 600 m cell.
import { decodeSailor } from './sailorCodec.js';
import { groundLum, groundTone, inkFor, GROUND_INK } from './ground.js';
import { drawRock, drawWreck, drawLateralBuoy, drawBeacon, drawSpecialBuoy, drawMooring } from './sailorGlyphs.js';
import { UI } from '../../../src/ui/tokens.js';

export const SAILOR = Object.freeze({
  b: 6, c: 2.5, wide: 24,
  style: Object.freeze({   // width px, ink alpha, dash: the keel line (2 m) and the drop-off (100 m) lead, the rest are quiet
    2: Object.freeze({ w: 0.9, a: 0.7, dash: [1.6, 2.6] }), 5: Object.freeze({ w: 0.6, a: 0.38, dash: null }), 10: Object.freeze({ w: 0.75, a: 0.4, dash: null }),
    30: Object.freeze({ w: 0.6, a: 0.38, dash: null }), 100: Object.freeze({ w: 1.1, a: 0.5, dash: null }),
  }),
  lines: Object.freeze({ shore: 9000, lakes: 9001, fields: 9002, danger: 9003 }),   // the file's other lines (tools/v2-chart-sailor-bake.mjs LINE_KEYS)
  starts: Object.freeze([[210, 50], [800, -910], [11800, -875], [12897, -553], [12860, -6000], [-2650, -24075], [14300, -27175]]),
  tintM: 6000, ringM: 2000, tintMpp: 6, tintAlpha: 0.5, tintDepth: Object.freeze({ 2: 3.2, 5: 7, 10: 18, 30: 55 }),   // the stepped tint: within tintM of a start, each band at the tone of its depth, over the raster at half strength
  fields: Object.freeze({ w: 0.8, a: 0.55, dash: [6, 2.5, 0.8, 2.5] }), danger: Object.freeze({ w: 2.4, a: 0.85, dash: [0.1, 5.2] }), shore: Object.freeze({ w: 1, a: 0.6 }),
  label: Object.freeze({ fs: 10, gapKm: 1.5, perLevel: 2, inset: 36 }),
  mph: Object.freeze({ w: 1, a: 0.55, dash: [4, 4], words: 600, mpp: 12, inset: 8, markGap: 16, gap: 3 }),
  bay: Object.freeze({ x: -250, z: 250 }),   // a point on Emerald Bay's water, where the bay's own "5 mph" stands (the whole bay is inside the limit)
  deepLakes: Object.freeze([[3560, 5100, 30], [740, 1530, 30]]),   // [x, z, depth m]: Fallen Leaf and Cascade, deep lakes (the bed has the surface only): a deep tone, not the shallows' pale one
  lakeMpp: 80, shoreMpp: 4, dialRockM: 240, cellB: 300, cellBTouch: 600, maxSoundings: 300, deepDm: 1000, maxDeep: 25,   // a view shows at most 25 soundings past 100 m
});
export const DEFAULT_LAYERS = Object.freeze({ depth: true, marks: true });

export function sailorWanted(mpp, layers = DEFAULT_LAYERS, touch = false) {
  const depth = !!layers.depth, marks = !!layers.marks, b = mpp <= SAILOR.b, c = mpp <= SAILOR.c;
  return {
    levels: !depth ? [] : mpp > SAILOR.wide ? [10, 100] : mpp > SAILOR.b ? [10, 30, 100] : [2, 5, 10, 30, 100],
    soundings: !depth ? 'none' : c ? 'all' : b ? (touch ? 'ring600' : 'ring300') : 'none',
    mph: marks && mpp <= SAILOR.mph.mpp, words: marks && c && !touch, bay: marks && b && !touch,
    laterals: marks && b, warning: marks && c, hazards: marks && b,
    moorings: marks && c ? 'buoy' : 'none',   // single buoys at C; from B to C each field is a dotted outline (fields)
    fields: marks && b && !c, danger: marks && b, shore: mpp <= SAILOR.shoreMpp && (depth || marks), lakes: mpp <= SAILOR.lakeMpp,
    tint: depth && mpp <= SAILOR.tintMpp, labels: depth && c && !touch,
  };
}
export const wantKey = (w) => `${w.levels.join('.')}|${w.soundings}|${+w.mph}${+w.words}${+w.laterals}${+w.warning}${+w.hazards}${+w.bay}|${w.moorings}|${+w.fields}${+w.danger}${+w.shore}${+w.lakes}${+w.tint}${+w.labels}`;

// the decoded file with what drawing needs: each line's bounds, the soundings' coarse cells
export function prepare(raw) {
  const bb = (L) => { let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity; for (let i = 0; i < L.pts.length; i += 2) { x0 = Math.min(x0, L.pts[i]); x1 = Math.max(x1, L.pts[i]); z0 = Math.min(z0, L.pts[i + 1]); z1 = Math.max(z1, L.pts[i + 1]); } L.box = [x0, z0, x1, z1]; };
  for (const lines of raw.contours.values()) lines.forEach(bb);
  raw.mph.forEach(bb);
  // the coarse soundings: the shallowest ring-tier one in each cell of 300 m (and 600 m); the sill's forced one always
  for (const [cell, key] of [[SAILOR.cellB, 'b300'], [SAILOR.cellBTouch, 'b600']]) {
    const best = new Map();
    for (const s of raw.soundings) if (s.tier === 0 && !s.must) { const k = `${Math.floor(s.x / cell)},${Math.floor(s.z / cell)}`, c = best.get(k); if (!c || s.dm < c.dm) best.set(k, s); }
    for (const s of best.values()) s[key] = true;
  }
  return raw;
}

export const SAILOR_URL = new URL('../../assets/chart/sailor.bin', import.meta.url).href;
// one store for the page: the chart and the cockpit's dial read the same file, fetched once
let shared = null;
export const sharedSailor = (url) => (shared ??= createSailor({ url }));

// the file, fetched once (never on the boot path: the chart asks after its first paint)
export function createSailor({ url, fetchFn = globalThis.fetch?.bind(globalThis), onLoad = () => {} } = {}) {
  let data = null, asked = false, version = 0, bytes = 0;
  const watchers = [onLoad];
  return {
    watch(fn) { watchers.push(fn); },
    ask() {
      if (asked || typeof fetchFn !== 'function') return;
      asked = true;
      fetchFn(url).then((r) => (r.ok ? r.arrayBuffer() : null)).then((b) => { if (b) { bytes = b.byteLength; data = prepare(decodeSailor(new Uint8Array(b))); version++; for (const f of watchers) f(); } }).catch(() => {});
    },
    set(raw) { data = raw ? prepare(raw) : null; version++; },
    get data() { return data; }, get version() { return version; }, get asked() { return asked; }, get bytes() { return bytes; },
  };
}

const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
const inkAt = (depth) => inkFor(groundLum(-depth));

// the lines, marks and moorings into the ground layer g (a w × h css px view v). Returns the work done (stats().sailor)
export function drawSailorGround(g, v, w, h, S, want, { glass = 1, touch = false, reserve = [] } = {}) {
  const work = { segments: 0, stamps: 0, lines: 0, labels: [] };
  if (!S) return work;
  const k = 1 / v.mpp, [wx0, wz0] = v.toWorld(0, 0), [wx1, wz1] = v.toWorld(w, h), pad = 40 * v.mpp;
  const X0 = wx0 - pad, Z0 = wz0 - pad, X1 = wx1 + pad, Z1 = wz1 + pad;
  const vis = (b) => b[2] >= X0 && b[0] <= X1 && b[3] >= Z0 && b[1] <= Z1;
  const px = (x) => (x - wx0) * k, pz = (z) => (z - wz0) * k;
  g.save(); g.globalAlpha = glass; g.lineJoin = 'round'; g.lineCap = 'round';
  const fillRings = (lines) => {
    let n = 0; g.beginPath();
    for (const ln of lines) { if (!ln.closed || !vis(ln.box)) continue; n++; work.lines++; work.segments += ring(g, ln.pts, wx0, wz0, k, w, h); }
    return n;
  };
  const K0 = { ink: GROUND_INK.dark, halo: GROUND_INK.light };
  // inland lakes: still water on the land's raster (the pale shallow tone, a navy hairline for the shore)
  if (want.lakes) {
    const lakes = S.contours.get(SAILOR.lines.lakes) ?? [];
    if (fillRings(lakes)) { g.fillStyle = rgba(groundTone(-2.2), 1); g.fill('evenodd'); g.setLineDash([]); g.lineWidth = 1; g.strokeStyle = rgba(GROUND_INK.dark, 0.5); g.stroke(); }
    for (const [dx, dz, dep] of SAILOR.deepLakes) {   // a deep lake over its pale fill: its own ring, in the tone of its depth
      const L = lakes.find((q) => q.closed && vis(q.box) && inPoly(q.pts, dx, dz)); if (!L) continue;
      g.beginPath(); work.segments += ring(g, L.pts, wx0, wz0, k, w, h); g.fillStyle = rgba(groundTone(-dep), 1); g.fill(); g.lineWidth = 1; g.strokeStyle = rgba(GROUND_INK.dark, 0.5); g.stroke(); work.lines++;
    }
  }
  // the depth tint, stepped: each band is the region inside its contour (deeper rings painted over shallower), within tintM of a start; the far
  // lake keeps the raster's smooth tone. Half strength, so a band edge reads as a step of a few percent
  if (want.tint) {
    g.save(); g.beginPath();
    for (const [sx, sz] of SAILOR.starts) { const cx = px(sx), cy = pz(sz), r = SAILOR.tintM * k; g.moveTo(cx + r, cy); g.arc(cx, cy, r, 0, Math.PI * 2); }
    g.clip();
    // water only: the shore's closed loops are islands (Fannette, the Keys' spits), cut out of the tint whatever the contour rings say
    g.beginPath(); g.rect(-50, -50, w + 100, h + 100);
    for (const ln of S.contours.get(SAILOR.lines.shore) ?? []) {
      const p = ln.pts, n = p.length;
      if (n < 8 || Math.abs(p[0] - p[n - 2]) > 1 || Math.abs(p[1] - p[n - 1]) > 1 || !vis(ln.box)) continue;
      work.segments += ring(g, p, wx0, wz0, k, w, h);
    }
    g.clip('evenodd'); g.globalAlpha = glass * SAILOR.tintAlpha;
    for (const L of [2, 5, 10, 30]) {
      if (!want.levels.includes(L)) continue;
      if (fillRings(S.contours.get(L) ?? [])) { g.fillStyle = rgba(groundTone(-SAILOR.tintDepth[L]), 1); g.fill('evenodd'); }
    }
    g.restore();
  }
  // the shore as a vector line (the raster's own is a stair of pixels this close)
  if (want.shore) {
    g.beginPath();
    let n = 0;
    for (const ln of S.contours.get(SAILOR.lines.shore) ?? []) { if (!vis(ln.box)) continue; n++; work.lines++; work.segments += trace(g, ln.pts, wx0, wz0, k, w, h); }
    if (n) { g.setLineDash([]); g.lineWidth = SAILOR.shore.w; g.strokeStyle = rgba(GROUND_INK.dark, SAILOR.shore.a); g.stroke(); }
  }
  // contours, one stroke a level, each in the ink its own depth's water reads best with
  for (const L of want.levels) {
    const lines = S.contours.get(L); if (!lines) continue;
    const st = SAILOR.style[L], ink = inkAt(L).ink;
    g.beginPath();
    for (const ln of lines) {
      if (!vis(ln.box)) continue;
      work.lines++;
      work.segments += trace(g, ln.pts, wx0, wz0, k, w, h);
    }
    g.setLineDash(st.dash ?? []); g.lineWidth = st.w; g.strokeStyle = rgba(ink, st.a); g.stroke();
  }
  const dotted = (key, st) => {
    let n = 0; g.beginPath();
    for (const ln of S.contours.get(key) ?? []) { if (!vis(ln.box)) continue; n++; work.lines++; work.segments += trace(g, ln.pts, wx0, wz0, k, w, h); }
    if (n) g.setLineDash(st.dash); if (n) { g.lineWidth = st.w; g.strokeStyle = rgba(GROUND_INK.dark, st.a); g.stroke(); g.setLineDash([]); }
  };
  if (want.fields) dotted(SAILOR.lines.fields, SAILOR.fields);
  if (want.danger) dotted(SAILOR.lines.danger, SAILOR.danger);
  if (want.labels) { work.labels = contourLabels(S, want, v, w, h, px, pz); work.stamps += drawContourLabels(g, work.labels); }
  // the 5 mph line: dashed navy on a faint cream halo (it crosses every depth's tone); its words stand in a gap cut in the dash
  if (want.mph) {
    const m = SAILOR.mph, words = want.words ? mphWords(S, w, h, k, wx0, wz0, vis, px, pz, reserve) : [];
    if (want.bay) { const q = [px(SAILOR.bay.x), pz(SAILOR.bay.z)]; if (q[0] > m.inset + 20 && q[0] < w - m.inset - 20 && q[1] > m.inset && q[1] < h - m.inset && !reserve.some((b) => q[0] + 24 > b[0] && q[0] - 24 < b[2] && q[1] + 9 > b[1] && q[1] - 9 < b[3])) words.push({ x: q[0], y: q[1], a: 0 }); }
    g.save();
    if (words.length) {   // the dash and its halo run under a clip with a hole at each word
      g.beginPath(); g.rect(-50, -50, w + 100, h + 100);
      for (const q of words) { const c = Math.cos(q.a), sn = Math.sin(q.a), hw = 20 + m.gap, hh = 7 + m.gap; [[-hw, -hh], [-hw, hh], [hw, hh], [hw, -hh]].forEach(([dx, dy], j) => g[j ? 'lineTo' : 'moveTo'](q.x + dx * c - dy * sn, q.y + dx * sn + dy * c)); g.closePath(); }
      g.clip('evenodd');
    }
    g.beginPath();
    for (const ln of S.mph) {
      if (!vis(ln.box)) continue;
      work.lines++;
      work.segments += trace(g, ln.pts, wx0, wz0, k, w, h);
    }
    g.setLineDash([]); g.lineWidth = m.w + 2; g.strokeStyle = rgba(GROUND_INK.light, 0.3); g.stroke();
    g.setLineDash(m.dash); g.lineWidth = m.w; g.strokeStyle = rgba(GROUND_INK.dark, m.a); g.stroke();
    g.restore(); g.setLineDash([]);
    work.stamps += drawWords(g, words);
  }
  const K = { ink: GROUND_INK.dark, halo: GROUND_INK.light };
  const on = (x, z) => x >= X0 && x <= X1 && z >= Z0 && z <= Z1;
  if (want.moorings !== 'none') for (const [x, z] of S.moorings) { if (!on(x, z)) continue; drawMooring(g, px(x), pz(z), K); work.stamps++; }
  if (want.hazards) for (const hz of S.hazards) {
    if (!on(hz.x, hz.z)) continue;
    if (hz.kind === 2) drawWreck(g, px(hz.x), pz(hz.z), K); else drawRock(g, px(hz.x), pz(hz.z), K, hz.kind === 1);
    work.stamps++;
  }
  if (want.laterals) for (const m of S.marks) {
    if (!on(m.x, m.z) || m.poi) continue;
    if (m.kind === 'special') { if (!want.warning) continue; drawSpecialBuoy(g, px(m.x), pz(m.z), K); }
    else if (m.kind === 'beacon') drawBeacon(g, px(m.x), pz(m.z), m.green, K);
    else drawLateralBuoy(g, px(m.x), pz(m.z), m.green, K, m.lit);
    work.stamps++;
  }
  g.restore();
  return work;
}

// a world point inside a flat ring (x, z pairs)?
function inPoly(p, x, z) {
  let c = false;
  for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) {
    if ((p[i + 1] > z) !== (p[j + 1] > z) && x < ((p[j] - p[i]) * (z - p[i + 1])) / (p[j + 1] - p[i + 1]) + p[i]) c = !c;
  }
  return c;
}
// a closed ring into the path for a fill: points outside the view by more than 24 px on the same side are dropped from a run (the fill's shape
// inside the view is unchanged); returns the segments traced
function ring(g, p, wx0, wz0, k, w, h) {
  const m = 24, n = p.length / 2, code = new Uint8Array(n);
  for (let i = 0; i < n; i++) { const x = (p[2 * i] - wx0) * k, y = (p[2 * i + 1] - wz0) * k; code[i] = (x < -m ? 1 : 0) | (x > w + m ? 2 : 0) | (y < -m ? 4 : 0) | (y > h + m ? 8 : 0); }
  let count = 0, first = true, last = 0;   // last: the kept point before; a point goes only if it, that one and the next share an outside side (the chord stays outside)
  for (let i = 0; i < n; i++) {
    if (i > 0 && i < n - 1 && code[last] & code[i] & code[i + 1]) continue;
    last = i;
    const x = (p[2 * i] - wx0) * k, y = (p[2 * i + 1] - wz0) * k;
    if (first) { g.moveTo(x, y); first = false; } else { g.lineTo(x, y); count++; }
  }
  g.closePath();
  return count;
}

// each contour's depth, set upright along its line in a gap (a soft cream halo over the line), at C, near the starts: at most perLevel a level in
// view, 1.5 km of line apart, on the straightest stretches nearest the view's middle. → [{ x, y, a, text, level }] in the layer's css px
function contourLabels(S, want, v, w, h, px, pz) {
  const Lb = SAILOR.label, out = [], near = (x, z) => SAILOR.starts.some(([sx, sz]) => Math.hypot(x - sx, z - sz) <= SAILOR.ringM + 800);
  const k = 1 / v.mpp;
  for (const L of want.levels) {
    const cand = [];
    for (const ln of S.contours.get(L) ?? []) {
      const p = ln.pts, n = p.length / 2;
      for (let i = 1; i < n - 1; i += 3) {   // every third point: a label stands on a stretch, not a vertex
        const x = px(p[2 * i]), y = pz(p[2 * i + 1]);
        if (x < Lb.inset || y < Lb.inset || x > w - Lb.inset || y > h - Lb.inset || !near(p[2 * i], p[2 * i + 1])) continue;
        // the line 18 px each way: its turn there
        let a = i, b = i;
        while (a > 0 && Math.hypot(px(p[2 * a]) - x, pz(p[2 * a + 1]) - y) < 18) a--;
        while (b < n - 1 && Math.hypot(px(p[2 * b]) - x, pz(p[2 * b + 1]) - y) < 18) b++;
        const ax = px(p[2 * a]) - x, ay = pz(p[2 * a + 1]) - y, bx = px(p[2 * b]) - x, by = pz(p[2 * b + 1]) - y;
        if (Math.hypot(ax, ay) < 14 || Math.hypot(bx, by) < 14) continue;
        const turn = Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by)) - Math.PI;   // 0 when straight through
        if (Math.abs(turn) > 0.35) continue;
        let ang = Math.atan2(by - ay, bx - ax); if (ang > Math.PI / 2) ang -= Math.PI; else if (ang < -Math.PI / 2) ang += Math.PI;
        cand.push({ x, y, wx: p[2 * i], wz: p[2 * i + 1], a: ang, s: Math.abs(turn) + Math.hypot(x - w / 2, y - h / 2) / 4000, text: String(L), level: L });
      }
    }
    cand.sort((p, q) => p.s - q.s);
    let kept = 0;
    for (const c of cand) {
      if (kept >= Lb.perLevel) break;
      if (out.some((o) => (o.level === L && Math.hypot(o.wx - c.wx, o.wz - c.wz) < Lb.gapKm * 1000) || Math.hypot(o.x - c.x, o.y - c.y) < 40)) continue;
      out.push(c); kept++;
    }
  }
  void k;
  return out;
}
function drawContourLabels(g, labels) {
  if (!labels.length) return 0;
  g.save(); g.font = `italic 400 ${SAILOR.label.fs}px ${UI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.setLineDash([]);
  for (const q of labels) {
    const ink = inkAt(q.level).ink;
    g.save(); g.translate(q.x, q.y); g.rotate(q.a);
    g.lineWidth = 4; g.strokeStyle = rgba(GROUND_INK.light, 0.4); g.strokeText(q.text, 0, 0);   // the gap: a soft glow over the line
    g.lineWidth = 2.4; g.strokeStyle = rgba(inkAt(q.level).halo, 0.55); g.strokeText(q.text, 0, 0);
    g.fillStyle = rgba(ink, 0.85); g.fillText(q.text, 0, 0);
    g.restore();
  }
  g.restore();
  return labels.length;
}

// one polyline into the path, only where it comes within 24 px of the view (a long line leaves and returns as separate strokes); returns the
// segments traced
function trace(g, p, wx0, wz0, k, w, h) {
  const m = 24, n = p.length / 2;
  let drawing = false, count = 0, ax = (p[0] - wx0) * k, az = (p[1] - wz0) * k;
  for (let i = 1; i < n; i++) {
    const bx = (p[2 * i] - wx0) * k, bz = (p[2 * i + 1] - wz0) * k;
    const out = (ax < -m && bx < -m) || (ax > w + m && bx > w + m) || (az < -m && bz < -m) || (az > h + m && bz > h + m);
    if (!out) { if (!drawing) { g.moveTo(ax, az); drawing = true; } g.lineTo(bx, bz); count++; } else drawing = false;
    ax = bx; az = bz;
  }
  return count;
}

// "5 mph" along the line, upright to its tangent, one every 600 px of line, the first 300 px in: only a word whose box lies inside the view
// (8 px in) and clear of every lateral, beacon, rock and mooring (16 px). → [{ x, y, a }] in css px, the line's tangent a
function mphWords(S, w, h, k, wx0, wz0, vis, px, pz, reserve = []) {
  const out = [], M = SAILOR.mph, marks = [...S.marks.filter((m) => !m.poi), ...S.hazards, ...(S.moorings ?? []).map(([x, z]) => ({ x, z }))].map((m) => [px(m.x), pz(m.z)]);
  for (const ln of S.mph) {
    if (!vis(ln.box)) continue;
    const p = ln.pts; let run = 0, next = M.words / 2;
    for (let i = 2; i < p.length; i += 2) {
      const dx = (p[i] - p[i - 2]) * k, dz = (p[i + 1] - p[i - 1]) * k, d = Math.hypot(dx, dz);
      run += d;
      if (run < next || d < 14) continue;
      const x = (p[i] - wx0) * k, y = (p[i + 1] - wz0) * k;
      if (x < M.inset + 22 || y < M.inset + 8 || x > w - M.inset - 22 || y > h - M.inset - 8) continue;   // next stays: the next point may clear the edge
      if (marks.some(([mx, my]) => Math.abs(mx - x) < 22 + M.markGap && Math.abs(my - y) < 8 + M.markGap)) continue;
      if (reserve.some((b) => x + 24 > b[0] && x - 24 < b[2] && y + 9 > b[1] && y - 9 < b[3])) continue;   // under a caption line
      next = run + M.words;
      let a = Math.atan2(dz, dx); if (a > Math.PI / 2) a -= Math.PI; else if (a < -Math.PI / 2) a += Math.PI;
      out.push({ x, y, a });
    }
  }
  return out;
}
function drawWords(g, words) {
  if (!words.length) return 0;
  g.save(); g.font = `italic 400 11px ${UI}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 3; g.setLineDash([]);
  for (const q of words) {
    g.save(); g.translate(q.x, q.y); g.rotate(q.a);
    g.strokeStyle = rgba(GROUND_INK.light, 0.6); g.strokeText('5 mph', 0, 0); g.fillStyle = rgba(GROUND_INK.dark, 0.92); g.fillText('5 mph', 0, 0);
    g.restore();
  }
  g.restore();
  return words.length;
}

// the soundings in view for a mode ('all', 'ring300', 'ring600'), z-sorted in the file so a binary search finds the rows
export function soundingsIn(S, v, w, h, mode, pad = 12) {
  if (!S || mode === 'none') return [];
  const [x0, z0] = v.toWorld(-pad, -pad), [x1, z1] = v.toWorld(w + pad, h + pad), L = S.soundings, out = [];
  let lo = 0, hi = L.length;
  while (lo < hi) { const m = (lo + hi) >> 1; if (L[m].z < z0) lo = m + 1; else hi = m; }
  const key = mode === 'ring600' ? 'b600' : 'b300';
  for (let i = lo; i < L.length && L[i].z <= z1; i++) {
    const s = L[i];
    if (s.x < x0 || s.x > x1) continue;
    if (mode !== 'all' && !s.must && (!s[key] || s.dm >= SAILOR.deepDm)) continue;   // past 100 m: only at C
    out.push(s);
  }
  return out;
}

// a sounding's text parts: whole metres, or under 10 m the metres and a small decimal below
export const soundingParts = (dm) => (dm < 100 ? { whole: String(Math.floor(dm / 10)), frac: String(dm % 10) } : { whole: String(Math.round(dm / 10)), frac: '' });
export function soundingSprite(dm, { dpr = 1, canvas2d, touch = false, alpha = 0.82, haloA = 0.6 } = {}) {
  const { whole, frac } = soundingParts(dm), d = dm / 10, k = inkAt(d), fs = touch ? 12 : 11, fs2 = Math.round(fs * 0.73);
  const m = canvas2d(1, 1).getContext('2d');
  m.font = `italic 400 ${fs}px ${UI}`; const w1 = m.measureText(whole).width;
  m.font = `italic 400 ${fs2}px ${UI}`; const w2 = frac ? m.measureText(frac).width + 0.5 : 0;
  const w = Math.ceil(w1 + w2) + 6, h = 18, cv = canvas2d(Math.ceil(w * dpr), Math.ceil(h * dpr)), g = cv.getContext('2d');
  g.scale(dpr, dpr); g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = 2.6;
  const x0 = (w - w1 - w2) / 2;
  const put = (t, x, y, f) => { g.font = `italic 400 ${f}px ${UI}`; g.strokeStyle = rgba(k.halo, haloA); g.strokeText(t, x, y); g.fillStyle = rgba(k.ink, alpha); g.fillText(t, x, y); };
  put(whole, x0, h / 2, fs); if (frac) put(frac, x0 + w1 + 0.5, h / 2 + 3.5, fs2);
  return { cv, w, h };
}

// the marks' boxes in css px (a name never sits over one)
export function markBoxes(S, v, w, h, want, labels = []) {
  const out = [];
  if (!S) return out;
  const [x0, z0] = v.toWorld(-20, -20), [x1, z1] = v.toWorld(w + 20, h + 20), P = [0, 0];
  const put = (x, z, r = 7) => { if (x < x0 || x > x1 || z < z0 || z > z1) return; v.toPx(x, z, P); out.push([P[0] - r, P[1] - 12, P[0] + r, P[1] + 5]); };
  if (want.bay) { v.toPx(SAILOR.bay.x, SAILOR.bay.z, P); out.push([P[0] - 26, P[1] - 10, P[0] + 26, P[1] + 10]); }   // the bay's own "5 mph"
  if (want.hazards) for (const hz of S.hazards) put(hz.x, hz.z, 7);
  if (want.laterals) for (const m of S.marks) if (!m.poi && (m.kind !== 'special' || want.warning)) { if (m.x < x0 || m.x > x1 || m.z < z0 || m.z > z1) continue; v.toPx(m.x, m.z, P); out.push([P[0] - 7, P[1] - 14, P[0] + 9, P[1] + 6]); }   // the buoy's body and its ring
  if (want.moorings !== 'none') for (const [mx, mz] of S.moorings) { if (mx < x0 || mx > x1 || mz < z0 || mz > z1) continue; v.toPx(mx, mz, P); out.push([P[0] - 5, P[1] - 7, P[0] + 5, P[1] + 5]); }
  for (const q of labels) out.push([q.x - 12, q.y - 8, q.x + 12, q.y + 8]);   // a contour's depth
  return out;
}

// The cockpit dial's share (src/ui/chartplotter.js `sailor` option): the 2 m keel line, the 5 m line, rocks, the wreck and the 5 mph line,
// north-up or turning with the dial through view.toPx, only where the lines come within the dial's radius (rWorld m of wc). The
// laterals are the dial's own aids. No soundings, services or streaks at 220 px. Returns the segments traced.
export function drawSailorDial(g, view, S, { wc, rWorld, ink, halo, mpp }) {
  if (!S) return 0;
  const P = [0, 0], r = rWorld * 1.5, near = (b) => b[2] >= wc[0] - r && b[0] <= wc[0] + r && b[3] >= wc[1] - r && b[1] <= wc[1] + r;
  let n = 0;
  const strokeLines = (lines, lw, a, dash) => {
    g.beginPath();
    for (const ln of lines) {
      if (!near(ln.box)) continue;
      const p = ln.pts; let on = false;
      for (let i = 0; i < p.length; i += 2) {
        if (Math.abs(p[i] - wc[0]) > r || Math.abs(p[i + 1] - wc[1]) > r) { on = false; continue; }
        view.toPx(p[i], p[i + 1], P);
        if (on) { g.lineTo(P[0], P[1]); n++; } else { g.moveTo(P[0], P[1]); on = true; }
      }
    }
    g.setLineDash(dash ?? []); g.lineWidth = lw; g.strokeStyle = rgba(ink, a); g.stroke();
  };
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  if (mpp <= 12) { strokeLines(S.contours.get(2) ?? [], 0.9, 0.7, SAILOR.style[2].dash); strokeLines(S.contours.get(5) ?? [], 0.75, 0.45, null); }
  strokeLines(S.mph, 1, 0.55, [4, 4]);
  g.setLineDash([]);
  const K = { ink, halo };
  for (const hz of S.hazards) {
    if (Math.hypot(hz.x - wc[0], hz.z - wc[1]) > SAILOR.dialRockM) continue;   // a rock only near the boat: the 220 px face is small
    view.toPx(hz.x, hz.z, P);
    if (hz.kind === 2) drawWreck(g, P[0], P[1], K); else drawRock(g, P[0], P[1], K, hz.kind === 1, 2.4);
    n++;
  }
  g.restore();
  return n;
}
