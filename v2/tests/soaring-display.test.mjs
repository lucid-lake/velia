import test from 'node:test';
import assert from 'node:assert/strict';
import { soaringTrace, TRACE_POINTS, terrainInset, CHART_FLOATS } from '../render/soaringDisplay.js';
import { BRAKE_ARM, BRAKE_TRAVEL, SEAT, FRAME_CODE, STICK_BASE, PANEL_POD, sailTargets, stickRotation } from '../render/sailplaneMesh.js';
import { SLOT } from '../render/gliderMesh.js';
import { createPoseRing } from '../sim/glider/replay.js';
import { airViewK, airReach, FOREST } from '../forest/lod.js';
import { sailCockpit, sailMesh, verts } from './helpers/sailplane.mjs';

test('north-up terrain publishes complete grids and follows position without sampling every frame', () => {
  const map = terrainInset(), row = new Float32Array(4);
  let calls = 0;
  const sample = (x, z) => { calls++; return 300 + x / 90 + 2 * z / 90; };
  for (let i = 1; i < 12; i++) {
    assert.equal(map.step(sample, 0, 0, row, 0), null);
    assert.equal(row[2], 0);
    assert.equal(calls, i * 224);
  }
  const pixels = map.step(sample, 0, 0, row, 0);
  assert.equal(pixels.length, CHART_FLOATS);
  const centre = row[0] + 56 * row[1];
  assert.equal(pixels[centre], 300);
  assert.equal(pixels[centre + 1], 301);
  assert.equal(pixels[centre - 56], 298);
  assert.equal(map.step(sample, 45, -45, row, 0), null);
  assert.deepEqual([...row], [28.5, 23.5, 1, 0]);
  assert.equal(calls, CHART_FLOATS);
  map.step(sample, 180, 0, row, 0);
  assert.equal(row[2], 1);
  map.step(sample, 9000, 0, row, 0);
  assert.equal(row[2], 0, 'region jump invalidates the old map immediately');
  for (let i = 0; i < 11; i++) map.step(sample, 9000, 0, row, 0);
  assert.equal(pixels[centre], 400);
  map.clear();
  map.step(sample, 9000, 0, row, 0);
  assert.equal(row[2], 0);
});

test('both GLBs mark the stick and the cockpit frame encloses the chart aperture', () => {
  const seat = verts(sailCockpit(), 'cockpit');
  for (const mesh of [seat, verts(sailMesh(), 'inside')]) {
    const shaft = mesh.filter(v => v.slot === SLOT.frame && v.u === FRAME_CODE.stick);
    assert.ok(shaft.some(v => Math.abs(v.p[1] - STICK_BASE[1]) < 0.003));
    assert.ok(shaft.some(v => Math.abs(v.p[1] - SEAT.stick[1]) < 0.003));
  }
  const { x, y, halfW, halfH } = PANEL_POD.chart;
  const rim = seat.filter(v => v.slot === SLOT.frame && v.u === FRAME_CODE.satin);
  for (const sign of [-1, 1]) {
    assert.ok(rim.some(v => Math.abs(v.p[0] - x - sign * halfW) < 0.0001 && Math.abs(v.p[1] - y) < halfH));
    assert.ok(rim.some(v => Math.abs(v.p[1] - y - sign * halfH) < 0.0001 && Math.abs(v.p[0] - x) < halfW));
  }
});

test('right hand follows the stick through roll and push and replay keeps the command separate from attitude', () => {
  const rotation = new Float32Array(4), neutral = sailTargets().hands[1];
  const radius = p => Math.hypot(...p.map((v, i) => v - STICK_BASE[i]));
  for (const roll of [-1, 1]) for (const pitch of [-1, 1]) {
    stickRotation(rotation, roll, pitch);
    const hand = sailTargets(rotation).hands[1];
    assert.ok((hand[0] - neutral[0]) * roll > 0.03);
    assert.ok((neutral[2] - hand[2]) * pitch > 0.03);
    assert.ok(Math.abs(radius(hand) - radius(neutral)) < 1e-6);
  }
  const ring = createPoseRing();
  ring.push(0, { pitch: 0.1, stickPitch: -1 });
  ring.push(1, { pitch: 0.1, stickPitch: 1 });
  const pose = ring.at(0.75, {});
  assert.equal(pose.stickPitch, 0.5);
  assert.equal(pose.pitch, 0.1);
});

test('a broadside 22 m crown survives at 1.4 km while the steep downward view falls back to imagery', () => {
  const reach = dy => airReach(FOREST.desktop, airViewK(dy, 1400, 22)).far;
  assert.ok(reach(430) > 1400);
  assert.ok(reach(1150) < 1400);
});

test('the track samples distance, retains lift, and drops stale fixes on a cut or replay rewind', () => {
  const track = soaringTrace();
  const data = track.step(0, 0, 0, 0);
  assert.equal(track.step(30, 0, 1, 0.4), null);
  assert.equal(track.step(60, 0, 2, 2.5), data);
  track.step(60, -60, 3, -0.4);
  assert.deepEqual([...data.slice(4, 7)], [60, 0, 2.5]);
  for (let i = 1; i <= 40; i++) track.step(60, -60 * (1 + i), 3 + i, 0);
  assert.equal(track.count, TRACE_POINTS);
  assert.equal(data.length, 4 * TRACE_POINTS);
  assert.equal(data[1], -2460);
  track.step(60, -2460, 1, 0);
  assert.equal(track.count, 1);
  track.step(60, -2400, 2, 0);
  assert.equal(track.count, 2);
  track.step(9500, 5300, 2.5, -1);
  assert.equal(track.count, 1);
  track.clear();
  assert.equal(track.count, 0);
});

test('the brake lever is a separate part and the left hand follows its arc during deployment and replay', () => {
  const { from, to } = BRAKE_ARM;
  const shaft = verts(sailCockpit(), 'cockpit').filter(v => v.slot === SLOT.frame && v.u === FRAME_CODE.brakeArm);
  assert.ok(shaft.length > 0);
  for (const origin of [from, to]) {
    assert.ok(shaft.some(v => Math.abs(Math.hypot(...v.p.map((x, i) => x - origin[i])) - BRAKE_ARM.lever) < 0.0001));
  }
  const getHand = s => sailTargets(null, s).hands[0];
  assert.deepEqual(getHand(0), [-0.15, -0.24, -1.42]);
  const start = Math.atan2(to[2] - from[2], to[1] - from[1]);
  for (const value of [0.33, 0.5, 0.75, 1]) {
    const [, y, z] = getHand(value);
    assert.ok(Math.abs(Math.atan2(z - from[2], y - from[1]) - start - value * BRAKE_TRAVEL) < 1e-6);
    assert.ok(z > to[2] && y > to[1]);
  }
  const ring = createPoseRing();
  ring.push(0, { spoiler: 0 }); ring.push(1, { spoiler: 1 });
  assert.equal(ring.at(0.5, {}).spoiler, 0.5);
});

test('both sill rails follow the inner skin, stopping ahead of the red catches', () => {
  const rails = verts(sailCockpit(), 'cockpit').filter(v => v.slot === SLOT.frame && v.u === FRAME_CODE.sill);
  for (const side of [-1, 1]) {
    const points = rails.filter(v => v.p[0] * side > 0).map(v => v.p);
    assert.ok(points.length > 0);
    const zs = points.map(p => p[2]);
    assert.ok(Math.min(...zs) < -1.73 && Math.max(...zs) < -1.06 && Math.max(...zs) > -1.11);
    for (const [x, y] of points) assert.ok(Math.abs(x) > 0.26 && Math.abs(x) < 0.316 && y < -0.11 && y > -0.14);
  }
});
