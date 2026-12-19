// The hill launch above Emerald Bay on the real page (v2/sim/hillLaunch.js; the hang glider, 15:00, the up-bay breeze from the
// south-south-west): the Launch stands you at the top of the north ramp, the one the wind blows up, the wing ready, the run's line on
// the skipper's row, its props drawn (the ramp, the windsocks flown downwind, the waiting wings, the cars); a held W runs the deck and about three seconds later the craft flies off its lip, over the slot the forest keeps
// clear; the run is saved as seen; the next Launch stands you there again, and R starts already flying.
// Run by `npm run test:pages:v2 -- gliderLaunch` (LAKESHORE_BASE set), or node v2/tests/pages/gliderLaunch.page.mjs --base http://127.0.0.1:<port>
import { harness, SEEN } from './lib/harness.mjs';
import { gliderSitesOf } from '../../sim/regions.js';
import { CURRENT_WATERS } from '../../../src/sim/waters/current.js';

// the north ramp (the region row's): where the Launch stands you, its windsock 7.4 m east of the deck's top
const NORTH = gliderSitesOf(CURRENT_WATERS).hills.flatMap((hl) => hl.ramps).find((r) => r.id === 'north'), SOCK = [NORTH.at[0] + 7.4, NORTH.at[1] + 0.5];

const h = await harness();
const shots = process.env.LAKESHORE_SHOTS;
const capture = (t, phase) => t.page.screenshot({ path: `${shots}/ramp-${phase}.png` });
const { check } = h;
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=fannette';
const G = (t) => t.eval(() => window.__velia.played.get('glider').stats(), null, 'the glider\'s stats');
const state = () => window.__velia.played.get?.('glider')?.stats?.()?.state;

try {
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, settings: { ...SEEN, glider: 'hang' }, ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => window.__velia.played.get?.('glider')?.stats?.()?.state === 'stand', null, { what: 'standing on the ramp', within: 60, timeout: 180000, step: 0.25, alsoWall: true });
  await h.maybe(t.page.locator('canvas').first().click({ position: { x: 640, y: 360 } }), 'a click on the canvas (the keys\' focus)');
  // the rows on the skipper's line over 8 s (a first-time line waits for a quiet moment)
  await t.until(() => { for (const r of document.querySelectorAll('.lk-hint .row')) (window.__said ??= new Set()).add(r.textContent); return false; }, null, { what: 'standing 8 s', within: 8, step: 0.1 }).catch(() => {});
  const s0 = await G(t);
  check(s0.state === 'stand' && s0.launch.ramp === 'north' && Math.hypot(s0.launch.at.x - NORTH.at[0], s0.launch.at.z - NORTH.at[1]) < 20, `standing: the north ramp (${JSON.stringify(s0.launch)}), still after 8 s`);
  // the launch's props in the landmarks' drawing (render/launchSite.js): the ramps, the wings and the cars, and each windsock flown
  // downwind in the wind at its mast
  const P = await t.eval(([sx, sz]) => { const L = window.__velia.launchProps(), f = L.flight(0), w = window.__velia.windField?.sample?.(sx, sz, window.__velia.boat?.sim?.t ?? 0);
    return { st: L.stats, f, w: w ? { vx: w.vx, vz: w.vz } : null }; }, SOCK, 'the launch\'s props');
  const down = P.w ? (P.f.fx * P.w.vx + P.f.fz * P.w.vz) / Math.hypot(P.w.vx, P.w.vz) : 1;
  check(P.st.props.triangles > 20000 && P.st.socks === 4 && P.st.samples > 0 && down > 0.9, `the launch's props drawn (${P.st.props.triangles} triangles), the socks (the two ramps' and the airfield's two) flown downwind (${down.toFixed(2)})`);
  const line = await t.eval(() => [...(window.__said ?? [])].join(' | '), null, 'the skipper\'s rows');
  check(/Run: hold W/.test(line), `the run's line: ${line}`);
  // W held: the run, then flying off the lip within 3.5 s
  if (shots) await capture(t, 'stand');
  await t.page.keyboard.down('KeyW');
  await t.until(() => window.__velia.played.get('glider').stats().state === 'run', null, { what: 'the run', within: 1, step: 1 / 30 });
  if (shots) { await t.sailFor(2.7); await capture(t, 'run'); }
  const ran = !!await h.maybe(t.until(() => window.__velia.played.get('glider').stats().state === 'aloft', null, { what: 'off the lip', within: 3.5, step: 1 / 30 }), 'off the lip');
  await t.page.keyboard.up('KeyW');
  const s1 = await G(t);
  if (shots) await capture(t, 'lip');
  check(ran && Math.abs(s1.craft.x - s1.launch.at.x) < 8 && Math.abs(s1.craft.z - s1.launch.at.z) < 8, `flying off the lip within 3.5 s (${JSON.stringify(s1.craft)})`);
  await t.sailFor(6);
  const s2 = await G(t), clear = await t.eval(() => { const P = window.__velia.played.get('glider'), c = P.stats().craft; return c.y - 1 - P.surface(c.x, c.z); }, null, 'over the crowns');
  check(s2.state === 'aloft' && clear > 5, `flying 6 s later, ${clear.toFixed(1)} m over the crowns`);
  check(await t.eval(() => JSON.parse(localStorage.getItem('lakeshore.settings.v1') ?? '{}').launchRun === true, null, 'the run saved'), 'the run saved as seen');
  // the next Launch: on the ramp again; R starts already flying
  await t.eval(() => window.__velia.played.get('glider').again(), null, 'Launch again');
  await t.until(() => window.__velia.played.get('glider').stats().state === 'stand', null, { what: 'on the ramp again', within: 3, step: 1 / 30 });
  await t.page.keyboard.press('r');
  const skip = !!await h.maybe(t.until(() => window.__velia.played.get('glider').stats().state === 'aloft', null, { what: 'R: already flying', within: 0.5, step: 1 / 30 }), 'R');
  check(skip, 'R on the ramp: already flying');
  check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
  await t.close();
} catch (e) {
  check(false, `the run stopped: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
