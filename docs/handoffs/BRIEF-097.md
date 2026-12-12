# Handoff — BRIEF-097 ML forecast job: 7-day stock forecast + busy level written to the database

| | |
|---|---|
| **Implementer** | kj (Antigravity) · **Brief revision** 3 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-097-ml-forecast-to-db` (worktree `.worktrees/BRIEF-097`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `1c170452e3813303a170667458e70822c3c5a90d` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48809595750

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `cd app/ml && .venv/bin/ruff check .` | 0 | All checks passed! |
| Format | `cd app/ml && .venv/bin/ruff format --check .` | 0 | 37 files already formatted |
| Unit | `cd app/ml && .venv/bin/python -m pytest` | 0 | 95 passed, 13 deselected in 19.46s (includes `test_forecast.py` and `test_demo_forecast.py`) |
| DB | `cd app/ml && DATABASE_URL=postgresql://bar:bar@localhost:5432/bar_ml_demo .venv/bin/python -m pytest -m db` | 0 | 13 passed, 95 deselected in 6.10s (`test_daily_job.py` 9 + `test_postgres_source.py` 4) |

## Acceptance lock
n/a (no `e2e` / `repro` section on BRIEF-097 — `Sections on: runproof guard`).

## Owner approvals
none

## Pre-handoff review
subagent · standard (flash) · 0 Must fixed · 0 Suggest open · 2026-12-11

## Brief check
`pass · 2026-12-11` (execute §1b) — gaps found: 0 · `check-brief.sh` passed. Gate baseline on `main` (`382bf3d`): green (`ruff check .`, `ruff format --check .`, `pytest` 80 passed / 4 deselected, `pytest -m db` 4 passed / 80 deselected).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Private helpers / function split | `compute_forecast`, `_compute`, `_aligned`, `_format_error`, `_build_parser`, `run_forecast` in `jobs/daily.py`; `connect_write`, `STATEMENTS`, and `SQL_*` constants in `jobs/run_store.py`; `LINES_ITEM_ID` in `sources/usage.py`; `BUSY_QUANTILES` in `models/forecast.py` | Keeps public names from §2 / §4 intact (`previous_business_date`, `choose_served`, `daily_lines`, `busy_levels`, and all 8 `run_store` functions), separates pure frame computation from Postgres I/O for DB-free AC 3 tests, and exposes every SQL string cleanly for AC 12 inspection. |
| Failure injection in tests | `monkeypatch.setattr` inside `tests/test_daily_job.py` (`daily._compute`, `run_store.has_succeeded`, `run_store.running_recent`) and `monkeypatch.setenv` / `delenv` | Keeps production code free of test-only flags while deterministically testing AC 7, AC 9 (stale during compute), AC 10 (unique-index race) and AC 11 (missing `DATABASE_URL`). |

## Questions the brief did not answer
- Output stream for AC 9 busy exit (`forecast run <date> · busy · another run is in progress`): the brief specifies `stdout` for AC 1 / AC 6 (exit 0) and `stderr` for AC 7 (exit 1), and leaves the stream for AC 9 implicit. Matched `scripts/seed-demo.sh` convention by sending non-zero exit messages (`busy`, `failed`, missing `DATABASE_URL`) to `stderr` and exit 0 status lines (`succeeded`, `skipped`) to `stdout`.

## Read beyond the Read list
- `docs/features/INVARIANTS.md` — pre-check §1 confirmation that BRIEF-097 touches no listed invariant rows.
- `app/ml/pyproject.toml`, `app/ml/requirements.txt`, `app/ml/requirements-dev.txt`, `app/ml/tests/test_layout.py` — checked ruff rules, pytest `db` marker config, package versions, and layout import bans (`models` cannot import `sources`/`jobs`).
- `app/ml/tests/test_postgres_source.py`, `app/ml/tests/test_usage.py`, `app/ml/tests/test_forecast.py`, `app/ml/tests/test_demo_forecast.py` — mirrored existing test fixtures and style.
- `app/ml/generator/synth.py:1-60` — verified `INVENTORY` (13 items) referenced in AC 2.
- `app/ml/README.md`, `app/ml/scripts/seed-demo.sh` — checked existing documentation layout and CLI exit/stderr conventions.
- `app/backend/src/providers/database/migrations/1764000000000-MlInsightCore.ts:70-115` — verified exact `uq_ml_run_succeeded` partial unique index definition (line 93).

## Run proof
Assumption check: `docker compose -f infra/docker-compose.yml ps` confirmed `infra-postgres-1` (`postgres:16-alpine`) Up on `localhost:5432`.
Demo DB `bar_ml_demo` verified at Step 0: `order_item` = `32304`; `to_regclass` confirmed `ml_model_run`, `ml_forecast`, `ml_busy_level` exist.

From `.worktrees/BRIEF-097/app/ml` against `bar_ml_demo` with `ml_*` tables cleared (`order_item` = `32304`):

```text
$ export PATH="/opt/homebrew/opt/libpq/bin:$PATH"
$ export DATABASE_URL=postgresql://bar:bar@localhost:5432/bar_ml_demo
$ .venv/bin/python -m jobs.daily --model forecast --run-date 2026-11-30; echo "exit=$?"
forecast run 2026-11-30 · succeeded · served=model · wape model=0.2116 baseline=0.2794 · 91 forecast rows · 7 busy rows
exit=0
$ psql "$DATABASE_URL" -Atc "SELECT status, served, metrics->>'wape', baseline_metrics->>'wape', error IS NULL FROM ml_model_run WHERE model='forecast' AND run_date='2026-11-30'"
succeeded|model|0.211568|0.279418|t
$ psql "$DATABASE_URL" -Atc "SELECT count(*), min(for_date), max(for_date), count(lower) FROM ml_forecast"
91|2026-12-01|2026-12-07|0
$ psql "$DATABASE_URL" -Atc "SELECT for_date, level FROM ml_busy_level ORDER BY for_date"
2026-12-01|4
2026-12-02|3
2026-12-03|2
2026-12-04|5
2026-12-05|4
2026-12-06|2
2026-12-07|2
$ .venv/bin/python -m jobs.daily --model forecast --run-date 2026-11-30; echo "exit=$?"
forecast run 2026-11-30 · skipped · already succeeded
exit=0
$ psql "$DATABASE_URL" -Atc "SELECT count(*) FROM ml_model_run"
1
$ psql "$DATABASE_URL" -Atc "SELECT count(*) FROM ml_forecast"
91
```

Cross-check (AC 3): `metrics.wape = 0.211568 < baseline_metrics.wape = 0.279418` → `served = model`. Every expected output line in §7 is met.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `tests/test_daily_job.py::test_forecast_run_writes_run_forecasts_and_busy_levels` + §7 run proof (`exit=0`, `succeeded|model|0.211568|0.279418|t`, exact stdout line) | n/a (no screen) |
| 2 | ✅ | `tests/test_daily_job.py::test_forecast_run_writes_run_forecasts_and_busy_levels` + §7 run proof (`91|2026-12-01|2026-12-07|0`, 7 busy rows 1–5, all 13 `INVENTORY` items) | n/a (no screen) |
| 3 | ✅ | `tests/test_daily_pure.py::test_choose_served_requires_strictly_lower_model_wape`, `test_compute_forecast_uses_fit_predict_when_model_wins`, `test_compute_forecast_uses_seasonal_naive_when_baseline_wins` | n/a (no screen) |
| 4 | ✅ | `tests/test_busy_level.py::test_busy_levels_maps_90_day_history_quintiles`, `test_busy_levels_uses_strictly_below_threshold_boundary`, `test_busy_levels_empty_history_raises` | n/a (no screen) |
| 5 | ✅ | `tests/test_daily_lines.py::test_daily_lines_counts_rows_not_quantity_with_comp_void_and_cutoff`, `test_daily_lines_returns_usage_shaped_frame`, `test_daily_lines_handles_all_void_or_empty_order_items` | n/a (no screen) |
| 6 | ✅ | `tests/test_daily_job.py::test_rerun_same_run_date_skips_without_writing` + §7 run proof (second run `skipped`, exit 0, counts `1` and `91`) | n/a (no screen) |
| 7 | ✅ | `tests/test_daily_job.py::test_compute_failure_marks_run_failed_and_leaves_earlier_run_untouched`, `test_error_before_run_row_exits_1_with_stderr_and_no_row` | n/a (no screen) |
| 8 | ✅ | `tests/test_daily_job.py::test_rerun_after_failed_run_creates_new_succeeded_row` | n/a (no screen) |
| 9 | ✅ | `tests/test_daily_job.py::test_stale_running_row_is_marked_failed_and_new_run_succeeds`, `test_recent_running_row_blocks_as_busy_even_when_run_date_succeeded`, `test_run_marked_stale_during_compute_rolls_back_and_exits_1` | n/a (no screen) |
| 10 | ✅ | `tests/test_daily_job.py::test_second_success_hits_unique_index_and_rolls_back` | n/a (no screen) |
| 11 | ✅ | `tests/test_daily_pure.py::test_previous_business_date_applies_06h_bangkok_cutoff`, `test_previous_business_date_rejects_naive_datetime`, `test_cli_rejects_unknown_model_with_exit_2`, `test_cli_returns_exit_2_when_database_url_missing` | n/a (no screen) |
| 12 | ✅ | `jobs/daily.py` reads app tables only through `PostgresSource`; `tests/test_run_store_tables.py::test_run_store_statements_only_name_allowed_ml_tables`, `test_run_store_source_has_no_sql_referencing_other_tables` | n/a (no screen) |
| 13 | ✅ | All §5 gates exit 0; default `pytest` runs `test_forecast.py` (5 passed) and `test_demo_forecast.py` (2 passed) within 95 passed | n/a (no screen) |

## Disclosures
- **Spec vs reality gaps:** none
- **Compromises:** none
- **Callers affected:** none — nothing else writes `ml_*` tables yet; `models.forecast.fit_predict` and `sources.usage.daily_usage` are unchanged and their existing tests pass in the default gate.
- **Files outside the code map:** none
- **Out-of-scope defects found:** none
- **Living docs updated / env keys / migrations to run:** updated `app/ml/README.md` (daily forecast job section + layout table) and `docs/features/ml-insight/design.md` (*Slices* ② status row). No new env keys beyond `DATABASE_URL`; no new migrations.
