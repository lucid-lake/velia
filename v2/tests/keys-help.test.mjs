// The desktop key help, on the LEAN key set: every key v2's handlers act on is on the Keys page (Menu › Keys, v2/ui/keyMap.js through
// v2/ui/keysPage.js), nothing on it is dead, Sail's table holds only the lean set (A D, W S, Space, 1–5, C, P, B, Y, I + − 0, J, M,
// Esc, H; Pro's R F, Q E, Z X, Shift+Z X), and every removed code does nothing. The handlers are probed through their pure halves.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KEY_ROWS, KEY_SCREEN, keyTable } from '../ui/keyMap.js';
import { keysPageHtml } from '../ui/keysPage.js';
import { keyAction } from '../ui/keys.js';
import { seaKey } from '../ui/seamanship.js';
import { keysToAxes, keysToTrim } from '../sim/controls.js';
import { cruiseKind } from '../../src/sail/keys.js';
import { keyClass } from '../../src/modes/chill/intent.js';

const LETTERS = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => `Key${c}`), DIGITS = [...'0123456789'].map((d) => `Digit${d}`);
const ALL = [...LETTERS, ...DIGITS, 'Space', 'Escape', 'Backquote', 'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'BracketLeft', 'BracketRight',
  'Slash', 'Backslash', 'Semicolon', 'Quote', 'Comma', 'Period', 'Tab', 'Enter', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'];
// the handlers with no pure half, each read in its module: B (ui/captain.js), H (ui/keyHelp.js: the keys panel, a focus-stack global), Esc (src/ui/home.js)
const LITERAL = ['KeyB', 'KeyH', 'Escape'];
// Cruise's own passenger keys (cruise/index.js acts on these after keyClass says 'passenger')
const CRUISE_OWN = ['KeyC', 'BracketLeft', 'BracketRight', 'KeyP'];   // cruise/index.js's own keys (V went with the Above camera)
// what took off the keyboard: L, O, `, K, G (Space is the round key: the gybe downwind), N (Menu opens the chart), U, ?, Shift+F,
// V in Sail, 6, 7; M is the moor, 1–5 Sail's points of sail (engine/activities.js), T the activity switch's (the foot's KEY_SWITCH)
const REMOVED = ['KeyL', 'KeyO', 'KeyG', 'KeyN', 'Backquote', 'KeyK', 'KeyU', 'KeyV', 'Slash', 'Digit6', 'Digit7'];

function bound({ pro = true } = {}) {
  const out = new Set(LITERAL);
  for (const code of ALL) for (const shift of [false, true]) {
    const name = shift ? `Shift+${code}` : code;
    const a = keyAction({ code, shiftKey: shift });
    if (a) out.add(code === 'KeyC' ? name : code);
    if (seaKey({ code })) out.add(code);
    const ax = keysToAxes(new Set([code])); if (ax.steer || ax.pull) out.add(code);
    const tr = keysToTrim(new Set(shift ? [code, 'ShiftLeft'] : [code]), { pro }), tr0 = keysToTrim(new Set([code]), { pro });
    if (Object.values(tr).some(Boolean)) out.add(shift && JSON.stringify(tr) !== JSON.stringify(tr0) ? name : code);   // a shift that changes nothing is the plain key
    if (CRUISE_OWN.includes(code) && cruiseKind(code, shift, true) === 'passenger') out.add(code === 'KeyC' ? name : code);
  }
  return out;
}
const listed = new Set(KEY_ROWS.flatMap((r) => r.codes));
// bound but not listed: none
const UNLISTED = [];
const PRO = keyTable().groups.find((g) => g.id === 'pro');

test('every key the handlers act on is on the Keys page table, and every listed key acts', () => {
  const b = bound();
  assert.deepEqual([...b].filter((c) => !listed.has(c)).sort(), UNLISTED, 'bound but not listed');
  assert.deepEqual([...listed].filter((c) => !b.has(c)).sort(), [], 'listed but not bound');
  assert.ok(listed.has('KeyP'), 'P is Photo, in Sail and in Cruise (CRUISE_KEYMAP carries it)');
  assert.ok(!listed.has('KeyV'), 'no V on v2: the Above camera left Cruise\'s cameras');
});

test('Sail\'s table is the lean set, and only it', () => {
  const sail = new Set(KEY_ROWS.filter((r) => r.modes.includes('sail')).flatMap((r) => r.codes));
  const lean = ['KeyA', 'KeyD', 'ArrowLeft', 'ArrowRight', 'KeyW', 'KeyS', 'ArrowUp', 'ArrowDown', 'Space', 'KeyC', 'KeyB', 'KeyY', 'KeyI',
    'Equal', 'Minus', 'NumpadAdd', 'NumpadSubtract', 'Digit0', 'KeyJ', 'KeyM', 'Escape', 'KeyH', 'KeyP',
    'KeyR', 'KeyF', 'KeyQ', 'KeyE', 'KeyZ', 'KeyX', 'Shift+KeyZ', 'Shift+KeyX',   // the last two rows: Pro's
    'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5'];   // 1–5 the points of sail
  assert.deepEqual([...sail].sort(), lean.sort());
  // the only chords: the Pro trims' (C alone steps the cameras)
  assert.deepEqual([...sail].filter((c) => c.startsWith('Shift+')).sort(), ['Shift+KeyX', 'Shift+KeyZ']);
  for (const r of KEY_ROWS.filter((x) => x.pro)) assert.ok(PRO.rows.includes(r), `${r.id}: a Pro row is in the Pro trim group`);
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
});

test('R/F: the jib alone, in Pro only (basic: the jib\'s winch); W/S both sails; Space tacks', () => {
  const jib = KEY_ROWS.find((r) => r.id === 'jib');
  assert.deepEqual(jib.k, ['R', 'F']); assert.equal(jib.pro, true, 'a Pro row'); assert.match(jib.v, /jib/); assert.match(jib.v, /gennaker/, 'R/F trim whichever headsail flies (round 2)');
  assert.ok(PRO.rows.includes(jib), 'in the Pro trim group');
  assert.ok(!PRO.rows.some((r) => /lead/.test(r.v)), 'no jib-lead row');
  assert.equal(keysToTrim(new Set(['KeyR']), { pro: true }).jib, 1); assert.equal(keysToTrim(new Set(['KeyF']), { pro: true }).jib, -1);
  assert.equal(keysToTrim(new Set(['KeyR']), { pro: false }).jib, 0, 'basic: R does nothing');
  assert.equal(keysToTrim(new Set(['KeyF']), { pro: false }).jib, 0, 'basic: F does nothing');
  assert.equal(keysToTrim(new Set(['KeyF']), { pro: true }).lead, 0, 'R/F never move the lead');
  assert.match(KEY_ROWS.find((r) => r.id === 'sheets').v, /both sails/);
  assert.deepEqual(keyAction({ code: 'Space' }), { tack: true });
  assert.ok(KEY_ROWS.every((r) => r.codes.length > 0), 'every key row is a key: the keyless ways are on the picture');
});

test('the picture carries the ways that have no key: the round key, NAV, the winches, the switches, the throttle', () => {
  assert.deepEqual(KEY_SCREEN.map((c) => c.id), ['assist', 'nav', 'winch', 'switches', 'lever']);
  assert.match(KEY_SCREEN.find((c) => c.id === 'switches').mouse, /SAILS · MOOR · ANCHOR · REEF/, 'the reef and the moor on screen (no K, no U)');
  assert.match(KEY_SCREEN.find((c) => c.id === 'winch').mouse, /jib's own winch/, 'the jib alone in basic: its winch');
  const menu = KEY_ROWS.find((r) => r.id === 'menu');
  assert.match(menu.g, /chart/, 'Esc: the menu and the chart are one screen (no N key)');
});

test('the page shows every row and its caps; Pro trim sits under Sails; no Mouse tab', () => {
  const html = keysPageHtml({ tessie: true });
  for (const r of KEY_ROWS) {
    assert.ok(html.includes(`data-row="${r.id}"`), `row ${r.id} on the page`);
    for (const k of r.k) assert.ok(html.includes(`data-k="${k}"`), `cap ${k} (${r.id})`);
  }
  assert.deepEqual([...html.matchAll(/role="tab"[^>]*data-tab="(\w+)"/g)].map((m) => m[1]), ['keys', 'tessie', 'screen']);
  assert.ok(PRO.rows.map((r) => r.k.join(' ')).includes('R F'), 'R F in the Pro trim group');
  assert.ok(!KEY_ROWS.some((r) => /^(hint|held|list|chase|wind|reef|wing|gybe|chart|fold|auto|log|vhf|sound|c-cam|c-photo|c-helm|c-back)$/.test(r.id)), 'the removed rows are gone');
});
