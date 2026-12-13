// The glider's game on the real page at Emerald Bay (live, not a capture): The Narrows flown by the scripted pilot (sim/glider/coursePilot.js,
// the player's autopilot) in the hang glider, from the start to the end card:
//   the run    the countdown, then the clock; the HUD top centre (the clock, the gate count, the medal's mark to beat); the gates drawn
//              (render/gates.js: one draw, the next ring and the one after); every gate in order, the finish
//   the plate  the menu card's Course row with the Glider picked: Free flight and the three courses with their medals; a pick, then Launch
//   the card   the course's name, its time, the medal and the best, Retry (R) and Next; the best saved in the settings store and its
//              medal on the plate
//   R          the course again from its start within 1 s of test time: the countdown, the clock at 0, the first gate next
//   off        T back to the boat: no HUD, no gates drawn
// Run by `npm run test:pages:v2 -- gliderCourse` (LAKESHORE_BASE set), or node v2/tests/pages/gliderCourse.page.mjs --base http://127.0.0.1:<port>
import { harness } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=fannette';
const G = (t) => t.eval(() => window.__velia.played.get('glider').stats(), null, 'the glider\'s stats');

try {
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  const row = () => t.eval(() => { const r = document.querySelector('#lk-load .lk-ledger [data-lr=course]'); return r && !r.hidden ? r.querySelector('.v').textContent : null; }, null, 'the course row');
  check(await row() === null, 'the course row hidden with Sail picked');
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  check(await row() === 'Free flight', `the Glider picked: the course row reads ${await row()}`);
  // the plate: Free flight and the three courses, no medal yet; a pick is the row's word
  await t.page.click('#lk-load .lk-ledger [data-lr=course]'); await t.pause(300);
  const plate = await t.eval(() => [...document.querySelectorAll('#lk-cond [data-pc^="course:"]')].map((b) => [b.dataset.pc, b.querySelector('.nm').textContent, b.querySelector('.md').dataset.medal ?? '']), null, 'the course plate');
  check(plate.map((r) => r[1]).join('|') === 'Free flight|The Narrows|Pine skim|Tea time' && plate.every((r) => r[2] === ''), `the plate lists the courses: ${JSON.stringify(plate)}`);
  await t.page.click('#lk-cond [data-pc="course:narrows"]'); await t.pause(300);
  check(await row() === 'The Narrows', `the pick: the row reads ${await row()}`);
  // Launch: straight into The Narrows' countdown, the pilot's hands on
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => window.__velia.played.get?.('glider')?.stats?.()?.course?.state === 'countdown', null, { what: 'The Narrows\' countdown', within: 60, timeout: 180000, step: 0.1, alsoWall: true });
  await t.eval(() => window.__velia.played.get('glider').autopilot(true), null, 'the pilot\'s hands');
  await h.maybe(t.page.locator('canvas').first().click({ position: { x: 640, y: 360 } }), 'a click on the canvas (the keys\' focus)');
  const c0 = await G(t);
  check(c0.course.id === 'narrows' && c0.craftId === 'hang' && Math.hypot(c0.craft.x + 640, c0.craft.z + 610) < 40, `at The Narrows' start in the hang glider (${c0.craft.x}, ${c0.craft.z})`);
  await t.until(() => window.__velia.played.get('glider').stats().course?.state === 'run', null, { what: 'the go', within: 4, step: 1 / 30 });
  const hud = await t.eval(() => { const el = document.getElementById('lk-ghud'); return { on: !!el?.checkVisibility() && el.dataset.on != null, text: el?.innerText ?? '', box: el?.getBoundingClientRect().toJSON() }; }, null, 'the HUD');
  check(hud.on && /1 \/ 8/.test(hud.text) && /Bronze|Silver|Gold/.test(hud.text), `the HUD shows the clock, 1 / 8 and the mark to beat: ${JSON.stringify(hud.text)}`);
  check(Math.abs(hud.box.x + hud.box.width / 2 - 640) < 4 && hud.box.y < 140, `the HUD top centre (${Math.round(hud.box.x)}, ${Math.round(hud.box.y)}, ${Math.round(hud.box.width)} wide)`);
  const g1 = await G(t);
  check(g1.gates?.course === 'narrows' && g1.gates.next === 0 && g1.gates.count > 30 && g1.gates.draws > 0, `the gates drawn: ${JSON.stringify(g1.gates)}`);
  // flown to the end: every gate in order
  const seen = [];
  await t.until(() => { const c = window.__velia.played.get('glider').stats().course; return c?.state === 'end' ? true : (window.__seen ??= new Set()).add(c?.next) && false; }, null, { what: 'the finish', within: 150, step: 0.25 });
  seen.push(...await t.eval(() => [...window.__seen], null, 'the gates passed'));
  const end = (await G(t)).course;
  check(end.ended === 'finish' && end.next === 8 && end.result > 50 && end.result < 120, `The Narrows finished in ${end.result} s, ${end.next} of 8 gates, medal ${end.medal}`);
  check([0, 1, 2, 3, 4, 5, 6, 7].every((i) => seen.includes(i)), `every gate next in turn: ${seen.join(' ')}`);
  await t.until(() => document.getElementById('lk-end')?.dataset.on != null, null, { what: 'the end card', within: 3, step: 1 / 30, alsoWall: true });
  const card = await t.eval(() => { const el = document.getElementById('lk-end'); return { k: el.querySelector('.k').textContent, t: el.querySelector('h2').textContent, ln: el.querySelector('.ln').textContent,
    b: [...el.querySelectorAll('.bt button')].map((b) => b.textContent) }; }, null, 'the end card');
  const clock = `${Math.floor(end.result / 60)}:${(end.result % 60).toFixed(1).padStart(4, '0')}`;
  check(card.k === 'The Narrows' && card.t === clock && /medal/.test(card.ln) && /New best/.test(card.ln), `the card: ${JSON.stringify(card)}`);
  check(card.b[0] === 'Retry (R)' && card.b.includes('Next') && card.b.includes('Menu'), `its buttons: ${card.b.join(' · ')}`);
  const saved = await t.eval(() => JSON.parse(localStorage.getItem('lakeshore.settings.v1') ?? '{}').gliderBests ?? {}, null, 'the saved bests');
  check(saved['narrows:hang:arcade'] === end.result, `the best saved: ${JSON.stringify(saved)}`);
  // the menu card: the course row, its plate's gold
  await t.page.keyboard.press('Escape'); await t.pause(800);
  await t.page.click('#lk-load .lk-ledger [data-lr=course]'); await t.pause(300);
  const medal = await t.eval(() => document.querySelector('#lk-cond [data-pc="course:narrows"] .md')?.dataset.medal ?? '', null, 'The Narrows\' medal on the plate');
  check(medal === end.medal, `the plate shows The Narrows' ${medal} medal`);
  await t.page.keyboard.press('Escape'); await t.pause(200); await t.page.keyboard.press('Escape'); await t.pause(800);
  // R: the course again within 1 s
  await t.page.keyboard.press('r');
  const back = await h.maybe(t.until(() => { const c = window.__velia.played.get('glider').stats().course; return c?.state === 'countdown' && c.clock === 0 && c.next === 0; }, null,
    { what: 'the course again', within: 1, step: 1 / 30, alsoWall: true }), 'the course again');
  const g2 = await G(t);
  check(!!back && Math.hypot(g2.craft.x + 640, g2.craft.z + 610) < 40, `R: back at the start in the countdown within 1 s (${g2.craft.x}, ${g2.craft.z})`);
  // T: back to the boat, the course gone with the glider
  await t.page.keyboard.press('t');
  await t.until(() => !window.__velia.played.get('glider').stats().active, null, { what: 'back to the boat', within: 3, step: 1 / 30 });
  const off = await t.eval(() => ({ hud: !!document.getElementById('lk-ghud')?.checkVisibility(), course: window.__velia.played.get('glider').stats().course }), null, 'after T');
  check(!off.hud && off.course === null, `off: no HUD, no course (${JSON.stringify(off)})`);
  check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
  await t.close();
} catch (e) {
  check(false, `the run stopped: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
