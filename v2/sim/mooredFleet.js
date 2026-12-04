// The boats lying in the south shore's slips and on its buoy fields (drawn by render/mooredCraft.js, built by
// render/mooredCraftMesh.js): a July afternoon's fleet where the public sources put the boats.
//   The plan (tools/v2-moored-pack.mjs bakes it into v2/assets/towns/moored.json): Lakeside Marina's wall rows (the plan's slips
//   off the crib, v2/assets/towns/harbour.json: the 6.5 m fingers made for the small boats; the central dock's slips stay free for
//   the player's berth), Ski Run Marina's piers (v2/assets/towns/piers.json: a boat in most slips either side, bow to the pier, where
//   the water is deep enough), and the buoy fields off Ski Run, Timber Cove, Lakeside and the Tahoe Meadows (data/geo/south-moorings.json,
//   the 2016 survey of every buoy on the lake: about two in three carry a boat, the rest an empty ball; a jet ski's buoy shows its ball).
//   The mix: the slip limits (16 to 25 ft) and the photos: bowriders and runabouts (some under their mooring cover), wake boats,
//   pontoons, a few express cruisers, and on the buoys small sloops too. Hulls mostly off-white gelcoat, a muted stripe.
//   The pose (each frame, near the eye): a slip boat made fast, her heading fixed; a buoy boat lies to the wind, her bow toward the ball
//   (her bearing from it eases toward downwind and sheers either side, her own period: v2/sim/anchoredBoats.js's rule, a short pennant);
//   both ride the drawn water: her heave the mean under her ends and sides, her pitch and roll a share of its slope.
// Pure: no DOM, no GPU; deterministic (the hash, the sim clock).
//   planFleet({ harbour, piers, moorings, heightAt, keepOut: [{ pts, m }] (a lane kept clear: the paddle-wheeler's) }) → [{ x, z, heading (deg, a slip; null: a buoy), kind, scale, hull, stripe, cover, phase, src }]
//   const F = createMooredFleet(rows)   F.step(dt, t, windFromDeg)   F.pose(i, waterAt, out) → out { x, y, z, yaw, pitch, roll }
//   F.near(eye, max, out) → indices of the boats within max of the eye
const DEG = Math.PI / 180;

export const MOORED_KINDS = Object.freeze(['bowrider', 'covered', 'wake', 'pontoon', 'cruiser', 'sloop', 'ball']);
const K = Object.fromEntries(MOORED_KINDS.map((k, i) => [k, i]));
// each kind's mesh length and beam (m: render/mooredCraftMesh.js DIMS), the scale range a boat of it is drawn at
export const KIND_DIMS = Object.freeze({
  bowrider: Object.freeze({ L: 6.6, B: 2.5, scale: Object.freeze([0.85, 1.12]) }),   // 18.4 to 24.3 ft
  covered: Object.freeze({ L: 6.6, B: 2.5, scale: Object.freeze([0.85, 1.1]) }),
  wake: Object.freeze({ L: 7.0, B: 2.6, scale: Object.freeze([0.95, 1.07]) }),       // 21.8 to 24.6 ft
  pontoon: Object.freeze({ L: 7.2, B: 2.55, scale: Object.freeze([0.9, 1.06]) }),
  cruiser: Object.freeze({ L: 8.9, B: 2.95, scale: Object.freeze([0.85, 1.0]) }),    // 24.8 to 29.2 ft
  sloop: Object.freeze({ L: 7.6, B: 2.5, scale: Object.freeze([0.85, 1.1]) }),
  ball: Object.freeze({ L: 0.6, B: 0.6, scale: Object.freeze([1, 1]) }),
});
// the palettes (sRGB): the gelcoats (three off-whites, never a toy white; then navy, charcoal, maroon, teal), the stripes and the
// covers in muted colours (navy, maroon, teal, tan, charcoal, slate)
export const PALETTE = Object.freeze({
  hull: Object.freeze(['#e4e1d8', '#dedbd1', '#e8e4d9', '#22303f', '#35383b', '#5a2e2a', '#2f5652', '#a8946f', '#6f8494', '#7d3a33']),   // (from the eighth: a marina's older hulls, tan, a faded blue-grey, an oxblood red)
  stripe: Object.freeze(['#1d3557', '#6e2a2a', '#2f6b66', '#9a8462', '#35383b', '#4a6178']),
  cover: Object.freeze(['#23324a', '#a8987a', '#5e6264', '#2e5652', '#5b2b2b']),
});
export const MOORED = Object.freeze({
  // the mixes (shares; the rest of each list falls to its last kind)
  slipMix: Object.freeze([['bowrider', 0.38], ['covered', 0.17], ['wake', 0.2], ['pontoon', 0.17], ['cruiser', 0.08]]),
  buoyMix: Object.freeze([['bowrider', 0.3], ['covered', 0.2], ['wake', 0.13], ['pontoon', 0.1], ['cruiser', 0.07], ['sloop', 0.2]]),
  marinaMix: Object.freeze([['bowrider', 0.26], ['covered', 0.32], ['wake', 0.2], ['pontoon', 0.14], ['cruiser', 0.08]]), marinaWhiteShare: 0.48,   // another marina's slips (`slips`): more boats under their covers, more coloured hulls
  whiteShare: 0.78, wakeWhiteShare: 0.5,   // the off-white gelcoats' share (a wake boat more often dark)
  buoyFill: 0.68,                          // a July afternoon's share of the boat buoys taken (TRPA's peak count about 63 %)
  slipFill: 0.9,                           // of the slips deep enough
  // Ski Run Marina's piers (the piers file's segments inside this box, world m), the slips along them
  skiRun: Object.freeze({ box: Object.freeze([12180, 12260, 280, 445]), pitchM: 3.4, pierHalfM: 0.63, gapM: 0.55, minLenM: 4, minDepthM: 1.0 }),
  // Lakeside Marina's wall rows: the plan's slips off the crib (dock −1) deep enough for a boat; the crib's half width (its crest)
  lakeside: Object.freeze({ cribHalfM: 1.2, gapM: 0.6 }),
  slipBowM: 0.45, slipGearM: 0.75,   // a slip boat's bow off the dock ahead; the room her outboard takes astern of her transom
  buoy: Object.freeze({ minDepthM: 1.2, pennantM: 2.4, laneM: 45, startM: 45 }),   // startM: a buoy this near a start is left out (her first seconds under way)   // laneM: a buoy this near the paddle-wheeler's route is left out (her 46 m hull and a boat's swing)
  // the swing (v2/sim/anchoredBoats.js's rule): toward downwind with tauS, a sheer either side over its own period
  tauS: 22, sheerDeg: 14, sheerS: Object.freeze([46, 72]),
  // the ride on the drawn water: the share of its slope she follows (a heavy hull averages the short waves)
  pitchK: 0.7, rollK: 0.6,
  // the lake's busy summer dusk (the busy dusk plan): fewer boats, where the starts see them. thinFleet() keeps `boats` of a place's boat rows
  // and `balls` empty balls (the rest of its balls and boats are left out); a place's buoys rank by their distance to its `anchors` (m, with a
  // hashed jitter, so a field reads as a field and not as a disc), none beyond `radiusM`; its slips thin by `homes`: slips left empty for the
  // boats that live there (the cast's runabouts and charters), the preferred kinds first. A place keeps the boats it has when it has fewer.
  thin: Object.freeze({
    lakeside: Object.freeze({ homes: 1, prefer: Object.freeze(['wake']) }),                            // Lakeside Marina's wall rows: the wake boat's wall
    skiRun: Object.freeze({ homes: 5, prefer: Object.freeze(['cruiser', 'bowrider']) }),               // Ski Run Marina's piers: two charters, an evening runabout or two, the day runabout
    slip: Object.freeze({ boats: 100 }),                                                                // Tahoe City Marina: most of its slips full
    south: Object.freeze({ boats: 30, balls: 40, radiusM: 1500, anchors: Object.freeze([[11800, -875], [12897, -553]]) }),   // the fields by the Ski Run and Lakeside starts
    zephyr: Object.freeze({ box: Object.freeze([11000, -8400, 14600, -4400]), boats: 48, balls: 30, radiusM: 1500, anchors: Object.freeze([[12735, -6125]]) }),   // the balls nearest the beach and the pier
    tahoeCity: Object.freeze({ boats: 40, balls: 40, radiusM: 1500, anchors: Object.freeze([[-2525, -24000], [-3340, -24010]]) }),   // the buoys by the start and the marina
  }),
});

// a deterministic hash in [0, 1)
export const hashM = (a, b = 0) => { let h = Math.imul((a + 1) * 73856093 ^ (b + 7) * 19349663, 0x27d4eb2d) >>> 0; h ^= h >>> 15; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16; return (h >>> 0) / 4294967296; };
const OUTBOARD_KINDS = ['bowrider', 'covered', 'pontoon'];
const pick = (mix, u) => { let a = 0; for (const [k, s] of mix) { a += s; if (u < a) return k; } return mix[mix.length - 1][0]; };
const segD = (px, pz, ax, az, bx, bz) => { const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1e-9, t = Math.max(0, Math.min(1, ((px - ax) * vx + (pz - az) * vz) / L2)); return Math.hypot(px - ax - vx * t, pz - az - vz * t); };

// an express cruiser's hull is an off-white or an ivory gelcoat, now and then a sand one (the eighth colour), never a dark paint
const cruiserHull = (k) => (hashM(k, 5) < 0.85 ? Math.floor(hashM(k, 4) * 3) : 7);
function dress(k, kind, src) {
  const D = KIND_DIMS[kind], white = hashM(k, 3) < (kind === 'wake' ? MOORED.wakeWhiteShare : MOORED.whiteShare);
  const hull = kind === 'ball' ? 0 : kind === 'cruiser' ? cruiserHull(k) : white ? Math.floor(hashM(k, 4) * 3) : 3 + Math.floor(hashM(k, 5) * 4);
  return { kind, scale: +(D.scale[0] + (D.scale[1] - D.scale[0]) * hashM(k, 6)).toFixed(3), hull, stripe: Math.floor(hashM(k, 7) * PALETTE.stripe.length), cover: Math.floor(hashM(k, 8) * PALETTE.cover.length), phase: +hashM(k, 9).toFixed(3), src };
}

// the plan (pure): harbour: the Lakeside plan; piers: the piers file's segments [[ax, az, bx, bz, w, kind]] and its kinds; moorings:
// [[x, z, 'Boat' | 'PWC']] (world m); heightAt(x, z): the lake bed (m, negative under water)
export function planFleet({ harbour = null, piers = null, moorings = [], heightAt, keepOut = [], slips = [] }) {
  const out = [], placed = [];
  let k = 0;
  const clearOf = (x, z, r) => placed.every((p) => Math.hypot(p[0] - x, p[1] - z) > r + p[2]);
  // Lakeside Marina's wall rows: bow in toward the crib, her middle off its face by the gap and half her length
  if (harbour?.slips) {
    const crib = harbour.breakwaters?.find((b) => b.kind === 'crib');
    for (const s of harbour.slips) {
      if (s.dock !== -1 || !s.boat || !crib) continue;
      const i = k++;
      if (hashM(i, 1) > MOORED.slipFill) continue;
      let kind = pick(MOORED.slipMix, hashM(i, 2)); if (kind === 'cruiser') kind = 'bowrider';   // the 6.5 m fingers: no cruiser
      const D = KIND_DIMS[kind], d = dress(i, kind, 'lakeside'), L = D.L * d.scale;
      // the crib's face: the nearest point of its path to the slip, then out along the slip's dir
      let best = null, bd = Infinity;
      for (let j = 0; j + 1 < crib.path.length; j++) { const [ax, az] = crib.path[j], [bx, bz] = crib.path[j + 1]; const dd = segD(s.x, s.z, ax, az, bx, bz); if (dd < bd) { bd = dd; best = [ax, az, bx, bz]; } }
      const [ax, az, bx, bz] = best, vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz, t = ((s.x - ax) * vx + (s.z - az) * vz) / L2;
      const fx = ax + vx * t, fz = az + vz * t, off = MOORED.lakeside.cribHalfM + MOORED.lakeside.gapM + L / 2;
      const x = fx + s.dir[0] * off, z = fz + s.dir[1] * off;
      const heading = ((Math.atan2(-s.dir[0], s.dir[1]) / DEG) + 360) % 360;   // the bow toward −dir (compass: x east, z south)
      placed.push([x, z, D.B * d.scale / 2]);
      out.push({ x: +x.toFixed(2), z: +z.toFixed(2), heading: +heading.toFixed(2), ...d });
    }
  }
  // Ski Run Marina's piers: slips both sides of each segment, bow to the pier
  if (piers?.piers) {
    const S = MOORED.skiRun, B = S.box, segs = piers.piers.filter(([ax, az, bx, bz]) => [ax, bx].every((x) => x > B[0] && x < B[1]) && [az, bz].every((z) => z > B[2] && z < B[3]));
    for (let si = 0; si < segs.length; si++) {
      const [ax, az, bx, bz] = segs[si], Lg = Math.hypot(bx - ax, bz - az);
      if (Lg < S.minLenM) continue;
      const ux = (bx - ax) / Lg, uz = (bz - az) / Lg, nx = -uz, nz = ux;
      for (let t = S.pitchM / 2; t <= Lg - S.pitchM / 2 + 1e-6; t += S.pitchM) for (const sd of [-1, 1]) {
        const i = k++;
        if (hashM(i, 1) > MOORED.slipFill) continue;
        const kind = pick(MOORED.slipMix, hashM(i, 2)), D = KIND_DIMS[kind], d = dress(i, kind, 'skiRun'), L = D.L * d.scale, hb = D.B * d.scale / 2;
        const off = S.pierHalfM + S.gapM + L / 2, x = ax + ux * t + nx * sd * off, z = az + uz * t + nz * sd * off;
        const sx = x + nx * sd * L / 2, sz = z + nz * sd * L / 2;
        if (heightAt(x, z) > -S.minDepthM || heightAt(sx, sz) > -S.minDepthM * 0.8) continue;
        if (!segs.every((q, j) => j === si || Math.min(segD(x, z, q[0], q[1], q[2], q[3]), segD(sx, sz, q[0], q[1], q[2], q[3]), segD(x - nx * sd * L / 2, z - nz * sd * L / 2, q[0], q[1], q[2], q[3])) > hb + 0.5)) continue;
        if (!clearOf(x, z, hb + 0.35)) continue;
        placed.push([x, z, hb]);
        const heading = ((Math.atan2(-nx * sd, nz * sd) / DEG) + 360) % 360;   // the bow toward the pier (−n·sd)
        out.push({ x: +x.toFixed(2), z: +z.toFixed(2), heading: +heading.toFixed(2), ...d });
      }
    }
  }
  // the buoy fields: a boat on most boat buoys (drawn with her ball), the rest an empty ball
  const kept = (x, z) => keepOut.every(({ pts, m }) => { for (let j = 0; j + 1 < pts.length; j++) if (segD(x, z, pts[j][0], pts[j][1], pts[j + 1][0], pts[j + 1][1]) < m) return false; return true; });
  for (const [bx, bz, type] of moorings) {
    const i = k++;
    if (heightAt(bx, bz) > -MOORED.buoy.minDepthM || !kept(bx, bz)) continue;
    const boat = type === 'Boat' && hashM(i, 1) < MOORED.buoyFill;
    const kind = boat ? pick(MOORED.buoyMix, hashM(i, 2)) : 'ball';
    out.push({ x: +bx.toFixed(2), z: +bz.toFixed(2), heading: null, ...dress(i, kind, 'buoy') });
  }
  // (after the buoys, so the south's rows keep their hashes) other marinas' slips, given whole (Tahoe City Marina's: tools/v2-buildings-pack.mjs tahoeCitySlips): [{ x, z, heading, maxL }], a
  // boat in most, the kind that fits the slip's length (a bowrider when the drawn kind is longer)
  for (const sl of slips) {
    const i = k++;
    if (hashM(i, 1) > MOORED.slipFill) continue;
    let kind = pick(MOORED.marinaMix, hashM(i, 2)); if (KIND_DIMS[kind].L * KIND_DIMS[kind].scale[0] > sl.maxL) kind = 'bowrider';
    const D = KIND_DIMS[kind], d = dress(i, kind, 'slip');
    d.hull = kind === 'cruiser' ? cruiserHull(i) : hashM(i, 3) < MOORED.marinaWhiteShare ? Math.floor(hashM(i, 4) * 3) : 3 + Math.floor(hashM(i, 5) * (PALETTE.hull.length - 3)); if (D.L * d.scale > sl.maxL) d.scale = +Math.max(D.scale[0], sl.maxL / D.L).toFixed(3);
    if (!clearOf(sl.x, sl.z, D.B * d.scale / 2 + 0.2)) continue;
    let x = sl.x, z = sl.z;
    if (sl.bowM != null) {
      // the slip's clear water ahead of and astern of its middle (to the walkway, the next dock): she lies wholly in it, her bow
      // a fender off the dock, her stern's gear (an outboard) clear too: made shorter to fit, moved along her slip, or left out
      const gear = OUTBOARD_KINDS.includes(kind) ? MOORED.slipGearM : 0.15, fwd = sl.bowM - MOORED.slipBowM, aft = sl.sternM - MOORED.slipBowM - gear;
      if (D.L * d.scale > fwd + aft) d.scale = +Math.max(D.scale[0], (fwd + aft) / D.L - 0.002).toFixed(3);
      const h = D.L * d.scale / 2; if (2 * h > fwd + aft) continue;
      const sh = Math.max(h - aft, Math.min(fwd - h, 0)), hd = sl.heading * DEG;
      x = +(sl.x + Math.sin(hd) * sh).toFixed(2); z = +(sl.z - Math.cos(hd) * sh).toFixed(2);
    }
    placed.push([x, z, D.B * d.scale / 2]);
    out.push({ x, z, heading: sl.heading, ...d });
  }
  return out;
}

// the plan thinned to the busy dusk's fleet (MOORED.thin; pure, deterministic: a row's own hash, never its place in the list, so a row keeps its look
// and its water). Only rows are left out (a boat made an empty ball keeps her buoy): none moves, so every boat still lies in her slip or on her ball.
export function thinFleet(rows, T = MOORED.thin) {
  const key = (r) => hashM(Math.round(r.x * 10), Math.round(r.z * 10) + 31);
  const drop = new Set(), place = (r) => (r.z < -20000 ? 'tahoeCity' : r.x > T.zephyr.box[0] && r.x < T.zephyr.box[2] && r.z > T.zephyr.box[1] && r.z < T.zephyr.box[3] ? 'zephyr' : 'south');
  // slips: the homes' slips empty (preferred kinds first, then by hash), or a count kept (by hash)
  for (const [src, R] of [['lakeside', T.lakeside], ['skiRun', T.skiRun], ['slip', T.slip]]) {
    const L = rows.filter((r) => r.src === src && r.heading != null && r.kind !== 'ball'); if (!L.length) continue;
    const n = R.homes != null ? Math.min(R.homes, L.length) : Math.max(0, L.length - R.boats);
    L.sort((a, b) => (R.prefer ? (R.prefer.includes(a.kind) ? 0 : 1) - (R.prefer.includes(b.kind) ? 0 : 1) : 0) || key(a) - key(b));
    // (a count kept: the hash alone, so the empty slips scatter as a marina's do)
    for (const r of (R.prefer ? L : L.slice().sort((a, b) => key(b) - key(a))).slice(0, n)) drop.add(r);
  }
  // buoy fields: boats and empty balls by their rank from the anchors, within the radius
  const made = new Map();
  for (const name of ['south', 'zephyr', 'tahoeCity']) {
    const R = T[name], F = rows.filter((r) => r.src === 'buoy' && place(r) === name);
    const rank = (r) => { let d = Infinity; for (const [ax, az] of R.anchors) d = Math.min(d, Math.hypot(r.x - ax, r.z - az)); return d * (0.7 + 0.6 * key(r)); };
    const inR = (r) => R.anchors.some(([ax, az]) => Math.hypot(r.x - ax, r.z - az) <= R.radiusM);
    const boats = F.filter((r) => r.kind !== 'ball' && inR(r)).sort((a, b) => rank(a) - rank(b)), balls = F.filter((r) => r.kind === 'ball' && inR(r)).sort((a, b) => rank(a) - rank(b));
    const keepB = new Set(boats.slice(0, R.boats)), keepE = new Set(balls.slice(0, R.balls));
    // too few empty balls in range: the next boats' buoys carry no boat
    for (const r of boats.slice(R.boats)) if (keepE.size < R.balls) { keepE.add(r); made.set(r, { ...r, kind: 'ball', scale: 1, hull: 0 }); }
    for (const r of F) if (!keepB.has(r) && !keepE.has(r)) drop.add(r);
  }
  return rows.filter((r) => !drop.has(r)).map((r) => made.get(r) ?? r);
}

// the baked rows (moored.json's `boats`: [x, z, heading | -1, kind index, scale, hull, stripe, cover, phase]) → the plan's objects
export const rowsOf = (json) => (json?.boats ?? []).map(([x, z, h, ki, scale, hull, stripe, cover, phase]) => ({ x, z, heading: h < 0 ? null : h, kind: MOORED_KINDS[ki], scale, hull, stripe, cover, phase }));
export const packRow = (b) => [b.x, b.z, b.heading == null ? -1 : b.heading, K[b.kind], b.scale, b.hull, b.stripe, b.cover, b.phase];

export function createMooredFleet(rows) {
  const n = rows.length, theta = new Float64Array(n).fill(NaN);   // a buoy boat's bearing from her ball (compass rad, downwind-ish)
  const stats = { boats: rows.filter((r) => r.kind !== 'ball').length, balls: rows.filter((r) => r.kind === 'ball').length, buoy: rows.filter((r) => r.heading == null && r.kind !== 'ball').length };
  const self = {
    rows, stats,
    // the swing of the buoy boats near the eye (only those: the rest take their target when they come near)
    step(dt, t, windFromDeg, idx = null) {
      const list = idx ?? rows.keys();
      for (const i of list) {
        const r = rows[i]; if (r.heading != null || r.kind === 'ball') continue;
        const P = MOORED.sheerS[0] + (MOORED.sheerS[1] - MOORED.sheerS[0]) * r.phase;
        const down = (windFromDeg(r.x, r.z, t) + 180) * DEG + MOORED.sheerDeg * DEG * Math.sin(2 * Math.PI * (t / P + r.phase));
        if (Number.isNaN(theta[i])) { theta[i] = down; continue; }
        let d = down - theta[i]; d = Math.atan2(Math.sin(d), Math.cos(d));
        theta[i] += d * Math.min(1, dt / MOORED.tauS);
      }
    },
    // her pose on the drawn water: the centre, the heading (yaw = −heading, render/mooredCraft.js's frame), pitch and roll
    pose(i, waterAt, out = {}) {
      const r = rows[i], D = KIND_DIMS[r.kind], L = D.L * r.scale, Bm = D.B * r.scale;
      let x = r.x, z = r.z, hd;
      if (r.kind === 'ball') hd = r.phase * 2 * Math.PI;
      else if (r.heading != null) hd = r.heading * DEG;
      else {   // lying to her ball: her middle downwind of it by the pennant and half her length, her bow toward it
        const th = Number.isNaN(theta[i]) ? 0 : theta[i], off = MOORED.buoy.pennantM + L / 2;
        x = r.x + Math.sin(th) * off; z = r.z - Math.cos(th) * off; hd = th + Math.PI;
      }
      const fx = Math.sin(hd), fz = -Math.cos(hd), l2 = L * 0.4, b2 = Bm * 0.4;
      const yb = waterAt(x + fx * l2, z + fz * l2), ys = waterAt(x - fx * l2, z - fz * l2), yS = waterAt(x - fz * b2, z + fx * b2), yP = waterAt(x + fz * b2, z - fx * b2);
      out.x = x; out.z = z; out.y = (yb + ys + yS + yP) / 4; out.yaw = -hd;
      out.pitch = Math.atan2(yb - ys, 2 * l2) * MOORED.pitchK; out.roll = Math.atan2(yS - yP, 2 * b2) * MOORED.rollK;
      out.ball = r.heading == null && r.kind !== 'ball' ? [r.x, r.z] : null;
      return out;
    },
    // the boats (and balls) within max of the eye (ball and boat positions are within a boat's length of the row's)
    near(eye, max, out = []) {
      out.length = 0; const m2 = (max + 15) * (max + 15);
      for (let i = 0; i < n; i++) { const dx = rows[i].x - eye[0], dz = rows[i].z - eye[2]; if (dx * dx + dz * dz < m2) out.push(i); }
      return out;
    },
  };
  return self;
}
