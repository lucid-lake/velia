// A glider take's shot file (tools/film/glider-shots/*.json), read without a browser: the page's URL, the frame count and the
// clean frame's CSS. The runner (glider.mjs) and tests/film-glider.test.mjs use it.
//
// A shot file:
//   { "name": "ramp-run", "about": "…", "duration": 4, "fps": 60, "size": [1920, 1080],
//     "url": { "birth": "fannette", "hour": 6.5, "wind": 2, "seed": 1, … },   the page (a start by its birth; the hour is the take's light,
//                                                a course's too: its wind and lift stay the course's own)
//     "settings": { "launchRun": false },      settings seeded before the load, over a welcomed player's (the first run and winch play in full when unset)
//     "craft": "hang" | "para" | "sailplane", "flight": "arcade" | "sim", "course": "narrows" | … | null,
//                                               clicked on the menu card: a Launch reads the card, not the settings
//     "start": "stand" | "aloft" | "winch" | "course" | "ready",   what the take waits for after the Launch (a course: its countdown;
//                                               ready: standing, lined up or aloft, for a take that places its craft)
//     "view": "chase" | "eye" | "tip" | "side" | "front",   the game's own view, set before the take (its dip is off camera)
//     "place": { "x", "y" | "agl", "z", "headingDeg", "bankDeg" } | { "ahead", "right", "agl", "turnDeg" },   the craft put at a world pose, or off its own
//              | { "column": m, "y", … } | { "cloud": m, "y", … }   or that far east of the launch's thermal column at height y, or of
//                                               the nearest full cumulus's centre (the air's places are not the same on every run)
//     "pin": s,                                 the take's clocks pinned: the sim clock stepped to s (past any load), then the day's hour set
//                                               to the URL's and the flight begun again there (a course from 2.5 s before its go, a winch from
//                                               its line-up; a ramp's pilot stands; a free flight needs "place"), so the wind, the water
//                                               and the light of frame 0 are the same on every render
//     "preroll": s,                             flown before frame 0, not captured (inputs with t < 0 play in it)
//     "camera": { "kind": "tripod" | "flyby" | "track" | "orbit", … },   a film camera (gliderCam.mjs); none: the game's view
//     "clean": true | false | { "keep": ["hud", "card", "word"] },   the clean frame: no top bar, dials, banners or tips
//     "marks": false,                           a course flown without its world marks (the gates, the banners, the target's rings)
//     "inputs": [ { "t": 0.4, "run": true }, { "t": 1, "hold": ["KeyW"] }, { "t": 2, "auto": true }, { "t": 3, "key": "r" },
//                 { "t": 4, "click": "<css selector>" } ],   the hands on the take's clock (s from frame 0)
//     "ui": true,                               a card take: frames from the menu card, no Launch by the runner (the inputs click)
//     "page": [960, 540],                       the page's size in CSS px when not the frame's (a card take drawn twice as dense: its words twice as large)
//     "holdLoading": s }                        a card take: the air loading screen's course list held that long once it shows
const TAKE_QUERY = Object.freeze({ seed: 1, attract: 0, fv: 1, once: 0, chatter: 0, mute: 1, stage: 'off', cinema: 0, quality: 'high' });

// the take's page: every scene parameter pinned, the test clock (frames only when the runner steps them), the film camera's door
export function takeQuery(shot) {
  const q = { ...TAKE_QUERY, ...shot.url, filmcam: 1, testclock: 1 };
  return Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}

export const takeFrames = (shot) => Math.round(shot.duration * (shot.fps ?? 60));

// a probe's frame: the take's own page (the same CSS size, so the HUD and the card sit where the take's do) drawn at `height` px
// high; { size: [w, h], scale: the device pixels per CSS px, page: [w, h] in CSS px }. No height: the take's own size.
export function frameSize(shot, height = null) {
  const [W, H] = shot.size, page = shot.page ?? shot.size, k = height ? height / H : 1;
  return { size: [Math.round(W * k), Math.round(H * k)], scale: W * k / page[0], page };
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
