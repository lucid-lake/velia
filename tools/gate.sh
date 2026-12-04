#!/usr/bin/env bash
# The per-merge gates in one command (refactor round 3, D pulled forward): test:v2, goldens:v2, build:v2 + scrub + a boot of the built bundle (dist-smoke),
# v1's fast tests (tests/ and classic/tests/) and goldens when src/, classic/ or tests/ changed, optional page tests. Logs to renders/postmerge-NNN.log (next free number)
# and ends with one summary line: each gate PASS/FAIL with its wall seconds. Refuses to run on tracked uncommitted changes (it tests the
# working tree but names HEAD). Logs `uptime` at the start and before each lane. A fully green run (goldens included) writes HEAD to
# renders/last-gate-sha. Page tests run with --rerun-failed: a FLAKY file shows in the summary and renders/flaky.log but does not fail the gate.
# Each lane has a wall budget (LANE_S below, the pages lane LANE_S_PAGE per page file): a lane past it is stopped and reads TIMEOUT.
#   bash tools/gate.sh [--base <rev>] [--twice] [--v1|--no-v1] [--pages "name1 name2"] [--skip-goldens]
#   --base   the rev to diff for "did src/, classic/ or tests/ change" (default the sha in renders/last-gate-sha when it names a commit,
#            else HEAD~1, i.e. the merge's first parent when run after a merge)
#   --twice  goldens:v2 --twice (when re-blessing)
set -u
cd "$(dirname "$0")/.."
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
n=$(ls renders/postmerge-[0-9][0-9][0-9].log 2>/dev/null | sed -E 's/.*-([0-9]{3})\.log/\1/' | sort -n | tail -1)
n=$(printf '%03d' $((10#${n:-0} + 1)))
LOG="renders/postmerge-$n.log"
echo "gate: $(git log --oneline -1 | cut -c1-80) (v1: $V1) → $LOG"
echo "== gate $(date '+%F %T') $(git rev-parse --short HEAD) base $BASE v1 $V1" > "$LOG"
echo "uptime: $(uptime)" | tee -a "$LOG"
SUMMARY= FAILED=0
LANE_S=3600 LANE_S_PAGE=1800   # a lane's wall budget, s; the pages lane gets LANE_S_PAGE per file it runs
run() {  # run <name> <budget s> <command...>
  local name="$1" budget="$2"; shift 2
  local t0=$SECONDS
  echo "== $name" >> "$LOG"
  echo "uptime: $(uptime) (budget ${budget} s)" >> "$LOG"
  timeout -k 30 "$budget" "$@" >> "$LOG" 2>&1
  case $? in
    0) r=PASS ;;
    124|137) r=TIMEOUT; FAILED=1; echo "gate: $name stopped after its ${budget} s budget" >> "$LOG" ;;
    *) r=FAIL; FAILED=1 ;;
  esac
  SUMMARY="$SUMMARY $name $r $((SECONDS - t0))s ·"
  echo "  $name $r $((SECONDS - t0))s"
}
run test:v2 900 npm run -s test:v2
[ -z "$SKIPG" ] && run goldens:v2 $LANE_S node tools/goldens.mjs --app v2 $TWICE
run build:v2 900 npm run -s build:v2
run scrub 300 bash tools/scrub_dist.sh dist-v2
run dist-smoke 600 node tools/dist-smoke.mjs dist-v2
if [ "$V1" = yes ]; then
  run v1 900 npm run -s test
  run classic 900 npm run -s test:classic
  [ -z "$SKIPG" ] && run goldens:v1 $LANE_S node tools/goldens.mjs
fi
if [ -n "$PAGES" ]; then
  npages=$(ls v2/tests/pages/*.page.mjs | grep -cE "$(echo $PAGES | tr ' ' '|')")
  run pages $(( (npages + 1) * LANE_S_PAGE )) node tools/test_pages.mjs --app v2 --rerun-failed $PAGES
  flaky=$(sed -n '/^== pages$/,$p' "$LOG" | grep -c '^  FLAKY ')
  if [ "$flaky" -gt 0 ]; then
    SUMMARY="$SUMMARY pages FLAKY $flaky (renders/flaky.log) ·"
    echo "  pages FLAKY $flaky (passed on the re-run; see renders/flaky.log)"
  fi
fi
line="gate $(git rev-parse --short HEAD):${SUMMARY% ·} → $LOG"
echo "$line" >> "$LOG"
echo "$line"
if [ "$FAILED" = 0 ] && [ -z "$SKIPG" ]; then git rev-parse HEAD > renders/last-gate-sha; fi
exit $FAILED
