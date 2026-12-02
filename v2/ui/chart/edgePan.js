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
