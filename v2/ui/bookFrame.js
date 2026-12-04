// The Logbook's frame: its size from the window, one page on a narrow screen (v2/ui/book.js re-exports it). Over the live lake it opens
// in Setup's place (ui/lakePage.js pagePlace), so the boat shows on the right; the Photobook sizes its own book to the same place
// (v2/ui/photobook.js photobookLayout).
export const BOOK = Object.freeze({ maxW: 760, maxH: 520, ratio: 760 / 520, wFrac: 0.7, hFrac: 0.8, oneBelowW: 720, oneBelowH: 480, oneMaxW: 680, oneMaxH: 520, tabW: 112, tabWOne: 92, minSpreadW: 680, minPlacedW: 360, minPlacedSpreadW: 620 });   // tabW, tabWOne: the level index tabs out of the fore-edge; under minSpreadW a page is too narrow for the log's five columns: one page

// ---- the layout: from the window, live ----
// narrow: the device's screen is a phone's (data-screen~=narrow); place: { x, right } (lakePage.js pagePlace) when the book opens over
// the live lake: its left edge, and the edge the book and its tabs keep within; a window too small to leave the lake its share (a
// page under minPlacedW) centres the book instead
export function bookLayout({ vw, vh, narrow = false, place = null } = {}) {
  const B = BOOK, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let one = narrow || vw < B.oneBelowW || vh < B.oneBelowH, s, W, H;
  const room = place && !narrow ? place.right - place.x : Infinity;   // the width the book and its tabs may take
  if (!one) {
    s = clamp(Math.min(vw / 1280, vh / 720), 0.86, 1);   // the type at 1 on a large window: the book is capped, its type with it
    W = Math.min(B.wFrac * vw, B.maxW * s, room - B.tabW * s); H = Math.min(B.hFrac * vh, B.maxH * s);
    if (W / H > B.ratio) W = H * B.ratio; else H = W / B.ratio;
    if (W < (place ? B.minPlacedSpreadW : B.minSpreadW)) one = true;
    else if (W < B.maxW * s) s = W / B.maxW;   // a book narrowed by its place keeps its full-size layout, its type a step smaller
  }
  if (one) {
    s = clamp(Math.min(vw / 860, vh / 520), 0.84, 1);
    const tab = B.tabWOne * s;
    const free = Math.min(vw - 24 - tab, B.oneMaxW);
    W = Math.max(240, room - tab >= B.minPlacedW ? Math.min(free, room - tab) : free); H = Math.max(220, Math.min(vh - 20, B.oneMaxH));
  }
  const tab = (one ? B.tabWOne : B.tabW) * s, total = W + tab;
  const placed = room < Infinity && total <= room + 1;
  const x = placed ? place.x : (vw - total) / 2;
  const y = Math.max(10, (vh - H) / 2);
  return { one, s: +s.toFixed(4), W: Math.round(W), H: Math.round(H), x: Math.round(Math.max(8, x)), y: Math.round(y) };
}
