// The shore starts' sweep (v2/tests/birth-along*.test.mjs): each start's level, the moored boats, the balls and Sand Harbor's boulders,
// and sail(): the real boat sim from a start's pose in Sail's own wind (the WindField with the default shift profile, its gust cells and
// gusts, or a steady wind that turns ±20° at 10 s), the shallow-water assist mounted and on or off, the opening as main.js runs it.
import { createBoatSim, waterFor } from '../../sim/boat.js';
import { WindField } from '../../../src/sim/wind.js';
import { attachGrounding } from '../../../src/sail/grounding.js';
import { CURRENT_WATERS as W } from '../../../src/sim/waters/current.js';
import { listBirthplaces, birthPose, BIRTH } from '../../sim/birthplace.js';
import { createOpening } from '../../sim/birthCam.js';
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
// every wind every 5°, 1 to 12 m/s; the first secs s of the sail; keel-safe water (the start rule's keelM plus keelMarginM); clearM off every mark
export const SWEEP = { winds: Array.from({ length: 72 }, (_, i) => i * 5), speeds: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], clearM: 20, keelMarginM: 0.4, secs: 60, shiftDeg: 20, shiftAtS: 10 };
// the moored boats and the mooring balls (v2/assets/towns/moored.json, v2/sim/moorings.json); Sand Harbor's boulders whose tops reach the keel's depth
const MOORED = JSON.parse(readFileSync(new URL('../../assets/towns/moored.json', import.meta.url), 'utf8')).boats.map((b) => [b[0], b[1]]);
const BALLS = Object.values(JSON.parse(readFileSync(new URL('../../sim/moorings.json', import.meta.url), 'utf8'))).filter((v) => v && typeof v === 'object').flatMap((w) => Object.values(w)).flat().filter((b) => Array.isArray(b?.at)).map((b) => b.at);
export const MARKS = [...MOORED, ...BALLS];
export const ROCKS = BOULDERS.filter((b) => b[1] + b[3] > -BIRTH.keelM).map((b) => [b[0], b[2], b[3]]);
export const gapToMarks = (x, z) => { let m = Infinity; for (const [bx, bz] of MARKS) { const d = Math.hypot(bx - x, bz - z); if (d < m) m = d; } for (const [bx, bz, r] of ROCKS) { const d = Math.hypot(bx - x, bz - z) - r; if (d < m) m = d; } return m; };

// Sail's wind at a start: the WindField on a pinned base with the default shift profile ('sail'), the gust cells and the gusts, seed s;
// 'up' / 'down': a steady wind that turns by +/- shiftDeg at shiftAtS (the biggest shift the profile makes, on the clock)
export function windFor(kind, fromDeg, ms, seed = 1) {
  if (kind === 'real') return new WindField({ seed, bay: W.windBay, base: { dirDeg: fromDeg, speedMs: ms }, cells: true, sailShifts: 'sail' });
  const sg = kind === 'up' ? 1 : -1;
  return { sample: (x, z, t) => { const d = fromDeg + (t >= SWEEP.shiftAtS ? sg * SWEEP.shiftDeg : 0), f = d * DEG; return { vx: -Math.sin(f) * ms, vz: Math.cos(f) * ms, speed: ms, dirDeg: ((d % 360) + 360) % 360 }; } };
}

// the start's pose as main.js makes it: the live wind there at t = 0 sets the heading
export const poseIn = (id, wind) => { const row = ROWS.find((r) => r.id === id); return birthPose(row, { windDeg: wind.sample(row.x, row.z, 0).dirDeg, depthAt: depthOf[id] }); };

// a camera stand-in: counts the yields
export const stubCam = () => ({ active: true, yields: 0, yieldTo() { this.yields++; this.active = false; return true; } });

// the sail: kind of wind, its from-degrees and m/s, assist on or off (its switch mounted either way), a hand on the helm for 2 s from
// steerAt; → the pose, the opening and the least depth, mark gap, whether she grounded, her track's ends
export function sail(id, windFrom, ms, { kind = 'real', seed = 1, assist = true, secs = SWEEP.secs, steerAt = null } = {}) {
  const depthAt = depthOf[id], wind = windFor(kind, windFrom, ms, seed), pose = poseIn(id, wind);
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: (x, z) => -depthAt(x, z), wind, start: pose });
  const g = attachGrounding({ flags: {} }, { phys: B.phys, ground: B.ground, groundTerrain: B.groundTerrain }, {});
  if (!assist) g.setAssist(false);
  B.assists.shoal = (dt, o) => g.update(dt, o);
  const cam = stubCam(), O = createOpening({ B, cam }); O.set(pose); O.enter();   // the run from the entry (Set sail)
  let minDepth = Infinity, minMark = Infinity, endAt = null, endWhy = null, aground = false, assistS = 0;
  for (let i = 0; i < secs * 60; i++) {
    const t = i / 60, steer = steerAt != null && t >= steerAt && t < steerAt + 2 ? 1 : 0;
    const why = O.step({ steer });
    if (why && endAt == null) { endAt = t; endWhy = why; }
    B.step(1 / 60, { steer, pull: 0 });
    minDepth = Math.min(minDepth, depthAt(B.state.x, B.state.z));
    if (i % 6 === 0) minMark = Math.min(minMark, gapToMarks(B.state.x, B.state.z));
    if (B.ground?.state?.mode && B.ground.state.mode !== 'afloat') aground = true;
  }
  return { row: ROWS.find((r) => r.id === id), pose, B, O, cam, wind0: wind.sample(pose.x, pose.z, 0).dirDeg, minDepth, minMark, endAt, endWhy, aground };
}

// the sweep for one start: every wind (winds) at every speed (speeds), in each kind of wind, the assist on and off → { rows, bad }
// (bad: each run that broke a rule: aground; under the keel's water (keelM + keelMarginM); inside clearM of a mark; a heading off the
// shore's line or under minOffDeg off the wind at birth; the rule not along)
export function sweepStart(id, { winds = SWEEP.winds, speeds = SWEEP.speeds, kinds = ['real', 'up', 'down'] } = {}) {
  const runs = [];
  for (const assist of [true, false]) for (const kind of kinds) for (const ws of speeds) for (const w of winds) runs.push({ assist, kind, ws, w });
  return checkRuns(id, runs);
}
// the shore's side of a start: of the two bearings square to its shore line, the one with the shallower water 200 m out
export function shoreSideDeg(id) {
  const row = ROWS.find((r) => r.id === id), sd = row.along.shoreDeg, at = (b) => depthOf[id](row.x + Math.sin(b * DEG) * 200, row.z - Math.cos(b * DEG) * 200);
  return at(sd + 90) < at(sd + 270) ? (sd + 90) % 360 : (sd + 270) % 360;
}
// the fast suite's sample of the sweep (v2/tests/birth-along-<start>.test.mjs; the whole sweep runs in v2/tests/slow/birth-along-<start>.slow.mjs):
// the runs nearest each rule's edge, by where the rule and the sim put them, on the sweep's own 5° grid
//   band: 12 m/s (the farthest she sails in the minute, so the deepest into the shoal or the moorings), every 5° wind from within 50°
//         of the shore's side: over all 72 winds at 3 and 12 m/s, every kind, assist on and off, each start's 8 tightest runs for least
//         depth and for the mark gap are 12 m/s winds in this band, and a start moved toward its shore breaks here first; the band holds
//         the 50° rule edges and the 90° point where the two directions swap; each kind of wind, the assist off (it acts only in shoal
//         water: on and off sail the same track in every run of that sweep), and Sail's own wind with the assist on
//   edges: the same 50° edges and swap on the far half (the other direction's), 12 m/s, each kind, the assist off
//   light: 3 m/s at the edges and both swaps (the least way on, the opening's hold the longest share of the minute), each kind
export function sampleRuns(id) {
  const side = shoreSideDeg(id), grid = (rel) => (Math.round((side + rel) / 5) * 5 + 720) % 360, kinds = ['real', 'up', 'down'], runs = [];
  for (const w of SWEEP.winds.filter((x) => Math.abs(wrap180(x - side)) <= 50)) { for (const kind of kinds) runs.push({ assist: false, kind, ws: 12, w }); runs.push({ assist: true, kind: 'real', ws: 12, w }); }
  for (const rel of [140, 180, 220]) for (const kind of kinds) runs.push({ assist: false, kind, ws: 12, w: grid(rel) });
  for (const rel of [-40, 0, 40, 180]) for (const kind of kinds) runs.push({ assist: false, kind, ws: 3, w: grid(rel) });
  return runs;
}
// each run (assist, kind, ws m/s, w from-degrees) sailed and checked against every rule → { rows, bad }
export function checkRuns(id, runs) {
  const rows = [], bad = [], floor = BIRTH.keelM + SWEEP.keelMarginM;
  for (const { assist, kind, ws, w } of runs) {
    const r = sail(id, w, ws, { kind, assist }), tag = `${id} assist ${assist ? 'on' : 'off'} ${kind} ${ws} m/s ${w}°`, o = Math.abs(wrap180(r.pose.headingDeg - r.wind0));
    rows.push({ id, assist, kind, ws, w, rule: r.pose.rule, minDepth: r.minDepth, minMark: r.minMark, aground: r.aground });
    if (r.pose.rule !== 'along') bad.push(`${tag}: rule ${r.pose.rule}`);
    if (!(o >= BIRTH.along.minOffDeg - 1e-6)) bad.push(`${tag}: ${o.toFixed(0)}° off the wind`);
    const sd = r.row.along.shoreDeg, line = Math.min(Math.abs(wrap180(r.pose.headingDeg - sd)), Math.abs(wrap180(r.pose.headingDeg - sd - 180)));
    if (line > 1e-6) bad.push(`${tag}: ${line.toFixed(0)}° off the shore's line`);
    if (r.aground || !(r.minDepth >= floor) || !(r.minMark >= SWEEP.clearM)) bad.push(`${tag} (${r.pose.rule} ${r.pose.headingDeg.toFixed(0)}°): least depth ${r.minDepth.toFixed(1)} m${r.aground ? ', AGROUND' : ''}, nearest mark ${r.minMark.toFixed(0)} m`);
  }
  return { rows, bad };
}
export const summary = (rows, id, assist) => {
  const g = rows.filter((x) => x.id === id && x.assist === assist), f = (k) => Math.min(...g.map((x) => x[k]));
  return `${id} assist ${assist ? 'on ' : 'off'}: ${g.length} runs (${g.filter((x) => x.rule === 'along').length} along); least depth ${f('minDepth').toFixed(1)} m, nearest moored boat, ball or boulder ${f('minMark').toFixed(0)} m, ${g.filter((x) => x.aground).length} aground`;
};
