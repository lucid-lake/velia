// Flying the sailplane through a cumulus on the real page (air mode, desktop tier, Fair at 15:00 from Ski Run), heading west through the
// nearest full cloud, each frame taken a second into the flight from its pose (the march's history in motion):
//   deep      at the cloud's middle, 130 m over the base: the view is bright white, not a grey wash
//   thinning  toward the far rim: white veils with gaps, the sky beyond through them (the frame is neither one flat tone nor all cloud)
//   leaving   at the rim: the ground shows through the last veils (part of the frame under the craft veil-bright, part ground, not one tone)
// Run by `npm run test:pages:v2 -- airCloudInside` (LAKESHORE_BASE set), or node v2/tests/pages/airCloudInside.page.mjs --base http://127.0.0.1:<port>
import { harness } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const Q = 'seed=1&attract=0&fv=1&once=0&chatter=0&mute=1&stage=off&cinema=0&quality=high&birth=ski-run&hour=15&weather=fair';
// the frame's pixels clear of the dials and the top bar, as { luma, blue: b − r } arrays with the clip's width
const read = async (t, clip) => {
  const png = await t.page.screenshot({ type: 'png', clip });
  return t.eval(async (b64) => {
    const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data, luma = [], blue = [];
    for (let i = 0; i < d.length; i += 4) { luma.push(0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]); blue.push(d[i + 2] - d[i]); }
    return { luma, blue, w: c.width };
  }, png.toString('base64'), 'the frame\'s pixels');
};
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const share = (a, f) => a.filter(f).length / a.length;

const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, settings: { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, glider: 'sailplane', launchWinch: true },
  ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
await t.pause(1200);
await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
await t.page.click('#lk-load .lk-links .lk-go');
await t.until(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); return !!(g?.active && !window.__velia.airLoading?.()?.shown && ['stand', 'aloft', 'winch'].includes(g.state)); },
  null, { what: 'the sailplane flying', within: 90, timeout: 300000, step: 0.25, alsoWall: true });
await t.sailFor(1);
await t.page.keyboard.press('r'); await t.sailFor(3);
if (await t.eval(() => !!document.getElementById('lk-help')?.checkVisibility(), null, 'the keys panel')) { await t.page.keyboard.press('h'); await t.pause(300); }
check((await t.eval(() => window.__velia._stats().cloudsNear?.on, null, 'the near march')) === true, 'the near march runs');
// 30 m east of the place f cloud radii west of the nearest full cloud's middle, dy over the base, heading west; then a second of flight
const fly = async (f, dy, climb = 0) => {
  await t.eval(({ f, dy, climb }) => {
    const G = window.__velia.played.get('glider'), s = G.sky(), c = G.stats().craft;
    const k = s.clouds.slice(0, s.n).filter((o) => o.w > 0.9).sort((p, q) => Math.hypot(p.x - c.x, p.z - c.z) - Math.hypot(q.x - c.x, q.z - c.z))[0];
    G.place({ x: k.x - (k.rM * f - 30), y: s.ceilM + dy - climb, z: k.z, heading: -Math.PI / 2, climb });
  }, { f, dy, climb }, 'the pose');
  await t.sailFor(1);
};
const SKY = { x: 250, y: 70, width: 780, height: 240 }, LOW = { x: 200, y: 440, width: 880, height: 270 };   // the sky between the dials; the frame under the craft

await fly(-0.05, 130);
const deep = await read(t, SKY);
check(mean(deep.luma) > 205, `deep in the cloud the view is bright white (mean ${mean(deep.luma).toFixed(0)} of 255)`);

await fly(0.2, 115);
const thin = await read(t, SKY);
const white = share(thin.luma, (v) => v > 215), sorted = [...thin.luma].sort((a, b) => a - b), spread = sorted[Math.floor(sorted.length * 0.95)] - sorted[Math.floor(sorted.length * 0.05)];
check(white > 0.1 && spread > 12, `toward the rim: veils (${(white * 100).toFixed(0)} % of the sky white) with gaps between them (the sky's tones span ${spread.toFixed(0)} levels, 5th to 95th centile)`);

await fly(0.42, 100, -2);
const out = await read(t, LOW);
const veiled = share(out.luma, (v) => v > 195), ground = share(out.luma, (v) => v < 205), tones = [...out.luma].sort((a, b) => a - b), span = tones[Math.floor(tones.length * 0.95)] - tones[Math.floor(tones.length * 0.05)];
check(veiled > 0.1 && ground > 0.2 && span > 12, `leaving: the ground shows through the last veils (${(veiled * 100).toFixed(0)} % of the frame under the craft veil-bright, ${(ground * 100).toFixed(0)} % darker, the tones span ${span.toFixed(0)} levels)`);
await t.close();
h.done();
