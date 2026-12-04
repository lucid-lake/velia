// The far ground's loading (v2/ui/chart/farLoad.js): asked once when idle after the first paint, the small copy first and the full one
// after it, drawn only once decoded and faded in over 0.6 s; Save-Data and 2g keep the small copy; reduced motion has no fade.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFarLoad, thriftyNet, FAR_LOAD } from '../ui/chart/farLoad.js';

const URLS = { full: 'far.webp', mid: 'mid.webp', lite: 'lite.webp' };
function rig(o = {}) {
  let t = 0; const made = [];
  const makeImage = () => { const im = { src: '', complete: false, naturalWidth: 0, listeners: [], addEventListener(k, f) { this.listeners.push(f); }, decode() { return Promise.resolve(); },
    arrive() { this.complete = true; this.naturalWidth = 10; this.onload?.(); this.listeners.forEach((f) => f()); } }; made.push(im); return im; };
  const fl = createFarLoad({ urls: URLS, seamUrls: { e: 'e.webp', w: 'w.webp' }, now: () => t, makeImage, ...o });
  return { fl, made, at: (ms) => { t = ms; }, srcs: () => made.map((m) => m.src) };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

test('nothing is asked for before the first draw, nor before the page has been idle; then the small copy, and the full one after it', async () => {
  const r = rig();
  r.at(0); r.fl.idle(false); r.at(5000); r.fl.idle(false); assert.equal(r.fl.asked, false, 'no first draw, no fetch');
  r.at(5000); r.fl.idle(true); r.at(5000 + FAR_LOAD.prefetchMs - 1); r.fl.idle(true); assert.equal(r.fl.asked, false, 'not yet');
  r.at(5000 + FAR_LOAD.prefetchMs); r.fl.idle(true, true); assert.equal(r.fl.asked, false, 'not while the view glides');
  r.fl.idle(true); assert.equal(r.fl.asked, true); assert.deepEqual(r.srcs(), ['lite.webp'], 'the small copy alone first');
  r.made[0].arrive(); await settle();
  assert.deepEqual(r.srcs(), ['lite.webp', 'far.webp', 'e.webp', 'w.webp'], 'the full copy and its seams once the small one is in');
  assert.ok(r.fl.low() && !r.fl.wide(), 'the small copy can be drawn at once, the full one not before it is decoded');
});

test('a zoom out asks at once with both copies; the full copy is drawn only after it is decoded and fades in 0 to 1 over 0.6 s', async () => {
  const r = rig(); r.at(100);
  r.fl.ask({ urgent: true });
  assert.deepEqual(r.srcs(), ['lite.webp', 'far.webp', 'e.webp', 'w.webp'], 'together');
  r.made[0].arrive(); await settle(); assert.ok(r.fl.low()); assert.equal(r.fl.fade(r.fl.low()), 0, 'the small copy starts clear');
  r.at(400); assert.ok(Math.abs(r.fl.fade(r.fl.low()) - 0.5) < 1e-9);
  r.at(500); r.made[1].arrive(); await settle();
  const w = r.fl.wide(); assert.ok(w, 'decoded');
  assert.equal(r.fl.fade(w), 0, 'it starts clear'); assert.equal(r.fl.fading(), true);
  r.at(800); assert.ok(r.fl.fade(w) > 0.4 && r.fl.fade(w) < 0.6, 'mid-way'); const k1 = r.fl.key();
  r.at(1100); assert.equal(r.fl.fade(w), 1); assert.equal(r.fl.fading(), false); assert.notEqual(r.fl.key(), k1, 'the ground cache sees each step');
  r.fl.ask({ urgent: true }); assert.equal(r.made.length, 4, 'asked once');
});

test('a phone (the lite tier) and a page on Save-Data or 2g take the small copy alone', async () => {
  const r = rig({ tier: 'lite' }); r.fl.ask(); assert.deepEqual(r.srcs(), ['lite.webp']); r.made[0].arrive(); await settle();
  assert.ok(r.fl.wide() && !r.fl.low(), 'the lite tier\'s image is its far ground');
  assert.equal(thriftyNet({ connection: { saveData: true } }), true);
  assert.equal(thriftyNet({ connection: { effectiveType: '2g' } }), true);
  assert.equal(thriftyNet({ connection: { effectiveType: 'slow-2g' } }), true);
  assert.equal(thriftyNet({ connection: { effectiveType: '4g', saveData: false } }), false);
  assert.equal(thriftyNet({}), false); assert.equal(thriftyNet(null), false);
});

test('reduced motion: drawn whole the moment it is decoded, no fade', async () => {
  const r = rig({ reduced: () => true }); r.at(0); r.fl.ask({ urgent: true }); r.made[1].arrive(); await settle();
  assert.equal(r.fl.fade(r.fl.wide()), 1); assert.equal(r.fl.fading(), false);
});

test('another image (the north sheet) is drawn only once decoded, and fades in', async () => {
  const r = rig(); const im = { complete: false, naturalWidth: 0, decode: () => Promise.resolve() };
  r.at(0); r.fl.adopt(im); assert.equal(r.fl.ready(im), false);
  im.complete = true; im.naturalWidth = 5; im.onload(); await settle(); assert.equal(r.fl.ready(im), true);
  r.at(300); assert.ok(Math.abs(r.fl.fade(im) - 0.5) < 1e-9);
});
