# BRIEF-104 — Purchasing: list receipts, mark them paid, cancel a wrong one (purchasing slice ③)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Antigravity) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: purchasing` → [requirements](../features/purchasing/requirements.md) · [design](../features/purchasing/design.md) *Slices* ③ |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | purchasing ② BRIEF-098 — merged (#167, `fb33d66`; `main` now `63bfcfd`) · **Unblocks** purchasing ⑦ (web receipts), reports "unpaid" card, expenses-pnl F③ (cancelled receipts excluded) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: standard / high · audit: strongest / high |
| **Flags** | concurrency/tx (hard: cancel reverses stock + average cost under item locks, blocked by a later receipt, PO back to `sent`; idempotent mark paid / cancel) |

## 1. Goal
The owner sees every receipt (all · unpaid · overdue, by date), marks an unpaid one as paid, and cancels a receipt saved by mistake. Cancelling takes the received stock back out, restores the average cost where it can, and puts the PO back to `sent`. A cancel is refused while a later receipt holds the same item (then a stock adjustment is the fix). Requirements: R4 · decisions D2, PS2, PS3 · I-1.

## 2. Scope
**In:**
- `GET /purchasing/receipts` (P-6), `POST /purchasing/receipts/:id/mark-paid` (P-7), `POST /purchasing/receipts/:id/cancel` (P-8, P-9).
- Stock port `StockReceiveService.reverseReceive()` (P-4) in `modules/inventory`.
- Contracts: `cancelledAt` on `ReceiptSchema`, list query / list / mark-paid DTOs, error `RECEIPT_CANCEL_BLOCKED`.

**Out:**
- Web screens → ⑦. Owner dashboard "unpaid" card → reports-dashboard (reads `GET /purchasing/receipts?paid=false`). P&L → expenses-pnl.
- Reopening restock requests on cancel (Field, triage Q3: they stay `fulfilled`).
- Deleting the receipt photo on cancel (the receipt keeps its record and photo).
- Any schema change.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | `GET /api/purchasing/receipts` with 5 receipts (P-14 fixture): 2 paid, 2 unpaid (one overdue), 1 cancelled | newest first (`receivedAt`, then `id`), all 5, each with `cancelledAt`; `counts` = `{ all: 5, unpaid: 2, overdue: 1 }` on every call · `?paid=false` → the 2 unpaid · `?paid=true` → the 2 paid · `?from=…&to=…` → only receipts whose Bangkok receive date is in range · `?limit=2` + `cursor` → pages with no duplicates, last page `nextCursor null` |
| 2 | List with `from` after `to`, a bad date, `limit` 0 or 101, an unknown `cursor` | 400 `VALIDATION_ERROR` |
| 3 | `POST …/mark-paid` `{}` on an unpaid receipt · `{ paidAt }` with a past time · again on the same receipt · `paidAt` in the future · on a cancelled receipt · unknown id | 200 `paid true`, `paidAt` ≈ now, `paymentMethod` and `dueDate` unchanged · 200 with that `paidAt` · 200, body unchanged (first `paidAt` kept) · 400 `VALIDATION_ERROR` · 409 `CONFLICT` · 404 `NOT_FOUND` |
| 4 | `POST …/cancel` on the BRIEF-098 AC-1 receipt (Jim Beam 700 → 17500, avg 1.0000 → 1.0137; Lime 0 → 3000, avg null → 0.0500), nothing sold since | 200, `cancelledAt` set; Jim Beam qty `700.000`, avg `0.9993` (P-5 inverse, 4 dp); Lime qty `0.000`, avg `0.0500` kept (q_rest = 0, P-5); one `purchase` row per item with `delta_quantity` = −qty base, `unit_cost_snapshot` = the receipt's, `reason 'receipt_cancel'`, `reference_id` = receipt; `cancelled_by` = caller; PO → `sent`, `sent_at` unchanged; restock rows unchanged |
| 5 | Same as AC 4 but 17 000 ml of Jim Beam were used since (SQL `quantity_on_hand` 500) | 200; qty `-16300.000`; avg unchanged (`1.0137`, q_rest ≤ 0); a variant using Jim Beam (auto-86) is `out_of_stock` afterwards (`GET /api/menu/items`) |
| 6 | A later non-cancelled receipt holds one of the receipt's items | 409 `RECEIPT_CANCEL_BLOCKED`, nothing changed; after cancelling the later one first, the earlier cancel → 200 |
| 7 | Cancel a cash-buy receipt with only expense lines | 200, `cancelledAt` set, no ledger row, no stock change |
| 8 | Cancel twice in sequence · twice at once (`Promise.all`) · mark-paid twice at once · cancel + mark-paid at once | identical 200 bodies; exactly one reversal row per item; quantities moved once · identical bodies · cancel 200, mark-paid 200 or 409 `CONFLICT`, never 500 |
| 9 | A cancel and a new cash buy of the same item at the same time (10 rounds, a fresh earlier receipt each round) | no 500; each round either cancel 200 + new 201 (qty = start − q_old_receipt + q_new) or the new receipt committed first and the cancel answered 409 `RECEIPT_CANCEL_BLOCKED` (qty = start + q_new) |
| 10 | A Staff session (an Owner exists) calls the 3 routes | 403 `FORBIDDEN` |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/purchasing.ts` · `purchasing.test.ts` | `ReceiptSchema.cancelledAt` (`:266-286`); `ReceiptListQuerySchema`, `ReceiptListSchema`, `MarkReceiptPaidSchema` (P-6, P-7) |
| `app/packages/contracts/src/schemas/errors.ts` | + `RECEIPT_CANCEL_BLOCKED` (after `BOT_CHECK_FAILED`) |
| `app/backend/src/modules/inventory/domain/average-cost.ts` (+ `.spec.ts`) | `reverseWeightedAverageCost` (P-5) |
| `app/backend/src/modules/inventory/domain/ports/stock-ledger.repository.port.ts` · `infrastructure/persistence/stock-ledger.typeorm-repository.ts` | `purchaseRowsFor(receiptId)` — `tx_type 'purchase'`, `reference_type 'stock_receipt'`, `delta > 0` |
| `app/backend/src/modules/inventory/application/stock-receive.service.ts` (+ spec) | `reverseReceive(input)` (P-4) |
| `app/backend/src/modules/inventory/domain/stock-ledger.types.ts` | `IStockReverseInput` |
| `app/backend/src/modules/purchasing/domain/receipt.types.ts` · `receipt.errors.ts` | `cancelledAt` on `IReceiptView`, list types, cancel result · `InvalidReceiptCursorError` (unknown cursor → 400, as `InvalidPoCursorError`) |
| `app/backend/src/modules/purchasing/domain/ports/receipt.repository.port.ts` · `receipt.query.port.ts` (new) | write side: `lockById` (header row only, no join — `FOR UPDATE` rejects joins; callers re-read with `findById`), `savePaid`, `saveCancelled`, `hasLaterActiveFor` · read side: `listPage`, `findLinesByReceiptIds` (one query per page, NEST-53), `counts` (P-6) |
| `app/backend/src/modules/purchasing/infrastructure/persistence/receipt.typeorm-repository.ts` · `receipt.sql.ts` · `receipt.typeorm-query.ts` (new) (+ specs) | persistence; header select gains `cancelled_at` |
| `app/backend/src/modules/purchasing/application/receipt-admin.service.ts` · `receipt-canceller.service.ts` (new) (+ specs) | list + mark paid + cancel orchestration (P-10) · cancel transaction (P-9) |
| `app/backend/src/modules/purchasing/infrastructure/http/receipts.controller.ts` · `purchasing.module.ts` | 3 routes (after `:42`); providers |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | `{ provide: ReceiptAdminService, useValue: {} }` (after `:186`); regenerate |
| `app/backend/test/purchasing-receipts-admin.e2e-spec.ts` (new) | AC 1–10 |
| `docs/features/purchasing/design.md` | last step: *Slices* row ③ status only |

**Callers affected (TX-6):** `IReceiptView` gains `cancelledAt` → `ReceiptService` / `ReceiptsController.toResponse` (create + replay responses carry `cancelledAt null`) · `StockReceiveService` (+1 method) · every spec fake of `IStockLedgerRepository` gets `purchaseRowsFor` (`stock-availability`, `stock-count`, `stock-deduction`, `container-undo`, `stock-adjustment`, `stock-receive`, `order-adjustment`, `receipt.service`, `receipt-recorder` specs) and every `IReceiptRepository` fake the new methods; `IReceiptView` data fixtures gain `cancelledAt: null` (`receipt.service.spec.ts`, `receipt-recorder.service.spec.ts`, contracts `purchasing.test.ts:158`). e2e that must stay green unchanged: `purchasing-receipts`, `purchasing-receipt-photo`, `purchasing-orders`, `stock-*`.

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/purchasing/requirements.md` | R4 · I-1 | payment status, stock only through receipts |
| `docs/features/purchasing/design.md` | *Decisions* D2, X4, PS2, PS3 · *Contracts* P1 `stock_receipt` · P2 *Receipts* `GET`, `mark-paid`, `cancel`, *Errors* `RECEIPT_CANCEL_BLOCKED` · *Rules* · *Slices* ③ | what to build against |
| `docs/features/purchasing/ui.md` | *Action table* rows `receipts list`, `mark paid`, `cancel receipt` · *Design gaps* PG4 · *Behaviour decisions* bullet 5 | filters, idempotency, cancelled row stays visible |
| `docs/briefs/BRIEF-098-purchasing-receive.md` | P-4, P-4a, P-9, P-17 | the receive path this reverses |
| `docs/rules/backend.md` | NEST-11, NEST-44, NEST-46, NEST-50, NEST-55, NEST-70, NEST-71 | |
| `docs/rules/audit.md` | §3 TX-1…TX-6 | |

## 5. Gates
```bash
pnpm install
pnpm --filter @bar/contracts build
```
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/mobile typecheck
```
No dev backend during `test:e2e`; don't run it while another worktree's e2e is running (shared Redis DB 0 — BRIEF-098 handoff). Before S: `git fetch && git merge origin/main`, keep both sides of appends, rerun `openapi:export`.

## 6. Acceptance test plan  *(e2e)*
One spec, `app/backend/test/purchasing-receipts-admin.e2e-spec.ts`, written at Step 0, red, committed `test(BRIEF-104): acceptance (red)`, pushed. Setup as `purchasing-receipts.e2e-spec.ts` (Owner first, venue after `clearStaffAndVenue`, P-14 items by SQL). Receipts are created through `POST /api/purchasing/receipts` (② route) except where a row says SQL.

| AC | Given | When | Then |
|---|---|---|---|
| 1 | 5 **expense-only cash buys** via the ② route (one line each, `description 'ค่าน้ำแข็ง n'`, no items, so no stock and no cancel blocking): R1 `paid true` · R2 `paid true` · R3 `paid false`, `dueDate` = Bangkok tomorrow · R4 `paid false`, `dueDate` = Bangkok yesterday · R5 `paid false`, `dueDate` = Bangkok tomorrow. Then SQL `UPDATE stock_receipt SET received_at` = R1 `2026-12-01T03:00:00Z` · R2 `2026-12-01T16:59:00Z` (Bangkok 23:59, 1 Dec) · R3 `2026-12-01T17:00:00Z` (Bangkok 00:00, 2 Dec) · R4 `2026-12-03T05:00:00Z` · R5 `2026-12-03T06:00:00Z`. **Then** cancel R5 through `…/cancel`. | no filter · `?paid=false` · `?paid=true` · `?from=2026-12-01&to=2026-12-01` · `?from=2026-12-02&to=2026-12-02` · `?limit=2` then the cursor twice | `[R5,R4,R3,R2,R1]` (R5 `cancelledAt` set) · `[R4,R3]` · `[R2,R1]` · `[R2,R1]` · `[R3]` · `[R5,R4]` → `[R3,R2]` → `[R1]` + `nextCursor null`; `counts` `{ all: 5, unpaid: 2, overdue: 1 }` on every call |
| 2 | — | `?from=2026-12-10&to=2026-12-09` · `?from=2026-13-01` · `?limit=0` · `?limit=101` · `?cursor=<random uuid>` | 400 ×5 |
| 3 | unpaid receipt R1, unpaid R2, cancelled R3 | the 6 calls of AC 3 | as AC 3 |
| 4 | P-14 items, PO Jim Beam 2 + Lime 3 received as BRIEF-098 AC 1 | cancel | as AC 4; `SELECT` on `inventory_item`, `inventory_transaction`, `stock_receipt`, `purchase_order`, `restock_request` |
| 5 | as 4, then `UPDATE inventory_item SET quantity_on_hand = 500` (Jim Beam); `seedMenu(dataSource)`; `INSERT INTO menu_variant_ingredient (menu_item_variant_id, inventory_item_id, quantity_used)` = (variant `ลีโอขวด`, Jim Beam, `'45.000'`) as `purchasing-receipts.e2e-spec.ts:735` | cancel | as AC 5; `GET /api/menu/items` → `ลีโอขวด` `unavailableReason 'out_of_stock'` (as `:756`) |
| 6 | cash buy A (Jim Beam 1), then cash buy B (Jim Beam 1) | cancel A · cancel B · cancel A | 409 `RECEIPT_CANCEL_BLOCKED` (rows unchanged) · 200 · 200 |
| 7 | cash buy with one expense line | cancel | as AC 7 |
| 8 | receipt with Jim Beam | cancel ×2 in sequence on one · `Promise.all` ×2 on another | as AC 8; one `receipt.cancelled` log per receipt |
| 8 | unpaid receipts R4, R5 | `Promise.all` ×2 mark-paid on R4 · `Promise.all([cancel R5, mark-paid R5])` | identical 200 bodies · cancel 200; mark-paid 200 (ran first) or 409 `CONFLICT`; never 500 |
| 9 | each round: cash buy A (Jim Beam 1) | `Promise.all([cancel A, cash buy B (Jim Beam 1)])` | as AC 9 |
| 10 | Owner exists; Staff session | the 3 routes | 403 ×3 |

## 7. Run proof  *(runproof)*
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
(cd app/backend && pnpm migration:run && pnpm seed:venue)
(cd app/backend && pnpm start:dev > /tmp/api.log 2>&1 &)
until curl -sf localhost:3011/api/health > /dev/null; do sleep 2; done
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
ITEM=$(curl -s -b /tmp/j -H 'content-type: application/json' -H "Idempotency-Key: $(node -e 'console.log(crypto.randomUUID())')" -d '{"name":"Jim Beam RC","category":"A","unit":"ml","containerName":"ขวด","containerSize":"700","lowStockThreshold":"1400","auto86Enabled":true,"purchaseUnit":"ลัง","unitsPerPurchase":"12","openingQty":"700","openingUnitCost":"1.0000"}' localhost:3011/api/inventory/items | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.id')
R=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"clientKey\":\"$(node -e 'console.log(crypto.randomUUID())')\",\"source\":\"cash_buy\",\"poId\":null,\"supplierId\":null,\"lines\":[{\"inventoryItemId\":\"$ITEM\",\"description\":null,\"qtyPurchaseUnits\":\"2\",\"lineTotal\":\"17040.00\"}],\"paymentMethod\":\"transfer\",\"paid\":false,\"dueDate\":\"2026-12-31\",\"photoKey\":null}" localhost:3011/api/purchasing/receipts | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.id')
curl -s -b /tmp/j 'localhost:3011/api/purchasing/receipts?paid=false'
curl -s -b /tmp/j -X POST -H 'content-type: application/json' -d '{}' "localhost:3011/api/purchasing/receipts/$R/mark-paid"
curl -s -b /tmp/j -X POST "localhost:3011/api/purchasing/receipts/$R/cancel"
curl -s -b /tmp/j -X POST "localhost:3011/api/purchasing/receipts/$R/cancel"
curl -s -b /tmp/j "localhost:3011/api/inventory/items?q=RC"
grep 'receipt.cancelled' /tmp/api.log
pkill -f 'nest start'
lsof -ti tcp:3011 | xargs kill
```
| Command | Expected |
|---|---|
| list `paid=false` | the receipt, `counts.unpaid ≥ 1` |
| mark-paid | 200, `paid true`, `paidAt` set |
| cancel ×2 | 200, `cancelledAt` set · same body |
| item | `quantityOnHand '700.000'`, `averageCost '0.9993'` |
| log | one `receipt.cancelled` line `{ receiptId, lineCount }` |

Proof rows are removed afterwards.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/api/openapi.json` (regenerated) · `docs/features/purchasing/design.md` *Slices* ③ status only. No locked e2e edited, no schema change.
- **Pre-decided:**
  - **P-1** Module boundary as BRIEF-098 P-1: purchasing never writes `inventory_item` / `inventory_transaction`; the reversal runs in `StockReceiveService.reverseReceive`. Restock requests are not touched (Field triage Q3). — Source: design *Stock port used* (`reverseReceive(receiptId)`).
  - **P-2** Reversal ledger rows: `tx_type 'purchase'`, `delta_quantity` = −(the receipt's row delta), `unit_cost_snapshot` = the receipt's row snapshot, `reason 'receipt_cancel'`, `notes null`, `reference_type 'stock_receipt'`, `reference_id` = receipt id, `created_by` = actor. — Source: Field, in session (triage Q2), 2026-12-12.
  - **P-3** `purchaseRowsFor(receiptId)` returns the receipt's original rows only (`delta_quantity > 0`), one per item (② writes one per A/B line). — Source: BRIEF-098 P-4 step 3.
  - **P-4** `StockReceiveService.reverseReceive(input: { receiptId, actorId }): Promise<StockChange>` — joins the caller's transaction:
    1. `purchaseRowsFor(receiptId)` → none → return an empty change;
    2. `lockItems` (id order; usually already held, P-9 step 3);
    3. per item, the new average from the `lockItems` rows' `quantity_on_hand` and `average_cost` (as `stock-receive.service.ts:62` `buildAverageUpdates`), before step 4 changes them (P-5);
    4. `applyStockMoves(reversal entries)` (P-2; crossings + L3 handled there, `stock-deduction.service.ts:64-68`);
    5. `saveAverageCost(updates)` for items whose average changes;
    6. return the change.
  - **P-5** Inverse average (`average-cost.ts`, exact BigInt, half-up 4 dp): `q_rest = q_now − q_in`; when `q_rest > 0` and `avg_now` not null → `(q_now × avg_now − q_in × c_in) / q_rest`; when that numerator is ≥ 0 (sign decided **before** rounding; BigInt `/` truncates toward zero) the rounded result is saved. Otherwise (`q_rest ≤ 0`, `avg_now` null, or a negative result) the current `average_cost` is kept. `c_in` = the row's `unit_cost_snapshot`. Rounding means the restored value can differ from the pre-receipt one in the last digit (AC 4: 1.0000 → 0.9993 because 1.0137 was stored rounded) — accepted. — Source: design D2 "inverse formula" · Field, in session (triage Q1 "Keep current average"), 2026-12-12.
  - **P-6** `GET /purchasing/receipts` (`purchasing:manage`): query `paid?` (`'true'|'false'`), `from?` / `to?` (`YYYY-MM-DD`, inclusive, on the receive date in `Asia/Bangkok`; `from > to` → 400), `cursor?` (uuid of the last receipt of the previous page; unknown → 400, as ① P-10), `limit?` 1–100 default 50. Without `paid`, cancelled receipts are listed (PG4: the row stays, with its badge); with `paid=true|false`, cancelled ones are excluded. Order `received_at DESC, id DESC`, fetch `limit + 1`. Response `{ items: Receipt[], nextCursor, counts: { all, unpaid, overdue } }` — counts over all receipts, ignoring every filter and the cursor: `all` = every receipt, `unpaid` = `paid false AND cancelled_at IS NULL`, `overdue` = unpaid AND `due_date` < today in `Asia/Bangkok`. Each item carries `photoUrl` signed outside any transaction (BRIEF-098 P-11 step 4) and its lines (one query for the page's lines, NEST-53). — Source: design P2 · ui.md `receipts list` row + *Standard questions* (filters with counts) · NEST-44.
  - **P-7** `POST /purchasing/receipts/:id/mark-paid` body `MarkReceiptPaidSchema` `{ paidAt?: ISO datetime }` (default now). One `@Transactional()`: lock the receipt `FOR UPDATE` → unknown → 404 · cancelled → 409 `CONFLICT` "ใบรับนี้ยกเลิกแล้ว" · already paid → 200, nothing written (first `paidAt` kept) · `paidAt` later than now → 400 · else `paid = true`, `paid_at = paidAt`, `save()`. `payment_method` and `due_date` never change (PS2). — Source: design PS2 · ui.md `mark paid` row (idempotent).
  - **P-8** `POST /purchasing/receipts/:id/cancel` (no body) → 200 `Receipt`. A cancelled receipt answers 200 with its stored body (idempotent per receipt). — Source: ui.md `cancel receipt` row.
  - **P-9** Cancel transaction (`ReceiptCanceller.cancel`, one `@Transactional()`, private step methods), lock order **PO → receipt → items** (receive is PO → items; count is advisory → count → items — no cycle):
    1. read the receipt unlocked to learn `po_id` → unknown → 404;
    2. lock the PO `FOR UPDATE` when `po_id` is set (① `lockById`);
    3. lock the receipt `FOR UPDATE` → already cancelled → return it (P-8); then `StockReceiveService.lockItems(its item ids, A/B/C)`;
    4. `hasLaterActiveFor(receiptId, itemIds)`, compared in SQL against the row's own time (no JS `Date` passed in — a SQL-set `received_at` keeps microseconds): any receipt with `r.id <> $1 AND r.cancelled_at IS NULL AND r.received_at >= (SELECT received_at FROM stock_receipt WHERE id = $1)` holding any of these items (A/B and C — D2 wording, accepted) → a tie blocks too → 409 `RECEIPT_CANCEL_BLOCKED` "มีใบรับที่ใหม่กว่าใช้รายการนี้แล้ว — ใช้การปรับสต็อกแทน";
    5. `stockReceive.reverseReceive({ receiptId, actorId })`;
    6. `cancelled_at = now`, `cancelled_by = actor`, `save()`;
    7. PO (when set): `saveStatus(poId, 'sent', <the locked PO's own sentAt>)` — `sent_at` unchanged. A PO can hold at most one active receipt (a receive needs `draft`/`sent`, `receipt-recorder.service.ts:98`, and leaves it `received`/`closed_short`), so PS3's "other active receipt" branch cannot occur and is not built;
    8. re-read (`findById`) and return `{ receipt, change, replayed: false, lineCount }` (step 3's early return: `replayed: true`, empty change).
    — Source: design D2, PS3 · audit TX-1, TX-2.
  - **P-10** `ReceiptAdminService` (public `list`, `markPaid`, `cancel`), outside transactions. `ReceiptCanceller.cancel` returns `{ receipt, change, replayed: boolean, lineCount }` (`lineCount` = the receipt's line count); only when `replayed` is false, after commit → `StockAvailabilityService.notifyStockChanged(change)` in try/catch (warn `receipt.notify_failed`), log `receipt.cancelled {receiptId, lineCount}` once (not on an idempotent repeat); responses signed via `ReceiptPhotoService.signReadUrl`. Injections: `IReceiptRepository`, `IReceiptQuery`, `ReceiptCanceller`, `ReceiptPhotoService`, `StockAvailabilityService` (5, NEST-71). `ReceiptCanceller`: `IReceiptRepository`, `IPurchaseOrderRepository`, `StockReceiveService` (3). `receipt.service.ts` / `receipt-recorder.service.ts` are not extended. — Source: NEST-55, NEST-70, NEST-71 · BRIEF-098 P-11.
  - **P-11** Contracts: `ReceiptSchema` + `cancelledAt: IsoDateTimeSchema.nullable()`; `ReceiptListQuerySchema` (P-6; `paid` as `z.enum(['true','false'])`), `ReceiptListSchema`, `MarkReceiptPaidSchema`; `RECEIPT_CANCEL_BLOCKED` in `ErrorCodeSchema`. — Source: design P1 (`cancelled_at`), P2 *Errors*.
  - **P-12** Route order in the controller: `GET /purchasing/receipts` and the two `:id` sub-routes; `requireUuid` → 404; all `@RequirePermissions('purchasing:manage')`; `@HttpCode(OK)` on both POSTs. — Source: ① / ② controllers.
  - **P-13** Overdue "today" = `(NOW() AT TIME ZONE 'Asia/Bangkok')::date` in SQL (the app has no venue time zone column; DR-013 business day is for orders, not payments). — Source: ui.md `receipts list` row ("unpaid + `due_date` before today").
  - **P-14** Fixtures: BRIEF-098 P-17 items (`Jim Beam`, `Lime`, `Soda`) by SQL; AC 4 numbers: Jim Beam `q_now` 17500, `avg_now` 1.0137, `q_in` 16800, `c_in` 1.0143 → (17739.75 − 17040.24) / 700 = 0.99930 → `0.9993`; Lime `q_rest` 0 → keep `0.0500`. The executor re-computes each in `average-cost.spec.ts` first.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent, only this brief and the repo, 2026-12-12, Rev 1). Every cited anchor resolves (`purchasing.ts:266-286`, `errors.ts:56`, `stock-deduction.service.ts:64-68`, `receipts.controller.ts:26,42`, `create-openapi-document.ts:186`, `schema.sql` `cancelled_at` / `cancelled_by` + `idx_receipt_unpaid`); ② purchase rows carry `reference_type 'stock_receipt'`, `delta > 0`, snapshot set, one per item; negative stock is allowed everywhere (`schema.sql:353`, availability `<= 0`); no route clash; no global-count test.

| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | new admin e2e | `seedMenu`, `variantByName`, recipe insert (`purchasing-receipts.e2e-spec.ts:10,735`) ✓; past `dueDate` allowed by the route ✓ | AC 1 fixture unnamed → **§6 row 1 names R1–R5, `received_at` values incl. Bangkok midnight, from/to pairs, cancel after the UPDATE** · AC 5 recipe → **exact insert + `unavailableReason`** |
| 1 | contracts | `PurchaseOrderListQuerySchema` template ✓; adding an error code is safe (`payments.test.ts:21` `arrayContaining`) ✓ | `ReceiptSchema` fixture `purchasing.test.ts:158` needs `cancelledAt` → **listed in *Callers affected*** |
| 2 | inventory | `lockItems` returns qty + average ✓; `ILedgerRow` has what P-3 needs ✓ | negative sign before/after rounding → **P-5: numerator sign before rounding** · which values → **P-4 step 3 names the `lockItems` rows** |
| 3 | purchasing persistence | PO `lockById` ✓ | receipt `lockById` with the joined SELECT → **header row only, re-read with `findById`** · cursor error + page lines → **`receipt.errors.ts`, `findLinesByReceiptIds` in §4** |
| 4 | canceller + admin service | `signReadUrl` ✓, `notifyStockChanged` ✓, injections 5 / 3 ✓ | `saveStatus` needs `sentAt` → **P-9 step 7 passes the locked PO's own** · repeat detection → **`{ receipt, change, replayed, lineCount }`** · dead "other active receipt" branch → **dropped: a PO holds at most one active receipt** |
| 5 | controller, module, openapi | `requireUuid` ✓ | none |
| 6 | gates, proof, `design.md:148` | scripts ✓, cash buy needs no S3 ✓ | none |

**BR-10 risk** (second fresh agent, strongest, 2026-12-12). Covered: lock order (no cycle with receive, cash buy, orders, open, count), TX-1, TX-3 n/a, TX-4, TX-5a, TX-6, archived item reversal, negative `q_now`, overdue time zone. Closed: **TX-2a** self-match + millisecond truncation in the later-receipt check → **P-9 step 4 compares in SQL, excludes itself, a tie blocks** · **TX-5b** repeat cancel could notify / log twice → **P-10 `replayed`** · concurrent mark-paid / cancel + mark-paid untested → **§6 row 8b**. Accepted: C items block a cancel too (D2 wording); `received_at` uses each task's clock (BRIEF-098 code, out of scope).

`Reviewed: subagent · standard · BR gaps 11 closed · 2026-12-12` · `BR-10 risk: subagent · strongest · 3 closed`

**Builder's choice**
| Item | Bound |
|---|---|
| File split, helper names, list SQL vs query builder | inside §4 files; every file ≤ 300 lines (NEST-70) |
| `receipt.cancelled` log shape | Nest `Logger`, `receipt.cancelled {json}` as `receipt.saved` |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts exist | as BRIEF-098 §5 (`backend/package.json:14,30,34`) | pass |
| B | Depends-on merged · no overlap in flight | 098 merged (#167). In flight: BRIEF-102 (stock web + stock-item list read: `stock-items.controller.ts`, `stock-item.service.ts`, permissions guard) — no shared file with §4. BRIEF-103 draft (events). | pass |
| D | Run proof feasible | demo login, cash buy, no S3 needed | pass |
| E | Read list sections exist | design D2/X4/PS2/PS3/*Slices* `:148` · ui.md `:86-88`, PG4, *Behaviour* 5 · BRIEF-098 P-4/P-4a/P-9/P-17 | pass |

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 0 | Write the e2e from §6; red; lock commit; push | red output in handoff |
| 1 | Contracts (P-11) + tests | contracts green |
| 2 | Inventory: `reverseWeightedAverageCost` + spec (P-5, P-14), `purchaseRowsFor`, `reverseReceive` + spec (P-4) | inventory unit green; stock e2e unchanged green |
| 3 | Purchasing domain + persistence: `cancelledAt` in the view + header SQL, write-side methods, `IReceiptQuery` + list SQL (P-6, P-13), cursor error | unit green |
| 4 | `ReceiptCanceller` (P-9), `ReceiptAdminService` (P-7, P-8, P-10) + specs | unit green |
| 5 | Controller routes (P-12), module, openapi stub, `openapi:export` | admin e2e green; ② e2e unchanged green; `openapi:check` |
| 6 | Gates + run proof; `design.md` *Slices* ③ `built — BRIEF-104` | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). Triage answered by Field in session: keep the current average when the inverse is not safe; reversal = negative `purchase` row; restock rows stay fulfilled. |
| 1 | 2026-12-12 | Dry Run (fresh agent BR-1…9 + BR-10 risk) gaps closed: AC 1 / AC 5 fixtures named, later-receipt check in SQL with tie rule, `replayed` cancel result, PO always back to `sent` (one active receipt max), lock-row and cursor details, callers' fixtures listed. |
| 1 | 2026-12-12 | **Ready** — Field, in session, 2026-12-12 03:10 ("ready and agy as executor"). Executor: Antigravity. |
