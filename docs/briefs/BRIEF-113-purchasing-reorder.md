# BRIEF-113 — The manager sees what to order and makes one draft PO per supplier in one tap (purchasing slices ④ + ⑧ — reorder)

| | |
|---|---|
| **Owner** | Field · **Implementer** agy (Antigravity) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: purchasing` → [requirements](../features/purchasing/requirements.md) R8 · Flow step 6 · [design](../features/purchasing/design.md) *Slices* ④ ⑧ · Decision Q1 (`:35`) · P2 *Reorder* (`:85`) · stock port (`:90`) · [ui](../features/purchasing/ui.md) action rows "reorder list", "create POs from reorder" · PG5 · board `reorder · 1280` ·1–5, `phone · 390` reorder |
| **Status** | Ready · **Revision** 4 |
| **Depends on** | BRIEF-091, 098, 104, 107, 110, 112 — merged (`origin/main` `29301a8`) · in flight: BRIEF-111 (events CMS web — `mocks/handlers.ts` only, no shared file) · **Unblocks** purchasing complete (slices ①–⑧) |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-18 rev 2, approved 2026-12-09, snapshot `docs/features/purchasing/design-source/CD-18/`) |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | **idempotency / transaction** (one tap = one set of POs) — hard flag, BR-10 · **owner-accepted oversize** — backend ④ + web ⑧ in one brief (Field, in session, 2026-12-12: "One brief, oversize") |

## 1. Goal
The manager opens สต็อก › จัดซื้อ › ต้องสั่ง and sees every stock item at or below its warning level, plus every item staff asked to restock, grouped by the item's usual supplier. Each row has a suggested quantity, which they can edit, and an approximate price. One tap creates one draft PO per supplier. Items with no usual supplier get one picked right there, which is remembered for next time. Requirement R8 (Should).

## 2. Scope
**In:**
- **Backend:** `GET /purchasing/reorder` (P-2, P-3) · `POST /purchasing/reorder/po` (P-4, idempotent) · `PUT /purchasing/reorder/items/:itemId/supplier` (P-5) · stock port `setDefaultSupplier` in inventory (P-6) · contracts (P-1) · openapi.
- **Web:** sub-tab ต้องสั่ง + `/pos/stock/purchasing/reorder` (P-7 … P-10) · mocks (P-11).
- Locked e2e: one tab-list line (P-12, Field e2e-change).

**Out:** ML forecast hint (CD-26) · staff-app "ของใกล้หมด" tap and the shift-close checklist that create restock requests (CD-19 / CD-28 — the list reads existing `restock_request` rows only) · a count on the ต้องสั่ง tab (P-7) · LINE OA send · clearing a default supplier.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | `GET /purchasing/reorder` with: Jim Beam (A, ≤ threshold, default เจริญผล), Keg (A, on hand 0, no purchase unit, default ช้างทอง), Soda (C, two open requests, no default), Tonic (A, on hand 0, no warning level, default ช้างทอง), Lime (B, above threshold, no request), Rum (≤ threshold, on a draft PO), Gin (≤ threshold, on a sent PO), Old (archived, ≤ threshold) | items Jim Beam, Keg, Soda, Tonic only, by name, each with the P-2 fields; `reason` threshold / threshold / request / threshold; `suggestedQty` per P-3 (Jim Beam `"1.000"`, Keg `"2.000"`, Soda `"1.000"`, Tonic `"1.000"`) |
| 2 | `POST /purchasing/reorder/po` with `Idempotency-Key` and lines Jim Beam 1, Keg 2, Soda 1 | 201 `{ orders, unassigned, alreadyOrdered }`: two draft POs (เจริญผล: Jim Beam; ช้างทอง: Keg) in supplier-name order, lines in request order with the sent `expectedUnitCost`; `unassigned: [Soda id]`; `alreadyOrdered: []`; a following `GET` lists only Soda and Tonic |
| 3 | The same request + key again · same key, other body · no `Idempotency-Key` · empty header · not a UUID | same body, no new PO · 409 `IDEMPOTENCY_KEY_REUSED` · 400 `VALIDATION_ERROR` · 400 · 400 |
| 4 | Two different keys, same lines, forced to overlap | exactly one PO per supplier exists; one response has the item in `orders`, the other in `alreadyOrdered` (P-4 lock) |
| 5 | `PUT /purchasing/reorder/items/:sodaId/supplier` `{ supplierId: เจริญผล }` · archived supplier · archived item · unknown item | 200 `{ inventoryItemId, defaultSupplierId }`, next `GET` shows Soda under เจริญผล · 400 `VALIDATION_ERROR` "ผู้ขายไม่พบหรือปิดใช้งานแล้ว" · 400 "สินค้าไม่พบหรือปิดใช้งานแล้ว" · same 400 |
| 6 | Staff without `purchasing:manage` calls any of the three | 403 |
| 7 | Web: owner opens จัดซื้อ · ต้องสั่ง · staff URL | sub-tabs ต้องสั่ง · ใบสั่งซื้อ · รับของ / ใบเสร็จ · ผู้ขาย; `/pos/stock/purchasing/reorder` groups per P-8 (`reorder · 1280` ·1) · "ไม่มีสิทธิ์" |
| 8 | Reorder delayed · empty · 500 | skeleton (·2) · "ไม่มีของต้องสั่ง" + hint (·3) · "โหลดรายการต้องสั่งไม่สำเร็จ" + ลองอีกครั้ง (·4) |
| 9 | Edit a qty, uncheck a row, tap "สร้างใบสั่งซื้อ n ใบ" · qty 0 · pending · network failure | one `POST /purchasing/reorder/po` with an `Idempotency-Key` and the checked lines (P-9) → Toast "สร้างร่างใบสั่งซื้อ n ใบ" + "ดูใบสั่งซื้อ" → `/pos/stock/purchasing/orders`, list refetched (·5) · inline "มากกว่า 0", no request · "กำลังสร้าง…" locked · Toast error, same key on retry |
| 10 | ยังไม่มีผู้ขายประจำ row: pick a supplier (PG5) · the PUT fails | one `PUT …/supplier`; the row moves to that supplier's group, checked · Toast error, row stays |
| 11 | 1024 × 768 · 390 × 844 | table fits 1024 (names truncate) · 390 = cards per `phone · 390` reorder, bar full width |
| 12 | Full suites | green (with the P-12 edit) |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/purchasing.ts` (+ test) | P-1 |
| `app/backend/src/modules/purchasing/application/reorder.service.ts` (new, + spec) · `domain/ports/reorder.query.port.ts` (new) · `infrastructure/persistence/reorder.sql.ts` + `reorder.typeorm-query.ts` (new, + spec) · `domain/reorder-math.ts` (new, + spec) | P-2 … P-5 |
| `app/backend/src/modules/purchasing/domain/purchase-order.errors.ts` | the two messages of P-5 as shared constants (moved from `purchase-order.service.ts:182, :202`, which then imports them — its only change) |
| `app/backend/src/modules/purchasing/infrastructure/http/reorder.controller.ts` (new) · `purchasing.module.ts` (provide `IdempotencyService` — `RedisModule` is global — `ReorderService`, `ReorderController`, the query port) | routes, Idempotency (P-4) |
| `app/backend/scripts/create-openapi-document.ts` | import + list `ReorderController`, stub `ReorderService` (`useValue: {}`), as the other purchasing controllers |
| `app/backend/src/modules/inventory/application/stock-item-supplier.service.ts` (new, + spec) · `inventory.module.ts` (provide + export) · `infrastructure/persistence/inventory-item.entity.ts` (map `default_supplier_id`) · `domain/ports/stock-item.repository.port.ts` + `infrastructure/persistence/stock-item.typeorm-repository.ts` (one method, P-6) | P-6 |
| `docs/api/openapi.json` | regenerate |
| `app/backend/test/purchasing-reorder.e2e-spec.ts` (new) | AC 1–6 |
| `app/frontend/src/lib/api/purchasing.ts` | `getReorder`, `createReorderPos`, `setDefaultSupplier` |
| `app/frontend/src/app/pos/stock/purchasing/reorder/**` (new: `page.tsx`, `_components/`, `_hooks/`) · `_components/PurchasingSubTabs.tsx` · `_lib/reorder.ts` (new, + test) | P-7 … P-10 |
| `app/frontend/src/mocks/purchasing.ts` (+ test) | P-11 |
| `app/frontend/e2e/purchasing-reorder.spec.ts` (new) · `e2e/purchasing-orders.spec.ts:118` (P-12 only) | AC 7–11 |
| `docs/features/purchasing/design.md` | last step: append " · **status: built — BRIEF-113**" in the description cell of *Slices* ④ and ⑧ |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/purchasing/design.md` | Decisions Q1 (`:35`), X3 (`:29`, DR-054) · *Contracts* P2 Reorder (`:85`), errors (`:88`) · stock port (`:90`) | API |
| `docs/features/purchasing/ui.md` | *Action table* rows "reorder list", "create POs from reorder" · *Screen × State matrix* Reorder column · PG5 · *Behaviour decisions* standard questions | behaviour |
| `docs/features/purchasing/design-source/CD-18/project/Screen.dc.html` | reorder markup `:93-139`, data `:418-441` (groups, RO, skCols), TOASTS.reorder `:563`, sub-tabs `:583` | what to build, copy |
| same folder | `Main.dc.html` (reorder states), `Phone.dc.html` (reorder 390) | states |
| `docs/briefs/BRIEF-107-purchasing-web.md` | §9 P-1, P-2, P-14 (mocks surface) | patterns to extend |
| `docs/briefs/BRIEF-110-purchasing-units-base.md` | §9 P-4 (`_lib/units.ts`) | containers vs base units |
| `docs/schema.sql` | `inventory_item` `:346-360`, `restock_request` | data |
| `docs/rules/audit.md` | §3 TX-1 … TX-6 | hard flag |
| `docs/rules/backend.md` · `frontend.md` | NEST-02, NEST-11, NEST-19, NEST-45, NEST-50, NEST-53, NEST-55, NEST-70, NEST-71 · FE-20 … FE-23, FE-30 … FE-33 | limits |
| `docs/lessons.md` | L-003 | setup asserts |

## 5. Gates
**Setup** (zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates** (one command at a time):
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
pnpm --filter @bar/mobile typecheck
```
Backend e2e on its own test DB when another worktree runs e2e. While `SKIP_E2E` is on in CI, the handoff carries the local e2e commands + exits (Field, CI decision 2026-12-12).

## 6. Acceptance test plan  *(e2e)*
Step 0: write both specs and the P-12 edit, run red, commit as `test(BRIEF-113): acceptance (red)` with `Approved-by: Field (e2e-change)`. **Every setup call asserts its 2xx** (L-003).

**Backend** `purchasing-reorder.e2e-spec.ts` — Owner session as `purchasing-receipts.e2e-spec.ts`; copy its local `createSupplier` helper (not shared); Staff session via `test/staff-session.ts` as `purchasing-orders.e2e-spec.ts:428-445` (403 cases). Items by SQL insert as the purchasing specs do, **with `units_per_purchase` in base units (DR-054)**: Jim Beam (A, ml, ขวด 700, on hand 800, threshold 1400, ลัง 8400, average 1.0000, default เจริญผล) · Keg (A, ml, ถัง 30000, on hand 0, threshold 30000, no purchase unit, default ช้างทอง) · Soda (C, piece, no container, no threshold, no default) + two open `restock_request` rows (older: acknowledged, notes "ขอสั่งเพิ่ม"; newer: pending, notes "เหลือลังเดียว", created_by Owner) · Tonic (A, piece, no container, on hand 0, no threshold, default ช้างทอง) · Lime (B, piece, on hand 5000, threshold 1000) · Rum (A, ml, ขวด 700, on hand 0, threshold 700, default เจริญผล, on a draft PO made through `POST /purchasing/orders`) · Gin (A, ml, ขวด 700, on hand 0, threshold 700, default เจริญผล, on a PO that is **sent**) · Old (A, archived, on hand 0, threshold 700).

| AC | Given | When | Then |
|---|---|---|---|
| 1 | the eight items | `GET /api/purchasing/reorder` | four items in name order (Jim Beam, Keg, Soda, Tonic) — Soda once, with the newer `request.note "เหลือลังเดียว"`; fields per P-2; `suggestedQty` per AC 1 |
| 2 | after AC 1 | POST lines Jim Beam `"1"` @ `"8400.00"`, Keg `"2"` @ `null`, Soda `"1"` @ `null`, key K1 | AC 2 body; `GET /purchasing/orders` shows the two drafts; reorder `GET` = Soda and Tonic |
| 3 | after AC 2 | K1 again · K1 with Keg `"3"` · no header | AC 3 |
| 4 | fresh fixture (Jim Beam only, default เจริญผล); a test `DataSource` query runner holds the lock first: `BEGIN; SELECT pg_advisory_xact_lock(hashtextextended('purchasing:reorder-po', 0))` | start two POSTs (keys K2, K3), poll `pg_locks` until 2 advisory waiters, then `COMMIT` the holder | one PO holding Jim Beam; one response has it in `orders`, the other in `alreadyOrdered` (either order) |
| 5 | Soda, an archived supplier, Old, a random UUID | PUT cases | AC 5 |
| 6 | Staff session | three routes | 403 each |

**Web** `purchasing-reorder.spec.ts` (Playwright on MSW, conventions as `purchasing-orders.spec.ts:1-80`: role via `sessionStorage`, writes via `window.__posMock.purchasing.writes()`, controls via `.control()`, GETs captured with `page.on("request")`, screenshots `reducedMotion: "reduce"` to `../../.field-kit/proof`). Mock rows = P-11.

| AC | Given | When | Then |
|---|---|---|---|
| 7 | owner · staff | จัดซื้อ → ต้องสั่ง · `/pos/stock/purchasing/reorder` | four sub-tab texts; group headers and row texts per P-8 · "ไม่มีสิทธิ์" |
| 8 | `listMode` reorder delay / empty / error | open | skeleton · empty copy · error + retry |
| 9 | owner; `failOnce` reorder network (cases 3–4) | set Jameson qty 2, tap · qty 0 · fail then retry unchanged · fail, change a qty, tap | write body `{ lines: [...] }` per P-9 + `Idempotency-Key`; button text "สร้างใบสั่งซื้อ 2 ใบ"; Toast texts; "ดูใบสั่งซื้อ" URL · inline error, no write · same key · a new key |
| 10 | owner; `failOnce` setSupplier network (second case) | pick เจริญผล on the Gin row | PUT body; Gin under เจริญผล, checked · Toast error |
| 11 | 1024 × 768 · 390 × 844 | open | truncation · cards, full-width bar |

All AC 1–11 cases fail red before the build (routes and the screen do not exist).

## 7. Run proof  *(runproof)*
Stack as BRIEF-099 §7 with `bar_proof_113` in place of `bar_proof_099` in all four places. Owner, through the screens:
1. สต็อก › เพิ่มรายการ "Gin": A, ml, ขวด 700, opening 0, เตือนที่ 1 ขวด, หน่วยซื้อ ลัง = 12 ขวด.
2. จัดซื้อ › ผู้ขาย › เพิ่ม "เจริญผล ลิคเคอร์" (credit 30).
3. จัดซื้อ › ต้องสั่ง: Gin under ยังไม่มีผู้ขายประจำ → pick เจริญผล → the row moves → สร้างใบสั่งซื้อ 1 ใบ.
```bash
curl -s -c /tmp/o -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/o 'localhost:3011/api/purchasing/orders' | jq '.data.items[0] | {poNo, status, supplierName, line: .lines[0] | {itemName, qtyPurchaseUnits, unitsPerPurchase}}'
curl -s -b /tmp/o 'localhost:3011/api/purchasing/reorder' | jq '.data.items | length'
```
Expected: `PO-0001`, `draft`, `เจริญผล ลิคเคอร์`, Gin `"1.000"` (need 1400 ÷ 8400 → 1), `"8400.000"`; reorder length `0`. Record raw output when a path returns `null`. Screenshots: one per screen AC from the e2e runs (1280 / 1024 / 390) + the live step 3 before and after the tap.

## 8. UI  *(ui)*
`screens` — CD-18 rev 2 `reorder · 1280` ·1–5, `phone · 390` reorder, PG5. HeroUI v3 + DS tokens; copy from `Screen.dc.html` unless a P-item says otherwise. Board deviations decided here: sub-tab "ต้องสั่ง" without "(5)" · ราคา "—" when the item has no average cost · the default-supplier picker on unassigned rows (PG5, not drawn) · no ML hint.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/api/openapi.json` (regenerated) · locked e2e: `app/frontend/e2e/purchasing-orders.spec.ts:118` only (P-12), in the lock commit with `Approved-by: Field (e2e-change)`. Nothing else.
- **Pre-decided** (Source: design.md Q1 / P2 Reorder (Field, 2026-12-09 / 12-11) for the routes; the rest Cowork proposals confirmed by Field at Ready, in session, 2026-12-12):
  - **P-1 Contracts** (`purchasing.ts`): `ReorderItemSchema` `{ inventoryItemId, name, category, unit, containerName, containerSize, purchaseUnit, unitsPerPurchase, quantityOnHand, lowStockThreshold, averageCost, defaultSupplierId: Uuid | null, reason: "threshold" | "request", request: { requestedAt, requestedByName: string | null, note: string | null } | null, suggestedQty }` (`quantityOnHand`: `QuantitySchema` from `stock.ts` — signed 3 dp, since on-hand may be negative; other quantities `ScaledQuantitySchema`; cost `ScaledUnitCostSchema`-style 4 dp; nullable as the columns) · `ReorderListSchema` `{ items }` · `CreateReorderPosSchema` `{ lines: PurchaseOrderLineInputSchema[] }` (min 1, max 100, no duplicate item — same rule and messages as `CreatePurchaseOrderSchema`) · `ReorderPosResultSchema` `{ orders: PurchaseOrderSchema[], unassigned: Uuid[], alreadyOrdered: Uuid[] }` · `SetDefaultSupplierSchema` `{ supplierId: Uuid }` · `DefaultSupplierResultSchema` `{ inventoryItemId, defaultSupplierId }`.
  - **P-2 Which items** (purchasing read-only SQL, `reorder.sql.ts`, as `po-item.sql.ts` does): active items where (category ≠ C **and** ((`low_stock_threshold IS NOT NULL` **and** `quantity_on_hand <= low_stock_threshold`) **or** `quantity_on_hand <= 0`) — the stock tab's หมด rule (Field, in session, 2026-12-12: "Include it")) **or** an open `restock_request` (`status IN ('pending','acknowledged')`) exists; **minus** items on a line of a PO with status `draft` or `sent` (`NOT EXISTS`, no join). The request comes from `LEFT JOIN LATERAL (… WHERE status IN ('pending','acknowledged') ORDER BY created_at DESC, id DESC LIMIT 1)` — the table allows several open requests per item and none may duplicate a row; `request.note` ← column `notes`; `requestedByName` = that staff user's display name. `reason "request"` when an open request exists, else `"threshold"`. Order by `name`. No paging (one query, no per-row queries — NEST-53). The query also returns each item's default supplier name and active flag (for P-4 grouping order). Query port `IReorderQuery` (NEST-02) methods: `list()`, `lockReorderPo()` (`SELECT pg_advisory_xact_lock(hashtextextended('purchasing:reorder-po', 0))`, form as `stock-count.sql.ts:4`), `readLineStates(itemIds)` (P-4 step 2); the open-PO `NOT EXISTS` fragment is one shared constant used by `list` and `readLineStates`.
  - **P-1a Cost visibility**: `averageCost` is returned to any `purchasing:manage` holder, also without `inventory:manage` (Field, in session, 2026-12-12: "Accept" — purchasing already shows prices on POs and receipts; default groups holding `purchasing:manage` are Owner and Manager, PurchasingCore migration).
  - **P-3 `suggestedQty`** (`domain/reorder-math.ts`, BigInt like `receipt-math.ts`): `per = units_per_purchase ?? container_size ?? 1` (DR-054); `need = 2 × threshold − max(on_hand, 0)`; threshold null or `need ≤ 0` → 1; else `ceil(need ÷ per)`, min 1; returned as `"n.000"`.
  - **P-4 `POST /purchasing/reorder/po`**: `Idempotency-Key` header **required** (missing → 400 `VALIDATION_ERROR` "ต้องมี Idempotency-Key"), handled in the controller with `IdempotencyService` `begin` / `finish` / `cancel`, scope `purchasing:reorder-po`, as `stock-items.controller.ts:60-118` (replay → same body; other body → 409 `IDEMPOTENCY_KEY_REUSED`; in progress → 409 `CONFLICT`). the header is checked before the body is parsed; `key === null` (header missing **or empty**) → 400 before `begin` is called (`idempotencyKey()` returns null for both, and `begin` with null would skip protection); a non-UUID → the helper's existing 400; `@ApiHeader required: true`. Service: a public method calls a private `@Transactional` method, then writes the per-PO log lines **after commit** (as `send`, `purchase-order.service.ts:72-78`). Inside the transaction, in this order (READ COMMITTED, the default — never raise the isolation level, or the step-2 read would miss a PO committed while waiting): (1) `pg_advisory_xact_lock(hashtextextended('purchasing:reorder-po', 0))` as the first statement, so two taps run one after the other; (2) `readLineStates` locks and reads each line's item **`ORDER BY i.id FOR KEY SHARE OF i`** (active, `default_supplier_id`, and whether it is already on a `draft` / `sent` PO), then locks any referenced suppliers via `SELECT id, name, is_active FROM supplier WHERE id = ANY($1::uuid[]) ORDER BY id FOR KEY SHARE` (PostgreSQL forbids `FOR KEY SHARE` on the nullable side of a `LEFT JOIN`, and a separate query guarantees supplier `id` order) — taking the item locks in id order first means the later FK checks reuse them, matching the id order receive / deduction / count use (no deadlock with a guest order); (3) inactive or unknown item → 400 "สินค้าไม่พบหรือปิดใช้งานแล้ว" (whole request, `purchase-order.errors.ts` constant); already on an open PO → `alreadyOrdered`; no default or archived default → `unassigned`; (4) the rest grouped by supplier (supplier-name order), each group saved by calling `PurchaseOrderService.create({ supplierId, note: null, lines })` unchanged (its `@Transactional` joins the outer transaction — default propagation; confirm with a unit or e2e assertion that a failure in the second group leaves no PO), lines carry `qtyPurchaseUnits` and the sent `expectedUnitCost` in request order; one call per supplier group is accepted under NEST-53 (bounded by the number of suppliers) — no try/catch around them: any error rolls back the whole request; `purchase-order.service.ts` is not refactored (it is over NEST-70 already); (5) return `{ orders, unassigned, alreadyOrdered }` (201, also when `orders` is empty). No external call in the transaction (NEST-55). **Accepted limits:** the lock serialises reorder against reorder only — a manual PO create / edit at the same moment may put the same item on two open POs (manual POs have no one-open-PO rule); a `finish` that fails after commit answers 500, and a retry with the same key returns `orders: []` with the items in `alreadyOrdered` (the lock prevents duplicates).
  - **P-5 `PUT /purchasing/reorder/items/:itemId/supplier`** `{ supplierId }`: `ReorderService` checks the item first (`IPoItemReader.findByIds`, inactive or unknown → 400 with the item constant), then the supplier (`ISupplierRepository`, missing or archived → 400 with the supplier constant); both messages from `purchase-order.errors.ts`; `ReorderService` injects exactly 5 (`IReorderQuery`, `PurchaseOrderService`, `ISupplierRepository`, `IPoItemReader`, `StockItemSupplierService` — NEST-71); writes through P-6; returns 200 `DefaultSupplierResultSchema`. Not idempotency-keyed (a PUT of the same value is a no-op).
  - **P-6 Stock port**: `StockItemSupplierService.setDefaultSupplier(itemId, supplierId)` in `modules/inventory/application/`, exported from `InventoryModule`; `InventoryItemEntity` maps `default_supplier_id` as `defaultSupplierId: string | null` (column only, no relation — the FK stays purchasing's; the entity comment changes to say purchasing writes it through this port); one `@Transactional` through the repository port (an application service never touches the entity): `IStockItemRepository.lockById` (`FOR UPDATE`, as archive does, `stock-item.typeorm-repository.ts:35, :47-49`) → item active check (archived or unknown → the item constant 400) → new port method `saveDefaultSupplier(id, supplierId)` sets `defaultSupplierId` and `save()`s (NEST-50 — `AuditSubscriber` sets `updated_by`). The lock before the save stops a stale `quantity_on_hand` / `average_cost` being written back over a receive or sale that committed in between. Purchasing never writes `inventory_item` itself (design `:90`). Stock API responses do not gain the field.
  - **P-7 Web routes and tabs**: `PurchasingSubTabs` gains `reorder` "ต้องสั่ง" first (same label at 390), route `/pos/stock/purchasing/reorder`; no count on the tab; `/pos/stock/purchasing` still redirects to `/orders` and the จัดซื้อ tab still opens `/orders` (BRIEF-107 P-1 unchanged).
  - **P-8 Screen** (board `:93-139`, data `:418-441`): groups = one per active supplier that is some item's `defaultSupplierId`, by supplier name, then "ยังไม่มีผู้ขายประจำ" (items with no default, or whose default is not in the active supplier list). Group header: name · terms "เครดิต {n} วัน" / "เงินสด" (0) + " · LINE {contactName}" when both `lineId` and `contactName` · total "≈ {formatTHB(Σ row prices)}" ("≈ —" when no row has a price); unassigned: terms "ซื้อหน้าร้าน หรือ ตั้งผู้ขาย". Row: checkbox aria-label "สั่ง {name}" (on by default; unassigned rows off and disabled until a supplier is picked) · name + meta "{purchaseUnit} = {containersPerPurchase} {base word}" (BRIEF-110 `_lib/units.ts`; none without a purchase unit) · เหลือ = `formatStock(item)` (`@/lib/stock/quantity:21`) + badge "หมด" danger (on hand ≤ 0) / "ใกล้หมด" warning (≤ threshold) / "ปกติ" neutral — category C: "—" and no badge (stock does not track it) · ที่มา: request → "พนักงานแจ้ง", sub "{requestedByName ?? "—"} {formatShortDateTime(requestedAt)}" + ` · "{note}"` when a note; threshold → "ระบบ", sub "เตือนที่ {formatStock({ ...item, quantityOnHand: lowStockThreshold })}" (no sub when the threshold is null) · qty input aria-label "จำนวนสั่ง {name}", default `suggestedQty` trimmed, suffix = `unitLabel(item)` (`_lib/labels.ts:16`) · ≈ ราคา = qty × `prefillPrice(item)` (BRIEF-110 `money.ts`) or "—". Bar: the board hint `:98` + button "สร้างใบสั่งซื้อ {n} ใบ", n = assigned groups with ≥ 1 checked row; disabled when n = 0.
  - **P-9 Create**: body `{ lines }` = checked rows of assigned groups in screen order, `qtyPurchaseUnits` as typed (contract rule; 0 / empty → inline "มากกว่า 0" under that input, no request), `expectedUnitCost` = the row's prefill price or `null`; key = `generateUuid()`; reused only while the request body is unchanged (a retry after a failure), **new whenever a checked line or a qty changes**, new after success. 409 `CONFLICT` (same key still running) → the same Toast as a network failure, same key. Pending → "กำลังสร้าง…", screen locked. Success → Toast (board `TOASTS.reorder`) title "สร้างร่างใบสั่งซื้อ {orders.length} ใบ", body = "{poNo} {supplierName}" joined " · " + " — ตรวจแล้วกด ส่ง", action "ดูใบสั่งซื้อ" → `/pos/stock/purchasing/orders`; `["purchasing"]` invalidated. `alreadyOrdered` non-empty → also Toast warning "{n} รายการมีในใบสั่งซื้อที่เปิดอยู่แล้ว"; `orders` empty → only that warning (no "สร้าง… 0 ใบ"); `unassigned` non-empty (a default changed meanwhile) → Toast warning "{n} รายการยังไม่มีผู้ขายประจำ — ตั้งผู้ขายก่อน". Network / 5xx → Toast danger "สร้างใบสั่งซื้อไม่สำเร็จ ลองอีกครั้ง", screen kept.
  - **P-10 Default-supplier picker (PG5)**: on unassigned rows, the BRIEF-107 `Picker` (label "ผู้ขายประจำ {name}", options = active suppliers) → `setDefaultSupplier` → refetch; the row appears in that group, checked. Failure → Toast danger "ตั้งผู้ขายประจำไม่สำเร็จ", row stays.
  - **P-11 Mocks** (`mocks/purchasing.ts`): reorder rows of their own, keyed by `stockIds.jameson` / `.gin` / `.syrup` (the POST mock resolves names through the stock items, `mocks/purchasing.ts:~300`; do not change `stockSeed`): Jameson (ลัง 8400 / ขวด 700, on hand 1120, threshold 1400, average 1.5000, default เจริญผล, threshold) · Syrup (ml, no container, request by "ต้น" with note "เหลือขวดเดียว", default ช้างทอง) · Gin (ขวด 700, on hand 0, threshold 700, no default). Jameson's ≈ ราคา = 1.5000 × 8400 = ฿12,600.00 per ลัง. A mutable reorder state (rows + defaults) that `resetPurchasing()` also clears; POST groups by default and removes created rows; PUT sets the default so the next GET moves the row. Controls added to the existing surface (widen the `ListScreen` and `failOnce` op unions and `defaults()`): `listMode` screen `"reorder"`, `failOnce` op `"reorder"` and `"setSupplier"`. Writes logged as today. The web spec declares its own control union, as `purchasing-orders.spec.ts:13-21`.
  - **P-12 Locked e2e** (Field e2e-change — approved at Ready, in session, 2026-12-12): `purchasing-orders.spec.ts:118` → `["ต้องสั่ง", "ใบสั่งซื้อ", "รับของ / ใบเสร็จ", "ผู้ขาย"]`. Nothing else.

## 10. Dry Run — walk the build steps (before Ready)
Walked by two fresh agents with only Rev 1 and the repo at `origin/main` `b15a2a1` (2026-12-12): build walk (general-purpose, sonnet, BR-1 … BR-9) and risk (general-purpose, opus, BR-10 against TX-1 … TX-6). Confirmed: `IdempotencyService` begin / finish / cancel and helpers (`idempotency.service.ts:17,25,31`, `idempotency-key.ts:4`, `request-hash.ts:3`); `InventoryModule` already imported by `PurchasingModule` (`purchasing.module.ts:30`); `restock_request` columns (`schema.sql:392`); `staff_user.display_name` (`:152`); `ScaledQuantitySchema` / `ScaledUnitCostSchema` usable in-file; `Picker`, `formatStock`, `formatShortDateTime`, `generateUuid`, `prefillPrice`, `containersPerPurchase` exist; only `purchasing-orders.spec.ts:118` asserts the sub-tab list; no route / permission count test; AC 1 and run-proof numbers re-derived (Jim Beam 1, Keg 2, Soda 1, Gin 1400 ÷ 8400 → 1).

| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 2 new specs, `:118` | `staff-session.ts:7,27` ✓ · Staff 403 `purchasing-orders.e2e-spec.ts:428-445` ✓ | helper sharing, control union → **§6, P-11** · AC 4 did not force overlap → **held lock + `pg_locks` wait** · two open requests, sent PO → **AC 1 fixtures** · header-vs-body order, empty / non-UUID header → **P-4, AC 3** |
| 1 | contracts, stock port | entity unmapped column (`inventory-item.entity.ts:6`) | service touching the entity → **P-6 via `IStockItemRepository` port + `lockById`** (lost update on `quantity_on_hand` / `average_cost`) |
| 2 | reorder SQL, math, PUT | supplier / item checks private in `PurchaseOrderService` | **P-5 constants in `purchase-order.errors.ts`, 5 injections** · duplicate rows from requests → **LATERAL LIMIT 1, `NOT EXISTS`** · C rows, threshold sub → **P-8** · out-of-stock without a level → **P-2 (Field: include)** · cost to purchasing-only roles → **P-1a (Field: accept)** |
| 3 | POST, openapi | `PurchasingModule` lacks `IdempotencyService` · controllers hand-listed in `create-openapi-document.ts` | **§4 module + openapi script** · deadlock with deduction / receive → **P-4 step 2 `ORDER BY id FOR KEY SHARE`** · READ COMMITTED, lock first, logs after commit, no catch, rollback of a later group, accepted limits → **P-4** · reuse of `create` → **called unchanged, joins the transaction** |
| 4 | web lib, mocks, tab | `apiPost` idempotency option, `apiPut` (`client.ts:183,193-199`) ✓ | mock ids, mutable state, unions → **P-11** |
| 5 | screen | ✓ | key per body, 409 CONFLICT, empty `orders`, `unassigned` → **P-9** · unit-label helper → **P-8** |
| 6 | gates, proof | stock editor threshold in base units (`draft.ts:66,114`) ✓ | in-flight 112 also regenerates `openapi.json` → **seed after BRIEF-112** |

**Builder's choice**
| Item | Bound |
|---|---|
| File split under `reorder/` and `_lib/reorder.ts` | FE-30 … FE-33 |
| `LATERAL` vs `DISTINCT ON` for the newest request | one row per item, newest by `created_at DESC, id DESC` |

Whole-brief checks: A gates exist (pass) · B depends-on merged; overlap with 112 on `openapi.json` → seed after 112 (pass with order) · C CD-18 snapshot present, no reorder screen on `main` (pass) · D run proof numbers checked; threshold on A with opening 0 not blocked by the contract (pass) · E Read list sections exist (pass).

`Reviewed: subagent · general-purpose (sonnet) + BR-10 (opus) · BR gaps 27 closed · 2026-12-12`. The builder walks again at `execute` §1b.

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Both specs (§6) + P-12; run red; lock commit with `Approved-by: Field (e2e-change)` | red output in handoff; lock pushed |
| 1 | Contracts P-1 + stock port P-6 (entity column, service, export) + its spec (lock before save) | contracts + inventory unit green |
| 2 | Reorder read: SQL P-2, `reorder-math` P-3, `GET` route + PUT P-5 | AC 1, 5, 6 green |
| 3 | `POST /purchasing/reorder/po` P-4 (idempotency, lock, grouping) + openapi (incl. `create-openapi-document.ts`); unit specs: the advisory lock is the first statement, the step-2 SQL has `ORDER BY` id + `FOR KEY SHARE`, logs after commit | AC 2–4 green; `purchasing-orders` + `purchasing-receipts` e2e green (handoff *Callers affected*); backend suites green |
| 4 | Web: API wrappers, `_lib/reorder.ts` (grouping, totals, n), mocks P-11, sub-tab P-7 | unit green |
| 5 | Screen P-8 … P-10 + 1024 / 390 | AC 7–11 green; frontend suites green |
| 6 | Gates + run proof + screenshots + `design.md` ④ ⑧ status | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). Field in session: ④ + ⑧ one brief, oversize. |
| 2 | 2026-12-12 | Dry Run (build walk + BR-10 risk, 27 gaps) closed: lock order `FOR KEY SHARE` by id after the advisory lock, READ COMMITTED, logs after commit; P-6 through the repository port with `lockById`; AC 4 forced overlap; key per body, 409 / empty results on the web; LATERAL newest request, `NOT EXISTS`; openapi script, module providers, error constants, 5 injections; C rows; mocks; seed after BRIEF-112. |
| 3 | 2026-12-12 | Ready — Field, in session: cost visible to purchasing roles (P-1a), out-of-stock items without a level included (P-2), P-12 e2e-change approved; executor Antigravity; seed after BRIEF-112 merges. |
| 4 | 2026-12-12 | Rev 4 — brief check gaps · Source: Field, session, 2026-12-12: `ReorderItemSchema.quantityOnHand` uses signed `QuantitySchema` (`stock.ts:14`); P-4 step (2) locks referenced suppliers in a separate `ORDER BY id FOR KEY SHARE` query; `Depends on` updated (`BRIEF-112` merged `29301a8`). |
