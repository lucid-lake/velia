// The chart's cached layer while the view moves a little at a time (following the boat): one policy for when to redraw, when to lay
// the names out again, and how far to slide what was last drawn.
//
// A follow moves the view by a fraction of a pixel a frame (6 kn at 3.2 m/px is about 1 px a second). Between redraws the chart's
// canvas (and the wind streaks' canvas over it) slides by the view's offset from the drawn view: a compositor translate, no 2D work,
// so the map moves smoothly at the display's rate. A redraw comes when that offset, or the mark's own motion on screen (the boat
// when the view stands still), passes a pixel's fraction, at most `maxHz` times a second, and at least `floorHz` times while a mark
// is there (her track, the route and the wind's numbers come in at that rate). The names keep their layout and slide with the map
// until the view has moved `layoutPx` from where they were laid out, at most `layoutHz` times a second.
//   const f = createFollow();
//   f.drawDue(view, mark, t)  → bool: redraw now (view { cx, cz, mpp }; mark { x, z, heading } | null; t ms, the frame's time)
//   f.drew(view, mark, t)        a redraw happened for this view and mark
//   f.offset(view) → [dx, dy] | null   css px the view has moved since the last redraw (null: another zoom, or none yet)
//   f.drawn                      the view of the last redraw ({ cx, cz, mpp } | null): what the slid layer shows
//   f.layoutDue(view, t) → bool   the names' layout is old enough and far enough away to be laid out again
//   f.laidOut(view, t)            the names were laid out for this view
//   f.shift(view) → [dx, dy]      css px the view has moved since the names were laid out ([0, 0] at another zoom)
export const FOLLOW = Object.freeze({
  drawPx: 0.5,      // the view's offset, or the mark's motion on screen, that asks for a redraw (css px)
  turnRad: 0.02,    // the mark's turn that asks for a redraw (about 1.1°)
  maxHz: 10,        // redraws a second at most, for motion alone
  floorHz: 4,       // redraws a second at least while a mark is drawn
  layoutPx: 24,     // the view's move that lays the names out again (css px)
  layoutHz: 2,      // layouts a second at most while following
});

const moved = (a, b) => (a && b && a.mpp === b.mpp ? [(b.cx - a.cx) / b.mpp, (b.cz - a.cz) / b.mpp] : null);

export function createFollow(o = FOLLOW) {
  let drawn = null, drawnAt = -Infinity, mark = null, laid = null, laidAt = -Infinity;
  return {
    drawDue(v, m, t) {
      const since = t - drawnAt;
      if (since < 1000 / o.maxHz) return false;
      const d = moved(drawn, v);
      if (!d) return true;
      if (Math.hypot(d[0], d[1]) >= o.drawPx) return true;
      if (!m !== !mark) return true;
      if (m) {
        // the mark's motion on screen: its world motion less the view's
        const sx = (m.x - mark.x) / v.mpp - d[0], sy = (m.z - mark.z) / v.mpp - d[1];
        if (Math.hypot(sx, sy) >= o.drawPx || Math.abs((m.heading ?? 0) - mark.heading) >= o.turnRad) return true;
        if (since >= 1000 / o.floorHz) return true;
      }
      return false;
    },
    drew(v, m, t) { drawn = { cx: v.cx, cz: v.cz, mpp: v.mpp }; drawnAt = t; mark = m ? { x: m.x, z: m.z, heading: m.heading ?? 0 } : null; },
    offset: (v) => moved(drawn, v),
    get drawn() { return drawn; },
    layoutDue(v, t) {
      const d = moved(laid, v);
      return !d || (t - laidAt >= 1000 / o.layoutHz && Math.hypot(d[0], d[1]) >= o.layoutPx);
    },
    laidOut(v, t) { laid = { cx: v.cx, cz: v.cz, mpp: v.mpp }; laidAt = t; },
    shift: (v) => moved(laid, v) ?? [0, 0],
  };
}

// the drawn layer slid: each canvas of canvases() moved by -d css px (d: the view's offset from the drawn view, follow.offset; null or
// under 0.01 px: in place); returns true when it set a new slide (a compositor translate: no 2D work)
export function createSlide(canvases) {
  let was = '';
  return (d) => {
    const k = d && (Math.abs(d[0]) > 0.01 || Math.abs(d[1]) > 0.01) ? `translate(${(-d[0]).toFixed(2)}px, ${(-d[1]).toFixed(2)}px)` : '';
    if (k === was) return false;
    was = k;
    for (const c of canvases()) if (c) c.style.transform = k;
    return !!k;
  };
}
// the host's size, read only after it changed (a ResizeObserver; without one, at every ask): a size read in a frame whose page changed
// its DOM lays the whole page out there and then. fresh(): the last read still holds; read(): it was read; stale(): read again
export function watchSize(el) {
  let fresh = false;
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { fresh = false; }) : null;
  ro?.observe(el);
  return { fresh: () => fresh && !!ro, read() { fresh = true; }, stale() { fresh = false; }, stop: () => ro?.disconnect() };
}
// the p-th quantile of a list of numbers (0 when empty)
export const pctOf = (l, p) => { const a = [...l].sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0; };
