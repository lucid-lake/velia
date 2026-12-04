// One input focus stack: the game knows which layer has the keys and the pointer (the book, the map, the menu, the boat).
//
//   const focus = installFocusStack({ win });   // v2/main.js, before any other key listener; v1 never installs one
//   const h = focus.add({
//     id: 'book',                       // its place in LAYER_ORDER (or at: '<order name>' for a second layer at that place)
//     keys: ['ArrowLeft', …] | '*' | (e) => bool,   // the keydowns it declares
//     modal: true | () => bool,         // swallow every key it does not declare (nothing below hears it)
//     active: () => bool,               // present now (open, not closing); a closing layer holds nothing
//     onKey(e) {},                      // a declared keydown; return false to pass it down
//     onKeyUp(e) {},                    // the release of a key this layer took
//     onEsc(e) { return false; },       // true: handled inside; false: the stack calls close(), or passes Esc down when it has none
//     close() {},                       // Esc (onEsc false) and an outside press with outside 'close' or 'dismiss'
//     inside(t) {}, outside: 'close' | 'dismiss' | 'block' | 'pass' | () => …,   // the pointer rule (below)
//     ownTarget(t) {},                  // a target whose own element keeps the keys this layer does not declare (the map's Tab walk)
//     chords: false,                    // true: Ctrl, Cmd and Alt chords reach onKey (Tessie's Alt + slot)
//     stop: true,                       // false: a key it took still reaches the page's other listeners
//     release() {},                     // a modal layer came up above it: drop held keys
//   });
//   h.remove();
//   focus.top(), focus.has(id), focus.holder(code), focus.stack()   // the Keys page and the tests
//   pageFocus()                         // the page's stack, or null (v1, unit tests): a module falls back to its own listener
//   forBase(e)                          // a base listener (the boat's keys) acts on this key: no layer above took or swallowed it
//
// Dispatch of a keydown, in the window's capture phase before every other listener:
//   1. A key typed into a field (input, select, textarea, contentEditable) or a widget that keeps the key (data-own-keys="ArrowUp …",
//      a radiogroup's arrows) reaches no layer, except Esc. The widget's own listener gets it.
//   2. Esc: the browser's first Esc in full screen; else the top layer's onEsc, else its close(); a layer with neither passes it down.
//   3. Any other key walks from the top down: the first layer that declares it gets onKey. A layer whose ownTarget holds the target
//      lets the element have the keys it does not declare. A modal layer stops the walk (it swallows the key).
//   4. A key nothing above the base took is the base's: forBase(e) is true and the page's own listeners act on it.
// The keyup goes to the layer that took the keydown, even if it has closed since.
// A taken key stops at the stack (stopImmediatePropagation); a swallowed key goes on, marked, so a modal layer's own widgets still
// see it and the base's listeners ignore it (forBase). e.focusLayer names who had it.
//
// The pointer rule: one capture pointerdown (and that press's touch, mouse, ups and click). Walk from the top: a press inside a layer
// stops the walk (the layer's own elements have it); outside, the layer's rule: 'pass' (look below), 'dismiss' (close it; the press
// goes on), 'close' (close it and eat the whole press), 'block' (eat it).
import { escIsBrowsers } from './fullscreen.js';

// bottom to top; 'base' holds the boat, Cruise and Tessie (one at a time) and the T key
export const LAYER_ORDER = Object.freeze(['base', 'binoculars', 'chart-play', 'switch', 'menu', 'map', 'sheet', 'book', 'hub', 'ask', 'end']);
export const PRESS = Object.freeze(['pointerdown', 'touchstart', 'mousedown', 'pointerup', 'mouseup', 'click']);

const isEsc = (e) => e.code === 'Escape' || e.key === 'Escape';
const chord = (e) => !!(e.ctrlKey || e.metaKey || e.altKey);
const val = (v, ...a) => (typeof v === 'function' ? v(...a) : v);

// a key typed into a field: the field's own (not a checkbox's, a radio's or a button's)
export function isField(t) {
  if (!t || typeof t !== 'object') return false;
  if (t.isContentEditable) return true;
  const tag = t.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag !== 'INPUT') return false;
  return !/^(checkbox|radio|button|submit|reset|image|color|file)$/i.test(t.type ?? 'text');
}
// a widget that keeps this key: data-own-keys="ArrowUp ArrowDown" on it or an ancestor; a radiogroup keeps its arrows
export function ownsKey(t, code) {
  const own = t?.closest?.('[data-own-keys]');
  if (own && (own.getAttribute('data-own-keys') ?? '').split(/\s+/).includes(code)) return true;
  return code.startsWith('Arrow') && !!t?.closest?.('[role=radiogroup]');
}
export const forBase = (e) => !e?.focusLayer || e.focusLayer === 'base';

export function createFocusStack({ win = globalThis, fullscreen = () => escIsBrowsers() } = {}) {
  const layers = [];   // every added layer, in add order
  const takers = new Map();   // code → the layer that took its keydown
  const watchers = new Set();
  let seq = 0, lastModal = null, installed = false, eat = false;

  const rank = (l) => LAYER_ORDER.indexOf(l.at);
  const present = (l) => { try { return l.active ? !!l.active() : true; } catch { return false; } };
  const modal = (l) => { try { return !!val(l.modal); } catch { return false; } };
  const declares = (l, e) => {
    const k = l.keys;
    if (k === '*') return true;
    if (typeof k === 'function') { try { return !!k(e); } catch { return false; } }
    return !!k?.has?.(e.code);
  };
  // the layers present now, bottom to top (equal places: the later added on top)
  const stack = () => layers.filter(present).sort((a, b) => rank(a) - rank(b) || a.n - b.n);
  // from the top down to (and with) the first modal layer: the ones a key or a press can reach
  const reach = () => {
    const s = stack(), out = [];
    for (let i = s.length - 1; i >= 0; i--) { out.push(s[i]); if (modal(s[i])) break; }
    return out;
  };
  const mark = (e, id) => { try { e.focusLayer = id; } catch { /* a frozen event */ } };
  const stopIt = (e, l) => { if (l.stop !== false) e.stopImmediatePropagation?.(); };
  function syncRelease() {
    const r = reach(), m = r.length && modal(r[r.length - 1]) ? r[r.length - 1] : null;
    if (m === lastModal) return;
    lastModal = m;
    if (!m) return;
    for (const l of stack()) if (!r.includes(l)) { try { l.release?.(); } catch { /* fine */ } }   // under the modal: drop held keys
  }

  function keydown(e) {
    eat = false;   // an eaten outside press that became a drag never clicked; a key starts fresh
    if (e.focusLayer !== undefined) return;   // dispatched already (a re-sent event)
    for (const w of watchers) { try { w(e); } catch { /* an observer never breaks the keys */ } }
    syncRelease();
    const t = e.target;
    if (!isEsc(e) && (isField(t) || ownsKey(t, e.code ?? ''))) { mark(e, isField(t) ? 'field' : 'own'); return; }
    const r = reach();
    if (isEsc(e)) {
      if (fullscreen()) { mark(e, 'browser'); return; }
      if (e.repeat) { const l = r.find((x) => rank(x) > 0); if (l) { mark(e, l.id); e.preventDefault?.(); e.stopImmediatePropagation?.(); } else mark(e, 'base'); return; }   // a held Esc acts once
      for (const l of r) {
        let done = false;
        if (l.onEsc) { try { done = !!l.onEsc(e); } catch { done = true; } }
        if (!done && l.close && rank(l) > 0) { try { l.close(); } catch { /* fine */ } done = true; }
        if (done) { mark(e, l.id); e.preventDefault?.(); e.stopImmediatePropagation?.(); return; }
        if (modal(l)) { mark(e, l.id); return; }
      }
      mark(e, 'base');
      return;
    }
    for (const l of r) {
      if (declares(l, e) && (!chord(e) || l.chords)) {
        let took = true;
        try { took = l.onKey?.(e) !== false; } catch (err) { took = true; globalThis.console?.error?.(err); }
        if (took) { takers.set(e.code, l); mark(e, l.id); stopIt(e, l); return; }
      }
      if (l.ownTarget) { let own = false; try { own = !!l.ownTarget(t); } catch { own = false; } if (own) { mark(e, 'own'); return; } }
      if (modal(l)) { mark(e, l.id); return; }   // swallowed: nothing below hears it
    }
    mark(e, 'base');
  }
  function keyup(e) {
    if (e.focusLayer !== undefined) return;
    const l = takers.get(e.code);
    if (!l) { mark(e, 'base'); return; }
    takers.delete(e.code);
    mark(e, l.id);
    try { l.onKeyUp?.(e); } catch (err) { globalThis.console?.error?.(err); }
  }
  function onBlur() {   // the window lost focus: every held key lets go where it was taken
    for (const [code, l] of takers) { try { l.onKeyUp?.({ code, type: 'keyup', blur: true }); } catch { /* fine */ } }
    takers.clear();
  }
  function press(e) {
    if (e.type === 'pointerdown') {
      eat = false;
      for (const l of reach()) {
        if (rank(l) === 0) break;   // the base: the water and the cockpit
        let ins = false; try { ins = !!l.inside?.(e.target); } catch { ins = false; }
        if (ins) break;
        const o = val(l.outside ?? 'pass');
        if (o === 'pass') continue;
        if (o === 'dismiss') { try { l.close?.(); } catch { /* fine */ } continue; }
        if (o === 'close') { try { l.close?.(); } catch { /* fine */ } }
        eat = o === 'close' || o === 'block';
        break;
      }
    }
    if (!eat) return;
    e.stopPropagation?.();
    if (e.type !== 'touchstart') e.preventDefault?.();   // a touch listener on window is passive: it may only stop the event
    if (e.type === 'click') eat = false;
  }

  const api = {
    add(spec) {
      const l = { ...spec, at: spec.at ?? spec.id, n: ++seq };
      if (rank(l) < 0) throw new Error(`focusStack: unknown layer ${l.at}`);
      if (Array.isArray(spec.keys) || spec.keys instanceof Set) l.keys = new Set(spec.keys);
      layers.push(l);
      return {
        id: l.id,
        remove() { const i = layers.indexOf(l); if (i >= 0) layers.splice(i, 1); for (const [c, o] of takers) if (o === l) takers.delete(c); },
        get present() { return layers.includes(l) && present(l); },
      };
    },
    watch(fn) { watchers.add(fn); return () => watchers.delete(fn); },   // a passive observer: sees every keydown first, takes none
    keydown, keyup, press, blur: onBlur,
    top() { return stack().at(-1)?.id ?? null; },
    has(id) { return stack().some((l) => l.id === id); },
    stack() { return stack().map((l) => l.id); },
    holder(code) { return takers.get(code)?.id ?? null; },
    // who would take this keydown now (the Keys page, the tests): a layer's id, 'base', or the swallowing modal's id
    who(code, { target = null, shift = false } = {}) {
      const e = { code, key: code === 'Escape' ? 'Escape' : '', target, shiftKey: shift, type: 'keydown', repeat: false };
      for (const l of reach()) { if (declares(l, e)) return l.id; if (modal(l)) return l.id; }
      return 'base';
    },
    install() {
      if (installed || !win?.addEventListener) return api;
      installed = true;
      win.addEventListener('keydown', keydown, true); win.addEventListener('keyup', keyup, true); win.addEventListener('blur', onBlur);
      for (const t of PRESS) win.addEventListener(t, press, true);
      return api;
    },
    dispose() {
      if (!installed) return;
      installed = false;
      win.removeEventListener('keydown', keydown, true); win.removeEventListener('keyup', keyup, true); win.removeEventListener('blur', onBlur);
      for (const t of PRESS) win.removeEventListener(t, press, true);
    },
  };
  return api;
}

let page = null;
export function installFocusStack(opts = {}) { if (!page) page = createFocusStack(opts).install(); return page; }
export const pageFocus = () => page;
