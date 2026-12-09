// The two aboard in real play (v2/render/boat/crew.js, crewCouple.js, living/crew.js), on the live Sail page, on the test clock
// (lib/harness.mjs), a desktop:
//   - both figures are aboard and drawn; sailing, she sits on the windward rail and the game tells the crew no job (no call, no ball)
//   - Zephyr Cove's buoy field: M has the crew bring her in, and the figure aboard gets up and stands forward in the footwell,
//     looking at the ball (her place 'watch0'), never on the engine seat with her back to it; the helmsman's eyes go to the ball;
//     moored, she goes to her engine seat
import { harness } from './lib/harness.mjs';

const ZEPHYR = 'start=12904,-6056&heading=0&windspeed=3&winddir=200';
const h = await harness();
const check = h.check;
const NO_LOG = () => { try { localStorage.removeItem('lakeshore.logbook.v1'); } catch { /* blocked */ } };
const crew = (t) => t.eval(() => { const c = window.__velia.stats().crew; return c ? { figures: c.figures, at: c.at, helmGaze: c.helmGaze, hidden: c.hidden } : null; }, null, 'the crew');

try {
  const t = await h.boot({ viewport: [1280, 720], init: [[NO_LOG]], query: `${ZEPHYR}&mode=sail&hour=13&seed=1&noload=1&chatter=0`,
    ready: () => !!(window.__velia.sea && window.__velia.m4?.ui?.station?.cockpit && window.__velia.boat?.sim?.t > 1 && window.__velia.stats().crew?.figures === 2), warm: 1.5 });
  await t.eval((x) => { const s = window.__velia.boat.sim.phys.state; Object.assign(s, { u: x, v: 0, yawRate: 0 }); }, 3, 'her speed 3 m/s');
  await t.wait(2500);
  const a = await crew(t);
  check(a?.figures === 2 && !a.hidden, `both aboard and drawn (${JSON.stringify(a)})`);
  check(/^rail/.test(a?.at ?? ''), `sailing: she sits on the rail (${a?.at})`);
  const told = await t.eval(() => { const f = window.__velia.boat.render.crewFrame; return { call: f.call ?? null, moor: f.moor ?? null }; }, null, 'the job in hand');
  check(told.call == null && told.moor == null, `no job told while she simply sails (${JSON.stringify(told)})`);
  await t.page.keyboard.press('KeyM');
  check(!!(await h.maybe(t.until(() => !!window.__velia.sea.moorAssist?.running, null, { what: 'the crew at work', within: 4, timeout: 60000 }), 'the crew at work')), 'M: the crew brings her in');
  const stood = await h.maybe(t.until(() => window.__velia.stats().crew?.at === 'watch0', null, { what: 'her lookout', within: 30 }), 'her lookout');
  check(!!stood, `she stands forward in the footwell, looking at the ball (${(await crew(t))?.at})`);
  check((await crew(t))?.at !== 'centre0', 'not on the engine seat with her back to the ball');
  check(!!(await h.maybe(t.until(() => window.__velia.stats().crew?.helmGaze === 'mark', null, { what: 'his eyes on the ball', within: 12 }), 'his eyes on the ball')), 'the helmsman looks at the ball');
  check(!!(await h.maybe(t.until(() => window.__velia.sea.state.mode === 'moored', null, { what: 'moored', within: 150 }), 'moored')), 'the ball picked up');
  check(!!(await h.maybe(t.until(() => window.__velia.stats().crew?.at === 'centre0', null, { what: 'her seat', within: 20 }), 'her seat')), `moored: she goes to her engine seat (${(await crew(t))?.at})`);
  check(t.errors.length === 0, `no page errors (${t.errors.slice(0, 2).join(' | ')})`);
  await t.close();
} finally {
  await h.done();
}
