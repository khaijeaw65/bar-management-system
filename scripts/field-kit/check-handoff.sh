#!/usr/bin/env bash
# field-kit: handoff completeness before commit S (execute §5). Run inside the brief's worktree.
# Usage: bash scripts/field-kit/check-handoff.sh BRIEF-###
# Checks: the Implementer line names a tool; "Brief check:" recorded; "Pre-handoff review" recorded;
# every .field-kit/proof/ file named in the handoff exists; no container of this brief is still running.
set -uo pipefail
ID="${1:?usage: check-handoff.sh BRIEF-###}"; H="docs/handoffs/$ID.md"; FAIL=0
[ -f "$H" ] || { echo "handoff: $H missing"; exit 1; }
fail() { echo "handoff: $*"; FAIL=1; }
grep -qE '^\| \*\*Implementer\*\* \| [^<|]*\([^<)]+\)' "$H" || fail "Implementer line has no tool: | **Implementer** | <id> (<tool>)"
section() { awk -v h="$1" '$0 ~ "^## "h {f=1; next} /^## /{f=0} f' "$H"; }
section "Brief check" | grep -qE '20[0-9]{2}-[0-9]{2}-[0-9]{2}' || fail "Brief check not recorded with a date (execute §1b)"
section "Pre-handoff review" | grep -qiE '(subagent|fresh session|self-review).*[0-9]' || fail "Pre-handoff review not recorded: reviewer · findings · fixed"
for P in $(grep -oE '\.field-kit/proof/[A-Za-z0-9._/-]+\.(png|jpg|jpeg|gif|webp)' "$H" | sort -u); do
  [ -f "$P" ] || fail "proof file named but missing: $P"
done
if command -v docker >/dev/null 2>&1; then
  P=$(printf '%s' "$ID" | tr '[:upper:]' '[:lower:]')
  RUNNING=$(docker ps -q --filter "label=com.docker.compose.project=$P" 2>/dev/null | wc -l | tr -d ' ')
  [ "${RUNNING:-0}" -gt 0 ] && fail "$RUNNING container(s) of compose project $P still running — docker compose -p $P down -v"
fi
[ "$FAIL" = 0 ] && echo "handoff: pass — $H"
exit $FAIL
