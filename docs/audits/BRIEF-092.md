# Audit — BRIEF-092 ML schema + demo seed: `ml_*` tables, generator → seed SQL, Postgres read layer

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-11 |
| **Brief revision** | 3 · **Audited S** `30d940a` · **Lock commit** `b5e9cbe` |
| **Flags** | migration (new tables only — no `MIG` checklist: not "migration touching existing rows") · new pattern · 0 hard flags · owner-accepted oversize (two surfaces) |
| **Recommendation** | PASS |

Read from the main checkout on `main` by ref (`feat/BRIEF-092-ml-schema-seed` = `origin/…` = `30d940a`; contains `origin/main` @ `ca2938d`). Auditor re-runs: `git archive 30d940a app/ml docs/schema.sql` into a scratch folder outside the repo, CPython 3.13.18 + pinned requirements → `ruff check .` exit 0 · `ruff format --check .` 30 files, exit 0 · `pytest` 80 passed, 4 deselected · `pytest -m db` without `DATABASE_URL` → 4 errors, each `Failed: DATABASE_URL must point at the seeded demo database` (no skip) · `python -m generator.seed_sql --out` ×2 → byte-identical (14.3 MB, 77 INSERTs; same per-table counts as the handoff: … `order_item 32304`) · `jobs.demo_forecast --seed 42` → `WAPE model=0.2116 baseline=0.2794 served=model` · `sh -n scripts/seed-demo.sh` ok · unset `DATABASE_URL` → exit 2. Migration DDL compared statement by statement (whitespace/comments normalised) with `docs/schema.sql` §17 @ `30d940a`: 6 tables + 3 indexes identical. Not re-run here: backend e2e and the `db` tests against Postgres (no Postgres in the audit VM) — evidence from the handoff run proof and the locked spec read below.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `test/ml-schema.e2e-spec.ts:55-62,124-138` (column lists in §17 order, 3 indexes, guest tables absent); DDL identical to §17 (auditor diff) |
| A2 | pass | `ml-schema.e2e-spec.ts:64-78` — 4 rejections by constraint name incl. both halves of `ml_run_succeeded_chk`; failed + succeeded same day accepted and read back |
| A3 | pass | `ml-schema.e2e-spec.ts:80-95` — `ml_anomaly_kind_source_chk`, `uq_ml_anomaly_source`, `ml_anomaly_seen_chk` |
| A4 | pass | `ml-schema.e2e-spec.ts:97-108` — self pair, confidence 1.5, level 6 rejected; valid pair accepted |
| A5 | pass | `ml-schema.e2e-spec.ts:110-122`; `1764000000000-MlInsightCore.ts:103-114` down in reverse FK order |
| A6 | pass | `stock-schema.e2e-spec.ts` +3 lines, `updated-at-trigger.e2e-spec.ts` +5 lines (`8c3abf8`): ML down before Purchasing/Stock, up after, no assertion changed; red-before/green-after recorded in the handoff |
| A7 | pass | `generator/synth.py:310-311` returns 10 keys parent-first; `test_generator.py::test_tables_are_keyed_in_fk_parent_first_order`; `test_schema_shape.py` with `ALLOWED_MISSING = {}` |
| A8 | pass | `synth.py:337-450` (`_group_lines` per business date, ticket per order+station, `cumcount` line_no, seat/visit/ticket times); `tests/test_parent_chain.py` (8 tests) |
| A9 | pass | parent chain on `np.random.default_rng([seed, 1])` (`synth.py:310`) after all main-stream draws; auditor run → WAPE line unchanged |
| A10 | pass | `generator/seed_sql.py:44-82` guard first (all 10 tables, `RAISE … is not empty`), ≤ 1000 rows/INSERT, `NOT_MIGRATED` drops `menu_item.is_alcohol` (seen in the generated INSERT column list), CLI defaults `:85-91`; auditor byte-identical check |
| A11 | pass | `seed_sql.py:23-41` order: NULL/NaN/NaT → bool/`np.bool_` → int/`np.integer` → float → tz datetime (naive → `TypeError`) → str (`''` escape) → date → `TypeError`; `tests/test_seed_sql.py` |
| A12 | pass | `scripts/seed-demo.sh:8-20` explicit exit-2 checks, `*demo*` name check, `ON_ERROR_STOP` + `--single-transaction`; run proof: second run exit 3 with guard message and unchanged count, non-demo exit 2 |
| A13 | pass | `sources/postgres.py:35-51` read-only session, text-cast ids, `float` quantities, tz-aware `created_at`, business window `[start 06:00, end+1 06:00)` Asia/Bangkok; `test_postgres_source.py::test_load_tables_returns_typed_frames_for_the_business_date_window` |
| A14 | pass | `test_postgres_source.py` round-trip (Δ ≤ 1e-9) + column-existence test; handoff run proof `4 passed`; auditor: without `DATABASE_URL` → `pytest.fail` message (reported as fixture error, non-zero exit, never skip) |
| A15 | pass | ML gates re-run by auditor; backend lint/typecheck/unit/e2e from handoff *Gates* (see *Outside the checklist* #1) |
| T1 | pass | every §6 row has outcome assertions (constraint names, table/column/index lists, read-back of accepted rows) |
| T2 | pass | lock `b5e9cbe` = first `test(BRIEF-092): acceptance (red)` in `git log origin/main..30d940a`; `git diff b5e9cbe 30d940a -- app/backend/test/ml-schema.e2e-spec.ts` empty; red output = assertions (handoff); older locked files changed only in `8c3abf8` with `Approved-by: Field (e2e-change)` + *Owner approvals* row matching brief §9; no `.skip` / `.only` |
| P1 | pass | protected paths in diff: `docs/briefs/BRIEF-092-*` (seed), the two locked e2e files (trailer + approvals row), `docs/features/ml-insight/design.md` (only ` · **status: built — BRIEF-092**` — a status row listed in build step 10, allowed by `agent-boundaries.md` *Workflow & Spec Documents*). `migrations.ts` is not protected |
| P2 | pass | migration + runtime Python ↔ `e2e` `runproof` `guard` on |
| P3 | pass | every file in `git diff --name-only origin/main...30d940a` is in §4 (tests by the listed names) |
| F | n/a | no hard flag; the migration only adds tables (`MIG` covers changes to existing rows). Additive + working `down` shown by A5 anyway |
| U1 · U2 | n/a | UI none |
| R1 | pass | CORE-01 no type cheats (TS / Python); CORE-02 errors raise / exit with message (`seed-demo.sh`, `render_value`, `dsn` fixture); CORE-03 outcome assertions; CORE-04 no dead code; CORE-07 `db` tests deselected by marker, never skipped |
| D1 | pass | `design.md` *Slices* ① status line per step 10; no invariant touched |
| D2 | pass | handoff: gates with exits incl. reruns and why, lock + red output, owner approvals, Builder's choices (inside §10 bounds; extra no-file exit-2 branch disclosed), run proof with every §7 line, disclosures incl. the shared `bar_test` incident |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A13 | brief §3 AC 13 ("opens a read-only session") | Suggest | `app/ml/tests/test_postgres_source.py` (read-only test) | Current: asserts the `read_only` attribute on the opened connection → Updated: also run one `INSERT` through the same connection inside `load_tables`' session pattern and expect `psycopg.errors.ReadOnlySqlTransaction`, so the guarantee is proven by the database, not by a flag |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | Backend e2e was never green in one full run on the final code (57/58 files; `venue-payment-settings` hook timeout under host load, green alone). Untouched file, load-related — but the CI `ci` check on H at `pr-review` is the proof that counts | handoff *Gates* | Field: accept, confirm via CI at `pr-review` |
| 2 | `risk` | The main checkout still holds an uncommitted planning hunk on the same *Slices* ① line (`BRIEF-092 (Ready) — … nothing to drop`) that the seed did not carry. `git pull` after merge will conflict on that line | `docs/features/ml-insight/design.md:225` (main checkout, uncommitted) | Field: discard that hunk before pulling (`git restore docs/features/ml-insight/design.md`), keep the merged line |
| 3 | `risk` | Shared `bar_test` got this branch's migration during one run (reverted by the executor; disclosed). A brief that adds a migration should run e2e on its own `PGDATABASE_TEST` until merged | handoff *Disclosures* | Field: `/lesson` |
| 4 | `taste` | Brief `docs/schema.sql` line refs are +6 stale after BRIEF-091 merged; content identical | brief Read list / §9 | — |
| 5 | `taste` | `CLAUDE.md` table counts (31 built) now stale by 6 — protected, not brief-unlockable | `CLAUDE.md` *Project* | Cowork proposes the line to Field after merge |

## Next
▶️ **Next → Claude Code (kj)** · model standard · effort low — audit PASS; commit this report unchanged + final handoff = H, push, PR
```text
ship BRIEF-092
```
