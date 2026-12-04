// ?boatcam: the only way to the far Boat view now that Setup has no camera row. The URL's value reaches the boat sim's camera and its follow pose.
import test from 'node:test';
import assert from 'node:assert/strict';
import { parseV2Flags } from '../engine/flags.js';
import { boatCamMode, BOAT_VIEW, BOAT_VIEW_CLOSE } from '../sim/camTilt.js';
import { createBoatSim, waterFor } from '../sim/boat.js';
import { steadyWind } from '../../src/sim/boat.js';

const wind = { sample: (x, z, t) => { const v = steadyWind(9, 161)(x, z, t); return { vx: v.vx, vz: v.vz }; } };
const sim = (search) => createBoatSim({ water: waterFor(() => 0), heightAt: () => -40, wind, flags: parseV2Flags(search) });

test('?boatcam: close by default, =far the far view, =close explicit, a bad value ignored', () => {
  assert.equal(boatCamMode({ flag: parseV2Flags('').boatcam }), 'close');
  assert.equal(boatCamMode({ flag: parseV2Flags('boatcam=far').boatcam }), 'far');
  assert.equal(boatCamMode({ flag: parseV2Flags('boatcam=close').boatcam }), 'close');
  assert.equal(boatCamMode({ flag: parseV2Flags('boatcam=nope').boatcam }), 'close');
});

test('?boatcam reaches the boat sim: its camera and the Chase view\'s distance', () => {
  const far = sim('boatcam=far'), close = sim('');
  assert.equal(far.boatCam, 'far'); assert.equal(close.boatCam, 'close');
  assert.equal(far.follow.dist, BOAT_VIEW.dist); assert.equal(close.follow.dist, BOAT_VIEW_CLOSE.dist);
  assert.ok(far.follow.dist > close.follow.dist);
});
