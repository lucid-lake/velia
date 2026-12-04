// Where a chart name may sit (liveChart.js lays the names out and draws them): the ground under it, which picks its ink and tells
// whether one ink reads on all of it, and the room the map's control column takes.
import { GROUND_INK, nameInk } from './ground.js';

// the paper-coloured glow behind a land name scales with the relief's spread under it (luminance range): none on flat ground, full on busy
const GLOW_FLAT = 0.03, GLOW_BUSY = 0.12, GLOW_MIN = 0.35;
const glowOf = (ls) => { if (!ls.length) return 0; const d = Math.max(...ls) - Math.min(...ls); return d <= GLOW_FLAT ? 0 : GLOW_MIN + (1 - GLOW_MIN) * Math.min(1, (d - GLOW_FLAT) / (GLOW_BUSY - GLOW_FLAT)); };
const SAND_PAPER = Object.freeze([228, 218, 198]);
const INK_LIGHT = Object.freeze({ ink: GROUND_INK.light, halo: null, glow: 0 });
const INK_LIGHT_RIM = Object.freeze({ ink: GROUND_INK.light, halo: GROUND_INK.dark, glow: 0.75 });   // cream on a soft navy glow: over water that has some pale ground in it
// a cream (water) name has no rim (halo null); a line drawn in its ink takes the dark rim so it still reads
export const rimOf = (k) => k.halo ?? GROUND_INK.dark;
// a water start's name over ground it fell on (relaxed): cream, unless the ground under most of it is pale (then the ink that reads there)
const PALE_L = 0.35, RIM_L = 0.23;   // RIM_L: ground this light (cream's contrast under 3) wants the navy rim
const paleOver = (ls) => ls.filter((L) => L > PALE_L).length * 2 > ls.length;
const inkDark = (glow, min) => ({ ink: GROUND_INK.dark, halo: SAND_PAPER, glow: Math.round(glow * 4) / 4, ...(min != null ? { min } : {}) });

// lumAt(x, z) → the ground's luminance at a world spot, or null (no height field: every name navy on cream, which reads anywhere);
// stats.inkSamples counts the reads. Each answer is kept per name, zoom and offset from its point (a pan moves a name with its point:
// the same ground under it, no new reads), only when every point read
export function createNameGround(lumAt, stats) {
  let whole = true;
  function lumsOver(pts, v) {
    const ls = [];
    for (const [px, py] of pts) { const [x, z] = v.toWorld(px, py); const L = lumAt(x, z); if (L != null) ls.push(L); }
    stats.inkSamples += pts.length; whole = ls.length === pts.length;
    return ls;
  }
  const keep = (m, key, val) => { if (key && whole) { if (m.size > 600) m.clear(); m.set(key, val); } return val; };
  // a name's ink (ground.js nameInk: the ink that reads on more of the ground under it) over its box (its anchor L.x, L.y; its width
  // and height; its alignment and angle): 5 × 3 points over it
  const boxInk = new Map(), BP = [0, 0];
  function inkForBox(L, n, v, water = false) {
    let key = null;
    if (Number.isFinite(n.x) && Number.isFinite(n.z)) { v.toPx(n.x, n.z, BP); key = `${n.id}|${v.mpp}|${water ? 1 : 0}|${Math.round(L.x - BP[0])}|${Math.round(L.y - BP[1])}|${Math.round(L.w)}|${L.align ?? n.align}`; const k = boxInk.get(key); if (k) return k; }
    const al = L.align ?? n.align, x0 = al === 'left' ? 0 : al === 'right' ? -L.w : -L.w / 2, a = ((n.angle ?? 0) * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a), pts = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) { const px = x0 + (L.w * (i + 0.5)) / 5, py = (L.h * (j - 1)) / 3; pts.push([L.x + px * cs - py * sn, L.y + px * sn + py * cs]); }
    const ls = lumsOver(pts, v);
    if (water && ls.length && !paleOver(ls)) return keep(boxInk, key, ls.some((L) => L > RIM_L) ? INK_LIGHT_RIM : INK_LIGHT);
    const nk = nameInk(ls);
    return keep(boxInk, key, !ls.length ? inkDark(0) : nk.ink === GROUND_INK.dark ? inkDark(glowOf(ls), nk.min) : INK_LIGHT);
  }
  // a name's ink by what the place is: a land name navy (with the soft glow where the relief under it is busy), a water name cream, whatever the ground
  const kindInk = new Map();
  function inkForName(L, n, v) {
    if (n.kind === 'water' && !L.relaxed) return INK_LIGHT;
    if (L.relaxed) {
      const k = inkForBox(L, n, v, n.kind === 'water');
      return k;   // a start's name that found no spot on its own ground: the ink that reads where it fell, whatever its kind
    }   // relaxed: a start's name that found no spot on its own ground: the ink that reads where it sits
    let key = null;
    if (Number.isFinite(n.x) && Number.isFinite(n.z)) { v.toPx(n.x, n.z, BP); key = `${n.id}|${v.mpp}|${Math.round(L.x - BP[0])}|${Math.round(L.y - BP[1])}|${Math.round(L.w)}|${L.align ?? n.align}`; const k = kindInk.get(key); if (k) return k; }
    const al = L.align ?? n.align, x0 = al === 'left' ? 0 : al === 'right' ? -L.w : -L.w / 2, a = ((n.angle ?? 0) * Math.PI) / 180, cs = Math.cos(a), sn = Math.sin(a), pts = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) { const px = x0 + (L.w * (i + 0.5)) / 5, py = (L.h * (j - 1)) / 3; pts.push([L.x + px * cs - py * sn, L.y + px * sn + py * cs]); }
    return keep(kindInk, key, inkDark(glowOf(lumsOver(pts, v))));
  }
  // the worst contrast a name's ink has over a spot's ground (chartModel.js layoutLabels' even): 5 × 3 points over its box (b: padded
  // by pad)
  const evenAt = new Map(), EP = [0, 0];
  // a start's name (n.must) is judged by the ink its kind sets (a water name cream, a land name navy: where it fell on any ground, the
  // better of the two); any other name is not judged
  function evenSpot(n, b, pad, v, relaxed = false) {
    if (n.lake || !n.must || !Number.isFinite(n.x) || !Number.isFinite(n.z)) return Infinity;
    v.toPx(n.x, n.z, EP);
    const x0 = b[0] + pad, y0 = b[1] + pad, x1 = b[2] - pad, y1 = b[3] - pad;
    const key = `${n.id}|${v.mpp}|${relaxed ? 1 : 0}|${Math.round(x0 - EP[0])}|${Math.round(y0 - EP[1])}|${Math.round(x1 - x0)}`, k = evenAt.get(key);
    if (k != null) return k;
    const pts = [];
    for (let j = 0; j < 3; j++) for (let i = 0; i < 5; i++) pts.push([x0 + ((x1 - x0) * (i + 0.5)) / 5, y0 + ((y1 - y0) * (j + 0.5)) / 3]);
    const ls = lumsOver(pts, v);
    return keep(evenAt, key, !ls.length ? Infinity : !relaxed ? nameInk(ls, n.kind === 'water' ? 'light' : 'dark').min : n.kind === 'water' && !paleOver(ls) ? nameInk(ls, 'light').min : nameInk(ls).min);
  }
  return { inkForBox, inkForName, evenSpot, reset: () => { boxInk.clear(); kindInk.clear(); evenAt.clear(); } };
}

// the control column's buttons (ctl's children: the layers switch, + and −, the recentre chip) as boxes in the chart's px, pad px wider
// each way, for layoutLabels' keep: no name under them. Read from the layout only when sizeKey() or a button's hidden state changes
export const CTL_PAD = 6;
export function createCtlKeep(ctl, sizeKey, pad = CTL_PAD) {
  let boxes = [], at = '';
  return () => {
    const bs = [...(ctl?.children ?? [])], key = `${sizeKey()}|${bs.map((b) => (b.hidden ? 0 : 1)).join('')}`;
    if (key === at) return boxes;
    at = key;
    const ox = ctl.offsetLeft ?? 0, oy = ctl.offsetTop ?? 0;
    boxes = bs.filter((b) => !b.hidden && b.offsetWidth > 0).map((b) => [ox + b.offsetLeft - pad, oy + b.offsetTop - pad, ox + b.offsetLeft + b.offsetWidth + pad, oy + b.offsetTop + b.offsetHeight + pad]);
    return boxes;
  };
}

// an anchorage's name beside its glyph (right first), then the other sides and slid along them, so a pin's or a route's room costs it one spot, not the name
export const ANCHOR_SPOTS = Object.freeze([[-11, 0, 'right'], [0, 14, 'center'], [0, -14, 'center'], [11, -12, 'left'], [11, 12, 'left'], [-11, -12, 'right'], [-11, 12, 'right'], [22, 0, 'left'], [-22, 0, 'right'], [0, 26, 'center'], [0, -26, 'center'], [11, 24, 'left'], [11, 34, 'left'], [-11, 24, 'right'], [11, 44, 'left']].map((e) => Object.freeze(e)));
// a box wholly on water or wholly on land (the heights under 18 points over it)
export function sameGround(hAt, v, b, pad) {
  let w = 0, k = 0;
  for (let j = 0; j < 3; j++) for (let i = 0; i < 6; i++) {
    const [x, z] = v.toWorld(b[0] + pad + ((b[2] - b[0] - 2 * pad) * i) / 5, b[1] + pad + ((b[3] - b[1] - 2 * pad) * j) / 2);
    let h; try { h = hAt(x, z); } catch { h = NaN; }
    if (h < 0) w++; k++;
  }
  return w === 0 || w === k;
}
// the route's polyline in the chart's px (the legs round land), for the names to keep clear of
export const routeLinePx = (v, line) => (line?.length > 1 ? [line.map((q) => v.toPx(q[0], q[1], [0, 0]))] : []);
