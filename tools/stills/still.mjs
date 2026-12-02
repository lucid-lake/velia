// stills: one wallpaper still of the v2 page, an honest engine frame (no compositing).
//   node tools/stills/still.mjs <spec.json> [key=value …]   (keys override the spec's top level: w, h, ss, warm, out, name)
// spec: { "name": "milky-a", "out": "<dir>", "w": 3840, "h": 2160, "ss": 2, "warm": 40,
//         "q": { "mode": "sail", "hour": 23, … }   the page's URL rows (headless and the fixed backing are added)
//         "cam": { "frame": "boat" | "world", "pos": [x, y, z], "at": [x, y, z] | "boat", "atOff": [x, y, z], "fov": 30 } }
// frame "boat": pos/at in the boat's frame (x starboard, y up, z ahead) at each warm frame (the camera rides with her);
// frame "tessie": pos/at in Tessie's frame (origin her spine frame cam.ref, 20 by default, 0 the nose; z along her swim, x her
// right), or at "boat"; needs a primeCam (her sighting is placed in the URL's view) and a fallback { pos, at } until she exists.
// "world": world metres (x east, y up, z south). The URL carries ?campos/?camlook for the first frame's priming (the
// ground's detail is primed about the eye); then the camera is set through window.__velia.camera each frame.
// Draws at w·ss × h·ss, screenshots it and Lanczos-downsamples to w × h (PNG). PORT env: the stills Vite (5620).
import { chromium } from 'playwright-core';
import { readFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
const [specPath, ...kv] = process.argv.slice(2);
const spec = JSON.parse(readFileSync(specPath, 'utf8'));
for (const a of kv) { const i = a.indexOf('='); const k = a.slice(0, i), v = a.slice(i + 1); spec[k] = Number.isFinite(+v) && v !== '' ? +v : v; }
const W = spec.w ?? 3840, H = spec.h ?? 2160, S = spec.ss ?? 2, WARM = spec.warm ?? 40, PORT = process.env.PORT ?? '5620';
const out = spec.out; mkdirSync(out, { recursive: true });
const cam = spec.cam;
const toWorld = (st, o) => { const s = Math.sin(st.heading), c = Math.cos(st.heading); return [st.x + o[0] * c + o[2] * s, o[1], st.z + o[0] * s - o[2] * c]; };
// a first guess of the eye for the priming: the start pose (x,z from ?start, heading from ?heading)
const st0 = (() => { const [x, z] = String(spec.q.start ?? '0,0').split(',').map(Number); return { x, z, heading: (+(spec.q.heading ?? 0)) * Math.PI / 180 }; })();
const poseOf = (st) => {
  const eye = cam.frame === 'boat' ? toWorld(st, cam.pos) : cam.pos;
  let at = cam.atWorld ? cam.atWorld.slice() : cam.at === 'boat' ? [st.x, 0, st.z] : (cam.frame === 'boat' ? toWorld(st, cam.at) : cam.at);
  if (cam.atOff) at = [at[0] + cam.atOff[0], at[1] + cam.atOff[1], at[2] + cam.atOff[2]];
  if (!cam.atWorld && cam.frame === 'boat' && Array.isArray(cam.at)) at[1] = cam.at[1];
  return { eye, at };
};
const p0 = spec.primeCam ? { eye: spec.primeCam.pos, at: spec.primeCam.at } : poseOf(spec.firstGuess ?? st0);   // primeCam: the URL's view at load (Tessie's ?tessie=now places her in it), the camera set after
const q = { seed: 1, music: 0, windlines: 0, ...spec.q, campos: p0.eye.map((v) => v.toFixed(2)).join(','), camlook: p0.at.map((v) => v.toFixed(2)).join(','), camfov: spec.primeCam?.fov ?? cam.fov ?? 50, w: W * S, h: H * S, headless: 1 };
const qs = Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
const t0 = Date.now();
const b = await chromium.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, args: ['--enable-unsafe-webgpu', '--no-first-run', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: S });
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 300))); p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 300)); });
await p.goto(`http://127.0.0.1:${PORT}/?${qs}`, { waitUntil: 'load', timeout: 180000 });
await p.waitForFunction(() => window.__velia?.renderOnce, null, { timeout: 600000, polling: 500 });
await p.evaluate(() => { const c = [...document.querySelectorAll('canvas')].sort((a, b) => b.width * b.height - a.width * a.height)[0]; c?.setAttribute('data-film', '1'); });
await p.addStyleTag({ content: 'body *:not(:has(canvas[data-film])):not(canvas[data-film]){visibility:hidden !important}' });
const log = await p.evaluate(async ([cam, warm, step, until, maxWarm, info]) => {
  const V = window.__velia, toWorld = (st, o) => { const s = Math.sin(st.heading), c = Math.cos(st.heading); return [st.x + o[0] * c + o[2] * s, o[1], st.z + o[0] * s - o[2] * c]; };
  const pose = (st) => {
    if (cam.frame === 'tessie') {   // her frame: origin her spine at cam.ref (frame index, 0 the nose), z along her swim, x her right
      const sp = V.tessie?.sim?.state?.spine;
      if (sp) {
        const k = cam.ref ?? 20, a = cam.fwdFrom ?? [12, 30], o = k * 8;
        let fx = sp[a[0] * 8] - sp[a[1] * 8], fz = sp[a[0] * 8 + 2] - sp[a[1] * 8 + 2]; const fl = Math.hypot(fx, fz) || 1; fx /= fl; fz /= fl;
        const W = (q) => [sp[o] - fz * q[0] + fx * q[2], q[1], sp[o + 2] + fx * q[0] + fz * q[2]];
        let at = cam.at === 'boat' ? [st.x, 0, st.z] : W(cam.at);
        if (cam.atOff) at = [at[0] + cam.atOff[0], at[1] + cam.atOff[1], at[2] + cam.atOff[2]];
        return { eye: W(cam.pos), at };
      }
    }
    const eye = cam.frame === 'boat' ? toWorld(st, cam.pos) : cam.frame === 'tessie' ? (cam.fallback?.pos ?? [st.x, 2, st.z + 30]) : cam.pos;
    let at = cam.frame === 'tessie' ? (cam.fallback?.at ?? [st.x, 0, st.z]) : cam.atWorld ? cam.atWorld.slice() : cam.at === 'boat' ? [st.x, 0, st.z] : (cam.frame === 'boat' ? toWorld(st, cam.at) : cam.at.slice());
    if (!cam.atWorld && cam.frame === 'boat' && Array.isArray(cam.at)) at[1] = cam.at[1];
    if (cam.atOff) at = [at[0] + cam.atOff[0], at[1] + cam.atOff[1], at[2] + cam.atOff[2]];
    return { eye, at };
  };
  const set = () => {
    const st = V.boat?.sim?.phys?.state ?? { x: 0, z: 0, heading: 0 };
    const { eye, at } = pose(st), c = V.camera;
    c.eye[0] = eye[0]; c.eye[1] = eye[1]; c.eye[2] = eye[2];
    const d = [at[0] - eye[0], at[1] - eye[1], at[2] - eye[2]], l = Math.hypot(...d);
    c.fwd[0] = d[0] / l; c.fwd[1] = d[1] / l; c.fwd[2] = d[2] / l;
    if (cam.fov) c.fov = cam.fov;
    return { st: { x: +st.x.toFixed(2), z: +st.z.toFixed(2), hdg: +(st.heading * 180 / Math.PI).toFixed(1) }, eye: eye.map((v) => +v.toFixed(2)) };
  };
  let r = null;
  const U = until ? new Function('V', `return (${until});`) : null, I = info ? new Function('V', `return (${info});`) : null;
  let i = 0, hit = !U;
  for (; i < warm || (!hit && i < maxWarm); i++) { r = set(); if (step) await V.renderOnce(); else await V.drawOnce(); if (U && i >= warm - 1 && U(V)) { hit = true; break; } }
  r = set(); await V.drawOnce();
  const sp = V.tessie?.sim?.state?.spine, tz = sp ? { nose: [sp[0], sp[1], sp[2]].map((v) => +v.toFixed(2)), mid: [sp[160], sp[161], sp[162]].map((v) => +v.toFixed(2)), tail: [sp[504], sp[505], sp[506]].map((v) => +v.toFixed(2)), phase: V.tessie.sim.state.phase, t: +(+V.tessie.sim.state.t).toFixed(2) } : null;
  return { ...r, frames: i, hit, tessie: tz, info: I ? I(V) : null };
}, [cam, WARM, spec.step !== false, spec.until ?? null, spec.maxWarm ?? 2000, spec.info ?? null]);
const big = resolve(out, `${spec.name}-big.png`);
await p.screenshot({ path: big, type: 'png', timeout: 300000 });
await b.close();
execFileSync('magick', [big, '-colorspace', 'RGB', '-filter', 'Lanczos', '-resize', `${W}x${H}!`, '-colorspace', 'sRGB', resolve(out, `${spec.name}.png`)]);
rmSync(big);
writeFileSync(resolve(out, `${spec.name}.json`), JSON.stringify({ spec, url: qs, log, errs, s: (Date.now() - t0) / 1000 }, null, 1));
console.log(spec.name, JSON.stringify(log), `${((Date.now() - t0) / 1000).toFixed(0)} s`, errs.slice(0, 3).join(' | '));
