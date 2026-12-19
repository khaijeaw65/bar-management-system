#!/usr/bin/env bash
# field-kit: wait for the GitHub Actions workflow `ci` on a commit, quietly, and report the result.
# Usage: bash scripts/field-kit/ci-wait.sh <commit | ref> [--no-wait] [--timeout <minutes, default 30>] [--last-code]
# A commit can carry several `ci` runs (push + pull_request): the newest run per event counts, and the commit is
# green only when every one of them is green — one red run is red (GitHub's merge rule reads them all).
# A CI that can skip e2e (e.g. a SKIP_E2E switch) names a step with both "e2e" and "skip" that runs only when it
# skips; when that step ran, the commit is green without e2e — not e2e proof (exit 4).
# --last-code: a docs-only push (a handoff S, every H) skips the test steps, so its green proves nothing about the
#   code. With this flag the CI run that tested the latest code change (the first pushed commit carrying it) is
#   waited for too, and both must be green. Use it for S, fix rounds and H.
# Exit: 0 green · 1 red (failing jobs + key lines printed) · 3 still pending at the timeout · 2 no gh / no run found ·
#       4 green but e2e skipped (a brief with e2e → BLOCKED for the e2e gate; pr-review: not ready).
# --no-wait: report the current state once (used as the seed baseline on origin/main).
set -uo pipefail
REF="${1:?usage: ci-wait.sh <commit|ref> [--no-wait] [--timeout N] [--last-code]}"; shift
WAIT=1; TIMEOUT=30; LASTCODE=0
while [ $# -gt 0 ]; do case "$1" in --no-wait) WAIT=0;; --timeout) TIMEOUT="$2"; shift;; --last-code) LASTCODE=1;; esac; shift; done
command -v gh >/dev/null 2>&1 || { echo "ci: no gh CLI here — cannot read CI"; exit 2; }
SHA=$(git rev-parse --verify "$REF^{commit}" 2>/dev/null) || { echo "ci: unknown ref $REF"; exit 2; }
END=$(( $(date +%s) + TIMEOUT * 60 ))

wait_one() {   # $1 = sha → prints the report, returns 0 / 1 / 2 / 3 / 4
  local S="$1" RUNS PENDING RED SKIPPED ST EV URL
  while :; do
    # newest run per event (push, pull_request, …): "<id> <status> <conclusion> <event> <url>"
    RUNS=$(gh run list --workflow ci --commit "$S" --limit 30 --json databaseId,status,conclusion,event,createdAt,url \
          --jq 'group_by(.event) | map(max_by(.createdAt)) | .[] | "\(.databaseId) \(.status) \(.conclusion // "-") \(.event) \(.url)"' 2>/dev/null)
    if [ -n "$RUNS" ]; then
      PENDING=$(awk '$2 != "completed"' <<< "$RUNS")
      if [ -z "$PENDING" ]; then
        RED=$(awk '$3 != "success"' <<< "$RUNS")
        if [ -z "$RED" ]; then
          while read -r _ _ _ EV URL; do echo "ci: green on ${S:0:7} ($EV) · $URL"; done <<< "$RUNS"
          SKIPPED=$(while read -r ID _ _ _ _; do
            gh run view "$ID" --json jobs --jq '.jobs[].steps[] | select((.name | test("e2e";"i")) and (.name | test("skip";"i")) and .conclusion == "success") | .name' 2>/dev/null
          done <<< "$RUNS")
          if [ -n "$SKIPPED" ]; then
            echo "ci: e2e SKIPPED on ${S:0:7} (step: $(head -1 <<< "$SKIPPED")) — green without e2e is not e2e proof"; return 4
          fi
          return 0
        fi
        awk '$3 == "success" {print "ci: green ("$4") · "$5}' <<< "$RUNS"
        while read -r ID _ CO EV URL; do
          echo "ci: $CO on ${S:0:7} ($EV) · $URL"
          gh run view "$ID" --json jobs --jq '.jobs[] | select(.conclusion != "success" and .conclusion != "skipped") | "  job \(.name): \(.conclusion)"' 2>/dev/null
          gh run view "$ID" --log-failed 2>/dev/null \
            | grep -aE 'FAIL|✕|not ok|AssertionError|Error:|error TS|lock: |audit-check: |decisions: |bans: ' | head -n 20 | cut -c1-220 | sed 's/^/  /'
        done <<< "$RED"
        echo "ci: RED on ${S:0:7} — every ci run on the commit must be green (one red run blocks the merge)"; return 1
      fi
      read -r _ ST _ EV URL <<< "$(head -1 <<< "$PENDING")"
    elif [ "$WAIT" = 0 ]; then echo "ci: no run found for ${S:0:7}"; return 2; fi
    [ "$WAIT" = 0 ] && { echo "ci: ${ST:-queued} on ${S:0:7} (${EV:-?}) · ${URL:-}"; return 3; }
    [ "$(date +%s)" -ge "$END" ] && { echo "ci: still ${ST:-queued} after ${TIMEOUT} min on ${S:0:7} (${EV:-?}) · ${URL:-}"; return 3; }
    sleep 30
  done
}

CODE="$SHA"
if [ "$LASTCODE" = 1 ]; then
  LC=$(git log -1 --first-parent --format=%H "$SHA" -- . ':(exclude)docs/**' 2>/dev/null)   # the branch's own line: a merged-in main commit never counts
  # the CI run that tested that code is the first pushed commit from LC up to SHA that has runs of its own
  # (a push carrying LC tested it; a later docs-only push did not)
  if [ -n "$LC" ] && [ "$LC" != "$SHA" ]; then
    for C in $(git rev-list --reverse --first-parent "$LC^..$SHA" 2>/dev/null || echo "$LC"); do
      [ "$C" = "$SHA" ] && break
      N=$(gh run list --workflow ci --commit "$C" --limit 1 --json databaseId --jq length 2>/dev/null)
      [ "${N:-0}" -gt 0 ] && { CODE="$C"; break; }
    done
  fi
fi
if [ "$CODE" != "$SHA" ]; then
  echo "ci: ${SHA:0:7} carries no new code — its code was tested on ${CODE:0:7}; both must be green"
  wait_one "$CODE"; RC1=$?
  wait_one "$SHA"; RC2=$?
  for R in 1 3 2 4; do [ "$RC1" = "$R" ] || [ "$RC2" = "$R" ] && exit "$R"; done   # worst result wins
  exit 0
fi
wait_one "$SHA"; exit $?
