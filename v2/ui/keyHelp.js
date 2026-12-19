// The keys panel and the system stats: two panels in one place, flush to the screen's right edge, one open at a time. The keys panel
// shows the keys for what is on top now (H or a click on its button); the stats panel the performance numbers (ui/perfHud.js; its
// button only, no key). The keys panel is a navy glass plate (the word on the left, the caps on the right), the stats panel navy paper
// in the Conditions sheet's language (the quality buttons, then the numbers); both hang from one fixed top, and each has one small glass button, flush to the screen's right edge like the plates: the stats button directly above the H button, above
// the plates' top-right corner. The open panel's button shows ×, the other its own icon (H, a small bar chart); both closed: both
// icons. Opening one closes the other. It is independent of the cockpit: the fold, the Calm fade and the helm view never open, close
// or move it. Where a keyboard is the hand only (src/core/features.js keyHelp: never finger-only). The keys panel is open on the first
// visit, then the area is as the player left it (per browser: keys, stats or neither).
//   helpModel(stack, facts)   pure: the focus stack's ids (bottom to top) and the facts → { ctx, rows: [{ id, word, caps, codes, lit, gap, mouse, tip }] }; the
//                             PRO rows (pro: true) only while facts.pro, pro: false rows only while it is off (the keys work either way); a craft row (craft:
//                             an id) only while that craft is flown (facts.craft); a tip row (tip: its line) has no caps; more than HELP.maxRows throws.
//                             A context with no rows (a card: Esc closes every card) hides the plate and its button
//                             facts: { played (the played thing's id, 'tessie' or 'glider'; else none: the boat), cruise (Cruise's autopilot sails), pro, craft (the glider's craft flown, or none), wheel (the T wheel drawn), on: { shore }, feature(name) }
//   loadPanel(storage, settings) / savePanel(storage, panel)   the remembered panel: 'help' | 'stats' | null (a stored key hints off starts closed, once)
//   const help = createKeyHelp({ focus, facts, hidden, moments, storage, settings, stats, doc });   ui/sail.js. It runs on events, never a loop of
//   its own: the rows are made again when the focus stack changes (focus.onChange: a card opens, closes), on a resize, on open, and when
//   help.frame() (the sail frame step) sees the page's facts differ (the boat, Cruise or Tessie, PRO, the wheel, hidden, the race board's
//   foot --lk-fleet-bottom); the boat's moments are sampled there, 4 times a second, only while the keys panel is open and she sails.
//   stats(): the stats panel's body (ui/perfHud.js createPerfHud: el, show(on)) or null (no stats button until it is there)
//   help.open() / close() / toggle() (the keys panel); help.openStats() / closeStats() / toggleStats(); help.panel, help.isOpen,
//   help.statsOpen, help.context, help.el (the keys plate), help.tab, help.statsEl, help.statsTab, help.update() (make the rows now),
//   help.frame(), help.dispose()
// H arrives through the focus stack as a global (src/ui/focusStack.js global): over the book, the menu and the wheel; never typed into a
// field, never a repeat or a chord. Only while the panel is on (features keyHelp, `live`): off, H goes to the layers and the page as any key. The tab is a plain clickable control, out of the Tab order, so Space and Enter stay the game's.
// Every row is the Keys page's row by id (ui/keyMap.js KEY_PANEL): one table, no copies.
import { KEY_PANEL, rowById } from './keyMap.js';
import { LAYER_ORDER } from '../../src/ui/focusStack.js';
import { stepMoments } from '../../src/ui/moments.js';
import { capFace, capLabel } from '../../src/ui/keyLabels.js';
import { sharedTips } from '../../src/ui/tips.js';
import { feature as pageFeature } from '../../src/core/features.js';
import { profile as pageProfile } from '../../src/core/profile.js';
import { ensureTokens } from '../../src/ui/tokens.js';

// row: the row pitch where there is room, minRow the tightest it goes (place(): the most rows, PRO's too, fit between the Coach's dial
// and the screen's bottom margin); the caps are 4 px under the pitch, at most 1.9em
export const HELP = Object.freeze({ store: 'lakeshore.keyhelp.v1', maxRows: 15, row: 36, minRow: 23, groupGap: 8, pad: 10, tab: Object.freeze({ w: 36, h: 36, gap: 8 }),
  fadeMs: 240, swapMs: 120, momentS: 0.25, code: 'KeyH' });

// each focus-stack id → the panel's context. 'base': the boat, Cruise, Tessie or the glider by the facts (ids that sit at the base place); the T
// wheel ('switch') counts only while it is drawn, so a quick T tap never flashes the dialog rows. An id missing here reads as a dialog
// (Esc closes it); the unit test lists every id the page registers, so a new layer cannot ship without its rows.
export const CONTEXT_OF = Object.freeze({
  base: 'base', 'menu-open': 'base', switchKey: 'base', tessie: 'base', glider: 'base',
  binoculars: 'bino', 'chart-play': 'dialog', switch: 'dialog', menu: 'dialog', map: 'map',
  sheet: 'dialog', conditions: 'dialog', barMenu: 'dialog', book: 'dialog', photobook: 'dialog', hub: 'dialog', ask: 'dialog', end: 'dialog',
});
// the layer each context's keys go to (the drift test asks the real stack's who(code) for every row)
export const OWNER_OF = Object.freeze({ boat: ['base'], passenger: ['base'], tessie: ['tessie', 'switchKey'], glider: ['glider', 'switchKey'], map: ['map', 'menu'],
  bino: ['base', 'binoculars'], dialog: null });

const baseCtx = (f) => (f.played && f.played in KEY_PANEL ? f.played : f.cruise ? 'passenger' : 'boat');
export function contextOf(stack = [], facts = {}) {
  for (let i = stack.length - 1; i >= 0; i--) {
    const id = stack[i];
    if (id === 'switch' && !facts.wheel) continue;   // T held under the wheel's hold time: not a card yet
    const c = CONTEXT_OF[id] ?? 'dialog';
    return c === 'base' ? baseCtx(facts) : c;
  }
  return baseCtx(facts);
}
export function helpModel(stack = [], facts = {}, panel = KEY_PANEL) {   // panel: the rows by context (a test's own)
  const ctx = contextOf(stack, facts), on = facts.on ?? {}, has = facts.feature ?? (() => true);
  const shown = panel[ctx].filter((p) => (!p.feature || has(p.feature)) && (p.pro == null || p.pro === !!facts.pro) && (p.craft == null || p.craft === (facts.craft ?? 'hang')));
  if (shown.length > HELP.maxRows) throw new Error(`keyHelp: ${shown.length} rows for '${ctx}', over HELP.maxRows (${HELP.maxRows})`);
  const rows = shown.map((p, i) => {
    if (p.tip) return { id: `tip${i}`, word: p.tip, caps: [], codes: [], lit: false, gap: !!p.gap, mouse: false, tip: true };
    const r = rowById(p.ref);
    return { id: p.ref, word: p.word, caps: r.k.map((k) => capLabel(capFace(k))), codes: r.codes, lit: !!(p.lit && on[p.lit]), gap: !!p.gap, mouse: !!r.gesture, tip: false };
  });
  return { ctx, rows };
}
// the ids LAYER_ORDER names are all known here (a new place in the stack needs its context)
export const KNOWN_PLACES = LAYER_ORDER.every((id) => id in CONTEXT_OF);

// the remembered state: { panel: 'help' | 'stats' | 'none' } (a { open } stored before the stats panel reads as the keys panel's).
// Nothing stored: the keys panel, unless Setup's old key hints row was set off (then neither, stored once)
const PANELS = ['help', 'stats'];
export function loadPanel(storage, settings = null) {
  try {
    const o = JSON.parse(storage?.getItem(HELP.store) ?? 'null');
    if (o && (PANELS.includes(o.panel) || o.panel === 'none')) return o.panel === 'none' ? null : o.panel;
    if (o && typeof o.open === 'boolean') return o.open ? 'help' : null;
    const panel = settings?.get?.('keyHints') !== false ? 'help' : null;
    savePanel(storage, panel);
    return panel;
  } catch { return 'help'; }
}
export const savePanel = (storage, panel) => { try { storage?.setItem(HELP.store, JSON.stringify({ panel: PANELS.includes(panel) ? panel : 'none' })); } catch { /* memory only */ } };

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// the buttons' glyphs: the fold tab's 2.2 px cream stroke; × for the open panel, H and a small bar chart (the stats) closed
const GLYPH = { x: '<path d="M2.5 2.5l7 7M9.5 2.5l-7 7"/>', h: '<path d="M3 2v8M9 2v8M3 6h6"/>', stats: '<path d="M2.5 10V7.5M6 10V2M9.5 10V5"/>' };
const LABEL = { open: 'Close the keys panel (H)', closed: 'Open the keys panel (H)', stats: 'System stats' };
const TIP = { help: 'Keys', stats: 'System stats' };   // the two buttons' hover pills (src/ui/tips.js): "Keys · H", "System stats"
// the mouse cap (the double-click row): a small mouse outline before its count, in the caps' stroke
const MOUSE = '<svg class="ms" viewBox="0 0 10 14" aria-hidden="true"><rect x="1.2" y="1.2" width="7.6" height="11.6" rx="3.8"/><path d="M5 1.2v4.2"/></svg>';
const CSS = `
:root{--lk-help-glass:rgb(var(--lk-brand-navy) / .35);--lk-help-glass-hi:rgb(var(--lk-brand-navy) / .49);--lk-help-blur:blur(20px) saturate(1.2);--lk-help-edge:rgb(var(--lk-cream) / .18)}
@supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){:root{--lk-help-glass:rgb(var(--lk-brand-navy) / .9);--lk-help-glass-hi:rgb(var(--lk-brand-navy) / .96)}}
.lk-help{position:fixed;z-index:calc(var(--lk-z-card) + 2);right:0;top:var(--lk-help-top);box-sizing:border-box;padding:${HELP.pad}px var(--lk-mx) ${HELP.pad}px 12px;
  background:var(--lk-help-glass);-webkit-backdrop-filter:var(--lk-help-blur);backdrop-filter:var(--lk-help-blur);border:1px solid var(--lk-help-edge);border-right:0;border-radius:var(--lk-glass-r) 0 0 var(--lk-glass-r);box-shadow:var(--lk-glass-shadow);
  font:var(--lk-medium) 15px/1.2 var(--lk-ui);letter-spacing:var(--lk-track-caps);text-transform:uppercase;-webkit-font-smoothing:antialiased;user-select:none;
  transform-origin:100% 0;transition:opacity ${HELP.fadeMs}ms var(--lk-ease),transform ${HELP.fadeMs}ms var(--lk-ease),visibility 0s}
.lk-help[hidden]{display:block;opacity:0;transform:scaleX(.92);visibility:hidden;pointer-events:none;
  transition:opacity ${HELP.fadeMs}ms var(--lk-ease-out),transform ${HELP.fadeMs}ms var(--lk-ease-out),visibility 0s linear ${HELP.fadeMs}ms}
.lk-help dl{margin:0;display:grid;grid-template-columns:max-content max-content;column-gap:.8em;transition:opacity ${HELP.swapMs}ms linear}
.lk-help.swap dl{opacity:0}
.lk-help dt,.lk-help dd{margin:0;height:var(--lk-help-row,${HELP.row}px);display:flex;align-items:center}
.lk-help dt{color:var(--lk-ink-soft)}
.lk-help dd{justify-content:flex-end;gap:.2em;color:var(--lk-ink)}
.lk-help .gap{margin-top:${HELP.groupGap}px}
.lk-help dt.tip{grid-column:1/-1;width:0;min-width:100%;height:auto;min-height:calc(var(--lk-help-row,${HELP.row}px) - 8px);padding:2px 0;text-transform:none;letter-spacing:normal;line-height:1.25;color:var(--lk-ink-soft)}   /* a line of help: the plate's width, wrapped, never widening it */
.lk-help kbd{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:1.5em;height:min(1.9em,calc(var(--lk-help-row,${HELP.row}px) - 4px));padding:0 .3em;font:inherit;font-size:15px;
  border:var(--lk-line) solid rgb(var(--lk-cream) / .7);border-radius:var(--lk-radius)}
.lk-help kbd.lit{border-color:var(--lk-lit);box-shadow:inset 0 0 0 1px var(--lk-lit)}
.lk-help kbd.ch{padding:0 .2em;letter-spacing:0}
.lk-help kbd.ch i{font-style:normal;font-size:.8em;margin-right:.06em}
button.lk-help-tab{all:unset;position:fixed;z-index:calc(var(--lk-z-card) + 2);right:0;top:calc(var(--lk-help-top) - ${HELP.tab.gap}px - ${HELP.tab.h}px);width:${HELP.tab.w}px;height:${HELP.tab.h}px;box-sizing:border-box;
  display:flex;align-items:center;justify-content:center;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation;
  background:var(--lk-help-glass);-webkit-backdrop-filter:var(--lk-help-blur);backdrop-filter:var(--lk-help-blur);border:1px solid var(--lk-help-edge);border-right:0;border-radius:10px 0 0 10px;box-shadow:var(--lk-glass-shadow);
  transition:background-color .15s linear,border-color .15s linear}
button.lk-help-tab svg{display:block;width:12px;height:12px;fill:none;stroke:rgb(var(--lk-cream) / .9);stroke-width:2.2;stroke-linecap:round;stroke-linejoin:round}
button.lk-help-tab:hover{background:var(--lk-help-glass-hi);border-color:rgb(var(--lk-cream) / .4)}
:root[data-f-finger-targets=on] button.lk-help-tab::after{content:"";position:absolute;inset:-5px 0 -5px -9px}   /* a finger's 44 px hit area round the 36 px tab (a tablet) */
button.lk-help-tab.st{top:calc(var(--lk-help-top) - ${2 * (HELP.tab.gap + HELP.tab.h)}px)}
.lk-help kbd svg.ms{width:.62em;height:.86em;margin-right:.22em;fill:none;stroke:currentColor;stroke-width:1.3}
/* the stats plate: the in-game Conditions sheet's language (topBar.js .lk-cond, chart/condChart.js COND_CSS): navy paper, cream ink,
   hairline rules, Jost small caps names, Atkinson tabular figures; the chosen quality a cream fill with navy ink */
.lk-help.stats{--st-ink:239 230 210;--st-paper:28 35 64;width:calc(240px + 16px + var(--lk-mx));padding:12px var(--lk-mx) 12px 16px;
  background:rgb(var(--st-paper));-webkit-backdrop-filter:none;backdrop-filter:none;border:1px solid rgb(var(--st-ink) / .28);border-right:0;border-radius:14px 0 0 14px;
  box-shadow:0 6px 24px rgb(8 12 28 / .55);color:rgb(var(--st-ink));font:400 14px/1.2 var(--lk-ui);letter-spacing:.02em;text-transform:none}
.lk-help.stats h3{all:unset;display:flex;flex-wrap:wrap;align-items:baseline;justify-content:space-between;gap:2px 12px;min-width:0;margin:0 0 8px}
.lk-help.stats h3>span,.lk-help.stats .nm,.lk-help.stats dt{font:500 14px/1.2 var(--lk-font);font-variant:small-caps;letter-spacing:.09em}
.lk-help.stats h3 b{max-width:100%;margin-left:auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:400 14px/1.2 var(--lk-ui);font-variant-numeric:tabular-nums;opacity:.86}
.lk-help.stats .qs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.lk-help.stats .qb{all:unset;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:5px;padding:2px 0;cursor:pointer;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
.lk-help.stats .rb{display:flex;align-items:center;justify-content:center;width:32px;height:32px;border-radius:50%;box-shadow:inset 0 0 0 1px rgb(var(--st-ink) / .34);transition:background-color .25s}
.lk-help.stats .rb svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
.lk-help.stats .nm{opacity:.8;white-space:nowrap}
.lk-help.stats .qb:hover .rb{background:rgb(var(--st-ink) / .08)}
.lk-help.stats .qb[aria-checked=true] .rb{background:rgb(var(--st-ink));color:rgb(var(--st-paper));box-shadow:inset 0 0 0 1px rgb(var(--st-ink) / .55)}
.lk-help.stats .qb[aria-checked=true] .nm{opacity:1}
.lk-help.stats .qb:focus-visible{outline:none}.lk-help.stats .qb:focus-visible .rb{outline:2px solid rgb(var(--st-ink));outline-offset:2px}
:root[data-f-finger-targets=on] .lk-help.stats .rb{width:44px;height:44px}
.lk-help.stats dl{grid-template-columns:auto minmax(0,1fr);column-gap:0}
.lk-help.stats .sq+dl{margin-top:10px;padding-top:4px;border-top:1px solid rgb(var(--st-ink) / .22)}
.lk-help.stats dt,.lk-help.stats dd{height:min(26px,var(--lk-help-row,26px))}
.lk-help.stats dt{padding-right:16px;color:rgb(var(--st-ink) / .8)}
.lk-help.stats dd{justify-content:flex-end;min-width:0;color:rgb(var(--st-ink))}
.lk-help.stats :is(dt,dd).gap{margin-top:4px;border-top:1px solid rgb(var(--st-ink) / .22)}
.lk-help.stats .v{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-variant-numeric:tabular-nums}
.lk-help.stats .v.amber{color:rgb(var(--lk-amber))}
.lk-help.stats .v.coral{color:rgb(240 140 120)}
@media (prefers-reduced-motion:reduce){.lk-help.stats .rb{transition:none}}
:is(.lk-help,button.lk-help-tab):is(.gone,.none){display:none!important}
@media (prefers-reduced-motion:reduce){.lk-help,.lk-help[hidden]{transform:none;transition:opacity ${HELP.fadeMs / 2}ms linear,visibility 0s linear ${HELP.fadeMs / 2}ms}.lk-help dl{transition:none}}`;

// facts(): { played, cruise, pro, wheel, sailing (the boat's moments are read), stack } (the page's live facts); hidden(): nothing
// should be on screen (loading, the attract reel, a page over the live lake); moments(): the boat's moment facts (src/ui/moments.js readMoments)
export function createKeyHelp({ focus = null, facts = () => ({}), hidden = () => false, moments = null, storage, settings = null, stats = () => null, doc = globalThis.document,
  feature = pageFeature, now = () => (globalThis.performance?.now?.() ?? Date.now()) / 1000, tips = null, profile = pageProfile } = {}) {
  if (storage === undefined) { try { storage = globalThis.localStorage; } catch { storage = null; } }
  let panel = loadPanel(storage, settings), el = null, tab = null, dl = null, last = '', ctx = null, mom = { on: {}, since: {} }, momAt = -1e9, swapT = 0, seen = '';
  let sEl = null, sTab = null, S = null, gone = true, painted = false;   // the stats plate, its button, its rows (ui/perfHud.js); gone: the area is out of the way
  const live = () => { try { return feature('keyHelp').on; } catch { return false; } };
  const fleetFoot = () => doc.documentElement?.style?.getPropertyValue?.('--lk-fleet-bottom') ?? '';   // regatta/ui.js sets it as the board changes
  const win = doc.defaultView ?? globalThis;
  // the boat's moments, at most every HELP.momentS: only while the keys panel is open, on screen and she sails (Cruise and Tessie have none)
  function sample() {
    const f = facts() ?? {}, t = now();
    if (panel !== 'help' || gone || !f.sailing || !moments || t - momAt < HELP.momentS) return false;
    momAt = t;
    const m = moments(); if (!m) return false;
    const was = mom.on; mom = stepMoments(mom, m, t);
    return Object.keys(mom.on).some((k) => mom.on[k] !== !!was[k]);
  }
  // what the rows depend on that has no event of its own: the page's facts, whether it is hidden, the race board's foot and the layers (whether the panel is on at all: the device profile's change)
  const dependsOn = () => { const f = facts() ?? {}; return [hidden(), f.played, f.cruise, f.pro, f.craft, f.wheel, f.sailing, fleetFoot(), (f.stack ?? focus?.stack?.() ?? []).join('>')].join('|'); };
  function build() {
    ensureTokens();
    tips ??= doc === globalThis.document ? sharedTips(doc) : null;   // the page's one hover pill (the cockpit's and the top bar's); none for a test's own document
    if (!doc.getElementById('lk-help-css')) { const st = doc.createElement('style'); st.id = 'lk-help-css'; st.textContent = CSS; doc.head.appendChild(st); }
    el = doc.createElement('div'); el.className = 'lk-help'; el.id = 'lk-help'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', 'Keys');
    el.innerHTML = '<dl></dl>'; dl = el.firstChild;
    tab = button('lk-help', () => api.toggle());
    tab.setAttribute('data-tip-key', 'H');   // the pill names the key: "Keys · H"
    tips?.add(tab, { side: 'down', name: () => `${TIP.help} · H` });
    doc.body.append(el, tab);
  }
  // a button of the area: out of the Tab order, never takes the focus (Space stays the round key's), its press closes no card
  function button(controls, act) {
    const b = doc.createElement('button'); b.type = 'button'; b.className = 'lk-help-tab'; b.tabIndex = -1;
    b.setAttribute('aria-controls', controls); b.setAttribute('data-focus-global', '');
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', (e) => { e.stopPropagation(); b.blur(); act(); });
    return b;
  }
  // the stats plate and its button, once the stats body is there: the keys plate's place, the Conditions sheet's paper (CSS above)
  function buildStats() {
    sEl = doc.createElement('div'); sEl.className = 'lk-help stats'; sEl.id = 'lk-stats'; sEl.setAttribute('role', 'region'); sEl.setAttribute('aria-label', LABEL.stats);
    sEl.appendChild(S.el);
    sTab = button('lk-stats', () => api.toggleStats()); sTab.classList.add('st');
    sTab.setAttribute('aria-label', LABEL.stats);
    tips?.add(sTab, { side: 'down', name: () => TIP.stats });
    doc.body.append(sEl, sTab);
    if (el) for (const v of ['--lk-help-top', '--lk-help-row']) { const x = el.style.getPropertyValue(v); if (x) { sEl.style.setProperty(v, x); sTab.style.setProperty(v, x); } }
  }
  function paintState() {
    if (!el) return;
    const open = panel === 'help';
    el.hidden = !open; el.inert = !open;
    tab.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true">${open ? GLYPH.x : GLYPH.h}</svg>`;
    tab.setAttribute('aria-expanded', String(open)); tab.setAttribute('aria-label', open ? LABEL.open : LABEL.closed);
    if (sEl) {
      const so = panel === 'stats';
      sEl.hidden = !so; sEl.inert = !so;
      sTab.innerHTML = `<svg viewBox="0 0 12 12" aria-hidden="true">${so ? GLYPH.x : GLYPH.stats}</svg>`;
      sTab.setAttribute('aria-expanded', String(so));
    }
    S?.show(panel === 'stats' && !gone);   // the stats sample only while their panel is open and on screen
  }
  function setPanel(p) { if (p === panel) return; panel = p; savePanel(storage, p); paintState(); if (p === 'help') { momAt = -1e9; sample(); api.update(); } else mom = { on: {}, since: {} }; }
  function rowsHtml(rows) {
    return rows.map((r) => {
      const g = r.gap ? ' class="gap"' : '';
      if (r.tip) return `<dt class="tip${r.gap ? ' gap' : ''}" data-row="${r.id}">${esc(r.word)}</dt>`;
      const cap = (k) => { const ch = k.startsWith('⇧'), cls = [r.lit ? 'lit' : '', ch ? 'ch' : ''].filter(Boolean).join(' ');   // a chord cap: a small ⇧ before its letter
        return `<kbd${cls ? ` class="${cls}"` : ''}>${r.mouse ? MOUSE : ''}${ch ? `<i>⇧</i>${esc(k.slice(1))}` : esc(k)}</kbd>`; };
      return `<dt${g} data-row="${r.id}">${esc(r.word)}</dt><dd${g}>${r.caps.map(cap).join('')}</dd>`;
    }).join('');
  }
  // the top: the edge foot (where the old legend's last row ended) less the most rows, their two group gaps and the padding, never over
  // the top bar; a race's fleet board pushes it down; the two buttons stay under the Coach in the sky (ui/dialsSky.js: --lk-skd wide,
  // 16 px from the right edge, its top 4 px above --lk-cap-top). The buttons' inner edge is 36 px in, so the dial's rim (its radius r
  // plus 6 px) clears it at cy + sqrt(26 (2r - 14)); over r = 56-136 px (--lk-d's range) that is at most cap-top - 4 + r + 50.5 +
  // 0.3925 (r - 56) + 2, and 8 px of air: cap-top + 34.5 px + 0.696 × --lk-skd. A race (no dials in the sky): --lk-skd unset, no bound.
  // Its foot: the edge foot where the most rows (PRO's too) fit above it at HELP.row; else the rows tighten, to HELP.minRow, so the most
  // of them end above the screen's bottom margin (the right column below the dial; the cockpit is the middle's)
  const probe = (expr) => { const p = doc.createElement('i'); p.style.cssText = `position:fixed;left:0;width:0;height:0;top:${expr}`; doc.body.appendChild(p); const y = p.getBoundingClientRect?.().top ?? 0; p.remove(); return y; };
  function place() {
    const fb = probe('var(--lk-fleet-bottom, 0px)');   // a race's fleet board: its foot (regatta/ui.js), 0 outside a race
    const tabs = 2 * (HELP.tab.h + HELP.tab.gap);   // the two buttons above the plates
    const coach = `calc(var(--lk-cap-top, 58px) + ${34.5 + tabs}px + 0.696 * var(--lk-skd, -200px))`;
    const floor = Math.max(Math.ceil(fb) + 12 + tabs, 70 + tabs, Math.ceil(probe(coach))), foot = probe('calc(100vh - var(--lk-edge-foot, 120px))');
    const bottom = probe('calc(100vh - var(--lk-my, 14px))'), fixed = 2 * HELP.groupGap + 2 * HELP.pad + 2;   // the plate's gaps, padding and border
    const row = Math.max(HELP.minRow, Math.min(HELP.row, Math.floor((Math.max(foot, bottom) - floor - fixed) / HELP.maxRows)));
    const top = `${Math.round(Math.max(floor, foot - HELP.maxRows * row - fixed))}px`;
    if (el.style.getPropertyValue('--lk-help-top') !== top || el.style.getPropertyValue('--lk-help-row') !== `${row}px`) {
      for (const e of [el, tab, sEl, sTab]) { e?.style.setProperty('--lk-help-top', top); e?.style.setProperty('--lk-help-row', `${row}px`); }
    }
  }
  const api = {
    get panel() { return panel; }, get isOpen() { return panel === 'help'; }, get statsOpen() { return panel === 'stats'; },
    get context() { return ctx; }, get el() { return el; }, get tab() { return tab; }, get statsEl() { return sEl; }, get statsTab() { return sTab; },
    open() { setPanel('help'); },
    close() { if (panel === 'help') setPanel(null); },
    toggle() { setPanel(panel === 'help' ? null : 'help'); },
    openStats() { if (sEl) setPanel('stats'); },
    closeStats() { if (panel === 'stats') setPanel(null); },
    toggleStats() { if (sEl) setPanel(panel === 'stats' ? null : 'stats'); },
    update() {
      const on = live();
      if (!on && !el) return;
      if (on && !el) build();
      if (on && !S) { S = stats?.() ?? null; if (S) { buildStats(); painted = false; } }
      const g = !on || !!hidden();
      for (const e of [el, tab, sEl, sTab]) e?.classList.toggle('gone', g);
      if (g !== gone || !painted) { gone = g; painted = true; paintState(); }
      if (gone) { last = ''; return; }
      const f = facts() ?? {};
      if (!f.sailing) mom = { on: {}, since: {} };
      const m = helpModel(f.stack ?? focus?.stack?.() ?? [], { ...f, on: mom.on, feature: (n) => { try { return feature(n).on; } catch { return false; } } });
      const size = `${win.innerWidth ?? 0}x${win.innerHeight ?? 0}`;   // a resize places it again (the row pitch is px)
      // All aircraft share g-brake, but the displayed action changes with the craft.
      const key = `${m.ctx}|${f.pro ? 1 : 0}|${m.rows.map((r) => `${r.id}:${r.word}${r.lit ? '*' : ''}`).join(',')}|${size}|${fleetFoot()}`;
      if (key === last) return;
      for (const e of [el, tab]) e.classList.toggle('none', !m.rows.length);   // a card with no keys of its own: nothing to show
      const swap = last !== '' && last.split('|').slice(0, 3).join('|') !== key.split('|').slice(0, 3).join('|');
      last = key; ctx = m.ctx;
      place();
      const html = rowsHtml(m.rows);
      // Cancel a pending fade even when a quick switch returns to the visible rows.
      clearTimeout(swapT);
      el.classList.remove('swap');
      if (dl.innerHTML === html) return;
      if (swap && panel === 'help' && !globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches) {
        el.classList.add('swap');
        swapT = setTimeout(() => { dl.innerHTML = html; el.classList.remove('swap'); }, HELP.swapMs);
      } else dl.innerHTML = html;
    },
    // the sail frame step: the rows again when what they depend on differs (a string compare of a few reads, no DOM write), the moments
    frame() {
      const d = dependsOn();
      if (d !== seen) { seen = d; refresh(); }
      else if (sample()) refresh();
    },
    dispose() { clearTimeout(swapT); reg?.remove(); offChange?.(); offProfile?.(); win?.removeEventListener?.('resize', onResize); S?.show(false); for (const e of [el, tab, sEl, sTab]) e?.remove(); el = tab = sEl = sTab = null; },
  };
  const reg = focus?.global?.({ id: 'keyHelp', code: HELP.code, active: live, onKey: () => { if (!hidden()) api.toggle(); } }) ?? null;   // hidden (loading, a page over the lake): H changes nothing
  const refresh = () => { try { api.update(); } catch (e) { globalThis.console?.error?.(e); } };
  const offChange = focus?.onChange?.(refresh) ?? null;
  const onResize = () => refresh();
  win?.addEventListener?.('resize', onResize);
  const offProfile = profile?.on?.('change', refresh) ?? null;   // an input change (a finger on a keyboard's page) turns the panel on or off
  return api;
}
