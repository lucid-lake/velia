// Clear is a cloudless sky (sim/clouds.js CLEAR_COVER, V2_WEATHER): the deck's coverage eases under the weather map's swing, so
// no sample of the deck has a cloud (the density twin of render/clouds.js baseDensity), at noon, at night and after a storm; the
// ease takes about 10 s each way (V2_WEATHER.rate) with no cut; Fair and v1's numbers are unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { cloudDensity, CLEAR_COVER, V2_WEATHER, DEFAULT_COVER, startSky } from '../sim/clouds.js';
import { weatherMenu, WEATHER } from '../../src/sim/weather/weatherMenu.js';
import { nightCover } from '../sim/night.js';
import { lookWeights } from '../sim/weatherLook.js';

// the most cloud any sample of the deck can hold at a coverage: every noise value and height the twin takes
function maxDensity(coverage) {
  let m = 0;
  for (let a = 0; a <= 10; a++) for (let b = 0; b <= 10; b++) for (let c = 0; c <= 10; c++) for (let h = 1; h < 20; h++) {
    for (const detail of [0, 0.5, 1]) m = Math.max(m, cloudDensity({ shape: a / 10, detail, wR: b / 10, wG: c / 10, h: h / 20, coverage, type: 0.35 }));
  }
  return m;
}
// the deck's value over time after a pick, stepped at 60 Hz (the scene clock)
function run(wx, deck, seconds, t0 = 0) {
  const out = [];
  for (let i = 0; i <= seconds * 60; i++) { wx.update(t0 + i / 60); out.push(deck.value); }
  return out;
}

test('Clear: no sample of the deck holds a cloud; Fair still does', () => {
  assert.equal(maxDensity(CLEAR_COVER), 0, 'Clear: no cloud anywhere in the deck');
  assert.ok(maxDensity(DEFAULT_COVER) > 0.5, 'Fair keeps its clouds');
  assert.ok(maxDensity(0.12) > 0, 'the old Clear (0.12) still drew small clouds');
});

test('Fair → Clear eases over about 10 s, no cut; Clear → Fair brings the clouds back the same way', () => {
  const deck = { value: DEFAULT_COVER };
  const wx = weatherMenu({ storm: null, deck, W: V2_WEATHER });
  wx.update(0);
  assert.equal(wx.pick('clear'), 'clear');
  const v = run(wx, deck, 20);
  const step = Math.max(...v.slice(1).map((x, i) => Math.abs(x - v[i])));
  assert.ok(step <= V2_WEATHER.rate / 60 + 1e-9, `no frame jumps more than the rate (${step})`);
  const cloudy = (x) => maxDensity(x) > 0.01;   // a cloud a viewer could see
  const lastCloud = v.findIndex((x) => !cloudy(x)) / 60;
  assert.ok(lastCloud > 7 && lastCloud < 11, `the last cloud goes after about 10 s (${lastCloud.toFixed(1)} s)`);
  assert.equal(v.at(-1), CLEAR_COVER, 'and the deck rests at Clear');
  wx.pick('fair');
  const back = run(wx, deck, 20, 20);
  const firstCloud = back.findIndex((x) => cloudy(x)) / 60;
  assert.ok(firstCloud > 0 && firstCloud < 3, `the first clouds form within seconds (${firstCloud.toFixed(1)} s)`);
  assert.equal(back.at(-1), DEFAULT_COVER, 'and Fair is the page\'s own deck again');
});

test('the night under Clear: no cloud before the stars', () => {
  for (const sunElevDeg of [10, 0, -3, -5, -15]) {
    const c = nightCover({ cover: CLEAR_COVER, sunElevDeg, sky: 'clear' });
    assert.equal(maxDensity(c), 0, `sun ${sunElevDeg}°: cloudless (${c})`);
  }
});

test('the look: Clear\'s row at its deck, Fair\'s at the page\'s deck', () => {
  assert.equal(lookWeights({ cover: CLEAR_COVER }).clear, 1);
  assert.equal(lookWeights({ cover: DEFAULT_COVER }).fair, 1);
});

test('a storm: picked from Clear it brings the deck up to Fair; sent away by Clear it clears first, then the deck goes', () => {
  const storm = { running: false, start() { this.running = true; }, choose() {} };
  const deck = { value: DEFAULT_COVER };
  const wx = weatherMenu({ storm, deck, W: V2_WEATHER });
  wx.update(0); wx.pick('clear'); run(wx, deck, 20);
  assert.equal(deck.value, CLEAR_COVER);
  wx.pick('storm');
  assert.equal(storm.running, true);
  const up = run(wx, deck, 20, 20);
  assert.equal(up.at(-1), DEFAULT_COVER, 'the storm\'s sky has Fair\'s deck at least');
  assert.ok(Math.max(...up.slice(1).map((x, i) => Math.abs(x - up[i]))) <= V2_WEATHER.rate / 60 + 1e-9, 'eased, no pop');
  wx.pick('clear');
  run(wx, deck, 30, 40);
  assert.equal(deck.value, DEFAULT_COVER, 'held while the storm clears by its own path');
  storm.running = false;
  const down = run(wx, deck, 20, 70);
  assert.equal(down.at(-1), CLEAR_COVER, 'then down to Clear');
  assert.ok(down[60] > CLEAR_COVER + 0.2, 'over seconds, not at once');
});

test('v1 keeps its numbers: Clear at 0.12, the deck eased under a storm as before', () => {
  assert.equal(WEATHER.clear, 0.12);
  assert.equal(WEATHER.stormDeck, false);
  const storm = { running: true, start() {}, choose() {} };
  const deck = { value: 0.6 };
  const wx = weatherMenu({ storm, deck });
  wx.update(0); wx.pick('clear'); run(wx, deck, 20);
  assert.equal(deck.value, 0.12);
});

test('a v2 page opens Clear: the deck cloudless from the first frame; ?weather, the card, ?cloudcov and a URL storm keep theirs', () => {
  assert.equal(startSky(), 'clear');
  assert.equal(startSky({ flag: 'fair' }), 'fair'); assert.equal(startSky({ flag: 'clear', explicit: true }), 'clear');
  assert.equal(startSky({ card: 'fair' }), 'fair'); assert.equal(startSky({ card: 'storm' }), 'clear');
  assert.equal(startSky({ explicit: true }), 'fair'); assert.equal(startSky({ storm: true }), 'fair');
  const deck = { value: DEFAULT_COVER };
  const wx = weatherMenu({ storm: null, deck, W: V2_WEATHER, start: startSky() });
  assert.equal(wx.current(), 'clear'); assert.equal(deck.value, CLEAR_COVER, 'no ease at the start: cloudless at once');
  assert.equal(maxDensity(deck.value), 0);
  wx.update(0); wx.pick('fair'); run(wx, deck, 20);
  assert.equal(deck.value, DEFAULT_COVER, 'Fair is still the page\'s own deck');
  const deck2 = { value: 0.6 };
  const wf = weatherMenu({ storm: null, deck: deck2, W: V2_WEATHER, start: 'fair' });
  assert.equal(wf.current(), 'fair'); assert.equal(deck2.value, 0.6);
  const d1 = { value: 0.6 };
  assert.equal(weatherMenu({ storm: null, deck: d1 }).current(), 'fair', 'v1 opens Fair'); assert.equal(d1.value, 0.6);
});
