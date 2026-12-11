# Handoff — BRIEF-092 ML schema + demo seed: `ml_*` tables, generator → seed SQL, Postgres read layer (ml-insight slice ①)

| | |
|---|---|
| **Implementer** | kj (Claude Code) · **Brief revision** 3 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-092-ml-schema-seed` (worktree `.worktrees/BRIEF-092`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `30d940a` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48784575198

## Gates
Run on the final code (`origin/main` @ `ca2938d` merged in as `fd2fffd`, which brought in BRIEF-094). `--no-verify` was not used. The host was under heavy load during this session (load average 5–25: a VM at 100 % CPU, GeForceNOW, and other sessions' e2e runs), so the e2e gate ran on its own database: `PGDATABASE_TEST=bar_test_brief092` (supported by `test/test-database.ts`). This keeps the shared `bar_test` free of this branch's migration. Redis is still shared.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Setup | `pnpm install --frozen-lockfile && pnpm --filter @bar/contracts build` | 0 | passed |
| Backend lint | `pnpm --filter @bar/backend lint` | 0 | oxlint clean · `class files OK` |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | passed |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 92 files, 477 passed. The first run on the merged code had 5 × `Test timed out in 5000ms`, each the first test of a file the brief does not touch (load average 25). The rerun was green. |
| Backend e2e | `PGDATABASE_TEST=bar_test_brief092 pnpm --filter @bar/backend test:e2e` | 1 → 0 | Full run on the final code (12.8 min, load average about 10–12): 57 of 58 files passed, 413 of 416 tests. The one failure was `venue-payment-settings.e2e-spec.ts` (`Hook timed out in 30000ms`, then fallout); the brief does not touch that file. Rerun of that file alone on a fresh DB: 7 passed, exit 0. Every e2e file has passed on the final code, including `ml-schema`, `stock-schema` and `updated-at-trigger`. |
| ML lint | `cd app/ml && .venv/bin/ruff check .` | 0 | All checks passed |
| ML format | `.venv/bin/ruff format --check .` | 0 | 30 files already formatted |
| ML tests | `.venv/bin/python -m pytest` | 0 | 80 passed, 4 deselected (`db`) |
| ML db tests | `DATABASE_URL=…/bar_ml_demo .venv/bin/python -m pytest -m db` | 0 | 4 passed, 80 deselected (run proof) |
| Brief check script | `bash scripts/field-kit/check-brief.sh docs/briefs/BRIEF-092-ml-schema-seed.md` | 0 | `brief: pass — no vague wording` |

Earlier e2e runs before the merge, kept for the record:
- **Run 1** (shared `bar_test`, while BRIEF-094 was also running e2e): 42 failed. They were mostly `401 Unauthorized`, from the shared Redis `flushdb`. Not used as a result.
- **Run 2** (own DB, about 16 min under load): 54 of 56 files passed. `demo-history-seed` hit its 120 s timeout, and `customer-payment` then failed on rows and a test constraint that the timed-out hooks left behind.
- **Rerun** of those 2 files plus `ml-schema`, `stock-schema` and `updated-at-trigger` on a fresh DB: 5 files, 33 tests passed, exit 0.

## Acceptance lock
Lock commit `b5e9cbe` (`test(BRIEF-092): acceptance (red)`, only `app/backend/test/ml-schema.e2e-spec.ts`), pushed right after Step 0. CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48765412627 (failure, as expected).

Local red run: `5 failed (5)`. Every case failed on an assertion. Each test starts with a schema-present check, so the red comes from that check and not from a missing relation in setup:
```text
× AC 1 … AssertionError: expected [] to deeply equal [ 'ml_anomaly', …(5) ]
× AC 2 … AssertionError: expected [] to deeply equal [ 'ml_anomaly', …(5) ]
× AC 3 … AssertionError: expected [] to deeply equal [ 'ml_anomaly', …(5) ]
× AC 4 … AssertionError: expected [] to deeply equal [ 'ml_anomaly', …(5) ]
× AC 5 … AssertionError: MlInsightCore1764000000000 is registered in migrations.ts
```
Cases already true before the build: none. The guest tables were already absent, but they are asserted inside AC 1 after the schema check.

The AC 6 locked-file change (`8c3abf8`) is red before it, on the migrated code: `QueryFailedError: cannot drop table inventory_item because other objects depend on it`. It is green after.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `8c3abf8` | Brief §9 (Field, session, 2026-12-11 15:33): `stock-schema.e2e-spec.ts` gets `registeredMigration('MlInsightCore1764000000000')`, `mlInsightCore.down` before `purchasingCore.down`, and `mlInsightCore.up` right after `purchasingCore.up` inside the same `finally`. `updated-at-trigger.e2e-spec.ts` gets the `migrations.find` lookup, `mlInsightCore.down` first and `mlInsightCore.up` last. No assertion changes. | 2026-12-11 |

## Pre-handoff review
subagent · sonnet (different tier from the builder) · 0 Must fixed · 3 Suggest open · 1 Suggest fixed · 2026-12-11. Fresh context on `git diff origin/main...HEAD` plus the working tree, the brief, the Read list, `reviews.md` §5, `core.md`, `backend.md`, `audit.md` and the run-proof logs. CODE-1, CODE-3 and CODE-4 pass; CODE-2 is n/a (UI none).
- Fixed in `c00a8f7`: CORE typing. `_group_lines` now returns `list[tuple[date, int, int]]` instead of a bare `list`.
- Suggest (done): commit the locked-e2e change alone with its trailer, plus an *Owner approvals* row → `8c3abf8` and the row above.
- Suggest (disclosed): the `design.md` status line is under protected `docs/features/**`. It is brief §2 In, a §4 code-map row and build step 10, but not in the §9 unlock list. See *Disclosures*.
- Suggest (disclosed): `seed-demo.sh` has an extra exit-2 branch for a missing file. See *Builder's choices*.

## Brief check
`pass · 2026-12-11` (execute §1b) — gaps found: 0. No brief edit, Rev 3 as Ready. Note: the brief's `docs/schema.sql` line refs are 6 lines stale because BRIEF-091 merged first. §17 is now at :1069-1147 with indexes at :1284-1286. The content is identical to the planner copy (`diff` empty), so this is not a gap. BRIEF-091 (`PurchasingCore`) was on `origin/main` (`f9e0348`), so the §9 order rule held. Gate baseline on `main` (`f9e0348`, untouched worktree): green. Backend lint, typecheck and unit: 85 files, 423 passed. Backend e2e: 55 files, 391 passed. ML: 43 passed.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Private helpers in `synth.py` | `_cut`, `_seats`, `_group_lines`, `_minutes`, `_parent_chain` | Each does one piece of the §9 parent chain; all live in `synth.py`. |
| Private helpers in `seed_sql.py` / `postgres.py` | `_guard`, `_inserts`, `parse_args` (public, so the CLI defaults are testable) · `_fetch`, `QUERIES` | Inside the §4 files. |
| e2e fixture rows | One `menu_category` plus two `menu_item` rows (`recipe`, `bar`), inserted by SQL in AC 4. `beforeEach` and `afterAll` delete the `ml_*` rows in FK order, then the fixture menu rows. | §6. Cleanup skips `ml_*` tables that are absent, because before the migration (or after a failed down) they do not exist. No shared helper changed. No staff fixture was needed for AC 3. |
| `order_item` column placement | `ticket_id` after `id`, `line_no` after `variant_name_snapshot` | Mirrors `docs/schema.sql` order. The seed writes named columns, so placement has no runtime effect. |
| Ticket `sent_at` | Ticket's own last line + 5–15 min | §9 says "last line + 5–15 min"; the ticket's last line meets AC 8 per ticket. |
| `visit.guest_label` | Not written; the DB default is NULL | §9 column list for `visit` omits it. |
| `seed-demo.sh` missing-file check | `[ -f "$seed_file" ] \|\| exit 2` with a message | Fits AC 12's "refuse, exit 2" intent; `psql -f` would fail later anyway. |
| `ALLOWED_MISSING` | Kept as an empty, typed dict that is still consulted | AC 7 wording ("with `ALLOWED_MISSING` empty"). |

## Questions the brief did not answer
none

## Read beyond the Read list
- `app/ml/**` (whole BRIEF-088 package: synth, sources, jobs, tests, pyproject, README): needed to extend it. These files are the code map.
- `app/backend/test/updated-at-trigger.e2e-spec.ts:195-240` and `test/staff-session.ts:35-75`: the locked change, and the cleanup order the §6 fixture must respect.
- `app/backend/src/providers/database/migrations/1762000000000-VenueAndMenu.ts` (`menu_category`, `menu_item` DDL): fixture columns.
- `app/backend/test/global-setup.ts`, `test/test-database.ts`: to keep this branch's migration out of the shared `bar_test` (`PGDATABASE_TEST`).
- The other `.down(` callers (`menu-write`, `order-snapshots`, `slip-ledger`, `purchasing-schema`): to check that none drops an ML FK target. Rechecked after merging BRIEF-094: none new.

## Run proof
From the worktree root, Docker Postgres `infra-postgres-1` (`bar/bar@localhost:5432`), on a fresh `bar_ml_demo`:

```text
$ psql …/bar -c 'DROP DATABASE IF EXISTS bar_ml_demo' -c 'CREATE DATABASE bar_ml_demo'
DROP DATABASE · CREATE DATABASE
$ (cd app/backend && PGDATABASE=bar_ml_demo pnpm migration:run)
… Migration MlInsightCore1764000000000 has been executed successfully. · COMMIT
$ psql …/bar_ml_demo -Atc "SELECT count(*) FROM information_schema.tables WHERE table_name LIKE 'ml\_%'"
6
$ .venv/bin/python -m generator.seed_sql --out out/seed_demo.sql
wrote out/seed_demo.sql · seed=42 · 2026-06-04..2026-11-30 · menu_category 5 · inventory_item 13 · menu_item 14 · menu_item_variant 17 · menu_variant_ingredient 30 · table_seat 10 · visit 6523 · order_record 12967 · order_ticket 17440 · order_item 32304
$ DATABASE_URL=…/bar_ml_demo sh scripts/seed-demo.sh out/seed_demo.sql
seed-demo: loading out/seed_demo.sql into bar_ml_demo · DO · (INSERT 0 … lines) · seed-demo: done
$ psql …/bar_ml_demo -Atc 'SELECT count(*) FROM order_item'
32304
$ DATABASE_URL=…/bar_ml_demo sh scripts/seed-demo.sh out/seed_demo.sql   (second run)
psql:out/seed_demo.sql:13: ERROR:  demo seed: menu_category is not empty
second run exit=3 · order_item count after: 32304
$ DATABASE_URL=…/bar sh scripts/seed-demo.sh out/seed_demo.sql
seed-demo: refusing database 'bar' (name must contain 'demo')
non-demo exit=2
$ DATABASE_URL=…/bar_ml_demo .venv/bin/python -m pytest -m db
4 passed, 80 deselected
$ .venv/bin/python -m jobs.demo_forecast --seed 42
[tuning] forecast demo · seed=42 · data 2026-06-04..2026-11-30 · holdout 2026-11-03..2026-11-30
WAPE model=0.2116 baseline=0.2794 served=model
```
Every expected line in brief §7 is met. AC 12 exit paths were also checked by hand: `DATABASE_URL` unset → exit 2, `DATABASE_URL=` (empty) → exit 2, no file argument → exit 2. Screenshots: none (UI none).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `ml-schema.e2e-spec.ts` AC 1: 6 tables with the §17 column lists in order, 3 index names, guest tables absent | n/a (no screen) |
| 2 | ✅ | `ml-schema` AC 2: rejections name `ml_run_succeeded_chk` (×2), `ml_run_failed_chk`, `uq_ml_run_succeeded`; failed + succeeded on the same day accepted | n/a |
| 3 | ✅ | `ml-schema` AC 3: `ml_anomaly_kind_source_chk`, `uq_ml_anomaly_source`, `ml_anomaly_seen_chk` | n/a |
| 4 | ✅ | `ml-schema` AC 4: `ml_item_pair_check` (self pair), `ml_item_pair_confidence_check` (1.5), `ml_busy_level_level_check` (6); a valid pair accepted | n/a |
| 5 | ✅ | `ml-schema` AC 5: `MlInsightCore.down` → no tables, no indexes; `.up` → schema back | n/a |
| 6 | ✅ | `stock-schema` + `updated-at-trigger` green with `8c3abf8` (red without it: `cannot drop table inventory_item`) | n/a |
| 7 | ✅ | `test_generator.py::test_tables_are_keyed_in_fk_parent_first_order` (10 keys); `test_schema_shape.py` passes with `ALLOWED_MISSING = {}` | n/a |
| 8 | ✅ | `tests/test_parent_chain.py`: 8 tests (ticket/station, one ticket per order+station, line_no, business_date + created_at, order_number, visits, tickets sent, seats) | n/a |
| 9 | ✅ | Run proof: `WAPE model=0.2116 baseline=0.2794 served=model` | n/a |
| 10 | ✅ | `tests/test_seed_sql.py`: guard first, naming all 10 tables · table order · ≤ 1000 rows per INSERT · columns = frame minus `NOT_MIGRATED` · byte-identical UTF-8 file · CLI defaults 42 / `DEMO_START` / `DEMO_END` | n/a |
| 11 | ✅ | `test_seed_sql.py`: NULL (None, NaN, NaT) · TRUE/FALSE incl. `np.bool_` · numpy ints and floats · tz Timestamp ISO with offset · naive datetime and naive Timestamp → `TypeError` · `O'Brien` → `'O''Brien'` · date · `Decimal` / list / object → `TypeError` | n/a |
| 12 | ✅ | Run proof: second run exit 3 with the guard message and count unchanged · non-demo exit 2 · unset, empty and no-file → exit 2 (checked by hand) | n/a |
| 13 | ✅ | `test_postgres_source.py`: typed frames + business-date window (one day = the generator's lines for that day) · `read_only` session (spy on `psycopg.connect`) | n/a |
| 14 | ✅ | `pytest -m db` on seeded `bar_ml_demo`: (a) `daily_usage` equal, qty Δ ≤ 1e-9 · (b) every seeded column in `information_schema.columns` · without `DATABASE_URL` → `pytest.fail` with message (checked) | n/a |
| 15 | ✅ (see *Gates*: one load-starved e2e file passed on rerun) | §5 gates (table above); default `pytest` deselects the 4 `db` tests | n/a |

## Disclosures
- **Spec vs reality gaps:** the brief's `docs/schema.sql` line refs are +6 stale (BRIEF-091 merged first); the content is identical. The migration DDL was generated from the worktree's §17 text, not typed by hand.
- **Compromises:** none in code. Gate runs were slowed by host load; see *Gates* for the runs that were redone and why.
- **Callers affected:** no shared service, repository or transaction boundary changed. The new migration is last in `migrations.ts`, so the two specs that revert `StockCore` revert it first (AC 6). The other `.down(` callers were checked and are unaffected.
- **Files outside the code map:** none. `docs/features/ml-insight/design.md` (protected `docs/features/**`) has one change: ` · **status: built — BRIEF-092**` appended to the *Slices* ① row. This is brief §2 In, a §4 code-map row and step 10, but it is not listed under §9 unlocks. Same pattern as BRIEF-090 and BRIEF-094 slice rows. Field to confirm at audit.
- **Shared `bar_test` incident:** my first e2e run (`ml-schema` alone) applied `MlInsightCore` to the shared `bar_test` while BRIEF-094 was running e2e there. That breaks `StockCore.down` for branches without this migration. I reverted it in `bar_test` right away (dropped the 6 tables and 3 indexes, and deleted the `migrations` row; `bar_test` is back at `PurchasingCore1763900000000`). Every later run used `PGDATABASE_TEST=bar_test_brief092`. BRIEF-094's run in that window may have shown false reds. Lesson candidate: a brief that adds a migration runs e2e on its own `PGDATABASE_TEST` until merged.
- **Out-of-scope defects found:** none. The `demo-history-seed` 120 s timeout and the `customer-payment` fallout are load-induced; both pass alone.
- **Living docs updated / env keys / migrations to run:** `app/ml/README.md` (demo database steps, layout rows) · `design.md` *Slices* ① status. No env keys. Migration `MlInsightCore1764000000000` (new tables only). New Python dependency `psycopg[binary]==3.3.10` (pre-decided in §9). `CLAUDE.md` table counts are not touched (protected): after merge, Cowork proposes the line to Field (6 more tables built).
