// The map moves while a mouse rests at its edge (v2/ui/chart/edgePan.js): the bands, the arming, the delay and ramp, resting, leaving the
// window past an edge, the west band at the always-open panel's edge (crossing it to the panel moves nothing), the stops, the policy.
import test from 'node:test';
import assert from 'node:assert/strict';
import { EDGE, edgeVector, createEdgePan, edgeCursor, leaveSide } from '../ui/chart/edgePan.js';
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

const F = 1 / 60;
// steps a pointer at 60 fps through a list of inputs, each held for secs; returns every step's result
function drive(pan, ...legs) {
  const out = [];
  for (const [inp, secs] of legs) for (let i = 0; i < Math.max(1, Math.round(secs * 60)); i++) out.push(pan.step(F, { ...MAP, ...inp }));
  return out;
}

test('the bands: 32 px inside each edge, deeper is faster, the corners combine, the middle is none', () => {
  assert.equal(EDGE.bandPx, 32);
  assert.equal(edgeVector(640, 360, MAP).dir, null);
  assert.equal(edgeVector(640, 360, MAP).mid, true);
  assert.equal(edgeVector(1279, 360, MAP).dir, 'e');
  assert.equal(edgeVector(640, 0, MAP).dir, 'n');
  assert.equal(edgeVector(1279, 719, MAP).dir, 'se');
  assert.equal(edgeVector(1280 - 33, 360, MAP).dir, null, 'just inside the band\'s line: none');
  assert.ok(edgeVector(1278, 360, MAP).dx > edgeVector(1260, 360, MAP).dx, 'deeper is faster');
  assert.equal(edgeVector(1280 - 20, 360, MAP).mid, false, 'a band is not the middle');
});

test('the delay and the ramp: nothing for 0.15 s, then up to full speed at the edge (900 px/s) by 0.4 s; the inner line is not a crawl', () => {
  assert.equal(rest(1279, 360, 0.12).dir, null, 'a pointer passing through moves nothing');
  const early = rest(1279, 360, 0.25), full = rest(1279, 360, 1.0);
  assert.equal(early.dir, 'e');
  assert.ok(early.vx > 0 && early.vx < full.vx, `it ramps (${early.vx.toFixed(0)} then ${full.vx.toFixed(0)} px/s)`);
  assert.ok(full.vx > 870 && full.vx <= EDGE.maxPxS, `full speed at the edge (${full.vx.toFixed(0)} px/s)`);
  const inner = rest(1280 - 31, 360, 1.0).vx;
  assert.ok(inner > 250 && inner < full.vx / 2, `at the band's inner line: a usable 30 % (${inner.toFixed(0)} px/s)`);
  assert.ok(rest(640, 0, 1.0).vy < 0, 'the top edge: up');
});

test('entering a band straight from outside: it pans once the hand has moved 6 px, after the delay', () => {
  const pan = createEdgePan();
  const v = drive(pan, [{ x: 1270, y: 300 }, 0.02], [{ x: 1276, y: 304 }, 0.02], [{ x: 1279, y: 306 }, 0.5]);
  assert.equal(v.at(-1).dir, 'e', 'no trip through the middle needed');
  assert.ok(v.slice(0, 8).every((s) => !s.dir), 'not before the delay');
});

test('resting in the band (no more moves) keeps the map moving', () => {
  const pan = createEdgePan();
  const v = drive(pan, [{ x: 640, y: 360 }, 0.02], [{ x: 1279, y: 360 }, 3]);
  assert.ok(v.slice(-120).every((s) => s.dir === 'e' && s.vx > 870), 'two seconds at rest: still full speed east');
});

test('not armed by a pointer that never moved: a menu opened with the pointer at the edge does not scroll', () => {
  const pan = createEdgePan();
  const v = drive(pan, [{ x: 1279, y: 360 }, 1.0]);
  assert.ok(v.every((s) => !s.dir)); assert.equal(pan.armed, false);
  assert.equal(drive(pan, [{ x: 1279, y: 350 }, 0.5]).at(-1).dir, 'e', 'then a small move arms it');
});

test('leaving the window past the right edge keeps it panning right; back in stops it', () => {
  const pan = createEdgePan();
  const side = leaveSide(1278, 400, MAP);
  assert.deepEqual(side, { sx: 1, sy: 0 });
  const v = drive(pan, [{ x: 640, y: 400 }, 0.02], [{ x: 1278, y: 400 }, 0.05], [{ out: side }, 2]);
  assert.ok(v.slice(-60).every((s) => s.dir === 'e' && s.vx > 870), 'outside the window: full speed east');
  assert.equal(drive(pan, [{ x: 640, y: 400 }, F]).at(-1).dir, null, 'back in on the middle: stops');
  assert.equal(drive(pan, [{}, F]).at(-1).dir, null, 'back in onto a control (off the map, nothing out): stops');
});

test('leaveSide: the band it left through, a corner, a fast flick from just inside, none from the middle or the panel', () => {
  assert.deepEqual(leaveSide(10, 360, MAP), { sx: -1, sy: 0 });
  assert.deepEqual(leaveSide(1275, 2, MAP), { sx: 1, sy: -1 });
  assert.deepEqual(leaveSide(640, 650, MAP), { sx: 0, sy: 1 }, 'a flick: the last move 70 px short of the bottom');
  assert.equal(leaveSide(640, 360, MAP), null);
  assert.equal(leaveSide(200, 360, { ...MAP, left: 300 }), null, 'over the panel: off the map');
});

test('the stops: a held button (a drag), the pointer off the map, blur (on false), the policy off', () => {
  const pan = createEdgePan();
  assert.equal(rest(1279, 360, 1.0, {}, pan).dir, 'e');
  assert.equal(pan.step(F, { x: 1279, y: 360, ...MAP, held: true }).dir, null, 'a drag');
  assert.equal(pan.armed, false, 'a press disarms (a click on a pin near the edge opens its card there)');
  assert.ok(drive(pan, [{ x: 1279, y: 360 }, 1]).every((s) => !s.dir), 'after the click, resting there: none until it moves');
  assert.equal(pan.step(F, { x: null, y: null, ...MAP }).dir, null, 'off the map');
  assert.equal(drive(pan, [{ out: { sx: 1, sy: 0 } }, 1], [{ out: { sx: 1, sy: 0 }, on: false }, F]).at(-1).dir, null, 'outside, then the window loses focus');
  assert.equal(rest(1279, 360, 1.0, { on: false }).dir, null, 'the policy off (a finger device, a tablet)');
});

test('the west edge is the panel\'s edge (300 px): a band from 300 to 332 px, the same delay and arming as the other edges', () => {
  const P = { left: 300 };
  assert.equal(edgeVector(320, 360, { ...MAP, ...P }).dir, 'w');
  assert.equal(edgeVector(340, 360, { ...MAP, ...P }).mid, true, 'past the band: the middle');
  assert.equal(edgeVector(200, 360, { ...MAP, ...P }).dir, null, 'under the panel: off the map');
  assert.equal(rest(320, 360, 0.12, P).dir, null, 'the delay');
  const v = rest(302, 360, 1.0, P);
  assert.equal(v.dir, 'w'); assert.ok(v.vx < -800, `at the panel's edge: full speed west (${v.vx.toFixed(0)} px/s)`);
  assert.ok(Math.abs(rest(302, 360, 1.0, P).vx + rest(1278, 360, 1.0, P).vx) < 1, 'the same speed as the east edge, mirrored');
  assert.equal(rest(1279, 360, 1.0, P).dir, 'e');
});

test('a quick pass through a band moves nothing (on the way to the panel, or a control at the edge)', () => {
  const pan = createEdgePan(), P = { ...MAP, left: 300 };
  let moved = 0;
  pan.step(F, { x: 640, y: 360, ...P });
  for (let x = 640; x >= 280; x -= 20) {   // a hand to the panel: about 1200 px/s
    const v = pan.step(F, x >= 300 ? { x, y: 360, ...P } : { x: null, y: null, ...P });
    moved += Math.abs(v.vx) / 60;
  }
  assert.equal(moved, 0);
  assert.equal(pan.armed, false, 'over the panel: off the map, disarmed');
  const v = drive(createEdgePan(), [{ x: 640, y: 360 }, F], [{ x: 640, y: 20 }, 0.1], [{ x: 640, y: 200 }, 0.1]);   // up to a chip and back
  assert.ok(v.every((s) => !s.dir), 'a 0.1 s visit to the top band: nothing');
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
