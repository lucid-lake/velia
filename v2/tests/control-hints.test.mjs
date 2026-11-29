// The cockpit's MOOR toggle and the control hints (2026-11-28): the MOOR row moors to a ball in reach and lets go (the seamanship's lines);
// the hints (v2/ui/controlHints.js) name the switch to flip once per situation, with a cooldown, and glow it while the situation holds;
// the lean skipper classes the lines as repeatable tips; the baked row SAILS · MOOR · ANCHOR · REEF with the engine's button on the lever;
// the rig lights a toggle's lamp faintly on its cue and the engine's ring on its.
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
import { createControlHints, hintWants, HINT } from '../ui/controlHints.js';
import { HINT_NOTES } from '../ui/seamanship.js';
import { LEAN_CLASS, LEAN_REPEAT, TIP } from '../ui/leanSkipper.js';
import { createCockpitRig } from '../render/cockpit/rig.js';
import { parseCockpit } from '../render/cockpit/asset.js';
import { COCKPIT_CELLS, COCKPIT_ONLY } from '../../src/stations/sloop/controlPanel.js';
import { CONTROL_TIPS } from '../ui/controlTips.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

function boat({ depth = 8, speed = 0, balls = [], piers = [], start = null } = {}) {
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -depth, wind: { sample: (x, z, t) => steadyWind(0.02 * KN, 0)(x, z, t) }, start: start ?? { x: 0, z: 0, headingDeg: 90, speed } });
  const said = [];
  const sea = createSeamanship({ B, depthAt: () => depth, say: (id) => said.push(id), timeScale: 1, balls, piers, M: MOOR_V2 });
  B.sea = sea;
  const run = (secs) => { for (let i = 0; i < Math.round(secs * 60); i++) B.step(1 / 60, { steer: 0, pull: 0 }); };
  let t = 0;
  const h = createControlHints({ sea, B, now: () => t });
  return { B, sea, said, run, h, clock: { set: (v) => { t = v; }, get: () => t } };
}

test('the MOOR toggle\'s action (the seamanship\'s lines): beside a free ball it moors, again it lets go; by a far ball the skipper says how, nothing moors', () => {
  const ball = { id: 'b1', x: 0, z: 0 };
  const { B, sea, run } = boat({ balls: [ball] });
  ball.x = sea.tackle.bow(B.state)[0] + 4.5; ball.z = B.state.z; run(0.5);
  assert.equal(sea.actions.lines(), 'moored'); assert.equal(sea.tackle.mode, 'moored');
  assert.equal(sea.actions.lines(), 'mooring'); assert.equal(sea.tackle.mode, 'free');
  const b = boat({ balls: [{ id: 'b2', x: 0, z: 0 }] });
  b.sea.tackle; b.run(0.1);
  const far = boat({ balls: [ball] }); ball.x = far.sea.tackle.bow(far.B.state)[0] + 15; far.run(0.5);
  assert.equal(far.sea.actions.lines(), 'none'); assert.ok(far.said.includes('ball'), far.said.join()); assert.equal(far.sea.tackle.mode, 'free');
});

test('the hints: a ball in reach wants MOOR; the line fires once after HOLD_S, the glow holds while the ball is near, mooring ends it; the same ball again says nothing inside COOL_S', () => {
  const ball = { id: 'b1', x: 0, z: 0 };
  const { B, sea, run, h, clock } = boat({ balls: [ball] });
  ball.x = sea.tackle.bow(B.state)[0] + 20; ball.z = B.state.z; run(0.5);
  assert.deepEqual(h.step(), { cue: { sails: false, moor: true, anchor: false, engine: false }, say: null }, 'the glow at once, the line not yet');
  clock.set(HINT.HOLD_S + 0.1);
  assert.equal(h.step().say, 'moorHint', 'the line once the situation has held');
  clock.set(HINT.HOLD_S + 1); assert.equal(h.step().say, null, 'not again');
  ball.x = sea.tackle.bow(B.state)[0] + 4.5; run(0.5);
  assert.equal(sea.actions.lines(), 'moored');
  assert.deepEqual(h.step().cue, { sails: false, moor: false, anchor: false, engine: false }, 'moored: no glow');
  sea.actions.lines(); clock.set(HINT.HOLD_S + 5); h.step();
  clock.set(HINT.HOLD_S + 5 + HINT.HOLD_S + 0.1);
  assert.equal(h.step().say, null, 'back in reach inside the cooldown: the glow, no line');
  assert.equal(h.step().cue.moor, true);
  clock.set(HINT.COOL_S + 20);
  assert.equal(h.step().say, 'moorHint', 'after the cooldown, the new situation (begun after the let-go) says it again');
  clock.set(HINT.COOL_S + 21); assert.equal(h.step().say, null);
});

test('the hints: inside a charted anchorage ANCHOR; the sails down and clear of the harbour SAILS after SAILS_WAIT_S; drifting with no engine the engine too; never in a race or under a pilot', () => {
  const a = boat();
  // the anchorage: the seamanship's own cue (sea.cue.spot) drives it; stand in for it
  const fake = { tackle: a.sea.tackle, stopping: null, berthed: false, weighing: null, cue: { spot: { id: 'x' } }, ballNear: () => Infinity, furlWant: 0, engine: { on: false }, inBasin: false };
  assert.deepEqual(hintWants({ sea: fake, B: a.B }), { moor: false, pier: false, anchor: true, sails: false, engine: false });
  assert.deepEqual(hintWants({ sea: fake, B: a.B, race: true }), { moor: false, pier: false, anchor: false, sails: false, engine: false });
  assert.deepEqual(hintWants({ sea: fake, B: a.B, pilot: true }), { moor: false, pier: false, anchor: false, sails: false, engine: false });
  // the sails down, drifting, no engine: SAILS and the engine
  const { sea, run, h, clock } = boat();
  sea.actions.sails(); run(12);
  assert.ok((sea.furlWant ?? 0) >= 0.5 && (B0(sea) ?? 1) >= 0.5, 'the sails are down');
  let r = h.step();
  assert.deepEqual(r.cue, { sails: true, moor: false, anchor: false, engine: true });
  clock.set(HINT.SAILS_WAIT_S + 0.1); r = h.step(); assert.equal(r.say, 'sailsHint');
  clock.set(HINT.DRIFT_S + 0.1); r = h.step(); assert.equal(r.say, 'engineHint');
  sea.actions.engine(); run(1);
  assert.deepEqual(h.step().cue, { sails: true, moor: false, anchor: false, engine: false }, 'the engine running: SAILS alone stays wanted');
  sea.actions.sails(); run(1);
  assert.deepEqual(h.step().cue, { sails: false, moor: false, anchor: false, engine: false }, 'the sails going up: nothing wanted');
  function B0(s) { return s.ctl?.furl; }
});

test('the harbour start: tied up in the slip MOOR is lit and nothing is wanted; after the cast-off (the lever) the pier hint does not fire while she still lies alongside under way; the lines back on by the pier', () => {
  const PIERS = piersOf(JSON.parse(readFileSync(resolve(ROOT, 'v2/assets/towns/piers.json'), 'utf8')));
  const ROW = listBirthplaces(CURRENT_WATERS).find((r) => r.id === 'harbour'), POSE = birthPose(ROW, { windDeg: 200 });
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: () => -7, wind: { sample: (x, z, t) => steadyWind(4, 200)(x, z, t) }, start: POSE });
  const said = [], sea = createSeamanship({ B, depthAt: () => 7, piers: PIERS, say: (id) => said.push(id), timeScale: 1 });
  B.sea = sea; sea.berth(POSE.berth);
  for (let i = 0; i < 60; i++) B.step(1 / 60, { steer: 0, pull: 0 });
  let t = 0; const h = createControlHints({ sea, B, now: () => t });
  assert.equal(sea.tackle.mode === 'docked' || !!sea.berthed, true);
  assert.deepEqual(h.step().cue, { sails: false, moor: false, anchor: false, engine: false }, 'in the slip: nothing wanted');
  sea.actions.lines();   // MOOR up: the cast-off
  assert.equal(sea.berthed, false); assert.ok(said.includes('castOff'));
  const w = hintWants({ sea, B });
  assert.equal(w.pier, true, 'stopped alongside: the pier hint wants MOOR (she can tie up again)');
  assert.equal(sea.actions.lines(), 'docked', 'MOOR down by the pier: the lines on again');
});

test('the lines are repeatable tips for the lean skipper; the words name the switch; none is voiced', () => {
  for (const id of ['moorHint', 'pierHint', 'anchorHint', 'sailsHint', 'engineHint']) {
    assert.equal(LEAN_CLASS[`sea.${id}`], TIP, id); assert.ok(LEAN_REPEAT[`sea.${id}`]?.everyS >= 30, id);
    assert.equal(HINT_NOTES[id].speak, null); assert.ok(/MOOR|ANCHOR|SAILS|engine/.test(HINT_NOTES[id].text), HINT_NOTES[id].text);
  }
});

test('the cockpit\'s cells and tips: MOOR is a rocker cell of the cockpit only; every cell has its pill row', () => {
  assert.deepEqual(COCKPIT_CELLS, ['sails', 'moor', 'anchor', 'reef', 'engine', 'lines']);
  assert.equal(COCKPIT_ONLY[0][0], 'moor'); assert.equal(COCKPIT_ONLY[0][2], 'rocker');
  for (const id of ['sails', 'moor', 'anchor', 'reef', 'engine']) assert.ok(CONTROL_TIPS.some((r) => r.sel === `.lk-cp .c[data-id=${id}]`), `a tip row for ${id}`);
});

// ---- the baked row and the rig ----
const load = async (k) => { const a = await parseCockpit(gunzipSync(readFileSync(resolve(ROOT, `v2/assets/cockpit/${k}.ckb.gz`)))); return createCockpitRig(a.json, { coverFrames: a.coverFrames }); };
const matOfNode = (rig, n) => rig.matOf[rig.json.meshes.findIndex((m) => m.node === n)];

test('the bake (desktop, wide, phone): SAILS · MOOR · ANCHOR toggles and REEF\'s rotary; each toggle\'s lamp lit on, faint on its cue; the engine\'s button on the lever: amber running, faint on its cue, dipped cranking; no key recess', async () => {
  for (const k of ['desktop', 'wide', 'phone']) {
    const rig = await load(k), R = rig.json.roles;
    for (const id of ['sails', 'moor', 'anchor']) assert.equal(R.toggles[id].rotary, undefined, `${k}: ${id} is a toggle`);
    assert.equal(R.toggles.reef.rotary, true); assert.equal(R.anchorWords, undefined);
    const base = { toggles: { sails: true, moor: false, anchor: false, reef: 1 / 3 } };
    rig.set(base, 10);
    for (const id of ['moor', 'anchor']) {
      assert.equal(matOfNode(rig, R.toggles[id].led), R.ledOff, `${k}: ${id} dark`);
      rig.set({ ...base, cue: { [id]: true } }, 10); assert.equal(matOfNode(rig, R.toggles[id].led), R.amberFaint, `${k}: ${id} faint on its cue`);
      rig.set({ ...base, toggles: { ...base.toggles, [id]: true }, cue: { [id]: true } }, 10); assert.equal(matOfNode(rig, R.toggles[id].led), R.amberOn, `${k}: ${id} lit wins`);
    }
    assert.ok(R.eng && Number.isInteger(R.eng.cap) && Number.isInteger(R.eng.ring), `${k}: the engine's push-button`);
    const ez = rig.json.nodes[R.eng.cap].p[2];
    rig.set({ ...base, engine: 'off' }, 10); assert.equal(matOfNode(rig, R.eng.ring), R.ringOff);
    rig.set({ ...base, engine: 'off', cue: { engine: true } }, 10); assert.equal(matOfNode(rig, R.eng.ring), R.amberFaint, `${k}: the engine's ring faint on its cue`);
    rig.set({ ...base, engine: 'cranking' }, 10); assert.ok(rig.nodes[R.eng.cap].p[2] < ez - 1e-4, `${k}: the cap dips while cranking`); assert.equal(matOfNode(rig, R.eng.ring), R.amberOn);
    rig.set({ ...base, engine: 'running' }, 10); assert.ok(Math.abs(rig.nodes[R.eng.cap].p[2] - ez) < 1e-9); assert.equal(matOfNode(rig, R.eng.ring), R.amberOn);
    assert.equal(R.tach, null);
  }
  const rig = await load('desktop'); rig.layout({ w: 1280, h: 720 });
  const x = (n) => rig.project(n).x;
  assert.ok(x('key') < x('t:sails') && x('t:sails') < x('t:moor') && x('t:moor') < x('t:anchor') && x('t:anchor') < x('t:reef'), [x('key'), x('t:sails'), x('t:moor'), x('t:anchor'), x('t:reef')].map((v) => v.toFixed(0)).join(' '));
  assert.ok(Math.abs(x('key') - x('lever')) < 6, 'the engine\'s button on the lever\'s box');
  const g1 = x('t:anchor') - x('t:moor'), g2 = x('t:reef') - x('t:anchor');
  assert.ok(Math.abs(g1 - g2) < 12, `MOOR · ANCHOR · REEF evenly spaced (${g1.toFixed(0)}, ${g2.toFixed(0)} px)`);
});
