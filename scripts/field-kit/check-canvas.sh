#!/usr/bin/env bash
# field-kit: Claude Design canvas publish gate (docs/rules/reviews.md §4) — run before announcing a version.
# Usage: bash scripts/field-kit/check-canvas.sh <canvas or design-source dir>
# Per board file (*.html): open/close balance for div, sc-if, sc-for; template leftovers ({{%, %s, an unclosed {{).
# Rendering the changed boards is still required — this only catches what breaks them blank.
set -uo pipefail
D="${1:?usage: check-canvas.sh <dir>}"; FAIL=0; N=0
while IFS= read -r F; do
  N=$((N+1))
  for T in div sc-if sc-for; do
    O=$(grep -oE "<$T([ >])" "$F" | wc -l); C=$(grep -oE "</$T>" "$F" | wc -l)
    [ "$O" -ne "$C" ] && { echo "canvas: $F — <$T> opened $O, closed $C"; FAIL=1; }
  done
  L=$(grep -nE '\{\{%|%s|\{\{[^}]*$' "$F" | head -5)
  [ -n "$L" ] && { echo "canvas: $F — template leftovers:"; printf '%s\n' "$L" | sed 's/^/  /'; FAIL=1; }
done < <(find "$D" -type f -name '*.html' | sort)
[ "$N" = 0 ] && { echo "canvas: no .html boards under $D"; exit 2; }
[ "$FAIL" = 0 ] && echo "canvas: pass — $N boards; now render the changed ones at 390 / 1024 / 1440"
exit $FAIL
