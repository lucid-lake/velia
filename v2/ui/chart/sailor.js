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
// Zoom (m per pixel): Lake > 24 shows the 10 and 100 m lines; Wide 6–24 adds 30 m (the 5 mph line from 12 m/px in: farther out it runs a few px off the shore); B ≤ 6 adds 2 m (dotted), 5 m,
// marks, rocks, the wreck, mooring dots and the ring tier's soundings (a 300 m cell); C ≤ 2.5 adds every sounding, mooring rings and
// the warning buoys. A finger's ring tier at B takes a 600 m cell.
import { decodeSailor } from './sailorCodec.js';
import { groundLum, inkFor, GROUND_INK } from './ground.js';
import { drawRock, drawWreck, drawLateralBuoy, drawBeacon, drawSpecialBuoy, drawMooring } from './sailorGlyphs.js';
import { UI } from '../../../src/ui/tokens.js';

export const SAILOR = Object.freeze({
  b: 6, c: 2.5, wide: 24,
  style: Object.freeze({   // width px, ink alpha, dash
    2: Object.freeze({ w: 1.1, a: 0.7, dash: [1, 2.5] }), 5: Object.freeze({ w: 0.75, a: 0.38, dash: null }), 10: Object.freeze({ w: 0.75, a: 0.38, dash: null }),
    30: Object.freeze({ w: 0.75, a: 0.38, dash: null }), 100: Object.freeze({ w: 1, a: 0.45, dash: null }),
  }),
  mph: Object.freeze({ w: 1, a: 0.55, dash: [4, 4], words: 600, mpp: 12, inset: 8, markGap: 16, gap: 3 }),
  bay: Object.freeze({ x: -250, z: 250 }),   // a point on Emerald Bay's water, where the bay's own "5 mph" stands (the whole bay is inside the limit)
  cellB: 300, cellBTouch: 600, maxSoundings: 300, deepDm: 1000, maxDeep: 25,   // a view shows at most 25 soundings past 100 m
});
export const DEFAULT_LAYERS = Object.freeze({ depth: true, marks: true });

export function sailorWanted(mpp, layers = DEFAULT_LAYERS, touch = false) {
  const depth = !!layers.depth, marks = !!layers.marks, b = mpp <= SAILOR.b, c = mpp <= SAILOR.c;
  return {
    levels: !depth ? [] : mpp > SAILOR.wide ? [10, 100] : mpp > SAILOR.b ? [10, 30, 100] : [2, 5, 10, 30, 100],
    soundings: !depth ? 'none' : c ? 'all' : b ? (touch ? 'ring600' : 'ring300') : 'none',
    mph: marks && mpp <= SAILOR.mph.mpp, words: marks && c && !touch, bay: marks && b && !touch,
    laterals: marks && b, warning: marks && c, hazards: marks && b,
    moorings: !marks ? 'none' : c ? 'ring' : b && !touch ? 'dot' : 'none',
  };
}
export const wantKey = (w) => `${w.levels.join('.')}|${w.soundings}|${+w.mph}${+w.words}${+w.laterals}${+w.warning}${+w.hazards}${+w.bay}|${w.moorings}`;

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
export function drawSailorGround(g, v, w, h, S, want, { glass = 1, touch = false } = {}) {
  const work = { segments: 0, stamps: 0, lines: 0 };
  if (!S) return work;
  const k = 1 / v.mpp, [wx0, wz0] = v.toWorld(0, 0), [wx1, wz1] = v.toWorld(w, h), pad = 40 * v.mpp;
  const X0 = wx0 - pad, Z0 = wz0 - pad, X1 = wx1 + pad, Z1 = wz1 + pad;
  const vis = (b) => b[2] >= X0 && b[0] <= X1 && b[3] >= Z0 && b[1] <= Z1;
  const px = (x) => (x - wx0) * k, pz = (z) => (z - wz0) * k;
  g.save(); g.globalAlpha = glass; g.lineJoin = 'round'; g.lineCap = 'round';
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
  // the 5 mph line: dashed navy on a faint cream halo (it crosses every depth's tone); its words stand in a gap cut in the dash
  if (want.mph) {
    const m = SAILOR.mph, words = want.words ? mphWords(S, w, h, k, wx0, wz0, vis, px, pz) : [];
    if (want.bay) { const q = [px(SAILOR.bay.x), pz(SAILOR.bay.z)]; if (q[0] > m.inset + 20 && q[0] < w - m.inset - 20 && q[1] > m.inset && q[1] < h - m.inset) words.push({ x: q[0], y: q[1], a: 0 }); }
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
  if (want.moorings !== 'none') for (const [x, z] of S.moorings) { if (!on(x, z)) continue; drawMooring(g, px(x), pz(z), K, want.moorings === 'ring'); work.stamps++; }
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
function mphWords(S, w, h, k, wx0, wz0, vis, px, pz) {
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
export function markBoxes(S, v, w, h, want) {
  const out = [];
  if (!S) return out;
  const [x0, z0] = v.toWorld(-20, -20), [x1, z1] = v.toWorld(w + 20, h + 20), P = [0, 0];
  const put = (x, z, r = 7) => { if (x < x0 || x > x1 || z < z0 || z > z1) return; v.toPx(x, z, P); out.push([P[0] - r, P[1] - 12, P[0] + r, P[1] + 5]); };
  if (want.bay) { v.toPx(SAILOR.bay.x, SAILOR.bay.z, P); out.push([P[0] - 26, P[1] - 10, P[0] + 26, P[1] + 10]); }   // the bay's own "5 mph"
  if (want.hazards) for (const hz of S.hazards) put(hz.x, hz.z, 7);
  if (want.laterals) for (const m of S.marks) if (!m.poi && (m.kind !== 'special' || want.warning)) put(m.x, m.z, 6);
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
  if (mpp <= 12) { strokeLines(S.contours.get(2) ?? [], 1, 0.7, [1, 2.5]); strokeLines(S.contours.get(5) ?? [], 0.75, 0.45, null); }
  strokeLines(S.mph, 1, 0.55, [4, 4]);
  g.setLineDash([]);
  const K = { ink, halo };
  for (const hz of S.hazards) {
    if (Math.abs(hz.x - wc[0]) > r || Math.abs(hz.z - wc[1]) > r) continue;
    view.toPx(hz.x, hz.z, P);
    if (hz.kind === 2) drawWreck(g, P[0], P[1], K); else drawRock(g, P[0], P[1], K, hz.kind === 1);
    n++;
  }
  g.restore();
  return n;
}
