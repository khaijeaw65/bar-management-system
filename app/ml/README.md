# app/ml — ML demo (BRIEF-088)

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
| `generator/` | synthetic tables (`generate(seed, start, end, calendar)`) |
| `sources/` | read layer: table source, calendar loader, daily usage |
| `models/` | seasonal-naive baseline, LightGBM forecast, WAPE — DataFrames in, DataFrames out |
| `jobs/` | the demo command |
| `tests/` | pytest |
