// Play as Tessie's settings: "Invert up/down" (off: dragging up looks up), the one a player chooses on Setup, and "follow" (always on:
// 1.0 s after a drag the camera swings in behind her; no row, a stored value is ignored). Their own stored key (the v1 store is shared
// with /classic/), read each frame by the player (living/tessiePlayer.js); the invert row is mounted only where play as Tessie is on
// (src/core/features.js playTessie).
//   const S = tessieSettings(store);  S.get('invert') → false; S.get('follow') → true
//   mountTessieRow(root, { settings }) → { paint, dispose } | null
export const TESSIE_SETTINGS = Object.freeze({ key: 'lakeshore.v2.tessie', defaults: Object.freeze({ invert: false, follow: true }) });

const pageStore = () => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };
let shared = null;
export function tessieSettings(store = pageStore()) {
  if (shared && shared.store === store) return shared;
  let memo = null;
  const read = () => {
    if (memo) return memo;
    let v = null; try { v = JSON.parse(store?.getItem?.(TESSIE_SETTINGS.key) ?? 'null'); } catch { v = null; }
    memo = { ...TESSIE_SETTINGS.defaults, ...(v && typeof v === 'object' ? v : {}) };
    return memo;
  };
  const api = {
    store,
    get: (k) => (k === 'follow' ? true : read()[k] ?? TESSIE_SETTINGS.defaults[k]),
    set(k, val) { if (k !== 'invert') return false; memo = { ...read(), [k]: !!val }; try { store?.setItem?.(TESSIE_SETTINGS.key, JSON.stringify(memo)); } catch { /* private mode: this page only */ } return true; },
    forget() { memo = null; },
  };
  shared = api;
  return api;
}

// Setup › "tessie": an "invert up/down" switch (v1's row style, homePages.js opt('toggle')), under the text row
export function mountTessieRow(root, { settings = tessieSettings(), doc = globalThis.document } = {}) {
  const page = root?.querySelector?.('#tp-set-screen');
  if (!page || page.querySelector('[data-set="tessie"]')) return null;
  const row = doc.createElement('div');
  row.className = 'set'; row.dataset.set = 'tessie';
  row.innerHTML = '<span class="k">tessie</span><span class="v"></span>';
  const v = row.querySelector('.v');
  const text = page.querySelector('[data-set="text"]');
  if (text?.nextSibling) page.insertBefore(row, text.nextSibling); else page.appendChild(row);
  const b = doc.createElement('button');
  b.className = 'opt'; b.type = 'button'; b.setAttribute('role', 'switch'); b.dataset.ts = 'invert'; b.textContent = 'invert up/down';
  v.appendChild(b);
  const paint = () => b.setAttribute('aria-checked', String(!!settings.get('invert')));
  const click = (e) => { if (!e.target.closest?.('[data-ts]')) return; e.stopPropagation(); settings.set('invert', !settings.get('invert')); paint(); };
  v.addEventListener('click', click);
  paint();
  return { row, buttons: [b], paint, dispose() { v.removeEventListener('click', click); row.remove(); } };
}
