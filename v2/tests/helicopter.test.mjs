// The sightseeing helicopters (v2/sim/helicopter.js, v2/render/helicopterMesh.js, v2/render/helicopter.js, v2/living/helicopters.js,
// v2/living/helicopter-sound.js, src/core/features.js helicopters): the routes stay on the mapped south half, the motion is a real
// R44's (speeds, banks, climb, the rotor), the schedule is the day's (tours from 09:00, the sunset flight once, nothing at night),
// the first pass reaches the player from each start within two minutes, the scene is deterministic, the phone policy, the race cut.
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTracks, trackAt, createHelicopters, birthShift, sightings, inFrame, VIEW, flybyTrack, parseHeli, cycleOf, phaseState, regularOpen, sunsetSlot,
  ROUTES, FLEET, R44, MAP_BOX, DAY, TRACK_DT, SUNSET } from '../sim/helicopter.js';
import { buildHeliMeshes, lodFor, SLOT, VF, HUB, HELI_FILE, PROFILE, PYLON } from '../render/helicopterMesh.js';
import { readFileSync } from 'node:fs';
import { parseGlb, sceneNodes } from '../engine/gltf.js';
import { createHeliPlugin } from '../living/helicopters.js';
import { heliGain, heliVoice, heliPan, doppler, airCutoff, HELI_SOUND } from '../living/helicopter-sound.js';
import { createPipelineRegistry } from '../engine/pipelines.js';
import { createFeatures, POLICIES } from '../../src/core/features.js';
import { profileOf, readFacts, forcedOf } from '../../src/core/profile.js';
import { DEVICES } from '../../tests/helpers/devices.mjs';
import { parseV2Flags } from '../engine/flags.js';
import { GLOW_FLOATS } from '../sim/night.js';

const KN = 0.514444, DEG = Math.PI / 180;
// the Blender model from disk (render/helicopterMesh.js HELI_FILE) and a fetch over it, so the render's own loader runs
const GLB = (() => { const b = readFileSync(HELI_FILE); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); })();
const fsFetch = async () => ({ ok: true, status: 200, arrayBuffer: async () => GLB });
const T = buildTracks();   // flat ground: the lake's surface everywhere (the page passes the terrain)
const STARTS = Object.freeze({
  fannette: { x: 210, z: 50, headingDeg: 300 },          // Off Fannette (the bay's start)
  harbour: { x: 12897, z: -553, headingDeg: 118, berth: true },   // Lakeside Marina's slip (tied up, bow in)
  skiRun: { x: 11800, z: -875, headingDeg: 300 },        // Off Ski Run
});
const each = (tr, f) => { const q = {}; for (let t = 0; t <= tr.dur; t += TRACK_DT) f(trackAt(tr, t, q), t); };

test('the routes stay on the mapped south half: seen only inside the chart\'s paper, past its south edge toward the airport, or past its north edge on the circle', () => {
  for (const [id, tr] of Object.entries(T)) {
    let seen = 0;
    each(tr, (p) => {
      if (!p.on) return;
      seen++;
      const inside = p.x >= MAP_BOX.x0 && p.x <= MAP_BOX.x1 && p.z >= MAP_BOX.z0 && p.z <= MAP_BOX.z1;
      if (inside) return;
      assert.ok(p.x > MAP_BOX.x0 - 800 && p.x < MAP_BOX.x1 + 800, `${id}: ${p.x.toFixed(0)} E is off the paper's sides`);
      assert.ok(p.z > MAP_BOX.z1 || p.z < MAP_BOX.z0, `${id}: off the paper at ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`);
      if (p.z > MAP_BOX.z1) assert.ok(p.z < MAP_BOX.z1 + 500, `${id}: only the airport's last 400 m past the south edge`);
    });
    assert.ok(seen * TRACK_DT > 500, `${id}: ${seen * TRACK_DT} s on the map`);
  }
  // the off-map part of the circle and the sunset flight is hidden (the rest of the lake is not mapped)
  for (const id of ['cl', 'ss']) { assert.ok(T[id].gapS > 600, `${id}: off the map ${T[id].gapS.toFixed(0)} s`); let hid = 0; each(T[id], (p) => { if (!p.on) hid++; }); assert.ok(hid > 0); }
  assert.ok(Math.abs(T.cl.dur - 2700) < 5 && Math.abs(T.ss.dur - SUNSET.durS) < 5, 'the circle 45 min, the sunset flight an hour');
  assert.ok(T.eb.dur > 9 * 60 && T.eb.dur < 14 * 60, `the Emerald Bay tour ${(T.eb.dur / 60).toFixed(1)} min (the real one 10-12)`);
});

test('the motion is a real R44\'s: 110 kn cruise, 70-75 kn over the sights (slower in the tightest turns), ≤ 1.3 m/s² speed changes, banks ≤ 30° and coordinated, nose down, climb ≤ 5 m/s, descent ≤ 4 m/s', () => {
  for (const [id, tr] of Object.entries(T)) {
    let vmax = 0, bmax = 0, prev = null, turnBank = 0;
    each(tr, (p, t) => {
      vmax = Math.max(vmax, p.v); bmax = Math.max(bmax, Math.abs(p.bank));
      assert.ok(p.pitch < 9 * DEG && p.pitch > -12 * DEG, `${id}: pitch ${(p.pitch / DEG).toFixed(1)}°`);   // a flare's nose-up when slowing, nose down to speed up
      if (p.v > 108 * KN && p.on && prev && Math.abs(p.v - prev.v) < 0.02) assert.ok(p.pitch < -3 * DEG && p.pitch > -7 * DEG, `${id}: nose down at cruise (${(p.pitch / DEG).toFixed(1)}°)`);
      if (prev && p.on && prev.on && p.y > 30 && prev.y > 30) {
        const dt = TRACK_DT;
        assert.ok(Math.abs(p.v - prev.v) / dt <= 1.35, `${id} ${t}: speed change ${((p.v - prev.v) / dt).toFixed(2)} m/s²`);
        const vy = (p.y - prev.y) / dt;
        assert.ok(vy <= 5.3 && vy >= -4.3, `${id} ${t}: vertical ${vy.toFixed(2)} m/s`);
        const dh = Math.atan2(Math.sin(p.heading - prev.heading), Math.cos(p.heading - prev.heading)) / dt;   // rad/s, + right
        if (Math.abs(dh) > 0.05 && p.v > 20) { assert.ok(Math.sign(dh) === Math.sign(p.bank), `${id} ${t}: banks into the turn`); turnBank = Math.max(turnBank, Math.abs(p.bank)); }
        // coordinated: the turn rate is what the bank gives at this speed (g tan φ / v), within the roll's ease
        if (p.v > 25 && Math.abs(dh) > 0.08) assert.ok(Math.abs(Math.atan(Math.abs(dh) * p.v / 9.81) - Math.abs(p.bank)) < 9 * DEG, `${id} ${t}: coordinated`);
      }
      prev = { ...p };
    });
    assert.ok(vmax > 108 * KN && vmax < 111 * KN, `${id}: cruise ${(vmax / KN).toFixed(0)} kn`);
    assert.ok(bmax <= 30.5 * DEG && turnBank > 14 * DEG, `${id}: bank ${(bmax / DEG).toFixed(1)}°, turns ${(turnBank / DEG).toFixed(1)}°`);
  }
  // over the bay (the Emerald Bay tour's turn round Fannette): 70 kn or so, banked 12-25°
  let slow = Infinity; each(T.eb, (p) => { if (Math.hypot(p.x - 350, p.z + 300) < 480) slow = Math.min(slow, p.v); });
  assert.ok(slow > 50 * KN && slow < 76 * KN, `round the bay ${(slow / KN).toFixed(0)} kn`);
  // off the airport and back: on the pad at both ends, airborne between
  const a = trackAt(T.eb, 0), b = trackAt(T.eb, T.eb.dur), m = trackAt(T.eb, T.eb.dur / 2);
  assert.ok(a.y < 3 && b.y < 3 && a.v < 3 && b.v < 3 && m.y > 40, `${a.y} ${b.y} ${m.y}`);
});

test('low enough to read, high enough to be real: 50 m over the water by the starts (165 ft: bent low), up to 300 m over land (1,000 ft), terrain cleared', () => {
  const ridge = (x, z) => 600 * Math.max(0, 1 - Math.hypot(x - 2500, z - 3200) / 1500);   // a mountain on the Emerald Bay tour's way to the bay
  const tr = buildTracks({ groundAt: ridge });
  for (const id of ['eb', 'zc']) each(tr[id], (p, t) => { if (t > 90 && t < tr[id].dur - 90) assert.ok(p.y - ridge(p.x, p.z) >= 45, `${id} ${t}: ${(p.y - ridge(p.x, p.z)).toFixed(0)} m over the ground`); });
  let lo = Infinity, hi = 0; each(T.zc, (p, t) => { if (t > 120 && t < T.zc.dur - 120) { lo = Math.min(lo, p.y); hi = Math.max(hi, p.y); } });
  assert.ok(lo >= 48 && lo <= 60 && hi <= 310, `${lo.toFixed(0)}-${hi.toFixed(0)} m`);
});

test('the schedule: A flies Emerald Bay tours back to back, B Zephyr Cove, Zephyr Cove, Circle the Lake; departures from 09:00 until 30 min before sunset; the sunset flight once; nothing at night', () => {
  assert.deepEqual(FLEET.map((f) => f.rotation.join()), ['eb', 'zc,zc,cl']);
  assert.ok(regularOpen(9) && regularOpen(15) && regularOpen(19.9) && !regularOpen(8.9) && !regularOpen(DAY.sunsetH - 0.4) && !regularOpen(22));
  assert.ok(sunsetSlot(DAY.sunsetH - 0.5) && !sunsetSlot(DAY.sunsetH - 0.6) && !sunsetSlot(23));
  // a day from 08:00 to 23:00, the day clock at 10 x (the live page's base rate): A's flights, B's, the sunset flight
  const S = createHelicopters({ tracks: T, hour: 8, seed: 3 });
  const seen = { A: [], B: [] };
  let h = 8;
  for (let t = 0; t < 15 * 360; t += 1) {
    h = 8 + t * 10 / 3600;
    S.post(1, { hour: h, rate: 10 });
    for (const H of S.helis) { const L = seen[H.id]; if (H.flight && (!L.length || L[L.length - 1].f !== H.flight || L[L.length - 1].end)) { if (!L.length || L[L.length - 1].end) L.push({ f: H.flight, h }); } else if (!H.flight && L.length && !L[L.length - 1].end) L[L.length - 1].end = h; }
    if (h > 22.5) for (const H of S.helis) assert.ok(!H.pose.on || H.flight === 'ss', `${H.id} at ${h.toFixed(2)}: no tour at night but the sunset flight on its way home`);
  }
  assert.ok(seen.A.length >= 2 && seen.B.length >= 1, JSON.stringify(seen));
  for (const L of Object.values(seen)) for (const f of L) assert.ok(f.h >= 9, `no departure before 09:00 (${f.f} at ${f.h.toFixed(2)})`);
  const ss = seen.A.filter((f) => f.f === 'ss');
  assert.equal(ss.length, 1, `one sunset flight: ${JSON.stringify(seen)}`);
  assert.ok(ss[0].h >= DAY.sunsetH - 0.5 && ss[0].h < DAY.sunsetH - 0.2, `its take-off ${ss[0].h.toFixed(2)}`);
  assert.ok(seen.A.filter((f) => f.f !== 'ss').every((f) => f.h < DAY.sunsetH - 0.5) && seen.B.every((f) => f.h < DAY.sunsetH - 0.5), 'no regular tour after the sunset flight\'s slot');
  // a capture at 20:05 finds the sunset flight in the air, at 06:00 and 23:00 none
  const at = (hour) => createHelicopters({ tracks: T, hour, seed: 1 }).helis.filter((H) => H.flight).map((H) => H.flight);
  assert.deepEqual(at(20.1), ['ss']); assert.deepEqual(at(6), []); assert.deepEqual(at(23), []);
});

// the follow camera at each start, the sails on the lee side of its frame (measured on the page at 15:00: Off Fannette looks west at the island, Off Ski Run south-south-east
// at the shore or north-north-west on the other tack; the marina's slip looks down at the dock)
const VIEWS = Object.freeze([
  ['fannette', { x: 180, z: 10, headingDeg: -74, sailSide: 1 }], ['fannette, other tack', { x: 180, z: 10, headingDeg: 106, sailSide: -1 }],
  ['skiRun', { x: 11864, z: -872, headingDeg: 148, sailSide: -1 }], ['skiRun, other tack', { x: 11864, z: -872, headingDeg: -32, sailSide: 1 }],
  ['harbour, out of the basin on the pilot\'s heading (the pass is timed there)', { x: 12280, z: -1030, headingDeg: -52, sailSide: 1, speed: 3.8 }],
]);
// the first readable frame for a player who touches nothing (the boat at 0 and 2.75 m/s on her heading, the camera behind her)
function firstSeen(s, hour, u) {
  const S = createHelicopters({ tracks: T, hour, seed: 1, birth: s });
  const h = s.headingDeg * DEG;
  let first = null, frameS = 0, px = 0;
  for (let t = 1; t <= 180; t++) {
    S.post(1, { hour });
    const eye = { x: s.x + Math.sin(h) * u * t, z: s.z - Math.cos(h) * u * t };
    for (const H of S.helis) { if (!H.pose.on) continue; const v = inFrame(H.pose, eye, s.headingDeg, VIEW.open, 3, s.sailSide); if (v.on && v.px >= 16) { first ??= t; frameS++; px = Math.max(px, v.px); } }
  }
  return { first, frameS, px: Math.round(px) };
}
test('reach: from each start, at 15:00 and at golden hour, a helicopter flies into the follow camera\'s frame within 100 s (the marina: once the harbour pilot has her out on a steady heading), readable (≥ 16 px of 720, side-on length foreshortened) for ≥ 4 s', () => {
  const rows = [];
  for (const hour of [15, 19.25]) for (const [name, s] of VIEWS) for (const u of (s.speed != null ? [s.speed] : [0, 1.4, 2.75])) {
    const r = firstSeen(s, hour, u);
    rows.push(`${name} ${hour} at ${u} m/s: in the frame at ${r.first} s for ${r.frameS} s, ${r.px} px`);
    const by = 100;
    if (u === (s.speed ?? 1.4)) { assert.ok(r.first != null && r.first <= by, `${name} ${hour}: first in the frame at ${r.first} s`); assert.ok(r.frameS >= 4 && r.px >= 16, `${name} ${hour}: ${r.frameS} s, ${r.px} px`); }
  }
  console.log(rows.join('\n'));
});
test('reach: from every start a helicopter passes within 600 m in the first two minutes, coming in from ≥ 1.5 km; again and again after', () => {
  const rows = [];
  for (const hour of [15, 19.25]) for (const [name, s] of Object.entries(STARTS)) {
    const S = createHelicopters({ tracks: T, hour, seed: 1, birth: s });
    const d0 = Math.min(...S.helis.filter((H) => H.pose.on).map((H) => Math.hypot(H.pose.x - s.x, H.pose.z - s.z)), Infinity);
    assert.ok(d0 >= 1400, `${name} ${hour}: nothing on top of the player at the start (${d0.toFixed(0)} m)`);
    const passes = sightings(S, s, { spanS: 90 * 60, slantM: 600, hourAt: () => hour });
    const first = passes[0];
    rows.push(`${name} ${hour}: first ${first?.t} s ${first?.slant} m (${first?.d} m off, ${first?.agl} m up, ${first?.flight}); ${passes.length} in 90 min, every ${passes.length > 1 ? ((passes[passes.length - 1].t - first.t) / 60 / (passes.length - 1)).toFixed(0) : '-'} min`);
    assert.ok(first && first.t <= 130 && first.slant <= 600, `${name} ${hour}: ${JSON.stringify(first)}`);
    assert.ok(passes.length >= 3, `${name} ${hour}: ${passes.length} passes in 90 min`);
  }
  console.log(rows.join('\n'));
});

test('deterministic: the same hour, seed and start give the same skies frame for frame; another seed another timetable; a clock cut re-places', () => {
  const run = (seed) => { const S = createHelicopters({ tracks: T, hour: 15, seed, birth: STARTS.skiRun }); for (let i = 0; i < 600; i++) S.post(1 / 6, { hour: 15 }); return S.helis.map((H) => [H.flight, H.tIn.toFixed(3), H.pose.x.toFixed(3), H.pose.z.toFixed(3), H.pose.rotor.toFixed(4)].join()); };
  assert.deepEqual(run(1), run(1));
  const free = (seed) => createHelicopters({ tracks: T, hour: 15, seed }).helis.map((H) => `${H.flight}:${H.tIn.toFixed(0)}`).join();
  assert.notEqual(free(1), free(2));
  assert.deepEqual(birthShift(STARTS.fannette, { tracks: T, hour: 15, seed: 4 }), birthShift(STARTS.fannette, { tracks: T, hour: 15, seed: 4 }));
  const S = createHelicopters({ tracks: T, hour: 15, seed: 1, birth: STARTS.skiRun });
  S.post(1, { hour: 15, player: { x: 11800, z: -875, heading: 0 } });
  S.post(1, { hour: 19.25, player: { x: 11800, z: -875, heading: 0 } });   // the time menu's golden hour
  assert.equal(S.stats.cuts, 1); assert.ok(S.stats.shift, 'shifted again to the player');
  // a re-place in play (the marina's exit) moves no helicopter that is near the player, and re-times only the shifted one
  const K2 = createHelicopters({ tracks: T, hour: 15, seed: 1 });
  const near = K2.helis.find((H) => H.flight);
  const at = { x: near.pose.x + 300, z: near.pose.z, headingDeg: 0 }, was = [near.flight, near.tIn];
  K2.place(15, at, { keepM: 5000 });
  assert.deepEqual([near.flight, near.tIn], was, 'the helicopter in sight kept its place');
  // phases: a cycle's phase lands in a flight or the turnaround, never outside it
  for (const f of FLEET) { const { period } = cycleOf(f, T); for (let p = 0; p < period; p += 97) { const s = phaseState(f, T, p); assert.ok(s.k >= 0 && s.k < f.rotation.length && (s.flying ? s.tIn >= 0 : s.groundLeft >= 0)); } }
});

test('the rotor turns at 408 rpm, the tail rotor at 2,550; the beacon flashes; nav lights only in the dark, the right colour on each side', () => {
  const S = createHelicopters({ tracks: T, hour: 15, seed: 1, birth: STARTS.fannette });
  const H = S.helis.find((h) => h.pose.on) ?? S.helis[0];
  const r0 = H.pose.rotor; S.post(0.01, { hour: 15 });
  assert.ok(Math.abs((H.pose.rotor - r0) / 0.01 - 408 / 60 * 2 * Math.PI) < 0.01);
  const out = new Float32Array(64 * GLOW_FLOATS);
  assert.equal(S.lights(out, 0, { sunElevDeg: 30, eye: [0, 0, 0] }), 0, 'none by day');
  const on = S.helis.filter((h) => h.pose.on).length;
  assert.equal(S.lights(out, 0, { sunElevDeg: -10, eye: [0, 0, 0] }), on * 5);
  const F = createHelicopters({ tracks: T, hour: 21.5, seed: 1, flyby: { track: flybyTrack({ x: 0, z: 0, headingDeg: 0 }), t0: 30 } }), p = F.helis[0].pose;
  F.post(0.01, { hour: 21.5 });
  const fx = Math.sin(p.heading), fz = -Math.cos(p.heading), right = [p.x - fz * 100, 0, p.z + fx * 100];
  F.lights(out, 0, { sunElevDeg: -10, eye: right });
  assert.ok(out[1 * GLOW_FLOATS + 7] > 0 && out[0 * GLOW_FLOATS + 7] < 1e-3, 'from the right: green, not red');
  let flashes = 0, last = 0; for (let i = 0; i < 300; i++) { F.post(0.01, { hour: 21.5 }); const b = F.helis[0].pose.beacon; if (b && !last) flashes++; last = b; }
  assert.ok(flashes >= 2 && flashes <= 4, `${flashes} beacon flashes in 3 s`);
});

test('the flyby (?heli=near): one pass, closest about the asked distance abeam at about 60 s, from ahead of the boat\'s bow', () => {
  assert.deepEqual(parseHeli('near,120,40'), { mode: 'near', distM: 120, t0: 40 });
  assert.deepEqual(parseHeli('0'), { mode: 'off' }); assert.deepEqual(parseHeli('1'), { mode: 'on' }); assert.deepEqual(parseHeli(null), { mode: 'auto' }); assert.deepEqual(parseHeli('lite'), { mode: 'lite' });
  assert.equal(parseV2Flags('?heli=near').heli, 'near');
  const tr = flybyTrack({ x: 1000, z: 500, headingDeg: 90, distM: 150 });
  let best = Infinity, tb = 0; each(tr, (p, t) => { const d = Math.hypot(p.x - 1000, p.z - 500); if (d < best) { best = d; tb = t; } });
  assert.ok(best > 110 && best < 200 && tb > 50 && tb < 70, `${best.toFixed(0)} m at ${tb} s`);
  const p10 = trackAt(tr, 10), bear = Math.atan2(p10.x - 1000, -(p10.z - 500)) / DEG;
  assert.ok(Math.abs(((bear - 90 + 540) % 360) - 180) < 70, `seen ahead at first (bearing ${bear.toFixed(0)}°)`);
});

test('the model (Blender, tools/helicopter): an R44\'s size (11.66 m with the rotors, 3.28 m tall, 2.18 m on the skids), every LOD lighter than the last, finite, known slots; its named parts; the LOD bands', () => {
  const M = buildHeliMeshes(GLB), known = new Set(Object.values(SLOT)), d = M.data;
  for (let i = 0; i < d.length; i++) assert.ok(Number.isFinite(d[i]));
  for (let i = 6; i < d.length; i += VF) assert.ok(known.has(d[i]), `slot ${d[i]}`);
  const box = (run) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let v = run.first; v < run.first + run.count; v++) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], d[v * VF + k]); hi[k] = Math.max(hi[k], d[v * VF + k]); } return { lo, hi }; };
  const slotsIn = (run) => { const s = new Set(); for (let v = run.first; v < run.first + run.count; v++) s.add(d[v * VF + 6]); return s; };
  const b = box(M.runs.near), r = box(M.discRuns.near);
  const L = Math.max(b.hi[2], r.hi[2]) - Math.min(b.lo[2], r.lo[2]);
  assert.ok(Math.abs(L - R44.length) < 0.1, `length ${L.toFixed(2)} m`);
  assert.ok(Math.abs(r.hi[0] - r.lo[0] - R44.rotorD) < 0.05, 'the main rotor 10.06 m');
  assert.ok(Math.abs(b.hi[1] - R44.height) < 0.05 && b.lo[1] < 0.01, `height ${b.hi[1].toFixed(2)} m`);
  assert.ok(Math.abs(b.hi[0] - b.lo[0] - R44.skidW) < 0.15, `skids ${(b.hi[0] - b.lo[0]).toFixed(2)} m`);
  // the R44's tall bubble (taller than wide, 1.6 m or more) and its tall mast pylon (0.6 m or more over the roof)
  const roof = Math.max(...PROFILE.map((q) => q[1])), belly = Math.min(...PROFILE.map((q) => q[2])), wide = 2 * Math.max(...PROFILE.map((q) => q[3]));
  assert.ok(roof - belly > 1.6 && roof - belly > wide, `the bubble ${(roof - belly).toFixed(2)} m tall, ${wide.toFixed(2)} m wide`);
  assert.ok(Math.max(...PYLON.map((q) => q[2])) - roof > 0.6, 'the pylon');
  // near: the hull with its windows open, the glass blended, the cabin's inside and the two people; farther, the glass painted on
  const near = slotsIn(M.runs.near), blend = slotsIn(M.discRuns.near);
  for (const k of ['hull', 'seat', 'skin', 'shirt', 'jacket', 'headset', 'lamp', 'head']) assert.ok(near.has(SLOT[k]), `near ${k}`);
  assert.ok(blend.has(SLOT.glass) && blend.has(SLOT.rotor) && blend.has(SLOT.tail) && !near.has(SLOT.glass), 'the glass and the discs blended');
  assert.ok(slotsIn(M.runs.mid).has(SLOT.body) && !slotsIn(M.runs.mid).has(SLOT.hull) && !slotsIn(M.runs.mid).has(SLOT.skin), 'mid: the glass painted on');
  assert.ok(M.triangles.near > 2.5 * M.triangles.mid && M.triangles.mid > 2 * M.triangles.far && M.triangles.near < 20000, JSON.stringify(M.triangles));
  assert.ok(M.data.byteLength < 2.2 * 1024 * 1024, `${M.data.byteLength} B`);
  // the named parts under each level's root
  const names = sceneNodes(parseGlb(GLB)).map((n) => n.name);
  for (const n of ['body.near', 'windows.near', 'main_rotor.near', 'tail_rotor.near', 'rotor_hub.near', 'skid_left.near', 'pilot_head.near', 'passenger_torso.near', 'fin_upper.mid', 'body.far'])
    assert.ok(names.includes(n), n);
  assert.equal(lodFor(200), 'near'); assert.equal(lodFor(200, null, { lite: true }), 'mid'); assert.equal(lodFor(1000), 'mid'); assert.equal(lodFor(3000), 'far');
});

test('the sound: 1/d with distance and silent past 3.5 km, duller far off, Doppler up approaching and down going away', () => {
  assert.ok(heliGain(30) > 0.99 && heliGain(600) < heliGain(200) && heliGain(HELI_SOUND.farM) === 0);
  assert.ok(airCutoff(100) > airCutoff(2000));
  const eye = [0, 2, 0];
  assert.ok(doppler({ x: 0, y: 150, z: -500 }, [0, 0, 56], eye) > 1.1, 'approaching');
  assert.ok(doppler({ x: 0, y: 150, z: 500 }, [0, 0, 56], eye) < 0.9, 'going away');
  assert.equal(heliVoice([{ pose: { on: true, x: 5000, y: 100, z: 0, heading: 0, v: 50 } }], eye), null);
  assert.ok(Math.abs(HELI_SOUND.slapHz - 13.6) < 0.01, 'two blades at 408 rpm');
  // panned by where it is across the camera: to the right of a camera facing north (its right east) it is heard on the right
  const right = [1, 0, 0];
  assert.ok(heliPan({ x: 200, y: 2, z: -10 }, eye, right) > 0.7 && heliPan({ x: -200, y: 2, z: -10 }, eye, right) < -0.7, 'left and right');
  assert.ok(Math.abs(heliPan({ x: 0, y: 2, z: -300 }, eye, right)) < 0.05 && heliPan({ x: 200, y: 2, z: 0 }, eye, null) === 0, 'ahead: the middle; no camera: the middle');
  assert.ok(heliVoice([{ pose: { on: true, x: 100, y: 2, z: 0, heading: 0, v: 50 } }], eye, HELI_SOUND, right).pan > 0.7);
});

// ---- the policy, the plug-in and the race cut ----
const fakeProfile = (win, gpu) => ({ get: () => profileOf(readFacts(win), forcedOf(win.location?.search ?? ''), { gpu }), on: () => () => {} });
const tierOf = (dev, gpu, flags = {}, headless = false, search = '') => createFeatures({ profile: fakeProfile({ ...DEVICES[dev], location: { search } }, gpu), doc: null }).configure({ headless, flags }).feature('helicopters').tier;
test('the policy: full on a desktop or a tablet at L0-L1, lite at L2-L3, none on a phone; a capture none unless ?heli=; ?heli=0 off', () => {
  for (const [dev, g, want] of [['desktop', 0, 'full'], ['desktop', 1, 'full'], ['desktop', 2, 'lite'], ['ipadPro', 3, 'lite'], ['iphoneTurned', 1, 'off'], ['androidSideways', 2, 'off']]) assert.equal(tierOf(dev, g), want, `${dev} L${g}`);
  assert.equal(tierOf('desktop', 0, {}, true), 'off', 'a capture: none (the goldens unchanged)');
  assert.equal(tierOf('desktop', 0, { heli: '1' }, true), 'full', '?heli=1 in a capture');
  assert.equal(tierOf('iphoneTurned', 1, { heli: 'near' }), 'full');
  assert.equal(tierOf('desktop', 0, { heli: 'lite' }), 'lite');
  assert.equal(tierOf('desktop', 0, { heli: '0' }), 'off');
  assert.ok(POLICIES.helicopters.why.length > 20);
});

function fakeGpu() {
  const device = {
    createBuffer: (d) => ({ size: d.size, label: d.label }), createTexture: (d) => ({ ...d, createView: () => ({}) }), createSampler: () => ({}),
    createBindGroupLayout: (d) => d, createBindGroup: (d) => d, createPipelineLayout: (d) => d,
    createShaderModule: ({ label, code }) => ({ label, code, getCompilationInfo: async () => ({ messages: [] }) }),
    createComputePipelineAsync: async (d) => ({ label: d.label }), createRenderPipelineAsync: async (d) => ({ label: d.label }),
    queue: { writeBuffer: () => {} }, pushErrorScope() {}, popErrorScope: async () => null,
  };
  globalThis.GPUShaderStage ??= { VERTEX: 1, FRAGMENT: 2, COMPUTE: 4 }; globalThis.GPUBufferUsage ??= { COPY_DST: 8, UNIFORM: 64, STORAGE: 128, VERTEX: 32 };
  globalThis.GPUBufferUsage.VERTEX ??= 32;
  const errors = [], reg = createPipelineRegistry(device, { errors });
  return { reg, errors, base: { device, reg, frameBGL: {}, frameStruct: 'struct Frame { x: vec4f }', sky: { skyBGL: {}, skyBG: {} }, hdrTarget: { format: 'rgba16float' }, shadow: { view: {}, sampler: {}, buffer: {} }, depthFormat: 'depth32float', msaa: 4 } };
}
const passRec = () => { const draws = []; return { draws, setPipeline() {}, setBindGroup() {}, setVertexBuffer() {}, draw: (...a) => draws.push(a) }; };
test('the plug-in: the flyby drawn near the boat (a body and a rotor draw, the near LOD), none in a race, lite never near', async () => {
  const G = fakeGpu();
  const P = createHeliPlugin({ ...G.base, flags: { heli: 'near,150,58' }, fetchFn: fsFetch });
  await G.reg.buildAll(); await P.render.ready;
  P.attach({ hour: 15, seed: 1, boat: { x: 0, z: 0, headingDeg: 0 } });
  P.post(1 / 30, { hour: 15 });
  P.fill([0, 3, 0], 40);
  const p = passRec(), c = { calls: 0, triangles: 0 }; P.draw(p, c); P.drawRotors(p, c);
  assert.equal(p.draws.length, 2); assert.deepEqual(P.stats().render.lods, ['near']);
  P.fill([0, 3, 0], 40, { race: true }); const p2 = passRec(); P.draw(p2, c); P.drawRotors(p2, c);
  assert.equal(p2.draws.length, 0, 'a race: none');
  const G2 = fakeGpu(), L = createHeliPlugin({ ...G2.base, flags: { heli: 'near' }, tier: 'lite', fetchFn: fsFetch }); await G2.reg.buildAll(); await L.render.ready;
  L.attach({ hour: 15, boat: { x: 0, z: 0, headingDeg: 0 } }); L.post(1 / 30, { hour: 15 }); L.fill([0, 3, 0], 40);
  for (let i = 0; i < 60 * 30; i++) { L.post(1 / 30, { hour: 15 }); L.fill([0, 3, 0], 40); assert.notEqual(L.stats().render.lods[0], 'near'); }
  assert.deepEqual(G.errors, []);
});

test('the routes name no operator, no registration: plain place names only', () => {
  for (const r of Object.values(ROUTES)) assert.ok(!/helicopters?\b.*(inc|llc)|N\d{3,5}[A-Z]{0,2}\b/i.test(r.name), r.name);
});

test('readable morning and afternoon tours use the opening minute when the existing track allows', () => {
  const starts = [
    STARTS.fannette,
    { x: 11833, z: -851, speed: 2, headingDeg: 124, sailSide: -1 },
    { x: 11735, z: -738, speed: .5, headingDeg: 124, swimming: true },
  ];
  for (const start of starts) for (let seed = 0; seed < 6; seed++) {
    const q = birthShift(start, { tracks: T, hour: seed % 2 ? 15 : 10, seed });
    assert.ok(q && q.t >= 15 && q.t <= 52 && q.px >= 20 && q.frameS >= 4, JSON.stringify(q));
  }
});
