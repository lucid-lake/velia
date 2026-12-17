// The glider's game on the real page at Emerald Bay (live, not a capture): The Narrows flown by the scripted pilot (sim/glider/coursePilot.js,
// the player's autopilot) in the hang glider, from the start to the end card:
//   the run    the countdown in the course's own air (its steady wind and hour, not the page's), then the clock; the HUD top centre
//              (the clock, the gate count, the medal's mark to beat); the gates drawn
//              (render/gates.js: one draw, the next ring and the one after); every gate in order, the finish
//   the list   the menu card's course tiles with the Glider picked: the four courses, then Free flight (the last pick here), no medal
//              yet; a tile's pick names the go button (Fly The Narrows), then Launch
//   the card   the course's name, its time, the medal and the best, Retry (R) and Next; the best saved in the settings store and its
//              medal and time on The Narrows' tile, with Arcade lit (the flight it was won in)
//   R          the course again from its start within 1 s of test time: the countdown, the clock at 0, the first gate next
//   a crash    into the lake mid-run: the hit plays live (no replay, no word), then flying again at the last gate within 1.5 s; into the
//              crowns at over 80 km/h: the wing drawn at its stop and on screen for the whole beat; low over them no flight tip shows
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
  // the course tiles as shown: [id, name, lit, medal, best]; null while the list is not on the card
  const tiles = () => t.eval(() => { const l = document.querySelector('#lk-load .lk-ledger [data-lr=course]'); if (!l || l.hidden || !l.getClientRects().length) return null;
    return [...l.querySelectorAll('[data-cs]')].map((b) => [b.dataset.cs, b.querySelector('.nm b').textContent, b.getAttribute('aria-checked') === 'true', b.querySelector('.mw')?.dataset.medal ?? '', b.querySelector('.bt')?.textContent ?? '']); }, null, 'the course tiles');
  const go = () => t.eval(() => document.querySelector('#lk-load .lk-links .lk-go').textContent.trim(), null, 'the go button');
  check(await tiles() === null, 'no course list with Sail picked');
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  const L0 = await tiles();
  check(L0?.map((r) => r[1]).join('|') === 'The Narrows|Pine skim|Tea time|Runway 18|Free flight' && L0.find((r) => r[2])?.[0] === 'free' && L0.every((r) => r[3] === '' && r[4] === ''),
    `the Glider picked: the courses, then Free flight (lit: the last pick here), no medal yet: ${JSON.stringify(L0)}`);
  await t.page.click('#lk-load .lk-ledger [data-cs=narrows]'); await t.pause(300);
  check((await tiles()).find((r) => r[2])?.[0] === 'narrows' && /^Fly The Narrows$/i.test(await go()), `the pick: The Narrows lit, the go button reads ${await go()}`);
  // the skipper's lines from here on (the flight's tips go through it)
  await t.eval(() => {
    const h = window.__velia.m4.ui.services.get('hint'), note = h.note;
    window.__lines = []; h.note = (text, ...a) => { window.__lines.push(String(text)); return note(text, ...a); };
  }, null, 'the lines heard');
  // Launch: straight into The Narrows' countdown, the pilot's hands on
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => window.__velia.played.get?.('glider')?.stats?.()?.course?.state === 'countdown', null, { what: 'The Narrows\' countdown', within: 60, timeout: 180000, step: 0.1, alsoWall: true });
  await t.eval(() => window.__velia.played.get('glider').autopilot(true), null, 'the pilot\'s hands');
  await h.maybe(t.page.locator('canvas').first().click({ position: { x: 640, y: 360 } }), 'a click on the canvas (the keys\' focus)');
  const c0 = await G(t);
  check(c0.course.id === 'narrows' && c0.craftId === 'hang' && Math.hypot(c0.craft.x + 640, c0.craft.z + 610) < 40, `at The Narrows' start in the hang glider (${c0.craft.x}, ${c0.craft.z})`);
  // the course's own air, whatever the lake's (this page: ?wind=3 at 15:00): its steady 2 m/s from 200 deg, the page turned to 12:00
  const to = (380 * Math.PI) / 180, aw = c0.wind;
  check(Math.hypot(aw[0] - Math.sin(to) * 2, aw[1] + Math.cos(to) * 2) < 0.05 && Math.abs(c0.hour - 12) < 0.1 && c0.air.live === 0,
    `The Narrows' own air: wind ${JSON.stringify(aw)} m/s at ${c0.hour} h, ${c0.air.live} thermals`);
  // the top bar's Conditions read the course's wind (2 m/s from 200 deg: 4 kn S), not the lake's
  const pill = () => t.eval(() => document.querySelector('.xt[data-x=cond] .w')?.textContent ?? '', null, 'the Conditions pill');
  await t.pause(300);
  check(await pill() === '· 4 kn S', `the Conditions pill reads the course's wind: ${JSON.stringify(await pill())}`);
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
  // in the same air as the pilot's par: the same time within 2 s (the page's drawn crowns differ a little from the test's)
  const par = await t.eval(() => import('/sim/flightCourses.js').then((m) => m.courseOf('narrows').pars.hang), null, 'the par');
  check(Math.abs(end.result - par) < 2 && end.medal === 'gold', `the page's time ${end.result} s against the par ${par} s (${end.medal})`);
  check([0, 1, 2, 3, 4, 5, 6, 7].every((i) => seen.includes(i)), `every gate next in turn: ${seen.join(' ')}`);
  await t.until(() => document.getElementById('lk-end')?.dataset.on != null, null, { what: 'the end card', within: 3, step: 1 / 30, alsoWall: true });
  const card = await t.eval(() => { const el = document.getElementById('lk-end'); return { k: el.querySelector('.k').textContent, t: el.querySelector('h2').textContent, ln: el.querySelector('.ln').textContent,
    b: [...el.querySelectorAll('.bt button')].map((b) => b.textContent) }; }, null, 'the end card');
  const clock = `${Math.floor(end.result / 60)}:${(end.result % 60).toFixed(1).padStart(4, '0')}`;
  check(card.k === 'The Narrows' && card.t === clock && /medal/.test(card.ln) && /New best/.test(card.ln), `the card: ${JSON.stringify(card)}`);
  check(card.b[0] === 'Retry (R)' && card.b.includes('Next') && card.b.includes('Menu'), `its buttons: ${card.b.join(' · ')}`);
  // the card sits in the lower right corner, clear of the frame's middle where the craft is drawn (the chase view: 25 to 75 % across, 30 to 62 % down)
  const box = await t.eval(() => { const r = document.getElementById('lk-end').getBoundingClientRect(); return { l: r.left / innerWidth, t: r.top / innerHeight, r: r.right / innerWidth, b: r.bottom / innerHeight }; }, null, 'the end card\'s box');
  check((box.l >= 0.75 || box.t >= 0.62) && box.r <= 1 && box.b <= 1, `the end card does not cover the craft (${JSON.stringify(box)})`);
  const saved = await t.eval(() => JSON.parse(localStorage.getItem('lakeshore.settings.v1') ?? '{}').gliderBests ?? {}, null, 'the saved bests');
  check(saved['narrows:hang:arcade'] === end.result, `the best saved: ${JSON.stringify(saved)}`);
  // the menu card: The Narrows' tile shows the medal and the time, with Arcade lit (the flight it was won in); none under Sim
  await t.page.keyboard.press('Escape'); await t.pause(800);
  const won = (await tiles())?.find((r) => r[0] === 'narrows');
  check(won?.[3] === end.medal && won?.[4] === clock, `The Narrows' tile shows its ${end.medal} medal and ${clock} with Arcade lit (${JSON.stringify(won)})`);
  await t.page.click('#lk-load .lk-ledger .cl [data-fm=pro]'); await t.pause(300);
  const sim = (await tiles())?.find((r) => r[0] === 'narrows');
  check(sim?.[3] === '' && sim?.[4] === '', `with Sim lit: no medal, no time yet (${JSON.stringify(sim)})`);
  await t.page.click('#lk-load .lk-ledger .cl [data-fm=arcade]'); await t.pause(300);
  await t.page.keyboard.press('Escape'); await t.pause(800);
  // R: the course again within 1 s
  await t.page.keyboard.press('r');
  const back = await h.maybe(t.until(() => { const c = window.__velia.played.get('glider').stats().course; return c?.state === 'countdown' && c.clock === 0 && c.next === 0; }, null,
    { what: 'the course again', within: 1, step: 1 / 30, alsoWall: true }), 'the course again');
  const g2 = await G(t);
  check(!!back && Math.hypot(g2.craft.x + 640, g2.craft.z + 610) < 40, `R: back at the start in the countdown within 1 s (${g2.craft.x}, ${g2.craft.z})`);
  // a crash in the ring run: the hit plays, the camera holds close, then flying again from the last gate within 1.5 s
  await t.until(() => window.__velia.played.get('glider').stats().course?.next >= 1, null, { what: 'gate 1 passed again', within: 20, step: 0.1 });
  await t.eval(() => { const P = window.__velia.played.get('glider'); P.autopilot(false); P.place({ x: -200, y: 6, z: 150, heading: 2.36, climb: -12 }); P.hold(['KeyW']); }, null, 'into the lake, W held');
  await t.until(() => window.__velia.played.get('glider').stats().state === 'crash', null, { what: 'the hit', within: 3, step: 1 / 60 });
  await t.eval(() => window.__velia.played.get('glider').hold([]), null, 'hands off');
  const hit = await G(t);
  const lens = await t.eval(() => { const s = window.__velia.played.get('glider').stats(); return { phase: s.crash.phase, word: s.crash.word, beat: s.course.beat }; }, null, 'the hit\'s show');
  const t0 = Date.now();
  const flying = !!await h.maybe(t.until(() => { const s = window.__velia.played.get('glider').stats(); return s.state === 'aloft' && !s.course.beat; }, null, { what: 'flying again', within: 1.5, step: 1 / 60 }), 'flying again');
  h.budget(Date.now() - t0, 1500, 'the respawn (wall)');
  const g3 = await G(t), last = [-430, 215, -420];
  check(lens.phase === 'live' && lens.beat && flying && hit.course.state === 'run', `the hit live (no replay, ${JSON.stringify(lens)}), flying again within 1.5 s`);
  check(Math.hypot(g3.craft.x - last[0], g3.craft.y - last[1], g3.craft.z - last[2]) < 25 && g3.course.next === 1 && g3.course.state === 'run', `back at gate 1, already flying (${JSON.stringify(g3.craft)}, next ${g3.course.next})`);
  // a fast crown hit (over 80 km/h, a cut crash out of a course): the wing drawn at its stop, inside the frame, for the whole beat
  const pass = await t.eval(() => {
    const P = window.__velia.played.get('glider'), s = (x, z) => P.surface(x, z), h = (x, z) => window.__velia.terrain.field.height(x, z), c0 = P.stats().craft;
    const clear = (x, z, dx, dz, len, y) => { for (let d = 0; d < len; d += 5) if (s(x + dx * d, z + dz * d) > y - 4) return false; return true; };
    for (let r = 150; r < 3000; r += 60) for (let a = 0; a < 6.28; a += 0.15) {
      const x = c0.x + r * Math.cos(a), z = c0.z + r * Math.sin(a), top = s(x, z), g = h(x, z);
      if (g < 5 || top - g < 22) continue;
      for (let b = 0; b < 6.28; b += 0.4) { const dx = Math.cos(b), dz = Math.sin(b), y = top - 3; if (!clear(x - dx * 60, z - dz * 60, dx, dz, 50, y)) continue;
        P.autopilot(false); const c = P.craft, k = 28 / Math.hypot(c.v.x, c.v.y, c.v.z); c.v.x *= k; c.v.y *= k; c.v.z *= k;
        P.place({ x: x - dx * 60, y, z: z - dz * 60, heading: Math.atan2(dx, -dz), climb: -1 }); P.hold(['KeyW']); return { x, z }; }
    }
    return null;
  }, null, 'a fast pass into the crowns');
  check(!!pass, `a stand of tall crowns found (${JSON.stringify(pass)})`);
  await t.until(() => window.__velia.played.get('glider').stats().state === 'crash', null, { what: 'the crown hit', within: 6, step: 1 / 60 });
  await t.eval(() => window.__velia.played.get('glider').hold([]), null, 'hands off');
  // low over the pines (under 40 m over the ground), as from the course's start: a free flight's tips would have come
  const lines = await t.eval(() => window.__lines, null, 'the skipper\'s lines');
  check(!lines.some((l) => /bank|flare|dive|drop/i.test(l)), `no flight tip under the HUD during the course: ${JSON.stringify(lines)}`);
  const frames = [];
  for (let i = 0; i < 7; i++) {
    frames.push(await t.eval(() => {
      const s = window.__velia.played.get('glider').stats();
      return { end: s.end, beat: s.course.beat, shown: s.shown, eye: s.eye, phase: s.crash.phase };
    }, null, 'the hit\'s frame'));
    await t.sailFor(0.1);
  }
  // the wing's place on the screen through the lens (its vertical fov, 1280 x 720)
  const onScreen = ({ shown: q, eye: e }) => {
    if (!q || !e) return false;
    const f = e.target.map((v, i) => v - e.pos[i]), fl = Math.hypot(...f), F = f.map((v) => v / fl);
    const R = [F[1] * e.up[2] - F[2] * e.up[1], F[2] * e.up[0] - F[0] * e.up[2], F[0] * e.up[1] - F[1] * e.up[0]], rl = Math.hypot(...R), Rn = R.map((v) => v / rl);
    const U = [Rn[1] * F[2] - Rn[2] * F[1], Rn[2] * F[0] - Rn[0] * F[2], Rn[0] * F[1] - Rn[1] * F[0]], w = [q.x - e.pos[0], q.y - e.pos[1], q.z - e.pos[2]];
    const zf = w[0] * F[0] + w[1] * F[1] + w[2] * F[2], ty = Math.tan((e.fov * Math.PI) / 360);
    return zf > 1 && Math.abs((w[0] * Rn[0] + w[1] * Rn[1] + w[2] * Rn[2]) / (zf * ty * 1280 / 720)) < 0.8 && Math.abs((w[0] * U[0] + w[1] * U[1] + w[2] * U[2]) / (zf * ty)) < 0.8;
  };
  const fast = frames[0].end;
  check(fast?.kind === 'trees' && fast.cut && fast.speedMs > 80 / 3.6,
    `a crown hit at ${(fast?.speedMs * 3.6).toFixed(0)} km/h, a cut crash out of a course (${JSON.stringify({ kind: fast?.kind, cut: fast?.cut })})`);
  const live = frames.filter((f) => f.beat && f.phase === 'live');
  check(live.length >= 6 && live.every(onScreen),
    `the wing drawn and on screen through the beat: ${live.length} frames, ${live.filter(onScreen).length} on screen (${JSON.stringify(live.map((f) => f.shown))})`);
  await h.maybe(t.until(() => { const s = window.__velia.played.get('glider').stats(); return s.state === 'aloft' && !s.course.beat; }, null,
    { what: 'flying again', within: 1.5, step: 1 / 60 }), 'flying again after the crowns');
  // T: back to the boat, the course gone with the glider
  await t.page.keyboard.press('t');
  await t.until(() => !window.__velia.played.get('glider').stats().active, null, { what: 'back to the boat', within: 3, step: 1 / 30 });
  const off = await t.eval(() => ({ hud: !!document.getElementById('lk-ghud')?.checkVisibility(), course: window.__velia.played.get('glider').stats().course }), null, 'after T');
  check(!off.hud && off.course === null, `off: no HUD, no course (${JSON.stringify(off)})`);
  await t.pause(300);
  check(await pill() !== '· 4 kn S', `off: the Conditions pill reads the lake's wind again: ${JSON.stringify(await pill())}`);
  check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
  await t.close();
} catch (e) {
  check(false, `the run stopped: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
