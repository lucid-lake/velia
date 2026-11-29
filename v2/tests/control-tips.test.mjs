// The cockpit's pills from one table (v2/ui/controlTips.js): every row's key comes from the keys table (v2/ui/keyMap.js KEY_ROWS, a
// row the keyboard acts on), the pill reads "Name · K" or the name alone, a "(K)" in a label never wins over the table, a control that
// mounts later is picked up, a mouse's hover shows it after the tip's 120 ms, and a finger's long-press stays only on the rows that
// had one. The page: v2/tests/pages/controlTips.page.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { installDom } from '../../tests/helpers/dom-cascade.mjs';
import { CONTROL_TIPS, keyText, tipFor, liveName, mountControlTips } from '../ui/controlTips.js';
import { KEY_ROWS } from '../ui/keyMap.js';
import { createTips } from '../../src/ui/tips.js';
import { NAME_TAG } from '../../src/ui/nameTag.js';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ptr = (b, type, pointerType) => b.dispatchEvent(new PointerEvent(type, { pointerType, bubbles: true }));

test('every row names a key the keyboard has, or none; ids are unique; every row has a name', () => {
  const ids = CONTROL_TIPS.map((r) => r.id);
  assert.equal(new Set(ids).size, ids.length, 'unique ids');
  for (const r of CONTROL_TIPS) {
    assert.ok(r.sel && (r.live || r.name), `${r.id}: a selector and a name (or live)`);
    if (r.key == null) continue;
    const k = KEY_ROWS.find((x) => x.id === r.key);
    assert.ok(k, `${r.id}: key row '${r.key}' is in KEY_ROWS`);
    assert.ok(k.codes.length > 0, `${r.id}: key row '${r.key}' is a real key (codes)`);
  }
  for (const id of ['reef', 'binoculars', 'sails', 'anchor', 'engine', 'throttle']) assert.ok(ids.includes(id), `a row for ${id}`);
});

test('the pill text: the keys table\'s caps, the live label without its "(K)", the name alone when keyless', () => {
  assert.equal(keyText('bino'), 'B');
  assert.equal(keyText('trav'), 'Q / E');
  assert.equal(keyText(null), '');
  assert.throws(() => keyText('no-such-row'), /no key row/);
  const fake = { getAttribute: (n) => (n === 'aria-label' ? 'reef: one in' : null) };
  assert.equal(liveName(fake), 'Reef: one in');
  assert.equal(tipFor({ live: true, key: null }, fake), 'Reef: one in');
  assert.equal(tipFor({ name: 'Binoculars', key: 'bino' }, null), 'Binoculars · B');
  const rows = [{ id: 'x', k: ['Z'], codes: ['KeyZ'] }];
  assert.equal(tipFor({ name: 'Thing', key: 'x' }, null, rows), 'Thing · Z', 'read from the table it is given: a key change moves the pill');
});

test('mounted: a hover names each control from the table; a later control is picked up; long-press only where held', async () => {
  const dom = installDom();
  try {
    document.body.innerHTML = '<div class="lk-cp" data-form="cockpit"><button class="c" data-id="reef" aria-label="reef: none"><span class="w">REEF</span></button>'
      + '<div class="c" data-id="sails" aria-label="sails up / down (K)"><span class="w">SAILS</span></div></div>'
      + '<div class="lk-pro"><button class="c" data-id="binoculars" aria-label="binoculars (B)" title="Binoculars"></button></div>';
    const tips = createTips();
    const ct = mountControlTips({ tips });
    const reef = document.querySelector('[data-id=reef]'), sails = document.querySelector('[data-id=sails]'), bino = document.querySelector('[data-id=binoculars]');
    for (const [el, text] of [[reef, 'Reef: none'], [sails, 'Sails up / down · Y'], [bino, 'Binoculars · B']]) {
      ptr(el, 'pointerenter', 'mouse'); await sleep(NAME_TAG.hoverMs + 40);
      assert.equal(tips.text, text, `the hover pill on ${el.dataset.id}`);
      ptr(el, 'pointerleave', 'mouse');
    }
    assert.equal(bino.hasAttribute('title'), false, 'no browser title');
    // a control mounted later (the throttle lever) gets its pill on the next scan
    document.body.insertAdjacentHTML('beforeend', '<div class="lk-thr"><div class="lv" role="slider" aria-label="Throttle"></div></div>');
    ct.update(1);
    const lv = document.querySelector('.lk-thr .lv');
    ptr(lv, 'pointerenter', 'mouse'); await sleep(NAME_TAG.hoverMs + 40);
    assert.equal(tips.text, `Throttle · ${keyText('throttle')}`);
    ptr(lv, 'pointerleave', 'mouse');
    // a finger: REEF keeps its long-press (the name, no key), the lever has none
    ptr(reef, 'pointerdown', 'touch'); await sleep(NAME_TAG.holdMs + 40);
    assert.equal(tips.text, 'Reef: none', 'a long-press on REEF names it');
    ptr(reef, 'pointerup', 'touch'); tips.hide();
    ptr(lv, 'pointerdown', 'touch'); await sleep(NAME_TAG.holdMs + 40);
    assert.equal(tips.shown, false, 'no long-press tag on the lever');
    ptr(lv, 'pointerup', 'touch');
    tips.dispose();
  } finally { dom.uninstall(); }
});
