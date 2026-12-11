# BRIEF-091 — Purchasing: suppliers and purchase orders, with the Thai message to copy (purchasing slice ①)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Antigravity) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: purchasing` → [requirements](../features/purchasing/requirements.md) · [design](../features/purchasing/design.md) *Slices* ① |
| **Status** | Ready · **Revision** 4 |
| **Depends on** | stock ① BRIEF-085 — merged · BRIEF-089 — merged (#156, `main` @ `a9a1f23`: `SlipLedger1763800000000` at `migrations.ts:16,46`, `used_slip` first in `clearStaffAndVenue`) · `docs/features/purchasing/design.md`, `requirements.md`, `ui.md` and `docs/decisions/DR-049-purchase-line-order.md` (Approved; uncommitted in the main checkout — **ride in the seed commit**, which carries the trailer `Approved-by: Field (decision)` for DR-049, `check-decisions.sh`) · **Unblocks** purchasing ② (receive + cash buy), ④ (reorder → PO), ⑤ (web suppliers + PO) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: standard / high · audit: strongest / high |
| **Flags** | migration on existing rows (hard: a new FK on `inventory_item.default_supplier_id`). Not flags: the permission seed reuses `PermissionsGuard` unchanged; the status changes take a row lock (P-8); the PO number comes from a sequence (P-3). |

## 1. Goal
The owner or a manager keeps a list of suppliers, writes a purchase order (PO) in purchase units, and gets a Thai message to copy into LINE. Copying marks the PO as sent. The owner can undo that, edit an open PO, or cancel it. The migration creates every purchasing table, so later slices add only code. Requirements: R1, R5, R7 (Flow steps 1–3, without the default supplier per item, which is slice ④).

## 2. Scope
**In:**
- One migration that copies the purchasing schema from `docs/schema.sql` §6: the 5 tables `supplier`, `purchase_order`, `purchase_order_line`, `stock_receipt`, `stock_receipt_line`; their 6 indexes and 3 `updated_at` triggers; the FK `inventory_item_default_supplier_fk`; the sequence `purchase_order_no_seq` (P-3); and the `purchasing:manage` seed.
- Permission code `purchasing:manage`, its catalog row, 2 error codes, and a new contracts schema `purchasing.ts`.
- A new `PurchasingModule` with 4 supplier routes and 6 order routes (P-7).
- `po-message.ts`: the Thai PO message builder (P-9).
- The regenerated `docs/api/openapi.json`.

**Out:**
- Receive, cash buy, receipts, mark paid, cancel receipt → ②, ③. The receipt tables are created here; no code reads them.
- Reorder list, reorder → PO, and the default supplier per item (`PUT …/reorder/items/:itemId/supplier`, stock port `setDefaultSupplier`) → ④. Nothing writes `inventory_item.default_supplier_id` here.
- Web screens → ⑤.
- "ครั้งก่อน ฿… / ลัง" (last price) in the PO editor (`ui.md` board `po·3`) and the supplier "ค้างจ่าย" (amount owed) column (`SP`) both need receipts → ⑤ reads them after ② / ③.
- LINE OA send (later), `audit_log` rows (P-15), unarchive a supplier (no P2 endpoint).
- Any edit under `app/backend/src/modules/inventory/**`, `docs/features/stock/**`, `app/ml/**`.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Migrations run on a database at `main` that has an `inventory_item` row | The 5 tables (both line tables with `line_no`), 6 indexes, 2 `line_no` unique constraints, 3 triggers, the sequence and `inventory_item_default_supplier_fk` exist. The existing item keeps `default_supplier_id NULL`. `down` removes all of it (the `inventory_item` table and its row stay), and `up` runs again cleanly. |
| 2 | Migrations run | `purchasing:manage` is granted to ทั้งหมด (Owner) and จัดการร้าน (Manager) only. Owner `GET /api/me/permissions` lists it. |
| 3 | Owner `POST /api/purchasing/suppliers` with `name: '  เจริญผล ลิคเคอร์ '`, `creditDays: 30` | 201, name stored and returned trimmed, `isActive true`, nullable fields `null` where not given. |
| 4 | Create or rename a supplier to a name an active supplier uses (case and surrounding spaces ignored) | 409 `SUPPLIER_NAME_TAKEN`. An archived supplier's name can be reused → 201. |
| 5 | `GET` list · `PATCH` whole form · `POST …/archive` twice · `PATCH` / archive an unknown id | Active suppliers only, by name · 200 with the new values, `updatedAt` later than `createdAt` · 200 `isActive false` both times, then absent from the list · 404 `NOT_FOUND` |
| 6 | Owner `POST /api/purchasing/orders` for an active supplier with 2 item lines (one with an expected cost, one without) | 201: `poNo` matches `^PO-\d{4,}$`, the next create gets the next number, `status 'draft'`, `sentAt null`, lines in request order (P-5, DR-049), `lineTotal` only on the costed line, `expectedTotal` = that line total. |
| 7 | A create or PATCH body breaks one of the 8 rules in P-6 | 400 `VALIDATION_ERROR`, nothing written |
| 8 | `GET /api/purchasing/orders?limit=2` then `?cursor=<nextCursor>` · `?status=sent` | Newest first, 2 per page, no duplicates, `nextCursor null` on the last page · only sent POs · `counts` (all statuses, ignoring `status` and `cursor`) is the same on every call |
| 9 | `PATCH /api/purchasing/orders/:id` with a whole form on a draft and on a sent PO · on a `received`, `closed_short` or `cancelled` PO | 200, lines replaced by the new set, supplier and note updated, status unchanged · 409 `PO_NOT_OPEN`, nothing changed |
| 10 | `POST …/send` on a draft · again on the same PO · on a cancelled PO | 200 `{ order, message }`: status `sent`, `sentAt` set, `message` equals P-9 exactly · 200, the same `message`, `sentAt` unchanged · 409 `PO_NOT_OPEN` |
| 11 | `POST …/unsend` on a sent PO · on a draft · on a cancelled PO | 200, `draft`, `sentAt null` · 200, unchanged · 409 `PO_NOT_OPEN` |
| 12 | `POST …/cancel` on a draft and on a sent PO · on a cancelled or `received` PO | 200 `cancelled` · 409 `PO_NOT_OPEN` |
| 13 | A Staff session calls any of the 10 routes (an Owner exists) · Owner on an unknown or non-uuid PO / supplier id | 403 `FORBIDDEN` · 404 `NOT_FOUND` |
| 14 | `send` and `cancel` on the same draft at the same time | No 500. Either both 200 and the final status is `cancelled`, or cancel 200 + send 409 `PO_NOT_OPEN` and the final status is `cancelled`. |

## 4. Code map
| File | Owns |
|---|---|
| `docs/schema.sql` · `docs/erd.html` | P-3 sequence + DR-049 `line_no` columns (unlocked, exact diff in §9); ERD regenerated by `scripts/schema/gen_erd.py` |
| `app/backend/src/providers/database/migrations/1763900000000-PurchasingCore.ts` (new) | P-1…P-3 DDL + seed, `up` / `down` |
| `app/backend/src/providers/database/migrations.ts` | import + register `PurchasingCore1763900000000` (after `StockCore1763700000000`, `:15` / `:44`, and after `SlipLedger1763800000000` if BRIEF-089 has merged) |
| `app/backend/test/staff-session.ts` | `clearStaffAndVenue` (`:34`) purchasing deletes (P-14) |
| `app/backend/src/modules/purchasing/domain/purchasing.types.ts` · `supplier.errors.ts` · `purchase-order.errors.ts` · `po-number.ts` (+ `.spec.ts`) (new) | domain types, errors, `formatPoNo` (P-3) |
| `app/backend/src/modules/purchasing/domain/ports/supplier.repository.port.ts` · `purchase-order.repository.port.ts` · `purchase-order.query.port.ts` · `po-item.reader.port.ts` (new) | `ISupplierRepository`, `IPurchaseOrderRepository`, `IPurchaseOrderQuery`, `IPoItemReader` (NEST-02) |
| `app/backend/src/modules/purchasing/infrastructure/persistence/supplier.entity.ts` · `purchase-order.entity.ts` · `purchase-order-line.entity.ts` · `purchasing.entities.ts` (new) | entities (P-12) |
| `app/backend/src/modules/purchasing/infrastructure/persistence/supplier.typeorm-repository.ts` · `supplier.sql.ts` (`isNameCollision`, + `.spec.ts` as `stock-item.sql.spec.ts:9-12`) · `purchase-order.typeorm-repository.ts` (writes, `nextval`, `FOR UPDATE`, line replace) · `purchase-order.typeorm-query.ts` (cursor list, counts, lines of a page) · `po-item.sql.ts` · `po-item.typeorm-reader.ts` (+ specs) (new) | persistence, 23505 → name taken (P-7), `FOR UPDATE` (P-8), list + counts (P-10), read-only item SQL (P-4); every file ≤ 300 lines (NEST-70) |
| `app/backend/src/modules/purchasing/application/supplier.service.ts` · `purchase-order.service.ts` (+ `.spec.ts`) (new) | design *Code map* rows |
| `app/backend/src/modules/purchasing/application/po-message.ts` · `decimal-text.ts` (+ `.spec.ts`) (new) | P-9 builder (pure function) · BigInt decimal multiply / trim (P-9) |
| `app/backend/src/modules/purchasing/application/po-message-context.service.ts` (+ `.spec.ts`) (new) | venue name + sender display name for P-9 (NEST-71, P-12) |
| `app/backend/src/modules/purchasing/infrastructure/http/suppliers.controller.ts` · `purchase-orders.controller.ts` (new) | the 10 routes (P-7) |
| `app/backend/src/modules/purchasing/purchasing.module.ts` (new) | wiring; imports `VenueModule`, `IamModule`; exports nothing |
| `app/backend/src/app.module.ts` | import `PurchasingModule` (after `InventoryModule`, `:13` / `:41`) |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | add `SuppliersController`, `PurchaseOrdersController` (after `:87`) + stubs `{ provide: SupplierService, useValue: {} }`, `{ provide: PurchaseOrderService, useValue: {} }`; regenerate |
| `app/packages/contracts/src/schemas/purchasing.ts` + `purchasing.test.ts` (new) · `index.ts` (after `payments.js`, `:21` — the barrel is alphabetical) | DTOs (P-5, P-6, P-10) |
| `app/packages/contracts/src/schemas/permissions.ts` (`:29`) · `permissions.test.ts` (`:5`) | + `purchasing:manage` (length 24 → 25) |
| `app/packages/contracts/src/schemas/iam-admin.ts` (`:77`) | catalog row (P-2) |
| `app/packages/contracts/src/schemas/errors.ts` (`:48`) | + 2 codes (P-11) |
| `app/backend/test/purchasing-schema.e2e-spec.ts` · `purchasing-suppliers.e2e-spec.ts` · `purchasing-orders.e2e-spec.ts` (new) | AC 1–2 · AC 3–5, 13 · AC 6–14 |
| `app/backend/test/stock-schema.e2e-spec.ts` · `updated-at-trigger.e2e-spec.ts` | locked e2e edits (P-13) |
| `docs/features/purchasing/design.md` | last step: *Slices* row ① status only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/purchasing/requirements.md` | Flow steps 1–3 · R1, R5, R7 | what the owner does |
| `docs/features/purchasing/design.md` | *Decisions* rows "Unit conversion (X3)", "PO sent by copy" · *Contracts* → P1 (all bullets), P2 *Suppliers* + *Orders* + *Errors* lines, P3 · *Code map* · *Rules* · *Observability* · *Slices* row ① | what to build against |
| `docs/features/purchasing/ui.md` | *Action table* rows `PO list / create / edit`, `cancel PO`, `send (copy / share)`, `unsend (Toast undo)`, `suppliers` · *Design gaps* PG1, PG3 · *Messages & strings* (`MSG`) | error → screen, idempotency per row, message lines |
| `docs/features/purchasing/design-source/CD-18/project/Screen.dc.html` | `:444-469` (`PL`, `PE`), `:470` (`MSG`) | list columns and the message P-9 follows |
| `docs/schema.sql` | `:355` · `:467-546` · `:1252-1257` · `:1318-1320` | exact DDL to copy |
| `docs/rules/backend.md` | NEST-02, NEST-44, NEST-46, NEST-50, NEST-52, NEST-54, NEST-55, NEST-56 | rules the P items apply |
| `docs/rules/audit.md` | §3 MIG-1…4 · TX-2 · SEC-1, SEC-2, SEC-5 | checklists the audit answers |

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
Run `test:e2e` with no dev backend running (the suite flushes Redis DB 0). If the first e2e run fails, rerun once and record both outputs (BRIEF-085 handoff).

**In flight:** BRIEF-089 (worktree) edits `migrations.ts`, `staff-session.ts`; BRIEF-090 (draft) edits `create-openapi-document.ts`, `docs/api/openapi.json`, the contracts barrel. Before S: `git fetch && git merge origin/main`, keep both sides of each append, then rerun `openapi:export` (never hand-merge `openapi.json`).

## 6. Acceptance test plan  *(e2e)*
Executor writes the 3 new specs and the P-13 edits at Step 0, runs them red, and commits them as `test(BRIEF-091): acceptance (red)` with trailer `Approved-by: Field (e2e-change)`. `staff-session.ts` is **not** in the lock (Step 2). Setup mirrors `test/stock-schema.e2e-spec.ts` (app, `runMigrations`, `insertStaff` / `staffSession`, Redis `flushdb`); `purchasing-schema.e2e-spec.ts` copies its file-local `registeredMigration` helper (`:192`). **Every spec inserts an Owner first** (`PermissionsGuard` enforces only once an Owner exists — BRIEF-087 handoff). Each spec deletes its own purchasing rows in `beforeEach` / `afterAll`, in the P-14 order, before `clearStaffAndVenue`. Fixture items inserted by SQL: `INSERT INTO inventory_item (name, category, unit, container_name, container_size, auto_86_enabled, purchase_unit, units_per_purchase) VALUES ('Jim Beam', 'A', 'ml', 'ขวด', 700, true, 'ลัง', 12), ('Soda', 'C', 'piece', NULL, NULL, false, NULL, NULL)`; an archived item adds `is_active = false`. Archived suppliers: insert by SQL with `is_active = false`. Venue: `INSERT INTO venue (name, slug) VALUES ('เดอะ ลอฟท์ บาร์', 'loft')` in `beforeEach`, **after** `clearStaffAndVenue` (it deletes `venue`; `VenueSettingsService.get()` throws 404 without one). Owner `display_name` `'Beam'`.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | migrated test DB | query `information_schema.tables`, `pg_indexes`, `pg_trigger`, `pg_class` (relkind `S`), `pg_constraint` | the 5 tables · `uq_supplier_name_active`, `idx_po_supplier`, `idx_po_line_po`, `idx_receipt_po`, `idx_receipt_unpaid`, `idx_receipt_line` · `trg_supplier_updated_at`, `trg_purchase_order_updated_at`, `trg_stock_receipt_updated_at` · `purchase_order_no_seq` · `inventory_item_default_supplier_fk`, `purchase_order_line_po_id_line_no_key`, `stock_receipt_line_receipt_id_line_no_key` | `purchasing-schema.e2e-spec.ts` |
| 1 | an `inventory_item` row inserted by SQL | `const m = registeredMigration('PurchasingCore1763900000000'); try { await m.down(runner); <assert gone> } finally { await m.up(runner); runner.release() }`, then assert | after `down`: none of the row-1 objects, no `purchasing:*` permission, the item row still there · after `up`: row-1 assertions pass, the item's `default_supplier_id` is `NULL` | same |
| 2 | migrated | `policy_permission` ⨝ `permission` by the fixed policy ids · Owner `GET /api/me/permissions` | `purchasing:manage` on `…a0001` and `…a0002`, not `…a0003` · listed | same |
| 3 | Owner | `POST /api/purchasing/suppliers` `{ name: '  เจริญผล ลิคเคอร์ ', contactName: 'เอ็ม', phone: null, lineId: '@charoenphol-sales', creditDays: 30, note: null }` | 201 `{ name: 'เจริญผล ลิคเคอร์', contactName: 'เอ็ม', phone: null, lineId: '@charoenphol-sales', creditDays: 30, note: null, isActive: true, … }` | `purchasing-suppliers.e2e-spec.ts` |
| 4 | active `เจริญผล ลิคเคอร์` · archived `ช้างทอง` | create `' เจริญผล ลิคเคอร์'` · rename another active supplier to the same name · create `'ช้างทอง'` | 409 `SUPPLIER_NAME_TAKEN` twice · 201 | same |
| 5 | 2 active (`ข`, `ก`) + 1 archived | `GET` · `PATCH` `ก` whole form (`creditDays: 7`) · archive `ก` twice · `GET` · `PATCH` / archive a random uuid | `[ก, ข]` · 200 `creditDays 7`, `updatedAt > createdAt` · 200 `isActive false` twice (same body) · `[ข]` · 404 `NOT_FOUND` ×2 | same |
| 6 | supplier + `Jim Beam` + `Soda` | `POST /api/purchasing/orders` `{ supplierId, note: null, lines: [ { inventoryItemId: Soda, qtyPurchaseUnits: '24', expectedUnitCost: null }, { inventoryItemId: JimBeam, qtyPurchaseUnits: '2', expectedUnitCost: '8520.00' } ] }` (not alphabetical on purpose), then the same again | first 201: `poNo` `^PO-\d{4,}$`, `status 'draft'`, `sentAt null`, `supplierName`, lines in request order `[ { itemName 'Soda', purchaseUnit null, unitsPerPurchase null, containerName null, unit 'piece', qtyPurchaseUnits '24.000', expectedUnitCost null, lineTotal null }, { itemName 'Jim Beam', purchaseUnit 'ลัง', unitsPerPurchase '12.000', containerName 'ขวด', unit 'ml', qtyPurchaseUnits '2.000', expectedUnitCost '8520.00', lineTotal '17040.00' } ]`; `SELECT line_no` → 1, 2, `expectedTotal '17040.00'` · second: number part = first + 1 | `purchasing-orders.e2e-spec.ts` |
| 7 | Owner · active supplier · draft PO D (1 line) · archived supplier · archived item | cases 1–2 on `POST /api/purchasing/suppliers` and on `PATCH` of an active supplier (in `purchasing-suppliers.e2e-spec.ts`); cases 3–8 on `POST /api/purchasing/orders` and on `PATCH` D (here): 3 `lines: []` and 101 lines · 4 qty `'0'` and `'1.2345'` · 5 the same item twice · 6 random item uuid and the archived item · 7 random supplier uuid and the archived supplier · 8 cost `'100'` and `'-1.00'` | each 400 `VALIDATION_ERROR`; supplier / `purchase_order` / `purchase_order_line` row counts unchanged; the PATCHed supplier and D unchanged | both specs |
| 8 | 3 POs created in order A, B, C; B sent | `?limit=2` · `?limit=2&cursor=<nextCursor>` · `?status=sent` | `[C, B]` + cursor · `[A]`, `nextCursor null` · `[B]` · `counts` `{ all: 3, draft: 2, sent: 1, received: 0, closed_short: 0, cancelled: 0 }` on all three | same |
| 9 | draft D (2 lines) · sent S · R, X, K set by SQL to `received`, `closed_short`, `cancelled` | `PATCH` D and S: other supplier, `note: 'ขอให้ส่งภายในอังคาร'`, 1 line `Soda '12'` · `PATCH` R, X, K | 200, 1 line (`line_no` 1), new supplier and note, D still `draft`, S still `sent` with the same `sentAt` · 409 `PO_NOT_OPEN` ×3, rows unchanged | same |
| 10 | draft PO-n with the 2 AC-6 lines, `note 'ขอให้ส่งภายใน อังคาร 18 พ.ย. ก่อน 16:00 นะครับ'`, supplier contact `เอ็ม` | `send` · `send` again · `send` a cancelled PO | 200, `sent`, `sentAt` set, `message` = P-9 example with this PO's `poNo` and the Bangkok date of `sentAt` · same `message`, same `sentAt` · 409 `PO_NOT_OPEN` | same |
| 10 | supplier with `contactName null`, PO without note | `send` | message line 1 is `สวัสดีครับ`, no note line | same |
| 11 | sent · draft · cancelled | `unsend` each | 200 `draft`, `sentAt null` · 200 unchanged body · 409 `PO_NOT_OPEN` | same |
| 12 | draft · sent · cancelled · `received` (SQL) | `cancel` each | 200 `cancelled` ×2 · 409 `PO_NOT_OPEN` ×2 | same |
| 13 | Owner exists; Staff session (`insertStaff(…, 'พนักงาน')`) | each of the 10 routes · Owner on a random uuid and on `'abc'` for `PATCH` (valid whole-form body), `send`, `unsend`, `cancel`, supplier `PATCH` (valid body), `archive` | 403 `FORBIDDEN` ×10 · 404 `NOT_FOUND` | `purchasing-suppliers.e2e-spec.ts` (suppliers) · `purchasing-orders.e2e-spec.ts` (orders) |
| 14 | a draft | `Promise.all([send, cancel])`, 10 rounds, a new draft each round | no 500; every round matches one of the two AC-14 outcomes; final status `cancelled` | `purchasing-orders.e2e-spec.ts` |
| 14 | a draft; a separate query runner holds `SELECT … FROM purchase_order WHERE id = $1 FOR UPDATE` in an open transaction | fire `send` (it waits) · on the held runner `UPDATE purchase_order SET status = 'cancelled'` · commit | `send` → 409 `PO_NOT_OPEN`; final status `cancelled` (proves the lock deterministically) | same |

Cases already true before the build: none (no tables, codes or routes). `stock-schema` and `updated-at-trigger` go red on the missing migration and on the trigger count.

## 7. Run proof  *(runproof)*
From the repo root, with `app/backend/.env` from `.env.example` (`PORT=3011`, `NODE_ENV=local` → demo login on). zsh-safe: ids in quoted variables, expected results in the table below (no trailing `#` comments).
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
(cd app/backend && pnpm migration:run && pnpm seed:venue)
(cd app/backend && pnpm start:dev > /tmp/api.log 2>&1 &)
until curl -sf localhost:3011/api/health > /dev/null; do sleep 2; done
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
KEY=$(node -e 'console.log(crypto.randomUUID())')
ITEM=$(curl -s -b /tmp/j -H 'content-type: application/json' -H "Idempotency-Key: $KEY" -d '{"name":"Jim Beam","category":"A","unit":"ml","containerName":"ขวด","containerSize":"700","lowStockThreshold":"1400","auto86Enabled":true,"purchaseUnit":"ลัง","unitsPerPurchase":"12"}' localhost:3011/api/inventory/items | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.id')
SUP=$(curl -s -b /tmp/j -H 'content-type: application/json' -d '{"name":"เจริญผล ลิคเคอร์","contactName":"เอ็ม","phone":null,"lineId":"@charoenphol-sales","creditDays":30,"note":null}' localhost:3011/api/purchasing/suppliers | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.id')
PO=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"supplierId\":\"$SUP\",\"note\":null,\"lines\":[{\"inventoryItemId\":\"$ITEM\",\"qtyPurchaseUnits\":\"1\",\"expectedUnitCost\":\"8520.00\"}]}" localhost:3011/api/purchasing/orders | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.id')
curl -s -b /tmp/j -X POST "localhost:3011/api/purchasing/orders/$PO/send"
curl -s -b /tmp/j -X POST "localhost:3011/api/purchasing/orders/$PO/unsend"
curl -s -b /tmp/j -X POST "localhost:3011/api/purchasing/orders/$PO/cancel"
curl -s -b /tmp/j -X POST "localhost:3011/api/purchasing/orders/$PO/send"
curl -s -b /tmp/j localhost:3011/api/purchasing/orders
grep 'po.sent' /tmp/api.log
lsof -ti tcp:3011 | xargs kill
(cd app/backend && pnpm migration:revert && pnpm migration:run)
```
| Command | Expected |
|---|---|
| health loop | exits (200) |
| item / supplier / PO create | ids printed into `ITEM`, `SUP`, `PO` (201) |
| `send` | 200, `status 'sent'`, the Thai message (P-9) |
| `unsend` · `cancel` · `send` again | 200 `draft` · 200 `cancelled` · 409 `PO_NOT_OPEN` |
| list | 1 PO, `counts.cancelled 1` |
| `grep po.sent` | one line with `poId` and `supplierId` only |
| revert + run | PurchasingCore down then up, no error |

The handoff records each command's output. `seed:venue` is safe to rerun on a seeded DB (it reuses existing rows, `seed-venue.ts:72`).

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:**
  - `docs/schema.sql`: exactly this diff, Step 2. Nothing else in the file changes.
    - After `:489` (the blank line before `CREATE TABLE purchase_order`) insert `CREATE SEQUENCE purchase_order_no_seq;              -- PO-0001 … (BRIEF-091 P-3)` plus a blank line. The `:492` comment becomes `-- PO-0001 …, from purchase_order_no_seq`.
    - `purchase_order_line` (`:504-510`): after the `po_id` line add `  line_no             SMALLINT NOT NULL,                    -- 1…n in request order (DR-049)`; after the `expected_unit_cost` line (which gets a trailing comma) add `  UNIQUE (po_id, line_no)`.
    - `stock_receipt_line` (`:534-546`): after the `receipt_id` line add `  line_no             SMALLINT NOT NULL,                    -- 1…n in request order (DR-049)`; after the `over_ordered` line (which gets a trailing comma) add `  UNIQUE (receipt_id, line_no)`.
  - `docs/erd.html`: regenerated only, `python3 scripts/schema/gen_erd.py --date "<d Mon YYYY>" --iso <YYYY-MM-DD>` after the schema diff, Step 2.
  - `app/backend/test/stock-schema.e2e-spec.ts:75-92` and `app/backend/test/updated-at-trigger.e2e-spec.ts` (`:25-46`, `:78`, `:199`, `:207-229`): P-13 (a)(b), in the Step 0 lock commit with `Approved-by: Field (e2e-change)`.
  - `app/backend/test/iam-guard.e2e-spec.ts:181,186` and `app/backend/test/iam-staff.e2e-spec.ts:419`: P-13 (c), Step 7, own commit with `Approved-by: Field (e2e-change)`.
  - `docs/api/openapi.json`: regenerated only.
  - `docs/features/purchasing/design.md`, `requirements.md`, `ui.md`: Cowork's spec, ride **unchanged** in the seed commit. The executor's only later edit is the *Slices* row ① status.
- **Pre-decided:**
  - **P-1** Migration `1763900000000-PurchasingCore.ts`: DDL copied **verbatim** from `docs/schema.sql` `:472-546` (tables + FK), `:1252-1257` (indexes), `:1318-1320` (triggers). `up` order: seed (P-2) → sequence (P-3) → `supplier` → FK on `inventory_item` → `purchase_order` → `purchase_order_line` → `stock_receipt` → `stock_receipt_line` → indexes → triggers. `down` is the exact reverse, with `ALTER TABLE inventory_item DROP CONSTRAINT IF EXISTS inventory_item_default_supplier_fk` before `DROP TABLE supplier`. No backfill: every `inventory_item.default_supplier_id` is `NULL` on `main` (the column is unmapped, `inventory-item.entity.ts:6`), and `NULL` is valid under the FK (MIG-2). **MIG-3:** run the migration `ops` task before redeploying `api` (`docs/infra.md:175`). The live api keeps working while the migration runs, because it maps no `default_supplier_id` (`inventory-item.entity.ts:6`) and reads none of the new tables. `ADD CONSTRAINT … FOREIGN KEY` briefly blocks `inventory_item` writes while it validates (small table, accepted). Before the first deploy, `SELECT count(*) FROM inventory_item WHERE default_supplier_id IS NOT NULL` returns 0 (a non-zero count fails the FK add and rolls back cleanly). **MIG-4:** n/a — no existing column changes type or precision. The DDL is copied from `schema.sql` **after** the Step 2 diff, so it includes the DR-049 `line_no` columns and their `UNIQUE` constraints (`purchase_order_line_po_id_line_no_key`, `stock_receipt_line_receipt_id_line_no_key`). — Source: design P1 (Field, in session, 2026-12-09) · Slices ① (Field, in session, 2026-12-11) · DR-049 Approved A (Field, in session, 2026-12-11).
  - **P-2** Seed `purchasing:manage` → policies `…a0001` (ทั้งหมด), `…a0002` (จัดการร้าน), using `ON CONFLICT DO NOTHING`, the same way as `1763700000000-StockCore.ts:11-27`. `down` deletes every `policy_permission` row for that `permission_id` (including custom policies), then the permission row. Contracts: `'purchasing:manage'` after `'inventory:open_container'` (`permissions.ts:29`), `permissions.test.ts` length 25. `iam-seed.e2e-spec.ts` stays green unchanged (Owner = all codes, Manager = all but two, `iam-seed.e2e-spec.ts:53-56`). Catalog row after the inventory row (`iam-admin.ts:77`): `{ resource: 'purchasing', label: 'จัดซื้อ', actions: [ { code: 'purchasing:manage', label: 'จัดการจัดซื้อ' } ] }`. — Source: design P3 (Field, 2026-12-09) · label = rail "จัดซื้อ" (`ui.md:34`).
  - **P-3** PO number. The migration creates `CREATE SEQUENCE purchase_order_no_seq` (dropped in `down`). On create, the repository reads `SELECT nextval('purchase_order_no_seq') AS n`, then `formatPoNo(n)` = `'PO-' + n.padStart(4, '0')` (`PO-0001`, `PO-10000`; never truncated), then `save()`. A rolled-back create leaves a gap; that is accepted. — Source: Field, in session (triage Q2), 2026-12-11.
  - **P-4** Item reads. Purchasing reads `inventory_item` with its own read-only SQL in `po-item.sql.ts`: `SELECT id, name, unit, container_name, container_size, purchase_unit, units_per_purchase, category, is_active FROM inventory_item WHERE id = ANY($1::uuid[])`, behind port `IPoItemReader`. There is no entity for `inventory_item` in purchasing, no write, and no edit under `modules/inventory/**`. Precedent: `reports/infrastructure/persistence/reports.sql.ts:98`. — Source: Field, in session (triage Q1), 2026-12-11.
  - **P-5** Contract `purchasing.ts`. Export names, each with its `type`: `SupplierSchema`, `CreateSupplierSchema`, `UpdateSupplierSchema`, `SupplierListSchema`, `PurchaseOrderStatusSchema`, `PurchaseOrderLineInputSchema`, `CreatePurchaseOrderSchema`, `UpdatePurchaseOrderSchema`, `PurchaseOrderLineSchema`, `PurchaseOrderSchema`, `PurchaseOrderListQuerySchema`, `PurchaseOrderListSchema`, `SendPurchaseOrderResultSchema`.
    - **Supplier** (response): `id`, `name`, `contactName`, `phone`, `lineId`, `creditDays` (int), `note`, `isActive`, `createdAt`, `updatedAt`. Nullable exactly where the column is (`schema.sql:472-485`).
    - **Create / Update supplier** (whole form, every key required, the same for both): `name` trimmed 1–200 · `contactName` trimmed 1–200 or null · `phone` trimmed 1–20 or null · `lineId` trimmed 1–100 or null · `creditDays` int 0–365 · `note` trimmed 1–1000 or null.
    - **Status:** `'draft' | 'sent' | 'received' | 'closed_short' | 'cancelled'`.
    - **Line input:** `inventoryItemId` uuid · `qtyPurchaseUnits` `^\d{1,9}(\.\d{1,3})?$` and > 0 · `expectedUnitCost` `MoneySchema` (`common.ts:6`) with at most 10 integer digits, or null.
    - **Create / Update PO** (whole form, the same for both): `supplierId` uuid · `note` trimmed 1–1000 or null · `lines` 1–100.
    - **Line (response):** `id`, `inventoryItemId`, `itemName`, `unit`, `containerName`, `purchaseUnit`, `unitsPerPurchase` (`^\d+\.\d{3}$` or null), `qtyPurchaseUnits` (`^\d+\.\d{3}$`), `expectedUnitCost` (money or null), `lineTotal` (money = qty × cost rounded half-up to 2 decimals, null when the cost is null). Item fields are the item's current values (the schema keeps no snapshot on PO lines).
    - **PO (response):** `id`, `poNo`, `supplierId`, `supplierName`, `status`, `sentAt` (ISO or null), `note`, `lines` in request order: the repository writes `line_no` = 1…n from the request array and reads `ORDER BY line_no` (DR-049). `line_no` is not exposed in the contract, `expectedTotal` (sum of non-null `lineTotal`, `'0.00'` when none), `createdAt`, `updatedAt`.
    - **List query:** `status?` (one status), `cursor?` (uuid of the last PO on the previous page), `limit?` int 1–100, default 50.
    - **List:** `{ items: PurchaseOrder[], nextCursor: string | null, counts: { all, draft, sent, received, closed_short, cancelled } }`.
    - **Send result:** `{ order: PurchaseOrder, message: string }`. Create, PATCH, unsend and cancel return `PurchaseOrder`; supplier routes return `Supplier` (list: `Supplier[]`).

    Quantities and money in responses are re-read from the DB after every write, so they come back at DB scale. — Source: design P1/P2 (Field, 2026-12-09) · list shape + counts: Field, in session (triage Q4 "accept all"), 2026-12-11 · board `PL` filter counts (`Screen.dc.html:446`).
  - **P-6** The 8 validation cases, each 400 `VALIDATION_ERROR`, nothing written:
    1. supplier `name` empty after trim
    2. `creditDays` negative, not an integer, or > 365
    3. PO with 0 lines, or more than 100
    4. a line with `qtyPurchaseUnits` 0, or more than 3 decimals
    5. the same `inventoryItemId` twice in one PO
    6. a line whose item is unknown or archived
    7. `supplierId` unknown or archived
    8. `expectedUnitCost` without exactly 2 decimals, or negative

    Cases 1–5 and 8 fail in the Zod schema. Cases 6–7 fail in the service (one item read for all lines, P-4) and are thrown as `VALIDATION_ERROR` with the message "สินค้าไม่พบหรือปิดใช้งานแล้ว" / "ผู้ขายไม่พบหรือปิดใช้งานแล้ว". — Source: design P2 *Errors* `VALIDATION_ERROR` · limits: Field, in session (triage Q4), 2026-12-11.
  - **P-7** Routes (all under `/api`, all `@RequirePermissions('purchasing:manage')`, ids through `requireUuid` → 404):
    - `GET /purchasing/suppliers` → 200: active only, `ORDER BY lower(name), id`, `LIMIT 500`, no params.
    - `POST /purchasing/suppliers` → 201.
    - `PATCH /purchasing/suppliers/:id` → 200 (an archived supplier can be edited too).
    - `POST /purchasing/suppliers/:id/archive` → 200, repeat-safe, same body.
    - Supplier name clash: the unique index `uq_supplier_name_active` (`lower(trim(name))`, active only) decides. Catch `23505` on that exact constraint → 409 `SUPPLIER_NAME_TAKEN`, the same way as `stock-item.sql.spec.ts:9-12`. No pre-check query.
    - `GET /purchasing/orders` → 200 (P-10).
    - `POST /purchasing/orders` → 201, `draft`.
    - `PATCH /purchasing/orders/:id` → 200. Check order: body (400) → unknown id (404) → status not `draft`/`sent` (409 `PO_NOT_OPEN`) → P-6 cases 6–7 (400). Lines are replaced as a set: delete the PO's lines, insert the new ones numbered `line_no` 1…n (DR-049). `purchase_order_line` has no audit or soft-delete column (`schema.sql:504-510`) and no table references it. Status and `sentAt` never change on PATCH.
    - `POST /purchasing/orders/:id/send` → 200 `{ order, message }`. `draft` → `sent`, `sentAt = now()`. `sent` → unchanged, the same message (`ui.md` "idempotent per PO"). Other statuses → 409.
    - `POST /purchasing/orders/:id/unsend` → 200. `sent` → `draft`, `sentAt = null`. `draft` → unchanged. Other statuses → 409.
    - `POST /purchasing/orders/:id/cancel` → 200. `draft` / `sent` → `cancelled`. Other statuses (including `cancelled`) → 409.
    - No `Idempotency-Key` on any route (`ui.md` action table: `n/a` for create, edit, cancel and suppliers; send is idempotent by status). A duplicate `POST /orders` creates two drafts (accepted; the owner cancels one). A repeated cancel → 409 `PO_NOT_OPEN` (accepted; the UI shows the PG1 toast).
    - The 23505 catch is in the supplier repository. It rethrows `SupplierNameTakenError` at once, and no query runs after it in that transaction (TX-3, NEST-55, precedent `stock-item.typeorm-repository.ts:81-82`).

    — Source: design P2 (Field, 2026-12-09) · PATCH on draft + sent: Field, in session (triage Q3), 2026-12-11 · send / unsend / archive repeat behaviour, archived-supplier edit, supplier list: Field, in session (triage Q4), 2026-12-11.
  - **P-8** Row lock (TX-2). PATCH, send, unsend and cancel each run in one `@Transactional()` service method: the repository first reads the PO `FOR UPDATE` (TypeORM `lock: { mode: 'pessimistic_write' }`, through `txHost.tx`, the `purchase_order` row only — no `relations` or joins, which Postgres rejects with `FOR UPDATE`; precedent `stock-item.typeorm-repository.ts:41-42,73`), reads lines and supplier after it in the same transaction, then the service checks the status, then saves with `save()` (NEST-50). A concurrent second call waits and sees the new status (AC 14). The P-6 item and supplier reads run inside the same transaction. `POST /orders` also runs in one `@Transactional()` method: P-6 cases 6–7 → `nextval` → insert PO → insert lines → re-read, so a failed line insert leaves no PO (AC 7). No external call inside any of them: venue name and sender name are read before the transaction opens (NEST-55). Accepted race: a supplier archived between the case-7 check and the PO insert still passes the FK (single-owner use). — Source: audit.md TX-2 · NEST-55.
  - **P-9** The message (`po-message.ts`, pure `buildPoMessage(input): string`, lines joined with `\n`):
    1. `สวัสดีครับ คุณ{contactName}`, or `สวัสดีครับ` when `contactName` is null
    2. `{venueName} ขอสั่งของครับ ({poNo} · {date})`. `date` = `sentAt` in `Asia/Bangkok` via `Intl.DateTimeFormat('th-TH', { day: 'numeric', month: 'short', timeZone: 'Asia/Bangkok' })` → `15 พ.ย.`
    3. One line per PO line, in `line_no` order (request order, DR-049):
       - with `purchaseUnit`: `• {itemName} — {qty} {purchaseUnit} ({qty × unitsPerPurchase} {containerName, or the unit label when the item has no container})`
       - without: `• {itemName} — {qty} {containerName, or the unit label}`

       Unit labels: `ml` → `ml`, `piece` → `ชิ้น`, `portion` → `ที่`. Numbers are printed without trailing zeros and without grouping separators (`2.000` → `2`, `1.500` → `1.5`, `1000.000` → `1000`). `qty × unitsPerPurchase` is exact: `decimal-text.ts` multiplies scaled `BigInt`s (no float, no new package).
    4. `{note}` as typed, only when the note is not null
    5. `ขอบคุณครับ — {senderDisplayName}` — the **current caller**; a repeat send by the same caller gives an identical message (AC 10), a different caller changes only this line

    `venueName` = `VenueSettingsService.get()` → `name`. `senderDisplayName` = `StaffUserService.findActiveById(<cls userId>)` → `displayName`; `null` (caller no longer active) → 403 `FORBIDDEN`, never a fallback string (Field, in session, 2026-12-11). Both are exported services (`venue.module.ts:52`, `iam.module.ts:49-50`), the same imports `order.module` uses. The requested-date line on the board (`MSG`) becomes the owner's note: there is no requested-date column. Example for AC 10 (the AC-6 lines: Soda 24, then Jim Beam 2 ลัง):
    ```text
    สวัสดีครับ คุณเอ็ม
    เดอะ ลอฟท์ บาร์ ขอสั่งของครับ (PO-0012 · 15 พ.ย.)
    • Soda — 24 ชิ้น
    • Jim Beam — 2 ลัง (24 ขวด)
    ขอให้ส่งภายใน อังคาร 18 พ.ย. ก่อน 16:00 นะครับ
    ขอบคุณครับ — Beam
    ```
    — Source: `ui.md` *Messages & strings* (`MSG`, `Screen.dc.html:470`) · design X3 · Field, in session (triage Q4), 2026-12-11.
  - **P-10** PO list: `ORDER BY created_at DESC, id DESC`, fetch `limit + 1`, cursor = `(created_at, id) < (SELECT created_at, id FROM purchase_order WHERE id = :cursor)` (pattern `notification.typeorm-repository.ts:33-36`). An unknown cursor id → 400 `VALIDATION_ERROR`. The lines of the page are read in one query (`IN (...)`, NEST-53). Item fields come from one P-4 read, and `counts` from one `GROUP BY status` query over all POs. — Source: NEST-44 · Field, in session (triage Q4), 2026-12-11.
  - **P-11** Error codes added to `ErrorCodeSchema` after `:48`: `SUPPLIER_NAME_TAKEN` 409 "ชื่อผู้ขายนี้มีอยู่แล้ว" · `PO_NOT_OPEN` 409 "ใบสั่งซื้อนี้ปิดแล้ว" (PG1 toast copy). Unknown id → the existing `NOT_FOUND` with "ไม่พบผู้ขาย" / "ไม่พบใบสั่งซื้อ". — Source: design P2 *Errors* · `ui.md` PG1, PG3.
  - **P-12** Entities: `supplier` and `purchase_order` extend `BaseEntity` (NEST-56). `purchase_order_line` is a plain entity (no audit or timestamp columns), like `notification.entity.ts`. There are no entities for `stock_receipt*` in ①. Ports are `export abstract class I<Name>` with `public abstract` methods, bound with `useClass` in `purchasing.module.ts` (NEST-02, NEST-03). `PurchasingModule` imports `TypeOrmModule.forFeature(purchasingEntities)`, `VenueModule` and `IamModule` (for `StaffUserService`), and exports nothing. NEST-71 (≤ 5 constructor injections): `PoMessageContextService` alone injects `VenueSettingsService`, `StaffUserService` and `ClsService`; `PurchaseOrderService` injects `IPurchaseOrderRepository`, `IPurchaseOrderQuery`, `IPoItemReader`, `ISupplierRepository`, `PoMessageContextService` (5). — Source: design *Code map* · NEST-02/50/56.
  - **P-13** Locked e2e edits (Step 0 lock, `Approved-by: Field (e2e-change)`):
    - (a) `stock-schema.e2e-spec.ts:75-92`: take `registeredMigration('PurchasingCore1763900000000')`. Call its `down(runner)` **before** `stockCore.down(runner)`, because `purchase_order_line` and `stock_receipt_line` reference `inventory_item`. Call its `up(runner)` **after** `stockCore.up(runner)` in the `finally`.
    - (b) `updated-at-trigger.e2e-spec.ts`: add `'supplier', 'purchase_order', 'stock_receipt'` to `TRIGGERED_TABLES` (`:25-46`, 20 → 23). Change both titles (`:78`, `:199`) from 20 to 23. In AC-5, find `PurchasingCore1763900000000` the same way as `StockCore` (`:207-209`), call its `down` first (before `:213`) and its `up` last (after `:229`).

    - (c) Permission counts that include `purchasing:manage` (found at Step 7, raised back by the executor): `iam-guard.e2e-spec.ts:181` `toHaveLength(22)` → `toHaveLength(23)` (Manager) · `iam-guard.e2e-spec.ts:186` `toHaveLength(24)` → `toHaveLength(25)` (Owner) · `iam-staff.e2e-spec.ts:419` `toHaveLength(24)` → `toHaveLength(25)` (Owner). Nothing else in those files changes; the Staff count (`iam-staff.e2e-spec.ts:413`, 13) stays. Its own commit at Step 7 with trailer `Approved-by: Field (e2e-change)` (precedent `8397da2`, BRIEF-085). — Source: Field, in session ("ok with changes"), 2026-12-11 16:20.
    — Source: Field, in session ("OK both"), 2026-12-11 · precedent BRIEF-085 P-12.
  - **P-14** `clearStaffAndVenue` (`staff-session.ts:34`), Step 2. New first lines, in this order: `DELETE FROM stock_receipt_line`, `stock_receipt`, `purchase_order_line`, `purchase_order`. Then, right after the existing `DELETE FROM inventory_item`: `DELETE FROM supplier`. If BRIEF-089 merged first, its `used_slip` line stays first. — Source: P-12 FKs (`created_by` → `staff_user`).
  - **P-15** Audit trail = `created_by` / `updated_by` from `AuditSubscriber`. No `audit_log` rows in ①, the same as stock items (BRIEF-085). Log `po.sent` (`poId`, `supplierId`) once per draft → sent, through the Nest `Logger`; never a phone number (design *Observability*). — Source: Field, in session (triage Q4), 2026-12-11.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent, only this brief and the repo, 2026-12-11, Rev 1). Its rows, with the resolution of each gap:

| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 3 new specs · `stock-schema.e2e-spec.ts:75-92` · `updated-at-trigger.e2e-spec.ts:25-46,78,199,207-229` | `registeredMigration` file-local `stock-schema.e2e-spec.ts:192` ✓ · `insertStaff`/`staffSession` `staff-session.ts:7,27` ✓ · venue needs `name, slug` only (`schema.sql:42-63`) ✓ | `registeredMigration` not exported → **§6: copy it**. Item fixture missed `auto_86_enabled NOT NULL` → **§6 exact INSERT**. AC 7 mixed supplier and PO cases → **AC 7 rewritten per case and endpoint**. Venue deleted by `clearStaffAndVenue` → **insert after it**. P-13 open approval → **Field OK at Ready**. |
| 1 | `purchasing.ts` (new) · `index.ts:21` · `permissions.ts:29` · `permissions.test.ts:5` · `iam-admin.ts:77` · `errors.ts:48` | `iam-admin.test.ts:6-7`, `iam-admin.e2e-spec.ts:249` compare to `PERMISSION_CODES` ✓ · `PoliciesScreen.test.tsx:77` (≥ 8 cards) still passes ✓ | barrel is alphabetical → **after `payments.js`**; response bodies of create / PATCH / unsend / cancel → **P-5 names them** |
| 2 | `schema.sql:489,492` · `PurchasingCore` (new) · `migrations.ts:15,44` · `staff-session.ts:34` | DDL `:472-546`, `:1252-1257`, `:1318-1320` ✓ · seed `StockCore.ts:11-27` ✓ · `iam-seed` green unchanged (`:53-56`) ✓ | "whole suite green" impossible while the locked specs are red → **Done-when excludes them**. `down` with a custom-policy grant → **P-2 deletes by `permission_id`**. BRIEF-089 conflicts → **§5 merge note** |
| 3 | purchasing domain / ports / entities / persistence (new) | `COL.*`, `BaseEntity` ✓ · lock pattern `stock-item.typeorm-repository.ts:41-42,73` ✓ · 23505 helper `stock-item.sql.spec.ts:9-12` ✓ | line order has no column (random uuid PK, `schema.sql:504-510`) → Field: keep request order → **DR-049 Approved A: `line_no` on both line tables (P-1, P-5, §9)** · `isNameCollision` home → **`supplier.sql.ts` in code map** · NEST-70 300 lines → **repo split write / query** · `FOR UPDATE` with joins → **P-8 row only** |
| 4 | `po-message.ts`, `decimal-text.ts` (new) | `Intl th-TH` → `15 พ.ย.` verified ✓ · no decimal helper exists (`common/money.ts` uses `Number`) | float risk → **BigInt helper, no package (P-9)** · grouping separators → **none (P-9)** |
| 5 | `supplier.service.ts`, `purchase-order.service.ts`, `po-message-context.service.ts` (new) | cls `userId` `stock-item.service.ts:128` ✓ · `@Transactional` `stock-item.service.ts:34-45` ✓ · `VenueSettingsService.get()` → `name` (`venue-settings.service.ts:43-46`) ✓ · `StaffUserView.displayName` (`staff-user.types.ts:3`) ✓ | NEST-71 6 injections → **`PoMessageContextService` (P-12)** · sender not found → **403 `FORBIDDEN` (P-9)** · create not atomic → **P-8 adds create** |
| 6 | 2 controllers · module · `app.module.ts:13,41` · `create-openapi-document.ts:87` · `openapi.json` | no module cycle (only `AppModule` imports it) ✓ · `route-permissions.e2e-spec.ts:47` scans all routes ✓ · stubs needed: the 2 services only ✓ | `openapi` e2e boots Health only → **Done-when uses `openapi:check`** |
| 7 | gates · run proof · `design.md:145` | scripts exist (A) ✓ | unquoted `<po>` + trailing `#` in zsh → **§7 rewritten with quoted variables** · no venue → **`seed:venue`** · `sleep 20` / orphan `dist/main` → **health loop + kill by port** |

**BR-10 risk** (second fresh agent, strongest, 2026-12-11) — MIG-1, MIG-2, TX-4, SEC-1, SEC-2, SEC-5 covered. Gaps closed: MIG-3 deploy order + pre-deploy NULL check, MIG-4 n/a → **P-1** · duplicate PO create accepted, repeated cancel 409, 23505 rethrow with no further query (TX-1, TX-3, TX-5) → **P-7** · PO create in one transaction, `FOR UPDATE` without joins, accepted archive race (TX-2) → **P-8** · deterministic lock test → **§6 row 14b** · sender line = current caller → **P-9** · log args asserted → **Step 5**. Noted for ④: once `default_supplier_id` is written, `migration:revert && migration:run` fails on dangling ids.

`Reviewed: subagent · standard · BR gaps 19 closed · 2026-12-11` · `BR-10 risk: subagent · strongest · 8 closed`

**Builder's choice**
| Item | Bound |
|---|---|
| File split, private helper names, mapper placement | inside `app/backend/src/modules/purchasing/` and the §4 files; the module exports nothing |
| Line totals and the `qty × unitsPerPurchase` product computed in SQL or in a decimal helper | exact decimal result as P-5 / P-9; no JS float on money or quantity |
| Line replace on PATCH: delete-all + insert, or diff by item | same end state as P-7; one transaction |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `contracts/package.json:19-21` · `backend/package.json:20-23,30,34` · `frontend/package.json:12-13` · `mobile/package.json:52` | pass |
| B | Depends-on merged · no code-map overlap with briefs in flight | BRIEF-085 merged (#150, `main` @ `2fd5c4a`). In flight: BRIEF-089 (worktree, payment module + append lines in `migrations.ts`, `staff-session.ts`), BRIEF-090 (draft, `modules/inventory/**`, menu, order + append lines in `create-openapi-document.ts`, `openapi.json`, contracts barrel). No module overlap; shared append-only files → §5 merge note. **Workflow §3.4 allows two briefs in flight at once**: this one seeds after 089 or 090 merges, or Field accepts a third. | pass (with §3.4 note) |
| D | Run proof feasible | demo login `auth.controller.ts:117` · `seed:venue` `backend/package.json:30` · `infra/docker-compose.yml` | pass |
| E | Every Read list section exists and names the exact rows | design *Decisions*, *Contracts*, *Slices* `:145` · ui.md action table `:74-89`, PG `:120-122`, strings `:93` · `Screen.dc.html:444-470` · schema rows · backend.md NEST rows · audit.md §3 | pass |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the 3 e2e files from §6 and make the P-13 edits. Run them; they go red. Commit the lock with `Approved-by: Field (e2e-change)` and push. | red output in the handoff; lock pushed |
| 1 | Contracts: `purchasing.ts` (P-5, P-6, P-10) + `purchasing.test.ts`, export from `index.ts`, `purchasing:manage` + test length 25, catalog row (P-2), 2 error codes (P-11). Build contracts. | contracts lint, typecheck and test green |
| 2 | `docs/schema.sql` diff + `gen_erd.py` (§9). Migration `1763900000000-PurchasingCore.ts` (P-1…P-3), registered in `migrations.ts`. `staff-session.ts` cleanup (P-14) in the same commit. | `purchasing-schema`, `stock-schema`, `updated-at-trigger`, `iam-seed` e2e green; every other e2e green except the locked `purchasing-suppliers` / `purchasing-orders` (red until Step 6) |
| 3 | Domain: types, errors, `formatPoNo` (P-3) + spec. Ports (P-12). Entities. Repositories: supplier (insert / update / archive / list, 23505 → name taken), PO (nextval, insert + re-read, `FOR UPDATE` read, line replace, cursor list + counts), item reader (P-4). | repository / domain unit tests green |
| 4 | `po-message.ts` (P-9) + spec covering both greeting forms, both line forms, all unit labels, note on / off, trailing-zero trimming, a `PO-10000` number | unit tests green |
| 5 | `SupplierService`, `PurchaseOrderService` (P-6 cases 6–7, P-7 status rules, P-8 transaction, P-15 log — the spec asserts the `po.sent` log args are exactly `{ poId, supplierId }`) + specs | service unit tests green |
| 6 | `SuppliersController`, `PurchaseOrdersController`, `PurchasingModule`, `app.module.ts` import, `create-openapi-document.ts` entries. Run `openapi:export` and commit `docs/api/openapi.json`. | `purchasing-suppliers`, `purchasing-orders`, `route-permissions` e2e green; `openapi:check` green |
| 7 | Gates (§5) + run proof (§7). Sync `design.md` *Slices* row ①: `built — BRIEF-091`. | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork). Triage + Q1–Q4 answered by Field in session (own item SQL, sequence, PATCH on draft + sent, defaults accepted). Number 091: 090 was taken by stock ③ while this was drafted. |
| 1 | 2026-12-11 | Dry Run (fresh agent BR-1…9 + BR-10 risk) gaps closed. Field in session: sender not active → 403 (P-9); P-13 e2e-change OK'd (Field, in session, 2026-12-11); line order = request order → DR-049 raised. **Blocker:** DR-049 Pending. |
| 2 | 2026-12-11 | DR-049 Approved A (Field, in session, 14:52): `line_no SMALLINT NOT NULL` + `UNIQUE` on `purchase_order_line` and `stock_receipt_line`; §9 schema diff + ERD regen; P-1, P-5, P-7, P-9; AC 1, 6, 9, 10 fixtures in request order. Blocker cleared. |
| 2 | 2026-12-11 | **Ready** — Field, in session, 2026-12-11 15:08 ("ready mark agy as executor"). Executor: Antigravity. Seed after BRIEF-089 or BRIEF-090 merges (workflow §3.4, two in flight). |
| 3 | 2026-12-11 | Fact sync only: BRIEF-089 merged (`a9a1f23`) → *Depends on* updated; P-14 / §4 `migrations.ts` conditionals now resolve to "after SlipLedger". In flight: BRIEF-090 only (shares the contracts barrel `index.ts` append; `openapi.json` / `create-openapi-document.ts` when it regenerates). |
| 4 | 2026-12-11 | Executor raise-back at Step 7 (Antigravity): BR-8 missed 3 hard-coded permission counts. P-13 (c) + §9 unlock `iam-guard.e2e-spec.ts:181,186`, `iam-staff.e2e-spec.ts:419` (22→23, 24→25, 24→25). Source: Field, in session ("ok with changes"), 2026-12-11 16:20. Also: BRIEF-090 merged (`main` @ `6d62154`) → merge `main` + `openapi:export` before S (§5). |
