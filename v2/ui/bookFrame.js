// The book's frame (the Logbook's and the Album's): its size from the window, one page on a narrow screen. Split from book.js so the Album's
// chunk takes the frame without the Logbook's records (v2/ui/album.js, v2/ui/book.js).
export const BOOK = Object.freeze({ maxW: 760, maxH: 520, ratio: 760 / 520, wFrac: 0.7, hFrac: 0.8, oneBelowW: 720, oneBelowH: 480, oneMaxW: 680, oneMaxH: 520, tabW: 112, tabWOne: 92, minSpreadW: 680 });   // tabW, tabWOne: the level index tabs out of the fore-edge; under minSpreadW a page is too narrow for the log's five columns: one page

// ---- the layout: from the window, live ----
// narrow: the device's screen is a phone's (data-screen~=narrow); menuRight: the Menu card's right edge when the book opens over it
export function bookLayout({ vw, vh, narrow = false, menuRight = null } = {}) {
  const B = BOOK, clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  let one = narrow || vw < B.oneBelowW || vh < B.oneBelowH, s, W, H;
  if (!one) {
    s = clamp(Math.min(vw / 1280, vh / 720), 0.86, 1);   // the type at 1 on a large window: the book is capped, its type with it
    W = Math.min(B.wFrac * vw, B.maxW * s); H = Math.min(B.hFrac * vh, B.maxH * s);
    if (W / H > B.ratio) W = H * B.ratio; else H = W / B.ratio;
    if (W < B.minSpreadW) one = true;
  }
  if (one) {
    s = clamp(Math.min(vw / 860, vh / 520), 0.84, 1);
    const tab = B.tabWOne * s;
    W = Math.max(240, Math.min(vw - 24 - tab, B.oneMaxW)); H = Math.max(220, Math.min(vh - 20, B.oneMaxH));
  }
  const tab = (one ? B.tabWOne : B.tabW) * s, total = W + tab;
  let x = (vw - total) / 2;
  if (menuRight != null && !one) { const room = vw - menuRight - 16 - 16; if (room >= total) x = menuRight + 16 + (room - total) / 2; }
  const y = Math.max(10, (vh - H) / 2);
  return { one, s: +s.toFixed(4), W: Math.round(W), H: Math.round(H), x: Math.round(Math.max(8, x)), y: Math.round(y) };
}
