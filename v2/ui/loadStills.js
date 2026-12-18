// The loading page's stills: real engine frames (brand/stills/load-<id>-{960,1280,1920}.webp, captured headless with no
// HUD). Only the stills that meet the wallpaper bar are in the turn (the glass boat, Emerald Bay, the fireworks, Tessie at last light, the Milky Way, the double rainbow,
// one signature for each of the other five starts: Off Ski Run, Lakeside Marina, Zephyr Cove, Sand Harbor, Off Tahoe City, the two glider
// pictures over Zephyr Cove, the paraglider over the sun off Ski Run and the sailplane's cockpit above Emerald Bay, desktop only); the other files stay in
// brand/stills but out of the turn (a stillRows row with load: false, such as the kayakers, is a Photobook print only; v2/vite.config.js copies
// the files of LOAD_STILLS and of every stillRows row, nothing else). One still per load, picked by
// the first-paint script in index.html (tools/loading_shell.py V2_STILL_JS; pickStill below is the same rule, and a test runs the
// script against it) and preloaded alone:
//   a load that carries a start (the far-start reload's velia.pickOnLoad, or ?birth=) shows that start's signature still
//   the first load of a browser session shows any still the device may show, at random
//   a later plain load (F5, a duplicated tab) shows the saved birthplace's signature
//   a start with no signature of its own, and a Tessie dive-in on a phone, show the glass boat
// A phone shows only the stills marked for phones (the glass boat and the daytime and dusk signatures, at 960 or 1280); Save-Data or a 2g/3g link keeps it to the glass boat.
// Only a random first load rotates: a slow load (still running after ROTATE.afterMs) cross-fades through the others every
// ROTATE.everyMs; a load into a start holds its signature. Every still has its own caption (the geo line, bottom right: place over
// the camera's own latitude and longitude, from the descriptor's stillRows via the shell's data-places).
//   stillsFor({ fireworks })             the ids this device shows, in turn
//   pickStill({ carried, as, firstOfSession, saved, phone, slow, override, automated, rand })   → { id, why }
//   rotationFrom(id, list)               the others, in turn after id (what a slow load cross-fades through)
//   rotates({ saveData, effectiveType, reducedMotion, automated })   may a slow load rotate at all
//   installLoadStills({ root, fireworks, … })   the page: captions the first still, rotates on a slow first load
// Adding a still: its three webp files in brand/stills, a row in src/waters/tahoe-emerald.json stillRows, then its id here (a test checks the three agree;
// a row with load: false stays out of here and out of the shell).
export const LOAD_STILLS = Object.freeze(['glassboat', 'emerald', 'fireworks', 'tessie', 'milkyway', 'rainbow', 'skirun', 'lakeside', 'zephyr', 'sandharbor', 'tahoecity', 'glidecove', 'glidepara', 'glidecockpit', 'skyturn', 'skylift']);
export const PHONE_STILLS = Object.freeze(['glassboat', 'emerald', 'skirun', 'lakeside', 'zephyr', 'sandharbor', 'tahoecity']);   // a phone: the stills a phone may show (stillRows phone: true)
export const SIGNATURE = Object.freeze({ fannette: 'emerald', narrows: 'fireworks', 'ski-run': 'skirun', harbour: 'lakeside', 'zephyr-cove': 'zephyr', 'sand-harbor': 'sandharbor', 'tahoe-city': 'tahoecity' });   // start id → its signature still (stillRows signature: true)
export const STILL_ALIAS = Object.freeze({ lakeside: 'harbour', tessie: 'fannette', vikingsholm: 'fannette', lake: 'sand-harbor', incline: 'zephyr-cove', 'zephyr-deep': 'zephyr-cove' });   // v2/sim/birthplace.js BIRTH_ALIAS
export const FIRST_STILL = 'glassboat';
export const FIRST_START = 'fannette';   // v2/sim/birthplace.js BIRTH.first
export const SESSION_KEY = 'velia.stillsSession.v1';   // sessionStorage: set by the first-paint script on the session's first load
export const ROTATE = Object.freeze({ afterMs: 6000, everyMs: 8000, fadeMs: 1200 });
export const stillSrc = (id, w = 1920) => `/brand/stills/load-${id}-${w}.webp`;
export const stillSrcset = (id) => [960, 1280, 1920].map((w) => `${stillSrc(id, w)} ${w}w`).join(', ');

export function stillsFor({ fireworks = true } = {}) {
  return fireworks ? LOAD_STILLS.slice() : LOAD_STILLS.filter((id) => PHONE_STILLS.includes(id));
}

// the still a load shows (the first-paint script's rule; override: ?still=<id> or 'pick', automated: navigator.webdriver)
// → { id, why: 'override' | 'auto' | 'start' | 'first' | 'later' }
export function pickStill({ carried = '', as = null, firstOfSession = false, saved = '', phone = false, slow = false, override = '', automated = false, rand = Math.random } = {}) {
  const list = phone && slow ? [FIRST_STILL] : stillsFor({ fireworks: !phone });
  if (override && override !== 'pick' && LOAD_STILLS.includes(override)) return { id: override, why: 'override' };
  if (automated && override !== 'pick') return { id: FIRST_STILL, why: 'auto' };
  const signature = (start) => {
    if (as === 'tessie') return list.includes('tessie') ? 'tessie' : FIRST_STILL;
    const id = SIGNATURE[STILL_ALIAS[start] ?? start];
    return id && list.includes(id) ? id : FIRST_STILL;
  };
  if (carried || as === 'tessie') return { id: signature(carried), why: 'start' };
  if (firstOfSession) return { id: list[Math.floor(rand() * list.length)], why: 'first' };
  return { id: signature(saved || FIRST_START), why: 'later' };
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
// still_places, from the lake descriptor's stillRows); a still with no entry leaves the caption as it is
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

export function installLoadStills({ root, doc = globalThis.document, fireworks = true, automated = false,
  conn = globalThis.navigator?.connection, reducedMotion = false, clock = (f, ms) => setTimeout(f, ms), unclock = (id) => clearTimeout(id),
  loading = () => !['home', 'out', 'gone', 'fail'].includes(root?.dataset?.state) && root?.dataset?.reelEnd !== 'live' } = {}) {
  if (!root || !doc) return null;
  const list = stillsFor({ fireworks });
  let cur = currentStill(doc);
  // a phone that was handed the fireworks (a save from a forced profile): the next in its own turn
  if (!list.includes(cur)) cur = FIRST_STILL;
  const bg = root.querySelector('.lk-bg');
  const first = bg?.querySelector('.lk-still');
  if (first) first.dataset.still = cur;
  showPlace(root, cur);   // the first still's own caption (the first paint printed it; this keeps it with a script that was late)
  const timers = [];
  let disposed = false, shown = first, z = 1;
  const after = (ms, f) => { const id = clock(f, ms); timers.push(id); return id; };
  const ok = rotates({ saveData: !!conn?.saveData, effectiveType: conn?.effectiveType ?? '', reducedMotion, automated });
  const randomFirst = doc.documentElement?.dataset?.stillWhy === 'first';   // a load into a start holds its signature; a later plain load holds the saved start's
  const rest = ok && fireworks && randomFirst && bg && first ? rotationFrom(cur, list) : [];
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
