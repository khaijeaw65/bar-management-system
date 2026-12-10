# BRIEF-085 — Stock items: create the stock tables and the items API (stock slice ①)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork (fallback Codex) |
| **Type** | Feature |
| **Link** | `Feature: stock` → [requirements](../features/stock/requirements.md) · [design](../features/stock/design.md) *Slices* ① |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | none (`main` @ 8435d37) · `docs/features/stock/design.md` + `ui.md` + `requirements.md` Rev-2 spec fixes and `docs/field-kit-lessons.md` (uncommitted in the main checkout — **ride in the seed commit**) · **Unblocks** stock ② (recipe + deduction), ⑥ (web CD-16) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high (owner-accepted oversize) |
| **Flags** | migration on existing rows (hard) · idempotency + transaction on create (hard — reuses the existing Redis idempotency gate) · auth: permission seed (hard — guard unchanged) — **owner-accepted oversize** (Field, in session, 2026-12-11: one approved slice; the split would leave a migration-only brief with no user flow) |

## 1. Goal
The owner or a manager can set up a stock item once (name, unit, container, category, opening stock with its cost, warning level, auto-86 switch, purchase unit), see the item list with a low / out status, edit it and archive it. The same migration creates every stock table, so later stock slices add only code. Requirements: R1, R9 (no receiving form here).

## 2. Scope
**In:**
- One migration that creates the whole stock schema from `docs/schema.sql` §5 (`:340-466`): the enums `inv_category` and `inv_tx_type`; the tables `inventory_item`, `menu_variant_ingredient`, `inventory_transaction`, `restock_request`, `container_open`, `loss_explanation`, `stock_override`, `stock_count`, `stock_count_line`; their indexes (`:1242-1249`) and `updated_at` triggers (`:1315-1317`); `venue.loss_threshold_pct`; and the P4 permission seed.
- Permission codes `inventory:manage` and `inventory:open_container` in `@bar/contracts`.
- A new `InventoryModule` with four routes: `GET /inventory/items`, `POST /inventory/items`, `PATCH /inventory/items/:id` and `POST /inventory/items/:id/archive`.
- New contracts schema `stock.ts` and three error codes.
- Two existing contract enums brought back in line with `docs/schema.sql`, because `main` is red on `enums.test.ts` without this. `InvTxTypeSchema` gets the 8 stock values, and `AiInsightKindSchema` is removed (DR-032). See P-17.
- The regenerated `docs/api/openapi.json`.

**Out:**
- **`DELETE /inventory/items/:id` is removed from the feature.** NEST-50 allows soft delete only, and archive is the soft delete (Field, in session, 2026-12-11). design P2 and ui.md are fixed to match.
- Recipe endpoint and deduction → ②.
- Derived `out_of_stock` on menu and order, and overrides → ③.
- Container open, loss and adjust → ④. Count → ⑤.
- All web screens → ⑥–⑨, including the frontend `mocks/permissions.ts` Staff list (⑦).
- `default_supplier_id` foreign key and stock receive → purchasing.
- Reading and writing `venue.loss_threshold_pct` (ui.md S4 open) → ④.
- Unarchive. There is no P2 endpoint for it; spec gap logged in §10.
- `restock_request` logic → shift-cash-close. Only the table is created here.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Migrations run on a database at `main` | All 9 stock tables, both enums (exact values from `schema.sql:31-32`), the 8 stock indexes and the 3 `updated_at` triggers exist. A `venue` row that existed before the migration has `loss_threshold_pct = 10.00`. `down` removes all of it, and `up` runs again cleanly. |
| 2 | Migrations run | `inventory:manage` is granted to ทั้งหมด (Owner) and จัดการร้าน (Manager). `inventory:open_container` is granted to ทั้งหมด, จัดการร้าน and งานพนักงาน (Staff). `GET /api/me/permissions` for an Owner lists both codes. |
| 3 | Owner `POST /api/inventory/items` with opening stock 2800 ml at cost 1.2857 per ml | 201, item with `quantityOnHand "2800.000"`, `averageCost "1.2857"`, `status "ok"`. Exactly one `inventory_transaction` row: `opening`, delta `2800.000`, `unit_cost_snapshot 1.2857`, `created_by` = the caller. |
| 4 | Create with `openingQty` and `openingUnitCost` both omitted | 201, `quantityOnHand "0.000"`, `averageCost null`, `status "out"` (tracked category). No transaction row is written. |
| 5 | The same create is repeated with the same `Idempotency-Key`, or two arrive at once | Same body both times; one item and at most one opening row exist. The same key with a different body → 409 `IDEMPOTENCY_KEY_REUSED`. |
| 6 | Create or rename to a name an active item already uses (case and surrounding spaces ignored) | 409 `INVENTORY_ITEM_NAME_TAKEN`. The name of an archived item can be reused. |
| 7 | The body breaks one of the 8 rules in P-5 | 400 `VALIDATION_ERROR`, nothing written |
| 8 | Owner `PATCH` with the whole form | 200, fields updated. `quantityOnHand` and `averageCost` are unchanged, and `updatedAt` was set by the trigger. |
| 9 | `PATCH` changes `unit` while a `menu_variant_ingredient` row uses the item | 409 `INVENTORY_UNIT_IN_USE`. The same PATCH with the unit unchanged → 200. |
| 10 | `PATCH` an archived item | 409 `INVENTORY_ITEM_ARCHIVED` |
| 11 | `POST …/archive` | 200, `isActive false`. The item no longer appears in `GET /inventory/items`. Archiving again → 200, same body. |
| 12 | `GET /inventory/items?category=A&status=low&q=jam` | Only active items matching every given filter, ordered by name, each with `status` (P-7), at most 500 rows. An invalid filter value → 400. |
| 13 | A Staff session calls any of the 4 routes · an unknown id | 403 `FORBIDDEN` · 404 `NOT_FOUND` (PATCH, archive) |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/providers/database/migrations/1763700000000-StockCore.ts` (new) | P1 DDL + P4 seed, `up` / `down` |
| `app/backend/src/providers/database/migrations.ts` | register `StockCore1763700000000` (after `:43`) |
| `app/backend/src/modules/inventory/inventory.module.ts` (new) | wiring (mirrors `menu.module.ts:24-34`: `TypeOrmModule.forFeature`, `RedisModule`, `IdempotencyService`; provides `{ provide: IStockItemRepository, useClass: StockItemTypeormRepository }`) |
| `app/backend/src/modules/inventory/domain/ports/stock-item.repository.port.ts` (new) | `export abstract class IStockItemRepository` (NEST-02, P-15) |
| `app/backend/src/modules/inventory/domain/stock-item.types.ts` (new) | domain types |
| `app/backend/src/modules/inventory/application/stock-item.service.ts` (+ `.spec.ts`) (new) | create (+ opening row, one transaction), update (archived check, unit lock), archive, list + status |
| `app/backend/src/modules/inventory/infrastructure/persistence/inventory-item.entity.ts` · `inventory-transaction.entity.ts` · `menu-variant-ingredient.entity.ts` · `inventory.entities.ts` · `stock-item.typeorm-repository.ts` (new) | persistence |
| `app/backend/src/modules/inventory/infrastructure/http/stock-items.controller.ts` (new) | the 4 routes, `@RequirePermissions('inventory:manage')`, `Idempotency-Key` on create |
| `app/backend/src/app.module.ts` | import `InventoryModule` (after `MenuModule`, `:39`) |
| `app/packages/contracts/src/schemas/stock.ts` (new) + `stock.test.ts` (new) · `index.ts` | item DTOs (P-5…P-7) |
| `app/packages/contracts/src/schemas/permissions.ts` · `permissions.test.ts` | +2 codes (length 22 → 24) |
| `app/packages/contracts/src/schemas/iam-admin.ts` | catalog row `inventory` (P-13) |
| `app/packages/contracts/src/schemas/errors.ts` | +3 codes (P-9) |
| `app/packages/contracts/src/schemas/enums.ts` | `InvTxTypeSchema` = schema values; `AiInsightKindSchema` + its `ai_insight_kind` map entry removed (P-17) |
| `app/backend/test/stock-schema.e2e-spec.ts` · `inventory-items.e2e-spec.ts` (new) | AC 1–2 · AC 3–13 |
| `app/backend/test/iam-seed.e2e-spec.ts` · `updated-at-trigger.e2e-spec.ts` | locked e2e edits (P-12) |
| `app/backend/test/staff-session.ts` | `clearStaffAndVenue` deletes stock rows first (P-11, Step 2) |
| `docs/api/openapi.json` | regenerated |
| `docs/features/stock/design.md` | Step 6: *Slices* row ① status only (agent-boundaries `:45`). The *As-is* bullet is Cowork's at audit. |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/stock/requirements.md` | Flow step 1 · R1, R4 (auto-86 default), R9 | what the owner does |
| `docs/features/stock/design.md` | *Contracts* → P1 (all bullets) · P2 *Items* line + *Errors* line · P4 · *Code map* rows `stock-item.service.ts`, `contracts/…/stock.ts` · *Rules* (append-only) · *Slices* row ① | what to build against |
| `docs/features/stock/ui.md` | *CD-16 — Action table* rows `create item`, `edit item`, `archive item` · *CD-16 — Behaviour decisions* bullets 1, 3, 4, 5 | client keys, error → state, unit lock, status rule |
| `docs/schema.sql` | `:31-32` · `:53` · `:340-466` · `:1242-1249` · `:1315-1317` · `:1350-1363` | exact DDL to copy |
| `docs/rules/backend.md` | NEST-02, NEST-44, NEST-50, NEST-56, NEST-94 | the rules P-14…P-16 apply or record exceptions to |
| `docs/rules/audit.md` | §3 TX-1…6 · SEC-1, SEC-2, SEC-5 · MIG-1…4 | flag checklists the audit will answer |

## 5. Gates
```bash
pnpm install                         # fresh worktree: before the seed baseline (mobile typecheck is red without it: expo-crypto, expo-web-browser, expo-secure-store)
pnpm --filter @bar/contracts build   # before any test (BRIEF-081 handoff)
pnpm --filter @bar/contracts lint · typecheck · test
pnpm --filter @bar/backend lint · typecheck · test · test:e2e · openapi:check
pnpm --filter @bar/frontend typecheck · test    # contracts consumer (PERMISSION_CODES widened)
pnpm --filter @bar/mobile typecheck             # contracts consumer
```
Run `test:e2e` with no dev backend running: the e2e suite flushes Redis DB 0 (`menu-write.e2e-spec.ts:49`).

**Baseline on `main` (scan 2026-12-11):** after `pnpm install` everything is green except `contracts test`, which is **red on `main`**: 1 failure, `enums.test.ts` "matches every CREATE TYPE". The cause is P-17. The seed baseline records that single failure and goes on; it is **not** a stop. Any other red is a stop. In the scan, `test:e2e` failed once and then passed on a rerun. If the first run fails, rerun it once and record both outputs in the handoff.

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, and commits them as `test(BRIEF-085): acceptance (red)`. The lock commit holds the two new spec files and the two P-12 edits, with trailer `Approved-by: Field (e2e-change)`. `staff-session.ts` is **not** in the lock commit (Step 2). Mirror `test/menu-write.e2e-spec.ts:29-53` for setup: `AppModule`, `configureApp`, `listen(0)`, `runMigrations`, `insertStaff` / `staffSession`, Redis `flushdb`. Each new spec deletes its own stock rows in `beforeEach` / `afterAll`, before calling `clearStaffAndVenue`.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | migrated test DB | query `information_schema.tables`, `pg_enum`, `pg_indexes`, `pg_trigger` | the 9 tables; enum values in schema order; indexes `uq_inventory_item_name_active`, `idx_inv_tx_item`, `idx_inv_tx_reference`, `idx_restock_item`, `idx_restock_status`, `idx_container_open_item`, `idx_stock_override_item`, `uq_stock_count_one_draft`; triggers `trg_inventory_item_updated_at`, `trg_restock_request_updated_at`, `trg_stock_count_updated_at` | `stock-schema.e2e-spec.ts` |
| 1 | same | `const m = new StockCore1763700000000(); const runner = dataSource.createQueryRunner(); try { await m.down(runner); <assert gone>; INSERT a venue row; } finally { await m.up(runner); await runner.release(); }`, then assert. Pattern: `menu-write.e2e-spec.ts:270-280`. | after `down`: no stock table, enum, `loss_threshold_pct` column or `inventory:*` permission. After `up`: the venue row inserted while down has `loss_threshold_pct = 10.00`, and the assertions of the first row pass. Clean up that venue row. | `stock-schema.e2e-spec.ts` |
| 2 | migrated | `policy_permission` joined to `permission` by fixed policy ids (`default-groups.ts:14-18`) · Owner `GET /api/me/permissions` | grants exactly as AC 2; response `permissions` includes both codes | `stock-schema.e2e-spec.ts` |
| 3 | Owner session | `POST /api/inventory/items` `{ name: 'Bulleit Bourbon', category: 'A', unit: 'ml', containerName: 'ขวด', containerSize: '700', lowStockThreshold: '1400', auto86Enabled: true, purchaseUnit: 'ลัง', unitsPerPurchase: '4200', openingQty: '2800', openingUnitCost: '1.2857' }` | 201 body as AC 3; `SELECT` on `inventory_transaction` → 1 row as AC 3 | `inventory-items.e2e-spec.ts` |
| 4 | Owner | same body with name 'Jim Beam' and **both** opening fields omitted | 201, `quantityOnHand '0.000'`, `averageCost null`, `status 'out'`; 0 transaction rows for it | same |
| 5 | Owner, header `Idempotency-Key: <uuid>` | (a) same create twice in sequence · (b) the same second key, same body, sent twice at once via `Promise.all` · (c) the first key with another name | (a) identical bodies, one item, one opening row · (b) identical bodies, one item, one opening row · (c) 409 `IDEMPOTENCY_KEY_REUSED` | same |
| 6 | active 'Jameson' · archived 'Old Rum' | create ' jameson ' · rename another item to 'JAMESON' · create 'old rum' | 409 `INVENTORY_ITEM_NAME_TAKEN` twice · 201 | same |
| 7 | Owner | one request per P-5 validation rule (8 cases) | each 400 `VALIDATION_ERROR`; item count unchanged | same |
| 8 | item from AC 3 | `PATCH` whole form with new name, threshold and container size | 200 with new values; `quantityOnHand`, `averageCost` unchanged; `updatedAt` later than `createdAt` | same |
| 9 | item + a `menu_variant_ingredient` row inserted by SQL against a menu variant from `seedMenu` (`src/cli/seed-menu-catalog.js`, as `menu-write.e2e-spec.ts:11`) | `PATCH` with `unit: 'piece'` · same PATCH with `unit: 'ml'` | 409 `INVENTORY_UNIT_IN_USE` · 200 | same |
| 10 | archived item | `PATCH` | 409 `INVENTORY_ITEM_ARCHIVED` | same |
| 11 | active item | archive · `GET` list · archive again | 200 `isActive false` · item absent · 200 same body | same |
| 12 | 5 items (name · category · qty · threshold): `Jameson` A 2100 / 1400 (ok) · `Jim Beam` A 700 / 1400 (low) · `Chivas` A 0 / 1400 (out) · `Syrup` B 500 / 750 (low) · `Lime` C no opening / null. `q=JAM` matches Jameson + Jim Beam. | `?category=A` · `?status=low` · `?q=JAM` · `?category=X` | A rows only · the 3 low/out rows (C never) · substring match ignoring case · 400; every list ordered by `lower(name)`; the C row has `status null` | same |
| 13 | Staff session (`insertStaff(…, 'พนักงาน')`) · Owner + random uuid | each of the 4 routes · PATCH (valid whole-form body) / archive on an unknown id | 403 `FORBIDDEN` · 404 `NOT_FOUND` | same |

Cases already true before the build: none. The tables, codes and routes do not exist, so every case fails red. `iam-seed` and `updated-at-trigger` fail red on the Staff list and the trigger count.

## 7. Run proof  *(runproof)*
From the repo root, with `app/backend/.env` copied from `.env.example` (PG* vars, `PORT=3011`, `NODE_ENV=local` → demo login on):
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
(cd app/backend && pnpm migration:run)
(cd app/backend && pnpm start:dev > /tmp/api.log 2>&1 &) ; sleep 20
curl -s localhost:3011/api/health                                          # 200
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
KEY=$(node -e 'console.log(crypto.randomUUID())')
BODY='{"name":"Jameson","category":"A","unit":"ml","containerName":"ขวด","containerSize":"700","lowStockThreshold":"1400","auto86Enabled":true,"purchaseUnit":null,"unitsPerPurchase":null,"openingQty":"2100","openingUnitCost":"1.1143"}'
curl -s -b /tmp/j -H 'content-type: application/json' -H "Idempotency-Key: $KEY" -d "$BODY" localhost:3011/api/inventory/items   # 201, note id
curl -s -b /tmp/j 'localhost:3011/api/inventory/items?status=low'           # [] (2100 > 1400)
curl -s -b /tmp/j -X PATCH -H 'content-type: application/json' \
  -d '{"name":"Jameson","category":"A","unit":"ml","containerName":"ขวด","containerSize":"700","lowStockThreshold":"2100","auto86Enabled":true,"purchaseUnit":null,"unitsPerPurchase":null}' \
  localhost:3011/api/inventory/items/<id>                                   # 200, status "low"
curl -s -b /tmp/j 'localhost:3011/api/inventory/items?status=low'           # Jameson listed
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -c "select tx_type, delta_quantity, unit_cost_snapshot from inventory_transaction"
pkill -f 'nest start'
(cd app/backend && pnpm migration:revert && pnpm migration:run)           # down + up on the dev DB
```
The handoff records each command's output.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:**
  - `docs/api/openapi.json`: regenerated only.
  - `app/backend/test/iam-seed.e2e-spec.ts:57-60`: P-12.
  - `app/backend/test/updated-at-trigger.e2e-spec.ts:23-40`, `:73` and `:194-222`: P-12.
  - `docs/features/stock/design.md`, `ui.md`, `requirements.md` and `docs/field-kit-lessons.md` (new): Cowork's Rev-1–3 spec fixes. They ride **unchanged** in the seed commit. The executor's only later edit is the Step 6 *Slices* row.

  Both e2e edits go in the Step 0 lock commit with trailer `Approved-by: Field (e2e-change)`. `docs/schema.sql` and `docs/rules/backend.md` are **not** edited.
- **Pre-decided:**
  - **P-1** Opening row only when `openingQty > 0`. Then `openingUnitCost` is required: it sets `average_cost` and the row's `unit_cost_snapshot`. With `openingQty` 0 or omitted, `openingUnitCost` must be omitted or null. There is no DELETE route (§2 Out). — Source: Field, in session (triage Q2 + NEST-50 follow-up), 2026-12-11.
  - **P-2** Seed: `inventory:manage` → policies `…a0001` (ทั้งหมด), `…a0002` (จัดการร้าน). `inventory:open_container` → `…a0001`, `…a0002`, `…a0003` (งานพนักงาน). Use `ON CONFLICT DO NOTHING` like `1763600000000-OrderItemAdjustment.ts:25-39`. `down` deletes those grants and both permission rows. — Source: design P4 + Owner added by Field, in session (triage Q3), 2026-12-11.
  - **P-3** `restock_request` is created in this migration with its trigger. No code uses it. — Source: Field, in session (triage Q4), 2026-12-11.
  - **P-4** Migration DDL is copied **verbatim** from `docs/schema.sql` (Read list rows), except one line: `inventory_item_default_supplier_fk` (`:487`) is **not** added, because `supplier` does not exist yet. `venue.loss_threshold_pct NUMERIC(5,2) NOT NULL DEFAULT 10`. `down` drops in exact reverse order: triggers, then tables, then enums, then the column, then the seed rows. — Source: design P1 (Field, 2026-11-22) · purchasing owns the FK.
  - **P-5** Contract `stock.ts`. Export names: `InventoryUnitSchema`, `StockStatusSchema`, `InventoryItemSchema`, `CreateInventoryItemSchema`, `UpdateInventoryItemSchema`, `InventoryItemListQuerySchema`, `InventoryItemListSchema`, each with its `type`.
    - Quantities are decimal **strings**, the same way `MoneySchema` handles money (`common.ts:6`). Request quantity: `^\d{1,9}(\.\d{1,3})?$`. Request cost: `^\d{1,8}(\.\d{1,4})?$`. Responses are Postgres's fixed scale: quantity `^-?\d+\.\d{3}$`, cost `^\d+\.\d{4}$`.
    - Units: `'ml' | 'piece' | 'portion'`. Category: reuse the existing `InvCategorySchema` (`enums.ts:88`); do not define a second one.
    - **Create** fields: `name` (trimmed, 1–200), `category`, `unit`, `containerName` (1–50 or null), `containerSize` (> 0 or null), `lowStockThreshold` (≥ 0 or null), `auto86Enabled` (boolean, **required**), `purchaseUnit` (1–50 or null), `unitsPerPurchase` (> 0 or null), `openingQty?`, `openingUnitCost?`.
    - **Update** fields: the same minus the two opening fields. Whole form, every field required.
    - The **8 validation cases**, each a `VALIDATION_ERROR`:
      1. empty name
      2. `containerSize` 0
      3. container name given without a size, or size without a name
      4. purchase unit given without units per purchase, or units without the unit
      5. negative threshold
      6. `openingQty > 0` without a cost
      7. a cost sent with opening 0 or no opening
      8. category `C` with `openingQty > 0`, a non-null threshold or `auto86Enabled: true`
  - **P-6** Response `InventoryItem` fields: `id`, `name`, `category`, `unit`, `containerName`, `containerSize`, `quantityOnHand`, `lowStockThreshold`, `auto86Enabled`, `purchaseUnit`, `unitsPerPurchase`, `averageCost`, `isActive`, `status`, `createdAt`, `updatedAt`. Every value can be null exactly where its database column can (`schema.sql:345-364`). `default_supplier_id` is not exposed. After every insert or update the repository **re-reads the row**, so quantities and costs come back at DB scale (`"2800.000"`, `"1.2857"`) and `updatedAt` is the trigger's value.
  - **P-7** `status`:
    - Category C → `null`.
    - `quantityOnHand ≤ 0` → `'out'`.
    - Threshold set and quantity ≤ threshold → `'low'`.
    - Everything else → `'ok'`.

    List query params: `category?` (A|B|C), `status?` (only `'low'`, meaning low or out), `q?` (trimmed, case-insensitive substring on name; `%` and `_` escaped). Archived items are never listed. Order: `lower(name), id`. `LIMIT 500`, no cursor. Response: `InventoryItem[]` in the standard envelope. — Source: ui.md CD-16 *Behaviour decisions*, board chip "ใกล้หมด / หมด" · NEST-44 cap: Field, in session, 2026-12-11.
  - **P-8** Routes and status codes:
    - Create: 201.
    - PATCH, archive: 200. Archive of an archived item: 200 with the same item.
    - Unknown id: 404 `NOT_FOUND` "ไม่พบรายการสต็อก". A non-uuid id goes through `requireUuid` (`common/http/http-input.ts`).
    - All routes require `inventory:manage`.
    - Create takes an optional `Idempotency-Key`, scope `'inventory-item'`, with the same begin/finish/cancel flow as `menu-item-write.controller.ts:59-97`.
    - No `updatedAt` stale check, because P2 has no STALE code.
    - Check order for PATCH after the body is parsed (an invalid body → 400 first):
      1. unknown id → 404
      2. archived → 409 `INVENTORY_ITEM_ARCHIVED`
      3. unit changed while a recipe line uses the item → 409 `INVENTORY_UNIT_IN_USE`
      4. name clash → 409 `INVENTORY_ITEM_NAME_TAKEN`, from the unique index at save

      Archive: unknown id → 404, then repeat-safe 200.
  - **P-9** Error codes added to `ErrorCodeSchema`, with messages:
    - `INVENTORY_ITEM_NAME_TAKEN` 409 "ชื่อนี้มีอยู่แล้ว"
    - `INVENTORY_ITEM_ARCHIVED` 409 "รายการนี้ปิดใช้งานแล้ว"
    - `INVENTORY_UNIT_IN_USE` 409 "เปลี่ยนหน่วยไม่ได้ — ใช้อยู่ในสูตรเมนู"

    `INVENTORY_ITEM_HAS_HISTORY` is removed from the feature with DELETE. `UNDO_WINDOW_EXPIRED` waits for ④.
  - **P-10** Name uniqueness: the unique index `uq_inventory_item_name_active` decides. Catch `23505` on that exact constraint → 409, following `menu-write.typeorm-repository.ts:228-244` (DR-025). There is no pre-check query. The catch sits outside the failed transaction (TX-3). `unit` is locked when any `menu_variant_ingredient` row references the item. Category changes are allowed, and `quantityOnHand` stays as it is.
  - **P-11** Create runs in one `@Transactional()` on the service method (`@nestjs-cls/transactional`, as in `order-adjustment.service.ts:2,43`): insert the item, then the opening row. The **service** reads `ClsService.get('userId')` (as `audit-log.service.ts:31`) and passes it to the repository as `actorId` for `inventory_transaction.created_by`. That entity, like the `menu_variant_ingredient` entity (no audit or timestamp columns, `schema.sql:367-373`), is a plain entity that does not extend `BaseEntity`, the same as `notification.entity.ts:10`. `inventory_item` extends `BaseEntity` (NEST-56). The idempotency gate (Redis) stays outside the transaction. In **Step 2**, `clearStaffAndVenue` (`test/staff-session.ts:34`) gets new first lines: `DELETE` on `stock_count_line, stock_count, loss_explanation, stock_override, container_open, restock_request, inventory_transaction, menu_variant_ingredient, inventory_item`, in that order.
  - **P-12** Locked e2e edits (Step 0, lock commit, `Approved-by: Field (e2e-change)`):
    - (a) `iam-seed.e2e-spec.ts:57-60`: add `'inventory:open_container'` to the Staff list.
    - (b) `updated-at-trigger.e2e-spec.ts`: add `'inventory_item', 'restock_request', 'stock_count'` to `TRIGGERED_TABLES` (`:23-40`, 17 → 20). In AC-5 (`:194-222`), import `StockCore1763700000000`, call `stockCore.down(runner)` **first** (before `orderItemAdjustment.down`) and `stockCore.up(runner)` **last**. Update both test titles from 17 to 20: `:73` "attaches the trigger to the 17 tables…" and `:194` "revert drops the 17 triggers…".

    — Source: Field, in session, 2026-12-11 (precedent: `orderItemAdjustment` in the same spec).
  - **P-13** `PERMISSION_CATALOG` row `{ resource: 'inventory', label: 'สต็อก', actions: [ { code: 'inventory:manage', label: 'จัดการสต็อก' }, { code: 'inventory:open_container', label: 'เปิดของใหม่' } ] }`, appended after the last row (`iam-admin.ts:68`). — Source: CD-17 label "เปิดของใหม่", rail label "สต็อก".
  - **P-14** **NEST-94 exception:** `InventoryModule` owns the `menu_variant_ingredient` entity and reads it for the unit lock. Stock ② writes it here too, as design *Code map* says. `backend.md` stays unchanged (protected). The conflict is logged in `docs/field-kit-lessons.md`. — Source: Field, in session, 2026-12-11.
  - **P-15** **NEST-02 followed:** the port is `domain/ports/stock-item.repository.port.ts` → `export abstract class IStockItemRepository` with `public abstract` methods, bound with `useClass`. This differs from the older modules' naming on purpose. — Source: Field, in session, 2026-12-11.
  - **P-16** **NEST-50 followed:** no hard delete. `DELETE /inventory/items/:id` and `INVENTORY_ITEM_HAS_HISTORY` are dropped from design P2 and ui.md CD-16 (spec fix in this revision). — Source: Field, in session, 2026-12-11.
  - **P-17** `enums.ts` is brought in line with `docs/schema.sql`: `InvTxTypeSchema` = `['opening','purchase','usage','cancel','waste','adjustment','count','loss']`, in schema order (`schema.sql:32`). `AiInsightKindSchema`, its type and the `ai_insight_kind:` entry in the SQL-name map are deleted; nothing in `app/` uses them. `enums.test.ts` is not edited: it goes green once these match (verified 2026-12-11, these are the only two differences). — Source: stock P1 (Field, 2026-11-22) · DR-032 *Approved* (`DR-032-own-ml-no-llm.md:68`: `ai_insight_kind` removed from the schema).

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent with only this brief and the repo, 2026-12-11, Rev 1). Its rows, with the resolution of each gap:

| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 2 new specs · `iam-seed.e2e-spec.ts:57-60` · `updated-at-trigger.e2e-spec.ts` | setup `menu-write.e2e-spec.ts:29-53` ✓ · policy ids `default-groups.ts:14-18` ✓ · migration down/up pattern `menu-write.e2e-spec.ts:270-280` ✓ | `staff-session.ts` cleanup in Step 0 turns every spec red → **moved to Step 2** (P-11). `/api/iam/me/permissions` does not exist → **`/api/me/permissions`** (`me.controller.ts:14,21`). AC 4 body ambiguous → **both opening fields omitted**. `undoLastMigration` fragile → **explicit `StockCore` down/up in try/finally** (§6 row 2). |
| 1 | `contracts/…/stock.ts` (new) · `permissions.ts:27` · `permissions.test.ts:5` · `iam-admin.ts:68` · `errors.ts:45` · `index.ts` | `MoneySchema` `common.ts:6` ✓ · catalog test `iam-admin.test.ts:6` ✓ · no `Record<PermissionCode>` consumers ✓ | export names → **P-5 names them** |
| 2 | `migrations/1763700000000-StockCore.ts` (new) · `migrations.ts:43` | DDL lines ✓ · FK targets `staff_user`, `menu_item_variant`, `menu_item` ✓ · `set_updated_at()` ✓ · seed pattern ✓ | locked `updated-at-trigger.e2e-spec.ts` AC-5 breaks (function drop without CASCADE; count 17→20; `iamCore.down/up` wipes grants) → **P-12(b) unlock**; with `stockCore` down first / up last the grants come back |
| 3 | inventory domain / ports / persistence (new) | `BaseEntity` ✓ · `txHost.tx` + 23505 catch `menu-write.typeorm-repository.ts:62,229-244` ✓ · non-BaseEntity precedent ✓ | NEST-94 conflict → **P-14 exception** · NEST-02 naming → **P-15** · decimal scale after save → **P-6 re-read** |
| 4 | `stock-item.service.ts` (new) | `@Transactional()` `order-adjustment.service.ts:2,43` ✓ · cls `cls-user.interceptor.ts:29`, `audit-log.service.ts:31` ✓ | NEST-44 → **P-7 `LIMIT 500`** · NEST-50 → **P-16 DELETE dropped** · who reads cls → **service (P-11)** |
| 5 | controller · module · `app.module.ts:39` · `openapi.json` | idempotency flow `menu-item-write.controller.ts:59-97` ✓ · `requireUuid` → 404 ✓ · `@ApiQuery` `tickets.controller.ts:35-39` ✓ · `route-coverage.ts:18-22` ✓ | none |
| 6 | `design.md` | gate scripts ✓ · demo-login cookie, no CSRF (`auth-cookies.ts:15`) ✓ | `psql "$DATABASE_URL"`, blocking `start:dev`, missing PATCH body, `uuidgen` → **§7 rewritten** · `requirements.md` not executor-editable (`agent-boundaries.md:45`) → **Briefs row written by Cowork now; Step 6 limited to design.md rows** |

**Builder's choice**
| Item | Bound |
|---|---|
| File split, private helper names, mapper placement | inside `app/backend/src/modules/inventory/` and the files in §4; module exports nothing in ① |
| `status` / filters computed in SQL or in the mapper | same result as P-7 for every row; one query per list call |
| Order of `CREATE` statements inside `up` | foreign keys resolve; `down` is the exact reverse |

**Spec gap found while drafting (not blocking ①):** the archive dialog copy says "เปิดกลับได้ภายหลัง", but there is no unarchive endpoint. Field decides before ⑥.

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts exist | `app/backend/package.json:17-34` · `app/packages/contracts/package.json:19-21` · `app/frontend/package.json:11-13` · `app/mobile/package.json:51-53` | pass |
| B | Depends-on merged · no overlap | no depends-on. In flight: `feat/BRIEF-065-mobile-push` touches only `app/mobile/**` + its brief. 081 merged. | pass |
| D | Run proof feasible | demo login `auth.controller.ts:117` (cookie, no CSRF) · `.env.example:2-9` · compose file | pass |
| E | Read list sections exist | design.md *Contracts*, *Rules*, *Slices* · ui.md `:68-70`, `:79-85` · schema.sql rows · backend.md `:284,564,611,680,790` · audit.md `:36-73` | pass |

**Executor scan:** `scan BRIEF-085` by Claude Code, 2026-12-11 (`.field-kit/state/kj-scan-BRIEF-085.md`). 9 gaps:
- gap 1 → P-17 + §5 baseline note
- gap 2 → `pnpm install` in §5
- gap 3 → `:73` unlock + P-12(b)
- gap 4 → P-8 check order + AC 13 body
- gap 5 → AC 5(b) wording
- gap 6 → AC 12 fixture
- gap 7 → P-11 plain entity
- gap 8 → §9 seed unlocks; *As-is* bullet moved to Cowork
- gap 9 → already handled (Step 0)

All resolved in Rev 3.

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the two e2e files from §6 and make the P-12 edits. Run them; they go red. Commit the lock with the `Approved-by: Field (e2e-change)` trailer. If the pre-push hook blocks the red push, ask Field for `--no-verify` (BRIEF-081 handoff). | red output in handoff; lock pushed |
| 1 | Contracts: `enums.ts` fix (P-17), `stock.ts` (P-5…P-7) with `stock.test.ts`, the 2 permission codes, the catalog row (P-13), the 3 error codes (P-9). Export from `index.ts`, set `permissions.test.ts` to length 24, then build contracts. | contracts lint, typecheck and test green |
| 2 | Migration `1763700000000-StockCore.ts` (P-1…P-4), registered in `migrations.ts`, plus the `staff-session.ts` cleanup lines (P-11) in the same commit | `stock-schema`, `iam-seed`, `updated-at-trigger` e2e green; whole e2e suite still green |
| 3 | Port (P-15), types, entities and the TypeORM repository: insert + re-read, update + re-read, find, list (P-7), recipe-use check (P-14), 23505 → name-taken (P-10) | repository unit tests green |
| 4 | `StockItemService`: create in one transaction (P-1, P-11), update (archived check, unit lock), archive (repeat-safe), list | service unit tests green |
| 5 | Controller + `InventoryModule` + `app.module.ts` import. Wire idempotency (P-8). Run `openapi:export` and commit `docs/api/openapi.json`. | `inventory-items` e2e green; `route-permissions` e2e green |
| 6 | Gates (§5) + run proof (§7). Sync `design.md` *Slices* row ①: status `built — BRIEF-085`. | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork). Triage + Q1–Q4 answered by Field in session. |
| 2 | 2026-12-11 | Dry Run (fresh agent) gaps closed. Field in session: NEST-94 exception + lessons log, NEST-44 cap 500, NEST-50 → DELETE dropped, NEST-02 followed, e2e-change OK for `iam-seed` + `updated-at-trigger`. |
| 3 | 2026-12-11 | Executor scan gaps 1–8 closed (P-17 enums, baseline note, `pnpm install`, `:73` unlock, PATCH check order, AC 5b / 12 / 13 detail, plain entities, seed unlocks). |
| 3 | 2026-12-11 | **Ready** — Field, in session, 2026-12-11 04:41 ("Ready BRIEF-085"). |
