// The shows across the lake (v2/sim/fireworks.js HORIZON, src/fireworks/sound.js SOUND.horizonM): from Sand Harbor, South
// Lake's and the mouth's shows are 25 km and more away, Tahoe City's 18 km. Each of their aerials is a tiny burst low on the
// horizon (a dozen small heads and one soft glow, no riser, no streaks, no smoke, no flash), their ground effects are under
// the lake's curve, and they are heard as single low thuds, a minute or more late. Behaviour only: the modules' outputs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fireworksSites } from '../sim/fireworksSite.js';
import { lakeShow, lakeBarges, siteShow, createShowState, HORIZON, STAR_FLOATS, SCALE } from '../sim/fireworks.js';
import { createPlan, SPEED_OF_SOUND, SOUND } from '../../src/fireworks/sound.js';

const SAND_HARBOR = [14223, 2, -27196];
const sites = fireworksSites({}), show = lakeShow(1, { sites }), B = lakeBarges(sites);
const k = { mouth: sites.findIndex((s) => s.id === 'mouth'), south: sites.findIndex((s) => s.id === 'south'), incline: sites.findIndex((s) => s.id === 'incline') };
const flat = (b, e) => Math.hypot(b.x - e[0], b.z - e[2]);

// the slots one event writes, and their stars as written (heads' size, trail colour, head colour)
function written(ev, eye) {
  const S = createShowState({ show: { ...show, events: [ev] }, barges: B, scale: SCALE, tier: 'desktop' });
  S.setEye(eye);
  S.spawnDue(1e9);
  const [[start, n] = [0, 0]] = S.takeDirty();
  const stars = Array.from({ length: n }, (_, j) => {
    const o = (start + j) * STAR_FLOATS, a = S.staging;
    return { headPx: a[o + 19], trail: Math.max(a[o + 12], a[o + 13], a[o + 14]), col: Math.max(a[o + 8], a[o + 9], a[o + 10]), born: a[o + 3] };
  });
  S.after(ev.burst + 0.2);
  return { S, n, stars };
}

test('from Sand Harbor the south shows are horizon bursts: a dozen small heads and one glow, no riser, no streaks', () => {
  const ev = show.events.find((e) => e.site === k.south && !e.ground && e.type === 'peony');
  assert.ok(flat(B[ev.barge], SAND_HARBOR) > 25000, 'South Lake 25 km off');
  const far = written(ev, SAND_HARBOR), near = written(ev, [12546, 2, -1769 + 1500]);
  assert.equal(far.n, HORIZON.stars + 1, `${far.n} slots: its stars and one glow`);
  assert.ok(near.n > far.n * 5, `the same shell whole from 1.5 km: ${near.n} slots`);
  assert.equal(far.S.stats().horizon, 1);
  assert.ok(far.stars.every((s) => s.trail === 0), 'heads only');
  assert.ok(far.stars.every((s) => s.born >= ev.burst - 1e-6), 'no riser: nothing lit before the burst');
  const heads = far.stars.filter((s) => s.headPx < HORIZON.glowPx), glow = far.stars.filter((s) => s.headPx === HORIZON.glowPx);
  assert.equal(glow.length, 1, 'one glow');
  const nearHead = Math.max(...near.stars.slice(1).map((s) => s.headPx));
  assert.ok(Math.max(...heads.map((s) => s.headPx)) <= nearHead * HORIZON.headK + 1e-6, 'small heads');
  assert.ok(glow[0].col < Math.max(...heads.map((s) => s.col)), 'the glow fainter than the heads');
  assert.deepEqual([...far.S.flash.sum], [0, 0, 0], 'no flash on the land or the boat');
  assert.equal(far.S.puffCount, 0, 'no smoke');
});

test('a ground effect across the lake is not written (under the curve); one beyond the lake\'s longest sight line neither', () => {
  const gr = show.events.find((e) => e.site === k.south && e.ground);
  assert.ok(gr, 'South Lake has ground effects');
  assert.equal(written(gr, SAND_HARBOR).n, 0);
  const air = show.events.find((e) => e.site === k.south && !e.ground);
  const beyond = [B[air.barge].x, 2, B[air.barge].z - HORIZON.maxM - 100];
  const w = written(air, beyond);
  assert.equal(w.n, 0);
  assert.equal(w.S.stats().culled, 1);
});

test('the sound across the lake: one low thud per aerial, a minute and more late; no cheer, wall or murmur; the near show keeps its full sound', () => {
  const L = { x: SAND_HARBOR[0], y: 2, z: SAND_HARBOR[2], fx: 0, fz: 1 };
  const south = siteShow(show, k.south, sites);
  const plan = createPlan({ show: south, barges: sites[k.south].barges, scale: SCALE, crowd: { pos: sites[k.south].crowd } });
  assert.ok(plan.beyond(L));
  const cues = plan.between(-400, 1000, L);
  const aerials = south.events.filter((e) => !e.ground);
  assert.ok(cues.length > 20);
  assert.ok(cues.every((c) => c.kind === 'bang'), 'thuds only (no launch, whistle, crackle or cheer)');
  assert.equal(cues.length, aerials.length, 'one per aerial');
  assert.ok(cues.every((c) => c.at - c.emit >= 25000 / SPEED_OF_SOUND && c.lp <= SOUND.farLowpassHz), 'late and low');
  // a thud on its way longer than the old 70 s look-back is still heard
  const late = cues.find((c) => c.at - c.emit > 74);
  assert.ok(late, 'a thud more than 74 s on its way');
  assert.ok(plan.between(late.at - 0.01, late.at + 0.01, L).some((c) => c.id === late.id), 'found from its arrival');
  // Incline's show 4.6 km off: heard whole (launches, bangs, the cheer)
  const inc = siteShow(show, k.incline, sites);
  const nearPlan = createPlan({ show: inc, barges: sites[k.incline].barges, scale: SCALE, crowd: { pos: sites[k.incline].crowd } });
  assert.equal(nearPlan.beyond(L), false);
  const kinds = new Set(nearPlan.between(-400, 1000, L).map((c) => c.kind));
  assert.ok(kinds.has('launch') && kinds.has('bang') && kinds.has('cheer'), [...kinds].join(','));
});
