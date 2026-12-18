# Velia: notes for coding agents

Velia is a sailing game on Lake Tahoe in the browser. **v2 is the product**: our own raw-WebGPU engine (WGSL, no three.js), in `v2/`. **v1 is frozen** (three.js 0.184 `three/webgpu` + TSL), served built at `/classic/`; its private code is `classic/src/`; `src/` holds what both read. Change v1 only to fix a shared module or a test.

This guide is for every coding agent that works here. Read first: `README.md` (run, test, folder map), `v2/README.md` (the engine's map: mode table, plug-in list, played seam, region table, import directions), the subsystem note in `v2/notes/` for the area you touch (`v2/notes/INDEX.md`).

## Run

- `npm run dev:v2`: v2 at http://127.0.0.1:5174/ (strict port). `npm run dev`: v1 at http://127.0.0.1:5173/. Stop only the servers you started, by PID.
- `npm run build:v2` → `dist-v2/`; `npm run build` → `dist/`; then `bash tools/scrub_dist.sh dist-v2` (no internal words in a build).
- `node tools/capture.mjs --app v2 --name <n> --hour <h> --cam A [--seed s]`: a headless WebGPU capture (PNG + stats JSON under `renders/captures/v2/`, git-ignored).
- After a dependency change or a rebase, restart Vite and clear its cache (`rm -rf node_modules/.vite .vite-v2`): a stale cache renders wrong without an error.

## Gates

- During flight iteration use `npm run test:flight:unit` for controls, vapor, cloud physics and resource lifetimes. Use `npm run test:flight` for those checks plus real Chrome flights, film controls and visible vapor. Add the page files that cover the change, for example `npm run test:pages:v2 -- airCloudInside airCanopyRain` for cloud and cockpit work.
- V2 page files share one private Vite server and run in two separate Chrome processes at most. Use `LAKESHORE_PAGE_JOBS=1` for a busy machine. Strict timing and retries run alone. The queue runs timing-sensitive pages alone before the parallel group. Within each shard the pool starts longer files first using the last successful timings from up to 12 recent local gate logs. Missing history leaves files in name order. Serial runs keep name order. Each finished file logs its number, elapsed time and status. A file selector must match at least one page.
- For independent machines, run `npm run test:pages:v2 -- --shard=1/4` through `--shard=4/4` on the same revision with identical filters. Add `--list` to preview each assignment. Shards are diagnostic and cannot stamp a release. Keep the complete release gate in a clean checkout before uploading. A revision change during a gate invalidates its result.

- Fast: `npm run test:v2` (about 45 s) and `npm test` (about 20 s). Both run in CI with the two builds. Wall-clock budgets in them gate only with `LAKESHORE_STRICT=1` (a quiet machine; use `budget()` from `tests/helpers/budget.mjs`, enforced by `tests/budget-lint.test.mjs`); otherwise they log the time, and work counts (box tests) are asserted always.
- A fast test stays under 15 s. `tools/test-lane.mjs` records each test's time (`renders/test-durations-<lane>.jsonl`), prints the slowest five and fails an over-limit test when strict (`LAKESHORE_STRICT=1` or `LAKESHORE_DURATION_STRICT=1`; the gate sets it when the load is low and allows 30 s there, as its other lanes run beside the tests). A long sweep goes to the slow lane whole; the fast suite keeps a sample of it: the runs nearest each rule's edge, chosen by the rule's geometry and the sweep's tightest margins (for example `sampleRuns` in `v2/tests/helpers/shoreStarts.mjs`).
- Slow lanes before a change to physics, wind, Cruise, the bottom, the starts or the Regatta: `npm run test:v2:slow`, `npm run test:slow`.
- Merges run the fast gate: `bash tools/gate.sh [--pages "name1 name2"]` runs `test:v2` (with the duration lint), `build:v2`, the scrub, dist-smoke and the page tests named for the change, then prints one line. The node tests and the build run beside the GPU lanes, each lane has a hard wall budget, the Mac is held awake. It never runs golden frames, v1 tests or classic tests, whatever changed. A typical merge gates in 2 to 3 minutes plus its pages.
- The release check runs before an upload: `bash tools/gate.sh --release` = the fast gate's lanes, then `goldens:v2`, v1 (`npm test`), classic, v1's golden frames (`npm run goldens`) and every v2 page file. Run it on a clean committed tree. A green release run writes `renders/last-gate-sha`.
- Golden frames are few on purpose (v2: home, sail-13, night, storm; v1, frozen: start, night): a frame stays only if no page test asserts what it guards (the whole-scene look). `npm run goldens:v2 -- --bless <name>` only for a look that was reviewed by eye. Single page tests: `npm run test:pages:v2 -- <name>` (private Vite).
- CI runs `npm test` and `npm run test:v2` with both builds; the merge gate runs only the v2 lane, so run `npm test` before every push.
- Tests check behaviour (call the module, read its output, DOM or state), never the source text.

## Rules of the code

- v2 imports nothing from three.js (`v2/tests/no-three.test.mjs`) and nothing from `classic/` (`v2/tests/import-direction.test.mjs`).
- Deterministic scenes: no `Math.random()` and no wall clock in the scene when `?hour` is set. URL contract: `?hour=6.5&cam=A&seed=1&exposure=6&headless=1` (`hour` is local time at Tahoe on the map's highlight day, `src/sim/day.js`).
- Every URL flag is a row of a flag table (v2: `v2/engine/flags.js` `V2_ROWS` plus the shared rows).
- Wind is one module; every effect reads it. Water is wind-driven.
- Device-dependent behaviour is a policy in `src/core/features.js` read from `src/core/profile.js`; no user-agent sniffing, no device-width queries in new code.
- A new third-party asset needs a licence that allows redistribution here and a row in `ATTRIBUTION.md`.
- Comments say what the code does now and why. Dates, rulings, backlog ids and the story of how the code got here go in the commit message, not in a comment. Fix an old changelog comment when you touch its line; do not sweep whole files.

## Commits

- `type(scope): summary`, one subject per commit. Never `--no-verify`, never `--force`.
- Turn on the hooks once: `git config core.hooksPath .githooks`. They run `tools/oss/scrub.mjs` over each staged diff, commit message and push (secrets, local paths, emails, private names, internal names, money); fix a hit, do not bypass it. A false positive gets a rule with a reason in `.scrub-allow`.
- Machine-specific notes go in an untracked `CLAUDE.local.md`, never in this file.
