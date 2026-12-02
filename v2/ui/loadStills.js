// The loading page's stills: real engine frames (brand/stills/load-<id>-{960,1280,1920}.webp, captured headless with no
// HUD). Only the stills that meet the wallpaper bar are in the turn (the glass boat, Emerald Bay, the fireworks, Tessie at last light, the Milky Way, the double rainbow); the other files stay in
// brand/stills but out of the turn and out of the build (v2/vite.config.js copies only LOAD_STILLS). One still per load: the
// first-paint script in index.html (tools/loading_shell.py V2_STILL_JS) reads the id this module saved on the visit before and
// preloads only that one; a first visit gets the glass boat. A slow load (still running after
// ROTATE.afterMs) brings in the others and cross-fades every ROTATE.everyMs; a fast load never fetches them. Save-Data or a
// slow link keeps the one still. A phone shows the glass boat alone (src/core/features.js loadStillFireworks: off on a phone).
//   stillsFor({ fireworks })             the ids this device shows, in turn
//   nextAfter(id, list)                  the still for the next visit
//   rotationFrom(id, list)               the others, in turn after id (what a slow load cross-fades through)
//   rotates({ saveData, effectiveType, reducedMotion, automated })   may a slow load rotate at all
//   installLoadStills({ root, store, fireworks, … })   the page: saves the next visit's still, rotates on a slow load
// only the stills at the wallpaper bar (2026-12-02), in turn: the glass boat, Emerald Bay from above, the fireworks, Tessie at last light, the Milky Way, the double rainbow.
// Adding a still: its three webp files in brand/stills, then one id here and in tools/loading_shell.py (STILL_IDS).
export const LOAD_STILLS = Object.freeze(['glassboat', 'emerald', 'fireworks', 'tessie', 'milkyway', 'rainbow']);
export const PHONE_STILLS = Object.freeze(['glassboat']);   // a phone: the glass boat alone
export const FIRST_STILL = 'glassboat';
export const STILLS_KEY = 'velia.stills.v1';   // { next: id }: the still the next visit paints first
export const ROTATE = Object.freeze({ afterMs: 6000, everyMs: 8000, fadeMs: 1200 });
export const stillSrc = (id, w = 1920) => `/brand/stills/load-${id}-${w}.webp`;
export const stillSrcset = (id) => [960, 1280, 1920].map((w) => `${stillSrc(id, w)} ${w}w`).join(', ');

export function stillsFor({ fireworks = true } = {}) {
  return fireworks ? LOAD_STILLS.slice() : LOAD_STILLS.filter((id) => PHONE_STILLS.includes(id));
}

export function nextAfter(id, list) {
  const i = list.indexOf(id);
  return list[(i + 1) % list.length] ?? FIRST_STILL;   // an id this device does not show (a phone after a desktop's save): from the start
}

export function rotationFrom(id, list) {
  const i = list.indexOf(id);
  if (i < 0) return list.slice();
  return [...list.slice(i + 1), ...list.slice(0, i)];
}

export function rotates({ saveData = false, effectiveType = '', reducedMotion = false, automated = false } = {}) {
  return !saveData && !/(^|-)2g$|^3g$/.test(effectiveType) && !reducedMotion && !automated;
}

// the place caption of a still: the shell's .lk-plabel carries data-places = { id: [name, coords] } (tools/loading_shell.py
// still_places, from the lake descriptor's stillPlaces); a still with no entry leaves the caption as it is
export function placeFor(root, id) {
  try {
    const m = JSON.parse(root?.querySelector?.('.lk-plabel')?.dataset?.places || '{}')[id];
    return Array.isArray(m) ? { name: m[0], coords: m[1] } : null;
  } catch { return null; }
}
export function showPlace(root, id) {
  const label = root?.querySelector?.('.lk-plabel'), p = placeFor(root, id);
  if (!label || !p) return false;
  const b = label.querySelector('b'), span = label.querySelector('span');
  if (b) b.textContent = p.name;
  if (span) span.textContent = p.coords;
  return true;
}

// the still on screen now: the first-paint script's pick (data-still on <html>), the glass boat without it
export function currentStill(doc) {
  const id = doc?.documentElement?.dataset?.still;
  return LOAD_STILLS.includes(id) ? id : FIRST_STILL;
}

export function installLoadStills({ root, doc = globalThis.document, store = null, fireworks = true, automated = false,
  conn = globalThis.navigator?.connection, reducedMotion = false, clock = (f, ms) => setTimeout(f, ms), unclock = (id) => clearTimeout(id),
  loading = () => !['home', 'out', 'gone', 'fail'].includes(root?.dataset?.state) && root?.dataset?.reelEnd !== 'live' } = {}) {
  if (!root || !doc) return null;
  const list = stillsFor({ fireworks });
  let cur = currentStill(doc);
  // a phone that was handed the fireworks (a save from a forced profile): the next in its own turn
  if (!list.includes(cur)) cur = FIRST_STILL;
  // the next visit's still; an automated browser (the goldens, the page tests) keeps the first, so its frames stay the same
  if (!automated) { try { store?.setItem(STILLS_KEY, JSON.stringify({ next: nextAfter(cur, list) })); } catch { /* no storage: the glass boat next time */ } }
  const bg = root.querySelector('.lk-bg');
  const first = bg?.querySelector('.lk-still');
  if (first) first.dataset.still = cur;
  const timers = [];
  let disposed = false, shown = first, z = 1;
  const after = (ms, f) => { const id = clock(f, ms); timers.push(id); return id; };
  const ok = rotates({ saveData: !!conn?.saveData, effectiveType: conn?.effectiveType ?? '', reducedMotion, automated });
  const rest = ok && bg && first ? rotationFrom(cur, list) : [];
  const imgs = [];
  let k = 0;
  const turn = () => {
    if (disposed || !loading()) return;
    const img = imgs[k % imgs.length]; k += 1;
    if (img.complete === false || !img.naturalWidth) { after(ROTATE.everyMs, turn); return; }   // not here yet: try again next turn
    const prev = shown;
    z += 1; img.style.zIndex = String(z);
    img.classList.add('on');
    shown = img;
    showPlace(root, img.dataset.still);   // the caption follows the picture
    after(ROTATE.fadeMs + 100, () => { if (prev && prev !== shown) prev.classList.remove('on'); });
    after(ROTATE.everyMs, turn);
  };
  if (rest.length) {
    after(ROTATE.afterMs, () => {
      if (disposed || !loading()) return;
      for (const id of [...rest, cur]) {   // the first still comes back at the end of the turn
        let img;
        if (id === cur) img = first;
        else {
          img = doc.createElement('img');
          img.className = 'lk-still'; img.alt = ''; img.dataset.still = id; img.decoding = 'async';
          img.setAttribute('sizes', first.getAttribute('sizes') ?? '100vw');
          img.setAttribute('srcset', stillSrcset(id)); img.src = stillSrc(id);
          bg.appendChild(img);
        }
        img.style.transition = `opacity ${ROTATE.fadeMs / 1000}s ease`;
        imgs.push(img);
      }
      first.style.zIndex = '1';
      after(ROTATE.everyMs - ROTATE.afterMs > 0 ? ROTATE.everyMs - ROTATE.afterMs : 0, turn);
    });
  }
  return {
    list, current: cur, rotating: rest.length > 0,
    get shown() { return shown; },
    gone() { disposed = true; for (const id of timers) unclock(id); },
  };
}
