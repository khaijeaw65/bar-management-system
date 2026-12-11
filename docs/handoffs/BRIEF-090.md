# Handoff — BRIEF-090 Stock availability: a drink runs out on its own, "ยังมีของ" overrides it (stock slice ③)

| | |
|---|---|
| **Implementer** | kj (Antigravity) · **Brief revision** 3 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-090-stock-availability-override` (worktree `.worktrees/BRIEF-090`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `953bd76` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48749304331

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts build | `pnpm --filter @bar/contracts build` | 0 | passed |
| Contracts lint | `pnpm --filter @bar/contracts lint` | 0 | 0 warnings, 0 errors (49 files) |
| Contracts typecheck | `pnpm --filter @bar/contracts typecheck` | 0 | passed |
| Contracts unit | `pnpm --filter @bar/contracts test` | 0 | 19 files, 180 tests passed |
| Backend lint | `pnpm --filter @bar/backend lint` | 0 | 0 warnings, 0 errors (532 files); `class files OK` |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | passed |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 74 files, 391 tests passed |
| Backend e2e (full) | `PGDATABASE_TEST=bar_test_090 REDIS_URL=redis://127.0.0.1:6380 pnpm --filter @bar/backend test:e2e` | 0 | 52 files, 373 tests passed (isolated DB + temporary Redis on 6380 to avoid colliding with concurrent BRIEF-091 e2e run) |
| Backend e2e (post-refactor `7c10848`) | `test/stock-availability.e2e-spec.ts` `test/stock-override.e2e-spec.ts` `test/menu.e2e-spec.ts` `test/menu-sold-out.e2e-spec.ts` `test/order.e2e-spec.ts` `test/customer-order.e2e-spec.ts` | 0 | 6 files, 54 tests passed |
| OpenAPI check | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` matches export |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | passed (`next typegen && tsc --noEmit`) |
| Frontend unit | `pnpm --filter @bar/frontend test` | 0 | 79 files, 371 tests passed |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | passed |
| Acceptance lock | `bash scripts/field-kit/check-lock.sh` | 0 | `lock: pass — BRIEF-090 locked at 019099e (7 files incl. runner config)` |

No `--no-verify` used.

## Acceptance lock
Lock commit `019099e` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48743914888 — red output (assertions only, zero compile/import errors; 20 failed | 1 passed — the sole pre-existing pass is AC-2 regression check for untracked/archived/no-recipe items):
```text
FAIL  test/stock-availability.e2e-spec.ts (12 failed | 1 passed)
  AC-1, AC-3..AC-11, AC-18, AC-19 failed on missing out_of_stock / blockedBy / 409 / socket events / reason
FAIL  test/stock-override.e2e-spec.ts (8 failed | 0 passed)
  AC-12..AC-17 failed on 404 Cannot POST /api/inventory/overrides (expected 200 / message ไม่พบเมนู)
Test Files  2 failed (2)
     Tests  20 failed | 1 passed (21)
```

## Owner approvals
none

## Pre-handoff review
`subagent · pro · 3 Must fixed · 3 Suggest open · 2026-12-11`
- Initial pass found 3 `Must` (`NEST-11` inline return object in `StockOverrideService.create`; `NEST-19` 4-param private helpers and boolean flag param in `MenuCatalogService`) and 4 `Suggest`.
- Fixed all 3 `Must` plus 1 `Suggest` (`allOut` → `isAllOut`) in commit `7c10848`; re-review confirmed 0 `Must` remain.

## Brief check
`pass · 2026-12-11` (execute §1b) — `scripts/field-kit/check-brief.sh` passed with 0 vague words; BR-1…BR-10 walk found 0 gaps (Rev 3 unchanged). Gate baseline on `main` (`2fd5c4a`): green (contracts 18/174, backend unit 70/365, backend e2e 49/346, openapi:check, frontend 79/371, mobile typecheck). Merged `origin/main` (`a9a1f23`, BRIEF-089) cleanly before final gates.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split & helper names | Added `IStockItemEditOutcome` in `inventory/domain/stock-item.types.ts`, `OrderableBuildInput` / `OrderableVariantInput` in `menu/application/menu-catalog.types.ts`, and private `toThousandths` in `order/application/stock-events.publisher.ts` | Inside the §4 folders to satisfy `NEST-18` (types only in `.types.ts`), `NEST-19` (≤ 3 params), and avoid cross-module domain utility imports; `InventoryModule` exports only `StockDeductionService` and `StockAvailabilityService`. |

## Questions the brief did not answer
none

## Read beyond the Read list
- `app/backend/test/test-database.ts`, `test/global-setup.ts`, `test/set-auth-env.ts` — to isolate e2e runs (`PGDATABASE_TEST=bar_test_090` + dedicated Redis port 6380) while BRIEF-089/091 ran concurrently in other worktrees.

## Run proof
Ran against Docker Compose `postgres` + `redis` on a fresh throwaway database (`bar_proof_090`, dropped on exit) with all 22 migrations applied (`migration:run`), `seed:venue`, `seed:menu`, and live NestJS dev server (`DEMO_LOGIN_ENABLED=true PGDATABASE=bar_proof_090 PORT=3011 pnpm start:dev`):
```text
=== HEALTH ===
HTTP/1.1 200 OK
Date: Fri, 11 Dec 2026 08:50:28 GMT
{"status":200,"code":"","message":"success","data":{"status":"ok","db":"up"}}

=== ORDER 1 (Jameson 45 -> 0) ===
201

=== GET /api/menu/items/:id ===
HTTP/1.1 200 OK
Date: Fri, 11 Dec 2026 08:50:29 GMT
{
  "availableNow": false,
  "reason": "out_of_stock",
  "blockedBy": [
    {
      "inventoryItemId": "8ee59d97-642b-4836-8e52-3502248b327f",
      "name": "Jameson",
      "containerName": "ขวด",
      "containerSize": "700.000",
      "unit": "ml"
    }
  ]
}

=== ORDER 2 (blocked) ===
{
  "status": 409,
  "code": "ITEM_UNAVAILABLE",
  "details": [
    {
      "variantId": "b3310657-09df-4b96-bd05-24b0145f6a26",
      "reason": "out_of_stock"
    }
  ]
}

=== POST /api/inventory/overrides ===
HTTP/1.1 200 OK
Date: Fri, 11 Dec 2026 08:50:29 GMT
{
  "menuItemId": "cddeb2db-49c1-41a4-82a0-2640a390684e",
  "overrides": [
    {
      "id": "39e6ae84-ad99-4f6d-9918-b0d12b774c35",
      "inventoryItemId": "8ee59d97-642b-4836-8e52-3502248b327f",
      "systemQty": "0.000",
      "claimedQty": null,
      "createdAt": "2026-12-11T08:50:29.372Z"
    }
  ]
}

=== ORDER 3 AFTER OVERRIDE ===
201

=== stock_override row ===
0.000||open|

=== API LOGS ===
[Nest] 68092  - 12/11/2026, 3:50:29 PM     LOG [StockDeductionService] stock.deducted {"orderId":"5aef5081-5529-452b-b474-9212f20a146d","itemIds":["8ee59d97-642b-4836-8e52-3502248b327f"],"deltas":["-45.000"]}
[Nest] 68092  - 12/11/2026, 3:50:29 PM     LOG [StockOverrideService] stock.override {"menuItemId":"cddeb2db-49c1-41a4-82a0-2640a390684e","itemIds":["8ee59d97-642b-4836-8e52-3502248b327f"],"staffId":"79fcfbdf-059e-4a7a-a5fc-d34918e30a37","systemQty":["0.000"],"claimedQty":null}
[Nest] 68092  - 12/11/2026, 3:50:29 PM     LOG [StockDeductionService] stock.deducted {"orderId":"d59c18cf-bf3a-4b4c-8aac-e8212b93829b","itemIds":["8ee59d97-642b-4836-8e52-3502248b327f"],"deltas":["-45.000"]}
```
`stock.low` is a socket event only (P-8) and is verified in `test/stock-availability.e2e-spec.ts` (AC-9, AC-11).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `stock-availability.e2e-spec.ts` AC-1 + Run proof `GET /api/menu/items/:id` | n/a (no screen) |
| 2 | ✅ | `stock-availability.e2e-spec.ts` AC-2 | n/a (no screen) |
| 3 | ✅ | `stock-availability.e2e-spec.ts` AC-3 | n/a (no screen) |
| 4 | ✅ | `stock-availability.e2e-spec.ts` AC-4 | n/a (no screen) |
| 5 | ✅ | `stock-availability.e2e-spec.ts` AC-5 | n/a (no screen) |
| 6 | ✅ | `stock-availability.e2e-spec.ts` AC-6 + Run proof Order 2 (409) | n/a (no screen) |
| 7 | ✅ | `stock-availability.e2e-spec.ts` AC-7 (I-1) | n/a (no screen) |
| 8 | ✅ | `stock-availability.e2e-spec.ts` AC-8 | n/a (no screen) |
| 9 | ✅ | `stock-availability.e2e-spec.ts` AC-9 + `stock-events.publisher.spec.ts` | n/a (no screen) |
| 10 | ✅ | `stock-availability.e2e-spec.ts` AC-10 | n/a (no screen) |
| 11 | ✅ | `stock-availability.e2e-spec.ts` AC-11 + `stock-events.publisher.spec.ts` | n/a (no screen) |
| 12 | ✅ | `stock-override.e2e-spec.ts` AC-12 + Run proof `POST /api/inventory/overrides` + Order 3 | n/a (no screen) |
| 13 | ✅ | `stock-override.e2e-spec.ts` AC-13 + `stock-availability.service.spec.ts` | n/a (no screen) |
| 14 | ✅ | `stock-override.e2e-spec.ts` AC-14a, AC-14b, AC-14c + `stock-override.service.spec.ts` | n/a (no screen) |
| 15 | ✅ | `stock-override.e2e-spec.ts` AC-15 | n/a (no screen) |
| 16 | ✅ | `stock-override.e2e-spec.ts` AC-16 + `stock-deduction.service.spec.ts` | n/a (no screen) |
| 17 | ✅ | `stock-override.e2e-spec.ts` AC-17 | n/a (no screen) |
| 18 | ✅ | `stock-availability.e2e-spec.ts` AC-18 | n/a (no screen) |
| 19 | ✅ | `stock-availability.e2e-spec.ts` AC-19 + `stock-item.service.spec.ts` | n/a (no screen) |

## Disclosures
- **Spec vs reality gaps:** none.
- **Compromises:** `OrderService` (10 → 11), `OrderAdjustmentService` (8 → 9), and `SoldOutService` (9 → 10) already exceeded `NEST-71`'s 5-injection limit on `main`; adding `StockEventsPublisher` (P-9) increments each by 1 without restructuring unrelated order services.
- **Callers affected** (TX-6 — all re-tested and green in full unit + e2e runs):
  - `MenuCatalogService.getOrderable` / `listItems` / `getItem` / `setAvailability`: `menu.e2e-spec.ts` (5/5), `menu-write.e2e-spec.ts` (9/9), `menu-sold-out.e2e-spec.ts` (7/7), `customer-order.e2e-spec.ts` (11/11), `customer-ws.e2e-spec.ts`, `order.e2e-spec.ts` (10/10), `menu-catalog.service.spec.ts` (12/12).
  - `StockDeductionService.deductForOrder` / `returnForVoidedLines`: `stock-deduction.e2e-spec.ts` (16/16), `void-comp.e2e-spec.ts`, `order.service.spec.ts` (11/11), `order-adjustment.service.spec.ts` (14/14), `stock-deduction.service.spec.ts` (14/14).
  - `StockItemService.update` / `archive`: `inventory-items.e2e-spec.ts` (11/11), `inventory-recipes.e2e-spec.ts`, `stock-item.service.spec.ts` (12/12).
  - `MenuAvailabilityChangedPayload`: `OrdersBoard.test.tsx`, `useMenuLive.test.ts` (frontend suite 79/79 files, 371/371 tests).
- **Files outside the code map:** `app/backend/src/modules/inventory/domain/stock-item.types.ts` — added `IStockItemEditOutcome` for `StockItemService` `update`/`archive` after-commit notification (P-16, `NEST-18`, within the §10 `inventory/domain/` folder bound).
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:**
  - Updated `docs/features/stock/design.md` *Slices* row ③ status to `built — BRIEF-090`; regenerated `docs/api/openapi.json` (unlocked in §9).
  - Local `.env.example` diff at session start (names only): `app/backend/.env` missing `DEMO_LOGIN_ENABLED`, `EASYSLIP_BASE_URL`, `EXPO_ACCESS_TOKEN`; `app/frontend/.env.local` missing `NEXT_PUBLIC_API_MOCKING`, `NEXT_PUBLIC_DEMO_LOGIN`; root `.env` had 0 missing keys.
  - No new migrations in BRIEF-090.
