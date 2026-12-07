// Tessie's hits follow the hull (v2/sim/tessieHits.js, v2/living/powerTraffic.js, v2/sim/tessieBounty.js): sailboats and kayaks go
// over; runabouts are rocked (22 degrees), Velia Travel soaked (5), the paddle-wheeler soaked;
// paddleboarders and jet skis splashed. Scoring is by hull; the South Lake set counts only South Lake runabouts; a _v 3 save migrates.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createTessieHits, hitRule, HIT_RULE, hullR, graceFor, HITS } from '../sim/tessieHits.js';
import { createPowerTraffic, homeOf } from '../living/powerTraffic.js';
import { createTourBoat } from '../sim/tourBoat.js';
import { BOUNTY, BOUNTY_KIND, TYPES, SETS, blankSave, scoreInto, setProgress, migrate, normalise } from '../sim/tessieBounty.js';

const DEG = Math.PI / 180, KN = 0.514444;
const ROW = (o) => ({ id: 'r', kind: 'power', prio: 1, hull: '#fff', stripe: '#124', kn: [16, 20], route: [[0, 0], [600, 0], [600, 400], [0, 400]], ...o });
const deep = () => 40;
// out all day (a cast row each: v2/sim/lakeLife.js): the hull rules, not the hours, are under test
const rig = (rows) => createPowerTraffic({ rows, cast: rows.map((r) => ({ id: r.id, home: { kind: 'dock', at: [0, 0], name: 'a dock' }, out: [['00:00', '24:00']], story: 'a test craft' })), seed: 1, hour: 15, depthAt: deep, piers: [] });
const run = (T, b, s, t0 = 0, player = null) => { let peak = 0, vmin = Infinity, t = t0; for (let i = 0; i < s * 20; i++) { t += 0.05; T.post(player, 0.05, t, { hour: 15 }); peak = Math.max(peak, Math.abs(b.heel)); vmin = Math.min(vmin, b.v); } return { peak, vmin, t }; };

test('the rules by hull: sail, halcyon and kayak go over; runabouts rock; the glass boat soaks; the paddle-wheeler soaks; boards and jet skis splash', () => {
  assert.deepEqual([HIT_RULE.sail, HIT_RULE.halcyon, HIT_RULE.kayak, HIT_RULE.anchored], ['knock', 'knock', 'capsize', 'knock']);
  assert.deepEqual([HIT_RULE.power, HIT_RULE.glass, HIT_RULE.paddle], ['rock', 'soak', 'soak']); assert.equal(HIT_RULE.pontoon, undefined, 'no craft is a pontoon');
  assert.deepEqual([hitRule('sup'), hitRule('jetski'), hitRule('still')], ['splash', 'splash', null]);
  assert.equal(HITS.glassDeg, 5);
});

test('a runabout is rocked to about 22 degrees, never knocked down: the engine stops, she drifts, then idles away and planes once clear', () => {
  const T = rig([ROW({ id: 'runabout-a' })]), b = T.boats[0];
  T.post(null, 0.05, 0.05, { hour: 15 });
  const v0 = b.v; assert.ok(v0 > 6 * KN, 'under way');
  assert.equal(T.hit(b.id, 'rock', 1), true);
  const a = run(T, b, 3, 0.05);
  assert.ok(a.peak > 18 * DEG && a.peak <= 22.5 * DEG, `heeled ${(a.peak / DEG).toFixed(1)} degrees`);
  assert.ok(a.vmin < 1, 'the engine stops and she drifts');
  const player = { x: b.x + 20, z: b.z, heading: 0, u: 0 };
  const c = run(T, b, 12, a.t, player);
  assert.ok(Math.abs(b.heel) < 12 * DEG && b.knockT == null, 'upright again');
  assert.ok(c.vmin >= 0);
  // idles off at about 5 kn while the player is within 80 m, then planes again once clear
  assert.equal(b.idleOff, true, 'still near her: idling');
  assert.ok(b.v <= 5.2 * KN, `idling at ${(b.v / KN).toFixed(1)} kn`);
  const far = { x: b.x + 500, z: b.z, heading: 0, u: 0 }; const d = run(T, b, 15, c.t, far);
  assert.equal(b.idleOff, false); assert.ok(b.v > 10 * KN, `planes again (${(b.v / KN).toFixed(1)} kn)`); void d;
});

test('a row that names its own hull (the wake boat, 7.0 x 2.59 m) is rocked to the same 22 degrees; her clearance ellipse follows her own size; a pontoon soak does nothing to a runabout', () => {
  const T = rig([ROW({ id: 'wk', length: 7.0, beam: 2.59 })]);
  const [wk] = T.boats; const [t] = T.targets();
  assert.deepEqual([t.kind, t.L, t.B], ['power', 7.0, 2.59]);
  assert.equal(T.hit('wk', 'soak', 1), false, 'a runabout is rocked, never soaked');
  assert.equal(T.hit('wk', hitRule('power'), 1), true);
  let peak = 0; for (let i = 0; i < 80; i++) { T.post(null, 0.05, 0.05 * (i + 1), { hour: 15 }); peak = Math.max(peak, Math.abs(wk.heel)); }
  assert.ok(peak > 17 * DEG && peak <= 22.5 * DEG, `rocked to ${(peak / DEG).toFixed(1)}`);
  const R = hullR({ L: 7.0, B: 2.59 }); assert.ok(R[0] > 4.0 && R[1] > hullR({}).at(1) - 0.1, 'longer than the old 4.0 m ellipse'); assert.deepEqual(R, [4.2, 1.895]);
});

test('a rocked or soaked boat is no target for its drift plus 20 s (counted from the end of its drift); a paddle-wheeler 6 s, a knocked sailboat 45 s', () => {
  const H = createTessieHits();
  assert.equal(graceFor('power'), HITS.driftS.power + 20); assert.equal(graceFor('paddle'), 6); assert.equal(graceFor('sail'), 45);
  const r = { id: 'a', kind: 'power', x: 0, z: -3, heading: 0, L: 6.6, B: 2.5 };
  assert.equal(H.contact({ x: 0, y: 0, z: -2, locked: true, targetId: 'a' }, [r], 0).hit?.id, 'a');
  assert.equal(H.grace('a', 20), true); assert.equal(H.grace('a', HITS.driftS.power + 20.5), false);
});

test('Velia Travel is soaked: a heel of at most 5 degrees that rocks back, never a knockdown', () => {
  const T = createTourBoat({ depthAt: deep, hour: 15, seed: 1, kayaks: 0 });
  T.post({ x: 1e6, z: 1e6, heading: 0, u: 0 }, 0.05, 0.05, () => 0);
  assert.equal(T.knock(1, HITS.glassDeg), true);
  let peak = 0; for (let i = 0; i < 12 * 20; i++) { T.post({ x: 1e6, z: 1e6, heading: 0, u: 0 }, 0.05, 0.1 + i * 0.05, () => 0); peak = Math.max(peak, Math.abs(T.boat.heel)); }
  assert.ok(peak > 3 * DEG && peak <= 5.1 * DEG, `${(peak / DEG).toFixed(2)} degrees`); assert.ok(Math.abs(T.boat.heel) < 0.5 * DEG, 'righted');
});

test('a paddleboard is a splash target and a bounty type: 1 XP, counted as splashed', () => {
  const H = createTessieHits(), b = { id: 's:a', kind: 'sup', x: 6, z: 0, heading: 0, L: 3.35, B: 0.76 };
  assert.equal(H.contact({ x: 5, y: 0, z: 0, locked: false }, [b], 0).hit?.id, 's:a');
  assert.equal(BOUNTY_KIND.sup, 'sup'); assert.equal(BOUNTY_KIND.pontoon, undefined); assert.equal(BOUNTY_KIND.power, 'runabout');
  const s = blankSave(); const r = scoreInto(s, { kind: 'sup', splash: true, depthM: 0 }); assert.equal(r.xp, 3, 'the first of a type: 1 x 3'); assert.equal(s.byType.sup.splashed, 1);
  assert.equal(TYPES.find((t) => t.id === 'pontoon'), undefined, 'no pontoon type: none ships');
});

test('GD9: scoring by hull keeps the glass and still ids; the South Lake set counts only South Lake runabouts', () => {
  assert.equal(homeOf({ id: 'runabout-a' }), 'south'); assert.equal(homeOf({ id: 'runabout-zephyr' }), 'south'); assert.equal(homeOf({ id: 'tc-runabout-a' }), 'tahoe-city'); assert.equal(homeOf({ id: 'x', home: 'sand-harbor' }), 'sand-harbor'); assert.equal(homeOf({ id: 'runabout-a', region: 'south-lake' }), 'south'); assert.equal(homeOf({ id: 'runabout-zephyr', region: 'zephyr-cove' }), 'south'); assert.equal(homeOf({ id: 'runabout-eb', region: 'emerald-bay' }), 'emerald-bay'); assert.equal(homeOf({ id: 'runabout-sh', region: 'sand-harbor' }), 'sand-harbor');
  const south = SETS.find((x) => x.id === 'south'), s = blankSave();
  for (const k of ['paddle', 'still', 'kayak', 'jetski']) s.byType[k].splashed = 1;
  let r = scoreInto(s, { kind: 'runabout', home: 'tahoe-city', depthM: 1 });
  assert.equal(r.set, null, 'a Tahoe City runabout never completes the South Lake set'); assert.equal(s.byType.runabout.wrecked, 1); assert.equal(s.byType.runabout.south, 0);
  assert.deepEqual(setProgress(s, south), { got: 4, of: 5, done: false });
  r = scoreInto(s, { kind: 'runabout', home: 'south', depthM: 1 });
  assert.equal(r.set, 'south'); assert.equal(s.byType.runabout.south, 1); assert.ok(s.sets.includes('south'));
  assert.equal(SETS.find((x) => x.id === 'emerald').types.includes('glass'), true);
});

test('a _v 3 save migrates to _v 4: counts, XP, sets and records kept; a done set stays done; the runabout South Lake count starts at its old total', () => {
  const old = { _v: 3, xp: 200, ranks: { dash: 2 }, trials: { sonar: 5, lure: 5, pounce: 5 }, sets: ['south', 'emerald'],
    byType: { runabout: { wrecked: 4, splashed: 0, first: '2026-11-30', deepestM: 2, unseen: 0, fastestS: 5 }, glass: { wrecked: 2, splashed: 0, first: '2026-11-26', deepestM: 3, unseen: 0, fastestS: null } } };
  const m = migrate(JSON.stringify(old), null);
  assert.equal(m.migrated, true); assert.equal(m.save._v, BOUNTY.v); assert.equal(BOUNTY.v, 4);
  assert.deepEqual([...m.save.sets].sort(), ['emerald', 'south']); assert.equal(m.save.xp, 200);
  assert.equal(m.save.byType.runabout.wrecked, 4); assert.equal(m.save.byType.runabout.south, 4); assert.equal(m.save.byType.glass.wrecked, 2);
  assert.equal(m.save.byType.sup.splashed, 0, 'the new row starts empty'); assert.equal(m.save.byType.pontoon, undefined, 'no pontoon row: none ships');
  assert.equal(normalise({ ...m.save, byType: { ...m.save.byType, pontoon: { wrecked: 1, splashed: 0 } } }).byType.pontoon, undefined, 'a stray pontoon row is dropped');
  const again = migrate(JSON.stringify(m.save), null); assert.equal(again.migrated, false); assert.deepEqual(again.save, normalise(m.save));
});
