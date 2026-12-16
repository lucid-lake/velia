// The glider take runner: one scripted, seeded flight per shot file (tools/film/glider-shots/*.json; the format is in
// glider-shot.mjs), frame-stepped on the page's test clock and written as 1080p60.
//   node tools/film/glider.mjs --shot tools/film/glider-shots/ramp-run.json --out <dir> [--base http://127.0.0.1:<port>]
//        [--frames n] [--keep-frames] [--no-encode] [--stills 0.5,2,3.5]
// It opens the real page (never a capture page: the menu card, the Launch and the launch are the game's own), clicks the card's
// craft, flight and course, waits for the shot's start, closes the keys panel, sets the view, flies the shot's inputs and steps
// one frame of 1/fps s at a time; each frame is a screenshot of the page (PNG), then ffmpeg makes the clip. A film camera
// (gliderCam.mjs) rides on ?filmcam=1: the runner hands the page a pose a frame. Without --base it starts its own Vite
// (LAKESHORE_PORT fixes the port) and stops it at the end.
// Writes into --out: <name>.mp4 (H.264 High, BT.709, 60 fps, silent), <name>-sheet.jpg (six frames), <name>-<t>s.png stills,
// <name>.json (the cut log: the URL, the seed, the settings, the frame range, the craft and the camera twice a second, three
// frames' hashes) and one line appended to cut-log.jsonl.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, appendFileSync, rmSync, copyFileSync, existsSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { ROOT, startVite, onSignals } from '../lib/serve.mjs';
import { harness, SEEN } from '../../v2/tests/pages/lib/harness.mjs';
import { GliderRig, fixedEye, ahead } from './gliderCam.mjs';
import { takeQuery, takeFrames, cleanCss } from './glider-shot.mjs';

const argv = process.argv.slice(2), args = {};
for (let i = 0; i < argv.length; i++) if (argv[i].startsWith('--')) { const k = argv[i].slice(2), v = argv[i + 1]; if (v === undefined || v.startsWith('--')) args[k] = true; else { args[k] = v; i++; } }
if (!args.shot || !args.out) { console.log('node tools/film/glider.mjs --shot <file.json> --out <dir> [--base url] [--frames n] [--keep-frames] [--no-encode] [--stills t,t]'); process.exit(2); }

const shot = JSON.parse(readFileSync(resolve(ROOT, args.shot), 'utf8'));
const out = resolve(args.out), fps = shot.fps ?? 60, dt = 1 / fps, total = Math.min(takeFrames(shot), Number(args.frames ?? Infinity));
const [W, H] = shot.size, [VW, VH] = shot.view ?? shot.size, dir = resolve(out, `${shot.name}-frames`), DEG = Math.PI / 180, WARM_S = 0.25;
const frame = (i) => resolve(dir, `f${String(i).padStart(5, '0')}.png`);
mkdirSync(out, { recursive: true });
if (existsSync(dir)) rmSync(dir, { recursive: true });
mkdirSync(dir);

const vite = args.base ? null : await startVite({ v2: true, tag: 'film' });
if (vite) onSignals(vite.stop);
const base = args.base ?? vite.base, h = await harness({ base });
const settings = { ...SEEN, ...shot.settings }, query = takeQuery(shot).replace(/&testclock=1$/, '');   // the harness adds the test clock
const G = (fn, arg) => `(${fn})(window.__velia.played.get('glider'), ${JSON.stringify(arg ?? null)})`;
const rec = { shot: shot.name, url: `/?${query}&testclock=1`, seed: shot.url.seed ?? 1, settings, size: [W, H], fps, frames: [0, total - 1], preroll: shot.preroll ?? 0, samples: [], hashes: {} };
let code = 0;
try {
  const t = await h.boot({ viewport: [VW, VH], query, person: true, settings, context: { deviceScaleFactor: W / VW },
    ready: () => document.getElementById('lk-load')?.dataset.state === 'home' });
  const stats = () => t.eval(() => window.__velia.played.get?.('glider')?.stats?.() ?? null, null, 'the glider\'s stats');
  const glider = (fn, arg, what) => t.page.evaluate(G(fn, arg)).catch((e) => { throw new Error(`${what}: ${e.message}`); });
  await t.pause(1200);   // the card's own fade

  // ---- the hands: one input of the take's timeline ----
  const act = async (e) => {
    if (e.hold) await glider((g, k) => g.hold(k), e.hold, 'hold');
    if (e.run) await glider((g) => g.runNow(), null, 'the run');
    if (e.auto != null) await glider((g, on) => g.autopilot(on), !!e.auto, 'the scripted pilot');
    if (e.key) await t.page.keyboard.press(e.key);
    if (e.click) await t.page.click(e.click);
  };
  const inputs = [...(shot.inputs ?? [])].sort((a, b) => a.t - b.t);
  let next = 0;
  const due = async (now) => { while (next < inputs.length && inputs[next].t <= now + 1e-9) await act(inputs[next++]); };

  // ---- to the take's first frame ----
  let rig = null, craft = null;
  if (!shot.ui) {
    await t.page.click('#lk-load .lk-ledger [data-vb=glider]'); await t.pause(400);
    if (shot.craft) { await t.page.click(`#lk-load .lk-craft[data-craft=${shot.craft}]`); await t.pause(300); }
    if (shot.flight) { await t.page.click(`#lk-load .lk-fm[data-fm=${shot.flight === 'sim' ? 'pro' : 'arcade'}]`); await t.pause(300); }
    if (shot.course) { await t.page.click('#lk-load .lk-ledger [data-lr=course]'); await t.pause(300); await t.page.click(`#lk-cond [data-pc="course:${shot.course}"]`); await t.pause(300); }
    await t.page.click('#lk-load .lk-links .lk-go');
    const start = shot.start ?? (shot.course ? 'course' : 'aloft');
    await t.until((want) => {
      const g = window.__velia.played.get?.('glider')?.stats?.();
      if (!g?.active || window.__velia.airLoading?.()?.shown) return false;
      return want === 'course' ? g.course?.state === 'countdown' || g.course?.state === 'run' : g.state === want;
    }, start, { what: `the launch: ${start}, the loading screen gone`, within: 120, timeout: 300000, step: 0.25, alsoWall: true });
    await t.sailFor(1);   // the veil up
    const s = await stats();
    if (shot.craft && s.craftId !== shot.craft || (shot.course ?? null) !== (s.course?.id ?? null)) throw new Error(`the card's picks did not fly: ${s.craftId}, ${s.course?.id ?? 'free flight'}`);
    Object.assign(rec, { craft: s.craftId, course: s.course?.id ?? null, flight: s.mode, launch: s.launch });
    if (await t.eval(() => !!document.getElementById('lk-help')?.checkVisibility(), null, 'the keys panel')) { await t.page.keyboard.press('h'); await t.pause(300); }
    if (shot.view && s.view !== shot.view) { await glider((g, v) => g.setView(v), shot.view, 'the view'); await t.sailFor(1.2); }
    if (shot.place) {
      const ok = await glider((g, [P, D]) => {
        const c = g.film(), f = [Math.sin(c.heading), -Math.cos(c.heading)], r = [Math.cos(c.heading), Math.sin(c.heading)];
        const x = P.x ?? c.x + f[0] * (P.ahead ?? 0) + r[0] * (P.right ?? 0), z = P.z ?? c.z + f[1] * (P.ahead ?? 0) + r[1] * (P.right ?? 0);
        return g.place({ x, z, y: P.y ?? g.surface(x, z) + P.agl, heading: P.headingDeg != null ? P.headingDeg * D : c.heading + (P.turnDeg ?? 0) * D });
      }, [shot.place, DEG], 'the place');
      if (!ok) throw new Error('the place: no craft');
    }
    if (shot.clean !== false) await t.page.addStyleTag({ content: cleanCss(shot.clean?.keep ?? []) });
    // the preroll, flown and drawn but not captured; the camera stands for its last WARM_S, so the first frame's sky and water are this view's
    const pre = Math.max(shot.preroll ?? 0, WARM_S), n = Math.round(pre * fps), warm = Math.round(WARM_S * fps);
    for (let k = 0; k < n; k++) {
      await due(-(n - k) * dt);
      if (shot.camera && k === n - warm) {
        craft = await glider((g) => g.film(), null, 'the craft');
        rig = new GliderRig(shot.camera);
        const eye = fixedEye(shot.camera, craft);
        if (eye?.agl != null) rig.stand(await glider((g, p) => g.surface(p[0], p[2]), eye.pos, 'the surface under the tripod') + eye.agl);
      }
      const pose = rig ? rig.pose(k === n - warm ? craft : ahead(craft, dt), k === n - warm ? 0 : dt) : undefined;
      craft = await t.page.evaluate(G(async (g, [p, d]) => { if (p) g.film(p); await window.__velia.advance(d); return g.film(); }, [pose ?? null, dt]));
    }
  } else if (shot.clean) throw new Error('a card take keeps its UI: "clean" is for flights');

  // ---- the frames ----
  const tRender = Date.now(), hashAt = new Set([0, Math.floor(total / 2), total - 1]);
  let holdLeft = Math.round((shot.holdLoading ?? 0) * fps);
  for (let i = 0; i < total; i++) {
    await due(i * dt);
    let pose = null;
    if (rig) pose = rig.pose(ahead(craft, dt), dt);
    // a card take's loading screen, held: the game's clock stands (the pack's load with it) while the screen's own motion runs on
    const held = holdLeft > 0 && await t.eval(() => { const a = window.__velia.airLoading?.(); return !!a?.shown && a.courses.length > 0; }, null, 'the loading screen');
    if (held) { holdLeft--; await new Promise((r) => setTimeout(r, 1000 * dt)); }
    else if (shot.ui) await t.pause(1000 * dt);   // the card's CSS runs on the wall clock
    else craft = await t.page.evaluate(G(async (g, [p, d]) => { if (p) g.film(p); await window.__velia.advance(d); return g?.film() ?? null; }, [pose, dt]));
    await t.page.screenshot({ path: frame(i), type: 'png' });
    if (hashAt.has(i)) rec.hashes[i] = createHash('sha256').update(readFileSync(frame(i))).digest('hex').slice(0, 16);
    if (i % (fps / 2) === 0) {
      const s = shot.ui ? null : await stats(), r3 = (v) => v.map((x) => +x.toFixed(2));
      rec.samples.push({ i, t: +(i * dt).toFixed(3), state: s?.state ?? 'card', craft: s?.craft ?? null, course: s?.course ? { state: s.course.state, next: s.course.next } : null, cam: pose ? { pos: r3(pose.pos), target: r3(pose.target), fov: pose.fov } : s?.view ?? null });
      console.log(`frame ${i}/${total}  ${s?.state ?? 'card'}${s?.craft ? `  (${s.craft.x}, ${s.craft.y}, ${s.craft.z}) ${s.craft.airspeed} m/s` : ''}  ${((Date.now() - tRender) / 1000).toFixed(0)} s`);
    }
  }
  rec.renderS = +((Date.now() - tRender) / 1000).toFixed(1); rec.errors = t.errors.map((e) => e.slice(0, 300));
  await t.close();
  if (rec.errors.length) { console.error(`page errors:\n${rec.errors.join('\n')}`); code = 1; }

  // ---- the stills, the clip, the cut log ----
  const stills = (typeof args.stills === 'string' ? args.stills.split(',').map(Number) : shot.stills ?? [0.25, 0.5, 0.75].map((k) => +(k * total * dt).toFixed(2)));
  rec.files = stills.map((s) => { const f = resolve(out, `${shot.name}-${s}s.png`); copyFileSync(frame(Math.min(total - 1, Math.round(s * fps))), f); return f; });
  if (!args['no-encode']) {
    const ff = (a) => execFileSync('ffmpeg', ['-y', '-v', 'error', ...a], { stdio: 'inherit' });
    const mp4 = resolve(out, `${shot.name}.mp4`), sheet = resolve(out, `${shot.name}-sheet.jpg`), bt709 = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv'];
    ff(['-framerate', String(fps), '-i', resolve(dir, 'f%05d.png'), '-vf', `scale=${W}:${H}:flags=lanczos+accurate_rnd+full_chroma_int:out_color_matrix=bt709:out_range=tv,format=yuv420p`,
      '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', '14', ...bt709, '-movflags', '+faststart', '-metadata', `title=${shot.name}`, '-an', mp4]);
    ff(['-i', mp4, '-vf', `select='not(mod(n\\,${Math.max(1, Math.floor(total / 6))}))',scale=640:-2,tile=3x2`, '-frames:v', '1', '-q:v', '3', sheet]);
    rec.files.unshift(sheet, mp4);
  }
  if (!args['keep-frames'] && !args['no-encode']) rmSync(dir, { recursive: true });
  writeFileSync(resolve(out, `${shot.name}.json`), JSON.stringify(rec, null, 1));
  appendFileSync(resolve(out, 'cut-log.jsonl'), `${JSON.stringify({ at: new Date().toISOString(), shot: shot.name, file: basename(args.shot), url: rec.url, seed: rec.seed, frames: rec.frames, fps, size: rec.size, hashes: rec.hashes, clip: `${shot.name}.mp4` })}\n`);
  console.log(`${shot.name}: ${total} frames at ${W}×${H} in ${rec.renderS} s (${(rec.renderS / (total * dt)).toFixed(1)} s per s of footage)\n${rec.files.join('\n')}`);
} catch (e) {
  console.error(`take ${shot.name}: ${e?.message ?? e}`); code = 1;
} finally {
  await h.browser.close().catch(() => {});
  if (vite) await vite.stop();
}
process.exit(code);
