// Playing as Tessie on an iPad (its UA, a finger only) at 1180 x 820 and 1024 x 768, at its Battery level (L2):
//   in from the activity switch (her water placed off the boat): the eye behind her at once, never a chase across the gap
//   every control on screen, its centre hitting it: the top bar, the H tab, Bite, Up, Down, the five slots; her own controls and the
//   H tab a finger's target by the area that takes the tap (44 px or more); the top bar's measured, reported (its bar clips it)
//   the level badge and the slots clear of the stick's zone and of Bite, Up and Down
//   a tap on Down dives her to 6 m and the eye goes under: by day the outline aid goes (she is in plain view); at night it stays,
//   and the fireworks' post (an above-water look) is off while the eye is under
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
        const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const takes = (x, y) => { const e = document.elementFromPoint(x, y); return !!e && (e === el || el.contains(e)); };
        let up = 0, dn = 0, lf = 0, rt = 0;   // the area that takes the tap, walked out from the centre (px)
        while (up < 60 && takes(cx, cy - up - 1)) up++; while (dn < 60 && takes(cx, cy + dn + 1)) dn++;
        while (lf < 200 && takes(cx - lf - 1, cy)) lf++; while (rt < 200 && takes(cx + rt + 1, cy)) rt++;
        out.push({ s, t: el.textContent.trim().slice(0, 12), on: r.left >= 0 && r.top >= 0 && r.right <= W && r.bottom <= H, hit: takes(cx, cy), tw: lf + rt + 1, th: up + dn + 1 });
      }
      return out;
    }, null, 'the controls');
    const bar = (c) => c.s.startsWith('button.mn') || c.s.startsWith('button.xt');
    check(ctl.length >= 12 && ctl.every((c) => c.on && c.hit), `${name}: ${ctl.length} controls on screen, each one's centre hits it (${JSON.stringify(ctl.filter((c) => !(c.on && c.hit)))})`);
    const own = ctl.filter((c) => !bar(c)), small = own.filter((c) => c.tw < 44 || c.th < 44);
    check(own.length >= 9 && !small.length, `${name}: Bite, Up, Down, the slots and the H tab each take a tap over 44 px or more (${JSON.stringify(small)})`);
    const barH = Math.min(...ctl.filter(bar).map((c) => c.th));
    console.log(`  OPEN ${name}: the top bar's buttons take a tap over ${barH} px of height (44 wanted; the bar's island clips their hit area)`);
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
    const POST = () => !!window.__velia.fireworks?.gpu?.stats?.post;
    check(await t.eval(POST, null, 'the fireworks\' post'), 'iPad 1180x820 at 22:00: the show is up, its post on with the eye over the water');
    await dive(t);
    check(await t.eval(GHOST, null, 'the outline aid'), 'iPad 1180x820 at 22:00: under the water at night, her outline aid on');
    check(!(await t.eval(POST, null, 'the fireworks\' post')), 'iPad 1180x820 at 22:00: with the eye under the water the fireworks\' post is off (no burst halo painted on the lake\'s underside)');
    check(t.errors.length === 0, `night: no page errors (${t.errors.slice(0, 2).join(' | ')})`);
    await t.close();
  }
} catch (e) {
  check(false, `run: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
