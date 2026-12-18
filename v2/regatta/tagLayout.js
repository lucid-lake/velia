// Frame-local collision layout in CSS pixels. Plates have priority over the
// offscreen mark, which in turn has priority over ordinary world labels.
// Returned positions are scratch values, consumed before the next call.
export function createTagLayout() {
  const rects = [];
  let count = 0, width = 0, height = 0;
  const pos = { x: 0, y: 0 };
  function block(l, t, r, b) {
    const box = rects[count] ?? (rects[count] = {});
    box.l = l; box.t = t; box.r = r; box.b = b;
    count++;
  }
  function begin(w, h, band) {
    width = w; height = h; count = 0;
    block(-Infinity, -Infinity, Infinity, band);
  }
  function overlap(x, y, half, h) {
    for (let i = 0; i < count; i++) {
      const p = rects[i];
      if (x - half < p.r && x + half > p.l && y - h < p.b && y > p.t) return p;
    }
    return null;
  }
  function reserve(x, y, half, h) {
    block(x - half, y - h, x + half, y);
    pos.x = x; pos.y = y;
    return pos;
  }
  const clampX = (x, half) => Math.max(half + 4, Math.min(width - half - 4, x));
  // Centre anchor. Try below the obstruction, then above it if there is
  // a bottom control strip. Every move clears one obstacle permanently.
  function edge(px, py, w, h) {
    if (w + 8 > width || h + 8 > height) return null;
    const half = w / 2, x = clampX(px, half);
    const start = Math.max(h + 4, Math.min(height - 4, py + h / 2));
    for (let pass = 0; pass < 2; pass++) {
      let y = start;
      while (y >= h + 4 && y <= height - 4) {
        const p = overlap(x, y, half, h);
        if (!p) {
          reserve(x, y, half, h);
          pos.y -= h / 2;
          return pos;
        }
        y = pass ? p.t - 4 : p.b + h + 4;
      }
    }
    return null;
  }
  // Bottom anchor. Keep labels near the projected boat or buoy. Drop a
  // low-priority name rather than stacking it far away from its boat.
  function tag(px, py, w, h) {
    if (w + 8 > width) return null;
    const half = w / 2, start = clampX(px, half);
    let x = start, y = Math.min(py, height - 2);
    for (let k = 0; k < 5; k++) {
      const p = overlap(x, y, half, h);
      if (!p) return reserve(x, y, half, h);
      if (p === rects[0]) y = p.b + h + 2;
      else if (k === 1 && p.r + w + 6 <= width) x = p.r + half + 2;
      else if (k === 2 && p.b + h + 4 <= height) { x = start; y = p.b + h + 2; }
      else y = p.t - 2;
      if (y > height) break;
    }
    return null;
  }
  return { begin, block, tag, edge };
}
