// The helicopter encounter (v2/sim/heliEncounter.js, sim/helicopter.js S.encounter, ?heli=glider): one R44 flown at the glider on a
// chosen pass by her live pose. Head-on, crossing her nose and formation: each comes in from far off, is closest at about the asked
// distance at about the asked time, banks and climbs or dives as a real helicopter can (coordinated banks to 35°, its acceleration
// capped), clears the ground, and leaves; the player's own pass is unchanged without the flag; the flag parses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createEncounter, encounterOpts, ENCOUNTER, herAhead } from '../sim/heliEncounter.js';
import { buildTracks, createHelicopters, parseHeli } from '../sim/helicopter.js';

const DEG = Math.PI / 180, G = 9.81;
// a glider at 12 m/s sinking 1 m/s, flying straight or turning turnDegS; the encounter stepped with her at 60 Hz
function fly(opts, { turnDegS = 0, s = 90, groundAt = () => 0, y0 = 500 } = {}) {
  let g = { x: 0, y: y0, z: 0, vx: 0, vy: -1, vz: -12, headingDeg: 0, turnDegS };
  const E = createEncounter(opts, { groundAt }).start(g), P = {}, dt = 1 / 60;
  const out = { E, start: null, maxBank: 0, maxPitch: 0, minClear: Infinity, maxAccel: 0, vMax: 0, at: null, sawBankAway: 0, climbs: 0, dives: 0 };
  let pv = null;
  for (let t = 0; t < s && !E.done; t += dt) {
    const h = (g.headingDeg + turnDegS * dt) * DEG;
    g = { ...g, headingDeg: h / DEG, x: g.x + Math.sin(h) * 12 * dt, z: g.z - Math.cos(h) * 12 * dt, y: g.y - dt, vx: Math.sin(h) * 12, vz: -Math.cos(h) * 12 };
    E.step(dt, g, P);
    out.start ??= Math.hypot(P.x - g.x, P.z - g.z);
    out.maxBank = Math.max(out.maxBank, Math.abs(P.bank)); out.maxPitch = Math.max(out.maxPitch, Math.abs(P.pitch)); out.vMax = Math.max(out.vMax, P.v);
    out.minClear = Math.min(out.minClear, P.y - Math.max(0, groundAt(P.x, P.z)));
    if (pv) out.maxAccel = Math.max(out.maxAccel, Math.hypot(P.vx - pv.vx, P.vz - pv.vz) / dt);
    if (P.vy > 2) out.climbs += dt; if (P.vy < -2) out.dives += dt;
    if (Math.abs(t - E.opts.atS) < dt / 2) {
      const fx = Math.sin(h), fz = -Math.cos(h), dx = P.x - g.x, dz = P.z - g.z;
      out.at = { ahead: dx * fx + dz * fz, right: dx * -fz + dz * fx, up: P.y - g.y, slant: Math.hypot(dx, P.y - g.y, dz) };
    }
    if (Math.abs(P.bank) > 20 * DEG) out.sawBankAway += dt;
    pv = { ...P };
  }
  return out;
}

test('head-on: from a kilometre ahead, diving in, closest 30-40 m beside her at the asked moment (straight or in a gentle turn), then a climbing 30° break away', () => {
  for (const turnDegS of [0, 8, 20]) {
    const r = fly({ kind: 'head', distM: 35, atS: 18 }, { turnDegS });
    assert.ok(r.start > 800, `in from ${r.start.toFixed(0)} m`);
    assert.ok(r.at && Math.abs(r.at.ahead) < 8 && Math.abs(r.at.right - 35) < 5 && r.at.up < 0, `at 18 s ${JSON.stringify(r.at)} (turn ${turnDegS})`);
    assert.ok(Math.abs(r.E.closest.slant - 35) < 5 && Math.abs(r.E.closest.t - 18) < 1, `closest ${r.E.closest.slant.toFixed(1)} m at ${r.E.closest.t.toFixed(1)} s`);
    assert.ok(r.maxBank > 25 * DEG && r.maxBank <= 35.01 * DEG && r.sawBankAway > 3, `bank ${(r.maxBank / DEG).toFixed(0)}°`);
    assert.ok(r.dives > 3 && r.climbs > 3, `dives ${r.dives.toFixed(1)} s, climbs ${r.climbs.toFixed(1)} s`);
    assert.ok(r.E.done, 'gone, far off');
  }
});

test('crossing: across her nose the asked distance ahead, its last turn banked toward her (its rotor\'s top to her camera), then off climbing', () => {
  for (const side of [1, -1]) {
    const r = fly({ kind: 'cross', distM: 70, atS: 24, side });
    assert.ok(r.start > 600, `in from ${r.start.toFixed(0)} m`);
    assert.ok(Math.abs(r.at.ahead - 70) < 8 && Math.abs(r.at.right) < 8, JSON.stringify(r.at));
    assert.ok(r.maxBank > 25 * DEG && r.maxBank <= 35.01 * DEG, `bank ${(r.maxBank / DEG).toFixed(0)}°`);
    assert.ok(r.E.done);
  }
  // banked toward her: at the crossing its lift (the rotor's up) leans toward her
  let g = { x: 0, y: 500, z: 0, vx: 0, vy: -1, vz: -12, headingDeg: 0, turnDegS: 0 };
  const E = createEncounter({ kind: 'cross', distM: 70, atS: 24 }).start(g), P = {};
  for (let t = 0; t < 23.5; t += 1 / 60) { g = { ...g, z: g.z - 12 / 60, y: g.y - 1 / 60 }; E.step(1 / 60, g, P); }
  const right = [Math.cos(P.heading), 0, Math.sin(P.heading)], toHer = [g.x - P.x, 0, g.z - P.z];
  assert.ok(P.bank * (right[0] * toHer[0] + right[2] * toHer[2]) > 0 && Math.abs(P.bank) > 20 * DEG, `bank ${(P.bank / DEG).toFixed(0)}° toward her`);
});

test('formation: in from hundreds of metres behind, on station beside her by the asked time and held there 10 s, then a diving, banked peel away', () => {
  for (const turnDegS of [0, 6]) {
    const r = fly({ kind: 'form', distM: 30, atS: 22, aheadM: 15 }, { turnDegS });
    assert.ok(r.start > 250, `in from ${r.start.toFixed(0)} m`);
    assert.ok(Math.abs(r.at.right - 30) < 6 && Math.abs(r.at.ahead - 15) < 10 && Math.abs(r.at.up + 3) < 5, `${JSON.stringify(r.at)} (turn ${turnDegS})`);
    assert.ok(r.E.closest.slant > 20, `never closer than ${r.E.closest.slant.toFixed(1)} m`);
    assert.ok(r.dives > 2 && r.maxBank > 25 * DEG, `the peel: dives ${r.dives.toFixed(1)} s, bank ${(r.maxBank / DEG).toFixed(0)}°`);
  }
});

test('a real helicopter\'s limits: coordinated banks to 35°, its acceleration across capped (5.7 m/s²) and its speed to 125 kn; the ground cleared by 30 m (the lake by 15)', () => {
  for (const kind of ENCOUNTER.kinds) {
    const r = fly({ kind }, { turnDegS: 4 });
    assert.ok(r.maxBank <= 35.01 * DEG && r.maxPitch <= 15.01 * DEG, kind);
    assert.ok(r.maxAccel <= ENCOUNTER.accelH * 1.15 + 0.5, `${kind}: ${r.maxAccel.toFixed(2)} m/s²`);
    assert.ok(r.vMax <= ENCOUNTER.maxKn * 0.514444 + 0.01, kind);
    assert.ok(Math.tan(35 * DEG) * G > ENCOUNTER.accelH, 'its bank cap covers its turn');
  }
  // a ridge 480 m high under her path ahead (she flies at 500 m): the pass climbs over it, never under 30 m from it
  const ridge = (x, z) => (z < -200 && z > -900 ? 480 : 0);
  const r = fly({ kind: 'head', distM: 35, atS: 18 }, { groundAt: ridge });
  assert.ok(r.minClear >= 29, `clear by ${r.minClear.toFixed(1)} m`);
  const lake = fly({ kind: 'head', distM: 35, atS: 18 }, { y0: 20 });
  assert.ok(lake.minClear >= 13 && lake.minClear < 25, `over the lake by ${lake.minClear.toFixed(1)} m`);
});

test('her place ahead: round her live circle at her turn rate, straight on when she flies straight', () => {
  const g = { x: 0, y: 100, z: 0, vx: 0, vz: -12, vy: 0, headingDeg: 0, turnDegS: 20 }, a = herAhead(g, 18);
  assert.ok(Math.hypot(a[0], a[2]) < 1 && Math.abs(a[3] - 2 * Math.PI) < 1e-9, 'a full circle in 18 s: back where she was');
  const b = herAhead({ ...g, turnDegS: 0 }, 10);
  assert.ok(Math.abs(b[2] + 120) < 1e-9 && Math.abs(b[0]) < 1e-9);
});

test('?heli=glider asks for it: the kind, the distance, the time, the side and the formation\'s lead parsed (floors kept); the default unchanged', () => {
  assert.deepEqual(parseHeli('glider'), { mode: 'glider', enc: encounterOpts({}) });
  const p = parseHeli('glider,cross,50,12,-1');
  assert.equal(p.enc.kind, 'cross'); assert.equal(p.enc.distM, 50); assert.equal(p.enc.atS, 12); assert.equal(p.enc.side, -1);
  assert.equal(parseHeli('glider,form,5').enc.distM, ENCOUNTER.minDistM, 'never closer than 20 m');
  assert.equal(parseHeli('glider,form,30,20,1,40').enc.aheadM, 40);
  assert.equal(parseHeli('glider,loop').enc.kind, 'head', 'an unknown kind: head-on');
  assert.equal(parseHeli('1').mode, 'on');
});

test('in the fleet: with the encounter asked, Launch arms it in place of her pass, her first flown pose starts it (one helicopter, flight "enc"), and it lands when done; without it, her pass is the game\'s', () => {
  const tracks = buildTracks();
  const at = { x: 14180, z: -6400, y: 470, headingDeg: 0, facingDeg: 270, speedMs: 12, column: { x: 14212, z: -6400 }, side: 1 };
  const D = createHelicopters({ tracks, hour: 15, seed: 3 }); D.post(0.5, { hour: 15 });
  const pass = D.gliderPass(at);
  assert.ok(pass && pass.heli && !pass.kind, 'the default: the game\'s own pass');
  const S = createHelicopters({ tracks, hour: 20.2, seed: 3, encounter: encounterOpts({ kind: 'head', atS: 12 }) }); S.post(0.5, { hour: 20.2 });
  const armed = S.gliderPass(at);
  assert.equal(armed.kind, 'head', 'armed at Launch, even after the tours\' hours');
  let g = { x: at.x, y: at.y, z: at.z, vx: 0, vy: -1, vz: -12, headingDeg: 0, turnDegS: 0 }, seen = 0, done = false;
  for (let t = 0; t < 120; t += 0.1) {
    g = { ...g, z: g.z - 1.2, y: g.y - 0.1 };
    S.glider(g); S.post(0.1, { hour: 20.2 });
    const H = S.helis.filter((q) => q.flight === 'enc');
    assert.ok(H.length <= 1);
    if (H.length) { seen++; assert.ok(H[0].pose.on && Number.isFinite(H[0].pose.x)); }
    if (S.enc?.done) { done = true; break; }
  }
  assert.ok(seen > 100 && done, `flown ${seen} steps, done ${done}`);
  assert.ok(Math.abs(S.enc.closestM - 35) < 6, `closest ${S.enc.closestM} m`);
  assert.ok(!S.helis.some((q) => q.flight === 'enc'), 'landed (hidden) after it');
  // the hook: asked again mid-flight, it flies again
  S.encounter({ kind: 'form' }); S.glider(g); S.post(0.1, { hour: 20.2 });
  assert.equal(S.enc.kind, 'form');
});
