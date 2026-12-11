# BRIEF-087 — Stock recipe + deduction: orders take stock, cancels give it back (stock slice ②)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: stock` → [requirements](../features/stock/requirements.md) · [design](../features/stock/design.md) *Slices* ② |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-085 — merged (`origin/main` @ `9d11837`) · **Unblocks** stock ③ (availability), ⑥ (web CD-16 recipe section) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high (hard flag) |
| **Flags** | concurrency/tx (hard — I-2: an order line and its stock deduction are written together or not at all) |

## 1. Goal
A manager sets which stock items a menu variant uses (the recipe). From then on, every order placed by staff or a guest takes that stock off in the same database transaction as the order. A line voided before the bar starts on it gives the stock back; a line voided after that stays taken off and is recorded as waste. Requirements: R2, R3 · invariant I-2.

## 2. Scope
**In:**
- `PUT /api/menu/variants/:id/ingredients` (replace a variant's recipe), served by `InventoryModule`.
- `StockDeductionService`, exported by `InventoryModule`: deduct for a placed order; give back or record waste for voided lines.
- Calls from `OrderModule`: both order writers (`OrderService.insert`, `insertForGuest`), staff void / comp (`OrderAdjustmentService`), and the sold-out auto-void (`SoldOutService`).
- Contract DTOs for the recipe in `stock.ts`; regenerated `docs/api/openapi.json`.
- Lock and return-value changes in the order repository that the stock calls need (P-7).

**Out:**
- Derived `out_of_stock`, overrides, `stock.low` and `menu.availability_changed` events → ③. Nothing here changes availability.
- A recipe read endpoint. P2 has none; the CD-16 recipe section (⑥) needs one → spec gap logged in §10, Field decides before ⑥.
- Modifiers taking stock (no modifier recipe in the spec).
- Container open, loss, adjust, count → ④ ⑤. Cost reports → expenses-pnl.
- Any web or mobile screen.
- The existing void ↔ sold-out lock-order risk (§10 *Known risk*): not widened here, not fixed here.

## 3. Acceptance Criteria
"Order rows" below = `inventory_transaction` rows with `reference_type = 'order_item'` (items created with opening stock already have an `opening` row).
| AC | When | Then |
|---|---|---|
| 1 | Manager `PUT /api/menu/variants/:id/ingredients` with 2 lines | 200, the recipe as P-3. The variant's `menu_variant_ingredient` rows are exactly those 2. The same PUT again → 200, same body, same rows. `{ lines: [] }` → 200, 0 rows. |
| 2 | The PUT body breaks a P-2 rule · names an unknown stock item · targets an unknown variant with ≥ 1 line · **adds** an archived item | 400 `VALIDATION_ERROR` · 404 `NOT_FOUND` · 404 `NOT_FOUND` · 409 `INVENTORY_ITEM_ARCHIVED`. Nothing written. An archived item that is **already** in the recipe stays: 200. |
| 3 | A Staff session (no `menu:write`) calls the PUT | 403 `FORBIDDEN` |
| 4 | Staff places an order of 2 × a variant whose recipe is: active A item 45 ml · active C item 1 piece · archived B item 10 ml | 201. The A item's `quantity_on_hand` drops by `90.000`. Exactly one order row: `usage`, delta `-90.000`, `reference_id` = the order line id, `unit_cost_snapshot` = the item's `average_cost`, `created_by` = the staff id. No order row for the C or the archived item. |
| 5 | A guest places the same order through the QR path | Same stock change and row as AC 4, with `created_by` null |
| 6 | An order with a variant that has no recipe | 201, no order row |
| 7 | Stock is `30.000` and the order needs 45 | 201; stock `-15.000` (stock may go negative, design *Decisions*) |
| 8 | The deduction fails inside the order transaction (P-9 overflow fixture) | 500 `INTERNAL_ERROR`. No new `order_record`, `order_ticket` or `order_item` row, no order row, stock unchanged, `visit.state` unchanged (I-2). |
| 9 | A void of an earlier `pending` line and a new order that uses the same item arrive at once | Both succeed. Stock = start − new order only; one `cancel` and one new `usage` row (no lost update — the void path takes no business-date lock, so this contends on the item row). |
| 10 | A line on a `pending` ticket is voided | One `cancel` row per `usage` row of that line: delta = + the usage amount, same `unit_cost_snapshot`, same reference. Stock back to its value before the order. |
| 11 | A line is voided after its ticket left `pending` (`accepted`, `ready`, `sent` or `issue`) | Per `usage` row of that line: one `usage` row with + the amount and one `waste` row with − the amount, same snapshot and reference. Stock unchanged by the void. |
| 12 | A line is comped (any ticket status); then the same line is voided | Comp: no order row, stock unchanged. Void after comp: 409 `INVALID_STATE_TRANSITION`, no order row. |
| 13 | The menu item is marked sold out while lines wait on `pending` tickets on two tables (auto-void) | As AC 10 for each auto-voided line, `created_by` null; `inventory_item.updated_by` not set to the staff who tapped 86 |
| 14 | The recipe changes after the order, then the line is voided on a `pending` ticket | The give-back equals what was taken at order time (the line's `usage` rows), not the new recipe |
| 15 | A line whose order took no stock is voided | No order row |
| 16 | Two voids of the same `pending` line arrive at once | One 200, one 409 `INVALID_STATE_TRANSITION`; exactly one `cancel` row |
| 17 | A staff order is sent twice with the same `Idempotency-Key` | Both 201 with the same order id; exactly one `usage` row; stock taken once |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/stock.ts` · `stock.test.ts` | `RecipeLineInputSchema`, `ReplaceRecipeRequestSchema`, `RecipeSchema` (P-2, P-3) |
| `app/backend/src/modules/inventory/domain/stock-quantity.ts` (new) + `.spec.ts` | decimal string ↔ integer thousandths (P-8) |
| `app/backend/src/modules/inventory/domain/ports/recipe.repository.port.ts` (new) | `export abstract class IRecipeRepository` (NEST-02) |
| `app/backend/src/modules/inventory/domain/ports/stock-ledger.repository.port.ts` (new) | `export abstract class IStockLedgerRepository` |
| `app/backend/src/modules/inventory/domain/stock-ledger.types.ts` (new) | `PlacedLine`, `ReturnMode`, `StockDeduction` |
| `app/backend/src/modules/inventory/application/recipe.service.ts` (new) + `.spec.ts` | replace a recipe (P-4) |
| `app/backend/src/modules/inventory/application/stock-deduction.service.ts` (new) + `.spec.ts` | `deductForOrder`, `returnForVoidedLines`, `logDeducted` (P-5 … P-10) |
| `app/backend/src/modules/inventory/infrastructure/persistence/recipe.typeorm-repository.ts` (new) + `recipe.sql.ts` (new) | recipe rows, advisory lock, item `FOR SHARE`, FK → 404 |
| `app/backend/src/modules/inventory/infrastructure/persistence/stock-ledger.typeorm-repository.ts` (new) | recipe lookup for deduction, item locks + save, ledger inserts, a line's usage rows, already-answered check |
| `app/backend/src/modules/inventory/infrastructure/http/recipes.controller.ts` (new) | the PUT route (P-1) |
| `app/backend/src/modules/inventory/inventory.module.ts` | bind the 2 ports; `exports: [StockDeductionService]` |
| `app/backend/src/modules/order/order.module.ts` | import `InventoryModule` |
| `app/backend/src/modules/order/domain/order.types.ts` · `order.repository.ts` | `insert` returns line ids (P-6); `LockedItemAdjustment.ticketStatus`; `cancelLines` returns the ids it cancelled (P-7) |
| `app/backend/src/modules/order/infrastructure/persistence/order.typeorm-repository.ts` · `order.sql.ts` | the same three changes; lock query `FOR UPDATE OF i, t, v` |
| `app/backend/src/modules/order/application/order.service.ts` · `order.types.ts` | both insert paths deduct; `place` / `placeAsGuest` log after commit (P-10) |
| `app/backend/src/modules/order/application/order-adjustment.service.ts` | void → return (P-7); comp → nothing |
| `app/backend/src/modules/order/application/sold-out.service.ts` · `sold-out.types.ts` | one return call after the visit loop; cancelled ids carried up through the outcome types (P-7) |
| `order.service.spec.ts` (new `OrderService` cases, P-12) · `order-adjustment.service.spec.ts` (fixture `lockedItem` + `ticketStatus`, constructor gains the stock service at `:130`) | callers re-tested (TX-6) |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | add `RecipesController` + a `RecipeService` stub; regenerate |
| `app/backend/test/inventory-recipes.e2e-spec.ts` · `stock-deduction.e2e-spec.ts` (new) | AC 1–3 · AC 4–17 |
| `docs/features/stock/design.md` | last step: *Slices* row ② status only |

**Callers affected (TX-6)** — the handoff lists each with its result: `OrderRepository.insert` → `OrderService.insert`, `insertForGuest` (and `CustomerModule`, which imports `OrderModule`) · `lockItemForAdjustment` → `OrderAdjustmentService` · `cancelLines` → `SoldOutService` (no unit spec; covered by `menu-sold-out.e2e`) · e2e that place, void or 86: `order`, `customer-order`, `void-comp`, `menu-sold-out`, `ticket`, `ticket-issue` — all must stay green unchanged.

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/stock/requirements.md` | R2, R3 · I-1, I-2 | what this slice delivers |
| `docs/features/stock/design.md` | *Decisions* rows 1–3 · *Flow* (diagram + transaction boundary) · *Contracts* P2 *Recipe* line + *Errors* line · *Code map* rows `stock-deduction.service.ts`, `menu-variant-ingredient.entity.ts` · *Rules* (all) · *Observability* · *Slices* row ② | what to build against |
| `docs/features/stock/ui.md` | *Open questions* S1, S2 · CD-16 action-table row `save recipe (per variant)` | archived-line rule (decided as recommended, P-4 Source), repeat-safe PUT |
| `docs/rules/backend.md` | NEST-02, NEST-05, NEST-44, NEST-50, NEST-51, NEST-55, NEST-94 | ports, exports, caps, save, locks; P-11 records the NEST-50 exception |
| `docs/rules/audit.md` | §3 TX-1 … TX-6 | the checklist the audit answers |
| `docs/briefs/BRIEF-085-stock-items.md` | §9 P-5 (quantity strings), P-10 (23505 mapping outside the transaction), P-11 (actor id from CLS) | conventions this brief reuses |

## 5. Gates
```bash
pnpm install
pnpm --filter @bar/contracts build
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/mobile typecheck   # contracts consumers
```
One command at a time (BRIEF-086: every package at once times tests out on a laptop). Run `test:e2e` with no dev backend running (it flushes Redis DB 0).

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits them as `test(BRIEF-087): acceptance (red)`. Setup mirrors `test/void-comp.e2e-spec.ts:31-116` (AppModule, `listen(0)`, `runMigrations`, `clearStaffAndVenue`, `insertStaff`, `staffSession`, `seedVenue`, `seedMenu`, Redis `flushdb`, `openSeat` / `placeOrder`); guest orders mirror `test/customer-order.e2e-spec.ts` (`startGuest`, `seatByLabel`). `clearStaffAndVenue` already deletes the stock tables (`test/staff-session.ts:35-43`).

Fixture (both files, created in `beforeEach` through `POST /api/inventory/items` with a Manager token): `Jameson` A, ml, opening `2100` at `1.1143` · `Lime` C, piece, no opening · `Syrup` B, ml, opening `500` at `0.2000`. Variant `V` = `ช้างดราฟต์ / ปกติ`, `N` = `ถั่วทอดสมุนไพร / ปกติ` (no recipe) from `seedMenu`.
`stock-deduction` `beforeEach` also: PUT `V` = [Jameson 45, Lime 1]; then `INSERT` a `menu_variant_ingredient` row (V, Syrup, 10) by SQL; then archive Syrup. "Order rows" = `reference_type = 'order_item'`. Ledger pairs are asserted as a set of `(tx_type, delta_quantity)`, never by row order (rows in one transaction share `created_at`).

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | Manager | PUT `V` `{ lines: [Jameson 45, Lime 1] }` · same again · `{ lines: [] }` | 200 + P-3 body ×2, 2 rows · 200, 0 rows | `inventory-recipes.e2e-spec.ts` |
| 2 | Manager; Syrup in `V` by SQL, then Syrup archived | the 5 P-2 cases · unknown `inventoryItemId` · random variant uuid with 1 line · `N` + [Syrup 10] · `V` + [Syrup 10, Jameson 45] | 400 ×5 · 404 · 404 · 409 `INVENTORY_ITEM_ARCHIVED` · 200; `menu_variant_ingredient` count unchanged after each failure | same |
| 3 | Staff (`พนักงาน`) | PUT `V` | 403 | same |
| 4 | Staff | order 2 × `V` | Jameson `2010.000`; 1 order row as AC 4; none for Lime / Syrup | `stock-deduction.e2e-spec.ts` |
| 5 | guest | QR order 2 × `V` | Jameson `2010.000`; 1 order row, `created_by` null | same |
| 6 | Staff | order 1 × `N` | 201; 0 order rows | same |
| 7 | `Jameson Low` A, ml, opening `30` at `1.0000`; PUT `N` = [Jameson Low 45] | order 1 × `N` | 201; Jameson Low `-15.000` | same |
| 8 | PUT `N` = [Jameson 600000000] | order 2 × `N` | 500, `code 'INTERNAL_ERROR'`; counts of `order_record`, `order_ticket`, `order_item`, order rows unchanged; Jameson `2100.000`; `visit.state` unchanged | same |
| 9 | order A: 2 × `V` on T1, ticket `pending` | `Promise.all([` Manager void of A's line, order B 1 × `V` on T2 `])` | both 2xx; Jameson `2055.000`; order rows = {usage −90, cancel +90, usage −45} | same |
| 10 | order 2 × `V`, ticket `pending` | Manager void `{ reason: 'spoiled' }` (self-approval, no PIN — `approval.service.ts:20-29`) | {cancel +90.000}; Jameson `2100.000` | same |
| 11 | order 2 × `V`; case a: `POST /api/tickets/:id/accept` · case b: accept + `/send` · case c: `POST /api/tickets/:id/flag-issue` from `pending` (`tickets.controller.ts:79`; body pattern `ticket-issue.e2e-spec.ts`) | void | per case: new rows = {usage +90.000, waste −90.000}; Jameson `2010.000` | same |
| 12 | order 2 × `V` | comp · then void the same line | comp 200, 0 new rows · void 409 `INVALID_STATE_TRANSITION`, 0 new rows; Jameson `2010.000` | same |
| 13 | order 2 × `V` on T1 **and** 2 × `V` on T2, both `pending` | Manager `POST /api/menu/items/:id/mark-unavailable` for `ช้างดราฟต์` | {cancel +90.000, cancel +90.000}, both `created_by` null; Jameson `2100.000`; Jameson's `updated_by` ≠ the Manager's id | same |
| 14 | order 2 × `V`; then PUT `V` = [Jameson 60] | void on `pending` | {cancel +90.000} (not 120); Jameson `2100.000` | same |
| 15 | order 1 × `N` | void | 0 order rows | same |
| 16 | order 2 × `V`, `pending` | two Manager voids of that line via `Promise.all` | one 200, one 409; exactly 1 `cancel` row; Jameson `2100.000` | same |
| 17 | Staff | order 2 × `V` with `Idempotency-Key` K, twice in sequence | 201 + same order id both times; 1 `usage` order row; Jameson `2010.000` | same |

All cases fail red before the build: the PUT route does not exist, so every `beforeEach` that sets a recipe fails, and `inventory-recipes` fails on the route.

## 7. Run proof  *(runproof)*
Fresh dev DB (the Jameson name must be free). zsh-safe: ids captured into quoted variables (BRIEF-081). From the repo root with `app/backend/.env` from `.env.example` (`PORT=3011`, `NODE_ENV=local`):
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
(cd app/backend && pnpm migration:run && pnpm seed:venue && pnpm seed:menu)
(cd app/backend && pnpm start:dev > /tmp/api.log 2>&1 &) ; sleep 20
curl -s localhost:3011/api/health
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
API=localhost:3011/api
PSQL="docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -tA -c"
ITEM=$(curl -s -b /tmp/j -H 'content-type: application/json' -H "Idempotency-Key: $(node -e 'console.log(crypto.randomUUID())')" \
  -d '{"name":"Jameson","category":"A","unit":"ml","containerName":"ขวด","containerSize":"700","lowStockThreshold":"1400","auto86Enabled":true,"purchaseUnit":null,"unitsPerPurchase":null,"openingQty":"2100","openingUnitCost":"1.1143"}' \
  "$API/inventory/items" | jq -r '.data.id')
VARIANT=$(eval "$PSQL \"select v.id from menu_item_variant v join menu_item i on i.id=v.menu_item_id where i.name='ช้างดราฟต์' and v.name='ปกติ'\"")
SEAT=$(eval "$PSQL \"select id from table_seat where label='T1'\"")
curl -s -b /tmp/j -X PUT -H 'content-type: application/json' -d "{\"lines\":[{\"inventoryItemId\":\"$ITEM\",\"quantity\":\"45\"}]}" "$API/menu/variants/$VARIANT/ingredients"
VISIT=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"tableSeatId\":\"$SEAT\"}" "$API/visits" | jq -r '.data.visit.id')
LINE=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"items\":[{\"variantId\":\"$VARIANT\",\"quantity\":2}]}" "$API/visits/$VISIT/orders" | jq -r '.data.tickets[0].items[0].id')
curl -s -b /tmp/j "$API/inventory/items?q=jameson" | jq -r '.data[0].quantityOnHand'      # 2010.000
curl -s -b /tmp/j -H 'content-type: application/json' -d '{"reason":"wrong_order"}' "$API/order-items/$LINE/void"
curl -s -b /tmp/j "$API/inventory/items?q=jameson" | jq -r '.data[0].quantityOnHand'      # 2100.000
eval "$PSQL \"select tx_type, delta_quantity, unit_cost_snapshot, reference_type from inventory_transaction order by created_at, tx_type\""
pkill -f 'nest start'
```
If a `jq` path returns `null`, read the raw response and use the matching path; record both in the handoff. The handoff records each command's output.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/api/openapi.json` (regenerated only). Nothing else.
- **Pre-decided:**
  - **P-1** Route `PUT /menu/variants/:id/ingredients` in a new `RecipesController` (`@Controller('menu/variants')`) inside `InventoryModule`, `@RequirePermissions('menu:write')`, `requireUuid(id, 'ไม่พบเมนู')` (as `menu/infrastructure/http/menu.controller.ts:95`). `InventoryModule` does **not** import `MenuModule`: ③ needs menu → inventory, so the reverse import would make a cycle (NEST-05). — Source: design P2 + *Code map* (Field, 2026-11-22).
  - **P-2** `ReplaceRecipeRequestSchema = { lines: RecipeLineInput[] }`, at most 50 lines (NEST-44). `RecipeLineInput = { inventoryItemId: uuid, quantity }`; quantity reuses BRIEF-085's `PositiveQuantityInputSchema` (`stock.ts:7-14`). The 5 validation cases: quantity `0` · quantity `-1` · quantity `abc` · the same `inventoryItemId` twice · 51 lines. — Source: design P2 request shape (Field, 2026-11-22) · cap: NEST-44.
  - **P-3** Response `RecipeSchema = { variantId, lines: [{ inventoryItemId, quantity }] }`, quantity at DB scale (`"45.000"`), lines ordered by `inventory_item_id`. The repository re-reads after the write. — Source: design P2 (response not specified; minimal shape matching the request), Cowork proposal, confirmed by Field at Ready.
  - **P-4** Replace. The public `replace()` has no `@Transactional()`; an inner `@Transactional()` method does, in this order:
    1. `pg_advisory_xact_lock(hashtextextended('recipe:' || $1, 0))` on the variant id (pattern `order.typeorm-repository.ts:56`).
    2. Read the requested item ids `FOR SHARE`, in `id` order. Missing → 404 `NOT_FOUND` "ไม่พบรายการสต็อก". A **newly added** id (not in the current lines) that is archived → 409 `INVENTORY_ITEM_ARCHIVED`; an archived id already in the recipe passes (ui.md S2).
    3. Delete the variant's old lines (hard delete, P-11), then insert the new ones in `inventory_item_id` order.

    A `23503` whose `driverError.constraint` is `menu_variant_ingredient_menu_item_variant_id_fkey` (Postgres default name, `StockCore.ts:62`) → 404 `NOT_FOUND` "ไม่พบเมนู", mapped in `replace()` outside the failed transaction (TX-3); any other `23503` is rethrown. An unknown variant with `{ lines: [] }` writes nothing and returns 200 `{ variantId, lines: [] }` (no menu read, P-1). Category C items are accepted. — Source: ui.md S2 decided as recommended (Field, in session, 2026-12-11) · lock order from the Dry Run, confirmed by Field at Ready.
  - **P-5** Which lines take stock: recipe lines whose item is category A or B **and** `is_active`, read from the `pessimistic_write` rows (P-9), not from the unlocked recipe join. C and archived items are skipped. `auto_86_enabled` does not matter here. — Source: Field, in session, 2026-12-11 (triage).
  - **P-6** `OrderRepository.insert` returns `{ orderId, lines: { orderItemId, variantId, quantity }[] }` (ids from `save()` in `insertItem`, `order.typeorm-repository.ts:227`). `OrderService.insert` and `insertForGuest` call `stock.deductForOrder(orderId, lines, actorId)` right after `orders.insert`, inside the same `@Transactional()`. `actorId` = CLS `userId` for staff (`OrderService` injects `ClsService`, as `sold-out.service.ts:36`), `null` for the guest path (`@Public()` routes have no CLS user). It returns a `StockDeduction { orderId, deltas: { itemId, delta }[] }` carried on `PlacedOrder`. — Source: design *Flow* + *Rules* (Field, 2026-11-22).
  - **P-7** Void / comp / sold-out:
    - `LOCK_ITEM_ADJUSTMENT_SQL` locks `FOR UPDATE OF i, t, v` and returns `t.status AS ticket_status`, so the status cannot change before commit.
    - Void on a `pending` ticket → `returnForVoidedLines([itemId], 'cancel', callerId)`: per `usage` row of that line, a `cancel` row with + its amount; items locked (P-9), `quantity_on_hand` raised.
    - Void on any other status, `issue` included → `returnForVoidedLines([itemId], 'waste', callerId)`: per `usage` row, a `usage` row with + the amount and a `waste` row with − the amount; `quantity_on_hand` not touched.
    - `OrderAdjustmentService` calls it **after** `cancelTicketIfEmpty`, as the last write. Comp → nothing (design L1: a comp counts as used).
    - `OrderRepository.cancelLines` returns `Promise<string[]>`: the ids it actually cancelled. They travel up `voidTicketGroup` → `voidTickets` → `voidVisit` → `voidLines` on the outcome types (`sold-out.types.ts`). `SoldOutService.voidLines` calls `returnForVoidedLines(ids, 'cancel', null)` **once, after the visit loop**. The CLS `userId` clear / restore moves from `voidTickets` (`sold-out.service.ts:98-106`) up to `voidLines`, so one `try` / `finally` wraps the whole visit loop **and** that call (stock rows are locked after every visit and ticket lock; `inventory_item.updated_by` is not stamped with the staff who tapped 86, P-10). `menu.setAvailability` in `toggle` runs before `voidLines`, so it is still stamped with that staff, as today.
    - Charge lines are created `sent` (`order.typeorm-repository.ts:211-217`), so a void of a charge line that has a recipe writes waste. Accepted as is.
    - A line's usage rows = `tx_type 'usage' AND delta_quantity < 0 AND reference_type 'order_item' AND reference_id = line`. A line that already has a `cancel` or `waste` row is skipped (guard against a second give-back). A line with no usage rows writes nothing. Amounts never come from the current recipe.
    - Every new row copies `unit_cost_snapshot` and the reference of the row it answers; `reason` null, `notes` null.

    — Source: Field, in session, 2026-12-11 (triage: "made" starts after `pending`; waste = usage +q / waste −q pair · Rev 2: `issue` = waste) · locking from the Dry Run, confirmed by Field at Ready.
  - **P-8** Quantities are computed in integer thousandths (`"45.000"` → `45000`), never in floating point; results are written as 3-decimal strings. `stock-quantity.ts` has no range check: an overflow surfaces from Postgres (`22003`). Amount = recipe quantity × line quantity; one `usage` row per line and item; per-item totals are summed before the save. — Source: Cowork proposal, confirmed by Field at Ready.
  - **P-9** Stock items are read with `lock: { mode: 'pessimistic_write' }`, `order: { id: 'ASC' }`, **after** every order / ticket / visit lock of the same transaction, changed in memory and written with one `save(rows)` (NEST-50, NEST-51; count mismatch throws). No `update()`, no raw `UPDATE`. The `stock-deduction.service.spec.ts` asserts that lock mode and order. AC 8's fixture: `600000000` × 2 overflows `NUMERIC(12,3)` → the transaction rolls back. — Source: NEST-50/51 · Dry Run.
  - **P-10** `usage` rows: `reason` null, `reference_type 'order_item'`, `reference_id` = line id, `unit_cost_snapshot` = the item's `average_cost` at that moment (null stays null), `created_by` = actor. `inventory_item.updated_by` stays as it was on guest and auto-void saves (`AuditSubscriber` stamps only with a CLS user, `audit.subscriber.ts:32-44`); the ledger row carries the actor. `place` / `placeAsGuest` call `stock.logDeducted(deduction)` **after** the transaction returns, so a rolled-back order logs nothing: `stock.deducted` (orderId, item ids, deltas), no guest data. No WebSocket or BullMQ emit in this slice (NEST-55). — Source: design *Observability* · NEST-55.
  - **P-11** **NEST-50 exception:** recipe replace hard-deletes old `menu_variant_ingredient` rows. The table has no `deleted_at`; what an order took lives on in its `usage` rows, and a recipe edit only affects new orders. `backend.md` stays unchanged (protected); the handoff logs the exception. — Source: Field, in session, 2026-12-11 (Rev 2).
  - **P-12** Step 5 unit proof: new cases in `order.service.spec.ts` that build `OrderService` with the `vi.mock('@nestjs-cls/transactional')` pattern (`order-adjustment.service.spec.ts:4-8`): (a) staff `place` → `deductForOrder` called with the order id, the line ids from `orders.insert` and the CLS user; (b) `placeAsGuest` → actor `null`; (c) when `orders.insert` or `deductForOrder` throws, `logDeducted` is not called. The existing `priceLines` cases stay. — Source: executor scan gap 4, confirmed by Field at Ready.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent with only Rev 1 and the repo at `origin/main` `9d11837`, 2026-12-11). BR-10 (concurrency/tx) by a second fresh agent. Rows with the resolution of each gap:

| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 2 new e2e specs | helpers `void-comp.e2e-spec.ts:31-116`, `customer-order.e2e-spec.ts:57` ✓ · `clearStaffAndVenue` stock deletes `staff-session.ts:35-43` ✓ · accept → send with `kitchenDisplayEnabled false` (`seed-venue.ts:13`, `ticket-transition.ts:31-34`) ✓ · `mark-unavailable` `menu-availability.controller.ts:17-19` ✓ | opening rows break AC 4/6 counts → **"order rows" filter** · AC 7 name clash → **`Jameson Low`** · AC 9 cannot fail (orders serialize on the business-date lock, `order.typeorm-repository.ts:56`) → **placement vs void race** · line qty, void caller/body, shared `beforeEach` → **§6 spelled out** · ledger pair order not observable → **set assertion** |
| 1 | `contracts/…/stock.ts:7-15` | `PositiveQuantityInputSchema` ✓ | none |
| 2 | new `stock-quantity.ts` | — | overflow range check would turn AC 8 into 4xx → **P-8 no range check** |
| 3 | recipe port / repo / service / controller · `inventory.module.ts:11-19` · `create-openapi-document.ts:69-146` | FK + UNIQUE `StockCore.ts:60-66` ✓ · `requireUuid` `http-input.ts:4-7` ✓ · Manager has `menu:write` (`IamCore.ts:58-68`) ✓ · route coverage dynamic (`test/route-coverage.ts`) ✓ | hard delete vs NEST-50 → **P-11 (Field)** · FK name, `requireUuid` message → **P-4, P-1** · archive / PATCH race with the archived check, `FOR KEY SHARE` deadlock with deduction → **P-4 step 2 `FOR SHARE` in id order, inserts in id order** · S2 source only in uncommitted ui.md → **P-4 Source (Field, 2026-12-11)** |
| 4 | ledger port / repo, `StockDeductionService` | `InventoryItemEntity` BaseEntity, decimal strings (`inventory-item.entity.ts:8,24,40`) ✓ · ledger entity `createdBy` (`inventory-transaction.entity.ts:5-36`) ✓ · `AuditSubscriber` CLS-only stamp ✓ | `orderId` for the log → **P-6 signature** · `reason`/`notes` on answering rows → **P-7** · log before commit → **P-10 after commit** · skip filter from unlocked rows → **P-5** |
| 5 | `order.repository.ts:17` · `order.typeorm-repository.ts:62-68,226-229` · `order.service.ts:49-75` · `order.module.ts:29-35` | line ids from `save()` ✓ · guest routes `@Public()`, no CLS user ✓ · no module cycle ✓ | none |
| 6 | `order.sql.ts:145-159` · `order.typeorm-repository.ts:140-171` · `order-adjustment.service.ts:43-78` · `sold-out.service.ts:90-126` · `order-adjustment.service.spec.ts:95,130` | Manager self-approves a void (`approval.service.ts:20-29`) ✓ | ticket not locked (`FOR UPDATE OF i, v`) → **P-7 `i, t, v`** · `cancelLines` skips silently → double give-back with a racing staff void → **P-7 returns ids + already-answered guard** · sold-out per-group return → deadlock with a placement → **P-7 one call after the loop** · return before `cancelTicketIfEmpty` breaks lock order → **P-7 last write** · `issue` from `pending` → **Field: waste** |
| 7 | — | scripts `seed:venue`, `seed:menu`, `openapi:check` (`app/backend/package.json:26-34`) ✓ · psql user/db `bar` ✓ · cookie not `secure` locally (`auth-cookies.ts:15`) ✓ | void reason `wrong_item` invalid (`orders.ts:61-68`) → **`wrong_order`** · `<…>` placeholders break zsh → **captured variables** · second run name clash → **fresh DB** |

BR-10 (TX-1 … TX-6): TX-1 → AC 9 (placement vs void), AC 16 (double void) · TX-2 → P-4 step 2, P-5, P-7 ticket lock · TX-3 → P-4 constraint match outside the transaction · TX-4 → P-10 log after commit, no emit · TX-5 → AC 17 (idempotent replay), AC 16 · TX-6 → §4 *Callers affected*.

**Known risk (pre-existing, not widened, not fixed here):** a staff void locks `order_item` (and, from P-7, `order_ticket`) before `visit` (`order.sql.ts:158`); the sold-out path locks `visit` → `order_ticket` (`lockTicket`) → `order_item`. Adding `t` joins the same cycle with the same outcome; accept → send (`lockTicket` only) forms no new cycle. A void and a sold-out on the same visit at the same moment can deadlock (Postgres aborts one with `40P01` → 500, nothing half-written). Field decides later: fix in an order-module cleanup brief, or accept.

**Spec gap found while drafting (not blocking ②):** P2 has no recipe read, but CD-16's recipe section (⑥) must show the current lines. Field decides before ⑥: add `GET /menu/variants/:id/ingredients`, or return recipes with the menu editor read.

**Builder's choice**
| Item | Bound |
|---|---|
| File split, private helper names | inside `app/backend/src/modules/inventory/` and the files in §4; `InventoryModule` exports only `StockDeductionService` |
| Ledger insert as one multi-row insert or one `save([])` | same rows; answering rows written in the same call as each other |
| `jq` paths in §7 | as written, or the path the raw response shows (recorded) |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/backend/package.json:17-34` · `app/packages/contracts/package.json:18-21` | pass |
| B | Depends-on merged · no code-map overlap | BRIEF-085 merged (`9d11837` = `origin/main`). In flight: BRIEF-065 (`app/mobile/**` + its brief), BRIEF-086 (`turbo.json` + docs). Worktrees 081, 085, docs-* merged. | pass |
| D | Run proof feasible | demo login + cookie (`auth-cookies.ts:15`) · `.env.example:1-2` · compose user `bar` | pass |
| E | Read list sections exist | design.md *Decisions*, *Flow*, *Contracts*, *Code map*, *Rules*, *Observability*, *Slices* · ui.md S1/S2 + CD-16 row `save recipe` · backend.md NEST rows · audit.md §3 | pass |

Reviewed: subagent · general-purpose · BR gaps 12 closed · BR-10 subagent · 7 TX + 6 other gaps closed (1 recorded as known risk) · 2026-12-11

**Executor scan:** `scan BRIEF-087` by Claude Code, 2026-12-11 (`.field-kit/state/kj-scan-BRIEF-087.md`), detached `origin/main` `9d11837`. Baseline: every §5 gate green on `main` (e2e 47 files / 327 tests, first run). 6 gaps:
- gap 1 (CLS `try` is per visit → one call needs the clear moved) → **P-7 clear / restore moved to `voidLines`**
- gap 2 (`sold-out.types.ts` not in §4) → **§4 row**
- gap 3 (AC 13 single visit) → **AC 13 two tables + `updated_by` check**
- gap 4 (no `OrderService` harness) → **P-12**
- gap 5 (charge lines born `sent`) → **P-7 accepted line**
- gap 6 (*Known risk* named only `order_item` / `visit`) → **§10 text**

All resolved in Rev 3.

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the two e2e files from §6; run red; commit the lock. | red output in handoff; lock pushed |
| 1 | Contracts: recipe schemas (P-2, P-3) + `stock.test.ts` cases; build contracts | contracts lint, typecheck, test green |
| 2 | `stock-quantity.ts` (P-8) + spec | unit green |
| 3 | Recipe port, `recipe.sql.ts`, repository, `RecipeService` (P-4, P-11), `RecipesController` (P-1), module wiring; add both to `create-openapi-document.ts`; `openapi:export` | `inventory-recipes` e2e green; `route-permissions` e2e green |
| 4 | Ledger port + repository, `StockDeductionService` (P-5 … P-10) with unit specs: lock mode + order, skip rules, answered-line guard, `cancel` vs `waste` rows; export it from `InventoryModule` | service specs green |
| 5 | Order side: `insert` returns lines (P-6), both insert paths deduct, log after commit (P-10); `order.module.ts` imports `InventoryModule`; `OrderService` unit cases (P-12) | P-12 cases green; AC 4–8, 17 green |
| 6 | Void / comp / sold-out (P-7): lock query `i, t, v` + `ticket_status`; `cancelLines` returns ids; ids carried up `sold-out.types.ts`; CLS clear moved to `voidLines`; the 2 call sites; `order-adjustment.service.spec.ts` fixture + constructor | AC 9–16 green; every e2e in §4 *Callers affected* still green |
| 7 | Gates (§5) + run proof (§7) + `design.md` *Slices* row ②: status `built — BRIEF-087` | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork). Triage + "made" point + waste pair + skip rules answered by Field in session. |
| 2 | 2026-12-11 | Dry Run (fresh agent) + BR-10 risk agent gaps closed: ticket lock, cancelled-ids return + answered-line guard, one sold-out return after the loop, recipe item `FOR SHARE` in id order, AC 9 → placement vs void race, AC 16 double void, AC 17 idempotent replay, "order rows" filter, run proof zsh-safe, sources on every P-item. Field in session: NEST-50 hard-delete exception (P-11), `issue` = waste. |
| 3 | 2026-12-11 | Executor scan gaps 1–6 closed: sold-out CLS clear moved to `voidLines` with the single return call, `sold-out.types.ts` in §4, AC 13 on two tables, P-12 `OrderService` unit cases, charge-line void = waste, *Known risk* names `order_ticket`. |
| 3 | 2026-12-11 | **Ready** — Field, in session, 2026-12-11 12:33 ("ready"); confirms the Cowork proposals marked "confirmed by Field at Ready" (P-3, P-4 lock order, P-7 locking + charge-line waste, P-8, P-9, P-12). |
