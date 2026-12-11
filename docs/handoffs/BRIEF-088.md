# Handoff — BRIEF-088 ML demo offline: synthetic bar data → forecast vs baseline, one chart

| | |
|---|---|
| **Implementer** | kj (Claude Code, Sonnet 5.5) · **Brief revision** 3 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-088-ml-demo-offline` (worktree `.worktrees/BRIEF-088`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint | `cd app/ml && .venv/bin/ruff check .` | 0 | all checks passed |
| Format | `cd app/ml && .venv/bin/ruff format --check .` | 0 | 25 files already formatted |
| Unit | `cd app/ml && .venv/bin/python -m pytest` | 0 | 43 passed (Python 3.13.15, pins as §9) |
| Pre-push baseline | `pnpm exec turbo run typecheck test --filter="...[origin/main]"` | 0 | no tasks (Python-only diff) — the hook passes |
No e2e in this brief (brief step 0). `--no-verify` not used. CI does not run the Python gates (no Python job yet; `.github/**` out of scope) — the audit re-runs them on the host.

## Acceptance lock
Not applicable — brief step 0: "No e2e in this brief". Acceptance is covered by the pytest files (AC → test below).

## Owner approvals
none

## Pre-handoff review
subagent · opus (builder: sonnet) · 1 Must fixed (Python 3.12 vs brief Rev 3 → 3.13: `pyproject` `py313`, README, venv rebuilt, gates + run proof re-run) · 4 Suggest (3 taken: not-generated-FK test, item × date key check in the demo, `alcohol_ban` value validation; 1 open: unit test for the chart-item tie-break, AC 13) · 2026-12-11

## Brief check
pass · 2026-12-11 (execute §1b) — gaps found: 0 · no brief change by the executor. Gate baseline on `main`: green (turbo ran no tasks; `app/ml` did not exist).
**Stale read, disclosed:** the brief was Rev 2 (Python 3.12) when read for this check; Field raised it to Rev 3 (Python 3.12 → 3.13, changelog row "Field, session, 2026-12-11 12:50") before the seed copied it. The seed commit message says "Rev 2" but the committed file is Rev 3. The build was first done on 3.12 (host had no `python3.12`; `python@3.12` and `libomp` were installed with Homebrew after the owner was asked and re-sent `execute`); the pre-handoff review caught the mismatch and everything was redone on 3.13. Host effects: `python@3.12` is installed but unused; `libomp` is needed. Step 0 re-checked against Rev 3: `python3.13 --version` → 3.13.15; `brew list libomp` ok; PyPI reachable; `thailandformats.com` returned the §9 payload fields.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Inventory catalogue | 13 items: 8 `ml` (Vodka, Gin, Whisky, White Rum, Tonic Water, Cola, Lime Juice, Simple Syrup), 2 `piece` (Beer Bottle, Lime Wedge), 3 `portion` (fries, wings, nachos) | 8–15 items, all three units, 4 alcohol items in `ml` (≥ 2) |
| Menu catalogue | 14 `recipe` menu items in 5 categories (Cocktails, Shots, Beer, Soft Drinks, Food), 17 variants, 30 recipe rows, 1–3 ingredients each, English names; `kitchen_tag` bar/food; `is_alcohol` on cocktails, shots, beer | 8–20 menu items |
| Demand shape | per-variant base = integer in [2, 12]; weekend (Fri/Sat) factor drawn from U(1.6, 2.0), payday U(1.2, 1.4), holiday U(1.2, 1.5), alcohol ban U(0.1, 0.4) on `is_alcohol` items — all drawn once per seed; Poisson counts per variant-day; line quantity 1/2/3 with p 0.75/0.20/0.05 | inside §10 bounds |
| Order times | uniform minute in 18:00–02:59 Asia/Bangkok | §10 bound |
| Void / comp share | per seed U(0, 0.03) / U(0, 0.02); seed 42 → 227 void, 27 comp of 32 304 lines | §10 bound |
| Other | catalogue `created_at` / `updated_at` = window start 00:00 Asia/Bangkok; `cancel_reason` text `wrong order` / `staff comp`; cancellation lag 1–14 min; `order_item.unit_price_snapshot` keeps the variant price on comps; chart legend placed below the plot, WAPE legend = overall (all items) values | private helpers / presentation |

## Questions the brief did not answer
- Nothing blocking in Rev 3. Notes for the next planner: the python.org 3.13 on this host has no CA certificates (see Disclosures), and the brief changed revision while the executor was reading it.
- `is_holiday` mapping for the generator's `calendar` argument and what `alcohol_ban` means when a date has several CSV rows: used "any row" (a date with two holidays is a ban day if any row has `alcohol_ban=true`).

## Read beyond the Read list
None.

## Run proof
From `app/ml` (worktree `.worktrees/BRIEF-088`):
- `SSL_CERT_FILE=/etc/ssl/cert.pem .venv/bin/python calendar/fetch_holidays.py 2026` → `wrote 23 rows …`, exit 0 (without the variable the python.org 3.13 fails with `CERTIFICATE_VERIFY_FAILED` — host has no CA bundle for it; noted in the README); `git diff --stat -- calendar/th_holidays_2026.csv` empty (same payload as the committed file; the committed file itself came from this script).
- `.venv/bin/python -m jobs.demo_forecast --seed 42`, run twice; both runs printed (byte-identical, `cmp` clean):
```text
[tuning] forecast demo · seed=42 · data 2026-06-04..2026-11-30 · holdout 2026-11-03..2026-11-30
WAPE model=0.2116 baseline=0.2794 served=model
chart: out/demo_forecast.png
```
- `ls -l out/demo_forecast.png` → 97 877 bytes. Screenshot-class proof (not a screen AC): `.field-kit/proof/BRIEF-088-demo_forecast.png` — item "Cola" (highest holdout usage), three lines over the 28 holdout days (actual, LightGBM, same-weekday baseline), title `ML forecast — tuning (synthetic data): Cola`, legend with both WAPE values.
- The generator and model were not tuned toward an outcome; the model beating the baseline on seed 42 is the result as produced (either outcome is valid per brief §1).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `tests/test_layout.py::test_every_file_sits_in_an_allowed_place`; audit check `git diff --name-only origin/main...HEAD` = `app/ml/**` + seeded `docs/briefs/BRIEF-088-*`, `docs/features/ml-insight/{design,requirements}.md`, `docs/handoffs/BRIEF-088.md` | n/a (no screen) |
| 2 | ✅ | `test_layout.py::test_models_import_nothing_from_generator_sources_or_jobs` (ast); `models/*` take/return DataFrames | n/a |
| 3 | ✅ | `tests/test_generator.py::test_tables_are_keyed_in_fk_parent_first_order` | n/a |
| 4 | ✅ | `tests/test_schema_shape.py` (parses `docs/schema.sql`; columns, NOT NULL, units, UUIDs, FKs, absent FKs, `cancel_kind`/`cancelled_at`) | n/a |
| 5 | ✅ | `test_generator.py::test_same_seed_gives_identical_frames`, `::test_different_seed_changes_order_items` | n/a |
| 6 | ✅ | `tests/test_fetch_holidays.py` (expansion, sort, missing field → `KeyError`, LF/header, HTTP/JSON error → exit 1) + `tests/test_calendar.py::test_committed_csv_counts` (23 rows, 5 bans, 07-29) · run proof fetch | n/a |
| 7 | ✅ | `tests/test_calendar.py` (columns, one row per date, 06-24/06-25/07-02/07-03, missing year → `FileNotFoundError`) | n/a |
| 8 | ✅ | `tests/test_usage.py` (void excluded, comp counted, 01:30 line → previous business date, zero-fill, column types) | n/a |
| 9 | ✅ | `tests/test_baselines.py` (d − 7, `ValueError` before first date) | n/a |
| 10 | ✅ | `tests/test_metrics.py` ([10,0,5] vs [8,1,5] → 0.2; Σ = 0 → `ValueError`; positional) | n/a |
| 11 | ✅ | `tests/test_forecast.py` (shape, ≥ 0, determinism, predict-day actuals not a feature of their own row, short history → `ValueError`) | n/a |
| 12 | ✅ | `tests/test_demo_forecast.py` + run proof (two identical runs; `--out-dir` created when missing) | n/a |
| 13 | ✅ | run proof PNG, read by the executor: title, three lines, both WAPE in the legend, English text | `.field-kit/proof/BRIEF-088-demo_forecast.png` — chart of "Cola" |
| 14 | ✅ | `test_layout.py::test_calendar_import_is_the_standard_library` (no `calendar/__init__.py`) | n/a |
| 15 | ✅ | Gates table above | n/a |

## Disclosures
- **Spec vs reality gaps:** none in the brief. Host had no `libomp`; the python.org Python 3.13 has no CA certificates, so the §7 fetch needs `SSL_CERT_FILE=/etc/ssl/cert.pem` (or its `Install Certificates.command`) — add to §7 next time.
- **Compromises:** `generate` leaves `order_item.ticket_id` / `line_no` and all FKs to ungenerated parents out of the frame, as AC 4 allows. LightGBM params are the brief's fixed values — no tuning.
- **Callers affected:** none (new code only).
- **Files outside the code map** (brief §4 / §9): `app/ml/tests/test_baselines.py`, `test_metrics.py`, `test_forecast.py`, `test_generator.py`, `test_calendar.py`, `test_usage.py`, `test_demo_forecast.py` are the "one test file per module" the map lists by pattern; `app/ml/README.md` also has a certificate note; `app/ml/generator/__init__.py` re-exports `generate` (the brief writes `generator.generate(…)`). Nothing else outside.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/ml-insight/design.md` *Slices* ML-demo row ← `**status: built — BRIEF-088**` (step 8). No env keys, no migrations. Host tools installed: `libomp`, and an unused `python@3.12` (Homebrew).

**Work commit:** `59ea954` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48725170948 (in progress at push time)
