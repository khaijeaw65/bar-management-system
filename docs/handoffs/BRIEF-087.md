# Handoff — BRIEF-087 Stock recipe + deduction: orders take stock, cancels give it back (stock slice ②)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-087-stock-recipe-deduction` (worktree `.worktrees/BRIEF-087`) |
| **Status** | Audit PASS (Cowork, on S `ea9cc2a`, 2026-12-11 — `docs/audits/BRIEF-087.md`; 0 Must fix, 1 Suggest) |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `ea9cc2a` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48727040563 (success: `lock`, `checks`, `ci`)

## Gates
Run one at a time from the worktree, with no dev backend running, on `080e5b0`. After the pre-handoff review fix (`fa1fee9`, one service file), backend lint, typecheck, unit (365) and e2e (49 / 346) were run again: all exit 0. That code is identical to S. `main` had not moved (`2bbf8da`). `--no-verify` was not used.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Install | `pnpm install` | 0 | |
| Contracts build | `pnpm --filter @bar/contracts build` | 0 | |
| Contracts lint · typecheck · test | `pnpm --filter @bar/contracts lint` · `typecheck` · `test` | 0 · 0 · 0 | 174 passed (baseline 167) |
| Backend lint · typecheck · unit | `pnpm --filter @bar/backend lint` · `typecheck` · `test` | 0 · 0 · 0 | 365 passed (baseline 321) |
| Backend e2e | `pnpm --filter @bar/backend test:e2e` | 0 | 49 files / 346 passed (baseline 47 / 327) |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` regenerated in step 3 |
| Contracts consumers | `pnpm --filter @bar/frontend typecheck` · `pnpm --filter @bar/mobile typecheck` | 0 · 0 | |

Pre-push hook: the first push of `0cb1fb7` failed in `ops/gates/pre-push.sh` (turbo typecheck + unit, all packages in parallel). I did not capture which task failed. An immediate retry of the same commit passed the same hook and pushed. BRIEF-086 saw the same kind of load timeout with the full parallel run.

## Acceptance lock
Lock commit `c176271` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48722701850 — e2e 19 failed / 327 passed, every new case red on an assertion (the route did not exist, so each recipe `beforeEach` got 404):
```text
AssertionError: expected 404 to be 200 // Object.is equality      (inventory-recipes AC 1)
AssertionError: expected 404 to be 400 // Object.is equality      (inventory-recipes AC 2)
AssertionError: expected 404 to be 403 // Object.is equality      (inventory-recipes AC 3)
Error: expected 200 "OK", got 404 "Not Found"                     (stock-deduction beforeEach, AC 4–17)
```
Already true before the build: none.

Lock changed once, with Field's OK (see *Owner approvals*). CI on `0cb1fb7` (before that fix) failed only on those two cases — run 48724488689: 2 failed / 344 passed.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `fe24e60` | `test/inventory-recipes.e2e-spec.ts`: `await insertStaff(dataSource, 'Owner');` in `beforeEach`. Without an Owner, `PermissionsGuard` does not enforce (`permissions.guard.ts:47`), so AC 3 got 200. · `test/stock-deduction.e2e-spec.ts` AC 4: `id: expect.any(String),` in the expected row, because `orderRows()` selects `id` and the exact `toEqual` left it out. Both were bugs in my Step 0 fixtures; no assertion weakened. | 2026-12-11 |

## Pre-handoff review
subagent · general-purpose, Sonnet (builder is Opus) · reviews.md §5 CODE-1…4 on `git diff origin/main...HEAD` · 1 Must fixed (NEST-11: `deductForOrder` returned an inline object and `logDeducted` had an inline `if` and payload → private `applyDeduction`, `logWhenMoved`, `buildDeductedLog`, commit `fa1fee9`) · 4 Suggest, all addressed in this handoff (NEST-70 wording, the design.md unlock basis, the intentional call-order assertion, the waste-lock wording) · TX-1…TX-6, I-2, CLS clear, answered-line guard, bans: no finding · 2026-12-11

## Brief check
`pass · 2026-12-11` (execute §1b) — `check-brief.sh` pass; gaps found: 0. The executor scan on Rev 2 (`.field-kit/state/kj-scan-BRIEF-087.md`) found 6 gaps, all closed in Rev 3 before Ready. *Depends on* names `origin/main @ 9d11837`; `main` was `2bbf8da` at seed, and `git diff 9d11837 2bbf8da -- app/` is empty, so nothing in the code map moved. Gate baseline on `main` `2bbf8da`: green (contracts 167, backend unit 321, e2e 47 / 327, openapi, frontend + mobile typecheck).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split, private helper names | Inside `inventory/`: `domain/recipe.errors.ts` (`RecipeVariantNotFoundError`), `infrastructure/persistence/stock-ledger.query.ts` (`lockItemsQuery`) + spec | Typed adapter error for the FK → 404 (NEST-14), mapped outside the transaction like `StockItemNameTakenError`. The lock options as a pure function, so P-9's lock mode and order are asserted on output (CORE-03) without mocking TypeORM. `InventoryModule` exports only `StockDeductionService`. |
| Ledger insert | One multi-row `insert([...])` per call; the answering rows of a void (`usage` + `waste`, or `cancel`) go in the same call | Same rows either way; one statement. `inventory_transaction` is not a BaseEntity, so `insert` skips no audit stamp. |
| `jq` paths in §7 | As written | All returned values; none was `null`. |

## Questions the brief did not answer
- **IAM enforcement needs an Owner in the fixture.** §6 sets up a Manager and a Staff only, and `PermissionsGuard` does not enforce until an Owner exists. AC 3 could not go red for the right reason. Fixed in the lock with Field's OK (`fe24e60`). The next brief's §6 should say "insert an Owner" whenever an AC expects 403.
- **P-9 says `stock-deduction.service.spec.ts` asserts the lock mode.** The lock mode is a TypeORM option inside the adapter, and the application layer cannot see it (NEST-01). It is asserted on `lockItemsQuery` (`stock-ledger.query.spec.ts`). The service spec asserts the lock order: one lock call with sorted ids, after the recipe read, before the writes.
- **Does a `waste` void lock the stock items?** P-7 leaves `quantity_on_hand` untouched on waste, and P-9 describes locks for rows that are changed. Chosen: the waste path takes no item lock and only appends ledger rows. The line itself is still locked (`FOR UPDATE OF i, t, v`), so a second void of the same line waits and gets 409.
- **NEST-70 on `order.typeorm-repository.ts`.** Returning line ids pushed the file past the lint's 300-line cap (`max-lines` skips blank and comment lines; the file is 307 raw lines, down from 335 on `main`). I moved the row-value builders (`ticketValues`, `itemValues`, `stationColumn`) unchanged into `order-insert.rows.ts`, rather than compressing code (CORE-06).

## Read beyond the Read list
- `order.service.ts`, `order-adjustment.service.ts`, `sold-out.service.ts`, `order.typeorm-repository.ts`, `order.sql.ts`, `order.types.ts`, `sold-out.types.ts`, plus the inventory module files — the code map rows I changed.
- `common/guards/permissions.guard.ts` — to find why AC 3 returned 200 (enforcement needs an Owner).
- `docs/rules/core.md` CORE-01, CORE-03, CORE-06 — to avoid `as unknown as` and mocked-call assertions in the new specs, and to split rather than compress the repository.
- `docs/rules/backend.md` NEST-11, NEST-18, NEST-70, NEST-71 (auto-loaded with `app/backend`) — method shape, file and injection limits.
- e2e helpers: `test/staff-session.ts`, `test/customer-fixtures.ts`, `test/inventory-items.e2e-spec.ts`, `test/ticket-issue.e2e-spec.ts`, `test/menu-sold-out.e2e-spec.ts`, `test/order.e2e-spec.ts` — fixtures and route bodies for §6.

## Run proof
Dev stack: Postgres + Redis from `infra/docker-compose.yml` (already up). `pnpm migration:run` → "No migrations are pending" (no new migration in this brief), `pnpm seed:venue`, `pnpm seed:menu`. The dev DB had 0 `inventory_item` rows, so `Jameson` was free. The API ran from this worktree with `pnpm --dir .worktrees/BRIEF-087/app/backend start:dev` on port 3011, started through the desktop app's preview tool; the server log shows the worktree path. The cookie jar was in the session scratchpad instead of `/tmp/j`. Otherwise these are the §7 commands, with ids in quoted variables:

```text
$ curl -s localhost:3011/api/health
{"status":200,"code":"","message":"success","data":{"status":"ok","db":"up"}}
$ demo-login owner
{"status":200,"code":"","message":"success","data":{"ok":true}}
ITEM=962ff9bd-6916-40db-a995-ad07f5a8588e
VARIANT=94e86804-d9ca-47c4-97cd-82537c6039bb SEAT=12886786-4b73-4d19-b428-f0a1bc0ad32f
$ PUT recipe
{"status":200,"code":"","message":"success","data":{"variantId":"94e86804-d9ca-47c4-97cd-82537c6039bb","lines":[{"inventoryItemId":"962ff9bd-6916-40db-a995-ad07f5a8588e","quantity":"45.000"}]}}
VISIT=4a7871c7-f1a4-4911-bfc8-ce0812b61448
LINE=829751fd-734d-40f8-95a0-59540dfad7d8
$ on hand after order (expect 2010.000)
2010.000
$ void wrong_order
{"status":200,"code":"","id":"829751fd-734d-40f8-95a0-59540dfad7d8","cancelledAt":"2026-12-11T06:11:02.573Z"}
$ on hand after void (expect 2100.000)
2100.000
$ ledger
opening|2100.000|1.1143|
usage|-90.000|1.1143|order_item
cancel|90.000|1.1143|order_item
```
After-commit log line (P-10), from the server output:
`[StockDeductionService] stock.deducted {"orderId":"28d70196-96c9-402b-984c-caf5607aa709","itemIds":["962ff9bd-6916-40db-a995-ad07f5a8588e"],"deltas":["-90.000"]}`

Server stopped after the proof. The run-proof rows stay in the dev DB, so a second run needs a fresh DB (§7).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `inventory-recipes.e2e-spec.ts` AC 1 · run proof PUT | n/a (no screen) |
| 2 | ✅ | `inventory-recipes.e2e-spec.ts` AC 2 · `recipe.service.spec.ts` | n/a (no screen) |
| 3 | ✅ | `inventory-recipes.e2e-spec.ts` AC 3 (after `fe24e60`) | n/a (no screen) |
| 4 | ✅ | `stock-deduction.e2e-spec.ts` AC 4 · `stock-deduction.service.spec.ts` · run proof `2010.000` | n/a (no screen) |
| 5 | ✅ | `stock-deduction.e2e-spec.ts` AC 5 · `order.service.spec.ts` P-12 (b) | n/a (no screen) |
| 6 | ✅ | `stock-deduction.e2e-spec.ts` AC 6 | n/a (no screen) |
| 7 | ✅ | `stock-deduction.e2e-spec.ts` AC 7 | n/a (no screen) |
| 8 | ✅ | `stock-deduction.e2e-spec.ts` AC 8 (`22003` overflow → 500, nothing written) · `order.service.spec.ts` P-12 (c) | n/a (no screen) |
| 9 | ✅ | `stock-deduction.e2e-spec.ts` AC 9 | n/a (no screen) |
| 10 | ✅ | `stock-deduction.e2e-spec.ts` AC 10 · run proof `2100.000` + ledger | n/a (no screen) |
| 11 | ✅ | `stock-deduction.e2e-spec.ts` AC 11 (accepted · sent · issue) · `order-adjustment.service.spec.ts` (accepted · ready · sent · issue) | n/a (no screen) |
| 12 | ✅ | `stock-deduction.e2e-spec.ts` AC 12 | n/a (no screen) |
| 13 | ✅ | `stock-deduction.e2e-spec.ts` AC 13 (two tables, `created_by` null, `updated_by` ≠ Manager) | n/a (no screen) |
| 14 | ✅ | `stock-deduction.e2e-spec.ts` AC 14 | n/a (no screen) |
| 15 | ✅ | `stock-deduction.e2e-spec.ts` AC 15 | n/a (no screen) |
| 16 | ✅ | `stock-deduction.e2e-spec.ts` AC 16 | n/a (no screen) |
| 17 | ✅ | `stock-deduction.e2e-spec.ts` AC 17 | n/a (no screen) |

## Disclosures
- **Spec vs reality gaps:** see *Questions the brief did not answer* (Owner fixture, where the P-9 lock-mode assertion lives, no lock on waste).
- **Compromises:**
  - **NEST-71 (≤ 5 constructor injections)** was already exceeded in all three order services, and P-6 / P-7 add to it: `OrderService` 8 → 10 (`StockDeductionService`, `ClsService`, as P-6 says), `OrderAdjustmentService` 7 → 8, `SoldOutService` 8 → 9. Splitting those services is outside this brief.
  - **NEST-50 exception (P-11):** recipe replace hard-deletes old `menu_variant_ingredient` rows (`recipe.typeorm-repository.ts` `replaceLines`). The table has no `deleted_at`; what an order took lives on in its `usage` rows. `backend.md` unchanged.
  - **Known risk (§10), not widened:** the void lock is now `FOR UPDATE OF i, t, v` (P-7). It joins the existing void ↔ sold-out cycle on the same visit, with the same `40P01` outcome. Wherever stock items are locked (placement, cancel-mode void, 86), they are locked last and in id order, so the stock rows form no new cycle. A waste-mode void takes no item lock.
- **Callers affected** (shared repository and transaction boundary changed → caller tests re-run, all green, no test changed):
  - `OrderRepository.insert` → `OrderService.insert` / `insertForGuest`: `order.e2e`, `customer-order.e2e` (via `CustomerModule` → `OrderModule`), `order-snapshots.e2e`, `customer-payment*.e2e` · unit `order.service.spec.ts` (+ P-12 cases).
  - `lockItemForAdjustment` (lock `i, t, v` + `ticket_status`) → `OrderAdjustmentService`: `void-comp.e2e` · unit `order-adjustment.service.spec.ts` (fixture `ticketStatus`, constructor gains the stock service).
  - `cancelLines` (returns ids) → `SoldOutService` (CLS clear moved to `voidLines`, one return after the loop): `menu-sold-out.e2e`.
  - Ticket transitions unchanged but exercised by AC 11: `ticket.e2e`, `ticket-issue.e2e`.
  - Whole suite: e2e 49 files / 346 passed.
- **Files outside the code map** (brief §4 / §9):
  - `app/backend/src/modules/inventory/domain/recipe.errors.ts` — typed error for the variant FK → 404 (P-4), inside the inventory bound.
  - `app/backend/src/modules/inventory/infrastructure/persistence/stock-ledger.query.ts` + `.spec.ts` — P-9 lock options as a pure function, asserted on output.
  - `app/backend/src/modules/order/infrastructure/persistence/order-insert.rows.ts` — row builders moved out of `order.typeorm-repository.ts` to stay under NEST-70; code unchanged, only moved.
  - `docs/handoffs/BRIEF-087.md` — this file.
- **`docs/features/stock/design.md` edit:** a protected path. The brief's §4 code map lists it ("*Slices* row ② status only"), but §9 *Unlocked protected files* names only `docs/api/openapi.json`. The diff changes only that status cell. Field to confirm at audit that the §4 row is the unlock.
- **Call-order assertions are intentional:** `stock-deduction.service.spec.ts` asserts the recorded call order on an in-memory ledger (recipe read → one sorted lock → writes) to prove P-9's lock order. P-12 asks `order.service.spec.ts` to assert what is passed to the stock port. Elsewhere the specs assert outcomes (rows written, quantities saved).
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/stock/design.md` *Slices* row ② → `status: built — BRIEF-087`. `docs/api/openapi.json` regenerated (new `PUT /api/menu/variants/{id}/ingredients`). No env keys. No migrations.
- **Spec gap carried (from §10, not this slice):** P2 has no recipe read; Field decides before ⑥ (`GET /menu/variants/:id/ingredients`, or recipes in the menu editor read).
