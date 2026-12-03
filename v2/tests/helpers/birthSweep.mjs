// The shore starts' sweep (v2/tests/birth-approach*.test.mjs): each start's level, the moored boats, the balls and Sand Harbor's
// boulders, and sail(): the real boat sim from a start's pose with the shallow-water assist, the opening's approach and watch.
import { createBoatSim, waterFor } from '../../sim/boat.js';
import { steadyWind } from '../../../src/sim/boat.js';
import { attachGrounding } from '../../../src/sail/grounding.js';
import { CURRENT_WATERS as W } from '../../../src/sim/waters/current.js';
import { listBirthplaces, birthPose, BIRTH } from '../../sim/birthplace.js';
import { createBirthApproach, shoreMarks, approachVet } from '../../sim/birthApproach.js';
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
export const WINDS = [15, 200];   // the day's: from the north at night and in the morning, from the south-south-west in the afternoon
export const SWEEP = { winds: Array.from({ length: 12 }, (_, i) => i * 30), speeds: [2, 4, 7], clearM: 15, afterS: 30, secs: 400 };
// the moored boats and the mooring balls (v2/assets/towns/moored.json, v2/sim/moorings.json): her track keeps clear of them
const MOORED = JSON.parse(readFileSync(new URL('../../assets/towns/moored.json', import.meta.url), 'utf8')).boats.map((b) => [b[0], b[1]]);
const BALLS = Object.values(JSON.parse(readFileSync(new URL('../../sim/moorings.json', import.meta.url), 'utf8'))).filter((v) => v && typeof v === 'object').flatMap((w) => Object.values(w)).flat().filter((b) => Array.isArray(b?.at)).map((b) => b.at);
export const MARKS = [...MOORED, ...BALLS];
// Sand Harbor's boulders whose tops reach the keel's depth (y + r over −2.6 m): her hull keeps off them; the opening counts them as
// marks with their radius, as main.js gives them
export const ROCKS = BOULDERS.filter((b) => b[1] + b[3] > -BIRTH.keelM).map((b) => [b[0], b[2], b[3]]);
export const GUARD = shoreMarks(MARKS.map(([x, z]) => ({ x, z })), BOULDERS);   // the opening's marks, as main.js builds them
const nearestRock = (x, z) => { let m = Infinity; for (const [bx, bz, r] of ROCKS) { const d = Math.hypot(bx - x, bz - z) - r; if (d < m) m = d; } return m; };
const nearestMark = (x, z) => { let m = Infinity; for (const [bx, bz] of MARKS) { const d = Math.hypot(bx - x, bz - z); if (d < m) m = d; } return m; };

export const poseFor = (id, windFrom, assist = true) => { const row = ROWS.find((r) => r.id === id); return birthPose(row, { windDeg: windFrom, depthAt: depthOf[id], approach: assist, approachOk: approachVet({ depthAt: depthOf[id], marks: GUARD })(row) }); };

// her bow's keel-safe water ahead (m, to 300): the start rule's own reading
export const roomAhead = (depthAt, x, z, deg) => { const h = deg * DEG; for (let d = 5; d <= 300; d += 5) if (!(depthAt(x + Math.sin(h) * d, z - Math.cos(h) * d) >= BIRTH.keelM)) return d; return 300; };

// assist: the shallow-water assist on (the start's rule and the assist mounted); mount: false keeps the assist's switch on but
// unmounted (a capture: the guard is the floor); offAt: the assist switched off at that second
export function sail(id, windFrom, { assist = true, mount = assist, ws = 4, secs = SWEEP.secs, steerAt = null, afterS = SWEEP.afterS, offAt = null } = {}) {
  const depthAt = depthOf[id], pose = poseFor(id, windFrom, assist);
  const B = createBoatSim({ water: waterFor(() => 0), heightAt: (x, z) => -depthAt(x, z), wind: { sample: (x, z, t) => steadyWind(ws, windFrom)(x, z, t) }, start: pose });
  let on = assist;
  if (mount) { const g = attachGrounding({ flags: {} }, { phys: B.phys, ground: B.ground, groundTerrain: B.groundTerrain }, {}); B.assists.shoal = (dt, o) => (on ? g.update(dt, o) : null); }
  const A = createBirthApproach({ B, depthAt, marks: GUARD, assistOn: () => on }); A.set(pose);
  let minDepth = Infinity, minMark = Infinity, minRock = Infinity, endAt = null, endWhy = null, endDist = null, freeAt = null, aground = false, n0 = B.handCount;
  for (let i = 0; i < secs * 60; i++) {
    const t = i / 60;
    if (offAt != null && t >= offAt) on = false;
    const steer = steerAt != null && t >= steerAt && t < steerAt + 2 ? 1 : 0;
    const why = A.step({ hand: B.handCount !== n0, shoal: B.shoalEngaged }); n0 = B.handCount;
    if (why && endAt == null) { endAt = t; endWhy = why; endDist = Math.hypot(B.state.x - pose.x, B.state.z - pose.z); }
    B.step(1 / 60, { steer, pull: 0 });
    if (!A.active) { freeAt ??= t; if (t > freeAt + afterS) break; }   // the opening and afterS after it; later she is the player's
    minDepth = Math.min(minDepth, depthAt(B.state.x, B.state.z));
    if (i % 10 === 0) { minMark = Math.min(minMark, nearestMark(B.state.x, B.state.z)); minRock = Math.min(minRock, nearestRock(B.state.x, B.state.z)); }
    if (B.ground?.state?.mode && B.ground.state.mode !== 'afloat') aground = true;
  }
  return { row: ROWS.find((r) => r.id === id), pose, B, A, minDepth, minMark, minRock, endAt, endWhy, endDist, freeAt, aground };
}


// the sweep for one start: every wind at every speed, the assist on and off → { rows, bad } (bad: each run that broke a rule)
export function sweepStart(id) {
  const rows = [], bad = [];
  for (const assist of [true, false]) for (const ws of SWEEP.speeds) for (const w of SWEEP.winds) {
    const r = sail(id, w, { assist, ws }), tag = `${id} assist ${assist ? 'on' : 'off'} ${ws} m/s ${w}°`;
    rows.push({ id, assist, ws, w, rule: r.pose.rule, minDepth: r.minDepth, minMark: r.minMark, minRock: r.minRock, endWhy: r.endWhy });
    if (!assist && r.pose.rule === 'approach') bad.push(`${tag}: an approach with the assist off`);
    if (r.aground || !(r.minDepth >= BIRTH.keelM) || r.minMark < SWEEP.clearM || r.minRock < SWEEP.clearM) bad.push(`${tag} (${r.pose.rule}, ${r.endWhy ?? 'held'} at ${r.endAt?.toFixed(0) ?? '-'} s, let go at ${r.freeAt?.toFixed(0) ?? '-'} s): least depth ${r.minDepth.toFixed(1)} m, moored ${r.minMark.toFixed(1)} m, boulder ${r.minRock.toFixed(1)} m${r.aground ? ', aground' : ''}`);
    if (r.freeAt == null) bad.push(`${tag}: the opening never let her go`);
  }
  return { rows, bad };
}
// the guard alone (the assist's switch on, unmounted: a capture) and the assist switched off 3 s in, every wind at 4 m/s → bad
export function guardRuns(id) {
  const bad = [];
  for (const w of SWEEP.winds) {
    const r = sail(id, w, { mount: false });
    if (r.pose.rule === 'approach' && r.endWhy !== 'guard') bad.push(`${id} ${w}°: unmounted, ended by ${r.endWhy}`);
    const o = sail(id, w, { offAt: 3 });
    if (o.pose.rule === 'approach' && !(o.endWhy === 'guard' && o.endAt < 3.1)) bad.push(`${id} ${w}°: the assist off at 3 s, ended by ${o.endWhy} at ${o.endAt?.toFixed(1)} s`);
    for (const [k, x] of [['unmounted', r], ['off at 3 s', o]]) if (x.aground || !(x.minDepth >= BIRTH.keelM) || x.minMark < SWEEP.clearM || x.minRock < SWEEP.clearM) bad.push(`${id} ${w}° ${k}: least depth ${x.minDepth.toFixed(1)} m, moored ${x.minMark.toFixed(1)} m, boulder ${x.minRock.toFixed(1)} m`);
  }
  return bad;
}
export const summary = (rows, id, assist) => {
  const g = rows.filter((x) => x.id === id && x.assist === assist), f = (k) => Math.min(...g.map((x) => x[k]));
  const rock = f('minRock') < 1e4 ? `${f('minRock').toFixed(1)} m` : '-';
  return `${id} assist ${assist ? 'on ' : 'off'}: ${g.filter((x) => x.rule === 'approach').length}/${g.length} approach, least depth ${f('minDepth').toFixed(1)} m, nearest moored boat or ball ${f('minMark').toFixed(1)} m, nearest boulder ${rock}`;
};
// a hand on the helm ends the opening at once, heading in (1 s after birth) and while it watches (2 s after the bear-away), every
// wind at 4 m/s → bad
export function handRuns(id) {
  const bad = [];
  for (const w of SWEEP.winds) {
    const a = sail(id, w, { steerAt: 1, secs: 3 });
    if (!(a.A.ended === 'hand' && a.freeAt != null && a.freeAt <= 1 + 1.5 / 60)) bad.push(`${id} ${w}°: a hand at 1 s, ended by ${a.A.ended} at ${a.freeAt?.toFixed(2)} s`);
    const r = sail(id, w);
    if (r.endWhy !== 'assist' && r.endWhy !== 'guard') continue;
    const t = r.endAt + 2;
    if (r.freeAt != null && r.freeAt <= t) continue;   // let go already: nothing to yield
    const b = sail(id, w, { steerAt: t, secs: t + 2 });
    if (!(b.A.ended === 'hand' && Math.abs(b.freeAt - t) <= 1.5 / 60)) bad.push(`${id} ${w}°: a hand ${t.toFixed(1)} s in (watching), ended by ${b.A.ended} at ${b.freeAt?.toFixed(2)} s`);
  }
  return bad;
}
