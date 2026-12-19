// Free flight's start rings on the real page at Emerald Bay (live, not a capture; sim/glider/startRings.js, render/gates.js,
// ui/startRings.js): the hang glider launched from the hill launch with no course picked.
//   the hero     standing on the ramp, Tea time's start ring (the hill launch's hero) in view ahead, its name under it
//   the line     off the ramp, then placed 220 m short of The Narrows' start ring on its line (a climb above the launch, as a pilot
//                who has climbed in its thermal): the ring in the view, its centre on screen, 60 px or more across, amber on both its
//                sides, its name under it in the game's type at 15 px or more; the course HUD unseen
//   the join     hands off on its line, the craft glides through the ring within 15 m of its centre: The Narrows' countdown at once
//                (the scripted pilot's hands from there), no veil and no move of the craft,
//                the gate it joins at next and ahead in the view, the start rings and their names gone, the HUD shown;
//                at the go the air is the course's own steady wind and the clock its hour
//   the medal    the pilot finishes: its time within 3 % of its par from the course's own start (the join's clock is the par less the
//                pilot's time from the ring's centre on its heading; on the page the craft comes off the launch hands off, on its own
//                line; gold's line is 10 % over the par), the gold medal, the best saved, the
//                menu card's pick still free flight
//   the card     the menu card up over the flight: no name on the page (the ring stays in the world); the card gone: the name back
//   Next         the end card's Next: free flight again where the craft is, the rings back, the HUD gone, the hour eased back to the
//                hour the ring was flown through at
//   the crafts   the sailplane launched: no ring (The Narrows, Pine skim and Tea time do not allow it)
//   Tea time     the hang glider on the ramp again: the scripted pilot flies it from the ramp to Tea time's ring within 40 s (no crown
//                on the way), then the course to its landing; Next from the ground: standing on the ramp the flight began from, at the
//                hour it began at, the bay's three rings back (the relaunch does not read the course's morning for its ramp)
//   the boat     a name shown in flight, then back to the boat: no name left on the page
// Run by `npm run test:pages:v2 -- gliderStartRings` (LAKESHORE_BASE set), or node v2/tests/pages/gliderStartRings.page.mjs --base http://127.0.0.1:<port>
import { PNG } from 'pngjs';
import { harness, SEEN } from './lib/harness.mjs';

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
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, settings: { ...SEEN, glider: 'hang' }, ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => window.__velia.played.get?.('glider')?.stats?.()?.state === 'stand', null, { what: 'standing on the ramp', within: 60, timeout: 180000, step: 0.25, alsoWall: true });
  await t.pause(1500);
  const { ring, par } = await t.eval(() => import('/sim/flightCourses.js').then((c) => ({ ring: c.startRingOf(c.courseOf('narrows')), par: c.courseOf('narrows').pars.hang })), null, 'The Narrows\' ring and par');
  const ring0 = ring, hd = (ring.heading * Math.PI) / 180;
  // the ring in the frame: its centre's place, its width across (px), the amber found within 6 px of each side's place, its name's row
  const tea = await t.eval(() => import('/sim/flightCourses.js').then((c) => c.startRingOf(c.courseOf('tea-time'))), null, 'Tea time\'s ring');
  const seen = async (ring = ring0, id = 'narrows') => {
    const hr = (ring.heading * Math.PI) / 180, sides = [-1, 1].map((q) => [ring.at[0] + Math.cos(hr) * ring.r * q, ring.at[1], ring.at[2] + Math.sin(hr) * ring.r * q]);
    const s = await G(t), c = project(s.eye, ring.at), [a, b] = sides.map((q) => project(s.eye, q));
    const png = PNG.sync.read(await t.page.screenshot({ type: 'png' })), W = png.width;
    const amber = (p) => { for (let y = Math.round(p.y) - 6; y <= p.y + 6; y++) for (let x = Math.round(p.x) - 6; x <= p.x + 6; x++) { const o = (y * W + x) * 4; if (x >= 0 && x < W && y >= 0 && y < png.height && png.data[o] > 170 && png.data[o] - png.data[o + 2] > 60) return true; } return false; };
    const name = await t.eval((k) => { const r = document.querySelector(`#lk-gstart .r[data-course=${k}]`); if (!r || r.hidden) return null; const b = r.getBoundingClientRect(), cs = getComputedStyle(r);
      return { text: r.textContent, x: (b.left + b.right) / 2, top: b.top, px: parseFloat(cs.fontSize), op: +cs.opacity, font: cs.fontFamily }; }, id, 'the ring\'s name');
    return { s, c, wide: Math.hypot(a.x - b.x, a.y - b.y), amber: [amber(a), amber(b)], name, foot: project(s.eye, [ring.at[0], ring.at[1] - ring.r, ring.at[2]]) };
  };
  const inView = (v) => v.c.zf > 0 && v.c.x > 0 && v.c.x < 1280 && v.c.y > 0 && v.c.y < 720;
  const named = (v, word = 'The Narrows') => v.name && v.name.text === word && v.name.px >= 15 && v.name.op >= 0.8 && Math.abs(v.name.x - v.foot.x) < 8 && v.name.top > v.foot.y - 2;
  const st = await G(t);
  check(st.course === null && st.starts.join() === 'narrows,pine-skim,tea-time' && st.gates.starts === 3, `free flight: the start rings of the bay's three courses (${st.starts}; drawn ${st.gates.starts})`);
  check(await t.eval(() => document.getElementById('lk-ghud').hidden, null, 'the HUD'), 'free flight: no course HUD');
  // standing on the ramp: the hill launch's hero ring (Tea time's) in the view ahead, its name under it
  const hero = await seen(tea, 'tea-time');
  check(inView(hero) && hero.wide >= 30 && hero.amber.some(Boolean), `standing on the ramp: Tea time's ring in view at (${hero.c.x.toFixed(0)}, ${hero.c.y.toFixed(0)}), ${hero.wide.toFixed(0)} px across, amber ${hero.amber}`);
  check(named(hero, 'Tea time'), `its name under it: ${JSON.stringify(hero.name)}`);
  // off the ramp, then (as a pilot who has climbed in the launch's thermal) 220 m short of The Narrows' ring on its line, hands off
  await t.eval(() => window.__velia.played.get('glider').runNow(), null, 'the run');
  await t.until(() => window.__velia.played.get('glider').stats().state === 'aloft', null, { what: 'off the lip', within: 4, step: 1 / 30 });
  await t.eval(([r, hd]) => { const P = window.__velia.played.get('glider'); P.place({ x: r.at[0] - Math.sin(hd) * 220, y: r.at[1] + 220 / 11, z: r.at[2] + Math.cos(hd) * 220, heading: hd, speed: 13 }); P.hold([]); }, [ring, hd], 'on the ring\'s line');
  await t.pause(600);
  const st1 = await seen();
  check(inView(st1) && st1.wide >= 60 && st1.amber.every(Boolean), `on its line: The Narrows' ring in view at (${st1.c.x.toFixed(0)}, ${st1.c.y.toFixed(0)}), ${st1.wide.toFixed(0)} px across, amber on its sides ${st1.amber}`);
  check(named(st1), `its name under it: ${JSON.stringify(st1.name)}, the ring's foot at (${st1.foot.x.toFixed(0)}, ${st1.foot.y.toFixed(0)})`);
  // the menu card over the flight: the names are words on the page and go under it; the rings are the world's and stay
  const namesUp = () => t.eval(() => [...document.querySelectorAll('#lk-gstart .r')].filter((r) => !r.hidden).length, null, 'the names shown');
  await t.page.keyboard.press('Escape'); await t.pause(800);
  const under = { card: await t.eval(() => document.getElementById('lk-load').dataset.state, null, 'the card'), names: await namesUp(), s: await G(t) };
  check(under.card === 'menu' && under.names === 0 && under.s.gates.starts === 3, `the menu card up: no name on the page, the rings still drawn (${under.card}, ${under.names} names, ${under.s.gates.starts} rings)`);
  await t.page.keyboard.press('Escape'); await t.pause(400);
  await t.eval(([r, hd]) => { const P = window.__velia.played.get('glider'); P.place({ x: r.at[0] - Math.sin(hd) * 160, y: r.at[1] + 160 / 11, z: r.at[2] + Math.cos(hd) * 160, heading: hd, speed: 13 }); P.hold([]); }, [ring, hd], 'on the ring\'s line again');
  await t.pause(300);
  check(named(await seen()), 'the card gone: the name back under its ring');
  // through the ring: the course at once, no veil, no move
  const veil = () => t.eval(() => window.__velia.sea?.hooks?.dark?.() ?? false, null, 'the veil');
  let before = (await G(t)).craft;
  await t.until(() => { const s = window.__velia.played.get('glider').stats(); if (!s.course) { window.__last = s.craft; window.__hour = s.hour; } return !!s.course; }, null, { what: 'through the ring', within: 20, step: 1 / 30 });
  before = await t.eval(() => window.__last, null, 'the craft before the ring') ?? before;
  await t.eval(() => window.__velia.played.get('glider').autopilot(true), null, 'the pilot\'s hands for the course');
  const j = await G(t), hourAt = await t.eval(() => window.__hour, null, 'the hour before the ring');
  check(j.course.id === 'narrows' && j.course.state === 'countdown' && j.course.next === ring.join && j.course.joined, `hands off through the ring: The Narrows' countdown, gate ${j.course.next + 1} next`);
  const un = [Math.sin(hd), -Math.cos(hd)], along = (before.x - ring.at[0]) * un[0] + (before.z - ring.at[2]) * un[1];
  const miss = Math.hypot(before.x - along * un[0] - ring.at[0], before.y - ring.at[1], before.z - along * un[1] - ring.at[2]);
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
  const saved = await t.eval(() => { const s = JSON.parse(localStorage.getItem('lakeshore.settings.v1') ?? '{}'); return { best: s.gliderBests?.['narrows:hang'], pick: s.gliderCourse ?? '' }; }, null, 'the settings');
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
  // the sailplane: no ring (none of the bay's courses allows it)
  await t.eval(() => { const P = window.__velia.played.get('glider'); P.autopilot(false); P.again('sailplane'); }, null, 'the sailplane launched');
  await t.until(() => { const s = window.__velia.played.get('glider').stats(); return s.craftId === 'sailplane' && s.state !== 'launch'; }, null, { what: 'the sailplane', within: 20, step: 0.25, alsoWall: true });
  await t.sailFor(0.5);
  const sp = await G(t);
  check(sp.starts.length === 0 && sp.gates.starts === 0, `the sailplane: no start ring (${sp.starts}; drawn ${sp.gates.starts})`);
  // back to the boat with a name on the page: none left over the sailing view
  await t.eval(() => window.__velia.played.get('glider').again('hang'), null, 'the hang glider launched');
  await t.until(() => { const s = window.__velia.played.get('glider').stats(); return s.craftId === 'hang' && s.state === 'stand'; }, null,
    { what: 'the hang glider on the ramp', within: 20, step: 0.25, alsoWall: true });
  // Tea time from its ring, down on the rock, then Next: the ramp the flight began from, The Narrows' name ahead
  const r0 = await G(t);
  await t.eval(() => { const P = window.__velia.played.get('glider'); P.runNow(); P.autopilot(true, 'tea-time'); }, null, 'the run, the pilot to Tea time\'s ring');
  const reached = await h.maybe(t.until(() => { const s = window.__velia.played.get('glider').stats(); return s.course?.id === 'tea-time' || s.state === 'crash'; }, null,
    { what: 'Tea time\'s ring', within: 40, step: 0.25 }), 'the pilot to Tea time\'s ring');
  const tj = await G(t);
  check(!!reached && tj.course?.id === 'tea-time' && tj.state === 'aloft',
    `the scripted pilot flies from the ramp through Tea time's ring within 40 s (${tj.course?.id ?? tj.state} after ${tj.tFlight} s at ${JSON.stringify(tj.craft)})`);
  await t.until(() => window.__velia.played.get('glider').stats().course?.state === 'end', null, { what: 'Tea time\'s landing', within: 150, step: 0.5 });
  await t.until(() => document.getElementById('lk-end')?.dataset.on != null, null, { what: 'Tea time\'s end card', within: 6, step: 1 / 30, alsoWall: true });
  const te = await G(t);
  check(te.state !== 'aloft' && te.state !== 'flare' && Math.abs(te.hour - 9) < 0.5,
    `Tea time ended on the ground in its morning (${te.state}, ${te.course.ended}, ${te.course.result} points, ${te.hour} h, at ${JSON.stringify(te.craft)} after ${te.tFlight} s)`);
  await t.eval(() => window.__velia.played.get('glider').autopilot(false), null, 'hands off');
  await t.page.click('#lk-end [data-other=next]');
  await t.until(() => { const s = window.__velia.played.get('glider').stats(); return s.state === 'stand' && !s.course; }, null, { what: 'standing on a ramp after Next', within: 20, step: 0.25, alsoWall: true });
  await t.pause(1500);
  const nx = await seen();
  check(r0.launch.ramp === 'north' && nx.s.launch.ramp === r0.launch.ramp && nx.s.hour >= r0.hour && nx.s.hour - r0.hour < 0.3,
    `Next from the ground: the ramp the flight began from, at its hour (the afternoon's clock ran on to the ring; ${nx.s.launch.ramp} at ${nx.s.hour} h; ${r0.launch.ramp} at ${r0.hour} h then)`);
  check(nx.s.starts.length === 3, `the bay's three rings back (${nx.s.starts})`);
  // on The Narrows' line again (its name shown), then back to the boat
  await t.eval(() => window.__velia.played.get('glider').runNow(), null, 'the run');
  await t.until(() => window.__velia.played.get('glider').stats().state === 'aloft', null, { what: 'off the lip', within: 4, step: 1 / 30 });
  await t.eval(([r, hd]) => { const P = window.__velia.played.get('glider'); P.place({ x: r.at[0] - Math.sin(hd) * 160, y: r.at[1] + 160 / 11, z: r.at[2] + Math.cos(hd) * 160, heading: hd, speed: 13 }); P.hold([]); }, [ring, hd], 'on the ring\'s line');
  await t.pause(600);
  const onRamp = await namesUp();
  await t.eval(() => window.__velia.played.get('glider').back(), null, 'back to the boat');
  await t.pause(1500);
  const boat = { names: await namesUp(), play: await t.eval(() => document.documentElement.hasAttribute('data-glider-play'), null, 'the glider\'s mark') };
  check(onRamp >= 1 && !boat.play && boat.names === 0, `back to the boat: ${onRamp} name(s) in flight, none over the sailing view (${JSON.stringify(boat)})`);
  check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
  await t.close();
} catch (e) {
  check(false, `the run stopped: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
