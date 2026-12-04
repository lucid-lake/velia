// The coarse browser family and page on the play counts: reporting only. Each family, bots, the userAgentData path, unknown -> other,
// the server whitelist, and a guard that only the metrics module imports the helper (no game code may branch on it).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { browserFamily, pageOf, BROWSERS } from '../src/browserFamily.js';
import { createMetrics } from '../src/metrics.js';
import { pointOf, browserLabel, pageLabel, handle } from '../functions/api/e.js';

const UA = {
  chrome: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
  edge: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36 Edg/130.0.0.0',
  safari: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15',
  iosSafari: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  iosChrome: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/130.0.0.0 Mobile/15E148 Safari/604.1',
  firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:132.0) Gecko/20100101 Firefox/132.0',
  samsung: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/25.0 Chrome/121.0.0.0 Mobile Safari/537.36',
};

test('each family from the user agent', () => {
  assert.equal(browserFamily({ userAgent: UA.chrome }), 'chrome');
  assert.equal(browserFamily({ userAgent: UA.edge }), 'edge');
  assert.equal(browserFamily({ userAgent: UA.safari }), 'safari');
  assert.equal(browserFamily({ userAgent: UA.iosSafari }), 'safari');
  assert.equal(browserFamily({ userAgent: UA.iosChrome }), 'chrome');
  assert.equal(browserFamily({ userAgent: UA.firefox }), 'firefox');
  assert.equal(browserFamily({ userAgent: UA.samsung }), 'samsung');
});
test('bots and previews', () => {
  for (const ua of ['Googlebot/2.1', 'Mozilla/5.0 (compatible; bingbot/2.0)', 'facebookexternalhit/1.1', 'Slackbot-LinkExpanding 1.0', 'Discordbot/2.0', 'Twitterbot/1.0', 'WhatsApp/2.23', 'Mozilla/5.0 HeadlessChrome/130.0', 'SomeSpider', 'LinkPreview/1.0', 'x crawler']) {
    assert.equal(browserFamily({ userAgent: ua }), 'bot', ua);
  }
  assert.equal(browserFamily({ userAgent: UA.chrome, userAgentData: { brands: [{ brand: 'HeadlessChrome', version: '130' }] } }), 'bot');
});
test('userAgentData brands win over the user agent', () => {
  const b = (...names) => ({ userAgent: UA.chrome, userAgentData: { brands: names.map((brand) => ({ brand, version: '1' })) } });
  assert.equal(browserFamily(b('Not A;Brand', 'Chromium', 'Google Chrome')), 'chrome');
  assert.equal(browserFamily(b('Not A;Brand', 'Chromium', 'Microsoft Edge')), 'edge');
  assert.equal(browserFamily(b('Chromium', 'Samsung Internet')), 'samsung');
  assert.equal(browserFamily({ userAgent: '', userAgentData: { brands: [{ brand: 'Chromium', version: '1' }] } }), 'chrome');
});
test('unknown is other, and it never throws', () => {
  for (const n of [undefined, null, {}, { userAgent: '' }, { userAgent: 'Lynx/2.9' }, { userAgent: 42 }, { get userAgent() { throw new Error('x'); } }]) assert.equal(browserFamily(n), 'other');
  assert.ok(BROWSERS.includes('other') && BROWSERS.includes('bot'));
});
test('the page: classic under /classic/, else v2', () => {
  assert.equal(pageOf('/classic/'), 'classic'); assert.equal(pageOf('/classic'), 'classic'); assert.equal(pageOf('/classic/index.html'), 'classic');
  assert.equal(pageOf('/'), 'v2'); assert.equal(pageOf('/classics'), 'v2'); assert.equal(pageOf(undefined), 'v2');
});
test('the metrics core adds browser and page to every event, js_error included; a caller cannot set them', () => {
  const sent = [];
  const m = createMetrics({ env: { search: '', hostname: 'velia.lucidlakelabs.com', browser: 'firefox', page: 'classic' }, send: (u, b) => sent.push(b), setTimer: () => 1, clearTimer: () => {} });
  m.track('load_fail', { why: 'left', browser: 'chrome' }); m.track('js_error', { msg: 'x', page: 'v2' }); m.track('session_start', { mode: 'sail' }); m.flush();
  for (const e of sent.flatMap((b) => JSON.parse(b).e)) { assert.equal(e.p.browser, 'firefox', e.n); assert.equal(e.p.page, 'classic', e.n); }
});
test('the server whitelists: anything else is other; absent stays empty; written as blobs 17 and 18 after the old ones', async () => {
  assert.equal(browserLabel('safari'), 'safari'); assert.equal(browserLabel('Mozilla/5.0 evil'), 'other'); assert.equal(browserLabel(5), 'other'); assert.equal(browserLabel(undefined), '');
  assert.equal(pageLabel('classic'), 'classic'); assert.equal(pageLabel('x'), 'other'); assert.equal(pageLabel(undefined), '');
  const o = pointOf({ n: 'js_error', p: { msg: 'boom', browser: 'samsung', page: 'classic' } });
  assert.equal(o.browser, 'samsung'); assert.equal(o.page, 'classic');
  assert.equal(pointOf({ n: 'load_fail', p: { browser: '<script>', page: 'v3' } }).browser, 'other');
  const pts = [];
  const req = new Request('https://velia.test/api/e', { method: 'POST', headers: { 'user-agent': UA.chrome }, body: JSON.stringify({ v: 1, e: [{ n: 'load_fail', p: { why: 'left', stage: 'trees', browser: 'edge', page: 'v2' } }] }) });
  const r = await handle(req, { VELIA_EVENTS: { writeDataPoint: (d) => pts.push(d) } });
  assert.equal(r.status, 204);
  assert.equal(pts[0].blobs.length, 18); assert.equal(pts[0].blobs[0], 'load_fail'); assert.equal(pts[0].blobs[9], 'trees'); assert.equal(pts[0].blobs[12], 'left');
  assert.equal(pts[0].blobs[16], 'edge'); assert.equal(pts[0].blobs[17], 'v2');
});
test('only the metrics module imports the helper (reporting, never behaviour)', () => {
  const hits = [];
  const walk = (d) => { for (const f of readdirSync(d)) {
    if (['node_modules', 'dist', '.git', '.claude', 'tests', 'docs'].includes(f)) continue;
    const p = join(d, f), s = statSync(p);
    if (s.isDirectory()) walk(p); else if (/\.(m?js|html)$/.test(f) && /browserFamily/.test(readFileSync(p, 'utf8')) && !/browserFamily\.js$/.test(p)) hits.push(p.replace(/^\.\//, '')); } };
  walk('.');
  assert.deepEqual(hits, ['src/metrics.js']);
});
