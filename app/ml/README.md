# app/ml — ML demo (BRIEF-088) + demo database (BRIEF-092)

Offline demo: 180 days of synthetic bar sales shaped like `docs/schema.sql` → LightGBM forecast of
daily stock usage vs a "same weekday last week" baseline → WAPE for both + one PNG, labelled
**tuning**. No database, no API, no screen. Design: `docs/features/ml-insight/design.md`.

## Setup (once)

```bash
brew list libomp >/dev/null 2>&1 || brew install libomp   # LightGBM needs OpenMP on macOS
cd app/ml
python3.13 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
```

## Demo

```bash
cd app/ml
.venv/bin/python -m jobs.demo_forecast --seed 42      # writes out/demo_forecast.png
```

Prints three lines: the `[tuning]` header, `WAPE model=… baseline=… served=model|baseline`, and
the chart path. `served=model` only when the model WAPE is strictly lower than the baseline's.

## Gates

```bash
cd app/ml
.venv/bin/ruff check .
.venv/bin/ruff format --check .
.venv/bin/python -m pytest
```

`pytest` skips nothing silently: tests marked `db` are deselected by default (`addopts`) and run
with `-m db` against a seeded demo database (below). Without `DATABASE_URL` they fail.

## Demo database (BRIEF-092)

Loads the same synthetic data into Postgres so the ML code can read it back through
`sources/postgres.py`. The seed only goes into a **fresh** database whose name contains `demo` —
never the dev (`bar`) or e2e (`bar_test`) database. From the repo root, Docker running:

```bash
docker compose -f infra/docker-compose.yml up -d postgres
psql postgresql://bar:bar@localhost:5432/bar -c 'DROP DATABASE IF EXISTS bar_ml_demo' -c 'CREATE DATABASE bar_ml_demo'
(cd app/backend && PGDATABASE=bar_ml_demo pnpm migration:run)
cd app/ml
.venv/bin/python -m generator.seed_sql --out out/seed_demo.sql          # seed 42, 2026-06-04..2026-11-30
DATABASE_URL=postgresql://bar:bar@localhost:5432/bar_ml_demo sh scripts/seed-demo.sh out/seed_demo.sql
DATABASE_URL=postgresql://bar:bar@localhost:5432/bar_ml_demo .venv/bin/python -m pytest -m db
```

`seed-demo.sh` exits 2 without `DATABASE_URL`, without a file, or when the database name has no
`demo`; it loads in one transaction, and the file's guard refuses a second load (any target table
not empty). `psql` comes with `brew install libpq` (add `$(brew --prefix libpq)/bin` to `PATH`).
`menu_item.is_alcohol` is generated but not seeded until compliance-lock has its migration
(`generator/seed_sql.py` `NOT_MIGRATED`).

## Holiday calendar (yearly, manual)

```bash
cd app/ml
.venv/bin/python calendar/fetch_holidays.py 2027      # writes calendar/th_holidays_2027.csv
```

If a python.org Python fails with `CERTIFICATE_VERIFY_FAILED`, run its `Install Certificates.command`
or prefix the command with `SSL_CERT_FILE=/etc/ssl/cert.pem`.

Review the CSV diff before committing — rows are written as the API returns them. `calendar/` is a
plain data folder: no `__init__.py`, so `import calendar` stays the standard library.

## Layout

| Folder | Holds |
|---|---|
| `calendar/` | holiday CSV per year + `fetch_holidays.py` |
| `generator/` | synthetic tables (`generate(seed, start, end, calendar)`) + seed SQL (`seed_sql.py`) |
| `sources/` | read layer: synthetic / Postgres table source, calendar loader, daily usage |
| `models/` | seasonal-naive baseline, LightGBM forecast, WAPE — DataFrames in, DataFrames out |
| `jobs/` | the demo command |
| `scripts/` | `seed-demo.sh` — loads seed SQL into a demo database |
| `tests/` | pytest |
