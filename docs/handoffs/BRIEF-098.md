# Handoff — BRIEF-098 Purchasing: receive a PO or a cash buy, stock and average cost go up (purchasing slice ②)

| | |
|---|---|
| **Implementer** | kj (Antigravity) · **Brief revision** 4 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-098-purchasing-receive` (worktree `.worktrees/BRIEF-098`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `a934c0e426a0f6cf4d735550fa819bcb346464eb` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48812128756

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint | `pnpm --filter @bar/contracts lint` | 0 | 0 warnings, 0 errors |
| Contracts typecheck | `pnpm --filter @bar/contracts typecheck` | 0 | clean |
| Contracts unit | `pnpm --filter @bar/contracts test` | 0 | 21 files, 246 passed |
| Backend lint | `pnpm --filter @bar/backend lint` | 0 | oxlint 0 warnings, 0 errors (690 files) + `check-class-files.mjs` OK (verified on `70ad848`) |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | clean (verified on `70ad848`) |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 107 files, 571 passed (verified on `70ad848`) |
| Backend e2e (full) | `pnpm --filter @bar/backend test:e2e` | 0 | 64 files, 472 passed (full suite on `b7ad242`, pre-review-fix commit with identical post-merge code) |
| Backend e2e (post-fix) | `pnpm --filter @bar/backend exec vitest run --config ./vitest.config.e2e.ts test/purchasing-receipts.e2e-spec.ts test/purchasing-receipt-photo.e2e-spec.ts test/purchasing-orders.e2e-spec.ts test/purchasing-suppliers.e2e-spec.ts test/route-permissions.e2e-spec.ts test/openapi.e2e-spec.ts` | 0 | 6 files, 37 passed (verified on `70ad848`: 12 receipts + 3 receipt-photo + 10 orders + 5 suppliers + 2 route-permissions + 5 openapi) |
| OpenAPI check | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` up to date (verified on `70ad848`) |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean |
| Frontend unit | `pnpm --filter @bar/frontend test` | 0 | 79 files, 371 passed |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean |
| Lock guard | `bash scripts/field-kit/check-lock.sh` | 0 | `lock: pass — BRIEF-098 locked at d4e5641 (7 files incl. runner config)` |
| Decisions guard | `bash scripts/field-kit/check-decisions.sh` | 0 | `decisions: pass` (`DR-050` with `Approved-by: Field (decision)`) |

No `--no-verify` used.

## Acceptance lock
Lock commit `d4e564172330a3c6465d9e6bede98f4167c1ac6c` (`d4e5641`, pushed right after Step 0; untouched) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48802543626 — red output (15/15 assertion failures, zero import/compile errors):
```text
FAIL  test/purchasing-receipts.e2e-spec.ts (12 tests | 12 failed)
  × AC 1 ... expected 404 to be 201
  × AC 2 ... expected 404 to be 201
  × AC 3 ... expected 404 to be 201
  × AC 4 ... expected 404 to be 201
  × AC 5 ... expected 404 to be 201
  × AC 6 ... expected 404 to be 201
  × AC 7 ... expected 404 to be 400
  × AC 8 ... expected 404 to be 409
  × AC 9(a)(b)(c) ... expected 404 to be 201
  × AC 10 ... expected [ 404, 404 ] to deeply equal [ 201, 409 ]
  × AC 11 ... expected 404 to be 201
  × AC 13 ... expected 404 to be 403
FAIL  test/purchasing-receipt-photo.e2e-spec.ts (3 tests | 3 failed)
  × AC 12 ... expected 404 to be 200
  × AC 9(d) ... expected 404 to be 200
  × AC 9(d) TX-3 unique index ... expected 404 to be 200
```

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (decision)` + `Approved-by: Field (session)` | `0fcf3f0` | `docs/decisions/DR-050-receipt-payment-method-schema-name.md` (Option A: `ReceiptPaymentMethodSchema` / `ReceiptPaymentMethod`) and `docs/briefs/BRIEF-098-purchasing-receive.md` (Rev 4 update). Local unpushed `dd7ce92` was reworded to `0fcf3f0` with Field's explicit session OK to add `Approved-by: Field (session)` alongside `(decision)` so `check-lock.sh` passes; replayed descendants cleanly with `git diff 3bf26ce 70ad848` empty, lock commit `d4e5641` untouched, no force-push. | 2026-12-11 |

## Pre-handoff review
`subagent · pro · 5 Must fixed · 0 Suggest open · 2026-12-11`

Review findings resolved before S:
1. Must (`check-lock.sh`): added `Approved-by: Field (session)` to `0fcf3f0` with Field's OK (zero tree diff vs `3bf26ce`).
2. Must (P-10 rule 13 / CORE-02): changed `receipt.service.ts` photo presence check from truthy to `photoKey === null` so `photoKey: ""` validates and returns 400 instead of silently skipping photo attach (unit test added).
3. Must (CORE-01/03): replaced `as unknown as` sibling mocks in `receipt.service.spec.ts` with real `ReceiptPhotoService`, `ReceiptRecorder`, and `StockAvailabilityService` backed by fake ports + `FakeStorage`.
4. Must (CORE-01/03): replaced `as unknown as StockReceiveService` and `!` in `receipt-recorder.service.spec.ts` with real `StockReceiveService` and guarded lookups.
5. Must (CORE-01): replaced `as unknown as TransactionHost` in `receipt.typeorm-repository.spec.ts` with `Object.create` + `Object.defineProperty` (zero casts).
6. Suggest (NEST-18): extracted `StoredObject` return type in `receipt-photo.service.ts`.
7. Suggest (NEST-20): renamed `upp` to `perPurchase` in `receipt-math.ts`.
8. Suggest (CODE-3 / P3): disclosed the 5 updated test-fake spec files outside §4 code map under Disclosures below.

## Brief check
`pass · 2026-12-11` (execute §1b) — gaps found: 3 (AC 5 `poId` vs P-6 `po`, P-9 step 1 vs 2b replay order behind PO lock, §4/§6 e2e file placement + `StorageModule`/`Clock`) · sent back to the planner, all 3 closed in brief Rev 3. Gate baseline on `main`: green (`@bar/contracts`, `@bar/backend` lint/typecheck/unit, `@bar/frontend`, `@bar/mobile` green; initial baseline `test:e2e` had 58/59 files pass and 4 transient 401s in `stock-availability.e2e-spec.ts` while a concurrent BRIEF-093 worktree flushed Redis DB 0; re-running `stock-availability.e2e-spec.ts` immediately passed 13/13).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Decimal helper for X3 / X4 | Pure BigInt scaled-integer helpers in `app/backend/src/modules/inventory/domain/average-cost.ts` (4 dp half-up) and `app/backend/src/modules/purchasing/domain/receipt-math.ts` (3 dp / 4 dp / 2 dp half-up + NUMERIC(12,3)/(12,4)/(12,2) cap checks) | Exact arithmetic, zero float, zero new dependencies, unit-tested directly against P-17 fixtures and boundary caps |
| `IReceiptRepository` return shape & mapper placement | `IReceiptRepository.findById` and `findByClientKey` join `supplier.name` and `purchase_order` (`id`, `po_no`, `status`) and load `stock_receipt_line` ordered by `line_no ASC` into `IReceiptRecord` (`receipt.types.ts`); SQL/row mapping isolated in `receipt.sql.ts` | Keeps DB-scale strings intact, satisfies P-6/P-14 inside §4 files, and avoids leaking TypeORM entities out of persistence |
| `receipt.saved` log format | Nest `Logger` in `ReceiptService`: `this.logger.log(\`receipt.saved ${JSON.stringify({ receiptId, source, lineCount, total })}\`)` | Matches `po.sent` in purchasing ① and §7 run proof grep pattern |

## Questions the brief did not answer
- `PaymentMethodSchema` / `PaymentMethod` specified in brief P-6 collided (`TS2308`) with the existing customer bill `PaymentMethodSchema` (`'promptpay' | 'cash'`) exported from `app/packages/contracts/src/schemas/enums.ts:41-42` via `app/packages/contracts/src/index.ts`. Raised `DR-050`, Field approved Option A (`ReceiptPaymentMethodSchema` / `ReceiptPaymentMethod`), and Cowork updated brief to Rev 4.

## Read beyond the Read list
- `app/packages/contracts/src/schemas/enums.ts` & `src/index.ts` — diagnosed the `PaymentMethodSchema` barrel collision for `DR-050`.
- `app/backend/test/purchasing-orders.e2e-spec.ts`, `menu-photos.e2e-spec.ts`, `stock-availability.e2e-spec.ts`, `staff-session.ts`, `customer-fixtures.ts` — mirrored e2e app setup, Owner-first seeding, FakeStorage override, and menu seeding helpers.
- `app/backend/src/common/storage/storage.service.ts`, `modules/menu/application/menu-photo.service.ts`, `menu-write.service.ts`, `menu-catalog.service.ts` — mirrored presigned upload, `attach`/`discard`/`release`, and signing-outside-tx patterns.
- `app/backend/src/modules/inventory/application/container-open.service.ts`, `infrastructure/persistence/container-open.sql.ts`, `modules/purchasing/application/purchase-order.service.ts` — mirrored lock → clientKey re-read, 23505 extraction, and `po.sent` log format.
- `app/backend/src/database/migrations/1763700000000-StockCore.ts`, `1763900000000-PurchasingCore.ts` — verified exact column nullability, `stock_receipt_client_key_key` constraint name, and `trg_restock_request_updated_at` trigger.
- `scripts/field-kit/check-lock.sh`, `check-decisions.sh` — verified exact trailer rules enforced by CI.

## Run proof
Ran full §7 sequence against local Docker Postgres + Redis (`docker compose -f infra/docker-compose.yml up -d postgres redis`), `pnpm migration:run` (25 migrations up to date), `pnpm seed:venue` (`venue seeded`), live Nest dev backend on `localhost:3011`, and real S3 bucket `bar-app-dev` (`ap-southeast-1`, credentials from local `app/backend/.env`, never committed):
- `GET /api/health` → `200 {"status":"ok","db":"up"}`
- `POST /api/auth/demo-login` (`{"role":"owner"}`) → `200 {"ok":true}`
- Created item `Jim Beam RP` (`8985688e-bf2b-4f91-adf2-24fafa39c5b4`), supplier `เจริญผล RP` (`eecb905e-83b6-4a4b-81fd-915e29357dc7`), and draft PO `PO-0001` (`be5daf34-c3ac-4a5d-8eb9-352aa65d7963`) → all `201`.
- `POST /api/purchasing/receipts/image-upload-url` (`{"contentType":"image/jpeg"}`) → `200`, `key: "tmp/d448061a-00af-45fd-94fc-c759adc1c34d.jpg"`, `expiresAt: "2026-12-11T15:03:06.193Z"`.
- Uploaded valid JPEG to S3 presigned POST → `204`.
- `POST /api/purchasing/receipts` #1 → `201`: `id: "d0e5592b-94d6-4c1c-8d32-6aef43011db5"`, `source: "po"`, `po: { poNo: "PO-0001", status: "received" }`, `total: "17040.00"`, `lines[0].qtyBaseUnits: "16800.000"`, `lines[0].unitCostBase: "1.0143"`, `photoUrl` presigned on `bar-app-dev.s3.ap-southeast-1.amazonaws.com` (query signature omitted).
- `POST /api/purchasing/receipts` #2 (identical `clientKey`) → `201`: identical JSON body except re-signed `photoUrl` (same S3 object key).
- `GET /api/inventory/items?q=RP` → `quantityOnHand: "17500.000"`, `averageCost: "1.0137"` (matches X4).
- `grep 'receipt.saved' /tmp/api.log` → exactly one line:
  `receipt.saved {"receiptId":"d0e5592b-94d6-4c1c-8d32-6aef43011db5","source":"po","lineCount":1,"total":"17040.00"}`
- Copied S3 key stored in `stock_receipt.photo_key`: `receipts/d0e5592b-94d6-4c1c-8d32-6aef43011db5/374166a1-a9e8-48b5-a296-35ce90389a90.jpg` (tmp key removed).
- Cleaned up proof DB rows (`stock_receipt_line`, `stock_receipt`, `inventory_transaction`, `purchase_order_line`, `purchase_order`, `supplier`, `inventory_item`) and stopped dev server cleanly.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `purchasing-receipts.e2e-spec.ts:114` (`AC 1`) + `average-cost.spec.ts` + `receipt-math.spec.ts` + §7 live run proof | `n/a (no screen)` |
| 2 | ✅ | `purchasing-receipts.e2e-spec.ts:225` (`AC 2`: omitted item → `closed_short`, over-received → `overOrdered: true`) | `n/a (no screen)` |
| 3 | ✅ | `purchasing-receipts.e2e-spec.ts:264` (`AC 3`: `quantity_on_hand <= 0` → `average_cost = unitCostBase`) + `average-cost.spec.ts` | `n/a (no screen)` |
| 4 | ✅ | `purchasing-receipts.e2e-spec.ts:289` (`AC 4`: `pending`/`acknowledged` → `fulfilled` with `updated_by` = caller; other item untouched) | `n/a (no screen)` |
| 5 | ✅ | `purchasing-receipts.e2e-spec.ts:330` (`AC 5`: cash buy A/B + category C + expense line + `supplierId: null`, 2 ledger rows only) | `n/a (no screen)` |
| 6 | ✅ | `purchasing-receipts.e2e-spec.ts:418` (`AC 6`: `paid: false`, `dueDate: '2026-12-31'`, `paidAt: null`) | `n/a (no screen)` |
| 7 | ✅ | `purchasing-receipts.e2e-spec.ts:444` (`AC 7`: P-10 rules 1–12) + `purchasing-receipt-photo.e2e-spec.ts:85` (P-10 rule 13) + `purchasing.test.ts` + `receipt.service.spec.ts` (`photoKey: ""`) | `n/a (no screen)` |
| 8 | ✅ | `purchasing-receipts.e2e-spec.ts:552` (`AC 8`: `received`, `closed_short`, `cancelled` POs → 409 `PO_NOT_OPEN`, nothing written) | `n/a (no screen)` |
| 9 | ✅ | `purchasing-receipts.e2e-spec.ts:581` (`AC 9(a)(b)(c)`) + `purchasing-receipt-photo.e2e-spec.ts:156,195` (`AC 9(d)` cash buy + expense-only TX-3 unique index race) + §7 run proof replay | `n/a (no screen)` |
| 10 | ✅ | `purchasing-receipts.e2e-spec.ts:651` (`AC 10`: 2 keys on same PO → one 201 / one 409; PO + cash buy sharing Jim Beam ×10 → both 201, zero deadlocks) | `n/a (no screen)` |
| 11 | ✅ | `purchasing-receipts.e2e-spec.ts:730` (`AC 11`: auto-86 item lifts on `GET /api/menu/items`; open override keeps `status: 'open'` and sets `cleared_at`) | `n/a (no screen)` |
| 12 | ✅ | `purchasing-receipt-photo.e2e-spec.ts:85` (`AC 12`: presign 200, attach copy `receipts/<id>/<uuid>.jpg`, tmp removed, invalid keys 400) + §7 real S3 upload/copy proof | `n/a (no screen)` |
| 13 | ✅ | `purchasing-receipts.e2e-spec.ts:788` (`AC 13`: Staff session → 403 `FORBIDDEN` on both routes) + `route-permissions.e2e-spec.ts` | `n/a (no screen)` |

## Disclosures
- **Spec vs reality gaps:** Brief P-6 named `PaymentMethodSchema` / `PaymentMethod`, which collided with `app/packages/contracts/src/schemas/enums.ts:41-42` (`'promptpay' | 'cash'`). Resolved through `DR-050` (Approved Option A: `ReceiptPaymentMethodSchema` / `ReceiptPaymentMethod`, brief bumped to Rev 4).
- **Compromises:** none.
- **Callers affected** (TX-6): `StockDeductionService.applyStockMoves` (new caller from `StockReceiveService`; body unchanged), `LedgerTxType` widened with `'purchase'`, `InventoryModule` exports `+ StockReceiveService`. All 9 named caller e2e suites (`stock-open`, `stock-loss-adjust`, `stock-override`, `stock-availability`, `stock-deduction`, `inventory-items`, `stock-count`, `purchasing-orders`, `purchasing-suppliers`) passed unchanged in the full 64-file `test:e2e` run (472/472), and `purchasing-orders` + `purchasing-suppliers` + `route-permissions` + `openapi` were re-verified on `70ad848`.
- **Files outside the code map** (brief §4 / §9):
  - `app/backend/src/modules/inventory/application/stock-availability.service.spec.ts` — added `saveAverageCost()` method stub to existing `FakeLedgerRepository` implementing `IStockLedgerRepository` (required by new port method).
  - `app/backend/src/modules/inventory/application/stock-count.service.spec.ts` — added `saveAverageCost()` to existing `FakeLedger` implementing `IStockLedgerRepository`.
  - `app/backend/src/modules/inventory/application/stock-deduction.service.spec.ts` — added `saveAverageCost()` to existing `FakeLedger` implementing `IStockLedgerRepository`.
  - `app/backend/src/modules/order/application/order-adjustment.service.spec.ts` — added `saveAverageCost()` to existing `FakeLedger` implementing `IStockLedgerRepository`.
  - `app/backend/src/modules/purchasing/application/purchase-order.service.spec.ts` — added `findLines()` to existing `MemoryPoStore` implementing `IPurchaseOrderRepository` (required by new port method).
  - `docs/decisions/DR-050-receipt-payment-method-schema-name.md` — Approved DR raised during Step 1 for `PaymentMethodSchema` export collision.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/purchasing/design.md` (*Slices* row ② → `built — BRIEF-098`) and `docs/api/openapi.json` (regenerated after merging `origin/main` BRIEF-093 #165). No new env keys. No new migrations.
