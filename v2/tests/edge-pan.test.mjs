// The map moves while a mouse rests at its edge (v2/ui/chart/edgePan.js): the bands, the arming, the delay and ramp, the west band at
// the always-open panel's edge (crossing it to the panel moves nothing), the stops, the policy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EDGE, edgeVector, createEdgePan, edgeCursor } from '../ui/chart/edgePan.js';
import { createFeatures } from '../../src/core/features.js';
import { profileOf, readFacts, forcedOf } from '../../src/core/profile.js';
import { DEVICES } from '../../tests/helpers/devices.mjs';

const MAP = { w: 1280, h: 720 };
// a pointer that went through the middle, then rests at (x, y) for secs, stepped at 60 fps: the last step's speed
function rest(x, y, secs, o = {}, pan = createEdgePan()) {
  pan.step(1 / 60, { x: 640, y: 360, ...MAP, ...o });
  let v = null;
  for (let i = 0; i < Math.round(secs * 60); i++) v = pan.step(1 / 60, { x, y, ...MAP, ...o });
  return v;
}

test('the bands: 36 px inside each edge, deeper is faster, the corners combine, the middle is none', () => {
  assert.equal(EDGE.bandPx, 36);
  assert.equal(edgeVector(640, 360, MAP).dir, null);
  assert.equal(edgeVector(640, 360, MAP).mid, true);
  assert.equal(edgeVector(1279, 360, MAP).dir, 'e');
  assert.equal(edgeVector(640, 0, MAP).dir, 'n');
  assert.equal(edgeVector(1279, 719, MAP).dir, 'se');
  assert.equal(edgeVector(1280 - 37, 360, MAP).dir, null, 'just inside the band\'s line: none');
  assert.ok(edgeVector(1278, 360, MAP).dx > edgeVector(1260, 360, MAP).dx, 'deeper is faster');
  assert.equal(edgeVector(1280 - 20, 360, MAP).mid, false, 'a band is not the middle');
});

test('the delay and the ramp: nothing for 0.3 s, then up to full speed at the edge (900 px/s) by 0.75 s', () => {
  assert.equal(rest(1279, 360, 0.25).dir, null, 'a pointer passing through moves nothing');
  const early = rest(1279, 360, 0.4), full = rest(1279, 360, 1.0);
  assert.equal(early.dir, 'e');
  assert.ok(early.vx > 0 && early.vx < full.vx, `it ramps (${early.vx.toFixed(0)} then ${full.vx.toFixed(0)} px/s)`);
  assert.ok(Math.abs(full.vx - EDGE.maxPxS * (35 / 36) ** 2) < 1, `full speed at the edge (${full.vx.toFixed(0)} px/s)`);
  assert.ok(rest(1260, 360, 1.0).vx < full.vx / 3, 'near the band\'s inner line: slow (the depth squared)');
  assert.ok(rest(640, 0, 1.0).vy < 0, 'the top edge: up');
});

test('armed only from the middle: a menu opened with the pointer at an edge, or a pointer off a control, does not scroll', () => {
  const pan = createEdgePan();
  let v = null;
  for (let i = 0; i < 60; i++) v = pan.step(1 / 60, { x: 1279, y: 360, ...MAP });
  assert.equal(v.dir, null, 'never on the map\'s middle yet: none');
  assert.equal(pan.armed, false);
  v = rest(1279, 360, 1.0, {}, pan); assert.equal(v.dir, 'e', 'after the middle: it moves');
  pan.step(1 / 60, { x: null, y: null, ...MAP });   // the pointer left the map (a chip, the zoom pair, a card)
  for (let i = 0; i < 60; i++) v = pan.step(1 / 60, { x: 1279, y: 360, ...MAP });
  assert.equal(v.dir, null, 'back from a control straight into a band: none until the middle again');
});

test('the stops: a held button (a drag), the pointer off the map, the policy off', () => {
  const pan = createEdgePan();
  assert.equal(rest(1279, 360, 1.0, {}, pan).dir, 'e');
  assert.equal(pan.step(1 / 60, { x: 1279, y: 360, ...MAP, held: true }).dir, null, 'a drag');
  assert.equal(pan.armed, false, 'a press disarms (a click on a pin near the edge opens its card there)');
  for (let i = 0; i < 60; i++) assert.equal(pan.step(1 / 60, { x: 1279, y: 360, ...MAP }).dir, null, 'after the click, resting there: none until the middle');
  assert.equal(pan.step(1 / 60, { x: null, y: null, ...MAP }).dir, null, 'off the map');
  assert.equal(rest(1279, 360, 1.0, { on: false }).dir, null, 'the policy off (a finger device, a tablet)');
});

test('the west edge is the panel\'s edge (300 px): a band from 300 to 336 px, the same delay and arming as the other edges', () => {
  const P = { left: 300 };
  assert.equal(edgeVector(320, 360, { ...MAP, ...P }).dir, 'w');
  assert.equal(edgeVector(340, 360, { ...MAP, ...P }).mid, true, 'past the band: the middle');
  assert.equal(edgeVector(200, 360, { ...MAP, ...P }).dir, null, 'under the panel: off the map');
  assert.equal(rest(320, 360, 0.25, P).dir, null, 'the delay');
  const v = rest(302, 360, 1.0, P);
  assert.equal(v.dir, 'w'); assert.ok(v.vx < -800, `at the panel's edge: full speed west (${v.vx.toFixed(0)} px/s)`);
  assert.ok(Math.abs(rest(302, 360, 1.0, P).vx + rest(1278, 360, 1.0, P).vx) < 1, 'the same speed as the east edge, mirrored');
  assert.equal(rest(1279, 360, 1.0, P).dir, 'e');
});

test('crossing the west band on the way to the panel moves nothing', () => {
  const pan = createEdgePan(), P = { ...MAP, left: 300 };
  let moved = 0;
  pan.step(1 / 60, { x: 640, y: 360, ...P });
  for (let x = 640; x >= 280; x -= 20) {   // a hand to the panel: about 1000 px/s, 0.35 s from the middle to the panel
    const v = pan.step(1 / 60, x >= 300 ? { x, y: 360, ...P } : { x: null, y: null, ...P });
    moved += Math.abs(v.vx) / 60;
  }
  assert.equal(moved, 0);
  assert.equal(pan.armed, false, 'over the panel: off the map, disarmed');
});

test('the cue: a chevron cursor toward the edge, a resize cursor as its fallback', () => {
  assert.match(edgeCursor('e'), /^url\("data:image\/svg\+xml,.+"\) 12 12, e-resize$/);
  assert.match(edgeCursor('nw'), /nw-resize$/);
  assert.equal(edgeCursor(null), '');
});

test('the policy: a desktop with a mouse or trackpad (a touch laptop too); never a finger device or a tablet', () => {
  const want = { desktop: 'on', smallDesktop: 'on', touchLaptop: 'on', ipadTrackpad: 'off', iphoneTurned: 'off', androidSideways: 'off' };
  for (const [dev, tier] of Object.entries(want)) {
    const win = { ...DEVICES[dev], location: { search: '' } };
    const f = createFeatures({ profile: { get: () => profileOf(readFacts(win), forcedOf(''), { gpu: 0 }), on: () => () => {} }, doc: null }).configure({ headless: false, flags: {} });
    assert.equal(f.feature('chartEdgePan').tier, tier, dev);
  }
});
