#!/usr/bin/env bash
# field-kit: handoff completeness before commit S (execute §5). Run inside the brief's worktree.
# Usage: bash scripts/field-kit/check-handoff.sh BRIEF-###
# Checks: the Implementer line names a tool; one Status chosen; "Brief check:" recorded; "Pre-handoff review"
# recorded; every .field-kit/proof/ file named exists; no container of this brief still runs.
# Status Implemented also needs: every Run proof row and Gates row has a result (none "not run"), no ❌ in the
# AC check, and every changed file outside the brief's Code map (§4) / unlocks (§9) named under *Files outside the code map*.
set -uo pipefail
ID="${1:?usage: check-handoff.sh BRIEF-###}"; H="docs/handoffs/$ID.md"; FAIL=0
[ -f "$H" ] || { echo "handoff: $H missing"; exit 1; }
fail() { echo "handoff: $*"; FAIL=1; }
section() { awk -v h="$1" '$0 ~ "^## "h {f=1; next} /^## /{f=0} f' "$2"; }
rows() { grep -E '^\|' | grep -vE '^\|[ :|-]+\|?$' | tail -n +2; }   # table body rows (header + rule dropped)
NOTRUN='^ *(not run|skipped|todo)|^ *<|^ *(—|-)? *$'   # a result cell that is empty, a placeholder, or starts with not run

grep -qE '^\| \*\*Implementer\*\* \| [^<|]*\([^<)]+\)' "$H" || fail "Implementer line has no tool: | **Implementer** | <id> (<tool>)"
STATUS=$(grep -m1 -E '^\| \*\*Status\*\* \|' "$H" | cut -d'|' -f3 | sed -E 's/^ +| +$//g')
case "$STATUS" in *"pick one"*|*"Changes requested · "*|"") fail "Status not chosen (one of: Implemented · Changes requested · Audit PASS · BLOCKED · Sent back · Revised)";; esac
section "Brief check" "$H" | grep -qE '20[0-9]{2}-[0-9]{2}-[0-9]{2}' || fail "Brief check not recorded with a date (execute §1b)"
section "Pre-handoff review" "$H" | grep -qiE '(subagent|fresh session|self-review).*[0-9]' || fail "Pre-handoff review not recorded: reviewer · findings · fixed"
for P in $(grep -oE '\.field-kit/proof/[A-Za-z0-9._/-]+\.(png|jpg|jpeg|gif|webp)' "$H" | sort -u); do
  [ -f "$P" ] || fail "proof file named but missing: $P"
done

# Lessons logged at the moment (lesson skill): e2e-change approvals, brief-check gaps and fix rounds name a lesson
# ID that exists in docs/lessons.md
LID='((BRIEF|DEFECT)-[0-9]+-L-?[0-9]+|FEAT-[a-z0-9-]+-L-?[0-9]+|[HS][0-9]{6}-L-?[0-9]+|L-[0-9]{3})'   # BRIEF-###-L-<n>: older form, kept
has_lesson() {   # $1 = text; true when it names at least one lesson ID present in docs/lessons.md
  local ids; ids=$(grep -oE "$LID" <<< "$1" | sort -u)
  [ -n "$ids" ] || return 1
  while IFS= read -r L; do grep -qE "^\| $L \|" docs/lessons.md 2>/dev/null && return 0; done <<< "$ids"
  return 1
}
while IFS= read -r R; do
  [ -z "$R" ] && continue
  has_lesson "$R" || fail "e2e-change approval names no lesson in docs/lessons.md: $(cut -c1-100 <<< "$R")"
done <<< "$(section "Owner approvals" "$H" | rows | awk -F'|' '$2 ~ /e2e-change/' || true)"
BC=$(section "Brief check" "$H")
GAPS=$(grep -oiE 'gaps( found)?:? *[0-9]+' <<< "$BC" | grep -oE '[0-9]+' | head -1)
[ "${GAPS:-0}" -gt 0 ] && ! has_lesson "$BC" && fail "Brief check found $GAPS gap(s) but names no lesson in docs/lessons.md (one per gap)"
FRD=$(mktemp -d)   # one file per real fix round (the template's commented example is skipped)
awk -v d="$FRD" '/<!--/{c=1} c{ if (/-->/) c=0; next } /^### Fix round/{n++} n{print > (d "/" n)}' "$H"
for FR in "$FRD"/*; do
  [ -f "$FR" ] || continue
  has_lesson "$(cat "$FR")" || fail "$(head -1 "$FR") names no lesson in docs/lessons.md (the auditor's IDs, or one per finding)"
done
rm -rf "$FRD"

if grep -qi '^Implemented' <<< "$STATUS"; then
  # Run proof: one row per brief §7 step, each with a result (hard rule 3: not run is never pass)
  RP=$(section "Run proof" "$H" | rows)
  [ -n "$RP" ] || fail "Run proof has no table — one row per brief §7 step: | Step | Result |"
  COL=$(section "Run proof" "$H" | grep -m1 -E '^\|' | awk -F'|' '{for(i=2;i<NF;i++) if($i ~ /[Rr]esult/){print i; exit}} END{}')
  COL=${COL:-3}
  while IFS= read -r R; do
    [ -z "$R" ] && continue
    RES=$(awk -F'|' -v c="$COL" '{print $c}' <<< "$R")
    grep -qiE "$NOTRUN" <<< "$RES" && fail "Run proof row without a result → BLOCKED, not Implemented: $(cut -c1-120 <<< "$R")"
  done <<< "$RP"
  section "Gates" "$H" | rows | awk -F'|' '{for(i=2;i<NF;i++) if(tolower($i) ~ /^ *(not run|skipped)/){print; next}}' | sed 's/^/handoff: gate not run → BLOCKED, not Implemented: /' | cut -c1-160 | grep . && FAIL=1
  section "AC check" "$H" | rows | grep -E '❌' | sed 's/^/handoff: AC not met → not Implemented: /' | cut -c1-160 | grep . && FAIL=1

  # Files outside the code map (audit P3): changed files not covered by brief §4 / §9, tests or the brief's own docs
  B=$(ls docs/briefs/"$ID"-*.md docs/briefs/"$ID".md 2>/dev/null | head -1)
  BASE=$(git merge-base "${LOCK_BASE_REF:-origin/main}" HEAD 2>/dev/null)
  [ -n "$B" ] || fail "no docs/briefs/$ID-*.md here — cannot check files outside the code map (run inside the brief's worktree)"
  [ -n "$BASE" ] || fail "no merge base with ${LOCK_BASE_REF:-origin/main} — git fetch, then run again (files outside the code map unchecked)"
  if [ -n "$B" ] && [ -n "$BASE" ]; then
    TOKENS=$( { section "4[.]" "$B"; section "9[.]" "$B"; } | grep -oE '`[^`]+`' | tr -d '`' \
      | sed -E 's/:[0-9][0-9,:-]*$//; s/ .*$//' | grep -E '[./]' | grep -vE '^(GET|POST|PUT|PATCH|DELETE)$' \
      | while IFS= read -r T; do   # expand one {a,b,c} group: dir/{A,B}.tsx → dir/A.tsx dir/B.tsx
          case "$T" in *\{*,*\}*) PRE=${T%%\{*}; REST=${T#*\{}; ALTS=${REST%%\}*}; POST=${REST#*\}}
            printf '%s\n' "$ALTS" | tr ',' '\n' | sed "s|^|$PRE|; s|\$|$POST|";; *) printf '%s\n' "$T";; esac
        done | sort -u)
    OUTSIDE=$(section "Disclosures" "$H"; section "Files outside the code map" "$H"; section "Builder's choices" "$H")
    BRIEFTEXT=$(cat "$B" "$H")
    for F in $( { git diff --name-only "$BASE"; git ls-files --others --exclude-standard; } | sort -u); do   # committed + not yet committed
      case "$F" in
        docs/briefs/"$ID"*|docs/handoffs/"$ID".md|docs/audits/"$ID".md|docs/lessons.md) continue;;
        docs/decisions/DR-*|docs/defects/DEFECT-*)   # a DR / defect the brief carries: named in the brief or handoff
          N=$(basename "$F" | grep -oE '^(DR|DEFECT)-[0-9]+'); grep -qF -- "$N" <<< "$BRIEFTEXT" && continue;;
      esac
      grep -qE '(^|/)(test|tests|e2e|__tests__|mocks|__mocks__)/|\.(spec|test|e2e-spec)\.[cm]?[jt]sx?$' <<< "$F" && continue
      HIT=0
      while IFS= read -r T; do
        [ -z "$T" ] && continue
        T=${T%/}; T=${T%/\*\*}
        case "$F" in "$T"|*/"$T"|"$T"/*|*/"$T"/*) HIT=1; break;; esac
      done <<< "$TOKENS"
      [ "$HIT" = 1 ] && continue
      grep -qF -- "$F" <<< "$OUTSIDE" && continue
      grep -qF -- "$(basename "$F")" <<< "$OUTSIDE" && continue
      STEM=$(basename "$F"); STEM=${STEM%%.*}   # a bare component / module name counts only when it is distinctive
      case "$STEM" in index|page|layout|route|loading|error|types|utils|helpers|constants|schema|module|service|controller|config|main|app) ;;
        *) [ "${#STEM}" -ge 6 ] && grep -qwF -- "$STEM" <<< "$OUTSIDE" && continue;; esac
      fail "changed outside the code map and not disclosed: $F — list it under *Files outside the code map* with its reason"
    done
  fi
fi

if command -v docker >/dev/null 2>&1; then
  P=$(printf '%s' "$ID" | tr '[:upper:]' '[:lower:]')
  RUNNING=$(docker ps -q --filter "label=com.docker.compose.project=$P" 2>/dev/null | wc -l | tr -d ' ')
  [ "${RUNNING:-0}" -gt 0 ] && fail "$RUNNING container(s) of compose project $P still running — docker compose -p $P down -v"
fi
[ "$FAIL" = 0 ] && echo "handoff: pass — $H"
exit $FAIL
