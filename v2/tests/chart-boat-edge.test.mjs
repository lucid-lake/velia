// The boat on the chart past the paper: the chart holds the whole lake, so only a boat past its shores (a test pose, a far ?start=) is
// drawn at the paper's edge toward her, never off the canvas; the view that follows her keeps her in frame. A north-shore boat is on it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { boatMark, clampView, centreFor, chartView, zoomRange } from '../ui/chart/chartModel.js';
import { EXTENT } from '../ui/chart/ground.js';
const PAPER = EXTENT.box;   // the extent: a boat past it is drawn at its edge

const W = 1280, H = 720;
const inFrame = (b) => {
  const r = zoomRange(W, H, 'play'), mpp = Math.min(3.2, r.max);
  const v = clampView({ ...centreFor(b.x, b.z, mpp), mpp }, { w: W, h: H, size: 'play' });
  const p = chartView({ ...v, w: W, h: H }).toPx(b.x, b.z);
  return p[0] >= 0 && p[0] <= W && p[1] >= 0 && p[1] <= H;
};

test('a boat on the paper is drawn where she is', () => {
  const m = boatMark({ x: 1200, z: -1050, heading: 1 }, PAPER);
  assert.equal(m.far, false);
  assert.deepEqual([m.x, m.z, m.heading], [1200, -1050, 1]);
  assert.ok(inFrame(m));
});

test('a boat on the north lake is on the paper; one past the paper is drawn at its edge, toward her, in frame', () => {
  for (const [x, z] of [[11000, -19000], [3000, -30000], [-2400, -23500]]) assert.equal(boatMark({ x, z }, PAPER).far, false, `${x},${z} on the paper`);
  for (const [x, z] of [[11000, -40000], [3000, -38000], [20000, 0], [-15000, 5000]]) {
    const m = boatMark({ x, z, heading: 0.5, sog: 2 }, PAPER);
    assert.equal(m.far, true, `${x},${z} far`);
    assert.ok(m.x >= PAPER.x0 && m.x <= PAPER.x1 && m.z >= PAPER.z0 && m.z <= PAPER.z1, `${x},${z} on the paper`);
    assert.ok(m.km > 0 && typeof m.dir === 'string');
    assert.deepEqual([m.trueX, m.trueZ, m.heading, m.sog], [x, z, 0.5, 2]);
    assert.ok(inFrame(m), `${x},${z}: the followed view shows her mark`);
  }
  assert.match(boatMark({ x: 11000, z: -40000 }, PAPER).dir, /^north/);
  assert.equal(boatMark(null, PAPER), null);
});
