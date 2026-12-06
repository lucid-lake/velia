#!/usr/bin/env bash
# The per-merge gates in one command: test:v2, goldens:v2, build:v2 + scrub + a boot of the built bundle (dist-smoke), v1's fast tests
# (tests/ and classic/tests/) and goldens when src/, classic/ or tests/ changed, optional page tests. Logs to renders/postmerge-NNN.log
# (next free number) and ends with one summary line: each gate PASS/FAIL/TIMEOUT with its wall seconds, then the five slowest fast tests.
# Refuses to run on tracked uncommitted changes (it tests the working tree but names HEAD). A fully green run (goldens included) writes
# HEAD to renders/last-gate-sha. Page tests run with --rerun-failed: a FLAKY file shows in the summary and renders/flaky.log but does not
# fail the gate.
# Lanes run side by side where they share no GPU: the node tests (test:v2, then v1 and classic) and the build chain (build:v2, scrub)
# run in the background while the GPU lanes (goldens:v2, dist-smoke after the build, goldens:v1, pages) run one at a time.
# Each lane has a hard wall budget (LANE_S below; the pages lane PAGE_S per file); past it the lane is stopped and reads TIMEOUT. A golden
# frame gets FRAME_S and a page file PAGE_S. The gate holds the Mac awake (caffeinate): a sleeping Mac froze lanes for many minutes.
# When the load is low at the start the fast lanes' duration lint gates (tools/test-lane.mjs: 15 s alone, 30 s here beside the other lanes).
#   bash tools/gate.sh [--base <rev>] [--twice] [--v1|--no-v1] [--pages "name1 name2"] [--skip-goldens]
#   --base   the rev to diff for "did src/, classic/ or tests/ change" (default the sha in renders/last-gate-sha when it names a commit,
#            else HEAD~1, i.e. the merge's first parent when run after a merge)
#   --twice  goldens:v2 --twice (when re-blessing)
set -u
cd "$(dirname "$0")/.."
if [ -z "${GATE_AWAKE:-}" ] && command -v caffeinate >/dev/null; then
  GATE_AWAKE=1 exec caffeinate -i -s bash "$0" "$@"   # -s: no system sleep on AC power; -i: no idle sleep
fi
BASE= TWICE= V1=auto PAGES= SKIPG=
while [ $# -gt 0 ]; do
  case "$1" in
    --base) BASE="$2"; shift ;;
    --twice) TWICE=--twice ;;
    --v1) V1=yes ;;
    --no-v1) V1=no ;;
    --pages) PAGES="$2"; shift ;;
    --skip-goldens) SKIPG=1 ;;
    *) echo "gate: unknown argument $1"; exit 2 ;;
  esac
  shift
done
if ! git diff --quiet HEAD --; then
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
if [ "$V1" = auto ]; then
  if git diff --quiet "$BASE" HEAD -- src/ classic/ tests/; then V1=no; else V1=yes; fi
fi
mkdir -p renders
n=$(ls renders/postmerge-[0-9][0-9][0-9].log 2>/dev/null | sed -E 's/.*-([0-9]{3})\.log/\1/' | sort -n | tail -1)
n=$(printf '%03d' $((10#${n:-0} + 1)))
LOG="renders/postmerge-$n.log"
LANES="renders/postmerge-$n.lanes"   # one log and one result file per lane, joined into LOG at the end
rm -rf "$LANES"; mkdir -p "$LANES"
echo "gate: $(git log --oneline -1 | cut -c1-80) (v1: $V1) → $LOG"
echo "== gate $(date '+%F %T') $(git rev-parse --short HEAD) base $BASE v1 $V1" > "$LOG"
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
  if [ "$V1" = yes ]; then run v1 $LANE_S npm run -s test; run classic $LANE_S npm run -s test:classic; fi ) &
NODE_PID=$!
# the build chain (CPU, disk)
( run build:v2 $LANE_S npm run -s build:v2
  if grep -q PASS "$LANES/build_v2.res"; then run scrub 120 bash tools/scrub_dist.sh dist-v2; else skip scrub; fi ) &
BUILD_PID=$!
# the GPU lanes, one at a time
[ -z "$SKIPG" ] && run goldens:v2 600 node tools/goldens.mjs --app v2 $TWICE
wait $BUILD_PID
if grep -q PASS "$LANES/build_v2.res"; then run dist-smoke $LANE_S node tools/dist-smoke.mjs dist-v2; else skip dist-smoke; fi
if [ "$V1" = yes ] && [ -z "$SKIPG" ]; then run goldens:v1 $LANE_S node tools/goldens.mjs; fi
if [ -n "$PAGES" ]; then
  npages=$(ls v2/tests/pages/*.page.mjs | grep -cE "$(echo $PAGES | tr ' ' '|')")
  run pages $(( (npages + 1) * PAGE_S )) node tools/test_pages.mjs --app v2 --rerun-failed $PAGES
fi
wait $NODE_PID

SUMMARY= FAILED=0
for lane in test:v2 goldens:v2 build:v2 scrub dist-smoke v1 classic goldens:v1 pages; do
  f="$LANES/${lane//:/_}"
  [ -f "$f.log" ] && cat "$f.log" >> "$LOG"
  [ -f "$f.res" ] || continue
  res=$(cat "$f.res")
  case "$res" in *" PASS "*|*" SKIP") ;; *) FAILED=1 ;; esac
  SUMMARY="$SUMMARY $res ·"
done
if [ -n "$PAGES" ]; then
  flaky=$(sed -n '/^== pages$/,$p' "$LOG" | grep -c '^  FLAKY ')
  if [ "$flaky" -gt 0 ]; then
    SUMMARY="$SUMMARY pages FLAKY $flaky (renders/flaky.log) ·"
    echo "  pages FLAKY $flaky (passed on the re-run; see renders/flaky.log)"
  fi
fi
rm -rf "$LANES"
slowest=$(sed -n '/^v2: slowest five/,/^[^ ]/p' "$LOG" | grep '^  [0-9]' | head -5)
if [ -n "$slowest" ]; then { echo "slowest fast tests (v2):"; echo "$slowest"; } | tee -a "$LOG" | cut -c1-140; fi
line="gate $(git rev-parse --short HEAD):${SUMMARY% ·} → $LOG"
echo "$line" >> "$LOG"
echo "$line"
if [ "$FAILED" = 0 ] && [ -z "$SKIPG" ]; then git rev-parse HEAD > renders/last-gate-sha; fi
exit $FAILED
