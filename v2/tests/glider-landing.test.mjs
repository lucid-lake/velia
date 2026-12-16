// The glider's landings (v2/sim/glider/landing.js) with the real flight model: the flare assist's ramp, the grades at their
// thresholds (a 30° bank touches a tip first, 15° does not), the settle guard before a town, the crowns as a surface, the crash lines
// on each side, the crash's cause (a low stall, the lee) and the calm end states.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flareStrength, gradeOf, createLanding, slopeHit, LANDING } from '../sim/glider/landing.js';
import { readFileSync } from 'node:fs';
import { createCover, groundKind, beachAt } from '../sim/glider/cover.js';
import { heightAt } from '../../src/sim/terrain.js';
import { gliderEndModel } from '../ui/endCard.js';
import { createCraft, stepFrame, rho, steadyGlide } from '../sim/glider/flight.js';
import { POLARS } from '../sim/glider/polars.js';

const P = POLARS.hang, DT = 1 / 60, DEG = Math.PI / 180, STILL = { wx: 0, wy: 0, wz: 0, dw: 0 };
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b} ± ${tol}`);

test('the flare assist ramps with height while S is held, and is off without it', () => {
  assert.equal(flareStrength(1.5, -1), 0); assert.equal(flareStrength(3, -1), 0);
  near(flareStrength(0.9, -1), 0.5, 0.01, '0.9 m'); assert.equal(flareStrength(0.3, -1), 1); assert.equal(flareStrength(0, -1), 1);
  for (const h of [0, 0.5, 1, 2]) assert.equal(flareStrength(h, 0), 0);
});

test('the grades at their thresholds', () => {
  assert.equal(gradeOf(1.7, 7.9, false), 'clean');
  assert.equal(gradeOf(0.9, 12.0, false), 'runout'); assert.equal(gradeOf(2.5, 7, false), 'runout');
  assert.equal(gradeOf(3.5, 5, false), 'hard'); assert.equal(gradeOf(0.9, 12, true), 'hard'); assert.equal(gradeOf(0.9, 10, true), 'runout');
});

// a glide from 6 m onto ground of one kind, hands off or with the assist, through the landing machine
function land({ kind = 'sand', bank = 0, assist = true, h = 6, groundY = () => 0, s = 12, head = 0 } = {}) {
  const air = { wx: 0, wy: 0, wz: head, dw: 0 };   // head: a wind from the north (m/s), into the wing's heading
  const c = createCraft(P, { p: { x: 0, y: h, z: 0 }, heading: 0, speedMs: steadyGlide(P, 1, rho(h)).speedMs, w: { x: 0, y: 0, z: head } });
  c.bank = bank;
  const lm = createLanding({ height: groundY, kindAt: () => kind });
  const events = [];
  let touched = false, t = 0;
  for (let i = 0; i < s * 60 && lm.state !== 'ended'; i++) {
    const hf = c.p.y - P.footM - groundY(c.p.x, c.p.z);
    const ctl = assist && hf < 3 ? { pitch: 0, roll: 0, flare: flareStrength(hf, -1) } : { pitch: 0, roll: 0 };
    stepFrame(c, ctl, air, groundY, DT);
    t += DT;
    if (c.ground) touched = true;
    const e = lm.step(c, DT, t);
    if (e) events.push({ ...e, touched, t, speed: Math.hypot(c.v.x + c.w.x, c.v.z + c.w.z) });
  }
  return { lm, events, c };
}

test('a flared landing into a light breeze is clean, stands and ends; no flare runs out; the card comes 2.2 s after the end began', () => {
  const a = land({ head: 2 });   // in still air the assist touches at 8.06 m/s over the ground, just past the clean line's 8
  assert.equal(a.events.find((e) => e.state === 'ground').grade, 'clean');
  assert.deepEqual(a.events.map((e) => e.state).filter((s) => s !== 'flare' && s !== 'aloft'), ['ground', 'stand', 'ended']);
  assert.ok(!a.lm.cardDue(a.lm.endT + 2.1) && a.lm.cardDue(a.lm.endT + LANDING.cardS));
  assert.equal(land({ assist: false }).events.find((e) => e.state === 'ground').grade, 'runout');
});

test('a 30° bank touches a tip first and grades hard; 15° lands on the feet', () => {
  const b30 = land({ bank: (30 * Math.PI) / 180, assist: false });
  const g = b30.events.find((e) => e.state === 'ground');
  assert.equal(g.grade, 'hard'); assert.equal(g.touched, false, 'the tip before the feet');
  assert.notEqual(land({ bank: (15 * Math.PI) / 180, assist: false }).events.find((e) => e.state === 'ground').grade, 'hard');
});

test('a town still settles before any contact; water under the crash lines fades the wing\'s speed', () => {
  const f = land({ kind: 'town', assist: false });
  assert.equal(f.events[0].state, 'settle'); assert.equal(f.events[0].touched, false);
  assert.equal(f.events.at(-1).state, 'ended');
  // a slow touch on the water (2 m/s down, 6 m/s over it) ends calm, and the speed fades (τ 0.4 s): by e² over its 0.8 s fade
  const lm = createLanding({ height: () => 0, kindAt: () => 'water' });
  const c = fake({ y: P.footM, vx: 6, vDown: 2, ground: true });
  assert.equal(lm.step(c, DT, 0).state, 'water');
  let t = 0; while (t < 1.5) { t += DT; lm.step(c, DT, t); }
  near(Math.hypot(c.v.x, c.v.z), 6 * Math.exp(-2), 0.05, 'the faded speed');
});

// a craft at a contact, as the flight leaves it (sim/glider/flight.js contactStep): ground speed vx (east), vDown at the touch
function fake({ polar = P, x = 0, y = 0, z = 0, vx = 10, vy = 0, vDown = 0, ground = false, tip = false, bank = 0, brkT = Infinity } = {}) {
  return { polar, p: { x, y, z }, v: { x: vx, y: vy, z: 0 }, w: { x: 0, y: 0, z: 0 }, heading: Math.PI / 2, bank, flare: 0, brkT, ground,
    contact: { hFeet: ground ? 0 : 5, vDown, groundSpeed: Math.abs(vx), tip, touched: ground, hit: ground ? vDown : 0 } };
}
const machine = (o = {}) => createLanding({ height: o.height ?? (() => 0), kindAt: o.kindAt ?? (() => 'meadow'), canopy: o.canopy ?? null, nearBoat: o.nearBoat ?? null });
const STAND = { crown: () => 30, at: () => 30 };   // a stand whose crowns stand 30 m over flat ground

test('the crowns are a surface: 40 m over 30 m crowns flies on, 25 m ends in the pines; a wingtip in a crown too', () => {
  const pass = (h, bank = 0, s = 3) => {
    const c = createCraft(P, { p: { x: 0, y: h, z: 0 }, heading: 0, speedMs: 14, w: { x: 0, y: 0, z: 0 } }); c.bank = bank;
    const lm = machine({ canopy: STAND, kindAt: () => 'trees' });
    let t = 0;
    for (let i = 0; i < s * 60 && lm.state !== 'crash'; i++) { stepFrame(c, { pitch: 0, roll: 0 }, STILL, () => 0, DT); t += DT; lm.step(c, DT, t); }
    return lm;
  };
  assert.equal(pass(40).state, 'aloft');
  const low = pass(25);
  assert.equal(low.state, 'crash'); assert.equal(low.end.kind, 'trees'); assert.equal(low.end.cause, 'trees'); assert.equal(low.end.cut, false);
  // the feet 0.5 m over the crowns, banked 40°: the low tip (4.95 m out, 3.2 m down) dips in
  const c = fake({ y: 30.5 + P.footM, bank: 40 * DEG, vx: 14 }), lm = machine({ canopy: STAND, kindAt: () => 'trees' });
  assert.equal(lm.step(c, DT, 0)?.state, 'crash', 'the tip in the crown');
  assert.equal(machine({ canopy: STAND, kindAt: () => 'trees' }).step(fake({ y: 30.5 + P.footM, vx: 14 }), DT, 0), null, 'level, clear');
});

test('the crash lines, each side: the ground, a slope, rock, the water, a boat near; the crown cut over 80 km/h for an open pilot', () => {
  const ground = (vDown, o = {}) => machine(o).step(fake({ y: P.footM, vDown, ground: true, ...o.c }), DT, 0) && machine(o);
  const first = (o) => { const lm = machine(o); lm.step(fake({ y: P.footM, ground: true, ...o.c }), DT, 0); return lm; };
  assert.notEqual(first({ c: { vDown: 4.9, vx: 6 } }).state, 'crash', '4.9 m/s down: a hard landing');
  assert.equal(first({ c: { vDown: 5.1, vx: 6 } }).state, 'crash', '5.1 m/s down');
  assert.equal(first({ c: { vDown: 5.1, vx: 6 } }).end.cause, 'ground');
  // a 0.3 slope rising east (16.7°): flying east at 12 m/s into it (12 × 0.3 / 1.044 = 3.45 m/s along its normal, with 0.5 down: 3.9)
  const slope = (x) => 0.3 * x;
  assert.notEqual(first({ height: slope, c: { vDown: 0.5, vx: 12 } }).state, 'crash', '3.9 m/s into the slope');
  const into = first({ height: slope, c: { vDown: 0.7, vx: 12 } });
  assert.equal(into.state, 'crash', '4.1 m/s into the slope'); assert.equal(into.end.slope, true);
  near(slopeHit(slope, 0, 0, 12, 0, 0.5).vNormal, 3.927, 0.01, 'into the slope');
  // rock (past 31°, the kind says): calm under 2.5 m/s into it, a crash over
  assert.equal(first({ kindAt: () => 'rock', c: { vDown: 2.4, vx: 1 } }).end.kind, 'rock');
  assert.notEqual(first({ kindAt: () => 'rock', c: { vDown: 2.4, vx: 1 } }).state, 'crash');
  assert.equal(first({ kindAt: () => 'rock', c: { vDown: 2.6, vx: 1 } }).state, 'crash');
  // the water: 3 m/s down, 10 m/s over it; never by a boat
  const water = (vDown, vx, boat = false) => first({ kindAt: () => 'water', nearBoat: () => boat, c: { vDown, vx } }).state;
  assert.equal(water(2.9, 9.9), 'water'); assert.equal(water(3.1, 5), 'crash'); assert.equal(water(1, 10.1), 'crash'); assert.equal(water(4, 14, true), 'water');
  // the crown cut: a hang glider at 79 km/h shows its rest, at 81 km/h cuts; the sailplane (its pilot in a closed cockpit) never cuts
  const crown = (polar, kmh) => { const lm = machine({ canopy: STAND, kindAt: () => 'trees' }); lm.step(fake({ polar, y: 29 + polar.footM, vx: kmh / 3.6 }), DT, 0); return lm.end; };
  assert.equal(crown(P, 79).cut, false); assert.equal(crown(P, 81).cut, true); assert.equal(crown(POLARS.sailplane, 140).cut, false); assert.equal(crown(POLARS.para, 40).cut, false);
  assert.equal(crown(POLARS.para, 30).cause, 'trees', 'a paraglider settling into a crown at 30 km/h crashes too');
});

test('the cause: a break at 10 m ends Stalled, over 5 m/s down; 5 s of the lee\'s sink ends Sink behind the ridge', () => {
  for (const polar of [P, POLARS.para]) {
    // trim at 11 m over flat meadow, then S eased in over 3 s: the break comes about 10 m up as the speed bleeds off
    const c = createCraft(polar, { p: { x: 0, y: 11 + polar.footM, z: 0 }, heading: 0, speedMs: steadyGlide(polar, polar.clTrim, rho(11)).speedMs, w: { x: 0, y: 0, z: 0 } });
    const lm = machine();
    let t = 0, hBreak = null;
    for (let i = 0; i < 20 * 60 && lm.state !== 'crash' && lm.state !== 'ground'; i++) {
      stepFrame(c, { pitch: -Math.min(1, t / 3), roll: 0 }, STILL, () => 0, DT); t += DT; lm.step(c, DT, t);
      if (hBreak == null && c.brkT < 1) hBreak = c.p.y - polar.footM;
    }
    assert.ok(hBreak >= 8 && hBreak <= 11, `${polar.id}: broke ${hBreak?.toFixed(1)} m up`);
    assert.equal(lm.state, 'crash', `${polar.id}: ${lm.state}`); assert.equal(lm.end.cause, 'stall');
    assert.ok(lm.end.vDown > 5, `${polar.id}: ${lm.end.vDown.toFixed(1)} m/s down`); near(lm.end.stallH, hBreak, 0.5, 'its height');
  }
  // the lee: 5 s sinking at 2.4 m/s in a ridge term of −1.8 m/s, then the ground at 5.5 m/s; the same without the ridge is a hard landing
  for (const [ridge, cause] of [[-1.8, 'lee'], [0, 'ground']]) {
    const lm = machine();
    const c = fake({ y: 40, vy: -2.4, vx: 10 });
    for (let i = 0; i < 5.5 * 60; i++) lm.step(c, DT, i * DT, ridge);
    c.ground = true; c.contact.vDown = 5.5; c.p.y = P.footM;
    lm.step(c, DT, 6, ridge);
    assert.equal(lm.end.cause, cause, `ridge ${ridge}`);
    if (cause === 'lee') { near(lm.end.leeSink, 2.4, 0.01, 'its sink'); near(lm.end.leeH, 39 , 0.5, 'its height'); }
  }
});

test('the lee looks back over the craft\'s own lee.s: 2.5 s of the sink after a level glide is the lee on a 2 s row, a hard landing on the 5 s row', () => {
  const short = { ...P, crash: { ...P.crash, lee: { ...P.crash.lee, s: 2 } } };
  for (const [polar, cause] of [[short, 'lee'], [P, 'ground']]) {
    const lm = machine(), c = fake({ polar, y: 40, vy: 0, vx: 10 });
    let t = 0;
    for (let i = 0; i < 3 * 60; i++) lm.step(c, DT, t += DT, 0);
    c.v.y = -2.4;
    for (let i = 0; i < 2.5 * 60; i++) lm.step(c, DT, t += DT, -1.8);
    c.ground = true; c.contact.vDown = 5.5; c.p.y = P.footM;
    lm.step(c, DT, t += DT, -1.8);
    assert.equal(lm.end.cause, cause, `lee.s ${polar.crash.lee.s}`);
  }
});

test('ground kinds from the cover and the beach at the point', () => {
  const c = (o) => ({ urban: 0, forest: 0, rock: 0, known: true, ...o });
  assert.equal(groundKind(-1, 0, c({})), 'water'); assert.equal(groundKind(5, 0.7, c({})), 'rock');
  assert.equal(groundKind(5, 0, c({ urban: 0.4 })), 'town'); assert.equal(groundKind(5, 0, c({ forest: 0.6 })), 'trees');
  assert.equal(groundKind(1, 0, c({ forest: 0.6 }), 0.5), 'sand'); assert.equal(groundKind(5, 0, c({})), 'meadow');
  assert.equal(groundKind(5, 0.1, { known: false }), 'meadow');
});

test('the real beaches are sand, though a 200 m cover cell holds only a strip of them: Sand Harbor\'s and Zephyr Cove\'s land "Landed"', () => {
  const cover = createCover(JSON.parse(readFileSync(new URL('../sim/glider/cover.json', import.meta.url), 'utf8')));
  const kind = (x, z) => { const e = 20, sl = Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e), cv = cover.coverOf(x, z, {});
    return groundKind(heightAt(x, z), sl, cv, beachAt(heightAt, x, z, sl, cv.urban)); };
  for (const [name, x, z] of [['Sand Harbor, the main beach', 14748, -26896], ['Sand Harbor, the boat ramp\'s beach', 14530, -27326], ['Zephyr Cove\'s beach', 13135, -6270]]) {
    assert.equal(kind(x, z), 'sand', name);
    assert.equal(gliderEndModel({ kind: kind(x, z), grade: 'clean' }).title, 'Landed', name);
  }
  assert.equal(kind(15100, -27500), 'trees', 'the forest above Sand Harbor');
});

test('the authored fields say what the ground is: Zephyr Cove\'s beach lands on sand where the cover\'s 200 m cells read the resort as town; Nevada Beach too', async () => {
  const { gliderSitesOf } = await import('../sim/regions.js');
  const { createKindAt, fieldAt } = await import('../sim/glider/cover.js');
  const waters = JSON.parse(readFileSync(new URL('../../src/waters/tahoe-emerald.json', import.meta.url), 'utf8'));
  const cover = createCover(JSON.parse(readFileSync(new URL('../sim/glider/cover.json', import.meta.url), 'utf8')));
  const { fields } = gliderSitesOf(waters);
  const withFields = createKindAt({ height: heightAt, cover, fields }), bare = createKindAt({ height: heightAt, cover });
  assert.equal(bare(13175, -5960), 'town', 'the beach by the pier, as the cover alone reads it');
  assert.equal(withFields(13175, -5960), 'sand');
  assert.equal(fieldAt(fields, 13175, -5960).name, 'Zephyr Cove\'s beach');
  assert.equal(withFields(13000, -6000), 'water', 'a field never makes the lake dry');
  assert.equal(withFields(12930, -2850), 'sand');
  for (const f of fields) {
    assert.ok(f.lengthM >= 35 && f.kind === 'sand', `${f.id}: a 35 m run or more`);
    assert.ok(heightAt(f.centre[0], f.centre[1]) >= 0.3 && heightAt(f.centre[0], f.centre[1]) <= 8, `${f.id}: its centre on dry, low ground`);
  }
});
