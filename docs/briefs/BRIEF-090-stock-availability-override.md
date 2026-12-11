# BRIEF-090 — Stock availability: a drink runs out on its own, "ยังมีของ" overrides it (stock slice ③)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Antigravity) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: stock` → [requirements](../features/stock/requirements.md) · [design](../features/stock/design.md) *Slices* ③ · [DR-048](../decisions/DR-048-staff-app-stock-access.md) A3 |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-087 — merged (`main` @ `2fd5c4a`) · **Unblocks** stock ④ (container open resolves overrides), ⑨ (POS / guest out-of-stock state) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none (one copy-map line + one test fixture in the frontend, P-14) |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | concurrency/tx (hard — I-1: a stock-driven 86 never cancels waiting orders; the order re-check and override create run under the stock lock) — **owner-accepted oversize** (Field, in session, 2026-12-11: one approved slice covering the derived 86 *and* the override) |

## 1. Goal
When a tracked ingredient runs out, every menu variant that uses it shows as out of stock, new orders for it are refused, and POS / the staff app hear about it after commit. Orders already sent or waiting are never touched. A staff member who knows there is still a bottle taps "ยังมีของ" (override): the menu item becomes orderable again until stock is back above 0. Requirements: R4, R5 · invariant I-1 · DR-048 A3.

## 2. Scope
**In:**
- Derived out-of-stock (design P3 bullet 1): computed on every read, never stored.
- `UnavailableReason` gains `'out_of_stock'` everywhere the enum is repeated (contracts menu + API error, backend error type); out-of-stock variants carry `blockedBy[]` on the staff menu read (DR-048 A3).
- Order placement refuses an out-of-stock variant with the existing `ITEM_UNAVAILABLE` (exact check under the stock lock).
- `POST /inventory/overrides { menuItemId, claimedQty? }` (create only) and the automatic clear when stock goes back above 0 (L3).
- After commit: `menu.availability_changed` (new `reason` field) from orders, voids, the 86, overrides and stock-item edits; a new `stock.low` WebSocket event to the staff room.

**Out:**
- Override list, check and resolution (`GET /inventory/overrides`, `…/check`, met / unmet at container open or count) → ④ ⑤ ⑧.
- `GET /inventory/items` for staff and `POST /inventory/restock-requests` (DR-048 A1, A2) → their own brief. Folding DR-048's Locks into `design.md` P2–P4 → planning (Cowork).
- POS / guest screens for the out-of-stock state and the ยังมีของ button → ⑨ (UI design first). Only the P-14 frontend lines.
- Push notifications or a bell-feed row for low stock (Field, in session, 2026-12-11: socket event only).
- The void ↔ sold-out lock-order risk recorded in BRIEF-087 §10.

## 3. Acceptance Criteria
- **Auto-86 tracked** = category A or B, `is_active`, `auto_86_enabled` (design P3).
- **Blocked variant** = the variant's `isAvailable` is true and its recipe has an auto-86-tracked ingredient with `quantity_on_hand ≤ 0` and no open override (`cleared_at IS NULL`) for that ingredient **and this menu item**.
- **Low-stock tracked** = category A or B and `is_active` (Field, in session, 2026-12-11).
| AC | When | Then |
|---|---|---|
| 1 | Staff `GET /api/menu/items` and `GET /api/menu/items/:id` for an item whose only variant is blocked | `availableNow false`, `unavailableReason 'out_of_stock'`; the variant has `blockedBy: [{ inventoryItemId, name, containerName, containerSize, unit }]` (P-3) |
| 2 | The ingredient at ≤ 0 is category C · has `auto_86_enabled false` · is archived · or the variant has no recipe | available as before; no `blockedBy` |
| 3 | An item with two variants, one blocked | item `availableNow true`, `unavailableReason null`; only the blocked variant has `blockedBy` |
| 4 | Blocked **and** manually 86'd · blocked **and** outside its time window | `unavailableReason 'sold_out'` · `'out_of_window'` (P-2 order); the blocked variant still has `blockedBy` |
| 5 | Guest `GET /api/customer/menu` for the AC 1 item | `availableNow false`, `unavailableReason 'out_of_stock'`; no `blockedBy` anywhere in the guest response |
| 6 | Staff or guest orders a blocked variant | 409 `ITEM_UNAVAILABLE`, `details [{ variantId, reason: 'out_of_stock' }]`; no order, ticket, line or ledger row |
| 7 | An order takes an ingredient from > 0 to ≤ 0 while an earlier order of the same drink is still `pending` | The order succeeds; the earlier ticket and its lines are unchanged (no cancel, no ledger row); the next order of that drink → 409 (I-1) |
| 8 | Stock `45.000`, recipe 45; two orders of 1 arrive at once | One 201, one 409 `ITEM_UNAVAILABLE` `out_of_stock`; stock `0.000`; one `usage` row |
| 9 | An order takes an auto-86-tracked ingredient from > 0 to ≤ 0 | After commit, one `menu.availability_changed` per menu item whose recipe uses it: `{ menuItemId, name, isAvailable, reason, autoVoided: [], notVoided: [] }` with the item's state after the change (P-9); one `stock.low` `status 'out'`. A 409 order emits neither. |
| 10 | A void gives stock back and takes the ingredient from ≤ 0 to > 0 | After commit, `menu.availability_changed` `isAvailable true`, `reason null` for each affected item |
| 11 | An order takes a low-stock-tracked ingredient from above its warning level to at or below it, still > 0 (auto-86 on or off) | One `stock.low` `status 'low'`; no `menu.availability_changed` |
| 12 | Staff `POST /api/inventory/overrides { menuItemId }` for the AC 1 item | 200 with the open overrides (P-11): one `stock_override` row per blocking ingredient (`system_qty` = stock at that moment, `claimed_qty` null, `status 'open'`, `staff_id`); the order that got 409 before, **re-sent with the same `Idempotency-Key`**, now 201 and takes stock (it goes further negative); after commit `menu.availability_changed` `isAvailable true` |
| 13 | Override with `claimedQty "700"` when exactly one ingredient blocks the item · when two do | stored as `700.000` (base units) · 400 `VALIDATION_ERROR`, nothing written |
| 14 | The same override twice in sequence · twice at once · an override and a `mark-unavailable` of the same item at once (with a `pending` line) | One row per blocking ingredient; both override calls 200 with the same rows; the override + 86 pair both complete (no 500); the repeat emits no second event |
| 15 | Override for item X; item Y uses the same ingredient | Y stays blocked (an override row names one menu item, P1 `stock_override.menu_item_id`) |
| 16 | After an override, stock goes back above 0 | Every open override of that ingredient gets `cleared_at`; `status` stays `'open'`; while stock stays ≤ 0, `cleared_at` stays null. When stock drops to ≤ 0 again the item is blocked again. |
| 17 | Override for an item with nothing blocked · unknown `menuItemId` · a caller without `menu:toggle_availability` | 200 `{ menuItemId, overrides: [] }`, nothing written, no event · 404 `NOT_FOUND` "ไม่พบเมนู" · 403 `FORBIDDEN` |
| 18 | A manual 86 / un-86 (`mark-unavailable` / `mark-available`) | Its `menu.availability_changed` now also carries `reason` (`'sold_out'` / `null`); everything else unchanged |
| 19 | `PATCH /api/inventory/items/:id` turns `auto86Enabled` off (or category to C) on an item at ≤ 0 · archive of an item at ≤ 0 · the same PATCH on an item at > 0 | After commit `menu.availability_changed` for each menu item using it (now available) · same · no event (P-16) |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/menu.ts` · `menu.test.ts` (new) | `UnavailableReasonSchema` + `'out_of_stock'`; `BlockedIngredientSchema`; `MenuItemVariantSchema.blockedBy` optional (P-3) |
| `app/packages/contracts/src/schemas/api-error.ts` | `ApiErrorDataSchema` details `reason` → `UnavailableReasonSchema` (repeated enum today, `:19`) |
| `app/packages/contracts/src/schemas/stock.ts` · `stock.test.ts` | export `QuantitySchema`; `CreateStockOverrideRequestSchema`, `StockOverrideSchema`, `StockOverrideListSchema` (P-11) |
| `app/packages/contracts/src/events/menu.ts` · `events/stock.ts` (new) · `index.ts` | event `reason` (P-9); `STOCK_LOW`, `StockLowPayloadSchema` (P-8) |
| `app/backend/src/common/filters/http-exception/http-exception.types.ts` | `ErrorData.details[].reason` → `UnavailableReason` from `@bar/contracts` (repeated union today, `:8`) |
| `app/backend/src/modules/inventory/infrastructure/persistence/stock-override.entity.ts` (new) · `inventory.entities.ts` | plain entity (P-13) |
| `app/backend/src/modules/inventory/domain/ports/stock-availability.repository.port.ts` (new) · `domain/stock-availability.errors.ts` (new, `StockBlockedError`) · `domain/stock-availability.types.ts` (new) | port, error, `BlockedIngredient`, `StockChangeSink` |
| `app/backend/src/modules/inventory/infrastructure/persistence/stock-availability.typeorm-repository.ts` (new) + `stock-availability.sql.ts` | blocked read, open overrides, override insert, clear — all through `txHost.tx` (P-4) |
| `app/backend/src/modules/inventory/application/stock-availability.service.ts` (new) + `.spec.ts` | `blockedFor`, `variantsUsing`, `createOverride`, sink registration (P-4, P-10, P-16) |
| `app/backend/src/modules/inventory/application/stock-deduction.service.ts` · `.spec.ts` · `domain/ports/stock-ledger.repository.port.ts` · `stock-ledger.typeorm-repository.ts` · `stock-ledger.query.spec.ts` · `domain/stock-ledger.types.ts` | `ILedgerItem` + `name`, `auto86Enabled`, `lowStockThreshold`; `PlacedLine.menuItemId`; blocked check under the lock (P-5); crossings (P-7); clear (P-12) |
| `app/backend/src/modules/inventory/application/stock-item.service.ts` · `.spec.ts` | `archive` split public → private `@Transactional`; after-commit sink call on a tracked-ness change at ≤ 0 (P-16) |
| `app/backend/src/modules/inventory/inventory.module.ts` | bind the port; `exports: [StockDeductionService, StockAvailabilityService]` |
| `app/backend/src/modules/menu/menu.module.ts` · `application/menu-catalog.service.ts` · `menu-catalog.types.ts` · `menu-availability.ts` · `menu-catalog.service.spec.ts` · `menu-availability.spec.ts` | import `InventoryModule`; reason order + `blockedBy` on list / detail / `getOrderable`; `OrderableVariant.menuItemId` (P-2, P-4) |
| `app/backend/src/modules/customer/application/customer-menu.service.ts` | guest variants mapped field by field, no `blockedBy` (P-3) |
| `app/backend/src/modules/order/application/order-lines.ts` · `domain/order.types.ts` · `order.typeorm-repository.ts` | export `unavailable()`; `menuItemId` path (P-6) |
| `app/backend/src/modules/order/application/order.service.ts` · `order.types.ts` · `order.service.spec.ts` | `StockBlockedError` → `ITEM_UNAVAILABLE` (P-5); publish crossings inside the existing `publish` try |
| `app/backend/src/modules/order/application/stock-events.publisher.ts` (new) + `.spec.ts` | `publish(change, skipMenuItemId?)`, `publishItems(menuItemIds)`; registers itself as the inventory sink (P-9, P-16) |
| `app/backend/src/modules/order/application/order-adjustment.service.ts` · `order-adjustment.types.ts` · `.spec.ts` · `sold-out.service.ts` · `sold-out.types.ts` | carry crossings out of the transaction; 86 event `reason`; 86 publishes its own event first (AC 18, P-9) |
| `app/backend/src/modules/order/infrastructure/http/stock-overrides.controller.ts` (new) · `application/stock-override.service.ts` (new) + `.spec.ts` · `order.module.ts` | `POST /inventory/overrides`, `@HttpCode(200)`; the override transaction (P-10) |
| `app/frontend/src/app/customer/cart/_components/CartLineRow.tsx` · `app/frontend/src/app/pos/orders/_components/OrdersBoard.test.tsx` · `app/frontend/src/hooks/useMenuLive.test.ts` | P-14 only |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | add the controller; regenerate |
| `app/backend/test/stock-availability.e2e-spec.ts` · `stock-override.e2e-spec.ts` (new) | AC 1–11, 18, 19 · AC 12–17 |
| `docs/features/stock/design.md` | last step: *Slices* row ③ status only |

**`menuItemId` path (P-6):** `OrderableVariant.menuItemId` → `PricedLine.menuItemId` (`priceOne`, `order-lines.ts:55-69`) → inserted line (`order.typeorm-repository.ts:225`, `domain/order.types.ts:42-46`) → `PlacedLine.menuItemId` (`inventory/domain/stock-ledger.types.ts`).

**Callers affected (TX-6)** — the handoff lists each with its result:
- `MenuCatalogService.getOrderable` → `OrderService` (staff + guest) · `listItems` / `getItem` → `MenuController`, `CustomerMenuService`, `MenuWriteService` (`menu-write.service.ts:64,78,124`, `:124` inside its save transaction) · `setAvailability` → `toItem` inside the 86 transaction (`SoldOutService`).
- `StockDeductionService.deductForOrder` / `returnForVoidedLines` (now returns a `StockChange`) → `OrderService`, `OrderAdjustmentService`, `SoldOutService`; `ILedgerItem` port.
- `StockItemService.update` / `archive` → `StockItemsController`.
- `MenuAvailabilityChangedPayload` → `useMenuLive.ts`, `useBoardEvents.ts:57` (`safeParse`).
- Specs whose constructors change: `menu-catalog.service.spec.ts`, `order.service.spec.ts`, `order-adjustment.service.spec.ts`, `stock-deduction.service.spec.ts`, `stock-item.service.spec.ts`.
- e2e that must stay green unchanged: `menu`, `menu-write`, `menu-sold-out`, `customer-order`, `customer-ws`, `order`, `void-comp`, `inventory-items`, `inventory-recipes`, `stock-deduction`.

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/stock/requirements.md` | R4, R5 · I-1 | what this slice delivers |
| `docs/features/stock/design.md` | *Decisions* rows L3, L4, "Stock-driven 86 for new orders only", "Auto-86 event … after commit" · *Contracts* P1 `stock_override` bullet · P2 *Override* line (create only) · P3 bullets 1–3 and 5 · *Code map* row `stock-availability.service.ts` · *Rules* · *Observability* · *Slices* row ③ | what to build against |
| `docs/decisions/DR-048-staff-app-stock-access.md` | Option A3 · *If Approved — Locks* P3 line | `blockedBy[]`, `claimedQty` rule |
| `docs/briefs/BRIEF-087-stock-recipe-deduction.md` | §9 P-6, P-7, P-9 | the deduction / lock order this brief extends |
| `docs/rules/backend.md` | NEST-02, NEST-05, NEST-11, NEST-55, NEST-71, NEST-94 | ports, sink pattern, emits after commit |
| `docs/rules/audit.md` | §3 TX-1 … TX-6 | the checklist the audit answers |

## 5. Gates
**Setup** (a fresh worktree has nothing installed — run before the baseline, zsh-safe):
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
pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test && pnpm --filter @bar/mobile typecheck
```
One command at a time. `test:e2e` with no dev backend running. BRIEF-089 (slip ledger) is in flight and also touches `docs/api/openapi.json`, `create-openapi-document.ts` and the contracts barrel: whichever merges second rebases and regenerates the OpenAPI file.

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits them as `test(BRIEF-090): acceptance (red)`. Setup mirrors `test/stock-deduction.e2e-spec.ts` (BRIEF-087): **insert an Owner first** (`PermissionsGuard` enforces only once an Owner exists), Manager + Staff sessions, `seedVenue`, `seedMenu`, items through `POST /api/inventory/items`, recipes through `PUT /api/menu/variants/:id/ingredients`. Events: a staff socket client on the `/staff` namespace as `test/menu-sold-out.e2e-spec.ts:380` does.

Fixture (`beforeEach`): `Jameson` A, ml, container ขวด 700, threshold `100`, `auto86Enabled true`, opening `45` at `1.0000` · `V` = `ช้างดราฟต์ / ปกติ`, recipe [Jameson 45] · `W` = `โอลด์แฟชั่น` (the only seeded item with two variants, `seed-menu-catalog.ts:93-96`), recipe [Jameson 45] on its first variant only. Per-test extras are named in the row.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | order 1 × `V` (Jameson → 0) | staff list + detail | as AC 1; `blockedBy[0]` = `{ Jameson id, 'Jameson', 'ขวด', '700.000', 'ml' }` | `stock-availability.e2e-spec.ts` |
| 2 | four items at 0 (no opening): `Lime` C · `Gin` A `auto86Enabled false` · `Rum` A then archived (its recipe row inserted by SQL before archive) · plus one variant with no recipe; recipes: สิงห์ดราฟต์ [Lime 1] · ลีโอขวด [Gin 45] · เนโกรนี [Rum 45] · ไฮบอลมะนาวโซดา none | staff list | all four available, no `blockedBy` | same |
| 3 | order 1 × `V` (→ 0) | staff detail of `W` | as AC 3 | same |
| 4 | (a) order 1 × `V` (→ 0), `POST /api/tickets/:id/accept` so the 86 does not auto-void it, then `mark-unavailable` on ช้างดราฟต์; assert Jameson still `0.000` · (b) Clock overridden to `FRIDAY_2300` as `menu.e2e-spec.ts:23,34`; Jameson 0 in the recipe of `ลีโอ 4 ขวด + ถังน้ำแข็ง` (window 17:00–21:00, `seed-menu-catalog.ts:68-72`) | detail | (a) `'sold_out'` · (b) `'out_of_window'`; `blockedBy` present in both | same |
| 5 | Jameson 0; guest session (pattern `customer-order.e2e-spec.ts`) | guest menu | as AC 5; the serialized response does not contain `blockedBy` | same |
| 6 | Jameson 0 | staff order 1 × `V` · guest order 1 × `V` | 409 + details as AC 6; row counts unchanged | same |
| 7 | Jameson created with opening 90; order A 1 × `V` stays `pending` | order B 1 × `V` (→ 0) · then order C | B 201; A's ticket status and lines unchanged, no `cancel` row · C 409 | same |
| 8 | Jameson 45 | `Promise.all` of two orders 1 × `V` on two seats | statuses {201, 409}; Jameson `0.000`; one `usage` row | same |
| 9 | Jameson 45 | order 1 × `V` · then a 409 order | events as AC 9 for `V`'s item **and** `W` (`W` stays available, `reason null`); `stock.low` `status 'out'` · the 409 emits nothing | same |
| 10 | AC 9 state | void the `pending` line | `menu.availability_changed` `isAvailable true`, `reason null` for `V`'s item | same |
| 11 | Jameson opening 145 (threshold 100); separately `Gin` A `auto86Enabled false`, threshold 100, opening 145, in `ลีโอขวด` [Gin 45] | order 1 × `V` (→ 100) · order 1 × ลีโอขวด (→ 100) | one `stock.low` `status 'low'` each; no availability event | same |
| 18 | — | `mark-unavailable` · `mark-available` on ช้างดราฟต์ (no pending lines) | event `reason 'sold_out'` · `null` | same |
| 19 | Jameson 0 (order 1 × `V`) | `PATCH` Jameson whole form with `auto86Enabled false` · (fresh fixture) archive Jameson at 0 · `PATCH` an item at 45 | `menu.availability_changed` for `V`'s item and `W`, `isAvailable true` · same · no event | same |
| 12 | order 1 × `V` (→ 0); order 1 × `V` with `Idempotency-Key` K → 409 | Staff override `V`'s item · re-send the 409 order with K | as AC 12; second send 201; Jameson `-45.000` | `stock-override.e2e-spec.ts` |
| 13 | Jameson 0; `Syrup` B, ml, `auto86Enabled true`, no opening — then `PUT` `V` = [Jameson 45, Syrup 10] | `claimedQty "700"` with `V`'s recipe [Jameson 45] only · with [Jameson 45, Syrup 10] | `700.000` stored · 400, nothing written | same |
| 14 | Jameson 0 (order A 1 × `V` stays `pending`) | override twice · `Promise.all` of two overrides · `Promise.all` of override + `mark-unavailable` on ช้างดราฟต์ | as AC 14 | same |
| 15 | Jameson 0 | override `V`'s item | `W`'s first variant still has `blockedBy`; `V` available | same |
| 16 | order A 1 × `V` (→ 0, stays `pending`); override; order B (→ −45) | void B (→ 0) · void A (→ 45) · order C (→ 0) · order D | after void B: `cleared_at` null · after void A: `cleared_at` set, `status 'open'` · C 201 · D 409 `out_of_stock` | same |
| 17 | nothing blocked · random uuid · `insertStaff(ds, 'NoGroup', null)` (`staff-session.ts:10,18`) | override | 200 `[]`, no row, no event · 404 with message `ไม่พบเมนู` · 403 | same |

All cases fail red before the build: the reason, `blockedBy`, the route, the events and the item-edit events do not exist (AC 17's 404 asserts the message, which the unknown-route 404 does not carry).

Unit cases (not in the lock): `stock-deduction.service.spec` — `StockBlockedError` thrown before any write; `stock-events.publisher.spec` — a failing read is logged and never thrown; `stock-override.service.spec` — the menu share lock (`getOrderable` with `lock: 'share'`) is taken before `createOverride`; no publish when nothing was inserted.

## 7. Run proof  *(runproof)*
Fresh dev DB. Same start and capture pattern as BRIEF-087 §7 (zsh-safe variables, `jq`).
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
(cd app/backend && pnpm migration:run && pnpm seed:venue && pnpm seed:menu)
(cd app/backend && pnpm start:dev > /tmp/api.log 2>&1 &) ; sleep 20
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
API=localhost:3011/api
PSQL="docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -tA -c"
ITEM=$(curl -s -b /tmp/j -H 'content-type: application/json' -H "Idempotency-Key: $(node -e 'console.log(crypto.randomUUID())')" \
  -d '{"name":"Jameson","category":"A","unit":"ml","containerName":"ขวด","containerSize":"700","lowStockThreshold":"100","auto86Enabled":true,"purchaseUnit":null,"unitsPerPurchase":null,"openingQty":"45","openingUnitCost":"1.0000"}' \
  "$API/inventory/items" | jq -r '.data.id')
VARIANT=$(eval "$PSQL \"select v.id from menu_item_variant v join menu_item i on i.id=v.menu_item_id where i.name='ช้างดราฟต์' and v.name='ปกติ'\"")
MENUITEM=$(eval "$PSQL \"select menu_item_id from menu_item_variant where id='$VARIANT'\"")
SEAT=$(eval "$PSQL \"select id from table_seat where label='T1'\"")
curl -s -b /tmp/j -X PUT -H 'content-type: application/json' -d "{\"lines\":[{\"inventoryItemId\":\"$ITEM\",\"quantity\":\"45\"}]}" "$API/menu/variants/$VARIANT/ingredients"
VISIT=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"tableSeatId\":\"$SEAT\"}" "$API/visits" | jq -r '.data.visit.id')
curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"items\":[{\"variantId\":\"$VARIANT\",\"quantity\":1}]}" "$API/visits/$VISIT/orders" | jq -r '.status'      # 201
curl -s -b /tmp/j "$API/menu/items/$MENUITEM" | jq '{availableNow: .data.availableNow, reason: .data.unavailableReason, blockedBy: .data.variants[0].blockedBy}'
curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"items\":[{\"variantId\":\"$VARIANT\",\"quantity\":1}]}" "$API/visits/$VISIT/orders" | jq '{status, code, details: .data.details}'   # 409 out_of_stock
curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"menuItemId\":\"$MENUITEM\"}" "$API/inventory/overrides" | jq '.data'
curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"items\":[{\"variantId\":\"$VARIANT\",\"quantity\":1}]}" "$API/visits/$VISIT/orders" | jq -r '.status'      # 201
eval "$PSQL \"select system_qty, claimed_qty, status, cleared_at from stock_override\""
grep -E 'stock\.(deducted|override)' /tmp/api.log
pkill -f 'nest start'
```
`stock.low` is a socket event only (P-8) and is not in the log; the e2e proves it. If a `jq` path returns `null`, record the raw response and the path used. The handoff records each output.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/api/openapi.json` (regenerated only). Nothing else.
- **Pre-decided:**
  - **P-1** Module graph: `MenuModule` imports `InventoryModule`; `InventoryModule` imports neither `MenuModule` nor `OrderModule` (BRIEF-087 P-1). Inventory never reads a menu table: callers pass `{ variantId, menuItemId }` pairs. Inventory reaches the after-commit publisher through a registered sink (`registerChangeSink`, pattern `NotificationsService.registerTabSink`), which `StockEventsPublisher` registers on module init. — Source: design *Code map*, NEST-05 ("decouple with a sink / event").
  - **P-2** Reason order for an item: manual `sold_out` (item or category) > `out_of_window` > `out_of_stock`. An item is `out_of_stock` when it has at least one variant with `isAvailable true` and **every** such variant is blocked. A variant's `isAvailable` stays the manual flag on every read. `getOrderable` sets a blocked variant to `availableNow false`, `unavailableReason 'out_of_stock'`; a manually turned-off variant stays `sold_out`. — Source: design P3 ("manual `sold_out` wins"); window vs stock order: Cowork proposal, confirmed by Field at Ready.
  - **P-3** Contracts: `UnavailableReasonSchema = ['sold_out','out_of_window','out_of_stock']`, reused by `ApiErrorDataSchema` and the backend `ErrorData` type (no repeated unions). `BlockedIngredientSchema = { inventoryItemId, name, containerName (nullable), containerSize (`QuantitySchema`, nullable), unit }`. `MenuItemVariantSchema.blockedBy` is **optional**: present on every blocked variant of the staff read, whatever the item-level reason (its own variant-level reason is `out_of_stock`, DR-048 A3). The guest menu maps variants field by field (`CustomerMenuVariantSchema`) and never sends `blockedBy`. — Source: DR-048 A3 (Field, 2026-12-11) · guest: Cowork proposal, confirmed by Field at Ready.
  - **P-4** `StockAvailabilityService.blockedFor(pairs) → Map<variantId, BlockedIngredient[]>`: one query per call, no lock, through `txHost.tx` (no second pool connection inside a transaction). `listItems`, `getItem`, `setAvailability` and `getOrderable` call it **once** with all their pairs and pass the map to `toItem` / `toOrderable`. — Source: design P3 bullet 1 (Field, 2026-11-22).
  - **P-5** Exact check at placement: in `deductForOrder`, after `lockItems` and **before** any write, a line is blocked when its recipe has an item that is auto-86 tracked **as read from the locked row** (`ILedgerItem` gains `auto86Enabled`, `name`, `lowStockThreshold`; `lockItemsQuery` spec updated), has locked `quantity_on_hand ≤ 0` (value before this order) and has no open override for `(item, line.menuItemId)` (plain SELECT after the lock). Any blocked line → `StockBlockedError(variantIds)` inside the transaction. `place` / `placeAsGuest` catch **only** `StockBlockedError` (`instanceof`), outside the transaction, and throw `unavailable(details)` from `order-lines.ts` with `reason 'out_of_stock'`; every other error passes through unchanged. The unlocked `getOrderable` check stays as the early path. — Source: design P3 bullet 3 + I-1 (Field, 2026-11-22) · mechanism: Cowork proposal, confirmed by Field at Ready.
  - **P-6** Lock order stays BRIEF-087 P-9 (stock rows last, id order). `PlacedLine` gains `menuItemId` along the path in §4.
  - **P-7** `StockDeduction` gains `crossings`; `returnForVoidedLines` returns `StockChange { crossings }`. A crossing = `{ inventoryItemId, name, before, after, lowStockThreshold, auto86Tracked, lowTracked }` for each item whose `quantity_on_hand` moved, read from the locked row. Callers carry it out of the transaction (`PlacedOrder`, `AdjustmentOutcome`, `ToggleOutcome`) and hand it to `StockEventsPublisher` after commit. A waste void moves no stock and returns no crossings. — Source: design *Flow* steps 7–8 + NEST-55.
  - **P-8** `stock.low`: `STOCK_LOW = 'stock.low'` in `events/stock.ts`, payload `{ inventoryItemId, name, quantityOnHand, lowStockThreshold, status: 'low' | 'out' }`, `emitToStaff`, for a **low-stock-tracked** item (A/B, active — auto-86 not required): `out` when `before > 0` and `after ≤ 0`; `low` when `after > 0`, threshold set, `before > threshold`, `after ≤ threshold`. No push, no `notification` row, no log line. — Source: Field, in session, 2026-12-11 (socket only; all active A/B items).
  - **P-9** `menu.availability_changed` gains `reason: UnavailableReasonSchema.nullable()`. `StockEventsPublisher.publish(change, skipMenuItemId?)`: for every auto-86-tracked crossing of 0 (either direction) → `variantsUsing(itemIds)` → `getOrderable(variantIds, now)` **without** `lock` for the menu item ids → `getItem` per item → emit `{ menuItemId, name, isAvailable: availableNow, reason: unavailableReason, autoVoided: [], notVoided: [] }` for every menu item using the ingredient (even when its own state did not flip). `publishItems(menuItemIds)` emits the same shape for given items. The publisher runs only after the `@Transactional` method has returned, uses plain reads, and catches and logs (warn) every error — it never throws (in `OrderService` it runs inside the existing `publish` try). The 86 emits its own event first and passes its item as `skipMenuItemId`. `SoldOutService.publish` sends `reason 'sold_out'` / `null`. — Source: design P3 bullet 5 + DR-031 transaction boundary · emit-per-affected-item: Cowork proposal, confirmed by Field at Ready.
  - **P-10** Override route `POST /inventory/overrides` in `StockOverridesController` **inside `OrderModule`**, next to the manual 86, `@RequirePermissions('menu:toggle_availability')`, `@HttpCode(200)`. It calls a new `StockOverrideService` (OrderModule), which owns the transaction because the menu lock and the stock writes must share it:
    1. Public `create`: `getItem(menuItemId)` → 404 `NOT_FOUND` "ไม่พบเมนู".
    2. Private `@Transactional()`: `getOrderable(variantIds, now, { lock: 'share' })` **first**, so `menu_item` is share-locked before any stock lock — the same menu → stock order as placement and the 86. (Without it, the FK check on the `stock_override` insert takes `KEY SHARE` on `menu_item` after the stock locks and deadlocks with a concurrent 86 of the same item.) Then `StockAvailabilityService.createOverride(menuItemId, pairs, staffId, claimedQty)`, which has no `@Transactional` of its own and joins this one through `txHost`: lock the recipe's auto-86-tracked items `pessimistic_write` in id order → blocking = locked `≤ 0` with no open override for this menu item (SELECT after the lock) → insert one row each (`system_qty` = locked qty, `claimed_qty`, `status 'open'`, `staff_id`) → return the open rows and whether any was inserted.
    3. After commit, in `create`: `publishItems([menuItemId])` and the `stock.override` log (P-15) **only when at least one row was inserted**.

    No DB error is caught inside the transaction. **Every** insert or update of `stock_override` (here and in ④ ⑤ ⑧) runs while holding `FOR UPDATE` on that `inventory_item` (the table has no unique index). — Source: design P2 *Override* + P3 · placement and lock order: Cowork proposal from the Dry Run, confirmed by Field at Ready.
  - **P-11** Override request `{ menuItemId: uuid, claimedQty?: quantity > 0 }` (`PositiveQuantityInputSchema`). `claimedQty` with more than one blocking ingredient (union across the item's variants) → 400 `VALIDATION_ERROR`, nothing written. Response 200 `StockOverrideList = { menuItemId, overrides: [{ id, inventoryItemId, systemQty, claimedQty, createdAt }] }` = the item's open overrides after the call, ordered by `inventory_item_id`. Nothing blocked → 200 with the item's open overrides (`[]` when there are none). A repeat (any `claimedQty`) returns the existing rows unchanged. No `Idempotency-Key`. — Source: DR-048 A3 (Field, 2026-12-11) · response shape: Cowork proposal, confirmed by Field at Ready.
  - **P-12** Clear (L3): inside `applyEntries`, after the save, items whose `before ≤ 0` and `after > 0` (still holding their `FOR UPDATE`) get `cleared_at = now()` (DB time) on their open overrides. `status` is not touched (resolution is ④). Later paths that raise stock call the same repository method under the same lock. — Source: design *Decisions* L3 (Field, 2026-11-22).
  - **P-13** `stock_override` entity is plain (no `BaseEntity`: the table has no audit or `updated_at` columns, `StockCore.ts:123-139`), like `inventory_transaction`.
  - **P-14** Frontend, only these lines: `CartLineRow.tsx` `REASON` map + `out_of_stock: "หมดแล้ว — ลบออกเพื่อสั่งต่อ"` (same copy as `sold_out`, `:11`); `OrdersBoard.test.tsx:220` and `useMenuLive.test.ts` payload fixtures + `reason`. — Source: Cowork proposal, confirmed by Field at Ready.
  - **P-15** Log `stock.override` `{ menuItemId, itemIds, staffId, systemQty, claimedQty }` after commit (design *Observability*); no guest data. — Source: design *Observability*.
  - **P-16** Stock-item edits (Field, in session, 2026-12-11: send the event): `StockItemService.update` and `archive` (split into public → private `@Transactional`) compare the locked row before and after. When the item's auto-86 tracked state changed (category, `auto86Enabled` or `isActive`) **and** its `quantity_on_hand ≤ 0`, the public method calls the registered sink with the item id after commit; `StockEventsPublisher` emits per menu item using it (same path as P-9). Otherwise no event. — Source: Field, in session, 2026-12-11.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent with only Rev 1 and the repo at `main` `2fd5c4a`, 2026-12-11). BR-10 (concurrency/tx) by a second fresh agent. Gaps and their resolution:

| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 2 new e2e specs | `insertStaff(…, null)` `staff-session.ts:7-25` ✓ · staff socket `menu-sold-out.e2e-spec.ts:380` ✓ · Clock override `menu.e2e-spec.ts:23,34` ✓ · `clearStaffAndVenue` deletes `stock_override` (`staff-session.ts:38`) ✓ · `โอลด์แฟชั่น` two variants (`seed-menu-catalog.ts:93-96`) ✓ | AC 16 could never exceed 0 → **new sequence** · AC 4 sold_out auto-void returned stock → **accept first** · AC 13 Syrup untracked → **`auto86Enabled true`, added only in AC 13** · window method, AC 2 items, `W` → **named** · AC 17 404 already green → **assert message** · 403 caller → **`insertStaff(…, null)`** · AC 12 retry → **same Idempotency-Key** |
| 1 | contracts · `CartLineRow.tsx:10-13,34` | `CustomerMenuVariantSchema` strict (`customer.ts:38-44`) ✓ · `PositiveQuantityInputSchema` ✓ | reason enum repeated in `api-error.ts:19` and `http-exception.types.ts:8` → **§4 rows, P-3** · required `reason` breaks `OrdersBoard.test.tsx:220` / `useBoardEvents.ts:57` → **P-14 fixtures, TX-6** · `QuantitySchema` private → **export** · copy → **P-14 sentence** |
| 2 | inventory entity / port / repo / service | DDL `StockCore.ts:123-139` ✓ · `autoLoadEntities` ✓ | `txHost` vs injected repo → **P-4 `txHost.tx`** |
| 3 | menu catalog + customer menu | records carry item + variant ids (`menu.types.ts:19-50`) ✓ · no module cycle ✓ | N queries in `listItems` → **P-4 once per call** · variant-level rules → **P-2, P-3** |
| 4 | deduction + order path | throw inside `@Transactional` rejects after rollback into `place` ✓ · guest wrapper rethrows (`customer-order.service.ts:69-71`) ✓ | "tracked" undefined, `ILedgerItem` lacks fields → **P-5, P-7** · `StockChange` vs `StockDeduction` → **P-7** · `cleared_at` time source → **P-12 `now()`** · `menuItemId` path → **§4** · catch scope → **P-5 `instanceof` only** |
| 5 | publisher + call sites | `emitToStaff` ✓ · sold-out e2e uses `objectContaining` ✓ | publisher errors after a committed void / 86 → **P-9 catch + warn** · locked reads in publisher → **P-9 plain reads** · duplicate 86 event → **`skipMenuItemId`** · `sold-out.types.ts`, `order-adjustment.types.ts` → **§4** |
| 6 | override controller · `order.module.ts` · openapi script | `getItem` 404 ✓ · permission held by all three default groups (`IamCore.ts:59,81,96-116`) ✓ · POST default 201 → **`@HttpCode(200)`** | **deadlock** override ∥ 86 via the FK `KEY SHARE` on `menu_item` → **P-10 menu share lock first + AC 14 case** · no-op event → **only when a row was inserted** · `stock.override` log → **P-15** |
| 7 | gates, proof | scripts ✓ · jq paths ✓ | `stock.low` not in logs → **grep `deducted|override`** |

BR-10 (TX-1 … TX-6): TX-1 → AC 8, AC 14 (item lock; every `stock_override` write under it, P-10) · TX-2 → P-5 (tracked from locked row), P-10 (menu share lock first), P-12 (clear only on a 0-crossing, under lock) · TX-3 → P-5 (`instanceof` only, outside the transaction), P-10 (no DB error caught) · TX-4 → P-9 (after the transactional method returns, never throws), P-15 · TX-5 → AC 12 (409 then same key → 201; a 409 is never cached, `orders.controller.ts:82-84`, `customer-order.service.ts:45-47`), AC 14 · TX-6 → §4 *Callers affected*.

Scope answered by Field in session (2026-12-11): `stock.low` for all active A/B items (P-8) · stock-item edits send the event (P-16, AC 19). Accepted: the early unlocked `getOrderable` check can 409 slightly early in a narrow race; the exact check never accepts wrongly.

**Builder's choice**
| Item | Bound |
|---|---|
| File split, private helper names | inside the folders of the §4 files; `InventoryModule` exports only the two services |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/backend/package.json` (test:e2e, openapi:check) · frontend / mobile / contracts typecheck + test | pass |
| B | Depends-on merged · no code-map overlap | BRIEF-087 merged (`3e141dd`), `main` `2fd5c4a`. In flight: BRIEF-065 (`app/mobile/**`), BRIEF-089 worktree (no commits yet; shares `openapi.json`, OpenAPI script, contracts barrel → rebase + regenerate, §5) | pass |
| D | Run proof feasible | demo login · `.env.example` · compose user `bar` · jq paths match envelopes | pass |
| E | Read list sections exist | design.md *Decisions*, *Contracts* P1–P3, *Code map*, *Rules*, *Observability*, *Slices* · DR-048 Option A3 + Locks · BRIEF-087 §9 | pass |

`Reviewed: subagent · general-purpose · BR gaps 20 closed · 2026-12-11` (+ `BR-10 risk: subagent · 12`). The builder walks again at `execute` §1b (workflow Rev 25: the builder brief check replaces `scan`); gaps it closes with the owner bump the Revision.

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the two e2e files from §6; run red; commit the lock. | red output in handoff; lock pushed |
| 1 | Contracts + the repeated enums: reason, `BlockedIngredient`, variant `blockedBy`, `ApiErrorDataSchema`, backend `ErrorData`, override DTOs, `QuantitySchema` export, `stock.low`, event `reason` (P-3, P-8, P-9, P-11) + tests; frontend P-14 lines | contracts green; backend + frontend typecheck green; frontend test green |
| 2 | Inventory: override entity, availability port + repository + `blockedFor` / `variantsUsing` (P-4, P-13); `ILedgerItem` fields (P-5) | unit green |
| 3 | Menu: `MenuModule` imports `InventoryModule`; one `blockedFor` per call; reason order (P-2); guest mapping (P-3) | AC 1–5 green; `menu`, `menu-write`, `customer-order` e2e green |
| 4 | Deduction: blocked check under the lock + `StockBlockedError` (P-5, P-6); crossings (P-7); clear (P-12); `menuItemId` path; `OrderService` catch | AC 6–8 green; `stock-deduction` e2e green |
| 5 | `StockEventsPublisher` + sink (P-1, P-8, P-9) wired into order, void and 86 after commit; 86 `reason` + `skipMenuItemId`; stock-item edits (P-16) | AC 9–11, 18, 19 green; publisher spec green |
| 6 | Override: `createOverride` (inventory), `StockOverrideService` + controller (OrderModule) (P-10, P-11, P-15), openapi script + export | AC 12–17 green; `route-permissions` green |
| 7 | Gates (§5) + run proof (§7) + `design.md` *Slices* row ③ status `built — BRIEF-090` | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork). Triage by Field in session: one brief (owner-accepted oversize), `stock.low` socket event only. |
| 2 | 2026-12-11 | Dry Run (fresh agent, 20 gaps) + BR-10 agent (6 TX + 6 other) closed: override takes the menu share lock first (deadlock with the 86), tracked read from the locked row, publisher after commit and never throws, repeated reason enums, frontend fixtures, fixtures for AC 2/4/13/16/17, AC 12 idempotent retry, AC 14 override ∥ 86, P-15 log. Field in session: `stock.low` for all active A/B items; stock-item edits send the event (P-16, AC 19). |
| 2 | 2026-12-11 | Kit Rev 25 format: §5 *Setup* / *Gates* split; `scan` line removed (builder brief check at `execute` §1b). |
| 3 | 2026-12-11 | Implementer → kj (Antigravity) — Field, in session. **Ready** — Field, in session, 2026-12-11 14:46 ("ready"); confirms the Cowork proposals marked "confirmed by Field at Ready" (P-2, P-3 guest, P-5 mechanism, P-9 emit-per-item, P-10 placement + lock order, P-11 response, P-14). |
