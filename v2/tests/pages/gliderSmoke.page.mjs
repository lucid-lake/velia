// Actual flight controls, with and without the vapor layer on adjacent frames.
import { checkVapor } from './lib/vapor.mjs';
import { harness, SEEN } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const HOUR = 15;
const Q = `seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=${HOUR}&mute=1&stage=off&cinema=0&birth=zephyr-cove&weather=fair`;

try {
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, settings: { ...SEEN, glider: 'hang', gliderSmoke: true, launchRun: true },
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
  const smoke = () => t.eval(() => window.__velia.played.get('glider').stats().smoke, null, 'vapor');
  const hold = (keys) => t.eval(k => window.__velia.played.get('glider').hold(k), keys, 'hands');
  await t.page.keyboard.press('KeyG');
  await t.sailFor(0.5);
  check(!(await smoke()).on, 'straight flight stays clear with an old saved preference and G');
  await t.eval(() => window.__velia.played.get('glider').setView('side'), null, 'side');
  await hold(['KeyD']);
  await t.sailFor(4.8);
  const active = await smoke();
  check(active.on && active.points > 10 && active.draws > 0, `bank: ${JSON.stringify(active)}`);
  await checkVapor(t, check);
  await hold([]);
  await t.sailFor(8);
  const clear = await smoke();
  check(!clear.on && !clear.alive, `clear after roll-out: ${JSON.stringify(clear)}`);
  await t.page.keyboard.press('KeyT');
  await t.until(() => !window.__velia.played.get('glider').active, null, { what: 'back on the boat', within: 10, step: 0.2, alsoWall: true });
  await t.sailFor(1.5);
  const s1 = await smoke(); await t.sailFor(1); const s2 = await smoke();
  check(s2.draws === s1.draws, `Sail: no vapor drawn (${s1.draws} then ${s2.draws} draws)`);
  check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
  await t.close();
} catch (e) {
  h.check(false, `the vapor's page: ${e.stack ?? e}`);
}
await h.done();
