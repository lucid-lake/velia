// The Keys page (Menu › Keys, v2/ui/keysPage.js on v2/ui/keyMap.js): tabs Sail · Tessie · Glider · On screen. The picture's callouts name real
// controls and the committed stills (v2/assets/keys/, tools/keys-stills.mjs) still match the cockpit; every word lives once in the key
// map; the page carries no stray markup, no removed key and no key twice; a finger sees no caps. The page itself on the live game:
// v2/tests/pages/keysHelp.page.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEY_SCREEN, KEY_FLAT, KEY_MARK, KEY_TESSIE, KEY_GLIDER, ESSENTIAL_IDS, keyTable, rowById } from '../ui/keyMap.js';
import { GLIDER_KEYS } from '../living/gliderPlayer.js';
import { keysPageHtml, SHOTS } from '../ui/keysPage.js';
import { CONTROL_TIPS } from '../ui/controlTips.js';
import { FLAT_TARGETS } from '../ui/flat.js';
import { createWords } from '../../src/ui/words.js';
import { tessiePage, createTessieBounty } from '../ui/tessieLog.js';
import { CRAFT } from './helpers/craftFacts.mjs';
import { repoFiles } from '../../tests/helpers/repoFiles.mjs';
import { SETS } from '../sim/tessieBounty.js';

const V2 = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const expand = (h) => createWords().expand(h);   // as front.js does
const text = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();

test('every callout names a control the game has: a CONTROL_TIPS row or a selector on the cockpit, a FLAT_TARGETS id on a phone', () => {
  const tips = new Set(CONTROL_TIPS.map((r) => r.id));
  for (const c of KEY_SCREEN) {
    assert.ok(c.tip || c.sel, `callout ${c.n}: a tip or a selector`);
    for (const id of c.tip ?? []) assert.ok(tips.has(id), `callout ${c.n} names '${id}', not in CONTROL_TIPS`);
    if (c.sel) assert.match(c.sel, /^\.lk-helm /, `callout ${c.n}: a selector inside the helm station`);
  }
  for (const c of KEY_FLAT) for (const id of c.tip) assert.ok(FLAT_TARGETS[id], `phone callout ${c.n} names '${id}', not in FLAT_TARGETS`);
  assert.deepEqual(KEY_SCREEN.map((c) => c.n), [1, 2, 3, 4, 5, 6, 7]); assert.deepEqual(KEY_FLAT.map((c) => c.n), [1, 2, 3, 4, 5]);
  for (const c of [...KEY_SCREEN, ...KEY_FLAT]) assert.ok(['l', 'r', 't'].includes(c.side), `callout ${c.id}: a side for its dot`);
});

test('the manifest has one box per callout, none for a callout that is gone, each inside its still', () => {
  for (const [shot, cs] of [['desktop', KEY_SCREEN], ['phone', KEY_FLAT]]) {
    const b = SHOTS[shot]?.boxes ?? {};
    assert.deepEqual(Object.keys(b).sort(), cs.map((c) => c.id).sort(), `${shot}: the boxes are the callouts (node tools/keys-stills.mjs)`);
    for (const [id, [x, y, w, h]] of Object.entries(b)) assert.ok(x >= 0 && y >= 0 && w > 0 && h > 0 && x + w <= 1.0001 && y + h <= 1.0001, `${shot} ${id}: inside the still`);
    assert.equal(SHOTS[shot].size.length, 2);
  }
  for (const m of ['mark', 'markPhone']) { const [x, y] = SHOTS[m].at; assert.ok(x > 0 && x < 1 && y > 0 && y < 1, `${m}: the mark inside the inset`); }
});

test('the stills match the cockpit they were shot from', () => {
  const sha = createHash('sha256').update(readFileSync(join(V2, 'assets/cockpit/desktop.ckb.gz'))).digest('hex');
  assert.equal(SHOTS.bake['desktop.ckb.gz'], sha, 'the cockpit changed after the Keys stills: node tools/keys-stills.mjs');
  for (const f of ['cockpit.webp', 'mark.webp', 'phone.webp', 'mark-phone.webp']) {
    const n = statSync(join(V2, 'assets/keys', f)).size;
    assert.ok(n > 2000 && n < 100 * 1024, `${f}: ${n} bytes, under 100 kB`);
  }
});

test('one table: every key a callout shows, and every id the first-sail hints and the help panel will read, resolves', () => {
  for (const c of KEY_SCREEN) for (const id of [c.key, ...(c.also ?? [])].filter(Boolean)) assert.ok(rowById(id).k.length, `callout ${c.n}: key row ${id}`);
  // the readers: the first-sail hints (steer, main, tack), the keys panel (ui/keyHelp.js KEY_PANEL: menu, switch, the map's keys), the
  // cockpit's pills (nav, lead) and the Keys page's quiet line (the book's)
  for (const id of ['steer', 'main', 'jib', 'nav', 'lead', 'tack', 'menu', 'switch', 'map-move', 'map-zoom', 'book-page', 'book-tab', ...ESSENTIAL_IDS]) assert.ok(rowById(id), id);
  for (const id of ['gybe', 'sheets', 'points', 'neutral']) assert.throws(() => rowById(id), new RegExp(`no row '${id}'`));
});

test('no removed key on any tab, and no key twice on one tab', () => {
  const T = keyTable({ tessie: true, glider: true });
  const tabs = { sail: [...T.groups.flatMap((g) => g.rows), ...T.foot], tessie: [...T.tessie.rows, ...T.foot], glider: [...T.glider.rows, ...T.foot] };
  const GONE = ['KeyG', 'KeyK', 'KeyU', 'KeyL', 'KeyO', 'KeyV', 'Backquote', 'Slash', 'Digit0', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7'];
  for (const [name, rows] of Object.entries(tabs)) {
    const codes = rows.flatMap((r) => r.codes);
    for (const c of GONE) if (!(name === 'glider' && c === 'KeyG')) assert.ok(!codes.includes(c), `${name}: no ${c}`);   // G is the glider's smoke alone
    assert.deepEqual(codes.filter((c, i) => codes.indexOf(c) !== i), [], `${name}: each key once`);
  }
  assert.ok(tabs.glider.some((r) => r.id === 'g-smoke' && r.codes.join() === 'KeyG'), 'G: the glider\'s wingtip smoke');
  assert.match(tabs.glider.find((r) => r.id === 'g-smoke')?.g ?? '', /off until you turn it on/, 'G: the smoke off until the player turns it on, in a course too');
  assert.ok(tabs.sail.some((r) => r.codes.includes('KeyM')), 'M: the moor');
  assert.ok(tabs.sail.some((r) => r.id === 'nav' && r.codes.join() === 'KeyN'), 'N: NAV');
  assert.ok(!tabs.sail.some((r) => r.codes.includes('Digit1')), 'no 1 in Sail (1 is her dash)');
  for (const rows of Object.values(tabs)) assert.ok(rows.some((r) => r.id === 'help' && r.codes.join() === 'KeyH'), 'H: the keys panel, in the foot of both key tabs');
});

test('the rendered page: no markup inside an attribute, no glossary braces in the text, underlines only on the PRO trims\' words', () => {
  for (const o of [{ tessie: true }, { hand: 'touch' }, { bino: false }]) {
    const h = expand(keysPageHtml(o));
    for (const [, v] of h.matchAll(/="([^"]*)"/g)) assert.doesNotMatch(v, /[<>]/, `an attribute holds markup: ${v}`);
    assert.doesNotMatch(text(h), /[{}|]/, 'glossary markup left in the text');
    const terms = [...h.matchAll(/class="term"/g)].map((m) => m.index);
    const pro = h.indexOf('kpro-g'), end = h.indexOf('</section>', pro);
    for (const i of terms) assert.ok(i > pro && i < end, 'a glossed word outside the PRO group');
    if (o.hand !== 'touch') assert.equal(terms.length, 4, 'traveller, twist, backstay, jib lead');
  }
});

test('the PRO trims always show, under one PRO heading; no PRO tag; the notes worth keeping are quiet lines, never hover titles', () => {
  const h = keysPageHtml({});
  for (const id of ['trav', 'twist', 'backstay', 'lead']) assert.match(h, new RegExp(`data-group="pro">.*data-row="${id}"`), `${id} in the PRO group`);
  assert.match(h, /data-group="pro"><h3 class="kh">PRO<\/h3>/);
  assert.doesNotMatch(h, /kpro-tag|\stitle="/);
  const line = (id) => h.match(new RegExp(`data-row="${id}">.*?</div>`))?.[0] ?? '';
  assert.match(line('jib'), /class="kg">[^<]*gennaker/, 'the gennaker hold');
  assert.match(line('tack'), /class="kg">[^<]*again cancels/);
  assert.match(line('moor'), /class="kg">[^<]*crew/, 'what the crew does');
  for (const id of ['furl', 'steer', 'main', 'view', 'throttle', 'anchor', 'bino']) assert.doesNotMatch(line(id), /class="kg"/, `${id}: an obvious row has no line`);
});

test('a phone: its flat controls\' picture alone, no caps, its five controls and the double-tap; a tablet the desktop\'s page; one pull-in direction', () => {
  const phone = keysPageHtml({ hand: 'touch' });
  assert.doesNotMatch(phone, /class="caps|class="cap/); assert.doesNotMatch(phone, /role="tab"/); assert.match(text(phone), new RegExp(KEY_MARK.touch.slice(0, 20)));
  assert.equal((keysPageHtml({}).match(/class="kdot/g) ?? []).length, 7, 'a keyboard: seven');
  assert.equal((keysPageHtml({ bino: false }).match(/class="kdot/g) ?? []).length, 6, 'a finger-only tablet: the desktop\'s page, no binoculars dot (it has none)');
  assert.equal((phone.match(/class="kdot/g) ?? []).length, 5);
  assert.match(text(phone), /Drag down to pull in/);
  for (const h of [phone, keysPageHtml({})]) assert.doesNotMatch(text(h), /drag up to pull in/i, 'one drag direction');
  for (const c of KEY_FLAT) { assert.match(phone, new RegExp(`data-callout="${c.id}"`)); assert.doesNotMatch(c.touch, /wheel|winch|lever/i, `${c.id}: the phone's own controls`); }
  for (const c of KEY_SCREEN) assert.equal(c.touch, undefined, `${c.id}: no finger line for the cockpit (a tablet reads the desktop's)`);
  const desk = keysPageHtml({});
  assert.match(text(desk), new RegExp(KEY_MARK.mouse.slice(0, 20))); assert.match(desk, /class="caps"><span class="cap[^"]*" data-k="Space"/, 'a keyboard sees the round key\'s cap');
  assert.match(desk, /loading="lazy"/, 'the stills wait until On screen opens');
  // a finger on a tablet reads the desktop's page with a finger's words: tap, a fingertip, the double-tap; a desk never does
  const tab = text(keysPageHtml({ bino: false, finger: true }));
  assert.match(tab, /Refloat\. Tap it\./); assert.match(tab, new RegExp(KEY_MARK.touch.slice(0, 20))); assert.doesNotMatch(tab, /click/i, 'no click on a finger\'s tablet');
  assert.match(text(desk), /Refloat\. Click it\./); assert.doesNotMatch(text(desk), /Tap it/);
});

test('Tessie\'s Book line names her Book\'s tabs', () => {
  const views = tessiePage({ bounty: createTessieBounty({}), facts: CRAFT }).views();
  const sets = new Set([...SETS.map((s) => s.id), 'hunts']);   // the hunts are a page of the Bounty tab
  const names = [...new Set(views.map((v) => (sets.has(v.id) ? 'bounty' : v.id[0].toUpperCase() + v.id.slice(1))))];
  assert.equal(KEY_TESSIE.book, `Her dials open her Book: ${names.join(', ')}.`);
});

test('v2 no longer reads v1\'s keys sheet', () => {
  const hits = repoFiles([V2], { match: /\.m?js$/ }).filter((f) => /from ['"][^'"]*src\/ui\/keysContent\.js['"]|import\(['"][^'"]*keysContent/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(hits.map((f) => f.slice(V2.length + 1)), []);
});

test('the glider\'s tab: its keys (bank, dive and climb, the way down, view, smoke, try again) and T where it is playable, first when it is played; a finger\'s and a pad\'s way beside them', () => {
  for (const r of KEY_GLIDER.rows) for (const c of r.codes) assert.ok(GLIDER_KEYS.has(c), `${r.id} ${c}: a key the glider takes`);
  assert.deepEqual(KEY_GLIDER.rows.map((r) => `${r.k.join(' ')} ${r.v}`), ['A D bank', 'W S dive, climb', 'Space come down', 'C next camera', 'G wingtip smoke', 'R try again']);
  assert.match(rowById('g-pitch').g, /dive buys speed.*S flares/);
  assert.match(rowById('g-brake').g, /airbrakes.*drogue.*big ears/);
  const off = keysPageHtml({ tessie: true });
  assert.ok(!/tab-keys-glider/.test(off) && !/data-row="g-/.test(off), 'no tab where it is not playable');
  assert.deepEqual(keyTable({ glider: true }).foot.map((r) => r.id), ['menu', 'help', 'switch'], 'T in the foot where only the glider is playable');
  const on = keysPageHtml({ tessie: true, glider: true });
  assert.match(on, /id="tab-keys-glider"[^>]*>Glider</);
  for (const id of ['g-bank', 'g-pitch', 'g-brake', 'g-view', 'g-smoke', 'g-again']) assert.match(on, new RegExp(`data-row="${id}"`));
  assert.ok(/aria-selected="true" data-tab="keys"/.test(on), 'Sail first on the boat');
  const flying = keysPageHtml({ tessie: true, glider: true, played: 'glider' });
  assert.ok(/aria-selected="true" data-tab="glider"/.test(flying) && /data-tp="glider">/.test(flying), 'the glider\'s tab first while it is flown');
  assert.ok(/aria-selected="true" data-tab="tessie"/.test(keysPageHtml({ tessie: true, glider: true, played: 'tessie' })), 'hers first as her');
  assert.ok(!/data-hand="touch"/.test(on) && /data-hand="gamepad"/.test(on), 'a mouse hand: the pad\'s line, no touch line');
  assert.ok(/data-hand="touch"[^]*right half[^]*second finger comes down/.test(keysPageHtml({ glider: true, finger: true })), 'a finger: the flying finger\'s line, the second finger\'s drop');
});
