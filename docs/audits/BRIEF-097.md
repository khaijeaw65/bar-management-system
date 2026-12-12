# Audit — BRIEF-097 ML forecast job: 7-day stock forecast + busy level written to the database

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-11 |
| **Brief revision** | 3 · **Audited S** `1c17045` · **Lock commit** n/a (no `e2e` / `repro`) |
| **Flags** | concurrency/tx (hard) → TX-1 … TX-6 |
| **Recommendation** | PASS |

Read from the main checkout on `main` by ref (`origin/feat/BRIEF-097-ml-forecast-to-db` = `1c17045`, contains `origin/main`). Auditor re-runs: `git archive 1c17045 app/ml docs/schema.sql` into a scratch folder outside the repo, CPython 3.13.18 + pinned requirements → `ruff check .` exit 0 · `ruff format --check .` 37 files, exit 0 · `pytest` 95 passed, 13 deselected · `compute_forecast` on the seed-42 generator tables for run date 2026-11-30 → `served=model`, WAPE 0.2116 / 0.2794, 91 forecast rows, busy levels 12-01…12-07 = 4, 3, 2, 5, 4, 2, 2 — identical to the handoff run proof. Not re-run here: the 13 `db` tests and the §7 run proof (no Postgres in the audit VM) — evidence from the handoff and the test code read below.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `jobs/daily.py:130-200`; `test_daily_job.py::test_forecast_run_writes_run_forecasts_and_busy_levels`; handoff run proof (`succeeded\|model\|0.211568\|0.279418\|t`, exact stdout line) |
| A2 | pass | `run_store.py:50-58,135-163` (NULL bounds, `round(…, 3)`, `int` levels); same test + run proof `91\|2026-12-01\|2026-12-07\|0`, 7 busy rows |
| A3 | pass | `daily.py:52-54,92-97`; `test_daily_pure.py::test_choose_served_requires_strictly_lower_model_wape`, `test_compute_forecast_uses_fit_predict_when_model_wins`, `…_seasonal_naive_when_baseline_wins` |
| A4 | pass | `models/forecast.py` `busy_levels` (`numpy.quantile`, strictly-below count, plain `int`); `test_busy_level.py` incl. the 1…101 equality fixture |
| A5 | pass | `sources/usage.py` `daily_lines` (row count, void excluded, comp kept, cut-off, zero-fill); `test_daily_lines.py` |
| A6 | pass | `daily.py:146-148`; `test_rerun_same_run_date_skips_without_writing` (1 / 91 / 7); run proof second call |
| A7 | pass | `daily.py:172-191` (new connection, `fail_run` one UPDATE, capped error); `test_compute_failure_marks_run_failed_and_leaves_earlier_run_untouched`, `test_error_before_run_row_exits_1_with_stderr_and_no_row` |
| A8 | pass | `test_rerun_after_failed_run_creates_new_succeeded_row` |
| A9 | pass | `run_store.py:16-33` (SQL clock, per model, any `run_date`); `daily.py:138-145` busy before skip; `test_stale_running_row_is_marked_failed_and_new_run_succeeds`, `test_recent_running_row_blocks_as_busy_even_when_run_date_succeeded` (stale reaped, recent kept, 3 rows), `test_run_marked_stale_during_compute_rolls_back_and_exits_1` (0 result rows) |
| A10 | pass | `run_store.py:60-69,179-180`; `test_second_success_hits_unique_index_and_rolls_back` (error starts `UniqueViolation:` and names `uq_ml_run_succeeded`; 91 / 7 rows of the first run) |
| A11 | pass | `daily.py:44-49,203-219`; `test_daily_pure.py` (cut-off fixtures, naive → `ValueError`, unknown model exit 2, missing `DATABASE_URL` exit 2) |
| A12 | pass | `daily.py:124-127` reads app tables only via `PostgresSource`; `test_run_store_tables.py` over `STATEMENTS` and the module source |
| A13 | pass | auditor re-run (95 passed incl. `test_forecast.py`, `test_demo_forecast.py`); handoff `pytest -m db` 13 passed |
| P1 | pass | protected paths in diff: `docs/briefs/BRIEF-097-*` (seed), `docs/features/ml-insight/design.md` — only ` · **status: built — BRIEF-097**` on the ② row, the status row named in step 7 (`agent-boundaries.md` *Workflow & Spec Documents*) |
| P2 | pass | runtime Python ↔ `runproof`; pre-decided values ↔ `guard`; no schema, deps or screens |
| P3 | pass | every file in `git diff --name-only origin/main...1c17045` is in §4 |
| F TX-1 | pass | concurrent / repeated success stopped by `uq_ml_run_succeeded`; loser recorded failed, results rolled back (A10) |
| F TX-2 | pass | status changes are single conditional UPDATEs `WHERE … AND status = 'running'` (`run_store.py:60-78`), `finish_run` raises on rowcount ≠ 1; `mark_stale` one statement; checks before insert are the accepted non-atomic race (brief §9) |
| F TX-3 | pass | one short-lived `autocommit=True` connection per phase, writes inside `conn.transaction()` (`daily.py:136,161,176`); a raising connection is closed by its `with` and not reused |
| F TX-4 | pass | `_compute` runs before the result connection is opened (`daily.py:160-161`); no I/O inside the transaction; success stdout printed after the commit (`daily.py:193`) |
| F TX-5 | pass | re-run after success skips (A6); re-run after failure succeeds with a new row (A8) |
| F TX-6 | pass | no other writer of `ml_*`; `fit_predict` and `daily_usage` unchanged, their tests green (A13) |
| U1 · U2 | n/a | UI none |
| R1 | pass | CORE-01 no cheats; CORE-02 every failure surfaces (stderr + exit 1 or a `failed` row; `fail_run` rowcount 0 noted, not swallowed silently); CORE-03 tests assert rows, statuses, error text; CORE-04 no dead code; CORE-07 `db` tests deselected by marker, never skipped |
| D1 | pass | `design.md` *Slices* ② status line; README job section; no invariant touched |
| D2 | pass | handoff: gates with exits, run proof with every §7 line + AC 3 cross-check, Builder's choices inside bounds, disclosures, one question noted (stream of the busy message) |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | Brief AC 9 does not name the stream for the "busy" line; the build sends exit-1 messages to stderr and exit-0 lines to stdout (same convention as `scripts/seed-demo.sh`). ⑤ / ⑧ should keep it — CloudWatch captures both | `jobs/daily.py:140-145` | — |
| 2 | `risk` | `fail_run` stores `type: message` of any exception; a future psycopg connection error could carry host details into `ml_model_run.error`, which ⑥ may show on the health page (owner only). No secret in today's messages (psycopg does not echo the password) | `jobs/daily.py:61-62,172-178` | Field: accept now; ⑥ brief decides what the health page shows of `error` |
| 3 | `taste` | Pre-handoff review ran on a lighter model than the builder ("flash") — allowed by workflow §4 (different tier), noted for the record | handoff *Pre-handoff review* | — |

## Next
▶️ **Next → Antigravity (kj)** · model standard · effort low — audit PASS; commit this report unchanged + final handoff = H, push, PR
```text
ship BRIEF-097
```
