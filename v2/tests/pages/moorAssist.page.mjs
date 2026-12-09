// The crew's MOOR in real play (v2/sim/seaCrew.js, v2/sim/moorAssist.js), on the live Sail page, on the test clock (lib/harness.mjs):
//   - Zephyr Cove's buoy field (the moored fleet's empty balls, laid live in the world's ball registry): sailing at 3 m/s, 30 m from a
//     free ball, no MOOR lamp asks for a press and the crew's module is not loaded; M loads it, MOOR lights while the crew drops the
//     sails, slows her and picks the ball up; moored, MOOR lit; M again lets go
//     while they bring her in the figure aboard stands forward in the footwell, looking at the ball (render/boat/crew.js WATCH)
//   - about 390 m off the field M names the nearest free ball by distance and bearing; in the open lake far from any, "No free ball in sight"
//   - Lakeside Marina: slow by a pier, MOOR (the switch) has the crew lay her alongside and make the lines fast
//   - a phone (844 × 390, touch): the flat controls' MOOR pill is always there, as the anchor's; a tap on it by the field moors her, the
//     pill lit while the crew brings her in and while moored
// --shots <dir>: the skipper's line on a far press, the boat moored at Zephyr Cove from a sailing-speed press, the phone's controls.
// Run by `npm run test:pages:v2 -- moorAssist`, or node v2/tests/pages/moorAssist.page.mjs --base http://127.0.0.1:<port> [--shots <dir>]
import { harness } from './lib/harness.mjs';

const argv = process.argv.slice(2);
const SHOTS = argv.includes('--shots') ? argv[argv.indexOf('--shots') + 1] : null;
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const PHONE = { isMobile: true, hasTouch: true, deviceScaleFactor: 2, userAgent: UA };
// a free ball in Zephyr Cove's field (v2/assets/towns/moored.json, an empty ball) and a start 28 m south of it, heading for it; a start
// about 390 m west of the field (in sight, out of the crew's reach)
const ZEPHYR = 'start=12904,-6056&heading=0&windspeed=3&winddir=200', OFF_ZEPHYR = 'start=12500,-6100&heading=90&windspeed=3&winddir=200';
const h = await harness();
const check = h.check;
const NO_LOG = () => { try { localStorage.removeItem('lakeshore.logbook.v1'); } catch { /* blocked */ } };

const open = (q, { phone = false } = {}) => h.boot({
  viewport: phone ? [844, 390] : [1280, 720], context: phone ? PHONE : {}, init: [[NO_LOG]],
  query: `${q}&mode=sail&hour=13&seed=1&noload=1&chatter=0&kayaks=0`,
  ready: phone ? () => !!(window.__velia.sea && window.__velia.m4?.ui?.flat?.shown && window.__velia.boat?.sim?.t > 1)
    : () => !!(window.__velia.sea && window.__velia.m4?.ui?.station?.cockpit && window.__velia.boat?.sim?.t > 1),
  warm: 1.5,
});
const line = (t) => t.eval(() => window.__velia.m4.ui.hint.el?.textContent ?? '', null, 'the skipper\'s line');
const setSpeed = async (t, u) => { await t.eval((x) => { const s = window.__velia.boat.sim.phys.state; Object.assign(s, { u: x, v: 0, yawRate: 0 }); }, u, `her speed ${u} m/s`); await t.wait(200); };
const crewLoaded = (t) => t.eval(() => performance.getEntriesByType('resource').some((e) => /seaCrew/.test(e.name)) || !!window.__velia.sea.crew, null, 'the crew\'s module');
const moorState = (t) => t.eval(() => ({ st: window.__velia.sea.moorAssist?.state, why: window.__velia.sea.moorAssist?.why, gap: window.__velia.sea.tackle.state.pierGap }), null, 'the assist');

try {
  // ---- Zephyr Cove: no lamp, no module while she sails; M from sailing speed, moored, M lets go ----
  {
    const t = await open(ZEPHYR);
    await setSpeed(t, 3);
    const near = await t.eval(() => { const V = window.__velia, s = V.boat.sim.phys.state, n = V.sea.balls.nearest(...V.sea.tackle.bow(s), 60); return { d: n?.d ?? null, fleet: !!n?.ball?.fleet, sog: s.sog, balls: V.sea.balls.size }; }, null, 'the nearest ball');
    check(near.fleet && near.d < 40 && near.sog > 1.6, `Zephyr Cove: a free fleet ball 40 m off at sailing speed (${JSON.stringify(near)})`);
    check(await t.eval(() => !window.__velia.m4.ui.cockpitStates?.().cue.moor, null, 'the cue'), 'no MOOR lamp asks for a press');
    check(!(await crewLoaded(t)), 'the crew\'s module is not loaded while she sails');
    await t.page.keyboard.press('KeyM');
    check(!!(await h.maybe(t.until(() => !!window.__velia.sea.moorAssist?.running, null, { what: 'the crew at work', within: 4, timeout: 60000 }), 'the crew at work')), `M: the crew brings her in (${await line(t)})`);
    check(await crewLoaded(t), 'the crew\'s module loaded on the press');
    check(await t.eval(() => window.__velia.m4.ui.cockpitStates?.().toggles.moor === true, null, 'MOOR lit'), 'MOOR lit while the crew brings her in');
    check(!!(await h.maybe(t.until(() => window.__velia.stats().crew?.at === 'watch0', null, { what: 'her lookout', within: 30 }), 'her lookout')), `her crew stands forward in the footwell, looking at the ball (${await t.eval(() => window.__velia.stats().crew?.at ?? null, null, 'her place')})`);
    check(!!(await h.maybe(t.until(() => window.__velia.sea.state.mode === 'moored', null, { what: 'moored', within: 150 }), 'moored')), `…slows her and picks up the ball (${JSON.stringify(await moorState(t))})`);
    check(!!(await h.maybe(t.until(() => window.__velia.m4.ui.cockpitStates?.().toggles.moor === true, null, { what: 'MOOR lit', within: 3 }), 'MOOR lit')), 'MOOR lit: moored');
    if (SHOTS) {   // lying to the ball: the view swung round to her bow to see the pennant, the cockpit up (a mouse move) with MOOR lit
      await t.wait(8000);
      const m = t.page.mouse;
      await m.move(640, 300); await m.down(); await m.move(980, 330, { steps: 20 }); await m.up();
      await t.pause(1500); await m.move(700, 600, { steps: 5 }); await t.pause(800);
      await t.page.screenshot({ path: `${SHOTS}/moor-zephyr-moored.png` });
    }
    await t.page.keyboard.press('KeyM');
    check(!!(await h.maybe(t.until(() => window.__velia.sea.state.mode === 'free', null, { what: 'let go', within: 3 }), 'let go')), 'M again: let go');
    check(t.errors.length === 0, `no page errors (${t.errors.slice(0, 2).join(' | ')})`);
    await t.close();
  }
  // ---- a far press names the nearest free ball; none in sight says so ----
  {
    const t = await open(OFF_ZEPHYR);
    await setSpeed(t, 3);
    await t.page.keyboard.press('KeyM');
    check(!!(await h.maybe(t.until(() => /^Nearest free ball \d+ m (ahead|astern|to (port|starboard)|off the (port|starboard) (bow|quarter)): .+, then Moor again$/.test(window.__velia.m4.ui.hint.el?.textContent ?? ''), null, { what: 'the far line', within: 5, timeout: 60000 }), 'the far line')), `far: the skipper names the nearest free ball (${await line(t)})`);
    check(await t.eval(() => window.__velia.sea.state.mode === 'free' && !window.__velia.sea.moorAssist?.running, null, 'she is free'), 'nothing moves her: the crew stands by');
    if (SHOTS) { await t.page.mouse.move(700, 600, { steps: 5 }); await t.pause(500); await t.page.screenshot({ path: `${SHOTS}/moor-far-line.png` }); }
    check(t.errors.length === 0, `no page errors (${t.errors.slice(0, 2).join(' | ')})`);
    await t.close();
    const o = await open('start=6000,-14000&heading=0&windspeed=3&winddir=200');   // mid-lake, kilometres from any ball
    await o.page.keyboard.press('KeyM');
    check(!!(await h.maybe(o.until(() => /No free ball in sight/.test(window.__velia.m4.ui.hint.el?.textContent ?? ''), null, { what: 'none in sight', within: 5, timeout: 60000 }), 'none in sight')), `open lake: "No free ball in sight" (${await line(o)})`);
    check(o.errors.length === 0, `no page errors (${o.errors.slice(0, 2).join(' | ')})`);
    await o.close();
  }
  // ---- Lakeside Marina: alongside a pier with the MOOR switch ----
  {
    const t = await open('start=12880,-620&heading=340&windspeed=3&winddir=160');
    // a clear pier side near the marina: candidate spots off each pier (6 to 12 m off, at either end, heading along it, in 2.5 m of water or
    // more); each placed, a few frames run (the tackle's pier gap), then the assist's dry run
    const cands = await t.eval(() => {
      const V = window.__velia, tk = V.sea.tackle, s = V.boat.sim.phys.state, H = (x, z) => V.terrain.field.height(x, z), out = [];
      for (const p of tk.piersNear(s.x, s.z, 400, [])) {
        if (p.kind === 'breakwater' || p.kind === 'gangway') continue;
        const ex = p.b[0] - p.a[0], ez = p.b[1] - p.a[1], L = Math.hypot(ex, ez); if (L < 20) continue;
        const ux = ex / L, uz = ez / L;
        for (const side of [1, -1]) for (const off of [6, 10]) for (const sgn of [1, -1]) {
          const nx = -uz * side, nz = ux * side, a0 = sgn > 0 ? 3 : L - 3, x = p.a[0] + ux * a0 + nx * (p.half + off), z = p.a[1] + uz * a0 + nz * (p.half + off);
          if (H(x, z) < -2.5) out.push({ x, z, heading: Math.atan2(ux * sgn, -uz * sgn), kind: p.kind, L: Math.round(L) });
        }
      }
      return out;
    }, null, 'the pier spots');
    // each candidate: a press (the crew's look); the one where the crew comes alongside is the spot (pressed again: they let it be)
    let spot = null;
    const place = (q) => t.eval((p) => { const s = window.__velia.boat.sim.phys.state; Object.assign(s, { x: p.x, z: p.z, heading: p.heading, u: 0.3, v: 0, yawRate: 0 }); }, q, 'placed');
    for (const c of cands.slice(0, 40)) {
      await place(c); await t.wait(150); await place(c);
      await t.eval(() => window.__velia.sea.actions.lines(), null, 'MOOR');
      await t.wait(300);
      const k = await t.eval(() => { const A = window.__velia.sea.moorAssist, ok = !!A?.running && A.kind === 'pier'; if (A?.running) window.__velia.sea.actions.lines(); return ok; }, null, 'the assist\'s dry run');
      if (k) { spot = c; await place(c); break; }
    }
    check(!!spot, `beside a Lakeside pier (${JSON.stringify(spot)})`);
    if (spot) {
      await t.wait(300);
      await t.eval(() => document.querySelector('.lk-cp .c[data-id=moor]').click(), null, 'the MOOR switch');
      check(!!(await h.maybe(t.until(() => !!window.__velia.sea.moorAssist?.running || window.__velia.sea.state.mode === 'docked', null, { what: 'alongside', within: 2 }), 'alongside')), `the MOOR switch: the crew brings her alongside (${await line(t)})`);
      check(!!(await h.maybe(t.until(() => window.__velia.sea.state.mode === 'docked', null, { what: 'docked', within: 120 }), 'docked')), `…and makes the lines fast (${JSON.stringify(await moorState(t))})`);
    }
    check(t.errors.length === 0, `no page errors (${t.errors.slice(0, 2).join(' | ')})`);
    await t.close();
  }
  // ---- a phone: the MOOR pill always there ----
  {
    const far = await open('start=1200,-1050&heading=251&windspeed=3&winddir=160', { phone: true });
    await setSpeed(far, 0.4); await far.wait(800);
    check(await far.eval(() => getComputedStyle(document.querySelector('.lk-flat .moor')).display !== 'none', null, 'the pill'), 'phone, far from any ball: the MOOR pill is there, as the anchor\'s');
    await far.close();
    const t = await open(ZEPHYR, { phone: true });
    await setSpeed(t, 3);
    check(!!(await h.maybe(t.until(() => { const b = document.querySelector('.lk-flat .moor'); if (!b || getComputedStyle(b).display === 'none') return false; const r = b.getBoundingClientRect(); return r.width >= 44 && r.height >= 44 && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === b; }, null, { what: 'the pill', within: 5, alsoWall: true }), 'the pill')), 'phone, by a ball: the MOOR pill, at least 44 px, and the finger reaches it');
    if (SHOTS) { await t.pause(600); await t.page.screenshot({ path: `${SHOTS}/moor-phone-controls.png` }); }
    const r = await t.eval(() => { const q = document.querySelector('.lk-flat .moor').getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 }; }, null, 'the pill\'s place');
    await t.page.touchscreen.tap(r.x, r.y);
    check(!!(await h.maybe(t.until(() => !!window.__velia.sea.moorAssist?.running || window.__velia.sea.state.mode === 'moored', null, { what: 'the crew at work', within: 4, timeout: 60000 }), 'the crew at work')), 'a tap: the crew brings her in');
    check(!!(await h.maybe(t.until(() => !window.__velia.sea.moorAssist?.running || document.querySelector('.lk-flat .moor').classList.contains('lit'), null, { what: 'the pill lit', within: 1, alsoWall: true }), 'the pill lit')), 'the pill lit while the crew brings her in');
    check(!!(await h.maybe(t.until(() => window.__velia.sea.state.mode === 'moored', null, { what: 'moored', within: 150 }), 'moored')), '…moored');
    check(!!(await h.maybe(t.until(() => document.querySelector('.lk-flat .moor').classList.contains('lit'), null, { what: 'the pill lit', within: 1, alsoWall: true }), 'the pill lit')), 'the pill lit while moored (a tap lets go)');
    check(t.errors.length === 0, `no page errors (${t.errors.slice(0, 2).join(' | ')})`);
    await t.close();
  }
} finally {
  await h.done();
}
