// The glider's crash on the real page (live, not a capture), at Zephyr Cove:
//   crowns     the forest's trees read back for the crowns a wing meets; at a tall tree's stem the surface is its drawn top (within 3 m)
//   the pines  a low pass at W full into a stand: the crash, the wind cut, the replay from a tripod clear of the surface and beside the
//              line (not high over it), the word across the screen on one line (the longest word too, at 1280 and 390 px wide); the open
//              keys panel steps aside from the contact until the card goes; a key skips the replay; the card: the word, one line, one
//              tip, Try again (focused), Launch, Menu, the keys panel still aside (the card stands where it hangs), back once aloft
//   R          aloft within 0.6 s, back on the line, the hands live; Space on the card's Try again and the pad's A do the same
//   Reduce Motion  no replay: a plain cut to the still tripod with the word, then the card
// Each case runs on the test clock (v2/tests/pages/lib/harness.mjs): the times above are test time, gated always; the wall time of each
// is reported with budget() (gated only --strict).
// Run by `npm run test:pages:v2 -- gliderCrash` (LAKESHORE_BASE set), or node v2/tests/pages/gliderCrash.page.mjs --base http://127.0.0.1:<port>
import { harness, SEEN } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const PAD = () => {
  const pad = { axes: [0, 0, 0, 0], down: new Set() };
  window.__pad = pad;
  navigator.getGamepads = () => [{ id: 'test pad', index: 0, connected: true, mapping: 'standard', timestamp: performance.now(), axes: [...pad.axes],
    buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pad.down.has(i), value: pad.down.has(i) ? 1 : 0 })) }];
};
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=zephyr-cove';
const G = (t) => t.eval(() => window.__velia.played.get('glider').stats(), null, 'the glider\'s stats');
const helpShown = (t) => t.eval(() => !!document.getElementById('lk-help')?.checkVisibility(), null, 'the keys panel');
// the home card, Glider on its ledger, Go: aloft at Zephyr Cove with the forest's trees read
async function open({ reduced = false } = {}) {
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, settings: { ...SEEN, glider: 'hang' }, init: [[PAD]],
    context: { reducedMotion: reduced ? 'reduce' : 'no-preference' }, ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); return g?.state === 'aloft' && g.trees > 0; }, null,
    { what: 'aloft at Zephyr Cove', within: 60, timeout: 180000, step: 0.25, alsoWall: true });
  await h.maybe(t.page.locator('canvas').first().click({ position: { x: 640, y: 360 } }), 'a click on the canvas (the keys\' focus)');
  return t;
}
// a pass at W full from 160 m out into a stand whose crowns stand 22 m or more, 5 m under their top: → the place
const intoPines = (t) => t.eval(() => {
  const G = window.__velia.played.get('glider'), h = (x, z) => window.__velia.terrain.field.height(x, z), s = (x, z) => G.surface(x, z), c0 = G.stats().craft;
  const clear = (x, z, dx, dz, len, y) => { for (let d = 0; d < len; d += 5) if (s(x + dx * d, z + dz * d) > y - 4) return false; return true; };
  for (let r = 150; r < 3000; r += 60) for (let a = 0; a < 6.28; a += 0.15) {
    const x = c0.x + r * Math.cos(a), z = c0.z + r * Math.sin(a), top = s(x, z), g = h(x, z);
    if (g < 5 || top - g < 22) continue;
    for (let b = 0; b < 6.28; b += 0.4) { const dx = Math.cos(b), dz = Math.sin(b), y = top - 5; if (!clear(x - dx * 160, z - dz * 160, dx, dz, 140, y)) continue;
      const p = { x: x - dx * 160, y: y + 1, z: z - dz * 160, heading: Math.atan2(dx, -dz) };
      G.place(p); G.hold(['KeyW']); return p; }
  }
  return null;
}, null, 'a stand of pines');
// the contact, found frame by frame (a step of 1/30 s: the keys panel's step aside is read from the contact on)
const crashed = (t, what) => t.until(() => window.__velia.played.get('glider').stats().state === 'crash', null, { what, within: 30, step: 1 / 30 });
// the card up within `within` s of test time (its fade runs on display frames: each step waits its wall time too)
const cardOn = async (t, what, within) => !!await h.maybe(t.until(() => document.getElementById('lk-end')?.dataset.on != null, null, { what, within, step: 1 / 30, alsoWall: true }), what);
// press(), then aloft within `within` s of test time: whether it came, and the wall time (reported)
const aloftIn = async (t, what, press, within) => {
  const t0 = Date.now();
  await press();
  const ok = !!await h.maybe(t.until(() => window.__velia.played.get('glider').stats().state === 'aloft', null, { what, within, step: 1 / 30, alsoWall: true }), what);
  h.budget(Date.now() - t0, within * 1000, `${what} (wall)`);
  return ok;
};

try {
  {
    const t = await open();
    // the crowns: the forest's own records, a tall tree's drawn top at its stem
    const crowns = await t.eval(async () => {
      const G = window.__velia.played.get('glider'), c0 = G.stats().craft, r = await window.__velia.forest.readTrees(), f = new Float32Array(r.buffer), out = [];
      for (let q = 0; q < r.length / 4 && out.length < 60; q++) {
        const bits = r[4 * q + 3], h = (bits & 1023) / 10, layer = (bits >>> 18) & 15;
        if (!((bits >>> 23) & 1) || (bits >>> 22) & 1 || layer === 5 || h < 14 || Math.hypot(f[4 * q] - c0.x, f[4 * q + 1] - c0.z) > 2500) continue;
        out.push(G.surface(f[4 * q], f[4 * q + 1]) - (f[4 * q + 2] + h - (0.25 + 0.015 * h)));
      }
      return { n: G.stats().trees, d: out };
    }, null, 'the crowns');
    const within = crowns.d.filter((d) => d >= -0.05 && d <= 3).length;
    check(crowns.n > 10000 && crowns.d.length >= 30 && within / crowns.d.length >= 0.8, `the crowns from the forest's ${crowns.n} records: ${within} of ${crowns.d.length} tall stems within 3 m of their drawn top`);
    // into the pines, the keys panel open (it stays as the player left it)
    if (!(await helpShown(t))) { await t.page.keyboard.press('h'); await t.pause(100); }
    check(await helpShown(t), 'the keys panel open before the crash');
    const p = await intoPines(t);
    check(!!p, `a stand found (${JSON.stringify(p)})`);
    await crashed(t, 'the pines: the contact');
    let s = await G(t);
    check(s.end.cause === 'trees' && s.end.kind === 'trees' && s.sound.cut === 1 && s.crash.word === 'In the pines', `in the pines: the crash, the wind cut (${JSON.stringify({ cause: s.end.cause, cut: s.sound.cut, word: s.crash.word })})`);
    const aside = !!await h.maybe(t.until(() => !document.getElementById('lk-help')?.checkVisibility(), null,
      { what: 'the keys panel aside', within: 0.3, step: 1 / 30, alsoWall: true }), 'the keys panel aside');
    check(aside, 'the keys panel steps aside at the contact');
    await t.until(() => window.__velia.played.get('glider').stats().crash.phase === 'replay', null, { what: 'the replay', within: 3, step: 1 / 30 });
    await t.pause(1500);
    const rep = await t.eval(() => {
      const G = window.__velia.played.get('glider'), st = G.stats(), c = st.crash, w = document.querySelector('#lk-crashword span');
      return { c, gap: c.tripod[1] - G.surface(c.tripod[0], c.tripod[2]), over: c.tripod[1] - st.end.at.y, word: w?.textContent, on: document.getElementById('lk-crashword')?.dataset.on != null,
        oneLine: w.getBoundingClientRect().height < 1.3 * parseFloat(getComputedStyle(w).fontSize), help: !!document.getElementById('lk-help')?.checkVisibility() }; }, null, 'the replay');
    check(rep.c.phase === 'replay' && rep.gap >= 1 && rep.on && rep.word === 'In the pines' && rep.oneLine,
      `the replay from a tripod ${rep.gap.toFixed(1)} m over the surface, the word across it on one line (${rep.word})`);
    check(rep.over <= 42, `the tripod beside the line, ${rep.over.toFixed(1)} m over the contact (not behind and high)`);
    check(!rep.help, 'the keys panel still aside in the replay');
    // the longest word on one line, inside the screen, at 1280 and at 390 px wide
    for (const w of [1280, 390]) {
      await t.page.setViewportSize({ width: w, height: w === 390 ? 844 : 720 });
      const long = await t.eval(async () => {
        const { createCrashWord } = await import('/ui/crashWord.js'), word = createCrashWord({ doc: document });
        word.show('Sink behind the ridge'); await new Promise((r) => setTimeout(r, 100));
        const sp = word.el.firstChild, r = sp.getBoundingClientRect(), f = parseFloat(getComputedStyle(sp).fontSize); word.el.remove();
        return { h: r.height, f, l: r.left, r: r.right, vw: innerWidth };
      }, null, `${w} px: the longest word`);
      check(long.h < 1.3 * long.f && long.l >= 15 && long.r <= long.vw - 15, `${w} px: "Sink behind the ridge" on one line at ${long.f.toFixed(0)} px (${long.l.toFixed(0)}–${long.r.toFixed(0)} of ${long.vw})`);
    }
    await t.page.setViewportSize({ width: 1280, height: 720 });
    // a key skips the replay (it runs 7.2 s): the card within 2.5 s of test time
    const t0 = Date.now();
    await t.page.keyboard.press('x');
    const skipped = await cardOn(t, 'the card after a key', 2.5);
    const skipMs = Date.now() - t0;
    h.budget(skipMs, 2500, 'a key skips the replay: the card (wall)');
    check(skipped, 'a key skips the replay: the card within 2.5 s');
    await t.pause(800);
    const card = await t.eval(() => ({ t: document.querySelector('#lk-end h2').textContent, ln: document.querySelector('#lk-end .ln').textContent,
      tp: document.querySelector('#lk-end .tp').textContent, b: [...document.querySelectorAll('#lk-end .bt button')].map((b) => b.textContent),
      focus: document.activeElement?.textContent, word: document.getElementById('lk-crashword')?.dataset.on != null }), null, 'the card');
    check(card.t === 'In the pines' && /^You clipped the crowns at \d+ km\/h\.$/.test(card.ln) && /15 m over the crowns/.test(card.tp) && card.b.join() === 'Try again,Launch,Menu' && card.focus === 'Try again' && !card.word,
      `the card: ${JSON.stringify(card)}`);
    check(!(await helpShown(t)), 'the keys panel still aside with the card');
    // R: aloft within 0.6 s, back on the line, the hands live
    const rUp = await aloftIn(t, 'R: aloft', () => t.page.keyboard.press('r'), 0.6);
    s = await G(t);
    const off = Math.hypot(s.craft.x - p.x, s.craft.z - p.z);
    check(rUp && s.state === 'aloft' && off < 60 && s.crash.phase === 'off' && s.sound.cut === 0, `R: aloft within 0.6 s, ${off.toFixed(1)} m from the line's start`);
    await t.eval(() => window.__velia.played.get('glider').hold(['KeyD']), null, 'hold D');
    await t.pause(800);
    s = await G(t);
    check(s.craft.bank > 3, `the hands live at once (bank ${s.craft.bank}°)`);
    check(await helpShown(t), 'the keys panel back once aloft');
    // Space on the focused Try again, then the pad's A
    await t.eval(() => window.__velia.played.get('glider').hold(['KeyW']), null, 'hold W');
    await crashed(t, 'the second contact');
    // the card up and its Try again focused (a crash over 80 km/h into the trees cuts to it at contact; a slower one skips its replay)
    const up = () => document.getElementById('lk-end')?.dataset.on != null;
    await t.until(() => window.__velia.played.get('glider').stats().crash.phase === 'replay' || document.getElementById('lk-end')?.dataset.on != null, null,
      { what: 'the replay or the card', within: 3, step: 1 / 30, alsoWall: true });
    if (!(await t.eval(up, null, 'the card up'))) await t.page.keyboard.press('x');
    const focused = await cardOn(t, 'the second card', 4)
      && !!await h.maybe(t.until(() => !!document.activeElement?.matches?.('#lk-end .again'), null, { what: 'Try again focused', within: 2, step: 1 / 30, alsoWall: true }), 'Try again focused');
    check(focused, 'the card up, its Try again focused');
    const spaceUp = await aloftIn(t, 'Space on Try again: aloft', () => t.page.keyboard.press('Space'), 0.8);
    const after = await t.eval(() => {
      const s = window.__velia.played.get('glider').stats();
      return { state: s.state, phase: s.crash.phase, card: document.getElementById('lk-end')?.dataset.on != null };
    }, null, 'after Space');
    check(spaceUp && after.state === 'aloft', `Space on Try again: aloft within 0.8 s (${JSON.stringify(after)})`);
    await t.eval(() => window.__velia.played.get('glider').hold(['KeyW']), null, 'hold W');
    await crashed(t, 'the third contact');
    await t.pause(700);
    // the pad is read once a frame: A held for 80 ms of frames, then let go; aloft within 0.8 s of the press
    const padUp = await aloftIn(t, 'the pad\'s A: aloft', async () => {
      await t.eval(() => window.__pad.down.add(0), null, 'A down'); await t.pause(80); await t.eval(() => window.__pad.down.delete(0), null, 'A up');
    }, 0.72);
    check(padUp && (await G(t)).state === 'aloft', 'the pad\'s A: aloft within 0.8 s');
    check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
    await t.close();
  }
  {
    const t = await open({ reduced: true });
    const p = await intoPines(t);
    await crashed(t, 'Reduce Motion: the contact');
    const phases = new Set();
    for (let i = 0; i < 30; i++) { phases.add((await G(t)).crash.phase); await t.pause(100); }
    const word = await t.eval(() => document.querySelector('#lk-crashword span')?.textContent, null, 'the word');
    check(!!p && phases.has('still') && !phases.has('replay') && word === 'In the pines', `Reduce Motion: no replay, the still tripod with the word (${[...phases].join(', ')})`);
    check(await cardOn(t, 'Reduce Motion: the card', 4), 'then the card');
    check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
    await t.close();
  }
} catch (e) {
  check(false, `the run stopped: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
