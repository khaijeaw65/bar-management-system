# Audit — BRIEF-088 ML demo offline: synthetic bar data → forecast vs baseline, one chart

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-11 |
| **Brief revision** | 3 · **Audited S** `59ea954` · **Lock commit** n/a (no `e2e` / `repro` section — brief step 0) |
| **Flags** | new pattern (no flag checklist in `audit.md` §3) — 0 hard flags |
| **Recommendation** | PASS |

Read from the main checkout on `main` by ref (`feat/BRIEF-088-ml-demo-offline` = `origin/…` = `59ea954`). Gates re-run by the auditor (CI has no Python job): `git archive 59ea954 app/ml docs/schema.sql` into a scratch folder outside the repo, CPython 3.13.18 (Linux aarch64), pins from `requirements-dev.txt` → `ruff check .` exit 0 · `ruff format --check .` exit 0 (25 files) · `pytest` 43 passed, exit 0 · `python -m jobs.demo_forecast --seed 42` ×2 → exit 0, byte-identical output, `WAPE model=0.2116 baseline=0.2794 served=model` — same numbers as the executor's macOS run (determinism holds across OS) · `--seed 7` → `model=0.1957 baseline=0.2827`.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `tests/test_layout.py::test_every_file_sits_in_an_allowed_place`; `git diff --name-only origin/main...59ea954` = `app/ml/**` + `docs/briefs/BRIEF-088-*`, `docs/features/ml-insight/{design,requirements}.md`, `docs/handoffs/BRIEF-088.md` only |
| A2 | pass | `test_layout.py::test_models_import_nothing_from_generator_sources_or_jobs` (ast); `models/forecast.py:63-86`, `models/baselines.py:8-22` take/return DataFrames |
| A3 | pass | `generator/synth.py:197-203,299` key order; `tests/test_generator.py::test_tables_are_keyed_in_fk_parent_first_order` |
| A4 | pass | `tests/test_schema_shape.py` parses `docs/schema.sql` (not a copy): columns ⊂ schema, required NOT NULL present and filled except `order_item.ticket_id`/`line_no`, units, UUID v4 + unique, FK membership, ungenerated FKs absent, `cancel_kind` ⇔ `cancelled_at` |
| A5 | pass | `test_generator.py::test_same_seed_gives_identical_frames`, `::test_different_seed_changes_order_items` |
| A6 | pass | `calendar/fetch_holidays.py:18-36` (expand, sort date+slug, `KeyError` on missing field), `:47-51` (LF, header), `:59-64` (error → stderr, exit 1), `:65` path from `__file__`; committed CSV = 23 rows, 5 `true`, 07-29 `asanha-bucha-day` — matches the 2026 payload Cowork fetched at planning; `tests/test_fetch_holidays.py`, `test_calendar.py::test_committed_csv_counts` |
| A7 | pass | `sources/calendar.py:11-12,15-18,28-40`; `tests/test_calendar.py` (06-24/25, 07-02/03, missing year → `FileNotFoundError`) |
| A8 | pass | `sources/usage.py:18-19` (void excluded, comp kept, −6 h in Asia/Bangkok), `:26-35` zero-fill; `tests/test_usage.py` |
| A9 | pass | `models/baselines.py:15-17` d − 7, `ValueError` before first date; `tests/test_baselines.py` |
| A10 | pass | `models/metrics.py:8-14`; `tests/test_metrics.py` (0.2, Σ = 0 → `ValueError`) |
| A11 | pass | `models/forecast.py:71-76` train ≤ `train_end`, `:53-59` lags read from `usage` incl. holdout, `:85` clip ≥ 0, `:21-32` = §9 params; `tests/test_forecast.py` (shape, ≥ 0, identical runs, own-row actuals not a feature, short history raises, feature list) |
| A12 | pass | `jobs/demo_forecast.py:66-110` (`--seed`, `--out-dir`, `mkdir`, `served` rule `:84`, three prints `:104-109`, returns 0); `tests/test_demo_forecast.py`; auditor run proof above |
| A13 | pass | Opened `.field-kit/proof/BRIEF-088-demo_forecast.png`: title "ML forecast — tuning (synthetic data): Cola"; three lines over 2026-11-03 → 11-30 — actual (black), LightGBM (blue), same weekday last week (orange dashed); legend shows WAPE 0.2116 / 0.2794; English only. Item pick `jobs/demo_forecast.py:86-89` (total desc, name A–Z) |
| A14 | pass | `test_layout.py::test_calendar_import_is_the_standard_library`; auditor check `import calendar` → stdlib path |
| A15 | pass | auditor gate re-run above; handoff *Gates* table |
| T1 · T2 | n/a | no Acceptance test plan / lock (Sections on: `runproof` `guard`); ACs proven by pytest — no `skip` / `only` / `xfail` in `app/ml/tests` |
| P1 | pass | protected paths in the diff: `docs/briefs/BRIEF-088-*` (seed, unchanged since `073ba2c`), `docs/features/ml-insight/requirements.md` (seed hunk only), `docs/features/ml-insight/design.md` (seed hunks + step 8 exact status text, `3b1ee4f` — allowed by `agent-boundaries.md` *Workflow & Spec Documents* and brief §9). No root config, `.github`, `infra`, `schema.sql` touched |
| P2 | pass | runtime Python code ↔ `runproof` on; pinned deps ↔ `guard` on; no schema / screens |
| P3 | pass | all files match §4 (tests by "one test file per module" pattern); `generator/__init__.py` re-export disclosed in handoff |
| F | n/a | brief carries no flag with a checklist (new pattern only) |
| U1 · U2 | n/a | UI none (chart is a run-proof artifact, checked under A13) |
| R1 | pass | CORE-01 no `type: ignore` / `noqa`; CORE-02 errors raise or exit 1 with message (`fetch_holidays.py:59-64`), no invented fallbacks; CORE-03 tests assert values; CORE-04 no dead code / TODO; CORE-07 none skipped (`git grep` on `app/ml`) |
| D1 | pass | `design.md` *Slices* ML-demo row ends `**status: built — BRIEF-088**` as step 8 specifies; no invariant touched |
| D2 | pass | handoff has gates with exits, run proof (2 identical runs + PNG), Builder's choices inside §10 bounds (13 items / 14 menu items, base 2–12, factors in range, void ≤ 3 %, comp ≤ 2 %), disclosures, owner approvals none |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A13 | brief §3 AC 13 | Suggest | `app/ml/tests/` | Chart-item tie-break (total desc, name A–Z) has no unit test → a small test on a two-item fixture with equal totals (open Suggest from the pre-handoff review) |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | Seed commit message says "Rev 2" while the committed brief is Rev 3 — disclosed in the handoff; history is not rewritten | `073ba2c` | — |
| 2 | `risk` | python.org CPython 3.13 on macOS ships without CA certificates: `fetch_holidays.py` fails with `CERTIFICATE_VERIFY_FAILED` unless `SSL_CERT_FILE` is set (README notes it). Planner gap for the yearly refresh (R17), not a code defect → log with `/lesson` | `app/ml/README.md` | Field: accept · or lesson |
| 3 | `risk` | R17 says a person checks the CSV: Field reviews `calendar/th_holidays_2026.csv` in the PR — note row `2026-07-13 substitution-for-buddhist-lent-day, alcohol_ban=false` (as the API returns it) | `app/ml/calendar/th_holidays_2026.csv:14` | Field, at PR review |
| 4 | `taste` | Legend title "WAPE over all items" sits under a one-item chart — values are the overall WAPE (as AC 13 asks); say so out loud at the demo | `jobs/demo_forecast.py:59` | — |
| 5 | `risk` | Python gates are not in CI yet, so a later PR touching `app/ml` can merge with red tests — planned for slice ⑤ (`.github` unlock) | `design.md` *Slices* ⑤ | Field: accept until ⑤ |

## Next
▶️ **Next → Claude Code (kj)** · model standard · effort low — audit PASS; commit this report unchanged + final handoff = H, push, PR
```text
ship BRIEF-088
```
