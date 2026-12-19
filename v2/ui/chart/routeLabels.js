// The route on the live chart, as a map app shows it: numbered stop pins, a small label on each leg, and stops that would overlap
// merged into one badge. Pure: no DOM; liveChart.js measures, draws and keeps the state from frame to frame.
//   legs      routeLegs(rt, boat) → the legs still to sail: from the boat (when known) to the first stop ahead, then stop to stop; each
//             with its length (m) and true bearing, and a key that survives a stop added or removed elsewhere on the route
//   text      legText(leg) → { full: '0.75 nm · 045°T', short: '0.75 nm' } (true bearing; a leg under 0.2 nm: the distance alone on the map; card: the card's line, always with the bearing)
//   labels    layoutLegLabels(legs, opts) → one label a leg: along the leg (the full words, else the short ones), else beside its
//             middle, else none. Fit is the leg's own length on screen at this zoom; the labels keep one screen size. The next leg to
//             sail is laid out first and always keeps a label (beside it, if it must); then the longer legs before the shorter.
//             A label never covers a hard box (a pin, a start's name, the map's controls); it may cover a soft one (a minor name),
//             which the caller hides. prev (the last frame's result by key) gives hysteresis: a label shows once the leg has ROUTE_UI.hysPx
//             more than it needs and goes once it has hysPx less, and a label beside its leg keeps its side.
//   stops     clusterStops(pts, from, toPx, prevLinks) → the stops ahead as groups: a lone stop, or the stops whose pins would overlap,
//             in route order or not ('3–5', '2,6'); two pins merge under mergePx apart and split again past splitPx
//   zoom      clusterZoom(group, pts, mpp) → the mpp at which a group's stops split
//   totals    routeTotals(rt, boat) → { stops, m }: the stops before the destination still ahead, and the distance still to sail
export const ROUTE_UI = Object.freeze({
  pinR: 7,            // px: a stop pin's radius
  gap: 3,             // px: clear space between a label along a leg and the pins at its ends
  pad: 3,             // px: a label's box past its letters
  hysPx: 8,           // px: a label shows once its leg has this much more room than it needs, goes once it has this much less
  besideMinPx: 30,    // px: a leg shorter than this on screen gets no label beside it (the next leg excepted)
  besideOff: 7,       // px: from the leg's middle to a label beside it
  mergePx: 15,        // px between two pins' centres: closer, they merge into one badge
  splitPx: 21,        //   farther, they split again (between the two the last frame's answer holds)
  fadeS: 0.15,        // s: a label's fade in or out
  fs: 11,             // px: the labels' size (a chart name's minor size), the same at every zoom
});
const DEG = 180 / Math.PI;
const near = (p, x, z, m = 60) => Math.hypot(p[0] - x, p[1] - z) <= m;
const rk = (p) => `${Math.round(p.x)},${Math.round(p.z)}`;

export function nmText(m) { const n = m / 1852; return n.toFixed(n < 10 ? 2 : 1); }
export const brgText = (deg) => `${String(Math.round(deg) % 360).padStart(3, '0')}°T`;   // true, as the dial's heading is
const BRG_MIN_M = 370;   // 0.2 nm: a shorter leg's label is its distance alone
export function legText(leg) {
  const d = `${nmText(leg.m)} nm`, bearing = brgText(leg.brg);
  const full = leg.cue ? `${d} · ${leg.cue}` : leg.m >= BRG_MIN_M ? `${d} · ${bearing}` : d;
  let card = `${d} · ${bearing}`;
  if (leg.detour) card = `${nmText(leg.direct)} nm direct · ${d} via bend`;
  if (leg.cue) card += ` · ${leg.cue}`;
  if (leg.minutes != null) card += ` · ~${Math.max(1, Math.round(leg.minutes))} min`;
  return { full, short: leg.cue || d, card };
}

export function routeLegs(rt, boat = null) {
  const pts = rt?.pts ?? [], from = rt?.active ? Math.max(0, rt.leg ?? 0) : 0, paths = rt?.paths ?? [], out = [];
  let prev = boat && Number.isFinite(boat.x) && Number.isFinite(boat.z) ? { x: boat.x, z: boat.z } : null, fromBoat = !!prev;
  for (let i = from; i < pts.length; i++) {
    const b = pts[i];
    if (prev) {
      const dx = b.x - prev.x, dz = b.z - prev.z, P = paths[i];
      // the drawn way: the planner's bends round land when its ends meet this leg's (routeLine.js's rule), else the straight line
      const path = P && P.length > 1 && near(P[P.length - 1], b.x, b.z) && (fromBoat || near(P[0], prev.x, prev.z)) ? P.map((q) => [q[0], q[1]]) : [[prev.x, prev.z], [b.x, b.z]];
      if (fromBoat) path[0] = [prev.x, prev.z];
      const direct = Math.hypot(dx, dz), detour = path.length > 2;
      let m = 0;
      for (let k = 1; k < path.length; k++) m += Math.hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]);
      const plan = rt.legs?.[i - from], cue = plan?.bend && !detour ? '' : plan?.cue;
      out.push({ i, key: fromBoat ? `b>${rk(b)}` : `${rk(prev)}>${rk(b)}`, a: { x: prev.x, z: prev.z }, b: { x: b.x, z: b.z }, direct, detour, m, cue, minutes: plan?.bend && !detour ? null : plan?.minutes,
        brg: ((Math.atan2(dx, -dz) * DEG) % 360 + 360) % 360, next: i === from, path });
    }
    prev = b; fromBoat = false;
  }
  return out;
}

export function routeTotals(rt, boat = null) {
  const pts = rt?.pts ?? [];
  if (!pts.length) return null;
  const from = rt.active ? Math.max(0, rt.leg ?? 0) : 0;
  return { stops: Math.max(0, pts.length - 1 - from), m: routeLegs(rt, boat).reduce((s, l) => s + l.m, 0), active: !!rt.active };
}
// compact: the phone's pill ('4 · 1.85 nm': the count alone; the words stay in its accessible name)
export function totalsText(t, compact = false) {
  if (!t) return '';
  return [t.stops > 0 ? (compact ? String(t.stops) : `${t.stops} stop${t.stops > 1 ? 's' : ''}`) : '', t.m > 0 ? `${nmText(t.m)} nm` : ''].filter(Boolean).join(' · ');
}

// the stops ahead (from on) as groups: any stops whose pins would overlap, next in route order or not (a route that comes back past
// a stop); each group's ids in route order and its label ('3–5', '2,6'); prevLinks: the last frame's merged pairs (a Set of keys),
// updated in place
const runsLabel = (ids) => {
  const out = [];
  for (let k = 0; k < ids.length; k++) {
    let e = k; while (e + 1 < ids.length && ids[e + 1] === ids[e] + 1) e++;
    out.push(e > k ? `${ids[k] + 1}–${ids[e] + 1}` : String(ids[k] + 1)); k = e;
  }
  return out.join(',');
};
export function clusterStops(pts, from, toPx, prevLinks = new Set()) {
  const q = [0, 0], at = [];
  for (let i = from; i < pts.length; i++) { toPx(pts[i].x, pts[i].z, q); at.push([q[0], q[1]]); }
  const root = at.map((_, k) => k), find = (k) => { while (root[k] !== k) { root[k] = root[root[k]]; k = root[k]; } return k; }, links = new Set();
  for (let a = 0; a < at.length; a++) for (let b = a + 1; b < at.length; b++) {
    const key = `${rk(pts[from + a])}~${rk(pts[from + b])}`, d = Math.hypot(at[b][0] - at[a][0], at[b][1] - at[a][1]);
    if (d < ROUTE_UI.mergePx || (prevLinks.has(key) && d <= ROUTE_UI.splitPx)) { links.add(key); root[find(b)] = find(a); }
  }
  prevLinks.clear(); for (const k of links) prevLinks.add(k);
  const by = new Map();
  for (let k = 0; k < at.length; k++) { const r = find(k); if (!by.has(r)) by.set(r, []); by.get(r).push(k); }
  return [...by.values()].sort((A, B) => A[0] - B[0]).map((ks) => {
    const ids = ks.map((k) => from + k), P = ks.map((k) => at[k]);
    return { first: ids[0], last: ids[ids.length - 1], ids, n: ids.length, x: P.reduce((s, p) => s + p[0], 0) / P.length, y: P.reduce((s, p) => s + p[1], 0) / P.length, label: runsLabel(ids) };
  });
}
// the zoom (m a px) at which a group's stops split, with a margin; the centre of their box
export function clusterZoom(group, pts, mpp) {
  const ids = group.ids ?? Array.from({ length: group.last - group.first + 1 }, (_, k) => group.first + k);
  let dmin = Infinity, x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const i of ids) { const p = pts[i]; x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
  for (let a = 0; a < ids.length; a++) for (let b = a + 1; b < ids.length; b++) dmin = Math.min(dmin, Math.hypot(pts[ids[b]].x - pts[ids[a]].x, pts[ids[b]].z - pts[ids[a]].z));
  const want = Number.isFinite(dmin) && dmin > 0 ? dmin / (ROUTE_UI.splitPx * 1.6) : mpp / 2;
  return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, mpp: Math.min(mpp / 1.5, want) };
}

// a box's parts for the collision test: a label along a leg as squares along its turned line (layoutLabels' way), else its box
function partsOf(x, y, w, h, a, pad) {
  if (!a) return [[x - w / 2 - pad, y - h / 2 - pad, x + w / 2 + pad, y + h / 2 + pad]];
  const np = Math.max(1, Math.ceil(w / h)), r = h / 2 + pad, c = Math.cos(a), s = Math.sin(a), out = [];
  for (let i = 0; i < np; i++) { const t = ((i + 0.5) / np - 0.5) * w; out.push([x + c * t - r, y + s * t - r, x + c * t + r, y + s * t + r]); }
  return out;
}
const hits = (p, o) => p[0] < o[2] && p[2] > o[0] && p[1] < o[3] && p[3] > o[1];

// the leg's straight run on screen that carries its label: the longest part of its drawn way inside the map (a leg running off the
// edge keeps its label on what shows), its middle, its upright angle; total: the leg's whole length on screen
function clip(A, B, x0, y0, x1, y1) {   // Liang-Barsky: the part of A-B inside the box, or null
  let t0 = 0, t1 = 1;
  const dx = B[0] - A[0], dy = B[1] - A[1];
  for (const [p, q] of [[-dx, A[0] - x0], [dx, x1 - A[0]], [-dy, A[1] - y0], [dy, y1 - A[1]]]) {
    if (p === 0) { if (q < 0) return null; continue; }
    const r = q / p;
    if (p < 0) { if (r > t1) return null; if (r > t0) t0 = r; } else { if (r < t0) return null; if (r < t1) t1 = r; }
  }
  return [[A[0] + dx * t0, A[1] + dy * t0], [A[0] + dx * t1, A[1] + dy * t1]];
}
const SLIDES = Object.freeze([0, 0.2, -0.2, 0.4, -0.4]);   // a label's slide along its leg, as a part of the leg's run
const STRAIGHT_RAD = 0.15;   // about 9°
export function legRun(leg, toPx, box = null) {
  const q = [0, 0], P = leg.path.map(([x, z]) => { toPx(x, z, q); return [q[0], q[1]]; });
  // the way's straight runs: a bend of under STRAIGHT_RAD joins the run (the planner's path keeps points along a straight)
  const runs = [];
  let total = 0;
  for (let i = 1; i < P.length; i++) {
    const L = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); total += L;
    if (L < 1e-6) continue;
    const a = Math.atan2(P[i][1] - P[i - 1][1], P[i][0] - P[i - 1][0]), r = runs[runs.length - 1];
    let d = r ? Math.abs(a - r.a) : Infinity; if (d > Math.PI) d = 2 * Math.PI - d;
    if (r && d < STRAIGHT_RAD) r.B = P[i]; else runs.push({ A: P[i - 1], B: P[i], a });
  }
  let best = -1, seg = null;
  for (const r of runs) {
    const s = box ? clip(r.A, r.B, ...box) : [r.A, r.B];
    if (!s) continue;
    const L = Math.hypot(s[1][0] - s[0][0], s[1][1] - s[0][1]);
    if (L > best) { best = L; seg = s; }
  }
  if (!seg) return { x: NaN, y: NaN, len: 0, total, angle: 0, nx: 0, ny: 1 };
  const [A, B] = seg;
  let a = Math.atan2(B[1] - A[1], B[0] - A[0]);
  if (a > Math.PI / 2) a -= Math.PI; else if (a <= -Math.PI / 2) a += Math.PI;   // kept upright
  return { x: (A[0] + B[0]) / 2, y: (A[1] + B[1]) / 2, len: best, total, angle: a, nx: -Math.sin(a), ny: Math.cos(a) };
}

// legs: routeLegs; opts: { toPx, measure(text) → { w, h }, w, h, left, hard: [box], soft: [{ id, box }], prev: Map(key → label),
// only: 'next' | 'rest' | null (the next leg alone, before the names' layout; the rest after it) }; → [label] (kind 'none' too)
export function layoutLegLabels(legs, { toPx, measure, w, h, left = 0, hard = [], soft = [], prev = new Map(), only = null } = {}) {
  const U = ROUTE_UI, boxes = hard.map((b) => [...b]), out = [];
  const order = legs.filter((l) => (only === 'next' ? l.next : only === 'rest' ? !l.next : true)).map((l) => ({ l, run: legRun(l, toPx, [left, 0, w, h]) }))
    .sort((A, B) => (B.l.next ? 1 : 0) - (A.l.next ? 1 : 0) || B.run.len - A.run.len);
  const inView = (ps) => ps.every((p) => p[0] >= left && p[2] <= w && p[1] >= 0 && p[3] <= h);
  // every leg's dashed line on screen: a label keeps off the other legs' lines where it can (a crossing one only as a last resort)
  const q = [0, 0], lines = legs.map((l) => l.path.map(([x, z]) => { toPx(x, z, q); return [q[0], q[1]]; }));
  const onLine = (parts, li) => lines.some((P, j) => j !== li && P.some((A, k) => k > 0 && parts.some((p) => clip(P[k - 1], A, p[0], p[1], p[2], p[3]))));
  for (const { l, run } of order) {
    if (!Number.isFinite(run.x)) { out.push({ key: l.key, i: l.i, next: l.next, kind: 'none' }); continue; }   // wholly off the map
    const was = prev.get(l.key) ?? null, t = legText(l), room = run.len - 2 * (U.pinR + U.gap);
    // the room a kind needs, with the hysteresis: a kind the label had (or a fuller one) holds until hysPx under it
    const had = (k) => !!was && (was.kind === k || (k === 'short' && was.kind === 'full'));
    const fits = (need, k) => room >= need + (had(k) ? -U.hysPx : U.hysPx);
    const cands = [];
    const mf = measure(t.full), ms = measure(t.short);
    // along: turned with the leg, set just off its line (the dash never strikes the words), above it first, else on the side it had
    const s0 = was?.kind === 'full' || was?.kind === 'short' ? was.side : -1;
    // slid along its own leg (up to 40 % of the leg's run each way, while it still fits between the pins) when the middle is taken
    const ux = run.ny, uy = -run.nx;
    for (const [k, txt, m] of [['full', t.full, mf], ['short', t.short, ms]]) {
      if (k === 'full' && t.full === t.short) continue;
      for (const f of SLIDES) {
        if (!fits(m.w + 2 * U.pad + 2 * Math.abs(f) * run.len, k)) continue;
        for (const sd of [s0, -s0]) { const o = (m.h / 2) * sd, sl = f * run.len; cands.push({ kind: k, text: txt, m, x: run.x + run.nx * o + ux * sl, y: run.y + run.ny * o + uy * sl, angle: run.angle, side: sd }); }
      }
    }
    const besideOk = l.next || run.total >= U.besideMinPx + (was && was.kind !== 'none' ? -U.hysPx : U.hysPx);
    if (besideOk) {
      // beside: level, off the middle of the leg on the side it had, else the other; the next leg also further out
      const side0 = was?.side ?? 1, offs = l.next ? [U.besideOff, U.besideOff + 14] : [U.besideOff];
      // If a long bend instruction collides with the boat or a pin, keep
      // the sailed distance beside the next leg. The pin retains the full cue.
      const options = [[t.short, ms]];
      if (l.next && l.cue) {
        const distance = `${nmText(l.m)} nm`;
        options.push([distance, measure(distance)]);
      }
      for (const [text, m] of options) for (const off of offs) for (const sd of [side0, -side0]) {
        const r = Math.abs(run.nx) * m.w / 2 + Math.abs(run.ny) * m.h / 2 + off;
        cands.push({ kind: 'beside', text, m, x: run.x + run.nx * r * sd, y: run.y + run.ny * r * sd, angle: 0, side: sd });
      }
    }
    let put = null, crossing = null;
    const li = legs.indexOf(l);
    for (const c of cands) {
      const parts = partsOf(c.x, c.y, c.m.w, c.m.h, c.angle, U.pad);
      if (!inView(parts)) continue;
      if (boxes.some((b) => parts.some((p) => hits(p, b)))) continue;
      if (onLine(parts, li)) { crossing ??= { ...c, parts }; continue; }
      put = { ...c, parts };
      break;
    }
    put ??= crossing;
    if (!put) { out.push({ key: l.key, i: l.i, next: l.next, kind: 'none' }); continue; }
    for (const p of put.parts) boxes.push(p);
    const covers = soft.filter((s) => put.parts.some((p) => hits(p, s.box))).map((s) => s.id);
    out.push({ key: l.key, i: l.i, next: l.next, kind: put.kind, text: put.text, x: put.x, y: put.y, w: put.m.w, h: put.m.h, angle: put.angle, side: put.side ?? null, parts: put.parts, covers });
  }
  return out;
}

export function refreshLegCard(row, card, legs) {
  if (row?.legPrefix == null) return;
  const leg = legs.find(l => l.i === row.index);
  const line = leg ? row.legPrefix + legText(leg).card : '';
  row.line = line;
  if (card.textContent !== line) card.textContent = line;
}

// Prefer a label hit. Otherwise test each plotted segment, including bends.
export function pickLeg(legs, key, view, px, py, hit) {
  return legs.find(q => q.key === key) ?? legs.find(q => q.path.some(([bx, bz], j, path) => {
    if (!j) return false;
    const [ax, az] = path[j - 1];
    const A = view.toPx(ax, az, [0, 0]), B = view.toPx(bx, bz, [0, 0]);
    const dx = B[0] - A[0], dy = B[1] - A[1], len2 = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((px - A[0]) * dx + (py - A[1]) * dy) / len2));
    return Math.hypot(A[0] + t * dx - px, A[1] + t * dy - py) <= hit * 0.7;
  }));
}
