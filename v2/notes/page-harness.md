# The page tests' harness: the test clock, shared boot, bounded waits

A page test on the wall clock tests the machine as much as the page. The live loop caps a frame at 0.25 s and the sim clock at
10 steps of 1/120 s a frame, so at 5 fps the boat falls behind a test's `waitForTimeout`. A `waitForFunction(...).catch(() => {})`
hides the real fault until a later check fails somewhere else. A check on a frame time in ms fails on a busy Mac. The harness
removes all three.

## The parts

| Part | File | What it does |
|---|---|---|
| The test clock | `v2/engine/frameDriver.js` (wired in `v2/main.js`; the `testclock` row of `v2/engine/flags.js`) | `?testclock=1`: the live loop draws no frame of its own; `__velia.advance(s)` runs `s` seconds as frames of 1/30 s, each one settled on the GPU before the next |
| The harness | `v2/tests/pages/lib/harness.mjs` | `harness()` launches Chrome; `h.boot({...})` opens a page on the test clock and boots it to a ready predicate; `t.sailFor`, `t.wait`, `t.pause`, `t.until`, `t.eval`, `t.reload`, `t.frameStats`; `h.check`, `h.budget`, `h.ceiling`, `h.maybe`, `h.done` |
| The servers | `tools/lib/serve.mjs` | The Chrome path and switches, a free port, a private Vite on a fresh cache; used by `tools/test_pages.mjs`, `tools/goldens.mjs`, `tools/dist-smoke.mjs` and the harness |
| The rules | `tests/budget-lint.test.mjs` | A page file may not swallow a wait or pass a frame time to `check()`; the files not moved yet are listed in `NOT_MOVED` |
| The self-tests | `v2/tests/frame-driver.test.mjs`, `v2/tests/pages/testClock.page.mjs` | `advance(60)` is 60 s of frames at 5 fps; `until` on a false predicate throws within its budget and names its step; on the real page the sim stands still without `advance` and moves 10 s × the game speed in 300 slow frames |
| The gate | `tools/gate.sh` | Each lane has a wall budget and reads TIMEOUT past it; a golden frame past its budget is "not shot" (`tools/goldens.mjs` `FRAME_BUDGET_S`) |

## How to move a page file

1. Replace the launch, the context and the boot with `const h = await harness();` and `const t = await h.boot({ viewport, query, ready, ... })`.
   The settings, `person` (navigator.webdriver hidden), the context options, init scripts and a CDP set-up are `boot` options.
   `boot` adds `testclock=1`. Use `const { check } = h` and end with `await h.done()`.
2. Each `waitForTimeout(ms)` becomes one of:
   - `t.wait(ms)`: test time. Use it for anything that runs on the sim (the boat, the crew, the flat controls' timers, the
     race clock, the pilot).
   - `t.pause(ms)`: test time and at least the same wall time. Use it where the wall clock matters too: CSS transitions,
     `setTimeout` timers (the chart's flashes), the pointer.
   - Better, a `t.until(pred, arg, { what, within })` on the state you wanted.
3. Each `waitForFunction` becomes `t.until(pred, arg, { what, within, timeout })`. `within` is the test-time budget (seconds of
   sim), `timeout` the wall budget (ms; loads, module imports). A wait the page cannot go on without throws. An optional one is
   `await h.maybe(t.until(...), what)`: it logs a WARN with the elapsed time, and the next check reports the state.
4. A plain `waitForFunction` does not move the test clock. On a test-clock page every sim-paced wait must go through `until`.
5. Frame times go to `h.budget(v, limit, what)` (reported; gated with `--strict`) or `h.ceiling(v, limit, what)` (a coarse
   bound, many times the budget, gated always). Gate the real cost on work counts (draws, rasters, reads, rows, steps).
6. Take the file off `NOT_MOVED` in `tests/budget-lint.test.mjs`. The lint fails while a moved file still breaks a rule, and
   fails while a listed file no longer does.
7. Run it alone, then under load (`taskpolicy -b`, or beside a render). It must pass the same at load 15+.

## Moved

| File | Before | After |
|---|---|---|
| `phoneButtons.page.mjs` | 1398 s alone; 7 swallowed waits | 119 s at load 30 (183 checks) |
| `chartLens.page.mjs` | `drawMsP95 < 1.5` gated; fixed waits on the chart's glides | still-frame work counts (ground rasters, touch reads); the p95 reported, a 16 ms ceiling; waits on `gliding`, the lens and the card |
| `mapUx.page.mjs` | a 120 s wall sail; `over50` frame gaps gated | the sail bounded in test time; the far ground counted in frames; the longest gap reported |
| `liveChart.page.mjs` (its cost check only) | `drawMsP95 < 1.5` gated | reported with `budget()`; the touch-read count still gated |
| `testClock.page.mjs` | new | on the harness |
| `gliderCrash.page.mjs` | a swallowed wait for aloft; wall-clock bounds on the card and Try again in `check()` | the same bounds in test time, gated; the wall times reported with `budget()` |

## Not moved yet

Every other file in `v2/tests/pages/` (and v1's `tests/pages/`). The 37 that swallow a wait are named in `NOT_MOVED`. Move a
file when a branch touches it, a batch per merge. The slowest first: `regattaPlaces`, `marinaMusic` (a 240 s wall wait for the
pilot's way out), `beaconTarget`, `tessieRpg`, `regatta`, `cruise`. When the last file is on the harness, retire
`--rerun-failed` and FLAKY in `tools/test_pages.mjs` and `tools/gate.sh`.

## Limits

- The test clock steps the main loop and the side loops that read `display` (`v2/engine/frameDriver.js`: the live chart's and
  its wind streaks'), each side tick after the main tick of the frame. CSS, `setTimeout` timers and the other UI loops (the
  map's boat layer, the cursor's reading) still run on wall time; wait on their state, or use `pause`.
- A frame is 1/30 s. At a game speed over 2.5 (a Regatta at `speed=6`) a frame meets the sim clock's 10-step cap and loses
  sim time, as a 30 fps display would.
- `?filmui=1` (the goldens' live UI frames) keeps its own `filmFrame(dt)` on Playwright's fake clock.
