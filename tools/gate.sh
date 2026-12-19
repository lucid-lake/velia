#!/usr/bin/env bash
# The merge gate, in one command: test:v2 (with the duration lint), build:v2 + scrub + the air pack's size (tools/air-pack.mjs) + a boot
# of the built bundle (dist-smoke), and the page tests named for the change. No golden frames, no v1 tests, no classic tests, whatever changed: those are the release check.
#   bash tools/gate.sh [--base <rev>] [--pages "name1 name2"]       the merge gate (a typical run: 2 to 3 minutes plus the pages)
#   bash tools/gate.sh --release [--twice]                          the release check, before an upload: the merge gate's lanes, then
#                                                                   goldens:v2, v1 (npm test), classic, goldens:v1 and every v2 page file
# Logs to renders/postmerge-NNN.log (next free number) and ends with one summary line: each lane PASS/FAIL/TIMEOUT with its wall seconds,
# then the five slowest fast tests. Refuses to run on tracked uncommitted changes (it tests the working tree but names HEAD). A fully
# green --release run writes HEAD to renders/last-gate-sha. Page tests run with --rerun-failed: a FLAKY file shows in the summary and
# renders/flaky.log but does not fail the gate.
# Lanes run side by side where they share no GPU: the node tests (test:v2; with --release also v1 and classic) and the build chain
# (build:v2, scrub, air-pack) run in the background while the GPU lanes (dist-smoke after the build; with --release goldens:v2, goldens:v1;
# pages) run one at a time. Each lane has a hard wall budget (LANE_S below; PAGE_S per page file); past it the lane is stopped and reads
# TIMEOUT. A golden frame gets FRAME_S. The gate holds the Mac awake (caffeinate): a sleeping Mac froze lanes for many minutes.
# When the load is low at the start the fast lanes' duration lint gates (tools/test-lane.mjs: 15 s alone, 30 s here beside the other lanes).
#   LAKESHORE_PAGE_JOBS=1 serializes files on a busy GPU. Retries are always serial.
#   --base   the rev named in the log header (default the sha in renders/last-gate-sha when it names a commit, else HEAD~1)
#   --twice  with --release: goldens:v2 --twice (when re-blessing)
#   --v1, --no-v1, --skip-goldens  accepted and ignored (the merge gate never runs them; --release always does)
set -u
cd "$(dirname "$0")/.."
if [ -z "${GATE_AWAKE:-}" ] && command -v caffeinate >/dev/null; then
  GATE_AWAKE=1 exec caffeinate -i -s bash "$0" "$@"   # -s: no system sleep on AC power; -i: no idle sleep
fi
BASE= TWICE= PAGES= REL=
while [ $# -gt 0 ]; do
  case "$1" in
    --base) BASE="${2:?--base requires a revision}"; shift ;;
    --twice) TWICE="--twice --references" ;;
    --release) REL=1 ;;
    --v1|--no-v1|--skip-goldens) ;;   # the merge gate never runs v1 or goldens; --release always does
    --pages) PAGES="${2:?--pages requires selectors}"; shift ;;
    *) echo "gate: unknown argument $1"; exit 2 ;;
  esac
  shift
done
START_SHA=$(git rev-parse HEAD) || exit 1
PAGE_JOBS=${LAKESHORE_PAGE_JOBS:-2}
if [ "${LAKESHORE_STRICT:-0}" = 1 ]; then PAGE_JOBS=1; fi
case "$PAGE_JOBS" in 1|2) ;; *) echo "gate: LAKESHORE_PAGE_JOBS must be 1 or 2"; exit 2 ;; esac
if ! git diff --quiet "$START_SHA" --; then
  echo "gate: refusing to run: tracked files have uncommitted changes (the gate tests the working tree but logs HEAD)."
  echo "gate: commit or stash them first:"
  git diff --name-only HEAD -- | sed 's/^/  /'
  exit 2
fi
if [ -z "$BASE" ]; then
  BASE=HEAD~1
  if [ -r renders/last-gate-sha ]; then
    last=$(tr -d '[:space:]' < renders/last-gate-sha)
    if [ -n "$last" ] && git rev-parse -q --verify "$last^{commit}" >/dev/null; then BASE=$last
    else echo "gate: renders/last-gate-sha does not name a commit; base HEAD~1"; fi
  fi
fi
MODE=merge; [ -n "$REL" ] && MODE=release
# Count exactly the files the runner will execute. An unmatched literal must
# fail before launching the CPU lanes, even if it resembles a shell glob.
page_args=(--app v2)
if [ -n "$PAGES" ] && [ -z "$REL" ]; then
  read -r -a selectors <<< "$PAGES"
  if [ "${#selectors[@]}" = 0 ]; then echo "gate: empty page selection"; exit 2; fi
  for word in "${selectors[@]}"; do
    case "$word" in -*) echo "gate: invalid page selector $word"; exit 2 ;; esac
  done
  page_args+=("${selectors[@]}")
fi
if [ -n "$PAGES" ] || [ -n "$REL" ]; then
  listing=$(node tools/test_pages.mjs --list "${page_args[@]}") || exit 2
  npages=$(printf '%s\n' "$listing" | wc -l)
fi
prefix=$(node tools/lib/gateRun.mjs) || exit 2
LOG="$prefix.log"
LANES="$prefix.lanes"
echo "gate: $(git log --oneline -1 | cut -c1-80) ($MODE) → $LOG"
echo "== gate $(date '+%F %T') ${START_SHA:0:8} base $BASE $MODE" > "$LOG"
echo "uptime: $(uptime)" | tee -a "$LOG"
cores=$(sysctl -n hw.ncpu 2>/dev/null || nproc)
load1=$(uptime | sed -E 's/.*load averages?: *([0-9.]+).*/\1/')
# a quiet machine: the duration lint gates (a loaded Mac stretches wall times; then it only reports). Beside the build and the GPU
# lanes a test takes up to 2.5 times its time alone (the slowest, 6 s alone, took 14.6 s), so the limit here is 30 s: 12 s alone
if awk -v l="$load1" -v c="$cores" 'BEGIN { exit !(l < c / 3) }'; then export LAKESHORE_DURATION_STRICT=1; lint=gated; else lint="reported (load $load1)"; fi
export LAKESHORE_LANE_LIMIT_S=${LAKESHORE_LANE_LIMIT_S:-30}
echo "duration lint: $lint" >> "$LOG"
LANE_S=300 PAGE_S=300 FRAME_S=120   # a lane's wall budget; a page file's; a golden frame's (s)
export LAKESHORE_FRAME_S=$FRAME_S LAKESHORE_PAGE_FILE_S=$PAGE_S

run() {  # run <name> <budget s> <command...>: one lane, its log in $LANES/<name>.log, its result in $LANES/<name>.res
  local name="$1" budget="$2"; shift 2
  local t0=$SECONDS f="$LANES/${name//:/_}"
  { echo "== $name"; echo "uptime: $(uptime) (budget ${budget} s)"; } > "$f.log"
  timeout -k 30 "$budget" "$@" >> "$f.log" 2>&1
  case $? in
    0) r=PASS ;;
    124|137) r=TIMEOUT; echo "gate: $name stopped after its ${budget} s budget" >> "$f.log" ;;
    *) r=FAIL ;;
  esac
  echo "$name $r $((SECONDS - t0))s" > "$f.res"
  echo "  $name $r $((SECONDS - t0))s"
}
skip() { echo "$1 SKIP" > "$LANES/${1//:/_}.res"; }

# node tests (CPU): one after another, beside everything else
( run test:v2 $LANE_S npm run -s test:v2
  if [ -n "$REL" ]; then run v1 $LANE_S npm run -s test; run classic $LANE_S npm run -s test:classic; fi ) &
NODE_PID=$!
# the build chain (CPU, disk)
( run build:v2 $LANE_S npm run -s build:v2
  if grep -q PASS "$LANES/build_v2.res"; then run scrub 120 bash tools/scrub_dist.sh dist-v2; else skip scrub; fi
  if grep -q PASS "$LANES/build_v2.res"; then run air-pack 120 node tools/air-pack.mjs --dist dist-v2; else skip air-pack; fi ) &
BUILD_PID=$!
# the GPU lanes, one at a time
[ -n "$REL" ] && run goldens:v2 600 node tools/goldens.mjs --app v2 $TWICE
wait $BUILD_PID
# Cache timing needs the shipped chunks, and runs alone before page workers.
smoke=(node tools/dist-smoke.mjs dist-v2)
if [ -n "$REL" ] || [[ "${listing:-}" == *airPack.page.mjs* ]]; then smoke+=(--air); fi
if grep -q PASS "$LANES/build_v2.res"; then run dist-smoke $LANE_S "${smoke[@]}"; else skip dist-smoke; fi
if [ -n "$REL" ]; then run goldens:v1 $LANE_S node tools/goldens.mjs; fi
if [ -n "$PAGES" ] || [ -n "$REL" ]; then
  run pages $(( (npages + 1) * PAGE_S )) node tools/test_pages.mjs --jobs="$PAGE_JOBS" --rerun-failed "${page_args[@]}"
fi
wait $NODE_PID

SUMMARY= FAILED=0
required="test:v2 build:v2 scrub air-pack dist-smoke"
if [ -n "$REL" ]; then required="$required goldens:v2 v1 classic goldens:v1"; fi
if [ -n "$PAGES" ] || [ -n "$REL" ]; then required="$required pages"; fi
for lane in $required; do
  f="$LANES/${lane//:/_}"
  [ -f "$f.log" ] && cat "$f.log" >> "$LOG"
  if [ ! -s "$f.res" ]; then FAILED=1; SUMMARY="$SUMMARY $lane MISSING ·"; continue; fi
  res=$(cat "$f.res")
  case "$res" in *" PASS "*|*" SKIP") ;; *) FAILED=1 ;; esac
  SUMMARY="$SUMMARY $res ·"
done
if [ -n "$PAGES" ] || [ -n "$REL" ]; then
  flaky=$(sed -n '/^== pages$/,$p' "$LOG" | grep -c '^  FLAKY ')
  if [ "$flaky" -gt 0 ]; then
    SUMMARY="$SUMMARY pages FLAKY $flaky (renders/flaky.log) ·"
    echo "  pages FLAKY $flaky (passed on the re-run; see renders/flaky.log)"
  fi
fi
rm -rf "$LANES"
slowest=$(sed -n '/^v2: slowest five/,/^[^ ]/p' "$LOG" | grep '^  [0-9]' | head -5)
if [ -n "$slowest" ]; then { echo "slowest fast tests (v2):"; echo "$slowest"; } | tee -a "$LOG" | cut -c1-140; fi
# A side window can merge while the browser suite is serving source.
# Never certify a revision that did not run from start to finish.
if [ "$(git rev-parse HEAD)" != "$START_SHA" ] || ! git diff --quiet "$START_SHA" --; then
  FAILED=1
  SUMMARY="$SUMMARY checkout CHANGED"
fi
line="gate ${START_SHA:0:8}:${SUMMARY% ·} → $LOG"
echo "$line" >> "$LOG"
echo "$line"
if [ "$FAILED" = 0 ] && [ -n "$REL" ]; then echo "$START_SHA" > renders/last-gate-sha; fi
exit $FAILED
