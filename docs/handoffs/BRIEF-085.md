# Handoff — BRIEF-085 Stock items: create the stock tables and the items API (stock slice ①)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-085-stock-items` (worktree `.worktrees/BRIEF-085`) |
| **Status** | Audit PASS (Cowork, 2026-12-11, `docs/audits/BRIEF-085.md` — 0 Must fix, 1 Suggest) |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `86fc23c` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48659405626

## Gates
Run on the final code (commit `1926622` + this handoff), one stack, no dev server running during `test:e2e`. `main` had no new commits since the seed (`git log HEAD..origin/main` empty).

| Gate | Command | Exit | Result |
|---|---|---|---|
| Install | `pnpm install` | 0 | before the seed baseline |
| Contracts build | `pnpm --filter @bar/contracts build` | 0 | |
| Contracts lint | `pnpm --filter @bar/contracts lint` | 0 | |
| Contracts typecheck | `pnpm --filter @bar/contracts typecheck` | 0 | |
| Contracts test | `pnpm --filter @bar/contracts test` | 0 | 167 passed (was 1 failed / 145 passed on `main`, `enums.test.ts` — fixed by P-17) |
| Backend lint | `pnpm --filter @bar/backend lint` | 0 | oxlint + class files OK |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 321 passed |
| Backend e2e | `pnpm --filter @bar/backend test:e2e` | 0 | 47 files, 327 passed — first run green (no rerun needed) |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | no diff |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | |
| Frontend test | `pnpm --filter @bar/frontend test` | 0 | 371 passed |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | |

**Seed baseline** (untouched worktree at `b132e98`): every gate green except `contracts test` — 1 failed (`enums.test.ts` › "matches every CREATE TYPE in docs/schema.sql"), exactly as §5 predicted. `test:e2e` 312 passed on the first run. `--no-verify` was not used.

## Acceptance lock
Lock commit `d5d2ebb` (pushed right after Step 0, trailer `Approved-by: Field (e2e-change)` for the P-12 edits) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48655626108 (failure, as expected).

Local red run of the 4 lock specs: 18 failed / 12 passed. Every new-behaviour case failed on an assertion; the 12 passes are the untouched existing cases in `iam-seed` and `updated-at-trigger`:
```text
× inventory-items AC 3–6, 8–13   AssertionError: expected 404 to be 201
× inventory-items AC 7           AssertionError: expected { label: '1 empty name', … } to deeply equal { …status: 400… }
× stock-schema AC 1 (present)    AssertionError: expected [] to deeply equal [ 'container_open', …(8) ]
× stock-schema AC 1 (down/up)    AssertionError: StockCore1763700000000 is registered in migrations.ts
× stock-schema AC 2 (grants)     AssertionError: expected [] to deeply equal [ { …(2) }, … ]
× stock-schema AC 2 (/me)        AssertionError: expected [ 'menu:read', …(21) ] to deeply equal ArrayContaining{…}
× iam-seed AC-1 staff list       AssertionError: expected [ 'menu:read', …(11) ] to deeply equal [ 'inventory:open_container', …(12) ]
× updated-at-trigger (20 tables) AssertionError: expected [ …(17) ] to deeply equal [ …(20) ]
× updated-at-trigger AC-5        AssertionError: StockCore1763700000000 is registered in migrations.ts
```
One non-assertion error in the red run: the `inventory-items` **afterAll** stock cleanup (`relation "inventory_transaction" does not exist`), which runs after every case had already failed on its assertion. Cases already true before the build: none.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `d5d2ebb` | P-12 edits in the lock commit: `iam-seed.e2e-spec.ts` Staff list + `inventory:open_container`; `updated-at-trigger.e2e-spec.ts` 17 → 20 tables, both titles, `stockCore.down` first / `.up` last (brief §9, Field 2026-12-11) | 2026-12-11 |
| `Approved-by: Field (e2e-change)` | `8397da2` | **Beyond §9:** hard-coded permission counts in two locked specs the brief did not unlock. `iam-staff.e2e-spec.ts` `:149, :228, :232, :414` Staff 12 → 13, `:419` Owner 22 → 24; `iam-guard.e2e-spec.ts` `:181` Manager 20 → 22, `:186` Owner 22 → 24. Counts only. Field OK'd the exact diff in session ("OK, apply it") | 2026-12-11 |

## Pre-handoff review
subagent (fresh context, `git diff origin/main...HEAD` + brief + Read list + `core.md` + `backend.md` + audit §3) · findings: 1 Must / 9 Suggest · fixed: the Must (migration `up` order, so `down` is its exact reverse, P-4) plus 4 Suggests in `1926622`: `down` deletes only the 2 seeded actions (P-2); explicit field assignment instead of spread / `Object.assign` (NEST-16); `status` / `q` / `category` query docs from Zod (NEST-41); a WHY comment on the service's opening-cost guard. The other 5 Suggests are disclosures (below).

## Brief check
`pass · 2026-12-11` (execute §1b: `check-brief.sh` pass; scan gaps 1–8 closed in Rev 3; references re-verified on `b132e98`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split / helpers | Added `domain/stock-status.ts` (P-7 rule, pure function), `domain/stock-item.errors.ts` (`StockItemNameTakenError`), `infrastructure/persistence/stock-item.sql.ts` (index name, `LIMIT 500`, low-or-out SQL, 23505 check, LIKE escaping) + specs | All inside `modules/inventory/`. Pure functions are unit-testable without mocking TypeORM; typed repository error → service translates (NEST-14 / NEST-52) |
| Status / filters | Status in the mapper (`stockStatusOf`); `status=low` filter in SQL (`LOW_OR_OUT`) | One query per list call; the e2e AC 12 checks both agree on every row |
| `CREATE` order in `up` | seed → column → enums → tables + indexes → triggers | P-4 fixes `down` as triggers → tables → enums → column → seed; this makes `down` the exact reverse |
| StockCore in the specs | `stock-schema` and `updated-at-trigger` AC-5 find the class through the `migrations` registry (`assert(found)`) instead of a static import | A static import of a file that did not exist yet would fail the whole spec file at load, so the lock would not have been red on assertions (audit T2). Same behaviour once built, and it also proves the migration is registered |
| `inventory-items` cleanup | Own stock delete in `afterAll` only; `beforeEach` relies on `clearStaffAndVenue`, which deletes stock rows first (P-11 Step 2) | A `beforeEach` delete on tables that did not exist yet would have failed every case in its hook instead of on an assertion |
| Transactions | `create` and `update` run in a `@Transactional()` private method; the 23505 → 409 translation happens in the public method after rollback (TX-3). `update` / `archive` lock the row `FOR UPDATE` before the archived and unit checks (TX-2) | P-8 check order holds under concurrency |

## Questions the brief did not answer
- **§6 AC 12 fixture is self-contradictory:** it says `q=JAM` matches Jameson **and** Jim Beam, but "Jim Beam" does not contain "jam". The spec follows P-7 (substring): `q=JAM` → Jameson only. Added `q=" j "` → Jameson + Jim Beam (trim + case) and `q=%` → none (escape). Cowork: please correct §6 wording.
- **Unlock list missed two locked specs** whose permission counts move with every new code (`iam-guard`, `iam-staff`). Resolved by Field's in-session e2e-change (above). A future brief that adds permission codes should list them in §9.
- **OpenAPI export publishes a fixed controller list** (`scripts/create-openapi-document.ts`), so "regenerate `openapi.json`" needs that file. Not in §4.

## Read beyond the Read list
- `docs/rules/core.md` (CORE-01…07), `docs/rules/audit.md` T2 row and workflow §3.3 line on red-on-assertion — to shape the lock.
- `test/menu-write.e2e-spec.ts`, `test/staff-session.ts`, `test/iam-seed.e2e-spec.ts`, `test/updated-at-trigger.e2e-spec.ts`, `test/global-setup.ts`, `test/route-coverage.ts`, `test/iam-guard.e2e-spec.ts`, `test/iam-staff.e2e-spec.ts` — e2e patterns and the failing counts.
- `menu-item-write.controller.ts`, `menu.module.ts`, `menu-write.typeorm-repository.ts`, `table-seat-admin.typeorm-repository(.spec).ts`, `menu-write.service.spec.ts`, `order-adjustment.service.ts`, `audit-log.service.ts`, `audit.subscriber.ts`, `idempotency.service.ts`, `common/openapi/*`, `scripts/create-openapi-document.ts` — the precedents the brief cites, plus the export list.

## Run proof
Dev stack (`infra/docker-compose.yml` postgres + redis, dev DB `bar`, `NODE_ENV=local`, port 3011), after all gates:
- `pnpm migration:run` → `Migration StockCore1763700000000 has been executed successfully.`
- `GET /api/health` → 200 `{"status":"ok","db":"up"}` · `POST /api/auth/demo-login {"role":"owner"}` → 200.
- `POST /api/inventory/items` (Jameson, 2100 ml at 1.1143, `Idempotency-Key`) → **201** `quantityOnHand "2100.000"`, `averageCost "1.1143"`, `status "ok"`. Same key again → **201**, identical body (same id).
- `GET ?status=low` → `[]` (2100 > 1400).
- `PATCH /:id` whole form, threshold 2100 → **200** `status "low"`, `quantityOnHand` / `averageCost` unchanged, `updatedAt` moved (22:07:48.171Z → .275Z).
- `GET ?status=low` → Jameson listed.
- `psql`: `inventory_transaction` → one row `opening | 2100.000 | 1.1143 | has_actor t`.
- `POST /:id/archive` → 200 (cleans up the proof row) · dev server stopped.
- `pnpm migration:revert` → reverted; stock tables left = **0** · `pnpm migration:run` → executed; stock tables = **3** of the 3 checked.

The first attempt hit a bug in the proof script's id parsing (trailing newline), so its PATCH went to an empty id (404). The script was fixed and the whole proof re-run; the results above are from that second run. No screen in this brief (UI none).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `stock-schema.e2e-spec.ts` "creates the 9 stock tables…" + "down removes all of it; up…10.00"; run proof revert → 0 tables, run → back | n/a (no screen) |
| 2 | ✅ | `stock-schema.e2e-spec.ts` AC 2 grants + `/api/me/permissions`; `iam-seed.e2e-spec.ts` Staff list | n/a |
| 3 | ✅ | `inventory-items.e2e-spec.ts` AC 3; run proof create + `psql` row | n/a |
| 4 | ✅ | `inventory-items.e2e-spec.ts` AC 4 | n/a |
| 5 | ✅ | `inventory-items.e2e-spec.ts` AC 5 (a) sequential replay, (b) `Promise.all` same key, (c) 409 `IDEMPOTENCY_KEY_REUSED`; run proof replay | n/a |
| 6 | ✅ | `inventory-items.e2e-spec.ts` AC 6 | n/a |
| 7 | ✅ | `inventory-items.e2e-spec.ts` AC 7 (13 requests covering the 8 rules, both halves of 3 / 4 / 7, all three of 8); `stock.test.ts` | n/a |
| 8 | ✅ | `inventory-items.e2e-spec.ts` AC 8 (`updatedAt` = stored trigger value, later than `createdAt`); run proof PATCH | n/a |
| 9 | ✅ | `inventory-items.e2e-spec.ts` AC 9 | n/a |
| 10 | ✅ | `inventory-items.e2e-spec.ts` AC 10 | n/a |
| 11 | ✅ | `inventory-items.e2e-spec.ts` AC 11 | n/a |
| 12 | ✅ | `inventory-items.e2e-spec.ts` AC 12 (see fixture note above); run proof `?status=low` | n/a |
| 13 | ✅ | `inventory-items.e2e-spec.ts` AC 13 (Staff 403 ×4; unknown and non-uuid id 404 ×4); `route-permissions.e2e-spec.ts` green | n/a |

## Disclosures
- **Spec vs reality gaps:** §6 AC 12 `q=JAM` fixture (above). `design.md` *Slices* row ① still says "archive / delete" although DELETE was dropped (P-16) — only the status was edited here; the wording is Cowork's.
- **Compromises:** none. The service's opening-cost guard (`stock-item.service.ts` `buildOpening`) is unreachable through HTTP because the contract refuses the case first; it is kept as the service's own check and narrows the type (comment says so).
- **Callers affected:** `clearStaffAndVenue` (`test/staff-session.ts`) now deletes stock rows first — every e2e spec uses it; full e2e suite re-run green (327). `PERMISSION_CODES` widened 22 → 24 — frontend typecheck + test and mobile typecheck re-run green. `InvTxTypeSchema` values changed and `AiInsightKindSchema` removed (P-17) — no consumer in `app/` (grep), all typechecks green. No shared repository or existing transaction boundary changed.
- **Files outside the code map** (brief §4 / §9):
  - `app/backend/scripts/create-openapi-document.ts` — adds `StockItemsController` + a stub `StockItemService` so the 4 routes are published in `docs/api/openapi.json` (NEST-41; §2 "regenerated `openapi.json`").
  - `app/backend/test/iam-guard.e2e-spec.ts`, `app/backend/test/iam-staff.e2e-spec.ts` — permission counts, Field in-session e2e-change (`8397da2`).
  - `modules/inventory/domain/stock-status.ts`, `domain/stock-item.errors.ts`, `infrastructure/persistence/stock-item.sql.ts` (+ specs) — inside the module, under *Builder's choice*.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/stock/design.md` *Slices* row ① status → built. `docs/api/openapi.json` regenerated. New migration `StockCore1763700000000` (run `pnpm migration:run`). No new env keys, no new dependencies.
