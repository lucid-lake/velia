// The glider's wingtip smoke on the real page (render/wingSmoke.js), The Narrows in the hang glider:
//   course     no choice made: the smoke is off during a course (no point laid); G turns it on (kept on this device), its points laid
//              and its one draw recorded each frame
//   on screen  the side view, drawn again 0.01 ms later with the smoke's draw dropped (the ?layers measurement switch): at least 2000 more
//              pixels change than between two draws 0.01 ms apart with it (the control: what still moves on its own). At 1 ms the
//              camera's own move shimmered the forest's needles over about 23000 pixels, so the control swung by more than the smoke
//   dark       the chase view over the island and the shore, the same pair: in each column the trail's darkest pixel over land reads
//              at most 0.6 of the ground behind it (the median of 150 columns or more): two dark trails, never a faint grey thread
//   forest     the side view over the dense forest, its with and without frames: the same measure over land, at most 0.25 in 100
//              columns or more (the thread by the wing lies over the trees, where a grey hairline read 0.42)
//   two        the side view: the pixels the trail darkens to 0.3 of what is behind or less, bridged over 3 px gaps, make at least two
//              pieces of 300 pixels or more, one from each wingtip (a faint blue-grey pair left none over 31)
//   G          G turns it off (no more points; the trail still hangs) and the choice is kept on this device; G again turns it on
//   the bar    the top bar's craft menu has a Wingtip smoke row (an on-off row) after the flights, lit while it smokes: a press turns it
//              off (kept, as G's), the row unlit; a press again turns it on
//   Sail       back on the boat (T): the smoke's draw is never recorded
// Run by `npm run test:pages:v2 -- gliderSmoke` (LAKESHORE_BASE set), or node v2/tests/pages/gliderSmoke.page.mjs --base http://127.0.0.1:<port>
import { PNG } from 'pngjs';
import { harness } from './lib/harness.mjs';
import { LAYERS } from '../../../tools/lib/airBudget.mjs';

const lum = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
// the dials and the help panel
const hud = (x, y) => x > 1000 || (x < 210 && y < 250);
// the trail's darkest pixel in each column over land (not the blue of the sky or the water) as a share of the ground behind it, with
// (B) and without (C) its draw
const darkOverLand = (B, C) => {
  const cols = new Map();
  for (let i = 0; i < B.width * B.height; i++) {
    const x = i % B.width, y = (i / B.width) | 0, q = i * 4, d = C.data;
    if (hud(x, y)) continue;
    const a = lum(B.data, q), b = lum(d, q);
    if (b - a <= 6 || (d[q + 2] > d[q + 1] + 20 && d[q + 2] > d[q])) continue;
    cols.set(x, Math.min(cols.get(x) ?? 1, a / Math.max(b, 1)));
  }
  const r = [...cols.values()].sort((p, q) => p - q);
  return { cols: r.length, median: r[r.length >> 1] ?? 1 };
};
// the pieces of the trail that read dark: pixels at most 0.3 of the frame without it, joined across gaps of up to 3 px; their sizes, largest first
const darkPieces = (B, C) => {
  const W = B.width, H = B.height, dark = new Uint8Array(W * H), seen = new Int32Array(W * H).fill(-1), sizes = [];
  for (let i = 0; i < W * H; i++) { const a = lum(B.data, i * 4), b = lum(C.data, i * 4); if (!hud(i % W, (i / W) | 0) && b - a > 6 && a <= 0.3 * b) dark[i] = 1; }
  for (let i = 0; i < W * H; i++) {
    if (!dark[i] || seen[i] >= 0) continue;
    const stack = [i]; seen[i] = sizes.length; let n = 0;
    while (stack.length) {
      const j = stack.pop(), x = j % W, y = (j / W) | 0; n++;
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const u = x + dx, v = y + dy, k = v * W + u;
        if (u >= 0 && u < W && v >= 0 && v < H && dark[k] && seen[k] < 0) { seen[k] = sizes.length; stack.push(k); }
      }
    }
    sizes.push(n);
  }
  return sizes.sort((p, q) => q - p);
};

const h = await harness();
const { check } = h;
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=fannette';

try {
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
  await t.page.click('#lk-load .lk-ledger [data-lr=course]'); await t.pause(300);
  await t.page.click('#lk-cond [data-pc="course:narrows"]'); await t.pause(300);
  await t.page.click('#lk-load .lk-links .lk-go');
  await t.until(() => window.__velia.played.get?.('glider')?.stats?.()?.course?.state === 'countdown', null,
    { what: 'The Narrows\' countdown', within: 60, timeout: 180000, step: 0.1, alsoWall: true });
  await t.eval(() => window.__velia.played.get('glider').autopilot(true), null, 'the pilot\'s hands');
  const smoke = () => t.eval(() => window.__velia.played.get('glider').stats().smoke, null, 'the smoke');
  const keptPick = () => t.eval(() => import('/ui/settingsStore.js').then((m) => [m.pageSettings().chosen('gliderSmoke'), m.pageSettings().get('gliderSmoke')]), null, 'the kept choice');
  await t.sailFor(2);
  const d0 = await smoke(), k0 = await keptPick();
  check(!d0.on && !d0.points && !k0[0], `course: off with no choice made (${d0.points ?? 0} points, kept ${JSON.stringify(k0)})`);
  await t.page.keyboard.press('KeyG');
  await t.sailFor(6);
  const a = await smoke(), k1 = await keptPick();
  await t.sailFor(1);
  const b = await smoke();
  check(a.on && a.points > 100 && b.points > a.points && b.draws > a.draws && b.alive && k1[0] && k1[1] === true,
    `course: G turns it on, kept ${JSON.stringify(k1)}, ${a.points} then ${b.points} points, ${b.draws - a.draws} draws in 1 s`);
  // the side view: two frames 1 ms apart with the smoke (the control), then the next without its draw
  await t.eval(() => window.__velia.played.get('glider').setView('side'), null, 'the side view'); await t.sailFor(1.5);
  const shot = async () => PNG.sync.read(await t.page.screenshot({ type: 'png' }));
  const step = (keep) => t.eval((k) => window.__velia.setLayers(k), keep, 'the layers').then(() => t.sailFor(0.00001)).then(shot);   // a frame with next to no time: the same view
  const noSmoke = LAYERS.filter((l) => l !== 'smoke').join(',');
  const A = await step(null), B = await step(null), C = await step(noSmoke);
  await t.eval(() => window.__velia.setLayers(null), null, 'all layers');
  const diff = (p, q) => { let n = 0; for (let i = 0; i < p.data.length; i += 4) if (Math.abs(p.data[i + 1] - q.data[i + 1]) > 12) n++; return n; };
  const control = diff(A, B), changed = diff(B, C);
  check(changed >= control + 2000, `on screen: the trail changes ${changed} pixels in the side view, the control ${control}`);
  const forest = darkOverLand(B, C), pieces = darkPieces(B, C);
  check(forest.cols >= 100 && forest.median <= 0.25, `forest: in the side view over the forest the trail's darkest pixel reads ${forest.median.toFixed(2)} of the ground in ${forest.cols} columns`);
  check(pieces.length >= 2 && pieces[1] >= 300, `two: the side view's dark trail pieces of ${pieces.slice(0, 4).join(', ')} pixels, two of 300 or more`);
  await t.eval(() => window.__velia.played.get('glider').setView('chase'), null, 'the chase view'); await t.sailFor(1.5);
  const D = await step(null), E = await step(noSmoke);
  await t.eval(() => window.__velia.setLayers(null), null, 'all layers');
  const dark = darkOverLand(D, E);
  check(dark.cols >= 150 && dark.median <= 0.6,
    `dark: in the chase view over the island and the shore the trail's darkest pixel reads ${dark.median.toFixed(2)} of the ground in ${dark.cols} columns`);
  // G: off, kept; again: on
  await t.page.keyboard.press('KeyG'); await t.sailFor(0.5);
  const off = await smoke(); await t.sailFor(1); const off2 = await smoke();
  const kept = await keptPick();
  check(!off.on && off2.points === off.points && off2.alive && kept[0] && kept[1] === false,
    `G: off (${off.points} points, then ${off2.points}; the trail still hangs: ${off2.alive}), kept ${JSON.stringify(kept)}`);
  await t.page.keyboard.press('KeyG'); await t.sailFor(0.5);
  const on = await smoke();
  check(on.on && on.points > off2.points, `G again: on (${on.points} points)`);
  // the bar: the craft menu's Wingtip smoke row, a touch's and a pad's way to G
  const row = () => t.page.evaluate(() => {
    const m = [...document.querySelectorAll('.lk-timepick[aria-label=Craft]')].find((x) => !x.hidden && x.checkVisibility()), b = m?.querySelector('button[data-id=smoke]');
    return b ? { lit: b.classList.contains('on'), checked: b.getAttribute('aria-checked'), role: b.getAttribute('role'), last: m.lastElementChild === b, sep: b.classList.contains('sep') } : null;
  });
  // the keys put the bar away; a pointer's move brings it back
  const openCraft = async () => {
    await t.page.mouse.move(600, 400); await t.page.mouse.move(620, 410); await t.pause(300);
    await t.page.click('.lk-view:not(.off) .xt[data-x=craft]'); await t.pause(300);
  };
  await openCraft();
  const r0 = await row();
  check(r0?.lit && r0.checked === 'true' && r0.role === 'menuitemcheckbox' && r0.last && r0.sep, `the bar: the craft menu's last row, Wingtip smoke, lit while it smokes (${JSON.stringify(r0)})`);
  await t.page.click('.lk-timepick[aria-label=Craft] button[data-id=smoke]'); await t.sailFor(0.5);
  const barOff = await smoke(); await t.sailFor(1); const barOff2 = await smoke();
  const barKept = await t.eval(() => import('/ui/settingsStore.js').then((m) => m.pageSettings().get('gliderSmoke')), null, 'the kept choice');
  await openCraft(); const r1 = await row();
  check(!barOff.on && barOff2.points === barOff.points && barKept === false && r1 && !r1.lit && r1.checked === 'false',
    `the bar: its press turns it off (${barOff.points} then ${barOff2.points} points, kept ${barKept}), the row unlit (${JSON.stringify(r1)})`);
  await t.page.click('.lk-timepick[aria-label=Craft] button[data-id=smoke]'); await t.sailFor(0.5);
  const barOn = await smoke();
  check(barOn.on && barOn.points > barOff2.points, `the bar: a press again turns it on (${barOn.points} points)`);
  // Sail: back on the boat, the smoke's draw never recorded
  await t.page.keyboard.press('KeyT');
  await t.until(() => !window.__velia.played.get('glider').active, null, { what: 'back on the boat', within: 10, step: 0.2, alsoWall: true });
  await t.sailFor(1.5);
  const s1 = await smoke(); await t.sailFor(1); const s2 = await smoke();
  check(s2.draws === s1.draws, `Sail: no smoke drawn (${s1.draws} then ${s2.draws} draws)`);
  check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
  await t.close();
} catch (e) {
  h.check(false, `the smoke's page: ${e.stack ?? e}`);
}
await h.done();
