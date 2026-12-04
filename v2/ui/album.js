// The Album (2026-12-03: it took the place of the old how-to page in the menu's row): the best views of the lake, in the Logbook's book. It opens over
// the menu (front.js albumOver), Esc closes it back to the menu. Its own chunk, fetched on the first press.
//   tabs     by place on the fore-edge (Emerald Bay · … · After dark; a place with no picture has no tab, so no placeholder), each
//            start's signature first; Boats joins when its plates exist (v2/ui/albumData.js)
//   pages    a photo album's: each picture mounted with four paper corners, its title written under it in the Logbook's italic, the geo
//            line (place over the camera's coordinates) in tracked caps; two pictures a page, four a spread, two on a narrow screen
//   full     a press (or Enter) opens a picture full screen on navy: ← → walk the pictures (a tab, then the next), Esc or × back to the
//            book; two download pills (desktop, phone where a file exists), the geo line bottom right
//   keys     through the page's focus stack (src/ui/focusStack.js): the book's own, as the Logbook's: Tab turns pages, ← → inside a tab,
//            ↑ ↓ between tabs (W A S D too), Enter opens the picture in focus, Esc closes
//   save     a desktop: a link with `download` (a file on another host is fetched and saved from a blob); a touch device: the share sheet (Save Image, wallpapers are set from Photos), with the file
//            fetched after the picture has stayed on screen a second (a swipe through six costs nothing), else the link
//   const album = createAlbum({ onCredits }); album.open(); album.close(); album.isOpen
import { bookLayout } from './bookFrame.js';
import { BOOK_CSS } from './bookCss.js';
import { uniqueFaces } from '../../src/ui/fontFaces.js';
import { pageFocus } from '../../src/ui/focusStack.js';
import { closeOnOutside } from '../../src/ui/cardClose.js';
import { saveFile } from '../../src/ui/photo.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { albumTabs, flatten, captionOf, wallpapersOf, thumbSrc, fullSrc, creditLine, DESKTOP } from './albumData.js';

export const WALLPAPER_BASE = (() => { try { return import.meta.env?.VITE_WALLPAPER_BASE ?? ''; } catch { return ''; } })();   // set at build once the full files are on the wallpaper host
export const ALBUM = Object.freeze({ prefetchMs: 1000, perPage: 2 });

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o.length ? o : [[]]; };

const ALBUM_CSS = `
.lk-album.lb{z-index:calc(var(--lk-z-card,20) + 1)}
.lk-album{--al-corner:#CBBE9F;--al-mount:#E9DFC7}
.lk-album[data-skin=navy]{--al-corner:#3B4670;--al-mount:#26305A}
.lk-album .al-body{display:flex;flex-direction:column;gap:calc(10px*var(--s));align-items:flex-start;padding:calc(2px*var(--s)) 0}
.lk-album .al-mount{all:unset;box-sizing:border-box;display:block;width:var(--pw);max-width:100%;cursor:pointer;color:var(--lb-ink);-webkit-tap-highlight-color:transparent}
.lk-album .al-pic{position:relative;display:block;padding:calc(5px*var(--s));background:var(--al-mount);box-shadow:0 1px 3px rgb(0 0 0/.28);transition:transform .18s ease}
.lk-album .al-pic img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;background:var(--lb-paper2)}
.lk-album .al-pic::after{content:'';position:absolute;inset:calc(5px*var(--s));pointer-events:none;
  background:linear-gradient(135deg,var(--al-corner) 50%,transparent 50%) 0 0/calc(16px*var(--s)) calc(16px*var(--s)) no-repeat,linear-gradient(225deg,var(--al-corner) 50%,transparent 50%) 100% 0/calc(16px*var(--s)) calc(16px*var(--s)) no-repeat,
  linear-gradient(45deg,var(--al-corner) 50%,transparent 50%) 0 100%/calc(16px*var(--s)) calc(16px*var(--s)) no-repeat,linear-gradient(315deg,var(--al-corner) 50%,transparent 50%) 100% 100%/calc(16px*var(--s)) calc(16px*var(--s)) no-repeat}
.lk-album .al-mount:hover .al-pic{transform:translateY(-1px)}
.lk-album .al-mount:focus-visible{outline:2px solid var(--lb-focus);outline-offset:3px}
.lk-album .al-cap{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;margin-top:calc(5px*var(--s));overflow:hidden;line-height:1.2}
.lk-album .al-geo{display:block;font:600 max(12.5px,calc(12.5px*var(--s)))/1.25 'Velia SC',Georgia,serif;letter-spacing:.09em;text-transform:uppercase;color:var(--lb-soft);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lk-album .al-cred{all:unset;cursor:pointer;color:var(--lb-soft);text-decoration:underline;text-decoration-color:var(--lb-col);text-underline-offset:3px}
.lk-album .al-cred:focus-visible{outline:2px solid var(--lb-focus);outline-offset:2px}
.lk-album .al-note{position:absolute;z-index:4;left:calc(26px*var(--s));right:calc(26px*var(--s));bottom:calc(36px*var(--s));margin:0;padding:calc(3px*var(--s)) calc(8px*var(--s));border-radius:calc(4px*var(--s));background:rgb(19 25 50/.78);color:#EFE6D2;text-align:center;font-size:max(12px,calc(12px*var(--s)));line-height:1.3}
.lk-album .al-note[hidden]{display:none}
/* the full-screen view: the picture contained on navy, the geo line bottom right, the pills bottom left */
.lk-album .al-full{position:fixed;inset:0;z-index:20;background:#1C2340;color:#EFE6D2;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .22s ease,visibility 0s linear .22s}
.lk-album[data-full] .al-full{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .22s ease}
.lk-album .al-full:focus{outline:none}
.lk-album .al-img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;user-select:none;-webkit-user-drag:none}
.lk-album .al-geoline{position:absolute;right:max(20px,2.2vw);bottom:max(18px,3vh);text-align:right;text-shadow:0 0 3px rgb(0 0 0/.9),0 1px 12px rgb(0 0 0/.8);pointer-events:none}
.lk-album .al-geoline b{display:block;font:500 max(15px,1.15vw)/1.2 'Velia Sub A',Georgia,serif;letter-spacing:.02em}
.lk-album .al-geoline span{display:block;font:300 max(13px,.95vw)/1.3 'Jost',sans-serif;letter-spacing:.16em;text-transform:uppercase;opacity:.9}
.lk-album .al-pills{position:absolute;left:max(20px,2.2vw);bottom:max(14px,2.6vh);display:flex;gap:10px;flex-wrap:wrap}
.lk-album .al-pill{box-sizing:border-box;display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border:1px solid rgb(28 35 64/.55);border-radius:999px;background:#F6F1E7;color:#1C2340;
  font:500 14.5px/1 'Jost',sans-serif;letter-spacing:.05em;text-decoration:none;cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}
.lk-album .al-pill:hover{background:#fff}
.lk-album .al-pill:focus-visible,.lk-album .al-x:focus-visible,.lk-album .al-nav:focus-visible{outline:2px solid #F7C060;outline-offset:3px}
.lk-album .al-x,.lk-album .al-nav{all:unset;box-sizing:border-box;position:absolute;display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:50%;
  background:rgb(19 25 50/.55);color:#EFE6D2;font:300 28px/1 'Jost',sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}
.lk-album .al-x{top:max(14px,2vh);right:max(14px,1.6vw)}
.lk-album .al-nav{top:50%;margin-top:-24px}.lk-album .al-nav.prev{left:max(12px,1.4vw)}.lk-album .al-nav.next{right:max(12px,1.4vw)}
.lk-album .al-nav[hidden]{display:none}
.lk-album .al-x:hover,.lk-album .al-nav:hover{background:rgb(19 25 50/.8)}
.lk-album .al-count{position:absolute;left:max(20px,2.2vw);top:max(18px,2.4vh);font:500 13px/1 'Jost',sans-serif;letter-spacing:.14em;text-transform:uppercase;opacity:.8;text-shadow:0 1px 6px rgb(0 0 0/.6)}
/* a phone: the caption, the geo line and the pills stand in a column on the right, not over the picture */
.lk-album[data-form=one] .al-full .al-img{right:min(34%,280px);width:auto;width:calc(100% - min(34%,280px))}
.lk-album[data-form=one] .al-geoline{position:absolute;left:auto;right:12px;width:calc(min(34%,280px) - 24px);bottom:auto;top:96px;text-align:left}
.lk-album[data-form=one] .al-pills{left:auto;right:12px;width:calc(min(34%,280px) - 24px);bottom:12px;flex-direction:column}
.lk-album[data-form=one] .al-pill{justify-content:center;min-height:44px;padding:0 10px;font-size:14px}
.lk-album[data-form=one] .al-nav{width:44px;height:44px;margin-top:-22px}.lk-album[data-form=one] .al-nav.next{right:calc(min(34%,280px) + 8px)}
.lk-album[data-form=one] .al-x{right:12px;top:10px}
.lk-album[data-form=one] .al-geoline b{font-size:15px}.lk-album[data-form=one] .al-geoline span{font-size:13px}
.lk-album[data-form=one] .al-count{display:none}
@media (prefers-reduced-motion:reduce){.lk-album .al-full,.lk-album .al-pic{transition:none}}
`;

export function createAlbum({
  rows = CURRENT_WATERS?.stillRows ?? [], region = CURRENT_WATERS?.region ?? '', base = WALLPAPER_BASE, boats = false,
  onOpen = null, onClose = null, onCredits = null, doc = globalThis.document, nav = globalThis.navigator, fetcher = (...a) => globalThis.fetch?.(...a), reducedMotion = null,
} = {}) {
  if (!doc) return null;
  if (!doc.getElementById('lk-album-css')) {
    const st = doc.createElement('style'); st.id = 'lk-album-css';
    st.textContent = uniqueFaces(BOOK_CSS.replaceAll('.lk-log.lb', '.lk-album.lb')) + ALBUM_CSS;   // the Logbook's sheet on this book's own root class
    doc.head.appendChild(st);
  }
  const tabs = albumTabs(rows, { boats }), seq = flatten(tabs);
  const win = () => doc.defaultView ?? globalThis;
  const rm = () => reducedMotion ?? (win().matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const touch = () => doc.documentElement.dataset.hand === 'touch';
  const narrow = () => (doc.documentElement.dataset.screen ?? '').split(/\s+/).includes('narrow');

  const el = doc.createElement('div'); el.className = 'lk-album lb'; el.dataset.state = 'closed'; el.dataset.skin = 'sand';
  el.innerHTML = `<div class="lb-book" role="dialog" aria-label="Album" aria-modal="false" tabindex="-1" aria-describedby="al-keys"><div class="lb-cover"></div>
    <div class="lb-spread" id="al-pages" role="tabpanel"></div><div class="lb-ribbon" aria-hidden="true"></div>
    <div class="lb-tabs" role="tablist" aria-orientation="vertical" aria-label="Album: places"></div>
    <button class="lb-close" type="button" data-close aria-label="close the album">×</button>
    <span class="lb-sr" id="al-keys">Tab turns the page; the left and right arrows turn inside a place; the up and down arrows move between places; Enter opens a picture full screen; Escape closes.</span><span class="lb-sr" aria-live="polite"></span>
    <p class="al-note" hidden></p></div>
    <div class="al-full" role="dialog" aria-label="Picture" aria-modal="true" tabindex="-1"><img class="al-img" alt="" decoding="async">
      <span class="al-count" aria-hidden="true"></span>
      <button class="al-nav prev" type="button" data-nav="-1" aria-label="previous picture">‹</button><button class="al-nav next" type="button" data-nav="1" aria-label="next picture">›</button>
      <button class="al-x" type="button" data-unfull aria-label="back to the album">×</button>
      <div class="al-geoline"><b></b><span></span></div><div class="al-pills"></div><span class="lb-sr" aria-live="polite"></span></div>`;
  doc.body.appendChild(el);
  const bookEl = el.querySelector('.lb-book'), spread = el.querySelector('.lb-spread'), tabsEl = el.querySelector('.lb-tabs'), ribbon = el.querySelector('.lb-ribbon'),
    live = bookEl.querySelector('[aria-live]'), note = el.querySelector('.al-note'), full = el.querySelector('.al-full'), img = full.querySelector('.al-img'),
    pills = full.querySelector('.al-pills'), geo = full.querySelector('.al-geoline'), count = full.querySelector('.al-count'), fullLive = full.querySelector('[aria-live]');

  let state = 'closed', sec = 0, sp = 0, lay = null, built = null, returnFocus = null, cur = -1, lastSkin = null, timer = 0, upgrade = 0;
  const blobs = new Map();   // a file's url → its blob, once the picture has stayed on screen

  // ---- the pages ----
  function layout() {
    const w = win(), vw = w.innerWidth || 1280, vh = w.innerHeight || 720;
    let mr = null;
    try { const r = doc.querySelector('#lk-load .lk-card')?.getBoundingClientRect?.(); const up = doc.getElementById('lk-load'); if (r && r.width > 0 && r.right < vw * 0.5 && up && !up.hasAttribute('data-off')) mr = r.right; } catch { mr = null; }
    const L = bookLayout({ vw, vh, narrow: narrow(), menuRight: mr });
    el.style.setProperty('--s', String(L.s)); el.dataset.form = L.one ? 'one' : 'spread';
    Object.assign(bookEl.style, { left: `${L.x}px`, top: `${L.y}px`, width: `${L.W}px`, height: `${L.H}px` });
    ribbon.style.left = L.one ? `${Math.round(10 * L.s)}px` : `${Math.round(L.W / 2 - 6.5 * L.s)}px`;
    const inner = L.H - 16 * L.s, pageW = (L.one ? L.W - 16 * L.s : (L.W - 16 * L.s) / 2) - 48 * L.s, bodyH = inner - 14 * L.s - 38 * L.s - 30 * L.s - 24 * L.s;
    const cap = 64 * L.s, gap = 10 * L.s, pw = Math.max(120, Math.min(pageW - 6, ((bodyH - gap) / ALBUM.perPage - cap - 10 * L.s) * 16 / 9));
    const changed = !lay || lay.one !== L.one || lay.W !== L.W || lay.H !== L.H;
    lay = { ...L, bodyH, pageW, pw: Math.round(pw) };
    el.dataset.pw = pageW < 360 ? 'narrow' : 'wide';
    note.hidden = false;   // inside the book's frame, above the foot row
    return changed;
  }
  function build() {
    built = tabs.map((t) => {
      const pages = chunk(t.stills, ALBUM.perPage);
      return { id: t.id, name: t.name, n: t.stills.length, spreads: lay.one ? pages.map((p) => [p]) : chunk(pages, 2).map((s) => (s.length === 1 ? [s[0], []] : s)) };
    });
  }
  const mountHtml = (row) => {
    const c = captionOf(row, region);
    return `<button class="al-mount" type="button" data-pic="${esc(row.id)}" style="--pw:${lay.pw}px"><span class="al-pic"><img src="${esc(thumbSrc(row.id))}" alt="" width="640" height="360" loading="lazy" decoding="async"></span>`
      + `<span class="al-cap lb-hand">${esc(c.title)}</span><span class="al-geo">${esc(row.name)}</span><span class="al-geo">${esc(c.coords)}</span></button>`;
  };
  function pageHtml(list, side, first, pager, tab, last) {
    const head = first ? `<span class="lb-script">${esc(tab.name)}</span><span class="lb-sc">${tab.n} ${tab.n === 1 ? 'picture' : 'pictures'}</span>` : '<span class="lb-sc" style="margin-left:0">continued</span>';
    const left = side !== 'right' ? '<button class="al-cred" type="button" data-credits>Credits</button>' : '<span class="lb-kh">Tab · next page</span>';
    return `<div class="lb-page ${side}${list.length ? '' : ' blank'}"><div class="lb-ph">${list.length ? head : ''}</div><div class="lb-body">${list.length ? `<div class="al-body">${list.map(mountHtml).join('')}</div>` : ''}</div>`
      + `<div class="lb-foot"><span>${left}</span>${pager ?? ''}</div></div>`;
  }
  function spreadHtml() {
    const t = built[sec], n = t.spreads.length, s = t.spreads[sp];
    const pager = `<span class="lb-pg"><button class="lb-pv" type="button" data-step="-1" aria-label="previous page"${sp === 0 ? ' aria-disabled="true"' : ''}>‹</button><span>${sp + 1} of ${n}</span><button class="lb-pv" type="button" data-step="1" aria-label="next page"${sp === n - 1 ? ' aria-disabled="true"' : ''}>›</button></span>`;
    const tab = tabs[sec];
    if (lay.one) return pageHtml(s[0], 'one', sp === 0, pager, t);
    return pageHtml(s[0], 'left', sp === 0, null, t) + pageHtml(s[1] ?? [], 'right', false, pager, t);
  }
  function drawTabs() {
    tabsEl.innerHTML = tabs.map((t, i) => `<button class="lb-tab${t.id === 'dark' || t.id === 'boats' ? ' common' : ''}" type="button" role="tab" id="al-tab-${t.id}" data-tab="${t.id}" aria-controls="al-pages" aria-selected="${i === sec}" tabindex="${i === sec ? 0 : -1}"><span class="lg">${esc(t.name)}</span><span class="sh">${esc(t.short)}</span></button>`).join('');
  }
  function fitTabs() {
    const fits = () => { const kids = [...tabsEl.children], gap = parseFloat(getComputedStyle(tabsEl).rowGap) || 0; return kids.reduce((n, c) => n + c.scrollHeight, 0) + gap * Math.max(0, kids.length - 1) <= tabsEl.clientHeight + 1; };
    for (const k of lay.one ? ['short', 'tight'] : ['long', 'short', 'tight']) { el.dataset.tabs = k; if (fits()) break; }
  }
  function draw(dir = 0) {
    if (!built) return;
    sec = Math.max(0, Math.min(sec, built.length - 1)); sp = Math.max(0, Math.min(sp, built[sec].spreads.length - 1));
    spread.innerHTML = spreadHtml();
    spread.setAttribute('aria-labelledby', `al-tab-${built[sec].id}`);
    for (const t of tabsEl.querySelectorAll('[data-tab]')) { const on = t.dataset.tab === built[sec].id; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; }
    el.dataset.section = built[sec].id; el.dataset.spread = String(sp);
    live.textContent = `${built[sec].name}, ${lay.one ? 'page' : 'pages'} ${sp + 1} of ${built[sec].spreads.length}`;
    fitTabs();
    if (dir && state !== 'closed' && !rm()) { spread.classList.remove('fade'); void spread.offsetWidth; spread.classList.add('fade'); }
  }

  // ---- turning ----
  function go(si, pi, dir = 0) { sec = si; sp = pi; draw(dir); }
  function step(d) {   // Tab: through the whole book, a tab at a time
    let si = sec, pi = sp + d;
    if (pi >= built[si].spreads.length) { si = (si + 1) % built.length; pi = 0; } else if (pi < 0) { si = (si - 1 + built.length) % built.length; pi = built[si].spreads.length - 1; }
    go(si, pi, d);
  }
  function stepIn(d) { const pi = sp + d; if (pi < 0 || pi >= built[sec].spreads.length) return; go(sec, pi, d); }
  function toTab(id) { const si = tabs.findIndex((t) => t.id === id); if (si >= 0 && si !== sec) go(si, 0, si > sec ? 1 : -1); }

  // ---- the full-screen view ----
  const picOf = (i) => seq[i];
  const prefersPhone = () => narrow() || touch();
  function fileList(row) { const w = wallpapersOf(row, { base }); const l = [w.desktop, w.phone].filter(Boolean); return prefersPhone() ? l.sort((a, b) => (a.kind === 'phone' ? -1 : 0) - (b.kind === 'phone' ? -1 : 0)) : l; }
  function paintFull() {
    const p = picOf(cur); if (!p) return;
    const { row } = p, c = captionOf(row, region), files = fileList(row);
    clearTimeout(timer); clearTimeout(upgrade);
    img.alt = c.title; img.src = fullSrc(row.id);
    const w = win();
    if (base && !prefersPhone() && (w.innerWidth * (w.devicePixelRatio || 1)) > DESKTOP.fallbackW) {   // a desktop wider than 1920 px: the 3840 file once it is fetched
      const big = new Image(), want = row.id, url = wallpapersOf(row, { base }).desktop.url; big.onload = () => { if (picOf(cur)?.row.id === want) img.src = url; }; big.src = url;
    }
    geo.querySelector('b').textContent = c.place; geo.querySelector('span').textContent = c.coords;
    count.textContent = `${cur + 1} of ${seq.length}`;
    full.querySelector('.al-nav.prev').hidden = seq.length < 2; full.querySelector('.al-nav.next').hidden = seq.length < 2;
    pills.innerHTML = files.map((f) => `<a class="al-pill" data-dl="${f.kind}" href="${esc(f.url)}" download="${esc(f.name)}" aria-label="${esc(f.aria)}">${esc(f.label)}</a>`).join('');
    fullLive.textContent = `${c.title}. ${c.place}, ${c.coords}. Picture ${cur + 1} of ${seq.length}.`;
    if (touch() && files[0] && !blobs.has(files[0].url)) {   // a touch device: the first pill's file, once the picture has stayed on screen
      const f = files[0];
      timer = setTimeout(async () => { try { const r = await fetcher(f.url); if (r?.ok) blobs.set(f.url, await r.blob()); } catch { /* the link below still downloads it */ } }, ALBUM.prefetchMs);
    }
  }
  function openFull(i, { focus = true } = {}) {
    if (i < 0 || i >= seq.length) return;
    cur = i; paintFull(); el.dataset.full = '';
    if (focus) requestAnimationFrame(() => { try { full.focus({ preventScroll: true }); } catch { /* an old engine */ } });
  }
  function closeFull() {
    if (!el.hasAttribute('data-full')) return;
    clearTimeout(timer); clearTimeout(upgrade);
    delete el.dataset.full;
    const p = picOf(cur);
    if (p) {   // the book opens where the picture is
      const si = tabs.findIndex((t) => t.id === p.tab), k = tabs[si].stills.findIndex((r) => r.id === p.row.id), page = Math.floor(k / ALBUM.perPage);
      go(si, lay.one ? page : Math.floor(page / 2), 0);
      const m = spread.querySelector(`[data-pic="${p.row.id}"]`); try { m?.focus({ preventScroll: true }); } catch { /* fine */ }
    }
    cur = -1;
  }
  function turn(d) { if (seq.length > 1) { cur = (cur + d + seq.length) % seq.length; paintFull(); } }

  const crossOrigin = (u) => { try { return new URL(u, win().location.href).origin !== win().location.origin; } catch { return false; } };
  async function download(a, ev) {   // a touch device with the file in hand: the share sheet inside this tap; a file on another host: fetched and saved from a blob (a cross-origin `download` link only opens a tab); else the link's own download
    const kind = a.dataset.dl, p = picOf(cur); if (!p) return;
    const f = fileList(p.row).find((x) => x.kind === kind); if (!f) return;
    const blob = blobs.get(f.url);
    if (touch() && blob) { ev.preventDefault(); try { await saveFile(blob, f.name, { share: true, doc, nav }); } catch { /* nothing more to try */ } return; }
    if (!crossOrigin(f.url)) return;   // the same host: the link downloads it
    ev.preventDefault();
    try {
      const r = await fetcher(f.url); if (!r?.ok) throw new Error('fetch');
      const b = await r.blob(); blobs.set(f.url, b);
      await saveFile(b, f.name, { share: touch(), doc, nav });
    } catch { try { win().open(f.url, '_blank', 'noopener'); } catch { /* nothing more to try */ } }   // the host sent no CORS header: open the file itself
  }

  // ---- input ----
  el.addEventListener('click', (ev) => {
    const t = ev.target.closest?.('[data-tab],[data-step],[data-close],[data-pic],[data-credits],[data-nav],[data-unfull],[data-dl]'); if (!t) return;
    if (t.dataset.dl) { ev.stopPropagation(); download(t, ev); return; }
    ev.stopPropagation();
    if (t.dataset.close != null) close();
    else if (t.dataset.unfull != null) closeFull();
    else if (t.dataset.nav) turn(+t.dataset.nav);
    else if (t.dataset.tab) toTab(t.dataset.tab);
    else if (t.dataset.step && t.getAttribute('aria-disabled') !== 'true') stepIn(+t.dataset.step);
    else if (t.dataset.pic) openFull(seq.findIndex((s) => s.row.id === t.dataset.pic));
    else if (t.dataset.credits != null) { close(); onCredits?.(); }
  });
  bookEl.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  full.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  // a swipe through the pictures on a touch device
  let sx = null;
  full.addEventListener('touchstart', (e) => { sx = e.touches?.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
  full.addEventListener('touchend', (e) => { if (sx == null) return; const dx = (e.changedTouches?.[0]?.clientX ?? sx) - sx; sx = null; if (Math.abs(dx) > 48) turn(dx < 0 ? 1 : -1); }, { passive: true });

  const AS_ARROW = { KeyA: 'ArrowLeft', KeyD: 'ArrowRight', KeyW: 'ArrowUp', KeyS: 'ArrowDown' };
  const focusables = () => [...(el.hasAttribute('data-full') ? full : bookEl).querySelectorAll('.al-mount,.lb-pv:not([aria-disabled=true]),.lb-close,.al-cred,.al-pill,.al-nav:not([hidden]),.al-x')];
  const onKey = (e) => {
    if (!isUp() || e.metaKey || e.ctrlKey || e.altKey) return;
    const a = doc.activeElement, code = AS_ARROW[e.code] ?? e.code, inFull = el.hasAttribute('data-full');
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    if (inFull) {
      if (code === 'ArrowRight' || code === 'ArrowLeft') { stop(); if (!e.repeat) turn(code === 'ArrowRight' ? 1 : -1); }
      else if (code === 'Tab') { stop(); const f = focusables(); if (f.length) { const k = f.indexOf(a); f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length].focus(); } }
      else if ((code === 'Enter' || code === 'Space') && a && full.contains(a) && a !== full && a.tagName !== 'BODY') { stop(); a.click(); }
      else if (code === 'ArrowUp' || code === 'ArrowDown') stop();
      return;
    }
    const onTab = !!a?.closest?.('.lb-tab');
    if (code === 'Tab') { stop(); step(e.shiftKey ? -1 : 1); if (onTab) tabsEl.querySelector('[aria-selected=true]')?.focus(); }
    else if (code === 'ArrowRight' || code === 'ArrowLeft') { stop(); if (!e.repeat) stepIn(code === 'ArrowRight' ? 1 : -1); }
    else if (code === 'ArrowDown' || code === 'ArrowUp') {
      stop(); const d = code === 'ArrowDown' ? 1 : -1;
      if (onTab || !bookEl.contains(a) || a === bookEl) { const si = (sec + d + tabs.length) % tabs.length; go(si, 0, d); tabsEl.querySelector('[aria-selected=true]')?.focus(); }
      else { const f = focusables(), k = f.indexOf(a); f[(k + d + f.length) % f.length]?.focus(); }
    } else if ((code === 'Enter' || code === 'Space') && a && bookEl.contains(a) && a !== bookEl) {
      stop();
      if (a.dataset.pic) openFull(seq.findIndex((s) => s.row.id === a.dataset.pic)); else a.click();
    } else if ((code === 'Enter' || code === 'Space') && (!a || a === bookEl)) {   // nothing in focus: the first picture of this page
      stop(); const m = spread.querySelector('[data-pic]'); if (m) openFull(seq.findIndex((s) => s.row.id === m.dataset.pic));
    }
  };
  const isUp = () => state === 'open' || state === 'opening';
  const focus = pageFocus();
  let offKeys;
  if (focus) {
    const h = focus.add({ id: 'album', at: 'book', modal: true, active: isUp, keys: [...Object.keys(AS_ARROW), 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'Enter', 'Space'],
      onKey, onEsc: () => { if (el.hasAttribute('data-full')) { closeFull(); return true; } return false; }, close, inside: (t) => el.contains(t), outside: 'close' });
    offKeys = () => h.remove();
  } else {
    addEventListener('keydown', onKey, true);
    const onEsc = (e) => { if (isUp() && (e.code === 'Escape' || e.key === 'Escape')) { e.preventDefault(); e.stopPropagation(); if (el.hasAttribute('data-full')) closeFull(); else close(); } };
    addEventListener('keydown', onEsc, true);
    const offOutside = closeOnOutside({ isOpen: isUp, inside: (t) => el.contains(t), close, esc: false });
    offKeys = () => { removeEventListener('keydown', onKey, true); removeEventListener('keydown', onEsc, true); offOutside(); };
  }
  let rz = 0;
  const onResize = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { if (state === 'closed') { lay = null; return; } if (layout()) { const id = built[sec].id; build(); sec = Math.max(0, built.findIndex((b) => b.id === id)); sp = Math.min(sp, built[sec].spreads.length - 1); draw(0); } }); };
  addEventListener('resize', onResize);

  // ---- open, close ----
  const skin = () => { const up = doc.getElementById('lk-load'); return up && !up.hasAttribute('data-off') && up.dataset.state !== 'gone' ? 'sand' : 'navy'; };   // sand over the menu, navy over the live lake
  function open() {
    if (isUp()) return;
    const s = skin(); if (s !== lastSkin) { el.dataset.skin = s; lastSkin = s; }
    layout(); build(); drawTabs();
    note.textContent = creditLine({ boats: tabs.some((t) => t.id === 'boats') });
    sec = 0; sp = 0;
    returnFocus = doc.activeElement && doc.activeElement !== doc.body && !el.contains(doc.activeElement) ? doc.activeElement : null;
    state = 'opening'; el.dataset.state = 'opening';
    draw(0);
    onOpen?.();
    requestAnimationFrame(() => { try { bookEl.focus({ preventScroll: true }); } catch { /* an old engine */ } });
    setTimeout(() => { if (state === 'opening') { state = 'open'; el.dataset.state = 'open'; } }, 340);
  }
  function close() {
    if (state === 'closed' || state === 'closing') return;
    delete el.dataset.full; clearTimeout(timer); cur = -1;
    state = 'closing'; el.dataset.state = 'closing';
    const back = returnFocus; returnFocus = null;
    if (el.contains(doc.activeElement)) { try { if (back?.isConnected) back.focus({ preventScroll: true }); else doc.activeElement.blur(); } catch { /* fine */ } }
    onClose?.();
    setTimeout(() => { if (state === 'closing') { state = 'closed'; el.dataset.state = 'closed'; blobs.clear(); } }, 340);
  }
  function dispose() { offKeys(); removeEventListener('resize', onResize); clearTimeout(timer); el.remove(); }

  return {
    el, open, close, dispose, toggle: () => (isUp() ? close() : open()),
    get isOpen() { return isUp(); }, get state() { return state; }, get tabs() { return tabs.map((t) => t.id); }, get section() { return built?.[sec]?.id ?? null; },
    get pictures() { return seq.map((s) => s.row.id); }, get full() { return el.hasAttribute('data-full') ? picOf(cur)?.row.id ?? null : null; }, get layout() { return lay; },
    openFull: (id) => openFull(seq.findIndex((s) => s.row.id === id)), closeFull,
  };
}
