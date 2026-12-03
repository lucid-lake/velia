// The shore starts' sweep (v2/tests/birth-approach*.test.mjs): each start's level, the moored boats, the balls and Sand Harbor's
// boulders, and sail(): the real boat sim from a start's pose with the shallow-water assist mounted (its switch on or off) and the
// opening (sim/birthApproach.js createOpening) as main.js runs it.
import { createBoatSim, waterFor } from '../../sim/boat.js';
import { steadyWind } from '../../../src/sim/boat.js';
import { attachGrounding } from '../../../src/sail/grounding.js';
import { CURRENT_WATERS as W } from '../../../src/sim/waters/current.js';
import { listBirthplaces, birthPose, BIRTH } from '../../sim/birthplace.js';
import { createOpening, shoreMarks, approachVet } from '../../sim/birthApproach.js';
import { levelOfBirth } from '../../terrain/region.js';
import { regionDepth, bakedDepth } from '../../../tools/birthplace-check.mjs';
import { readFileSync } from 'node:fs';
import { BOULDERS } from '../../render/places/sandHarborBoulders.js';

export { W };
export const DEG = Math.PI / 180;
export const ROWS = listBirthplaces(W, { all: true });
export const SHORE = ['tahoe-city', 'zephyr-cove', 'sand-harbor'];
export const base = bakedDepth();
export const depthOf = {};
for (const id of SHORE) depthOf[id] = (await regionDepth(levelOfBirth(W, id), base)).depthAt;
export const bearing = (x0, z0, x1, z1) => ((Math.atan2(x1 - x0, -(z1 - z0)) * 180) / Math.PI + 360) % 360;
export const wrap180 = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
// every wind every 5°, 1 to 12 m/s; clearM off the marks; an approach run from birth until afterS past the assist's bear-away (it
// lets go: she is on her new heading, the player's as on any start), a reach start's for reachS; at most secs
export const SWEEP = { winds: Array.from({ length: 72 }, (_, i) => i * 5), speeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], clearM: 15, afterS: 5, reachS: 60, secs: 300 };
// the moored boats and the mooring balls (v2/assets/towns/moored.json, v2/sim/moorings.json): her track keeps clear of them
const MOORED = JSON.parse(readFileSync(new URL('../../assets/towns/moored.json', import.meta.url), 'utf8')).boats.map((b) => [b[0], b[1]]);
const BALLS = Object.values(JSON.parse(readFileSync(new URL('../../sim/moorings.json', import.meta.url), 'utf8'))).filter((v) => v && typeof v === 'object').flatMap((w) => Object.values(w)).flat().filter((b) => Array.isArray(b?.at)).map((b) => b.at);
export const MARKS = [...MOORED, ...BALLS];
// Sand Harbor's boulders whose tops reach the keel's depth (y + r over −2.6 m): her hull keeps off them
export const ROCKS = BOULDERS.filter((b) => b[1] + b[3] > -BIRTH.keelM).map((b) => [b[0], b[2], b[3]]);
export const GUARD = shoreMarks(MARKS.map(([x, z]) => ({ x, z })), BOULDERS);   // the opening's marks, as main.js builds them
const nearestRock = (x, z) => { let m = Infinity; for (const [bx, bz, r] of ROCKS) { const d = Math.hypot(bx - x, bz - z) - r; if (d < m) m = d; } return m; };
const nearestMark = (x, z) => { let m = Infinity; for (const [bx, bz] of MARKS) { const d = Math.hypot(bx - x, bz - z); if (d < m) m = d; } return m; };

// the start's pose as main.js makes it: the assist on gives the vetting, off gives none (the reach rule)
export const poseFor = (id, windFrom, assist = true, ws = 4) => { const row = ROWS.find((r) => r.id === id); return birthPose(row, { windDeg: windFrom, depthAt: depthOf[id], approachOk: assist ? approachVet({ depthAt: depthOf[id], marks: GUARD, windMsAt: () => ws })(row) : null }); };

// her bow's keel-safe water ahead (m, to 300)
export const roomAhead = (depthAt, x, z, deg) => { const h = deg * DEG; for (let d = 5; d <= 300; d += 5) if (!(depthAt(x + Math.sin(h) * d, z - Math.cos(h) * d) >= BIRTH.keelM)) return d; return 300; };

// a camera stand-in: counts the yields and the bear-away's ease-out
export const stubCam = () => ({ active: true, yields: 0, dones: 0, yieldTo() { this.yields++; this.active = false; return true; }, done() { this.dones++; this.active = false; return true; } });

// assist: the shallow-water assist's switch (mounted either way); steerAt: a hand on the helm for 2 s from then
export function sail(id, windFrom, { assist = true, ws = 4, secs = SWEEP.secs, steerAt = null, afterS = SWEEP.afterS, reachS = SWEEP.reachS } = {}) {
  const depthAt = depthOf[id], pose = poseFor(id, windFrom, assist, ws);
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: (x, z) => -depthAt(x, z), wind: { sample: (x, z, t) => steadyWind(ws, windFrom)(x, z, t) }, start: pose });
  const g = attachGrounding({ flags: {} }, { phys: B.phys, ground: B.ground, groundTerrain: B.groundTerrain }, {});
  if (!assist) g.setAssist(false);
  B.assists.shoal = (dt, o) => g.update(dt, o);
  const cam = stubCam(), O = createOpening({ B, cam }); O.set(pose);
  let minDepth = Infinity, minMark = Infinity, minRock = Infinity, endAt = null, endWhy = null, endDist = null, aground = false, stopAt = pose.rule === 'approach' ? secs : reachS, freeAt = null;
  for (let i = 0; i < secs * 60; i++) {
    const t = i / 60;
    if (t > stopAt) break;
    const steer = steerAt != null && t >= steerAt && t < steerAt + 2 ? 1 : 0;
    const why = O.step({ steer });
    if (why && endAt == null) { endAt = t; endWhy = why; endDist = Math.hypot(B.state.x - pose.x, B.state.z - pose.z); }
    if (endWhy === 'assist' && freeAt == null && !B.shoalEngaged) { freeAt = t; stopAt = Math.min(secs, t + afterS); }   // the assist let go
    B.step(1 / 60, { steer, pull: 0 });
    minDepth = Math.min(minDepth, depthAt(B.state.x, B.state.z));
    if (i % 10 === 0) { minMark = Math.min(minMark, nearestMark(B.state.x, B.state.z)); minRock = Math.min(minRock, nearestRock(B.state.x, B.state.z)); }
    if (B.ground?.state?.mode && B.ground.state.mode !== 'afloat') aground = true;
  }
  return { row: ROWS.find((r) => r.id === id), pose, B, O, cam, minDepth, minMark, minRock, endAt, endWhy, endDist, freeAt, aground };
}

// the sweep for one start: every wind at every speed, the assist on and off → { rows, bad } (bad: each run that broke a rule)
export function sweepStart(id, { winds = SWEEP.winds, speeds = SWEEP.speeds } = {}) {
  const rows = [], bad = [];
  for (const assist of [true, false]) for (const ws of speeds) for (const w of winds) {
    const r = sail(id, w, { assist, ws }), tag = `${id} assist ${assist ? 'on' : 'off'} ${ws} m/s ${w}°`;
    rows.push({ id, assist, ws, w, rule: r.pose.rule, minDepth: r.minDepth, minMark: r.minMark, minRock: r.minRock, endWhy: r.endWhy, aground: r.aground });
    if (!assist && r.pose.rule === 'approach') bad.push(`${tag}: an approach with the assist off`);
    if (r.pose.rule === 'approach' && r.endWhy !== 'assist') bad.push(`${tag}: the approach ended by ${r.endWhy ?? 'nothing'}, not the assist's bear-away`);
    if (r.pose.rule === 'approach' && (r.aground || !(r.minDepth >= BIRTH.keelM) || r.minMark < SWEEP.clearM || r.minRock < SWEEP.clearM)) bad.push(`${tag} (${r.pose.rule} ${r.pose.headingDeg}°, ${r.endWhy ?? 'held'} at ${r.endAt?.toFixed(0) ?? '-'} s): least depth ${r.minDepth.toFixed(1)} m, moored ${r.minMark.toFixed(1)} m, boulder ${r.minRock.toFixed(1)} m${r.aground ? ', aground' : ''}`);
  }
  return { rows, bad };
}
// the approach runs' least depth and nearest mark (the rule's)
export const summary = (rows, id, assist) => {
  const all = rows.filter((x) => x.id === id && x.assist === assist), g = all.filter((x) => x.rule === 'approach'), f = (k) => Math.min(...g.map((x) => x[k]));
  if (!g.length) return `${id} assist ${assist ? 'on ' : 'off'}: 0/${all.length} approach`;
  const rock = f('minRock') < 1e4 ? `${f('minRock').toFixed(1)} m` : '-';
  return `${id} assist ${assist ? 'on ' : 'off'}: ${g.length}/${all.length} approach; over them least depth ${f('minDepth').toFixed(1)} m, nearest moored boat or ball ${f('minMark').toFixed(1)} m, nearest boulder ${rock}`;
};
// the reach starts' (main's rule, unchanged) first reachS: how many come within clearM of a mark, under the keel's water or aground
export const reachSummary = (rows, id) => {
  const g = rows.filter((x) => x.id === id && x.rule !== 'approach');
  const near = g.filter((x) => x.minMark < SWEEP.clearM || x.minRock < SWEEP.clearM).length, shoal = g.filter((x) => !(x.minDepth >= BIRTH.keelM)).length, ag = g.filter((x) => x.aground).length;
  return `${id} reach starts (main's rule): ${g.length} runs, ${near} within ${SWEEP.clearM} m of a mark, ${shoal} under ${BIRTH.keelM} m, ${ag} aground in their first ${SWEEP.reachS} s`;
};
// input yields at once: a hand on the helm 1 s after birth ends the approach on that step and yields the camera, every wind (5°
// steps) at 4 m/s → bad
export function handRuns(id) {
  const bad = [];
  for (const w of SWEEP.winds) {
    const a = sail(id, w, { steerAt: 1, secs: 3 });
    if (a.pose.rule === 'approach' && !(a.endWhy === 'hand' && a.endAt <= 1 + 1.5 / 60)) bad.push(`${id} ${w}°: a hand at 1 s, ended by ${a.endWhy} at ${a.endAt?.toFixed(2)} s`);
    if (!(a.cam.yields >= 1)) bad.push(`${id} ${w}°: the camera did not yield to the hand`);
  }
  return bad;
}
