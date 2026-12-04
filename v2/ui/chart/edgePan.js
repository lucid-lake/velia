// The map moves when the pointer rests at its edge (edge pan, a strategy game's map in a browser window): a mouse or trackpad on a
// desktop only (src/core/features.js chartEdgePan; a finger has no hover). The rules, for a page that is not fullscreen and has no
// pointer lock, so the pointer can leave the window at any edge:
//   band     a 32 px band inside each edge of the free map; deeper is faster (30 % of full speed at the band's inner line, full at the
//            edge, linear), the corners combine
//   armed    after the pointer has moved 6 px on the map (or crossed its middle) since it came onto the map or last pressed: a menu
//            opened with the pointer resting at an edge, or a click on a pin near the edge, does not scroll until the hand moves again
//   delay    0.15 s in a band before it moves, then a 0.25 s ramp to full speed (900 px/s at the edge): a pointer passing through a band
//            on its way to a control moves nothing
//   resting  the frame loop steps it every frame, so a pointer that stops in a band keeps the map moving (no pointermove needed)
//   outside  a pointer that leaves the window past an edge of the map (leaveSide: the band it left through, else the nearest edge
//            within 120 px for a fast flick) keeps the map moving that way at full depth, until it comes back into the window
//   stops    the pointer comes back in anywhere or onto a control, a card or the panel; a button is held (a drag); a press; Esc; the
//            window loses focus or is hidden; the map can move no further
//   west     the panel is always open, so the map's west edge is the panel's right edge (the chart's left inset): its band starts
//            there and runs 32 px into the map; over the panel the pointer is off the map (the window's left edge is the panel's, so
//            leaving there pans nothing)
// Pure, no DOM: createEdgePan().step(dt, input) → { vx, vy, dir } in px/s (the map's content moves the other way); edgeVector(...) the
// zone; leaveSide(...) the side a pointer left the window by. v2/tests/edge-pan.test.mjs reads them; liveChart.js steps it each frame.
export const EDGE = Object.freeze({ bandPx: 32, delayS: 0.15, rampS: 0.25, maxPxS: 900, minFrac: 0.3, armPx: 6, flickPx: 120 });

const DIRS = { '0,-1': 'n', '1,-1': 'ne', '1,0': 'e', '1,1': 'se', '0,1': 's', '-1,1': 'sw', '-1,0': 'w', '-1,-1': 'nw' };
const depthIn = (d, band) => Math.min(1, Math.max(0, (band - d) / band));   // d: px from the edge
const roomy = (w, h, left, band) => w - left > 2 * band && h > 2 * band;

// the zone at (x, y) px in a map w px wide and h px tall whose free part starts at left (the panel's edge): dx, dy in −1 … 1 (the depth
// into the band, signed: −1 the west or north edge), dir 'n' … 'nw' or null, mid: the pointer is on the free map's middle (outside every band)
export function edgeVector(x, y, { w, h, left = 0, band = EDGE.bandPx } = {}) {
  if (!roomy(w, h, left, band) || !Number.isFinite(x) || !Number.isFinite(y) || x < left) return { dx: 0, dy: 0, dir: null, mid: false };
  const l = x < left + band ? depthIn(x - left, band) : 0;
  const r = x > w - band ? depthIn(w - x, band) : 0, t = y < band ? depthIn(y, band) : 0, b = y > h - band ? depthIn(h - y, band) : 0;
  const dx = r - l, dy = b - t;
  return { dx, dy, dir: DIRS[`${Math.sign(dx)},${Math.sign(dy)}`] ?? null, mid: !dx && !dy && x >= left + band && x <= w - band && y >= band && y <= h - band };
}

// the side a pointer left the window by, from its last point on the map (x, y px): { sx, sy } in −1, 0, 1, or null (it left from the
// middle, far from every edge). The bands it was in win; else the nearest edge within flick px (a fast hand skips the band between moves)
export function leaveSide(x, y, { w, h, left = 0, band = EDGE.bandPx, flick = EDGE.flickPx } = {}) {
  if (!roomy(w, h, left, band) || !Number.isFinite(x) || !Number.isFinite(y) || x < left) return null;
  let sx = x <= left + band ? -1 : x >= w - band ? 1 : 0, sy = y <= band ? -1 : y >= h - band ? 1 : 0;
  if (!sx && !sy) {
    const d = [[x - left, -1, 0], [w - x, 1, 0], [y, 0, -1], [h - y, 0, 1]].sort((a, b) => a[0] - b[0])[0];
    if (d[0] > flick) return null;
    [, sx, sy] = d;
  }
  return { sx, sy };
}

// the speed for one axis: a floor at the band's inner line rising to full at the edge, times the ramp after the delay
const speed = (d, ramp, max, floor) => (d ? Math.sign(d) * (floor + (1 - floor) * Math.abs(d)) * ramp * max : 0);

export function createEdgePan({ band = EDGE.bandPx, delayS = EDGE.delayS, rampS = EDGE.rampS, maxPxS = EDGE.maxPxS, minFrac = EDGE.minFrac, armPx = EDGE.armPx } = {}) {
  let armed = false, dwell = 0, anchor = null;   // anchor: where the pointer came onto the map or last pressed (it arms 6 px from there)
  const rest = { vx: 0, vy: 0, dir: null };
  const off = () => { armed = false; dwell = 0; anchor = null; return rest; };
  const run = (dx, dy, dir, dt) => {
    if (!dir) { dwell = 0; return rest; }
    dwell += Math.max(0, dt);
    if (dwell < delayS) return rest;
    const ramp = rampS > 0 ? Math.min(1, (dwell - delayS) / rampS) : 1;
    return { vx: speed(dx, ramp, maxPxS, minFrac), vy: speed(dy, ramp, maxPxS, minFrac), dir };
  };
  return {
    get armed() { return armed; },
    get dwell() { return dwell; },
    reset() { off(); },
    // input: { x, y } px on the map (null: the pointer is not on it), out: { sx, sy } (the pointer left the window past that side; x, y
    // null then), w, h, left (the panel's edge: the free map's west edge), held (a button down: a drag or a pinch), on (the policy, the
    // chart shown, the window focused)
    step(dt, { x = null, y = null, out = null, w = 0, h = 0, left = 0, held = false, on = true } = {}) {
      if (!on || held) return off();   // a press (a click on a pin near the edge, a drag ending there): it arms again on the next move
      if (out && (out.sx || out.sy)) {
        if (!roomy(w, h, left, band)) return off();
        armed = true; anchor = null;   // leaving the window is a move
        return run(out.sx, out.sy, DIRS[`${Math.sign(out.sx)},${Math.sign(out.sy)}`], dt);
      }
      if (x == null || y == null) return off();
      const z = edgeVector(x, y, { w, h, left, band });
      if (!armed) {
        if (!anchor) anchor = { x, y };
        if (z.mid || Math.hypot(x - anchor.x, y - anchor.y) >= armPx) armed = true;
      }
      if (!armed) { dwell = 0; return rest; }
      return run(z.dx, z.dy, z.dir, dt);
    },
  };
}

// the cursor while the map moves: a small chevron toward the edge (the chart's cream on a navy outline), its hot spot at the centre
export function edgeCursor(dir) {
  const deg = { n: 0, ne: 45, e: 90, se: 135, s: 180, sw: 225, w: 270, nw: 315 }[dir];
  if (deg == null) return '';
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='24' height='24' viewBox='0 0 24 24'><g transform='rotate(${deg} 12 12)' fill='none' stroke-linecap='round' stroke-linejoin='round'><path d='M6 14l6-6 6 6' stroke='rgb(28,35,64)' stroke-width='5'/><path d='M6 14l6-6 6 6' stroke='rgb(239,230,210)' stroke-width='2.2'/></g></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") 12 12, ${dir}-resize`;
}

// The keys move the map as the edge does (owner, 2026-12-01): W A S D or the arrows, held, while the map screen is open (the menu's chart,
// the entrance's). The edge's feel: a start at its floor (30 % of full), a 0.25 s ramp to full (900 px/s), no delay (a key is meant);
// two keys a diagonal at the same speed; it stops on the key's release, Esc, the window's blur or the map closing (clear()).
// Pure, no DOM: createKeyPan().down(code) / up(code) / clear(), step(dt, { on }) → { vx, vy, dir } in px/s (the content moves the other way).
export const KEY_PAN = Object.freeze({ KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] });
// + and − zoom the map a step (in, out), on the same map layer as the pan keys: they work the moment the map is open, no click on it first
export const KEY_ZOOM = Object.freeze({ Equal: 1, NumpadAdd: 1, Minus: -1, NumpadSubtract: -1 });
export function createKeyPan({ rampS = EDGE.rampS, maxPxS = EDGE.maxPxS, minFrac = EDGE.minFrac } = {}) {
  const held = new Set();
  let t = 0;
  const rest = { vx: 0, vy: 0, dir: null };
  return {
    get held() { return [...held]; },
    down(code) { if (!KEY_PAN[code]) return false; held.add(code); return true; },
    up(code) { held.delete(code); if (!held.size) t = 0; },
    clear() { held.clear(); t = 0; },
    step(dt, { on = true } = {}) {
      if (!on || !held.size) { t = 0; return rest; }
      let dx = 0, dy = 0;
      for (const c of held) { dx += KEY_PAN[c][0]; dy += KEY_PAN[c][1]; }
      dx = Math.sign(dx); dy = Math.sign(dy);
      if (!dx && !dy) return rest;   // opposite keys cancel
      t += Math.max(0, dt);
      const k = (minFrac + (1 - minFrac) * (rampS > 0 ? Math.min(1, t / rampS) : 1)) * maxPxS / Math.hypot(dx, dy);
      return { vx: dx * k, vy: dy * k, dir: DIRS[`${dx},${dy}`] };
    },
  };
}
// the window's capture-phase handlers for a key pan (one key map a screen): while on(), a pan key goes to the map alone (its default and
// every later listener stopped: the boat's helm and sheets, Tessie's swim), and with zoom(dir) + − zoom it (KEY_ZOOM); a key typed into a
// field, a chord (Ctrl, Cmd, Alt) and every other key pass; a release always passes (a key held before the map opened lets go honestly);
// Esc stops the pan
export function keyPanHandlers(pan, on, { moved = null, zoom = null } = {}) {
  const typing = (e) => /^(INPUT|SELECT|TEXTAREA)$/.test(e.target?.tagName ?? '') || !!e.target?.isContentEditable || !!e.target?.closest?.('[role=radiogroup]');   // a radiogroup (the layers switch) keeps its own arrows
  // wants(e): this key is the map's: a pan key while the map is on, and the release of one held, so no release is swallowed and no key sticks
  const mine = (code) => !!KEY_PAN[code] || (!!zoom && !!KEY_ZOOM[code]);
  const wants = (e) => e.type === 'keyup' ? pan.held.includes(e.code) : mine(e.code) && on() && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e);
  return {
    wants,
    down(e) {
      if (e.code === 'Escape') { pan.clear(); return; }
      if (!on() || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
      if (zoom && KEY_ZOOM[e.code]) { e.preventDefault(); e.stopImmediatePropagation(); zoom(KEY_ZOOM[e.code]); moved?.(); return; }
      if (!pan.down(e.code)) return;
      e.preventDefault(); e.stopImmediatePropagation(); moved?.();
    },
    up(e) { pan.up(e.code); },
  };
}
// the map's keys on the page: with the page's focus stack (src/ui/focusStack.js) a 'map' layer, present while on(): it declares
// W A S D, the arrows and (with zoom) + −; own(t) (the map element) keeps the keys it does not declare (its Tab walk, Enter); ctl.onEsc,
// when set, takes Esc first (the map's own card or popover). A layer above it (the book) takes these keys instead. Without a stack: the
// window's capture listeners above. → { wants(e), detach(), onEsc }
export function attachKeyPan(pan, on, { moved = null, focus = null, own = null, win = globalThis, zoom = null } = {}) {
  const h = keyPanHandlers(pan, on, { moved, zoom });
  const ctl = { wants: h.wants, onEsc: null, detach: null };
  if (focus) {
    const layer = focus.add({
      id: 'map', active: on, keys: [...Object.keys(KEY_PAN), ...(zoom ? Object.keys(KEY_ZOOM) : [])],
      onKey: (e) => {
        if (zoom && KEY_ZOOM[e.code]) { e.preventDefault?.(); zoom(KEY_ZOOM[e.code]); moved?.(); return; }
        if (!pan.down(e.code)) return false; e.preventDefault?.(); moved?.();
      },
      onKeyUp: (e) => pan.up(e.code), release: () => pan.clear(),
      onEsc: () => !!ctl.onEsc?.(),
      ownTarget: own,
    });
    ctl.detach = () => layer.remove();
  } else {
    win?.addEventListener?.('keydown', h.down, true); win?.addEventListener?.('keyup', h.up, true);
    ctl.detach = () => { win?.removeEventListener?.('keydown', h.down, true); win?.removeEventListener?.('keyup', h.up, true); };
  }
  return ctl;
}
