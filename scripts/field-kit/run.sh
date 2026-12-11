#!/usr/bin/env bash
# field-kit: run a gate / test command quietly — full output to a log, a short summary to the session.
# Every line a command prints into an agent's context is re-read on every turn after it; the log keeps it out.
# Usage: bash scripts/field-kit/run.sh <name> -- <command …>     e.g. run.sh e2e -- pnpm --filter api test:e2e
# Prints: exit code, duration, test-count lines, and on failure the failing tests plus the log's last lines.
set -uo pipefail
NAME="${1:?usage: run.sh <name> -- <command …>}"; shift
[ "${1:-}" = "--" ] && shift
[ $# -gt 0 ] || { echo "usage: run.sh <name> -- <command …>"; exit 2; }
mkdir -p .field-kit/logs
LOG=".field-kit/logs/$(printf '%s' "$NAME" | tr -c 'A-Za-z0-9._-' '-').log"
T0=$(date +%s)
"$@" >"$LOG" 2>&1; RC=$?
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
