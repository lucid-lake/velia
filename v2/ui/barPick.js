// The top bar's grouped pick control, the camera ▾'s look for every bar control that picks one of a few: a glyph, the current pick on a
// cream pill, a ▾, in one bordered navy group (the CSS: ui/topBar.js, class grp); a press opens the bar's menu under it (the camera
// menu's own .lk-timepick rows from src/ui/viewSwitch.js: an icon and a word each, the current row lit amber), a row picks and closes it.
// Used by the activity (ui/activityWheel.js mountActivityButton), the sub-mode and the craft (ui/topBar.js).
//   grpHtml({ x, icon, word, label }) → the button's markup
//   paintGrp(btn, { icon, word, label })   the button repainted (only what changed)
//   const m = pickMenu({ button, host, name, rows: () => [[id, word, icon paths] | null], current: () => id | [id], pick(id), can: () => bool, eaten(button), toggles: [id] })
//   (toggles: rows that switch on and off, menuitemcheckbox: a press on a lit one picks it too, to turn it off)
//   (a null row: the clock menu's hairline before a second group, the craft menu's wingtip smoke under its crafts; current: one lit row a
//   group, so an array where there are two)
//   (eaten: a long press that showed the button's name, not a press: src/ui/tips.js consumed)
//   m.open({ focus }) / m.close({ refocus }) / m.toggle({ focus }) / m.isOpen / m.el / m.dispose()
//   barCloser(fn) → remove: another bar popup (the camera menu, the Conditions sheet) closed as a pick menu opens; one popup at a time
// Arrows move through the rows, Enter or Space picks (the keys then go back to the boat), Esc closes it back to its button (the focus
// stack's modal 'sheet' layer: nothing under it hears a key), a press outside closes it and goes on. rows() is read each time it
// opens, so a menu lists what the device and activity offer now.
import { pageFocus } from '../../src/ui/focusStack.js';

const closers = new Set();
export const barCloser = (fn) => { closers.add(fn); return () => closers.delete(fn); };
const closeOthers = (own) => { for (const f of [...closers]) if (f !== own) f(); };

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const grpHtml = ({ x, icon = '', word = '', label = word }) => `<button type="button" class="xt grp" data-x="${x}" aria-haspopup="menu" aria-expanded="false" aria-label="${esc(label)}">`
  + `<span class="ci" aria-hidden="true"><svg class="cis" viewBox="0 0 24 24">${icon}</svg></span><span class="w">${esc(word)}</span><span class="cv" aria-hidden="true">▾</span></button>`;
export function paintGrp(btn, { icon = '', word = '', label = word } = {}) {
  const s = btn.querySelector('.cis'), w = btn.querySelector('.w');
  if (s && s.innerHTML !== icon) s.innerHTML = icon;
  if (w && w.textContent !== word) w.textContent = word;
  if (btn.getAttribute('aria-label') !== label) { btn.setAttribute('aria-label', label); btn.dataset.tip = label; }
}

export function pickMenu({ button, host, name, rows, current = () => null, pick, can = () => true, eaten = () => false, toggles = [], doc = globalThis.document }) {
  const m = doc.createElement('div'); m.className = 'lk-timepick'; m.hidden = true; m.setAttribute('role', 'menu'); m.setAttribute('aria-label', name);
  host.appendChild(m);
  let built = '';
  const build = () => {
    const role = (id) => (toggles.includes(id) ? 'menuitemcheckbox' : 'menuitemradio');
    const row = ([id, word, icon], sep) => `<button type="button"${sep ? ' class="sep"' : ''} role="${role(id)}" aria-checked="false" data-id="${esc(id)}">`
      + `<svg viewBox="0 0 24 24" aria-hidden="true">${icon ?? ''}</svg>${esc(word)}</button>`;
    const html = rows().map((r, i, all) => (r ? row(r, i > 0 && !all[i - 1]) : '')).join('');
    if (html !== built) { built = html; m.innerHTML = html; }
    const now = [current()].flat();
    for (const b of m.querySelectorAll('button')) { const on = now.includes(b.dataset.id); b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)); }
  };
  const place = () => {
    const br = button.getBoundingClientRect(), vw = doc.documentElement.clientWidth, w = m.offsetWidth;
    m.style.left = `${Math.round(Math.max(8, Math.min(vw - w - 8, br.left + br.width / 2 - w / 2)))}px`;   // centred under its button, never off screen
  };
  const self = {
    el: m, get isOpen() { return !m.hidden; },
    open({ focus = false } = {}) {
      if (!m.hidden || !can()) return false;
      closeOthers(shut); build(); m.hidden = false; button.setAttribute('aria-expanded', 'true'); place();
      if (focus) (m.querySelector('button.on') ?? m.querySelector('button'))?.focus();
      return true;
    },
    close({ refocus = false } = {}) {
      if (m.hidden) return;
      m.hidden = true; button.setAttribute('aria-expanded', 'false');
      if (refocus) button.focus();
    },
    toggle(o) { return m.hidden ? self.open(o) : self.close(); },
    place,
    dispose() { offLayer?.(); offClose(); removeEventListener('resize', onResize); m.remove(); },
  };
  const shut = () => self.close();
  const offClose = barCloser(shut);
  button.addEventListener('pointerdown', (e) => e.stopPropagation());   // not the camera's drag
  button.addEventListener('click', (e) => { e.stopPropagation(); if (eaten(button)) return; self.toggle({ focus: e.detail === 0 }); if (e.detail > 0) button.blur(); });
  m.addEventListener('pointerdown', (e) => e.stopPropagation());
  m.addEventListener('click', (e) => {
    const b = e.target.closest?.('button'); if (!b || !m.contains(b)) return;
    e.stopPropagation(); self.close(); if (toggles.includes(b.dataset.id) || ![current()].flat().includes(b.dataset.id)) pick(b.dataset.id);
    b.blur(); button.blur();   // a pick hands the keys back to the boat (Space tacks again), as the camera menu's
  });
  m.addEventListener('keydown', (e) => {
    if (e.code === 'Space' || e.code === 'Enter') { e.stopPropagation(); return; }   // the row's own (Space tacks the boat)
    if (e.code !== 'ArrowDown' && e.code !== 'ArrowUp') return;
    const r = [...m.querySelectorAll('button')], i = r.indexOf(doc.activeElement);
    r[(i + (e.code === 'ArrowDown' ? 1 : r.length - 1)) % r.length]?.focus(); e.preventDefault(); e.stopPropagation();
  });
  const onResize = () => { if (!m.hidden) place(); };
  addEventListener('resize', onResize);
  const inside = (t) => m.contains(t) || button.contains(t);
  const focus = pageFocus();
  let offLayer = null;
  if (focus) offLayer = focus.add({ id: `pick-${button.dataset.x}`, at: 'sheet', modal: true, keys: [], active: () => !m.hidden, inside, outside: 'dismiss',
    onEsc: () => { self.close({ refocus: m.contains(doc.activeElement) }); return true; }, close: () => self.close() }).remove;
  else {
    const onDown = (e) => { if (!m.hidden && !inside(e.target)) self.close(); };
    const onKey = (e) => { if (e.code === 'Escape' && !m.hidden) { self.close({ refocus: m.contains(doc.activeElement) }); e.stopImmediatePropagation(); e.preventDefault(); } };
    addEventListener('pointerdown', onDown, true); addEventListener('keydown', onKey, true);
    offLayer = () => { removeEventListener('pointerdown', onDown, true); removeEventListener('keydown', onKey, true); };
  }
  return self;
}
