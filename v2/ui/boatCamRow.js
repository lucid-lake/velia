// Setup › Screen › Boat camera: close · far (owner, 2026-11-27: "camera view use new view as default but give me a toggle to switch
// back if needed"). Close, the near chase with her transom large (sim/camTilt.js BOAT_VIEW_CLOSE), is the default; Far is the Boat
// view before it (BOAT_VIEW). Its own stored key, as the performance stats row (the v1 store is shared with /classic/); ?boatcam=close
// or =far wins for the start of a page (sim/camTilt.js boatCamMode), a choice here applies at once (main.js B.setBoatCam).
//   const S = boatCamSettings(store)   S.cam → 'close' | 'far' | null (none chosen); S.set(v); S.listen(fn) → off; S.forget()
//   mountBoatCamRow(root, { settings })  → { row, buttons, paint, dispose } | null (no Screen tab, or mounted already)
import { BOAT_CAMS, boatCamMode } from '../sim/camTilt.js';

export const BOAT_CAM_ROW = Object.freeze({ key: 'lakeshore.v2.boatcam' });

const pageStore = () => { try { return typeof window !== 'undefined' ? window.localStorage : null; } catch { return null; } };
let shared = null;
export function boatCamSettings(store = pageStore()) {
  if (shared && shared.store === store) return shared;
  let memo;   // undefined: not read yet; null: none chosen
  const read = () => {
    if (memo !== undefined) return memo;
    let v = null; try { v = JSON.parse(store?.getItem?.(BOAT_CAM_ROW.key) ?? 'null'); } catch { v = null; }
    memo = v && typeof v === 'object' && BOAT_CAMS.includes(v.cam) ? v.cam : null;
    return memo;
  };
  const fns = new Set();
  const api = {
    store,
    get cam() { return read(); },
    set(v) {
      if (!BOAT_CAMS.includes(v)) return read();
      memo = v; try { store?.setItem?.(BOAT_CAM_ROW.key, JSON.stringify({ cam: v })); } catch { /* private mode: this page only */ }
      for (const f of fns) f(v);
      return v;
    },
    listen(f) { fns.add(f); return () => fns.delete(f); },
    forget() { memo = undefined; },
  };
  shared = api;
  return api;
}

// Setup's tabs never scroll (setup.js SETUP_FIT_CSS): the row shares one line with the text row, as performance stats and Pro
// instruments share theirs (a row of its own pushed Quality's status line off the card at 1280 x 720 and 844 x 390)
const LOW_CSS = `
#lk-load .pg[data-page=settings] #tp-set-screen:not([hidden]):has(> .set[data-set=boatcam] + .set[data-set=text]){display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);column-gap:1.2em;align-content:start}
#lk-load .pg[data-page=settings] #tp-set-screen:has(> .set[data-set=boatcam] + .set[data-set=text]) > *{grid-column:1 / -1}
#lk-load .pg[data-page=settings] #tp-set-screen:has(> .set[data-set=boatcam] + .set[data-set=text]) > .set[data-set=boatcam]:has(+ .set[data-set=text]),#lk-load .pg[data-page=settings] #tp-set-screen:has(> .set[data-set=boatcam] + .set[data-set=text]) > .set[data-set=perfhud]:has(+ .set[data-set=prohud]){grid-column:1}
#lk-load .pg[data-page=settings] #tp-set-screen:has(> .set[data-set=boatcam] + .set[data-set=text]) > .set[data-set=boatcam] + .set[data-set=text],#lk-load .pg[data-page=settings] #tp-set-screen:has(> .set[data-set=boatcam] + .set[data-set=text]) > .set[data-set=perfhud] + .set[data-set=prohud]{grid-column:2}
:where(:root[data-screen~=low]) #lk-load[data-help] .pg[data-page=settings] #tp-set-screen > .set:is([data-set=boatcam],[data-set=text]){grid-template-columns:min-content minmax(0,1fr)}
`;
// the row (the home card's row style, homePages.js setRow / opt), after the HUD row; lit for the camera in force (the default when
// none is chosen; the URL's for this load)
export function mountBoatCamRow(root, { settings = boatCamSettings(), flag = null, doc = globalThis.document } = {}) {
  const tab = root?.querySelector?.('#tp-set-screen');
  if (!tab || tab.querySelector('[data-set="boatcam"]')) return null;
  if (doc.head && doc.getElementById && !doc.getElementById('lk-boatcam-css')) { const st = doc.createElement('style'); st.id = 'lk-boatcam-css'; st.textContent = LOW_CSS; doc.head.appendChild(st); }
  const row = doc.createElement('div');
  row.className = 'set'; row.dataset.set = 'boatcam';
  row.innerHTML = '<span class="k">boat camera</span><span class="v" role="radiogroup" aria-label="Boat camera"><button class="opt" type="button" role="radio" data-bc="close" aria-checked="false">close</button><button class="opt" type="button" role="radio" data-bc="far" aria-checked="false">far</button></span>';
  const after = tab.querySelector('[data-set="hud"]');
  if (after?.nextSibling) tab.insertBefore(row, after.nextSibling); else tab.appendChild(row);
  const btns = [...row.querySelectorAll('[data-bc]')];
  let urlFlag = BOAT_CAMS.includes(flag) ? flag : null;   // the URL's camera, until the player picks one here
  const paint = () => { const v = boatCamMode({ flag: urlFlag, stored: settings.cam }); for (const b of btns) b.setAttribute('aria-checked', String(b.dataset.bc === v)); };
  const click = (e) => { const b = e.target.closest?.('[data-bc]'); if (!b) return; e.stopPropagation(); urlFlag = null; settings.set(b.dataset.bc); paint(); };
  row.addEventListener('click', click);
  const off = settings.listen?.(paint);
  paint();
  return { row, buttons: btns, paint, dispose() { off?.(); row.removeEventListener('click', click); row.remove(); } };
}
