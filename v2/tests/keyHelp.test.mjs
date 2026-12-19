// The keys panel (v2/ui/keyHelp.js) and H, a global of the focus stack (src/ui/focusStack.js): the context follows the top layer (the T
// wheel only once drawn), every row is a Keys page row (ui/keyMap.js) whose keys really go to the layer the context names, at most
// HELP.maxRows rows (more throws), the PRO trim rows only while PRO is on and no PRO tag, TARGET the double-click's mouse cap; H while
// hidden changes nothing; the two buttons' pills are the page's tips (no browser title); a card with no keys of its own shows Esc; H reaches the panel over every stack and no layer ever sees it (no repeat, no chord, no pad's or
// dock's key, never typed into a field); a press on the tab closes no card; the remembered panel; the DOM's open, close and click; the
// stats button above H: its panel in the same place, one panel at a time, no key, the stats sampled only while their panel is open.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFocusStack, LAYER_ORDER } from '../../src/ui/focusStack.js';
import { helpModel, contextOf, CONTEXT_OF, OWNER_OF, KNOWN_PLACES, HELP, loadPanel, savePanel, createKeyHelp } from '../ui/keyHelp.js';
import { KEY_PANEL, KEY_MARK, BOOK_KEYS, rowById } from '../ui/keyMap.js';
import { momentFlags } from '../../src/ui/moments.js';
import { KEY_PAN } from '../ui/chart/edgePan.js';
import { TESSIE_KEYS } from '../living/tessiePlayer.js';
import { GLIDER_KEYS } from '../living/gliderPlayer.js';

const ev = (code, o = {}) => ({ code, key: code, type: 'keydown', repeat: false, target: null, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false,
  stopped: 0, prevented: 0, stopImmediatePropagation() { this.stopped++; }, stopPropagation() { this.stopped++; }, preventDefault() { this.prevented++; }, ...o });
const ARROWS = ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
// the layers as the page adds them (each module's own keys): enough to ask who(code) for every row
const PAGE = {
  base: { id: 'menu-open', at: 'base', keys: [] },
  switchKey: { id: 'switchKey', at: 'base', keys: ['KeyT'] },
  tessie: { id: 'tessie', at: 'base', keys: '*', chords: true },
  glider: { id: 'glider', at: 'base', keys: '*', chords: true },
  binoculars: { id: 'binoculars', keys: [] },
  'chart-play': { id: 'chart-play', keys: ['Enter'] },
  switch: { id: 'switch', keys: '*', modal: true },
  menu: { id: 'menu', keys: '*', modal: true },
  map: { id: 'map', keys: Object.keys(KEY_PAN) },
  conditions: { id: 'conditions', at: 'sheet', keys: [], modal: true },
  barMenu: { id: 'barMenu', at: 'sheet', keys: [], modal: true },
  book: { id: 'book', keys: [...Object.keys(BOOK_KEYS), ...ARROWS, 'Tab', 'Enter', 'Space'], modal: true },
  photobook: { id: 'photobook', at: 'book', keys: [...Object.keys(BOOK_KEYS), ...ARROWS, 'Tab', 'Enter', 'Space'], modal: true },
  hub: { id: 'hub', keys: ['ArrowUp', 'ArrowDown', 'Enter'], modal: true },
  ask: { id: 'ask', keys: [], modal: true },
  end: { id: 'end', keys: [], modal: true },
};
function stack(ids, { help = true } = {}) {
  const F = createFocusStack({ win: null, fullscreen: () => false });
  const got = [], toggles = [];
  for (const id of ['base', 'switchKey', ...ids]) { const d = PAGE[id]; F.add({ ...d, onKey: (e) => { got.push([d.id, e.code]); } }); }
  if (help) F.global({ id: 'keyHelp', code: HELP.code, onKey: (e) => toggles.push(e.code) });
  return { F, got, toggles };
}
const codeOf = (c) => c.replace(/^Shift\+/, '');

test('every id the page registers, and every place in LAYER_ORDER, has a context; an unknown id reads as a card', () => {
  for (const id of Object.keys(PAGE)) assert.ok(PAGE[id].id in CONTEXT_OF, id);
  assert.equal(KNOWN_PLACES, true, 'every LAYER_ORDER place');
  for (const id of LAYER_ORDER) assert.ok(id in CONTEXT_OF, id);
  assert.equal(contextOf(['base', 'something-new']), 'dialog');
  assert.equal(contextOf(['base']), 'boat'); assert.equal(contextOf(['base'], { cruise: true }), 'passenger'); assert.equal(contextOf(['base', 'tessie'], { played: 'tessie' }), 'tessie');
  assert.equal(contextOf(['base', 'glider'], { played: 'glider' }), 'glider', 'the glider: its own rows, never Tessie\'s');
  assert.equal(contextOf(['base', 'menu', 'map']), 'map');
  for (const id of ['menu', 'book', 'photobook', 'chart-play', 'conditions', 'barMenu', 'hub', 'ask', 'end']) assert.equal(contextOf(['base', id]), 'dialog', id);
  assert.equal(contextOf(['base', 'menu', 'map', 'book']), 'dialog', 'a book over the map');
  assert.equal(contextOf(['base', 'binoculars']), 'bino');
});

test('a card with no keys of its own, a book or the menu card: no rows (Esc closes every card; no row says so)', () => {
  for (const ids of [['base', 'ask'], ['base', 'book'], ['base', 'menu']]) assert.deepEqual(helpModel(ids).rows, [], ids.join(' '));
  for (const [ctx, list] of Object.entries(KEY_PANEL)) assert.ok(!list.some((p) => p.ref === 'menu' && p.word === 'close'), `${ctx}: no "close Esc" row`);
});

test('the glider\'s panel: its flight keys (bank, dive and climb, the craft\'s own way down, view, try again, back to the boat), the same with the boat\'s PRO on or off, then how to read its flight dial', () => {
  const pro = helpModel(['base', 'glider'], { played: 'glider', pro: true });
  assert.deepEqual(pro.rows, helpModel(['base', 'glider'], { played: 'glider' }).rows, 'one flight: the boat\'s PRO changes nothing');
  assert.ok(pro.rows.some((r) => r.tip && /speed needle/.test(r.word)) && !pro.rows.some((r) => r.tip && /flow/.test(r.word)), 'the needle\'s tip, no flow');
  const m = helpModel(['base', 'glider'], { played: 'glider' });
  assert.equal(m.ctx, 'glider');
  const keys = m.rows.filter((r) => !r.tip), tips = m.rows.filter((r) => r.tip);
  assert.deepEqual(keys.map((r) => `${r.word} ${r.caps.join('')}`), ['bank AD', 'dive, climb WS', 'drogue SPC', 'view C', 'try again R', 'back to the boat T']);
  for (const [craft, word] of [['hang', 'drogue'], ['para', 'big ears'], ['sailplane', 'airbrakes']]) {
    const space = helpModel(['base', 'glider'], { played: 'glider', craft }).rows.filter((r) => r.codes?.includes('Space'));
    assert.deepEqual(space.map((r) => r.word), [word], `${craft}: Space names its own tool`);
  }
  assert.ok(tips.length >= 3 && tips.every((r) => r.caps.length === 0 && r.codes.length === 0), 'tips carry no key');
  assert.ok(tips.some((r) => /lift/i.test(r.word)) && tips.some((r) => /speed/i.test(r.word)) && tips.some((r) => /into the wind/i.test(r.word)), tips.map((r) => r.word).join(' | '));
  assert.ok(m.rows.indexOf(tips[0]) > m.rows.indexOf(keys.at(-1)) && tips[0].gap, 'the tips after the keys, a group gap between');
});

test('the T wheel: a quick T tap never shows the card rows; the drawn wheel does; the release gives the new activity\'s rows', () => {
  assert.equal(helpModel(['base', 'switchKey', 'switch'], { wheel: false }).ctx, 'boat', 'T down, under the hold time');
  assert.equal(helpModel(['base', 'switchKey', 'switch'], { wheel: true }).ctx, 'dialog', 'the wheel drawn');
  assert.equal(helpModel(['base', 'switchKey', 'tessie'], { played: 'tessie' }).ctx, 'tessie', 'released on Tessie');
});

test('every row is a Keys page row: its caps and codes are that row\'s; at most HELP.maxRows a context', () => {
  const byId = { get: rowById };   // the Keys page's rows and its double-click row, by id
  for (const [ctx, list] of Object.entries(KEY_PANEL)) {
    assert.ok(list.length <= HELP.maxRows, `${ctx}: ${list.length} rows`);
    for (const p of list) assert.ok(p.tip ? !p.ref && typeof p.tip === 'string' : rowById(p.ref), `${ctx}: ${p.ref ?? p.tip} is a Keys page row or a tip`);
  }
  for (const ctx of Object.keys(KEY_PANEL)) {
    const facts = { boat: {}, passenger: { cruise: true }, tessie: { played: 'tessie' }, glider: { played: 'glider' } }[ctx] ?? {};
    const ids = { map: ['base', 'menu', 'map'], bino: ['base', 'binoculars'], dialog: ['base', 'ask'] }[ctx] ?? ['base'];
    const m = helpModel(ids, facts);
    assert.equal(m.ctx, ctx);
    for (const r of m.rows.filter((x) => !x.tip)) {
      const src = byId.get(r.id);
      assert.deepEqual(r.codes, src.codes, `${ctx} ${r.id}: codes`);
      assert.deepEqual(r.caps, src.k.map((k) => (k === 'Space' ? 'SPC' : k)), `${ctx} ${r.id}: caps (Space reads SPC)`);
    }
  }
});

// the boat's rows by the real sail names, then PRO's trims only while PRO is on
const BOAT = ['steer A D', 'main W S', 'jib R F', 'sails up Y', 'tack/gybe SPC', 'view C', 'throttle + −', 'nav N', 'anchor J', 'moor M', 'target 2×'];
const PRO_ROWS = ['traveller Q E', 'twist Z X', 'backstay ⇧Z ⇧X', 'jib lead ⇧R ⇧F'];
test('the boat\'s rows: STEER, MAIN, JIB, SAILS UP, TACK/GYBE, VIEW, THROTTLE, NAV, ANCHOR, MOOR, TARGET (B stays the Keys page\'s); PRO adds its four trims; no engine, no PRO tag', () => {
  const words = (pro) => helpModel(['base'], { pro }).rows.map((r) => `${r.word} ${r.caps.join(' ')}`);
  assert.deepEqual(words(false), BOAT, 'PRO off');
  assert.deepEqual(words(true), [...BOAT, ...PRO_ROWS], 'PRO on: the trims after TARGET');
  for (const pro of [false, true]) {
    const m = helpModel(['base'], { pro });
    assert.deepEqual(m.rows.filter((r) => r.mouse).map((r) => r.id), ['mark'], 'one mouse row: the double-click');
    assert.deepEqual(m.rows.filter((r) => r.gap).map((r) => r.id), pro ? ['throttle', 'trav'] : ['throttle']);
    assert.ok(m.rows.every((r) => !('pro' in r)), 'no PRO tag on any row');
    assert.ok(!m.rows.some((r) => r.id === 'engine'), 'ENGINE I is the Keys page\'s alone');
  }
  assert.ok(!helpModel(['base'], { on: { bino: true } }).rows.some((r) => r.id === 'bino'), 'no BINOCULARS row on the boat\'s panel (room for STEER)');
  assert.ok(rowById('bino'), 'B stays on the Keys page');
  assert.deepEqual(helpModel(['base'], { on: { shore: true } }).rows.filter((r) => r.lit).map((r) => r.id), ['anchor', 'moor']);
  assert.ok(!helpModel(['base'], { cruise: true, feature: () => false }).rows.some((r) => r.id === 'photo'), 'no Photo row where Photo is off');
  assert.ok(helpModel(['base'], { cruise: true, feature: () => true }).rows.some((r) => r.id === 'photo'));
});

test('TARGET: the Keys page\'s own double-click row (KEY_MARK by id), a mouse cap and no key code; in Sail and in Cruise, never as Tessie', () => {
  assert.equal(rowById('mark'), KEY_MARK, 'one row, the Keys page\'s');
  assert.deepEqual(KEY_MARK.codes, [], 'no key: a gesture'); assert.match(KEY_MARK.mouse, /^Double-click the water/);
  for (const facts of [{}, { cruise: true }]) {
    const r = helpModel(['base'], facts).rows.find((x) => x.id === 'mark');
    assert.ok(r && r.word === 'target' && r.mouse && r.caps.join() === '2×', JSON.stringify(facts));
  }
  assert.ok(!helpModel(['base', 'tessie'], { played: 'tessie' }).rows.some((r) => r.id === 'mark'), 'not hers');
  assert.ok(!KEY_PANEL.map.some((p) => p.ref === 'mark') && !KEY_PANEL.dialog.some((p) => p.ref === 'mark'));
});

test('no drift: every row\'s keys go to the layer its context names on a real stack', () => {
  const cases = { boat: [[], {}], passenger: [[], { cruise: true }], tessie: [['tessie'], { played: 'tessie' }], glider: [['glider'], { played: 'glider' }], map: [['menu', 'map'], {}], bino: [['binoculars'], {}] };
  for (const [ctx, [ids, facts]] of Object.entries(cases)) {
    const { F } = stack(ids);
    const m = helpModel(F.stack(), facts);
    assert.equal(m.ctx, ctx, `${ctx}: ${F.stack().join(' ')}`);
    for (const r of m.rows) for (const c of r.codes) {
      const who = F.who(codeOf(c));
      if (c === 'Escape') continue;   // Esc closes the top layer (the stack's own walk)
      assert.ok(OWNER_OF[ctx].includes(who), `${ctx} ${r.id} ${c}: who ${who}`);
    }
    if (ctx === 'tessie') for (const r of m.rows.filter((x) => x.id.startsWith('t-'))) for (const c of r.codes) assert.ok(TESSIE_KEYS.has(c), `${c} is hers`);
    if (ctx === 'glider') for (const r of m.rows.filter((x) => x.id.startsWith('g-'))) for (const c of r.codes) assert.ok(GLIDER_KEYS.has(c), `${c} is the glider's`);
  }
});

test('H is a global: over every stack of up to two layers it reaches the panel once and no layer', () => {
  const ids = Object.keys(PAGE).filter((k) => !['base', 'switchKey'].includes(k));
  const sets = [[]].concat(ids.map((a) => [a]), ids.flatMap((a, i) => ids.slice(i + 1).map((b) => [a, b])));
  for (const s of sets) {
    const { F, got, toggles } = stack(s);
    const e = ev('KeyH'); F.keydown(e);
    assert.deepEqual(toggles, ['KeyH'], s.join('+')); assert.deepEqual(got, [], `${s.join('+')}: no layer`);
    assert.equal(e.focusLayer, 'keyHelp'); assert.ok(e.stopped > 0 && e.prevented > 0);
    assert.equal(F.who('KeyH'), 'keyHelp');
  }
});

test('H: no repeat, no chord, only the player\'s own press, never typed into a field; a layer cannot list it', () => {
  const { F, got, toggles } = stack(['book']);
  const rep = ev('KeyH', { repeat: true }); F.keydown(rep);
  assert.deepEqual(toggles, [], 'a repeat does nothing'); assert.equal(rep.focusLayer, 'keyHelp', 'and reaches no layer');
  for (const k of ['ctrlKey', 'metaKey', 'altKey']) { const e = ev('KeyH', { [k]: true }); F.keydown(e); assert.deepEqual(toggles, [], k); assert.notEqual(e.focusLayer, 'keyHelp', `${k}+H passes on (Cmd+H is the system's)`); }
  F.keydown(ev('KeyH', { shiftKey: true })); assert.deepEqual(toggles, ['KeyH'], 'Shift+H opens it too');
  for (const o of [{ isTrusted: false }, { lkVirtual: true }, { lkDock: true }]) { F.keydown(ev('KeyH', o)); assert.equal(toggles.length, 1, JSON.stringify(o)); }
  const input = { tagName: 'INPUT', type: 'text' }, e = ev('KeyH', { target: input }); F.keydown(e);
  assert.equal(toggles.length, 1, 'typed into a field'); assert.equal(e.focusLayer, 'field');
  assert.notEqual(F.who('KeyH', { target: input }), 'keyHelp', 'a field keeps it');
  assert.deepEqual(got, [], 'the book never saw H');
  assert.throws(() => F.add({ id: 'map', keys: ['KeyH'] }), /global/);
  const G = createFocusStack({ win: null }); G.add({ id: 'map', keys: ['KeyH'] });
  assert.throws(() => G.global({ id: 'keyHelp', code: 'KeyH', onKey() {} }), /global/, 'a global over a layer that lists its key');
  const g2 = createFocusStack({ win: null }), h = g2.global({ id: 'keyHelp', code: 'KeyH', onKey() {} });
  assert.throws(() => g2.global({ id: 'x', code: 'KeyH', onKey() {} }), /already/); h.remove(); assert.equal(g2.who('KeyH'), 'base', 'removed');
});

test('a press on the tab (data-focus-global) closes no card and is not eaten', () => {
  const F = createFocusStack({ win: null });
  let closed = 0;
  F.add({ id: 'book', modal: true, keys: [], close: () => { closed++; }, inside: () => false, outside: 'close' });
  const tab = { closest: (sel) => (sel === '[data-focus-global]' ? tab : null) }, water = { closest: () => null };
  const p = ev('', { type: 'pointerdown', target: tab }); F.press(p);
  F.press(ev('', { type: 'click', target: tab }));
  assert.equal(closed, 0, 'the book stays open'); assert.equal(p.stopped, 0, 'the press reaches the tab');
  F.press(ev('', { type: 'pointerdown', target: water })); assert.equal(closed, 1, 'a press on the water still closes it');
});

test('the remembered panel: first visit the keys; a stored panel wins (keys, stats or neither); an old { open } reads as the keys; Setup\'s old key hints off starts closed, once; storage that throws: the keys', () => {
  const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m }; };
  const a = mem(); assert.equal(loadPanel(a), 'help'); assert.equal(JSON.parse(a.m.get(HELP.store)).panel, 'help', 'stored');
  savePanel(a, null); assert.equal(loadPanel(a), null, 'a reload reads it');
  savePanel(a, 'stats'); assert.equal(loadPanel(a), 'stats', 'the stats panel too');
  a.m.set(HELP.store, JSON.stringify({ open: false })); assert.equal(loadPanel(a), null, 'an old closed state');
  a.m.set(HELP.store, JSON.stringify({ open: true })); assert.equal(loadPanel(a), 'help', 'an old open state');
  const b = mem(); assert.equal(loadPanel(b, { get: (k) => (k === 'keyHints' ? false : undefined) }), null, 'key hints off: closed');
  assert.equal(loadPanel(b, { get: () => true }), null, 'then the stored state, never the old row again');
  const bad = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.equal(loadPanel(bad), 'help'); savePanel(bad, 'help');
});

// a small DOM: enough elements for createKeyHelp
function fakeDoc() {
  const mk = (tag) => {
    const el = { tagName: tag.toUpperCase(), children: [], attrs: {}, style: { props: {}, setProperty(k, v) { this.props[k] = v; }, getPropertyValue(k) { return this.props[k] ?? ''; } }, listeners: {},
      classList: { set: new Set(), add(c) { this.set.add(c); }, remove(c) { this.set.delete(c); }, toggle(c, on) { if (on ?? !this.set.has(c)) this.set.add(c); else this.set.delete(c); }, contains(c) { return this.set.has(c); } },
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k] ?? null; }, addEventListener(t, f) { (this.listeners[t] ??= []).push(f); },
      append(...c) { this.children.push(...c); }, appendChild(c) { this.children.push(c); return c; }, remove() {}, blur() {}, hidden: false, inert: false, _html: '',
      get firstChild() { return this._first; }, get innerHTML() { return this._html; }, set innerHTML(v) { this._html = v; if (v === '<dl></dl>') this._first = mk('dl'); },
      set className(v) { for (const c of v.split(' ')) this.classList.add(c); }, click() { for (const f of this.listeners.click ?? []) f({ stopPropagation() {} }); } };
    return el;
  };
  const head = mk('head'), body = mk('body');
  return { head, body, createElement: mk, getElementById: () => null, querySelector: () => null };
}

test('the DOM: H and the tab toggle it, the tab\'s glyph and label follow, it stays out of the Tab order; off: no element at all', () => {
  const doc = fakeDoc(), F = createFocusStack({ win: null }), mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  let on = true;
  const help = createKeyHelp({ focus: F, doc, storage, feature: () => ({ on }), facts: () => ({ stack: ['base'] }) });
  help.update();
  assert.equal(help.isOpen, true, 'first visit: open'); assert.equal(help.el.hidden, false); assert.equal(help.context, 'boat');
  assert.match(help.el.firstChild.innerHTML, /data-row="main"/); assert.match(help.el.firstChild.innerHTML, /<kbd>SPC<\/kbd>/);
  assert.doesNotMatch(help.el.firstChild.innerHTML, /PRO/, 'no PRO tag');
  assert.equal(help.tab.title, undefined, 'no browser title: the page\'s pill names it (Keys · H)'); assert.equal(help.tab.getAttribute('data-tip-key'), 'H');
  assert.equal(help.tab.tabIndex, -1, 'out of the Tab order: Space and Enter stay the game\'s'); assert.equal(help.tab.getAttribute('aria-expanded'), 'true');
  assert.equal(help.tab.getAttribute('data-focus-global'), '');
  F.keydown(ev('KeyH')); assert.equal(help.isOpen, false); assert.equal(help.el.hidden, true); assert.equal(help.el.inert, true);
  assert.equal(help.tab.getAttribute('aria-label'), 'Open the keys panel (H)'); assert.equal(JSON.parse(mem.get(HELP.store)).panel, 'none', 'stored');
  help.tab.click(); assert.equal(help.isOpen, true, 'a click opens it'); assert.equal(help.tab.getAttribute('aria-label'), 'Close the keys panel (H)');
  on = false; help.update(); assert.ok(help.el.classList.contains('gone') && help.tab.classList.contains('gone'), 'off: hidden');
  F.keydown(ev('KeyH')); assert.equal(help.isOpen, true, 'H does nothing while off');
  const doc2 = fakeDoc(), off = createKeyHelp({ focus: null, doc: doc2, storage, feature: () => ({ on: false }) });
  off.update(); assert.equal(off.el, null, 'never on (a finger-only device): no plate, no tab'); assert.equal(doc2.body.children.length, 0);
  help.dispose(); assert.equal(F.who('KeyH'), 'base', 'disposed: H is free');
});

// the stats rows' stand-in (ui/perfHud.js createPerfHud: el, show(on))
const fakeStats = (doc) => { const s = { el: doc.createElement('dl'), on: false, shows: [], show(v) { v = !!v; if (v !== s.on) s.shows.push(v); s.on = v; } }; return s; };

test('the stats button: above the H button; its panel in the same place; one panel at a time, × on the open one\'s button; no key; sampled only while open and on screen', () => {
  const doc = fakeDoc(), F = createFocusStack({ win: null }), mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  let S = null, hid = false;
  const help = createKeyHelp({ focus: F, doc, storage, feature: () => ({ on: true }), facts: () => ({ stack: ['base'] }), stats: () => S, hidden: () => hid });
  help.update();
  assert.equal(help.statsTab, null, 'no stats rows yet: no stats button'); help.openStats(); assert.equal(help.panel, 'help', 'nothing to open');
  S = fakeStats(doc); help.update();
  const sTab = help.statsTab, sEl = help.statsEl, glyph = (b) => b.innerHTML;
  assert.ok(sTab && sEl, 'the button and the plate once the rows are there');
  assert.ok(sEl.classList.contains('lk-help') && sEl.classList.contains('stats'), 'the keys plate\'s glass and place');
  assert.ok(sTab.classList.contains('lk-help-tab') && sTab.classList.contains('st'), 'the H button\'s style, one step above it');
  assert.equal(sEl.children[0], S.el, 'the rows inside'); assert.equal(sTab.getAttribute('aria-label'), 'System stats'); assert.equal(sTab.tabIndex, -1);
  assert.equal(sTab.title, undefined, 'no browser title');
  assert.equal(sTab.getAttribute('data-focus-global'), '', 'its press closes no card');
  // keys open: H shows ×, the stats button its icon; the stats closed and not sampled
  assert.equal(help.isOpen, true); assert.equal(sEl.hidden, true); assert.equal(S.on, false);
  assert.match(glyph(help.tab), /M2\.5 2\.5/); assert.match(glyph(sTab), /M2\.5 10V7\.5/);
  sTab.click();
  assert.equal(help.panel, 'stats'); assert.equal(help.isOpen, false, 'opening the stats closes the keys'); assert.equal(help.el.hidden, true);
  assert.equal(sEl.hidden, false); assert.equal(S.on, true, 'sampling while open');
  assert.match(glyph(sTab), /M2\.5 2\.5/, 'the stats button shows ×'); assert.match(glyph(help.tab), /M3 2v8/, 'H shows H');
  assert.equal(JSON.parse(mem.get(HELP.store)).panel, 'stats', 'remembered');
  F.keydown(ev('KeyH'));
  assert.equal(help.panel, 'help', 'H opens the keys and closes the stats'); assert.equal(S.on, false, 'sampling stops'); assert.equal(sEl.hidden, true);
  sTab.click(); help.tab.click();
  assert.equal(help.panel, 'help', 'and the H button the same');
  help.tab.click(); assert.equal(help.panel, null, 'both closed');
  assert.match(glyph(help.tab), /M3 2v8/); assert.match(glyph(sTab), /M2\.5 10V7\.5/, 'both icons');
  sTab.click(); assert.equal(S.on, true); sTab.click(); assert.equal(help.panel, null, 'its × closes it'); assert.equal(S.on, false);
  for (const code of ['KeyS', 'KeyP', 'KeyF', 'KeyG']) { F.keydown(ev(code)); F.keydown(ev(code, { shiftKey: true })); }
  assert.equal(help.panel, null, 'no key opens the stats');
  // a page over the lake: out of the way and not sampled; back as it was
  sTab.click(); hid = true; help.update();
  assert.ok(sTab.classList.contains('gone') && sEl.classList.contains('gone')); assert.equal(S.on, false, 'not sampled while out of the way');
  hid = false; help.update(); assert.equal(help.panel, 'stats'); assert.equal(S.on, true, 'back as it was');
  // a reload: the stats panel again
  const again = createKeyHelp({ doc: fakeDoc(), storage, feature: () => ({ on: true }), facts: () => ({ stack: ['base'] }), stats: () => fakeStats(doc) });
  again.update(); assert.equal(again.panel, 'stats');
  help.dispose(); assert.equal(S.on, false, 'disposed: off');
});

test('off (a finger-only device, a phone): neither button, no plate, the stats never sampled', () => {
  const doc = fakeDoc(), S = fakeStats(doc);
  const off = createKeyHelp({ doc, storage: null, feature: () => ({ on: false }), stats: () => S });
  off.update(); off.openStats();
  assert.equal(off.el, null); assert.equal(off.statsTab, null); assert.equal(doc.body.children.length, 0); assert.deepEqual(S.shows, []);
});

test('hidden moments keep the state: loading, the first card, a page over the lake hide it and bring it back as it was; H while hidden changes nothing', () => {
  const doc = fakeDoc(), F = createFocusStack({ win: null }), mem = new Map(); let hid = false;
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const help = createKeyHelp({ focus: F, doc, storage, feature: () => ({ on: true }), facts: () => ({ stack: ['base'] }), hidden: () => hid });
  help.update(); help.close();
  hid = true; help.update(); assert.ok(help.tab.classList.contains('gone'));
  const stored = mem.get(HELP.store);
  F.keydown(ev('KeyH')); help.update();
  assert.equal(help.isOpen, false, 'H while hidden: the panel stays as it was'); assert.equal(mem.get(HELP.store), stored, 'and nothing is stored');
  hid = false; help.update(); assert.ok(!help.tab.classList.contains('gone')); assert.equal(help.isOpen, false, 'still closed');
  F.keydown(ev('KeyH')); assert.equal(help.isOpen, true, 'on screen, H opens it');
});

test('more rows than HELP.maxRows throws (never a silent cut); the boat with PRO on fills it exactly', () => {
  assert.equal(helpModel(['base'], { pro: true }).rows.length, HELP.maxRows);
  const over = { ...KEY_PANEL, dialog: Array.from({ length: HELP.maxRows + 1 }, () => ({ ref: 'menu', word: 'close' })) };
  assert.throws(() => helpModel(['base', 'ask'], {}, over), /over HELP\.maxRows/);
  const full = { ...KEY_PANEL, dialog: over.dialog.slice(1) };
  assert.equal(helpModel(['base', 'ask'], {}, full).rows.length, HELP.maxRows, 'exactly the most: fine');
});

test('the toggle button sits above the plate at its top-right: its gap is 6 to 8 px, both flush to the screen right edge, both glass with a solid fallback', async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../ui/keyHelp.js', import.meta.url), 'utf8');
  assert.ok(HELP.tab.gap >= 6 && HELP.tab.gap <= 8, 'a small even gap');
  assert.ok(/button\.lk-help-tab\.st\{top:calc\(var\(--lk-help-top\) - \$\{2 \* \(HELP\.tab\.gap \+ HELP\.tab\.h\)\}px\)\}/.test(src), 'the stats button one button and gap above the H button');
  assert.equal(HELP.tab.w, HELP.tab.h, 'a small square button');
  assert.equal((src.match(/right:0;top:/g) ?? []).length, 2, "the plate and the button are flush to the screen's right edge");
  assert.ok(/padding:\$\{HELP\.pad\}px var\(--lk-mx\) \$\{HELP\.pad\}px 12px/.test(src), "the caps keep the old legend's right inset through the plate's right padding");
  assert.equal((src.match(/border-right:0;border-radius:/g) ?? []).length, 3, 'right side square, left corners rounded: the keys plate, the stats plate and the button');
  assert.ok(/button\.lk-help-tab\{[^}]*top:calc\(var\(--lk-help-top\) - /.test(src), 'the button hangs above the plate top');
  assert.equal((src.match(/backdrop-filter:var\(--lk-help-blur\)/g) ?? []).length, 4, 'both glass, prefixed too');
  assert.ok(/@supports not \(\(backdrop-filter/.test(src), 'a solid fallback');
});

// ---- B10: events, not a loop; H only while the panel is on; one moment vocabulary ----
const memStore = () => { const mem = new Map(); return { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }; };

test('with the panel off, H is no global: it reaches the next listener; on, it is the panel\'s and reaches no layer', () => {
  for (const on of [false, true]) {
    const F = createFocusStack({ win: null, fullscreen: () => false }), got = [];
    F.add({ id: 'base', keys: [], onKey: () => got.push('base') });
    const help = createKeyHelp({ focus: F, doc: fakeDoc(), storage: memStore(), feature: () => ({ on }), facts: () => ({ stack: ['base'] }) });
    const e = ev('KeyH'); F.keydown(e);
    if (on) { assert.equal(e.stopped > 0 && e.prevented > 0, true, 'on: eaten'); assert.equal(e.focusLayer, 'keyHelp'); assert.equal(F.who('KeyH'), 'keyHelp'); }
    else { assert.equal(e.stopped, 0, 'off: not stopped'); assert.equal(e.prevented, 0, 'off: not prevented'); assert.equal(e.focusLayer, 'base', 'off: the base\'s, as any key'); assert.equal(F.who('KeyH'), 'base'); }
    help.dispose();
  }
});

test('no animation frame runs for the panel: opening, closing, and frames with nothing new make none, and the moments are read only while open and sailing', () => {
  const was = globalThis.requestAnimationFrame; let rafs = 0; globalThis.requestAnimationFrame = () => { rafs++; return 0; };
  try {
    const F = createFocusStack({ win: null, fullscreen: () => false }); F.add({ id: 'base', keys: [] });
    let t = 100, reads = 0, sailing = true, wind = 5;
    const doc = fakeDoc();
    const help = createKeyHelp({ focus: F, doc, storage: memStore(), feature: () => ({ on: true }), now: () => t, facts: () => ({ sailing, stack: F.stack() }),
      moments: () => { reads++; return { windKn: wind, shoreM: Infinity, depthM: 80 }; } });
    help.frame(); assert.equal(help.isOpen, true);
    const lit = () => /class="lit"/.test(help.el.firstChild.innerHTML);
    for (let i = 0; i < 40; i++) { t += 0.0333; help.frame(); }
    assert.ok(reads >= 1 && reads <= 6, `open and sailing: sampled at 4 Hz, not per frame (${reads} reads in 1.3 s)`);
    help.close(); reads = 0;
    for (let i = 0; i < 40; i++) { t += 0.0333; help.frame(); }
    assert.equal(reads, 0, 'closed: no moments read');
    help.open(); assert.equal(reads, 1, 'open: one read at once'); reads = 0;
    sailing = false; help.frame(); for (let i = 0; i < 40; i++) { t += 0.0333; help.frame(); }
    assert.equal(reads, 0, 'not sailing (Cruise, Tessie): no moments read');
    assert.equal(rafs, 0, 'no requestAnimationFrame at all'); assert.equal(lit(), false);
    help.dispose();
  } finally { globalThis.requestAnimationFrame = was; }
});

test('the rows follow the stack on focus events (a layer added, a key or a press settled); a frame with the same facts remakes nothing', async () => {
  const F = createFocusStack({ win: null, fullscreen: () => false }); F.add({ id: 'base', keys: [] });
  let open = false; F.add({ id: 'book', modal: true, keys: [], active: () => open });
  const settle = () => new Promise((r) => setTimeout(r, 5));
  const help = createKeyHelp({ focus: F, doc: fakeDoc(), storage: memStore(), feature: () => ({ on: true }), facts: () => ({}) });
  help.update(); assert.equal(help.context, 'boat');
  open = true; F.keydown(ev('KeyX')); assert.equal(help.context, 'boat', 'a key settles on the next turn, not inside the handler');
  await settle(); assert.equal(help.context, 'dialog', 'settled: the card is on top, no frame needed');
  open = false; F.press({ type: 'click', target: null }); await settle(); assert.equal(help.context, 'boat', 'a press settles too');
  const h = help.el.firstChild; let writes = 0; const html = h.innerHTML; Object.defineProperty(h, 'innerHTML', { get: () => html, set: () => { writes++; } });
  for (let i = 0; i < 21; i++) help.frame();
  assert.equal(writes, 0, 'unchanged facts: no row is written');
  const seen = []; const off = F.onChange((ids) => seen.push(ids.join('>')));
  const L = F.add({ id: 'ask', modal: true, keys: [] }); assert.deepEqual(seen, ['base>ask'], 'a layer added is told at once'); L.remove(); assert.equal(seen.at(-1), 'base', 'and removed');
  F.add({ id: 'sheet', at: 'sheet', keys: [], active: () => false }); assert.equal(seen.length, 2, 'a layer not present changes nothing: nothing told');
  off(); help.dispose();
});

test('KEY_PANEL.lit names only moments of the one flag set (momentFlags), and the panel lights a cap from it', () => {
  const flags = new Set(Object.keys(momentFlags({})));
  const lit = Object.values(KEY_PANEL).flat().filter((p) => p.lit).map((p) => p.lit);
  assert.ok(lit.length > 0);
  for (const k of lit) assert.ok(flags.has(k), `${k} is a moment flag`);
  const m = helpModel(['base'], { on: { shore: true } });
  assert.deepEqual(m.rows.filter((r) => r.lit).map((r) => r.id), ['anchor', 'moor']);
});

test('the DOM: the glider\'s tips are full-width lines with no caps; a card with no rows hides the plate and its button, back on the lake they return', () => {
  const doc = fakeDoc(), F = createFocusStack({ win: null }), mem = new Map();
  const storage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  let facts = { stack: ['base', 'glider'], played: 'glider' };
  const help = createKeyHelp({ focus: F, doc, storage, feature: () => ({ on: true }), facts: () => facts });
  help.update();
  const html = help.el.firstChild.innerHTML;
  assert.match(html, /data-row="g-bank"/); assert.match(html, /<dt class="tip gap" data-row="tip\d+">[^<]*lift/);
  assert.doesNotMatch(html, /Esc/, 'no Esc row');
  assert.ok(!help.el.classList.contains('none') && !help.tab.classList.contains('none'));
  facts = { stack: ['base', 'glider', 'menu'], played: 'glider' }; help.update();
  assert.equal(help.context, 'dialog'); assert.ok(help.el.classList.contains('none') && help.tab.classList.contains('none'), 'the menu card: nothing to show');
  facts = { stack: ['base', 'glider'], played: 'glider' }; help.update();
  assert.ok(!help.el.classList.contains('none') && !help.tab.classList.contains('none'), 'back in flight');
});

test('Space follows the aircraft even when a second switch cancels the fade', async () => {
  const facts = { stack: ['base', 'glider'], played: 'glider', craft: 'hang' };
  const help = createKeyHelp({ doc: fakeDoc(), storage: memStore(), feature: () => ({ on: true }), facts: () => facts });
  const settle = () => new Promise(resolve => setTimeout(resolve, HELP.swapMs + 10));
  try {
    help.frame();
    const rows = () => help.el.firstChild.innerHTML;
    assert.match(rows(), /drogue/);
    facts.craft = 'sailplane'; help.frame();
    await settle();
    assert.match(rows(), /airbrakes/);
    facts.craft = 'para'; help.frame();
    facts.craft = 'sailplane'; help.frame();
    await settle();
    assert.match(rows(), /airbrakes/);
    assert.equal(help.el.classList.contains('swap'), false);
  } finally { help.dispose(); }
});
