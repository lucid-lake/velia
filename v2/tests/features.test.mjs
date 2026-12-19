// The feature registry (src/core/features.js) on the six devices the owner named (2026-11-17): each feature's tier from the
// device profile's axes, the URL aliases, a capture, and fixed-at-build against a live level step.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createFeatures, POLICIES } from '../../src/core/features.js';
import { profileOf, readFacts, forcedOf } from '../../src/core/profile.js';
import { DEVICES } from '../../tests/helpers/devices.mjs';

// a page's profile for a fake window at a ladder level (the gpu axis the page sets)
const fakeProfile = (win, gpu) => {
  const subs = new Set(); let g = gpu;
  const get = () => profileOf(readFacts(win), forcedOf(win.location?.search ?? ''), { gpu: g });
  return { get, on: (ev, fn) => { subs.add(fn); return () => subs.delete(fn); }, setGpu(v) { g = v; for (const f of subs) f(get()); } };
};
const make = (dev, gpu, ctx = {}, search = '') => {
  const win = { ...DEVICES[dev], location: { search } };
  const pr = fakeProfile(win, gpu);
  const f = createFeatures({ profile: pr, doc: null }).configure({ headless: false, flags: {}, ...ctx });
  return { f, pr };
};
// the levels each device boots at (engine/quality.js guessLevel): a Mac L0, an integrated laptop L1, an iPad L1, an iPhone L1, a mid Android L2
const LEVEL = { ipadTrackpad: 1, touchLaptop: 1, smallDesktop: 0, iphoneTurned: 1, androidSideways: 2, desktop: 0 };
const WANT = {
  //                terrainSet townsTier birdsTier kayaksTier fireworksTier cockpitMaterials flatControls glassBoat (2026-11-18: a tablet as a desktop, by the GPU level; never a phone)
  ipadTrackpad:    ['phone', 'full', 'high', 'full', 'desktop', 'full', 'off', 'full'],   // L1: a tablet by its level, like a desktop (2026-11-18)
  touchLaptop:     ['full', 'full', 'high', 'full', 'desktop', 'full', 'off', 'full', 'full', 'full'],
  smallDesktop:    ['full', 'full', 'high', 'full', 'desktop', 'full', 'off', 'full', 'full', 'full'],
  iphoneTurned:    ['phone', 'lite', 'low', 'off', 'phone', 'lite', 'on', 'off', 'none', 'none'],
  androidSideways: ['phone', 'lite', 'low', 'off', 'phone', 'lite', 'on', 'off', 'none', 'none'],
  desktop:         ['full', 'full', 'high', 'full', 'desktop', 'full', 'off', 'full', 'full', 'full'],
};
const NAMES = ['terrainSet', 'townsTier', 'birdsTier', 'kayaksTier', 'fireworksTier', 'cockpitMaterials', 'flatControls', 'glassBoat'];

test('the six devices: every feature\'s tier', () => {
  for (const [dev, want] of Object.entries(WANT)) {
    const { f } = make(dev, LEVEL[dev]);
    NAMES.forEach((n, i) => assert.equal(f.feature(n).tier, want[i], `${dev} ${n}`));
  }
});

// step 3: the behaviours
const WANT_B = {
  //                deskTrim binoculars deskEnter quietSkipper shoreSpray pipelineDeferral levelRetry fingerTargets tessie ospreyDive buildAllFirst teaHouse islandGranite fleetDetail chartGround arrival
  ipadTrackpad:    ['on', 'on', 'on', 'off', 'full', 'on', 'on', 'on', 'on', 'on', 'off', 'on', 'full', 'full', 'live', 'on', 'on', 'on', 'full', 'full', 'on', 'on', 'on'],
  touchLaptop:     ['on', 'on', 'on', 'off', 'full', 'on', 'on', 'off', 'on', 'on', 'off', 'on', 'full', 'full', 'live', 'on', 'on', 'on', 'full', 'full', 'on', 'on', 'on'],
  smallDesktop:    ['on', 'on', 'on', 'off', 'full', 'on', 'on', 'off', 'on', 'on', 'off', 'on', 'full', 'full', 'live', 'on', 'on', 'off', 'full', 'full', 'on', 'on', 'off'],
  iphoneTurned:    ['off', 'off', 'off', 'off', 'full', 'on', 'on', 'on', 'off', 'off', 'on', 'off', 'lite', 'lite', 'webp', 'on', 'off', 'off', 'none', 'none', 'on', 'off', 'off'],
  androidSideways: ['off', 'off', 'off', 'off', 'lite', 'on', 'on', 'on', 'off', 'off', 'on', 'off', 'lite', 'lite', 'webp', 'on', 'off', 'off', 'none', 'none', 'on', 'off', 'off'],
  desktop:         ['on', 'on', 'on', 'off', 'full', 'on', 'on', 'off', 'on', 'on', 'off', 'on', 'full', 'full', 'live', 'on', 'on', 'off', 'full', 'full', 'on', 'on', 'off'],
};
const NAMES_B = ['deskTrim', 'binoculars', 'deskEnter', 'quietSkipper', 'shoreSpray', 'pipelineDeferral', 'levelRetry', 'fingerTargets', 'tessie', 'ospreyDive', 'buildAllFirst', 'teaHouse', 'islandGranite', 'fleetDetail', 'chartGround', 'arrival', 'playTessie', 'tessieTouch', 'tessieUnder', 'tessieSkillFx', 'sailOut', 'playGlider', 'gliderTouch'];

test('the six devices: the behaviours (binoculars, the desk\'s trim and Enter, the quiet skipper, the shore, the load)', () => {
  for (const [dev, want] of Object.entries(WANT_B)) {
    const { f } = make(dev, LEVEL[dev]);
    NAMES_B.forEach((n, i) => assert.equal(f.feature(n).tier, want[i], `${dev} ${n}`));
  }
});

// owner, 2026-11-18: "Tablets get desktop features, scaled by GPU power". Every feature row for a tablet at L0 and at L3 (and L1, L2),
// against a desktop at the same level: the same tier on every row except the layout/input rows and terrainSet (a memory row).
const TABLETS = ['ipadTrackpad', 'ipadPro', 'ipadOld', 'androidTablet'];
const LAYOUT_ROWS = new Set(['qualityDefault', 'batteryLadder', 'pixelRaise', 'keyHelp', 'chartEdgePan', 'tessieTouch', 'flatControls', 'fingerTargets', 'deskTrim', 'binoculars', 'deskEnter', 'quietSkipper', 'phoneCard', 'audioDoor', 'pipelineLanes', 'gliderTouch']);   // pipelineLanes: a platform row too (iOS WebKit's one-at-a-time compiler)   // audioDoor: a platform row (iOS's playback session), not a feature
const MEMORY_ROWS = new Set(['terrainSet', 'chartFarGround', 'chartStreaks']);   // chartFarGround: the far ground's 12 MB decoded at 48 m; a tablet the 96 m one
test('the tablet rule: every feature row for a tablet equals a desktop\'s at the same GPU level (layout, input and memory rows aside)', () => {
  for (const tab of TABLETS) for (const lvl of [0, 1, 2, 3]) {
    const t = make(tab, lvl).f, d = make('desktop', lvl).f;
    for (const n of Object.keys(POLICIES)) {
      if (LAYOUT_ROWS.has(n) || MEMORY_ROWS.has(n)) continue;
      assert.equal(t.feature(n).tier, d.feature(n).tier, `${tab} L${lvl} ${n}`);
    }
  }
});
test('the tablet rule: a tablet at L0 takes the full tiers and every hero feature; at L3 the lite tiers and no dive or Tessie', () => {
  const FULL = { townsTier: 'full', birdsTier: 'high', kayaksTier: 'full', fireworksTier: 'desktop', cockpitMaterials: 'full', fleetDetail: 'full', shoreSpray: 'full', ospreyDive: 'on', tessie: 'on',
    teaHouse: 'on', chartGround: 'live', islandGranite: 'full', arrival: 'on', fireworks: 'on', milkyWay: 'on', rainbow: 'on', storm: 'on', bloom: 'on', anchoredBoats: 'on', anchorDetail: 'on', birds: 'on', farTowns: 'on', lightningBolts: 'on' };
  const LITE = { ...FULL, townsTier: 'lite', birdsTier: 'low', kayaksTier: 'lite', fireworksTier: 'phone', cockpitMaterials: 'lite', fleetDetail: 'lite', shoreSpray: 'lite', ospreyDive: 'off', tessie: 'off' };
  for (const tab of TABLETS) {
    const a = make(tab, 0).f, b = make(tab, 3).f;
    for (const [n, w] of Object.entries(FULL)) assert.equal(a.feature(n).tier, w, `${tab} L0 ${n}`);
    for (const [n, w] of Object.entries(LITE)) assert.equal(b.feature(n).tier, w, `${tab} L3 ${n}`);
    // the memory row: a tablet keeps the phone grid set at every level; layout rows follow the screen and the finger
    assert.equal(a.feature('terrainSet').tier, 'phone', `${tab} terrainSet (memory)`); assert.equal(b.feature('terrainSet').tier, 'phone');
    assert.equal(a.feature('phoneCard').tier, 'off', `${tab} phoneCard`);
    assert.equal(a.feature('fingerTargets').tier, 'on', `${tab} fingerTargets`);
  }
  assert.equal(make('ipadPro', 0).f.feature('binoculars').tier, 'off', 'a finger-only tablet: no binoculars (input)');
  // a phone stays the lean sail sim at every level
  for (const lvl of [0, 3]) for (const n of ['fireworks', 'storm', 'bloom', 'birds', 'tessie', 'ospreyDive', 'teaHouse', 'islandGranite']) assert.notEqual(make('iphoneTurned', lvl).f.feature(n).tier, FULL[n], `phone L${lvl} ${n}`);
});

// owner, 2026-11-18: the phone's own thumb-first home card (v2/ui/phoneCard.js); every other device keeps the desktop card
const WANT_C = { ipadTrackpad: 'off', touchLaptop: 'off', smallDesktop: 'off', iphoneTurned: 'on', androidSideways: 'on', desktop: 'off' };
test('the six devices: the phone card (a phone only)', () => {
  for (const [dev, want] of Object.entries(WANT_C)) assert.equal(make(dev, LEVEL[dev]).f.feature('phoneCard').tier, want, `${dev} phoneCard`);
  for (const [dev, want] of Object.entries(WANT_C)) assert.equal(make(dev, LEVEL[dev]).f.feature('loadPhoneAdvice').tier, want, `${dev} loadPhoneAdvice (the loading page's Home Screen / computer lines, v2/ui/loadWords.js)`);
  for (const [dev, want] of Object.entries(WANT_C)) assert.equal(make(dev, LEVEL[dev]).f.feature('loadStillFireworks').tier, want === 'on' ? 'off' : 'on', `${dev} loadStillFireworks (no fireworks still on a phone, v2/ui/loadStills.js)`);
  assert.equal(make('desktop', 0, {}, '?profile=form:phone').f.feature('phoneCard').on, true, 'a desktop forced to a phone');
});

// (owner, 2026-11-18): the bed's big boulders on a desktop or a tablet at L0-L1; a phone and L2-L3 keep v1's one layer
const WANT_BB = { ipadTrackpad: 'full', touchLaptop: 'full', smallDesktop: 'full', iphoneTurned: 'lite', androidSideways: 'lite', desktop: 'full' };
test('the six devices: the bed\'s big boulders (a desktop or a tablet at L0-L1)', () => {
  for (const [dev, want] of Object.entries(WANT_BB)) assert.equal(make(dev, LEVEL[dev]).f.feature('bedBoulders').tier, want, `${dev} bedBoulders`);
  assert.equal(make('ipadTrackpad', 2).f.feature('bedBoulders').tier, 'lite', 'a tablet at L2');
  assert.equal(make('desktop', 0, {}, '?profile=form:phone').f.feature('bedBoulders').tier, 'lite', 'a desktop forced to a phone');
});

// (owner, 2026-11-17: "No fireworks, Milky Way, rainbow [on phones]. The phone is mainly for the sail sim."): desktop only on a phone
const WANT_P = {
  //                fireworks milkyWay rainbow birds  farTowns lightningBolts storm bloom anchorDetail anchoredBoats lensRain buildings   (round 2, owner 2026-11-17; storm, bloom and the ground tackle 2026-11-18; the boats at anchor 2026-11-18)
  ipadTrackpad:    ['on',     'on',    'on',   'on',  'on',    'on',          'on', 'on', 'on', 'on', 'on', 'on'],
  touchLaptop:     ['on',     'on',    'on',   'on',  'on',    'on',          'on', 'on', 'on', 'on', 'on', 'on'],
  smallDesktop:    ['on',     'on',    'on',   'on',  'on',    'on',          'on', 'on', 'on', 'on', 'on', 'on'],
  iphoneTurned:    ['off',    'off',   'off',  'off', 'off',   'off',         'off', 'off', 'off', 'off', 'off', 'off'],
  androidSideways: ['off',    'off',   'off',  'off', 'off',   'off',         'off', 'off', 'off', 'off', 'off', 'off'],
  desktop:         ['on',     'on',    'on',   'on',  'on',    'on',          'on', 'on', 'on', 'on', 'on', 'on'],
};
const NAMES_P = ['fireworks', 'milkyWay', 'rainbow', 'birds', 'farTowns', 'lightningBolts', 'storm', 'bloom', 'anchorDetail', 'anchoredBoats', 'lensRain', 'buildings'];  // lensRain: rain on the lens (owner 2026-11-24), only where the storm is

test('the six devices: the phone is for the sail sim (no fireworks, Milky Way, rainbow, birds, ski runs and far towns, or lightning bolts on a phone)', () => {
  for (const [dev, want] of Object.entries(WANT_P)) {
    const { f } = make(dev, LEVEL[dev]);
    NAMES_P.forEach((n, i) => assert.equal(f.feature(n).tier, want[i], `${dev} ${n}`));
    for (const n of NAMES_P) assert.equal(f.feature(n).fixed, true, `${n} is fixed at build`);
  }
  // a weak desktop GPU keeps them (the form decides, not the level); a capture keeps them unless ?profile= forces a phone
  for (const n of NAMES_P) {
    assert.equal(make('desktop', 3).f.feature(n).tier, 'on', `desktop L3 ${n}`);
    assert.equal(make('iphoneTurned', 1, { headless: true }).f.feature(n).tier, 'on', `capture ${n}`);
    assert.equal(make('desktop', 0, { headless: true, flags: { touch: '1' } }).f.feature(n).tier, 'on', `the phone golden (?touch=1) ${n}`);
    assert.equal(make('desktop', 0, { headless: true }, '?profile=form:phone').f.feature(n).tier, 'off', `?profile=form:phone ${n}`);
    assert.equal(make('iphoneTurned', 1, {}, '?profile=form:tablet').f.feature(n).tier, 'on', `?profile=form:tablet on a phone ${n}`);
  }
});

test('live features follow the page: the quiet skipper the flat controls\' mount, the shore spray the level; slow-compiler stops the retry', () => {
  const { f, pr } = make('iphoneTurned', 1);
  assert.equal(f.feature('quietSkipper').on, false);
  f.mounted('flatControls', true); assert.equal(f.feature('quietSkipper').on, true, 'the flat layout is up');
  f.mounted('flatControls', false); assert.equal(f.feature('quietSkipper').on, false);
  assert.equal(f.feature('shoreSpray').tier, 'full'); pr.setGpu(2); assert.equal(f.feature('shoreSpray').tier, 'lite', 'a level step down');
  assert.equal(make('desktop', 0, {}, '?profile=quirks:slow-compiler').f.feature('levelRetry').on, false);
  assert.equal(make('desktop', 0, { headless: true }).f.feature('pipelineDeferral').on, false, 'a capture builds everything first');
  assert.equal(make('desktop', 0, { flags: { pipes: 'all' } }).f.feature('pipelineDeferral').on, false);
});

// owner, 2026-11-17 ("For phones, the best experience is to build the shaders, then present"): a phone builds every pipeline before
// the modes; a capture, ?pipes=all and a forced form follow the deferral's own rule
test('buildAllFirst: a phone only, on a live page; a capture and ?pipes=all build everything first anyway; ?profile= forces the form', () => {
  assert.equal(make('iphoneTurned', 1).f.feature('buildAllFirst').fixed, true);
  assert.equal(make('iphoneTurned', 1, { headless: true }).f.feature('buildAllFirst').on, false, 'a capture: every pipeline before the first frame');
  assert.equal(make('androidSideways', 2, { flags: { pipes: 'all' } }).f.feature('buildAllFirst').on, false, '?pipes=all: the same');
  assert.equal(make('desktop', 0, {}, '?profile=form:phone').f.feature('buildAllFirst').on, true, 'a desktop forced to a phone');
  assert.equal(make('iphoneTurned', 1, {}, '?profile=form:tablet').f.feature('buildAllFirst').on, false, 'a phone forced to a tablet');
  assert.equal(make('desktop', 3).f.feature('buildAllFirst').on, false, 'a weak desktop GPU keeps the deferral (the form decides)');
  const { f, pr } = make('iphoneTurned', 1); assert.equal(f.feature('buildAllFirst').on, true); pr.setGpu(3); assert.equal(f.feature('buildAllFirst').on, true, 'fixed at build');
});

// Phase 2b: the in-game menu map is glass over the live lake on a desktop and a tablet, opaque with the lake paused on a phone
const WANT_G = { ipadTrackpad: 'on', touchLaptop: 'on', smallDesktop: 'on', iphoneTurned: 'off', androidSideways: 'off', desktop: 'on' };
test('the six devices: the menu map\'s glass (a phone is opaque)', () => {
  for (const [dev, want] of Object.entries(WANT_G)) assert.equal(make(dev, LEVEL[dev]).f.feature('chartGlass').tier, want, `${dev} chartGlass`);
});
// Setup over the live lake on a desktop and a tablet (no chart behind it); a phone's full-screen card keeps the lake paused
test('the six devices: Setup over the live scene (a phone keeps its full card and the paused lake)', () => {
  for (const [dev, want] of Object.entries(WANT_G)) assert.equal(make(dev, LEVEL[dev]).f.feature('setupScene').tier, want, `${dev} setupScene`);
  assert.equal(make('desktop', 0, {}, '?profile=form:phone').f.feature('setupScene').tier, 'off', 'a desktop forced to a phone');
});

// the busy lake (owner, 2026-11-18; v2/living/busyLake.js): up to 6 sailboats on a desktop or a tablet at L0-L1 (the tablet rule), 3 at L2-L3, 1 on a phone
const WANT_BL = { ipadTrackpad: 'full', touchLaptop: 'full', smallDesktop: 'full', iphoneTurned: 'off', androidSideways: 'off', desktop: 'full' };
test('the six devices: the busy lake (full on a desktop or tablet, lite on a weak GPU, none on a phone; ?traffic= overrides)', () => {
  for (const [dev, want] of Object.entries(WANT_BL)) assert.equal(make(dev, LEVEL[dev]).f.feature('busyLake').tier, want, `${dev} busyLake`);
  assert.equal(make('desktop', 2).f.feature('busyLake').tier, 'lite', 'a desktop at L2');
  assert.equal(make('ipadTrackpad', 2).f.feature('busyLake').tier, 'lite', 'a tablet at L2');
  assert.equal(make('desktop', 0, { flags: { traffic: '0' } }).f.feature('busyLake').tier, 'off');
  assert.equal(make('iphoneTurned', 1, { flags: { traffic: '1' } }).f.feature('busyLake').tier, 'full');
  assert.equal(make('iphoneTurned', 1, { headless: true }).f.feature('busyLake').tier, 'full', 'a capture: the full lake');
  assert.equal(make('desktop', 0, { headless: true }, '?profile=form:phone').f.feature('busyLake').tier, 'off');
});

// the regions' kayakers (owner, 2026-11-19; v2/living/busyLake.js residentKayaks) and the stage's staged pairs: one source of kayaks
const WANT_MR = { ipadTrackpad: 'on', touchLaptop: 'on', smallDesktop: 'on', iphoneTurned: 'off', androidSideways: 'off', desktop: 'on' };
test('boatMirrors: the boats\' mirrors in the water on a desktop or a tablet at L0-L1, none on a phone or at L2-L3; ?mirrors= overrides', () => {
  for (const [dev, want] of Object.entries(WANT_MR)) assert.equal(make(dev, LEVEL[dev]).f.feature('boatMirrors').tier, want, `${dev} boatMirrors`);
  assert.equal(make('ipadTrackpad', 2).f.feature('boatMirrors').tier, 'off', 'a tablet at L2');
  assert.equal(make('desktop', 3).f.feature('boatMirrors').tier, 'off', 'a desktop at L3');
  assert.equal(make('iphoneTurned', 1, { flags: { mirrors: '1' } }).f.feature('boatMirrors').tier, 'on', '?mirrors=1 on a phone');
  assert.equal(make('desktop', 0, { flags: { mirrors: '0' } }).f.feature('boatMirrors').tier, 'off', '?mirrors=0');
  assert.equal(make('iphoneTurned', 1, { headless: true }).f.feature('boatMirrors').tier, 'on', 'a capture: on');
  assert.equal(make('desktop', 0, { flags: { mirrors: 'all' } }).f.feature('boatMirrors').tier, 'all', '?mirrors=all: every boat\'s and kayak\'s (parked)');
});
const WANT_RK = { ipadTrackpad: ['on', 'off'], touchLaptop: ['on', 'off'], smallDesktop: ['on', 'off'], iphoneTurned: ['on', 'off'], androidSideways: ['on', 'off'], desktop: ['on', 'off'] };   // a phone has no kayaks at all (kayaksTier off)
test('the six devices: the regions\' kayakers wherever there are kayaks (a phone has none), the staged pairs only under ?regionkayaks=0', () => {
  for (const [dev, [rk, sk]] of Object.entries(WANT_RK)) { const { f } = make(dev, LEVEL[dev]); assert.equal(f.feature('regionKayaks').tier, rk, `${dev} regionKayaks`); assert.equal(f.feature('stagedKayaks').tier, sk, `${dev} stagedKayaks`); }
  assert.equal(make('desktop', 0, { flags: { regionkayaks: '0' } }).f.feature('stagedKayaks').tier, 'on', '?regionkayaks=0: the staged pairs back');
  assert.equal(make('iphoneTurned', 1, { headless: true }).f.feature('regionKayaks').tier, 'on', 'a capture: the regions\' kayakers');
});

// (owner, 2026-11-19): the water's detail on a desktop and a strong tablet, as the boats' mirrors
test('waterDetail: the variation layer and the persistent foam on a desktop or a tablet at L0-L1, none on a phone or at L2-L3; ?waterdetail= overrides', () => {
  for (const [dev, want] of Object.entries(WANT_MR)) assert.equal(make(dev, LEVEL[dev]).f.feature('waterDetail').tier, want, `${dev} waterDetail`);
  assert.equal(make('ipadTrackpad', 2).f.feature('waterDetail').tier, 'off', 'a tablet at L2');
  assert.equal(make('iphoneTurned', 1, { flags: { waterdetail: '1' } }).f.feature('waterDetail').tier, 'on', '?waterdetail=1 on a phone');
  assert.equal(make('desktop', 0, { flags: { waterdetail: '0' } }).f.feature('waterDetail').tier, 'off', '?waterdetail=0');
  assert.equal(make('iphoneTurned', 1, { headless: true }).f.feature('waterDetail').tier, 'on', 'a capture: on');
});
// (owner, 2026-11-20): the close rock on a desktop and a strong tablet, as the water's detail
test('meadowGround: the meadows\' ground layer on a desktop or a tablet at any level, none on a phone; ?meadow= overrides', () => {
  for (const [dev, want] of Object.entries(WANT_MR)) assert.equal(make(dev, LEVEL[dev]).f.feature('meadowGround').tier, want, `${dev} meadowGround`);
  assert.equal(make('ipadTrackpad', 2).f.feature('meadowGround').tier, 'on', 'a tablet at L2 (its Battery default)');
  assert.equal(make('iphoneTurned', 1, { flags: { meadow: '1' } }).f.feature('meadowGround').tier, 'on', '?meadow=1 on a phone');
  assert.equal(make('desktop', 0, { flags: { meadow: '0' } }).f.feature('meadowGround').tier, 'off', '?meadow=0 on a desktop');
});
test('rockDetail: the close rock on a desktop or a tablet at L0-L1, none on a phone or at L2-L3; ?rockdetail= overrides', () => {
  for (const [dev, want] of Object.entries(WANT_MR)) assert.equal(make(dev, LEVEL[dev]).f.feature('rockDetail').tier, want, `${dev} rockDetail`);
  assert.equal(make('ipadTrackpad', 2).f.feature('rockDetail').tier, 'off', 'a tablet at L2');
  assert.equal(make('desktop', 3).f.feature('rockDetail').tier, 'off', 'a desktop at L3');
  assert.equal(make('iphoneTurned', 1, { flags: { rockdetail: '1' } }).f.feature('rockDetail').tier, 'on', '?rockdetail=1 on a phone');
  assert.equal(make('desktop', 0, { flags: { rockdetail: '0' } }).f.feature('rockDetail').tier, 'off', '?rockdetail=0');
  assert.equal(make('iphoneTurned', 1, { headless: true }).f.feature('rockDetail').tier, 'on', 'a capture: on');
});
// the whole lake (2026-12-02): a phone holds one half of the lake's detail, a tablet or a desktop both (the form decides)
const WANT_LH = { ipadTrackpad: 'both', touchLaptop: 'both', smallDesktop: 'both', iphoneTurned: 'one', androidSideways: 'one', desktop: 'both' };
test('lakeHalf: a phone holds one half of the lake, a tablet or a desktop both', () => {
  for (const [dev, want] of Object.entries(WANT_LH)) assert.equal(make(dev, LEVEL[dev]).f.feature('lakeHalf').tier, want, `${dev} lakeHalf`);
  assert.equal(make('desktop', 0, { headless: true }, '?profile=form:phone').f.feature('lakeHalf').tier, 'one', '?profile=form:phone');
});
// the wide map (2026-12-02): the chart's far ground, a phone's raster a quarter the scale
const WANT_FG = { ipadTrackpad: 'mid', touchLaptop: 'full', smallDesktop: 'full', iphoneTurned: 'lite', androidSideways: 'lite', desktop: 'full' };
test('chartStreaks: the wind streaks\' cap follows the screen: a desktop full (300), a tablet mid (200), a phone lite (150)', async () => {
  const { streakCap } = await import('../ui/chart/windStreaks.js');
  const WANT = { ipadTrackpad: 'mid', touchLaptop: 'full', smallDesktop: 'full', iphoneTurned: 'lite', androidSideways: 'lite', desktop: 'full' };
  for (const [dev, want] of Object.entries(WANT)) assert.equal(make(dev, LEVEL[dev]).f.feature('chartStreaks').tier, want, `${dev} chartStreaks`);
  assert.deepEqual(['full', 'mid', 'lite'].map(streakCap), [300, 200, 150]);
});
test('chartFarGround: a phone takes the small far-ground raster, a tablet the 96 m far ground, a desktop the 48 m one', () => {
  for (const [dev, want] of Object.entries(WANT_FG)) assert.equal(make(dev, LEVEL[dev]).f.feature('chartFarGround').tier, want, `${dev} chartFarGround`);
  assert.equal(make('desktop', 0, { headless: true }, '?profile=form:phone').f.feature('chartFarGround').tier, 'lite', '?profile=form:phone');
  assert.equal(make('desktop', 0, { headless: true }, '?profile=form:tablet').f.feature('chartFarGround').tier, 'mid', '?profile=form:tablet');
  assert.equal(make('ipadTrackpad', 1, { headless: true }).f.feature('chartFarGround').tier, 'full', 'a capture: the full far ground');
});
// the phone is a demo, the iPad gets the cockpit (owner, 2026-12-08: "the phone probably should set quality as battery by default";
// the iPad: "And also change the default quality to battery")
const WANT_D = {
  //                qualityDefault batteryLadder pixelRaise forestThin extraModes pro caustics shoreField
  ipadTrackpad:    ['low',  'held',    'on', 'off', 'on', 'on', 'on', 'on'],
  touchLaptop:     ['auto', 'held',    'off', 'off', 'on', 'on', 'on', 'on'],
  smallDesktop:    ['auto', 'held',    'off', 'off', 'on', 'on', 'on', 'on'],
  iphoneTurned:    ['low',  'ceiling', 'off', 'on', 'off', 'off', 'off', 'off'],
  androidSideways: ['low',  'ceiling', 'off', 'on', 'off', 'off', 'off', 'off'],
  desktop:         ['auto', 'held',    'off', 'off', 'on', 'on', 'on', 'on'],
};
const NAMES_D = ['qualityDefault', 'batteryLadder', 'pixelRaise', 'forestThin', 'extraModes', 'pro', 'caustics', 'shoreField'];
test('the six devices: the phone demo and the iPad (Battery by default on a phone and a tablet, a ceiling on a phone, no pixel raise on a phone)', () => {
  for (const [dev, want] of Object.entries(WANT_D)) {
    const { f } = make(dev, LEVEL[dev]);
    NAMES_D.forEach((n, i) => assert.equal(f.feature(n).tier, want[i], `${dev} ${n}`));
  }
  // a finger-only iPad runs the desktop's cockpit: its trim rates and its help (the owner: "it should try to use the cockpit")
  for (const tab of ['ipadPro', 'ipadOld', 'androidTablet']) for (const n of ['deskTrim', 'keyHelp']) assert.equal(make(tab, 2).f.feature(n).tier, 'on', `${tab} ${n}`);
  for (const n of ['deskTrim', 'keyHelp']) assert.equal(make('iphoneTurned', 2).f.feature(n).tier, 'off', `phone ${n}`);
});
test('every policy is named in a six-device table, with its axes and a reason', () => {
  for (const [n, P] of Object.entries(POLICIES)) {
    assert.ok(n === 'nearClouds' || n === 'lakeHalf' || n === 'photo' || n === 'mapFull' || n === 'lensSpray' || n === 'chartFarGround' || n === 'chartStreaks' /* v2/tests/wind-streaks.test.mjs */ || NAMES.includes(n) || NAMES_B.includes(n) || NAMES_P.includes(n) || n === 'phoneCard' || n === 'loadPhoneAdvice' || n === 'loadStillFireworks' || n === 'chartGlass' || n === 'setupScene' || n === 'bedBoulders' || n === 'busyLake' || n === 'boatMirrors' || n === 'waterDetail' || n === 'rockDetail' || n === 'meadowGround' || n === 'regionKayaks' || n === 'stagedKayaks' || n === 'phoneClouds' /* v2/tests/phone-clouds.test.mjs */ || n === 'gennakerCloth' /* v2/tests/gennaker.test.mjs */ || n === 'boomDetail' /* v2/tests/boom-bag.test.mjs */ || n === 'brokenWater' /* v2/tests/broken-water.test.mjs */ || n === 'heroContact' /* v2/tests/hero-contact.test.mjs */ || n === 'craftContact' /* v2/tests/craft-contact.test.mjs */ || n === 'heroLace' /* v2/tests/hull-rim.test.mjs */ || n === 'heroLap' /* v2/tests/hull-water-shader.test.mjs */ || n === 'deckRopes' /* v2/tests/deck-ropes.test.mjs */ || n === 'crestSpray' /* v2/tests/crest-spray.test.mjs */ || n === 'paddleWheeler' /* v2/tests/paddle-wheeler.test.mjs */ || n === 'paddleboards' /* v2/tests/south-paddlers.test.mjs */ || n === 'crew' /* v2/tests/boat-crew.test.mjs */ || n === 'powerBoats' /* v2/tests/south-traffic.test.mjs */ || n === 'helicopters' /* v2/tests/helicopter.test.mjs */ || n === 'pro' /* v2/tests/dials-north-star.test.mjs */ || n === 'buildingsTier' /* v2/tests/buildings.test.mjs */ || n === 'harbourDetail' /* v2/tests/harbour.test.mjs */ || n === 'audioDoor' /* v2/tests/audio-door.test.mjs */ || n === 'nearTrees' || n === 'canopyMap' || n === 'pipelineLanes' || n === 'chartEdgePan' /* v2/tests/edge-pan.test.mjs */ || n === 'sunRays' /* v2/tests/sunRays.test.mjs */ || n === 'playGlider' /* v2/tests/glider-activity.test.mjs */ || n === 'landmarkDetail' /* v2/tests/vikingsholm.test.mjs */ || n === 'keyHelp' /* below */ || n === 'plainSky' /* below */ || n === 'sceneMsaa' || n === 'hdrResolve' || n === 'postAA' /* below */ || n === 'compileCover' /* below */ || NAMES_D.includes(n), `${n}: add it to a six-device table`);
    assert.ok(P.axes && P.why && typeof P.tier === 'function', n);
  }
});

test('sceneMsaa and compileCover: by the measured quirks (msaa-per-sample, held-compiler) on every device, never by the device itself', () => {
  for (const dev of Object.keys(LEVEL)) {
    assert.equal(make(dev, LEVEL[dev]).f.feature('sceneMsaa').tier, 'level', `${dev}: the levels' own MSAA`);
    assert.equal(make(dev, LEVEL[dev], {}, '?profile=quirks:msaa-per-sample').f.feature('sceneMsaa').tier, 'one', `${dev}: 1x where 4x shades each sample`);
    assert.equal(make(dev, LEVEL[dev]).f.feature('compileCover').tier, 'view', `${dev}: the card waits for the first view's groups`);
    assert.equal(make(dev, LEVEL[dev], {}, '?profile=quirks:held-compiler').f.feature('compileCover').tier, 'card', `${dev}: the whole build under the card`);
  }
});

test('hdrResolve and postAA: the tone resolve on every desktop and tablet but not the msaa-per-sample path, SMAA everywhere but a phone; a phone gets neither unless ?postaa=1', () => {
  for (const dev of Object.keys(LEVEL)) {
    const phone = dev === 'iphoneTurned' || dev === 'androidSideways';
    assert.equal(make(dev, LEVEL[dev]).f.feature('hdrResolve').on, !phone, `${dev}: the tone resolve`);
    assert.equal(make(dev, LEVEL[dev], {}, '?profile=quirks:msaa-per-sample').f.feature('hdrResolve').on, false, `${dev}: no 4x level on the msaa-per-sample path`);
    assert.equal(make(dev, LEVEL[dev]).f.feature('postAA').on, !phone, `${dev}: SMAA where the frame is at one sample`);
    assert.equal(make(dev, LEVEL[dev], { flags: { postaa: '1' } }).f.feature('postAA').on, true, `${dev}: ?postaa=1`);
    assert.equal(make(dev, LEVEL[dev], { flags: { postaa: '0' } }).f.feature('postAA').on, false, `${dev}: ?postaa=0`);
    assert.equal(make(dev, LEVEL[dev], { flags: { hdrresolve: '0' } }).f.feature('hdrResolve').on, false, `${dev}: ?hdrresolve=0`);
  }
  assert.equal(make('desktop', 0, { headless: true }).f.feature('hdrResolve').on, true, 'a capture (the goldens) resolves by tone');
  assert.equal(make('desktop', 0, { headless: true }, '?profile=form:phone').f.feature('postAA').on, false, 'a forced phone capture: no SMAA');
});

test('plainSky (v1): on after a recent boot GPU loss (boot-gpu-loss) or ?sky=fallback, on every device; never by the quirk in a capture; off with ?sky=full', () => {
  for (const dev of Object.keys(LEVEL)) assert.equal(make(dev, LEVEL[dev]).f.feature('plainSky').on, false, `${dev}: the sky precompute by default`);
  for (const dev of Object.keys(LEVEL)) assert.equal(make(dev, LEVEL[dev], {}, '?profile=quirks:boot-gpu-loss').f.feature('plainSky').on, true, `${dev} after a loss`);
  assert.equal(make('desktop', 0, { headless: true }, '?profile=quirks:boot-gpu-loss').f.feature('plainSky').on, false, 'a capture keeps the sky');
  assert.equal(make('desktop', 0, { headless: true, flags: { sky: 'fallback' } }).f.feature('plainSky').on, true, '?sky=fallback forces it');
  assert.equal(make('desktop', 0, { flags: { sky: 'full' } }, '?profile=quirks:boot-gpu-loss').f.feature('plainSky').on, false, '?sky=full forces the full sky');
});

test('play as Tessie under the water (phase 2a): full at L0-L1, lite at L2, none at L3 and on a phone', () => {
  assert.equal(make('desktop', 0).f.feature('tessieUnder').tier, 'full');
  assert.equal(make('desktop', 1).f.feature('tessieUnder').tier, 'full');
  assert.equal(make('desktop', 2).f.feature('tessieUnder').tier, 'lite');
  assert.equal(make('desktop', 3).f.feature('tessieUnder').tier, 'none');
  assert.equal(make('iphoneTurned', 0).f.feature('tessieUnder').tier, 'none');
});

test('the Tessie RPG skills\' effects: full at L0-L1, lite at L2 (half the spray), none at L3 and on a phone', () => {
  assert.equal(make('desktop', 0).f.feature('tessieSkillFx').tier, 'full');
  assert.equal(make('desktop', 1).f.feature('tessieSkillFx').tier, 'full');
  assert.equal(make('desktop', 2).f.feature('tessieSkillFx').tier, 'lite');
  assert.equal(make('desktop', 3).f.feature('tessieSkillFx').tier, 'none');
  assert.equal(make('iphoneTurned', 0).f.feature('tessieSkillFx').tier, 'none');
});

test('a weak desktop GPU (L2) takes the lite assets; a capture never does', () => {
  assert.equal(make('desktop', 2).f.feature('townsTier').tier, 'lite');
  assert.equal(make('desktop', 2).f.feature('terrainSet').tier, 'full', 'the terrain set follows the form only');
  const cap = make('iphoneTurned', 1, { headless: true }).f;
  for (const n of ['terrainSet', 'townsTier', 'kayaksTier', 'fireworksTier', 'flatControls']) assert.match(cap.feature(n).tier, /full|high|desktop|off/, `capture ${n}`);
});

test('the old URL flags are aliases: ?terrain, ?touch', () => {
  assert.equal(make('desktop', 0, { flags: { terrain: 'phone' } }).f.feature('terrainSet').tier, 'phone');
  assert.equal(make('desktop', 0, { flags: { terrain: 'phone' } }).f.feature('townsTier').tier, 'lite');
  assert.equal(make('desktop', 0, { headless: true, flags: { touch: '1' } }).f.feature('fireworksTier').tier, 'phone', 'the phone golden: ?touch=1');
  assert.equal(make('desktop', 0, { flags: { birddive: '0' } }).f.feature('ospreyDive').tier, 'off', '?birddive=0: no dive, no splash');
  assert.equal(make('desktop', 3).f.feature('ospreyDive').tier, 'off', 'off at L3');
  assert.equal(make('desktop', 2).f.feature('ospreyDive').tier, 'on', 'on at L2');
  assert.equal(make('desktop', 0, {}, '?profile=form:phone,input:touch,screen:compact').f.feature('flatControls').tier, 'on', '?profile= forces the device');
  // the flat controls on every phone (no upright cockpit or grid is left) and on a tablet's phone-sized frame, whatever the input
  assert.equal(make('desktop', 0, {}, '?profile=form:phone,input:mixed,screen:full').f.feature('flatControls').tier, 'on', 'a phone with a mouse');
  assert.equal(make('desktop', 0, {}, '?profile=form:tablet,input:mixed,screen:compact').f.feature('flatControls').tier, 'on', 'a tablet in a narrow split view');
  assert.equal(make('desktop', 0, {}, '?profile=form:tablet,input:mixed,screen:full').f.feature('flatControls').tier, 'off', 'a full tablet: the cockpit');
  assert.equal(make('desktop', 0, {}, '?profile=input:keys,screen:compact').f.feature('flatControls').tier, 'off', 'a desktop window dragged small: the cockpit');
});

test('fixed at build: a level step after the first read keeps an asset tier', () => {
  const { f, pr } = make('desktop', 0);
  assert.equal(f.feature('townsTier').tier, 'full');
  pr.setGpu(3);
  assert.equal(f.feature('townsTier').tier, 'full', 'decided at load, like the ladder\'s BUILD_KEYS');
  assert.ok(f.lines().every((l) => typeof l === 'string'));
});

test('bloom: ?bloom=0 turns it off everywhere, ?bloom=1 on everywhere (a phone too); a capture keeps it unless ?profile= forces a phone', () => {
  assert.equal(make('desktop', 0, { flags: { bloom: '0' } }).f.feature('bloom').on, false);
  assert.equal(make('iphoneTurned', 1, { flags: { bloom: '1' } }).f.feature('bloom').on, true);
  assert.equal(make('iphoneTurned', 1, { headless: true }).f.feature('bloom').on, true, 'a capture of a phone-sized page keeps it');
  assert.equal(make('desktop', 0, { headless: true }, '?profile=form:phone').f.feature('bloom').on, false, 'a forced phone');
  assert.equal(make('desktop', 3).f.feature('bloom').on, true, 'the form decides, not the level');
});

test('arrival: on every live page, a phone too (a camera ease only); off in a capture and an automated browser; ?arrival=0 off, ?arrival=1 on', () => {
  for (const dev of ['desktop', 'smallDesktop', 'touchLaptop', 'ipadTrackpad', 'iphoneTurned', 'androidSideways']) assert.equal(make(dev, LEVEL[dev]).f.feature('arrival').on, true, dev);
  assert.equal(make('desktop', 0, { headless: true }).f.feature('arrival').on, false, 'a capture: off');
  assert.equal(make('desktop', 0, { headless: true, flags: { arrival: '1' } }).f.feature('arrival').on, true, '?arrival=1 in a capture');
  assert.equal(make('desktop', 0, { flags: { arrival: '0' } }).f.feature('arrival').on, false, '?arrival=0');
});

// air mode's canopy map (v2/render/canopyMap.js): 1 m on a desktop or a tablet at L0-L1, 2 m at L2-L3, none on a phone (no air
// mode there)
const WANT_CM = { ipadTrackpad: 'full', touchLaptop: 'full', smallDesktop: 'full', iphoneTurned: 'off', androidSideways: 'off', desktop: 'full' };
test('the six devices: the canopy map (1 m on a desktop or a tablet, 2 m at L2-L3, none on a phone)', () => {
  for (const [dev, want] of Object.entries(WANT_CM)) assert.equal(make(dev, LEVEL[dev]).f.feature('canopyMap').tier, want, `${dev} canopyMap`);
  for (const lvl of [2, 3]) assert.equal(make('desktop', lvl).f.feature('canopyMap').tier, 'half', `desktop L${lvl}`);
  assert.equal(make('desktop', 0, { headless: true }).f.feature('canopyMap').tier, 'full', 'a capture');
});

// air mode's near cloud march (v2/render/cloudsNear.js): on a desktop or a tablet at L0-L1, off at L2-L3 (the iPad's Battery) and on a phone;
// ?nearclouds= pins it either way
const WANT_NC = { ipadTrackpad: 'on', touchLaptop: 'on', smallDesktop: 'on', iphoneTurned: 'off', androidSideways: 'off', desktop: 'on' };
test('the six devices: the near clouds (on at L0-L1 on a desktop or a tablet, off at L2-L3 and on a phone)', () => {
  for (const [dev, want] of Object.entries(WANT_NC)) assert.equal(make(dev, LEVEL[dev]).f.feature('nearClouds').tier, want, `${dev} nearClouds`);
  for (const lvl of [2, 3]) assert.equal(make('desktop', lvl).f.feature('nearClouds').tier, 'off', `desktop L${lvl}`);
  assert.equal(make('ipadTrackpad', 2).f.feature('nearClouds').tier, 'off', 'an iPad on Battery (L2)');
  assert.equal(make('desktop', 0, { headless: true }).f.feature('nearClouds').tier, 'on', 'a capture');
  assert.equal(make('desktop', 0, { flags: { nearclouds: '0' } }).f.feature('nearClouds').tier, 'off', '?nearclouds=0');
  assert.equal(make('desktop', 2, { flags: { nearclouds: '1' } }).f.feature('nearClouds').tier, 'on', '?nearclouds=1');
});

// the near trees (v2/forest/near.js): the real meshes for the trees big on the screen on a desktop or a tablet at L0-L1; a
// phone and L2-L3 keep the cards; a capture takes the meshes; ?neartrees= pins it either way
const WANT_N = { ipadTrackpad: 'mesh', touchLaptop: 'mesh', smallDesktop: 'mesh', iphoneTurned: 'cards', androidSideways: 'cards', desktop: 'mesh' };
test('the six devices: the near trees (meshes on a desktop or a tablet at L0-L1, cards on a phone and at L2-L3)', () => {
  for (const [dev, want] of Object.entries(WANT_N)) assert.equal(make(dev, LEVEL[dev]).f.feature('nearTrees').tier, want, `${dev} nearTrees`);
  for (const lvl of [2, 3]) assert.equal(make('desktop', lvl).f.feature('nearTrees').tier, 'cards', `desktop L${lvl}`);
  assert.equal(make('desktop', 0, { headless: true }).f.feature('nearTrees').tier, 'mesh', 'a capture');
  assert.equal(make('desktop', 0, { flags: { neartrees: '0' } }).f.feature('nearTrees').tier, 'cards', '?neartrees=0');
  assert.equal(make('iphoneTurned', 0, { flags: { neartrees: '1' } }).f.feature('nearTrees').tier, 'mesh', '?neartrees=1');
});

// Photo (Sail and Cruise) is off on a phone; the Action camera's spray drops
test('keyHelp: the keys panel on a desktop or a tablet (the iPad runs the cockpit, a finger-only one too); never on a finger-only phone, never in a capture', () => {
  const W = { ipadTrackpad: 'on', touchLaptop: 'on', smallDesktop: 'on', iphoneTurned: 'off', androidSideways: 'off', desktop: 'on' };
  for (const [dev, want] of Object.entries(W)) assert.equal(make(dev, LEVEL[dev]).f.feature('keyHelp').tier, want, dev);
  assert.equal(make('ipadPro', 0).f.feature('keyHelp').tier, 'on', 'a finger-only tablet: the desktop\'s panel (its H tab is a tap target)');
  assert.equal(make('desktop', 0, { headless: true }).f.feature('keyHelp').tier, 'off', 'a capture keeps it off (the goldens)');
  assert.equal(make('desktop', 0, { headless: true, flags: { keyhelp: '1' } }).f.feature('keyHelp').tier, 'on', '?keyhelp=1');
  assert.equal(make('iphoneTurned', 1, { flags: { keyhelp: '1' } }).f.feature('keyHelp').tier, 'on', '?keyhelp=1 on a phone');
  assert.equal(make('desktop', 0, { flags: { keyhelp: '0' } }).f.feature('keyHelp').tier, 'off', '?keyhelp=0');
  assert.ok(!POLICIES.keyHelp.fixed && POLICIES.keyHelp.axes === 'input, form', 'live, on the input and form axes');
});
test('mapFull: the map Full screen button on a desktop and a tablet, off on a phone; read from the form axis', () => {
  for (const dev of ['desktop', 'smallDesktop', 'touchLaptop', 'ipadTrackpad']) assert.equal(make(dev, 0).f.feature('mapFull').tier, 'on', dev);
  for (const dev of ['iphoneTurned', 'androidSideways']) assert.equal(make(dev, 0).f.feature('mapFull').tier, 'off', dev);
  assert.ok(POLICIES.mapFull.fixed && POLICIES.mapFull.axes === 'form');
});
test('photo: a desktop and a tablet have the button and the P key (any GPU level); a phone has neither, in a capture too', () => {
  for (const dev of ['desktop', 'smallDesktop', 'touchLaptop', 'ipadTrackpad']) for (const lvl of [0, 1, 2, 3]) assert.equal(make(dev, lvl).f.feature('photo').tier, 'on', `${dev} L${lvl}`);
  for (const dev of ['iphoneTurned', 'androidSideways']) for (const lvl of [0, 1, 2, 3]) assert.equal(make(dev, lvl).f.feature('photo').tier, 'off', `${dev} L${lvl}`);
  assert.equal(make('desktop', 0, { headless: true }, '?profile=form:phone').f.feature('photo').tier, 'off', '?profile=form:phone');
  assert.equal(make('desktop', 0, { headless: true }).f.feature('photo').on, true, 'a capture on a desktop keeps it');
  assert.ok(POLICIES.photo.fixed && POLICIES.photo.axes === 'form', 'read from the profile\'s form axis, never a width query or a user agent');
});
test('lensSpray: drops on the Action camera\'s lens on a desktop or a tablet at L0-L1; none on a phone or at L2-L3', () => {
  assert.equal(make('desktop', 0).f.feature('lensSpray').tier, 'on'); assert.equal(make('desktop', 1).f.feature('lensSpray').tier, 'on');
  assert.equal(make('desktop', 2).f.feature('lensSpray').tier, 'off'); assert.equal(make('desktop', 3).f.feature('lensSpray').tier, 'off');
  assert.equal(make('iphoneTurned', 0).f.feature('lensSpray').tier, 'off'); assert.equal(make('ipadTrackpad', 1).f.feature('lensSpray').tier, 'on');
});

test('unchanged live reads leave unrelated policies alone while profile, mount and override changes still publish', () => {
  const events = {}, dataset = {};
  let level = 'full', calls = 0;
  const profile = { get: () => level, on: (event, fn) => { events[event] = fn; } };
  const policies = {
    moving: { fixed: false, tier: (p) => p },
    other: { fixed: false, tier: (_, c, mounts) => { calls++; return mounts.other ? 'on' : 'off'; } },
    once: { fixed: true, tier: (p, c) => c.flags.pin || p },
  };
  const f = createFeatures({ profile, policies, doc: { documentElement: { dataset } } });
  assert.equal(f.feature('moving').tier, 'full');
  assert.equal(dataset.fOther, 'off');
  const first = calls;
  for (let i = 0; i < 20; i++) assert.equal(f.feature('moving').tier, 'full');
  assert.equal(calls, first);
  f.feature('once');
  assert.equal(dataset.fOnce, 'full');
  level = 'lite';
  events.change();
  assert.equal(dataset.fMoving, 'lite');
  assert.equal(dataset.fOnce, 'full');
  f.mounted('other', true);
  assert.equal(dataset.fOther, 'on');
  delete dataset.fOther;
  events.publish();
  assert.equal(dataset.fOther, 'on');
  f.configure({ flags: { pin: 'off' } });
  assert.equal(f.feature('once').tier, 'off');
  assert.equal(dataset.fOnce, 'off');
  level = 'full';
  assert.equal(f.feature('moving').tier, 'full');
  assert.equal(dataset.fMoving, 'full');
});
