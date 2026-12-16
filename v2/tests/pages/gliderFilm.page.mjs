// A film take's page (tools/film/glider.mjs) on the real game, at the hill launch off Fannette:
//   clean    the take's clean frame hides every layer over the picture (the top bar, the dials, the tip, the keys panel) and keeps
//            the course HUD when the take asks for it
//   camera   ?filmcam=1: a tripod off the ramp's front quarter (tools/film/gliderCam.mjs) is the frame's eye, a pose a frame, and
//            holds the pilot inside its lens down the whole run and off the lip; a null hands the game's view back
// Run by `npm run test:pages:v2 -- gliderFilm` (LAKESHORE_BASE set), or node v2/tests/pages/gliderFilm.page.mjs --base http://127.0.0.1:<port>
import { harness, SEEN } from './lib/harness.mjs';
import { GliderRig, ahead } from '../../../tools/film/gliderCam.mjs';
import { takeQuery, cleanCss, KEEP } from '../../../tools/film/glider-shot.mjs';

const h = await harness();
const { check } = h;
const DT = 1 / 60, DEG = Math.PI / 180;
const shot = { url: { birth: 'fannette', hour: 6.75, wind: 2, seed: 1 } };

try {
  const t = await h.boot({ viewport: [1280, 720], query: takeQuery(shot).replace(/&testclock=1$/, ''), person: true, settings: { ...SEEN, launchRun: false },
    ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); return g?.state === 'stand' && !window.__velia.airLoading?.()?.shown; }, null,
    { what: 'standing on the ramp, the loading screen gone', within: 120, timeout: 300000, step: 0.25, alsoWall: true });
  await t.sailFor(2);   // the veil up, the run's tip shown

  // ---- the clean frame ----
  // what shows over the picture: every element with a box that is drawn, the canvas and the veils apart
  const shown = () => t.eval(() => [...document.body.querySelectorAll('*')].filter((e) => !e.matches('canvas#c, [data-veil], [data-veil] *, script, style')
    && e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && e.getBoundingClientRect().width > 1).map((e) => e.id || String(e.className)), null, 'what shows over the picture');
  const before = await shown();
  check(before.includes('lk-fly') && before.some((n) => n.includes('lk-view')) && before.some((n) => n.includes('lk-hint')), `the game's frame has its dials, top bar and tip (${before.length} elements shown)`);
  const style = await t.page.addStyleTag({ content: cleanCss(['hud']) });
  const kept = await shown(), hud = await t.eval((sel) => getComputedStyle(document.querySelector(sel)).visibility, KEEP.hud, 'the HUD\'s visibility');
  check(kept.length === 0, `a clean frame keeping the HUD: nothing else over the picture (${kept.slice(0, 6).join(', ') || 'none'})`);
  check(hud === 'visible', `the course HUD stays for a take that keeps it (${hud})`);
  await style.evaluate((e) => e.remove());
  await t.page.addStyleTag({ content: cleanCss() });
  check(await t.eval((sel) => getComputedStyle(document.querySelector(sel)).visibility, KEEP.hud, 'the HUD') === 'hidden' && (await shown()).length === 0, 'a clean frame: the HUD hidden too');

  // ---- the film camera: a tripod off the front quarter, down the run ----
  const film = (pose, dt) => t.page.evaluate(`(async (g, [p, d]) => { if (p !== 0) g.film(p); if (d) await window.__velia.advance(d); return { craft: g.film(), s: g.stats() }; })(window.__velia.played.get('glider'), ${JSON.stringify([pose, dt])})`);
  let { craft, s } = await film(0, 0);
  const view = s.eye.pos, rig = new GliderRig({ kind: 'tripod', off: [9, -2.8, 16], fov: 30, aim: [0, -0.6, 0] }), c0 = craft;
  let pose = rig.pose(craft, 0), worst = 0, eyeOff = 0, lip = null;
  await t.eval(() => window.__velia.played.get('glider').runNow(), null, 'the run');
  for (let i = 0; i < 240; i++) {
    ({ craft, s } = await film(pose, DT));
    // the pilot's angle off the lens axis in the frame just drawn
    const a = pose.target.map((v, j) => v - pose.pos[j]), b = [craft.x - pose.pos[0], craft.y - 0.6 - pose.pos[1], craft.z - pose.pos[2]];
    worst = Math.max(worst, Math.acos((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b))) / DEG);
    eyeOff = Math.max(eyeOff, Math.hypot(...s.eye.pos.map((v, j) => v - pose.pos[j])), Math.abs(s.eye.fov - 30));
    if (s.state === 'aloft') lip ??= i;
    pose = rig.pose(ahead(craft, DT), DT);
  }
  check(eyeOff < 1e-6 && Math.hypot(view[0] - pose.pos[0], view[2] - pose.pos[2]) > 5, `the frame's eye is the tripod's, with its lens, every frame (${eyeOff.toExponential(1)} off; the game's view stood ${Math.hypot(view[0] - pose.pos[0], view[2] - pose.pos[2]).toFixed(1)} m away)`);
  check(lip != null && Math.hypot(craft.x - c0.x, craft.z - c0.z) > 12, `the pilot ran the ramp and flew off its lip in the take (aloft at frame ${lip}, ${Math.hypot(craft.x - c0.x, craft.z - c0.z).toFixed(1)} m on)`);
  check(worst < 7.5, `the tripod's aim held the pilot within ${worst.toFixed(2)}° of the lens axis, the pass at the lip too (a 30° lens: 15° to the frame's top and bottom)`);
  ({ s } = await film(null, 0.1));
  check(Math.hypot(...s.eye.pos.map((v, j) => v - pose.pos[j])) > 5 && s.eye.fov !== 30, 'a null hands the game\'s view back');
  check(t.errors.length === 0, `no page errors (${t.errors.slice(0, 2).join(' | ')})`);
  await t.close();
} catch (e) {
  check(false, `gliderFilm: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
