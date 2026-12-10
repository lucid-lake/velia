// The July 4th shows' sites as data (v2/sim/fireworksSite.js): each show's real start time sets its place on the show clock, the
// chart gets one note and starburst per show (chartLenses.js showNotes), and a show across the lake draws as a tiny horizon burst (sim/fireworks.js HORIZON).
// Behaviour only: the modules' outputs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fireworksSites, startOffsetS, showPlaces, NORTH_SHOWS } from '../sim/fireworksSite.js';
import { lakeShow, lakeBarges, createShowState, HORIZON, FAR, tierAt, showTimeAt } from '../sim/fireworks.js';
import { showNotes } from '../ui/chart/chartLenses.js';

test('a start time becomes show s on the clock (4 game s a show s from 21:44): 21:45 is 15, 21:30 is -210', () => {
  assert.equal(startOffsetS('21:44'), 0);
  assert.equal(startOffsetS('21:45'), 15);
  assert.equal(startOffsetS('21:30'), -210);
  for (const r of NORTH_SHOWS) assert.equal(fireworksSites({}).find((s) => s.id === r.id).offsetS, startOffsetS(r.start));
});

test('each show plays at its real time: its first shell is offsetS show s after the mouth\'s, which is its start on the day clock', () => {
  const sites = fireworksSites({}), show = lakeShow(1, { sites });
  const first = (k) => Math.min(...show.events.filter((e) => e.site === k).map((e) => e.t));
  sites.forEach((s, k) => {
    assert.ok(Math.abs(first(k) - first(0) - s.offsetS) < 1e-6, `${s.id}: its first shell`);
    const [h, m] = s.start.split(':').map(Number);
    assert.ok(Math.abs((s.offsetS * 4) / 60 - ((h * 60 + m) - (21 * 60 + 44))) < 0.5, `${s.id}: ${s.offsetS} show s is ${s.start} on the clock`);
  });
  assert.ok(showTimeAt(21 + 30 / 60) < 0 && showTimeAt(21 + 30 / 60) > -600, 'the clock\'s window holds 21:30 (its pre-window)');
});

test('the chart gets one place per show with its start in the words; showNotes turns them into class B notes with a symbol', () => {
  const places = showPlaces(fireworksSites({}));
  assert.deepEqual(places.map((p) => p.text), ['Fireworks · 4 Jul, 21:44', 'Fireworks · 4 Jul, 21:45', 'Fireworks · 4 Jul, 21:30', 'Fireworks · 4 Jul, 21:30']);
  const notes = showNotes(places);
  assert.equal(notes.length, 4);
  assert.ok(notes.every((n) => n.sym && n.cls === 'B' && /^fw-/.test(n.id) && Number.isFinite(n.x)));
  assert.deepEqual(showNotes([{ id: 'x', x: 1, z: 2 }]), [], 'no words, no note');
});

test('the tiers: from any eye at most one show draws whole; a show 5 to 15 km off draws thin, every shell; the shows across the lake on the horizon, their aerials only', () => {
  const sites = fireworksSites({}), show = lakeShow(1, { sites }), B = lakeBarges(sites);
  const eyes = [[12000, 2, -1000], [2500, 2, -1800], [-3300, 2, -23300], [13000, 2, -31500], [14500, 2, -27100], [6000, 2, -12000], [-3300, 2, -12000]];
  let farSeen = 0, horizonSeen = 0;
  for (const e of eyes) {
    const S = createShowState({ show, barges: B, tier: 'desktop' });
    S.setEye(e);
    S.spawnDue(1e9);
    const st = S.stats();
    const per = sites.map((s) => tierAt(Math.hypot(s.centre[0] - e[0], s.centre[1] - e[2])));
    assert.ok(per.filter((t) => t === 'near').length <= 1, `eye ${e}: ${per} (one show whole at most)`);
    assert.equal(st.spawned + st.culled, show.events.length);
    const tierOf = (ev) => tierAt(Math.hypot(B[ev.barge].x - e[0], B[ev.barge].z - e[2]));
    assert.equal(st.far, show.events.filter((ev) => tierOf(ev) === 'far').length, `eye ${e}: every shell ${FAR.m} to ${HORIZON.m} m off drawn thin, aerial and ground`);
    const low = show.events.filter((ev) => tierOf(ev) === 'horizon');
    assert.equal(st.horizon, low.filter((ev) => !ev.ground).length, `eye ${e}: every aerial past ${HORIZON.m} m drawn on the horizon`);
    const skipped = low.filter((ev) => ev.ground).length + show.events.filter((ev) => tierOf(ev) === 'out').length;
    assert.equal(st.culled, skipped, `eye ${e}: only ground effects under the curve and shows past ${HORIZON.maxM} m skipped`);
    farSeen += st.far;
    horizonSeen += st.horizon;
  }
  assert.ok(farSeen > 0, 'some eye sees a show 5 to 15 km off');
  assert.ok(horizonSeen > 0, 'some eye sees a show across the lake');
});

test('the live clock plays Tahoe City\'s 21:30 show in its pre-window: at 21:36 the clock is before 0 and that show has shells before it', async () => {
  const { liveShowClock } = await import('../sim/fireworks.js');
  const sites = fireworksSites({}), show = lakeShow(1, { sites });
  const k = sites.findIndex((s) => s.id === 'tahoe-city');
  const L = liveShowClock(), t = L.step({ hour: 21 + 36 / 60, dt: 0, rate: 4, cuts: 0, gliding: false });
  assert.ok(t != null && t < 0 && t > -600, `show clock ${t}`);
  assert.ok(show.events.some((e) => e.site === k && e.t < t), 'its first shells are due before the clock\'s own 0');
  assert.ok(show.events.some((e) => e.site === k && e.t > 60), 'and it runs on past it');
});
