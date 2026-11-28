// The slim docking (v2/sim/berthMark.js createDockRule, rateDocking; src/sail/challenges.js docked; v2/sim/sailHome.js): docked is
// recognised in a free berth (hull inside the outline, heading within 10 degrees, under 0.3 m/s for 1.5 s, the side within 1 m); the
// approach's three ratings; the logbook's line and count; the outline and the dock look are the default (no ?dock flag); the harbour
// pilot home: a hand takes her at once (its whole run home, the stop at the berth, the fresh wind and the sweep: slow/sail-home.slow.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { freeBerths, createDockRule, rateDocking, dockedLine, hullInside, headingOff, DOCKED, RATING } from '../sim/berthMark.js';
import { createTackle, hullOutline } from '../../src/sim/boat/tackle.js';
import { createChallenges, CHALLENGES } from '../../src/sail/challenges.js';
import { V2_ROWS } from '../engine/flags.js';

const DEG = Math.PI / 180;
const H = JSON.parse(readFileSync(new URL('../assets/towns/harbour.json', import.meta.url), 'utf8'));
import { piersOf } from '../sim/seamanship.js';
const PIERS = piersOf(JSON.parse(readFileSync(new URL('../assets/towns/piers.json', import.meta.url), 'utf8')));
const BERTHS = freeBerths(H, { occupied: [5, 7, 13, 15] });
const OUTLINE = hullOutline(15);
const home = BERTHS.find((b) => b.kind === 'alongside' && b.id === 0);
const at = (b, o = {}) => ({ x: b.x, z: b.z, heading: b.headingDeg * DEG, u: 0, v: 0, yawRate: 0, sog: 0, ...o });

test('docked: still in a free berth for 1.5 s, the hull inside its outline, the heading within 10 degrees, the side within 1 m', () => {
  const tk = createTackle({ piers: PIERS });
  const run = (s, secs, stillS) => { const r = createDockRule({ berths: BERTHS, outline: OUTLINE }); let got = null; for (let t = 0; t < secs && !got; t += 0.1) got = r.update(s, 0.1, { tk, ...(stillS ? { stillS } : {}) }); return got; };
  assert.equal(run(at(home), 1.4), null, 'not yet: 1.4 s');
  assert.equal(run(at(home), 1.7), home, 'her home berth after 1.5 s');
  assert.equal(run(at(home, { heading: (home.headingDeg + 180) * DEG }), 1.7), home, 'alongside either way along it');
  assert.equal(run(at(home, { heading: (home.headingDeg + 15) * DEG }), 3), null, '15 degrees off: not docked');
  assert.equal(run(at(home, { sog: 0.4, u: 0.4 }), 3), null, 'under way at 0.4 m/s');
  const h = home.headingDeg * DEG, off = (m) => at(home, { x: home.x + Math.cos(h) * m, z: home.z + Math.sin(h) * m });   // m to starboard: off the dock
  assert.equal(run(off(0.6), 1.7), home, '0.8 m off the dock\'s face: within 1 m');
  assert.equal(run(off(1.2), 3), null, '1.4 m off: the side not within 1 m');
  assert.equal(run(at(home, { x: home.x + Math.sin(h) * 1.6, z: home.z - Math.cos(h) * 1.6 }), 3), null, '1.6 m along: the hull past the outline\'s end');
  const slip = BERTHS.find((b) => b.kind === 'slip' && b.id === 11);
  assert.ok(hullInside(slip, at(slip), OUTLINE) && headingOff(slip, slip.headingDeg * DEG) === 0, 'a slip: in its outline, on its heading');
  assert.equal(run(at(home), 0.5, DOCKED.pilotStillS), home, 'the pilot\'s crew: a line in hand (0.3 s)');
});

test('the ratings: clean (nothing at 0.5 m/s), a bump (0.5 to 1.5 m/s), hard (any at 1.5 m/s or more); the logbook\'s line and its count', () => {
  assert.equal(rateDocking([]), RATING.clean);
  assert.equal(rateDocking([0.2, 0.49]), 'clean');
  assert.equal(rateDocking([0.3, 0.5]), 'a bump');
  assert.equal(rateDocking([1.49, 0.7]), 'a bump');
  assert.equal(rateDocking([0.6, 1.5]), 'hard');
  assert.equal(dockedLine('clean'), 'Docked at Lakeside Marina · clean');
  assert.equal(dockedLine('a bump'), 'Docked at Lakeside Marina · a bump');
  const store = { m: {}, getItem(k) { return this.m[k] ?? null; }, setItem(k, v) { this.m[k] = v; } };
  const ch = createChallenges({ courses: {}, storage: store });
  assert.equal(CHALLENGES.find((c) => c.id === 'moor').name, 'docked at the marina');
  ch.docked('clean'); ch.docked('hard');
  assert.equal(ch.docked('clean').label, 'clean · 2/3', 'the tile\'s corner: the last word and the count');
});

test('the outline and the dock look are the default: no ?dock flag row', () => {
  assert.ok(!V2_ROWS.some((r) => r.name === 'dock'));
});

import { homeRun } from './helpers/sail-home-run.mjs';

test('the harbour pilot home: a steer while she drops her sails or motors in stops it at once; she is the player\'s as she lies (the stop at the berth: the slow lane)', () => {
  for (const phase of ['prep', 'in']) {
    const r = homeRun({ inputAt: (P) => P.state === phase, until: (P) => P.state === 'taken' });
    assert.ok(r.steered, `${phase}: reached`);
    assert.equal(r.P.state, 'taken', `${phase}: the pilot let go`);
    assert.equal(r.P.why, 'hand');
  }
});
