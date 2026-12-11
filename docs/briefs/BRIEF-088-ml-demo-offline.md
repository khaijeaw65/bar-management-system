# BRIEF-088 — ML demo offline: synthetic bar data → forecast vs baseline, one chart (ml-insight, before slice ①)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: ml-insight` → [requirements](../features/ml-insight/requirements.md) Q2 (decided) · R1, R16, R17, R18 · [design](../features/ml-insight/design.md) *Slices* ML-demo |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | none · **Unblocks** ml-insight ① (schema + DB writer) |
| **Sections on** | `runproof` `guard` |
| **UI** | none |
| **Run with** | build: standard / high (new pattern: first Python in the repo — Field, 2026-12-11) · audit: standard / medium |
| **Flags** | new pattern (Python package + LightGBM, first in repo) — 0 hard flags |

## 1. Goal
For the 14 Dec demo, Field runs one command on his laptop and gets a real (not slide) machine-learning result: 180 days of synthetic bar sales shaped like our real tables, a LightGBM forecast of daily stock usage, its error (WAPE) next to a simple "same weekday last week" baseline, and one chart — all labelled **tuning**. No database, no API, no screen. Requirements: R1 (forecast inputs, subset), R16 (demo shows real runs in tuning), R17 (holiday CSV), R18 (generator ready to become seed SQL later).

*WAPE* = weighted absolute percentage error = Σ|actual − forecast| ÷ Σ actual. Lower is better.

Either demo outcome is valid: `served=model` or `served=baseline` (R12). The brief does not tune the generator or the model to make the model win — "tuning" on the slide means exactly that.

## 2. Scope
**In** (`app/ml/**` only):
- Python project files: `requirements.txt`, `requirements-dev.txt`, `pyproject.toml` (ruff + pytest config only), `app/ml/.gitignore`, `app/ml/README.md`.
- `calendar/fetch_holidays.py` + `calendar/th_holidays_2026.csv`.
- `generator/` — synthetic tables shaped like `docs/schema.sql`.
- `sources/` — the read layer: table source (synthetic now, Postgres in a later slice), calendar loader, daily usage builder.
- `models/baselines.py` (seasonal-naive), `models/forecast.py` (LightGBM), `models/metrics.py` (WAPE).
- `jobs/demo_forecast.py` — the demo command: prints WAPE model vs baseline, writes one PNG.
- `tests/` — pytest.
- Seed carries the planning edits already made in the main checkout: `docs/features/ml-insight/design.md` (*Slices*, *Code map* rows) and `requirements.md` (Q2 decided).

**Out:** database, migrations, seed SQL and `scripts/seed-demo.sh` (slice ①) · writing `ml_*` tables, busy level (slice ②) · anomaly (③) · recommendation (④) · daily job, health, baseline serving in the API (⑤) · API (⑥) · UI (⑦) · `docker-compose`, Dockerfile, ECS (⑧) · CI job for ruff / pytest (`.github/**` protected — later brief, design P3) · `psycopg` · public dataset (requirements Q1) · promo, event and tickets-sold features (no data source yet).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Files are created | `test_layout.py` walks `app/ml/` (skipping `.venv/`, `out/` and cache folders): every file sits in `calendar/`, `generator/`, `sources/`, `models/`, `jobs/`, `tests/` or is one of the §4 project files. Audit check (not pytest): `git diff --name-only origin/main...HEAD` shows nothing outside `app/ml/` except the seeded `docs/briefs/BRIEF-088-*`, `docs/features/ml-insight/{design,requirements}.md` and `docs/handoffs/BRIEF-088.md` |
| 2 | `models/` code is imported | `models/*.py` import nothing from `generator`, `sources` or `jobs` (pytest checks the import statements with `ast`); `models/forecast.py` and `models/baselines.py` take and return `pandas.DataFrame`s only |
| 3 | `generator.generate(seed, start, end, calendar)` runs | Returns a `dict[str, DataFrame]` keyed by real table names in FK-parent-first order: `menu_category`, `inventory_item`, `menu_item`, `menu_item_variant`, `menu_variant_ingredient`, `order_item` |
| 4 | The generated frames are checked against `docs/schema.sql` (pytest parses the file) | Every column name exists in that table's `CREATE TABLE`; every `NOT NULL` column without a `DEFAULT` is present, except `order_item.ticket_id` and `order_item.line_no` (their parents `order_record` / `order_ticket` come with slice ①); `inventory_item.unit` ∈ {`ml`,`piece`,`portion`} and all three occur; `id` columns are UUID strings; every FK value whose parent table is in the frames points to an `id` in that parent frame; FK columns whose parent is not generated (`created_by`, `updated_by`, `cancelled_by`, `approved_by`, `default_supplier_id`, `bottle_keep_id`) are absent from the frame; `cancel_kind` is NULL exactly when `cancelled_at` is NULL |
| 5 | `generate` runs twice with the same seed | Frames are identical (`DataFrame.equals` per table); a different seed gives different `order_item` rows |
| 6 | `python calendar/fetch_holidays.py 2026` runs (from `app/ml`) | Writes `calendar/th_holidays_2026.csv` next to the script (path from `Path(__file__).parent`, not the cwd): UTF-8, `\n` line endings, header `date,title,type,alcohol_ban,slug`, `date` as `YYYY-MM-DD`, `alcohol_ban` as `true`/`false`, one row per calendar date (multi-day holidays expanded), sorted by `date` then `slug`; for the 2026 payload this is 23 rows, 5 with `alcohol_ban=true`, and `2026-07-29` is `asanha-bucha-day`, `alcohol_ban=true`. The script uses the standard library only; an HTTP or JSON error exits non-zero with the error printed |
| 7 | `sources.calendar.load_calendar(start, end)` runs | One row per date in `[start, end]` with `date`, `is_holiday`, `alcohol_ban`, `is_payday_window`; `is_payday_window` is true from the 25th to the last day of a month and on the 1st–2nd (fixture: 06-24 false, 06-25 true, 07-02 true, 07-03 false); a year with no CSV raises `FileNotFoundError` |
| 8 | `sources.usage.daily_usage(tables, start, end)` runs | Columns `inventory_item_id` (str), `for_date` (`datetime.date`), `qty` (float); one row per inventory item × business date in `[start, end]` (zero-filled); `qty` = Σ `order_item.quantity` × `menu_variant_ingredient.quantity_used` over lines with `cancel_kind` NULL or `comp` (voids excluded); business date = `created_at` in Asia/Bangkok minus 6 h (fixture: a line at 2026-07-04 01:30 +07 counts for 2026-07-03) |
| 9 | `models.baselines.seasonal_naive(usage, dates)` runs | Returns `inventory_item_id, for_date, qty`; forecast for item *i* on day *d* = actual usage of *i* on *d* − 7 days; *d* − 7 before the first usage date raises `ValueError` |
| 10 | `models.metrics.wape(actual, forecast)` runs (two `pandas.Series` of equal length, compared by position) | Fixture actual [10, 0, 5], forecast [8, 1, 5] → 0.2; Σ actual = 0 raises `ValueError` |
| 11 | `models.forecast.fit_predict(usage, calendar, train_end, predict_dates)` runs | Trains one LightGBM model across all items on rows with `for_date` ≤ `train_end`, using only the §9 features (lags for predict dates read actual usage from `usage`, holdout days included); returns `inventory_item_id, for_date, qty` for every item × predict date; `qty` ≥ 0; two runs give identical output |
| 12 | `python -m jobs.demo_forecast` runs from `app/ml` (defaults `--seed 42`, `--out-dir out`) | `main(argv: list[str] | None) -> int` returns 0 and prints exactly the three §7 lines (`[tuning]` header, `WAPE model=… baseline=… served=…` with 4 decimals, `chart: <out-dir>/demo_forecast.png` with `<out-dir>` as given); `--out-dir` is created when missing; `served=model` only when model WAPE < baseline WAPE, else `baseline` (R12 rule, tie → baseline); exit 0; a second run prints the same WAPE line |
| 13 | The PNG is opened | `out/demo_forecast.png` shows, for the inventory item with the highest total holdout usage in its base unit (an `ml` item wins by design; tie → name A–Z first), three lines over the 28 holdout days: actual, model, baseline; title contains `tuning` and the item name; legend shows both WAPE values; English text only |
| 14 | `import calendar` runs inside `app/ml` (pytest) | It resolves to the Python standard library (`calendar.monthrange` exists) — `app/ml/calendar/` stays a plain data folder without `__init__.py` |
| 15 | Gates run | `ruff check .`, `ruff format --check .` and `pytest` in `app/ml` all exit 0 |

## 4. Code map
| File | Owns |
|---|---|
| `app/ml/requirements.txt` | runtime pins (§9) — nested app files like these are not the protected root config |
| `app/ml/requirements-dev.txt` | `-r requirements.txt` + pytest + ruff pins |
| `app/ml/pyproject.toml` | `[tool.ruff]` + `[tool.pytest.ini_options]` only — no build system, the folder is not installed as a package |
| `app/ml/.gitignore` | `.venv/`, `__pycache__/`, `.pytest_cache/`, `.ruff_cache/`, `out/` |
| `app/ml/README.md` | setup (libomp, venv, pip), gate commands, demo command, holiday refresh steps |
| `app/ml/calendar/fetch_holidays.py` | stdlib fetch → CSV for one year (manual, yearly — R17) |
| `app/ml/calendar/th_holidays_2026.csv` | 2026 holidays + alcohol-ban days, reviewed by Field in the PR |
| `app/ml/generator/__init__.py` · `generator/synth.py` | `generate(seed, start, end, calendar) -> dict[str, DataFrame]` |
| `app/ml/sources/__init__.py` · `sources/base.py` | `TableSource` protocol: `load_tables(start, end) -> dict[str, DataFrame]` |
| `app/ml/sources/synthetic.py` | `SyntheticSource(seed)` → calls the generator with the calendar |
| `app/ml/sources/calendar.py` | `load_calendar(start, end)` from the CSVs |
| `app/ml/sources/usage.py` | `daily_usage(tables, start, end)` |
| `app/ml/models/__init__.py` · `models/baselines.py` · `models/forecast.py` · `models/metrics.py` | seasonal-naive · LightGBM features + fit/predict · WAPE |
| `app/ml/jobs/__init__.py` · `jobs/demo_forecast.py` | demo command (argparse `--seed`) |
| `app/ml/tests/test_*.py` | one test file per module above + `test_layout.py` (AC 1, 2, 14) + `test_schema_shape.py` (AC 4) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/ml-insight/requirements.md` | R1, R12, R16, R17, R18 · Open questions Q2 | what the demo proves, baseline rule, calendar and seed rules |
| `docs/features/ml-insight/design.md` | *Decisions* rows "Holidays + alcohol-ban days …" and "Generator writes seed SQL …" · *Assumed* row thailandformats.com · *Code map* · *Slices* (ML-demo row) | file homes, CSV source, status line for step 8 |
| `docs/schema.sql` | `menu_category` (:249), `menu_item` (:260), `menu_item_variant` (:297), `inventory_item` (:345), `menu_variant_ingredient` (:367), `order_item` (:587), enums `item_type` (:22), `kitchen_station` (:24), `inv_category` (:31), `item_adjustment` (:36) · `venue.business_day_cutoff` (:47) | generator columns, business day |
| `docs/rules/core.md` | bans | applied to Python as listed in §9 *Python bans* |

## 5. Gates
**Setup** (zsh-safe; once per worktree):
```bash
pnpm install --frozen-lockfile
brew list libomp >/dev/null 2>&1 || brew install libomp
```
After step 1 creates `app/ml/requirements-dev.txt`:
```bash
cd app/ml
python3.13 -m venv .venv
.venv/bin/pip install -r requirements-dev.txt
```
**Baseline** (untouched worktree — `app/ml` does not exist on `main` yet, so the Python gates start at step 1): `pnpm exec turbo run typecheck test --filter="...[origin/main]"` → exit 0 (this is what the pre-push hook runs).

**Gates** (from `app/ml`):
```bash
.venv/bin/ruff check .
.venv/bin/ruff format --check .
.venv/bin/python -m pytest
```
CI does not run these (no Python job yet — `.github/**` is out of scope); the audit re-runs them on the host.

## 7. Run proof
From the worktree root:
```bash
cd app/ml
.venv/bin/python calendar/fetch_holidays.py 2026
git diff --stat -- calendar/th_holidays_2026.csv
.venv/bin/python -m jobs.demo_forecast --seed 42
.venv/bin/python -m jobs.demo_forecast --seed 42
ls -l out/demo_forecast.png
mkdir -p ../../.field-kit/proof && cp out/demo_forecast.png ../../.field-kit/proof/BRIEF-088-demo_forecast.png
```
Expected stdout (numbers vary with the generator; both runs identical):
```text
[tuning] forecast demo · seed=42 · data 2026-06-04..2026-11-30 · holdout 2026-11-03..2026-11-30
WAPE model=0.xxxx baseline=0.xxxx served=model|baseline
chart: out/demo_forecast.png
```
The handoff pastes both runs' output and attaches the PNG. The CSV diff after the re-fetch is empty (same payload as the committed file).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** none. `app/ml/.gitignore`, `app/ml/pyproject.toml` and `app/ml/requirements*.txt` are nested app files, not the protected root config (`docs/rules/agent-boundaries.md` *Root Config* lists root `package.json`, `.gitignore`, `turbo.json`, `pnpm-workspace.yaml`). `docs/features/ml-insight/{design,requirements}.md` planning hunks ride in the seed; step 8 changes only the exact *Slices* text given there (executors may update `design.md` status rows the build steps list — `agent-boundaries.md` *Workflow & Spec Documents*).
- **Pre-decided:**
  - **Packages** (exact pins; Python 3.13; checked on PyPI 2026-12-11 — macOS arm64 wheels exist for cp313): `requirements.txt` → `pandas==3.1.2`, `scikit-learn==1.10.0`, `lightgbm==4.7.0`, `matplotlib==3.11.2` · `requirements-dev.txt` → `pytest==9.2.0`, `ruff==0.17.7`. numpy comes in through pandas (not pinned directly). No `psycopg`. Source: Field, session, 2026-12-11 (pandas / scikit-learn / lightgbm per DR-032; matplotlib approved by Field in session, 2026-12-11). scikit-learn is pinned for slices ③/④ and stays unused in this brief.
  - **Env:** `python3.13 -m venv app/ml/.venv` + pip + the two requirements files; no uv / poetry; the folder is not pip-installed; `pyproject.toml` sets `pythonpath = ["."]` and `testpaths = ["tests"]`. Source: Field, session, 2026-12-11.
  - **Ruff:** `target-version = "py313"`, `line-length = 100`, `lint.select = ["E", "F", "W", "I", "B", "UP"]`, `lint.isort.known-first-party = ["generator", "sources", "models", "jobs"]` (so the `calendar/` data folder never makes `import calendar` first-party). Source: Field, session, 2026-12-11.
  - **Python bans** (`docs/rules/core.md` in Python terms): no `# type: ignore`, no `# noqa` without a rule code, no bare `except:`, no `except …: pass`, no invented fallback values for missing data (raise instead), no tests that assert nothing real, no dead code. Public functions carry type hints.
  - **Data window:** 2026-06-04 → 2026-11-30 (180 business days) · training 2026-06-04 → 2026-11-02 · holdout 2026-11-03 → 2026-11-30 (28 days) · default seed 42. Source: Field, session, 2026-12-11.
  - **Holiday payload** (`GET https://thailandformats.com/api/v1/holidays/{year}`, observed by Cowork, snapshot 2026-12-10): envelope `{year, count, holidays[]}`; each holiday has `title`, `start_date`, `end_date` (`YYYY-MM-DD`), `type` (`holiday` · `holiday_no_alc`), `alcohol_ban` (bool), `details`, `slug`. CSV columns map 1:1 (`date` = each day from `start_date` to `end_date`); `details` is dropped. Every CSV row counts as `is_holiday = true` (both types); `alcohol_ban` comes from the field, not from `type`. 2026: 21 entries, Songkran (04-13 → 04-15) is the only multi-day one → 23 rows; 5 ban rows: 03-03, 05-11, 06-01, 07-29, 07-30. `fetch_holidays.to_rows(payload: dict) -> list[dict[str, str]]` returns the CSV rows; a missing field raises `KeyError` (no default). The request sends `User-Agent: bar-ml-fetch/1`.
  - **Generator signature:** `generate(seed: int, start: date, end: date, calendar: pd.DataFrame) -> dict[str, pd.DataFrame]`; `start` / `end` are inclusive business dates; `calendar` is `load_calendar(start, end)`; `created_at` is tz-aware `Asia/Bangkok`; a line at 00:00–02:59 belongs to the previous business date; lines are generated only for business dates in `[start, end]`. `SyntheticSource(seed: int)` loads the calendar itself.
  - **Target:** daily usage per `inventory_item` in its base unit (AC 8): sold + comp, voids excluded; business day cut-off 06:00 Asia/Bangkok (matches `venue.business_day_cutoff` default, `docs/schema.sql:47`). Source: Field, session, 2026-12-11.
  - **Features (only these):** item id (categorical), weekday, `is_payday_window` (25th → month end and 1st–2nd), `is_holiday`, `alcohol_ban`, `lag_7`, `lag_14`, `lag_28`, mean of lags 7/14/21/28. No lag shorter than 7 days, so the model sees the same history as the baseline. Training rows without all lags are dropped. Promo, event type, tickets sold: not in this brief (no data). Source: Field, session, 2026-12-11.
  - **Matplotlib backend:** `matplotlib.use("Agg")` before `pyplot` is imported (headless tests).
  - **Model:** `lightgbm.LGBMRegressor(objective="regression", n_estimators=400, learning_rate=0.05, num_leaves=31, min_child_samples=10, random_state=42, n_jobs=1, deterministic=True, force_row_wise=True, verbose=-1)`; predictions clipped at 0; `inventory_item_id` passed as pandas `category` with the categories fixed from the training rows. These params are final — no tuning in this brief.
  - **Baseline:** seasonal-naive, same weekday last week (AC 9). **Metric:** WAPE over all item × holdout days (AC 10). **Served rule:** model only when its WAPE < baseline WAPE (R12; tie → baseline).
  - **Chart:** matplotlib, PNG, 1 figure, item with the highest total holdout usage, English text only (default fonts have no Thai glyphs), title `ML forecast — tuning (synthetic data): <item name>`.
  - **Generator → seed SQL readiness (R18):** frames keyed and ordered as AC 3, columns named exactly as `docs/schema.sql` (AC 4), deterministic UUIDs from the seed. No SQL is written in this brief.
  - **Holiday CSV:** written from the API as returned — the executor never edits rows by hand. Field reviews it in the PR (R17). Known item to check: `2026-07-13 substitution-for-buddhist-lent-day`, `alcohol_ban=false`.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent (brief + repo only, read through the host shell) — 16 gaps, all closed in Revision 2.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | none | host tools — not checkable from the planner | curl proved only HTTP 200 → payload-field check + `BLOCKED` stop rule (step 0) |
| 1 | new `app/ml/*` project files | `app/ml` absent on `main`; not in `pnpm-workspace.yaml:1-5` | nested config vs protected root config → §9 note · pre-push on a Python diff → turbo check in step 1 · pytest exit 5 with no tests → gate from step 2 |
| 2 | new `calendar/*`, `sources/calendar.py`, tests | payload fields only partly in `design.md:44` | envelope, `title`/`slug`, formats, path, sort tie, `is_holiday` mapping → §9 *Holiday payload* + AC 6 |
| 3 | new `generator/synth.py`, tests | tables `docs/schema.sql:249,260,297,345,367,587`; NOT NULL no-default exceptions = `ticket_id`, `line_no` only (verified) | arg types, time zone, post-midnight lines, demand bounds, FKs to tables not generated → §9 *Generator signature* + Builder's choice bounds + AC 4 |
| 4 | new `sources/*`, tests | step 2–3 outputs | column names → AC 8 |
| 5 | new `models/metrics.py`, `baselines.py` | — | output columns, d − 7 before start, input types → AC 9, 10 |
| 6 | new `models/forecast.py` | params §9 | lag source for predict dates → AC 11 · category dtype → §9 *Model* · tuning vs fixed params → tuning removed |
| 7 | new `jobs/demo_forecast.py` | — | output dir vs fixed print line → `--out-dir` (AC 12) · headless backend → §9 Agg |
| 8 | `design.md` (protected, status row) | `agent-boundaries.md` lets executors update status rows the steps list | no exact text → exact *Slices* text in step 8 |

Reviewer finding rejected: "07-13 substitution looks like 2027 data" — the live 2026 payload (Cowork fetch, snapshot 2026-12-10) contains `2026-07-13 substitution-for-buddhist-lent-day`; counts 23 / 5 match it.

**Builder's choice** — reported in the handoff:
| Item | Bound |
|---|---|
| Generator catalogue (names, recipes, prices) | 8–15 inventory items covering all three units, ≥ 2 alcohol items in `ml`; 8–20 menu items, each `item_type='recipe'`, `kitchen_tag` `bar` or `food`, `is_alcohol` set; 1–3 ingredients per variant; English names |
| Generator demand shape | per-variant daily Poisson base (base 2–12 orders per variant per business day) × weekday factor (Fri/Sat 1.6–2.0, other days 1.0) × payday 1.2–1.4 × holiday 1.2–1.5 × alcohol-ban 0.1–0.4 on alcohol items; order times 18:00–02:59 Asia/Bangkok; void share 0–3 %, comp share 0–2 % |
| Private helpers, file split | inside the §4 files' folders; no new top-level folder |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `.githooks/pre-push`, `ops/gates/pre-push.sh`, `turbo.json`; Python gates created in step 1 | OK |
| B | Depends-on merged · no code-map overlap with briefs in flight | Depends on none; BRIEF-087 and other branches touch no `app/ml` (`git diff origin/main..feat/BRIEF-087-* -- app/ml` empty) | OK |
| D | Run proof feasible | needs Mac network to PyPI + thailandformats.com (step 0 checks); `.field-kit/proof/` gitignored, `mkdir -p` in §7 | OK on the host |
| E | Every Read list section exists and names the exact rows | schema refs verified; `design.md` Decisions :35-36, Assumed :44, Code map, Slices; requirements R1, R12, R16–R18, Q2 | OK |

`Reviewed: subagent · standard · BR gaps 16 closed · 2026-12-11`

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Verify *Assumed*: `python3.13 --version`, `brew list libomp`, PyPI reachable (setup pip install), `curl -s https://thailandformats.com/api/v1/holidays/2026 \| head -c 400` shows the §9 payload fields. Any check fails → status `BLOCKED`, report, stop. No e2e in this brief | outputs in handoff |
| 1 | Project files: requirements ×2, `pyproject.toml`, `.gitignore`, `README.md`, empty `__init__.py` in `generator/ sources/ models/ jobs/` (never in `calendar/`); venv per §5 Setup | `ruff check .` exit 0 · from the worktree root `pnpm exec turbo run typecheck test --filter="...[origin/main]"` exit 0 (pre-push hook passes on a Python-only diff). The `pytest` gate starts at step 2 (no tests yet → exit 5) |
| 2 | Calendar: `calendar/fetch_holidays.py` (pure `to_rows(payload)` + CLI), run it for 2026, commit the CSV; `sources/calendar.py`; tests `test_fetch_holidays.py` (load the script with `importlib.util.spec_from_file_location`, fixture payload with a 3-day holiday and one with a missing field — no network), `test_calendar.py` (AC 6 counts on the committed CSV, AC 7), `test_layout.py` AC 14 | gates green |
| 3 | Generator: `generator/synth.py`; tests `test_generator.py` (AC 3, 5), `test_schema_shape.py` (AC 4 — parses `../../docs/schema.sql` relative to `app/ml`) | gates green |
| 4 | Read layer: `sources/base.py`, `sources/synthetic.py`, `sources/usage.py`; tests `test_usage.py` (AC 8 hand-built fixture incl. void, comp, 01:30 line, zero-fill) | gates green |
| 5 | `models/metrics.py`, `models/baselines.py`; tests (AC 9, 10) | gates green |
| 6 | `models/forecast.py`; tests (AC 11: shape, ≥ 0, determinism on a small fixture); `test_layout.py` AC 1, 2 | gates green |
| 7 | `jobs/demo_forecast.py` (SyntheticSource → daily_usage → baseline + model → WAPE → served → PNG); test `test_demo_forecast.py` runs `main(["--seed", "42", "--out-dir", str(tmp_path)])`, asserts return 0, the three lines (last = `chart: {tmp_path}/demo_forecast.png`) and the PNG exists (AC 12) | gates green |
| 8 | Gates + run proof (§7) · `design.md` *Slices* ML-demo row: append ` · **status: built — BRIEF-088**` after `labelled "tuning"; no DB / API / UI` · `README.md` final | all green, proof + PNG in handoff |

## Assumed (executor verifies at Step 0)
| Assumption | Check |
|---|---|
| Host has Python 3.13 and Homebrew | `python3.13 --version` · `brew --version` |
| thailandformats.com still returns the 2026 payload (21 entries, 5 alcohol-ban) | step 2 fetch + AC 6 test |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork) from Field's decisions of 2026-12-11 |
| 2 | 2026-12-11 | Dry Run: 16 gaps closed (holiday payload, `--out-dir`, column names, generator signature, lag source, tuning removed, AC 1/4 wording, Agg, isort, step 0 stop rule, step 1 turbo check, step 8 exact text) |
| 2 | 2026-12-11 | Ready — Field OK in session (12:48): matplotlib, env, ruff, data window, target, features, slice order |
| 3 | 2026-12-11 | Python 3.12 → 3.13 (host has 3.13 / 3.14 / 3.15; all pins have cp313 macOS arm64 wheels, checked on PyPI) — Source: Field, session, 2026-12-11 12:50 |
