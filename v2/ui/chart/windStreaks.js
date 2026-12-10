// The chart's Wind layer: faint cream streaks over the water that read the game's one wind module, and the four stations' arrows.
//
// The streaks live on their own canvas over the chart's, so the chart never redraws for them. They run only while the map is open with
// the Wind row on (open() && on()); closed or off, the loop stops and the canvas gives its pixels back. Under reduced motion the field is
// still (short ticks, redrawn at most once a second).
//
//   createWindStreaks({ el, after, view, windAt, water, tier, on, open, reduced, now, time, raf, caf, dpr, ink }) → { sync(), stats(lastSlices), field, destroy() }
//     view() → { cx, cz, mpp, w, h }   the chart's view now (css px)
//     ready() → bool   the page has a wind to read
//     windAt(x, z, over) → { vx, vz, speed } | null | undefined   the wind module's sample at a world point (m/s; vx east, vz south); null: no
//                        wind to read; with over (→ true when the slice's time is up) it may give way: undefined, ask again next slice
//     water(x, z) → bool   a streak is born only on water
//     tier() → 'full' | 'mid' | 'lite'   src/core/features.js chartStreaks: the cap (300, 200, 150)
//     now() the cost's clock (a slice's budget, a paint's ms); time() the frames' clock (their pace and dt); raf, caf the frames
//   createStreakField({ seed, cap })   the particles (pure: no DOM); createWindGrid(...)   the coarse field they read, sliced
// What a streak shows, over 6 to 30 kn (a breeze to a gale, so 17 and 23 kn read apart): it drifts downwind at a rate that grows with the
// knots and does not depend on the zoom (4 to 70 px/s), its trail is 8 to 28 px, its alpha rises, and it is born less often where the wind is
// light (the lee), so a gust runs bright and long and a lee goes sparse. Cream over the dark water, navy over the pale shallows.
export const STREAK = Object.freeze({
  caps: Object.freeze({ full: 300, mid: 200, lite: 150 }),
  hz: Object.freeze([20, 30]), stepPx: 1,   // the loop's rate: a frame for each stepPx a streak drifts at the view's mean wind, within 20 to 30 Hz
  areaPx: 3000,                       // one streak for this many px² of free water
  nx: 32, nz: 20,                     // the wind grid's samples over the view (640)
  probeDiv: 8, probeM: 500,           // nodes further apart than probeM (m) are sampled only near water, found by probes probeDiv to a node
                                      // spacing (280 m over the whole lake: a pond 400 m across holds one)
  sliceMs: 0.5, refreshS: 0.5,        // the grid is sampled in slices of at most sliceMs (a frame's share), looked at every refreshS (2 Hz)
  buildMs: 3, firstMs: 12,            // a cold sample builds terrain tiles until its slice has run buildMs, then gives way to the next frame;
                                      // until the first field has a dozen nodes (the first streaks) a slice samples node after node for firstMs
  movePx: 20, windMs: 1,              // and sampled again only when the view has moved movePx (half a node) or the wind changed windMs (m/s):
                                      // at one of three nodes, or where nodes are probeM apart (a gust is smaller) at their mean
  leaveFrac: 0.5,                     // a fill in flight is dropped when the view has zoomed, or moved this share of its shorter side
  lifeS: Object.freeze([2, 4]), fadeS: 0.4,
  kn: Object.freeze([6, 30]),         // the knots the look runs over: below the first it is faint and slow, above the last it is full
  pxS: Object.freeze([10, 70]), pxSMin: 4,   // drift (px/s) at 6 and at 30 kn; below 6 kn it falls in step with the knots down to pxSMin
  trail: Object.freeze([8, 28]),
  alpha: Object.freeze({ min: 0.14, max: 0.5 }),
  inkDark: Object.freeze([28, 35, 64]), // over the pale shallows
  maskPad: 3,                         // the drawn names, soundings and arrows keep this many px clear of streaks
  stillTick: 6, stillS: 1,            // reduced motion: tick length (px) and the longest wait between redraws (s)
  shoreEvery: 6,                      // each streak is checked against the shore every this many frames (staggered)
  fullMs: 9, calmMs: 0.1,             // a streak is always born where the wind is this strong (m/s, 17 kn) or more; rarely below calmMs
});
import { WIND_STATIONS } from './windStations.js';
const KN = 0.514444;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

// a seeded generator (mulberry32): the same seed gives the same frame
export function prng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// how many streaks a view holds: one per areaPx of free water, never more than the cap
export const streakTarget = (cap, w, h, waterFrac = 1) => Math.max(0, Math.min(cap, Math.floor((w * h * clamp(waterFrac, 0, 1)) / STREAK.areaPx)));
export const streakCap = (tier) => STREAK.caps[tier] ?? STREAK.caps.full;
// the loop's rate for a wind (m/s): a frame for each stepPx the streaks drift on screen, within STREAK.hz
export const loopHz = (speed) => clamp(streakLook(speed).pxS / STREAK.stepPx, STREAK.hz[0], STREAK.hz[1]);
// a streak's look from the wind's speed (m/s): its alpha, trail (px) and the px/s it drifts at (the same at any zoom: the wind's strength
// shows as speed on the screen, the map moving under it as it zooms)
export function streakLook(speed) {
  const kn = speed / KN, [k0, k1] = STREAK.kn, t = clamp((kn - k0) / (k1 - k0), 0, 1);
  const pxS = kn >= k0 ? lerp(STREAK.pxS[0], STREAK.pxS[1], t) : Math.max(STREAK.pxSMin, (STREAK.pxS[0] * kn) / k0);
  return { kn, alpha: lerp(STREAK.alpha.min, STREAK.alpha.max, t), trail: lerp(STREAK.trail[0], STREAK.trail[1], t), pxS };
}

// ---- the coarse wind field over the view: nx × nz samples of windAt, refreshed in slices, read bilinearly ----
// A cold lake builds its terrain tiles on the first sample in each (a few ms each), so the first field fills a node at a time in a spread
// order and is read from the nodes it has; the streaks start on a dozen and sharpen as it fills. Later refreshes fill a second field that
// swaps in whole. Streaks live only on water, and a read weighs only the four nodes round it, so where the nodes are far apart (probeM:
// each one builds terrain tiles of its own) a node is sampled only where water lies within one node of it (its support: the cells it is
// a corner of, and the edge strip it holds alone); the land between gives no sample. Water is probed on a lattice probeDiv times finer
// than the nodes, each probe once a view. The whole lake on a desktop is about four fifths land: about 170 of its 640 nodes take a
// sample, and no land node builds tiles of its own; the nodes on water come first (the first streaks' dozen), then the shore's. Closer
// nodes share their tiles, and all are sampled: cheaper than the probes.
const N = STREAK.nx * STREAK.nz, SPREAD = 37;   // 37 is coprime with 640: the nodes come in an order that covers the view evenly
const S = STREAK.probeDiv, PX = STREAK.nx * S + 1, PZ = STREAK.nz * S + 1;   // the water probes: a lattice over the view, edge to edge
export const GRID_USABLE = 12;
export function createWindGrid({ windAt, water, tone = null, now = () => performance.now() }) {
  // a field: its view, the nodes' wind, water and ink, which nodes were sampled (have: k of them; n looked at), the sums, whether whole
  const mk = () => ({ x0: 0, z0: 0, dx: 1, dz: 1, vx: new Float32Array(N), vz: new Float32Array(N), wet: new Uint8Array(N), pale: new Uint8Array(N),
    have: new Uint8Array(N), n: 0, k: 0, wetN: 0, sx: 0, sz: 0, sparse: false, done: false });
  let cur = mk(), pend = null, next = N, stop = N, complete = false, samples = 0, probesN = 0, slices = 0, maxSliceMs = 0, lastRefreshMs = 0, nowSamples = 0;
  const probe = new Uint8Array(PX * PZ);   // 0 not probed yet, 1 land, 2 water: for the view of the field in flight
  let probed = '';   // the view the probes are for
  const stats = { samples: 0, probes: 0, perRefresh: 0, slices: 0, maxSliceMs: 0, ms: 0 };
  const wetAt = (P, px, pz) => {
    const q = pz * PX + px;
    if (!probe[q]) { probe[q] = water(P.x0 + (px * P.dx) / S, P.z0 + (pz * P.dz) / S) ? 2 : 1; probesN++; }
    return probe[q] === 2;
  };
  // is there water within the support of node (ix, iz)? Its centre is probe (ix S + S/2, iz S + S/2); the support reaches one node
  // spacing each way, clipped to the view (a read past the outer nodes clamps to them)
  const needed = (P, ix, iz) => {
    const cx = ix * S + (S >> 1), cz = iz * S + (S >> 1);
    const px0 = ix === 0 ? 0 : cx - S, px1 = ix === STREAK.nx - 1 ? PX - 1 : cx + S, pz0 = iz === 0 ? 0 : cz - S, pz1 = iz === STREAK.nz - 1 ? PZ - 1 : cz + S;
    for (let pz = pz0; pz <= pz1; pz++) for (let px = px0; px <= px1; px++) if (wetAt(P, px, pz)) return true;
    return false;
  };
  return {
    // start a refresh over this view; until the first one is whole the field fills in place
    refresh(view) {
      const hw = (view.w / 2) * view.mpp, hh = (view.h / 2) * view.mpp;
      if (complete) pend = mk(); else { cur = mk(); pend = cur; }
      pend.x0 = view.cx - hw; pend.z0 = view.cz - hh; pend.dx = (2 * hw) / STREAK.nx; pend.dz = (2 * hh) / STREAK.nz;
      const key = `${pend.x0}|${pend.z0}|${pend.dx}|${pend.dz}`;   // a refresh for a change of wind keeps the view and its probes
      if (key !== probed) { probed = key; probe.fill(0); }
      pend.sparse = !!water && Math.min(pend.dx, pend.dz) > STREAK.probeM; stop = pend.sparse ? 2 * N : N; next = 0; nowSamples = 0; lastRefreshMs = 0;
    },
    get refreshing() { return next < stop; },
    // sample for at most budgetMs; a cold sample builds terrain tiles for up to buildMs, then gives way between two (one tile, with the
    // finer ones it reads, may run over). While the first field has under a dozen nodes the slice samples for firstMs, node after node;
    // the second field swaps in when the last node is done
    step(budgetMs = STREAK.sliceMs, buildMs = null) {
      if (next >= stop || !pend) return false;
      const t0 = now(), P = pend, sparse = P.sparse, early = () => !complete && P.k < GRID_USABLE;
      const B = Math.max(budgetMs, buildMs ?? (early() ? STREAK.firstMs : STREAK.buildMs)), over = () => now() - t0 >= B;
      do {
        const i = (next * SPREAD) % N, ix = i % STREAK.nx, iz = (i / STREAK.nx) | 0, x = P.x0 + (ix + 0.5) * P.dx, z = P.z0 + (iz + 0.5) * P.dz;
        const ok = !water || (sparse ? wetAt(P, ix * S + (S >> 1), iz * S + (S >> 1)) : water(x, z));
        // a sparse view goes over the nodes twice: the first pass looks at each and samples those on water, the second the shore's
        const first = next < N;
        if (!first && ok) { next++; continue; }
        const need = !sparse || (first ? ok : needed(P, ix, iz)), w = need && windAt ? windAt(x, z, over) : null;   // null: no wind there (calm)
        if (w === undefined) break;   // the sample gave way between two terrain tiles: the same node goes on next slice
        next++;
        if (first) { P.wet[i] = ok ? 1 : 0; P.pale[i] = tone && tone(x, z) ? 1 : 0; P.n++; P.wetN += ok ? 1 : 0; }
        if (need) { P.vx[i] = w?.vx ?? 0; P.vz[i] = w?.vz ?? 0; P.have[i] = 1; P.k++; P.sx += P.vx[i]; P.sz += P.vz[i]; nowSamples++; samples++; }
      } while (next < stop && now() - t0 < (early() ? B : budgetMs));
      const ms = now() - t0; slices++; lastRefreshMs += ms; maxSliceMs = Math.max(maxSliceMs, ms);
      if (next >= stop) { P.done = true; cur = P; pend = null; complete = true; stats.perRefresh = nowSamples; stats.ms = lastRefreshMs; }
      stats.samples = samples; stats.probes = probesN; stats.slices = slices; stats.maxSliceMs = maxSliceMs;
      return true;
    },
    get ready() { return complete; },
    // a dozen nodes sampled, or a whole field (a view with less water than that has fewer)
    get usable() { return cur.k >= GRID_USABLE || cur.done; },
    get filled() { return cur.n; },
    get sparse() { return cur.sparse; },
    // the wind (m/s) at a world point, bilinear between the four nearest nodes that have a sample (clamped at the grid's edge); the mean of
    // the sampled ones where none of the four has
    read(x, z, out) {
      const g = cur;
      const fx = clamp((x - g.x0) / g.dx - 0.5, 0, STREAK.nx - 1), fz = clamp((z - g.z0) / g.dz - 0.5, 0, STREAK.nz - 1);
      const i0 = Math.min(STREAK.nx - 2, fx | 0), j0 = Math.min(STREAK.nz - 2, fz | 0), tx = fx - i0, tz = fz - j0, a = j0 * STREAK.nx + i0;
      let sx = 0, sz = 0, sw = 0;
      for (let k = 0; k < 4; k++) {
        const idx = a + (k & 1) + (k >> 1) * STREAK.nx;
        if (!g.have[idx]) continue;
        const w = ((k & 1) ? tx : 1 - tx) * ((k >> 1) ? tz : 1 - tz);
        sx += g.vx[idx] * w; sz += g.vz[idx] * w; sw += w;
      }
      if (sw > 1e-6) { out[0] = sx / sw; out[1] = sz / sw; } else if (g.k) { out[0] = g.sx / g.k; out[1] = g.sz / g.k; } else { out[0] = out[1] = 0; }
      out[2] = Math.hypot(out[0], out[1]);
      return out;
    },
    // 1 where the ground under the nearest node is pale (a streak there is navy), else 0
    pale(x, z) {
      const g = cur, ix = clamp(Math.round((x - g.x0) / g.dx - 0.5), 0, STREAK.nx - 1), iz = clamp(Math.round((z - g.z0) / g.dz - 0.5), 0, STREAK.nz - 1);
      return g.pale[iz * STREAK.nx + ix];
    },
    // up to three sampled nodes: the nearest to the middle of the view and to two opposite corners ([x, z] each)
    marks() {
      const g = cur, x1 = g.x0 + STREAK.nx * g.dx, z1 = g.z0 + STREAK.nz * g.dz, at = [[(g.x0 + x1) / 2, (g.z0 + z1) / 2], [g.x0, g.z0], [x1, z1]];
      const best = at.map(() => [Infinity, -1]), xz = (i) => [g.x0 + ((i % STREAK.nx) + 0.5) * g.dx, g.z0 + (((i / STREAK.nx) | 0) + 0.5) * g.dz];
      for (let i = 0; i < N; i++) {
        if (!g.have[i]) continue;
        const [x, z] = xz(i);
        at.forEach(([ax, az], k) => { const d = (x - ax) ** 2 + (z - az) ** 2; if (d < best[k][0]) best[k] = [d, i]; });
      }
      return [...new Set(best.filter((b) => b[1] >= 0).map((b) => b[1]))].map(xz);
    },
    waterFrac() { return cur.n ? cur.wetN / cur.n : 0; },
    meanSpeed() { return cur.k ? Math.hypot(cur.sx, cur.sz) / cur.k : 0; },   // the mean wind (m/s) over the water in view and its shore
    stats: () => ({ ...stats }),
    // a view's grid for the tests: filled at once
    fill(view) { this.refresh(view); while (this.step(1e9)); },
  };
}

// ---- the streaks: positions in world metres (the map moving under them is the water moving), born on water ----
export function createStreakField({ seed = 1, cap = STREAK.caps.full } = {}) {
  const rnd = prng(seed);
  const wx = new Float32Array(cap), wz = new Float32Array(cap), age = new Float32Array(cap), life = new Float32Array(cap);
  let n = 0, born = 0, tick = 0;
  const w3 = [0, 0, 0];
  const spawn = (i, view, grid, water, dry) => {
    // a place in view that is water, and (the lee) less often where the wind is light
    for (let k = 0; k < 8; k++) {
      const x = view.cx + (rnd() - 0.5) * view.w * view.mpp, z = view.cz + (rnd() - 0.5) * view.h * view.mpp;
      if (water && !water(x, z)) continue;
      if (grid.usable) { grid.read(x, z, w3); const p = clamp((w3[2] - STREAK.calmMs) / STREAK.fullMs, 0.06, 1); if (rnd() > p) continue; }
      wx[i] = x; wz[i] = z; age[i] = dry ? rnd() * 0 : 0; life[i] = lerp(STREAK.lifeS[0], STREAK.lifeS[1], rnd()); born++;
      return true;
    }
    age[i] = life[i] = 0;   // no place found this time: it waits, and tries again next frame
    return false;
  };
  return {
    get count() { return n; },
    get cap() { return cap; },
    // grow or shrink to n streaks (never past the cap); a new one starts at a random age so they do not pulse together
    resize(target, view, grid, water) {
      target = Math.min(cap, Math.max(0, target | 0));
      while (n < target) { const i = n++; if (spawn(i, view, grid, water)) age[i] = rnd() * life[i]; }
      if (n > target) n = target;
    },
    // advance dt seconds; a streak out of view or past its life is born again
    step(dt, view, grid, water) {
      tick++;
      const hw = (view.w / 2) * view.mpp, hh = (view.h / 2) * view.mpp;
      for (let i = 0; i < n; i++) {
        age[i] += dt;
        const x = wx[i], z = wz[i];
        if (life[i] <= 0 || age[i] >= life[i] || x < view.cx - hw || x > view.cx + hw || z < view.cz - hh || z > view.cz + hh) { spawn(i, view, grid, water); continue; }
        if (water && (i + tick) % STREAK.shoreEvery === 0 && !water(x, z)) { spawn(i, view, grid, water); continue; }   // a streak that has drifted ashore is born again
        grid.read(x, z, w3);
        if (w3[2] < STREAK.calmMs) continue;
        const { pxS } = streakLook(w3[2]), m = (pxS * view.mpp * dt) / w3[2];   // metres along the wind this step
        wx[i] = x + w3[0] * m; wz[i] = z + w3[1] * m;
      }
    },
    // each live streak's draw record (alpha, tail and head in css px) into out; returns how many; still: short ticks along the wind
    each(view, grid, fn, still = false) {
      const k = 1 / view.mpp, ox = view.w / 2, oy = view.h / 2;
      for (let i = 0; i < n; i++) {
        if (life[i] <= 0) continue;
        grid.read(wx[i], wz[i], w3);
        if (w3[2] < STREAK.calmMs) continue;
        const L = streakLook(w3[2]), ux = w3[0] / w3[2], uz = w3[1] / w3[2];
        const f = still ? 1 : Math.min(1, age[i] / STREAK.fadeS, (life[i] - age[i]) / STREAK.fadeS);
        if (f <= 0) continue;
        const hx = ox + (wx[i] - view.cx) * k, hy = oy + (wz[i] - view.cz) * k, len = still ? STREAK.stillTick : L.trail;
        fn(L.alpha * f, hx - ux * len, hy - uz * len, hx, hy, L.kn, grid.pale(wx[i], wz[i]));
      }
    },
    positions() { const out = []; for (let i = 0; i < n; i++) if (life[i] > 0) out.push([wx[i], wz[i]]); return out; },
    get born() { return born; },
  };
}

// a mask's boxes as whole px, flat: two masks are the same when every number is (no hash, so no two different masks can pass for one)
const maskOf = (boxes) => { const a = []; for (const b of boxes) a.push(Math.round(b[0]), Math.round(b[1]), Math.round(b[2]), Math.round(b[3])); return a; };
const sameMask = (a, b) => a.length === b.length && a.every((n, i) => n === b[i]);

// ---- the overlay: one canvas over the chart's, one loop that runs only while it has something to show ----
// mask() → [[x0, y0, x1, y1]] in css px: the drawn names, soundings and station arrows; streaks are cleared from them (plus maskPad), so the
// layer never runs over a word. tone(x, z) → bool: the ground there is pale (a navy streak, not cream).
export function createWindStreaks({ el, after = null, view, windAt = null, ready = () => true, water = null, tone = null, mask = null, tier = () => 'full', on = () => false, open = () => true, reduced = () => false,
  now = () => performance.now(), time = now, raf = (f) => requestAnimationFrame(f), caf = (h) => cancelAnimationFrame(h), dpr = () => globalThis.devicePixelRatio || 1, ink = [244, 236, 220], inkDark = STREAK.inkDark, seed = 7, makeCanvas = () => globalThis.document?.createElement?.('canvas') ?? null } = {}) {
  const cv = makeCanvas();
  if (cv) {
    cv.className = 'lkc-wind'; cv.setAttribute('aria-hidden', 'true'); cv.width = 0; cv.height = 0;
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    if (after?.parentNode) after.after(cv); else el.appendChild(cv);
  }
  const cap = () => streakCap(tier());
  const grid = createWindGrid({ windAt: windAt ? (x, z, over) => windAt(x, z, over) : null, water, tone, now });
  const field = createStreakField({ seed, cap: STREAK.caps.full });
  const ms = [], gridMs = [], st = { frames: 0, loops: 0, drawn: 0, maxDrawn: 0, stills: 0, stillSlices: 0, masked: 0, sleeps: 0 };
  let h = 0, running = false, last = 0, next = 0, sinceRefresh = 1e9, size = '', g2 = null;
  let painted = [];   // the mask the canvas was last painted round, whole px; remask() compares the chart's boxes with it
  let sh = 0, stillKey = '', stillDone = false;   // reduced motion: the frame asked for the next slice, the view the still field is for, whether its grid is whole
  const push = (a, v, nmax = 120) => { a.push(v); if (a.length > nmax) a.shift(); };
  // the view the grid was sampled over and, once it is whole, the wind at three of its sampled nodes (grid.marks: points whose terrain
  // tiles are built): the grid holds (it is read in world metres) until the view moves movePx, zooms or resizes, or the wind there
  // changes windMs: at one of the three, or at their mean where the nodes are probeM apart (a gust is smaller than a node there, so one
  // node's gust is not the view's wind); a follow's slow drift samples nothing
  let lastGrid = null;
  const moved = (v) => {
    const g = lastGrid?.v;
    return !g || v.mpp !== g.mpp || v.w !== g.w || v.h !== g.h || Math.hypot(v.cx - g.cx, v.cz - g.cz) / v.mpp >= STREAK.movePx;
  };
  // the wind at the marks now; undefined when a read gave way or the look's time ran out before the next read (the wind turned into a
  // new 5° bin: its tiles build buildMs a look, and the next look goes on from them)
  const look = () => {
    const t0 = now(), over = () => now() - t0 >= STREAK.buildMs, out = [];
    for (const [x, z] of (lastGrid.marks ??= grid.marks())) {
      const w = over() ? undefined : windAt(x, z, over);
      if (w === undefined) return undefined;
      out.push([w?.vx ?? 0, w?.vz ?? 0]);
    }
    return out;
  };
  const changed = (w, o) => {
    if (!grid.sparse) return w.some((a, i) => Math.hypot(a[0] - o[i][0], a[1] - o[i][1]) >= STREAK.windMs);
    let dx = 0, dz = 0; w.forEach((a, i) => { dx += a[0] - o[i][0]; dz += a[1] - o[i][1]; });
    return Math.hypot(dx, dz) / Math.max(1, w.length) >= STREAK.windMs;
  };
  // a fill in flight is for the view it began on. One the map has left (a zoom, a resize, or leaveFrac of the view away: the whole lake's
  // fill when the chart opens on the boat) is dropped for the view shown, so no slice samples water that is not on the map
  const left = (v) => {
    const g = lastGrid?.v;
    return !g || v.mpp !== g.mpp || v.w !== g.w || v.h !== g.h || Math.hypot(v.cx - g.cx, v.cz - g.cz) / v.mpp >= STREAK.leaveFrac * Math.min(v.w, v.h);
  };
  const want = () => !!cv && !!windAt && !!ready() && !!on() && !!open();
  function fit(v) {
    const d = Math.min(2, dpr()), w = Math.round(v.w * d), hh = Math.round(v.h * d), key = `${w}x${hh}`;
    if (key !== size) { size = key; cv.width = w; cv.height = hh; g2 = null; }
    g2 ??= cv.getContext('2d');
    g2.setTransform(d, 0, 0, d, 0, 0);
    return g2;
  }
  function release() { if (!cv) return; if (cv.width || cv.height) { cv.width = 0; cv.height = 0; } size = ''; g2 = null; }
  const col = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  function paint(v, still) {
    const g = fit(v), t0 = now();
    g.clearRect(0, 0, v.w, v.h);
    // alpha in six steps, one path a step and ink (cream over dark water, navy over pale)
    const B = 6, paths = Array.from({ length: B * 2 }, () => []);
    let drawn = 0;
    field.each(v, grid, (a, x0, y0, x1, y1, kn, pale) => { const b = Math.min(B - 1, Math.floor((a / STREAK.alpha.max) * B)) + (pale ? B : 0); paths[b].push(x0, y0, x1, y1); drawn++; }, still);
    g.lineCap = 'round'; g.lineWidth = 1;
    for (let b = 0; b < B * 2; b++) {
      const p = paths[b]; if (!p.length) continue;
      g.strokeStyle = col(b >= B ? inkDark : ink, (((b % B) + 0.5) / B) * STREAK.alpha.max); g.beginPath();
      for (let i = 0; i < p.length; i += 4) { g.moveTo(p[i], p[i + 1]); g.lineTo(p[i + 2], p[i + 3]); }
      g.stroke();
    }
    // the words, soundings and arrows the chart drew keep their room: clear the streaks from their boxes
    const boxes = mask?.() ?? [], pad = STREAK.maskPad; let k = 0;
    painted = maskOf(boxes);
    for (const b of boxes) { if (b[2] < 0 || b[0] > v.w || b[3] < 0 || b[1] > v.h) continue; g.clearRect(b[0] - pad, b[1] - pad, b[2] - b[0] + 2 * pad, b[3] - b[1] + 2 * pad); k++; }
    st.drawn = drawn; st.masked = k; st.maxDrawn = Math.max(st.maxDrawn, drawn);
    push(ms, now() - t0);
  }
  function slice() {
    const g0 = now(); if (!grid.step(STREAK.sliceMs)) return;
    push(gridMs, now() - g0);
    if (!grid.refreshing && lastGrid) lastGrid.wind = look() ?? null;   // the fill is whole: its marks' wind now (or at the next look)
  }
  function frame() {
    h = 0;
    if (!want()) { running = false; release(); return; }
    const t = time(), v = view();
    if (!v || !(v.w > 0)) { h = raf(frame); return; }
    if (last && t < next - 3) { if (!grid.ready) slice(); h = raf(frame); return; }   // the first fill takes a slice on every frame
    next = Math.max(next + 1000 / loopHz(grid.meanSpeed()), t);
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 1 / 30; last = t;
    sinceRefresh += dt;
    // the grid sleeps while the view and the wind are still; a fill in flight goes on unless the map has left the view it is for
    const due = sinceRefresh >= STREAK.refreshS;
    if (grid.refreshing ? due && left(v) : !grid.ready || due) {
      sinceRefresh = 0;
      const w = grid.refreshing || !grid.ready || moved(v) ? null : look();
      if (w === undefined) sinceRefresh = STREAK.refreshS;   // a read gave way: look again on the loop's next frame
      else if (w === null || (lastGrid.wind && changed(w, lastGrid.wind))) { lastGrid = { v: { ...v }, wind: null, marks: null }; grid.refresh(v); }
      else { lastGrid.wind ??= w; st.sleeps++; }
    }
    slice();
    if (grid.usable) {
      field.resize(streakTarget(cap(), v.w, v.h, grid.waterFrac()), v, grid, water);
      field.step(dt, v, grid, water);
    }
    paint(v, false); st.frames++;
    h = raf(frame);
  }
  // the still field of reduced motion: no loop. A new view (or the first) repaints at once from what the field and the grid hold, and
  // fills a new grid a few ms a frame (sliceMs: a cold tile costs 7 to 18 ms a sample, so never all 640 in one call); when it is whole,
  // the streaks out of view are born again and the field is painted once more
  const viewKey = (v) => `${Math.round(v.cx)}|${Math.round(v.cz)}|${v.mpp.toFixed(2)}|${v.w}|${v.h}`;
  function stillStep() {
    sh = 0;
    if (!want() || !reduced() || stillDone) return;
    const v = view(); if (!v || !(v.w > 0)) return;
    if (viewKey(v) !== stillKey) { still(); return; }
    const g0 = now(); if (grid.step(STREAK.sliceMs)) { push(gridMs, now() - g0); st.stillSlices++; }
    if (grid.refreshing) { sh = raf(stillStep); return; }
    stillDone = true;
    field.resize(streakTarget(cap(), v.w, v.h, grid.waterFrac()), v, grid, water);
    field.step(0, v, grid, water);
    paint(v, true); st.stills++;
  }
  function still() {
    const v = view();
    if (!v || !(v.w > 0)) return;
    const k = viewKey(v);
    if (k !== stillKey) {
      stillKey = k; stillDone = false;
      if (grid.usable && field.count) paint(v, true);   // the streaks already there move with the map at once
      grid.refresh(v);
    }
    if (!stillDone && !sh) sh = raf(stillStep);
  }
  const stopStill = () => { if (sh) { caf(sh); sh = 0; } };
  return {
    // the chart calls this when anything the overlay depends on may have changed (shown, the Wind row, the view, a resize)
    sync() {
      if (!cv) return;
      if (!want()) { if (h) { caf(h); h = 0; } stopStill(); running = false; stillKey = ''; stillDone = false; release(); return; }
      if (reduced()) { if (h) { caf(h); h = 0; } running = false; still(); return; }
      stopStill(); stillKey = ''; stillDone = false;
      if (!running) { running = true; last = 0; next = 0; sinceRefresh = 1e9; st.loops++; h = raf(frame); }
    },
    // the chart calls this each frame it draws: a still field is painted again when any box of the mask is not as it was painted (a name
    // faded in, a pan moved one by a pixel); the loop paints every frame anyway
    remask() {
      if (!cv || !stillDone || running || !want() || sameMask(maskOf(mask?.() ?? []), painted)) return;
      const v = view(); if (v && v.w > 0) paint(v, true);
    },
    get running() { return running; },
    canvas: cv,
    field, grid,
    // the slices' times over the last lastSlices of them (at most 120)
    stats(lastSlices = 120) {
      const sl = gridMs.slice(-lastSlices);
      return { running, cap: cap(), count: field.count, drawn: st.drawn, maxDrawn: st.maxDrawn, frames: st.frames, loops: st.loops, sleeps: st.sleeps, stills: st.stills, stillSlices: st.stillSlices, masked: st.masked,
      streakMs: { last: +(ms.at(-1) ?? 0).toFixed(2), max: +Math.max(0, ...ms).toFixed(2), mean: +(ms.reduce((p, x) => p + x, 0) / Math.max(1, ms.length)).toFixed(3) },
      windSampleMs: { max: +Math.max(0, ...sl).toFixed(2), p95: +([...sl].sort((x, y) => x - y)[Math.floor(0.95 * sl.length)] ?? 0).toFixed(2), mean: +(sl.reduce((p, x) => p + x, 0) / Math.max(1, sl.length)).toFixed(3) }, grid: grid.stats() };
    },
    destroy() { if (h) caf(h); stopStill(); h = 0; running = false; cv?.remove(); },
  };
}

// ---- the stations' arrows: a ring at the buoy, the chart's wind arrow downwind of it, the knots behind it ----
// g: the chart's context; (x, y) css px; u: the unit px direction the wind goes; k: { ink, halo } of the ground there (ground.js inkFor)
export function drawStationArrow(g, x, y, [ux, uy], kn, k, { rgba, font, haloA = 0.6, knots = true } = {}) {
  const L = 18, r = 2.6, px = -uy, py = ux, hx = x + ux * (r + L), hy = y + uy * (r + L);
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.moveTo(x + ux * r, y + uy * r); g.lineTo(hx, hy);
  g.moveTo(hx - ux * 4.5 + px * 3.2, hy - uy * 4.5 + py * 3.2); g.lineTo(hx, hy); g.lineTo(hx - ux * 4.5 - px * 3.2, hy - uy * 4.5 - py * 3.2);
  g.strokeStyle = rgba(k.halo, 0.8); g.lineWidth = 3.5; g.stroke(); g.strokeStyle = rgba(k.ink, 0.92); g.lineWidth = 1.5; g.stroke();
  if (!knots) { g.restore(); return; }
  const tx = x - ux * 15, ty = y - uy * 15, t = String(Math.round(kn));
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = rgba(k.halo, haloA); g.strokeText(t, tx, ty);
  g.fillStyle = rgba(k.ink, 0.95); g.fillText(t, tx, ty);
  g.restore();
}

// the lake's four buoys in view, each with the wind this game blows at it (wf(x, z) → { vx, vz, speed } | null); returns how many it drew
// the knots go where there is room for them (not at the whole lake in a phone's small box: mpp past KNOTS_MPP)
export const KNOTS_MPP = 100;
export function drawStations(g, v, wf, { inView, inkOver, rgba, font, haloA, boxes = null }) {
  if (!wf) return 0;
  let n = 0; const P = [0, 0];
  for (const sn of WIND_STATIONS) {
    if (!inView(sn.x, sn.z, 30)) continue;
    const w = wf(sn.x, sn.z); if (!w || !(w.speed > 0)) continue;
    v.toPx(sn.x, sn.z, P);
    const k = inkOver([[P[0] - 10, P[1] - 10], [P[0] + 10, P[1] + 10], [P[0] + 24, P[1]], [P[0] - 24, P[1]]], v);
    const ux = w.vx / w.speed, uy = w.vz / w.speed, knots = v.mpp <= KNOTS_MPP;
    drawStationArrow(g, P[0], P[1], [ux, uy], w.speed / KN, k, { rgba, font, haloA, knots }); n++;
    // the ring, the arrow's head and (with knots) the numerals: one box for the streaks to keep clear of
    if (boxes) { const hx = P[0] + ux * 20.6, hy = P[1] + uy * 20.6, tx = P[0] - ux * 15, ty = P[1] - uy * 15, xs = [P[0], hx, ...(knots ? [tx - 10, tx + 10] : [])], ys = [P[1], hy, ...(knots ? [ty - 8, ty + 8] : [])];
      boxes.push([Math.min(...xs) - 4, Math.min(...ys) - 4, Math.max(...xs) + 4, Math.max(...ys) + 4]); }
  }
  return n;
}
// water for a streak: inside the extent, where the depth source (positive: water) says so; with no source, the extent is water
export function waterIn(box, depth, x, z) {
  if (x < box.x0 || x > box.x1 || z < box.z0 || z > box.z1) return false;
  let d = null; try { d = depth?.(x, z); } catch { d = null; }
  return !Number.isFinite(d) || d > 0;
}
