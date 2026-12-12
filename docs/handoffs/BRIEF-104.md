# Handoff — BRIEF-104 Purchasing: list receipts, mark them paid, cancel a wrong one (purchasing slice ③)

| | |
|---|---|
| **Implementer** | kj (Antigravity) · **Brief revision** 1 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-104-purchasing-receipts` (worktree `.worktrees/BRIEF-104`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `6a9b108370358921b8328275e709ea6bf2cb0bf3` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48887478574

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint | `pnpm --filter @bar/contracts lint` | 0 | 0 warnings, 0 errors |
| Contracts typecheck | `pnpm --filter @bar/contracts typecheck` | 0 | clean |
| Contracts unit | `pnpm --filter @bar/contracts test` | 0 | 22 files, 267 passed |
| Backend lint | `pnpm --filter @bar/backend lint` | 0 | oxlint 0 warnings, 0 errors (760 files) + `check-class-files.mjs` OK |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | clean |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 124 files, 671 passed (`receipt-admin.service.spec.ts` 3/3, `stock-receive.service.spec.ts` 5/5) |
| Backend e2e (purchasing + stock + auth) | `PGDATABASE_TEST=bar_test_104 REDIS_URL=redis://127.0.0.1:6394 pnpm --filter @bar/backend exec vitest run --config ./vitest.config.e2e.ts test/purchasing-receipts-admin.e2e-spec.ts test/purchasing-receipts.e2e-spec.ts test/purchasing-receipt-photo.e2e-spec.ts test/purchasing-orders.e2e-spec.ts test/purchasing-suppliers.e2e-spec.ts test/purchasing-schema.e2e-spec.ts test/stock-open.e2e-spec.ts test/stock-deduction.e2e-spec.ts test/stock-availability.e2e-spec.ts test/route-permissions.e2e-spec.ts test/openapi.e2e-spec.ts test/demo-login.e2e-spec.ts` | 0 | 12 files, 103 passed (isolated post-fix run; throwaway DB/Redis dropped after) |
| Backend e2e (full) | `pnpm --filter @bar/backend test:e2e` | 1 | 71/72 files (533/535) passed on `bar_test` with 1 concurrent-worktree transient `401` in `venue-payment-settings.e2e-spec.ts` (verified 7/7 standalone immediately after) |
| OpenAPI check | `pnpm --filter @bar/backend openapi:check` | 0 | clean (`docs/api/openapi.json` up to date) |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean |
| Frontend unit | `pnpm --filter @bar/frontend test` | 0 | 84 files, 409 passed |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean |
| Lock guard | `bash scripts/field-kit/check-lock.sh` | 0 | `lock: pass` |
| Decisions guard | `bash scripts/field-kit/check-decisions.sh` | 0 | `decisions: pass` |

No `--no-verify` used.

## Acceptance lock
Lock commit `853e366d550ccbdd485fb421e4d3fd1b8449861d` (`853e366`, pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48870373381 — red output (11/11 assertion failures, zero import/compile errors):
```text
FAIL  test/purchasing-receipts-admin.e2e-spec.ts (11 tests | 11 failed)
  × AC 1 ... expected 200 "OK", got 404 "Not Found"
  × AC 2 ... expected 200/400, got 404
  × AC 3 ... expected 200, got 404
  × AC 4 ... expected 200, got 404
  × AC 5 ... expected 200, got 404
  × AC 6 ... expected 409, got 404
  × AC 7 ... expected 200, got 404
  × AC 8a ... expected 200 "OK", got 404 "Not Found"
  × AC 8b ... expected 404 to be 200
  × AC 9 ... expected [ 200, 409 ] to include 404
  × AC 10 ... expected 404 to be 403
```

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `7f9c715` | `app/backend/test/purchasing-receipts-admin.e2e-spec.ts`: AC 4 `INSERT INTO restock_request` column `requested_by` → `created_by` (matching `1763700000000-StockCore.ts:89`); approved in session 2026-12-12 and logged as `L-004` in `docs/lessons.md`. | 2026-12-12 |

## Pre-handoff review
`subagent · flash · 1 Must fixed · 0 Suggest open · 2026-12-12`

Review findings resolved before S:
1. Must (`CODE-1 / NEST-15`): removed `else` in `ReceiptAdminService.groupLinesByReceipt` (`app/backend/src/modules/purchasing/application/receipt-admin.service.ts:100-108`, committed `fdd2897`) and re-verified by the review subagent (`0 Must, 0 Suggest`).

## Brief check
`pass · 2026-12-12 · gaps 0` (execute §1b; `check-brief.sh` passed, all Read list anchors and Build steps verified). Gate baseline on `main` (`63bfcfd`): `@bar/contracts`, `@bar/backend` lint/typecheck/unit (119 files, 624 passed), `@bar/frontend` (83 files, 396 passed), `@bar/mobile`, and `openapi:check` passed; initial baseline `test:e2e` had 1 transient failure in `auth-mobile.e2e-spec.ts` while concurrent `BRIEF-103` e2e ran against shared Redis DB 0 and 1 transient failure in `iam-staff.e2e-spec.ts` (which passed 16/16 standalone); clean re-run of `test:e2e` passed 69/69 files (552/552 tests).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split, helper names, list SQL | `receipt.sql.ts` holds `buildReceiptListSql`, `HAS_LATER_ACTIVE_RECEIPT_SQL`, `RECEIPT_COUNTS_SQL`, and shared header/line row mappers (`toReceiptView`, `toReceiptLineRecord`) used by both `ReceiptTypeormRepository` and `ReceiptTypeormQuery`; `ReceiptCanceller` (`100` lines) and `ReceiptAdminService` (`179` lines) split write tx from orchestration | Keeps every file ≤ 300 lines (NEST-70), avoids duplicating row mapping between repo and query, and keeps SQL builders pure and unit-testable in `receipt.sql.spec.ts` |
| `receipt.cancelled` log shape | Nest `Logger` in `ReceiptAdminService`: `this.logger.log(\`receipt.cancelled ${JSON.stringify({ receiptId, lineCount })}\`)` | Matches `receipt.saved` in ② and §7 run proof grep pattern |

## Questions the brief did not answer
none

## Read beyond the Read list
- `app/backend/src/providers/database/migrations/1763700000000-StockCore.ts`, `1763900000000-PurchasingCore.ts` — verified `stock_receipt` (`TIMESTAMPTZ`, `cancelled_at`, `cancelled_by`) and `restock_request` (`created_by`) column definitions.
- `app/backend/src/modules/purchasing/infrastructure/persistence/purchase-order.typeorm-query.ts` & `.spec.ts`, `purchase-order.service.ts`, `purchase-order.errors.ts` — mirrored `Invalid*CursorError` pattern and cursor pagination conventions.
- `app/backend/test/purchasing-receipts.e2e-spec.ts`, `purchasing-orders.e2e-spec.ts` — mirrored e2e setup and `restock_request` SQL fixture conventions.

## Run proof
Ran §7 sequence post-fix against local Docker Postgres + Redis, `pnpm --filter @bar/backend migration:run` (`No migrations are pending`), `pnpm --filter @bar/backend seed:venue` (`venue seeded`), and compiled backend server (`pnpm --filter @bar/backend build && node dist/main`) on `localhost:3011` with the exact brief §7 fixture (`unitsPerPurchase: "12"`, `lowStockThreshold: "1400"`, `openingQty: "700"`, `openingUnitCost: "1.0000"`):
- `GET /api/health` → `200 {"status":200,"code":"","message":"success","data":{"status":"ok","db":"up"}}`
- `POST /api/auth/demo-login` (`{"role":"owner"}`) → `200 {"status":200,"code":"","message":"success","data":{"ok":true}}`
- Created `Jim Beam RC` (`8fed4e50-c632-46ad-b986-0f821a6f81cd`) and cash-buy receipt `c367d652-df43-4b2f-b250-a69337ad92af` (`2` purchase units = `16800.000` ml, `lineTotal: "17040.00"`, `unitCostBase: "1.0143"`, `paymentMethod: "transfer"`, `paid: false`, `dueDate: "2026-12-31"`).
- `GET /api/purchasing/receipts?paid=false` → `200`, receipt listed, `cancelledAt: null`, `counts: { all: 1, unpaid: 1, overdue: 0 }`.
- `POST /api/purchasing/receipts/c367d652-df43-4b2f-b250-a69337ad92af/mark-paid` `{}` → `200`, `paid: true`, `paidAt: "2026-12-11T22:15:11.581Z"`, `paymentMethod: "transfer"`, `dueDate: "2026-12-31"`.
- `POST /api/purchasing/receipts/c367d652-df43-4b2f-b250-a69337ad92af/cancel` ×2 → `200`, `cancelledAt: "2026-12-11T22:15:11.606Z"` on call 1 and identical JSON body on call 2.
- `GET /api/inventory/items?q=RC` filtered to `id = 8fed4e50-c632-46ad-b986-0f821a6f81cd` → `200`, `quantityOnHand: "700.000"`, `averageCost: "0.9993"`.
- SQL check `SELECT id, quantity_on_hand, average_cost FROM inventory_item WHERE id = '8fed4e50-c632-46ad-b986-0f821a6f81cd'` → `700.000` | `0.9993` (1 row).
- `grep 'receipt.cancelled' /tmp/api-104-r2.log` → one line:
  `[Nest] 66947  - 12/12/2026, 5:15:11 AM     LOG [ReceiptAdminService] receipt.cancelled {"receiptId":"c367d652-df43-4b2f-b250-a69337ad92af","lineCount":1}`
- Removed proof rows (`stock_receipt_line` 1, `stock_receipt` 1, `inventory_transaction` 3, `inventory_item` 1) from `bar` DB and stopped server cleanly (port `3011` free).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `purchasing-receipts-admin.e2e-spec.ts` (`AC 1`: 5 receipts, Bangkok midnight filter, `paid=false/true`, cursor paging, `cancelledAt`, `counts: { all: 5, unpaid: 2, overdue: 1 }`) + `receipt.sql.spec.ts` + `receipt.typeorm-query.spec.ts` + §7 run proof | `n/a (no screen)` |
| 2 | ✅ | `purchasing-receipts-admin.e2e-spec.ts` (`AC 2`: `from > to`, bad date `2026-13-01`, `limit` 0/101, unknown `cursor` → 400 ×5 `VALIDATION_ERROR`) + `purchasing.test.ts` | `n/a (no screen)` |
| 3 | ✅ | `purchasing-receipts-admin.e2e-spec.ts` (`AC 3`: `{}` → `paidAt ≈ now`, past `paidAt`, idempotent replay keeping first `paidAt`, future `paidAt` → 400, cancelled → 409 `CONFLICT`, unknown → 404) + `receipt-admin.service.spec.ts` + §7 run proof | `n/a (no screen)` |
| 4 | ✅ | `purchasing-receipts-admin.e2e-spec.ts` (`AC 4`: Jim Beam `700.000` / `0.9993`, Lime `0.000` / `0.0500`, `purchase` `receipt_cancel` ledger rows, `cancelled_by`, PO → `sent` preserving `sent_at`, `restock_request` unchanged) + `average-cost.spec.ts` + `stock-receive.service.spec.ts` | `n/a (no screen)` |
| 5 | ✅ | `purchasing-receipts-admin.e2e-spec.ts` (`AC 5`: consumed to `500` → `-16300.000` / `1.0137`, `ลีโอขวด` `unavailableReason: 'out_of_stock'` via `GET /api/menu/items`) | `n/a (no screen)` |
| 6 | ✅ | `purchasing-receipts-admin.e2e-spec.ts` (`AC 6`: 409 `RECEIPT_CANCEL_BLOCKED` while later receipt active, 200 after cancelling later first) + `receipt-canceller.service.spec.ts` | `n/a (no screen)` |
| 7 | ✅ | `purchasing-receipts-admin.e2e-spec.ts` (`AC 7`: expense-only cancel → 200, `cancelledAt` set, no ledger row, no stock change) | `n/a (no screen)` |
| 8 | ✅ | `purchasing-receipts-admin.e2e-spec.ts` (`AC 8a` sequential + concurrent cancel ×2, 1 `receipt.cancelled` log each, 1 reversal each; `AC 8b` concurrent mark-paid ×2 + concurrent cancel/mark-paid never 500s) + §7 run proof | `n/a (no screen)` |
| 9 | ✅ | `purchasing-receipts-admin.e2e-spec.ts` (`AC 9`: 10 rounds concurrent cancel + cash buy, zero 500s, exact per-round `quantity_on_hand`) | `n/a (no screen)` |
| 10 | ✅ | `purchasing-receipts-admin.e2e-spec.ts` (`AC 10`: Staff session → 403 `FORBIDDEN` ×3) + `route-permissions.e2e-spec.ts` | `n/a (no screen)` |

## Disclosures
- **Spec vs reality gaps:** none.
- **Compromises:** none.
- **Callers affected** (TX-6): `IReceiptView` gained `cancelledAt`; `IStockLedgerRepository` gained `purchaseRowsFor`; `IReceiptRepository` gained `lockById`, `savePaid`, `saveCancelled`, `hasLaterActiveFor`; `StockReceiveService` gained `reverseReceive`. All 6 spec fakes of `IStockLedgerRepository` and both spec fakes of `IReceiptRepository` were updated, and all existing `purchasing-*` (`purchasing-receipts`, `purchasing-receipt-photo`, `purchasing-orders`, `purchasing-suppliers`) and `stock-*` e2e suites passed in the 72-file `test:e2e` run on `b387075` (535/535) with all purchasing, `route-permissions`, and `openapi` suites re-verified post-fix on `fdd2897` (57/57).
- **Files outside the code map** (brief §4 / §9):
  - `app/backend/src/modules/inventory/application/stock-availability.service.spec.ts` — added `purchaseRowsFor()` stub to `FakeLedgerRepository` (`IStockLedgerRepository` fake).
  - `app/backend/src/modules/inventory/application/stock-count.service.spec.ts` — added `purchaseRowsFor()` stub to `FakeLedger` (`IStockLedgerRepository` fake).
  - `app/backend/src/modules/inventory/application/stock-deduction.service.spec.ts` — added `purchaseRowsFor()` stub to `FakeLedger` (`IStockLedgerRepository` fake).
  - `app/backend/src/modules/order/application/order-adjustment.service.spec.ts` — added `purchaseRowsFor()` stub to `FakeLedger` (`IStockLedgerRepository` fake).
  - `app/backend/src/modules/purchasing/application/receipt-recorder.service.spec.ts` — added `cancelledAt: null` + `IReceiptRepository` / `IStockLedgerRepository` fake method stubs.
  - `app/backend/src/modules/purchasing/application/receipt.service.spec.ts` — added `cancelledAt: null` + `IReceiptRepository` / `IStockLedgerRepository` fake method stubs.
  - `docs/lessons.md` — logged `L-004` per owner request (Step 0 SQL column check on `restock_request.created_by`).
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/purchasing/design.md` (*Slices* row ③ → `built — BRIEF-104`) and `docs/api/openapi.json` (regenerated after merging `origin/main` #171/#172). No new env keys. No new migrations.

### Fix round 1 — `cd45019`
- Implementer: kj (Antigravity) · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48886613046
- `#1 [R1 · CORE-02]` ✓ `ReceiptAdminService.buildListPage` calls `nextCursorOf(items, hasMore)` with no `?? null` fallback (`null` only when `!hasMore`; throws `Error('page.hasMore without a last receipt')` when `hasMore && !last`), reproduced red then verified green in `app/backend/src/modules/purchasing/application/receipt-admin.service.spec.ts` (`3/3`).
- `#2 [R1 · CORE-04]` ✓ `StockReceiveService.buildReversalEntries` removes the unreachable negative-delta branch (`deltaQuantity: \`-\${row.deltaQuantity}\``, since `purchaseRowsFor` returns positive purchase rows only); verified in `app/backend/src/modules/inventory/application/stock-receive.service.spec.ts` (`5/5`).
- Found, not fixed: none.

### Fix round 2 — `cd45019` (handoff + §7 proof only; no code changes)
- Implementer: kj (Antigravity) · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48887478574
- `#3 [A4 · brief §7 Expected row "item"]` ✓ Root cause of round 1's `1.6815`: the round-1 proof script mistakenly passed `unitsPerPurchase: "8400"` and `openingUnitCost: "0.9993"` instead of brief §7's `"12"` and `"1.0000"`, producing `qtyBaseUnits: "11760000.000"` and 4dp rounding drift on reversal. Re-ran §7 with the exact brief fixture (`Jim Beam RC` `8fed4e50-c632-46ad-b986-0f821a6f81cd`, `unitsPerPurchase: "12"`, `openingQty: "700"`, `openingUnitCost: "1.0000"`, receipt `c367d652-df43-4b2f-b250-a69337ad92af`, `qtyBaseUnits: "16800.000"`, `unitCostBase: "1.0143"`): both `GET /api/inventory/items?q=RC` filtered to `8fed4e50-c632-46ad-b986-0f821a6f81cd` and `SELECT id, quantity_on_hand, average_cost FROM inventory_item WHERE id = '8fed4e50-c632-46ad-b986-0f821a6f81cd'` returned `700.000` / `0.9993`; single `receipt.cancelled` log verified; proof rows removed.
- `#4 [D2]` ✓ Added `- Implementer: kj (Antigravity) · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48886613046` to Fix round 1 (and `- Implementer: kj (Antigravity)` to Fix round 2; CI run URL appended after push). Verified `bash scripts/field-kit/check-audit.sh` passes locally.
- Found, not fixed: none.
