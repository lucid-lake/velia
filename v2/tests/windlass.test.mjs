// The anchor's windlass buttons ▲ ▼ (v2/ui/windlass.js; the cockpit's ANCHOR: two push-buttons, no MOOR switch): ▼ drops the anchor
// (the crew's own drop), by a free ball picks it up, by a pier puts the lines on; ▲ weighs, lets go, casts off; the state for the rig
// (the lower ring while she is held, the upper while the windlass hauls, a pressed cap for PRESS_S); J unchanged; the harbour start;
// the baked pair in the rig (its caps and rings; REEF's rotary unchanged; the engine's push-button on the lever); the cockpit cell that
// runs each half; the grid keeps the rocker.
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
import { createWindlass, windlassState, PRESS_S, PIER_M } from '../ui/windlass.js';
import { createCockpitRig, PUSH_DIP } from '../render/cockpit/rig.js';
import { parseCockpit } from '../render/cockpit/asset.js';
import { installDom } from '../../tests/helpers/dom-helm.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function boat({ depth = 8, speed = 0, balls = [], piers = [], start = null, wind = null } = {}) {
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -depth, wind: { sample: (x, z, t) => (wind ?? steadyWind(0.02 * KN, 0))(x, z, t) }, start: start ?? { x: 0, z: 0, headingDeg: 90, speed } });
  const said = [];
  const sea = createSeamanship({ B, depthAt: () => depth, say: (id) => said.push(id), timeScale: 1, balls, piers, M: MOOR_V2 });
  B.sea = sea;
  const run = (secs) => { for (let i = 0; i < Math.round(secs * 60); i++) B.step(1 / 60, { steer: 0, pull: 0 }); };
  let t = 0;
  const w = createWindlass({ sea, now: () => t });
  return { B, sea, said, run, w, clock: { set: (v) => { t = v; }, get: () => t } };
}

test('▼ in open water drops the anchor (the crew\'s own drop); the lower ring lights while it is out; ▲ weighs it: the upper ring while the windlass hauls, both dark once it is stowed', () => {
  const { sea, run, w, clock } = boat();
  assert.deepEqual(w.state(), { up: false, down: false, on: false, hauling: false });
  assert.equal(w.press('down'), 'anchor');
  assert.equal(sea.tackle.mode, 'anchor');
  assert.equal(w.state().down, true, 'the cap shows pressed'); assert.equal(w.pressed, 'down');
  clock.set(PRESS_S + 0.01);
  assert.equal(w.state().down, false, 'and springs back');
  run(20);
  assert.ok(['down', 'held'].includes(sea.tackle.state.anchor.phase), sea.tackle.state.anchor.phase);
  assert.equal(w.state().on, true); assert.equal(w.mode, 'anchor');
  assert.equal(w.press('down'), 'none', '▼ while she is held does nothing');
  assert.equal(w.press('up'), 'weigh');
  run(1);
  assert.equal(windlassState(sea).hauling, true, 'the windlass hauls');
  assert.equal(w.state().on, false, 'the lower ring is dark while it comes in');
  run(60); clock.set(100);
  assert.equal(sea.tackle.mode, 'free'); assert.equal(sea.tackle.state.anchor.phase, 'stowed');
  assert.deepEqual(w.state(), { up: false, down: false, on: false, hauling: false });
  assert.equal(w.press('up'), 'none', '▲ with the anchor stowed does nothing');
});

test('▼ beside a free ball picks it up (no anchor down), the lower ring lit; ▲ lets it go', () => {
  const ball = { id: 'b1', x: 0, z: 0 };
  const { B, sea, run, w } = boat({ balls: [ball] });
  ball.x = sea.tackle.bow(B.state)[0] + 4.5; ball.z = B.state.z;   // 4.5 m off the roller: inside v2's reach
  run(0.5);
  assert.equal(w.press('down'), 'ball');
  assert.equal(sea.tackle.mode, 'moored');
  assert.notEqual(sea.tackle.state.anchor.phase, 'falling', 'no anchor went down');
  assert.equal(w.state().on, true); assert.equal(w.mode, 'moor');
  assert.equal(w.press('up'), 'letgo');
  assert.equal(sea.tackle.mode, 'free');
});

test('▼ by a ball too far to reach: the skipper\'s ball line, no anchor dropped in the field', () => {
  const ball = { id: 'b1', x: 0, z: 0 };
  const b = boat({ balls: [ball] });
  ball.x = b.sea.tackle.bow(b.B.state)[0] + 15; ball.z = b.B.state.z;
  b.run(0.5);
  assert.equal(b.w.press('down'), 'ball');
  assert.ok(b.said.includes('ball'), b.said.join());
  assert.equal(b.sea.tackle.mode, 'free');
});

test('J is unchanged: the anchor key drops and weighs (the buttons follow the state); by a free ball J picks it up and the lower ring reads held', () => {
  const { sea, run, w } = boat();
  sea.actions.anchor(); run(20);
  assert.equal(w.mode, 'anchor'); assert.equal(w.state().on, true);
  sea.actions.anchor();
  assert.equal(w.mode, 'up');
  const ball = { id: 'b1', x: 0, z: 0 };
  const b = boat({ balls: [ball] });
  ball.x = b.sea.tackle.bow(b.B.state)[0] + 4.5; ball.z = b.B.state.z; b.run(0.5);
  assert.equal(b.sea.actions.anchor(), 'moored');
  assert.equal(b.w.mode, 'moor');
});

test('the harbour start: in the slip the lower ring is lit; ▲ casts off ("Lines off."); the lever\'s first touch still casts off and starts the engine; ▼ by the pier puts the lines back on when she is stopped alongside', () => {
  const PIERS = piersOf(JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/piers.json'), 'utf8')));
  const ROW = listBirthplaces(CURRENT_WATERS).find((r) => r.id === 'harbour'), POSE = birthPose(ROW, { windDeg: 200 });
  const mk = () => {
    const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -7, wind: { sample: (x, z, t) => steadyWind(4, 200)(x, z, t) }, start: POSE });
    const said = [], sea = createSeamanship({ B, depthAt: () => 7, piers: PIERS, say: (id) => said.push(id), timeScale: 1 });
    B.sea = sea; sea.berth(POSE.berth);
    for (let i = 0; i < 60; i++) B.step(1 / 60, { steer: 0, pull: 0 });
    return { B, sea, said, w: createWindlass({ sea, now: () => 0 }) };
  };
  const a = mk();
  assert.equal(a.w.mode, 'moor'); assert.equal(a.w.state().on, true);
  assert.equal(a.w.press('up'), 'letgo');
  assert.equal(a.sea.berthed, false); assert.ok(a.said.includes('castOff'), a.said.join());
  assert.equal(a.sea.engine.on, false, 'casting off alone does not start the engine');
  // still alongside, stopped: ▼ is the lines (the pier within PIER_M), she is docked again
  assert.ok(a.sea.tackle.state.pierGap < PIER_M, `the pier is near (${a.sea.tackle.state.pierGap})`);
  assert.equal(a.w.press('down'), 'pier');
  assert.equal(a.sea.tackle.mode, 'docked');
  const b = mk();
  b.sea.actions.lever(-0.5);
  assert.equal(b.sea.berthed, false, 'the lever casts off');
  assert.ok(b.sea.engine.on || b.sea.engine.state === 'cranking', `the lever starts the engine (${b.sea.engine.state})`);
  assert.equal(b.w.mode, 'up');
});

// ---- the baked pair ----
const load = async (k) => { const a = await parseCockpit(gunzipSync(readFileSync(resolve(ROOT, `v2/assets/cockpit/${k}.ckb.gz`)))); return createCockpitRig(a.json, { coverFrames: a.coverFrames }); };
const matOfNode = (rig, n) => rig.matOf[rig.json.meshes.findIndex((m) => m.node === n)];

test('the baked windlass buttons (desktop, wide, phone): two caps and two rings; a pressed cap dips PUSH_DIP; the lower ring amber while held (faint with the cue), the upper while hauling; no ANCHOR toggle, no rotary; REEF\'s rotary as before; the engine\'s push-button on the lever lights while it runs', async () => {
  for (const k of ['desktop', 'wide', 'phone']) {
    const rig = await load(k), R = rig.json.roles, T = R.toggles.anchor;
    assert.equal(T.push, true, `${k}: ANCHOR is the push pair`); assert.equal(T.rotary, undefined);
    for (const n of [T.upCap, T.downCap, T.upRing, T.led]) assert.ok(Number.isInteger(n) && n >= 0 && n < rig.json.nodes.length, `${k}: node ${n}`);
    assert.equal(R.anchorWords, undefined, `${k}: no plate words`);
    const base = { reef: 1 / 3 }, z0 = rig.json.nodes[T.downCap].p[2];
    rig.set({ toggles: { ...base, anchor: { up: false, down: false, on: false, hauling: false } } }, 10);
    assert.equal(matOfNode(rig, T.led), R.ringOff); assert.equal(matOfNode(rig, T.upRing), R.ringOff);
    rig.set({ toggles: { ...base, anchor: { up: false, down: true, on: true, hauling: false } } }, 10);
    assert.ok(Math.abs(rig.nodes[T.downCap].p[2] - (z0 - PUSH_DIP)) < 1e-9, `${k}: the pressed cap dips (${rig.nodes[T.downCap].p[2]} vs ${z0})`);
    assert.equal(matOfNode(rig, T.led), R.amberOn, `${k}: the lower ring lit while held`);
    rig.set({ toggles: { ...base, anchor: { up: false, down: false, on: false, hauling: true } } }, 10);
    assert.ok(Math.abs(rig.nodes[T.downCap].p[2] - z0) < 1e-9, `${k}: the cap back up`);
    assert.equal(matOfNode(rig, T.upRing), R.amberOn, `${k}: the upper ring while the windlass hauls`); assert.equal(matOfNode(rig, T.led), R.ringOff);
    rig.set({ toggles: { ...base, anchor: { up: false, down: false, on: false, hauling: false } }, cue: { anchor: true } }, 10);
    assert.equal(matOfNode(rig, T.led), R.amberFaint, `${k}: the anchorage cue's faint ring`);
    // REEF: the A · 0 · 1 · 2 rotary as before (−120° … +120°, lit on A)
    const RF = R.toggles.reef, DEG = Math.PI / 180;
    rig.set({ toggles: { reef: 0, anchor: {} } }, 10);
    assert.ok(Math.abs(rig.nodes[RF.pivot].r[2] - 120 * DEG) < 1e-6);
    assert.equal(matOfNode(rig, RF.led), R.amberOn);
    // the engine's start / stop on the lever: the ring amber while it runs, the cap dipped while it cranks; no key switch recess
    assert.ok(R.eng && Number.isInteger(R.eng.cap) && Number.isInteger(R.eng.ring), `${k}: the engine's push-button`);
    const ez = rig.json.nodes[R.eng.cap].p[2];
    rig.set({ toggles: { reef: 0, anchor: {} }, engine: 'off' }, 10); assert.equal(matOfNode(rig, R.eng.ring), R.ringOff);
    rig.set({ toggles: { reef: 0, anchor: {} }, engine: 'cranking' }, 10); assert.ok(Math.abs(rig.nodes[R.eng.cap].p[2] - (ez - PUSH_DIP)) < 1e-9, `${k}: the cap dips while cranking`); assert.equal(matOfNode(rig, R.eng.ring), R.amberOn);
    rig.set({ toggles: { reef: 0, anchor: {} }, engine: 'running' }, 10); assert.ok(Math.abs(rig.nodes[R.eng.cap].p[2] - ez) < 1e-9); assert.equal(matOfNode(rig, R.eng.ring), R.amberOn);
    assert.equal(R.tach, null); assert.equal(R.needle, null);
    // MOOR's button shows only for DAWN (the lines are the windlass's)
    rig.set({ toggles: { reef: 0, anchor: {} }, moor: 'dawn' }, 10);
    assert.equal(rig.nodes[R.moor.g].visible, true); assert.equal(rig.nodes[R.moor.dawn].visible, true); assert.equal(rig.nodes[R.moor.lines].visible, false);
  }
});

test('the switch row (desktop bake): SAILS · the windlass pair · REEF left to right in one recess; the engine\'s button stands on the lever\'s box, left of the panel and below the knob', async () => {
  const rig = await load('desktop');
  rig.layout({ w: 1280, h: 720 });
  const P = (n) => rig.project(n);
  assert.ok(rig.has('key'), 'the hit layer\'s engine anchor');
  assert.ok(P('t:sails').x < P('t:anchor').x && P('t:anchor').x < P('t:reef').x, [P('t:sails').x, P('t:anchor').x, P('t:reef').x].map((v) => v.toFixed(0)).join(' '));
  assert.ok(P('key').x < P('t:sails').x - 20 && Math.abs(P('key').x - P('lever').x) < 6, `the engine's button on the lever's box (${P('key').x.toFixed(0)} vs lever ${P('lever').x.toFixed(0)})`);
  assert.ok(P('key').y > P('knob').y + 30, 'below the lever\'s knob');
  const gap = (a, b) => P(b).x - P(a).x;
  assert.ok(Math.abs(gap('t:sails', 't:anchor') - gap('t:anchor', 't:reef')) < 12, `the three parts spread evenly (${gap('t:sails', 't:anchor').toFixed(0)}, ${gap('t:anchor', 't:reef').toFixed(0)} px)`);
});

// ---- the cockpit's cell ----
test('the cockpit\'s ANCHOR cell is the push pair: a click on its upper half runs ▲, on the lower ▼, the rocker buttons too (never the toggle\'s throw); the grid keeps the rocker; DAWN takes MOOR\'s slot first', async () => {
  const dom = installDom();
  try {
    const { createToolDock } = await import('../../src/ui/toolDock.js');
    const { createControlPanel } = await import('../../src/stations/sloop/controlPanel.js');
    const runs = [];
    const dock = createToolDock();
    dock.register({ id: 'anchor', key: 'J', name: 'anchor', order: 31, action: () => runs.push('anchor'), visible: () => true });
    dock.register({ id: 'lines', key: '', name: 'lines', order: 46, action: () => runs.push('lines'), visible: () => true });
    dock.register({ id: 'dawn', key: '', name: 'wait for dawn', order: 45.5, action: () => runs.push('dawn'), visible: () => true });
    const panel = createControlPanel({ dock, knobs: { anchor: (h) => runs.push(`press:${h}`) }, dawnFirst: true });
    const cell = panel.el.querySelector('.c[data-id=anchor]');
    const lay = { cells: { sails: { x: 0, y: 0, w: 44, h: 44 }, anchor: { x: 50, y: 0, w: 60, h: 60 }, lines: { x: 120, y: 0, w: 48, h: 48 } } };
    panel.place({ x: 0, y: 0, w: 300, h: 80 }, 'cockpit', lay); panel.update(0.1);
    cell.querySelector('.rk button[data-h=up]').click(); cell.querySelector('.rk button[data-h=down]').click();
    assert.deepEqual(runs, ['press:up', 'press:down']);
    runs.length = 0; cell.click();   // a click on the cell itself (no rect in this DOM): the lower half
    assert.deepEqual(runs, ['press:down']);
    const lines = panel.el.querySelector('.c[data-id=lines]');
    assert.equal(lines.querySelector('.w').textContent, 'DAWN', 'DAWN first, though the lines are up too');
    lines.click(); assert.equal(runs.at(-1), 'dawn');
    panel.place({ x: 0, y: 0, w: 300, h: 80 }, 'grid'); panel.update(0.1);
    runs.length = 0; cell.querySelector('.rk button[data-h=down]').click();
    assert.deepEqual(runs, ['anchor'], 'the grid keeps the rocker');
    panel.dispose();
  } finally { dom.restore?.(); }
});
