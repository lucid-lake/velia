// The glider's lens on a chart: what the flight knows of the air and the ground (the played glider's chart(): sim/glider/chartAir.js),
// drawn in the chart's own hand: cream line on a navy edge, no new colour, amber only on the craft itself. One drawing for the full
// chart (liveChart.js, north up) and the flight dials' map (aircraftDial.js, heading up): the caller passes its own toPx.
//   the beaches     a sand-dotted shore where the touchdown is sand (sim/glider/cover.js): cream dots on a navy edge at the chart's
//                   shoreline weight, one a FLIGHT_LOOK.beachGapPx at most (a dense patch thins), the ground a pilot picks on the lake
//   a field         an authored landing field (the region rows): its box along its landing direction, an arrow down its middle
//   a ridge         the region rows' ridge wall: its crest line, and while the wind works it (works: sim/glider/chartAir.js) a
//                   soft band out over that face, where the lift is; off the wind, only a dashed crest
//   a thermal       each live thermal the air holds (within LIFT.nearM of the craft): rising air, not a pin: a soft cream glow the size
//                   of its core, fading out to its edge, two thin concentric rings in it and a small chevron rising at its middle, all
//                   brighter as it is stronger
//   the launch      the flight's launch: a small ramp pointing the way it faces
//   the reach       the glide's reach from here to the lake's level, a dashed ring (carried downwind by the air)
//   the track       (the dials' map only; the full chart draws its own fading track) the flight's path, thin
//   drawFlight(g, F, { toPx, mpp, I, E, track, label, beaches }) → [[x0, y0, x1, y1], …] the boxes it drew (a name keeps clear of them)
//     toPx(x, z) → [px, py]; mpp: metres a px; I(a), E(a): the ink and its edge at alpha a; label { avoid, inside }: the launch's word
//     beside its ramp, in the chart's italic at 12 px (the full chart): right of the ramp, else left of it, else not drawn, wherever it
//     would touch a box of avoid (the player's mark, the chart's buttons: the word yields to them) or leave inside ([x0, y0, x1, y1]: the
//     free chart past the panel); beaches false: the caller draws them later with drawBeaches (the full chart: after its names)
//   drawPlayerMark(g, glyph, p, at, rot, k, E, A)   the played thing's mark at the px `at`, turned rot (rad), k as the sloop's: 'tessie' her top view
//     (tessieGlyph.js), 'craft' the flown craft's (p.craft: ui/crafts.js CRAFT_MARKS) at CRAFT_LOOK.scale × k: a soft navy halo under it
//     (it reads over the lift and any ground), amber line over the dark edge E(a), a closed wing with a faint amber fill, as Sail's sloop
//   craftBox(at, k) → [x0, y0, x1, y1]   the room the craft's mark takes at the px `at` (any heading)
//   flightStatus(F) → '640 m · 420 m AGL · +1.2 m/s'   the craft's heights and climb under its mark (where the boat's speed sits)
//   flightOverNames(g, F, { keep, lay, nameBox, toPx, mpp, I, E, ...flightTag's }) → flightTag's | null   the full chart's status and
//     beaches, after its names: the status clear of keep and, where it can be, of lay's shown names (nameBox(L) → a name's box) and of
//     the flight's own lines (the reach's ring, the track to the craft: toPx, mpp); a name it still
//     touches gives way (its shown false: the craft's own reading wins at its mark); its box joins keep (the soundings yield to it); the
//     beaches' dots skip keep and the names: the shore's dotting breaks under the lettering, as a chart's line does
//   stampTag(tag, inkAt, put)   draws flightTag's lines through the chart's own stamp (put), in the ink its ground picks (inkAt)
//   flightState(F) → what the chart drew of it (the chart's state: the page tests and the probes), or null
//   tagAt(at, text, W, H, ins, { boxes, soft, rings, paths, w, r, n }) → [x, y]   where the status's centre sits: the first of under the
//     mark, over it, right of it, left of it, then the four corners round it (its words r px clear of its centre; each kept inside what
//     the panel and the edges leave, past the panel first where it cannot fit) whose words touch none of boxes (the flight's, the mark's
//     own, the points'), nor of soft (the shown names), nor cross a ring ([x, y, r]) or a path ([[x, y], …]); else the first clear of
//     boxes and soft; else of boxes alone (a name there gives way); where every one touches, the one touching least. w: the words'
//     width in px (absent: a 12 px label's estimated at 6.6 px a character); n: its lines (TAG_LINE_PX apart)
//   tagBox([x, y], text, w, n) → [x0, y0, x1, y1]   the status's box at that centre
//   flightTag(F, { at, mark, room, names, rings, paths, points, W, H, ins, measure }) → { text, lines, w, at, box, mark, room, gone }
//     | null   the full chart's status: its words (measure(text) → their px width) placed by tagAt round the mark's px `at`, clear of
//     room (the chart's kept boxes), the mark's box and the boat's quiet mark among points (the drawn points, { kind, px, py }), and of
//     names ({ id, box }: the laid-out names shown), rings and paths (tagAt's) where it can be; gone: the ids of the names it still
//     touches (they give way: the craft's own reading wins at its mark); where the free chart is narrower than the one line (a narrow
//     window past the panel), one line a reading ("415 m", "71 m AGL", "+1.3 m/s"); boxes rounded to 0.1 px
import { MARKS } from '../activityMarks.js';
import { CRAFT_MARKS } from '../crafts.js';
import { drawTessieTop } from './tessieGlyph.js';
import { UI } from '../../../src/ui/tokens.js';

const FLIGHT_LOOK = Object.freeze({ bandM: 160, coreM: 70, minCorePx: 5, beachPx: 1.5, beachGapPx: 5, rampPx: 6 });
export const CRAFT_LOOK = Object.freeze({ scale: 1.25, haloR: 16 });   // the mark's scale of its 24 px drawing × k; the halo's radius at k 1

const paths = new Map();
function markPaths(id) {
  if (!paths.has(id)) {   // each path, and whether it closes (a wing's outline takes the faint fill; a canopy's open arc does not)
    const ds = [...(MARKS[id] ?? '').matchAll(/ d="([^"]+)"/g)].map((m) => m[1]);
    paths.set(id, typeof Path2D === 'undefined' ? [] : ds.map((d) => ({ p: new Path2D(d), shut: /z/i.test(d) })));
  }
  return paths.get(id);
}
export function drawPlayerMark(g, glyph, p, at, rot, k, E, A) {
  g.save(); g.translate(at[0], at[1]); g.rotate(rot);
  if (glyph === 'craft') {
    // the hero: about twice the sloop's length, on its halo
    const ps = markPaths(CRAFT_MARKS[p.craft] ?? CRAFT_MARKS.hang), s = k * CRAFT_LOOK.scale, R = CRAFT_LOOK.haloR * k;
    const halo = g.createRadialGradient?.(0, 0, 0, 0, 0, R);
    if (halo) { halo.addColorStop(0, E(0.42)); halo.addColorStop(0.6, E(0.28)); halo.addColorStop(1, E(0)); }
    g.beginPath(); g.arc(0, 0, R, 0, Math.PI * 2); g.fillStyle = halo ?? E(0.3); g.fill();
    g.scale(s, s); g.translate(-12, -12); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const q of ps) { g.strokeStyle = E(0.85); g.lineWidth = 4.2 / s; g.stroke(q.p); }
    for (const q of ps) { if (q.shut) { g.fillStyle = A(0.3); g.fill(q.p); } g.strokeStyle = A(1); g.lineWidth = 2 / s; g.stroke(q.p); }
  } else drawTessieTop(g, k, E(0.85), A);
  g.restore();
}

export function craftBox(at, k) {
  const r = Math.max(CRAFT_LOOK.haloR * 0.75, 11.5 * CRAFT_LOOK.scale) * k;
  return [at[0] - r, at[1] - r, at[0] + r, at[1] + r];
}

const TAG_LINE_PX = 15;
const tagW = (text, w) => w ?? String(text ?? '').length * 6.6, tagH = (n) => 9 + ((n - 1) * TAG_LINE_PX) / 2;
export function tagBox([x, y], text, w, n = 1) {
  const half = tagW(text, w) / 2 + 3;
  return [x - half, y - tagH(n), x + half, y + tagH(n)];
}
const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
// a ring's line through the box: its centre's nearest point of the box inside the ring, its farthest corner outside
const ringCrosses = (b, [x, y, r]) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - y, 0, y - b[3])) <= r
  && Math.hypot(Math.max(x - b[0], b[2] - x), Math.max(y - b[1], b[3] - y)) >= r;
// a segment through the box (clipped to it, Liang-Barsky)
function segCrosses(b, [x0, y0], [x1, y1]) {
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dy = y1 - y0;
  for (const [p, q] of [[-dx, x0 - b[0]], [dx, b[2] - x0], [-dy, y0 - b[1]], [dy, b[3] - y0]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 > t1) return false;
  }
  return true;
}
const pathCrosses = (b, pts) => pts.some((q, i) => i > 0 && segCrosses(b, pts[i - 1], q));

export function tagAt(at, text, W, H, ins, { boxes = [], soft = [], rings = [], paths = [], w = null, r = 18, n = 1 } = {}) {
  const tw = tagW(text, w), half = tw / 2 + 6, lo = (ins.left ?? 0) + half, hi = W - (ins.right ?? 0) - half, dy = r + 1 + tagH(n);
  const top = (ins.top ?? 0) + 3 + tagH(n), foot = H - (ins.bottom ?? 0) - 3 - tagH(n);
  const fitX = (x) => (lo < hi ? Math.min(hi, Math.max(lo, x)) : lo);
  const sx = r + tw / 2 + 4, cx = r * 0.7 + tw / 2, cy = r * 0.7 + tagH(n);
  const tries = [[at[0], at[1] + dy], [at[0], at[1] - dy], [at[0] + sx, at[1]], [at[0] - sx, at[1]],
    [at[0] + cx, at[1] + cy], [at[0] - cx, at[1] + cy], [at[0] + cx, at[1] - cy], [at[0] - cx, at[1] - cy]]
    .filter(([, y]) => y >= top && y <= foot).map(([x, y]) => [fitX(x), y]);
  const touch = (q, bs) => { const b = tagBox(q, text, tw, n); return bs.reduce((m, k) => m + overlap(b, k), 0); };
  const lined = (q) => { const b = tagBox(q, text, tw, n); return rings.some((k) => ringCrosses(b, k)) || paths.some((p) => pathCrosses(b, p)); };
  const free = tries.find((q) => touch(q, boxes) + touch(q, soft) === 0 && !lined(q)) ?? tries.find((q) => touch(q, boxes) + touch(q, soft) === 0)
    ?? tries.find((q) => touch(q, boxes) === 0);
  if (free) return free;
  let best = null, least = Infinity;
  for (const q of tries) { const o = touch(q, boxes) + touch(q, soft); if (o < least) { least = o; best = q; } }
  return best ?? [fitX(at[0]), Math.min(foot, Math.max(top, at[1] + dy))];
}

const r1 = (b) => b.map((n) => Math.round(n * 10) / 10);
export function flightTag(F, { at, mark = null, room = [], names = [], rings = [], paths = [], points = [], W, H, ins, measure }) {
  if (!F || !at) return null;
  const text = flightStatus(F), one = measure(text), boxes = [...room, ...(mark ? [mark] : [])];
  const lines = one + 12 > W - (ins.left ?? 0) - (ins.right ?? 0) ? text.split(' · ') : [text], w = lines.length > 1 ? Math.max(...lines.map(measure)) : one;
  for (const q of points) if (q.kind === 'second') boxes.push([q.px - 10, q.py - 10, q.px + 10, q.py + 10]);
  const soft = names.map((m) => [m.box[0] - 2, m.box[1] - 2, m.box[2] + 2, m.box[3] + 2]);   // a name's box and a 2 px gap
  const n = lines.length, p = tagAt(at, text, W, H, ins, { boxes, soft, rings, paths, w, n, r: mark ? (mark[2] - mark[0]) / 2 : 18 });
  const box = tagBox(p, text, w, n), gone = names.filter((m, i) => overlap(box, soft[i]) > 0).map((m) => m.id);
  return { text, lines, w, at: p, box: r1(box), mark: mark ? r1(mark) : null, room: boxes.map(r1), gone };
}

export function flightOverNames(g, F, { keep, lay, nameBox, toPx, mpp, I, E, ...o }) {
  if (!F) return null;
  const names = lay.filter((L) => L.shown && Number.isFinite(L.x)).map((L) => ({ id: L.id, box: nameBox(L) }));
  const rings = F.reach?.r > 0 ? [[...toPx(F.reach.x, F.reach.z), F.reach.r / mpp]] : [];
  const paths = [[...(F.track ?? []).map((t) => toPx(t.x, t.z)), toPx(F.x, F.z)]];
  const tag = flightTag(F, { ...o, room: keep, names, rings, paths });
  if (tag) { for (const L of lay) L.shown &&= !tag.gone.includes(L.id); keep.push(tag.box); }
  drawBeaches(g, F, { toPx, I, E, skip: [...keep, ...names.map((m) => m.box)] });
  return tag;
}

// the status's lines centred on tag.at, TAG_LINE_PX apart, in the ink the ground under it picks: inkAt([[x, y], …]) → ink;
// put(line, ink, x, y) stamps one line
export function stampTag(tag, inkAt, put) {
  const [tx, ty] = tag.at, hw = tag.w / 2, k = inkAt([[tx - hw, ty], [tx, ty], [tx + hw, ty]]), n = tag.lines.length;
  tag.lines.forEach((l, i) => put(l, k, tx, ty + 0.5 + (i - (n - 1) / 2) * TAG_LINE_PX));
}

export function flightState(F) {
  if (!F) return null;
  const ridges = F.ridges.map((r) => ({ id: r.id, intoMs: +r.intoMs.toFixed(1), works: !!r.works }));
  return { craft: F.craft, status: flightStatus(F), thermals: F.thermals.length, ridges,
    fields: F.fields.length, beaches: F.beaches.length, launch: !!F.launch, reach: F.reach ? Math.round(F.reach.r) : null, track: F.track.length };
}

export function flightStatus(F) {
  if (!F) return '';
  const v = Math.round((F.varioMs ?? 0) * 10) / 10, vs = `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1)} m/s`;
  return `${Math.round(Math.max(0, F.heightM))} m · ${Math.round(Math.max(0, F.aglM))} m AGL · ${vs}`;
}

const line = (g, pts, toPx) => {
  g.beginPath();
  pts.forEach(([x, z], i) => { const q = toPx(x, z); if (i) g.lineTo(q[0], q[1]); else g.moveTo(q[0], q[1]); });
};
const cased = (g, E, I, a, w = 1.2) => { g.strokeStyle = E(0.55 * a); g.lineWidth = w + 2.2; g.stroke(); g.strokeStyle = I(a); g.lineWidth = w; g.stroke(); };

// the beaches: sand dots along the shore, a navy edge under each cream dot (the shoreline's weight); a dense patch thins to a dot a gap;
// none under a box of skip
function drawBeaches(g, F, { toPx, I, E, skip = [] }) {
  const br = FLIGHT_LOOK.beachPx, gap = FLIGHT_LOOK.beachGapPx, seen = new Set(), dots = [];
  for (const [x, z] of F?.beaches ?? []) {
    const q = toPx(x, z), key = `${Math.round(q[0] / gap)},${Math.round(q[1] / gap)}`, e = br + 1;
    if (seen.has(key)) continue;
    seen.add(key);
    if (!skip.some((k) => overlap([q[0] - e, q[1] - e, q[0] + e, q[1] + e], k) > 0)) dots.push(q);
  }
  if (dots.length) for (const [ink, rr] of [[E(0.7), br + 1], [I(0.95), br]]) {
    g.fillStyle = ink; g.beginPath();
    for (const q of dots) { g.moveTo(q[0] + rr, q[1]); g.arc(q[0], q[1], rr, 0, Math.PI * 2); }
    g.fill();
  }
}

export function drawFlight(g, F, { toPx, mpp, I, E, track = false, label = null, beaches = true }) {
  const boxes = [];
  if (!F) return boxes;
  g.save(); g.setLineDash([]); g.lineCap = 'round'; g.lineJoin = 'round';
  if (beaches) drawBeaches(g, F, { toPx, I, E });
  // the fields: the box along the landing direction, the arrow down its middle
  for (const f of F.fields ?? []) {
    const b = (f.into * Math.PI) / 180, ux = Math.sin(b), uz = -Math.cos(b), vx = -uz, vz = ux, hl = f.lengthM / 2, hw = Math.max(f.widthM / 2, 3 * mpp);
    const [cx, cz] = f.centre, c = [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, s]) => toPx(cx + ux * hl * a + vx * hw * s, cz + uz * hl * a + vz * hw * s));
    g.beginPath(); c.forEach((q, i) => (i ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1]))); g.closePath();
    g.fillStyle = I(0.12); g.fill(); cased(g, E, I, 0.85, 1);
    const t = toPx(cx + ux * hl * 0.7, cz + uz * hl * 0.7), o = toPx(cx - ux * hl * 0.7, cz - uz * hl * 0.7);
    g.beginPath(); g.moveTo(o[0], o[1]); g.lineTo(t[0], t[1]); cased(g, E, I, 0.85, 1);
    const ax = t[0] - o[0], ay = t[1] - o[1], al = Math.hypot(ax, ay) || 1, hx = ax / al * 4, hy = ay / al * 4;
    g.beginPath(); g.moveTo(t[0] - hx - hy, t[1] - hy + hx); g.lineTo(t[0], t[1]); g.lineTo(t[0] - hx + hy, t[1] - hy - hx); cased(g, E, I, 0.85, 1);
    const xs = c.map((q) => q[0]), ys = c.map((q) => q[1]); boxes.push([Math.min(...xs) - 2, Math.min(...ys) - 2, Math.max(...xs) + 2, Math.max(...ys) + 2]);
  }
  // the ridges: the crest, and its lift band out over the face while the wind works it
  for (const r of F.ridges ?? []) {
    const works = !!r.works, p = r.path, s = r.side ?? 1;
    if (works) {
      const out = p.map(([x, z], i) => {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        return [x + (-dz / l) * s * FLIGHT_LOOK.bandM, z + (dx / l) * s * FLIGHT_LOOK.bandM];
      });
      line(g, [...p, ...out.reverse()], toPx); g.closePath(); g.fillStyle = I(0.16); g.fill();
      line(g, p, toPx); cased(g, E, I, 0.8, 1.3);
    } else { line(g, p, toPx); g.setLineDash([4, 5]); cased(g, E, I, 0.45, 1); g.setLineDash([]); }
  }
  // the glide's reach
  if (F.reach && F.reach.r > 0) {
    const q = toPx(F.reach.x, F.reach.z), rp = F.reach.r / mpp;
    g.beginPath(); g.arc(q[0], q[1], rp, 0, Math.PI * 2); g.setLineDash([7, 6]); cased(g, E, I, 0.7, 1.1); g.setLineDash([]);
  }
  // the track (the dials' map: the full chart draws its own, fading)
  if (track && F.track?.length > 1) { line(g, [...F.track.map((t) => [t.x, t.z]), [F.x, F.z]], toPx); cased(g, E, I, 0.75, 1); }
  // the thermals: rising air: a soft glow fading to the core's edge, two thin rings in it, a small chevron rising at the middle
  for (const t of F.thermals ?? []) {
    const q = toPx(t.x, t.z), r = Math.max(FLIGHT_LOOK.minCorePx, FLIGHT_LOOK.coreM / mpp), st = Math.min(1, Math.max(0, t.strength)), a = 0.4 + 0.45 * st;
    const glow = g.createRadialGradient?.(q[0], q[1], 0, q[0], q[1], r);
    if (glow) { glow.addColorStop(0, I(0.24 + 0.24 * st)); glow.addColorStop(1, I(0)); }
    g.beginPath(); g.arc(q[0], q[1], r, 0, Math.PI * 2); g.fillStyle = glow ?? I(0.12 + 0.15 * st); g.fill();
    for (const [f, k] of [[1, 0.7], [0.58, 0.9]]) { g.beginPath(); g.arc(q[0], q[1], r * f, 0, Math.PI * 2); cased(g, E, I, a * k, 0.8); }
    const c = Math.min(3, r * 0.3);
    g.beginPath(); g.moveTo(q[0] - c, q[1] + c * 0.5); g.lineTo(q[0], q[1] - c * 0.5); g.lineTo(q[0] + c, q[1] + c * 0.5); cased(g, E, I, a, 1);
    boxes.push([q[0] - r, q[1] - r, q[0] + r, q[1] + r]);
  }
  // the launch: a small ramp pointing the way the slope faces
  if (F.launch) {
    const q = toPx(F.launch.x, F.launch.z), f = ((F.launch.facingDeg ?? 0) * Math.PI) / 180;
    const ah = toPx(F.launch.x + Math.sin(f) * 100, F.launch.z - Math.cos(f) * 100);
    const dx = ah[0] - q[0], dy = ah[1] - q[1], l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l, R = FLIGHT_LOOK.rampPx;
    const bx = q[0] - ux * R * 0.6, by = q[1] - uy * R * 0.6;
    g.beginPath(); g.moveTo(q[0] + ux * R, q[1] + uy * R);
    g.lineTo(bx - uy * R * 0.8, by + ux * R * 0.8); g.lineTo(bx + uy * R * 0.8, by - ux * R * 0.8); g.closePath();
    g.fillStyle = I(0.9); g.strokeStyle = E(0.85); g.lineWidth = 2.4; g.stroke(); g.fill();
    boxes.push([q[0] - R - 2, q[1] - R - 2, q[0] + R + 2, q[1] + R + 2]);
    if (label) {   // right of the ramp, else left of it; where both would touch the player's mark or a button, or leave the free chart, the word yields
      g.font = `italic 500 12px ${UI}`; g.textBaseline = 'middle';
      const lw = g.measureText?.('Launch')?.width || 40;
      const sides = [['left', q[0] + R + 5, [q[0] + R + 3, q[1] - 8, q[0] + R + lw + 7, q[1] + 8]],
        ['right', q[0] - R - 5, [q[0] - R - lw - 7, q[1] - 8, q[0] - R - 3, q[1] + 8]]];
      const { avoid = [], inside = null } = label;
      const within = (b) => !inside || (b[0] >= inside[0] && b[1] >= inside[1] && b[2] <= inside[2] && b[3] <= inside[3]);
      const side = sides.find(([, , b]) => within(b) && !avoid.some((k) => overlap(b, k) > 0));
      if (side) {
        const [align, x, b] = side;
        g.textAlign = align; g.lineWidth = 3; g.strokeStyle = E(0.75);
        g.strokeText('Launch', x, q[1]); g.fillStyle = I(0.92); g.fillText('Launch', x, q[1]);
        boxes.push(b);
      }
    }
  }
  g.restore();
  return boxes;
}
