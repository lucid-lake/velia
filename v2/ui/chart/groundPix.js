// The shipped ground's own pixels (a phone, or a desktop before its live bake: the WebP and the sheets, as drawn, hillshade and all).
// A name's ink and its ground are judged on them: the coarse height field there lacks the relief. Each image is read once, at up to
// 1024 px wide. createGroundPix({ canvas2d, img, sheetOf, onRead }) → { rgb(x, z), lum(x, z) } (null where no loaded image covers the spot).
import { GROUND, SHEETS } from './ground.js';

// relative luminance by lookup (ground.js relLum, without three pow calls a read)
const LIN = Float64Array.from({ length: 256 }, (_, i) => { const u = i / 255; return u <= 0.04045 ? u / 12.92 : ((u + 0.055) / 1.055) ** 2.4; });
const lumOf = (c) => 0.2126 * LIN[c[0]] + 0.7152 * LIN[c[1]] + 0.0722 * LIN[c[2]];

const SHEET_LIST = Object.freeze(Object.values(SHEETS).reverse());   // the last sheet drawn first

export function createGroundPix({ canvas2d, img, sheetOf, onRead = () => {} }) {
  const cache = new WeakMap();
  function pixOf(im) {
    if (cache.has(im)) return cache.get(im);
    let p = null;
    try {
      const k = Math.min(1, 1024 / im.naturalWidth), pw = Math.max(1, Math.round(im.naturalWidth * k)), ph = Math.max(1, Math.round(im.naturalHeight * k)), c = canvas2d(pw, ph), g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(im, 0, 0, pw, ph);
      p = { w: pw, h: ph, d: g.getImageData(0, 0, pw, ph).data };
    } catch { p = null; }
    cache.set(im, p); onRead();
    return p;
  }
  const at = (im, B, x, z) => {
    if (x < B.x0 || x >= B.x1 || z < B.z0 || z >= B.z1) return null;
    const p = pixOf(im);
    if (!p) return null;
    const i = (Math.floor(((z - B.z0) / (B.z1 - B.z0)) * p.h) * p.w + Math.floor(((x - B.x0) / (B.x1 - B.x0)) * p.w)) * 4;
    return p.d[i + 3] < 200 ? null : [p.d[i], p.d[i + 1], p.d[i + 2]];
  };
  // the bay's ground over the sheets, the last sheet over the first (the draw order)
  const rgb = typeof Image === 'undefined' ? () => null : (x, z) => {
    const im = img();
    if (im?.complete && im.naturalWidth) { const c = at(im, GROUND.box, x, z); if (c) return c; }
    for (const S of SHEET_LIST) { if (x < S.box.x0 || x >= S.box.x1 || z < S.box.z0 || z >= S.box.z1) continue; const sh = sheetOf(S.id); if (sh) { const c = at(sh, S.box, x, z); if (c) return c; } }
    return null;
  };
  return { rgb, lum: (x, z) => { const c = rgb(x, z); return c ? lumOf(c) : null; } };
}
