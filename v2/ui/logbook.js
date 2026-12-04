// Sail's logbook on v2 (fix(v2): LOG, owner 2026-11-13: "click Log button nothing happen"): v1's src/sail/logbook.js
// (attachLogbook) as it is, on a core made of v2's parts. It is three-free, so v1's own code records here what it records on v1:
//   the finds        the places and moments (discoveries.js on the boat's state stream each frame; the first tack, the first
//                    gust, round the island, past sunset, aground …), each with its picture: the frame just drawn, grabbed in
//                    the render's own task (main.js calls m4.afterFrame(canvas) after the frame is submitted) and treated in
//                    v1's worker; the find said in the skipper's line ("First tack — in the logbook", the L as a small cap)
//   today's line     the boat's position and speed every 1.5 s of sim time (the chart page's line, "today · n nm"); kept as
//                    the faint "last sail" on pagehide
//   seamanship       the skill model's mastered skills (the skipper's pencilled margin notes, signed) and the challenges
//   sailor's words   the terms met (ui.words)
// The same store as v1 (localStorage 'lakeshore.logbook.v1', 'lakeshore.challenges.v1'; the skills and words keep theirs), so one
// origin's log is one log. ?logbook=reset and ?challenges=reset as v1's. Live pages only (a headless capture never builds it).
// What v1's world gives the logbook and v2 does not build (the lake's landmarks, the traced shoreline, the harbour's plan) is v1's
// own result baked once (logbookWorld.json, tools/v2-logbook-bake.mjs); the heights and the line of sight read v2's terrain.
// The binoculars' sight finds (the ruin, the waterfall, the house, the light, the harbour held 1 s in the glasses' middle) come from
// ui/captain.js's aim, as v1's. Not on v2 yet (each is v1's and checks for its system): the far sails (no traffic),
// the Milky Way (no milkyway aim), the July 4th show and a kayak bump (their systems come later:
// the entries show on v1's rules), the postcards' sounds and the page turn (no audio).
//   const log = createV2Logbook({ ui, B, terrain, clock, windField, view, sun });
//   each frame: log.update(); after each frame is submitted: log.afterFrame(canvas)
import { attachLogbook } from '../../src/sail/logbook.js';
import { CURRENT_WATERS } from '../../src/sim/waters/current.js';
import { FLAGS } from '../../src/sim/core/flags.js';
import WORLD from './logbookWorld.json' with { type: 'json' };
import { createLogBook } from './book.js';
import { createVoyageLog } from './voyageLog.js';
import { SKILLS } from '../../src/sail/skills.js';
import { CHALLENGES } from '../../src/sail/challenges.js';
import { PLACE } from '../../src/sim/place.js';
import { FACTS } from './loadFacts.js';
import { NAMES } from './chart/chartModel.js';
import { feature } from '../../src/core/features.js';
import { openOver, pagePlace } from './lakePage.js';   // the book opens as a page over the live lake

export { WORLD };

// a camera's quaternion from its forward (the shortest arc from v1's −z): v1's camSample turns it back into the forward; the
// roll is not read (discoveries.js builds its own up)
export function quatFromForward(f, out = { x: 0, y: 0, z: 0, w: 1 }) {
  const l = Math.hypot(f[0], f[1], f[2]) || 1, fx = f[0] / l, fy = f[1] / l, fz = f[2] / l;
  if (fz > 1 - 1e-9) { out.x = 0; out.y = 1; out.z = 0; out.w = 0; return out; }   // looking down +z: a half turn about y
  let x = fy, y = -fx, z = 0, w = 1 - fz;   // cross((0, 0, −1), f), 1 + dot((0, 0, −1), f)
  const n = Math.hypot(x, y, z, w); x /= n; y /= n; z /= n; w /= n;
  out.x = x; out.y = y; out.z = z; out.w = w; return out;
}

// v1's terrain object as the logbook reads it: v2's heights, v1's baked lake and landmarks
export function terrainFor(heightAt, world = WORLD) {
  const T = world.terrain;
  return { heightAt, lake: T.lake, landmarks: T.landmarks, mouth: T.mouth, waterfall: () => T.waterfall };
}

// aground (v1's grounding.js consumeAground): the bottom's mode turning 'aground', read from the ground's state, never its event
// queue (that is the grounding's own when v2 has it)
export function groundWatch(ground) {
  let was = ground?.state?.mode ?? 'afloat', pending = false;
  return {
    tick() { const m = ground?.state?.mode ?? 'afloat'; if (m === 'aground' && was !== 'aground') pending = true; was = m; },
    consumeAground() { const v = pending; pending = false; return v; },
  };
}

// ui: Sail's UI (sail.js: services, hint, skills, words); B: the boat (v2/sim/boat.js); view(): the camera now { pos, target, fov,
// aspect }; sun(): { elevDeg }
export function createV2Logbook({ ui, B, terrain, clock, windField = null, view = () => null, sun = () => null, flags = FLAGS, world = WORLD, now = () => performance.now(), tessie = null }) {
  const frames = [];   // core.afterFrame's callbacks, run with the canvas after the next frame
  const quat = { x: 0, y: 0, z: 0, w: 1 }, pos = { x: 0, y: 0, z: 0 }, fwd = [0, 0, -1];
  const camera = {
    get quaternion() { const v = view(); if (v) { fwd[0] = v.target[0] - v.pos[0]; fwd[1] = v.target[1] - v.pos[1]; fwd[2] = v.target[2] - v.pos[2]; } return quatFromForward(fwd, quat); },
    get position() { const v = view(); if (v) { pos.x = v.pos[0]; pos.y = v.pos[1]; pos.z = v.pos[2]; } return pos; },
    get fov() { return view()?.fov ?? 50; }, get aspect() { return view()?.aspect ?? 16 / 9; },
  };
  const elev = () => sun()?.elevDeg ?? null;
  const core = {
    flags, services: ui.services, waters: CURRENT_WATERS,
    terrain: terrainFor((x, z) => terrain.field.height(x, z), world),
    shoreline: { layout: world.shoreline }, harbour: { layout: world.harbour },
    traffic: null, camera, audio: null, milkyway: null,
    get time() { return B.t; },
    get sun() { const e = elev(); return e == null ? null : { elevationDeg: e, hour: clock.hour }; },
    get sunWorld() { const e = elev() ?? 30; return { y: Math.sin(e * Math.PI / 180) }; },
    get HOUR() { return clock.hour; }, T0: 0,
    afterFrame: (fn) => { frames.push(fn); },
  };
  const ground = groundWatch(B.ground);
  const controls = {
    hint: ui.hint, skills: ui.skills, words: ui.words, grounding: ground,
    // #5: the binoculars (ui/captain.js, 'captainTools'): their aim while fully raised, for v1's sight finds; the dwell on the real clock
    get tools() { return ui.services.get('captainTools') ?? null; }, feel: { get t() { return now() / 1000; } },
    get simT() { return B.t; }, get level() { return windField?.level ?? null; }, get pro() { return ui.pro; },
    // the cups' hunts: the Logbook's corners page, read from the page's 'hunts' service when shown
    corners: { pages: () => ui.services.get('hunts')?.pages?.() ?? [] },
    // the Tessie RPG (phase 1, ?tessierpg=1): a fifth page, her bounty, level and skills (ui/tessieLog.js tessiePage, made by m4.js)
    tessie,
  };
  const att = attachLogbook(core, { phys: B.phys, sfx: null }, controls, { key: false });   // no L key on v2: Menu › Logbook, the wind dial
  const api = ui.services.get('logbook');
  // the voyage log: written as the boat sails (the boat played, no card over the lake), kept in the logbook's save
  const S = ui.services, records = api.logbook;
  const voyages = createVoyageLog({ store: records, state: () => B.phys.state, simT: () => B.t, hour: () => clock.hour, date: () => PLACE.date,
    active: () => (S.get('played')?.as ?? 'boat') === 'boat', paused: () => cardUp(S), names: NAMES.filter((n) => n.cls !== 'C'), entries: () => records.entries,
    corners: () => S.get('hunts')?.pages?.() ?? [], anchored: () => !!S.get('seamanship')?.anchoredNow });
  const book = mountBook({ ui, B, api, tessie, voyages });
  return {
    get logbook() { return api.logbook; }, get api() { return api; }, get track() { return att.track; }, core, book, voyages,
    update() { ground.tick(); att.update(); voyages.update(); book.update(); },
    afterFrame(canvas) { if (!frames.length) return; for (const fn of frames.splice(0)) fn(canvas); },
    dispose() { book.dispose(); voyages.dispose(); att.dispose(); },
  };
}

// ---- the book (ui/book.js) over v1's records ----
// The card v1 draws (src/ui/logbook.js) keeps the records (the finds, the save, the line) and leaves the page: the book draws them.
// The service's logbook becomes the book's face with the records' calls behind it, so every opener (the Menu, the dock, the wind
// dial, Tessie's door) opens the book.
// the Menu card is up (the home card or the in-play Menu): the voyage log rests while it is
export function cardUp(services, doc = globalThis.document) {
  const ld = doc?.getElementById?.('lk-load');
  if (services?.get?.('menu')?.isOpen) return true;
  return !!ld && !ld.hasAttribute('data-off') && ld.dataset.state !== 'gone';   // the loading card, the home card, the in-play Menu (closing: data-off)
}
// the activity: the card's pick while it is up, else the one played
export function activityFor(services, doc = globalThis.document) {
  const pick = services?.get?.('vesselPick')?.get?.();
  if (cardUp(services, doc) && pick != null) return pick === 'tessie' ? 'tessie' : 'boat';
  return services?.get?.('played')?.as === 'tessie' ? 'tessie' : 'boat';
}
// where the book opens: Setup's place on a desktop and a tablet, the live lake and the boat on its right (ui/lakePage.js); a phone's
// book fills its screen
const bookPlace = (doc = globalThis.document) => (feature('setupScene').on ? pagePlace(doc?.defaultView?.innerWidth ?? 1280) : null);
export function mountBook({ ui, B, api, tessie = null, voyages = null }) {
  const L = api.logbook, S = ui.services;
  let endOver = null;
  const bests = () => Object.fromEntries(Object.entries(api.challenges?.bests ?? {}).map(([k, v]) => [k, v?.label ?? v]));
  // what v2 cannot give yet (no night-sky aim, no far sailboats in the glasses, no show or kayak moments, no AI sloop to race): never
  // listed until found, so no page asks for the impossible
  const NOT_YET = new Set(['milkyway', 'fireworks', 'kayak']), notYet = (e) => NOT_YET.has(e.id) || e.name === 'a far sail';   // the far sail by its name (its id is a mode's word)
  const view = createLogBook({
    entries: () => L.entries.filter((e) => !notYet(e) || e.foundAt), chart: api.chart, track: () => api.track, lastTrack: () => L.lastTrack,
    position: () => ({ x: B.phys.state.x, z: B.phys.state.z, heading: B.phys.state.heading }),
    seamanship: { skills: SKILLS, get challenges() { const b = bests(); return CHALLENGES.filter((c) => c.id !== 'sloop' || b.sloop != null); }, state: () => ({ mastered: ui.skills?.masteredAll ?? {}, bests: bests() }) },
    words: ui.words ?? null, corners: () => S.get('hunts')?.pages?.() ?? [], tessie, voyages,
    facts: FACTS, names: NAMES.filter((n) => n.cls !== 'C' && !(n.cls === 'A' && n.kind === 'water')), notes: () => L.lines,
    activity: () => activityFor(S), place: () => bookPlace(),
    date: () => PLACE.date,
    // the page over the live lake while it is open (the Menu card aside, the boat framed right of its fore-edge tabs)
    onOpen: () => { endOver?.(); endOver = openOver('logbook', view.el.querySelector('.lb-tabs')); api.opened?.(); },
    onClose: () => { endOver?.(); endOver = null; api.closed?.(); },
  });
  L.el?.remove();   // v1's card stays as the records' keeper, off the page
  api.logbook = {
    open: () => view.open(), close: () => view.close(), toggle: () => view.toggle(), show: (p) => view.show(p),
    get isOpen() { return view.isOpen; }, get state() { return view.state; }, get el() { return view.el; },
    get page() { return view.page; }, set page(p) { view.page = p; },
    refreshSeamanship: () => view.refresh(), refreshWords: () => view.refresh(), refreshTessie: () => view.refresh(),
    pin(what) { if (what === 'sea' || what === 'words' || what === 'tessie') view.show(what); else view.open(); },
    record: (...a) => L.record(...a), note: (t) => L.note(t), get lines() { return L.lines; }, setTrack: (p) => L.setTrack(p), endSession: () => L.endSession(),
    found: (id) => L.found(id), get entries() { return L.entries; }, get memoryOnly() { return L.memoryOnly; }, get lastTrack() { return L.lastTrack; },
    data: (k) => L.data(k), setData: (k, v) => L.setData(k, v), play: () => {}, dispose: () => { endOver?.(); endOver = null; view.dispose(); },
    records: L, book: view,
  };
  return view;
}
