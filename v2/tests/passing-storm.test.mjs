import test from 'node:test';
import assert from 'node:assert/strict';
import * as stormSim from '../sim/storm.js';
import { createPageSky } from '../sim/gliderSky.js';

function outing(options = {}) {
  let time = 0;
  const storage = new Map();
  const storm = stormSim.createStorm({ now: () => time, windField: { setStorm() {}, sample: () => ({ vx: 1, vz: 0, speed: 1, dirDeg: 270 }) } });
  const lines = [];
  const page = createPageSky({ stormSim, storm, storage: { getItem: k => storage.get(k), setItem: (k,v) => storage.set(k,v) },
    flags: {}, coverage: 0, sky: true, wave: true, live: true, seed: 1, ...options });
  function play(seconds, { hour = 18.75, visible = true, reserved = false } = {}) {
    for (let i = 0; i < seconds * 4; i++) {
      time += 0.5;
      page.passing?.(0.25, hour, visible, reserved, line => lines.push(line));
      storm.update(hour, { steer: { dir: [1, 0] } });
      page.wx.update(time);
    }
  }
  return { ...page, play, storm, lines, storage };
}

test('default evening outing builds once, warns from upwind, rains, then restores the clear sky', () => {
  const { play, storm, lines, wx, storage, gliderSky } = outing();
  play(90, { visible: false });
  play(90, { reserved: true });
  for (const hour of [9, 20, 0]) play(90, { hour });
  play(37);
  assert.equal(storm.running, false);
  play(20);
  assert.equal(wx.current(), 'storm');
  assert.equal(gliderSky.carry(), null);
  assert.equal(storage.size, 0);
  play(51);
  assert.deepEqual(lines, ['Thunderheads building to the west.']);
  assert.ok(storm.rain > 0.25);
  assert.equal(storage.get('velia.stormSeen.v1'), '1');
  play(200);
  assert.equal(wx.current(), 'clear');
  assert.equal(lines.length, 1);
});

test('player weather takes priority, including intentional Clear before or during the front', () => {
  for (const delay of [5, 65]) {
    const { play, wx, storm, gliderSky, lines } = outing();
    play(delay);
    wx.pick('clear');
    assert.equal(gliderSky.carry(), 'clear');
    play(200);
    assert.equal(storm.running, false);
    assert.deepEqual(lines, []);
  }
  assert.equal(outing({ card: 'clear' }).passing, null);
  assert.equal(outing({ card: 'fair' }).passing, null);
});

test('a course cancels only our own cell, never a scripted replacement', () => {
  for (const replace of [false, true]) {
    const { play, storm } = outing();
    play(60);
    assert.ok(storm.running);
    const other = replace ? storm.start({ s0: 145 }) : null;
    play(1, { reserved: true });
    assert.equal(storm.state, other);
  }
});

test('glider to boat keeps the front, and a hidden downpour earns no discovery credit', () => {
  const { play, storm, gliderSky, storage, wx } = outing();
  gliderSky.air(true);
  play(60);
  gliderSky.air(false);
  assert.equal(storm.sim.leaving, false);
  play(160, { visible: false });
  gliderSky.air(false);
  assert.equal(wx.current(), 'clear');
  assert.equal(storage.size, 0);
});

test('explicit weather and capture controls retain authority', () => {
  for (const flags of [{ weather: 'clear' }, { storms: 'natural' }, { storms: '0' }, { cloudcov: 0 },
    { headless: '1' }, { filmui: true }, { airscene: 'test' }, { testclock: true }, { golden: true }]) {
    assert.equal(outing({ flags }).passing, null);
  }
  assert.equal(outing({ live: false }).passing, null);
  assert.equal(outing({ sky: false }).passing, null);
});

test('return visits vary predictably and start later, storage denial still allows discovery', () => {
  const storage = { getItem: () => '1' };
  let count = 0;
  for (let seed = 1; seed <= 50; seed++) {
    const { passing, play, storm } = outing({ seed, storage });
    if (!passing) continue;
    count++;
    play(99);
    assert.equal(storm.running, false);
    play(82);
    assert.equal(storm.running, true);
  }
  assert.ok(count > 0 && count < 50);
  const deny = () => { throw Error('blocked'); };
  const visit = outing({ storage: { getItem: deny, setItem: deny } });
  visit.play(110);
  assert.ok(visit.storm.running);
});

test('a held sky waits, then clears an approaching cell without marking it seen', () => {
  const { play, storm, wx, storage } = outing();
  wx.holdClear(true);
  play(90);
  assert.equal(storm.running, false);
  wx.holdClear(false);
  play(60);
  assert.equal(storm.running, true);
  wx.holdClear(true);
  play(1);
  assert.equal(storm.running, false);
  assert.equal(storage.size, 0);
});
