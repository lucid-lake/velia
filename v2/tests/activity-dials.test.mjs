// Every activity's two dials in the same two spots (ui/activityDials.js): Sail's Chart and Coach (ui/dialsSky.js) and Tessie's dive
// dial and sonar (ui/tessieHud.js) read one module; and her dive dial's reading (a depth gauge on her compass bezel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIVITY_DIALS, dialSpots, dialSpotCss, dialSpotsPx } from '../ui/activityDials.js';
import { DIALS_SKY, dialsSkyCss } from '../ui/dialsSky.js';
import { DIVE, diveAt, diveArc, diveReading, diveDialSvg, HUD_SPOTS } from '../ui/tessieHud.js';

test('one pair of spots: Sail\'s dials are the shared ones (the same numbers, the same CSS values)', () => {
  assert.equal(DIALS_SKY, ACTIVITY_DIALS);
  assert.deepEqual({ k: ACTIVITY_DIALS.k, edge: ACTIVITY_DIALS.edge, gap: ACTIVITY_DIALS.gap }, { k: 0.8, edge: 16, gap: 12 });
  const P = dialSpots('--lk-skd'), css = dialsSkyCss();
  for (const v of [P.size, P.top, P.left, P.rightLeft, P.stackTop]) assert.ok(css.includes(v), `Sail's sky dials use ${v}`);
  assert.deepEqual({ ...HUD_SPOTS }, { left: '.tp-sonar.tp-rd', right: '.tp-dial.tp-rd' }, 'swapped (2026-12-02): the sonar left, the dive dial right');
  const T = dialSpotCss({ scope: '#lk-tplay', left: HUD_SPOTS.left, right: HUD_SPOTS.right, sizeVar: '--tp-dd', tablet: ':root.lk-tablet #lk-tplay' }), Q = dialSpots('--tp-dd');
  assert.ok(T.includes(`#lk-tplay .tp-sonar.tp-rd{left:${Q.left};top:${Q.top};`), 'her sonar at the left spot');
  assert.ok(T.includes(`#lk-tplay .tp-dial.tp-rd{left:${Q.rightLeft};top:${Q.top};`), 'her dive dial at the right spot');
  assert.ok(T.includes(`:root.lk-tablet #lk-tplay .tp-dial.tp-rd{left:${Q.left};top:${Q.stackTop}}`), 'a tablet stacks it under the left one, as Sail\'s');
  assert.equal(Q.left, P.left); assert.equal(Q.top, P.top);
});

test('the spots in px: 176 px dials 16 px in under the bar at 1280 x 720; mirrored; a tablet stacks them', () => {
  const D = dialSpotsPx({ w: 1280, h: 720, capTop: 62 });
  assert.deepEqual(D, { size: 176, left: { x: 16, y: 58 }, right: { x: 1088, y: 58 } }, 'the rects Sail\'s Chart and Coach draw at 1280 x 720');
  assert.equal(dialSpotsPx({ w: 1920, h: 1080 }).size, 264);
  const T = dialSpotsPx({ w: 1180, h: 820, d: 200, capTop: 62, tablet: true });
  assert.equal(T.size, 160); assert.equal(T.right.x, 16); assert.ok(T.right.y >= T.left.y + T.size);
});

test('the dive dial\'s scale: 0 m at the lower left, 10 m at the top, 20 m at the lower right; arcs along it', () => {
  const [x0, y0] = diveAt(0), [x10, y10] = diveAt(10), [x20, y20] = diveAt(20);
  assert.ok(x0 < 66 && y0 > 66, 'surface at the lower left'); assert.ok(Math.abs(x10 - 66) < 0.01 && y10 < 66 - DIVE.r + 0.01, '10 m at the top'); assert.ok(x20 > 66 && y20 > 66, '20 m at the lower right');
  assert.deepEqual(diveAt(35), diveAt(20), 'past the scale: pinned at 20 m');
  assert.match(diveArc(0, 20), /A47 47 0 1 1 /, 'the full scale takes the long way round');
  assert.match(diveArc(0, 4), /A47 47 0 0 1 /);
});

test('the dive dial\'s reading: her depth share, her word (HIDDEN wins), the floor under her, the bezel\'s north, the climb arrow', () => {
  const r = diveReading({ nose: 6.42, floor: 14, word: 'DIVE', psi: Math.PI / 2, climb: 0.5 });
  assert.deepEqual(r, { k: 0.321, word: 'DIVE', num: '6.4', floorM: 14, floorK: 0.7, floorText: 'floor 14 m', north: -90, arrow: '▼' });
  assert.equal(diveReading({ nose: 9, hidden: true, word: 'DIVE' }).word, 'HIDDEN');
  const deep = diveReading({ nose: 12.3, floor: 412 });
  assert.equal(deep.floorK, null, 'a floor past the scale: no bar'); assert.equal(deep.floorText, 'floor 20+ m'); assert.equal(deep.num, '12');
  assert.equal(diveReading({ nose: 0.2, floor: null }).floorText, '', 'no floor known: no line');
  assert.equal(diveReading({ climb: -0.5 }).arrow, '▲'); assert.equal(diveReading({ climb: 0.1 }).arrow, '');
  assert.equal(diveReading({ nose: 30 }).k, 1);
});

test('the dive dial\'s face: the ring, the compass ticks and N, the bow, the scale with its five numbers, the HIDDEN band, the live arc and dot, the chevrons', () => {
  const svg = diveDialSvg();
  for (const c of ['ring', 'cmp', 'tick', 'nn', 'bow', 'tk', 'hb', 'rock', 'st', 'fl', 'fb', 'dot', 'w', 'm', 'fm', 'chev']) assert.match(svg, new RegExp(`class="${c}"`), c);
  assert.deepEqual([...svg.matchAll(/class="sl"[^>]*>(\d+)</g)].map((m) => +m[1]), [0, 5, 10, 15, 20]);
  assert.equal([...svg.matchAll(/<path d="M\d+ 106/g)].length, 3, 'three speed chevrons');
});
