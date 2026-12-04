// The chart's Wind layer: faint cream streaks over the water that read the game's one wind module, and the four stations' arrows.
//
// The streaks live on their own canvas over the chart's, so the chart never redraws for them. They run only while the map is open with
// the Wind row on (open() && on()); closed or off, the loop stops and the canvas gives its pixels back. Under reduced motion the field is
// still (short ticks, redrawn at most once a second).
//
//   createWindStreaks({ el, after, view, windAt, water, tier, on, open, reduced, now, raf, caf, dpr, ink }) → { sync(), stats(), field, destroy() }
//     view() → { cx, cz, mpp, w, h }   the chart's view now (css px)
//     ready() → bool   the page has a wind to read
//     windAt(x, z) → { vx, vz, speed } | null   the wind module's sample at a world point (m/s; vx east, vz south); null: no wind to read
//     water(x, z) → bool   a streak is born only on water
//     tier() → 'full' | 'mid' | 'lite'   src/core/features.js chartStreaks: the cap (300, 200, 150)
//   createStreakField({ seed, cap })   the particles (pure: no DOM); createWindGrid(...)   the coarse field they read, sliced
// What a streak shows: it moves downwind at one minute of wind a second (8 to 60 px/s), its trail is 8 to 28 px by speed, its alpha
// rises with the knots, and it is born less often where the wind is light (the lee), so a gust runs bright and long and a lee goes sparse.
export const STREAK = Object.freeze({
  caps: Object.freeze({ full: 300, mid: 200, lite: 150 }),
  fps: Object.freeze({ full: 60, mid: 60, lite: 30 }),
  areaPx: 3000,                       // one streak for this many px² of free water
  nx: 32, nz: 20,                     // the wind grid's samples over the view (640)
  sliceMs: 4, refreshS: 0.5,          // the grid is sampled in slices of at most sliceMs, a fresh one every refreshS (2 Hz)
  lifeS: Object.freeze([2, 4]), fadeS: 0.4,
  pxS: Object.freeze([8, 60]), minuteS: 60,
  trail: Object.freeze([8, 28]), trailKn: Object.freeze([2, 16]),
  alpha: Object.freeze({ base: 0.16, perKn: 0.03, max: 0.5 }),
  stillTick: 6, stillS: 1,            // reduced motion: tick length (px) and the longest wait between redraws (s)
  lightMs: 1.5, calmMs: 0.1,          // the wind (m/s) below which a streak barely moves and is rarely born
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
// a streak's look from the wind's speed (m/s): its alpha, trail (px) and the px/s it moves at this zoom
export function streakLook(speed, mpp) {
  const kn = speed / KN;
  const alpha = Math.min(STREAK.alpha.max, STREAK.alpha.base + STREAK.alpha.perKn * kn);
  const t = clamp((kn - STREAK.trailKn[0]) / (STREAK.trailKn[1] - STREAK.trailKn[0]), 0, 1);
  const pxS = clamp((speed * STREAK.minuteS) / Math.max(1e-6, mpp), STREAK.pxS[0], STREAK.pxS[1]);
  return { kn, alpha, trail: lerp(STREAK.trail[0], STREAK.trail[1], t), pxS };
}

// ---- the coarse wind field over the view: nx × nz samples of windAt, refreshed in slices, read bilinearly ----
export function createWindGrid({ windAt, water, now = () => performance.now() }) {
  const N = STREAK.nx * STREAK.nz;
  const vx = new Float32Array(N), vz = new Float32Array(N), wet = new Uint8Array(N);
  const g = { x0: 0, z0: 0, dx: 1, dz: 1, ready: false };
  let next = N, pend = null, samples = 0, slices = 0, maxSliceMs = 0, lastRefreshMs = 0, nowSamples = 0;
  const stats = { samples: 0, perRefresh: 0, slices: 0, maxSliceMs: 0, ms: 0 };
  return {
    // start a refresh over this view (the next step() fills it; the grid read stays the last complete one until it ends)
    refresh(view) {
      const hw = (view.w / 2) * view.mpp, hh = (view.h / 2) * view.mpp;
      pend = { x0: view.cx - hw, z0: view.cz - hh, dx: (2 * hw) / STREAK.nx, dz: (2 * hh) / STREAK.nz, vx: new Float32Array(N), vz: new Float32Array(N), wet: new Uint8Array(N) };
      next = 0; nowSamples = 0; lastRefreshMs = 0;
    },
    get refreshing() { return next < N; },
    // sample for at most budgetMs; the field swaps in when the last node is done
    step(budgetMs = STREAK.sliceMs) {
      if (next >= N || !pend) return false;
      const t0 = now();
      while (next < N && now() - t0 < budgetMs) {
        const i = next++, ix = i % STREAK.nx, iz = (i / STREAK.nx) | 0, x = pend.x0 + (ix + 0.5) * pend.dx, z = pend.z0 + (iz + 0.5) * pend.dz;
        const ok = !water || water(x, z);
        let w = null;
        if (windAt) { w = windAt(x, z); }
        pend.wet[i] = ok ? 1 : 0;
        pend.vx[i] = w ? w.vx : 0; pend.vz[i] = w ? w.vz : 0;
        nowSamples++; samples++;
      }
      const ms = now() - t0; slices++; lastRefreshMs += ms; maxSliceMs = Math.max(maxSliceMs, ms);
      if (next >= N) {
        vx.set(pend.vx); vz.set(pend.vz); wet.set(pend.wet); g.x0 = pend.x0; g.z0 = pend.z0; g.dx = pend.dx; g.dz = pend.dz; g.ready = true; pend = null;
        stats.perRefresh = nowSamples; stats.ms = lastRefreshMs;
      }
      stats.samples = samples; stats.slices = slices; stats.maxSliceMs = maxSliceMs;
      return true;
    },
    get ready() { return g.ready; },
    // the wind (m/s) at a world point, bilinear between the four nearest samples (clamped at the grid's edge); wetAt: that node is water
    read(x, z, out) {
      const fx = clamp((x - g.x0) / g.dx - 0.5, 0, STREAK.nx - 1), fz = clamp((z - g.z0) / g.dz - 0.5, 0, STREAK.nz - 1);
      const i0 = Math.min(STREAK.nx - 2, fx | 0), j0 = Math.min(STREAK.nz - 2, fz | 0), tx = fx - i0, tz = fz - j0, a = j0 * STREAK.nx + i0, b = a + 1, c = a + STREAK.nx, d = c + 1;
      const x1 = lerp(vx[a], vx[b], tx), x2 = lerp(vx[c], vx[d], tx), z1 = lerp(vz[a], vz[b], tx), z2 = lerp(vz[c], vz[d], tx);
      out[0] = lerp(x1, x2, tz); out[1] = lerp(z1, z2, tz); out[2] = Math.hypot(out[0], out[1]);
      return out;
    },
    waterFrac() { let n = 0; for (let i = 0; i < N; i++) n += wet[i]; return n / N; },
    stats: () => ({ ...stats }),
    // a view's grid for the tests: filled at once
    fill(view) { this.refresh(view); while (this.step(1e9)); },
  };
}

// ---- the streaks: positions in world metres (the map moving under them is the water moving), born on water ----
export function createStreakField({ seed = 1, cap = STREAK.caps.full } = {}) {
  const rnd = prng(seed);
  const wx = new Float32Array(cap), wz = new Float32Array(cap), age = new Float32Array(cap), life = new Float32Array(cap);
  let n = 0, born = 0;
  const w3 = [0, 0, 0];
  const spawn = (i, view, grid, water, dry) => {
    // a place in view that is water, and (the lee) less often where the wind is light
    for (let k = 0; k < 8; k++) {
      const x = view.cx + (rnd() - 0.5) * view.w * view.mpp, z = view.cz + (rnd() - 0.5) * view.h * view.mpp;
      if (water && !water(x, z)) continue;
      if (grid.ready) { grid.read(x, z, w3); const p = clamp((w3[2] - STREAK.calmMs) / (STREAK.lightMs * 2), 0.06, 1); if (rnd() > p) continue; }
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
      const hw = (view.w / 2) * view.mpp, hh = (view.h / 2) * view.mpp;
      for (let i = 0; i < n; i++) {
        age[i] += dt;
        const x = wx[i], z = wz[i];
        if (life[i] <= 0 || age[i] >= life[i] || x < view.cx - hw || x > view.cx + hw || z < view.cz - hh || z > view.cz + hh) { spawn(i, view, grid, water); continue; }
        grid.read(x, z, w3);
        if (w3[2] < STREAK.calmMs) continue;
        const { pxS } = streakLook(w3[2], view.mpp), m = (pxS * view.mpp * dt) / w3[2];   // metres along the wind this step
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
        const L = streakLook(w3[2], view.mpp), ux = w3[0] / w3[2], uz = w3[1] / w3[2];
        const f = still ? 1 : Math.min(1, age[i] / STREAK.fadeS, (life[i] - age[i]) / STREAK.fadeS);
        if (f <= 0) continue;
        const hx = ox + (wx[i] - view.cx) * k, hy = oy + (wz[i] - view.cz) * k, len = still ? STREAK.stillTick : L.trail;
        fn(L.alpha * f, hx - ux * len, hy - uz * len, hx, hy, L.kn);
      }
    },
    positions() { const out = []; for (let i = 0; i < n; i++) if (life[i] > 0) out.push([wx[i], wz[i]]); return out; },
    get born() { return born; },
  };
}

// ---- the overlay: one canvas over the chart's, one loop that runs only while it has something to show ----
export function createWindStreaks({ el, after = null, view, windAt = null, ready = () => true, water = null, tier = () => 'full', on = () => false, open = () => true, reduced = () => false,
  now = () => performance.now(), raf = (f) => requestAnimationFrame(f), caf = (h) => cancelAnimationFrame(h), dpr = () => globalThis.devicePixelRatio || 1, ink = [244, 236, 220], seed = 7 } = {}) {
  const doc = el?.ownerDocument ?? globalThis.document;
  const cv = doc?.createElement?.('canvas') ?? null;
  if (cv) {
    cv.className = 'lkc-wind'; cv.setAttribute('aria-hidden', 'true'); cv.width = 0; cv.height = 0;
    cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none';
    if (after?.parentNode) after.after(cv); else el.appendChild(cv);
  }
  const cap = () => streakCap(tier());
  const grid = createWindGrid({ windAt: windAt ? (x, z) => windAt(x, z) : null, water, now });
  const field = createStreakField({ seed, cap: STREAK.caps.full });
  const ms = [], gridMs = [], st = { frames: 0, loops: 0, drawn: 0, maxDrawn: 0, stills: 0 };
  let h = 0, running = false, last = 0, sinceRefresh = 1e9, lastDraw = 0, stillAt = -1e9, stillKey = '', size = '', g2 = null;
  const push = (a, v, nmax = 120) => { a.push(v); if (a.length > nmax) a.shift(); };
  const want = () => !!cv && !!windAt && !!ready() && !!on() && !!open();
  function fit(v) {
    const d = Math.min(2, dpr()), w = Math.round(v.w * d), hh = Math.round(v.h * d), key = `${w}x${hh}`;
    if (key !== size) { size = key; cv.width = w; cv.height = hh; g2 = null; }
    g2 ??= cv.getContext('2d');
    g2.setTransform(d, 0, 0, d, 0, 0);
    return g2;
  }
  function release() { if (!cv) return; if (cv.width || cv.height) { cv.width = 0; cv.height = 0; } size = ''; g2 = null; }
  const col = (a) => `rgba(${ink[0]},${ink[1]},${ink[2]},${a})`;
  function paint(v, still) {
    const g = fit(v), t0 = now();
    g.clearRect(0, 0, v.w, v.h);
    // alpha in six steps: one path a step
    const B = 6, paths = Array.from({ length: B }, () => []);
    let drawn = 0;
    field.each(v, grid, (a, x0, y0, x1, y1) => { const b = Math.min(B - 1, Math.floor((a / STREAK.alpha.max) * B)); paths[b].push(x0, y0, x1, y1); drawn++; }, still);
    g.lineCap = 'round'; g.lineWidth = 1;
    for (let b = 0; b < B; b++) {
      const p = paths[b]; if (!p.length) continue;
      g.strokeStyle = col(((b + 0.5) / B) * STREAK.alpha.max); g.beginPath();
      for (let i = 0; i < p.length; i += 4) { g.moveTo(p[i], p[i + 1]); g.lineTo(p[i + 2], p[i + 3]); }
      g.stroke();
    }
    st.drawn = drawn; st.maxDrawn = Math.max(st.maxDrawn, drawn);
    push(ms, now() - t0);
  }
  function frame() {
    h = 0;
    if (!want()) { running = false; release(); return; }
    const t = now(), v = view();
    if (!v || !(v.w > 0)) { h = raf(frame); return; }
    const gap = 1000 / (STREAK.fps[tier()] ?? 60);
    if (t - last < gap - 3) { h = raf(frame); return; }
    const dt = last ? Math.min(0.1, (t - last) / 1000) : 1 / 60; last = t;
    sinceRefresh += dt;
    if (!grid.refreshing && (!grid.ready || sinceRefresh >= STREAK.refreshS)) { grid.refresh(v); sinceRefresh = 0; }
    const g0 = now(); if (grid.step(STREAK.sliceMs)) push(gridMs, now() - g0);
    if (grid.ready) {
      field.resize(streakTarget(cap(), v.w, v.h, grid.waterFrac()), v, grid, water);
      field.step(dt, v, grid, water);
    }
    paint(v, false); st.frames++;
    h = raf(frame);
  }
  // the still field of reduced motion: drawn when the view or the wind grid changes, at most once a second
  function still() {
    const v = view();
    if (!v || !(v.w > 0)) return;
    const k = `${Math.round(v.cx)}|${Math.round(v.cz)}|${v.mpp.toFixed(2)}|${v.w}|${v.h}`, t = now();
    if (k === stillKey && t - stillAt < STREAK.stillS * 1000) return;
    if (t - stillAt < STREAK.stillS * 1000 && stillKey) return;
    stillKey = k; stillAt = t;
    grid.fill(v);
    field.resize(streakTarget(cap(), v.w, v.h, grid.waterFrac()), v, grid, water);
    paint(v, true); st.stills++;
  }
  return {
    // the chart calls this when anything the overlay depends on may have changed (shown, the Wind row, the view, a resize)
    sync() {
      if (!cv) return;
      if (!want()) { if (h) { caf(h); h = 0; } running = false; release(); return; }
      if (reduced()) { if (h) { caf(h); h = 0; } running = false; still(); return; }
      if (!running) { running = true; last = 0; sinceRefresh = 1e9; st.loops++; h = raf(frame); }
    },
    get running() { return running; },
    canvas: cv,
    field, grid,
    stats: () => ({ running, cap: cap(), count: field.count, drawn: st.drawn, maxDrawn: st.maxDrawn, frames: st.frames, loops: st.loops, stills: st.stills,
      streakMs: { last: +(ms.at(-1) ?? 0).toFixed(2), max: +Math.max(0, ...ms).toFixed(2), mean: +(ms.reduce((p, x) => p + x, 0) / Math.max(1, ms.length)).toFixed(3) },
      windSampleMs: { max: +Math.max(0, ...gridMs).toFixed(2), mean: +(gridMs.reduce((p, x) => p + x, 0) / Math.max(1, gridMs.length)).toFixed(3) }, grid: grid.stats() }),
    destroy() { if (h) caf(h); h = 0; running = false; cv?.remove(); },
  };
}

// ---- the stations' arrows: a ring at the buoy, the chart's wind arrow downwind of it, the knots behind it ----
// g: the chart's context; (x, y) css px; u: the unit px direction the wind goes; k: { ink, halo } of the ground there (ground.js inkFor)
export function drawStationArrow(g, x, y, [ux, uy], kn, k, { rgba, font, haloA = 0.6 } = {}) {
  const L = 18, r = 2.6, px = -uy, py = ux, hx = x + ux * (r + L), hy = y + uy * (r + L);
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; g.setLineDash([]);
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.moveTo(x + ux * r, y + uy * r); g.lineTo(hx, hy);
  g.moveTo(hx - ux * 4.5 + px * 3.2, hy - uy * 4.5 + py * 3.2); g.lineTo(hx, hy); g.lineTo(hx - ux * 4.5 - px * 3.2, hy - uy * 4.5 - py * 3.2);
  g.strokeStyle = rgba(k.halo, 0.8); g.lineWidth = 3.5; g.stroke(); g.strokeStyle = rgba(k.ink, 0.92); g.lineWidth = 1.5; g.stroke();
  const tx = x - ux * 15, ty = y - uy * 15, t = String(Math.round(kn));
  g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = rgba(k.halo, haloA); g.strokeText(t, tx, ty);
  g.fillStyle = rgba(k.ink, 0.95); g.fillText(t, tx, ty);
  g.restore();
}

// the lake's four buoys in view, each with the wind this game blows at it (wf(x, z) → { vx, vz, speed } | null); returns how many it drew
export function drawStations(g, v, wf, { inView, inkOver, rgba, font, haloA }) {
  if (!wf) return 0;
  let n = 0; const P = [0, 0];
  for (const sn of WIND_STATIONS) {
    if (!inView(sn.x, sn.z, 30)) continue;
    const w = wf(sn.x, sn.z); if (!w || !(w.speed > 0)) continue;
    v.toPx(sn.x, sn.z, P);
    const k = inkOver([[P[0] - 10, P[1] - 10], [P[0] + 10, P[1] + 10], [P[0] + 24, P[1]], [P[0] - 24, P[1]]], v);
    drawStationArrow(g, P[0], P[1], [w.vx / w.speed, w.vz / w.speed], w.speed / KN, k, { rgba, font, haloA }); n++;
  }
  return n;
}
// water for a streak: inside the extent, where the depth source (positive: water) says so; with no source, the extent is water
export function waterIn(box, depth, x, z) {
  if (x < box.x0 || x > box.x1 || z < box.z0 || z > box.z1) return false;
  let d = null; try { d = depth?.(x, z); } catch { d = null; }
  return !Number.isFinite(d) || d > 0;
}
