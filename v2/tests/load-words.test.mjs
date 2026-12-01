// The loading page's words and hold (v2/ui/loadWords.js; owner, 2026-11-21): the hold lifts only when the
// card's layout is there and every line of a phone's advice has had its turn; the advice's words fit a sideways phone; a phone gets it by
// the profile. On a phone the advice lines take the stage caption's own place, in turns, and no stage caption shows there (never a
// plate over the bar); a desktop keeps its captions.
// No lake fact under the stage caption (2026-11-24): the facts are the chart's (v2/tests/chart-fact.test.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { holdDone, adviceLines, installLoadWords, ADVICE, ADVICE_MIN_MS, FADE_MS, HOLD_MAX_MS, HOLD_LINE } from '../ui/loadWords.js';
import { installDom, shellBody } from '../../tests/helpers/dom-card.mjs';

test('the hold: lifts once the map card is set (or none will come), never before every advice line stood ADVICE_MIN_MS, always by HOLD_MAX_MS', () => {
  assert.equal(holdDone({ mapSet: false, homeAt: 0, now: 1000 }), false, 'no layout yet: the old card stays hidden');
  assert.equal(holdDone({ mapSet: true, homeAt: 0, now: 1000 }), true, 'the panel or the phone card is there');
  assert.equal(holdDone({ mapSet: false, waitMap: false, homeAt: 0, now: 0 }), true, '?livechart=0: no map comes, no hold');
  assert.equal(holdDone({ mapSet: true, adviceAt: 0, lines: 2, now: 2 * ADVICE_MIN_MS - 1, homeAt: 0 }), false, 'a fast phone load: the second line gets its turn too');
  assert.equal(holdDone({ mapSet: true, adviceAt: 0, lines: 2, now: 2 * ADVICE_MIN_MS, homeAt: 0 }), true);
  assert.equal(holdDone({ mapSet: true, adviceAt: 0, lines: 1, now: ADVICE_MIN_MS, homeAt: 0 }), true, 'the Home Screen app: one line');
    assert.equal(holdDone({ mapSet: false, adviceAt: 0, lines: 2, homeAt: 100, now: 100 + HOLD_MAX_MS }), true, 'a map that never comes never keeps the card away');
});

test('the words: the advice names the Home Screen and a computer (the app: the computer alone), each line 60 characters or fewer', () => {
  assert.match(adviceLines().join(' '), /Home Screen/); assert.match(adviceLines().join(' '), /computer/);
  assert.doesNotMatch(adviceLines({ standalone: true }).join(' '), /Home Screen/); assert.match(adviceLines({ standalone: true }).join(' '), /computer/);
  for (const l of [...ADVICE.tab, ...ADVICE.app, HOLD_LINE]) assert.ok(l.length <= 60, `${l} (${l.length})`);
  assert.doesNotMatch([...ADVICE.tab, ...ADVICE.app, HOLD_LINE].join(' '), /Calm|steady horizon|Lakeshore/);
});

// the shell with the words installed on a mocked clock (setTimeout and Date: the words' clock reads Date here)
function shell(t, { phone = true, standalone = false, reducedMotion = false } = {}) {
  t.mock.timers.reset(); t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: 0 });
  installDom({ body: shellBody(new URL('../', import.meta.url)) });
  const root = document.getElementById('lk-load'); root.dataset.state = 'company';
  const say = root.querySelector('.lk-psay');
  const ps = () => [...root.querySelectorAll('.lk-prog p')].map((p) => p.className.replace(/\s*\boff\b/, ''));
  const before = ps();
  const w = installLoadWords({ root, phone, waitMap: true, standalone: () => standalone, reducedMotion,
    clock: { set: (f, ms) => setTimeout(f, ms), clear: (x) => clearTimeout(x), now: () => Date.now() } });
  let at = 0;
  const to = (ms) => { while (at < ms) { const d = Math.min(10, ms - at); t.mock.timers.tick(d); at += d; } };   // small steps: a timer set inside a tick runs in a later one
  return { root, say, w, to, before, ps, text: () => say.textContent, off: () => say.classList.contains('off') };
}

test('a desktop: the stage caption alone, never lent, no advice and no new element under the bar', (t) => {
  const s = shell(t, { phone: false });
  const cap = s.text();
  for (const ms of [FADE_MS + 1, ADVICE_MIN_MS + FADE_MS, 30000]) {
    s.to(ms);
    assert.equal(s.text(), cap, `${ms} ms: the caption`); assert.equal(s.say.dataset.lent, undefined);
    assert.equal(s.w.state().advice, null);
  }
  assert.deepEqual(s.ps(), s.before, 'nothing added under the bar');
  s.w.dispose();
});

test('a phone: the advice first (Add to Home Screen, then a computer, about 3 s each, once), then the stage caption\'s own lines', (t) => {
  const s = shell(t);
  s.say.dataset.cap = 'The shaders · 12/29 compiled';   // the newest stage line, waiting while the slot is lent (ui/loading.js)
  assert.equal(s.text(), ADVICE.tab[0], 'from the first line: the advice');
  assert.equal(document.documentElement.dataset.lkWords, 'phone', 'the slot may show now (the shell hides it on a touch screen until the words are there)');
  const seq = [];
  for (let k = 0; k < 2; k++) {
    const t0 = k * ADVICE_MIN_MS;
    s.to(t0 + FADE_MS + 60); seq.push(s.text()); assert.ok(!s.off(), `${t0} ms: faded back in (${s.say.className})`);
    s.to(t0 + ADVICE_MIN_MS - 1); assert.equal(s.text(), seq.at(-1), `${t0} ms: the line stands its turn`);
  }
  assert.deepEqual(seq, [0, 1].map((i) => ADVICE.tab[i]));
  s.to(2 * ADVICE_MIN_MS + 20); assert.ok(s.off(), 'each swap is the caption\'s own fade');
  s.to(2 * ADVICE_MIN_MS + FADE_MS + 60);
  assert.equal(s.text(), 'The shaders · 12/29 compiled', 'then the load\'s real work'); assert.equal(s.say.dataset.lent, undefined, 'the slot given back');
  s.to(30000); assert.equal(s.text(), 'The shaders · 12/29 compiled', 'the advice does not come round again');
  assert.deepEqual(s.ps(), s.before, 'no plate: the same lines under the bar as the shell has');
  s.w.dispose();
});

test('the Home Screen app: the computer line alone, never the Home Screen line, then the stage caption', (t) => {
  const s = shell(t, { standalone: true });
  s.say.dataset.cap = 'The boat · hull, sails and crew';
  const seen = new Set();
  for (let ms = 0; ms <= 30000; ms += 100) { s.to(ms); seen.add(s.text()); }
  assert.deepEqual([...seen], [ADVICE.app[0], 'The boat · hull, sails and crew']);
  s.w.dispose();
});

test('a stage caption on a phone waits in data-cap while the advice stands, and takes the slot after it', (t) => {
  const s = shell(t, { reducedMotion: true });
  s.say.dataset.cap = 'The game engine · downloading';   // src/ui/loading.js line() while the slot is lent (tests/loading.test.mjs)
  for (let ms = 0; ms < 2 * ADVICE_MIN_MS; ms += 250) { s.to(ms); assert.ok(ADVICE.tab.includes(s.text()), `${ms} ms: ${s.text()}`); }
  s.say.dataset.cap = 'Your GPU · Apple metal 3';   // a newer line meanwhile: the newest comes back
  s.to(2 * ADVICE_MIN_MS + 20);
  assert.equal(s.text(), 'Your GPU · Apple metal 3'); assert.equal(s.say.dataset.lent, undefined);
  s.w.dispose();
});

test('the hold on a fast phone load: the card waits until both lines had their turn; the hold line never takes the slot', async (t) => {
  const s = shell(t, { reducedMotion: true });
  s.to(1000); s.root.dataset.state = 'home'; document.documentElement.dataset.mapCard = '1';
  await Promise.resolve(); s.w.check();
  assert.equal(s.w.state().held, true, 'the map is there, the second line not yet');
  assert.equal(s.text(), ADVICE.tab[0], 'no hold line on a phone');
  s.to(ADVICE_MIN_MS + 1); assert.equal(s.text(), ADVICE.tab[1]);
  assert.equal(s.w.state().held, true);
  s.to(2 * ADVICE_MIN_MS + 60);
  assert.equal(s.w.state().held, false, 'lifted once both lines stood their time'); assert.equal(s.w.why, 'ready');
  s.to(2 * ADVICE_MIN_MS + 1000);
  assert.equal(s.w.state().done, true); assert.equal(s.say.dataset.lent, undefined, 'disposed: the slot given back');
  delete document.documentElement.dataset.mapCard;
});

test('the hold on a desktop: the hold line in the caption\'s place, lifted with the map', async (t) => {
  const s = shell(t, { phone: false });
  s.to(1000); s.root.dataset.state = 'home';
  await Promise.resolve(); s.w.check();
  assert.equal(s.text(), HOLD_LINE); assert.equal(s.w.state().held, true);
  document.documentElement.dataset.mapCard = '1'; s.w.check();
  assert.equal(s.w.state().held, false);
  s.w.dispose(); delete document.documentElement.dataset.mapCard;
});

test('the line under the stage caption: no lake fact on a desktop or a phone', (t) => {
  for (const phone of [false, true]) {
    const s = shell(t, { phone });
    s.to(12000);
    assert.deepEqual(s.ps(), s.before, `${phone ? 'phone' : 'desktop'}: nothing but the shell's lines (${s.ps()})`);
    assert.equal('fact' in s.w.state(), false, 'no fact in the words\' state');
    s.w.dispose();
  }
});

// the policy (loadPhoneAdvice: a phone only, by the profile's form) is in features.test.mjs's six-device table, beside phoneCard
