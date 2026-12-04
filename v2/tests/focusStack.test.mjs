// The input focus stack (src/ui/focusStack.js): one layer has each key. The matrix: every stack of one to three layers above a base,
// every key any layer declares; exactly one layer handles it (the top-most that declares it, above the first modal one), or a modal
// layer swallows it. Then the keyup, Esc, closing layers, fields and own-key widgets, the pointer rule, and one case per bug found.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFocusStack, LAYER_ORDER, forBase, isField, ownsKey } from '../../src/ui/focusStack.js';

const WASD = ['KeyW', 'KeyA', 'KeyS', 'KeyD'], ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'];
// the declared keys of each layer, as the game declares them (the doc's table)
const LAYERS = {
  boat: { at: 'base', modal: false, keys: [...WASD, ...ARROWS, 'Space', 'KeyM', 'Digit1', 'Digit2', 'KeyC', 'KeyP', 'KeyH', 'KeyJ', 'KeyB', 'KeyT', 'Equal', 'Minus', 'KeyF', 'KeyR'] },
  binoculars: { modal: false, keys: [], esc: true },
  'chart-play': { modal: false, keys: ['Enter'], esc: true },
  switch: { modal: true, keys: ['Digit1', 'Digit2', ...ARROWS, 'Enter', 'Space', 'KeyT'], esc: true },
  menu: { modal: true, keys: '*', esc: true },
  map: { modal: false, keys: [...WASD, ...ARROWS, 'Equal', 'Minus'] },
  sheet: { modal: true, keys: [], esc: true },
  book: { modal: true, keys: [...WASD, ...ARROWS, 'Tab', 'Enter', 'Space'], esc: true },
  hub: { modal: true, keys: ['ArrowUp', 'ArrowDown', 'Enter'], esc: true },
  ask: { modal: true, keys: [], esc: true },
  end: { modal: true, keys: [], esc: true },
};
const ABOVE = Object.keys(LAYERS).filter((id) => id !== 'boat');
const ALL_KEYS = [...new Set(Object.values(LAYERS).flatMap((l) => (Array.isArray(l.keys) ? l.keys : [])).concat(['KeyQ', 'Tab']))];

const ev = (code, o = {}) => ({ code, key: code === 'Escape' ? 'Escape' : code, type: 'keydown', repeat: false, target: o.target ?? null, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false,
  stopped: 0, prevented: 0, stopImmediatePropagation() { this.stopped++; }, stopPropagation() { this.stopped++; }, preventDefault() { this.prevented++; }, ...o });
const up = (code) => ev(code, { type: 'keyup' });

function build(ids, { fullscreen = () => false } = {}) {
  const F = createFocusStack({ win: null, fullscreen });
  const log = [], open = new Map(), handles = {};
  for (const id of ['boat', ...ids]) {
    const d = LAYERS[id];
    open.set(id, true);
    handles[id] = F.add({
      id, at: d.at ?? id, modal: d.modal, keys: d.keys, active: () => open.get(id),
      onKey: (e) => { log.push(['down', id, e.code]); },
      onKeyUp: (e) => { log.push(['up', id, e.code]); },
      onEsc: id === 'boat' ? () => { log.push(['esc', id]); return true; } : undefined,
      close: d.esc ? () => { log.push(['close', id]); open.set(id, false); } : undefined,
    });
  }
  return { F, log, open, handles };
}
// the oracle: walk the declared table by LAYER_ORDER, independent of the module
function expected(ids, code) {
  const s = ['boat', ...ids].sort((a, b) => LAYER_ORDER.indexOf(LAYERS[a].at ?? a) - LAYER_ORDER.indexOf(LAYERS[b].at ?? b));
  for (let i = s.length - 1; i >= 0; i--) {
    const d = LAYERS[s[i]];
    if (d.keys === '*' || d.keys.includes(code)) return { took: s[i] };
    if (d.modal) return { swallowed: s[i] };
  }
  return { base: true };
}
function* combos(arr, k, start = 0, pre = []) {
  if (pre.length === k) { yield pre; return; }
  for (let i = start; i < arr.length; i++) yield* combos(arr, k, i + 1, [...pre, arr[i]]);
}

test('the matrix: every stack of 1 to 3 layers over the boat, every declared key: exactly one layer handles it, or a modal swallows it', () => {
  let cases = 0;
  for (let k = 0; k <= 3; k++) for (const ids of combos(ABOVE, k)) for (const code of ALL_KEYS) {
    const { F, log } = build(ids), e = ev(code);
    F.keydown(e);
    const want = expected(ids, code), downs = log.filter((r) => r[0] === 'down');
    if (want.took) {
      assert.deepEqual(downs, [['down', want.took, code]], `${ids.join('+') || 'boat'} ${code}: ${want.took} alone`);
      assert.equal(e.focusLayer, want.took);
      assert.equal(forBase(e), false, 'a layer of the stack took it (the boat here is one): the page\'s own base listeners stay out');
      if (want.took !== 'boat') assert.ok(e.stopped > 0, `${code}: taken, so no later listener hears it`);
    } else if (want.base) {
      assert.equal(downs.length, 0); assert.equal(e.focusLayer, 'base', `${code}: nobody declares it: the page's own listeners`);
    } else {
      assert.equal(downs.length, 0, `${ids.join('+')} ${code}: swallowed by ${want.swallowed}, nobody acts`);
      assert.equal(e.focusLayer, want.swallowed);
      assert.equal(forBase(e), false);
      assert.equal(e.stopped, 0, 'a swallowed key goes on to the modal layer\'s own widgets');
    }
    cases++;
  }
  assert.ok(cases > 4000, `${cases} cases`);
});

test('a keyup goes to the layer that took the keydown, even after layers open or close in between; no key stays held', () => {
  for (const ids of [['map'], ['menu', 'map'], ['map', 'book']]) {
    const { F, log, open } = build(ids);
    const e = ev('KeyW'); F.keydown(e);
    const taker = e.focusLayer;
    open.set('book', true); F.add({ id: 'book', modal: true, keys: WASD, onKey: () => {} });   // a modal comes up between press and release
    open.set(taker, false);   // and the taker closes
    const u = up('KeyW'); F.keyup(u);
    assert.deepEqual(log.filter((r) => r[0] === 'up'), [["up", taker, "KeyW"]], `${ids}: the release reaches ${taker}`);
    assert.equal(F.holder('KeyW'), null, 'nothing held after the release');
  }
  const { F } = build([]);
  const u = up('KeyQ'); F.keyup(u);
  assert.equal(u.focusLayer, 'base', 'a release nobody above took is the base\'s (a key held before a card opened lets go honestly)');
});

test('Esc: the top layer closes (or handles it inside); only that one; the boat\'s Esc only with nothing above', () => {
  for (let k = 1; k <= 3; k++) for (const ids of combos(ABOVE, k)) {
    const { F, log } = build(ids), e = ev('Escape');
    F.keydown(e);
    const s = ['boat', ...ids].sort((a, b) => LAYER_ORDER.indexOf(LAYERS[a].at ?? a) - LAYER_ORDER.indexOf(LAYERS[b].at ?? b));
    let want = null;
    for (let i = s.length - 1; i >= 0; i--) { if (LAYERS[s[i]].esc || s[i] === 'boat') { want = s[i]; break; } if (LAYERS[s[i]].modal) break; }
    const acts = log.filter((r) => r[0] === 'close' || r[0] === 'esc');
    assert.equal(acts.length, want ? 1 : 0, `${ids}: one Esc action`);
    if (want) assert.equal(acts[0][1], want, `${ids}: ${want} takes Esc`);
  }
  const { F, log } = build(['map']), e = ev('Escape');
  F.keydown(e);
  assert.deepEqual(log, [['esc', 'boat']], 'the map has no Esc of its own: it passes to the base (which opens the menu)');
});

test('Esc in full screen is the browser\'s; a held Esc acts once', () => {
  const { F, log } = build(['book'], { fullscreen: () => true });
  const e = ev('Escape'); F.keydown(e);
  assert.equal(e.focusLayer, 'browser'); assert.equal(log.length, 0);
  const b = build(['book']), r = ev('Escape', { repeat: true });
  b.F.keydown(r);
  assert.equal(b.log.length, 0, 'a repeat closes nothing'); assert.equal(r.focusLayer, 'book');
});

test('a closing layer holds nothing: no key, no Esc, no press', () => {
  const { F, log, open } = build(['map', 'book']);
  open.set('book', false);   // its close started
  F.keydown(ev('ArrowLeft'));
  assert.deepEqual(log, [['down', 'map', 'ArrowLeft']], 'the arrows go to the map the moment the book starts closing');
  const m = build(['menu', 'map']);
  m.open.set('menu', false); m.open.set('map', false);   // the card fading after Set sail
  m.F.keydown(ev('KeyA'));
  assert.deepEqual(m.log, [['down', 'boat', 'KeyA']], 'the helm answers at once');
});

test('fields and own-key widgets reach no layer (Esc still does)', () => {
  const input = { tagName: 'INPUT', type: 'text', closest: () => null };
  const { F, log } = build(['map']);
  const e = ev('KeyW', { target: input }); F.keydown(e);
  assert.equal(log.length, 0); assert.equal(e.focusLayer, 'field'); assert.equal(forBase(e), false, 'typing never steers the boat');
  const x = ev('Escape', { target: input }); F.keydown(x);
  assert.deepEqual(log, [['esc', 'boat']], 'Esc in a field still acts');
  const grp = { tagName: 'BUTTON', closest: (s) => (s === '[data-own-keys]' ? { getAttribute: () => 'arrows' } : null) };
  const r = ev('ArrowUp', { target: grp }); F.keydown(r);
  assert.equal(r.focusLayer, 'own', 'a group that says "arrows" keeps them'); assert.equal(r.stopped, 0);
  const bare = ev('ArrowUp', { target: { tagName: 'BUTTON', closest: (s) => (s === '[role=radiogroup]' ? {} : null) } }); F.keydown(bare);
  assert.equal(bare.focusLayer, 'map', 'a role alone keeps nothing: the keeping is opt-in');
  assert.equal(ownsKey(grp, 'KeyA'), false, '"arrows" is the four arrows only');
  const own = { tagName: 'DIV', closest: (s) => (s === '[data-own-keys]' ? { getAttribute: () => 'ArrowUp ArrowDown' } : null) };
  const o = ev('ArrowDown', { target: own }); F.keydown(o); assert.equal(o.focusLayer, 'own');
  const o2 = ev('ArrowLeft', { target: own }); F.keydown(o2); assert.equal(o2.focusLayer, 'map', 'an undeclared key of the widget is the map\'s');
  assert.equal(isField({ tagName: 'INPUT', type: 'checkbox' }), false); assert.equal(isField({ tagName: 'TEXTAREA' }), true); assert.equal(ownsKey(null, 'KeyA'), false);
});

test('ownTarget: the map element keeps the keys the map does not declare (its Tab walk), not the pan keys', () => {
  const F = createFocusStack({ win: null, fullscreen: () => false }), got = [];
  const host = { id: 'host' };
  F.add({ id: 'menu', modal: true, keys: '*', onKey: (e) => got.push(['menu', e.code]) });
  F.add({ id: 'map', keys: WASD.concat(ARROWS), onKey: (e) => got.push(['map', e.code]), ownTarget: (t) => t === host });
  const tab = ev('Tab', { target: host }); F.keydown(tab);
  assert.equal(tab.focusLayer, 'own'); assert.equal(got.length, 0);
  F.keydown(ev('KeyW', { target: host }));
  F.keydown(ev('Tab'));
  assert.deepEqual(got, [['map', 'KeyW'], ['menu', 'Tab']]);
});

test('a chord passes unless the layer takes chords (Tessie\'s Alt + slot)', () => {
  const F = createFocusStack({ win: null, fullscreen: () => false }), got = [];
  F.add({ id: 'boat', at: 'base', keys: ['Digit1'], onKey: () => got.push('boat') });
  F.add({ id: 'tessie', at: 'base', keys: ['Digit1'], chords: true, onKey: (e) => (e.altKey ? got.push('grow') : false) });
  F.keydown(ev('Digit1', { altKey: true }));
  F.keydown(ev('Digit1'));
  assert.deepEqual(got, ['grow', 'boat'], 'Alt+1 grows her skill; a plain 1 she passes down');
  const c = ev('KeyR', { metaKey: true }); F.keydown(c);
  assert.equal(c.focusLayer, 'base'); assert.equal(c.stopped, 0, 'Cmd+R is the browser\'s');
});

test('the pointer: inside the top layer passes; outside follows its rule; nothing under a close or block layer sees the press', () => {
  const mk = (rules) => {
    const F = createFocusStack({ win: null, fullscreen: () => false }), closed = [];
    for (const [id, outside, el] of rules) F.add({ id, outside, inside: (t) => t === el, close: () => closed.push(id) });
    return { F, closed };
  };
  const pd = (target) => ev('', { type: 'pointerdown', target });
  // the book over the menu: a press on the water closes the book, eaten whole (down, ups, click)
  let { F, closed } = mk([['menu', 'close', 'card'], ['book', 'close', 'bookEl']]);
  let e = pd('water'); F.press(e);
  assert.deepEqual(closed, ['book']); assert.ok(e.stopped && e.prevented);
  for (const t of ['mousedown', 'pointerup', 'mouseup', 'click']) { const x = ev('', { type: t }); F.press(x); assert.ok(x.stopped, `${t} eaten`); }
  const after = ev('', { type: 'pointerup' }); F.press(after); assert.equal(after.stopped, 0, 'the next press is not');
  // inside the book: passes, nothing closes
  ({ F, closed } = mk([['menu', 'close', 'card'], ['book', 'close', 'bookEl']]));
  e = pd('bookEl'); F.press(e); assert.deepEqual(closed, []); assert.equal(e.stopped, 0);
  // the map over the menu: 'pass' looks below; the card's inside keeps the menu open
  ({ F, closed } = mk([['menu', 'close', 'card'], ['map', 'pass', 'mapEl']]));
  e = pd('card'); F.press(e); assert.deepEqual(closed, []); assert.equal(e.stopped, 0);
  e = pd('water'); F.press(e); assert.deepEqual(closed, ['menu'], 'past the map: the menu closes'); assert.ok(e.stopped);
  // a sheet: dismissed, the press goes on
  ({ F, closed } = mk([['sheet', 'dismiss', 'sheetEl']]));
  e = pd('water'); F.press(e); assert.deepEqual(closed, ['sheet']); assert.equal(e.stopped, 0);
  ({ F, closed } = mk([['end', 'block', 'endEl']]));
  e = pd('water'); F.press(e); assert.deepEqual(closed, []); assert.ok(e.stopped, 'block: eaten, nothing closes');
});

test('a modal layer coming up releases the held keys below it', () => {
  const F = createFocusStack({ win: null, fullscreen: () => false });
  let released = 0, bookOpen = false;
  F.add({ id: 'map', keys: WASD, onKey: () => {}, release: () => { released++; } });
  F.add({ id: 'book', modal: true, keys: WASD, active: () => bookOpen, onKey: () => {} });
  F.keydown(ev('KeyW'));
  bookOpen = true;
  F.keydown(ev('KeyA'));
  assert.equal(released, 1);
});

// ---- one named case per bug found ----
test('bug 1: the menu card no longer swallows the map\'s W A S D', () => {
  const { F, log } = build(['menu', 'map']);
  for (const c of WASD) F.keydown(ev(c));
  assert.deepEqual(log.map((r) => r[1]), ['map', 'map', 'map', 'map']);
});
test('bug 2: the fading map does not take the boat\'s steering after Set sail', () => {
  const { F, log, open } = build(['menu', 'map']);
  open.set('menu', false); open.set('map', false);
  F.keydown(ev('KeyA')); F.keydown(ev('ArrowRight'));
  assert.deepEqual(log.map((r) => r[1]), ['boat', 'boat']);
});
test('bug 3: the book over the chart: the arrows and W A S D turn the book, the map never moves', () => {
  const { F, log } = build(['menu', 'map', 'book']);
  for (const c of [...ARROWS, ...WASD]) F.keydown(ev(c));
  assert.ok(log.every((r) => r[1] === 'book'), JSON.stringify(log));
  const p = build(['map', 'book']);
  for (const c of [...ARROWS, ...WASD, 'Space', 'KeyM']) p.F.keydown(ev(c));
  assert.ok(p.log.every((r) => r[1] === 'book'), 'in play too; Space and M are swallowed, the boat never tacks or moors under the book');
});
test('bug 4: Esc reaches exactly one layer, from the top', () => {
  const { F, log } = build(['binoculars', 'menu', 'book']);
  F.keydown(ev('Escape')); F.keydown(ev('Escape')); F.keydown(ev('Escape'));
  assert.deepEqual(log, [['close', 'book'], ['close', 'menu'], ['close', 'binoculars']]);
});
test('bug 5: no global F: F stays the boat\'s (the Pro jib sheet)', () => {
  const { F, log } = build(['binoculars', 'chart-play']);
  F.keydown(ev('KeyF'));
  assert.deepEqual(log, [['down', 'boat', 'KeyF']]);
});
test('every layer name is in the order', () => {
  for (const [id, d] of Object.entries(LAYERS)) assert.ok(LAYER_ORDER.includes(d.at ?? id), id);
  assert.throws(() => createFocusStack({ win: null }).add({ id: 'nope' }));
});
