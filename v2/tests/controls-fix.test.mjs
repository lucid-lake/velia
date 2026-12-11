// One set of controls across the surfaces (v2/ui/keyMap.js the one table): the Music menu's mute is the sound and never a key (M moors
// the boat on v2); the top bar names a key only where the mode binds it; + − zoom the open map with no click on it first; Tessie's
// hands swallow N and P; one word set (target, twist, moor / let go, + −) on the cockpit's pills, the Keys page and the panel; the
// layout-following caps keep + on a US board. Behaviour only: the modules are called and their output read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../../tests/helpers/dom-cascade.mjs';
import { createViewSwitch } from '../../src/ui/viewSwitch.js';
import { createTrimPanel } from '../../src/stations/sloop/trimPanel.js';
import { barCap, KEY_ROWS, KEY_SCREEN, KEY_FLAT, KEY_MARK, KEY_PANEL, rowById } from '../ui/keyMap.js';
import { CONTROL_TIPS, keyText, tipFor } from '../ui/controlTips.js';
import { createFocusStack } from '../../src/ui/focusStack.js';
import { createKeyPan, attachKeyPan, KEY_ZOOM } from '../ui/chart/edgePan.js';
import { TESSIE_KEYS, INERT } from '../living/tessiePlayer.js';
import { layoutLabel, capLabel } from '../../src/ui/keyLabels.js';
import { h1Line, h2Line, h3Line } from '../ui/firstHints.js';

const fs = { supported: () => true, active: () => false, on() {}, toggle() {} };
const music = { title: 'Lake', songId: 1, paused: false, off: false, next() {}, toggle() {}, setVolume() {}, turnOn() {} };
function bar(o = {}) {
  const dom = installDom({ w: 1280, h: 720 });
  const keys = []; const onKey = (e) => keys.push(e.code); globalThis.addEventListener('keydown', onKey);
  const vs = createViewSwitch({ view: () => 'follow', set() {}, storage: null, once: false, fullscreen: fs, music: () => music, subtitle() {}, extras: ['sound'], ...o });
  return { vs, keys, done() { globalThis.removeEventListener('keydown', onKey); vs.dispose?.(); dom.uninstall(); } };
}

test('the Music menu\'s mute: v2 toggles the sound itself and presses no key (M is the moor); its label names no M', () => {
  let flips = 0;
  const b = bar({ sound: { toggle: () => { flips++; } }, keyCap: barCap('sail') });
  try {
    const mu = b.vs.el.querySelector('.mu');
    assert.ok(mu, 'the mute button');
    assert.doesNotMatch(mu.getAttribute('aria-label'), /\(M\)/, 'no (M) on v2');
    mu.click();
    assert.equal(flips, 1, 'the sound flipped');
    assert.deepEqual(b.keys, [], 'no stand-in key: nothing reaches the moor');
    assert.doesNotMatch(b.vs.el.querySelector('.nx').getAttribute('aria-label'), /\]/, 'no ] in Sail: the next piece has no key there');
  } finally { b.done(); }
  const v1 = bar({});
  try {
    const mu = v1.vs.el.querySelector('.mu');
    assert.match(mu.getAttribute('aria-label'), /\(M\)$/, 'v1 keeps its M');
    mu.click(); assert.deepEqual(v1.keys, ['KeyM'], 'v1\'s mute presses its M (v1\'s sound key)');
  } finally { v1.done(); }
});

test('the top bar\'s "(K)": a cap only where the mode binds it (Sail: C and Esc; Cruise: ] too; never ` or L on v2)', () => {
  const sail = barCap('sail'), cruise = barCap('cruise');
  assert.equal(sail('C'), 'C'); assert.equal(sail('Esc'), 'Esc'); assert.equal(sail(']'), ''); assert.equal(sail('`'), ''); assert.equal(sail('L'), '');
  assert.equal(cruise(']'), ']'); assert.equal(cruise('`'), '');
  const dom = installDom({ w: 1280, h: 720 });
  try {
    const tp = createTrimPanel({ vhf: null, wingKey: '' });
    assert.equal(tp.el?.querySelector('.tg')?.getAttribute('aria-label') ?? document.querySelector('.lk-tp .tg').getAttribute('aria-label'), 'wing on wing', 'no G on v2');
  } finally { dom.uninstall(); }
});

test('+ − zoom the open map from its own layer: no click on the map first, and the boat\'s throttle never hears them', () => {
  const F = createFocusStack({ win: null }), pan = createKeyPan(), zooms = [];
  let on = true;
  attachKeyPan(pan, () => on, { focus: F, zoom: (d) => zooms.push(d) });
  for (const code of Object.keys(KEY_ZOOM)) assert.equal(F.who(code), 'map', `${code}: the map's`);
  const ev = (code) => ({ code, key: code, type: 'keydown', repeat: false, target: null, stopImmediatePropagation() {}, stopPropagation() {}, preventDefault() {} });
  F.keydown(ev('Equal')); F.keydown(ev('Minus')); F.keydown(ev('NumpadAdd'));
  assert.deepEqual(zooms, [1, -1, 1]);
  on = false; assert.equal(F.who('Equal'), 'base', 'the map closed: + is the throttle again');
  assert.deepEqual(rowById('map-zoom').codes.sort(), Object.keys(KEY_ZOOM).sort(), 'the Keys page\'s map row is the layer\'s');
});

test('as Tessie, the boat\'s keys do nothing: every Sail key is hers, inert, or a page-wide one (N NAV and P Photo too)', () => {
  const PAGE = new Set(['Escape', 'KeyH', 'KeyT']);
  const sail = KEY_ROWS.filter((r) => r.modes.includes('sail')).flatMap((r) => r.codes).filter((c) => !c.startsWith('Shift+'));
  for (const c of sail) assert.ok(TESSIE_KEYS.has(c) || INERT.has(c) || PAGE.has(c), `${c}: hers, inert or the page's`);
  for (const c of ['KeyN', 'KeyP']) assert.ok(INERT.has(c), `${c} swallowed while she is played`);
  assert.ok(!INERT.has('Digit0'), '0 is no key anywhere now');
});

test('one word set: "target" never "mark", "twist" never "vang", MOOR is moor / let go, + − one throttle cap', () => {
  const words = [...KEY_ROWS.map((r) => `${r.v} ${r.g ?? ''}`), ...KEY_SCREEN.map((c) => `${c.name} ${c.mouse ?? ''} ${c.touch ?? ''}`), ...KEY_FLAT.map((c) => `${c.name} ${c.touch}`),
    KEY_MARK.mouse, KEY_MARK.touch, ...Object.values(KEY_PANEL).flat().map((p) => p.word ?? p.tip), ...CONTROL_TIPS.filter((r) => typeof r.name === 'string').map((r) => r.name),
    h1Line(), h2Line(), h2Line({ touch: true }), h3Line(), h3Line({ touch: true })];
  for (const w of words) { assert.doesNotMatch(w, /\bmarks?\b/i, `"mark": ${w}`); assert.doesNotMatch(w, /\bvang\b/i, `"vang": ${w}`); }
  assert.match(KEY_MARK.mouse, /a target/);
  assert.equal(CONTROL_TIPS.find((r) => r.id === 'moorSwitch').name, 'Moor / let go');
  assert.equal(rowById('moor').v, 'moor, let go');
  assert.equal(keyText('throttle'), '+ / −');
  assert.deepEqual(rowById('throttle').k, ['+', '−']);
});

test('the cockpit\'s pills: NAV · N, Main · W / S, Jib · R / F, Jib lead · ⇧R / ⇧F, Twist · Z / X, PRO by its state; an empty live label shows no pill', () => {
  const row = (id) => CONTROL_TIPS.find((r) => r.id === id);
  const el = (label, pressed = null) => ({ getAttribute: (n) => (n === 'aria-label' ? label : n === 'aria-pressed' ? pressed : null) });
  assert.equal(tipFor(row('nav'), el('NAV: autopilot')), 'NAV: autopilot · N');
  assert.equal(tipFor(row('mainWinch'), null), 'Main · W / S');
  assert.equal(tipFor(row('jibWinch'), null), 'Jib · R / F');
  assert.equal(tipFor(row('jibLead'), null), 'Jib lead · ⇧R / ⇧F');
  assert.equal(tipFor(row('twist'), null), 'Twist · Z / X');
  assert.equal(tipFor(row('pro'), el('PRO trim: open', 'false')), 'PRO: off');
  assert.equal(tipFor(row('pro'), el('PRO trim: close', 'true')), 'PRO: on');
  assert.equal(tipFor(row('moor'), el('')), '', 'the MOOR push with no label (hidden): no pill, never " · "');
  assert.ok(CONTROL_TIPS.every((r) => !('optional' in r) && !('pro' in r)), 'no dead row flags');
});

test('the throttle cap stays + where the + key prints = (a US board); another layout\'s own face still shows', async () => {
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { keyboard: { getLayoutMap: async () => new Map([['Equal', '='], ['Minus', '-'], ['Backquote', '^']]) } } });
  try {
    assert.equal(capLabel('+'), '+', 'before the layout is known: the US cap');
    await new Promise((r) => setTimeout(r, 10));
    assert.equal(capLabel('+'), '+', 'a US board: + stays +');
    assert.equal(layoutLabel('Equal', '+'), '+');
    assert.equal(capLabel('−'), '−');
    assert.equal(layoutLabel('Backquote', '`'), '^', 'a German board\'s ` key prints ^');
    assert.equal(capLabel('W'), 'W', 'a letter is never relabelled');
  } finally { if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator; }
});
