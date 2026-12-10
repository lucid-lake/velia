// Playing as Tessie on an iPad (its UA, a finger only) at 1180 x 820 and 1024 x 768, at its Battery level (L2):
//   in from the activity switch (her water placed off the boat): the eye behind her at once, never a chase across the gap
//   every control on screen and a finger's target: the top bar, the H tab, Bite, Up, Down, the five slots; each one's centre hits it
//   the level badge and the slots clear of the stick's zone and of Bite, Up and Down
//   a tap on Down dives her to 6 m and the eye goes under: by day the outline aid goes (she is in plain view); at night it stays
// The frame's CPU time is reported (budget), not gated.
// Run by `npm run test:pages:v2 -- tessieTablet`, or node v2/tests/pages/tessieTablet.page.mjs --base http://127.0.0.1:<port>
import { harness } from './lib/harness.mjs';

const IPAD = 'Mozilla/5.0 (iPad; CPU OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
const Q = 'mode=sail&seed=1&wind=3&noload=1&attract=0&fv=1&once=0&hm=0&chatter=0&stage=off&cinema=0&tessie=now&mute=1&birth=fannette';
const h = await harness();
const { check } = h;

// her head and the eye, on the ground (m)
const EYE = () => { const s = window.__velia.tessie.sim.state.spine, e = window.__velia.camera.eye; return Math.hypot(e[0] - s[0], e[2] - s[2]); };
const GHOST = () => !document.querySelector('#lk-tplay .tp-ghost')?.hasAttribute('hidden');
const UNDER = () => { const s = window.__velia.tessiePlay?.stats(); return s?.under?.medium === 'water' && s.ctl.nose > 2.5; };

async function asTessie(size, hour) {
  const t = await h.boot({ viewport: size, query: `${Q}&hour=${hour}`, person: true, context: { isMobile: true, hasTouch: true, userAgent: IPAD },
    ready: () => !!window.__velia?.ready && !!window.__velia.tessie?.render?.ready });
  await t.eval(() => { const hm = window.__velia.m4?.front?.home; if (hm?.isOpen) hm.close(); }, null, 'the home card closed');
  const went = await t.eval(async () => window.__velia.activities.enter('tessie', { entry: 'menu' }), null, 'in from the activity switch', { ms: 120000 });
  await t.until(() => window.__velia.tessiePlay?.as === 'tessie', null, { what: 'played as Tessie', within: 5, timeout: 120000 });
  return { t, went };
}
// a tap on Down: a dive to 6 m; then the eye under the water with her
async function dive(t) {
  const at = await t.eval(() => { const r = document.querySelector('#lk-tplay .tp-dn').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, null, 'Down\'s centre');
  await t.page.touchscreen.tap(at[0], at[1]);
  await t.until(UNDER, null, { what: 'her nose past 2.5 m and the eye under the water', within: 12 });
  await t.wait(500);
}

try {
  for (const size of [[1180, 820], [1024, 768]]) {
    const name = `iPad ${size[0]}x${size[1]}`;
    const { t, went } = await asTessie(size, 13);
    const st = await t.eval(() => { const de = document.documentElement; return { form: de.dataset.form, input: de.dataset.input, level: window.__velia.quality.state.level }; }, null, 'the profile');
    check(st.form === 'tablet' && st.input === 'touch' && st.level === 2 && went?.ok, `${name}: a finger-only tablet at Battery, played as Tessie (${JSON.stringify({ ...st, went })})`);
    await t.wait(100);   // three frames: her first steps
    const d0 = await t.eval(EYE, null, 'the eye from her head');
    await t.wait(500);
    const d1 = await t.eval(EYE, null, 'the eye from her head');
    check(d0 < 25 && d1 < 25, `${name}: the eye behind her at once (${d0.toFixed(1)} m after three frames, ${d1.toFixed(1)} m 0.5 s on)`);
    // every control: on screen, a finger's size, its centre hits it
    const ctl = await t.eval(() => {
      const W = innerWidth, H = innerHeight, out = [];
      const sel = ['button.mn', 'button.xt', 'button.lk-help-tab', '#lk-tplay .tp-lunge', '#lk-tplay .tp-up', '#lk-tplay .tp-dn', '#lk-tplay .tp-skills .tp-slot'];
      for (const s of sel) for (const el of document.querySelectorAll(s)) {
        if (!el.getClientRects().length) continue;
        const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        out.push({ s, t: el.textContent.trim().slice(0, 12), on: r.left >= 0 && r.top >= 0 && r.right <= W && r.bottom <= H, w: Math.round(r.width), h: Math.round(r.height), hit: !!hit && (hit === el || el.contains(hit)) });
      }
      return out;
    }, null, 'the controls');
    const big = (c) => c.s.startsWith('#lk-tplay') ? c.w >= 56 && c.h >= 56 : c.h >= 32;
    check(ctl.length >= 12 && ctl.every((c) => c.on && c.hit && big(c)), `${name}: ${ctl.length} controls on screen, each a finger's target that its centre hits (${JSON.stringify(ctl.filter((c) => !(c.on && c.hit && big(c))))})`);
    // the level badge and the slots: clear of the stick's zone and of the buttons
    const lay = await t.eval(() => { const r = (s) => document.querySelector(s).getBoundingClientRect();
      const zone = r('#lk-tplay .tp-zone'), lv = r('#lk-tplay .tp-lv'), row = r('#lk-tplay .tp-skills'), up = r('#lk-tplay .tp-up'), dn = r('#lk-tplay .tp-dn');
      return { zoneR: Math.round(zone.right), lvL: Math.round(lv.left), rowR: Math.round(row.right), btnL: Math.round(Math.min(up.left, dn.left)) }; }, null, 'the bottom row');
    check(lay.lvL >= lay.zoneR && lay.rowR + 12 <= lay.btnL, `${name}: the badge past the stick's zone and the slots 12 px or more short of Up and Down (${JSON.stringify(lay)})`);
    // a tap on Down: under the water by day the aid goes
    await dive(t);
    check(!(await t.eval(GHOST, null, 'the outline aid')), `${name}: under the water by day, no outline aid (she is in plain view)`);
    const fs = await t.frameStats();
    h.budget(fs.cpuP95, 1000 / 30, `${name}: the frame's CPU p95 over ${fs.frames} frames`);
    check(t.errors.length === 0, `${name}: no page errors (${t.errors.slice(0, 2).join(' | ')})`);
    await t.close();
  }
  // at night the water is too dark to see her in: under it the aid stays on
  {
    const { t } = await asTessie([1180, 820], 22);
    await dive(t);
    check(await t.eval(GHOST, null, 'the outline aid'), 'iPad 1180x820 at 22:00: under the water at night, her outline aid on');
    check(t.errors.length === 0, `night: no page errors (${t.errors.slice(0, 2).join(' | ')})`);
    await t.close();
  }
} catch (e) {
  check(false, `run: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
