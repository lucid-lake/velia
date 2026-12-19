// The route on the live chart (v2/ui/chart/routeLabels.js): each leg's label by its length on screen (full, short, beside, none), the
// next leg always labelled, no label over a hard box, minor names given way, the stops merged into badges by zoom, the hysteresis that
// keeps a pinch from flickering, the pill's totals; and the Chart dial's next-leg row (v2/ui/dialsV2.js poiRow).
import test from 'node:test';
import assert from 'node:assert/strict';
import { pickLeg, refreshLegCard, ROUTE_UI, routeLegs, legText, layoutLegLabels, clusterStops, clusterZoom, routeTotals, totalsText } from '../ui/chart/routeLabels.js';
import { routeCue } from '../ui/chart/routeCue.js';
import { legPlan, PLAN } from '../../src/ui/chartplotterData.js';
import { poiRow } from '../ui/dialsV2.js';

const W = 1280, H = 720;
// a view: world (x, z) m → px at mpp m a px about (cx, cz) in the middle of a W × H map
const view = (mpp, cx = 0, cz = 0) => (x, z, o = [0, 0]) => { o[0] = W / 2 + (x - cx) / mpp; o[1] = H / 2 + (z - cz) / mpp; return o; };
const measure = (t) => ({ w: t.length * 6.2, h: 15 });
const hits = (p, o) => p[0] < o[2] && p[2] > o[0] && p[1] < o[3] && p[3] > o[1];

// a planned route from a boat at the origin: 1000 m east, then 300 m south-east, then 120 m north (long, short, shorter)
const RT = { pts: [{ x: 1000, z: 0 }, { x: 1212, z: 212 }, { x: 1212, z: 92 }], active: false, leg: 0 };
const BOAT = { x: 0, z: 0 };

test('legs: from the boat, then stop to stop, each with its length, bearing and a key; the first is the next to sail', () => {
  const L = routeLegs(RT, BOAT);
  assert.equal(L.length, 3);
  assert.ok(L[0].next && !L[1].next && !L[2].next);
  assert.equal(Math.round(L[0].m), 1000); assert.equal(Math.round(L[0].brg), 90);
  assert.equal(Math.round(L[1].brg), 135); assert.equal(Math.round(L[2].brg), 0);
  assert.deepEqual(legText(L[0]), { full: '0.54 nm · 090°T', short: '0.54 nm', card: '0.54 nm · 090°T' });
  assert.deepEqual(legText({ m: 200, brg: 5 }), { full: '0.11 nm', short: '0.11 nm', card: '0.11 nm · 005°T' }, 'a leg under 0.2 nm: no bearing on the map, always on its card');
  // sailing from leg 1: the boat's leg goes to stop 2; no boat: no leg into the first stop
  const A = routeLegs({ ...RT, active: true, leg: 1 }, { x: 900, z: 0 });
  assert.deepEqual(A.map((l) => l.i), [1, 2]); assert.ok(A[0].next);
  assert.equal(routeLegs(RT, null).length, 2);
});

test('labels: the full words along a long leg, the short ones when only they fit, beside when neither fits, none when too short', () => {
  const legs = routeLegs(RT, BOAT), kinds = (mpp) => Object.fromEntries(layoutLegLabels(legs, { toPx: view(mpp, 1000, 100), measure, w: W, h: H }).map((l) => [l.i, l.kind]));
  // 0.8 m a px: the 120 m leg is 150 px, room for the full words (about 87 px, past the pins and the hysteresis)
  { const k = kinds(0.8); assert.ok(k[1] === 'short' && k[2] === 'short', JSON.stringify(k)); }   // both legs are under 0.2 nm (370 m): the distance alone, no bearing
  // 1.3 m a px: 92 px: the short words (about 43 px) fit, not the full
  assert.equal(kinds(1.3)[2], 'short');
  // 2.5 m a px: 48 px: neither fits along; beside its middle
  assert.equal(kinds(2.5)[2], 'beside');
  // 4.6 m a px: 26 px: too short for a label beside it (not the next leg): none
  assert.equal(kinds(4.6)[2], 'none');
  // a label along its leg turns with it and stays upright; one beside is level
  const L = layoutLegLabels(legs, { toPx: view(0.8, 1000, 100), measure, w: W, h: H });
  assert.ok(L.filter((l) => l.kind !== 'none').every((l) => l.angle > -Math.PI / 2 - 1e-9 && l.angle <= Math.PI / 2 + 1e-9));
  assert.ok(Math.abs(L.find((l) => l.i === 1).angle - Math.PI / 4) < 1e-6, 'the south-east leg reads down to the right');
});

test('labels: the next leg always keeps one, even far out; the rest go longest first', () => {
  const legs = routeLegs(RT, BOAT);
  const L = layoutLegLabels(legs, { toPx: view(40, 1000, 100), measure, w: W, h: H });   // 1000 m is 25 px
  assert.notEqual(L.find((l) => l.next).kind, 'none', 'the next leg labelled beside it');
  assert.ok(L.filter((l) => !l.next).every((l) => l.kind === 'none'), 'the tiny legs: none');
  // two legs, one slot between them: the longer wins it
  const two = routeLegs({ pts: [{ x: 0, z: 0 }, { x: 400, z: 0 }, { x: 400, z: -120 }] }, null);
  const block = [[W / 2 + 130, 0, W, H]];   // everything right of the first leg's middle-ish blocked but the first leg's own spot
  const r = layoutLegLabels(two, { toPx: view(1, 200, 0), measure, w: W, h: H, hard: block });
  assert.notEqual(r.find((l) => l.i === 1).kind, 'none');
});

test('labels: never over a hard box or each other, always inside the map; a minor name under one is reported to give way', () => {
  const legs = routeLegs(RT, BOAT), toPx = view(1, 1000, 100);
  const free = layoutLegLabels(legs, { toPx, measure, w: W, h: H });
  const mid = free.find((l) => l.i === 1);
  const hard = [[mid.x - 30, mid.y - 10, mid.x + 30, mid.y + 10]];
  const L = layoutLegLabels(legs, { toPx, measure, w: W, h: H, hard, left: 100 });
  const shown = L.filter((l) => l.kind !== 'none');
  for (const l of shown) {
    assert.ok(!l.parts.some((p) => hard.some((b) => hits(p, b))), `leg ${l.i} keeps off the hard box`);
    assert.ok(l.parts.every((p) => p[0] >= 100 && p[2] <= W && p[1] >= 0 && p[3] <= H), `leg ${l.i} inside the free map`);
    for (const o of shown) if (o !== l) assert.ok(!l.parts.some((p) => o.parts.some((q) => hits(p, q))), `legs ${l.i} and ${o.i} apart`);
  }
  const soft = [{ id: 'n-town', box: [mid.x - 5, mid.y - 5, mid.x + 5, mid.y + 5] }];
  const S = layoutLegLabels(legs, { toPx, measure, w: W, h: H, soft });
  assert.deepEqual(S.find((l) => l.i === 1).covers, ['n-town'], 'the leg label keeps its spot; the minor name is to go');
});

test('labels: hysteresis — no toggling within a small zoom band, and a label beside its leg keeps its side', () => {
  const legs = routeLegs(RT, BOAT);
  // find the mpp where leg 2 (120 m) turns from full to short going out
  let prev = new Map(), last = null, flips = 0, edge = null;
  for (let mpp = 1; mpp <= 2.2; mpp += 0.01) {
    const L = layoutLegLabels(legs, { toPx: view(mpp, 1000, 100), measure, w: W, h: H, prev });
    prev = new Map(L.map((l) => [l.key, l]));
    const k = L.find((l) => l.i === 2).kind;
    if (last && k !== last) { flips++; edge ??= mpp; }
    last = k;
  }
  assert.equal(flips, 1, 'one change going out'); assert.ok(edge);
  // a pinch wobbling ±4 % about that edge: the label holds
  const seen = new Set();
  for (let t = 0; t < 40; t++) {
    const mpp = edge * (1 + 0.04 * Math.sin(t));
    const L = layoutLegLabels(legs, { toPx: view(mpp, 1000, 100), measure, w: W, h: H, prev });
    prev = new Map(L.map((l) => [l.key, l]));
    seen.add(L.find((l) => l.i === 2).kind);
  }
  assert.equal(seen.size, 1, `no flicker in the band (${[...seen]})`);
  // beside: side kept from frame to frame when both are free
  const toPx = view(2.5, 1000, 100);
  const a = layoutLegLabels([legs[2]], { toPx, measure, w: W, h: H, prev: new Map([[legs[2].key, { kind: 'beside', side: -1 }]]) });
  assert.equal(a.find((l) => l.i === 2).side, -1);
  const b = layoutLegLabels([legs[2]], { toPx, measure, w: W, h: H, prev: new Map([[legs[2].key, { kind: 'beside', side: 1 }]]) });
  assert.equal(b.find((l) => l.i === 2).side, 1);
});

test('stops: pins that would overlap merge into one badge ("3–5"); zooming in splits them, with hysteresis', () => {
  const pts = [{ x: 0, z: 0 }, { x: 2000, z: 0 }, { x: 2060, z: 0 }, { x: 2120, z: 20 }, { x: 4000, z: 0 }];
  const links = new Set();
  const at = (mpp) => clusterStops(pts, 0, view(mpp, 2000, 0), links).map((g) => g.label);
  assert.deepEqual(at(1), ['1', '2', '3', '4', '5'], 'close: each its pin');
  assert.deepEqual(at(6), ['1', '2–4', '5'], 'far: stops 2 to 4 one badge');
  // 60 m apart: merged under 15 px (mpp > 4), split past 21 px (mpp < 2.86); between, the last answer holds
  assert.deepEqual(at(3.3), ['1', '2–4', '5'], 'zooming in a little: still merged');
  assert.deepEqual(at(2.6), ['1', '2', '3', '4', '5'], 'past the split: apart');
  assert.deepEqual(at(3.3), ['1', '2', '3', '4', '5'], 'zooming out a little: still apart');
  // a stop past (sailed) is not grouped; the badge's zoom splits it
  assert.deepEqual(clusterStops(pts, 2, view(6, 2000, 0), new Set()).map((g) => g.label), ['3–4', '5']);
  const z = clusterZoom({ first: 1, last: 3 }, pts, 6);
  assert.ok(60 / z.mpp > ROUTE_UI.splitPx, `the badge's zoom pulls them past the split (${z.mpp.toFixed(2)} m/px)`);
  assert.ok(Math.abs(z.cx - 2060) < 1);
});

test('stops: a route that comes back past a stop merges the two pins though they are apart in route order ("2,5")', () => {
  const pts = [{ x: 0, z: 0 }, { x: 2000, z: 0 }, { x: 3000, z: 900 }, { x: 4000, z: 0 }, { x: 2040, z: 10 }];
  const G = clusterStops(pts, 0, view(6, 2000, 0), new Set());
  assert.deepEqual(G.map((g) => g.label), ['1', '2,5', '3', '4']);
  assert.deepEqual(G[1].ids, [1, 4]);
  const z = clusterZoom(G[1], pts, 6);
  assert.ok(Math.hypot(40, 10) / z.mpp > ROUTE_UI.splitPx, `the badge's zoom splits them (${z.mpp.toFixed(2)} m/px)`);
});

test('labels: a label keeps off another leg\'s dashed line where it has another spot', () => {
  // the next leg runs east, 500 px on screen; a later leg crosses it 35 px past its middle: the full words there would cross that
  // line, the short ones fit clear of it
  const rt = { pts: [{ x: 1000, z: 0 }, { x: 570, z: -300 }, { x: 570, z: 200 }], active: false, leg: 0 };
  const legs = routeLegs(rt, BOAT), toPx = view(2, 500, 0), q = [0, 0];
  const L = layoutLegLabels(legs, { toPx, measure, w: W, h: H });
  const segs = legs.map((l) => l.path.map(([x, z]) => [...toPx(x, z, q)]));
  const free = layoutLegLabels(legs.slice(0, 1), { toPx, measure, w: W, h: H });
  assert.equal(free[0].kind, 'full', 'alone, the next leg carries the full words');
  assert.match(free[0].text, /°T$/, 'a true bearing');
  assert.equal(L.find((l) => l.next).kind, 'full', 'with the crossing leg: the full words slid along their leg, clear of its line');
  assert.ok(Math.abs(L.find((l) => l.next).x - free[0].x) > 5, 'slid off the middle');
  for (const l of L.filter((x) => x.parts && x.next)) {
    const others = segs.filter((_, j) => legs[j].key !== l.key);
    const crosses = others.some((P) => P.some((B, k) => k > 0 && l.parts.some((p) => {
      const A = P[k - 1], n = 40;   // sample the segment
      return Array.from({ length: n + 1 }, (_, t) => [A[0] + ((B[0] - A[0]) * t) / n, A[1] + ((B[1] - A[1]) * t) / n]).some(([x, y]) => x >= p[0] && x <= p[2] && y >= p[1] && y <= p[3]);
    })));
    assert.ok(!crosses, `leg ${l.i}'s label (${l.kind}) is off the other legs' lines`);
  }
});

test('totals: the pill reads the stops ahead and the distance only while a route exists', () => {
  assert.equal(routeTotals({ pts: [] }, BOAT), null); assert.equal(totalsText(null), '');
  const t = routeTotals(RT, BOAT);
  assert.equal(t.stops, 2); assert.ok(Math.abs(t.m - (1000 + 300 + 120)) < 1);
  assert.equal(totalsText(t), '2 stops · 0.77 nm');
  assert.equal(totalsText(t, true), '2 · 0.77 nm', 'compact (the phone\'s pill): the count alone');
  assert.equal(totalsText(routeTotals({ pts: [{ x: 1852, z: 0 }] }, BOAT)), '1.00 nm');
  assert.equal(routeTotals({ ...RT, active: true, leg: 1 }, { x: 1000, z: 0 }).stops, 1);
});

test('the Chart dial while a route is sailed: the next leg only, its distance and bearing', () => {
  const r = poiRow({ kind: 'mark', name: '', leg: 3, dM: 1389, brgDeg: 45.2 }, false);
  assert.equal(r.label, 'Leg 3'); assert.equal(r.dText, '0.75'); assert.equal(r.bText, ' 045°T');
  assert.equal(poiRow({ kind: 'mark', name: '', dM: 1389, brgDeg: 45 }, false).bText, '', 'a plain mark: no bearing without PRO');
});

test('same endpoints, clear water versus a shoal: one cue, distance along the safe line, active leg offset', () => {
  const target = RT.pts[0], wind = { twsKn: 12, windFrom: Math.PI / 2 };
  const clear = legPlan(BOAT, target, wind);
  const bend = legPlan(BOAT, target, { ...wind, path: (a, b) => [a, [500, -500], b], depthAt: () => 2 });
  assert.equal(routeCue(clear, PLAN.shoalM), 'Tack upwind');
  const cue = routeCue(bend, PLAN.shoalM);
  assert.equal(cue, 'Pass north of shallows');
  const rt = { active: true, leg: 1, pts: [BOAT, target], paths: [null, bend.path], legs: [{ ...bend, cue }] };
  const [leg] = routeLegs(rt, BOAT);
  assert.equal(legText(leg).card, `0.54 nm direct · 0.76 nm via bend · Pass north of shallows · ~${Math.round(bend.minutes)} min`);
  assert.equal(legText(leg).short, cue);
  assert.equal(totalsText(routeTotals(rt, BOAT)), '0.76 nm');
  assert.equal(routeCue({ ...bend, bend: { depth: -1, dir: 'east' } }, PLAN.shoalM), 'Pass east of land');
  assert.equal(routeCue({ ...clear, gate: true }, PLAN.shoalM), '5 mph gate');
});

test('a bend can be picked on the route but not on the unsafe shortcut, and stale leg details clear', () => {
  const legs = routeLegs({ ...RT, paths: [[[0, 0], [400, 180], [1000, 0]]] }, BOAT);
  const v = { toPx: view(1) };
  assert.equal(pickLeg(legs, null, v, W / 2 + 400, H / 2 + 180, 12), legs[0]);
  assert.equal(pickLeg(legs, null, v, W / 2 + 400, H / 2, 12), undefined);
  const row = { index: 0, legPrefix: '' }, card = {};
  refreshLegCard(row, card, legs);
  assert.equal(card.textContent, legText(legs[0]).card);
  refreshLegCard(row, card, []);
  assert.equal(card.textContent, '');
});

test('a narrow map keeps the next distance when the bend cue cannot fit', () => {
  const leg = routeLegs(RT, BOAT)[0];
  leg.cue = 'Pass north of shallows';
  const [label] = layoutLegLabels([leg], {
    toPx: (x, z, p) => { p[0] = 25 + x / 20; p[1] = 60; return p; },
    measure, w: 100, h: 120,
  });
  assert.equal(label.text, '0.54 nm');
  assert.match(legText(leg).card, /Pass north of shallows/);
});
