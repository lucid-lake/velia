// The glider take's cameras and shot files (tools/film/gliderCam.mjs, tools/film/glider-shot.mjs): each rig's geometry on a
// scripted flight, smooth and repeatable; every shot file's page pinned.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { GliderRig, HeadRig, fixedEye, ahead } from '../tools/film/gliderCam.mjs';
import { filmHead } from '../v2/living/gliderPlayer.js';
import { takeQuery, takeFrames, cleanCss, KEEP, frameSize, prerollRuns } from '../tools/film/glider-shot.mjs';

const DT = 1 / 60, DEG = Math.PI / 180;
// a wing flying north-east at 14 m/s, sinking 1 m/s, in a slow right turn
const H0 = 45 * DEG, TURN = 0.08, V = 14;
const craftAt = (t) => { const h = H0 + TURN * t; return { x: 100 - V / TURN * (Math.cos(h) - Math.cos(H0)), y: 300 - t, z: 50 - V / TURN * (Math.sin(h) - Math.sin(H0)), heading: h, vx: V * Math.sin(h), vy: -1, vz: -V * Math.cos(h) }; };
const fly = (cam, s = 4, standY = null) => { const r = new GliderRig(cam); if (standY != null) r.stand(standY); const out = []; for (let i = 0; i <= s * 60; i++) out.push(r.pose(craftAt(i * DT), i ? DT : 0)); return out; };
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const P = (t) => { const c = craftAt(t); return [c.x, c.y, c.z]; };

test('a tripod: a fixed eye where its offset puts it at the first frame, the aim after the craft on a spring, one lens', () => {
  const cam = { kind: 'tripod', off: [6, -1, 30], fov: 18, tau: 0.5 }, a = fly(cam);
  // 30 m ahead on heading 045 and 6 m to the right of it
  const s = Math.SQRT1_2, want = [100 + 30 * s + 6 * s, 299, 50 - 30 * s + 6 * s];
  assert.ok(dist(a[0].pos, want) < 1e-9, `the eye ${a[0].pos}`);
  assert.ok(a.every((p) => dist(p.pos, a[0].pos) === 0 && p.fov === 18), 'fixed, one lens');
  assert.deepEqual(a[0].target, P(0));
  let off = 0;
  for (let i = 0; i < a.length; i++) off = Math.max(off, dist(a[i].target, P(i * DT)));
  assert.ok(off > 0.01 && off < 0.6, `the aim stays on a turning craft, led by its velocity: never the spring's 7 m lag (${off.toFixed(2)} m at most)`);
  assert.deepEqual(fly({ ...cam, at: [1, 2, 3] })[100].pos, [1, 2, 3], 'a world eye');
  assert.equal(fly({ ...cam, agl: 1.6 }, 4, 77)[0].pos[1], 77, 'stood on the surface the runner read');
  assert.equal(fixedEye({ ...cam, agl: 1.6 }, craftAt(0)).agl, 1.6);
});

test('a fly-by: the eye on the craft\'s own path, the craft passes within its side offset', () => {
  const a = fly({ kind: 'flyby', ahead: 28, side: 5, up: -2 }, 4);
  let near = Infinity;
  for (let i = 0; i < a.length; i++) near = Math.min(near, dist(a[i].pos, P(i * DT)));
  assert.ok(dist(a[0].pos, P(0)) > 27 && near < 9 && near > 3, `28 m off at the start, ${near.toFixed(1)} m at the pass`);
  assert.ok(a.every((p) => dist(p.pos, a[0].pos) === 0));
});

test('a side track: the eye rides at its offset in the eased heading and looks at the craft', () => {
  const a = fly({ kind: 'track', off: [18, -1.5, 4], aim: [0, -1, 0] }, 6);
  for (const i of [0, 120, 360]) {
    assert.ok(Math.abs(dist(a[i].pos, P(i * DT)) - Math.hypot(18, 1.5, 4)) < 1e-6, `frame ${i}: at the offset`);
    assert.ok(Math.abs(dist(a[i].target, P(i * DT)) - 1) < 1e-9, 'the aim on the pilot');
  }
  // the heading eases: the eye's bearing from the craft trails the craft's turn
  const c = craftAt(6), b = Math.atan2(a[360].pos[0] - c.x, -(a[360].pos[2] - c.z)) - Math.atan2(18, 4);
  assert.ok(b < c.heading && b > 45 * DEG, `bearing ${(b / DEG).toFixed(1)}° behind the heading ${(c.heading / DEG).toFixed(1)}°`);
});

test('an orbit: a circle round the craft at its radius and height, turning at its rate from its first bearing', () => {
  const a = fly({ kind: 'orbit', radius: 30, up: 6, fromDeg: 90, rateDeg: 12 }, 5);
  const bearing = (i) => { const c = craftAt(i * DT); return Math.atan2(a[i].pos[0] - c.x, -(a[i].pos[2] - c.z)); };
  for (const i of [0, 150, 300]) { const c = craftAt(i * DT); assert.ok(Math.abs(Math.hypot(a[i].pos[0] - c.x, a[i].pos[2] - c.z) - 30) < 1e-6 && Math.abs(a[i].pos[1] - c.y - 6) < 1e-9, `frame ${i}`); }
  assert.ok(Math.abs(bearing(0) - 135 * DEG) < 1e-9 && Math.abs(bearing(300) - (195 - 360) * DEG) < 1e-6, 'from the right wing, 60° on in 5 s');
});

test('every rig is repeatable and smooth: the same flight gives the same poses, no jump in the eye or the aim', () => {
  for (const cam of [{ kind: 'tripod', off: [6, -1, 30] }, { kind: 'flyby', ahead: 40, side: 6 }, { kind: 'track', off: [18, -1.5, 4] }, { kind: 'orbit', radius: 30, up: 6 }]) {
    const a = fly(cam), b = fly(cam);
    assert.deepEqual(a, b, cam.kind);
    let acc = 0;
    for (let i = 2; i < a.length; i++) for (const k of ['pos', 'target']) for (let j = 0; j < 3; j++) acc = Math.max(acc, Math.abs(a[i][k][j] - 2 * a[i - 1][k][j] + a[i - 2][k][j]));
    assert.ok(acc < 0.01, `${cam.kind}: ${acc.toFixed(4)} m per frame²`);
  }
  assert.throws(() => new GliderRig({ kind: 'crane' }), /unknown kind/);
});

test('the pose asked a frame early: the craft one frame on at its velocity', () => {
  const c = craftAt(1), n = ahead(c, DT), real = craftAt(1 + DT);
  assert.ok(dist([n.x, n.y, n.z], [real.x, real.y, real.z]) < 0.002);
});

const SHOTS = new URL('../tools/film/glider-shots/', import.meta.url);
const shots = readdirSync(SHOTS).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(new URL(f, SHOTS), 'utf8')));

test('every glider shot file pins its page: a birth, the hour (or the game\'s own light, declared), the seed, the test clock, the film camera, no attract; 1080p60', () => {
  assert.ok(shots.length >= 1);
  for (const s of shots) {
    const q = new URLSearchParams(takeQuery(s));
    for (const k of ['birth', 'seed']) assert.ok(q.has(k), `${s.name}: ${k}`);
    // the light: the URL's hour, or "light": "default" (the game's own, a course's hour) with no hour and no pin to set one
    if (s.light != null) assert.ok(s.light === 'default' && !q.has('hour') && s.pin == null, `${s.name}: "light": "default" in place of an hour, unpinned`);
    else assert.ok(q.has('hour'), `${s.name}: hour`);
    assert.ok(!q.has('start'), `${s.name}: a start by its birth`);
    assert.deepEqual([q.get('testclock'), q.get('filmcam'), q.get('attract'), q.get('mute')], ['1', '1', '0', '1'], s.name);
    assert.deepEqual([s.size, s.fps ?? 60], [[1920, 1080], 60], s.name);
    assert.equal(takeFrames(s), Math.round(s.duration * 60));
    if (s.camera) new GliderRig(s.camera);
  }
});

test('the film\'s 18 shots, each one a file: numbered 1 to 18, a game view by its name, the clocks pinned on every flight, a free flight placed; a named take beside them', () => {
  // the film's shots carry their number; a take of its own (no number: ring8) is checked by the same rules
  assert.deepEqual(shots.filter((s) => s.shot != null).map((s) => s.shot).sort((a, b) => a - b), Array.from({ length: 18 }, (_, i) => i + 1));
  assert.equal(new Set(shots.map((s) => s.name)).size, shots.length, 'one name each');
  for (const s of shots) {
    if (s.view != null) assert.match(s.view, /^(chase|eye|tip|side|front)$/, `${s.name}: the game's view`);
    if (s.ui) { assert.ok(!s.pin && !s.clean, `${s.name}: a card take`); continue; }
    // the clocks pinned past the Launch's load; a course in the game's own light is the course's from its countdown instead
    if (s.light === 'default') assert.ok(s.course && s.start === 'course', `${s.name}: the game's light on a course from its start`);
    else assert.ok(s.pin >= 20, `${s.name}: the clocks pinned past the Launch's load`);
    if (s.clean === false) assert.ok(s.shot == null && s.view && !s.camera && s.pilot?.length, `${s.name}: unnumbered gameplay with real controls`);
    else assert.ok(s.clean === true || s.clean?.keep?.every((k) => KEEP[k]), `${s.name}: a clean frame`);
    if (!s.course && s.start === 'ready') assert.ok(s.place && (s.place.x != null || s.place.column != null || s.place.cloud != null), `${s.name}: a free flight placed in the world`);
    if (s.marks === false) assert.ok(s.course, `${s.name}: marks are a course's`);
    for (const e of s.inputs ?? []) assert.ok(Number.isFinite(e.t) && e.t < s.duration, `${s.name}: an input inside the take`);
  }
});

test('a probe draws the take\'s own page 720 px high; a card take\'s denser page keeps its CSS size', () => {
  const flight = { size: [1920, 1080] }, card = { size: [1920, 1080], page: [960, 540] };
  assert.deepEqual(frameSize(flight), { size: [1920, 1080], scale: 1, page: [1920, 1080] });
  const p = frameSize(flight, 720);
  assert.deepEqual([p.size, p.page], [[1280, 720], [1920, 1080]]);
  assert.ok(Math.abs(p.scale - 2 / 3) < 1e-12);
  assert.equal(frameSize(card).scale, 2);
  assert.ok(Math.abs(frameSize(card, 720).scale - 4 / 3) < 1e-12);
  // a game view named by a take is never read as a page size
  assert.deepEqual(frameSize({ size: [1920, 1080], view: 'chase' }).page, [1920, 1080]);
});

test('the preroll\'s runs: every frame once, an input\'s frame and a film camera\'s warm frames stepped singly, no call over 4 s', () => {
  const frames = (runs) => runs.reduce((a, [n]) => a + n, 0);
  // 3 s before frame 0: inputs at the start and 1 s before frame 0, a camera's last 15 frames
  assert.deepEqual(prerollRuns(180, 60, [-999, -1, 0.4], 15), [[120, false], [45, false], [15, true]]);
  assert.deepEqual(prerollRuns(15, 60, [], 15), [[15, true]], 'the warm frames alone');
  const long = prerollRuns(4584, 60, [-999], 0);
  assert.ok(frames(long) === 4584 && long.every(([n, single]) => n <= 240 && !single), `a 76 s preroll in ${long.length} calls`);
  assert.deepEqual(prerollRuns(60, 60, [-0.5], 0), [[30, false], [30, false]], 'a run ends where an input falls due');
  // an input between frames: its run ends on the first frame at or after it, so the runner's due(-(n - k) / fps) fires it there
  for (const t of [-0.492, -0.508, -0.25 - 1 / 120]) {
    const runs = prerollRuns(60, 60, [t], 0), k = runs[0][0];
    assert.ok(runs.length === 2 && -(60 - k) / 60 >= t - 1e-9 && -(60 - k + 1) / 60 < t, `${t} s: a stop at frame ${k}`);
  }
});

test('the clean frame: everything over the picture hidden but what the take keeps', () => {
  const all = cleanCss([]);
  assert.match(all, /body > \*:not\(canvas#c\)[^{]*\{visibility:hidden !important\}/);
  for (const k of Object.keys(KEEP)) assert.ok(!all.includes(KEEP[k]), `${k} hidden by default`);
  const hud = cleanCss(['hud', 'card']);
  assert.ok(hud.includes(`:not(${KEEP.hud})`) && hud.includes(`:not(${KEEP.card})`) && !hud.includes(KEEP.word));
  assert.throws(() => cleanCss(['dials']), /keep/);
});

test('the overlays: a caption is spaced caps, cream on a navy plate; the title carries the lockup, the call and the address; the fades', async () => {
  const { overlayHtml, fadeFilter, TIMING, CREAM, NAVY } = await import('../tools/film/overlays.mjs');
  const list = JSON.parse(readFileSync(new URL('../tools/film/overlays/glider-film.json', import.meta.url), 'utf8'));
  assert.deepEqual(list.size, [1920, 1080]);
  for (const c of list.captions) {
    const html = overlayHtml('caption', c, list.size);
    assert.ok(html.includes(`>${c.text}<`) && html.includes('text-transform:uppercase') && html.includes(`color:rgb(${CREAM})`) && html.includes(`background:rgba(${NAVY},.9)`), c.name);
    assert.ok(c.text.split(' ').length <= 4, `${c.name}: a verb line, four words at most`);
  }
  const { URL_PX, WATERMARK } = await import('../tools/film/overlays.mjs');
  const title = overlayHtml('title', list.title, list.size);
  // the address reads on a phone's feed (a 1080p frame about 390 pt wide: 12 pt or more), and is the largest line under the word
  assert.ok(URL_PX * 390 / 1920 >= 12 && title.includes(`font:500 ${URL_PX}px/1 Atk`) && [...title.matchAll(/font:\d+ (\d+)px/g)].map((m) => +m[1]).filter((n) => n > URL_PX).length === 1, 'the address');
  const mark = overlayHtml('watermark', list.watermark, [1920, 1080]);
  assert.ok(mark.includes('data:image/svg+xml;base64,') && mark.includes(`opacity:${WATERMARK.opacity}`) && !mark.includes('background:rgba'), 'the watermark: the lockup alone, no plate');
  assert.ok(mark.includes('right:86.4px') && mark.includes('bottom:75.6px') && mark.includes('height:34.6px'), 'bottom-right: its right edge at 95.5 % of the width, its bottom at 93 % of the height, 3.2 % high');
  for (const w of ['Velia', 'Lake Tahoe Sim', 'Fly it free in your browser', 'velia.lucidlakelabs.com']) assert.ok(title.includes(`>${w}<`), w);
  assert.ok(!title.includes('background:rgba'), 'the title has no plate');
  assert.ok(overlayHtml('caption', { text: 'a' }, [960, 540]).includes('font:500 17px/1 Atk'), 'sized by the frame\'s height');
  assert.equal(fadeFilter(TIMING.caption), 'format=rgba,fade=t=in:st=0:d=0.2:alpha=1,fade=t=out:st=1.84:d=0.16:alpha=1');
  assert.equal(fadeFilter(TIMING.title), 'format=rgba,fade=t=in:st=0:d=0.4:alpha=1');
  assert.throws(() => overlayHtml('card', {}, [1, 1]), /unknown kind/);
});

test('a pilot\'s head: slow and small, it looks into the turn before the bank, holds part of the bank back and settles after', () => {
  // a left bank of 12 deg rolled in over 6.8-7.2 s, held, rolled out over 8.0-8.4 s; the head looks 4 deg left from 6.6 s
  const bankAt = (t) => -12 * Math.min(1, Math.max(0, Math.min((t - 6.8) / 0.4, (8.4 - t) / 0.4))) * DEG;
  const head = { lead: [{ t: 6, yaw: 0, stop: true }, { t: 6.6, yaw: -4, stop: true }, { t: 8, yaw: -4 }, { t: 8.9, yaw: 0, stop: true }], follow: 0.2 };
  const run = () => { const r = new HeadRig(head, 0), out = []; for (let i = 0; i <= 600; i++) { const t = i * DT; out.push(r.pose({ ...craftAt(t), vy: -1 + 1.2 * Math.cos(3 * t), bank: bankAt(t) }, i ? DT : 0).head); } return out; };
  const a = run();
  assert.deepEqual(a, run(), 'the same flight, the same head');
  for (let i = 1; i < a.length; i++) {
    assert.ok(Math.abs(a[i].yaw - a[i - 1].yaw) < 0.2 && Math.abs(a[i].pitch - a[i - 1].pitch) < 0.05 && Math.abs(a[i].roll - a[i - 1].roll) < 0.12, `frame ${i}: no jolt`);
    assert.ok(Math.abs(a[i].up - a[i - 1].up) < 0.004 && Math.abs(a[i].right - a[i - 1].right) < 0.002, `frame ${i}: no jolt in place`);
  }
  for (const h of a) assert.ok(Math.abs(h.pitch) < 1 && Math.abs(h.right) < 0.03 && Math.abs(h.up) < 0.05 && Math.abs(h.fwd) < 0.02);
  const at = (t) => a[Math.round(t * 60)];
  assert.ok(at(6.8).yaw < -3.2, `looking into the turn before the wing rolls (${at(6.8).yaw})`);
  assert.ok(Math.abs(at(5).yaw) < 0.8 && Math.abs(at(10).yaw) < 0.8, 'straight ahead before and after');
  assert.ok(at(7.1).roll < at(7.9).roll, 'the head lags the roll in');
  assert.ok(at(7.9).roll > 1.8 && at(7.9).roll < 3.2, `holding about a fifth of the bank back (${at(7.9).roll})`);
  assert.ok(Math.min(...a.slice(504, 600).map((h) => h.roll)) < -0.05, 'it settles a little past level on the roll out');
  assert.ok(Math.abs(at(10).roll) < 0.5, 'and level again');
});

test('a head on the eye: nothing moves it nowhere; yaw, pitch and roll turn the lens about itself', () => {
  const eye = { pos: [0, 10, 0], target: [0, 10, -20], up: [0, 1, 0], fov: 40, near: 0.1 }, near = (a, b) => a.every((v, j) => Math.abs(v - b[j]) < 1e-9);
  const z = filmHead(eye, {});
  assert.ok(near(z.pos, eye.pos) && near(z.target, eye.target) && near(z.up, eye.up) && z.fov === 40 && z.near === 0.1);
  assert.ok(near(filmHead(eye, { yaw: 90 }).target, [20, 10, 0]), 'yaw + right');
  assert.ok(near(filmHead(eye, { pitch: 90 }).target, [0, 30, 0]), 'pitch + up');
  assert.ok(near(filmHead(eye, { roll: 90 }).up, [1, 0, 0]), 'roll + the right side down');
  assert.ok(near(filmHead(eye, { right: 1, up: 0.5, fwd: 2 }).pos, [1, 10.5, -2]), 'moved in its own frame');
});
