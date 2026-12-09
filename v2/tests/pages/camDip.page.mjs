// The camera pick's dip cut on the real v2 page and the test clock (v2/ui/camDip.js, v2/ui/views.js, v2/cruise/index.js):
//   Sail: C (Chase → Helm → Action → Chase) and the camera menu's pick never fly the eye: the dip layer (the sunrise veil's twin, under the bar)
//   darkens over about 0.15 s, the eye jumps once on a fully dark frame and holds still against the boat after it, and the
//   veil clears over about 0.25 s; two presses in one frame make one dip and one jump, to the second pick; the top bar stays
//   above the veil; with no pick the veil is never written; a pick under a sunrise or birthplace fade leaves that veil alone
//   Cruise: the bar's camera pick (C) dips and cuts the same way
// Run by `npm run test:pages:v2 -- camDip`, or node v2/tests/pages/camDip.page.mjs --base http://127.0.0.1:<port>
import { harness } from './lib/harness.mjs';

const h = await harness();
const QUERY = 'hour=18.75&seed=1&attract=0&arrival=0&kayaks=0&birth=fannette&noload=1&once=0&chatter=0&music=0';
const FRAME = 1 / 30;   // the test clock's frame

// a recorder on the frame's camera call (Sail: m4.camera; Cruise: m4.overlay): the eye relative to the boat, the veil's opacity
// as painted, the camera on screen
const RECORD = (which) => {
  const V = window.__velia, m4 = V.m4, own = m4[which].bind(m4);
  const veil = document.querySelector('body > div[data-veil="dip"]');
  window.__dipVeil = veil ?? null;
  window.__dipLog = [];
  window.__dipWrites = 0;
  if (veil) new MutationObserver(() => { window.__dipWrites++; }).observe(veil, { attributes: true, attributeFilter: ['style'] });
  m4[which] = (dt, p) => {
    const out = own(dt, p), s = V.boat.sim.state;
    window.__dipLog.push({ eye: [out.pos[0] - s.x, out.pos[1], out.pos[2] - s.z], op: veil ? parseFloat(veil.style.opacity || '0') : null,
      shown: m4.views?.shown ?? null, choice: V.cruise?.c?.on ? V.cruise.c.stats().cam : null });
    return out;
  };
  return !!veil;
};
const take = (t) => t.eval(() => { const l = window.__dipLog; window.__dipLog = []; return l; }, null, 'the frames');
const step = (a, b) => Math.hypot(a.eye[0] - b.eye[0], a.eye[1] - b.eye[1], a.eye[2] - b.eye[2]);
// one pick's frames: the jumps (an eye step relative to the boat over 1 m), the veil's ramp out and in
function judge(frames, what, { from, to, key = 'shown' } = {}) {
  const steps = frames.map((f, i) => (i ? step(f, frames[i - 1]) : 0));
  const jumps = steps.map((s, i) => [s, i]).filter(([s]) => s > 1);
  h.check(jumps.length === 1, `${what}: the eye jumps once (${jumps.length}: ${jumps.map(([s]) => s.toFixed(2)).join(', ')} m)`);
  if (jumps.length !== 1) return;
  const j = jumps[0][1], f = frames[j];
  h.check(f.op === 1, `${what}: on a fully dark frame (veil ${f.op})`);
  if (from) h.check(frames.slice(0, j).every((x) => x[key] === from) && f[key] === to, `${what}: ${from} on screen until the cut, ${to} from it`);
  const before = steps.slice(1, j), after = steps.slice(j + 1);
  h.check(Math.max(0, ...before) < 0.3 && Math.max(0, ...after) < 0.3, `${what}: no flight before or after the cut (largest steps ${Math.max(0, ...before).toFixed(3)} and ${Math.max(0, ...after).toFixed(3)} m a frame)`);
  const first = frames.findIndex((x) => x.op > 0), clear = frames.findIndex((x, i) => i > j && x.op === 0);
  const outS = (j - first + 1) * FRAME, inS = (clear - j) * FRAME;
  h.check(first >= 0 && outS >= 0.1 && outS <= 0.24, `${what}: the fade out lasts ${outS.toFixed(3)} s (about 0.15)`);
  h.check(clear > j && inS >= 0.2 && inS <= 0.34, `${what}: the fade in lasts ${inS.toFixed(3)} s (about 0.25)`);
  const ops = frames.map((x) => x.op ?? 0), steps2 = ops.slice(1).map((o, i) => Math.abs(o - ops[i]));
  h.check(Math.max(...steps2) <= 0.6, `${what}: the veil ramps, never flashes (largest change ${Math.max(...steps2).toFixed(2)} a frame)`);
}

try {
  // ---------------- Sail ----------------
  const t = await h.boot({ query: `mode=sail&${QUERY}`, ready: () => !!window.__velia.m4?.ui?.camVeil, warm: 1 });
  h.check(await t.eval(RECORD, 'camera', 'record'), 'Sail: the sunrise veil is on the page');
  await t.sailFor(1);
  const idle = await take(t);
  const w0 = await t.eval(() => window.__dipWrites, null, 'writes');
  h.check(idle.every((f) => f.op === 0) && w0 === 0, `Sail: no pick, no veil write (${w0} writes in ${idle.length} frames)`);
  const order = [['KeyC', 'follow', 'helm'], ['KeyC', 'helm', 'action'], ['KeyC', 'action', 'follow']];
  for (const [code, from, to] of order) {
    await t.page.keyboard.press(code);
    await t.sailFor(0.8);
    judge(await take(t), `Sail C ${from} → ${to}`, { from, to });
  }
  // the camera menu's pick (the bar's own set) and the bar above the veil while dark
  await t.eval(() => window.__velia.m4.ui.viewSwitch.used?.(), null, 'bar');
  await t.eval(() => { const o = window.__velia.m4.ui; o.views.set('helm'); }, null, 'pick Helm');
  let mid = null;
  for (let i = 0; i < 5 && !mid; i++) { await t.sailFor(FRAME); mid = await t.eval(() => { const v = window.__dipVeil, bar = document.querySelector('.lk-view'); const z = (e) => parseInt(getComputedStyle(e).zIndex, 10); return v && parseFloat(v.style.opacity) >= 0.99 ? { veilZ: z(v), barZ: bar ? z(bar) : null } : null; }, null, 'dark'); }
  h.check(!!mid && mid.barZ > mid.veilZ, `Sail: while dark the top bar stays above the veil (bar z ${mid?.barZ}, veil z ${mid?.veilZ})`);
  await t.sailFor(0.8);
  judge(await take(t), 'Sail menu Chase → Helm', { from: 'follow', to: 'helm' });
  // two presses in one frame: one dip, one jump, to the second pick
  await t.eval(() => { const v = window.__velia.m4.ui.views; v.next(); v.next(); }, null, 'two picks');
  await t.sailFor(0.8);
  judge(await take(t), 'Sail two picks Helm → (Action) → Chase', { from: 'helm', to: 'follow' });
  const w1 = await t.eval(() => { window.__dipWrites = 0; return window.__velia.m4.views.dipping; }, null, 'idle again');
  await t.sailFor(0.5);
  const w2 = await t.eval(() => window.__dipWrites, null, 'writes');
  h.check(!w1 && w2 === 0, `Sail: after the dip the frame writes nothing (${w2} writes)`);
  // a scripted fade up (the sunrise wait, a birthplace jump: sea.hooks.veil) and a pick under it: the dip never writes that veil
  const held = await t.eval(() => {
    const sun = [...document.body.children].find((e) => e.tagName === 'DIV' && e.style.zIndex === '9' && e.dataset.veil !== 'dip');
    window.__sunVeil = sun ?? null; window.__velia.sea.hooks.veil(1, 0); return !!sun;
  }, null, 'sunrise veil up');
  await t.page.keyboard.press('KeyC');
  const sunOps = [];
  for (let i = 0; i < 18; i++) { await t.sailFor(FRAME); sunOps.push(await t.eval(() => parseFloat(window.__sunVeil?.style.opacity ?? 'NaN'), null, 'sunrise op')); }
  h.check(held && sunOps.every((o) => o === 1), `Sail: a pick under a scripted fade leaves the sunrise veil at 1 (${[...new Set(sunOps)].join(', ')})`);
  await t.eval(() => window.__velia.sea.hooks.veil(0, 0), null, 'sunrise veil down');
  h.check(t.errors.length === 0, `Sail: no page errors (${t.errors.slice(0, 2).join(' | ')})`);
  await t.close();

  // ---------------- Cruise ----------------
  const c = await h.boot({ query: `mode=cruise&${QUERY}`, ready: () => !!(window.__velia.cruise?.c?.on && window.__velia.m4?.ui?.camVeil && window.__velia.cruise.c.line), warm: 1 });
  await c.eval(RECORD, 'overlay', 'record');
  await c.eval(() => window.__velia.cruise.c.stats().cam === 'auto' || null, null, 'auto');
  await c.sailFor(0.5); await take(c);
  for (const [from, to] of [['auto', 'cinematic'], ['cinematic', 'chase'], ['chase', 'helm'], ['helm', 'action']]) {
    await c.page.keyboard.press('KeyC');
    await c.sailFor(0.8);
    judge(await take(c), `Cruise C ${from} → ${to}`, { from, to, key: 'choice' });
  }
  h.check(c.errors.length === 0, `Cruise: no page errors (${c.errors.slice(0, 2).join(' | ')})`);
  await c.close();
} catch (e) { h.check(false, `the run: ${e?.stack ?? e}`); }
h.done();
