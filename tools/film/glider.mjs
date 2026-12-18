// The glider take runner: one scripted, seeded flight per shot file (tools/film/glider-shots/*.json; the format is in
// glider-shot.mjs), frame-stepped on the page's test clock and written as 1080p60.
//   node tools/film/glider.mjs --shot tools/film/glider-shots/ramp-run.json --out <dir> [--base http://127.0.0.1:<port>]
//        [--frames n] [--keep-frames] [--no-encode] [--stills 0.5,2,3.5] [--probe [s]] [--sheet 0.25]
// --probe: the framing check before a full render: the take's page drawn 720 px high, 1 s of it from s seconds in (0: frame 0;
// the frames before are flown and not written; --frames n: n frames of it), one still from its middle (or --stills), no clip.
// It opens the real page (never a capture page: the menu card, the Launch and the launch are the game's own), clicks the card's
// craft, flight and course, waits for the shot's start, closes the keys panel, sets the view, flies the shot's inputs and steps
// one frame of 1/fps s at a time; each frame is a screenshot of the page (PNG), then ffmpeg makes the clip. A film camera
// (gliderCam.mjs) rides on ?filmcam=1: the runner hands the page a pose a frame. A shot's "pilot" (pilot.mjs) flies it with the
// player's own keys: each frame the craft's state is read, the pilot says which keys are down, and the runner presses and lets go
// of the real keys (Playwright's keyboard) before the frame is stepped; its "card" manoeuvre is the runner's mouse on the menu card.
// On a piloted take the page's CSS motion (the card's, the HUD's) is stepped on the take's clock too, a frame's time a frame.
// --sheet s: a contact sheet of the clip, a frame every s seconds, six to a row (<name>-sheet-<s>s.jpg). Without --base it starts its own Vite
// (LAKESHORE_PORT fixes the port) and stops it at the end.
// Writes into --out: <name>.mp4 (H.264 High, BT.709, 60 fps, silent), <name>-sheet.jpg (six frames), <name>-<t>s.png stills,
// <name>.json (the cut log: the URL, the seed, the settings, the frame range, the craft and the camera twice a second, three
// frames' hashes) and one line appended to cut-log.jsonl.
// --camera <name>: the take shot from that one of the shot's "cameras" (the same seeded flight from another eye; the files are
// named <name>-<camera>). The cut log's "track" is the craft's place, heading and bank at every written frame: the same on every
// camera of one flight (glider-cams.mjs renders several and checks it). A shot's "speed" (0.5: slow motion) steps the flight that
// much of a frame's time a frame; every time in the shot file and on this command line stays in the flight's seconds.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, rmSync, copyFileSync, existsSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { ROOT, startVite, onSignals } from '../lib/serve.mjs';
import { harness, SEEN } from '../../v2/tests/pages/lib/harness.mjs';
import { GliderRig, HeadRig, fixedEye, ahead } from './gliderCam.mjs';
import { takeQuery, takeFrames, takeRate, withCamera, flightRow, cleanCss, frameSize, prerollRuns, cardSteps } from './glider-shot.mjs';
import { createPilot } from './pilot.mjs';
import { ARCADE } from '../../v2/sim/glider/arcade.js';
import { courseOf } from '../../v2/sim/flightCourses.js';

const argv = process.argv.slice(2), args = {};
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2), v = argv[i + 1]; if (v === undefined || v.startsWith('--')) args[k] = true; else { args[k] = v; i++; } }
if (!args.shot || !args.out) { console.log('node tools/film/glider.mjs --shot <file.json> --out <dir> [--base url] [--frames n] [--keep-frames] [--no-encode] [--stills t,t] [--probe [s]] [--sheet s]'); process.exit(2); }

const shot = withCamera(JSON.parse(readFileSync(resolve(ROOT, args.shot), 'utf8')), args.camera);
if (shot.head && shot.camera) { console.log('a shot\'s "head" rides the game\'s own eye: a shot with a "camera" has none'); process.exit(2); }
// fps: the frames stepped a second of flight (a slow-motion take steps more of them than its clip plays a second)
const out = resolve(args.out), fps = takeRate(shot), dt = 1 / fps, probe = args.probe != null, from = probe && args.probe !== true ? Math.round(Number(args.probe) * fps) : 0;
const total = Math.min(takeFrames(shot), probe ? from + Number(args.frames ?? fps) : Number(args.frames ?? Infinity));
const { size: [W, H], scale, page: [VW, VH] } = frameSize(shot, probe ? 720 : null), dir = resolve(out, `${shot.name}-frames`), DEG = Math.PI / 180, WARM_S = 0.25;
const frame = (i) => resolve(dir, `f${String(i).padStart(5, '0')}.png`);
mkdirSync(out, { recursive: true });
if (existsSync(dir)) rmSync(dir, { recursive: true });
mkdirSync(dir);

const vite = args.base ? null : await startVite({ v2: true, tag: 'film' });
if (vite) onSignals(vite.stop);
const base = args.base ?? vite.base, h = await harness({ base });
const settings = { ...SEEN, ...shot.settings }, query = takeQuery(shot).replace(/&testclock=1$/, '');   // the harness adds the test clock
const G = (fn, arg) => `(${fn})(window.__velia.played.get('glider'), ${JSON.stringify(arg ?? null)})`;
// The take's clocks pinned (the shot's "pin"): a Launch's load takes a different count of frames each run, so the sim clock (the
// wind's, the water's) and the day's hour stand a little differently when the craft first flies. The sim clock is stepped on to
// the pin, the hour set to the URL's, and the flight begun again from there: a course from its
// countdown, a winch launch from its line-up; a pilot on the ramp has only stood. Answers the clocks as pinned, for the cut log.
async function pin(t, glider, stats, s) {
  const clockT = () => t.eval(() => window.__velia.clock.t, null, 'the sim clock');
  const at = await clockT();
  if (at > shot.pin) throw new Error(`the pin: the launch ended at ${at.toFixed(2)} s of sim time, past "pin": ${shot.pin}`);
  // the sim clock runs at the game's speed, so the frames to the pin are counted on the clock itself: quarter seconds, then steps
  // too short to carry it past; a quarter second (15 frames), then 12 steps, an answer, so a loaded machine's slow frames stay inside a step's budget
  while (await t.eval(async (to) => { const c = window.__velia.clock; if (c.t < to - 0.6) await window.__velia.advance(0.25); return c.t < to - 0.6; }, shot.pin, 'the frames to the pin')) { /* on */ }
  while (await t.eval(async (to) => { const c = window.__velia.clock; for (let i = 0; i < 12 && c.t < to - 1e-6; i++) await window.__velia.advance(1 / 240); return c.t < to - 1e-6; }, shot.pin, 'the last steps to the pin')) { /* on */ }
  if (s.course) {
    if (!await glider((g, id) => g.startCourse(id), s.course.id, 'the course begun again')) throw new Error('the pin: the course did not begin again');
    await t.sailFor(0.5);   // into the veil, the old run still on
    await t.until(() => { const c = window.__velia.played.get('glider').stats().course; return c?.state === 'countdown' && c.wait <= 2.5; }, null, { what: 'the pin: the course\'s countdown again', within: 10, step: 1 / 60 });
  }
  // the take's light: a course turns the page to its own hour at its start, and the take turns it on to the shot's (the course's
  // wind and lift stay its own)
  await t.eval((h) => window.__velia.clock.setHour(h), shot.url.hour, 'the hour pinned');
  if (!s.course) {
    if (s.state === 'winch' && !shot.place) {
      await glider((g) => g.again(), null, 'the launch again');
      await t.sailFor(0.5);
      await t.until(() => { const g = window.__velia.played.get('glider').stats(); return g.state === 'winch' && g.winch?.state === 'wait' && !g.winch.held; }, null, { what: 'the pin: lined up again', within: 20, step: 1 / 60 });
    } else if (s.state === 'aloft' && !shot.place) throw new Error('the pin: a free flight is pinned by its "place"');
  }
  const now = await stats();
  return { asked: shot.pin, clockT: +(await clockT()).toFixed(4), hour: now.hour };
}
// the take's pilot (the shot's "pilot"): its thumbs on the page's keys, its mouse on the menu card
const pilot = shot.pilot ? createPilot(shot.pilot, { flight: shot.flight === 'sim' ? 'pro' : 'arcade', glideDeg: (ARCADE[shot.craft] ?? ARCADE.hang).glideDeg, gates: shot.course ? courseOf(shot.course)?.gates ?? null : null }) : null;
const rec = { shot: shot.name, url: `/?${query}&testclock=1`, seed: shot.url.seed ?? 1, settings, size: [W, H], fps, frames: [from, total - 1], preroll: shot.preroll ?? 0, samples: [], hashes: {} };
let code = 0;
try {
  const t = await h.boot({ viewport: [VW, VH], query, person: true, settings, context: { deviceScaleFactor: scale },
    ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  const stats = () => t.eval(() => window.__velia.played.get?.('glider')?.stats?.() ?? null, null, 'the glider\'s stats');
  const glider = (fn, arg, what) => t.page.evaluate(G(fn, arg)).catch((e) => { throw new Error(`${what}: ${e.message}`); });
  await t.pause(1200);   // the card's own fade

  // ---- the hands: one input of the take's timeline ----
  const act = async (e) => {
    if (e.hold) await glider((g, k) => g.hold(k), e.hold, 'hold');
    for (const k of e.down ?? []) await t.page.keyboard.down(k);   // a player's real keys: down and up on their own times
    for (const k of e.up ?? []) await t.page.keyboard.up(k);
    if (e.run) await glider((g) => g.runNow(), null, 'the run');
    if (e.auto != null) await glider((g, on) => g.autopilot(on), !!e.auto, 'the scripted pilot');
    if (e.key) await t.page.keyboard.press(e.key);
    if (e.click) { if (shot.ui && shot.cursor) ui.push({ click: e.click, s: 0 }); else await t.page.click(e.click); }   // a cursor card take: the eased pointer
  };
  const inputs = [...(shot.inputs ?? [])].sort((a, b) => a.t - b.t);
  let next = 0;
  const due = async (now) => { while (next < inputs.length && inputs[next].t <= now + 1e-9) await act(inputs[next++]); };

  // ---- the pilot's hands: the real keys, down and up as the pilot says, before each frame; the mouse on the menu card ----
  const down = new Set(), ui = [], mouse = [VW * 0.62, VH * 0.58];
  let st = null, lastBeat = null, drift = 0;
  if (pilot) Object.assign(rec, { beats: [], keys: [] });
  // a card step a frame: a key pressed, or the pointer eased to the control over MOVE_S, pressed and let go, then the step's own wait
  const MOVE_F = Math.round((shot.cursorMove ?? 0.5) * fps), PRESS_F = Math.round(0.08 * fps);
  async function cardTick() {
    const e = ui[0];
    if (!e) return false;
    e.f = (e.f ?? 0) + 1;
    const rest = Math.round(e.s * fps);
    if (e.key) { if (e.f === 1) await t.page.keyboard.press(e.key); if (e.f >= rest) ui.shift(); return true; }
    if (!e.to) {
      const box = await t.page.locator(e.click).first().boundingBox().catch(() => null);
      if (!box) { e.f = 0; e.waited = (e.waited ?? 0) + 1; if (e.waited > 3 * fps) throw new Error(`the card: nothing to click at ${e.click}`); return true; }   // not drawn yet: waited for, 3 s at most
      e.from = [...mouse]; e.to = [box.x + box.width / 2, box.y + box.height / 2];
    }
    const u = Math.min(1, e.f / MOVE_F), k = u * u * (3 - 2 * u);
    mouse[0] = e.from[0] + (e.to[0] - e.from[0]) * k; mouse[1] = e.from[1] + (e.to[1] - e.from[1]) * k;
    await t.page.mouse.move(mouse[0], mouse[1]);
    if (e.f === MOVE_F + PRESS_F) await t.page.mouse.down();
    if (e.f === MOVE_F + 2 * PRESS_F) await t.page.mouse.up();
    if (e.f >= MOVE_F + 2 * PRESS_F + rest) ui.shift();
    return true;
  }
  async function hands(tSec) {
    if (!pilot) return;
    const busy = await cardTick();
    if (shot.cursor) await t.page.evaluate((on) => document.getElementById('film-cursor')?.toggleAttribute('data-on', on), busy);
    const k = pilot.step({ ...st, t: tSec, dt, busy });
    if (k.card) ui.push(...cardSteps(k.card));
    for (const c of [...down]) if (!k.hold.includes(c)) { await t.page.keyboard.up(c); down.delete(c); }
    for (const c of k.hold) if (!down.has(c)) { await t.page.keyboard.down(c); down.add(c); }
    for (const c of k.tap) await t.page.keyboard.press(c);
    if (k.beat !== lastBeat) { rec.beats.push({ t: +tSec.toFixed(3), beat: k.beat }); lastBeat = k.beat; }
    const held = [...k.hold, ...k.tap.map((c) => `${c}!`)].join('+');
    if (held !== rec.keys.at(-1)?.keys) rec.keys.push({ t: +tSec.toFixed(3), keys: held });
    return k;
  }
  // m frames stepped (the film camera's pose first); answers where the craft is drawn; with a pilot, its state for the next frame
  // too, and the page's CSS motion stepped with each frame (its animations paused and moved a frame's time on, ended at their end)
  const stepFrames = async (pose, m = 1) => {
    const r = await t.page.evaluate(G(async (g, [p, d, m, fly]) => {
      if (p) g.film(p);
      for (let i = 0; i < m; i++) {
        if (fly) for (const a of document.getAnimations()) {
          const end = a.effect?.getComputedTiming().endTime, to = (Number(a.currentTime) || 0) + d * 1000;
          if (a.playState === 'finished' || a.playState === 'idle') continue;
          if (Number.isFinite(end) && to >= end) a.finish(); else { a.pause(); a.currentTime = to; }
        }
        await window.__velia.advance(d);
      }
      if (!fly) return { craft: g?.film() ?? null, st: null };
      const s = g.stats(), c = s.craft, k = g.craft, D = 180 / Math.PI, h = g.hands;
      const flown = c && k ? { x: k.p.x, y: k.p.y, z: k.p.z, heading: ((k.heading * D) % 360 + 360) % 360, bank: k.bank * D, pitch: c.path, V: c.airspeed, climb: c.climb, vario: c.vario, agl: c.agl } : {};
      return { craft: g.film(), st: { ...flown, state: s.state, view: s.view, next: s.course?.next ?? null, course: s.course?.state ?? null, page: { roll: h.roll, pitch: h.pitch } } };
    }, [pose ?? null, dt, m, !!pilot]));
    if (pilot && r.st) {
      st = r.st;
      if (!ui.length && st.x != null && ['aloft', 'flare'].includes(st.state)) drift = Math.max(drift, Math.abs(st.page.roll - pilot.hands.roll), Math.abs(st.page.pitch - pilot.hands.pitch));
    }
    return r.craft;
  };

  const addCursor = () => t.page.evaluate(() => {
    const el = document.createElement('div'); el.id = 'film-cursor';
    el.innerHTML = '<svg width="22" height="30" viewBox="0 0 22 30"><path d="M2 2v22l5.6-5.2 3.7 8.6 3.5-1.5-3.7-8.5H19Z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    el.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;opacity:0;will-change:transform';
    const st = document.createElement('style'); st.textContent = '#film-cursor[data-on]{opacity:1 !important}';
    document.head.appendChild(st); document.body.appendChild(el);
    addEventListener('mousemove', (e) => { el.style.transform = `translate(${e.clientX - 2}px,${e.clientY - 2}px)`; }, true);
  });

  // ---- to the take's first frame ----
  let rig = null, craft = null;
  if (!shot.ui) {
    await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
    if (shot.craft) { await t.page.click(`#lk-load .lk-craft[data-craft=${shot.craft}]`); await t.pause(300); }
    if (shot.flight) { await t.page.click(`#lk-load .lk-fm[data-fm=${shot.flight === 'sim' ? 'pro' : 'arcade'}]`); await t.pause(300); }
    await t.page.click(`#lk-load .lk-ledger [data-cs="${shot.course ?? 'free'}"]`); await t.pause(300);   // a shot with no course: a free flight
    // the Glider page applies its default course's start; a free flight picks the URL's birth again, so Launch flies here, no reload
    if (!shot.course && shot.url?.birth) { await t.page.click('#lk-load .lk-ledger [data-lr=place]'); await t.pause(400); await t.page.click(`[data-pc="start:${shot.url.birth}"]`); await t.pause(400); }
    await t.page.click('#lk-load .lk-links .lk-go');
    const start = shot.start ?? (shot.course ? 'course' : 'aloft');
    await t.until((want) => {
      const g = window.__velia.played.get?.('glider')?.stats?.();
      if (!g?.active || window.__velia.airLoading?.()?.shown) return false;
      return want === 'course' ? g.course?.state === 'countdown' || g.course?.state === 'run' : want === 'ready' ? ['stand', 'winch', 'aloft'].includes(g.state) : g.state === want;
    }, start, { what: `the launch: ${start}, the loading screen gone`, within: 120, timeout: 300000, step: 0.25, alsoWall: true });
    await t.sailFor(1);   // the veil up
    const s = await stats();
    if (shot.craft && s.craftId !== shot.craft || (shot.course ?? null) !== (s.course?.id ?? null)) throw new Error(`the card's picks did not fly: ${s.craftId}, ${s.course?.id ?? 'free flight'}`);
    Object.assign(rec, { craft: s.craftId, course: s.course?.id ?? null, flight: s.mode, launch: s.launch });
    if (shot.pin != null) rec.pin = await pin(t, glider, stats, s);
    if (!shot.panel && await t.eval(() => !!document.getElementById('lk-help')?.checkVisibility(), null, 'the keys panel')) { await t.page.keyboard.press('h'); await t.pause(300); }
    if (shot.view && s.view !== shot.view) { await glider((g, v) => g.setView(v), shot.view, 'the view'); await t.sailFor(1.2); }
    if (shot.place) {
      const ok = await glider((g, [P, D]) => {
        const c = g.film(), f = [Math.sin(c.heading), -Math.cos(c.heading)], r = [Math.cos(c.heading), Math.sin(c.heading)];
        // off the launch's thermal column at the height asked, or off the nearest full cumulus's centre: the air moves from run to run
        const sky = P.cloud != null ? g.sky() : null, near = sky && sky.clouds.slice(0, sky.n).filter((k) => k.w >= 0.9).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z))[0];
        const o = P.column != null ? g.column(P.y) : near, east = P.column ?? P.cloud;
        if (east != null && !o) return false;
        const x = o ? o.x + east : P.x ?? c.x + f[0] * (P.ahead ?? 0) + r[0] * (P.right ?? 0), z = o ? o.z : P.z ?? c.z + f[1] * (P.ahead ?? 0) + r[1] * (P.right ?? 0);
        return g.place({ x, z, speed: P.speed, y: P.y ?? g.surface(x, z) + P.agl, bank: (P.bankDeg ?? 0) * D, heading: P.headingDeg != null ? P.headingDeg * D : c.heading + (P.turnDeg ?? 0) * D });
      }, [shot.place, DEG], 'the place');
      if (!ok) throw new Error('the place: no craft, no column or no cloud there');
    }
    if (shot.lowPass != null) await glider((g, m) => g.lowPass(m), shot.lowPass, 'the low pass');
    if (shot.marks === false) await glider((g) => g.marks(false), null, 'the course\'s marks hidden');
    if (shot.clean !== false) await t.page.addStyleTag({ content: cleanCss(shot.clean?.keep ?? []) });
    if (shot.cursor) await addCursor();
    if (pilot) await stepFrames(null, 0);   // the craft's state before the pilot's first frame
    // the preroll, flown and drawn but not captured; the camera stands for its last WARM_S, so the first frame's sky and water are this view's
    const pre = Math.max(shot.preroll ?? 0, WARM_S), n = Math.round(pre * fps), warm = shot.camera || shot.head ? Math.round(WARM_S * fps) : 0;
    let k = 0;
    for (const [count, single] of prerollRuns(n, fps, inputs.map((e) => e.t), pilot ? n : warm)) {
      for (let j = 0; j < (single ? count : 1); j++, k += single ? 1 : count) {
        await due(-(n - k) * dt);
        if (shot.head && k === n - warm) { craft = await glider((g) => g.film(), null, 'the craft'); rig = new HeadRig(shot.head, -warm * dt); }
        if (shot.camera && k === n - warm) {
          craft = await glider((g) => g.film(), null, 'the craft');
          rig = new GliderRig(shot.camera, -warm * dt);
          const eye = fixedEye(shot.camera, craft);
          if (eye?.agl != null) rig.stand(await glider((g, p) => g.surface(p[0], p[2]), eye.pos, 'the surface under the tripod') + eye.agl);
        }
        const pose = rig ? rig.pose(k === n - warm ? craft : ahead(craft, dt), k === n - warm ? 0 : dt) : undefined;
        // a run with no input, no camera and no pilot: its frames stepped in one call, each 1/fps s, none read back
        await hands(-(n - k) * dt);
        craft = await stepFrames(pose, single ? 1 : count);
      }
    }
  } else if (shot.clean) throw new Error('a card take keeps its UI: "clean" is for flights');
  if (shot.ui && shot.cursor) { await addCursor(); await t.page.mouse.move(mouse[0], mouse[1]); }

  // ---- the frames ----
  const tRender = Date.now(), track = [], hashAt = new Set([from, Math.floor((from + total) / 2), total - 1]);
  let holdLeft = Math.round((shot.holdLoading ?? 0) * fps);
  for (let i = 0; i < total; i++) {
    await due(i * dt);
    let pose = null;
    if (rig) pose = rig.pose(ahead(craft, dt), dt);
    // a card take's loading screen, held: the game's clock stands (the pack's load with it) while the screen's own motion runs on
    const held = holdLeft > 0 && await t.eval(() => { const a = window.__velia.airLoading?.(); return !!a?.shown && a.courses.length > 0; }, null, 'the loading screen');
    if (held) { holdLeft--; await new Promise((r) => setTimeout(r, 1000 * dt)); }
    else if (shot.ui && shot.cursor) {   // the pointer a frame; once the flight is up and its loading screen gone, the game's clock stepped
      const busy = await cardTick(); await t.page.evaluate((on) => document.getElementById('film-cursor')?.toggleAttribute('data-on', on), busy || ui.length > 0 || i < (shot.cursorOff ?? 0) * fps);
      const up = await t.eval(() => { const g = window.__velia?.played?.get?.('glider')?.stats?.(); return !!g?.active && !window.__velia.airLoading?.()?.shown; }, null, 'the flight up').catch(() => false);
      if (up) craft = await stepFrames(null); else await t.pause(1000 * dt);
    }
    else if (shot.ui) await t.pause(1000 * dt);   // the card's CSS runs on the wall clock
    else { await hands(i * dt); craft = await stepFrames(pose); }
    if (i < from) continue;
    await t.page.screenshot({ path: frame(i), type: 'png' });
    if (craft) track.push(flightRow(craft));
    if (hashAt.has(i)) rec.hashes[i] = createHash('sha256').update(readFileSync(frame(i))).digest('hex').slice(0, 16);
    if (i % (fps / 2) === 0) {
      const s = shot.ui ? null : await stats(), r3 = (v) => v.map((x) => +x.toFixed(2));
      rec.samples.push({ i, t: +(i * dt).toFixed(3), state: s?.state ?? 'card', ...(pilot ? { beat: lastBeat, keys: [...down] } : {}), craft: s?.craft ?? null, course: s?.course ? { state: s.course.state, next: s.course.next } : null, cam: pose?.head ? { view: s?.view ?? null, head: pose.head } : pose ? { pos: r3(pose.pos), target: r3(pose.target), fov: pose.fov } : s?.view ?? null });
      console.log(`frame ${i}/${total}  ${s?.state ?? 'card'}${s?.craft ? `  (${s.craft.x}, ${s.craft.y}, ${s.craft.z}) ${s.craft.airspeed} m/s` : ''}  ${((Date.now() - tRender) / 1000).toFixed(0)} s`);
    }
  }
  for (const c of down) await t.page.keyboard.up(c);
  if (pilot) rec.pilot = { plan: shot.pilot, flown: pilot.beat === null, handsDrift: +drift.toFixed(4) };
  rec.renderS = +((Date.now() - tRender) / 1000).toFixed(1); rec.errors = t.errors.map((e) => e.slice(0, 300));
  await t.close();
  if (rec.errors.length) { console.error(`page errors:\n${rec.errors.join('\n')}`); code = 1; }
  Object.assign(rec, { fps: shot.fps ?? 60, speed: shot.speed ?? 1, track });

  // ---- the stills, the clip, the cut log ----
  const stills = (typeof args.stills === 'string' ? args.stills.split(',').map(Number) : probe ? [+((from + total) / 2 * dt).toFixed(2)] : shot.stills ?? [0.25, 0.5, 0.75].map((k) => +(k * total * dt).toFixed(2)));
  rec.files = stills.map((s) => { const f = resolve(out, `${shot.name}-${s}s.png`); copyFileSync(frame(Math.min(total - 1, Math.max(from, Math.round(s * fps)))), f); return f; });
  if (!args['no-encode'] && !probe) {
    const ff = (a) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...a], { stdio: 'inherit' });
    const mp4 = resolve(out, `${shot.name}.mp4`), sheet = resolve(out, `${shot.name}-sheet.jpg`), bt709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
    ff(['-framerate', String(rec.fps), '-i', resolve(dir, 'f%05d.png'), '-vf', `scale=${W}:${H}:flags=lanczos+accurate_rnd+full_chroma_int:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
      '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '14', ...bt709, '-movflags', '+faststart', '-metadata', `title=${shot.name}`, '-an', mp4]);
    ff(['-i', mp4, '-vf', `select='not(mod(n\\,${Math.max(1, Math.floor(total / 6))}))',scale=640:-2,tile=3x2`, '-frames:v', '1', '-q:v', '3', sheet]);
    rec.files.unshift(sheet, mp4);
    if (args.sheet) {
      const every = Number(args.sheet), n = Math.ceil(total / rec.fps / every), wide = resolve(out, `${shot.name}-sheet-${every}s.jpg`);
      ff(['-i', mp4, '-vf', `fps=${1 / every},scale=640:-2,tile=6x${Math.ceil(n / 6)}:padding=4:margin=4`, '-frames:v', '1', '-q:v', '3', wide]);
      rec.files.unshift(wide);
    }
  }
  if (!args['keep-frames'] && (probe || !args['no-encode'])) rmSync(dir, { recursive: true });
  writeFileSync(resolve(out, `${shot.name}.json`), JSON.stringify(rec, null, 1));
  appendFileSync(resolve(out, 'cut-log.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), shot: shot.name, file: basename(args.shot), url: rec.url, seed: rec.seed, frames: rec.frames, fps: rec.fps, speed: rec.speed, size: rec.size, pin: rec.pin ?? null, hashes: rec.hashes, clip: probe ? null : `${shot.name}.mp4` })}\n`);
  console.log(`${shot.name}: ${total - from} frames at ${W}×${H} in ${rec.renderS} s (${(rec.renderS / ((total - from) * dt)).toFixed(1)} s per s of footage)\n${rec.files.join('\n')}`);
} catch (e) {
  console.error(`take ${shot.name}: ${e?.message ?? e}`); code = 1;
} finally {
  await h.browser.close().catch(() => {});
  if (vite) await vite.stop();
}
process.exit(code);
