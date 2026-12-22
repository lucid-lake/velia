// The glass boat's viewing well on the real page (v2/render/tourBoat.js, render/tourBoatMesh.js buildWell), on the test clock
// (lib/harness.mjs), a desktop with Tessie on, the glass boat pinned at her stop off Fannette (?tourt=3800: still there for over two
// minutes of her timetable, by day and by night), the camera fixed at her by ?campos (her place read from a first load):
//   - from under the water, 4 m down beside her: the eye under the water, her twin 'tour-solid-under' built in the under group and
//     drawn for the pontoon and its well (the under pipeline compiles and draws on the GPU), the well's glass bottom a lit window
//     brighter than the water and the logs round it, by day and (her underwater lights round it) by night
//   - from her deck under the roof, looking down through the deck's glass panel: the well drawn on 'tour-well' (its walls and its
//     bottom glass at the opening's depth, so the water never shows inside the dry well), its white walls brighter than the dark deck,
//     each lit by its own face (the back wall and the side wall differ: the corner between them reads), by day and by night; by day the
//     lake under her through the glass (the lake's caustic light on the bed 5 m down, soft: no flat board, no crisp drawn web), and in
//     her shade the bed's own stones and boulders still read (no even haze); by night the right-hand wall lit evenly from the opening
//     down to the glass
//   - no page error
// Run by `npm run test:pages:v2 -- glassWell`, or node v2/tests/pages/glassWell.page.mjs --base http://127.0.0.1:<port>
import { PNG } from 'pngjs';
import { harness } from './lib/harness.mjs';

const BASE_Q = 'birth=fannette&hour=13.6&wind=3&tessie=1&seed=1&music=0&noload=1&chatter=0&tourt=3800', NIGHT_Q = BASE_Q.replace('hour=13.6', 'hour=21.5');
const h = await harness();
const check = h.check;
const tour = (t) => t.eval(() => { const s = window.__velia.tour?.stats?.(); return s ? { x: s.x, z: s.z, heading: s.heading, pontoon: s.render.pontoon, pipe: s.render.pipe, well: s.render.well } : null; }, null, 'the glass boat');
// a point in her frame (m to starboard, m forward, height) in the world, as the URL's campos takes it
const at = (b, side, along, y) => { const f = [Math.sin(b.heading), -Math.cos(b.heading)], r = [Math.cos(b.heading), Math.sin(b.heading)]; return [b.x + r[0] * side + f[0] * along, y, b.z + r[1] * side + f[1] * along].map((v) => v.toFixed(2)).join(','); };
const lums = (png, x0, y0, x1, y1) => {
  const a = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * png.width + x) * 4; a.push(0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2]); }
  return a;
};
const lum = (...a) => { const v = lums(...a); return v.reduce((s, x) => s + x, 0) / v.length; };
// the fine detail in a box: the mean gap between each pixel's luma and its 5 × 5 mean (0 on a flat or smoothly shaded face)
const detail = (png, x0, y0, x1, y1) => {
  const L = (x, y) => { const i = (y * png.width + x) * 4; return 0.2126 * png.data[i] + 0.7152 * png.data[i + 1] + 0.0722 * png.data[i + 2]; };
  let s = 0, n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { let m = 0; for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) m += L(x + i, y + j); s += Math.abs(L(x, y) - m / 25); n++; }
  return s / n;
};
const ready = () => !!(window.__velia.tour?.stats?.()?.render?.pontoon);

try {
  let b;
  {
    const t = await h.boot({ viewport: [640, 360], query: BASE_Q, ready, warm: 0.5 });
    b = await tour(t);
    check(b && Number.isFinite(b.heading), `the glass boat at her stop off Fannette (${JSON.stringify(b)})`);
    await t.close();
  }
  // from under the water, 4 m down beside her
  const under = async (q, when, rise) => {
    const t = await h.boot({ viewport: [640, 360], query: `${q}&campos=${at(b, 3.2, -1.5, -4)}&camlook=${at(b, 0, 0, -0.2)}&camfov=60`, ready, warm: 0.5 });
    await t.page.keyboard.press('KeyT');   // her player's chunk (a played thing that dives: the eye under the water draws as hers)
    const u = await h.maybe(t.until(() => !!window.__velia.under?.()?.on && window.__velia.tour?.stats?.()?.render?.pipe === 'tour-solid-under', null, { what: 'the eye under the water at her', within: 20, timeout: 120000 }), 'the eye under the water at her');
    const s = await t.eval(() => window.__velia.under?.() ?? null, null, 'the under state');
    const r = await tour(t);
    const built = { on: s?.on, built: s?.built?.['tour-solid-under'] };
    check(!!u && s?.on && built.built === true, `${when}, under the water: her twin built in the under group (${JSON.stringify(built)})`);
    check(r?.pontoon === 'high' && r.pipe === 'tour-solid-under' && r.well === 'tour-solid-under', `and drawn for the pontoon and its well (${JSON.stringify(r)})`);
    const png = PNG.sync.read(await t.page.screenshot());
    const win = lum(png, 300, 170, 340, 190), ring = (lum(png, 220, 100, 260, 130) + lum(png, 380, 230, 420, 260)) / 2;
    check(win > ring + rise, `${when}: the well's glass bottom a lit window over the water and logs round it (luma ${win.toFixed(0)} against ${ring.toFixed(0)}, by more than ${rise})`);
    check(t.errors.length === 0, `no page errors under the water (${t.errors.slice(0, 2).join(' | ')})`);
    await t.close();
  };
  // from her deck under the roof, looking down through the deck's glass panel
  const deck = async (q, when, look) => {
    const t = await h.boot({ viewport: [640, 360], query: `${q}&campos=${at(b, 0.9, 2.0, 2.05)}&camlook=${at(b, 0, 0, -0.2)}&camfov=60`, ready, warm: 0.5 });
    await t.until(() => !!window.__velia.tour?.stats?.()?.render?.well, null, { what: 'her well drawn', within: 5 });
    const r = await tour(t);
    check(r?.pipe === 'tour-solid' && r.well === 'tour-well', `${when}, on her deck: the well on its own pipeline, no water inside it (${JSON.stringify(r)})`);
    const png = PNG.sync.read(await t.page.screenshot());
    const wall = lum(png, 300, 40, 340, 60), floor = lum(png, 40, 300, 80, 330);
    check(wall > floor + 15, `its white walls through the deck's glass, brighter than her dark deck (luma ${wall.toFixed(0)} against ${floor.toFixed(0)})`);
    const back = lum(png, 240, 65, 300, 95), side = lum(png, 340, 100, 360, 130);
    check(Math.abs(side - back) > 8, `each wall lit by its own face: the back wall and the side wall differ, the corner between them reads (luma ${back.toFixed(0)} and ${side.toFixed(0)}, by more than 8)`);
    look(png);
    check(t.errors.length === 0, `no page errors on her deck (${t.errors.slice(0, 2).join(' | ')})`);
    await t.close();
  };
  await under(BASE_Q, 'by day', 12);
  await under(NIGHT_Q, 'by night', 55);
  await deck(BASE_Q, 'by day', (png) => {
    const dt = detail(png, 272, 125, 340, 150);   // the glass outside her shade
    check(dt > 0.8 && dt < 4, `the lake under her through the glass: the lake's caustic light on the bed 5 m down, soft (no flat board, no crisp web; detail ${dt.toFixed(2)}, between 0.8 and 4)`);
    const ds = detail(png, 270, 158, 335, 185);   // the glass in her shade
    check(ds > 0.8, `in her shade the lakebed's stones and boulders read through the glass, no even haze (detail ${ds.toFixed(2)}, over 0.8)`);
  });
  await deck(NIGHT_Q, 'by night', (png) => {
    // Compare exposed paint on each side of the crossbar. Its contact
    // shadow extends below the bar into the top of the old opening crop.
    const deep = lum(png, 360, 128, 380, 142), high = lum(png, 435, 198, 455, 213);
    check(Math.abs(deep - high) < 5, `the right-hand wall lit evenly, by the glass and by the opening (luma ${deep.toFixed(0)} and ${high.toFixed(0)})`);
  });
} finally {
  await h.done();
}
