#!/usr/bin/env bash
# field-kit: mechanical check of spec documents (docs/rules/reviews.md §3) before the DOC review.
# Usage: bash scripts/field-kit/check-docs.sh <file.md> [...]
# Finds: template placeholders left (<…>), broken relative links, duplicate R / I ids, table rows whose
# column count differs from the header, hedge words. Code fences and HTML comments are skipped.
set -uo pipefail
[ $# -gt 0 ] || { echo "usage: check-docs.sh <file.md> [...]"; exit 2; }
HEDGE='\b(maybe|perhaps|probably|possibly|if needed|as appropriate|etc\.?|TBD|TBC|TODO|roughly|approximately|or similar)\b|อาจจะ|น่าจะ|ประมาณ|ตามความเหมาะสม|ถ้าจำเป็น|ไว้ค่อยคิด'
FAIL=0
for F in "$@"; do
  [ -f "$F" ] || { echo "$F: missing"; FAIL=1; continue; }
  BODY=$(awk '/^```/{f=!f; print ""; next} f{print ""; next} {print}' "$F" | sed -e '/<!--/,/-->/s/.*//')
  OUT=$(printf '%s\n' "$BODY" | awk -v dir="$(dirname "$F")" '
    { line=$0 }
    { bare=line; gsub(/`[^`]*`/, "", bare) }   # inline code may show path notation like `features/<f>/`
    bare ~ /<[a-zA-Z][^>]{0,60}>/ && bare !~ /<(br|img|sup|sub|details|summary|kbd|b|i|a)[ >\/]/ { print NR": placeholder left: " line }
    { s=line; while (match(s, /\]\([^)#]+\)/)) { t=substr(s, RSTART+2, RLENGTH-3); s=substr(s, RSTART+RLENGTH);
        if (t !~ /^(https?:|mailto:)/) { cmd="test -e \"" dir "/" t "\""; if (system(cmd)!=0) print NR": broken link: " t } } }
    /^\|/ { row=$0; gsub(/\\\|/,"",row); n=gsub(/\|/,"|",row); if (inT && n!=hdr) print NR": table row has " n-1 " columns, header " hdr-1; if (!inT){inT=1; hdr=n} next }
    { inT=0 }
  ')
  HW=$(printf '%s\n' "$BODY" | grep -nEi "$HEDGE" | sed 's/^\([0-9]*\):/\1: vague wording: /' || true)
  [ -n "$HW" ] && OUT="$OUT"$'\n'"$HW"
  DUP=$(grep -oE '^\| (R|I-)[0-9]+ \|' "$F" | sort | uniq -d)
  [ -n "$DUP" ] && OUT="$OUT"$'\n'"duplicate ids: $(echo $DUP | tr -d '|')"
  OUT=$(printf '%s\n' "$OUT" | sed '/^$/d')
  if [ -n "$OUT" ]; then echo "docs: $F"; printf '%s\n' "$OUT" | sed 's/^/  /'; FAIL=1; fi
done
[ "$FAIL" = 0 ] && echo "docs: pass — $*"
exit $FAIL
