// The system stats: the panel the stats button (ui/keyHelp.js, above the keys panel's H button) opens in the keys panel's place. On top,
// the graphics quality as three round buttons (Auto · High · Battery: Setup's choices, the same saved setting) with the tier in force
// ("Now: High", Setup's words); under it the numbers, label on the left and value on the right, in groups parted by hairlines. It is
// drawn in the in-game Conditions sheet's language (navy paper, cream ink, Jost small caps names, Atkinson tabular figures, the chosen
// choice a cream fill with navy ink). Where the keys panel is (src/core/features.js keyHelp); no key opens it.
//   FPS        60                the frames over the last second
//   Frame      16.7 ms           their mean interval
//   Worst      24.1 ms           the longest frame interval of the last 5 s
//   GPU time   2.6 ms            the GPU timer's last frame, where the device has timestamps
//   Level      L1 · 0.85×        the ladder's level and the governor's render scale (engine/quality.js, engine/governor.js)
//   Draws      312               the last frame's draw calls (engine/frame.js counters)
//   Triangles  4.4M              its triangles
//   Memory     412 MB            the GPU memory v2 asked for (engine/device.js tallyMemory: an estimate, the swap chain aside)
//   Device     Apple metal-3     the adapter (its description, else vendor and architecture), short
// Colour: each value is cream (normal), amber (watch) or a soft coral (a problem), by PERF_LEVELS below; an amber or coral value
// carries a small ▲ before it (colour-blind safe). A colour changes only once the new level has held for 1 s (no flicker at a
// threshold); never flashing.
// Cost: nothing while the panel is closed (no meter, no read, no paint, no listener). Open: the frame feeds a fixed ring of 250 ms
// buckets (no allocation) and the text and the quality buttons are brought up to date 3 times a second, each cell written only on a
// change, so a pick made in Setup shows here at the next paint, and a pick here is the setting Setup reads.
//   const hud = createPerfHud({ read, quality })   quality: { get() → 'auto' | 'high' | 'low', set(k), now() → "High" } or null (no buttons)
//   hud.el (the plate's body: the quality strip and the rows), hud.rows (the rows' <dl>), hud.show(on) (the keys panel);
//   hud.tick(now, dtMs) each drawn frame (returns at once while closed); hud.shown; hud.state; hud.dispose()
import { QUALITY_CARDS, QICON } from '../../src/ui/qualityCards.js';

const PERF_HUD = Object.freeze({
  hz: 3,            // text updates a second (2-4 asked)
  bucketMs: 250,    // the ring's bucket
  buckets: 20,      // 20 × 250 ms: the worst frame's 5 s
  fpsBuckets: 4,    // the last 4 closed buckets: about 1 s for the FPS
  holdMs: 1000,     // a value's colour changes only once its new level has held this long (hysteresis)
  adapterMax: 22,   // characters of the adapter's name
});

// the frame meter: fixed buckets of 250 ms (frames, the intervals' sum, the longest); no allocation in feed()
export function createFrameMeter({ bucketMs = PERF_HUD.bucketMs, buckets = PERF_HUD.buckets } = {}) {
  const n = new Uint16Array(buckets), sum = new Float64Array(buckets), max = new Float32Array(buckets);
  let i = 0, start = null, filled = 0;
  function roll(now) {
    while (now - start >= bucketMs) { start += bucketMs; i = (i + 1) % buckets; n[i] = 0; sum[i] = 0; max[i] = 0; filled = Math.min(buckets, filled + 1); if (now - start > bucketMs * buckets) { start = now; } }
  }
  return {
    feed(now, dtMs) {
      if (start == null) { start = now; }
      roll(now);
      if (!(dtMs > 0) || dtMs > 5000) return;   // a hidden tab's gap is not a frame
      n[i]++; sum[i] += dtMs; if (dtMs > max[i]) max[i] = dtMs;
    },
    // fps over the last k closed buckets (the open one when none is closed yet); the mean interval; the worst interval in the ring
    read(now, k = PERF_HUD.fpsBuckets) {
      if (start != null) roll(now);
      let fn = 0, fs = 0, worst = 0;
      const closed = Math.min(k, filled);
      for (let j = 1; j <= closed; j++) { const b = (i - j + buckets) % buckets; fn += n[b]; fs += sum[b]; }
      if (!closed) { fn = n[i]; fs = sum[i]; }
      for (let b = 0; b < buckets; b++) if (max[b] > worst) worst = max[b];
      return { fps: fs > 0 ? (1000 * fn) / fs : 0, ms: fn ? fs / fn : 0, worst };
    },
  };
}

// the adapter, short: its description when the browser gives one, else vendor and architecture ("Apple metal-3")
export function adapterName(info = {}, max = PERF_HUD.adapterMax) {
  const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
  const d = String(info.description ?? '').replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const s = d || [cap(String(info.vendor ?? '').trim()), String(info.architecture ?? '').trim()].filter(Boolean).join(' ') || 'GPU name hidden';
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}
// The colour table (desktop): level 0 cream (normal), 1 amber (watch), 2 soft coral (a problem). Typical today on the M5 Pro Mac, Sail
// at 13:00, 1280 x 720 and 1920 x 1080 and Regatta: 52-60 fps (a busy machine's dips aside), the worst frame 18-35 ms once loaded,
// L0 at 1.00×, 194-248 draws, 1.1-2.0 M triangles, 233 pipelines (settled about 10 s after the first frame), 706-783 MB: all cream.
export const PERF_LEVELS = Object.freeze({
  fps: { amber: 50, coral: 30 },             // fps under amber: amber; under coral: coral (the frame time follows its colour)
  worstMs: { amber: 50, coral: 100 },        // the worst frame of 5 s over amber: amber; over coral: coral (a stutter)
  scale: { coral: 0.7 },                     // quality: amber once the governor lowers the level or the scale; coral at L3 or under 0.7×
  draws: { amber: 400, coral: 700 },
  tris: { amber: 6e6, coral: 10e6 },
  pipeSettleMs: 10000, pipeWarnMs: 5000,     // a pipeline built after the count held 10 s (the load's done): amber for 5 s (a stall)
  mb: { amber: 1536, coral: 2560 },          // GPU memory, MB (1.5 GB, 2.5 GB)
  gpuMs: { amber: 1000 / 60, coral: 33 },    // GPU time (where the device has the timer)
});
const over = (v, t) => (v > t.coral ? 2 : v > t.amber ? 1 : 0);
// the rows, in order (GPU time only where the device has the timer)
export const PERF_ROWS = Object.freeze([['fps', 'FPS'], ['frame', 'Frame'], ['worst', 'Worst'], ['gpu', 'GPU time'], ['quality', 'Level'],
  ['draws', 'Draws'], ['tris', 'Triangles'], ['memory', 'Memory'], ['device', 'Device']]);
// the rows that open a group (a hairline above): the frames, the scene, the device
export const PERF_GROUPS = Object.freeze(['Level', 'Device']);
// the raw level of each row, by PERF_ROWS' order (pure): n as perfLines' plus pinned (the player or the URL holds the level: not the
// governor's) and pipeLate (a pipeline built after the load settled, within the last 5 s: the draws' amber)
export function perfLevels(n, T = PERF_LEVELS) {
  const fps = !(n.fps > 0) ? 0 : n.fps < T.fps.coral ? 2 : n.fps < T.fps.amber ? 1 : 0;
  const q = n.level >= 3 || n.scale < T.scale.coral ? 2 : n.scale < 0.995 || (!n.pinned && n.level > 0) ? 1 : 0;
  const gpu = Number.isFinite(n.gpuMs) ? over(n.gpuMs, T.gpuMs) : 0;
  return [fps, fps, over(n.worst, T.worstMs), gpu, q, Math.max(over(n.draws, T.draws), n.pipeLate ? 1 : 0), over(n.tris, T.tris), over(n.mb, T.mb), 0];
}
// the colour's hysteresis: a row shows a new level only after the raw level has held it holdMs (pure state, no allocation)
export function createLevelHold(rows, holdMs = PERF_HUD.holdMs) {
  const shown = new Int8Array(rows).fill(-1), pend = new Int8Array(rows), since = new Float64Array(rows);
  return {
    step(now, raw) {
      for (let r = 0; r < rows; r++) {
        const v = raw[r] ?? 0;
        if (shown[r] < 0) { shown[r] = v; pend[r] = v; continue; }   // the first paint: as it is
        if (v === shown[r]) { pend[r] = v; continue; }
        if (v !== pend[r]) { pend[r] = v; since[r] = now; }
        if (now - since[r] >= holdMs) shown[r] = v;
      }
      return shown;
    },
  };
}
// a pipeline built after the load: the count held settleMs, then grew; amber for warnMs after each new one
export function createPipeWatch({ settleMs = PERF_LEVELS.pipeSettleMs, warnMs = PERF_LEVELS.pipeWarnMs } = {}) {
  let count = null, changed = 0, settled = false, warnUntil = -Infinity;
  return {
    feed(now, n) {
      if (count == null) { count = n; changed = now; return false; }
      if (n !== count) { if (settled && n > count) warnUntil = now + warnMs; count = n; changed = now; }
      else if (!settled && now - changed >= settleMs) settled = true;
      return now < warnUntil;
    },
    get settled() { return settled; },
  };
}
const big = (x) => (x >= 1e6 ? `${(x / 1e6).toFixed(1)}M` : x >= 1e4 ? `${Math.round(x / 1e3)}k` : String(Math.round(x)));
// the rows as [label, value, level]: pure (the tests read it). n: { fps, ms, worst, level, scale, draws, tris, pipes, mb, adapter,
// gpuMs, pinned, pipeLate }; levels: the shown levels by PERF_ROWS' order (after the hold), else the raw ones. An amber or coral value
// starts with "▲ "
export const MARK = '▲ ';
export function perfLines(n, levels = perfLevels(n)) {
  const value = { fps: String(Math.round(n.fps)), frame: `${n.ms.toFixed(1)} ms`, worst: `${n.worst.toFixed(1)} ms`,
    gpu: Number.isFinite(n.gpuMs) ? `${n.gpuMs.toFixed(1)} ms` : null, quality: `L${n.level} · ${n.scale.toFixed(2)}×`,
    draws: String(n.draws), tris: big(n.tris), memory: `${Math.round(n.mb)} MB`, device: n.adapter };
  const out = [];
  PERF_ROWS.forEach(([id, label], i) => { const v = value[id]; if (v == null) return; const lv = levels[i] ?? 0; out.push([label, lv > 0 ? MARK + v : v, lv]); });
  return out;
}

// read(): the live numbers (main.js), called only when the text is due, and only while the panel is open
export function createPerfHud({ read, quality = null, hz = PERF_HUD.hz, doc = globalThis.document, clock = () => performance.now() } = {}) {
  const el = doc.createElement('div'); el.className = 'lk-stats-body';
  const dl = doc.createElement('dl');
  dl.className = 'lk-stats-rows'; dl.dataset.perf = '';
  const every = 1000 / hz, CLS = ['', 'amber', 'coral'], cells = [];
  let on = false, meter = null, hold = null, pipes = null, due = 0, paints = 0, ticks = 0, costMs = 0, paintMs = 0, last = null;
  // the quality strip: Setup's three choices as round buttons in a radiogroup (arrows move and pick, Space or Enter picks, Tab reaches
  // the chosen one); a mouse press leaves the focus where it was, so Space stays the boat's
  const Q = { now: null, btns: [], chosen: null, nowText: null };
  if (quality) {
    const sec = doc.createElement('section'); sec.className = 'sq';
    const h = doc.createElement('h3'), cap = doc.createElement('span'), now = doc.createElement('b');
    cap.textContent = 'Quality'; now.setAttribute('role', 'status'); h.append(cap, now);
    const grp = doc.createElement('div'); grp.className = 'qs';
    grp.setAttribute('role', 'radiogroup'); grp.setAttribute('aria-label', 'Quality'); grp.setAttribute('data-own-keys', 'arrows Space Enter Home End');
    for (const [k, label] of QUALITY_CARDS) {
      const b = doc.createElement('button'); b.type = 'button'; b.className = 'qb'; b.dataset.q = k; b.tabIndex = -1;
      b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', 'false'); b.setAttribute('data-focus-global', '');
      const rb = doc.createElement('span'); rb.className = 'rb'; rb.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${QICON[k]}</svg>`;
      const nm = doc.createElement('span'); nm.className = 'nm'; nm.textContent = label;
      b.append(rb, nm);
      b.addEventListener('mousedown', (e) => e.preventDefault());
      b.addEventListener('click', (e) => { e.stopPropagation(); pick(k); if (e.detail > 0) b.blur?.(); });
      grp.appendChild(b); Q.btns.push(b);
    }
    grp.addEventListener('keydown', (e) => {
      const i = Q.btns.findIndex((b) => b === doc.activeElement), n = Q.btns.length;
      if (i < 0) return;
      const to = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.code];
      if (to != null) { const j = (to + n) % n; pick(QUALITY_CARDS[j][0]); Q.btns[j].focus?.(); }
      else if (e.code === 'Space' || e.code === 'Enter') pick(QUALITY_CARDS[i][0]);
      else return;
      e.preventDefault(); e.stopPropagation();
    });
    sec.append(h, grp); el.appendChild(sec); Q.now = now;
  }
  el.appendChild(dl);
  function paintQuality() {
    if (!quality) return;
    const k = quality.get?.() ?? null;
    if (k !== Q.chosen) {
      Q.chosen = k;
      for (const b of Q.btns) { const c = b.dataset.q === k; b.setAttribute('aria-checked', String(c)); b.tabIndex = c ? 0 : -1; }
      if (!Q.btns.some((b) => b.tabIndex === 0) && Q.btns[0]) Q.btns[0].tabIndex = 0;
    }
    const a = quality.now?.() ?? '', t = a ? `Now: ${a}` : '';
    if (t !== Q.nowText) { Q.nowText = t; Q.now.textContent = t; }
  }
  function pick(k) { quality?.set?.(k); paintQuality(); due = 0; }   // the "Now:" line follows at the next frame
  // a row each line: the label, and the value; built again only when the count changes (the GPU timer's row comes or goes)
  function rows(k) {
    if (cells.length === k) return;
    dl.textContent = ''; cells.length = 0;
    for (let r = 0; r < k; r++) {
      const dt = doc.createElement('dt'), dd = doc.createElement('dd'), v = doc.createElement('span');
      v.className = 'v'; dd.appendChild(v); dl.append(dt, dd); cells.push({ dt, dd, v });
    }
  }
  function paint(now) {
    const n = read(); const m = meter.read(now);
    n.fps = m.fps; n.ms = m.ms; n.worst = m.worst;
    n.pipeLate = pipes.feed(now, n.pipes);
    const lines = perfLines(n, hold.step(now, perfLevels(n)));
    rows(lines.length);
    for (let r = 0; r < lines.length; r++) {
      const [kt, vt, lv] = lines[r], c = cells[r], cl = CLS[lv];
      if (c.dt.textContent !== kt) { c.dt.textContent = kt; const g = PERF_GROUPS.includes(kt); c.dt.classList.toggle('gap', g); c.dd.classList.toggle('gap', g); }
      if (c.v.textContent !== vt) c.v.textContent = vt;
      if (c.v.dataset.level !== cl) { c.v.dataset.level = cl; c.v.classList.toggle('amber', cl === 'amber'); c.v.classList.toggle('coral', cl === 'coral'); }
    }
    paintQuality();
    last = lines; paints++;
  }
  return {
    el, rows: dl,
    // open: a fresh meter and hold (the numbers start from the open), the quality as saved now; closed: nothing runs
    show(s) {
      s = !!s;
      if (s === on) return;
      on = s;
      if (s) { meter = createFrameMeter(); hold = createLevelHold(PERF_ROWS.length); pipes = createPipeWatch(); due = 0; paintQuality(); }
      else meter = hold = pipes = null;
    },
    tick(now, dtMs) {
      if (!on) return;
      const t0 = clock();
      meter.feed(now, dtMs);
      if (now >= due) { const p0 = clock(); paint(now); paintMs += clock() - p0; due = now + every; }
      ticks++; costMs += clock() - t0;
    },
    get shown() { return on; },
    // the panel's own cost: the mean ms a frame while open (the meter) and a paint (the text); ticks counts the open frames only
    get state() { return { shown: on, paints, ticks, msPerTick: ticks ? costMs / ticks : 0, msPerPaint: paints ? paintMs / paints : 0, hz, lines: last ? last.map((l) => [...l]) : null, quality: quality ? { chosen: Q.chosen, now: Q.nowText } : null }; },
    dispose() { on = false; el.remove(); },
  };
}
