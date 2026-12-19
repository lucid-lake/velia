// The menu card's Glider page on the real page (v2/ui/chart/panelPlan.js, the tiles' markup v2/ui/chart/panelPlates.js coursesHtml):
//   first    a first visit to the glider: Hang glider, Sailplane lit, then Paraglider, each its icon over its name in equal columns; no flight switch; the
//            courses as tiles (The Narrows, Pine skim, Tea time, Runway 18, then Free flight), Free flight lit. Selecting Hang glider and then The Narrows
//            hides the Start row and the go button reads Fly The Narrows; nothing scrolls sideways and the go button is on
//            screen at 1280 x 720
//   place    a tile's pick selects its start (Runway 18: Off Ski Run, saved for the reload into South Lake; The Narrows: Off Fannette);
//            Free flight shows the Start row under it and the go word Launch
//   keys     the arrows walk the tiles and pick, as a radio group
//   crafts   only compatible courses are offered on each aircraft
//   last     a returning player's last pick wins: the course and the craft after a reload, Free flight too
// Run by `npm run test:pages:v2 -- gliderMenu` (LAKESHORE_BASE set), or node v2/tests/pages/gliderMenu.page.mjs --base http://127.0.0.1:<port>
import { harness, SEEN } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const { gliderCourse: _, ...FIRST } = SEEN;   // the first-visit lines seen, the glider never flown
const once = (v) => { try { if (!localStorage.getItem('lakeshore.settings.v1')) localStorage.setItem('lakeshore.settings.v1', JSON.stringify(v)); } catch { /* blocked */ } };
const Q = 'seed=1&wind=3&attract=0&fv=1&once=0&chatter=0&hour=15&mute=1&stage=off&cinema=0&birth=fannette';
// the Glider page as shown: the crafts, the flight, the tiles ([id, lit, line, off]), the Start row, the go word, the birthplace pick
const read = (t) => t.eval(() => {
  const q = (s) => document.querySelector(`#lk-load ${s}`), all = (s) => [...document.querySelectorAll(`#lk-load ${s}`)];
  const place = q('.lk-ledger [data-lr=place]'), go = q('.lk-links .lk-go'), card = q('.lk-card'), bp = window.__velia.m4.ui.services.get('birthplace');
  const box = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]; };
  return { crafts: all('.lk-craft').filter((b) => b.getClientRects().length).map((b) => `${b.dataset.craft}:${b.getAttribute('aria-checked')}`),
    craftBoxes: all('.lk-craft').filter((b) => b.getClientRects().length).map((b) => ({ box: box(b), icon: b.querySelector('svg.vg') ? box(b.querySelector('svg.vg')) : null,
      name: box(b.querySelector('span')), cut: b.querySelector('span').scrollWidth > b.querySelector('span').clientWidth + 1,
      lit: getComputedStyle(b).backgroundColor })),
    flight: all('.cl .lk-fm').length,
    tiles: all('.cl [data-cs]').filter((b) => b.getClientRects().length).map((b) => [b.dataset.cs, b.getAttribute('aria-checked') === 'true', b.querySelector('.nm i').textContent, b.hasAttribute('data-off')]),
    place: place && !place.hidden && place.getClientRects().length ? { sub: place.hasAttribute('data-sub'), text: place.textContent.trim() } : null,
    go: go.textContent.trim(), goB: Math.round(go.getBoundingClientRect().bottom), h: innerHeight,
    // past the card's right edge: the ledger's furthest right (its art is clipped behind the glass and never scrolls), and can the card scroll sideways
    wide: document.scrollingElement.scrollWidth - innerWidth, cardWide: Math.round(Math.max(...all('.lk-ledger *').filter((e) => e.getClientRects().length).map((e) => e.getBoundingClientRect().right)) - card.getBoundingClientRect().right),
    cardScrolls: !['hidden', 'clip'].includes(getComputedStyle(card).overflowX) && card.scrollWidth > card.clientWidth,
    focus: document.activeElement?.dataset?.cs ?? null, birth: bp?.chosen ?? null, glider: q('.lk-ledger [data-vb=glider]')?.getAttribute('aria-checked') === 'true' };
}, null, 'the Glider page');
const lit = (G) => G.tiles.find((r) => r[1])?.[0] ?? null;
const glider = async (t) => { if (!(await read(t)).glider) { await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400); } };

try {
  const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, settings: null, init: [[once, FIRST]], ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  await t.pause(1200);
  await glider(t);
  let G = await read(t);
  check(G.crafts.join() === 'hang:false,sailplane:true,para:false' && G.flight === 0, `first visit: Hang glider, Sailplane lit, Paraglider; no flight switch (${G.crafts.join()}; ${G.flight})`);
  const C = G.craftBoxes, amber = (f) => /^rgb\(24[0-9], 1[89][0-9], 9[0-9]\)$/.test(f);
  check(C.length === 3 && C.every((c) => c.icon && c.icon[1] + c.icon[3] <= c.name[1] + 1 && c.box[3] >= 44 && !c.cut) && C.every((c) => Math.abs(c.box[2] - C[0].box[2]) <= 1 && c.box[1] === C[0].box[1]),
    `the crafts: three equal columns, each its icon over its name, 44 px or more, no name cut (${JSON.stringify(C.map((c) => [c.box, c.icon]))})`);
  check(!amber(C[0].lit) && amber(C[1].lit) && !amber(C[2].lit), `the chosen craft's cell amber, the others clear (${C.map((c) => c.lit).join(' | ')})`);
  check(lit(G) === 'free' && G.place, 'Sailplane starts in Free flight with the start picker');
  check(G.tiles.map(r => r[0]).join() === 'free', 'no incompatible course on Sailplane');
  await t.page.click('#lk-load .lk-craft[data-craft=hang]'); await t.pause(300);
  await t.page.click('#lk-load .lk-ledger [data-cs=narrows]'); await t.pause(400); G = await read(t);
  check(G.tiles.map((r) => r[0]).join() === 'narrows,pine-skim,tea-time,runway-18,free' && lit(G) === 'narrows', `the courses up front, Free flight last, The Narrows lit (${JSON.stringify(G.tiles)})`);
  check(G.tiles[0][2] === 'Ring run · Emerald Bay' && G.tiles[3][2] === 'Spot landing · South Lake' && G.tiles[4][2] === 'Fly anywhere', `each tile its kind and shore (${G.tiles.map((r) => r[2]).join(' | ')})`);
  check(!G.place && /^Fly The Narrows$/i.test(G.go), `no Start row for a course; the go button reads ${G.go}`);
  check(G.wide <= 0 && G.cardWide <= 0 && !G.cardScrolls && G.goB <= G.h, `nothing past the card's edge or scrolling sideways (page ${G.wide}, ledger ${G.cardWide} px, card scrolls ${G.cardScrolls}); the go button on screen (ends ${G.goB} of ${G.h})`);
  check(G.birth === 'fannette', `The Narrows' start picked (${G.birth})`);
  // a tile is its place
  await t.page.click('#lk-load .lk-ledger [data-cs="runway-18"]'); await t.pause(400); G = await read(t);
  check(lit(G) === 'runway-18' && G.birth === 'ski-run' && /^Fly Runway 18$/i.test(G.go), `Runway 18: its start Off Ski Run picked (${G.birth}), the go button ${G.go}`);
  await t.page.click('#lk-load .lk-ledger [data-cs=narrows]'); await t.pause(400); G = await read(t);
  check(lit(G) === 'narrows' && G.birth === 'fannette', `The Narrows again: Off Fannette (${G.birth})`);
  await t.page.click('#lk-load .lk-ledger [data-cs=free]'); await t.pause(400); G = await read(t);
  check(lit(G) === 'free' && G.place?.sub && /Off Fannette/.test(G.place.text) && /^Launch$/i.test(G.go), `Free flight: the Start row under it (${JSON.stringify(G.place)}), the go button ${G.go}`);
  // the whole card on screen at 1280 x 720 with Free flight's seven starts: the lists scroll inside their own areas, the go button, the
  // page links and the foot (Support Velia, GitHub, the version) stay inside the window
  const fit = await t.eval(() => { const q = (s) => document.querySelector(`#lk-load ${s}`)?.getBoundingClientRect(), sts = document.querySelector('#lk-load .sl .sts');
    const links = [...document.querySelectorAll('#lk-load .lk-links > .lk-link:not(.lk-go)')].filter((x) => x.getClientRects().length).pop()?.getBoundingClientRect();
    return { h: innerHeight, go: Math.round(q('.lk-links .lk-go').bottom), links: Math.round(links?.bottom ?? 1e9), foot: Math.round(q('.lk-foot').bottom), starts: [sts.clientHeight, sts.scrollHeight] }; }, null, 'the card\'s fit');
  check(fit.go <= fit.h && fit.links <= fit.h && fit.foot <= fit.h && fit.starts[1] > fit.starts[0],
    `Free flight at 1280 x 720: the go button, the links and the foot on screen (${fit.go}, ${fit.links}, ${fit.foot} of ${fit.h}), the starts scroll in their area (${fit.starts.join(' of ')} px)`);
  // the keys: the arrows pick the next tile
  await t.page.click('#lk-load .lk-ledger [data-cs=narrows]'); await t.pause(300);
  await t.page.focus('#lk-load .lk-ledger [data-cs=narrows]'); await t.page.keyboard.press('ArrowDown'); await t.pause(300); G = await read(t);
  check(lit(G) === 'pine-skim' && G.focus === 'pine-skim', `↓ picks Pine skim and keeps the focus on it (${lit(G)}, ${G.focus})`);
  // a craft a course does not allow
  await t.page.click('#lk-load .lk-craft[data-craft=sailplane]'); await t.pause(300); G = await read(t);
  check(lit(G) === 'free' && /^Launch$/i.test(G.go), 'choosing Sailplane exits an incompatible course');
  check(G.tiles.map(r => r[0]).join() === 'free' && G.crafts[1] === 'sailplane:true', 'Sailplane remains selected after leaving Pine skim');
  await t.page.click('#lk-load .lk-craft[data-craft=para]'); await t.pause(300); G = await read(t);
  check(G.tiles.map(r => r[0]).join() === 'narrows,tea-time,runway-18,free', 'Paraglider shows its three courses and Free flight');
  await t.page.click('#lk-load .lk-ledger [data-cs="tea-time"]'); await t.pause(300);
  await t.reload(); await t.pause(1200); await glider(t); G = await read(t);
  check(lit(G) === 'tea-time' && G.crafts.join() === 'hang:false,sailplane:false,para:true', `after a reload: Tea time and the Paraglider kept (${lit(G)}; ${G.crafts.join()})`);
  await t.page.click('#lk-load .lk-ledger [data-cs=free]'); await t.pause(300);
  await t.reload(); await t.pause(1200); await glider(t); G = await read(t);
  check(lit(G) === 'free' && !!G.place, `after a reload: Free flight kept (${lit(G)})`);
  check(t.errors.length === 0, `no page errors (${t.errors.join(' | ')})`);
  await t.close();
} catch (e) {
  check(false, `the run stopped: ${String(e?.message ?? e).split('\n')[0]}`);
}
await h.done();
