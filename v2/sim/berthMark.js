// The berth seen (docking phase 2, lakeshore research 102 § 5.2 and § 5.5, on Lakeside Marina's plan v2/assets/towns/harbour.json).
// Pure: no DOM, no GPU (v2/tests/berth-mark.test.mjs drives it).
//   The berth outline: when her bow comes within showM (25 m) of a free berth's mouth under maxSog (1.5 m/s), that berth's
//     outline shows on the water, the nearest one only. A berth is free when it is deep enough for her keel (the plan's `boat`),
//     no neighbour lies in it and she fits it: the central main dock's slips (the wall rows' 6.5 m fingers are for the marina's
//     small boats) and the alongside berths on the north dock. It hides once she is docked or moves away (keepM, keepSog: a
//     little hysteresis so it never flickers at the line). The berth she just left waits until she has been showM clear of it
//     (the cast-off draws no box round her).
//   The fenders: the crew hangs four on the side nearer the pier (her lines' side when tied up, else the nearest pier's side).
//   The contact's sound: the tackle's contact events (src/sim/boat/tackle.js drainContacts) and a neighbour's bump to a cue.
//     berths = freeBerths(H, { occupied })   const mark = createBerthMark(berths)   mark.update(state, { docked }) → berth | null
//     fenderSide(tackleState, boatState) → +1 starboard, −1 port, 0 none   dashSegments(corners) → [[x0, z0, x1, z1] …]
import { DEFAULT_DIMS } from '../../src/sim/boat/dims.js';

export const BERTH_MARK = Object.freeze({
  showM: 25, maxSog: 1.5,          // the plan's rule: the bow within 25 m of the mouth, under 1.5 m/s
  keepM: 27, keepSog: 1.7,         // once shown it stays until 27 m or 1.7 m/s (no flicker at the line)
  padL: 0.8, padW: 0.6, alongPadL: 2.0, alongGapM: 1.0, alongInM: 0.05,   // alongside: a metre along either way, 0.05 to 1 m off the face
           // the outline round her: her length + 0.8 m, her beam + 0.6 m (3.75 m inside a slip's 4.1 m)
  dashM: 0.6, gapM: 0.5,           // the chart's dashed stroke (liveChart.js: 6 on, 5 off) in metres on the water
  widthM: 0.1, minPx: 2.5,         // the stroke: 10 cm, never under 2.5 px across on screen
  minSin: 0.12,                    // the flattest view the floor allows for (the stroke's foreshortening; 0.12: about 7 degrees)
  lift: 0.04,                     // m over the drawn water
});

const HULL = DEFAULT_DIMS.HULL;
const DEG = Math.PI / 180;
// the four fenders (research 102 § 5.8): m forward of her middle, hung from the rail (v2/render/harbourMesh.js dynamicHarbour)
export const FENDERS = Object.freeze([2.4, 0.85, -0.7, -2.25]);

// the slip pose of a boat in slip s of the plan: bow in (toward the main dock), her side `toPort` m nearer the port finger than
// the slip's middle; loa: her length. → { x, z, headingDeg }
export function slipPose(H, slipId, { loa = 8.635, toPort = 0.28 } = {}) {
  const s = H.slips.find((q) => q.id === slipId);
  if (!s) return null;
  const dock = H.docks.filter((d) => d.kind === 'main')[s.dock];
  const ax = dock.b[0] - dock.a[0], az = dock.b[1] - dock.a[1], al = Math.hypot(ax, az), ua = [ax / al, az / al];   // the main dock's axis (offshore)
  // the slip's middle line meets the main dock's edge at the slip's own v; the boat's centre 0.6 m off it plus half her length
  const rx = s.x - dock.a[0], rz = s.z - dock.a[1], v = rx * ua[0] + rz * ua[1];
  const edge = [dock.a[0] + ua[0] * v + s.dir[0] * (dock.width / 2), dock.a[1] + ua[1] * v + s.dir[1] * (dock.width / 2)];
  const c = [edge[0] + s.dir[0] * (0.6 + loa / 2), edge[1] + s.dir[1] * (0.6 + loa / 2)];
  // bow in: heading along −dir; port is the left of the bow: with the bow toward −dir, left is dir turned −90° ... (x east, z south)
  const fwd = [-s.dir[0], -s.dir[1]], port = [fwd[1], -fwd[0]];
  const x = c[0] + port[0] * toPort, z = c[1] + port[1] * toPort;
  const headingDeg = ((Math.atan2(fwd[0], -fwd[1]) * 180 / Math.PI) + 360) % 360;
  return { x, z, headingDeg };
}


// a rectangle centred at (x, z), its long axis along heading (clockwise from north, −z), half length hl, half width hw
function rect(x, z, headingDeg, hl, hw) {
  const h = headingDeg * DEG, f = [Math.sin(h), -Math.cos(h)], r = [Math.cos(h), Math.sin(h)];
  return [[1, 1], [1, -1], [-1, -1], [-1, 1]].map(([a, b]) => [x + f[0] * hl * a + r[0] * hw * b, z + f[1] * hl * a + r[1] * hw * b]);
}

// the berths she can take: [{ kind: 'slip' | 'alongside', id, x, z, headingDeg (her heading in it), mouth: [x, z] | null (a slip's
// open end; null: alongside, the whole length is the way in), hl, corners }]
export function freeBerths(H, { occupied = [], loa = HULL.loa, beam = HULL.beam, M = BERTH_MARK } = {}) {
  if (!H?.slips) return [];
  const taken = new Set(occupied.map((o) => (typeof o === 'number' ? o : o.id)));
  const hl = (loa + M.padL) / 2, hw = (beam + M.padW) / 2, out = [];
  for (const s of H.slips) {
    if (!s.boat || s.dock < 0 || taken.has(s.id)) continue;
    const p = slipPose(H, s.id, { loa, toPort: 0 });
    if (!p) continue;
    const h = p.headingDeg * DEG, back = [-Math.sin(h), Math.cos(h)];   // out of the slip: astern of her
    out.push({ kind: 'slip', id: s.id, x: p.x, z: p.z, headingDeg: p.headingDeg, mouth: [p.x + back[0] * hl, p.z + back[1] * hl], hl, corners: rect(p.x, p.z, p.headingDeg, hl, hw) });
  }
  for (const a of H.alongside ?? []) {
    if (!a.boat) continue;
    // the outline's dock edge 0.1 m off the dock's face (her hull lies 0.2 m off it): the pad goes outboard, so the stroke is on the water
    const dock = (H.docks ?? []).filter((d) => d.kind === 'main')[0], h = a.headingDeg * DEG, stb = [Math.cos(h), Math.sin(h)];
    let side = -1;
    if (dock) { const ux = dock.b[0] - dock.a[0], uz = dock.b[1] - dock.a[1], L2 = ux * ux + uz * uz || 1, t = Math.max(0, Math.min(1, ((a.x - dock.a[0]) * ux + (a.z - dock.a[1]) * uz) / L2)); side = ((dock.a[0] + ux * t - a.x) * stb[0] + (dock.a[1] + uz * t - a.z) * stb[1]) >= 0 ? 1 : -1; }
    // alongside, the outline holds her anywhere from 0.05 m to the tie-up's 1 m off the dock's face (her berth lies 0.2 m off it) and a
    // metre either way along it: the docked rule's own box (createDockRule)
    const ahl = (loa + M.alongPadL) / 2, ahw = (beam + M.alongGapM - M.alongInM) / 2, sh = -side * (ahw - beam / 2 - (0.2 - M.alongInM)), cx = a.x + stb[0] * sh, cz = a.z + stb[1] * sh;
    out.push({ kind: 'alongside', id: a.id, x: a.x, z: a.z, headingDeg: a.headingDeg, mouth: null, hl: ahl, corners: rect(cx, cz, a.headingDeg, ahl, ahw) });
  }
  return out;
}

// is (x, z) inside a polygon [[x, z] …] (the plan's enclosure: the basin inside its walls)
export function insideBasin(poly, x, z) {
  if (!poly?.length) return false;
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) if ((poly[i][1] > z) !== (poly[j][1] > z) && x < ((poly[j][0] - poly[i][0]) * (z - poly[i][1])) / (poly[j][1] - poly[i][1]) + poly[i][0]) inside = !inside;
  return inside;
}

// her bow (m, world) for a sim state (heading clockwise from north)
export const bowOf = (s, loa = HULL.loa) => [s.x + Math.sin(s.heading) * loa / 2, s.z - Math.cos(s.heading) * loa / 2];

// the bow's distance to a berth's way in: a slip's mouth, or the nearest point of an alongside berth's centre line
export function berthDistance(b, bow) {
  if (b.mouth) return Math.hypot(bow[0] - b.mouth[0], bow[1] - b.mouth[1]);
  const h = b.headingDeg * DEG, f = [Math.sin(h), -Math.cos(h)];
  const t = Math.max(-b.hl, Math.min(b.hl, (bow[0] - b.x) * f[0] + (bow[1] - b.z) * f[1]));
  return Math.hypot(bow[0] - (b.x + f[0] * t), bow[1] - (b.z + f[1] * t));
}

// the nearest berth inside r of her bow (skip: one berth held back) → { berth, d } | null
export function nearestBerth(berths, s, r, skip = null) {
  const bow = bowOf(s);
  let best = null;
  for (const b of berths) {
    if (b === skip) continue;
    const d = berthDistance(b, bow);
    if (d < r && (!best || d < best.d)) best = { berth: b, d };
  }
  return best;
}

// the berth whose outline her hull sits in now (her centre inside it): the one she is tied up at, or just left
function berthUnder(berths, s) {
  for (const b of berths) {
    const h = b.headingDeg * DEG, dx = s.x - b.x, dz = s.z - b.z;
    if (Math.abs(dx * Math.sin(h) - dz * Math.cos(h)) < b.hl && Math.abs(dx * Math.cos(h) + dz * Math.sin(h)) < 2.5) return b;
  }
  return null;
}

// the outline's state across frames. update(state, { docked }) → the berth to outline, or null
export function createBerthMark(berths, M = BERTH_MARK) {
  let shown = null, left = null, wasDocked = false;
  return {
    get berths() { return berths; }, get shown() { return shown; },
    setBerths(b) { berths = b; shown = null; left = null; },
    update(s, { docked = false } = {}) {
      if (docked) { wasDocked = true; shown = null; return null; }
      if (wasDocked) { left = berthUnder(berths, s); wasDocked = false; }   // the cast-off: the berth she leaves waits
      if (left && berthDistance(left, bowOf(s)) > M.showM) left = null;
      const sog = s.sog ?? 0;
      if (shown && (sog > M.keepSog || berthDistance(shown, bowOf(s)) > M.keepM || shown === left)) shown = null;
      if (sog < M.maxSog) { const n = nearestBerth(berths, s, M.showM, left); if (n) shown = n.berth; }
      return shown;
    },
  };
}

// the closed outline as dashes along it: [[x0, z0, x1, z1] …], dashM on and gapM off, starting with half a dash at each corner
// so every corner reads
export function dashSegments(corners, M = BERTH_MARK) {
  const out = [];
  for (let i = 0; i < corners.length; i++) {
    const a = corners[i], b = corners[(i + 1) % corners.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (L < 1e-6) continue;
    const per = M.dashM + M.gapM, n = Math.max(1, Math.round((L - M.dashM) / per)), step = n > 0 ? (L - M.dashM) / n : 0;
    for (let k = 0; k <= n; k++) {
      const t0 = k * step, t1 = Math.min(L, t0 + M.dashM);
      out.push([a[0] + (b[0] - a[0]) * t0 / L, a[1] + (b[1] - a[1]) * t0 / L, a[0] + (b[0] - a[0]) * t1 / L, a[1] + (b[1] - a[1]) * t1 / L]);
    }
  }
  return out;
}

// the side the crew hangs the fenders on: +1 starboard, −1 port, 0 none (fenders in). tk: the tackle's state; s: the boat's
export function fenderSide(tk, s) {
  if (!tk?.fenders) return 0;
  if (tk.lines?.length) return Math.sign(tk.lines[0].py) || -1;
  const p = tk.nearPier;
  if (!p) return -1;
  // the pier's nearest point to her middle, then which side of her it lies on (starboard: the body's +y)
  const ax = p.a[0], az = p.a[1], ux = p.b[0] - ax, uz = p.b[1] - az, L2 = ux * ux + uz * uz || 1;
  const t = Math.max(0, Math.min(1, ((s.x - ax) * ux + (s.z - az) * uz) / L2)), mx = ax + ux * t - s.x, mz = az + uz * t - s.z;
  return mx * Math.cos(s.heading) + mz * Math.sin(s.heading) >= 0 ? 1 : -1;
}

// a contact's material for the cue (src/sfx.js contactCue): on the fenders a squeak or a thud by speed; bare, the hull's thud
export const contactMat = (fenders) => (fenders ? 'fender' : 'wood');
// a bump from the fleet's bodies (v2/sim/channelMarks.js onBump): a neighbour in her slip has her fenders out
export const bumpMat = (id) => (String(id ?? '').startsWith('slip-') ? 'fender' : 'wood');

// ---- docked (slim phase 3): she stops in a free berth and the crew makes her fast ----
// The rule: her hull inside the berth's outline (every point of the sheer), her heading within headingDeg of the berth's (an alongside
// berth: either way along it), under stillMs for stillS, her side within the tie-up's 1 m (the tackle's canTie). The rating of the
// approach from its contacts: clean (none at bumpMs or more), a bump (contacts from bumpMs, none at hardMs or more), hard (any at hardMs).
export const DOCKED = Object.freeze({ headingDeg: 10, stillMs: 0.3, stillS: 1.5, pilotStillS: 0.3, bumpMs: 0.5, hardMs: 1.5 });   // pilotStillS: the harbour pilot's crew, a line in hand
export const RATING = Object.freeze({ clean: 'clean', bump: 'a bump', hard: 'hard' });
// the approach's word from its contacts' closing speeds (m/s)
export function rateDocking(speeds = [], D = DOCKED) {
  if (speeds.some((v) => v >= D.hardMs)) return RATING.hard;
  if (speeds.some((v) => v >= D.bumpMs)) return RATING.bump;
  return RATING.clean;
}
// the logbook's line for a docking (the challenge tile's own words)
export const dockedLine = (rating, place = 'Lakeside Marina') => `Docked at ${place} · ${rating}`;
// is every point of the hull's sheer (body frame [x forward, y starboard]) inside the berth's outline?
export function hullInside(berth, s, outline) {
  const c = berth.corners, sh = Math.sin(s.heading), ch = Math.cos(s.heading);
  const inQuad = (x, z) => { let sign = 0; for (let i = 0; i < 4; i++) { const a = c[i], b = c[(i + 1) % 4], cr = (b[0] - a[0]) * (z - a[1]) - (b[1] - a[1]) * (x - a[0]); if (cr !== 0) { if (sign && Math.sign(cr) !== sign) return false; sign = Math.sign(cr); } } return true; };
  for (const [px, py] of outline) if (!inQuad(s.x + px * sh + py * ch, s.z - px * ch + py * sh)) return false;
  return true;
}
// the heading's error from the berth's (deg; an alongside berth either way)
export function headingOff(berth, heading) {
  const d = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) / DEG, h0 = berth.headingDeg * DEG;
  return berth.kind === 'alongside' ? Math.min(d(heading - h0), d(heading - h0 - Math.PI)) : d(heading - h0);
}
// the rule across frames: contact(v) on each contact of the approach; update(s, dt, { tk, free }) → the berth she is now docked in
// (once), else null. tk: the tackle (canTie); free: she is under way (not tied up, not berthed)
export function createDockRule({ berths = [], outline, D = DOCKED } = {}) {
  let still = 0, speeds = [], at = null, left = null, armLeft = false;   // left: the berth she cast off from (waits until she has left its outline)
  return {
    setBerths(b) { berths = b; },
    get speeds() { return speeds; },
    contact(v) { if (Number.isFinite(v)) speeds.push(v); },
    reset() { speeds = []; still = 0; at = null; armLeft = true; },   // a new approach (the cast-off, a new start)
    update(s, dt, { tk, free = true, stillS = D.stillS } = {}) {   // stillS: the crew's wait (the harbour pilot's docking: the crew has a line ready, sail home)
      if (!free) { still = 0; return null; }
      at = null;
      // the berth she has just cast off from does not count until she has been out of it (a pause on the lines' release is no docking)
      if (armLeft) { left = berths.find((b) => hullInside(b, s, outline)) ?? null; armLeft = false; }
      if (left && !berths.some((b) => b === left && hullInside(b, s, outline))) left = null;
      for (const b of berths) if (b !== left && headingOff(b, s.heading) <= D.headingDeg && hullInside(b, s, outline)) { at = b; break; }
      still = at && (s.sog ?? 0) < D.stillMs ? still + dt : 0;
      if (still < stillS || !tk?.canTie(s)?.ok) return null;
      still = 0;
      return at;
    },
    get at() { return at; },
  };
}
