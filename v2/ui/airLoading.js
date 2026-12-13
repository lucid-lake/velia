// The air pack's loading screen (living/airPack.js): on a glider pick the page's veil falls over the boat (engine/activitySwitch.js);
// while the pack loads, the veil carries the game's own loading line (src/ui/voyageBar.js: the sloop, Tessie, the kayak and the glider
// on the engraved rule) on the menu's navy, its caption under it, and the bar's motion of the boot (ui/loadBar.js: compositor-driven,
// gliding between the real landings, never still). It sits inside the veil, so it fades out with it as the glider lifts it on its
// first frame; a pick whose pack is in (a later pick, the browser's cache) is over before SHOW_AFTER_MS and shows only the veil.
//   const A = createAirLoading({ host: () => veilElement, phase: () => ({ stage, done, total, retry }) | null })
//   A.start()   at a veiled glider pick: the screen follows phase() each frame until the veil is up again
//   A.on        shown now; A.stats() { shown, line, f, frames }
// phase(): the load's stage (living/airPack.js airStage: fetch, build with its compile count, trees, launch); null once the glider flies.
import { voyageBarHtml } from '../../src/ui/voyageBar.js';
import { installLoadBar } from './loadBar.js';
import { airStage, AIR_PACK } from '../living/airPack.js';

export const AIR_LOADING = Object.freeze({ showAfterMs: 250, minMs: 600, liftedOp: 0.05, leftMinMs: 1500 });
const CSS = `.lk-air{position:absolute;inset:0;background:rgb(var(--lk-brand-navy));opacity:0;transition:opacity .3s ease;pointer-events:none}
  .lk-air.on{opacity:1}
  .lk-air .lk-air-line{position:absolute;left:0;right:0;top:50%}
  .lk-air .lk-sailed{transform:scaleX(0);will-change:transform}
  .lk-air .lk-psloop{--gw:clamp(28px,3.2vh,40px);left:calc(var(--gw) * 4.8);width:calc(100% - var(--gw) * 6.7);transform:translateX(0);will-change:transform}
  .lk-air .lk-psloop svg{display:block;width:var(--gw);height:auto;overflow:visible;margin:calc(var(--gw) * -0.7243) 0 0 calc(var(--gw) * -0.5);animation:lk-pbob 3.6s ease-in-out infinite}
  .lk-air .lk-air-say{margin:1.2vh 24px 0;text-align:center;font:var(--lk-regular) max(15px,1.7vh)/1.3 var(--lk-ui);letter-spacing:.04em;color:var(--lk-ink)}
  @media (prefers-reduced-motion:reduce){.lk-air .lk-psloop svg{animation:none}}`;

export function createAirLoading({ host, phase, doc = globalThis.document, now = () => globalThis.performance?.now?.() ?? 0,
  raf = (fn) => globalThis.requestAnimationFrame?.(fn), win = globalThis.window } = {}) {
  let el = null, say = null, bar = null, run = null, frames = 0, line = '', f = 0, shown = false;
  function mount(h) {
    if (!doc.getElementById('lk-air-css')) { const st = doc.createElement('style'); st.id = 'lk-air-css'; st.textContent = CSS; doc.head.appendChild(st); }
    el = doc.createElement('div'); el.className = 'lk-air';
    el.innerHTML = '<div class="lk-air-line" role="progressbar" aria-label="Loading the glider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">'
      + `${voyageBarHtml()}<p class="lk-air-say" aria-live="polite"></p></div>`;
    say = el.querySelector('.lk-air-say');
    h.appendChild(el);
  }
  function show(s) {
    shown = true; el.classList.add('on');
    bar = installLoadBar({ root: el, table: 'desk' });
    paint(s);
  }
  function paint(s) {
    const a = airStage(s);
    if (a.line !== line) { line = a.line; say.textContent = line; }
    if (a.f === f) return;
    f = a.f;
    bar.view(f, Math.max(AIR_LOADING.leftMinMs, AIR_PACK.firstS * 1000 - (now() - run.t0)), a.next);   // the glide aims at the first load's target
    el.firstChild.setAttribute('aria-valuenow', String(Math.round(f * 100)));
  }
  function end() { bar?.stop(); bar = null; el?.classList.remove('on'); shown = false; run = null; }
  function tick() {
    if (!run) return;
    frames++;
    const s = phase(), t = now() - run.t0, h = host();
    if (!shown && s && t >= AIR_LOADING.showAfterMs) show(s);
    else if (shown && s) paint(s);
    else if (shown && !s && !run.ready) { run.ready = true; bar.ready(); }
    const op = h ? +(win?.getComputedStyle?.(h).opacity ?? 0) : 0;
    if ((!s && !shown) || (t >= AIR_LOADING.minMs && op < AIR_LOADING.liftedOp)) { end(); return; }
    raf(tick);
  }
  return {
    get on() { return shown; },
    start() {
      const h = host();
      if (!h || run) return;
      if (!el || el.parentNode !== h) mount(h);
      run = { t0: now(), ready: false }; frames = 0; line = ''; f = -1;
      raf(tick);
    },
    stats: () => ({ shown, line, f: +Math.max(0, f).toFixed(3), frames }),
  };
}
