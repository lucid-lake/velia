// The air pack's loading screen (living/airPack.js): on a glider pick the page's veil falls over the boat (engine/activitySwitch.js);
// while the pack loads, the veil carries the game's own loading line (src/ui/voyageBar.js: the sloop, Tessie, the kayak and the glider
// on the engraved rule) on the menu's navy, its caption under it, and the bar's motion of the boot (ui/loadBar.js: compositor-driven,
// gliding between the real landings, never still). It sits inside the veil, so it fades out with it as the glider lifts it on its
// first frame; a pick whose pack is in (a later pick, the browser's cache) is over before SHOW_AFTER_MS and shows only the veil.
// Under the caption, the courses to fly while it loads: each one's name, its kind in italic and its medal (a disc in its metal, an
// empty ring with none), the one picked marked amber; drawn once as the screen shows.
//   const A = createAirLoading({ host: () => veilElement, phase: () => ({ stage, done, total, retry }) | null,
//     courses: () => [{ name, kind, medal: 'gold' | 'silver' | 'bronze' | null, on }] })
//   A.start()   at a veiled glider pick: the screen follows phase() each frame until the veil is up again
//   A.on        shown now; A.stats() { shown, line, f, frames, courses: [[name, medal]] as shown }
// phase(): the load's stage (living/airPack.js airStage: fetch, build with its compile count, trees, launch); null once the glider flies.
// Behind it, from the veil's first frame, one of the glider's sunset prints full-bleed (AIR_STILLS: the craft picked has its own; the
// loading turn's files, brand/stills/load-<id>-*.webp) with its place caption bottom right, as the loading stills name theirs: a 64 px
// copy inlined in the page (ui/airStillThumbs.js) paints at once, the full file (its srcset) is fetched at the pick and fades in once
// decoded, while the same load is still on. A navy wash under the line and the courses keeps them legible; the sky and the craft stay
// clear. The picture goes with the veil: its image dropped (src and srcset cleared), nothing left to draw or decode in flight.
//   createAirLoading({ …, craft: () => 'hang' | 'para' | 'sailplane' | null, rand })   the craft picked (the menu card's), the still's pick
//   A.stats() also { still: id | null, pic: 'inline' | 'full' | null }
import { voyageBarHtml } from '../../src/ui/voyageBar.js';
import { installLoadBar } from './loadBar.js';
import { airStage, AIR_PACK } from '../living/airPack.js';
import { stillSrc, stillSrcset, placeFor } from './loadStills.js';
import { AIR_STILL_THUMBS } from './airStillThumbs.js';

// the glider's sunset prints behind the screen, one a craft (stillRows theme glider, in the loading turn): its id, the craft it shows
// for (the hang glider has none of its own yet: the paraglider's) and where the picture is held when the screen crops it
export const AIR_STILLS = Object.freeze([
  Object.freeze({ id: 'glidepara', craft: 'para', pos: '50% 50%' }),
  Object.freeze({ id: 'glidecockpit', craft: 'sailplane', pos: '50% 50%' }),
  Object.freeze({ id: 'glidepara', craft: 'hang', pos: '50% 50%' }),
]);
// the still a glider pick shows: the craft's own, else any of them
export function airStill(craft, rand = Math.random) {
  const own = AIR_STILLS.filter((a) => a.craft === craft), list = own.length ? own : AIR_STILLS;
  return list[Math.min(list.length - 1, Math.floor(rand() * list.length))];
}

export const AIR_LOADING = Object.freeze({ showAfterMs: 250, minMs: 600, liftedOp: 0.05, leftMinMs: 1500 });
const CSS = `.lk-air{position:absolute;inset:0;background:rgb(var(--lk-brand-navy));opacity:0;transition:opacity .3s ease;pointer-events:none}
  .lk-air.on,.lk-air.pic{opacity:1}
  .lk-air.pic{transition:none}
  .lk-air .lk-air-pic{position:absolute;inset:0;background:rgb(var(--lk-brand-navy)) center/cover no-repeat;display:none}
  .lk-air.pic .lk-air-pic{display:block}
  .lk-air .lk-air-pic img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;opacity:0;transition:opacity .5s ease}
  .lk-air .lk-air-pic img.ok{opacity:1}
  .lk-air .lk-air-pic::after{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgb(var(--lk-brand-navy) / 0) 0%,rgb(var(--lk-brand-navy) / 0) 56%,rgb(var(--lk-brand-navy) / .6) 68%,rgb(var(--lk-brand-navy) / .74) 100%)}
  .lk-air.pic .lk-air-line{top:68%}
  .lk-air:not(.on) .lk-air-line{opacity:0}
  .lk-air .lk-air-line{transition:opacity .3s ease}
  .lk-air.pic .lk-air-say,.lk-air.pic .lk-air-cs{text-shadow:var(--lk-halo)}
  .lk-air .lk-air-place{position:absolute;right:var(--lk-mx,40px);bottom:calc(clamp(10px,1.8vh,20px) + 2.4em);text-align:right;color:var(--lk-ink-soft);font:var(--lk-book) clamp(12px,.95vw,14px)/1.7 var(--lk-ui);letter-spacing:.24em;text-transform:uppercase;text-shadow:var(--lk-halo);display:none}
  .lk-air.pic .lk-air-place{display:block}
  .lk-air .lk-air-place b{display:block;font-weight:var(--lk-book);padding-top:.5em;border-top:1px solid rgb(var(--lk-cream) / .38)}
  .lk-air .lk-air-place span{display:block;letter-spacing:.18em}
  .lk-air .lk-air-line{position:absolute;left:0;right:0;top:50%}
  .lk-air .lk-sailed{transform:scaleX(0);will-change:transform}
  .lk-air .lk-psloop{--gw:clamp(28px,3.2vh,40px);left:calc(var(--gw) * 4.8);width:calc(100% - var(--gw) * 6.7);transform:translateX(0);will-change:transform}
  .lk-air .lk-psloop svg{display:block;width:var(--gw);height:auto;overflow:visible;margin:calc(var(--gw) * -0.7243) 0 0 calc(var(--gw) * -0.5);animation:lk-pbob 3.6s ease-in-out infinite}
  .lk-air .lk-air-say{margin:1.2vh 24px 0;text-align:center;font:var(--lk-regular) max(15px,1.7vh)/1.3 var(--lk-ui);letter-spacing:.04em;color:var(--lk-ink)}
  .lk-air .lk-air-cs{list-style:none;margin:3.2vh auto 0;padding:0;width:min(340px,calc(100% - 48px));color:var(--lk-ink)}
  .lk-air .lk-air-cs li{display:grid;grid-template-columns:minmax(0,1fr) auto 12px;align-items:center;gap:12px;padding:7px 0;border-top:1px solid rgb(239 230 210 / .22)}
  .lk-air .lk-air-cs li:last-child{border-bottom:1px solid rgb(239 230 210 / .22)}
  .lk-air .lk-air-cs .nm{font:500 15px/1.2 var(--lk-font);font-variant:small-caps;letter-spacing:.05em}
  .lk-air .lk-air-cs .kd{font:italic 400 15px/1.2 var(--lk-font);opacity:.8}
  .lk-air .lk-air-cs .mw{width:12px;height:12px;box-sizing:border-box;border-radius:50%;border:1.5px solid rgb(239 230 210 / .6)}
  .lk-air .lk-air-cs .mw[data-medal]{border-color:rgb(239 230 210 / .85)}
  .lk-air .lk-air-cs .mw[data-medal=gold]{background:#E2B24A}
  .lk-air .lk-air-cs .mw[data-medal=silver]{background:#C3C7CC}
  .lk-air .lk-air-cs .mw[data-medal=bronze]{background:#B87A4B}
  .lk-air .lk-air-cs li[data-on] .nm{box-shadow:inset 0 -2px 0 #F7C060}
  @media (prefers-reduced-motion:reduce){.lk-air .lk-psloop svg{animation:none}.lk-air .lk-air-pic img{transition:none}}`;

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]));
const medalWord = (m) => (m ? `${m[0].toUpperCase()}${m.slice(1)} medal` : 'No medal yet');
// the course list's markup: one row a course
export const courseListHtml = (rows) => (rows.length ? `<ul class="lk-air-cs" aria-label="Courses">${rows.map((r) => `<li${r.on ? ' data-on' : ''}>`
  + `<span class="nm">${esc(r.name)}</span><i class="kd">${esc(r.kind)}</i><i class="mw"${r.medal ? ` data-medal="${esc(r.medal)}"` : ''} role="img" aria-label="${medalWord(r.medal)}"></i></li>`).join('')}</ul>` : '');

export function createAirLoading({ host, phase, courses = () => [], craft = () => null, rand = Math.random, doc = globalThis.document, now = () => globalThis.performance?.now?.() ?? 0,
  raf = (fn) => globalThis.requestAnimationFrame?.(fn), win = globalThis.window } = {}) {
  let el = null, say = null, prog = null, pic = null, bar = null, run = null, frames = 0, line = '', f = 0, shown = false, listed = [], still = null, full = false;
  function mount(h) {
    if (!doc.getElementById('lk-air-css')) { const st = doc.createElement('style'); st.id = 'lk-air-css'; st.textContent = CSS; doc.head.appendChild(st); }
    el = doc.createElement('div'); el.className = 'lk-air';
    el.innerHTML = '<div class="lk-air-pic" aria-hidden="true"></div><div class="lk-air-place" aria-hidden="true"><b></b><span></span></div>'
      + '<div class="lk-air-line" role="progressbar" aria-label="Loading the glider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">'
      + `${voyageBarHtml()}<p class="lk-air-say" aria-live="polite"></p><div class="lk-air-list"></div></div>`;
    say = el.querySelector('.lk-air-say'); prog = el.querySelector('.lk-air-line'); pic = el.querySelector('.lk-air-pic');
    h.appendChild(el);
  }
  // the picture, from the veil's first frame: the inlined copy at once, the full file over it once decoded (this run's only)
  function picture(token) {
    const a = airStill(craft?.() ?? null, rand), thumb = a ? AIR_STILL_THUMBS[a.id] : null;
    if (!a || !thumb) return;
    still = a.id; full = false;
    pic.style.backgroundImage = `url("${thumb}")`; pic.style.backgroundPosition = a.pos;
    const p = placeFor(doc.getElementById?.('lk-load'), a.id);
    el.querySelector('.lk-air-place b').textContent = p?.name ?? ''; el.querySelector('.lk-air-place span').textContent = p?.coords ?? '';
    const img = doc.createElement('img');
    img.alt = ''; img.decoding = 'async'; img.style.objectPosition = a.pos;
    img.setAttribute('sizes', 'max(100vw, 177.78vh)'); img.setAttribute('srcset', stillSrcset(a.id)); img.src = stillSrc(a.id, 1280);
    pic.appendChild(img);
    el.classList.add('pic');
    const ok = () => { if (run === token && img.parentNode === pic) { img.classList.add('ok'); full = true; } };
    if (img.decode) img.decode().then(ok, () => { /* the inlined copy stays */ }); else img.onload = ok;
  }
  function unpicture() {
    if (!pic) return;
    for (const img of [...pic.querySelectorAll('img')]) { img.removeAttribute('srcset'); img.removeAttribute('src'); img.remove(); }
    pic.style.backgroundImage = ''; el.classList.remove('pic'); still = null; full = false;
  }
  function show(s) {
    shown = true; el.classList.add('on');
    const rows = courses() ?? [];
    listed = rows.map((r) => [r.name, r.medal ?? null]);
    el.querySelector('.lk-air-list').innerHTML = courseListHtml(rows);
    bar = installLoadBar({ root: el, table: 'desk' });
    paint(s);
  }
  function paint(s) {
    const a = airStage(s);
    if (a.line !== line) { line = a.line; say.textContent = line; }
    if (a.f === f) return;
    f = a.f;
    bar.view(f, Math.max(AIR_LOADING.leftMinMs, AIR_PACK.firstS * 1000 - (now() - run.t0)), a.next);   // the glide aims at the first load's target
    prog.setAttribute('aria-valuenow', String(Math.round(f * 100)));
  }
  function end() { bar?.stop(); bar = null; el?.classList.remove('on'); unpicture(); shown = false; run = null; }
  function tick() {
    if (!run) return;
    frames++;
    const s = phase(), t = now() - run.t0, h = host();
    if (!shown && s && t >= AIR_LOADING.showAfterMs) show(s);
    else if (shown && s) paint(s);
    else if (shown && !s && !run.ready) { run.ready = true; bar.ready(); }
    const op = h ? +(win?.getComputedStyle?.(h).opacity ?? 0) : 0;
    if ((!s && !shown && !still) || (t >= AIR_LOADING.minMs && op < AIR_LOADING.liftedOp)) { end(); return; }   // a picture stays until the veil is up
    raf(tick);
  }
  return {
    get on() { return shown; },
    start() {
      const h = host();
      if (!h || run) return;
      if (!el || el.parentNode !== h) mount(h);
      unpicture();
      run = { t0: now(), ready: false }; frames = 0; line = ''; f = -1;
      picture(run);
      raf(tick);
    },
    stats: () => ({ shown, line, f: +Math.max(0, f).toFixed(3), frames, courses: shown ? listed : [], still, pic: still ? (full ? 'full' : 'inline') : null }),
  };
}
