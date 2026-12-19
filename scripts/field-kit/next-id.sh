#!/usr/bin/env bash
# field-kit: reserve the next BRIEF / DR number and write its stub file at once, so parallel planning sessions
# never take the same number.
# Usage: bash scripts/field-kit/next-id.sh brief|dr <slug>      → prints: <ID> <stub path>
# Run it where the file belongs: the main checkout for a new brief or DR, the brief's worktree for a DR raised
# mid-brief — the stub is written in the current checkout, the reservation always in the main checkout.
# Highest number found in: the main checkout (uncommitted files too), every worktree, every branch's history
# (local and remote, after a fetch), branch names, and the reservations in <main checkout>/.field-kit/ids/
# (gitignored, shared by every session on this machine). The reservation is an atomic mkdir; a taken number moves
# to the next. Numbers 900–999 are kept for POC / scratch briefs: they never raise the sequence and are skipped.
set -uo pipefail
KIND="${1:?usage: next-id.sh brief|dr <slug>}"; SLUG="${2:?usage: next-id.sh brief|dr <slug>}"
case "$KIND" in
  brief) PFX=BRIEF; DIR=docs/briefs ;;
  dr)    PFX=DR;    DIR=docs/decisions ;;
  *) echo "next-id: kind is brief or dr"; exit 2 ;;
esac
SLUG=$(printf '%s' "$SLUG" | tr '[:upper:] ' '[:lower:]-' | tr -cd 'a-z0-9-')
HERE=$(git rev-parse --show-toplevel 2>/dev/null) || { echo "next-id: not in a git checkout"; exit 2; }
MAIN=$(cd "$(git rev-parse --git-common-dir)/.." && pwd)
git fetch -q origin 2>/dev/null || true
MAX=$( {
  ls "$MAIN/$DIR" 2>/dev/null
  git worktree list --porcelain 2>/dev/null | sed -n 's/^worktree //p' | while read -r W; do ls "$W/$DIR" 2>/dev/null; done
  git log --all --format= --name-only -- "$DIR" 2>/dev/null
  git for-each-ref --format='%(refname:short)' refs/heads refs/remotes 2>/dev/null
  ls "$MAIN/.field-kit/ids" 2>/dev/null
} | grep -oE "$PFX-[0-9]+" | grep -oE '[0-9]+$' | sed 's/^0*//' | awk '$1 != "" && ($1 < 900 || $1 > 999)' | sort -n | tail -1)
N=$(( ${MAX:-0} + 1 ))
mkdir -p "$MAIN/.field-kit/ids"
while :; do
  [ "$N" -ge 900 ] && [ "$N" -le 999 ] && N=1000
  mkdir "$MAIN/.field-kit/ids/$(printf '%s-%03d' "$PFX" "$N")" 2>/dev/null && break
  N=$((N+1))
done
ID=$(printf '%s-%03d' "$PFX" "$N")
date +%F > "$MAIN/.field-kit/ids/$ID/reserved"
FILE="$DIR/$ID-$SLUG.md"
mkdir -p "$HERE/$DIR"
if [ -f "$HERE/$DIR/_TEMPLATE.md" ]; then
  # the title line, and the commit subjects that name the brief itself — other ### placeholders are other items
  sed -e "1s/$PFX-###/$ID/" -e "s/(\\($PFX\\)-###)/(\\1-${ID#*-})/g" "$HERE/$DIR/_TEMPLATE.md" > "$HERE/$FILE"
else
  printf '# %s — %s\n' "$ID" "$SLUG" > "$HERE/$FILE"
fi
echo "$ID $FILE"
