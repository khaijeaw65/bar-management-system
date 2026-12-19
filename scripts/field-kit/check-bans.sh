#!/usr/bin/env bash
# field-kit: banned-pattern guard (CI job `lock`). Reads the Bans table of docs/rules/bans.md and fails when a line
# ADDED on this branch (code only: docs/, *.md and the gate scripts that name these patterns are excluded) matches a banned pattern. Existing code never fails:
# known violations are listed in the same file and cleaned up by their own brief.
# Exception: a commit on the branch with the trailer "Approved-by: <owner> (ban: <ID> · DR-###)" allows that ID (the DR is required).
set -euo pipefail
FILE="${BANS_FILE:-docs/rules/bans.md}"
[ -f "$FILE" ] || { echo "bans: skip (no $FILE)"; exit 0; }
BRANCH="${GITHUB_HEAD_REF:-${GITHUB_REF_NAME:-$(git rev-parse --abbrev-ref HEAD)}}"
[ "$BRANCH" = main ] && { echo "bans: skip (main)"; exit 0; }
BASE=$(git merge-base "${LOCK_BASE_REF:-origin/main}" HEAD)
MSGS=$(git log --format=%B "$BASE..HEAD")
# Bans rows: | ID | `regex` | code / tests / all | why |  — only rows under the "## Bans" heading
RULES=$(awk '/^## /{f=($0 ~ /^## Bans/)} f && /^\| *[A-Z]+-[0-9]+ *\| *`/' "$FILE")
[ -n "$RULES" ] || { echo "bans: pass (no rows)"; exit 0; }
# generated files listed under "## Generated" in the bans file (| `path or glob` | why |) are not checked
GEN=$(awk '/^## /{f=($0 ~ /^## Generated/)} f && /^\| *`/' "$FILE" | sed -E 's/^[^`]*`([^`]+)`.*/:(exclude)\1/')
set -f   # the Generated globs go to git as pathspecs, not to the shell
ADDED=$(git diff -U0 -M --diff-filter=AMR "$BASE" HEAD -- . ':(exclude)*.md' ':(exclude)docs/**' ':(exclude)ops/gates/**' ':(exclude)scripts/field-kit/**' ':(exclude).githooks/**' $GEN \
  | awk '/^\+\+\+ /{f=substr($0,7); next} /^\+/{print f ":" substr($0,2)}')
# test files: *.spec / *.test / *.e2e-spec, or under test/ tests/ e2e/ __tests__/ (prefix "path:" of each added line)
TESTS='^([^:]*/)?((test|tests|e2e|__tests__|mocks|__mocks__)/[^:]*|[^:/]*\.(spec|test|e2e-spec)\.[cm]?[jt]sx?):'
FAIL=0
while IFS= read -r ROW; do
  ID=$(printf '%s' "$ROW" | sed -E 's/^\| *([A-Z]+-[0-9]+) *\|.*/\1/')
  RE=$(printf '%s' "$ROW" | sed -E 's/^[^`]*`([^`]+)`.*/\1/' | sed 's/\\|/|/g')
  SCOPE=$(printf '%s' "$ROW" | sed -E 's/^[^`]*`[^`]+` *\| *([a-z]+).*/\1/')
  case "$SCOPE" in
    code)  POOL=$(printf '%s\n' "$ADDED" | grep -vE "$TESTS" || true) ;;
    tests) POOL=$(printf '%s\n' "$ADDED" | grep -E "$TESTS" || true) ;;
    *)     POOL="$ADDED" ;;
  esac
  HITS=$(grep -E -- "$RE" <<< "$POOL" 2>/dev/null) && GRC=0 || GRC=$?
  [ "$GRC" -gt 1 ] && { echo "bans: FAIL — bad pattern in $FILE for $ID: \`$RE\`"; FAIL=1; continue; }
  [ -z "$HITS" ] && continue
  if grep -qE "^Approved-by: .+ \(ban: $ID · DR-[0-9]+\)$" <<< "$MSGS"; then
    echo "bans: $ID allowed by the owner's Approved-by on this branch:"; printf '%s\n' "$HITS" | head -5 | sed 's/^/  /'
  else
    echo "bans: FAIL — $ID (\`$RE\`) on lines added by this branch:"; printf '%s\n' "$HITS" | head -10 | sed 's/^/  /'; FAIL=1
  fi
done <<< "$RULES"
[ "$FAIL" = 0 ] && echo "bans: pass"
[ "$FAIL" = 0 ] || echo "  → remove it, or get an Approved DR and commit with 'Approved-by: <owner> (ban: <ID> · DR-###)' (docs/rules/bans.md)."
exit $FAIL
