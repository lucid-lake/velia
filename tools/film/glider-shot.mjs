// A glider take's shot file (tools/film/glider-shots/*.json), read without a browser: the page's URL, the frame count and the
// clean frame's CSS. The runner (glider.mjs) and tests/film-glider.test.mjs use it.
//
// A shot file:
//   { "name": "ramp-run", "about": "…", "duration": 4, "fps": 60, "size": [1920, 1080],
//     "speed": 0.5,                             slow motion: the flight steps that much of a frame's time a frame, so the clip plays
//                                               duration / speed s; every time in the file (duration, preroll, inputs, camera keys,
//                                               stills) stays in the flight's own seconds
//     "url": { "birth": "fannette", "hour": 6.5, "wind": 2, "seed": 1, … },   the page (a start by its birth; the hour is the take's light,
//                                                a course's too: its wind and lift stay the course's own)
//     "settings": { "launchRun": false },      settings seeded before the load, over a welcomed player's (the first run and winch play in full when unset)
//     "craft": "hang" | "para" | "sailplane", "flight": "arcade" | "sim", "course": "narrows" | … | null,
//                                               clicked on the menu card: a Launch reads the card, not the settings
//     "start": "stand" | "aloft" | "winch" | "course" | "ready",   what the take waits for after the Launch (a course: its countdown;
//                                               ready: standing, lined up or aloft, for a take that places its craft)
//     "view": "chase" | "eye" | "tip" | "side" | "front",   the game's own view, set before the take (its dip is off camera)
//     "head": { "lead": [...], "follow": 0.2, "sway": 1, "bob": 1 },   a pilot's head on the game's own eye (the "eye" view), never with a "camera" (gliderCam.mjs HeadRig)
//     "place": { "x", "y" | "agl", "z", "headingDeg", "bankDeg" } | { "ahead", "right", "agl", "turnDeg" },   the craft put at a world pose, or off its own
//              | { "column": m, "y", … } | { "cloud": m, "y", … }   or that far east of the launch's thermal column at height y, or of
//                                               the nearest full cumulus's centre (the air's places are not the same on every run)
//                                               "speed": m/s with any of them: the craft starts at that airspeed with nothing kept of
//                                               its flight before the place, so every render of the take flies the same (a take
//                                               with "cameras" gives it; without, renders part by a metre in 8 s at 60 m/s)
//     "pin": s,                                 the take's clocks pinned: the sim clock stepped to s (past any load), then the day's hour set
//                                               to the URL's and the flight begun again there (a course from 2.5 s before its go, a winch from
//                                               its line-up; a ramp's pilot stands; a free flight needs "place"), so the wind, the water
//                                               and the light of frame 0 are the same on every render
//     "preroll": s,                             flown before frame 0, not captured (inputs with t < 0 play in it)
//     "camera": { "kind": "tripod" | "flyby" | "track" | "orbit" | "chase" | "ship", … },   a film camera (gliderCam.mjs); none: the game's view
//     "cameras": { "tail": { "kind": … }, "shore": { … } },   one flight, many cameras: the runner's --camera <name> shoots the take
//                                               from that one (glider-cams.mjs: each in turn, the flights checked to be one)
//     "lowPass": 2,                             an arcade craft left alone holds its feet (a sailplane: its wheel) that many m over
//                                               the lake, at its top speed (the game's guard lifts it to 12 m, and a held W only
//                                               dives; under about 1 m the feet drag and slow it)
//     "clean": true | false | { "keep": ["hud", "card", "word"] },   the clean frame: no top bar, dials, banners or tips
//     "marks": false,                           a course flown without its world marks (the gates, the banners, the target's rings)
//     "inputs": [ { "t": 0.4, "run": true }, { "t": 1, "hold": ["KeyW"] }, { "t": 2, "auto": true }, { "t": 3, "key": "r" },
//                 { "t": 4, "click": "<css selector>" } ],   the hands on the take's clock (s from frame 0)
//     "pilot": [ { "do": "skim", "agl": 5, "s": 2 }, { "do": "carve", "side": "right", … }, … ],   the take flown with the player's own
//                                               keys (pilot.mjs: its manoeuvres), from the preroll's first frame: each frame the craft's
//                                               state is read and A, D, W, S, Space, C and R are pressed and let go on the page
//     "dpr": 2,                                 the page drawn that dense (a desktop player's screen: "page": [1536, 864] at 2 is a
//                                               3072 × 1728 frame) and the clip scaled to "size", so the game's UI stays crisp
//     "panel": true,                            the keys panel (H) left open
//     "cursor": true,                           a drawn pointer while the pilot's mouse is on the menu card (a "card" manoeuvre)
//     "ui": true,                               a card take: frames from the menu card, no Launch by the runner (the inputs click)
//     "page": [960, 540],                       the page's size in CSS px when not the frame's (a card take drawn twice as dense: its words twice as large)
//     "holdLoading": s }                        a card take: the air loading screen's course list held that long once it shows
const TAKE_QUERY = Object.freeze({ seed: 1, attract: 0, fv: 1, once: 0, chatter: 0, mute: 1, stage: 'off', cinema: 0, quality: 'high' });

// the take's page: every scene parameter pinned, the test clock (frames only when the runner steps them), the film camera's door
export function takeQuery(shot) {
  const q = { ...TAKE_QUERY, ...shot.url, filmcam: 1, testclock: 1 };
  return Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}

// the frames stepped a second of flight: the clip's rate over the take's speed (a whole, even count: the cut log samples twice a second)
export function takeRate(shot) {
  const rate = (shot.fps ?? 60) / (shot.speed ?? 1);
  if (!(shot.speed == null || shot.speed > 0) || !Number.isInteger(rate / 2)) throw new Error(`a take's speed: ${shot.fps ?? 60} fps at "speed": ${shot.speed} is not a whole, even count of frames a second of flight`);
  return rate;
}
export const takeFrames = (shot) => Math.round(shot.duration * takeRate(shot));

// a probe's frame: the take's own page (the same CSS size, so the HUD and the card sit where the take's do) drawn at `height` px
// high; { size: [w, h], scale: the device pixels per CSS px, page: [w, h] in CSS px }. No height: the take's own size (with "dpr"
// the page is drawn that dense and the clip scaled down to size).
export function frameSize(shot, height = null) {
  const [W, H] = shot.size, page = shot.page ?? shot.size, k = height ? height / H : 1;
  return { size: [Math.round(W * k), Math.round(H * k)], scale: shot.dpr && !height ? shot.dpr : W * k / page[0], page };
}

// A "card" manoeuvre's hands (pilot.mjs), as a player's: Esc opens the menu card over the flight, then the mouse goes to the Glider
// page, the craft, Arcade or Sim, the course's tile and Launch, one click at a time. → [{ key } | { click: <css selector> }], each
// with s: the seconds it is given before the next (the card's own motion)
export function cardSteps(m) {
  const steps = [{ key: 'Escape', s: 1.2 }, { click: '#lk-load .lk-ledger [data-vb=glider]', s: 0.7 }];
  if (m.craft) steps.push({ click: `#lk-load .lk-craft[data-craft=${m.craft}]`, s: 0.6 });
  if (m.flight) steps.push({ click: `#lk-load .lk-fm[data-fm=${m.flight === 'sim' ? 'pro' : 'arcade'}]`, s: 0.6 });
  if (m.course) steps.push({ click: `#lk-load .lk-ledger [data-cs="${m.course}"]`, s: 0.7 });
  if (m.launch !== false) steps.push({ click: '#lk-load .lk-links .lk-go', s: 0.4 });
  return steps;
}

// The preroll's steps: n frames before frame 0, as [frames, single] runs. A run with single false is stepped in one call (drawn,
// not read back; RUN_MAX frames at most); the frames an input falls due on (inputs at t < 0, s before frame 0) and the last `warm` frames under a film
// camera (a pose a frame) are stepped one at a time. An input's frame is the first whose time is at or after its own (the runner's
// due(t) fires it there, never a run later).
const RUN_MAX = 240;   // frames a call: a long preroll never outlasts one call's time budget
export function prerollRuns(n, fps, times = [], warm = 0) {
  const stops = new Set([n - warm, ...times.filter((t) => t < 0).map((t) => Math.max(0, n + Math.ceil(t * fps - 1e-9)))].filter((k) => k > 0 && k < n));
  const runs = [];
  for (let k = 0; k < n;) {
    if (k >= n - warm) { runs.push([n - k, true]); break; }
    let end = k + 1;
    while (end < n - warm && !stops.has(end) && end - k < RUN_MAX) end++;
    runs.push([end - k, false]); k = end;
  }
  return runs;
}

// what a clean frame may keep: the course HUD, the end card, the crash's word
export const KEEP = Object.freeze({ hud: '#lk-ghud', card: '#lk-end', word: '#lk-crashword' });

// The clean frame: every layer over the picture hidden (the top bar, the dials, the banners, the tips, the keys panel) but the
// game's veils (its own fades, with the air loading screen inside) and what the take keeps
export function cleanCss(keep = []) {
  for (const k of keep) if (!KEEP[k]) throw new Error(`clean frame: cannot keep "${k}" (${Object.keys(KEEP).join(', ')})`);
  const over = `body > *:not(canvas#c):not([data-veil])${keep.map((k) => `:not(${KEEP[k]})`).join('')}`;
  return `${over},${over} *{visibility:hidden !important}`;
}

// one flight, many cameras: the shot as taken from its "cameras"[name] (named <name>-<camera>); no name: the shot as it is
export function withCamera(shot, name) {
  if (name == null) return shot;
  if (!shot.cameras?.[name]) throw new Error(`the shot ${shot.name} has no camera "${name}" (${Object.keys(shot.cameras ?? {}).join(', ') || 'no "cameras"'})`);
  return { ...shot, name: `${shot.name}-${name}`, camera: shot.cameras[name] };
}

// a frame's row of a cut log's "track": the craft's place (m), heading and bank (deg)
const DEG = 180 / Math.PI;
export const flightRow = (c) => [c.x, c.y, c.z, c.heading * DEG, (c.bank ?? 0) * DEG].map((v) => +v.toFixed(3));

// The frame-match check of one flight's takes: their cut logs (glider.mjs's <name>.json) must show the same frames of the same
// flight, the craft within MATCH.m of its place and MATCH.deg of its heading and bank at every written frame. Two renders of a
// take placed with a "speed" agree to the millimetre, and to half a degree of bank (the gusts' rock of the drawn wing is not the
// same on every run); placed without, they are up to a metre apart along the track (the speed and the air kept from before the
// place differ with the Launch's load), and the check says so.
// → { same, m, deg: the largest differences, why: the verdict in words }
export const MATCH = Object.freeze({ m: 0.25, deg: 1 });
export function flightMatch(recs) {
  const [a, ...rest] = recs, turn = (d) => Math.abs(((d + 540) % 360) - 180);
  let m = 0, deg = 0;
  for (const b of rest) {
    if (b.frames[0] !== a.frames[0] || b.frames[1] !== a.frames[1] || b.fps !== a.fps || b.speed !== a.speed || b.track.length !== a.track.length) return { same: false, m, deg, why: `${b.shot}: frames ${b.frames} at ${b.fps} fps × ${b.speed}, ${a.shot}: ${a.frames} at ${a.fps} fps × ${a.speed}` };
    for (let i = 0; i < a.track.length; i++) {
      const p = a.track[i], q = b.track[i], dm = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), dd = Math.max(turn(p[3] - q[3]), turn(p[4] - q[4]));
      m = Math.max(m, dm); deg = Math.max(deg, dd);
      if (dm > MATCH.m || dd > MATCH.deg) return { same: false, m, deg, why: `${b.shot} is not ${a.shot}'s flight: at frame ${a.frames[0] + i} the craft is ${dm.toFixed(3)} m and ${dd.toFixed(2)}° apart` };
    }
  }
  return { same: true, m, deg, why: `${recs.length} takes, one flight: ${a.track.length} frames, the craft within ${m.toFixed(3)} m and ${deg.toFixed(3)}°` };
}
