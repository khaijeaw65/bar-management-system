# BRIEF-092 — ML schema + demo seed: `ml_*` tables, generator → seed SQL, Postgres read layer (ml-insight slice ①)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: ml-insight` → [requirements](../features/ml-insight/requirements.md) R6, R7, R18 · [design](../features/ml-insight/design.md) *Contracts* P1 · *Slices* ① |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-087 — merged (`main` @ `2fd5c4a`) · BRIEF-088 — merged (`d09110b`) · seed only when a slot frees (089 / 090 in flight; BRIEF-091 purchasing is Ready and queued first — workflow §3.4) · lands **after BRIEF-091** (shared `migrations.ts` tail and the same two locked e2e files — §9) · **Unblocks** ml-insight ② (forecast + busy written to DB), ③, ④ |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high (owner-accepted oversize) · audit: standard / medium |
| **Flags** | migration (new tables only — no existing rows) · new pattern (psycopg, seed SQL) · 0 hard flags · **owner-accepted oversize**: two surfaces (backend migration + `app/ml`) — Field, session, 2026-12-11 |

## 1. Goal
Two things the next ML slices stand on. (1) The database gets the six `ml_*` tables the daily job will write (design P1, already final in `docs/schema.sql` §17). (2) The synthetic bar data from BRIEF-088 can be loaded into a real demo database with one command, and the ML code can read it back from Postgres with the same result as reading the generator directly. Requirements: R6, R7, R18.

*Seed SQL* = a plain `.sql` file of `INSERT` statements that `psql` runs. *Demo database* = a separate Postgres database whose name contains `demo`, never the dev or e2e database.

## 2. Scope
**In:**
- Backend: migration `1764000000000-MlInsightCore` (nothing to drop: `ai_insight` is in neither `docs/schema.sql` nor any migration) creating `ml_model_run`, `ml_forecast`, `ml_busy_level`, `ml_anomaly`, `ml_anomaly_staff`, `ml_item_pair` + their 3 indexes exactly as `docs/schema.sql` §17; registered in `migrations.ts`; e2e `test/ml-schema.e2e-spec.ts`; the two locked specs that revert `StockCore` learn to revert this migration first (§9 e2e-change).
- `app/ml`: generator gains the order parent chain (`table_seat`, `visit`, `order_record`, `order_ticket`, `order_item.ticket_id` / `line_no`) without changing BRIEF-088 demand · `generator/seed_sql.py` (frames → seed SQL) · `scripts/seed-demo.sh` · `sources/postgres.py` (`PostgresSource`, read-only) · `psycopg[binary]` pin · pytest `db` marker for tests that need a database.
- `design.md` *Slices* ① status line.

**Out:** `guest_recommendation`, `customer_flag` (guest-intelligence slices) · TypeORM entities / API (⑥) · writing `ml_*` rows (②–⑤) · DB role `ml_writer`, ECS (⑧, infra) · CI job for Python (⑤) · payments in the seed (forecast needs none) · backend `seed:demo-history` (unchanged — it targets the dev DB; this seed targets a fresh `*demo*` DB) · `docs/schema.sql` (already final, no edit) · `CLAUDE.md` table counts (protected, never brief-unlockable — Cowork proposes the line to Field after merge).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Migrations run on an empty database | The 6 `ml_*` tables exist with the columns, CHECKs and keys of `docs/schema.sql` §17, plus `uq_ml_run_succeeded`, `idx_ml_anomaly_open`, `idx_ml_anomaly_status`; `guest_recommendation` and `customer_flag` are not created |
| 2 | Rows are inserted into `ml_model_run` | `succeeded` without `served` or `finished_at` → rejected (`ml_run_succeeded_chk`); `failed` without `error` → rejected (`ml_run_failed_chk`); a second `succeeded` row for the same `(model, run_date)` → rejected (`uq_ml_run_succeeded`); one `failed` + one `succeeded` for the same day → accepted |
| 3 | Rows are inserted into `ml_anomaly` | a `(kind, source_type)` pair outside the 7 in §17 → rejected; the same `(kind, source_type, source_id)` twice → rejected; `status='seen'` without `seen_by` / `seen_at` → rejected |
| 4 | Rows are inserted into `ml_item_pair` / `ml_busy_level` | `item_a_id = item_b_id` → rejected; `confidence = 1.5` → rejected; `level = 6` → rejected |
| 5 | `MlInsightCore.down` then `.up` run | down removes the 6 tables and 3 indexes; up restores them |
| 6 | The existing `StockCore` down/up tests run | `stock-schema.e2e-spec.ts` and `updated-at-trigger.e2e-spec.ts` stay green: they revert `MlInsightCore` before `StockCore` and restore it after (the only change in those files) |
| 7 | `generate(seed, start, end, calendar)` runs | Keys in this order: `menu_category`, `inventory_item`, `menu_item`, `menu_item_variant`, `menu_variant_ingredient`, `table_seat`, `visit`, `order_record`, `order_ticket`, `order_item`; `order_item` now has `ticket_id` and `line_no`; `test_schema_shape.py` passes with `ALLOWED_MISSING` empty |
| 8 | The parent chain is checked (pytest) | every `order_item` belongs to one ticket whose `station` = its menu item's `kitchen_tag`; one ticket per `(order, station)`; `line_no` = 1…n per order in `created_at` order, no gaps; an order's `business_date` = the business date (06:00 cut-off) of every line in it; `order_number` = 1…n per `business_date` in order `created_at` order; order `created_at` = its first line's; visit `state='closed'`, `opened_at` ≤ its first order, `closed_at` ≥ its last line; ticket `status='sent'`, `sent_at` ≥ its last line |
| 9 | `python -m jobs.demo_forecast --seed 42` runs after the change | Prints the same WAPE line as BRIEF-088: `WAPE model=0.2116 baseline=0.2794 served=model` (the parent chain uses its own random stream) |
| 10 | `python -m generator.seed_sql --out <file>` runs (defaults `--seed 42`, `--start 2026-06-04`, `--end 2026-11-30`) | Writes UTF-8 SQL: first a guard `DO` block that raises `demo seed: <table> is not empty` when any of the 10 target tables has a row; then one `INSERT INTO <table> (<cols>) VALUES …` per ≤ 1000 rows, tables in AC 7 order; columns = the frame's columns minus §9 *Not migrated yet*. Same arguments → byte-identical file |
| 11 | Values are rendered (pytest on `seed_sql.render_value`) | checked in this order: `None` and scalar `pd.isna` (`NaN`, `NaT`) → `NULL`; `bool` / `np.bool_` → `TRUE` / `FALSE`; `int` / `np.integer` as digits; `float` / `np.floating` with `repr(float(x))`; `datetime` / `pd.Timestamp` → tz-aware required (naive → `TypeError`); `str` single-quoted with `'` doubled (`O'Brien` → `'O''Brien'`); rendered ISO-8601 with offset in quotes; `date` → `'YYYY-MM-DD'`; any other type → `TypeError` |
| 12 | `sh scripts/seed-demo.sh <file>` runs | `DATABASE_URL` unset or empty → explicit check, message, exit 2 (not `${VAR:?}`); no file argument → exit 2; `current_database()` without `demo` in its name → exit 2, nothing written; otherwise `psql -v ON_ERROR_STOP=1 --single-transaction -f <file>`; a second run on the same DB → guard raises, exit non-zero, row counts unchanged |
| 13 | `PostgresSource(dsn).load_tables(start, end)` runs | Opens a read-only session; returns `inventory_item (id, name, unit)`, `menu_variant_ingredient (menu_item_variant_id, inventory_item_id, quantity_used)`, `order_item (id, menu_item_variant_id, quantity, cancel_kind, created_at)` for lines whose business date is in `[start, end]`; ids as `str`, `quantity_used` as `float`, `created_at` tz-aware |
| 14 | `pytest -m db` runs with `DATABASE_URL` = the seeded demo DB (seed 42) | (a) `daily_usage` on `PostgresSource` equals `daily_usage` on `SyntheticSource(42)` for 2026-06-04…2026-11-30: same `(inventory_item_id, for_date)` rows, `qty` differs by ≤ 1e-9; (b) every `(table, column)` the seed writes exists in `information_schema.columns`; without `DATABASE_URL` these tests fail with a message (never skip) |
| 15 | Gates run | §5 all exit 0; default `pytest` runs every test except `db` |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/providers/database/migrations/1764000000000-MlInsightCore.ts` | new — §17 DDL for the 6 tables + 3 indexes; `down` drops in reverse FK order |
| `app/backend/src/providers/database/migrations.ts` | import + register `MlInsightCore1764000000000` last (not a protected file — `agent-boundaries.md`) |
| `app/backend/test/ml-schema.e2e-spec.ts` | new — AC 1–5 |
| `app/backend/test/stock-schema.e2e-spec.ts` · `app/backend/test/updated-at-trigger.e2e-spec.ts` | locked — AC 6 change only (§9) |
| `app/ml/generator/synth.py` | parent chain frames + `ticket_id` / `line_no` (second random stream) · `DEMO_START` / `DEMO_END` constants |
| `app/ml/jobs/demo_forecast.py` | `START` / `END` taken from `generator.synth.DEMO_START` / `DEMO_END` (same values) |
| `app/ml/generator/seed_sql.py` | `render_value`, `to_sql(tables) -> str`, CLI (`python -m generator.seed_sql`) |
| `app/ml/scripts/seed-demo.sh` | demo-only loader (AC 12) |
| `app/ml/sources/postgres.py` | `PostgresSource` (AC 13) |
| `app/ml/requirements.txt` · `app/ml/pyproject.toml` · `app/ml/README.md` | psycopg pin · `db` marker + `addopts` · demo DB steps |
| `app/ml/tests/test_parent_chain.py` · `test_seed_sql.py` · `test_postgres_source.py` (`db`) | AC 8, 10–11, 14 |
| `app/ml/tests/test_schema_shape.py` · `test_generator.py` · `test_layout.py` | AC 7 updates; `scripts` added to the allowed folders |
| `docs/features/ml-insight/design.md` | *Slices* ① status line (step 10) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/ml-insight/requirements.md` | R6, R7, R18 | what the seed and read layer are for |
| `docs/features/ml-insight/design.md` | *Contracts* P1 · *Decisions* row "Generator writes seed SQL …" · *Code map* rows `generator/`, `scripts/seed-demo.sh`, `sources/` · *Slices* ① | build against |
| `docs/schema.sql` | §17 `ml_model_run` … `ml_item_pair` (:1063-1141) · indexes :1278-1280 · `table_seat` (:65), `visit` (:106), `order_record` (:553), `order_ticket` (:569), `order_item` (:587) · enums :19-24 | DDL + parent chain |
| `app/backend/src/providers/database/migrations/1763700000000-StockCore.ts` | whole file | migration style (raw SQL, reverse `down`) |
| `app/backend/test/stock-schema.e2e-spec.ts` | :1-100, :190-197 | e2e pattern for a schema migration (`registeredMigration`) |
| `docs/briefs/BRIEF-088-ml-demo-offline.md` | §9 | conventions this builds on |

## 5. Gates
**Setup** (zsh-safe; seed copies `.env*`):
```bash
pnpm install --frozen-lockfile
pnpm --filter @bar/contracts build
docker compose -f infra/docker-compose.yml up -d postgres redis
brew list libomp >/dev/null 2>&1 || brew install libomp
command -v psql >/dev/null 2>&1 || brew install libpq
cd app/ml && python3.13 -m venv .venv && .venv/bin/pip install -r requirements-dev.txt && cd ../..
```
(`brew install libpq` puts `psql` under `$(brew --prefix libpq)/bin` — add it to `PATH` for the session if `psql` is still not found.)

**Gates:**
```bash
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
cd app/ml && .venv/bin/ruff check . && .venv/bin/ruff format --check . && .venv/bin/python -m pytest
```
The `db` tests run in the run proof (§7), where the demo DB exists.

## 6. Acceptance test plan
Executor writes `app/backend/test/ml-schema.e2e-spec.ts` at Step 0 (pattern: `test/stock-schema.e2e-spec.ts` — `runMigrations`, `registeredMigration(name)`), runs it red, commits it alone as `test(BRIEF-092): acceptance (red)`. Constraint cases assert the rejection by constraint name in the error. Fixtures by SQL in this file only: one `menu_category` → two `menu_item` (`item_type='recipe'`, `kitchen_tag='bar'`) for AC 4; one `ml_model_run` (`status='running'`) for AC 3–4; `ml_item_pair` valid values `support=0.1`, `confidence=0.5`, `lift=1.2`; `ml_anomaly.facts = '{}'`. `beforeEach` and `afterAll` delete in FK order `ml_anomaly_staff`, `ml_anomaly`, `ml_forecast`, `ml_busy_level`, `ml_item_pair`, `ml_model_run`, then the fixture menu rows — so a failure here never leaves rows that block other specs' `clearStaffAndVenue` (`test/staff-session.ts:43,59,69`). No change to shared helpers.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | migrated DB | query `information_schema.tables` / `pg_indexes` | the 6 tables + 3 index names exist; `guest_recommendation`, `customer_flag` absent | `test/ml-schema.e2e-spec.ts` |
| 2 | empty `ml_model_run` | insert the 4 cases of AC 2 | 3 rejections naming `ml_run_succeeded_chk` / `ml_run_failed_chk` / `uq_ml_run_succeeded`; the failed+succeeded pair accepted | same |
| 3 | a `ml_model_run` row | insert anomaly cases of AC 3 | rejections naming `ml_anomaly_kind_source_chk`, `uq_ml_anomaly_source`, `ml_anomaly_seen_chk` | same |
| 4 | two `menu_item` rows (inserted by SQL) | insert pair / busy cases of AC 4 | 3 rejections (CHECK violations) | same |
| 5 | migrated DB | `MlInsightCore.down` then `.up` | tables + indexes gone, then back | same |
| 6 | migrated DB | existing StockCore down/up tests | still green after the §9 change | `test/stock-schema.e2e-spec.ts`, `test/updated-at-trigger.e2e-spec.ts` |
Python ACs (7–15) are pytest files, not locked.

## 7. Run proof
From the worktree root (Docker running):
```bash
docker compose -f infra/docker-compose.yml up -d postgres
psql postgresql://bar:bar@localhost:5432/bar -c 'DROP DATABASE IF EXISTS bar_ml_demo' -c 'CREATE DATABASE bar_ml_demo'
(cd app/backend && PGDATABASE=bar_ml_demo pnpm migration:run)
psql postgresql://bar:bar@localhost:5432/bar_ml_demo -Atc "SELECT count(*) FROM information_schema.tables WHERE table_name LIKE 'ml\_%'"
cd app/ml
.venv/bin/python -m generator.seed_sql --out out/seed_demo.sql
DATABASE_URL=postgresql://bar:bar@localhost:5432/bar_ml_demo sh scripts/seed-demo.sh out/seed_demo.sql
psql postgresql://bar:bar@localhost:5432/bar_ml_demo -Atc 'SELECT count(*) FROM order_item'
DATABASE_URL=postgresql://bar:bar@localhost:5432/bar_ml_demo sh scripts/seed-demo.sh out/seed_demo.sql; echo "second run exit=$?"
DATABASE_URL=postgresql://bar:bar@localhost:5432/bar sh scripts/seed-demo.sh out/seed_demo.sql; echo "non-demo exit=$?"
DATABASE_URL=postgresql://bar:bar@localhost:5432/bar_ml_demo .venv/bin/python -m pytest -m db
.venv/bin/python -m jobs.demo_forecast --seed 42
```
Expected: `6` ml tables · `order_item` count = BRIEF-088's 32 304 lines · second run exit ≠ 0 with the guard message and the same count · non-demo exit 2 · `db` tests pass · WAPE line as AC 9. The handoff pastes each output.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files** (exact paths):
  - `app/backend/test/stock-schema.e2e-spec.ts` and `app/backend/test/updated-at-trigger.e2e-spec.ts` — locked e2e files; change only as below, commit trailer `Approved-by: Field (e2e-change)`, *Owner approvals* row in the handoff. **Approved by Field (session, 2026-12-11 15:33) on this exact change:** in each test that calls `stockCore.down(runner)`, first `await mlInsightCore.down(runner)` (found with `registeredMigration('MlInsightCore1764000000000')` / `migrations.find(…)` as the file already does for StockCore), and after `stockCore.up(runner)` add `await mlInsightCore.up(runner)`; no assertion changes; in `stock-schema` the `mlInsightCore.up` call goes right after `stockCore.up` inside the same `finally`. Why: `ml_forecast.inventory_item_id` references `inventory_item`, so `StockCore.down` cannot drop it while `ml_forecast` exists.
  - **Order with BRIEF-091 (purchasing):** BRIEF-091 adds `PurchasingCore1763900000000` and edits the same two files (P-13, incl. `TRIGGERED_TABLES` 20 → 23). This brief lands after it: at seed, `git merge origin/main` first; the down sequence is `mlInsightCore.down` → `purchasingCore.down` → `stockCore.down`, ups in reverse. If BRIEF-091 is still unmerged when this brief seeds, stop and ask Field (do not reorder migrations).
- **Pre-decided** (Source: Field, session, 2026-12-11 15:33):
  - **Package:** `psycopg[binary]==3.3.10` in `requirements.txt` (cp313 macOS arm64 wheel checked on PyPI 2026-12-11). Design P3 names `psycopg`.
  - **Migration:** name `MlInsightCore1764000000000` (after BRIEF-089 `1763800000000-SlipLedger` and BRIEF-091 `1763900000000-PurchasingCore`); DDL copied from `docs/schema.sql` §17 lines 1063–1141 and indexes 1278–1280 without change; no triggers (no `updated_at` — DR-045); no permission seed (insights permissions come with ⑥).
  - **Not migrated yet** (seed omits these columns): `menu_item.is_alcohol` — compliance-lock (DR-044) has no migration yet (`grep is_alcohol app/backend/src/providers/database/migrations` → none). Kept as one constant `NOT_MIGRATED = {"menu_item": {"is_alcohol"}}` in `seed_sql.py` with this reason; AC 14b catches any other drift.
  - **Demo window constants:** `DEMO_START = date(2026, 6, 4)`, `DEMO_END = date(2026, 11, 30)` in `generator/synth.py`; `jobs/demo_forecast.py` imports them (values unchanged); `generator/seed_sql.py` CLI defaults to them and builds the calendar with `sources.calendar.load_calendar(start, end)`.
  - **Parent chain** (all draws and all new ids from a second stream `np.random.default_rng([seed, 1])`, created after the existing draws; the main stream keeps producing exactly BRIEF-088's values incl. `order_item.id`): `table_seat` = counter `C1`–`C6` (`kind='counter'`) + tables `T1`–`T4` (`kind='table'`); per business date, lines sorted by `created_at` are cut into orders of 1–4 consecutive lines, orders into visits of 1–3 consecutive orders, each visit on a random seat; `visit.opened_via='pos'`, `guest_label=NULL`, `opened_at` = first order − 0–10 min, `closed_at` = last line + 30–90 min, `state='closed'`; `order_record.created_at` = first line's; ticket per `(order, station)`, `status='sent'`, `sent_at` = last line + 5–15 min; staff columns NULL. Other columns: `table_seat (id, label, kind, sort_order = 0…9 in label order, is_active = TRUE, qr_token = NULL, created_at = updated_at = catalogue stamp)`; `visit (id, table_seat_id, state, opened_via, opened_at, closed_at, created_at = opened_at, updated_at = closed_at)`; `order_record (id, visit_id, order_number, business_date, created_at, updated_at = created_at)`; `order_ticket (id, order_id, station = menu item `kitchen_tag`, status, sent_at, created_at = order created_at, updated_at = sent_at)`. Frames are written row by row with `frame.itertuples(index=False, name=None)`.
  - **Seed loader:** `scripts/seed-demo.sh <file>` · POSIX `sh`, `set -eu` · explicit `[ -n "${DATABASE_URL:-}" ] || { echo …; exit 2; }` · name check through `psql "$DATABASE_URL" -Atc 'SELECT current_database()'` · DB name must contain `demo` · demo DB for proof: `bar_ml_demo` in the `infra/docker-compose.yml` Postgres (no compose change).
  - **Read layer:** `psycopg.connect(dsn)`, `conn.read_only = True`, plain cursor → `pd.DataFrame` (no SQLAlchemy, no `pd.read_sql`); business-date window as `[start 06:00, end + 1 day 06:00)` Asia/Bangkok on `order_item.created_at`.
  - **pytest:** `markers = ["db: needs DATABASE_URL pointing at a seeded demo database"]`, `addopts = "-m 'not db'"`; `pytest -m db` runs them; a `db` test without `DATABASE_URL` calls `pytest.fail` (CORE-07: never skip).

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent (brief + repo only) — 12 gaps (4 must, 8 should), all closed in Revision 2.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | new `test/ml-schema.e2e-spec.ts` | `registeredMigration` is file-local (`test/stock-schema.e2e-spec.ts:192-197`) — copy it | e2e needs Postgres **and** Redis → Setup + *Assumed* · fixture values + cleanup → §6 |
| 1 | `app/ml/pyproject.toml:11-13`, `requirements.txt`, `tests/test_layout.py` | psycopg-binary 3.3.10 cp313 wheels exist | none (last `-m` wins) |
| 2 | `generator/synth.py:243-299`, `tests/test_schema_shape.py:13-21`, `tests/test_generator.py` | parent tables + enums in migrations | frame columns + id stream → §9 *Parent chain* |
| 3 | new `generator/seed_sql.py` | — | window defaults → §9 *Demo window constants* · numpy scalars / NaT order → AC 11 |
| 4 | new `scripts/seed-demo.sh` | `psql` via Setup | `${VAR:?}` exits 1 → explicit check, AC 12 |
| 5 | new `sources/postgres.py` | `sources/base.py`, `sources/usage.py:11-36` need only the 3 tables | none |
| 6 | new migration, `migrations.ts` | DDL `docs/schema.sql:1063-1141`, `:1278-1280`; FK targets exist; `uuid_generate_v4` from InitExtensions | timestamp `1763900000000` taken by BRIEF-091 → `1764000000000` · `migrations.ts` not protected → removed from unlocks |
| 7 | `test/stock-schema.e2e-spec.ts:80`, `test/updated-at-trigger.e2e-spec.ts:207-219` | `migrations.find` pattern exists | same hunks as BRIEF-091 P-13 → §9 order rule |
| 8–10 | README, run proof, `design.md` *Slices* ① | — | `cd` chain → subshell (§7) |

Other `.down(` callers checked: `menu-write.e2e-spec.ts:273`, `order-snapshots.e2e-spec.ts:103,106`, 089's `slip-ledger.e2e-spec.ts:130` — none touch an ML FK target. No test counts tables, migrations or (ML-added) triggers. Only `menu_item.is_alcohol` of the generator's columns is missing from the migrated DB.

**Builder's choice** — reported in the handoff:
| Item | Bound |
|---|---|
| Private helpers in `synth.py` / `seed_sql.py` / `postgres.py` | inside the §4 files; no new top-level folder |
| e2e fixture rows (menu items for AC 4, staff for AC 3) | inserted by SQL in `beforeEach`, cleaned in `afterEach`; no change to shared helpers |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/backend/package.json:17-23` (lint, typecheck, test, test:e2e); contracts `build`; ml gates from BRIEF-088 | OK |
| B | Depends-on merged · no code-map overlap with briefs in flight | 087/088 merged; 089 appends to `migrations.ts` (merge conflict at the tail only); 090 no overlap; BRIEF-091 (Ready) shares `migrations.ts` + the two locked e2e files → lands first (§9) | OK with order rule |
| D | Run proof feasible | compose `bar/bar@5432`; `PGDATABASE` env wins over `--env-file` (Node 22); fresh migrated DB has no rows in the 10 seed tables; 32 304 = BRIEF-088 handoff | OK |
| E | Every Read list section exists and names the exact rows | schema refs verified (:65, :106, :553, :569, :587, :19-24, :1063-1141, :1278-1280) | OK |

`Reviewed: subagent · standard · BR gaps 12 closed · 2026-12-11`

## 11. Build steps (ordered · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Verify setup (`psql --version`, `docker compose -f infra/docker-compose.yml ps` → postgres + redis up; `git log origin/main --oneline \| grep -c PurchasingCore` ≥ 1, else stop and ask Field); write `test/ml-schema.e2e-spec.ts` from §6 → run → red on assertions (migration missing) → commit alone `test(BRIEF-092): acceptance (red)`, push | red output in handoff |
| 1 | `pyproject.toml` (`db` marker, `addopts`), `requirements.txt` + psycopg pin, `test_layout.py` allows `scripts/`; reinstall venv | ruff + default pytest green |
| 2 | Generator parent chain + `DEMO_START` / `DEMO_END` (`synth.py`, `jobs/demo_forecast.py` import) + `test_parent_chain.py`, `test_schema_shape.py` (`ALLOWED_MISSING` empty, `NOT_GENERATED_FKS` + `customer_id`, `guest_session_id`, `issue_reported_by`), `test_generator.py` key order | gates green · `jobs.demo_forecast` prints AC 9 line |
| 3 | `generator/seed_sql.py` + `test_seed_sql.py` (AC 10, 11) | gates green |
| 4 | `scripts/seed-demo.sh` (AC 12) | `sh -n scripts/seed-demo.sh` exit 0 · gates green |
| 5 | `sources/postgres.py` + `test_postgres_source.py` (`db`, AC 13–14) | default gates green (db tests deselected) |
| 6 | Migration `1764000000000-MlInsightCore.ts` + register in `migrations.ts` | `ml-schema.e2e-spec.ts` green |
| 7 | §9 e2e-change in `stock-schema.e2e-spec.ts` + `updated-at-trigger.e2e-spec.ts` (trailer `Approved-by: Field (e2e-change)`) | full backend e2e green |
| 8 | `README.md`: demo DB steps (create DB, migrate, seed, `pytest -m db`) | — |
| 9 | Run proof (§7) | every expected line met |
| 10 | Gates + `design.md` *Slices* ① row: append ` · **status: built — BRIEF-092**` | all green, proof in handoff |

## Assumed (executor verifies at Step 0)
| Assumption | Check |
|---|---|
| Docker Desktop runs the `infra/docker-compose.yml` Postgres (`localhost:5432`) and Redis (`localhost:6379`) — backend e2e needs both | `docker compose -f infra/docker-compose.yml ps` shows both running |
| `psql` reachable on the host after Setup | `psql --version` |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork) as BRIEF-091 — owner-accepted oversize (Field, session, 2026-12-11) |
| 2 | 2026-12-11 | Renumbered BRIEF-092 (091 = purchasing, Ready); migration `1764000000000`; Dry Run 12 gaps closed (Redis, seed window defaults, `migrations.ts` not protected, render order, frame columns, exit codes, e2e cleanup, order with BRIEF-091) |
| 2 | 2026-12-11 | Ready — Field OK in session (15:33): locked e2e change, `psycopg[binary]==3.3.10`, §9 defaults; executor Antigravity |
| 3 | 2026-12-11 | Executor Antigravity → Claude Code — Source: Field, session, 2026-12-11 16:58 |
