# BRIEF-097 — ML forecast job: 7-day stock forecast + busy level written to the database (ml-insight slice ②)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Antigravity) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: ml-insight` → [requirements](../features/ml-insight/requirements.md) R1, R7, R9, R12, R13 · [design](../features/ml-insight/design.md) *Flow* (transaction boundary) · *Contracts* P1 · *Slices* ② |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-092 — merged (`origin/main` @ `eddb00a`) · seed only when a slot frees (BRIEF-093, BRIEF-096 in flight — workflow §3.4; no overlap) · **Unblocks** ml-insight ⑤ (daily job for all models), ⑥ (insight API: reorder, busy) |
| **Sections on** | `runproof` `guard` |
| **UI** | none |
| **Run with** | build: standard / high (1 hard flag) · audit: strongest / high |
| **Flags** | concurrency/tx (hard — one run per model per day: run row committed first, one transaction for the results, failure recorded in its own transaction, a re-run never duplicates) |

## 1. Goal
One command reads the bar's sales from Postgres, trains the forecast, checks it against the simple baseline, and stores the next 7 days of stock usage per item plus a 1–5 busy level per night, tagged with the run date and whether the model or the baseline was used. This is the data the reorder list and the roster busy row (⑥, ⑦) will read. Requirements: R1, R7, R9, R12, R13.

*Run* = one row in `ml_model_run` for one model and one business date. *Served* = which numbers were stored: the model's, or the baseline's when the model scored worse (R12). *Business date* = date in Asia/Bangkok after subtracting the 06:00 cut-off.

## 2. Scope
**In** (`app/ml/**` only):
- `jobs/daily.py` — CLI `python -m jobs.daily --model forecast [--run-date YYYY-MM-DD]` and the run lifecycle; pure helpers `previous_business_date(now)` and `choose_served(model_wape, baseline_wape)`.
- `jobs/run_store.py` — the SQL for `ml_model_run`, `ml_forecast`, `ml_busy_level`.
- `sources/usage.py` — add `daily_lines(tables, start, end)` (next to `daily_usage`, same cut-off).
- `models/forecast.py` — add `busy_levels(history, predicted)`; `fit_predict` unchanged.
- tests, `README.md`, `design.md` *Slices* ② status line.

**Out:** anomaly / recommendation runs (③, ④) · scheduling all models + health (⑤) · API, reorder-hint formula (⑥) · UI (⑦) · ECS schedule, `ml_writer` DB role (⑧) — this brief writes with the `DATABASE_URL` user · `lower` / `upper` (NULL — no range model yet) · public dataset (requirements Q1) · promo / event / ticket features · holiday CSV for 2027 (a 2027 run date fails until that CSV exists — README says so).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | `python -m jobs.daily --model forecast --run-date 2026-11-30` runs on the seeded demo DB (BRIEF-092, seed 42) | Exit 0; one `ml_model_run` row `model='forecast'`, `run_date=2026-11-30`, `status='succeeded'`, `served` set, `finished_at` set, `error` NULL, `version='forecast-lgbm-1'`, `period_start=2026-06-04`, `period_end=2026-11-30`, `metrics={"wape": <model>, "holdout_days": 28}`, `baseline_metrics={"wape": <baseline>, "holdout_days": 28}`; after the commit stdout prints one line `forecast run 2026-11-30 · succeeded · served=<model\|baseline> · wape model=<x.xxxx> baseline=<x.xxxx> · 91 forecast rows · 7 busy rows` |
| 2 | The run's result rows are read | `ml_forecast`: one row per inventory item × each date 2026-12-01 … 2026-12-07 (13 × 7 = 91, items from `synth.py` `INVENTORY`), `qty` ≥ 0 rounded to 3 decimals, `lower` / `upper` NULL. `ml_busy_level`: one row per date 2026-12-01 … 2026-12-07, `level` 1–5. Result rows exist only for `succeeded` runs |
| 3 | `choose_served(model_wape, baseline_wape)` is called (pytest, no DB) | `'model'` only when `model_wape < baseline_wape`; equal or higher → `'baseline'` (R12). When served is `baseline`, the stored `qty` = `seasonal_naive` for that item and date and busy levels come from the baseline line count; when `model`, `qty` = `fit_predict` output (pytest with frames, no DB) |
| 4 | `models.forecast.busy_levels(history, predicted)` runs | `history`, `predicted`: `Sequence[float]`; returns `list[int]` (plain Python `int`). Thresholds = `numpy.quantile(history, [0.2, 0.4, 0.6, 0.8])` (default linear); level = 1 + number of thresholds strictly below the prediction. Fixtures: history 1…90, predictions [10, 30, 50, 70, 90] → [1, 2, 3, 4, 5]; history 1…101 (thresholds exactly 21, 41, 61, 81), predictions [21, 41, 61, 81, 82] → [1, 2, 3, 4, 5] |
| 5 | `sources.usage.daily_lines(tables, start, end)` runs | Usage-shaped frame `inventory_item_id = "__lines__"`, `for_date` (`datetime.date`), `qty` (float) = number of `order_item` rows (not `quantity`) with `cancel_kind` NULL or `'comp'`, by business date; one row per date in `[start, end]`, zero-filled. Fixture includes a void line (excluded), a comp line (counted), a 01:30 line (previous date) |
| 6 | The same command runs again for the same `run_date` | No new rows anywhere; stdout `forecast run 2026-11-30 · skipped · already succeeded`; exit 0 |
| 7 | A run fails after its run row was written (db test: the compute step raises) | No `ml_forecast` / `ml_busy_level` rows for that run; a separate connection sets that run `status='failed'`, `finished_at`, `error` = `"<ExceptionClass>: <message>"` (first 2000 chars) in one UPDATE; exit 1; an earlier succeeded run of another date is untouched. An error **before** the run row is written (e.g. DB unreachable) → stderr message, exit 1, no row |
| 8 | A failed run exists for `(forecast, 2026-11-30)` and the command runs again | A new run row is written and ends `succeeded` with 91 + 7 result rows; the failed row is unchanged (history); exit 0 |
| 9 | The job starts while a `forecast` row (any `run_date`) is `running` | Rows with `started_at < now() - interval '60 minutes'` (SQL clock) become `failed`, `error='stale: job did not finish'`, `finished_at=now()` in one UPDATE; if a `running` row younger than 60 min remains, the job exits 1 with `forecast run <date> · busy · another run is in progress` and writes nothing — even when that date already succeeded (busy is checked before skip). A run whose own row was marked stale meanwhile: its success update matches 0 rows → it rolls back, writes no result rows, exits 1 |
| 10 | A second success for the same `(model, run_date)` is attempted (db test: after one success, run the job again with `run_store.has_succeeded` and `run_store.running_recent` monkeypatched to return false) | The second success UPDATE raises `UniqueViolation` naming `uq_ml_run_succeeded`; that run is recorded `failed` with that error; exit 1; still exactly 1 succeeded run, 91 `ml_forecast` and 7 `ml_busy_level` rows, all with the first run's id |
| 11 | `--run-date` is omitted (pytest on `previous_business_date(now)`) | `(now in Asia/Bangkok − 6 h).date() − 1 day`; fixtures: 2026-12-11 20:00 +07 → 2026-12-10; 2026-12-11 05:00 +07 → 2026-12-09. `--model` other than `forecast` → argparse error, exit 2; `DATABASE_URL` missing → message, exit 2 |
| 12 | The code is read | Application tables are read only through `PostgresSource` (read-only session, BRIEF-092); `jobs/run_store.py` SQL names no table other than `ml_model_run`, `ml_forecast`, `ml_busy_level` (pytest over the module's SQL strings) |
| 13 | Gates run | §5 all exit 0; default `pytest` (non-`db`) still runs `test_forecast.py` and `test_demo_forecast.py` green |

## 4. Code map
| File | Owns |
|---|---|
| `app/ml/jobs/daily.py` | new — CLI, `previous_business_date`, `choose_served`, compute (backtest → served → 7-day forecast → busy), lifecycle (AC 1, 6–11) |
| `app/ml/jobs/run_store.py` | new — `mark_stale`, `running_recent`, `has_succeeded`, `start_run`, `finish_run`, `fail_run`, `insert_forecast`, `insert_busy` (psycopg, parameterised SQL) |
| `app/ml/sources/usage.py` | add `daily_lines` (AC 5) |
| `app/ml/models/forecast.py` | add `busy_levels` (AC 4); `fit_predict` unchanged |
| `app/ml/tests/test_busy_level.py` · `test_daily_lines.py` · `test_daily_pure.py` | AC 3, 4, 5, 11 (no DB) |
| `app/ml/tests/test_daily_job.py` (`db`) | AC 1, 2, 6–10 on the demo DB |
| `app/ml/tests/test_run_store_tables.py` | AC 12 |
| `app/ml/README.md` | job section (demo DB needs `--run-date 2026-11-30`; 2027 needs its holiday CSV) |
| `docs/features/ml-insight/design.md` | *Slices* ② status line (last step) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/ml-insight/requirements.md` | R1 (:40), R7 (:46), R9 (:48), R12 (:51), R13 (:52) | what the run must store |
| `docs/features/ml-insight/design.md` | *Flow* "Transaction boundary" (:71) · *Contracts* P1 `ml_model_run`, `ml_forecast`, `ml_busy_level`, `uq_ml_run_succeeded` · *Rules* bullet "A model worse than its baseline …" (:200) · *Slices* ② (:226) | lifecycle + tables |
| `app/backend/src/providers/database/migrations/1764000000000-MlInsightCore.ts` | `:11-47` | real CHECKs (`ml_run_succeeded_chk`, `ml_run_failed_chk`) and the partial unique index |
| `app/ml/models/forecast.py`, `models/baselines.py`, `models/metrics.py`, `sources/postgres.py`, `sources/usage.py`, `sources/calendar.py`, `jobs/demo_forecast.py:30-90` | whole files / lines | reuse: same split, metric and alignment (`_aligned`) as the demo |
| `docs/handoffs/BRIEF-092.md` | run proof (:97-101) | demo DB counts (`order_item` 32304) |
| `docs/rules/audit.md` | §3 TX-1 … TX-6 | the hard flag's checklist |

## 5. Gates
**Setup** (zsh-safe):
```bash
docker compose -f infra/docker-compose.yml up -d postgres
brew list libomp >/dev/null 2>&1 || brew install libomp
command -v psql >/dev/null 2>&1 || brew install libpq
export PATH="$(brew --prefix libpq)/bin:$PATH"
cd app/ml && python3.13 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt && cd ../..
```
Demo DB: the README "demo database" steps from BRIEF-092 (fresh `bar_ml_demo`, `PGDATABASE=bar_ml_demo pnpm migration:run` in `app/backend`, `generator.seed_sql`, `seed-demo.sh`).

**Gates** (from `app/ml`):
```bash
.venv/bin/ruff check . && .venv/bin/ruff format --check . && .venv/bin/python -m pytest
DATABASE_URL=postgresql://bar:bar@localhost:5432/bar_ml_demo .venv/bin/python -m pytest -m db
```

## 7. Run proof
From `app/ml`, demo DB freshly seeded:
```bash
export DATABASE_URL=postgresql://bar:bar@localhost:5432/bar_ml_demo
.venv/bin/python -m jobs.daily --model forecast --run-date 2026-11-30; echo "exit=$?"
psql "$DATABASE_URL" -Atc "SELECT status, served, metrics->>'wape', baseline_metrics->>'wape', error IS NULL FROM ml_model_run WHERE model='forecast' AND run_date='2026-11-30'"
psql "$DATABASE_URL" -Atc "SELECT count(*), min(for_date), max(for_date), count(lower) FROM ml_forecast"
psql "$DATABASE_URL" -Atc "SELECT for_date, level FROM ml_busy_level ORDER BY for_date"
.venv/bin/python -m jobs.daily --model forecast --run-date 2026-11-30; echo "exit=$?"
psql "$DATABASE_URL" -Atc "SELECT count(*) FROM ml_model_run"
psql "$DATABASE_URL" -Atc "SELECT count(*) FROM ml_forecast"
```
Expected: first run exit 0 with the AC 1 line · `succeeded|<model or baseline>|…|…|t` · `91|2026-12-01|2026-12-07|0` · 7 lines with levels 1–5 · second run `skipped`, exit 0 · `1` · `91`. The handoff pastes each output; the `served` value is cross-checked against the two WAPE values (AC 3).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** none (`docs/features/ml-insight/design.md` status row = last build step, `agent-boundaries.md` *Workflow & Spec Documents*).
- **Pre-decided** (Source: Field, session, 2026-12-11 20:18 for horizon, busy rule, served rule, NULL bounds, scope; the Dry Run items incl. the accepted race and per-model busy scope: Field, session, 2026-12-11 20:27):
  - **Horizon:** 7 days, `run_date + 1` … `run_date + 7`; lags stay ≥ 7 (BRIEF-088), so every lag of a forecast day is an actual day ≤ `run_date`.
  - **Data load:** `PostgresSource(DATABASE_URL).load_tables(period_start, run_date)` once; `period_start = run_date − 179`; calendar `load_calendar(period_start, run_date + 7 days)`.
  - **Backtest + served:** train on history ≤ `run_date − 28`, score the last 28 days with `models.metrics.wape` for `fit_predict` and `seasonal_naive`, aligned as `jobs/demo_forecast.py:_aligned`; `choose_served` (AC 3). Then the served method forecasts the 7 days from all history ≤ `run_date`, for usage and for `daily_lines`.
  - **Busy level:** served-method forecast of `daily_lines` → `busy_levels(history = last 90 `daily_lines` values ending `run_date`, predicted = the 7 forecasts)`.
  - **Stored values:** `qty = round(x, 3)`; `lower` / `upper` NULL; `level` as Python `int`; `version = 'forecast-lgbm-1'` (constant in `jobs/daily.py`); `metrics` / `baseline_metrics` = `psycopg.types.json.Jsonb({"wape": round(x, 6), "holdout_days": 28})`.
  - **Clock:** `started_at` is never passed by Python (column default); `finished_at = now()` and the 60-minute comparison are SQL (`now() - interval '60 minutes'`). Tests create old rows with `started_at = now() - interval '61 minutes'` in SQL.
  - **Lifecycle** (design *Flow* :71), each status change one conditional UPDATE:
    1. `mark_stale`: `UPDATE ml_model_run SET status='failed', error='stale: job did not finish', finished_at=now() WHERE model=%s AND status='running' AND started_at < now() - interval '60 minutes'`.
    2. `running_recent(model)` (any `run_date`) → busy, exit 1 (AC 9).
    3. `has_succeeded(model, run_date)` → skip, exit 0 (AC 6).
    4. `start_run` inserts `status='running'` with `period_start`, `period_end`; returns `id`.
    5. Compute (no connection open).
    6. One transaction on a new connection: `insert_forecast`, `insert_busy`, then `finish_run`: `UPDATE … SET status='succeeded', served=%s, finished_at=now(), metrics=%s, baseline_metrics=%s WHERE id=%s AND status='running'`; rowcount ≠ 1 → raise (transaction rolls back) (AC 9 last sentence).
    7. Any exception in 5–6 → new connection, one transaction: `fail_run`: `UPDATE … SET status='failed', error=%s, finished_at=now() WHERE id=%s AND status='running'` (rowcount 0 → note on stderr, ignore); exit 1. If 7 itself fails → stderr, exit 1; the row stays `running` until the stale rule (AC 9).
    The `try` covers only 5 up to and including the step-6 commit; stdout is printed after it, so nothing after a successful commit reaches 7.
  - **Accepted race (TX-1, TX-2):** checks 2–3 and the insert in 4 are deliberately not atomic. Two jobs started together both compute; `uq_ml_run_succeeded` lets only one reach `succeeded`, the other is recorded `failed` (AC 10). Daily job — no advisory lock.
  - **Connections (TX-3, TX-4):** application reads through `PostgresSource` (own read-only connection). Writes use short-lived connections opened with `psycopg.connect(DATABASE_URL, autocommit=True)`, every write inside `with conn.transaction():` — (a) steps 1–4, closed before compute; (b) step 6 on a new connection opened after compute; (c) step 7 on another new connection. No transaction open during compute; a connection that raised is closed, never reused. Python catches `Exception` only; a killed process leaves `running` for the stale rule.
  - **Callers affected (TX-6):** none — nothing else writes `ml_*` yet (only the migration and `app/backend/test/ml-schema.e2e-spec.ts` on the backend test DB). `fit_predict` and `daily_usage` are unchanged; their tests stay in the default gate (AC 13).
  - **db tests:** assert `current_database()` contains `demo`, then delete rows of `ml_anomaly_staff`, `ml_anomaly`, `ml_item_pair`, `ml_busy_level`, `ml_forecast`, `ml_model_run` (FK order) at the start of each test.

## 10. Dry Run — walk the build steps (before Ready)
Walked by two fresh subagents (brief + repo only): BR-1…9 walk (standard) and BR-10 risk on TX-1…6 (strongest). 21 gaps (5 must, 16 should), all closed in Revision 2.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | none | demo DB (README:44-51), count 32304 (`docs/handoffs/BRIEF-092.md:101`) | `psql` keg-only → `export PATH` in Setup · count unsourced → Read list row |
| 1 | `sources/usage.py`, `models/forecast.py` | cut-off in `sources/usage.py:7-8`; `test_layout.py` forbids `models` → `sources` | `daily_lines` in `models` would break the layout test → moved to `sources/usage.py` · semantics + signature → AC 4, AC 5 |
| 2 | new `jobs/run_store.py` | columns/CHECKs `MlInsightCore.ts:11-47` | JSON adapter, `int` levels, conditional UPDATEs → §9 |
| 3 | new `jobs/daily.py` | `PostgresSource` `sources/postgres.py:42-56`; calendar CSV covers 2026-12-01…07 | calendar span, test seams, alignment → §9 + AC 3, 11 |
| 4 | new `tests/test_daily_job.py` | fixture pattern `tests/test_postgres_source.py:21-33` | concurrent-success test would block on the index → AC 10 sequential design · cleanup FK order → §9 |
| 5–7 | README, run proof, `design.md:226` | — | two statements in one `-c` → split · demo date caveat → README |
TX checklist (BR-10): TX-1 AC 10 + accepted race · TX-2 conditional UPDATEs + `mark_stale` single statement · TX-3 one connection per phase · TX-4 no connection open during compute, stdout after commit · TX-5 AC 6 (after success) + AC 8 (after failure) · TX-6 none (stated). Extra: stale run cannot return as succeeded (AC 9), post-commit errors cannot mark a success failed (§9 step 7), SQL clock only.

**Builder's choice** — reported in the handoff:
| Item | Bound |
|---|---|
| Private helpers / function split | inside `jobs/daily.py`, `jobs/run_store.py`, `sources/usage.py`, `models/forecast.py`; the public names in §2 / §4 stay |
| Failure injection in tests | monkeypatch inside the test module only; no test-only flags in production code |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/ml/pyproject.toml` (ruff, pytest, `-m 'not db'`), `requirements-dev.txt`, `infra/docker-compose.yml:2-11`, `scripts/seed-demo.sh` | OK |
| B | Depends-on merged · no code-map overlap with briefs in flight | 092 on `origin/main` (`eddb00a`); `git diff origin/main...` of 093 / 096 on `app/ml`, `docs/features/ml-insight` empty | OK |
| D | Run proof feasible | Docker Postgres + seeded demo DB (BRIEF-092 README); `psql` PATH in Setup | OK |
| E | Every Read list section exists and names the exact rows | requirements :40-52, design :71 :200 :226, migration :11-47, handoff :97-101, audit.md :41-46 | OK |

`Reviewed: subagent · standard · BR gaps 9 closed · 2026-12-11` · `BR-10 risk: subagent · strongest · 12` (overlaps merged)

## 11. Build steps (ordered · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Verify setup + demo DB (`psql "$DATABASE_URL" -Atc 'SELECT count(*) FROM order_item'` → 32304; `ml_model_run` exists). No e2e in this brief | outputs in handoff |
| 1 | `sources/usage.py` `daily_lines` + `models/forecast.py` `busy_levels` + `test_daily_lines.py`, `test_busy_level.py` (AC 4, 5) | gates green |
| 2 | `jobs/run_store.py` + `test_run_store_tables.py` (AC 12) | gates green |
| 3 | `jobs/daily.py` (CLI, pure helpers, compute, lifecycle) + `test_daily_pure.py` (AC 3, 11) | default gates green |
| 4 | `test_daily_job.py` (`db`): AC 1, 2, 6–10 | `pytest -m db` green |
| 5 | `README.md` job section | — |
| 6 | Run proof (§7) | every expected line met |
| 7 | Gates + `design.md` *Slices* ② row: append ` · **status: built — BRIEF-097**` | all green, proof in handoff |

## Assumed (executor verifies at Step 0)
| Assumption | Check |
|---|---|
| Docker Postgres from `infra/docker-compose.yml` on `localhost:5432` | `docker compose -f infra/docker-compose.yml ps` |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork) from Field's defaults (session, 20:18); triage adds the concurrency/tx hard flag |
| 2 | 2026-12-11 | Dry Run (BR walk + BR-10 risk): `daily_lines` moved to `sources/usage.py`; lifecycle with conditional UPDATEs, one connection per phase, SQL clock; retry-after-failure AC; sequential uniqueness test; busy scope per model; pure helpers for served / default date; psql PATH; sourced 32304 |
| 2 | 2026-12-11 | Ready — Field OK in session (20:27): Dry Run items, accepted start race, busy per model |
| 3 | 2026-12-11 | Executor Claude Code → Antigravity — Source: Field, session, 2026-12-11 21:00 |
