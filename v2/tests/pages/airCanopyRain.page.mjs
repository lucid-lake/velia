// Ski Run, mature squall. Water on the aircraft follows the aircraft through
// a view switch. The chase lens has its own water. The pilot sees only glass.
import { harness } from './lib/harness.mjs';

const h = await harness();
const { check } = h;
const Q = 'seed=1&attract=0&fv=1&once=0&chatter=0&mute=1&stage=off&cinema=0&quality=high&birth=ski-run&hour=15&weather=storm&stormref=9407,5786&stormt=150';
const t = await h.boot({ viewport: [1280, 720], query: Q, person: true, settings: { _v: 2, welcomed: true, introShown: true, goalDone: true, cruiseOffered: true, proOffered: true, gliderCourse: '', glider: 'sailplane', launchWinch: true },
  ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
await t.pause(1200);
await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
await t.page.click('#lk-load .lk-links .lk-go');
await t.until(() => { const g = window.__velia.played.get?.('glider')?.stats?.(); return !!(g?.active && !window.__velia.airLoading?.()?.shown && ['stand', 'aloft', 'winch'].includes(g.state)); },
  null, { what: 'the sailplane flying', within: 90, timeout: 300000, step: 0.25, alsoWall: true });
await t.sailFor(1);
await t.page.keyboard.press('r'); await t.sailFor(3);
if (await t.eval(() => !!document.getElementById('lk-help')?.checkVisibility(), null, 'the keys panel')) { await t.page.keyboard.press('h'); await t.pause(300); }

const sample = () => t.eval(() => {
  const v = window.__velia, g = v._stats().glider;
  return { ...g.render.canopyRain, sink: v.played.get('glider').stats().air.terms.storm, view: g.view, lens: v.lens.amount, rain: v.storm.weather.rain };
}, null, 'glass, camera and storm');
// Launch selection can route around the cell. Put the wet-glass
// measurement at its actual centre, regardless of the route chosen.
await t.eval(() => {
  const v = window.__velia, [x, z] = v.storm.weather.cell;
  v.played.get('glider').place({ x, y: 870, z, heading: 0, speed: 26, climb: -1 });
}, null, 'under the moving cell');
// Sailplane launches in the pilot view and retry preserves it.
await t.sailFor(2);
const wet = await sample();
check(wet.view === 'eye' && wet.lens === 0 && wet.rain > 0.5 && wet.wet > 0.4 && wet.aft > 5,
  `only the canopy carries water in seated view (${JSON.stringify(wet)})`);
check(wet.sink < -0.5, `the rain core also produces sink at the wing (${wet.sink} m/s)`);
await t.page.emulateMedia({ reducedMotion: 'reduce' });
await t.sailFor(0.25);
check((await sample()).wet === 0, 'reduced motion clears the moving water');
await t.page.emulateMedia({ reducedMotion: 'no-preference' });
await t.sailFor(2);
const back = await sample();
await t.page.keyboard.press('c');
await t.sailFor(1);
const tip = await sample();
check(back.wet > 0.4 && tip.wet > 0.4 && tip.view === 'tip' && tip.phase > back.phase && tip.lens > 0,
  `wingtip camera has a lens, canopy stays wet (${JSON.stringify(tip)})`);
await t.eval(() => window.__velia.weatherMenu.pick('fair'), null, 'end squall');
await t.sailFor(2);
const drying = await sample();
// Fair starts the clearing arc. Time the drain from the last rainfall.
await t.until(() => window.__velia.storm.weather.rain === 0, null,
  { what: 'rain stopped', within: 30, step: 0.25, timeout: 120000, alsoWall: true });
const lastDrop = await sample();
await t.sailFor(8);
const clear = await sample();
check(drying.wet > 0 && drying.wet < tip.wet && lastDrop.wet < drying.wet && clear.rain === 0 && clear.wet < 0.05,
  `film drains as rain stops (${tip.wet} → ${drying.wet} → ${lastDrop.wet} → ${clear.wet})`);
await t.page.keyboard.press('t');
await t.sailFor(2);
check(await t.eval(() => window.__velia.played.as === 'boat' && !window.__velia._stats().glider?.render?.canopyRain?.wet, null, 'boat'),
  'leaving flight releases canopy water');
await t.close();
await h.done();
