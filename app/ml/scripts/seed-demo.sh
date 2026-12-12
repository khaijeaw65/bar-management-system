#!/bin/sh
# Loads seed SQL (python -m generator.seed_sql) into a demo database only (ml-insight R18).
# Usage: DATABASE_URL=postgresql://user:pass@host:5432/bar_ml_demo sh scripts/seed-demo.sh <file>
# Refuses (exit 2) without DATABASE_URL, without a file, or when the database name has no "demo".
# The file's own guard stops a second load on the same database (psql exits non-zero).
set -eu

[ -n "${DATABASE_URL:-}" ] || { echo "seed-demo: DATABASE_URL is not set" >&2; exit 2; }
[ "$#" -ge 1 ] || { echo "seed-demo: usage: sh scripts/seed-demo.sh <seed.sql>" >&2; exit 2; }
seed_file=$1
[ -f "$seed_file" ] || { echo "seed-demo: no such file: $seed_file" >&2; exit 2; }

database=$(psql "$DATABASE_URL" -Atc 'SELECT current_database()')
case "$database" in
  *demo*) ;;
  *) echo "seed-demo: refusing database '$database' (name must contain 'demo')" >&2; exit 2 ;;
esac

echo "seed-demo: loading $seed_file into $database"
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 --single-transaction -f "$seed_file"
echo "seed-demo: done"
