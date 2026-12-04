// The Photobook: the best views of the lake, as a real photobook. On a desktop or a tablet it opens where Setup's card sits, on the left,
// as large as that place allows, and the live lake shows on the right with the boat framed beside it (a page over the live lake:
// ui/lakePage.js openOver); the Menu card steps aside while it is open. A phone
// shows it full screen, one print a page. Esc closes it back to the menu. Its own chunk, fetched on the first press (front.js photobookOver).
//   tabs     index tabs out of the top edge, by place (Emerald Bay · … · After dark; a place with no picture has no tab, so no
//            placeholder), each start's signature first; Boats joins when its plates exist (v2/ui/photobookData.js)
//   pages    warm photobook paper in a lake-blue cloth cover: large prints with a white border, four photo corners and a small fixed tilt
//            each, the caption written with the print (the title in the photobook's italic, the place and the coordinates in small caps);
//            up to three prints a page on a desktop, a large one across the top and the rest below it, sized to fill the page (see
//            photobookLayout); no header (the open tab names the place); a phone: one print a page, its caption and the credit line beside
//            it. The credit line sits quietly at the desktop foot; the close is a round button at the tab row's right end.
//   full     a press (or Enter) opens a picture full screen on navy: ← → walk the pictures (a tab, then the next), Esc or × back to the
//            book; two download pills (desktop, phone where a file exists), the geo line bottom right
//   keys     through the page's focus stack (src/ui/focusStack.js): Tab turns pages, ← → inside a tab, ↑ ↓ between tabs (W A S D too),
//            Enter opens the picture in focus, Esc closes
//   save     a desktop: a link with `download` (a file on another host is fetched and saved from a blob); a touch device: the share sheet
//            (Save Image, wallpapers are set from Photos), with the file fetched after the picture has stayed on screen a second, else the link
//   photobookLayout({ vw, vh, phone, touch, safe })  → the book's box and each page plan's print sizes (pure); pagesOf(list, n) → its pages
//   const photobook = createPhotobook({ onCredits }); photobook.open(); photobook.close(); photobook.isOpen
import { BOOK_CSS } from './bookCss.js';
import { uniqueFaces } from '../../src/ui/fontFaces.js';
import { pageFocus } from '../../src/ui/focusStack.js';
import { closeOnOutside } from '../../src/ui/cardClose.js';
import { saveFile } from '../../src/ui/photo.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { openOver, pagePlace } from './lakePage.js';   // Setup's place, over the live lake
import { photobookTabs, flatten, captionOf, wallpapersOf, thumbSrc, printSrcset, fullSrc, creditLine, DESKTOP } from './photobookData.js';

export const WALLPAPER_BASE = (() => { try { return import.meta.env?.VITE_WALLPAPER_BASE ?? ''; } catch { return ''; } })();   // set at build once the full files are on the wallpaper host
export const PHOTOBOOK = Object.freeze({ prefetchMs: 1000, maxTilt: 1.4 });

// ---- the layout (pure) ----
// Desktop and tablet: Setup's card's place (left margin about 4.7 % of the width, the card's width about 51 %), the whole height under
// the tabs. Phone (a narrow screen, or under 720 x 480): the screen inside its safe area. Inside a page: the binding's gutter on the
// left, the prints, the foot (the credit line and the pager). The open tab names the place, so the page carries no header.
// A page holds up to three prints, laid as a hand lays them in a real photobook, sized to fill the page:
//   1  one print across the page, its caption beneath (a phone: the caption beside it)
//   2  a large print across the top, the second below it with its caption beside it (or the two down the page, captions beneath,
//      when that gives more print: a tall, narrow page)
//   3  a large print on top, a pair side by side beneath it, each caption beneath its print
// A print is 16:9 inside a white border; a caption beneath is its title line and one geo line (two on a narrow print).
export function photobookLayout({ vw = 1280, vh = 720, phone = false, touch = false, safe = { l: 0, r: 0, t: 0, b: 0 } } = {}) {
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const one = phone || vw < 720 || vh < 480;
  const s = one ? clamp(Math.min(vw / 860, vh / 520), 0.78, 1) : clamp(Math.min(vw / 1280, vh / 720), 0.84, 1.3);
  const tabH = one ? Math.max(28, 34 * s) : Math.max(touch ? 48 : 30, 34 * s);   // the close sits at the tab row's right end on a desktop
  let x, y, W, H;
  if (one) {
    x = (safe.l || 0) + 10; W = vw - (safe.l || 0) - (safe.r || 0) - 20;
    y = (safe.t || 0) + 4 + tabH - 4 * s; H = vh - y - Math.max(8, safe.b || 0);
  } else {
    x = pagePlace(vw).x;
    y = 8 * s + tabH - 4 * s; H = vh - y - 12 * s;
    W = Math.min(0.51 * vw, H * 1.02, 1000);
  }
  const cover = 7 * s, gutter = 30 * s, right = 18 * s, top = 12 * s;
  const b = 7 * s, t = 10 * s, g = 16 * s;   // a print's border, the room its tilt and shadow take, the gap between prints
  const iw = Math.floor(W - 2 * cover - gutter - right);
  const fs = Math.max(15, 15 * s), foot = one ? 36 : Math.ceil(Math.ceil(70 * fs / (iw - 8)) * fs * 1.35 + 14 * s);   // the desktop foot: the credit line (about 70 em) on as many lines as it takes
  const ih = Math.floor(H - 2 * cover - top - foot - 6 * s);
  const title = 26 * s, geo = 20 * s, capGap = 8 * s, capMin = 165 * s;
  const capB = (w) => capGap + title + (w >= 430 * s ? 1 : 2) * geo;   // a caption beneath a print w wide
  const hOf = (w) => w * 9 / 16 + 2 * b + t;   // a print's block, without its caption
  const wFor = (h) => (h - 2 * b - t) * 16 / 9;   // the widest print a block h high takes
  const full = iw - 2 * b - t;
  const fl = (v) => Math.max(0, Math.floor(v));
  // one print
  const loneW = fl(Math.min(full, wFor(ih - capB(full))));
  const sideW = fl(Math.min(iw - 2 * b - g - capMin, wFor(ih)));   // a phone: the caption beside it
  const p1 = one ? { rows: [[{ w: sideW, at: 'l', cw: fl(iw - sideW - 2 * b - g) }]] } : { rows: [[{ w: loneW, at: 'below' }]] };
  // two prints: a large one on top, the second beside its caption below; or the two down the page
  const h1 = hOf(full) + capB(full), w2 = fl(Math.min(iw - 2 * b - g - capMin, wFor(ih - h1 - g)));
  const heroSide = { rows: [[{ w: fl(full), at: 'below' }], [{ w: w2, at: 'l', cw: fl(iw - w2 - 2 * b - g) }]], area: full * full + w2 * w2 };
  let ws = Math.min(full, wFor((ih - g) / 2 - capB(full))); ws = Math.min(full, wFor((ih - g) / 2 - capB(ws)));
  const down = { rows: [[{ w: fl(ws), at: 'below', lean: 'l' }], [{ w: fl(ws), at: 'below', lean: 'r' }]], area: 2 * ws * ws };
  const p2 = one ? null : (w2 >= 0.3 * full && heroSide.area >= down.area ? heroSide : down);
  // three prints: the pair as wide as half the page allows, the top print as large as the height left
  const pairCap = (w) => wFor(ih - g - (hOf(w) + capB(w)) - capB(full)) ;
  let wp = (iw - g) / 2 - 2 * b - t;
  let wh = Math.min(full, pairCap(wp));
  if (wh < wp * 1.4) {   // a short page: shrink the pair until the top print is clearly the large one
    for (let k = 0; k < 40 && wh < wp * 1.4; k++) { wp *= 0.97; wh = Math.min(full, pairCap(wp)); }
  }
  const p3 = one ? null : { rows: [[{ w: fl(wh), at: 'below' }], [{ w: fl(wp), at: 'below' }, { w: fl(wp), at: 'below' }]] };
  return { one, s: +s.toFixed(4), x: Math.round(x), y: Math.round(y), W: Math.round(W), H: Math.round(H), tabH: Math.round(tabH), iw, ih,
    foot, perPage: one ? 1 : 3, plans: { 1: p1, 2: p2, 3: p3 } };
}

// a place's pictures shared out over its pages, at most perPage a page and as even as it goes (5 → 3 + 2, 4 → 2 + 2), so no page is left
// with a lone print while another is full
export function pagesOf(list, perPage) {
  if (!list.length) return [[]];
  const n = Math.ceil(list.length / perPage), out = []; let i = 0;
  for (let k = 0; k < n; k++) { const m = Math.ceil((list.length - i) / (n - k)); out.push(list.slice(i, i + m)); i += m; }
  return out;
}

// a print's tilt and its nudge off the line, fixed by its id (the same every time the book opens)
export function printPose(id) {
  let h = 2166136261;
  for (const c of String(id)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; }
  const t = ((h % 1000) / 999) * 2 - 1, d = (((h >>> 10) % 1000) / 999) * 2 - 1;
  return { tilt: +(t * PHOTOBOOK.maxTilt).toFixed(2), dy: +(d * 5).toFixed(1) };
}

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

const PHOTOBOOK_CSS = `
.lk-photobook.lb{z-index:calc(var(--lk-z-card,20) + 1);--pb-paper:#EBE1CB;--pb-paper2:#E3D7BD;--pb-cloth:#1D3F78;--pb-cloth2:#17345F;--pb-print:#FBF8F1;--pb-corner:#232A45;--pb-ink:rgb(28 35 64/.9)}
/* the shared sheet's tokens (bookCss.js) in the photobook's sand and navy ink */
.lk-photobook.lb{--lb-board:#E4DAC6;--lb-edge:rgb(28 35 64/.55);--lb-paper:#F6F1E7;--lb-paper2:#EFE6D2;--lb-ink:#1C2340;--lb-soft:rgb(28 35 64/.74);
  --lb-faint:rgb(28 35 64/.42);--lb-rule:rgb(46 108 178/.26);--lb-col:rgb(46 108 178/.34);--lb-margin:rgb(176 122 42/.6);--lb-stamp:#2E6CB2;--lb-stampbg:rgb(46 108 178/.07);
  --lb-tab:#E4DAC6;--lb-tabink:#1C2340;--lb-tabc:#C6E6EA;--lb-tabcink:#1C2340;--lb-shadow:0 18px 50px rgb(40 30 10/.38),0 2px 6px rgb(40 30 10/.25);--lb-gutter:rgb(60 48 28/.22);
  --lb-focus:rgb(28 35 64/.8)}
/* the cover: lake-blue book cloth, a fine weave */
.lk-photobook .lb-cover{background:repeating-linear-gradient(0deg,rgb(255 255 255/.035) 0 1px,transparent 1px 3px),repeating-linear-gradient(90deg,rgb(0 0 0/.06) 0 1px,transparent 1px 3px),linear-gradient(160deg,var(--pb-cloth),var(--pb-cloth2));
  box-shadow:0 18px 50px rgb(10 14 30/.5),0 2px 6px rgb(10 14 30/.35),inset 0 0 0 1px rgb(255 255 255/.08)}
.lk-photobook .lb-spread{inset:calc(7px*var(--s));border-radius:calc(2px*var(--s))}
/* the page: warm photobook paper, bent into the binding on the left */
.lk-photobook .lb-page.one{padding:calc(12px*var(--s)) calc(18px*var(--s)) 0 calc(30px*var(--s));color:var(--pb-ink);
  background:radial-gradient(130% 100% at 60% 35%,var(--pb-paper) 0%,var(--pb-paper2) 100%);
  box-shadow:inset calc(16px*var(--s)) 0 calc(16px*var(--s)) calc(-12px*var(--s)) rgb(60 44 20/.38),inset 0 0 calc(30px*var(--s)) rgb(90 70 40/.10)}
.lk-photobook .lb-page::after{left:calc(11px*var(--s));width:calc(2px*var(--s));background:linear-gradient(90deg,rgb(60 44 20/.22),rgb(255 255 255/.35))}
.lk-photobook .lb-body{overflow:hidden}
.lk-photobook .pb-body{height:100%;display:flex;flex-direction:column;justify-content:space-evenly}
/* a row of the page's plan: one print, or a pair side by side */
.lk-photobook .pb-row{display:flex;justify-content:center;align-items:flex-start;gap:calc(26px*var(--s))}
.lk-photobook .pb-row:has(> [data-lean]){display:block}
/* a mount: the print and its caption beside it, or beneath it */
.lk-photobook .pb-mount{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:calc(18px*var(--s));cursor:pointer;color:var(--pb-ink);-webkit-tap-highlight-color:transparent;transform:translateY(var(--dy,0px))}
.lk-photobook .pb-mount[data-at=r]{flex-direction:row-reverse}
.lk-photobook .pb-mount[data-at=below]{flex-direction:column;align-items:center;gap:calc(10px*var(--s))}
.lk-photobook .pb-mount[data-lean=l]{margin-right:auto}.lk-photobook .pb-mount[data-lean=r]{margin-left:auto}
.lk-photobook .pb-mount[data-lean]{display:flex;width:max-content}
.lk-photobook .pb-print{position:relative;flex:none;display:block;width:var(--pw);padding:calc(7px*var(--s));background:var(--pb-print);transform:rotate(var(--tilt,0deg));
  box-shadow:0 1px 1.5px rgb(50 36 14/.35),0 calc(7px*var(--s)) calc(16px*var(--s)) calc(-5px*var(--s)) rgb(50 36 14/.45);transition:transform .18s ease,box-shadow .18s ease}
.lk-photobook .pb-print img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;background:#D9CDB2}
/* four photo corners, dark paper over the print's corners */
.lk-photobook .pb-print::after{content:'';position:absolute;inset:calc(-3px*var(--s));pointer-events:none;--k:calc(26px*var(--s));
  background:linear-gradient(135deg,var(--pb-corner) 50%,transparent 50%) 0 0/var(--k) var(--k) no-repeat,linear-gradient(225deg,var(--pb-corner) 50%,transparent 50%) 100% 0/var(--k) var(--k) no-repeat,
  linear-gradient(45deg,var(--pb-corner) 50%,transparent 50%) 0 100%/var(--k) var(--k) no-repeat,linear-gradient(315deg,var(--pb-corner) 50%,transparent 50%) 100% 100%/var(--k) var(--k) no-repeat;
  filter:drop-shadow(0 1px 1px rgb(0 0 0/.3))}
.lk-photobook .pb-mount:hover .pb-print{transform:rotate(var(--tilt,0deg)) translateY(-2px);box-shadow:0 2px 3px rgb(50 36 14/.35),0 calc(10px*var(--s)) calc(20px*var(--s)) calc(-5px*var(--s)) rgb(50 36 14/.5)}
.lk-photobook .pb-mount:focus-visible{outline:none}
.lk-photobook .pb-mount:focus-visible .pb-print{outline:2px solid var(--lb-focus);outline-offset:calc(5px*var(--s))}
.lk-photobook .pb-words{display:flex;flex-direction:column;gap:calc(4px*var(--s));width:var(--cw);min-width:0}
.lk-photobook .pb-mount[data-at=r] .pb-words{text-align:right;align-items:flex-end}
.lk-photobook .pb-mount[data-at=below] .pb-words{width:var(--pw);text-align:center;align-items:center;gap:calc(2px*var(--s))}
.lk-photobook .pb-cap{font:italic 400 max(16px,calc(19px*var(--s)))/1.3 'Velia Hand',Georgia,serif;color:var(--pb-ink)}
.lk-photobook .pb-geo{display:block;font:600 max(15px,calc(15px*var(--s)))/1.25 'Velia SC',Georgia,serif;letter-spacing:.06em;color:rgb(28 35 64/.8)}
.lk-photobook .pb-mount[data-at=below] .pb-geos{display:flex;column-gap:.9em;justify-content:center;flex-wrap:wrap}
.lk-photobook .pb-note{margin-top:calc(14px*var(--s));font:italic 400 15px/1.4 'Velia Hand',Georgia,serif;color:rgb(28 35 64/.8)}
/* the foot: the credit line, quiet, then the pager */
.lk-photobook .lb-foot{height:var(--pb-foot,48px);align-items:center;white-space:normal;font-size:15px}
.lk-photobook[data-form=one] .lb-foot{height:36px}
/* a phone: the photobook is the page, on navy (the card it opens from sits under it) */
.lk-photobook .lb-book{z-index:1}   /* its own layer, so the tabs tucked under the cover stay above the phone's backdrop */
.lk-photobook[data-form=one]::before{content:'';position:fixed;inset:0;background:#1C2340;opacity:0;transition:opacity .25s ease}
.lk-photobook[data-form=one]:is([data-state=open],[data-state=opening])::before{opacity:1;pointer-events:auto}
.lk-photobook .pb-credit{flex:1;min-width:0;font:italic 400 max(15px,calc(15px*var(--s)))/1.35 'Velia Hand',Georgia,serif;color:rgb(28 35 64/.8)}
.lk-photobook .pb-cred{all:unset;cursor:pointer;font:500 max(15px,calc(15px*var(--s)))/1 'Jost',sans-serif;font-style:normal;letter-spacing:.03em;color:rgb(28 35 64/.75);text-decoration:underline;text-decoration-color:rgb(28 35 64/.3);text-underline-offset:3px;margin-left:.5em}
.lk-photobook .pb-cred:focus-visible{outline:2px solid var(--lb-focus);outline-offset:2px}
.lk-photobook .lb-pg{flex:none;color:rgb(28 35 64/.8)}
.lk-photobook .lb-pv{color:var(--pb-ink)}
.lk-photobook .lb-close{color:rgb(28 35 64/.75)}
/* a desktop: the close is a round paper button at the tab row's right end, clear of the prints */
.lk-photobook[data-form=page] .lb-close{top:auto;bottom:calc(100% + 2px*var(--s));right:calc(2px*var(--s));width:calc(var(--pb-tabh) - 4px);height:calc(var(--pb-tabh) - 4px);
  background:#E4DAC6;color:#1C2340;box-shadow:inset 0 0 0 1px rgb(28 35 64/.4),0 1px 4px rgb(0 0 0/.18);font-size:calc(22px*var(--s))}
.lk-photobook[data-form=page] .lb-close:hover{background:#EFE6D2}
/* the index tabs out of the top edge: paper, the open one amber and lifted */
.lk-photobook .lb-tabs{top:auto;bottom:calc(100% - 4px*var(--s));left:calc(30px*var(--s));right:calc(var(--pb-tabh) + 12px*var(--s));width:auto;height:var(--pb-tabh);flex-direction:row;align-items:flex-end;gap:calc(4px*var(--s));overflow:hidden}
.lk-photobook .lb-tab{width:auto;min-height:0;height:calc(var(--pb-tabh) - 2px);padding:0 calc(16px*var(--s)) calc(4px*var(--s));border-radius:calc(7px*var(--s)) calc(7px*var(--s)) 0 0;background:#E4DAC6;color:#1C2340;
  box-shadow:inset 0 0 0 1px rgb(28 35 64/.4),0 -1px 4px rgb(0 0 0/.15);transform:translateY(calc(6px*var(--s)))}
.lk-photobook .lb-tab.common{background:#C6E6EA}
.lk-photobook .lb-tab:hover{transform:translateY(calc(3px*var(--s)))}
.lk-photobook .lb-tab[aria-selected=true]{background:#F7C060;transform:none;box-shadow:inset 0 0 0 1px rgb(28 35 64/.55),0 -2px 6px rgb(0 0 0/.22)}
:root[data-hand=touch] .lk-photobook .lb-tab{min-height:0}
/* the full-screen view: the picture contained on navy, the geo line bottom right, the pills bottom left */
.lk-photobook .pb-full{position:fixed;inset:0;z-index:20;background:#1C2340;color:#EFE6D2;opacity:0;visibility:hidden;pointer-events:none;transition:opacity .22s ease,visibility 0s linear .22s}
.lk-photobook[data-full] .pb-full{opacity:1;visibility:visible;pointer-events:auto;transition:opacity .22s ease}
.lk-photobook .pb-full:focus{outline:none}
.lk-photobook .pb-img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;user-select:none;-webkit-user-drag:none}
.lk-photobook .pb-geoline{position:absolute;right:max(20px,2.2vw);bottom:max(18px,3vh);text-align:right;text-shadow:0 0 3px rgb(0 0 0/.9),0 1px 12px rgb(0 0 0/.8);pointer-events:none}
.lk-photobook .pb-geoline b{display:block;font:500 max(15px,1.15vw)/1.2 'Velia Sub A',Georgia,serif;letter-spacing:.02em}
.lk-photobook .pb-geoline span{display:block;font:300 max(13px,.95vw)/1.3 'Jost',sans-serif;letter-spacing:.16em;text-transform:uppercase;opacity:.9}
.lk-photobook .pb-pills{position:absolute;left:max(20px,2.2vw);bottom:max(14px,2.6vh);display:flex;gap:10px;flex-wrap:wrap}
.lk-photobook .pb-pill{box-sizing:border-box;display:inline-flex;align-items:center;min-height:44px;padding:0 18px;border:1px solid rgb(28 35 64/.55);border-radius:999px;background:#F6F1E7;color:#1C2340;
  font:500 14.5px/1 'Jost',sans-serif;letter-spacing:.05em;text-decoration:none;cursor:pointer;white-space:nowrap;-webkit-tap-highlight-color:transparent}
.lk-photobook .pb-pill:hover{background:#fff}
.lk-photobook .pb-pill:focus-visible,.lk-photobook .pb-x:focus-visible,.lk-photobook .pb-nav:focus-visible{outline:2px solid #F7C060;outline-offset:3px}
.lk-photobook .pb-x,.lk-photobook .pb-nav{all:unset;box-sizing:border-box;position:absolute;display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:50%;
  background:rgb(19 25 50/.55);color:#EFE6D2;font:300 28px/1 'Jost',sans-serif;cursor:pointer;-webkit-tap-highlight-color:transparent}
.lk-photobook .pb-x{top:max(14px,2vh);right:max(14px,1.6vw)}
.lk-photobook .pb-nav{top:50%;margin-top:-24px}.lk-photobook .pb-nav.prev{left:max(12px,1.4vw)}.lk-photobook .pb-nav.next{right:max(12px,1.4vw)}
.lk-photobook .pb-nav[hidden]{display:none}
.lk-photobook .pb-x:hover,.lk-photobook .pb-nav:hover{background:rgb(19 25 50/.8)}
.lk-photobook .pb-count{position:absolute;left:max(20px,2.2vw);top:max(18px,2.4vh);font:500 13px/1 'Jost',sans-serif;letter-spacing:.14em;text-transform:uppercase;opacity:.8;text-shadow:0 1px 6px rgb(0 0 0/.6)}
/* a phone: the caption, the geo line and the pills stand in a column on the right, not over the picture */
.lk-photobook[data-form=one] .pb-full .pb-img{right:min(34%,280px);width:auto;width:calc(100% - min(34%,280px))}
.lk-photobook[data-form=one] .pb-geoline{position:absolute;left:auto;right:12px;width:calc(min(34%,280px) - 24px);bottom:auto;top:96px;text-align:left}
.lk-photobook[data-form=one] .pb-pills{left:auto;right:12px;width:calc(min(34%,280px) - 24px);bottom:12px;flex-direction:column}
.lk-photobook[data-form=one] .pb-pill{justify-content:center;min-height:44px;padding:0 10px;font-size:14px}
.lk-photobook[data-form=one] .pb-nav{width:44px;height:44px;margin-top:-22px}.lk-photobook[data-form=one] .pb-nav.next{right:calc(min(34%,280px) + 8px)}
.lk-photobook[data-form=one] .pb-x{right:12px;top:10px}
.lk-photobook[data-form=one] .pb-geoline b{font-size:15px}.lk-photobook[data-form=one] .pb-geoline span{font-size:13px}
.lk-photobook[data-form=one] .pb-count{display:none}
@media (prefers-reduced-motion:reduce){.lk-photobook .pb-full,.lk-photobook .pb-print{transition:none}}
`;

export function createPhotobook({
  rows = CURRENT_WATERS?.stillRows ?? [], region = CURRENT_WATERS?.region ?? '', base = WALLPAPER_BASE, boats = false,
  onOpen = null, onClose = null, onCredits = null, doc = globalThis.document, nav = globalThis.navigator, fetcher = (...a) => globalThis.fetch?.(...a), reducedMotion = null,
} = {}) {
  if (!doc) return null;
  if (!doc.getElementById('lk-photobook-css')) {
    const st = doc.createElement('style'); st.id = 'lk-photobook-css';
    st.textContent = uniqueFaces(BOOK_CSS.replaceAll('.lk-log.lb', '.lk-photobook.lb')) + PHOTOBOOK_CSS;   // the Logbook's sheet on this book's own root class
    doc.head.appendChild(st);
  }
  const tabs = photobookTabs(rows, { boats }), seq = flatten(tabs);
  const win = () => doc.defaultView ?? globalThis;
  const rm = () => reducedMotion ?? (win().matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
  const touch = () => doc.documentElement.dataset.hand === 'touch';
  const narrow = () => (doc.documentElement.dataset.screen ?? '').split(/\s+/).includes('narrow');
  let endOver = null;   // the page over the live lake while the book is open (lakePage.js)

  const el = doc.createElement('div'); el.className = 'lk-photobook lb'; el.dataset.state = 'closed';
  el.innerHTML = `<div class="lb-book" role="dialog" aria-label="Photobook" aria-modal="false" tabindex="-1" aria-describedby="pb-keys"><div class="lb-cover"></div>
    <div class="lb-spread" id="pb-pages" role="tabpanel"></div>
    <div class="lb-tabs" role="tablist" aria-label="Photobook: places"></div>
    <button class="lb-close" type="button" data-close aria-label="close the photobook">×</button>
    <span class="lb-sr" id="pb-keys">Tab turns the page; the left and right arrows turn inside a place; the up and down arrows move between places; Enter opens a picture full screen; Escape closes.</span><span class="lb-sr" aria-live="polite"></span></div>
    <div class="pb-full" role="dialog" aria-label="Picture" aria-modal="true" tabindex="-1"><img class="pb-img" alt="" decoding="async">
      <span class="pb-count" aria-hidden="true"></span>
      <button class="pb-nav prev" type="button" data-nav="-1" aria-label="previous picture">‹</button><button class="pb-nav next" type="button" data-nav="1" aria-label="next picture">›</button>
      <button class="pb-x" type="button" data-unfull aria-label="back to the photobook">×</button>
      <div class="pb-geoline"><b></b><span></span></div><div class="pb-pills"></div><span class="lb-sr" aria-live="polite"></span></div>`;
  doc.body.appendChild(el);
  const bookEl = el.querySelector('.lb-book'), spread = el.querySelector('.lb-spread'), tabsEl = el.querySelector('.lb-tabs'),
    live = bookEl.querySelector('[aria-live]'), full = el.querySelector('.pb-full'), img = full.querySelector('.pb-img'),
    pills = full.querySelector('.pb-pills'), geo = full.querySelector('.pb-geoline'), count = full.querySelector('.pb-count'), fullLive = full.querySelector('[aria-live]');

  let state = 'closed', sec = 0, pg = 0, lay = null, built = null, returnFocus = null, cur = -1, timer = 0;
  const blobs = new Map();   // a file's url → its blob, once the picture has stayed on screen

  // ---- the pages ----
  function safeArea() {   // the phone's notch and home bar, read once per layout from a probe
    const p = doc.createElement('div');
    p.style.cssText = 'position:fixed;visibility:hidden;pointer-events:none;inset:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    doc.body.appendChild(p);
    const cs = win().getComputedStyle?.(p), n = (k) => parseFloat(cs?.[k]) || 0, out = { t: n('paddingTop'), r: n('paddingRight'), b: n('paddingBottom'), l: n('paddingLeft') };
    p.remove(); return out;
  }
  function layout() {
    const w = win(), vw = w.innerWidth || 1280, vh = w.innerHeight || 720;
    const L = photobookLayout({ vw, vh, phone: narrow(), touch: touch(), safe: safeArea() });
    el.style.setProperty('--s', String(L.s)); el.style.setProperty('--pb-tabh', `${L.tabH}px`); el.style.setProperty('--pb-foot', `${L.foot}px`); el.dataset.form = L.one ? 'one' : 'page';
    Object.assign(bookEl.style, { left: `${L.x}px`, top: `${L.y}px`, width: `${L.W}px`, height: `${L.H}px` });
    const changed = !lay || lay.one !== L.one || lay.W !== L.W || lay.H !== L.H;
    lay = L;
    return changed;
  }
  function build() { built = tabs.map((t) => ({ id: t.id, name: t.name, n: t.stills.length, pages: pagesOf(t.stills, lay.perPage) })); }
  const mountHtml = (row, m) => {   // m: the slot's size and caption side from the page's plan
    const c = captionOf(row, region), p = printPose(row.id), below = m.at === 'below';
    const geos = `<span class="pb-geo">${esc(row.name)}</span><span class="pb-geo">${esc(c.coords)}</span>`;
    return `<button class="pb-mount" type="button" data-pic="${esc(row.id)}" data-at="${m.at}"${m.lean ? ` data-lean="${m.lean}"` : ''} style="--pw:${m.w}px;--cw:${m.cw ?? m.w}px;--tilt:${p.tilt}deg;--dy:${below ? 0 : p.dy}px">`
      + `<span class="pb-print"><img src="${esc(thumbSrc(row.id))}" srcset="${esc(printSrcset(row.id))}" sizes="${m.w}px" alt="" width="640" height="360" loading="lazy" decoding="async"></span>`
      + `<span class="pb-words"><span class="pb-cap">${esc(c.title)}</span>${below ? `<span class="pb-geos">${geos}</span>` : geos}${lay.one ? `<span class="pb-note">${esc(creditLine({ boats: tabs.some((x) => x.id === 'boats') }))}</span>` : ''}</span></button>`;
  };
  function pageHtml() {
    const t = built[sec], n = t.pages.length, list = t.pages[pg], plan = lay.plans[Math.max(1, list.length)];
    const pager = n > 1 ? `<span class="lb-pg"><button class="lb-pv" type="button" data-step="-1" aria-label="previous page"${pg === 0 ? ' aria-disabled="true"' : ''}>‹</button><span>${pg + 1} of ${n}</span><button class="lb-pv" type="button" data-step="1" aria-label="next page"${pg === n - 1 ? ' aria-disabled="true"' : ''}>›</button></span>` : '';
    const cred = '<button class="pb-cred" type="button" data-credits>Credits</button>';
    const credit = lay.one ? `<span class="pb-credit">${cred}</span>` : `<span class="pb-credit">${esc(creditLine({ boats: tabs.some((x) => x.id === 'boats') }))}${cred}</span>`;
    let k = 0;
    const rows = plan.rows.map((r) => `<div class="pb-row">${r.map((m) => (list[k] ? mountHtml(list[k++], m) : '')).join('')}</div>`).join('');
    return `<div class="lb-page one"><div class="lb-body"><div class="pb-body">${rows}</div></div><div class="lb-foot">${credit}${pager}</div></div>`;
  }
  function drawTabs() {
    tabsEl.innerHTML = tabs.map((t, i) => `<button class="lb-tab${t.id === 'dark' || t.id === 'boats' ? ' common' : ''}" type="button" role="tab" id="pb-tab-${t.id}" data-tab="${t.id}" aria-controls="pb-pages" aria-selected="${i === sec}" tabindex="${i === sec ? 0 : -1}"><span class="lg">${esc(t.name)}</span><span class="sh">${esc(t.short)}</span></button>`).join('');
  }
  function fitTabs() {   // the long names when the row fits across the top edge, else the short ones
    for (const k of ['long', 'short']) { el.dataset.tabs = k; if (tabsEl.scrollWidth <= tabsEl.clientWidth + 1) break; }
  }
  function draw(dir = 0) {
    if (!built) return;
    sec = Math.max(0, Math.min(sec, built.length - 1)); pg = Math.max(0, Math.min(pg, built[sec].pages.length - 1));
    spread.innerHTML = pageHtml();
    spread.setAttribute('aria-labelledby', `pb-tab-${built[sec].id}`);
    for (const t of tabsEl.querySelectorAll('[data-tab]')) { const on = t.dataset.tab === built[sec].id; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; }
    el.dataset.section = built[sec].id; el.dataset.page = String(pg);
    live.textContent = `${built[sec].name}, page ${pg + 1} of ${built[sec].pages.length}`;
    fitTabs();
    if (dir && state !== 'closed' && !rm()) { spread.classList.remove('fade'); void spread.offsetWidth; spread.classList.add('fade'); }
  }

  // ---- turning ----
  function go(si, pi, dir = 0) { sec = si; pg = pi; draw(dir); }
  function step(d) {   // Tab: through the whole book, a tab at a time
    let si = sec, pi = pg + d;
    if (pi >= built[si].pages.length) { si = (si + 1) % built.length; pi = 0; } else if (pi < 0) { si = (si - 1 + built.length) % built.length; pi = built[si].pages.length - 1; }
    go(si, pi, d);
  }
  function stepIn(d) { const pi = pg + d; if (pi < 0 || pi >= built[sec].pages.length) return; go(sec, pi, d); }
  function toTab(id) { const si = tabs.findIndex((t) => t.id === id); if (si >= 0 && si !== sec) go(si, 0, si > sec ? 1 : -1); }

  // ---- the full-screen view ----
  const picOf = (i) => seq[i];
  const prefersPhone = () => narrow() || touch();
  function fileList(row) { const w = wallpapersOf(row, { base }); const l = [w.desktop, w.phone].filter(Boolean); return prefersPhone() ? l.sort((a, b) => (a.kind === 'phone' ? -1 : 0) - (b.kind === 'phone' ? -1 : 0)) : l; }
  function paintFull() {
    const p = picOf(cur); if (!p) return;
    const { row } = p, c = captionOf(row, region), files = fileList(row);
    clearTimeout(timer);
    img.alt = c.title; img.src = fullSrc(row.id);
    const w = win();
    if (base && !prefersPhone() && (w.innerWidth * (w.devicePixelRatio || 1)) > DESKTOP.fallbackW) {   // a desktop wider than 1920 px: the 3840 file once it is fetched
      const big = new Image(), want = row.id, url = wallpapersOf(row, { base }).desktop.url; big.onload = () => { if (picOf(cur)?.row.id === want) img.src = url; }; big.src = url;
    }
    geo.querySelector('b').textContent = c.place; geo.querySelector('span').textContent = c.coords;
    count.textContent = `${cur + 1} of ${seq.length}`;
    full.querySelector('.pb-nav.prev').hidden = seq.length < 2; full.querySelector('.pb-nav.next').hidden = seq.length < 2;
    pills.innerHTML = files.map((f) => `<a class="pb-pill" data-dl="${f.kind}" href="${esc(f.url)}" download="${esc(f.name)}" aria-label="${esc(f.aria)}">${esc(f.label)}</a>`).join('');
    fullLive.textContent = `${c.title}. ${c.place}, ${c.coords}. Picture ${cur + 1} of ${seq.length}.`;
    if (touch() && files[0] && !blobs.has(files[0].url)) {   // a touch device: the first pill's file, once the picture has stayed on screen
      const f = files[0];
      timer = setTimeout(async () => { try { const r = await fetcher(f.url); if (r?.ok) blobs.set(f.url, await r.blob()); } catch { /* the link below still downloads it */ } }, PHOTOBOOK.prefetchMs);
    }
  }
  function openFull(i, { focus = true } = {}) {
    if (i < 0 || i >= seq.length) return;
    cur = i; paintFull(); el.dataset.full = '';
    if (focus) requestAnimationFrame(() => { try { full.focus({ preventScroll: true }); } catch { /* an old engine */ } });
  }
  function closeFull() {
    if (!el.hasAttribute('data-full')) return;
    clearTimeout(timer);
    delete el.dataset.full;
    const p = picOf(cur);
    if (p) {   // the book opens where the picture is
      const si = tabs.findIndex((t) => t.id === p.tab), k = tabs[si].stills.findIndex((r) => r.id === p.row.id);
      go(si, Math.floor(k / lay.perPage), 0);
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
  // a swipe on a touch device: through the pictures full screen, through the pages in the book (a swipe left is the next one)
  const swipe = (node, turnBy) => {
    let sx = null, sy = null;
    node.addEventListener('touchstart', (e) => { const t = e.touches?.length === 1 ? e.touches[0] : null; sx = t ? t.clientX : null; sy = t ? t.clientY : null; }, { passive: true });
    node.addEventListener('touchend', (e) => {
      if (sx == null) return;
      const t = e.changedTouches?.[0], dx = (t?.clientX ?? sx) - sx, dy = (t?.clientY ?? sy) - sy; sx = null;
      if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(dy)) turnBy(dx < 0 ? 1 : -1);
    }, { passive: true });
  };
  swipe(full, turn);
  swipe(spread, step);

  const AS_ARROW = { KeyA: 'ArrowLeft', KeyD: 'ArrowRight', KeyW: 'ArrowUp', KeyS: 'ArrowDown' };
  const focusables = () => [...(el.hasAttribute('data-full') ? full : bookEl).querySelectorAll('.pb-mount,.lb-pv:not([aria-disabled=true]),.lb-close,.pb-cred,.pb-pill,.pb-nav:not([hidden]),.pb-x')];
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
    const h = focus.add({ id: 'photobook', at: 'book', modal: true, active: isUp, keys: [...Object.keys(AS_ARROW), 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Tab', 'Enter', 'Space'],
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
  const onResize = () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { if (state === 'closed') { lay = null; return; } if (layout()) { const id = built[sec].id; build(); sec = Math.max(0, built.findIndex((b) => b.id === id)); pg = Math.min(pg, built[sec].pages.length - 1); draw(0); } }); };
  addEventListener('resize', onResize);

  // ---- open, close ----
  function open() {
    if (isUp()) return;
    layout(); build(); drawTabs();
    sec = 0; pg = 0;
    returnFocus = doc.activeElement && doc.activeElement !== doc.body && !el.contains(doc.activeElement) ? doc.activeElement : null;
    state = 'opening'; el.dataset.state = 'opening';
    endOver?.(); endOver = openOver('photobook', bookEl, doc.getElementById('lk-load'));   // the lake behind it and the Menu card aside, as every page over the lake
    draw(0);
    onOpen?.();
    requestAnimationFrame(() => { try { bookEl.focus({ preventScroll: true }); } catch { /* an old engine */ } });
    setTimeout(() => { if (state === 'opening') { state = 'open'; el.dataset.state = 'open'; } }, 340);
  }
  function close() {
    if (state === 'closed' || state === 'closing') return;
    delete el.dataset.full; clearTimeout(timer); cur = -1;
    state = 'closing'; el.dataset.state = 'closing';
    endOver?.(); endOver = null;
    const back = returnFocus; returnFocus = null;
    if (el.contains(doc.activeElement)) { try { if (back?.isConnected) back.focus({ preventScroll: true }); else doc.activeElement.blur(); } catch { /* fine */ } }
    onClose?.();
    setTimeout(() => { if (state === 'closing') { state = 'closed'; el.dataset.state = 'closed'; blobs.clear(); } }, 340);
  }
  function dispose() { offKeys(); removeEventListener('resize', onResize); clearTimeout(timer); endOver?.(); endOver = null; el.remove(); }

  return {
    el, open, close, dispose, toggle: () => (isUp() ? close() : open()),
    get isOpen() { return isUp(); }, get state() { return state; }, get tabs() { return tabs.map((t) => t.id); }, get section() { return built?.[sec]?.id ?? null; },
    get pictures() { return seq.map((s) => s.row.id); }, get full() { return el.hasAttribute('data-full') ? picOf(cur)?.row.id ?? null : null; }, get layout() { return lay; },
    openFull: (id) => openFull(seq.findIndex((s) => s.row.id === id)), closeFull,
  };
}
