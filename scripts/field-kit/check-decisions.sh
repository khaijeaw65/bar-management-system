#!/usr/bin/env bash
# field-kit: DR decision guard (CI job `lock`). Only the owner decides: a change to the "## Decision" section
# of docs/decisions/DR-*.md on a branch needs a commit touching that file with
# "Approved-by: <owner> (decision)" (or "(session)"). Pending DRs with the template's placeholder pass.
set -euo pipefail
BRANCH="${GITHUB_HEAD_REF:-${GITHUB_REF_NAME:-$(git rev-parse --abbrev-ref HEAD)}}"
[ "$BRANCH" = main ] && { echo "decisions: skip (main)"; exit 0; }
BASE=$(git merge-base "${LOCK_BASE_REF:-origin/main}" HEAD)
dec() { git show "$1:$2" 2>/dev/null | awk '/^## Decision/{f=1} f' || true; }
FAIL=0
for F in $(git diff --name-only --diff-filter=AM "$BASE" HEAD -- 'docs/decisions/DR-*.md'); do
  OLD=$(dec "$BASE" "$F"); NEW=$(dec HEAD "$F")
  [ "$OLD" = "$NEW" ] && continue
  printf '%s\n' "$NEW" | grep -qE '^\*\*Decision:\*\* *<' && [ -z "$OLD" ] && continue   # new Pending DR, untouched template
  if git log --format=%B "$BASE..HEAD" -- "$F" | grep -qE '^Approved-by: .+ \((decision|session)\)$'; then
    echo "decisions: $F — Decision changed with the owner's Approved-by"
  else
    echo "decisions: FAIL — $F changes its Decision section without 'Approved-by: <owner> (decision)'"; FAIL=1
  fi
done
[ "$FAIL" = 0 ] && echo "decisions: pass"
exit $FAIL
