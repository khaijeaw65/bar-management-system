# BRIEF-098 — Purchasing: receive a PO or a cash buy, stock and average cost go up (purchasing slice ②)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Antigravity) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: purchasing` → [requirements](../features/purchasing/requirements.md) · [design](../features/purchasing/design.md) *Slices* ② |
| **Status** | Ready · **Revision** 4 |
| **Depends on** | purchasing ① BRIEF-091 — merged (#159) · stock ③ BRIEF-090 — merged (#157) · stock ⑤ BRIEF-096 — merged (#164, `main` @ `3c39e84`; its `'count'` is now on `stock-ledger.types.ts:2` — add `'purchase'` beside it) · **Unblocks** purchasing ③ (receipts list / pay / cancel), ⑥ (web receive + cash buy) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high (owner-accepted oversize) |
| **Flags** | concurrency/tx (hard: idempotent `clientKey`, PO + item locks, average cost, PO status) · external integration (hard: receipt photo — S3 head / copy before the transaction, cleanup after) — **owner-accepted oversize** (Field, in session, 2026-12-11 20:30: "One brief, oversize") |

## 1. Goal
The owner receives a delivery against a PO, or records a cash buy ("ซื้อหน้าร้าน") without one. In one save the receipt is stored with its payment status, stock items go up in base units, each item's average cost is recalculated, open restock requests for those items are fulfilled, and the PO closes as `received` or `closed_short`. Expense lines (no item, or a category C item) cost money but move no stock. An optional receipt photo is attached. A stock-driven 86 lifts once an item is back above 0. Requirements: R2, R3, R4 (payment fields only), R5, R6 · Flow steps 4–5 · I-1.

## 2. Scope
**In:**
- `POST /purchasing/receipts` for `source: 'po'` and `source: 'cash_buy'` (P-6 … P-12), idempotent by `clientKey`.
- `POST /purchasing/receipts/image-upload-url`: a presigned POST into `tmp/`, the same as menu photos (P-13).
- Stock port `StockReceiveService.receive()` in `modules/inventory`, exported: `purchase` ledger rows, `quantity_on_hand`, average cost (X3, X4), restock requests → `fulfilled` (P-4, P-5).
- After commit: `StockAvailabilityService.notifyStockChanged(change)`, tmp photo removed, `receipt.saved` log.
- Contracts: receipt DTOs in `purchasing.ts`.

**Out:**
- Receipts list, mark paid, cancel receipt + `reverseReceive` → ③.
- Reorder / default supplier → ④. Web screens → ⑥.
- "+ เพิ่มร้านใหม่" stays a client call to the existing `POST /purchasing/suppliers` (① route) — no new route.
- Purchase cost into P&L (expenses-pnl reads `stock_receipt_line.is_expense` later) · owner dashboard "unpaid" (reports).
- Any schema change: every table and column already exists (`PurchasingCore1763900000000`, `StockCore1763700000000`).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Owner receives a **draft** PO in full: `Jim Beam` 2 ลัง at `lineTotal '17040.00'`, `Lime` 3 ถุง at `'150.00'` (P-17 fixture) | 201 receipt: `source 'po'`, `supplierId` = PO's, `total '17190.00'`, lines in request order with `qtyBaseUnits`, `unitCostBase`, `isExpense false`, `overOrdered false`. Stock: Jim Beam `quantity_on_hand` 700 → 17500, `average_cost` per X4 (P-17), one `purchase` ledger row per item (`delta_quantity` = qty base, `unit_cost_snapshot` = unit cost base, `reference_type 'stock_receipt'`, `reference_id` = receipt id, `created_by` = caller). PO → `received`, `sent_at` set. Response `po.status 'received'`. |
| 2 | Receive a sent PO with one PO item short (omitted) and one over (3 ลัง on a 2 ลัง line) | 201; PO → `closed_short`; the over line has `overOrdered true`; no line for the omitted item |
| 3 | Received item whose `quantity_on_hand ≤ 0` (set by SQL to `-50.000`, average `2.0000`) | new `average_cost` = that line's `unitCostBase` (X4 `q_old ≤ 0` branch); `quantity_on_hand` = −50 + qty base |
| 4 | The item has restock requests `pending`, `acknowledged` and `fulfilled`; another item has a `pending` one | after the receipt, the first item's `pending` and `acknowledged` rows are `fulfilled` (`updated_by` = caller), the other rows unchanged |
| 5 | Cash buy, `supplierId` = an active supplier, lines: 2 A/B items, 1 category C item, 1 expense line (`description 'น้ำแข็ง 2 ถุง'`, no item), `paid true`, `paymentMethod 'cash'` | 201: `po null` (DB `po_id` null), C line and expense line `isExpense true` with no ledger row and no stock change; A/B lines move stock as AC 1; `total` = sum of all lines; `paidAt` set, `dueDate null`. Same request with `supplierId null` → 201, `supplierName null`. |
| 6 | `paid false` with `dueDate '2026-12-31'` | stored; `paidAt null` |
| 7 | A body breaks one of the 13 rules in P-10 | 400 `VALIDATION_ERROR`; no receipt, no ledger row, no stock or PO change |
| 8 | Receive a PO that is `received`, `closed_short` or `cancelled` | 409 `PO_NOT_OPEN`; nothing written |
| 9 | Same `clientKey` sent twice in sequence · twice at once (`Promise.all`) on a PO and on a cash buy (with a photo) · then with another `source` / `poId` / `supplierId` | identical 201 bodies (`photoUrl` excepted, P-12); one receipt, one set of ledger rows, stock moved once, one photo copy · same · 409 `IDEMPOTENCY_KEY_REUSED` |
| 10 | Two different `clientKey`s receive the same PO at once · a PO receive and a cash buy sharing an item at once | one 201, one 409 `PO_NOT_OPEN`; stock moved once · both 201, no deadlock, the item's quantity = start + both |
| 11 | An auto-86 item at 0 used by a menu variant (no override) · another auto-86 item at 0 with an open "ยังมีของ" override — both received in one cash buy | the first item's menu item is orderable again (`GET /api/menu/items` → `availableNow true`, `unavailableReason null`, no `blockedBy`) · the override keeps `status 'open'` (claim not resolved, X1) and gets `cleared_at` (L3) |
| 12 | `POST …/image-upload-url` `{ contentType: 'image/jpeg' }`, upload to the slot, receive with that `photoKey` | 200 `{ url, fields, key: 'tmp/…', expiresAt }` · receipt `photo_key` = `receipts/<receiptId>/<uuid>.jpg`, the tmp object removed, response `photoUrl` set. A `photoKey` not issued by us, missing, or not an image → 400, nothing written. |
| 13 | A Staff session calls either route (an Owner exists) | 403 `FORBIDDEN` |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/purchasing.ts` · `purchasing.test.ts` | receipt DTOs (P-6, P-7, P-10) |
| `app/backend/src/modules/inventory/domain/stock-ledger.types.ts` | `LedgerTxType` + `'purchase'` (`:2`; BRIEF-096 adds `'count'` on the same line — keep both) |
| `app/backend/src/modules/inventory/domain/average-cost.ts` (+ `.spec.ts`) (new) | X4 formula, exact decimal, half-up 4 dp (P-4) |
| `app/backend/src/modules/inventory/domain/ports/stock-ledger.repository.port.ts` · `infrastructure/persistence/stock-ledger.typeorm-repository.ts` | `saveAverageCost(updates)` — one find, one save (NEST-51) |
| `app/backend/src/modules/inventory/domain/ports/restock-request.repository.port.ts` · `infrastructure/persistence/restock-request.entity.ts` · `restock-request.typeorm-repository.ts` (new) · `inventory.entities.ts` | `fulfilOpenFor(itemIds)` (P-5) |
| `app/backend/src/modules/inventory/application/stock-receive.service.ts` (+ `.spec.ts`) (new) | exported port `receive(input)` (P-4) |
| `app/backend/src/modules/inventory/inventory.module.ts` | provide + bind the new port; `exports: [StockDeductionService, StockAvailabilityService, StockReceiveService]` (`:81`) |
| `app/backend/src/modules/purchasing/domain/receipt.types.ts` · `receipt-math.ts` (+ `.spec.ts`) · `receipt.errors.ts` (new) | types, X3 conversion + unit cost (P-8), `ReceiptKeyTakenError` |
| `app/backend/src/modules/purchasing/domain/ports/receipt.repository.port.ts` (new) · `purchase-order.repository.port.ts` | `IReceiptRepository` (P-14) · `findLines(poId)` (P-14) |
| `app/backend/src/modules/purchasing/infrastructure/persistence/stock-receipt.entity.ts` · `stock-receipt-line.entity.ts` · `receipt.typeorm-repository.ts` · `receipt.sql.ts` (+ specs) (new) · `purchasing.entities.ts` · `purchase-order.typeorm-repository.ts` | persistence, 23505 on `stock_receipt_client_key_key` → `ReceiptKeyTakenError` |
| `app/backend/src/modules/purchasing/application/receipt.service.ts` · `receipt-recorder.service.ts` · `receipt-photo.service.ts` (+ specs) (new) | orchestration (P-11), the transaction (P-9), photo (P-13) |
| `app/backend/src/modules/purchasing/infrastructure/http/receipts.controller.ts` (new) · `purchasing.module.ts` | the 2 routes; imports `InventoryModule`, `StorageModule` (`common/storage/storage.module.ts`) and provides `{ provide: Clock, useClass: SystemClock }` — the same as `menu.module.ts:25,34` |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | `ReceiptsController` + `{ provide: ReceiptService, useValue: {} }` (after `:112`, `:158`); regenerate |
| `app/backend/test/purchasing-receipts.e2e-spec.ts` · `purchasing-receipt-photo.e2e-spec.ts` (new) | AC 1–11 (except 9(d)), 13, P-10 rules 1–12 · AC 12, AC 9(d), P-10 rule 13 |
| `docs/features/purchasing/design.md` | last step: *Slices* row ② status only |

**Callers affected (TX-6):** `StockDeductionService.applyStockMoves` (new caller; body unchanged) · `LedgerTxType` widened (every `switch` / map over it) · `InventoryModule` exports (+1). e2e that must stay green unchanged: `stock-open`, `stock-loss-adjust`, `stock-override`, `stock-availability`, `stock-deduction`, `inventory-items`, `stock-count`, `purchasing-orders`, `purchasing-suppliers`.

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/purchasing/requirements.md` | Flow steps 4–5 · R2–R6 · I-1 | what the owner does |
| `docs/features/purchasing/design.md` | *Decisions* rows D3, D4, X1, X3, X4, PS1 · *Flow* diagram + transaction boundary · *Contracts* P1 `stock_receipt`, `stock_receipt_line`, `restock_request` bullets · P2 *Receipts* `POST` + *Errors* · *Stock port used* · *Rules* · *Invariant enforcement* I-1 · *Observability* · *Slices* row ② | what to build against |
| `docs/features/purchasing/ui.md` | *Action table* rows `receive a PO`, `cash buy`, `photo upload` · *Behaviour decisions* bullets 1–4, 6 | error → screen, idempotency, rules |
| `docs/features/stock/design.md` | *Decisions* L2, L3, L4 · *Code map* row `stock-receive.service.ts` | the port and the override rules |
| `docs/rules/backend.md` | NEST-02, NEST-11, NEST-19, NEST-45, NEST-50, NEST-51, NEST-52, NEST-55, NEST-70, NEST-71 | rules the P items apply |
| `docs/rules/audit.md` | §3 TX-1…TX-6 · INT-1…INT-5 | checklists the audit answers |

## 5. Gates
**Setup** (fresh worktree, zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates:**
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/mobile typecheck
```
Run `test:e2e` with no dev backend running (the suite flushes Redis DB 0). First run red → rerun once, record both.

**In flight:** BRIEF-093 (events) and anything merged after this brief's seed: before S, `git fetch && git merge origin/main`, keep both sides of each append (`migrations.ts`, `staff-session.ts`, `create-openapi-document.ts`, contracts barrel), then rerun `openapi:export` (never hand-merge `openapi.json`).

## 6. Acceptance test plan  *(e2e)*
Executor writes both specs at Step 0, runs them red, commits `test(BRIEF-098): acceptance (red)` and pushes. Setup mirrors `test/purchasing-orders.e2e-spec.ts` (app, `runMigrations`, **insert an Owner first** — `PermissionsGuard` enforces only once one exists, `insertStaff` / `staffSession`, venue row after `clearStaffAndVenue`). The photo spec overrides `StorageService` with `test/fake-storage.ts` as `menu-photos.e2e-spec.ts:23-30` does. Fixtures (SQL, P-17). Suppliers and POs through the ① routes.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | P-17 items; draft PO: Jim Beam 2, Lime 3 | `POST /api/purchasing/receipts` `{ clientKey, source: 'po', poId, supplierId: null, lines: [ { inventoryItemId: JimBeam, description: null, qtyPurchaseUnits: '2', lineTotal: '17040.00' }, { inventoryItemId: Lime, description: null, qtyPurchaseUnits: '3', lineTotal: '150.00' } ], paymentMethod: 'transfer', paid: false, dueDate: '2026-12-31', photoKey: null }` | 201 as AC 1 with the P-17 numbers; `SELECT` on `inventory_item`, `inventory_transaction`, `purchase_order` as AC 1 | `purchasing-receipts.e2e-spec.ts` |
| 2 | PO Jim Beam 2, Lime 3, Tonic 6 (Tonic has no purchase unit: qty in ขวด), made `sent` through `POST …/send` (venue + Owner `display_name` exist) | receive Jim Beam 3, Lime 3, Tonic omitted | 201; Jim Beam line `overOrdered true`; PO `closed_short`; 2 receipt lines | same |
| 3 | Lime `quantity_on_hand` −50, `average_cost` 2.0000 by SQL | cash buy Lime 1 ถุง `'60.00'` | `average_cost` = `'0.0600'` (60 / 1000); qty 950 | same |
| 4 | restock rows by SQL: Jim Beam `pending`, `acknowledged`, `fulfilled`; Lime `pending` | cash buy Jim Beam 1 | Jim Beam rows → `fulfilled`, `fulfilled`, `fulfilled` (`updated_by` = Owner); Lime row `pending` | same |
| 5 | active supplier; items A/B + `Soda` (C) | cash buy as AC 5 | as AC 5; `SELECT count(*) FROM inventory_transaction WHERE reference_id = <receipt>` = 2 | same |
| 6 | — | cash buy `paid: false`, `dueDate: '2026-12-31'` | as AC 6 | same |
| 7 | open PO, active supplier, archived supplier, archived item, `Dust` (rule 11), an item with `units_per_purchase 999999` and container 1000 (rule 12: qty `'9999'` → qty base over 12,3) | one request per P-10 rule 1–12 | each 400 `VALIDATION_ERROR`; `stock_receipt`, `stock_receipt_line`, `inventory_transaction` counts, item quantities and PO status unchanged | same |
| 8 | POs set by SQL to `received`, `closed_short`; one cancelled via `POST …/cancel` | receive each | 409 `PO_NOT_OPEN` ×3; nothing written | same |
| 9 | open PO | (a) same body + key twice · (b) a new key twice via `Promise.all` on a new PO · (c) key from (a) with `source 'cash_buy'` | (a)(b) identical bodies, 1 receipt each, ledger rows once, quantities moved once · (c) 409 `IDEMPOTENCY_KEY_REUSED` | same |
| 9 | FakeStorage, an uploaded slot | (d) a new key twice via `Promise.all` on a **cash buy** with that `photoKey` (no PO lock: the unique index decides, TX-3 path) | identical bodies except `photoUrl`; 1 receipt; ledger once; exactly one `receipts/<id>/` object left | `purchasing-receipt-photo.e2e-spec.ts` |
| 10 | open PO | two keys at once on it | one 201 + one 409 `PO_NOT_OPEN`; 1 receipt; quantities moved once | `purchasing-receipts.e2e-spec.ts` |
| 10 | an open PO with Jim Beam; a cash buy with Jim Beam | both at once (`Promise.all`), 10 rounds | both 201 every round; no 500 (no deadlock, P-4a); Jim Beam quantity = start + both qty bases | `purchasing-receipts.e2e-spec.ts` |
| 11 | `seedMenu(dataSource)` (`src/cli/seed-menu-catalog.js`, as `stock-availability.e2e-spec.ts:11,119`); `INSERT INTO menu_variant_ingredient (menu_item_variant_id, inventory_item_id, quantity_used)` = (variant `ลีโอขวด`, `Tonic`, `'1.000'`); `Rum` (A, `ml`, container ขวด 700, no purchase unit, `auto_86_enabled true`, qty 0) with `INSERT INTO stock_override (inventory_item_id, menu_item_id, staff_id, system_qty, status)` = (`Rum`, menu item `เนโกรนี`, Owner, `'0.000'`, `'open'`) | before: `GET /api/menu/items` → `ลีโอขวด` `unavailableReason 'out_of_stock'` · cash buy Tonic 6 + Rum 1 | after: `ลีโอขวด` `availableNow true`, `unavailableReason null`, variants without `blockedBy`; the Rum override `status 'open'`, `cleared_at` not null | `purchasing-receipts.e2e-spec.ts` |
| 12 | FakeStorage | presign → `storage.upload(key, 1000, 'image/jpeg')` → receive with `photoKey` · `photoKey: 'tmp/not-ours.jpg'` · a never-uploaded issued key · an uploaded `text/plain` | 200 slot · 201, `photo_key` `^receipts/<id>/[0-9a-f-]{36}\.jpg$`, tmp key gone, copy present, `photoUrl` not null · 400 ×3, no receipt, no copy left | `purchasing-receipt-photo.e2e-spec.ts` |
| 13 | Owner exists; Staff session | both routes | 403 ×2 | `purchasing-receipts.e2e-spec.ts` |

Cases already true before the build: none (no route exists).

## 7. Run proof  *(runproof)*
Real dev bucket as BRIEF-039 did (`app/backend/.env`: `S3_BUCKET`, region and local keys — Field's existing `.env`; `.env.example` has them blank). zsh-safe: ids in quoted variables, expectations in the table below.
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
(cd app/backend && pnpm migration:run && pnpm seed:venue)
(cd app/backend && pnpm start:dev > /tmp/api.log 2>&1 &)
until curl -sf localhost:3011/api/health > /dev/null; do sleep 2; done
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
ITEM=$(curl -s -b /tmp/j -H 'content-type: application/json' -H "Idempotency-Key: $(node -e 'console.log(crypto.randomUUID())')" -d '{"name":"Jim Beam RP","category":"A","unit":"ml","containerName":"ขวด","containerSize":"700","lowStockThreshold":"1400","auto86Enabled":true,"purchaseUnit":"ลัง","unitsPerPurchase":"12","openingQty":"700","openingUnitCost":"1.0000"}' localhost:3011/api/inventory/items | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.id')
SUP=$(curl -s -b /tmp/j -H 'content-type: application/json' -d '{"name":"เจริญผล RP","contactName":null,"phone":null,"lineId":null,"creditDays":30,"note":null}' localhost:3011/api/purchasing/suppliers | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.id')
PO=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"supplierId\":\"$SUP\",\"note\":null,\"lines\":[{\"inventoryItemId\":\"$ITEM\",\"qtyPurchaseUnits\":\"2\",\"expectedUnitCost\":\"8520.00\"}]}" localhost:3011/api/purchasing/orders | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.id')
curl -s -b /tmp/j -H 'content-type: application/json' -d '{"contentType":"image/jpeg"}' localhost:3011/api/purchasing/receipts/image-upload-url > /tmp/slot.json
node -e 'require("fs").writeFileSync("/tmp/rp.jpg", Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", "base64"))'
node -e 'const s=require("/tmp/slot.json").data;const f=new FormData();for(const[k,v]of Object.entries(s.fields))f.append(k,v);f.append("file",new Blob([require("fs").readFileSync(process.argv[1])],{type:"image/jpeg"}));fetch(s.url,{method:"POST",body:f}).then(r=>console.log(r.status))' /tmp/rp.jpg
KEY=$(node -e 'console.log(crypto.randomUUID())')
PHOTO=$(node -pe 'require("/tmp/slot.json").data.key')
BODY="{\"clientKey\":\"$KEY\",\"source\":\"po\",\"poId\":\"$PO\",\"supplierId\":null,\"lines\":[{\"inventoryItemId\":\"$ITEM\",\"description\":null,\"qtyPurchaseUnits\":\"2\",\"lineTotal\":\"17040.00\"}],\"paymentMethod\":\"transfer\",\"paid\":false,\"dueDate\":\"2026-12-31\",\"photoKey\":\"$PHOTO\"}"
curl -s -b /tmp/j -H 'content-type: application/json' -d "$BODY" localhost:3011/api/purchasing/receipts
curl -s -b /tmp/j -H 'content-type: application/json' -d "$BODY" localhost:3011/api/purchasing/receipts
curl -s -b /tmp/j "localhost:3011/api/inventory/items?q=RP"
grep 'receipt.saved' /tmp/api.log
pkill -f 'nest start'
lsof -ti tcp:3011 | xargs kill
```
| Command | Expected |
|---|---|
| health loop · login · item / supplier / PO | 200 · ids in `ITEM`, `SUP`, `PO` |
| slot · upload | `key` `tmp/…jpg` · `204` from S3 (the server checks the stored content type and size, not the pixels) |
| receipt ×2 | 201, `po.status 'received'`, `photoUrl` set · second body identical except `photoUrl` (re-signed) |
| item list | `quantityOnHand '17500.000'`, `averageCost` per X4 |
| log | one `receipt.saved` line: `receiptId`, `source`, `lineCount`, `total` |

The handoff records each output and the S3 key of the copied photo. Proof rows are removed afterwards (the BRIEF-091 handoff did the same).

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:**
  - `docs/api/openapi.json`: regenerated only.
  - `docs/features/purchasing/design.md`: *Slices* row ② status only (last step).
  No locked e2e is edited. No schema, `schema.sql`, `erd.html` or dependency change.
- **Pre-decided:**
  - **P-1** Module boundary. Purchasing never writes `inventory_item`, `inventory_transaction` or `restock_request`: it calls the exported `StockReceiveService` (stock design *Code map* row `stock-receive.service.ts`). Restock fulfilment runs inside that port. — Source: design *Stock port used* · Field, in session (triage Q2 "Stock port"), 2026-12-11.
  - **P-2** `PurchasingModule` imports `InventoryModule` (no cycle: `InventoryModule` imports TypeORM, Redis and `IamModule` only). — Source: design *Stock port used*.
  - **P-3** `LedgerTxType` gains `'purchase'` (`stock-ledger.types.ts:2`); the DB enum `inv_tx_type` already has it (`StockCore.ts`). BRIEF-096 adds `'count'` on the same line; the merge keeps both. — Source: schema `inv_tx_type`.
  - **P-4a** `StockReceiveService.lockItems(itemIds: string[]): Promise<void>` — `IStockLedgerRepository.lockItems` (`FOR UPDATE`, id order) on **every** item of the request, category C included. The recorder calls it before any insert (P-9 step 2): inserting a `stock_receipt_line` takes `FOR KEY SHARE` on its item through the FK (`schema.sql:543`), so locking after the insert would let two receipts (or a receipt and an order) holding KEY SHARE on a shared item deadlock on the upgrade (Postgres error 40P01 → 500). — Source: BR-10 risk review, 2026-12-11 · audit TX-2.
  - **P-4** `StockReceiveService.receive(input: IStockReceiveInput): Promise<StockChange>` — `input = { receiptId, actorId, lines: Array<{ inventoryItemId, qtyBase, unitCostBase }> }`, lines with distinct items, category A/B only (the caller drops expense lines). Joins the caller's transaction. Steps:
    1. lock the items in id order (`IStockLedgerRepository.lockItems`) — already held from P-4a, so a no-op re-lock that returns the locked values;
    2. compute each new average (`average-cost.ts`) from the **locked** row (before step 3 changes `quantity_on_hand`), with `c_in` = the line's stored `unit_cost_base` (already rounded, P-8): `q_old > 0` → `(q_old × avg_old + q_in × c_in) / (q_old + q_in)`, else `c_in`; `avg_old null` with `q_old > 0` counts as `c_in` (no cost known); half-up to 4 dp; exact decimal (BigInt), no float;
    3. `StockDeductionService.applyStockMoves(entries)` with one entry per line: `txType 'purchase'`, `deltaQuantity` = qty base, `unitCostSnapshot` = unit cost base, `reason null`, `notes null`, `referenceType 'stock_receipt'`, `referenceId` = receipt id, `createdBy` = actor (writes rows, `quantity_on_hand`, crossings, L3 clear — `stock-deduction.service.ts:64-68`);
    4. `IStockLedgerRepository.saveAverageCost(updates)`: one `findBy(In)`, one `save` (NEST-51);
    5. `IRestockRequestRepository.fulfilOpenFor(itemIds)` (P-5);
    6. return the `StockChange` for the caller to publish after commit.
    — Source: design X3, X4, Flow · stock *Code map* · stock L3 (`stock/design.md:37`).
  - **P-5** Restock: rows of the received items with `status IN ('pending','acknowledged')` → `'fulfilled'`, via a `restock_request` entity extending `BaseEntity` (the table has audit columns, `schema.sql:392-401`), one `find`, one `save` (NEST-50/51); `updated_by` comes from `AuditSubscriber`. Expense lines fulfil nothing. No other code writes `restock_request` today; the future staff route (shift-cash-close) must lock the item first (noted for that brief). — Source: design P1 `restock_request` bullet · Field triage Q2.
  - **P-6** Contract `purchasing.ts` additions (names, each with its `type`): `ReceiptSourceSchema` (`'po'|'cash_buy'`), `ReceiptPaymentMethodSchema` (`'transfer'|'cash'`; type `ReceiptPaymentMethod` — DR-050 A: `enums.ts:41` already exports the customer `PaymentMethodSchema`), `ReceiptLineInputSchema`, `CreateReceiptSchema`, `ReceiptLineSchema`, `ReceiptSchema`. The upload route reuses `CreateImageUploadUrlSchema` / `ImageUploadUrlSchema` (`menu-write.ts:28-31`).
    - **Line input:** `inventoryItemId` uuid or null · `description` trimmed 1–200 or null · `qtyPurchaseUnits` `^\d{1,9}(\.\d{1,3})?$` > 0, or null · `lineTotal` `MoneySchema`, ≤ 10 integer digits (as `ExpectedUnitCostInputSchema` in ①).
    - **Create:** `clientKey` uuid · `source` · `poId` uuid or null · `supplierId` uuid or null · `lines` 1–100 · `paymentMethod` · `paid` boolean · `dueDate` `z.iso.date()` or null · `photoKey` string or null. Every key required.
    - **Receipt (response):** `id`, `source`, `po` (`{ id, poNo, status }` or null), `supplierId` (or null), `supplierName` (or null), `receivedAt`, `total`, `paymentMethod`, `paid`, `dueDate` (`YYYY-MM-DD` or null), `paidAt` (or null), `photoUrl` (presigned read, 1 h, or null), `lines`, `createdAt`.
    - **Line (response):** `id`, `inventoryItemId` (or null), `description`, `qtyPurchaseUnits` (`^\d+\.\d{3}$` or null), `qtyBaseUnits` (same or null), `lineTotal`, `unitCostBase` (`^\d+\.\d{4}$` or null), `isExpense`, `overOrdered`. Lines in request order (`line_no`, DR-049).
    Nullability = DB nullability (`schema.sql` §6). — Source: design P1/P2 · ui.md action rows · DR-049.
  - **P-7** Stored line values: item line → `description` = the item's name at receive time (snapshot; the column is `NOT NULL`); expense line (no item) → the request's `description`, `qty_*` null; category C item → `is_expense true`, quantities stored, no stock — on a cash buy and on a PO receipt alike. When no A/B line is left, `receive()` is not called (empty `StockChange`, nothing to fulfil). `unit_cost_base` only on A/B lines. — Source: design D3 · schema `:540-552`.
  - **P-8** Conversion (`receipt-math.ts`, exact decimal): `qty_base = qty_purchase × (units_per_purchase or 1) × (container_size or 1)`, half-up to 3 dp; `unit_cost_base = line_total / qty_base`, half-up to 4 dp. — Source: design X3 · `NUMERIC(12,3)` / `NUMERIC(12,4)`.
  - **P-9** The transaction (`ReceiptRecorder.record`, one `@Transactional()`, each step a private method — NEST-11, NEST-70 40-line functions), in this order:
    1. Take the first lock, then check the key **before any other check**: `source 'po'` → lock the PO `FOR UPDATE` (① `lockById`, may return null); `source 'cash_buy'` → `StockReceiveService.lockItems(all request item ids)` (P-4a). Then `findByClientKey(clientKey)` → found → return the replay (P-12) and write nothing. A request that waited on the same lock behind its own first attempt replays instead of answering `PO_NOT_OPEN` (precedent `container-open.service.ts:61-64`: lock → key re-read → other checks). A cash buy with only expense lines takes no lock; a same-key race there ends in 23505 → replay (step 4, P-11).
    2. Then the other checks. `source 'po'`: PO null → 400 · status not `draft`/`sent` → 409 `PO_NOT_OPEN` · read its lines (`findLines`) → every request line's item must be a PO item (else 400, Field triage Q3) · `supplier_id` = the PO's · `StockReceiveService.lockItems(all request item ids)` (P-4a). `source 'cash_buy'`: `supplierId` null, or an active supplier (else 400) — an unlocked read; a supplier archived at the same moment can still end on the receipt (accepted, as ① P-8). Both: read the items (① `IPoItemReader`, one query) → unknown or archived → 400.
    3. compute lines (P-7, P-8), `over_ordered` (PO line qty < received qty), `total` = sum of `lineTotal`.
    4. insert `stock_receipt` with the app-made id (P-11) + lines numbered 1…n; 23505 on `stock_receipt_client_key_key` → `ReceiptKeyTakenError`, nothing else runs (TX-3).
    5. `StockReceiveService.receive()` for A/B lines.
    6. `source 'po'`: `sent_at` set if null; status `received` when every PO line's received qty ≥ ordered, compared in purchase units (`qty_purchase_units`), else `closed_short` (① `saveStatus`). A PO never holds the same item twice (① `CreatePurchaseOrderSchema` `superRefine`, `purchasing.ts:76-83`), so line = item.
    7. re-read the receipt.
    Lock order: PO, then items in id order, then inserts — no path locks items then a PO or a receipt (orders, open, undo, adjust, count all lock items last or alone). Item locks are held for up to 100 lines + restock + average-cost saves; orders on those items wait that long (accepted, as BRIEF-096). — Source: design *Flow* transaction boundary · audit TX-1, TX-2.
  - **P-10** The 13 validation cases, each 400 `VALIDATION_ERROR`, nothing written:
    1. `lines` empty or more than 100
    2. a line with neither `inventoryItemId` nor `description`, or with both
    3. an item line without `qtyPurchaseUnits`, or `qtyPurchaseUnits` 0 / more than 3 decimals
    4. `lineTotal` without exactly 2 decimals, or negative
    5. the same item twice in one receipt
    6. item unknown or archived
    7. `source 'po'` with `poId` null or `supplierId` not null; `source 'cash_buy'` with `poId` not null
    8. `source 'po'`: unknown `poId`, or a line whose item is not on the PO, or an expense line
    9. `source 'cash_buy'`: `supplierId` unknown or archived
    10. `paid false` with `dueDate` null, or `paid true` with `dueDate` not null
    11. `qty_base` rounds to 0 (fixture `Dust`: B, `piece`, no container, purchase unit `ซอง` × `0.001`; qty `0.001` → 0.000001 → 0.000)
    12. a computed value that does not fit its column: `qty_base` > 999999999.999, `unit_cost_base` > 99999999.9999, or receipt `total` > 9999999999.99 (`NUMERIC(12,3)` / `(12,4)` / `(12,2)`; without this Postgres answers 22003 → 500)
    13. `photoKey` not matching `TMP_KEY_PATTERN`, not found, not an image, or over 5 MB (P-13)
    1–5, 7 and 10 fail in Zod (`superRefine` with the field path); the rest in the services. `lineTotal '0.00'` is allowed (rule 4 forbids only negatives). Rule 13 is tested in `purchasing-receipt-photo.e2e-spec.ts` (needs FakeStorage); rules 1–12 in `purchasing-receipts.e2e-spec.ts`. — Source: design P2 · ui.md action rows · Field triage Q3.
  - **P-11** `ReceiptService.create` (public), outside any transaction:
    1. `findByClientKey(clientKey)` → found → replay (P-12);
    2. `photoKey` → `ReceiptPhotoService.attach(receiptId, photoKey)` with `receiptId = randomUUID()` (copy before the transaction, `menu-write.service.ts:50-63` pattern);
    3. `ReceiptRecorder.record()`; on any error → `photos.discard(copy)`; on `ReceiptKeyTakenError` → after the rollback, re-read by key and replay (`container-open.service.ts:50-57` pattern); when `record` returns a replay (P-9 step 1) → `photos.discard(copy)` too;
    4. sign `photoUrl` here, after `record` returned (and on every replay) — never inside the transaction; a signing failure → `photoUrl null` + warn log (`menu-catalog.service.ts:194-203`);
    5. after commit, in this order: `photos.release(tmpKey)`, log `receipt.saved` `{ receiptId, source, lineCount, total }`, then `StockAvailabilityService.notifyStockChanged(change)` (`stock-availability.service.ts:45`) inside a try/catch that logs `receipt.notify_failed {receiptId}` at warn and still returns the 201 (the receipt is committed; a retry would only replay).
    — Source: design *Flow* steps 8–9 · NEST-55 · audit INT-5, TX-3, TX-4.
  - **P-12** Replay: same `clientKey` + same `source` + same `poId` (po) / `supplierId` (cash buy) → 201 with the stored receipt's body (`photoUrl` re-signed, so it differs between calls; `photo_key` is the same); no stock move, no event, no log, the request's `photoKey` ignored. Different source / PO / supplier → 409 `IDEMPOTENCY_KEY_REUSED` "รหัสคำขอนี้ใช้กับรายการอื่นแล้ว". Lines are not compared (precedent `container-open.service.ts:168-173`). — Source: design "a retry with the same `clientKey` returns the first receipt" · ui.md idempotency column.
  - **P-13** Photo: `ReceiptPhotoService` mirrors `MenuPhotoService` (`menu-photo.service.ts`): `attach` checks `TMP_KEY_PATTERN`, `head`, image type, size 1 … `IMAGE_MAX_BYTES`, copies to `receipts/<receiptId>/<uuid>.<ext>`; `discard` / `release` remove quietly with a warn log (the bucket's 1-day `tmp/` lifecycle is the backstop). `POST /purchasing/receipts/image-upload-url` → `ReceiptService.createUploadUrl` → `ReceiptPhotoService.createUploadUrl` → `StorageService.presignUpload(contentType)` + `expiresAt` from an injected `Clock`, 200, as `menu-write.service.ts:45-48`. `ReceiptPhotoService` injects `StorageService` + `Clock`. The controller injects `ReceiptService` only (one openapi stub). S3 errors in `attach` propagate as a 5xx before anything is written (INT-1: the request fails, no DB state; INT-3: the global filter answers 500 `INTERNAL_ERROR`, `http-exception.filter.ts:84-88`). INT-1 timeout: SDK defaults (3 attempts, no request timeout — pre-existing, `storage.service.ts:42`); no lock or DB state is held while waiting — accepted. INT-2: n/a (no callback; the browser uploads straight to S3). INT-4: `tmp/` expires after 1 day (`infra/terraform/storage.tf:28-41`); `receipts/` has no lifecycle, so a failed `discard` logs `receipt.photo.orphan {key}` at warn. Two receipts may name the same tmp `photoKey`: the second may 400 after the first released it — harmless, accepted. — Source: design P2 "photo via presigned POST (`StorageService`, DR-020)" · ui.md `photo upload` row (brief names the endpoint).
  - **P-14** Ports: `IReceiptRepository` (`findByClientKey`, `insert`, `findById`), `IPurchaseOrderRepository.findLines(poId)` (new method, ① file), `IRestockRequestRepository`. `export abstract class I<Name>` with `public abstract` methods (NEST-02). Entities: `stock_receipt` extends `BaseEntity`; `stock_receipt_line` plain. — Source: NEST-02 · schema.
  - **P-15** Injections (NEST-71 ≤ 5): `ReceiptService` → `IReceiptRepository`, `ReceiptPhotoService`, `ReceiptRecorder`, `StockAvailabilityService` · `ReceiptRecorder` → `IReceiptRepository`, `IPurchaseOrderRepository`, `IPoItemReader`, `ISupplierRepository`, `StockReceiveService` · `StockReceiveService` → `StockDeductionService`, `IStockLedgerRepository`, `IRestockRequestRepository`. `stock-deduction.service.ts` (294 lines) and `purchase-order.service.ts` are not extended (NEST-70). — Source: NEST-70, NEST-71.
  - **P-16** Routes: both `@RequirePermissions('purchasing:manage')`; `POST /purchasing/receipts` → 201 (replay 201); upload URL → 200 (`@HttpCode(OK)`). No `Idempotency-Key` header: the `clientKey` in the body is the key (design P2). — Source: design P2, P3.
  - **P-17** Fixture numbers (SQL inserts, as BRIEF-091 §6):
    - `Jim Beam`: A, `ml`, container `ขวด` 700, `ลัง` × 12, `auto_86_enabled true`, `quantity_on_hand 700`, `average_cost 1.0000`. Receive 2 ลัง at `17040.00` → qty base 16800, unit cost `1.0143` (17040 / 16800 = 1.01428… → 1.0143), new average (700 × 1.0000 + 16800 × 1.0143) / 17500 = `1.0137` (1.013728 → 1.0137).
    - `Lime`: B, `piece`, no container, `ถุง` × 1000 (pieces), `quantity_on_hand 0`, `average_cost null`. Receive 3 ถุง at `150.00` → qty base 3000, unit cost `0.0500`, new average `0.0500`.
    - `Tonic`: A, `piece`, container `ขวด` 1, no purchase unit, `auto_86_enabled true`, `quantity_on_hand 0`.
    - `Soda`: C, `piece`.
    — Source: X3, X4 applied; the executor re-computes each figure in a unit test of `receipt-math.ts` / `average-cost.ts` first.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent, only this brief and the repo + `origin/feat/BRIEF-096-stock-count`, 2026-12-11, Rev 1). Anchors verified: `applyStockMoves` `:64-68`, `notifyStockChanged` `:45`, container-open `:50-57` / `:168-173`, menu-write `:45-48` / `:50-63`, `menu-photo.service.ts`, `menu-write.ts:28-31`, `FakeStorage` (`upload`, `head`, `copy`, `remove`, `presignRead`), `inventory.module.ts:81`, `stock-ledger.types.ts:2`, `ILedgerItem.averageCost`, constraint `stock_receipt_client_key_key` (inline UNIQUE, `PurchasingCore.ts:76`), ① `lockById` / `saveStatus` / `IPoItemReader` fields, P-17 arithmetic.

| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 2 new specs | `insertStaff` / `staffSession` / `clearStaffAndVenue` (`test/staff-session.ts:7,27,34`, already clears `stock_receipt*`) ✓ · FakeStorage ✓ · PO fixture `purchasing-orders.e2e-spec.ts:80-95` ✓ | AC 11 fixture incomplete (override NOT NULL columns, recipe) → **§6 row 11 lists every insert, observable `GET /api/menu/items`** · rule 11 untestable → **`Dust` fixture** · AC 2 wording + how the PO is sent → **rewritten** · AC 9(b) could never pass → **P-9 step 1** |
| 1 | `purchasing.ts` | `MoneySchema` `common.ts:6` ✓ · `ExpectedUnitCostInputSchema` `purchasing.ts:10` ✓ | no cap on `total` / converted values → **P-10 rule 12** · `lineTotal 0.00` → **allowed** · Zod form → **`superRefine` with paths** |
| 2 | `stock-ledger.types.ts:2` · `average-cost.ts` · ledger port + repo · restock entity / port / repo · `stock-receive.service.ts` · `inventory.module.ts:81` | `lockItems` returns `averageCost` ✓ · NEST-51 pattern `stock-ledger.typeorm-repository.ts:51-57` ✓ · `restock_request` table + trigger `StockCore.ts:179` ✓ · no switch over `LedgerTxType`; `InvTxTypeSchema` already has `purchase`; loss SQL filters by type (`container-open.sql.ts:8`) ✓ | no A/B lines → **P-7: `receive()` not called** |
| 3 | receipt domain / entities / repo · `findLines` | 23505 helper `container-open.sql.ts:39` ✓ | `findById` return type → **Builder's choice (bounded)** · duplicate PO items → **impossible, ① `purchasing.ts:76-83`; compared in purchase units (P-9 step 6)** |
| 4 | photo / recorder / receipt services | `TMP_KEY_PATTERN` `storage.service.ts:28` ✓ · `new Date()` precedent ✓ | replay race (M1) → **P-9 step 1 (key re-read right after the first lock) + discard** · `expiresAt` needs `Clock` → **`ReceiptPhotoService` injects `StorageService` + `Clock` (P-13)** · `record()` length → **private step methods (P-9)** · C item on a PO → **allowed, `is_expense` (P-7)** |
| 5 | controller · module · `create-openapi-document.ts:112,158` | actor `@CurrentUser` → `user.sub` (`stock-adjustments.controller.ts:55`) ✓ · no module cycle ✓ · `route-permissions` walks `AppModule` ✓ | stubs → **controller injects `ReceiptService` only (one stub)** |
| 6 | gates · run proof · `design.md` | scripts ✓ · `demo-login` owner ✓ · item body valid (`stock.ts:72-83`) | S3 keys → **Field's `.env` (BRIEF-039)** · `nest start --watch` parent → **`pkill -f 'nest start'` added** |

**BR-10 risk** (second fresh agent, strongest, 2026-12-11). Covered: TX-1, TX-4, TX-6, INT-3, INT-2 n/a, MIG n/a. Closed: **TX-2 deadlock** (FK `FOR KEY SHARE` from the line insert, then `FOR UPDATE`) → **P-4a lock all items before any insert + §6 row 10b** · **TX-5a** replay behind the PO lock → **P-9 step 1** · **TX-3 untested** (PO lock serialises) → **§6 row 9(d) cash buy + photo** · **TX-5b** `photoUrl` re-signed → **P-12 / AC 9 / §7 "except `photoUrl`"** · **INT-5** signing place → **P-11 step 4** · **INT-1** no SDK timeout (pre-existing) → **accepted in P-13** · **INT-4** `receipts/` orphan → **warn log** · after-commit notify throw → **P-11 step 5 order + catch**. Accepted risks: item locks held for up to 100 lines; unlocked supplier archive race (as ①); same tmp `photoKey` in two receipts; future restock writer must lock the item.

`Reviewed: subagent · standard · BR gaps 14 closed · 2026-12-11` · `BR-10 risk: subagent · strongest · 9 closed`

**Builder's choice**
| Item | Bound |
|---|---|
| File split, private helper names, mapper placement, repository return types (`findById` joins supplier name, PO `{ id, poNo, status }`, lines) | inside the §4 files and folders; new exports only the ones §4 names; quantities and money stay DB-scale strings |
| Decimal helper for X3 / X4 | exact (BigInt or scaled integer), half-up as P-4 / P-8; no float; no new package; may reuse `purchasing/application/decimal-text.ts` or `inventory/domain/stock-quantity.ts` |
| `receipt.saved` log format | Nest `Logger`, `receipt.saved {json}` as `po.sent` in ① |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | same scripts as BRIEF-091 (`backend/package.json:20-23,34` · contracts · frontend · mobile) | pass |
| B | Depends-on merged · no overlap in flight | 091 #159, 090 #157 merged. **096 not merged** — its brief edits `stock-ledger.types.ts:2`, `create-openapi-document.ts`, `inventory.module.ts` → seed after 096 merges (header). 093 (events) and 097 (ML, draft) share only append lines. | pass (seed gate) |
| D | Run proof feasible | demo login · `seed:venue` · real S3 bucket from Field's `.env` (BRIEF-039 proof) | pass |
| E | Read list sections exist | purchasing design *Decisions*, *Flow*, *Contracts*, *Slices* · ui.md `:83-85`, *Behaviour decisions* · stock design L2–L4 `:36-38`, *Code map* `:126` · backend.md NEST rows · audit.md §3 | pass |


## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write both e2e files from §6. Run them; they go red. Commit the lock and push. | red output in the handoff; lock pushed |
| 1 | Contracts (P-6, P-10 Zod rules) + `purchasing.test.ts`. Build contracts. | contracts lint, typecheck, test green |
| 2 | Inventory: `'purchase'` (P-3), `average-cost.ts` + spec (P-4, P-17 numbers), `saveAverageCost`, restock entity + port + repository (P-5), `StockReceiveService` + spec (P-4), module export | inventory unit tests green; stock e2e suite unchanged and green |
| 3 | Purchasing domain + persistence: `receipt-math.ts` + spec (P-8, P-17), receipt entities, `IReceiptRepository` + repo (23505 mapping), `findLines` | unit tests green |
| 4 | `ReceiptPhotoService` + spec (P-13), `ReceiptRecorder` + spec (P-9), `ReceiptService` + spec (P-11, P-12) | unit tests green |
| 5 | `ReceiptsController`, module wiring (P-2), `create-openapi-document.ts`, `openapi:export` → `docs/api/openapi.json` | both purchasing receipt e2e green; `route-permissions` green; `openapi:check` green |
| 6 | Gates (§5) + run proof (§7). `design.md` *Slices* row ②: `built — BRIEF-098`. | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork). Numbered 098: 097 was taken by `BRIEF-097-ml-forecast-to-db` a minute earlier. Triage answered by Field in session: one brief, owner-accepted oversize (tx + integration); restock via the stock port; PO receive rejects items not on the PO. |
| 1 | 2026-12-11 | Dry Run (fresh agent BR-1…9 + BR-10 risk) gaps closed: P-4a item lock before inserts (deadlock), P-9 step 2b replay re-check, P-10 rules 11–13, P-11 order + signing outside the tx, AC 9(d), 10b, 11 fixtures. |
| 1 | 2026-12-11 | **Ready** — Field, in session, 2026-12-11 20:32 ("ready and claude code as executor"). Executor: Claude Code. Seed only after BRIEF-096 merges. |
| 1 | 2026-12-11 | Executor changed to Antigravity — Field, in session, 2026-12-11 21:00 ("mark executer agy"). |
| 1 | 2026-12-11 | Fact sync: BRIEF-096 merged (#164) → seed gate cleared. |
| 2 | 2026-12-11 | Recheck after BRIEF-096 merged (`3c39e84`): anchors moved by 096 re-cited — `inventory.module.ts:81`, `stock-availability.service.ts:45`, `container-open.service.ts:50-57 / 61-64 / 168-173`, `container-open.sql.ts:39`, `create-openapi-document.ts:112,158`. No behaviour change: `applyStockMoves` (`:64`), `StockChange`, `lockItems`, `saveOnHand` unchanged; count locks advisory → count → items, receipt locks PO → items (no cycle). Source: Field, in session ("gap found recheck it"), 2026-12-11 21:09. |
| 3 | 2026-12-11 | Executor brief check (Antigravity, execute §1b, 3 gaps, handed back before seeding): (1) AC 5 said `poId null` but P-6 has only `po` → AC 5 now `po null` (DB `po_id` null); (2) the key re-read sat after the `PO_NOT_OPEN` check → P-9 step 1 now takes the first lock, re-reads the key, then step 2 runs the other checks (old step 2b folded in); (3) §6 rows 10, 10b, 11 said `same` after a photo-spec row → explicit `purchasing-receipts.e2e-spec.ts`; §4 test row lists 9(d) and rule 13 under the photo spec; `purchasing.module.ts` imports `StorageModule` + provides `Clock` (`menu.module.ts:25,34`). Source: Field, in session (pasted executor gaps), 2026-12-11 21:11. |
| 4 | 2026-12-11 | DR-050 Approved A (Field, in session, 21:37 "yep approve A"): P-6 enum renamed `ReceiptPaymentMethodSchema` / `ReceiptPaymentMethod` (name clash with `enums.ts:41-42`). Wire field `paymentMethod` unchanged. |
