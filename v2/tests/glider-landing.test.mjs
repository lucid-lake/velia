// The glider's landings (v2/sim/glider/landing.js) with the real flight model: the flare assist's ramp, the grades at their
// thresholds (a 30° bank touches a tip first, 15° does not), the settle guard before trees, water and the calm end states.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flareStrength, gradeOf, createLanding, LANDING } from '../sim/glider/landing.js';
import { readFileSync } from 'node:fs';
import { createCover, groundKind, beachAt } from '../sim/glider/cover.js';
import { heightAt } from '../../src/sim/terrain.js';
import { gliderEndModel } from '../ui/endCard.js';
import { createCraft, stepFrame, rho, steadyGlide } from '../sim/glider/flight.js';
import { POLARS } from '../sim/glider/polars.js';

const P = POLARS.hang, DT = 1 / 60, STILL = { wx: 0, wy: 0, wz: 0, dw: 0 };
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
function land({ kind = 'sand', bank = 0, assist = true, forest = 0, h = 6, groundY = () => 0, s = 12, head = 0 } = {}) {
  const air = { wx: 0, wy: 0, wz: head, dw: 0 };   // head: a wind from the north (m/s), into the wing's heading
  const c = createCraft(P, { p: { x: 0, y: h, z: 0 }, heading: 0, speedMs: steadyGlide(P, 1, rho(h)).speedMs, w: { x: 0, y: 0, z: head } });
  c.bank = bank;
  const lm = createLanding({ height: groundY, kindAt: () => kind, coverOf: (x, z, o) => Object.assign(o, { urban: 0, forest, rock: 0, known: true }) });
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

test('over forest the settle begins before any contact; water fades the wing\'s speed', () => {
  const f = land({ kind: 'trees', forest: 0.8, h: 30 });
  const e = f.events[0];
  assert.equal(e.state, 'settle'); assert.equal(e.touched, false);
  assert.equal(f.events.at(-1).state, 'ended');
  const w = land({ kind: 'water', assist: false });
  const wi = w.events.findIndex((x) => x.state === 'water');
  assert.ok(wi >= 0);
  // after contact the speed fades: under 0.5 m/s within 1.5 s
  const c = createCraft(P, { p: { x: 0, y: 4, z: 0 }, heading: 0, speedMs: 12, w: { x: 0, y: 0, z: 0 } });
  const lm = createLanding({ height: () => 0, kindAt: () => 'water', coverOf: (x, z, o) => Object.assign(o, { forest: 0, known: true }) });
  let t = 0, at = null;
  for (let i = 0; i < 600; i++) {
    stepFrame(c, { pitch: 0, roll: 0 }, STILL, () => 0, DT); t += DT; lm.step(c, DT, t);
    if (lm.state === 'water' && at == null) at = t;
    if (at != null && t - at >= 1.5) break;
  }
  assert.ok(Math.hypot(c.v.x, c.v.z) < 0.5, `speed ${Math.hypot(c.v.x, c.v.z)}`);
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
