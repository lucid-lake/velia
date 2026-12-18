#!/usr/bin/env bash
# Run at the worktree root. Pass --review to render the Blender inspection views.
set -eu
export TMPDIR="$PWD/renders/sky/tmp"
export BLENDER_USER_CONFIG="$TMPDIR/config"
export BLENDER="${BLENDER:-/Applications/Blender.app/Contents/MacOS/Blender}"
mkdir -p "$TMPDIR" renders/balloon renders/recovery
run_blender() {
  "$BLENDER" -b -t 3 --factory-startup --python-exit-code 1 --python "$1" -- "${@:2}"
}
run_blender tools/balloon/build.py
run_blender tools/balloon/recovery.py
python3 -B tools/balloon/check.py
node tools/sky/r44.mjs
node tools/sky/people.mjs
for part in deck heli wings; do
  run_blender tools/sky/studio.py "--$part" "$@"
done
python3 -B tools/sky/check.py
