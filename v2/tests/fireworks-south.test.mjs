// South Lake's own July 4th show (v2/sim/fireworksSite.js southSite; feat/south-lake-fireworks): the second site off Stateline
// beside the mouth's, the same evening and start (21:44, its own shells 15 show s later: the real show's 21:45), its own seed,
// its own barges in deep enough water clear of the marina's way out and the paddle-wheeler; each show heard from its own
// barges; the show far from the eye drawn cheaply. Behaviour only: the modules' outputs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { southSite, fireworksSites, SOUTH, fireworksSite } from '../sim/fireworksSite.js';
import { lakeShow, lakeBarges, siteShow, gameShow, createShowState, bargeProps, FAR, SHOW_LENGTH, showTimeAt } from '../sim/fireworks.js';
import { MARINA_ROUTE } from '../sim/sailOut.js';
import { parseV2Flags } from '../engine/flags.js';
import { regionDepths } from '../../tools/birthplace-check.mjs';
import { cuesArriving, SPEED_OF_SOUND, burstAt } from '../../src/fireworks/sound.js';
import { createSolids } from '../sim/solids.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { trafficOf, castOf } from '../sim/regions.js';
import { lifeOf, lifeAt } from '../sim/lakeLife.js';
import { paddleLapS, paddleLaps } from '../sim/paddleWheeler.js';

const segDist = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz))); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); };
const lineDist = (p, pts) => Math.min(...pts.slice(1).map((b, i) => segDist(p, pts[i], b)));

test('South Lake\'s site: off Stateline, about 1.25 km north of the marina\'s mouth', () => {
  const s = southSite(), M = MARINA_ROUTE.entrance;
  assert.equal(s.id, 'south'); assert.equal(s.barges.length, 2);
  const d = Math.hypot(s.centre[0] - M[0], s.centre[1] - M[1]);
  assert.ok(d > 1150 && d < 1350, `distance ${d.toFixed(0)} m`);
  assert.ok(s.bearing > 338 && s.bearing < 350, `bearing ${s.bearing.toFixed(1)} deg`);
  const gap = Math.hypot(s.barges[0].x - s.barges[1].x, s.barges[0].z - s.barges[1].z);
  assert.ok(Math.abs(gap - SOUTH.spreadM) < 1e-6, 'the pair spreadM apart');
  for (const b of s.barges) assert.deepEqual(b.toward, [M[0], M[1]], 'each barge faces the marina\'s mouth (its patrol boats on that side)');
});

test('South Lake\'s barges and their props: deep enough water, clear of the marina\'s way out; the paddle-wheeler home at her pier through their evening', async () => {
  const R = await regionDepths(), { depthAt } = R['south-lake'];
  const s = southSite(), props = bargeProps(s.barges, s.toward);
  const route = [MARINA_ROUTE.entrance, ...MARINA_ROUTE.points];
  // the paddle-wheeler's runs pass the barges' water by day; through the barges' evening (20:30-23:30) her timetable has her at her pier
  // (the rows whose laps come within 3 km of the barges: the north shore's never does)
  const near = (t) => Object.values(paddleLaps(t)).some((lap) => lap.some((p) => s.barges.some((b) => Math.hypot(p.at[0] - b.x, p.at[1] - b.z) < 3000)));
  assert.ok(trafficOf(CURRENT_WATERS, 'paddle').some(near), 'Zephyr Cove\'s passes them');
  for (const t of trafficOf(CURRENT_WATERS, 'paddle').filter(near)) {
    const life = lifeOf(castOf(CURRENT_WATERS).find((c) => c.id === t.id), { lapS: paddleLapS(t) });
    for (let h = 20.5; h <= 23.5; h += 0.25) assert.notEqual(lifeAt(life, h).state, 'run', `${t.id}: at her pier at ${h} h`);
  }
  for (const b of props.boxes) {
    const p = [b.c[0], b.c[2]];
    assert.ok(depthAt(p[0], p[1]) > 8, `water under every prop (${depthAt(p[0], p[1]).toFixed(1)} m at ${p.map((v) => v.toFixed(0))})`);
    assert.ok(lineDist(p, route) > 400, `clear of the marina's way out (${lineDist(p, route).toFixed(0)} m)`);
  }
  for (const b of s.barges) assert.ok(lineDist([b.x, b.z], route) > 550, `each barge 550 m or more from the way out (${lineDist([b.x, b.z], route).toFixed(0)})`);
  for (const b of s.barges) assert.ok(depthAt(b.x, b.z) > 11, `each barge in 11 m or more (${depthAt(b.x, b.z).toFixed(1)})`);
  // the patrol zone (110 m) and a 12" shell's 256 m from the crowd both stay on the water
  for (const b of s.barges) for (let a = 0; a < 360; a += 30) { const r = a * Math.PI / 180; assert.ok(depthAt(b.x + Math.sin(r) * 120, b.z - Math.cos(r) * 120) > 3, 'water all round the zone'); }
});

test('the sites: the mouth\'s first (its start and facing), South Lake\'s second; ?fwsouth=0 leaves the mouth\'s alone', () => {
  const two = fireworksSites(parseV2Flags('?fwnorth=0')), one = fireworksSites(parseV2Flags('?fwsouth=0&fwnorth=0'));
  assert.deepEqual(two.map((s) => s.id), ['mouth', 'south']);
  assert.deepEqual(one.map((s) => s.id), ['mouth']);
  assert.deepEqual(two[0].centre, fireworksSite(parseV2Flags('?fwnorth=0')).centre);
  const B = lakeBarges(two);
  assert.equal(B.length, 4); assert.deepEqual(B.map((b) => b.site), [0, 0, 1, 1]);
});

test('timing: the same evening and 21:44 start; South Lake\'s shells 15 show s later (21:45 on the day clock), its finale after the mouth\'s', () => {
  const sites = fireworksSites(parseV2Flags('?fwnorth=0')), show = lakeShow(1, { sites });
  const by = (k) => show.events.filter((e) => e.site === k);
  const first = (k) => Math.min(...by(k).map((e) => e.t)), last = (k) => Math.max(...by(k).map((e) => e.burst));
  assert.ok(Math.abs(first(1) - first(0) - SOUTH.offsetS) < 1e-6, 'South Lake\'s first shell offsetS after the mouth\'s');
  assert.ok(Math.abs(showTimeAt(21 + 45 / 60) - SOUTH.offsetS) < 1e-6, '15 show s is 21:45 on the day clock');
  assert.ok(last(1) > last(0) + 10, 'the finales do not land together');
  assert.equal(show.length, SHOW_LENGTH + SOUTH.offsetS);
  assert.ok(last(1) < show.length + 10, 'inside the show clock\'s window (length + 120 s)');
  // one script, sorted, each id once, each event on its own site's barges
  for (let i = 1; i < show.events.length; i++) assert.ok(show.events[i].t >= show.events[i - 1].t);
  assert.deepEqual(show.events.map((e) => e.i), show.events.map((_, i) => i));
  for (const e of show.events) assert.ok(e.site === 0 ? e.barge < 2 : e.barge >= 2 && e.barge < 4);
});

test('seed independence: South Lake\'s show is its own script, not the mouth\'s shifted; deterministic', () => {
  const sites = fireworksSites(parseV2Flags('?fwnorth=0')), show = lakeShow(1, { sites });
  const a = siteShow(show, 0, sites).events, b = siteShow(show, 1, sites).events;
  const shifted = a.map((e) => `${(e.t + SOUTH.offsetS).toFixed(3)}|${e.type}|${e.colour}`), own = new Set(b.map((e) => `${e.t.toFixed(3)}|${e.type}|${e.colour}`));
  const same = shifted.filter((k) => own.has(k)).length;
  assert.ok(same / a.length < 0.2, `few shells in step (${same} of ${a.length}; the opening salvo's script is shared)`);
  const seeds = new Set(a.map((e) => e.seed)); assert.ok(b.filter((e) => seeds.has(e.seed)).length / b.length < 0.05, 'the shells\' own seeds differ');
  assert.deepEqual(lakeShow(1, { sites }).events.slice(0, 40), show.events.slice(0, 40), 'deterministic');
  assert.notDeepEqual(lakeShow(2, { sites }).events.filter((e) => e.site === 1).slice(0, 20).map((e) => e.t), b.slice(0, 20).map((e) => e.t), 'the page\'s seed moves it too');
});

test('the mouth\'s show alone is gameShow\'s own script (one site: nothing changes for it)', () => {
  const [mouth] = fireworksSites(parseV2Flags('?fwsouth=0&fwnorth=0'));
  assert.deepEqual(lakeShow(1, { sites: [mouth] }), gameShow(1, { barges: mouth.barges }));
  const sites = fireworksSites(parseV2Flags('?fwnorth=0')), split = siteShow(lakeShow(1, { sites }), 0, sites).events;
  const own = gameShow(1, { barges: mouth.barges }).events;
  assert.deepEqual(split.map((e) => [e.t, e.type, e.seed, e.barge]), own.map((e) => [e.t, e.type, e.seed, e.barge]), 'the joined script keeps the mouth\'s shells as they were');
});

test('the far show\'s cheap draw: from the marina the mouth\'s shells keep FAR.stars stars and no flash; South Lake\'s whole', () => {
  const sites = fireworksSites(parseV2Flags('?fwnorth=0')), barges = lakeBarges(sites), show = lakeShow(1, { sites });
  const M = MARINA_ROUTE.entrance;
  const run = (eye) => {
    const st = createShowState({ show, barges, scale: 2.2 });
    st.setEye(eye);
    st.spawnDue(120);
    st.after(118);
    return st;
  };
  const far = run([M[0], 3, M[1] - 300]);
  assert.ok(far.stats().far > 10, `the mouth's shells drawn far (${far.stats().far})`);
  const near = run([sites[0].centre[0] + 900, 3, sites[0].centre[1]]);
  assert.ok(near.stats().far > 10 && near.stats().far < far.stats().far * 1.5, 'from the mouth, South Lake\'s are the far ones');
  const none = createShowState({ show, barges, scale: 2.2 }); none.spawnDue(120);
  assert.equal(none.stats().far, 0, 'no eye written: every shell whole (the tests\' old state)');
  // a far shell's stars: at most FAR.stars (+ its riser)
  const one = { ...show, events: show.events.filter((e) => e.site === 0 && !e.ground && e.type === 'peony').slice(0, 1) };
  const a = createShowState({ show: one, barges, scale: 2.2 }); a.setEye([M[0], 3, M[1]]); a.spawnDue(400);
  const b = createShowState({ show: one, barges, scale: 2.2 }); b.spawnDue(400);
  const used = (s) => s.takeDirty().reduce((n, [, c]) => n + c, 0);
  assert.ok(used(a) <= FAR.stars + 1 && used(b) > FAR.stars * 2, `a far peony is thinned (${used(a)} slots)`);
});

test('sound: each show heard from its own barges, the far one late by its distance', () => {
  const sites = fireworksSites(parseV2Flags('?fwnorth=0')), show = lakeShow(1, { sites }), M = MARINA_ROUTE.entrance;
  const L = { x: M[0], y: 2, z: M[1] - 50 };
  const bang = (k) => {
    const sub = siteShow(show, k, sites), e = sub.events.find((q) => !q.ground && q.burst > 60);
    const c = cuesArriving(sub, e.burst - 1, e.burst + 80, { barges: sites[k].barges, scale: 2.2, listener: L }).find((q) => q.kind === 'bang' && q.id.startsWith(`n${e.i}:`));
    const p = burstAt(e, sites[k].barges, 2.2), d = Math.hypot(p[0] - L.x, p[1] - L.y, p[2] - L.z);
    return { late: c.at - e.burst, d, gain: c.gain };
  };
  const south = bang(1), mouth = bang(0);
  assert.ok(Math.abs(south.late - south.d / SPEED_OF_SOUND) < 0.05 && south.late < 5, `South Lake's bang ${south.late.toFixed(1)} s late`);
  assert.ok(Math.abs(mouth.late - mouth.d / SPEED_OF_SOUND) < 0.05 && mouth.late > 25, `the mouth's ${mouth.late.toFixed(1)} s late`);
  assert.ok(mouth.gain < south.gain / 4, 'the far one faint');
});

test('solids: each barge\'s patrol boats on its own viewer\'s side', () => {
  const sites = fireworksSites(parseV2Flags('?fwnorth=0')), barges = lakeBarges(sites);
  const S = createSolids({ barges, toward: sites[0].toward, wet: null, sailboats: [] });
  const M = MARINA_ROUTE.entrance;
  const patrols = S.bodies.filter((b) => b.kind === 'patrol' && b.barge >= 2);
  assert.equal(patrols.length, 4);
  for (const p of patrols) { const B = barges[p.barge]; assert.ok(Math.hypot(p.x - M[0], p.z - M[1]) < Math.hypot(B.x - M[0], B.z - M[1]), 'nearer the marina than its barge'); }
});

// (the plug-in's facing is showStartHeading on the nearer site's middle; the plug-in needs a GPU, so the sites are checked here)
test('the nearer show: from the marina South Lake\'s, from the mouth\'s own start the mouth\'s', async () => {
  const { showStartHeading, facingShow, SHOW_START } = await import('../sim/fireworksSite.js');
  const sites = fireworksSites(parseV2Flags('?fwnorth=0')), M = MARINA_ROUTE.entrance;
  const near = (x, z) => sites.reduce((m, s) => (Math.hypot(s.centre[0] - x, s.centre[1] - z) < Math.hypot(m.centre[0] - x, m.centre[1] - z) ? s : m));
  assert.equal(near(M[0], M[1] - 100).id, 'south');
  assert.equal(near(SHOW_START.x, SHOW_START.z).id, 'mouth');
  const f = facingShow(sites[1], M[0], M[1] - 100);
  assert.ok(f > 335 && f < 355, `from the marina the show is on ${f.toFixed(0)} deg`);
  assert.ok(Number.isFinite(showStartHeading(sites[1], M[0], M[1] - 100, 200)));
});
