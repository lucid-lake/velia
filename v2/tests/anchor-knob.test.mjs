// The anchor's rotary UP · ANCHOR · MOOR (v2/ui/anchorKnob.js; the cockpit's ANCHOR toggle and MOOR's button made one knob, built as
// the reef selector): its stops for the boat's state, a click's step, the seamanship's own actions behind each turn, MOOR springing back
// when nothing is in reach (the skipper's own line), J unchanged, the harbour start's cast-off and the lever's engine start; the baked
// knob in the rig (its turn, lamp and name plate; REEF's unchanged); the cockpit cell that runs it; the phone's rows unchanged.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { createBoatSim, waterFor, KN } from '../sim/boat.js';
import { createSeamanship, piersOf } from '../sim/seamanship.js';
import { steadyWind } from '../../src/sim/boat.js';
import { MOOR_V2 } from '../sim/moorings.js';
import { listBirthplaces, birthPose } from '../sim/birthplace.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { createAnchorKnob, anchorStop, anchorLever, nextAnchor, SPRING_S, ANCHOR_STOPS } from '../ui/anchorKnob.js';
import { createCockpitRig } from '../render/cockpit/rig.js';
import { parseCockpit } from '../render/cockpit/asset.js';
import { installDom } from '../../tests/helpers/dom-helm.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const DEG = Math.PI / 180;

function boat({ depth = 8, speed = 0, balls = [] } = {}) {
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -depth, wind: { sample: (x, z, t) => steadyWind(0.02 * KN, 0)(x, z, t) }, start: { x: 0, z: 0, headingDeg: 90, speed } });
  const said = [];
  const sea = createSeamanship({ B, depthAt: () => depth, say: (id) => said.push(id), timeScale: 1, balls, M: MOOR_V2 });
  B.sea = sea;
  const run = (secs) => { for (let i = 0; i < Math.round(secs * 60); i++) B.step(1 / 60, { steer: 0, pull: 0 }); };
  let t = 0;
  const knob = createAnchorKnob({ sea, now: () => t });
  return { B, sea, said, run, knob, clock: { set: (v) => { t = v; }, get: () => t } };
}

test('the stops and a click\'s step: UP 0 · ANCHOR ½ · MOOR 1; UP steps to MOOR only by a ball or a pier, else to ANCHOR; both step back to UP', () => {
  assert.deepEqual([...ANCHOR_STOPS], ['up', 'anchor', 'moor']);
  assert.deepEqual(ANCHOR_STOPS.map(anchorLever), [0, 0.5, 1]);
  assert.equal(nextAnchor('up', false), 'anchor');
  assert.equal(nextAnchor('up', true), 'moor');
  assert.equal(nextAnchor('anchor', true), 'up');
  assert.equal(nextAnchor('moor', false), 'up');
});

test('ANCHOR: a click drops the anchor (the crew\'s own drop), the knob stands on ANCHOR; a click weighs it and the knob stands on UP at once', () => {
  const { sea, run, knob } = boat();
  assert.equal(knob.stop, 'up'); assert.equal(knob.lever(), 0);
  assert.equal(knob.step(), 'anchor');
  assert.equal(sea.tackle.mode, 'anchor');
  run(20);
  assert.equal(anchorStop(sea), 'anchor'); assert.equal(knob.lever(), 0.5);
  assert.ok(['down', 'held'].includes(sea.tackle.state.anchor.phase), sea.tackle.state.anchor.phase);
  assert.equal(knob.step(), 'up', 'the anchor coming in reads UP');
  run(60);
  assert.equal(sea.tackle.mode, 'free'); assert.equal(sea.tackle.state.anchor.phase, 'stowed');
  assert.equal(knob.lever(), 0);
});

test('MOOR beside a free ball: a click picks it up (no anchor down), the knob on MOOR; a click lets it go, back to UP', () => {
  const ball = { id: 'b1', x: 0, z: 0 };
  const { B, sea, run, knob } = boat({ balls: [ball] });
  ball.x = sea.tackle.bow(B.state)[0] + 4.5; ball.z = B.state.z;   // 4.5 m off the roller: inside v2's reach
  run(0.5);
  assert.ok(sea.linesUp(), 'the old MOOR button would show here');
  assert.equal(knob.step(), 'moor');
  assert.equal(sea.tackle.mode, 'moored');
  assert.notEqual(sea.tackle.state.anchor.phase, 'falling', 'no anchor went down');
  assert.equal(knob.lever(), 1); assert.equal(knob.spring, false);
  assert.equal(knob.step(), 'up');
  assert.equal(sea.tackle.mode, 'free');
});

test('MOOR with nothing in reach springs back: the knob shows MOOR for SPRING_S, then UP; the skipper says why (the ball line when one is near)', () => {
  // nothing near at all: no line (as the old MOOR button, which did not show), the knob back on UP
  const a = boat();
  assert.equal(a.knob.turn('moor'), 'up');
  assert.equal(a.sea.tackle.mode, 'free');
  assert.equal(a.knob.lever(), 1, 'it shows MOOR a moment');
  a.clock.set(SPRING_S + 0.01);
  assert.equal(a.knob.lever(), 0, 'then springs back to UP');
  // a ball 15 m off: too far to pick up; the skipper's ball line, and the spring-back
  const ball = { id: 'b1', x: 0, z: 0 };
  const b = boat({ balls: [ball] });
  ball.x = b.sea.tackle.bow(b.B.state)[0] + 15; ball.z = b.B.state.z;
  b.run(0.5);
  assert.equal(b.knob.step(), 'up', 'a click by a far ball tries MOOR and springs back');
  assert.ok(b.said.includes('ball'), b.said.join());
  assert.equal(b.knob.spring, true); assert.equal(b.knob.lever(), 1);
  assert.equal(b.sea.tackle.mode, 'free', 'no anchor dropped instead');
});

test('J is unchanged: the anchor key drops and weighs (the knob follows the state); by a free ball J picks it up and the knob reads MOOR', () => {
  const { sea, run, knob } = boat();
  sea.actions.anchor(); run(20);
  assert.equal(knob.stop, 'anchor');
  sea.actions.anchor();
  assert.equal(knob.stop, 'up');
  const ball = { id: 'b1', x: 0, z: 0 };
  const b = boat({ balls: [ball] });
  ball.x = b.sea.tackle.bow(b.B.state)[0] + 4.5; ball.z = b.B.state.z; b.run(0.5);
  assert.equal(b.sea.actions.anchor(), 'moored');
  assert.equal(b.knob.stop, 'moor');
});

test('the harbour start: in the slip the knob stands on MOOR; turning it to UP casts off ("Lines off."); the lever\'s first touch still casts off and starts the engine', () => {
  const PIERS = piersOf(JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/piers.json'), 'utf8')));
  const ROW = listBirthplaces(CURRENT_WATERS).find((r) => r.id === 'harbour'), POSE = birthPose(ROW, { windDeg: 200 });
  const mk = () => {
    const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -7, wind: { sample: (x, z, t) => steadyWind(4, 200)(x, z, t) }, start: POSE });
    const said = [], sea = createSeamanship({ B, depthAt: () => 7, piers: PIERS, say: (id) => said.push(id), timeScale: 1 });
    B.sea = sea; sea.berth(POSE.berth);
    for (let i = 0; i < 60; i++) B.step(1 / 60, { steer: 0, pull: 0 });
    return { B, sea, said, knob: createAnchorKnob({ sea, now: () => 0 }) };
  };
  const a = mk();
  assert.equal(a.knob.stop, 'moor'); assert.equal(a.knob.lever(), 1);
  assert.equal(a.knob.step(), 'up');
  assert.equal(a.sea.berthed, false); assert.ok(a.said.includes('castOff'), a.said.join());
  assert.equal(a.sea.engine.on, false, 'casting off alone does not start the engine');
  const b = mk();
  b.sea.actions.lever(-0.5);
  assert.equal(b.sea.berthed, false, 'the lever casts off');
  assert.ok(b.sea.engine.on || b.sea.engine.state === 'cranking', `the lever starts the engine (${b.sea.engine.state})`);
  assert.equal(b.knob.stop, 'up');
});

// ---- the baked knob ----
const load = async (k) => { const a = await parseCockpit(gunzipSync(readFileSync(resolve(ROOT, `v2/assets/cockpit/${k}.ckb.gz`)))); return createCockpitRig(a.json, { coverFrames: a.coverFrames }); };

test('the baked anchor rotary (desktop, wide, phone): three stops at −90°, 0°, +90°, its lamp lit past UP (faint with the cue on UP), its name plate swaps; no ANCHOR toggle; REEF\'s four stops as before', async () => {
  for (const k of ['desktop', 'wide', 'phone']) {
    const rig = await load(k), R = rig.json.roles, T = R.toggles.anchor;
    assert.equal(T.rotary, true, `${k}: ANCHOR is a rotary`);
    assert.deepEqual(T.stops, [-90, 0, 90]);
    assert.equal(R.anchorWords.length, 3);
    const base = { reef: 1 / 3 };
    for (const [v, deg, lamp] of [[0, 90, R.ledOff], [0.5, 0, R.amberOn], [1, -90, R.amberOn]]) {
      rig.set({ toggles: { ...base, anchor: v } }, 10);
      assert.ok(Math.abs(rig.nodes[T.pivot].r[2] - deg * DEG) < 1e-6, `${k} ${v}: the knob at ${deg}° (${(rig.nodes[T.pivot].r[2] / DEG).toFixed(1)})`);
      const mesh = rig.json.meshes.findIndex((m) => m.node === T.led);
      assert.equal(rig.matOf[mesh], lamp, `${k} ${v}: the lamp`);
      R.anchorWords.forEach((n, i) => assert.equal(rig.nodes[n].visible, i === Math.round(v * 2), `${k} ${v}: plate word ${i}`));
    }
    rig.set({ toggles: { ...base, anchor: 0 }, cue: { anchor: true } }, 10);
    assert.equal(rig.matOf[rig.json.meshes.findIndex((m) => m.node === T.led)], R.amberFaint, `${k}: the anchorage cue's faint lamp on UP`);
    // REEF: the A · 0 · 1 · 2 rotary as before (−120° … +120°, lit on A)
    const RF = R.toggles.reef;
    assert.equal(RF.stops, undefined);
    rig.set({ toggles: { reef: 0, anchor: 0 } }, 10);
    assert.ok(Math.abs(rig.nodes[RF.pivot].r[2] - 120 * DEG) < 1e-6);
    assert.equal(rig.matOf[rig.json.meshes.findIndex((m) => m.node === RF.led)], R.amberOn);
    // MOOR's button shows only for DAWN now (the lines are the knob's)
    rig.set({ toggles: { reef: 0, anchor: 0 }, moor: 'dawn' }, 10);
    assert.equal(rig.nodes[R.moor.g].visible, true); assert.equal(rig.nodes[R.moor.dawn].visible, true); assert.equal(rig.nodes[R.moor.lines].visible, false);
  }
});

test('the switch row (desktop bake): SAILS · the anchor rotary · REEF left to right; the panel closes up to the engine panel, which keeps its key', async () => {
  const rig = await load('desktop');
  rig.layout({ w: 1280, h: 720 });
  const x = (n) => rig.project(n).x;
  assert.ok(rig.has('key'), 'the engine key stays');
  assert.ok(x('key') < x('t:sails') && x('t:sails') < x('t:anchor') && x('t:anchor') < x('t:reef'), [x('key'), x('t:sails'), x('t:anchor'), x('t:reef')].map((v) => v.toFixed(0)).join(' '));
});

// ---- the cockpit's cell ----
test('the cockpit\'s ANCHOR cell is the rotary: a click runs the knob (never the toggle\'s half); the grid keeps the rocker; DAWN takes MOOR\'s slot first', async () => {
  const dom = installDom();
  try {
    const { createToolDock } = await import('../../src/ui/toolDock.js');
    const { createControlPanel } = await import('../../src/stations/sloop/controlPanel.js');
    const runs = [];
    const dock = createToolDock();
    dock.register({ id: 'anchor', key: 'J', name: 'anchor', order: 31, action: () => runs.push('anchor'), visible: () => true });
    dock.register({ id: 'lines', key: '', name: 'lines', order: 46, action: () => runs.push('lines'), visible: () => true });
    dock.register({ id: 'dawn', key: '', name: 'wait for dawn', order: 45.5, action: () => runs.push('dawn'), visible: () => true });
    const panel = createControlPanel({ dock, knobs: { anchor: () => runs.push('knob') }, dawnFirst: true });
    const cell = panel.el.querySelector('.c[data-id=anchor]');
    const lay = { cells: { sails: { x: 0, y: 0, w: 44, h: 44 }, anchor: { x: 50, y: 0, w: 60, h: 60 }, lines: { x: 120, y: 0, w: 48, h: 48 } } };
    panel.place({ x: 0, y: 0, w: 300, h: 80 }, 'cockpit', lay); panel.update(0.1);
    cell.click(); cell.querySelector('.rk button').click();
    assert.deepEqual(runs, ['knob', 'knob']);
    const lines = panel.el.querySelector('.c[data-id=lines]');
    assert.equal(lines.querySelector('.w').textContent, 'DAWN', 'DAWN first, though the lines are up too');
    lines.click(); assert.equal(runs.at(-1), 'dawn');
    panel.place({ x: 0, y: 0, w: 300, h: 80 }, 'grid'); panel.update(0.1);
    runs.length = 0; cell.querySelector('.rk button[data-h=down]').click();
    assert.deepEqual(runs, ['anchor'], 'the grid keeps the rocker');
    panel.dispose();
  } finally { dom.restore?.(); }
});
