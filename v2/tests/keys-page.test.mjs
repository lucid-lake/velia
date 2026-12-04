// The Keys page (Menu › Keys, v2/ui/keysPage.js on v2/ui/keyMap.js): tabs Sail · Tessie · On screen. The picture's callouts name real
// controls and the committed stills (v2/assets/keys/, tools/keys-stills.mjs) still match the cockpit; every word lives once in the key
// map; the page carries no stray markup, no removed key and no key twice; a finger sees no caps. The page itself on the live game:
// v2/tests/pages/keysHelp.page.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEY_SCREEN, KEY_FLAT, KEY_MARK, KEY_TESSIE, ESSENTIAL_IDS, keyTable, rowById } from '../ui/keyMap.js';
import { keysPageHtml, SHOTS } from '../ui/keysPage.js';
import { CONTROL_TIPS } from '../ui/controlTips.js';
import { FLAT_TARGETS } from '../ui/flat.js';
import { createWords } from '../../src/ui/words.js';
import { tessiePage, createTessieBounty } from '../ui/tessieLog.js';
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
  assert.deepEqual(KEY_SCREEN.map((c) => c.n), [1, 2, 3, 4, 5]); assert.deepEqual(KEY_FLAT.map((c) => c.n), [1, 2, 3, 4]);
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
  // the readers: the first-sail hints (steer, sheets, nav, tack), the keys panel (ui/keyHelp.js KEY_PANEL: menu, switch, the map's keys) and the Keys page's quiet line (the book's)
  for (const id of ['steer', 'sheets', 'nav', 'tack', 'menu', 'switch', 'map-move', 'map-zoom', 'book-page', 'book-tab', ...ESSENTIAL_IDS]) assert.ok(rowById(id), id);
  assert.throws(() => rowById('gybe'), /no row 'gybe'/);
});

test('no removed key on any tab, and no key twice on one tab (Shift+C apart from C)', () => {
  const T = keyTable({ tessie: true });
  const tabs = { sail: [...T.groups.flatMap((g) => g.rows), ...T.foot], tessie: [...T.tessie.rows, ...T.foot] };
  const GONE = ['KeyG', 'KeyN', 'KeyK', 'KeyU', 'KeyL', 'KeyO', 'KeyV', 'Backquote', 'Slash', 'Digit6', 'Digit7'];
  for (const [name, rows] of Object.entries(tabs)) {
    const codes = rows.flatMap((r) => r.codes);
    for (const c of GONE) assert.ok(!codes.includes(c), `${name}: no ${c}`);
    assert.deepEqual(codes.filter((c, i) => codes.indexOf(c) !== i), [], `${name}: each key once`);
  }
  assert.ok(tabs.sail.some((r) => r.codes.includes('KeyM')), 'M: the moor');
  for (const rows of Object.values(tabs)) assert.ok(rows.some((r) => r.id === 'help' && r.codes.join() === 'KeyH'), 'H: the keys panel, in the foot of both key tabs');
});

test('the rendered page: no markup inside an attribute, no glossary braces in the text, underlines only on the Pro words', () => {
  for (const o of [{ tessie: true }, { tessie: true, pro: true, mode: 'cruise' }, { hand: 'touch' }, { hand: 'touch', layout: 'flat' }]) {
    const h = expand(keysPageHtml(o));
    for (const [, v] of h.matchAll(/="([^"]*)"/g)) assert.doesNotMatch(v, /[<>]/, `an attribute holds markup: ${v}`);
    assert.doesNotMatch(text(h), /[{}|]/, 'glossary markup left in the text');
    const terms = [...h.matchAll(/class="term"/g)].map((m) => m.index);
    const pro = h.indexOf('kpro-g'), end = h.indexOf('</section>', pro);
    for (const i of terms) assert.ok(i > pro && i < end, 'a glossed word outside the Pro trim group');
    if (o.hand !== 'touch') assert.equal(terms.length, 3, 'traveller, twist, backstay');
  }
  assert.match(keysPageHtml({ mode: 'cruise' }), /title="Auto, Cinematic, Chase, Helm, Action in turn"/, 'Cruise\'s cameras on the camera row');
  assert.match(keysPageHtml({}), /title="Chase, Helm, Action in turn"/);
});

test('the Pro rows always show; the PRO tag is lit only while Pro is on', () => {
  for (const pro of [false, true]) {
    const h = keysPageHtml({ pro });
    for (const id of ['jib', 'trav', 'twist', 'backstay']) assert.match(h, new RegExp(`data-row="${id}"`), `${id} with pro ${pro}`);
    assert.equal(/kpro-tag lit/.test(h), pro);
  }
});

test('a finger: the picture alone, no caps; a phone its four flat controls and the double-tap', () => {
  const ipad = keysPageHtml({ hand: 'touch', layout: 'cockpit' }), phone = keysPageHtml({ hand: 'touch', layout: 'flat' });
  for (const h of [ipad, phone]) { assert.doesNotMatch(h, /class="caps|class="cap/); assert.doesNotMatch(h, /role="tab"/); assert.match(text(h), new RegExp(KEY_MARK.touch.slice(0, 20))); }
  assert.equal((ipad.match(/class="kdot/g) ?? []).length, 5); assert.match(text(ipad), /Slide it\./);
  assert.equal((phone.match(/class="kdot/g) ?? []).length, 4);
  for (const c of KEY_FLAT) { assert.match(phone, new RegExp(`data-callout="${c.id}"`)); assert.doesNotMatch(c.touch, /wheel|winch|lever/i, `${c.id}: the phone's own controls`); }
  const desk = keysPageHtml({});
  assert.match(text(desk), new RegExp(KEY_MARK.mouse.slice(0, 20))); assert.match(desk, /class="caps"><span class="cap[^"]*" data-k="Space"/, 'a keyboard sees the round key\'s cap');
  assert.match(desk, /loading="lazy"/, 'the stills wait until On screen opens');
});

test('Tessie\'s Book line names her Book\'s tabs', () => {
  const views = tessiePage({ bounty: createTessieBounty({}) }).views();
  const sets = new Set(SETS.map((s) => s.id));
  const names = [...new Set(views.map((v) => (sets.has(v.id) ? 'bounty' : v.id[0].toUpperCase() + v.id.slice(1))))];
  assert.equal(KEY_TESSIE.book, `Her dials open her Book: ${names.join(', ')}.`);
});

test('v2 no longer reads v1\'s keys sheet', () => {
  const files = (d) => readdirSync(d).flatMap((n) => { const p = join(d, n); return statSync(p).isDirectory() ? (n === 'node_modules' ? [] : files(p)) : /\.m?js$/.test(p) ? [p] : []; });
  const hits = files(V2).filter((f) => /from ['"][^'"]*src\/ui\/keysContent\.js['"]|import\(['"][^'"]*keysContent/.test(readFileSync(f, 'utf8')));
  assert.deepEqual(hits.map((f) => f.slice(V2.length + 1)), []);
});
