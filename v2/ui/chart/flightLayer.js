// The glider's lens on a chart: what the flight knows of the air and the ground (the played glider's chart(): sim/glider/chartAir.js),
// drawn in the chart's own hand: cream line on a navy edge, no new colour, amber only on the craft itself. One drawing for the full
// chart (liveChart.js, north up) and the flight dials' map (aircraftDial.js, heading up): the caller passes its own toPx.
//   the beaches     a dotted cream line where the touchdown is sand (sim/glider/cover.js): the ground a pilot picks on the lake
//   a field         an authored landing field (the region rows): its box along its landing direction, an arrow down its middle
//   a ridge         the region rows' ridge wall: its crest line, and while the wind works it (works: sim/glider/chartAir.js) a
//                   soft band out over that face, where the lift is; off the wind, only a dashed crest
//   a thermal       each live thermal the air holds (within LIFT.nearM of the craft): a soft disc the size of its core in a thin ring,
//                   both brighter as it is stronger
//   the launch      the flight's launch: a small ramp pointing the way it faces
//   the reach       the glide's reach from here to the lake's level, a dashed ring (carried downwind by the air)
//   the track       (the dials' map only; the full chart draws its own fading track) the flight's path, thin
//   drawFlight(g, F, { toPx, mpp, I, E, track, label }) → [[x0, y0, x1, y1], …] the boxes it drew (a name keeps clear of them)
//     toPx(x, z) → [px, py]; mpp: metres a px; I(a), E(a): the ink and its edge at alpha a; label: the launch's word beside its ramp, in the
//     chart's italic at 12 px (the full chart)
//   drawPlayerMark(g, glyph, p, at, rot, k, E, A)   the played thing's mark at the px `at`, turned rot (rad), k as the sloop's: 'tessie' her top view
//     (tessieGlyph.js), 'craft' the flown craft's (p.craft: ui/crafts.js CRAFT_MARKS): amber line over the dark edge E, as Sail's sloop
//   flightStatus(F) → '640 m · 420 m AGL · +1.2 m/s'   the craft's heights and climb under its mark (where the boat's speed sits)
//   flightState(F) → what the chart drew of it (the chart's state: the page tests and the probes), or null
//   tagAt(at, text, W, H, ins) → [x, y]   where the status sits: under the mark (over it near the chart's foot), its centre kept so the
//     words stay inside what the panel and the edges leave (a 12 px label's width estimated at 6.6 px a character; past the panel first where it cannot fit)
import { MARKS } from '../activityMarks.js';
import { CRAFT_MARKS } from '../crafts.js';
import { drawTessieTop } from './tessieGlyph.js';
import { UI } from '../../../src/ui/tokens.js';

const FLIGHT_LOOK = Object.freeze({ bandM: 160, coreM: 70, minCorePx: 3.5, beachPx: 1.1, rampPx: 6 });

const paths = new Map();
function markPaths(id) {
  if (!paths.has(id)) paths.set(id, typeof Path2D === 'undefined' ? [] : [...(MARKS[id] ?? '').matchAll(/ d="([^"]+)"/g)].map((m) => new Path2D(m[1])));
  return paths.get(id);
}
export function drawPlayerMark(g, glyph, p, at, rot, k, E, A) {
  g.save(); g.translate(at[0], at[1]); g.rotate(rot);
  if (glyph === 'craft') {
    const ps = markPaths(CRAFT_MARKS[p.craft] ?? CRAFT_MARKS.hang), s = k * 0.85;   // about the sloop's length at the same k
    g.scale(s, s); g.translate(-12, -12); g.lineCap = 'round'; g.lineJoin = 'round';
    for (const q of ps) { g.strokeStyle = E; g.lineWidth = 3.6 / s; g.stroke(q); }
    for (const q of ps) { g.strokeStyle = A(1); g.lineWidth = 1.6 / s; g.stroke(q); }
  } else drawTessieTop(g, k, E, A);
  g.restore();
}

export function tagAt(at, text, W, H, ins) {
  const half = (String(text ?? '').length * 6.6) / 2 + 6, lo = (ins.left ?? 0) + half, hi = W - (ins.right ?? 0) - half;
  return [lo < hi ? Math.min(hi, Math.max(lo, at[0])) : lo, at[1] > H - (ins.bottom ?? 0) - 60 ? at[1] - 26 : at[1] + 28];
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

export function drawFlight(g, F, { toPx, mpp, I, E, track = false, label = null }) {
  const boxes = [];
  if (!F) return boxes;
  g.save(); g.setLineDash([]); g.lineCap = 'round'; g.lineJoin = 'round';
  // the beaches: a dotted line of sand along the shore
  const br = FLIGHT_LOOK.beachPx;
  g.fillStyle = I(0.62);
  for (const [x, z] of F.beaches ?? []) { const q = toPx(x, z); g.beginPath(); g.arc(q[0], q[1], br, 0, Math.PI * 2); g.fill(); }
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
  // the thermals: a soft disc the size of the core in a thin ring
  for (const t of F.thermals ?? []) {
    const q = toPx(t.x, t.z), r = Math.max(FLIGHT_LOOK.minCorePx, FLIGHT_LOOK.coreM / mpp), a = Math.min(1, 0.35 + 0.5 * t.strength);
    g.beginPath(); g.arc(q[0], q[1], r, 0, Math.PI * 2); g.fillStyle = I(0.1 + 0.2 * Math.min(1, t.strength)); g.fill(); cased(g, E, I, a, 0.9);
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
    if (label) {
      g.font = `italic 500 12px ${UI}`; g.textAlign = 'left'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = E(0.75);
      g.strokeText('Launch', q[0] + R + 5, q[1]); g.fillStyle = I(0.92); g.fillText('Launch', q[0] + R + 5, q[1]);
      boxes.push([q[0] + R + 3, q[1] - 8, q[0] + R + 52, q[1] + 8]);
    }
  }
  g.restore();
  return boxes;
}
