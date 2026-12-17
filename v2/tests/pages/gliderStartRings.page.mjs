// Free flight's start rings on the real page at Emerald Bay (live, not a capture; sim/glider/startRings.js, render/gates.js,
// ui/startRings.js): the hang glider launched from the hill launch with no course picked.
//   the launch   standing on the ramp and in the first 5 s of flight The Narrows' start ring is in the view: its centre on screen, 60 px
//                or more across, amber on both its sides, its name under it in the game's type at 15 px or more; the course HUD unseen;
//                on the ramp the ring is whole in the frame, its top under the top bar
//   the join     hands off after the run, the craft glides through the ring within 15 m of its centre: The Narrows' countdown at once
//                (the scripted pilot's hands from there), no veil and no move of the craft,
//                the gate it joins at next and ahead in the view, the start rings and their names gone, the HUD shown;
//                at the go the air is the course's own steady wind and the clock its hour
//   the medal    the pilot finishes: its time within 3 % of its par from the course's own start (the join's clock is the par less the
//                pilot's time from the ring's centre on its heading; on the page the craft comes off the launch hands off, on its own
//                line; gold's line is 10 % over the par), the gold medal, the best saved, the
//                menu card's pick still free flight
//   the card     the menu card up over the stand: no name on the page (the ring stays in the world); the card gone: the name back
//   Next         the end card's Next: free flight again where the craft is, the rings back, the HUD gone, the hour eased back to the
//                hour the ring was flown through at
//   the crafts   the sailplane launched: Pine skim's ring alone (The Narrows and Tea time do not allow it)
//   Tea time     the hang glider on the ramp again: the scripted pilot flies it from the ramp to Tea time's ring within 40 s (no crown
//                on the way), then the course to its landing; Next from the ground: standing on the ramp the flight began from, at the
//                hour it began at, The Narrows' name shown (the relaunch does not read the course's morning for its ramp)
//   the boat     the name shown on the ramp, then back to the boat: no name left on the page
// Run by `npm run test:pages:v2 -- gliderStartRings` (LAKESHORE_BASE set), or node v2/tests/pages/gliderStartRings.page.mjs --base http://127.0.0.1:<port>
import { PNG } from 'pngjs';
import { harness } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=fannette';
const G = (t) => t.eval(() => window.__velia.played.get('glider').stats(), null, 'the glider\'s stats');
// a world point through the view's lens (1280 x 720): screen x, y and its view depth
const project = (e, q) => {
  const f = e.target.map((v, i) => v - e.pos[i]), fl = Math.hypot(...f), F = f.map((v) => v / fl);
  const R = [F[1] * e.up[2] - F[2] * e.up[1], F[2] * e.up[0] - F[0] * e.up[2], F[0] * e.up[1] - F[1] * e.up[0]], rl = Math.hypot(...R), Rn = R.map((v) => v / rl);
  const U = [Rn[1] * F[2] - Rn[2] * F[1], Rn[2] * F[0] - Rn[0] * F[2], Rn[0] * F[1] - Rn[1] * F[0]], w = q.map((v, i) => v - e.pos[i]);
  const zf = w[0] * F[0] + w[1] * F[1] + w[2] * F[2], fy = 360 / Math.tan((e.fov * Math.PI) / 360);
  return { x: 640 + ((w[0] * Rn[0] + w[1] * Rn[1] + w[2] * Rn[2]) / zf) * fy, y: 360 - ((w[0] * U[0] + w[1] * U[1] + w[2] * U[2]) / zf) * fy, zf };
};

try {
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => window.__velia.played.get?.('glider')?.stats?.()?.state === 'stand', null, { what: 'standing on the ramp', within: 60, timeout: 180000, step: 0.25, alsoWall: true });
  await t.pause(1500);
  const { ring, par } = await t.eval(() => import('/sim/flightCourses.js').then((c) => ({ ring: c.startRingOf(c.courseOf('narrows')), par: c.courseOf('narrows').pars.hang })), null, 'The Narrows\' ring and par');
  const hd = (ring.heading * Math.PI) / 180, sides = [-1, 1].map((s) => [ring.at[0] + Math.cos(hd) * ring.r * s, ring.at[1], ring.at[2] + Math.sin(hd) * ring.r * s]);
  // the ring in the frame: its centre's place, its width across (px), the amber found within 6 px of each side's place, its name's row
  const seen = async () => {
    const s = await G(t), c = project(s.eye, ring.at), [a, b] = sides.map((q) => project(s.eye, q));
    const png = PNG.sync.read(await t.page.screenshot({ type: 'png' })), W = png.width;
    const amber = (p) => { for (let y = Math.round(p.y) - 6; y <= p.y + 6; y++) for (let x = Math.round(p.x) - 6; x <= p.x + 6; x++) { const o = (y * W + x) * 4; if (x >= 0 && x < W && y >= 0 && y < png.height && png.data[o] > 170 && png.data[o] - png.data[o + 2] > 60) return true; } return false; };
    const name = await t.eval(() => { const r = document.querySelector('#lk-gstart .r[data-course=narrows]'); if (!r || r.hidden) return null; const b = r.getBoundingClientRect(), cs = getComputedStyle(r);
      return { text: r.textContent, x: (b.left + b.right) / 2, top: b.top, px: parseFloat(cs.fontSize), op: +cs.opacity, font: cs.fontFamily }; }, null, 'the ring\'s name');
    return { s, c, wide: Math.hypot(a.x - b.x, a.y - b.y), amber: [amber(a), amber(b)], name, foot: project(s.eye, [ring.at[0], ring.at[1] - ring.r, ring.at[2]]) };
  };
  const inView = (v) => v.c.zf > 0 && v.c.x > 0 && v.c.x < 1280 && v.c.y > 0 && v.c.y < 720;
  const named = (v) => v.name && v.name.text === 'The Narrows' && v.name.px >= 15 && v.name.op >= 0.8 && Math.abs(v.name.x - v.foot.x) < 8 && v.name.top > v.foot.y - 2;
  const st = await seen();
  check(st.s.course === null && st.s.starts.join() === 'narrows,pine-skim,tea-time' && st.s.gates.starts === 3, `free flight: the start rings of the bay's three courses (${st.s.starts}; drawn ${st.s.gates.starts})`);
  check(inView(st) && st.wide >= 60 && st.amber.every(Boolean), `standing on the ramp: The Narrows' ring in view at (${st.c.x.toFixed(0)}, ${st.c.y.toFixed(0)}), ${st.wide.toFixed(0)} px across, amber on its sides ${st.amber}`);
  const bar = await t.eval(() => document.querySelector('.nb[data-bar=new]').getBoundingClientRect().bottom, null, 'the top bar\'s foot');
  const rim = [0, 90, 180, 270].map((a) => project(st.s.eye, [ring.at[0] + Math.cos(hd) * ring.r * Math.cos(a * Math.PI / 180), ring.at[1] + ring.r * Math.sin(a * Math.PI / 180), ring.at[2] + Math.sin(hd) * ring.r * Math.cos(a * Math.PI / 180)]));
  check(bar > 20 && rim.every((q) => q.zf > 0 && q.x > 8 && q.x < 1272 && q.y > bar + 8 && q.y < 712), `standing on the ramp the ring is whole in the frame, its top ${(Math.min(...rim.map((q) => q.y)) - bar).toFixed(0)} px under the top bar (${bar.toFixed(0)} px)`);
  check(named(st), `its name under it: ${JSON.stringify(st.name)}, the ring's foot at (${st.foot.x.toFixed(0)}, ${st.foot.y.toFixed(0)})`);
  check(await t.eval(() => document.getElementById('lk-ghud').hidden, null, 'the HUD'), 'free flight: no course HUD');
  // the menu card over the stand: the names are words on the page and go under it; the rings are the world's and stay
  const namesUp = () => t.eval(() => [...document.querySelectorAll('#lk-gstart .r')].filter((r) => !r.hidden).length, null, 'the names shown');
  await t.page.keyboard.press('Escape'); await t.pause(800);
  const under = { card: await t.eval(() => document.getElementById('lk-load').dataset.state, null, 'the card'), names: await namesUp(), s: await G(t) };
  check(under.card === 'menu' && under.names === 0 && under.s.gates.starts === 3, `the menu card up: no name on the page, the rings still drawn (${under.card}, ${under.names} names, ${under.s.gates.starts} rings)`);
  await t.page.keyboard.press('Escape'); await t.pause(800);
  check(named(await seen()), 'the card gone: the name back under its ring');
  // the run, then the first 5 s of flight: the ring in view at each second
  await t.eval(() => window.__velia.played.get('glider').runNow(), null, 'the run, then hands off');
  await t.until(() => window.__velia.played.get('glider').stats().state === 'aloft', null, { what: 'off the lip', within: 4, step: 1 / 30 });
  const firsts = [];
  for (let i = 0; i < 5; i++) { await t.pause(1000); const v = await seen(); if (v.s.course) break; firsts.push(v); }
  check(firsts.length >= 3 && firsts.every((v) => inView(v) && v.wide >= 60 && v.amber.some(Boolean)), `the first seconds of flight: the ring in view (${firsts.map((v) => `${v.c.x.toFixed(0)},${v.c.y.toFixed(0)} ${v.wide.toFixed(0)} px`).join(' | ')})`);
  check(firsts.slice(0, 2).every(named), `its name under it in flight: ${JSON.stringify(firsts[0]?.name)}`);
  // through the ring: the course at once, no veil, no move
  const veil = () => t.eval(() => window.__velia.sea?.hooks?.dark?.() ?? false, null, 'the veil');
  let before = (await G(t)).craft;
  await t.until(() => { const s = window.__velia.played.get('glider').stats(); if (!s.course) { window.__last = s.craft; window.__hour = s.hour; } return !!s.course; }, null, { what: 'through the ring', within: 20, step: 1 / 30 });
  before = await t.eval(() => window.__last, null, 'the craft before the ring') ?? before;
  await t.eval(() => window.__velia.played.get('glider').autopilot(true), null, 'the pilot\'s hands for the course');
  const j = await G(t), hourAt = await t.eval(() => window.__hour, null, 'the hour before the ring');
  check(j.course.id === 'narrows' && j.course.state === 'countdown' && j.course.next === ring.join && j.course.joined, `hands off through the ring: The Narrows' countdown, gate ${j.course.next + 1} next`);
  const un = [Math.sin(hd), -Math.cos(hd)], along = (before.x - ring.at[0]) * un[0] + (before.z - ring.at[2]) * un[1], miss = Math.hypot(before.x - along * un[0] - ring.at[0], before.y - ring.at[1], before.z - along * un[1] - ring.at[2]);
  check(miss <= 15, `the hands-off glide passes ${miss.toFixed(1)} m from the ring's centre (r ${ring.r} m)`);
  check(Math.hypot(j.craft.x - before.x, j.craft.y - before.y, j.craft.z - before.z) < 3 && Math.hypot(j.craft.x - ring.at[0], j.craft.y - ring.at[1], j.craft.z - ring.at[2]) < ring.r + 3 && !(await veil()), `no cut: the craft flies on from the ring (${JSON.stringify(j.craft)})`);
  const gate = await t.eval((k) => import('/sim/flightCourses.js').then((c) => c.courseOf('narrows').gates[k].at), ring.join, 'the gate joined at'), gp = project(j.eye, gate);
  check(gp.zf > 0 && gp.x > 160 && gp.x < 1120 && gp.y > 90 && gp.y < 630, `the gate it joins at is ahead in the view, at (${gp.x.toFixed(0)}, ${gp.y.toFixed(0)})`);
  check(j.starts.length === 0 && j.gates.starts === 0 && j.gates.course === 'narrows', `no start rings during a course (${JSON.stringify(j.gates)})`);
  await t.pause(300);
  const dom = await t.eval(() => ({ hud: !document.getElementById('lk-ghud').hidden, names: [...document.querySelectorAll('#lk-gstart .r')].filter((r) => !r.hidden).length }), null, 'the HUD and the names');
  check(dom.hud && dom.names === 0, `the course HUD shown, the rings' names gone (${JSON.stringify(dom)})`);
  await t.until(() => window.__velia.played.get('glider').stats().course?.state === 'run', null, { what: 'the go', within: 4, step: 1 / 30 });
  const go = await G(t), to = ((200 + 180) * Math.PI) / 180;
  check(Math.abs(go.hour - 12) < 0.05 && Math.hypot(go.wind[0] - Math.sin(to) * 2, go.wind[1] + Math.cos(to) * 2) < 0.05, `at the go the course's own air: ${go.hour} h, the wind ${go.wind}`);
  // the finish: the pilot's time against its par
  await t.until(() => window.__velia.played.get('glider').stats().course?.state === 'end', null, { what: 'the finish', within: 120, step: 0.5 });
  const e = await G(t);
  check(e.course.ended === 'finish' && Math.abs(e.course.result - par) <= 0.03 * par && e.course.medal === 'gold', `finished in ${e.course.result} s, the par ${par} s (within 3 %), ${e.course.medal}`);
  await t.until(() => document.getElementById('lk-end')?.dataset.on != null, null, { what: 'the end card', within: 3, step: 1 / 30, alsoWall: true });
  const saved = await t.eval(() => { const s = JSON.parse(localStorage.getItem('lakeshore.settings.v1') ?? '{}'); return { best: s.gliderBests?.['narrows:hang:arcade'], pick: s.gliderCourse ?? '' }; }, null, 'the settings');
  check(saved.best === e.course.result && saved.pick === '', `the best saved (${saved.best}), the card's pick still free flight ('${saved.pick}')`);
  // Next: free flight where the craft is
  const at = (await G(t)).craft;
  await t.page.click('#lk-end [data-other=next]');
  await t.sailFor(0.5);
  const f = await G(t);
  check(f.course === null && f.state === 'aloft' && f.starts.length === 3 && f.gates.starts === 3 && Math.hypot(f.craft.x - at.x, f.craft.z - at.z) < 40 && !(await veil()), `Next: free flight from where it is, the rings back (${f.starts}; ${JSON.stringify(f.craft)})`);
  check(await t.eval(() => document.getElementById('lk-ghud').hidden && document.getElementById('lk-end')?.dataset.on == null, null, 'the HUD and the card'), 'the HUD and the end card gone');
  await t.sailFor(3);
  const hr = (await G(t)).hour;
  check(Math.abs(hr - hourAt) < 0.05, `the hour eased back to the hour the ring was flown through at (${hr} h; ${hourAt} h then)`);
  // the sailplane: Pine skim's ring alone
  await t.eval(() => { const P = window.__velia.played.get('glider'); P.autopilot(false); P.again('sailplane'); }, null, 'the sailplane launched');
  await t.until(() => { const s = window.__velia.played.get('glider').stats(); return s.craftId === 'sailplane' && s.state !== 'launch'; }, null, { what: 'the sailplane', within: 20, step: 0.25, alsoWall: true });
  await t.sailFor(0.5);
  const sp = await G(t);
  check(sp.starts.join() === 'pine-skim' && sp.gates.starts === 1, `the sailplane: ${sp.starts} (drawn ${sp.gates.starts})`);
  // back to the boat with a name on the page: none left over the sailing view
  await t.eval(() => window.__velia.played.get('glider').again('hang'), null, 'the hang glider launched');
  await t.until(() => { const s = window.__velia.played.get('glider').stats(), r = document.querySelector('#lk-gstart .r[data-course=narrows]'); return s.craftId === 'hang' && s.state === 'stand' && !!r && !r.hidden; }, null,
    { what: 'the hang glider on the ramp, The Narrows\' name shown', within: 20, step: 0.25, alsoWall: true });
  // Tea time from its ring, down on the rock, then Next: the ramp the flight began from, The Narrows' name ahead
  const r0 = await G(t);
  await t.eval(() => { const P = window.__velia.played.get('glider'); P.runNow(); P.autopilot(true, 'tea-time'); }, null, 'the run, the pilot to Tea time\'s ring');
  const reached = await h.maybe(t.until(() => { const s = window.__velia.played.get('glider').stats(); return s.course?.id === 'tea-time' || s.state === 'crash'; }, null, { what: 'Tea time\'s ring', within: 40, step: 0.25 }), 'the pilot to Tea time\'s ring');
  const tj = await G(t);
  check(!!reached && tj.course?.id === 'tea-time' && tj.state === 'aloft', `the scripted pilot flies from the ramp through Tea time's ring within 40 s (${tj.course?.id ?? tj.state} after ${tj.tFlight} s at ${JSON.stringify(tj.craft)})`);
  await t.until(() => window.__velia.played.get('glider').stats().course?.state === 'end', null, { what: 'Tea time\'s landing', within: 150, step: 0.5 });
  await t.until(() => document.getElementById('lk-end')?.dataset.on != null, null, { what: 'Tea time\'s end card', within: 6, step: 1 / 30, alsoWall: true });
  const te = await G(t);
  check(te.state !== 'aloft' && te.state !== 'flare' && Math.abs(te.hour - 9) < 0.5, `Tea time ended on the ground in its morning (${te.state}, ${te.course.ended}, ${te.course.result} points, ${te.hour} h, at ${JSON.stringify(te.craft)} after ${te.tFlight} s)`);
  await t.eval(() => window.__velia.played.get('glider').autopilot(false), null, 'hands off');
  await t.page.click('#lk-end [data-other=next]');
  await t.until(() => { const s = window.__velia.played.get('glider').stats(); return s.state === 'stand' && !s.course; }, null, { what: 'standing on a ramp after Next', within: 20, step: 0.25, alsoWall: true });
  await t.pause(1500);
  const nx = await seen();
  check(r0.launch.ramp === 'north' && nx.s.launch.ramp === r0.launch.ramp && nx.s.hour >= r0.hour && nx.s.hour - r0.hour < 0.3, `Next from the ground: the ramp the flight began from, at its hour (the afternoon's clock ran on to the ring; ${nx.s.launch.ramp} at ${nx.s.hour} h; ${r0.launch.ramp} at ${r0.hour} h then)`);
  check(named(nx) && inView(nx) && nx.s.starts.length === 3, `The Narrows' name shows under its ring from there (${JSON.stringify(nx.name)}; ${nx.s.starts})`);
  const onRamp = await namesUp();
  await t.eval(() => window.__velia.played.get('glider').back(), null, 'back to the boat');
  await t.pause(1500);
  const boat = { names: await namesUp(), play: await t.eval(() => document.documentElement.hasAttribute('data-glider-play'), null, 'the glider\'s mark') };
  check(onRamp >= 1 && !boat.play && boat.names === 0, `back to the boat: ${onRamp} name(s) on the ramp, none over the sailing view (${JSON.stringify(boat)})`);
  check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
  await t.close();
} catch (e) {
  check(false, `the run stopped: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
