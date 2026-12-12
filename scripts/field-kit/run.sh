#!/usr/bin/env bash
# field-kit: run a gate / test command quietly — full output to a log, a short summary to the session.
# Every line a command prints into an agent's context is re-read on every turn after it; the log keeps it out.
# Usage: bash scripts/field-kit/run.sh [--heavy] <name> -- <command …>   e.g. run.sh --heavy e2e -- pnpm --filter api test:e2e
# --heavy (e2e, docker stacks, full builds): one heavy run per machine at a time — another agent's heavy run is
# waited for (up to 60 min) instead of fighting it for the CPU.
# Every run is niced (FIELD_KIT_NICE, default 10): it takes idle CPU freely but yields to what the owner is
# using (a game stream, a call, the editor). Set FIELD_KIT_NICE=0 for full priority.
# Prints: exit code, duration, test-count lines, and on failure the failing tests plus the log's last lines.
set -uo pipefail
HEAVY=0; [ "${1:-}" = "--heavy" ] && { HEAVY=1; shift; }
NAME="${1:?usage: run.sh [--heavy] <name> -- <command …>}"; shift
[ "${1:-}" = "--" ] && shift
[ $# -gt 0 ] || { echo "usage: run.sh <name> -- <command …>"; exit 2; }
mkdir -p .field-kit/logs
LOG=".field-kit/logs/$(printf '%s' "$NAME" | tr -c 'A-Za-z0-9._-' '-').log"
if [ "$HEAVY" = 1 ]; then
  LOCK="${TMPDIR:-/tmp}/field-kit-heavy.lock"; WAITED=0
  until mkdir "$LOCK" 2>/dev/null; do
    OWNER=$(cat "$LOCK/pid" 2>/dev/null || true)
    if [ -n "$OWNER" ] && ! kill -0 "$OWNER" 2>/dev/null; then rm -rf "$LOCK"; continue; fi   # stale lock
    [ "$WAITED" = 0 ] && echo "run $NAME: waiting — another heavy run holds the machine ($(cat "$LOCK/what" 2>/dev/null))"
    WAITED=$((WAITED+10)); [ "$WAITED" -ge 3600 ] && { echo "run $NAME: gave up after 60 min waiting"; exit 75; }
    sleep 10
  done
  echo $$ > "$LOCK/pid"; echo "$NAME in $(pwd)" > "$LOCK/what"
  trap 'rm -rf "$LOCK"' EXIT INT TERM
fi
T0=$(date +%s)
NICE="${FIELD_KIT_NICE:-10}"
if [ "$NICE" != 0 ] && command -v nice >/dev/null 2>&1; then nice -n "$NICE" "$@" >"$LOG" 2>&1; RC=$?
else "$@" >"$LOG" 2>&1; RC=$?; fi
DT=$(( $(date +%s) - T0 ))
echo "run $NAME: exit $RC · ${DT}s · log $LOG"
# test-count lines from jest / vitest / node:test / playwright / go / gradle
grep -aE '^(Tests?|Test Suites|Test Files|Suites):|^# (pass|fail|tests)|[0-9]+ (passed|failed|skipped)|^(ok|FAIL)\s|BUILD (SUCCESSFUL|FAILED)' "$LOG" | tail -n 6 | sed 's/^/  /'
if [ "$RC" -ne 0 ]; then
  echo "  — failing:"
  grep -anE '(^|\s)(FAIL|✕|✗|×)\s|not ok |AssertionError|Error:|error TS[0-9]+|ERR_|expected .* (to|received)' "$LOG" | head -n 20 | cut -c1-220 | sed 's/^/  /'
  echo "  — last lines:"; tail -n 10 "$LOG" | cut -c1-220 | sed 's/^/  /'
fi
exit $RC
