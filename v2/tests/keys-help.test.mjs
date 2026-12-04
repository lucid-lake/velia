// The desktop key help, on the LEAN key set: every key v2's handlers act on is on the Keys page (Menu › Keys, v2/ui/keyMap.js through
// v2/ui/keysPage.js), nothing on it is dead, Sail's table holds only the lean set (A D, W S, R F, Space, N, C, P, B, Y, I + −, J, M, Esc,
// H; the trims Q E, Z X, Shift+Z X, Shift+R F), every key works with PRO off (PRO is only the panel and the dial),
// Shift is free only on the trims' chord rows, and every removed code does nothing. The handlers are probed through their pure halves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KEY_ROWS, KEY_SCREEN, keyTable, rowById } from '../ui/keyMap.js';
import { keysPageHtml } from '../ui/keysPage.js';
import { keyAction } from '../ui/keys.js';
import { seaKey } from '../ui/seamanship.js';
import { binoKey } from '../ui/captain.js';
import { keysToAxes, keysToTrim } from '../sim/controls.js';
import { cruiseKind } from '../../src/sail/keys.js';
import { keyClass } from '../../src/modes/chill/intent.js';

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => `Key${c}`), DIGITS = [...'0123456789'].map((d) => `Digit${d}`);
const ALL = [...LETTERS, ...DIGITS, 'Space', 'Escape', 'Backquote', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'BracketLeft', 'BracketRight',
  'Slash', 'Backslash', 'Semicolon', 'Quote', 'Comma', 'Period', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
// the handlers with no pure half, each read in its module: H (ui/keyHelp.js: the keys panel, a focus-stack global), Esc (src/ui/home.js)
const LITERAL = ['KeyH', 'Escape'];
// Cruise's own passenger keys (cruise/index.js acts on these after keyClass says 'passenger')
const CRUISE_OWN = ['KeyC', 'BracketLeft', 'BracketRight', 'KeyP'];   // cruise/index.js's own keys (V went with the Above camera)
// what took off the keyboard: L, O, `, K, G (Space is the round key: the gybe downwind), U, ?, Shift+F, V in Sail, 6, 7; 0 (− steps to
// neutral) and 1–5 (the points of sail went); T is the activity switch's (the foot's KEY_SWITCH)
const REMOVED = ['KeyL', 'KeyO', 'KeyG', 'Backquote', 'KeyK', 'KeyU', 'KeyV', 'Slash', 'Digit0', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7'];

function bound() {
  const out = new Set(LITERAL);
  for (const code of ALL) for (const shift of [false, true]) {
    const name = shift ? `Shift+${code}` : code;
    if (keyAction({ code, shiftKey: shift })) out.add(name);
    if (seaKey({ code, shiftKey: shift })) out.add(name);
    if (binoKey({ code, shiftKey: shift })) out.add(name);
    if (!shift) { const ax = keysToAxes(new Set([code])); if (ax.steer || ax.pull) out.add(code); }
    const tr = keysToTrim(new Set(shift ? [code, 'ShiftLeft'] : [code])), tr0 = keysToTrim(new Set([code]));
    if (Object.values(tr).some(Boolean)) out.add(shift && JSON.stringify(tr) !== JSON.stringify(tr0) ? name : code);   // a shift that changes nothing is the plain key
    if (!shift && CRUISE_OWN.includes(code) && cruiseKind(code, false, true) === 'passenger') out.add(code);   // cruise/index.js acts on a passenger key only without Shift
  }
  return out;
}
const listed = new Set(KEY_ROWS.flatMap((r) => r.codes));

test('every key the handlers act on is on the Keys page table, and every listed key acts', () => {
  const b = bound();
  assert.deepEqual([...b].filter((c) => !listed.has(c)).sort(), [], 'bound but not listed');
  assert.deepEqual([...listed].filter((c) => !b.has(c)).sort(), [], 'listed but not bound');
  assert.ok(listed.has('KeyP'), 'P is Photo, in Sail and in Cruise (CRUISE_KEYMAP carries it)');
  assert.ok(!listed.has('KeyV'), 'no V on v2: the Above camera left Cruise\'s cameras');
});

test('Sail\'s table is the lean set, and only it; the only chords are the trims\'', () => {
  const sail = new Set(KEY_ROWS.filter((r) => r.modes.includes('sail')).flatMap((r) => r.codes));
  const lean = ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'ArrowUp', 'ArrowDown', 'Space', 'KeyN', 'KeyC', 'KeyB', 'KeyY', 'KeyI',
    'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'KeyJ', 'KeyM', 'Escape', 'KeyH', 'KeyP',
    'KeyR', 'KeyF', 'KeyQ', 'KeyE', 'KeyZ', 'KeyX', 'Shift+KeyZ', 'Shift+KeyX', 'Shift+KeyR', 'Shift+KeyF'];
  assert.deepEqual([...sail].sort(), lean.sort());
  assert.deepEqual([...sail].filter((c) => c.startsWith('Shift+')).sort(), ['Shift+KeyF', 'Shift+KeyR', 'Shift+KeyX', 'Shift+KeyZ']);
  assert.ok(KEY_ROWS.every((r) => !('pro' in r)), 'no row is PRO-only');
});

test('one Shift rule: a shifted key does nothing outside the trims\' chord rows (C, Space, N, P, B, the seamanship\'s)', () => {
  for (const code of ['KeyC', 'Space', 'KeyN', 'KeyP', 'KeyB', 'KeyI', 'KeyJ', 'KeyY', 'KeyM', 'Equal', 'Minus']) {
    assert.equal(keyAction({ code, shiftKey: true }), null, `keyAction Shift+${code}`);
    assert.equal(seaKey({ code, shiftKey: true }), null, `seaKey Shift+${code}`);
    assert.equal(binoKey({ code, shiftKey: true }), false, `B Shift+${code}`);
  }
  assert.equal(binoKey({ code: 'KeyB' }), true, 'B alone raises the glasses');
  assert.deepEqual(seaKey({ code: 'KeyM' }), { moor: true }, 'M alone moors');
});

test('the removed keys do nothing: no Sail handler, no Cruise intent, no chord', () => {
  for (const code of REMOVED) {
    for (const shift of [false, true]) {
      if (code === 'KeyV') continue;   // Cruise's own, not Sail's
      assert.equal(keyAction({ code, shiftKey: shift }), null, `keyAction ${code} ${shift}`);
    }
    assert.equal(seaKey({ code }), null, `seaKey ${code}`);
    const ax = keysToAxes(new Set([code])); assert.deepEqual(ax, { steer: 0, pull: 0 }, `axes ${code}`);
    assert.ok(Object.values(keysToTrim(new Set([code]))).every((v) => !v), `trim ${code}`);
    if (code !== 'KeyV') assert.equal(cruiseKind(code, false, true), 'none', `Cruise ${code}`);
    assert.ok(!listed.has(code) && !listed.has(`Shift+${code}`) || code === 'KeyV', `${code} is not on the Keys page`);
  }
  assert.equal(keyAction({ code: 'KeyC', shiftKey: true }), null, 'Shift+C: nothing, in Sail as in Cruise');
  assert.deepEqual(keyAction({ code: 'KeyC' }), { view: true });
  assert.equal(keyClass({ code: 'KeyK', key: 'k' }, true), 'none', 'K takes no helm in Cruise any more');
  assert.equal(keyClass({ code: 'KeyI', key: 'i' }, true), 'intent', 'I still does');
  assert.equal(cruiseKind('KeyC', true, true), 'none', 'no Shift+C in Cruise either (C alone steps the cameras)');
  assert.equal(cruiseKind('KeyC', false, true), 'passenger', 'C does');
  assert.equal(cruiseKind('KeyC', true), 'passenger', 'v1 keeps its Shift+C');
  assert.equal(cruiseKind('KeyV', false, true), 'passenger', 'and its V');
  assert.equal(cruiseKind('KeyK', false), 'intent', 'v1 (no lean flag) is unchanged');
  assert.equal(cruiseKind('Digit0', false), 'intent', 'v1 keeps its 0');
});

test('N is NAV (the cockpit\'s button): a Sail key; in Cruise N and M take the helm and act, as J and Y do; v1 keeps N the chart, M sound', () => {
  assert.deepEqual(keyAction({ code: 'KeyN' }), { nav: true });
  assert.equal(keyAction({ code: 'KeyN', repeat: true }), null, 'a held N toggles once');
  assert.equal(keyAction({ code: 'KeyN', typing: true }), null);
  assert.equal(rowById('nav').k.join(), 'N');
  for (const code of ['KeyN', 'KeyM', 'KeyJ', 'KeyY']) assert.equal(cruiseKind(code, false, true), 'intent', `Cruise ${code}: takes the helm`);
  assert.equal(cruiseKind('KeyN', false), 'passenger', 'v1: N the chart');
  assert.equal(cruiseKind('KeyM', false), 'passenger', 'v1: M sound');
});

test('MAIN W S, JIB R F with PRO off and on; Shift+R F the jib lead; the trims with PRO off; Space tacks', () => {
  const main = rowById('main'), jib = rowById('jib');
  assert.deepEqual([main.k, main.v], [['W', 'S'], 'main in, out']);
  assert.deepEqual([jib.k, jib.v], [['R', 'F'], 'jib in, out']);
  assert.ok(keyTable().groups.find((g) => g.id === 'sails').rows.includes(jib), 'the jib is a Sails row');
  assert.match(jib.g, /gennaker/, 'the gennaker hold, in words');
  const T = (...c) => keysToTrim(new Set(c));
  assert.equal(T('KeyR').jib, 1); assert.equal(T('KeyF').jib, -1);
  assert.equal(T('KeyR').lead, 0, 'R alone never moves the lead');
  assert.deepEqual([T('ShiftLeft', 'KeyR').lead, T('ShiftLeft', 'KeyR').jib], [-1, 0], 'Shift+R: the lead forward, the jib sheet still');
  assert.deepEqual([T('ShiftRight', 'KeyF').lead, T('ShiftRight', 'KeyF').jib], [1, 0], 'Shift+F: the lead aft');
  assert.equal(T('KeyE').trav, 1); assert.equal(T('KeyZ').twist, 1); assert.equal(T('ShiftLeft', 'KeyX').backstay, 1);
  assert.deepEqual(keysToAxes(new Set(['KeyW'])), { steer: 0, pull: 1 }, 'W the main\'s sheet');
  assert.deepEqual(keyAction({ code: 'Space' }), { tack: true });
  assert.equal(rowById('lead').k.join(' '), '⇧R ⇧F');
  assert.ok(KEY_ROWS.every((r) => r.codes.length > 0), 'every key row is a key: the keyless ways are on the picture');
});

test('the picture carries the ways that have no key: the round key, NAV, the winches, the switches, the throttle, PRO, the binoculars', () => {
  assert.deepEqual(KEY_SCREEN.map((c) => c.id), ['assist', 'pilot', 'winch', 'switches', 'lever', 'pro', 'binos']);
  const sw = KEY_SCREEN.find((c) => c.id === 'switches');
  assert.match(sw.mouse, /SAILS, MOOR, ANCHOR flip/); assert.match(sw.mouse, /REEF: push/, 'REEF is a push, not a flip');
  assert.deepEqual([sw.key, ...sw.also].map((id) => rowById(id).k.join()), ['Y', 'M', 'J'], 'the switches\' caps');
  assert.match(KEY_SCREEN.find((c) => c.id === 'winch').mouse, /Drag down to pull in/);
  const lever = KEY_SCREEN.find((c) => c.id === 'lever');
  assert.ok(!lever.also && !/engine/i.test(lever.mouse + lever.touch), 'no "the button starts the engine" on the picture');
  assert.equal(KEY_SCREEN.find((c) => c.id === 'pilot').key, 'nav');
});

test('the page shows every row and its caps; PRO under Sails; no Mouse tab; no hover titles', () => {
  const html = keysPageHtml({ tessie: true });
  for (const r of KEY_ROWS) {
    assert.ok(html.includes(`data-row="${r.id}"`), `row ${r.id} on the page`);
    for (const k of r.k) assert.ok(html.includes(`data-k="${k}"`), `cap ${k} (${r.id})`);
  }
  assert.deepEqual([...html.matchAll(/role="tab"[^>]*data-tab="(\w+)"/g)].map((m) => m[1]), ['keys', 'tessie', 'screen']);
  assert.ok(!/\stitle="/.test(html), 'no title attribute anywhere: notes are a quiet line under the row');
  assert.ok(!/cursor:help/.test(html));
  assert.ok(!KEY_ROWS.some((r) => /^(hint|held|list|chase|wind|reef|wing|gybe|chart|fold|auto|log|vhf|sound|c-cam|c-photo|c-helm|c-back|points|neutral|sheets)$/.test(r.id)), 'the removed rows are gone');
});
