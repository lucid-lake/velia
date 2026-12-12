// The boot's critical fetches (v2/engine/bootFetch.js): a network drop, a 5xx or a try with no answer gets bounded retries with
// backoff; a 404 fails at once; the last error names the retries, and load_fail's err carries them (engine/bootFail.js); the
// loading caption's quiet line stands only while a retry runs past BOOT_SLOW_MS (v2/ui/loadLines.js).
// The page half is v2/tests/pages/bootFetch.page.mjs (the manifests on the real page).
import test from 'node:test';
import assert from 'node:assert/strict';
import { bootFetch, fetchManifests, BOOT_RETRY_MS } from '../engine/bootFetch.js';
import { fail } from '../engine/bootFail.js';
import { lineFor, NET_WAIT_LINE } from '../ui/loadLines.js';

const ok = (body) => ({ ok: true, status: 200, text: async () => body });
const status = (s) => ({ ok: false, status: s, text: async () => '' });
const drop = () => { throw new TypeError('Failed to fetch'); };
// a fetch that answers from a script of outcomes (a function throws or returns a response), counting its calls
function scripted(...steps) {
  const f = async (url, opts) => { const s = steps[Math.min(f.calls++, steps.length - 1)]; return s(opts); };
  f.calls = 0;
  return f;
}
const waits = () => { const w = []; const wait = async (ms) => { w.push(ms); }; return { w, wait }; };
const read = (r) => r.text();

test('a fetch that drops twice, then answers: the boot goes on, after two backed-off waits', async () => {
  const f = scripted(drop, drop, () => ok('{"y0":1}'));
  const { w, wait } = waits();
  assert.equal(await bootFetch('/terrain/tahoe.json', read, { fetchFn: f, wait }), '{"y0":1}');
  assert.equal(f.calls, 3);
  assert.deepEqual(w, BOOT_RETRY_MS.slice(0, 2));
  assert.ok(w[1] > w[0], 'each wait longer than the last');
});

test('a 5xx, a try with no answer and a body cut off mid-read are retried too', async () => {
  const { wait } = waits();
  const f5 = scripted(() => status(503), () => ok('a'));
  assert.equal(await bootFetch('/x', read, { fetchFn: f5, wait }), 'a');
  assert.equal(f5.calls, 2);
  // no answer: the try's signal aborts it at tryMs, then the next try answers
  const hang = (opts) => new Promise((_, no) => opts.signal.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError'))));
  const ft = scripted(hang, () => ok('b'));
  assert.equal(await bootFetch('/x', read, { fetchFn: ft, wait, tryMs: 20 }), 'b');
  assert.equal(ft.calls, 2);
  const cut = { ok: true, status: 200, text: async () => { throw new TypeError('network error'); } };
  const fc = scripted(() => cut, () => ok('c'));
  assert.equal(await bootFetch('/x', read, { fetchFn: fc, wait }), 'c');
  assert.equal(fc.calls, 2);
});

test('a fetch that always drops: every retry spent, then load_fail with the retry count in its err', async () => {
  const f = scripted(drop);
  const { w, wait } = waits();
  const e = await bootFetch('/terrain/tahoe.json', read, { label: 'terrain manifest tahoe.json', fetchFn: f, wait }).then(() => null, (x) => x);
  assert.equal(f.calls, BOOT_RETRY_MS.length + 1, 'bounded: the first try and each retry');
  assert.deepEqual(w, [...BOOT_RETRY_MS]);
  assert.equal(e.name, 'TypeError');
  assert.equal(e.message, `terrain manifest tahoe.json: Failed to fetch (${BOOT_RETRY_MS.length} retries)`);
  const sent = [];
  fail({ stage: 'start:manifests', kind: 'error', err: e }, { send: (n, p) => sent.push([n, p]), probe: null, ms: 7700 });
  assert.equal(sent.length, 1);
  assert.equal(sent[0][0], 'load_fail');
  assert.equal(sent[0][1].stage, 'start:manifests');
  assert.equal(sent[0][1].err, `TypeError: terrain manifest tahoe.json: Failed to fetch (${BOOT_RETRY_MS.length} retries)`);
  // a try that never answers is given up each time and counted the same way
  const hang = (opts) => new Promise((_, no) => opts.signal.addEventListener('abort', () => no(new DOMException('aborted', 'AbortError'))));
  const t = await bootFetch('/x', read, { label: 'm', fetchFn: scripted(hang), wait, tryMs: 10 }).then(() => null, (x) => x);
  assert.equal(t.name, 'TimeoutError');
  assert.match(t.message, /^m: no answer in 0 s \(3 retries\)$/);
});

test('a 404 (or any 4xx) fails fast: one try, no wait, no retry count', async () => {
  for (const s of [404, 403]) {
    const f = scripted(() => status(s));
    const { w, wait } = waits();
    const e = await bootFetch('/terrain/tahoe.json', read, { label: 'terrain manifest tahoe.json', fetchFn: f, wait }).then(() => null, (x) => x);
    assert.equal(f.calls, 1, `${s}: one try`);
    assert.deepEqual(w, []);
    assert.equal(e.message, `terrain manifest tahoe.json: ${s}`);
  }
  const bad = scripted(() => ok('not json'));
  await assert.rejects(bootFetch('/x', (r) => r.text().then(JSON.parse), { fetchFn: bad, wait: async () => {} }), SyntaxError);
  assert.equal(bad.calls, 1, 'a broken file is not tried again');
});

test('the quiet line: only once retries run past slowMs, gone when the fetch settles; never on a fast success or a fast fail', async () => {
  const seen = [];
  const onSlow = (on) => seen.push(on);
  const real = (ms) => new Promise((r) => setTimeout(r, ms));
  const f = scripted(drop, drop, () => ok('x'));
  assert.equal(await bootFetch('/x', read, { fetchFn: f, delays: [10, 60], slowMs: 30, onSlow, wait: real }), 'x');
  assert.deepEqual(seen, [true, false]);
  seen.length = 0;
  await bootFetch('/x', read, { fetchFn: scripted(drop, () => ok('y')), delays: [5], slowMs: 200, onSlow, wait: real });
  await bootFetch('/x', read, { fetchFn: scripted(() => status(404)), slowMs: 0, onSlow, wait: real }).catch(() => {});
  await real(220);
  assert.deepEqual(seen, [], 'a retry that lands quickly and a 404 say nothing');
  // the caption: the quiet line while it stands, the stage's own line after
  assert.equal(lineFor('gpu', { netWait: { on: true } }), NET_WAIT_LINE);
  assert.notEqual(lineFor('gpu', { netWait: { on: false } }), NET_WAIT_LINE);
  assert.match(NET_WAIT_LINE, /^The \w+ · /);
});

test('the manifests: both parsed with their lengths; the quiet line stands while either retries, down once both have landed', async () => {
  const real = (ms) => new Promise((r) => setTimeout(r, ms));
  const a = scripted(drop, drop, () => ok('{"a":1}')), b = scripted(drop, drop, drop, () => ok('{"b":22}'));
  const fetchFn = (url, opts) => (String(url).endsWith('/full.json') ? a(url, opts) : b(url, opts));
  const told = [];
  const tell = (k, v) => told.push([k, v.on]);
  const got = await fetchManifests(['full.json', 'phone.json'], 'http://x.invalid/terrain/', { tell, fetchFn, delays: [10, 60, 80], slowMs: 30, wait: real });
  assert.deepEqual(got, [[{ a: 1 }, 7], [{ b: 22 }, 8]]);
  assert.deepEqual(told, [['netWait', true], ['netWait', true], ['netWait', true], ['netWait', false]], 'on with the first, still on when one lands, off with the last');
});

