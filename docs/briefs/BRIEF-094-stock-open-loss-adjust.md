# BRIEF-094 — Stock open + loss: "เปิดของใหม่", what went missing, adjust and history (stock slice ④)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: stock` → [requirements](../features/stock/requirements.md) · [design](../features/stock/design.md) *Slices* ④ |
| **Status** | Ready · **Revision** 5 |
| **Depends on** | BRIEF-090 — merged (`main` @ `6d62154`) · BRIEF-091 (purchasing) not merged — it also appends to `errors.ts` and touches the OpenAPI script / file: whichever merges second rebases, appends its error code after the other's and regenerates `openapi.json` · **Unblocks** stock ⑤ (count), ⑦ ⑧ (CD-17 screens) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | concurrency/tx + idempotency (hard — open, undo and adjust change stock and overrides under the item lock; open and adjust are repeat-safe by client key) — **owner-accepted oversize** (Field, in session, 2026-12-11: one approved slice) |

## 1. Goal
The bartender taps "เปิดของใหม่" when starting a new bottle. The system works out how much of the previous bottle was used (sold + comp + waste) and how much is missing, flags it against the venue threshold, writes the missing amount off as a loss, and settles any "ยังมีของ" claims on that item. A wrong tap can be undone within 5 seconds. The owner sees losses by item and by bottle, explains part of a loss, adjusts stock with a reason, and reads the stock history. Requirements: R5 (resolution), R6, R8 (adjust).

## 2. Scope
**In:**
- `POST /inventory/items/:id/open` · `DELETE /inventory/opens/:id` (undo ≤ 5 s, same opener).
- Loss maths L1, loss row, override resolution L2 at open.
- `GET /inventory/loss` · `GET /inventory/items/:id/loss` · `POST /inventory/opens/:id/explanations`.
- `POST /inventory/items/:id/adjustments` · `GET /inventory/transactions`.
- `venue.loss_threshold_pct` on `GET /venue` and `PATCH /venue/settings` (ui.md S4, backend only).
- After commit: `stock.low` / `menu.availability_changed` for stock moved by an open (loss), an undo or an adjust (BRIEF-090 publisher).

**Out:**
- Count (⑤), override list / check (⑧), all CD-17 screens (⑦ ⑧), the settings-page field for the threshold (UI slice).
- `stock-cost.query` for expenses-pnl.
- A guard against two different bartenders opening the same item seconds apart with different client keys (§10 *Accepted*).

## 3. Acceptance Criteria
- **Used** (L1) for an interval = − Σ `delta_quantity` of the item's `usage`, `cancel` and `waste` rows with `created_at` inside it (sold + comp + waste; a void before made nets to 0), floored at 0 (P-2).
- **Previous open** = the item's latest open with `undone_at IS NULL`, ordered by `opened_at DESC, id DESC`.
- Timestamps that bound an interval are taken **after** the item lock (P-2).
| AC | When | Then |
|---|---|---|
| 1 | Bartender (Staff) opens an item for the first time | 200 `{ id, openedAt, previous: null }`; one `container_open` row (`opened_by`, `container_size_snapshot` = item size, `used_since_previous`/`missing`/`missing_pct` null, flags false); no ledger row |
| 2 | Opens again after 600 ml used from a 700 ml bottle, threshold 10 % | `previous = { used "600.000", size "700.000", missing "100.000", pct "14.29", overThreshold true, soldBeyond false }`; the new row stores those numbers; one `loss` row `-100.000` (`reason` null, `reference_type 'container_open'`, `reference_id` = new open, `unit_cost_snapshot` = item `average_cost`, `created_by` = opener); on-hand drops by 100 |
| 3 | Used 660 of 700 (missing 40, 5.71 %) | `overThreshold false`; `loss` row `-40.000` |
| 4 | Used 900 of 700 | `soldBeyond true`, `missing "0.000"`, `pct "0.00"`, `overThreshold false`; no `loss` row |
| 5 | Comps and voids-after-served in the interval | counted in `used` (not missing); a void before made counts 0 |
| 6 | The same `clientKey` on the same item twice in sequence · twice at once · then on another item | Same 200 body both times, one `container_open` row, at most one `loss` row · 409 `IDEMPOTENCY_KEY_REUSED` |
| 7 | Open → the item has no container · is category C · is archived · unknown id | 400 `VALIDATION_ERROR` · 400 `VALIDATION_ERROR` · 409 `INVENTORY_ITEM_ARCHIVED` · 404 `NOT_FOUND` |
| 8 | Open overrides on the item when an open with a previous happens: pct ≤ threshold · pct > threshold with `claimedQty 30` · pct > threshold with no claim | `status 'met'`, `unmet_qty` null · `'unmet'`, `unmet_qty "30.000"` · `'unmet'`, `unmet_qty` = missing; all with `resolved_by_type 'container_open'`, `resolved_by_id` = the new open. A first open (no previous) leaves overrides untouched. |
| 9 | Undo by the opener within 5 s | 200 `{ id, undoneAt }`; `undone_at` set; overrides it resolved go back to `status 'open'` with `unmet_qty`, `resolved_by_*` null; its negative `loss` row answered by `loss +missing` (`reason 'undo'`); on-hand back to its value before the open; the next open measures from the open before it |
| 10 | Undo more than 5 s after the open · by someone else · of an open that is not the item's latest · of an undone open | 409 `UNDO_WINDOW_EXPIRED` · 403 `FORBIDDEN` · 409 `UNDO_WINDOW_EXPIRED` · 200 same body (repeat-safe) |
| 11 | An `in` adjust takes an item from ≤ 0 to > 0 · an open's loss takes it from > 0 to ≤ 0 | after commit, the BRIEF-090 events: `menu.availability_changed` (available), open overrides get `cleared_at` · `stock.low` `out` + `menu.availability_changed` |
| 12 | Manager `GET /inventory/loss?from&to` · `&flagged=true` | P-6 rows per item for opens in the range, sorted by `unaccountedValue` desc; `flagged=true` keeps rows with an over-threshold or sold-beyond open or `unmetQty > 0`; undone opens never count |
| 13 | Manager `GET /inventory/items/:id/loss?from&to` | P-6 detail: opens (newest first) with opener name, numbers, flags and explanations; overrides resolved by those opens with status and `unmetQty` |
| 14 | `POST /inventory/opens/:id/explanations { qty, reason, note? }` · with `qty` > missing − already explained · reason `other` with no note · on an undone open · the same `Idempotency-Key` twice | 201 explanation, stock unchanged, the item's `explained` grows and `unaccounted` shrinks · 400 `VALIDATION_ERROR` for each of the three, nothing written · same body, one row |
| 15 | `POST /inventory/items/:id/adjustments { direction 'out', qty, reason, note?, clientKey }` · `'in'` · on a category C item · reason `other` with no note | 201 one `adjustment` row `-qty` / `+qty` (`reason`, `notes` = note, `unit_cost_snapshot` = `average_cost`, `reference_type 'manual'`, `reference_id` = clientKey); on-hand moves; same `clientKey` repeated → same body, one row; same key, other body or other item → 409 `IDEMPOTENCY_KEY_REUSED` · 400 `VALIDATION_ERROR` · 400 `VALIDATION_ERROR`, nothing written |
| 16 | `GET /inventory/transactions?itemId&type&cursor` | rows newest first (`created_at desc, id desc`), 50 per page, `nextCursor` until the end; filters by item and type; each row has the staff display name or null; a bad cursor → 400 |
| 17 | `PATCH /venue/settings { lossThresholdPct: "12.5" }` (`venue:update`) · `"101"` · `GET /venue` · threshold `"15"` then AC 2's numbers | 200 `lossThresholdPct "12.50"` · 400 · the value present · `overThreshold false` (14.29 ≤ 15) |
| 18 | A Staff session calls loss, detail, explanations, adjust or history · a session with no group calls open (every default group holds `inventory:open_container`) | 403 `FORBIDDEN` · 403 `FORBIDDEN` |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/stock.ts` · `stock.test.ts` | `OpenContainerRequestSchema`, `ContainerOpenResultSchema`, `UndoOpenResultSchema`, `StockLossQuerySchema`, `StockLossListSchema`, `StockLossDetailSchema`, `LossReasonSchema`, `CreateLossExplanationSchema`, `LossExplanationSchema`, `CreateStockAdjustmentSchema`, `StockAdjustmentResultSchema`, `InventoryTransactionQuerySchema`, `InventoryTransactionListSchema` (P-1 … P-9) |
| `app/packages/contracts/src/schemas/errors.ts` · `menu.ts` (`VenueSettingsSchema`) · `venue-settings.ts` · `venue-settings.test.ts` · `events/venue.ts` | `UNDO_WINDOW_EXPIRED`; `lossThresholdPct` (also the `venue.settings_changed` payload) (P-10) |
| `app/backend/src/modules/venue/` — `infrastructure/persistence/venue.entity.ts`, `domain/venue.types.ts`, `venue.typeorm-repository.ts`, `application/venue-settings.service.ts` (`changesOf`, `settingsChangeOf`) + `.spec.ts` | read / write `loss_threshold_pct` (P-10) |
| `app/backend/test/menu.e2e-spec.ts` (**locked**) | `:136-142` expected venue object + `lossThresholdPct: '10.00'` only (P-14) |
| `app/frontend/src/mocks/handlers.ts:416` · `app/pos/orders/_components/OrdersBoard.test.tsx:57` · `app/pos/tables/_components/session.fixture.ts:92` · `app/pos/settings/_components/VenueSettingsScreen.test.tsx:50` | fixture objects + `lossThresholdPct: "10.00"` only (no UI; read `docs/rules/frontend.md`) |
| `app/backend/src/modules/inventory/infrastructure/persistence/container-open.entity.ts` · `loss-explanation.entity.ts` (new) · `inventory.entities.ts` | plain entities (P-12) |
| `app/backend/src/modules/inventory/domain/ports/stock-ledger.repository.port.ts` · `infrastructure/persistence/stock-ledger.typeorm-repository.ts` · `domain/stock-ledger.types.ts` | general `ILedgerEntry` (P-11) |
| `app/backend/src/modules/inventory/domain/ports/container-open.repository.port.ts` · `stock-loss.repository.port.ts` · `stock-history.repository.port.ts` (new) + typeorm repositories + `.sql.ts` (new) | opens, interval sums, loss reads, explanations, history page, venue threshold / cutoff read (P-13) |
| `app/backend/src/modules/inventory/domain/loss-math.ts` (new) + `.spec.ts` | L1 maths, pct rounding, sold-beyond, floor at 0 (P-2) |
| `app/backend/src/modules/inventory/application/container-open.service.ts` (new) + `.spec.ts` | open, undo, override resolution (P-1, P-3, P-4) |
| `app/backend/src/modules/inventory/application/stock-loss.query.ts` · `loss-explanation.service.ts` · `stock-adjustment.service.ts` · `stock-history.query.ts` (new) + specs | P-6 … P-9 |
| `app/backend/src/modules/inventory/application/stock-deduction.service.ts` · `.spec.ts` | public `applyStockMoves` (P-11); order paths pass their reference — behaviour unchanged |
| `app/backend/src/modules/inventory/application/stock-availability.service.ts` · `.spec.ts` · `domain/stock-availability.types.ts` · `stock-availability.typeorm-repository.ts` · `stock-item.service.spec.ts` | sink object (P-11); override resolve / un-resolve writes |
| `app/backend/src/modules/inventory/infrastructure/http/container-opens.controller.ts` · `stock-loss.controller.ts` · `stock-adjustments.controller.ts` · `stock-transactions.controller.ts` (new) · `inventory.module.ts` (imports `IamModule`, provides `Clock`) | the 7 routes (P-12, P-13) |
| `app/backend/src/modules/order/application/stock-events.publisher.ts` · `.spec.ts` | register the sink object (P-11) |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | add the controllers + stubs; regenerate |
| `app/backend/test/stock-open.e2e-spec.ts` · `stock-loss-adjust.e2e-spec.ts` (new) | AC 1–11, 17, 18 (open) · AC 12–16, 18 |
| `docs/features/stock/design.md` | last step: *Slices* row ④ status only |

**Callers affected (TX-6)** — the handoff lists each with its result:
- `insertEntries` / `ILedgerEntry` / `applyEntries` → `OrderService`, `OrderAdjustmentService`, `SoldOutService` and their specs, `stock-deduction.service.spec.ts`.
- `StockChangeSink` (function → object) → `StockAvailabilityService`, `StockItemService` (BRIEF-090 P-16), `StockEventsPublisher`, `stock-availability.service.spec.ts`, `stock-item.service.spec.ts`, `stock-events.publisher.spec.ts`.
- `VenueSettingsSchema` → `GET /venue`, `PATCH /venue/settings`, `venue.settings_changed`, frontend `lib/api/venue.ts`, `useSettingsForm.ts`, `SettingsForm.tsx` and the 4 fixtures above.
- e2e that must stay green: `menu` (with the P-14 edit only), `venue`, `venue-settings`, `updated-at-trigger`, `stock-deduction`, `stock-availability`, `stock-override`, `inventory-items`, `void-comp`, `menu-sold-out`.

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/stock/requirements.md` | Flow step 6 · R5, R6, R8 | what this slice delivers |
| `docs/features/stock/design.md` | *Decisions* L1, L2, L3 · *Contracts* P1 `container_open`, `loss_explanation`, `inv_tx_type` bullets · P2 *Open*, *Loss*, *Adjust*, *History*, *Errors* lines · P3 *Override resolution* · *Code map* row `container-open.service.ts` · *Rules* · *Observability* · *Slices* row ④ | what to build against |
| `docs/features/stock/ui.md` | CD-17 *Action table* rows open, undo, loss report, item loss detail, explain loss, adjust stock, history · CD-17 *Behaviour decisions* · S4 · G3 | behaviour, error → UI |
| `docs/features/stock/design-source/CD-17/project/Screen.dc.html` | `:543` `REASONS` · `:528` history row | reason labels (P-7) |
| `docs/briefs/BRIEF-090-stock-availability-override.md` | §9 P-1, P-7, P-9, P-10 (last sentence), P-12, P-16 | sink, crossings, publisher, override write rule, clear |
| `docs/rules/backend.md` | NEST-02, NEST-05, NEST-42, NEST-44, NEST-45, NEST-50, NEST-52, NEST-55 | ports, imports, money strings, caps, idempotency, conflicts |
| `docs/rules/frontend.md` | fixtures / mocks rules | the 4 fixture edits |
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
One command at a time. `test:e2e` with no dev backend running; when another worktree runs e2e at the same time, use a separate test DB and Redis port as BRIEF-090 did (handoff *Gates*).

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits them as `test(BRIEF-094): acceptance (red)`. Setup mirrors `test/stock-override.e2e-spec.ts` (BRIEF-090): **insert an Owner first**, Manager + Staff sessions, `seedVenue`, `seedMenu`, items through `POST /api/inventory/items`, recipes through `PUT /api/menu/variants/:id/ingredients`, events on the `/staff` socket. Stock is moved by real orders (`V` = `ช้างดราฟต์ / ปกติ`, recipe [Jameson 50]) so "used" comes from real ledger rows. Time travel for AC 10: `UPDATE container_open SET opened_at = opened_at - interval '6 seconds'` by SQL (no `Clock` override — the window is DB time).

Fixture: `Jameson` A, ml, container ขวด 700, threshold 100, opening `2100` at `1.0000` unless the row says otherwise. Venue threshold 10 %.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | fixture | Staff open, key K1 | as AC 1 | `stock-open.e2e-spec.ts` |
| 2 | open K1; 12 orders × 1 `V` (600 ml) | open K2 | as AC 2; Jameson `1400.000` (2100 − 600 − 100) | same |
| 3 | open K1; 13 orders × 1 `V` + 1 order of `เนโกรนี / ปกติ` (no modifier groups) with recipe [Jameson 10] (660) | open K2 | as AC 3 | same |
| 4 | open K1; 18 orders (900) | open K2 | as AC 4 | same |
| 5 | open K1; 12 orders × 1 `V`: 10 plain (one of them comped), 1 voided after `accept` (waste, counts), 1 voided while `pending` (cancel, 0) | open K2 | `used "550.000"`, `missing "150.000"`, `pct "21.43"` | same |
| 6 | open K1 on Jameson; second item `Gin` A, ml, container 700 | K1 again · `Promise.all` of two K3 on Jameson · K1 on Gin | same bodies, row counts as AC 6 · 409 | same |
| 7 | item without container · `Lime` C · archived item · random uuid | open | as AC 7 | same |
| 8 | **Item A** (opening 600): K1; 12 orders → 0; overrides on menu X (`claimedQty "30"`) and Y (no claim); `in` adjust 100 (clears them, status stays open); K2 → missing 100 (14.29 %). **Item B** (opening 650): K1; 13 orders → 0; override on Z; `in` adjust 100; K2 → missing 50 (7.14 %). X, Y, Z = three seeded menu items whose recipes use A or B | — | X `unmet "30.000"`, Y `unmet "100.000"`, Z `met` (`unmet_qty` null); each `resolved_by_*` = its item's K2. Separately, a first open (K1) of `Gin` (opening 50, recipe of `เนโกรนี / ปกติ` [Gin 50], one order → 0, override on เนโกรนี) leaves that override `open` | same |
| 9 | Jameson opening 600: K1; 12 orders (→ 0); override on `V`'s menu item (no claim); K2 → loss 100, on-hand −100, override `unmet` 100 | undo K2 as its opener | as AC 9; on-hand 0; override `open`; then K3 → `used "600.000"` | same |
| 10 | AC 9 setup up to K2 | undo after the 6 s SQL shift · undo by Manager · undo K1 while K2 exists · undo K2 twice | as AC 10 | same |
| 11 | (a) opening 700; K1; 14 orders → 0; override on `V`'s menu item; `in` adjust 100 · (b) opening 700; K1; 12 orders → 100; K2 → loss 100 → 0 | events | (a) `menu.availability_changed` available, override `cleared_at` set, no `stock.low` · (b) `stock.low` `out` + `menu.availability_changed` | same |
| 17 | — | PATCH `"12.5"` · `"101"` · GET · PATCH `"15"` then AC 2's numbers | as AC 17 | same |
| 18 | session with no group (`insertStaff(ds, 'NoGroup', null)`) | open | 403 | same |
| 12 | AC 2 open on Jameson and AC 4 open on `Gin`; one explanation 40 on the AC 2 open | loss list · `flagged=true` · range excluding both | P-6 rows, order, values; `flagged` keeps both; empty list | `stock-loss-adjust.e2e-spec.ts` |
| 13 | same | detail of Jameson | P-6 detail | same |
| 14 | AC 2 open (missing 100) | explain 60 `spill` · explain 50 · explain 10 `other` no note · explain on an undone open · explain 10 `spill` twice with one `Idempotency-Key` | 201 · 400 · 400 · 400 · same body, one row; stock unchanged throughout | same |
| 15 | fixture; `Lime` C | adjust out 100 `expired` K · same K · same K other qty · same K on another item · adjust in 50 · adjust on `Lime` · adjust out 10 `other` with no note | 201 · same body, one row · 409 · 409 · 201 · 400 · 400; on-hand 2100 → 2000 → 2050 | same |
| 16 | the opening row + 59 `out` adjustments of 1 (60 rows) | history page 1 · page 2 via `nextCursor` · `type=adjustment` · `cursor=bad` | 50 rows · 10 rows, `nextCursor null` · 59 rows (two pages) · 400 | same |
| 18 | Staff session | loss · detail · explain · adjust · history | 403 each | same |

All cases fail red before the build: none of the routes or the venue field exist.

## 7. Run proof  *(runproof)*
Fresh dev DB, same pattern as BRIEF-090 §7 (zsh-safe variables, `jq`).
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
(cd app/backend && pnpm migration:run && pnpm seed:venue && pnpm seed:menu)
(cd app/backend && pnpm start:dev > /tmp/api.log 2>&1 &) ; sleep 20
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
API=localhost:3011/api
PSQL="docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -tA -c"
ITEM=$(curl -s -b /tmp/j -H 'content-type: application/json' -H "Idempotency-Key: $(node -e 'console.log(crypto.randomUUID())')" \
  -d '{"name":"Jameson","category":"A","unit":"ml","containerName":"ขวด","containerSize":"700","lowStockThreshold":"100","auto86Enabled":true,"purchaseUnit":null,"unitsPerPurchase":null,"openingQty":"2100","openingUnitCost":"1.0000"}' \
  "$API/inventory/items" | jq -r '.data.id')
VARIANT=$(eval "$PSQL \"select v.id from menu_item_variant v join menu_item i on i.id=v.menu_item_id where i.name='ช้างดราฟต์' and v.name='ปกติ'\"")
SEAT=$(eval "$PSQL \"select id from table_seat where label='T1'\"")
curl -s -b /tmp/j -X PUT -H 'content-type: application/json' -d "{\"lines\":[{\"inventoryItemId\":\"$ITEM\",\"quantity\":\"50\"}]}" "$API/menu/variants/$VARIANT/ingredients"
curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"clientKey\":\"$(node -e 'console.log(crypto.randomUUID())')\"}" "$API/inventory/items/$ITEM/open" | jq '.data'
VISIT=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"tableSeatId\":\"$SEAT\"}" "$API/visits" | jq -r '.data.visit.id')
curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"items\":[{\"variantId\":\"$VARIANT\",\"quantity\":12}]}" "$API/visits/$VISIT/orders" | jq -r '.status'
OPENBODY=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"clientKey\":\"$(node -e 'console.log(crypto.randomUUID())')\"}" "$API/inventory/items/$ITEM/open")
echo "$OPENBODY" | jq '.data'
OPEN=$(echo "$OPENBODY" | jq -r '.data.id')
curl -s -b /tmp/j "$API/inventory/loss" | jq '.data'
curl -s -b /tmp/j -H 'content-type: application/json' -d '{"qty":"40","reason":"spill","note":"ขวดหล่น"}' "$API/inventory/opens/$OPEN/explanations" | jq '.data'
curl -s -b /tmp/j "$API/inventory/items/$ITEM/loss" | jq '.data'
curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"direction\":\"out\",\"qty\":\"100\",\"reason\":\"expired\",\"clientKey\":\"$(node -e 'console.log(crypto.randomUUID())')\"}" "$API/inventory/items/$ITEM/adjustments" | jq '.data'
curl -s -b /tmp/j "$API/inventory/transactions?itemId=$ITEM" | jq '.data.items | map({txType, deltaQuantity, reason})'
grep -E 'container\.open' /tmp/api.log
pkill -f 'nest start'
```
If a `jq` path returns `null`, record the raw response and the path used. The handoff records each output.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:**
  - `docs/api/openapi.json` — regenerated only.
  - `app/backend/test/menu.e2e-spec.ts` (locked e2e) — `:136-142` expected venue object gains `lossThresholdPct: '10.00'`, nothing else; its own commit with trailer `Approved-by: Field (e2e-change)` and an *Owner approvals* row (P-14).
- **Pre-decided:**
  - **P-1** Open: `POST /inventory/items/:id/open { clientKey: uuid }`, `inventory:open_container`, `@HttpCode(200)`. Public method → private `@Transactional()` (events after commit):
    1. Lock the item `pessimistic_write` with its container size (`IStockItemRepository.lockById`-style read). Unknown → 404.
    2. Right after the lock, look up `container_open` by `client_key`: same item → return its stored result (below); another item → 409 `IDEMPOTENCY_KEY_REUSED`. This runs **before** the archived / container checks, so a replay after the item was archived still returns the original body.
    3. Archived → 409 `INVENTORY_ITEM_ARCHIVED`; `container_size` null or category C → 400 `VALIDATION_ERROR` ("รายการนี้ไม่มีขนาดบรรจุ" / "รายการหมวด C ไม่นับสต็อก").
    4. Previous open (rule in §3). None → insert the row with nulls, `previous: null` (AC 1).
    5. Otherwise used / missing / pct / flags by P-2 for the **previous** container (`size` = previous `container_size_snapshot`), stored on the **new** row; the new row's `container_size_snapshot` = the item's current size.
    6. `missing > 0` → one `loss` row `-missing` (`reason` null; P-11). Resolve overrides (P-3). Log `container.open { itemId, missingPct }` after commit (design *Observability*).

    **Stored result** (replay): `previous` null when `used_since_previous` is null; else `{ used, size, missing, pct, overThreshold, soldBeyond }` from the row, with `size` = `container_size_snapshot` of the item's latest non-undone open ordered before this one (`opened_at, id`). A `23505` on `container_open_client_key_key` (same key raced on two items) is caught outside the transaction (TX-3), re-read by key and put through step 2's item check; any other `23505` is rethrown. Open / undo / adjust lock one `inventory_item` and never take a `menu_item` lock, so they cannot invert BRIEF-090's menu → stock order. Response `ContainerOpenResult = { id, openedAt, previous }` — `id` added to the design shape so the client can undo. — Source: design P2 *Open* (Field, 2026-11-22) · `id`, replay and error mapping: Cowork proposal from the Dry Run, confirmed by Field at Ready.
  - **P-2** Loss maths (`loss-math.ts`, integer thousandths as BRIEF-087 P-8). **Interval boundary** (Field, in session, 2026-12-11): `container_open.opened_at` is set to `statement_timestamp()` of the INSERT that runs after the item lock (not the column default), and the ledger insert sets `created_at = statement_timestamp()` for every row (P-11), so a row counts as "before the open" exactly when it committed before the open took the lock. Used = − Σ delta of the item's `usage` / `cancel` / `waste` rows with previous `opened_at` < `created_at` ≤ this open's `opened_at`, floored at 0 (a give-back for a line taken in an earlier container never makes `missing` exceed `size`). `soldBeyond = used > size` → `missing 0`, `pct 0.00`, `overThreshold false`. Otherwise `missing = size − used`, `pct = round(missing / size × 100, 2)` half up, `overThreshold = pct > threshold` (threshold read inside the open transaction, P-13). Strings: quantities 3 decimals, pct 2 decimals. — Source: design L1 + CD-17 *Behaviour decisions* (Field, 2026-11-22) · boundary: Field, in session, 2026-12-11.
  - **P-3** Override resolution (L2), under the same item lock, only when there is a previous open: every `stock_override` of this item with `status 'open'` → `met` when `pct ≤ threshold` (sold-beyond counts as met) else `unmet` with `unmet_qty = min(claimed_qty ?? missing, missing)`; set `resolved_by_type 'container_open'`, `resolved_by_id` = new open. `cleared_at` is not touched. — Source: design P3 *Override resolution* (Field, 2026-11-22) · `claimed null → missing`: Cowork proposal, confirmed by Field at Ready.
  - **P-4** Undo: `DELETE /inventory/opens/:id`, `inventory:open_container`. One `@Transactional()`: lock the open's item `pessimistic_write`, then the open row. Unknown → 404; already undone → 200 with the stored `{ id, undoneAt }`; caller ≠ `opened_by` → 403 `FORBIDDEN` "เลิกทำได้เฉพาะคนที่กดเปิด"; age = `clock_timestamp()` after the locks − `opened_at` > 5 s, or not the item's latest non-undone open → 409 `UNDO_WINDOW_EXPIRED` "เลิกทำไม่ได้แล้ว". Then, in this order: `undone_at = now()`; overrides with `resolved_by_type 'container_open' AND resolved_by_id = :id` → `status 'open'`, `unmet_qty`, `resolved_by_type`, `resolved_by_id` null; the open's **negative** `loss` row (if any) answered by `loss +missing`, `reason 'undo'`, same snapshot and reference, through P-11 (so a ≤ 0 → > 0 move clears overrides by L3 after the un-resolve). Explanations on the open are not checked; P-6 ignores undone opens. — Source: design P2 *Open* + ui.md G3 · status codes and order: Cowork proposal, confirmed by Field at Ready.
  - **P-5** Every `stock_override` update here runs under `FOR UPDATE` on its `inventory_item` (BRIEF-090 P-10 rule).
  - **P-6** Loss reads (`inventory:manage`), range `from` / `to` as ISO dates = Bangkok business dates, inclusive, max 92 days; default `to` = today's business date, `from = to − 6`; window = `businessDayStart(from)` to `businessDayStart(to + 1)` (`common/business-date.ts`, cutoff read by P-13). Opens with `undone_at IS NULL` and non-null `missing` in the window:
    - List `StockLossList = { items: [{ inventoryItemId, name, unit, opens, used, missing, explained, unmetQty, unaccounted, unaccountedValue, flagged }] }`: `unaccounted = missing − explained + unmetQty` (unmet from overrides resolved by those opens); `unaccountedValue` = Σ per open of `(missing − explained) × unit_cost_snapshot of its negative loss row` + `unmetQty × item average_cost`; a null cost counts 0; money 2-decimal string (NEST-42); `flagged` = any over-threshold or sold-beyond open or `unmetQty > 0`; sorted by `unaccountedValue` desc then name; max 500 rows.
    - Detail `StockLossDetail = { item: { id, name, unit, containerName, containerSize }, opens: [{ id, openedAt, openedBy: { staffId, displayName }, size, used, missing, pct, overThreshold, soldBeyond, explanations: [{ id, qty, reason, note, createdBy: { staffId, displayName }, createdAt }] }], overrides: [{ id, menuItemId, claimedQty, status, unmetQty, createdAt }] }` — overrides = rows with `resolved_by_type 'container_open'` and `resolved_by_id` in the listed opens; opens newest first, max 200.

    — Source: design P2 *Loss* + CD-17 boards (loss sorted by ฿) · field set: Cowork proposal, confirmed by Field at Ready.
  - **P-7** Explanations: `POST /inventory/opens/:id/explanations { qty, reason, note? }`, `inventory:manage`, 201. Optional `Idempotency-Key` header through `IdempotencyService`, scope `'loss-explanation'`, hash includes the open id (Field, in session, 2026-12-11). `LossReasonSchema = ['spill','expired','internal_use','other']` (CD-17 `REASONS`: แตก / หก · หมดอายุ / เสีย · ใช้ภายใน / ชิม · อื่น ๆ). Lock the open row `FOR UPDATE` and re-check `undone_at`; `qty > 0`; `qty ≤ missing − Σ explained` (no previous / undone open → 400); `reason 'other'` needs a non-empty `note`. Stock unchanged (design C4). — Source: design P2 *Loss* + C4 · reasons: CD-17 board.
  - **P-8** Adjust: `POST /inventory/items/:id/adjustments { direction: 'in' | 'out', qty, reason: LossReason, note?, clientKey: uuid }`, `inventory:manage`, 201. Two layers:
    1. `IdempotencyService` with `clientKey` as the key, scope `'inventory-adjustment'`, hash = `requestHash({ itemId, ...body })` (same begin / finish / cancel flow as `menu-item-write.controller.ts:59-97`; same key + other body or other item → 409 `IDEMPOTENCY_KEY_REUSED`; a concurrent same key still running after the gate's wait → 409 `CONFLICT`, accepted). Once the DB has committed, a failed `finish` is logged, never cancelled.
    2. DB backstop under the item lock: the row carries `reference_type 'manual'`, `reference_id` = `clientKey` (`idx_inv_tx_reference`); an existing row with that reference → replay `{ transactionId, quantityOnHand }`, or 409 `IDEMPOTENCY_KEY_REUSED` when item, direction or qty differ.

    Archived → 409; category C → 400 `VALIDATION_ERROR`; `reason 'other'` needs a non-empty `note` → else 400 `VALIDATION_ERROR` (same rule as P-7: the adjust and explain drawers share one reason list, "อื่น ๆ (ต้องใส่หมายเหตุ)", `Screen.dc.html:543`; enforced in `CreateStockAdjustmentSchema` and its `stock.test.ts` case). One `adjustment` row (`reason`, `notes` = note, `unit_cost_snapshot` = `average_cost`), on-hand saved (P-11). Response `StockAdjustmentResult = { transactionId, quantityOnHand }`. — Source: design P2 *Adjust* · layers and response: Cowork proposal from the Dry Run, confirmed by Field at Ready.
  - **P-9** History: `GET /inventory/transactions?itemId&type&cursor`, `inventory:manage`. `InventoryTransactionList = { items: [{ id, inventoryItemId, itemName, txType, deltaQuantity, reason, note, unitCostSnapshot, referenceType, referenceId, createdBy: { staffId, displayName } | null, createdAt }], nextCursor: string | null }`, `created_at desc, id desc`, 50 per page. Cursor = base64url of the last row's `id`; next page `(created_at, id) < (SELECT created_at, id FROM inventory_transaction WHERE id = :cursor)` (pattern `notification.typeorm-repository.ts:33-37`); an unknown or malformed cursor → 400 `VALIDATION_ERROR`. — Source: design P2 *History* · page shape: Cowork proposal, confirmed by Field at Ready.
  - **P-10** `lossThresholdPct`: string `^\d{1,3}(\.\d{1,2})?$`, 0–100, in `UpdateVenueSettingsSchema` (partial, `venue:update`) and `VenueSettingsSchema` (`GET /venue`, `venue:read`, staff only; also the `venue.settings_changed` payload), always 2 decimals in responses; `changesOf` compares it numerically (`"12.5"` = `"12.50"` is no change). — Source: ui.md S4 (Field, in session, 2026-12-11: backend part in this brief).
  - **P-11** Ledger and stock moves:
    - `ILedgerEntry` becomes `{ inventoryItemId, txType: 'usage' | 'cancel' | 'waste' | 'loss' | 'adjustment', deltaQuantity, unitCostSnapshot, reason, notes, referenceType, referenceId, createdBy }`; order paths pass `'order_item'` / the line id and null reason / notes, so their behaviour is unchanged. `insertEntries` sets `created_at = statement_timestamp()` for every row (P-2).
    - New public `StockDeductionService.applyStockMoves(entries)`: locks the items itself in id order (a re-lock of an item already locked in the same transaction is a no-op), then runs the existing `applyEntries` (ledger rows → one save → crossings → clear on ≤ 0 → > 0). No `@Transactional` of its own; it joins the caller's.
    - `StockChangeSink` becomes `{ itemChanged(itemId), stockChanged(change) }`; `StockEventsPublisher` registers both, each wrapped like `publish` (never throws). Inventory calls the sink only after the transactional method has returned and outside any 23505 try / catch.

    — Source: design L3 / L4 (any path that raises stock restores) + BRIEF-090 P-1, P-12 · shape: Cowork proposal from the Dry Run, confirmed by Field at Ready.
  - **P-12** Plain entities for `container_open`, `loss_explanation` (no audit or `updated_at` columns). `UNDO_WINDOW_EXPIRED` 409 added to `ErrorCodeSchema`. — Source: design P2 *Errors*.
  - **P-13** Module wiring (Field, in session, 2026-12-11): `InventoryModule` imports `IamModule` (no cycle — `IamModule` imports only TypeORM) and gets display names from `StaffUserService.findById`, once per distinct staff id per response (unknown id → `null`). It does **not** import `VenueModule` (cycle Venue → Order → Inventory): `venue.loss_threshold_pct` and `business_day_cutoff` are read with its own read-only SQL in the `stock-loss` repository (precedent `reports/infrastructure/persistence/reports.sql.ts`). `inventory.module.ts` provides `{ provide: Clock, useClass: SystemClock }` (as `reports.module.ts`). — Source: Field, in session, 2026-12-11.
  - **P-15** Locked e2e edit (Field, in session, 2026-12-11 17:01 — `/new-brief` request on builder finding at Step 4): `app/backend/test/stock-open.e2e-spec.ts` (lock `244e688`) ordered `โอลด์แฟชั่น`, whose required `น้ำแข็ง` group (`seed-menu-catalog.ts:44-52`, `:102`) makes every order without a modifier 400 (AC 3, AC 8 Gin case). Change: the `oldFashioned` fixture → `variantByName(dataSource, 'เนโกรนี')` (single variant, no modifier groups, `seed-menu-catalog.ts:91`) and its uses at `:207`, `:210`, `:335-339`; **no assertion changes**. Own commit with `Approved-by: Field (e2e-change)` + *Owner approvals* row; the brief Rev 5 edit is committed with `Approved-by: Field (session)`.
  - **P-14** Locked e2e edit (Field, in session, 2026-12-11 — "Yes, that exact edit"): `app/backend/test/menu.e2e-spec.ts:136-142`, add `lossThresholdPct: '10.00'` to the expected venue object; nothing else; own commit with `Approved-by: Field (e2e-change)` + *Owner approvals* row.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent with only Rev 1 and the repo at `main` `6d62154`, 2026-12-11). BR-10 (concurrency/tx + idempotency) by a second fresh agent. Gaps and their resolution:

| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 2 new e2e specs | `insertStaff(…, null)` ✓ · cleanup deletes `loss_explanation` / `container_open` (`staff-session.ts:38-40`) ✓ · accept / void / comp / override routes ✓ | AC 5 count, AC 8 build-up, AC 9 no override at 2100, AC 11 nothing to clear, AC 16 opening row, AC 17 threshold not discriminating, AC 10 `Clock` can't move DB time → **§6 rewritten per row** |
| 1 | contracts + venue | DB column `StockCore.ts:30` ✓ | locked `menu.e2e-spec.ts:136-142` breaks → **P-14 (Field)** · frontend parses `/venue` (`lib/api/venue.ts:10`), 4 fixtures → **§4 row** · `venue.settings_changed` payload, `changesOf` → **P-10** |
| 2 | `loss-math.ts` | `stock-quantity.ts` ✓ | negative `used` → **floor at 0 (P-2)** |
| 3 | entities, ports, ledger, sink | `autoLoadEntities` ✓ · publisher ✓ | `ILedgerEntry` order-only, `insertEntries` hard-codes reference / reason → **P-11** · private `applyEntries` → **`applyStockMoves`** · `ILedgerItem` lacks size → **P-1 step 1** |
| 4 | open / undo | — | no threshold / cutoff reader, no display names, no `Clock` in inventory → **P-13 (Field)** · replay `previous.size`, key on another item → **P-1** · interval boundary (`NOW()` = transaction start) → **P-2 (Field)** · undo order vs L3, explanation race → **P-4** |
| 5 | reads / explain / adjust / history | `IdempotencyService` ✓ · keyset precedent ✓ | detail overrides filter, null cost, default range, adjust on C, hash scope → **P-6, P-8** · cursor precision → **P-9 id cursor** · explanation double submit → **P-7 key (Field)** · Redis-only adjust → **P-8 DB backstop** |
| 6 | gates, proof | scripts ✓ · run proof mirrors BRIEF-090 §7 ✓ | `tee /dev/stderr` → **plain echo** · BRIEF-091 overlap → **Depends on** |

BR-10 (TX-1 … TX-6): TX-1 → AC 6 (key on another item), AC 14, AC 15, item lock · TX-2 → P-2 boundary after the lock, P-3 / P-5 under the item lock, P-7 open-row lock · TX-3 → P-1 named constraint outside the transaction · TX-4 → P-11 sink after return, never throws · TX-5 → P-1 replay before checks, P-8 DB backstop, P-7 key · TX-6 → §4 *Callers affected*. No deadlock path found (open / undo / adjust take one item lock and no menu lock).

**Accepted (Field to confirm at Ready):** two different staff opening the same item seconds apart with different client keys → the second open measures a near-empty interval and reports almost the whole bottle missing. Undo (5 s, same opener) covers a double tap by one person.

**Builder's choice**
| Item | Bound |
|---|---|
| File split, private helper names | inside `app/backend/src/modules/inventory/` and the §4 files; `InventoryModule` exports stay the two services |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/backend/package.json` (test:e2e, openapi:check) · frontend / mobile / contracts scripts | pass |
| B | Depends-on merged · no code-map overlap | BRIEF-090 merged (`6d62154`). In flight: BRIEF-065 (`app/mobile/**`), BRIEF-091 (purchasing: `errors.ts`, OpenAPI script / file — rebase rule in *Depends on*) | pass |
| D | Run proof feasible | demo login · `.env.example` · compose user `bar` · order qty 12 ≤ 99 (`orders.ts:150`) | pass |
| E | Read list sections exist | design.md rows · ui.md CD-17 rows + S4 + G3 · `Screen.dc.html:543` · BRIEF-090 §9 | pass |

`Reviewed: subagent · general-purpose · BR gaps 16 closed · 2026-12-11` (+ `BR-10 risk: subagent · 12`). The builder walks again at `execute` §1b; gaps it closes with the owner bump the Revision.

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the two e2e files from §6; run red; commit the lock. Then the P-14 edit to `menu.e2e-spec.ts` in its own commit with the trailer. | red output in handoff; lock pushed |
| 1 | Contracts (P-1 … P-10, P-12) + tests; venue settings field end to end (P-10) + the 4 frontend fixtures | contracts green; AC 17 PATCH / GET part green; `menu`, `venue-settings` e2e green; frontend typecheck + test green |
| 2 | `loss-math.ts` (P-2) + spec | unit green |
| 3 | Entities, ports, repositories; general `ILedgerEntry` + `statement_timestamp()`; `applyStockMoves`; sink object (P-11); `IamModule` import + `Clock` + venue SQL (P-13) | unit green; BRIEF-087 / 090 e2e green |
| 4 | `ContainerOpenService` open + override resolution + undo (P-1 … P-5) + controller | AC 1–11, 17 (open part), 18 (open) green |
| 5 | Loss reads, explanations, adjust, history (P-6 … P-9) + controllers; openapi script + export | AC 12–16, 18 green; `route-permissions` green |
| 6 | Gates (§5) + run proof (§7) + `design.md` *Slices* row ④ status `built — BRIEF-094` | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork). Triage by Field in session: one brief (owner-accepted oversize), threshold setting backend in this brief, open writes a `loss` row. |
| 2 | 2026-12-11 | Dry Run (fresh agent, 16 gaps) + BR-10 agent (12) closed. Field in session: interval boundary stamped after the lock (P-2), `IamModule` import + own venue SQL (P-13), optional `Idempotency-Key` on explanations (P-7), locked `menu.e2e-spec.ts` edit approved (P-14). Also: key reuse on another item → 409, replay before checks, adjust DB backstop, general ledger entry + `applyStockMoves`, sink object, id cursor, venue fixtures, §6 fixtures for AC 5 / 8 / 9 / 10 / 11 / 16 / 17. |
| 3 | 2026-12-11 | Implementer → kj (Claude Code) — Field, in session. **Ready** — Field, in session, 2026-12-11 16:30 ("ready"); confirms the Cowork proposals marked "confirmed by Field at Ready" (P-1 id / replay / errors, P-3, P-4, P-6, P-8, P-9, P-11) and the §10 *Accepted* row. |
| 4 | 2026-12-11 | Builder brief check gap 1 (execute §1b): P-8 adjust — `reason 'other'` needs a note (CD-17 `REASONS` `Screen.dc.html:543`, shared adjust / explain drawer); AC 15 + §6 row 15 case added. Source: Field, session (2026-12-11 16:36). |
| 5 | 2026-12-11 | Builder finding at Step 4: locked `stock-open.e2e-spec.ts` fixture used `โอลด์แฟชั่น` (required ice modifier → 400). §6 rows 3 / 8 name `เนโกรนี / ปกติ`; P-15 e2e-change (fixture swap only, no assertion change). Source: Field, session (2026-12-11 17:01). |
