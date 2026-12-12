#!/usr/bin/env bash
# field-kit: wait for the GitHub Actions workflow `ci` on a commit, quietly, and report the result.
# Usage: bash scripts/field-kit/ci-wait.sh <commit | ref> [--no-wait] [--timeout <minutes, default 30>]
# Exit: 0 green · 1 red (failing jobs + key lines printed) · 3 still pending at the timeout · 2 no gh / no run found.
# --no-wait: report the current state once (used as the seed baseline on origin/main).
set -uo pipefail
REF="${1:?usage: ci-wait.sh <commit|ref> [--no-wait] [--timeout N]}"; shift
WAIT=1; TIMEOUT=30
while [ $# -gt 0 ]; do case "$1" in --no-wait) WAIT=0;; --timeout) TIMEOUT="$2"; shift;; esac; shift; done
command -v gh >/dev/null 2>&1 || { echo "ci: no gh CLI here — cannot read CI"; exit 2; }
SHA=$(git rev-parse --verify "$REF^{commit}" 2>/dev/null) || { echo "ci: unknown ref $REF"; exit 2; }
END=$(( $(date +%s) + TIMEOUT * 60 ))
while :; do
  RUN=$(gh run list --workflow ci --commit "$SHA" --limit 1 --json databaseId,status,conclusion,url \
        --jq '.[0] | "\(.databaseId) \(.status) \(.conclusion) \(.url)"' 2>/dev/null)
  if [ -n "$RUN" ] && [ "$RUN" != "null null null null" ]; then
    read -r ID ST CO URL <<<"$RUN"
    if [ "$ST" = completed ]; then
      if [ "$CO" = success ]; then echo "ci: green on ${SHA:0:7} · $URL"; exit 0; fi
      echo "ci: $CO on ${SHA:0:7} · $URL"
      gh run view "$ID" --json jobs --jq '.jobs[] | select(.conclusion != "success" and .conclusion != "skipped") | "  job \(.name): \(.conclusion)"' 2>/dev/null
      gh run view "$ID" --log-failed 2>/dev/null \
        | grep -aE 'FAIL|✕|not ok|AssertionError|Error:|error TS|lock: |audit-check: |decisions: ' | head -n 20 | cut -c1-220 | sed 's/^/  /'
      exit 1
    fi
  elif [ "$WAIT" = 0 ]; then echo "ci: no run found for ${SHA:0:7}"; exit 2; fi
  [ "$WAIT" = 0 ] && { echo "ci: ${ST:-queued} on ${SHA:0:7} · ${URL:-}"; exit 3; }
  [ "$(date +%s)" -ge "$END" ] && { echo "ci: still ${ST:-queued} after ${TIMEOUT} min on ${SHA:0:7} · ${URL:-}"; exit 3; }
  sleep 30
done
