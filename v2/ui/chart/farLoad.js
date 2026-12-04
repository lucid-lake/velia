// The far ground's loading for the live chart: fetched after the first paint when the page is idle (never when the view first rests past
// the extent), the small copy first and the full one after it, each decoded off the frame before it is drawn and faded in over 0.6 s so
// zooming out to the whole lake has no wait and no hard pop. The small copy (the lake grid at 128 m, about 10 kB) stands under the full
// one until that has faded in. A page on Save-Data or a 2g link keeps the small copy alone (thrifty).
//   const fl = createFarLoad({ tier, urls: { full, mid, lite }, seamUrls, now, reduced, changed })
//   fl.idle(drawn, busy)    each frame: after the first draw and PREFETCH ms, when nothing glides, asks once
//   fl.ask({ urgent })      start the loads now (urgent: the small and the full copy together); idempotent
//   fl.wide() / fl.low()    the tier's image / the small stand-in, once decoded; fl.seams() → [[side, image]]
//   fl.fade(im)             0..1 for an adopted image (1 under reduced motion); fl.fading(); fl.key() the ground cache's part
//   fl.adopt(im), fl.ready(im)   another image (the north sheet) that fades in and is drawn once decoded
export const FAR_LOAD = Object.freeze({ fadeMs: 600, prefetchMs: 1200, steps: 6 });
export function thriftyNet(nav = globalThis.navigator) {
  const c = nav?.connection;
  return !!c && (c.saveData === true || /(^|-)2g$/.test(String(c.effectiveType ?? '')));
}
export function createFarLoad({ tier = 'full', urls, seamUrls = null, now = () => performance.now(), reduced = () => false, changed = () => {}, makeImage = () => new Image() } = {}) {
  const at = new Map();   // image → when it could first be drawn (decoded)
  let lowIm = null, wideIm = null, until = 0, asked = false, urgent = false, firstDraw = -1, loadedFull = false;
  const seam = {};
  const adopt = (im) => {
    if (!im || at.has(im)) return;
    const go = () => { at.set(im, now()); until = Math.max(until, now() + FAR_LOAD.fadeMs); changed(); };
    const done = () => { try { const d = im.decode?.(); if (d?.then) d.then(go, go); else go(); } catch { go(); } };
    if (im.complete && im.naturalWidth) done(); else im.onload = done;
  };
  const load = (url, after = null) => { const im = makeImage(); im.decoding = 'async'; im.src = url; adopt(im); if (after) im.addEventListener?.('load', after); return im; };
  const full = () => {
    if (loadedFull) return; loadedFull = true;
    wideIm = load(urls[tier]);
    if (tier !== 'lite' && seamUrls) for (const s of Object.keys(seamUrls)) seam[s] = load(seamUrls[s]);
  };
  const ready = (im) => !!im && at.has(im);
  const api = {
    ask({ urgent: u = false } = {}) {
      if (asked) return; asked = true; urgent = u;
      if (tier === 'lite') { full(); return; }
      lowIm = load(urls.lite);
      if (u) full(); else lowIm.addEventListener?.('load', full);
    },
    idle(drawn, busy = false) {
      if (asked || !drawn) return;
      if (firstDraw < 0) firstDraw = now();
      if (!busy && now() - firstDraw >= FAR_LOAD.prefetchMs) api.ask();
    },
    get asked() { return asked; },
    get urgent() { return urgent; },
    wide: () => (ready(wideIm) ? wideIm : null),
    low: () => (tier !== 'lite' && ready(lowIm) ? lowIm : null),
    seams: () => Object.entries(seam).filter(([, im]) => ready(im)),
    adopt, ready,
    fade: (im) => (reduced() || !ready(im) ? (ready(im) ? 1 : 0) : Math.min(1, Math.max(0, (now() - at.get(im)) / FAR_LOAD.fadeMs))),
    fading: () => !reduced() && now() < until,
    key() { let k = ''; for (const im of at.keys()) k += Math.round(api.fade(im) * FAR_LOAD.steps); return k; },
    state() { return { tier, asked, urgent, low: ready(lowIm), wide: ready(wideIm), fade: wideIm ? +api.fade(wideIm).toFixed(2) : 0 }; },
  };
  return api;
}
