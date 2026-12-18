// Actual flight controls, with and without the vapor layer on adjacent frames.
import { checkVapor } from './lib/vapor.mjs';
import { harness, SEEN } from './lib/harness.mjs';
import { createSun } from '../../sim/sun.js';

const h = await harness();
const { check } = h;
const HOUR = 19.9;
const Q = `seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=${HOUR}&mute=1&stage=off&cinema=0&birth=zephyr-cove&weather=fair`;

try {
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, settings: { ...SEEN, glider: 'hang', launchRun: true },
    ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => {
    const s = window.__velia.played.get?.('glider')?.stats?.();
    if (s?.state === 'stand') document.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyR', bubbles: true }));
    return !!s?.craft && s.state === 'aloft';
  }, null, { what: 'flying', within: 40, timeout: 240000, step: 0.2, alsoWall: true });
  await t.sailFor(8);
  // Bank into the low sun.
  const sd = createSun().sunAt(HOUR), az = (Math.atan2(sd.x, -sd.z) * 180) / Math.PI, wrap = (a) => ((a + 540) % 360) - 180;
  for (let i = 0; i < 600; i++) {
    const c = await t.eval(() => window.__velia.played.get('glider').stats().craft, null, 'the craft');
    const err = wrap(az - c.heading), want = Math.max(-25, Math.min(25, err * 0.8));
    await t.eval((k) => window.__velia.played.get('glider').hold(k), c.bank < want - 4 ? ['KeyD'] : c.bank > want + 4 ? ['KeyA'] : [], 'the keys');
    if (Math.abs(err) < 6 && Math.abs(c.bank) < 5 && i > 5) break;
    await t.sailFor(0.1);
  }
  await t.eval(() => window.__velia.played.get('glider').hold([]), null, 'let go');
  await t.eval(() => window.__velia.played.get('glider').hold(['KeyD']), null, 'bank');
  await t.sailFor(4.8);
  check(await t.eval(() => window.__velia.played.get('glider').stats().smoke.on, null, 'condensation'), 'vapor in the bank');
  await checkVapor(t, check);
  check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
  await t.close();
} catch (e) {
  h.check(false, `the backlit vapor's page: ${e.stack ?? e}`);
}
await h.done();
