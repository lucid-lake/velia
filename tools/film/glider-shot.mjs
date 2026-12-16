// A glider take's shot file (tools/film/glider-shots/*.json), read without a browser: the page's URL, the frame count and the
// clean frame's CSS. The runner (glider.mjs) and tests/film-glider.test.mjs use it.
//
// A shot file:
//   { "name": "ramp-run", "about": "…", "duration": 4, "fps": 60, "size": [1920, 1080],
//     "url": { "birth": "fannette", "hour": 6.5, "wind": 2, "seed": 1, … },   the page (a start by its birth; a course flies its own hour)
//     "settings": { "launchRun": false },      settings seeded before the load, over a welcomed player's (the first run and winch play in full when unset)
//     "craft": "hang" | "para" | "sailplane", "flight": "arcade" | "sim", "course": "narrows" | … | null,
//                                               clicked on the menu card: a Launch reads the card, not the settings
//     "start": "stand" | "aloft" | "winch" | "course",   what the take waits for after the Launch (a course: its countdown)
//     "view": "chase" | "eye" | "tip" | "side" | "front",   the game's own view, set before the take (its dip is off camera)
//     "place": { "x", "y", "z", "headingDeg" } | { "ahead", "right", "agl", "turnDeg" },   the craft put at a world pose, or off its own
//     "preroll": s,                             flown before frame 0, not captured (inputs with t < 0 play in it)
//     "camera": { "kind": "tripod" | "flyby" | "track" | "orbit", … },   a film camera (gliderCam.mjs); none: the game's view
//     "clean": true | false | { "keep": ["hud", "card", "word"] },   the clean frame: no top bar, dials, banners or tips
//     "inputs": [ { "t": 0.4, "run": true }, { "t": 1, "hold": ["KeyW"] }, { "t": 2, "auto": true }, { "t": 3, "key": "r" },
//                 { "t": 4, "click": "<css selector>" } ],   the hands on the take's clock (s from frame 0)
//     "ui": true,                               a card take: frames from the menu card, no Launch by the runner (the inputs click)
//     "view": [960, 540],                       the page's size in CSS px when not the frame's (a card take drawn twice as dense: its words twice as large)
//     "holdLoading": s }                        a card take: the air loading screen's course list held that long once it shows
const TAKE_QUERY = Object.freeze({ seed: 1, attract: 0, fv: 1, once: 0, chatter: 0, mute: 1, stage: 'off', cinema: 0, quality: 'high' });

// the take's page: every scene parameter pinned, the test clock (frames only when the runner steps them), the film camera's door
export function takeQuery(shot) {
  const q = { ...TAKE_QUERY, ...shot.url, filmcam: 1, testclock: 1 };
  return Object.entries(q).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
}

export const takeFrames = (shot) => Math.round(shot.duration * (shot.fps ?? 60));

// what a clean frame may keep: the course HUD, the end card, the crash's word
export const KEEP = Object.freeze({ hud: '#lk-ghud', card: '#lk-end', word: '#lk-crashword' });

// The clean frame: every layer over the picture hidden (the top bar, the dials, the banners, the tips, the keys panel) but the
// game's veils (its own fades, with the air loading screen inside) and what the take keeps
export function cleanCss(keep = []) {
  for (const k of keep) if (!KEEP[k]) throw new Error(`clean frame: cannot keep "${k}" (${Object.keys(KEEP).join(', ')})`);
  const over = `body > *:not(canvas#c):not([data-veil])${keep.map((k) => `:not(${KEEP[k]})`).join('')}`;
  return `${over},${over} *{visibility:hidden !important}`;
}
