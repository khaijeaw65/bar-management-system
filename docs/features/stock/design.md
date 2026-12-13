# Stock — design

> Spec-Anchored technical design (`docs/features/stock/design.md`). Shared across all briefs for this feature; each brief updates this file in its own PR.
> Drafted 2026-11-15 (Cowork). **P1–P4 rev 2 approved by Field in session, 2026-11-22** (incl. the derived stock-driven 86, override resolution rule, per-ingredient override rows, `venue.loss_threshold_pct`, `DELETE` for history-less items, `void` → `cancel` / `waste`) — briefs may cite *Contracts* and *Code map*. DR-031 lock satisfied: exact columns approved by Field.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed — P1–P4 rev 2 approved, Q1 decided (Field, in session, 2026-11-22) |
| **Requirements** | [requirements.md](requirements.md) · **UI** [ui.md](ui.md) |
| **Changed by** | DR-031 (#1) · CD-16, CD-17 |

## As-is

- Inventory tables exist **only in the schema file**, never migrated: `inventory_item` (`docs/schema.sql:330-344` — name, `category` A/B/C, `unit_type`, `quantity_on_hand NUMERIC(12,3)`, `unit`, `low_stock_threshold`, `cost_per_unit`), `menu_variant_ingredient` (`:346-351` — variant → item, `quantity_used`), `inventory_transaction` (`:353-363` — `tx_type`, `delta_quantity`, `reference_type/id`), `restock_request` (`:365-374`).
- Enums: `inv_category ('A','B','C')` (`docs/schema.sql:26`), `inv_tx_type ('purchase','usage','adjustment','void')` (`:27`) — no `waste`, `count`, `container_open`, `cancel`.
- No migration creates them: `app/backend/src/providers/database/migrations/` ends at `OrderItemAdjustment` (20 migrations, none for inventory). No `inventory` module under `app/backend/src/modules/` (auth, customer, health, iam, menu, notifications, order, payment, reports, venue).
- Order placement is one transaction: `OrderService.insert()` is `@Transactional()` (`app/backend/src/modules/order/application/order.service.ts:49-57`) — lock menu → claim visit → draft → insert. This is where a deduction would join.
- Manual 86 already exists: `SoldOutService.markUnavailable()` (`app/backend/src/modules/order/application/sold-out.service.ts:39`) auto-voids waiting lines and emits `menu.availability_changed` (`:135`) — stock-driven 86 must **not** reuse the auto-void path (R4: never cancels waiting orders).
- `menu_item.item_type` has `'recipe'` (`docs/schema.sql:16, :256`) — CD-16 R3 notes it may be obsolete (any item can have a recipe).
- IAM: seeded permission codes have no inventory permission (`app/backend/src/providers/database/migrations/*-IamCore.ts:57-76`); CD-16 assumes `inventory:manage`.
- Contracts: no stock schema in `app/packages/contracts/src/schemas/`.

## Decisions

| Decision | Why | Instead of | Source |
|---|---|---|---|
| Deduct stock on **order placed**, same DB transaction as the order line | Stock and sales never drift | deduct on served / nightly batch | DR-031 under the hood · notes Topic 1 Q4 |
| Cancelled before made → reversing transaction; void after served → no reversal, a waste record | Matches what physically happened | always reverse | DR-031 · Topic 1 Q4 |
| Stock may go negative (override path) — shown as loss, never blocks | Service never stops on a wrong count | block sale at 0 | DR-031 locks (superseded rule) |
| Stock-driven 86 for **new** orders only; one-tap override, logged | Never cancels sent / waiting orders | auto-void like manual 86 | DR-031 locks · Topic 1 Q3 |
| Auto-86 event + low-stock notification **after commit** | No event for a rolled-back order | emit inside the transaction | DR-031 transaction boundary |
| Cost method = weighted average cost | Simple, standard | FIFO | DR-031 locks · Topic 3 P7 |
| Receiving only through Purchasing | One path for cost | interim form | Topic 1 Q6 |
| **Loss math (L1):** used = sold + comp + void after served (waste); void before made returns stock; missing = container size − used | A comped drink was poured — counting it as missing flags the bartender for nothing | exclude comps from used | Field, in session, 2026-11-22 (CD-16/17 re-audit) |
| **Override resolution (L2):** a "ยังมีของ" claim becomes met / unmet only at the next เปิดของใหม่ of that item or the next count — never at receive | Receiving does not prove the claimed quantity existed (stock turns positive either way) | resolve on receive (CD-17 §9) | Field, in session, 2026-11-22 |
| **Override lifetime (L3):** after "ยังมีของ" the item stays orderable until stock is back above 0 (receive, count or adjust); no re-86 on each order meanwhile | One tap per item, not per drink (I-1) | auto-86 again on every order | Field, in session, 2026-11-22 |
| **Auto-restore (L4):** restoring lifts only a stock-driven 86, never a manual 86; any path that brings stock above 0 restores | A receive must not reopen a menu the owner closed on purpose | restore on receive only, or lift any 86 | Field, in session, 2026-11-22 |

## Assumed (external / runtime only)

| Assumption | Who verifies | When |
|---|---|---|
| POS tablet can show the 5-s undo Toast for "เปิดของใหม่" without blocking service | executor (run proof on the bar tablet) | loss brief build step N |

## Flow

```mermaid
sequenceDiagram
    autonumber
    box Client
        participant POS as POS / staff app / guest QR
    end
    box Our backend
        participant API as api (OrderService)
        participant STK as StockService
        participant DB as Postgres
        participant WS as NotificationsModule
    end
    POS->>API: POST /visits/:id/orders
    Note over API,DB: one transaction (OrderService.insert)
    API->>DB: insert order + lines
    API->>STK: deductForOrder(lines)
    STK->>DB: inventory_transaction(usage, −qty × recipe) per ingredient
    STK->>DB: update quantity_on_hand
    API-->>POS: 201 Order
    API->>STK: afterCommit(changed items)
    STK->>WS: low_stock notification · item 86'd for new orders (menu.availability_changed)
```

Transaction boundary: steps 2–5 inside `OrderService.insert()`'s `@Transactional()`; steps 7–8 after commit. Failure: transaction fails → no order, no stock change. Lost auto-86 event → the next order re-checks stock on read.

## Contracts (approved — P1–P4 rev 2, Field 2026-11-22: C1–C7 + L1–L4 folded in)

Inventory tables were never migrated (As-is), so P1 defines them clean — no data to move.

- **P1 schema** (one migration with the stock-items brief; every mutable table gets `trg_<table>_updated_at`, DR-023):
  - `inventory_item`: `id`, `name` (unique among active), `category inv_category`, `unit` (base unit: `ml` · `piece` · `portion`), `container_name VARCHAR(50) NULL`, `container_size NUMERIC(12,3) NULL` (base units; NULL = no container), `quantity_on_hand NUMERIC(12,3) NOT NULL DEFAULT 0` (base units, may go negative), `low_stock_threshold NUMERIC(12,3) NULL` (base units), `auto_86_enabled BOOLEAN NOT NULL`, `default_supplier_id UUID NULL` (FK added by the purchasing brief), `purchase_unit VARCHAR(50) NULL`, `units_per_purchase NUMERIC(12,3) NULL`, `average_cost NUMERIC(12,4) NULL` (per base unit), `is_active BOOLEAN NOT NULL DEFAULT TRUE`, audit columns. Dropped from the schema file: `unit_type`, `cost_per_unit`. **No yield column** — yield is derived from `container_size` (C6).
  - `menu_variant_ingredient`: as in the schema file + `UNIQUE (menu_item_variant_id, inventory_item_id)`.
  - `restock_request`: created in the same migration (table + trigger only; logic ships with shift-cash-close) — Field, in session, 2026-12-11 (BRIEF-085 Q4).
  - **Opening row (C5):** written only when opening stock > 0, with a required cost per base unit (→ `average_cost`, `unit_cost_snapshot`) — Field, in session, 2026-12-11 (BRIEF-085 Q2). No hard delete (NEST-50): archive is the only removal — Field, in session, 2026-12-11.
  - `inv_tx_type` = `'opening','purchase','usage','cancel','waste','adjustment','count','loss'` (`'void'` replaced by `cancel` / `waste`, L1; `'opening'` added, C5). `inventory_transaction` + `reason VARCHAR(50) NULL`, `unit_cost_snapshot NUMERIC(12,4) NULL`; append-only.
  - `container_open (id, inventory_item_id, opened_by, opened_at, client_key UUID UNIQUE, container_size_snapshot, used_since_previous, missing, missing_pct, over_threshold BOOLEAN, sold_beyond BOOLEAN, undone_at NULL)` — `client_key` = idempotency for double taps (C7). *used* = sold + comp + void after served (L1).
  - `loss_explanation (id, container_open_id, qty, reason, note NULL, created_by, created_at)` — "ตัดออกมีเหตุผล": moves part of a container's missing to explained, stock unchanged (C4).
  - `stock_override (id, inventory_item_id, menu_item_id, staff_id, created_at, system_qty, claimed_qty NULL, cleared_at NULL, status 'open'|'met'|'unmet', unmet_qty NULL, resolved_by_type 'container_open'|'count' NULL, resolved_by_id NULL, checked_by NULL, checked_at NULL, check_note NULL)` — `cleared_at` set when stock is back above 0 (L3); `status` set only by the next container open or count (L2).
  - `stock_count (id, status 'draft'|'submitted'|'confirmed', counted_by, submitted_at NULL, confirmed_by NULL, confirmed_at NULL)` + partial unique index: one `draft` per venue · `stock_count_line (count_id, inventory_item_id, counted_qty NULL, system_qty NULL)` — `system_qty` frozen at submit.
  - `venue` + `loss_threshold_pct NUMERIC(5,2) NOT NULL DEFAULT 10` (requirements Q1 recommendation).
- **P2 endpoints** — prefix `/inventory` (C2); permission `inventory:manage` unless noted:
  - Items: `GET /inventory/items?category&status&q` · `POST /inventory/items` (+ one `opening` transaction; client key) · `PATCH /inventory/items/:id` · `POST /inventory/items/:id/archive` (`DELETE` dropped — NEST-50, Field, in session, 2026-12-11)
    - Read rule (DR-048 A1, built BRIEF-102): `GET /inventory/items` takes any one of `inventory:manage` · `inventory:open_container` (`@RequireAnyPermission`); without `inventory:manage` the cost fields are omitted. Each row carries `sinceOpen { used, size }` (null when never opened or no container).
  - Recipe: `PUT /menu/variants/:id/ingredients` `{ lines: [{ inventoryItemId, quantity }] }` (`menu:write`)
  - Open: `POST /inventory/items/:id/open` `{ clientKey }` → `{ previous: { used, size, missing, pct, overThreshold, soldBeyond } }` (`inventory:open_container`) · `DELETE /inventory/opens/:id` (same opener, ≤ 5 s)
  - Loss: `GET /inventory/loss?from&to&flagged` · `GET /inventory/items/:id/loss?from&to` · `POST /inventory/opens/:id/explanations` `{ qty, reason, note? }` (C3)
  - Adjust: `POST /inventory/items/:id/adjustments` `{ direction, qty, reason, note?, clientKey }`
  - Override: `POST /inventory/overrides` `{ menuItemId, claimedQty? }` (`menu:toggle_availability` — one open row per tracked ingredient at ≤ 0 (any menu item — DR-056)) · `GET /inventory/overrides?status` (newest 200, no cursor; `unmetValue` = unmet × average cost, no cost = 0.00 — BRIEF-108 P-1) · `POST /inventory/overrides/:id/check` `{ note? }` (idempotent: an already checked row comes back unchanged; unknown / non-uuid id → 404 — BRIEF-108 P-2) (C3)
  - Count: `GET /inventory/counts/current` (draft, submitted variance or `null` — BRIEF-096 P-2) · `PUT /inventory/counts/current` (draft; 409 once submitted, no route back to draft) · `POST /inventory/counts/current/submit` → variance · `POST /inventory/counts/:id/confirm` (idempotent per id) (C3)
  - History: `GET /inventory/transactions?itemId&type&cursor` (C3)
  - Errors: `INVENTORY_ITEM_NAME_TAKEN 409` · `INVENTORY_ITEM_ARCHIVED 409` · `INVENTORY_UNIT_IN_USE 409` · `UNDO_WINDOW_EXPIRED 409` · `VALIDATION_ERROR 400` (reason / note required, explanation > missing, qty ≤ 0) · existing `ITEM_UNAVAILABLE` with reason `out_of_stock`
- **P3 availability + events:**
  - **Stock-driven 86 is derived, not stored:** a variant is `out_of_stock` when a tracked ingredient (category A/B, `auto_86_enabled`, `is_active`) has `quantity_on_hand ≤ 0` and no override with `cleared_at IS NULL`. An item is unavailable when every variant is. Manual 86 stays `menu_item.is_available` — so restoring never touches a manual 86 and happens on any path that lifts stock above 0 (L4 by construction).
  - A ยังมีของ claim belongs to the **ingredient**: an open claim (`cleared_at IS NULL`) on an inventory item unblocks every variant that uses it, and create inserts nothing for an ingredient that already has one; `stock_override.menu_item_id` records where it was claimed (DR-056).
  - `UnavailableReasonSchema` + `'out_of_stock'` (`@bar/contracts`); manual `sold_out` wins when both apply.
  - Order placement re-checks derived availability inside `OrderService.insert()` → `ITEM_UNAVAILABLE` (`out_of_stock`); waiting orders are never touched (I-1).
  - **Override resolution (L2):** at the next container open of that item → `met` when that container's missing % ≤ the venue threshold, else `unmet` with `unmet_qty = min(claimed_qty, missing)`; at the next count, measured from the claim → `unmet_qty = min(C, max(0, S − O + C − N))` with C = `claimed_qty`, O = `override.system_qty` (stock at the claim), S = the count line's frozen `system_qty`, N = `counted_qty`; without a claimed qty `max(0, S − N)`; 0 → `met` (BRIEF-096 P-5, Field 2026-12-11; `count-math.ts`). `unmet_qty` adds to หายรวม in the loss report.
  - After commit: `menu.availability_changed` with `reason: 'out_of_stock'` when the derived state flips · `stock.low` to the staff room when an item crosses its threshold.
- **P4 permissions** (migration seeds the codes + group grants): `inventory:manage` (Owner, Manager) · `inventory:open_container` (Owner, Staff, Manager — C1; Owner added Field, in session, 2026-12-11, BRIEF-085 Q3) · override reuses `menu:toggle_availability` · recipes reuse `menu:write`.

## Code map

```text
app/backend/src/modules/inventory/
├── domain/ports/
├── application/
├── infrastructure/http/
└── infrastructure/persistence/
app/packages/contracts/src/schemas/stock.ts
app/frontend/src/app/pos/stock/
```

| File | Owns |
|---|---|
| `modules/inventory/application/stock-item.service.ts` | create, edit, archive, list, average cost read (port `domain/ports/stock-item.repository.port.ts`, NEST-02) |
| `modules/inventory/infrastructure/persistence/menu-variant-ingredient.entity.ts` | recipe table owned by inventory — **NEST-94 exception**, Field, in session, 2026-12-11 (BRIEF-085 P-14) |
| `modules/inventory/application/stock-deduction.service.ts` | recipe × qty → transactions; called inside `OrderService.insert()` |
| `modules/inventory/application/stock-availability.service.ts` | derived `out_of_stock` per variant (exported port used by menu read + order placement), override create / clear, after-commit events |
| `modules/inventory/application/container-open.service.ts` | open (client key), undo, loss math (L1), explanations, override resolution (L2) |
| `modules/inventory/application/stock-count.service.ts` | blind count, variance, confirm |
| `modules/inventory/application/stock-receive.service.ts` | exported port for `purchasing`: `receive(lines)` (purchase transactions + average cost, purchasing design X3/X4) · `reverseReceive(receiptId)` (D2) — added Field, in session, 2026-12-09 |
| `modules/inventory/application/restock-request.service.ts` | exported port for `shift-cash-close`: `requestRestock({ itemIds, note })` → open `restock_request` rows (no `staffId`: `AuditSubscriber` writes `created_by` — Field, in session, 2026-12-12, BRIEF-128); purchasing marks them fulfilled — added Field, in session, 2026-12-09 |
| `modules/inventory/application/stock-cost.query.ts` | exported port for `expenses-pnl`: `costByBucket(from, to, linesBefore?)` → `{ sold, comp, waste }` as `{ cost, lines }`, `returned: { lines }`, `loss`, `linesWithoutCost`, `soldByMenuItem` — frozen cost (expenses-pnl F2, F3 · BRIEF-131 P-6) — added Field, in session, 2026-12-09 |
| `modules/inventory/infrastructure/http/*.controller.ts` | stock, recipe, loss, count routes |
| `contracts/src/schemas/stock.ts` | DTOs + `StockLoss`, `ContainerOpen` |
| `app/frontend/src/app/pos/stock/**` | CD-16 / CD-17 screens |

Packages: none.

## Rules

- `OrderModule` calls an exported `StockDeductionService` (port) — never the inventory repositories (module boundary).
- `inventory_transaction` is append-only (same as `audit_log`); corrections are new rows.
- Untracked items (no recipe, category C) never create transactions.

**Invariant enforcement**

| I | Enforced by |
|---|---|
| I-1 | auto-86 sets availability only for new orders; `SoldOutService` auto-void path is not called — test: deduction to 0 leaves waiting tickets intact |
| I-2 | deduction inside `OrderService.insert()` transaction — test: failing deduction rolls back the order |

- DR needed if: flow above changes · contracts above change · new dependency

## Observability

Log `stock.deducted` (orderId, itemIds, deltas), `stock.override` (itemId, staffId, systemQty, claimedQty), `container.open` (itemId, missingPct). No guest data.

## Open questions (proposals to approve)

| # | Proposal | Recommended | Blocks |
|---|---|---|---|
| P1 | Schema additions above (columns, enum values, 3 new tables) | approve as listed; `item_type='recipe'` left as is (no migration of existing rows) | **Approved** (rev 2) — Field, in session, 2026-11-22 |
| P2 | Endpoints above | approve | **Approved** (rev 2) — Field, in session, 2026-11-22 |
| P3 | Derived stock-driven 86 (not stored) + `UnavailableReason` `'out_of_stock'` on the existing `menu.availability_changed` | approve (one event, no second socket path; manual 86 untouched by design) | **Approved** (rev 2) — Field, in session, 2026-11-22 |
| P4 | Permissions `inventory:manage`, `inventory:open_container` | approve; Staff + Manager groups get `inventory:open_container` | **Approved** (rev 2) — Field, in session, 2026-11-22 |
| C1 | Permission name for เปิดของใหม่: CD-17 R3 `inventory:open_container` vs P4 `stock:open_container` | `inventory:open_container` (approved in CD-17, matches the module) | **Decided:** `inventory:open_container` — Field, in session, 2026-11-22 |
| C2 | Route prefix: CD action tables `/inventory/*` vs P2 `/stock/*` (open / undo / recipe / override paths also differ) | `/inventory/*`; then align `ui.md` action tables to P2 | **Decided:** `/inventory/*`; ui.md aligned with P2 — Field, in session, 2026-11-22 |
| C3 | P2 lacks endpoints CD-17 uses: explain loss, item loss detail, override list + check, count draft + submit, transaction history | add to P2 | **Decided:** added to P2 — Field, in session, 2026-11-22 |
| C4 | P1 has no storage for "ตัดออกมีเหตุผล" (explain leaves stock unchanged, so not a transaction) | new `loss_explanation (container_open_id, qty, reason, note, created_by, created_at)` | **Decided:** `loss_explanation` in P1 — Field, in session, 2026-11-22 |
| C5 | CD-16 writes an `opening` transaction; P1 enum lacks it | add `'opening'` to `inv_tx_type` | **Decided:** `opening` in P1 — Field, in session, 2026-11-22 |
| C6 | P1 stores `yield_per_container`; CD-16 §9 says yield is derived, never typed | drop the column; derive from `container_size` | **Decided:** column dropped — Field, in session, 2026-11-22 |
| C7 | `container_open` idempotency (two taps within seconds) — CD-17 leaves it to the brief | client key per tap on `POST …/open` (P2) | **Decided:** `client_key` in P1/P2 — Field, in session, 2026-11-22 |
| Q1 | CD-16 overview says "deducts on every **sent** order"; DR-031 locks deduction on order **placed** | follow DR-031 (placed); fix the CD-16 wording at the next canvas revision | **Decided:** follow DR-031 (deduct on order placed); fix the CD-16 wording at its next revision — Field, in session, 2026-11-22 |

## Slices (approved — Field, in session, 2026-12-11)

One flow + one surface each; ≤ 1 hard flag; ① carries the shared spec to `main`, later slices depend on it. Ports for purchasing (`stock-receive`), shift close (`restock-request`) and P&L (`stock-cost.query`) ship with those features' first briefs, not here.

| # | Slice | Surface | Hard flag | Read list seeds | Depends on |
|---|---|---|---|---|---|
| ① | **BRIEF-085** — Stock items: P1 migration (all stock tables, enums, triggers, `venue.loss_threshold_pct`), P4 permission seed, items CRUD + archive / delete + opening transaction, `contracts/stock.ts` items DTOs · **status: built — BRIEF-085** | backend + contracts | migration (new tables; one column on the single `venue` row) | R1, R9 · Flow 1 · P1 all bullets · P2 *Items* · P4 · Errors `INVENTORY_ITEM_*` | — |
| ② | Recipe + deduction: `PUT /menu/variants/:id/ingredients`, deduct on order placed inside `OrderService.insert()`, cancel-before-made returns, void-after-served = waste · **status: built — BRIEF-087** | backend | concurrency/tx (I-2) | R2, R3 · Flow 2–3 · P2 *Recipe* · Flow diagram + transaction boundary · Rules · I-2 · ui S2 | ① |
| ③ | Availability: derived `out_of_stock`, re-check at order placement, `UnavailableReason 'out_of_stock'`, override create / clear, `stock.low` + `menu.availability_changed` after commit · **status: built — BRIEF-090** | backend + contracts | concurrency/tx (I-1) | R4, R5 · Flow 4–5 · P3 (first 4 bullets) · P2 *Override* create · I-1 | ② |
| ④ | Container open + loss: open (client key) / undo ≤ 5 s, loss math (L1), explanations, override resolution at open (L2), adjustments, transaction history · **status: built — BRIEF-094** | backend | none (idempotency via `client_key`) | R5 (resolution), R6, R8 adjust · Flow 6–7 · P2 *Open, Loss, Adjust, History, Override check* · P3 *Override resolution* | ③ |
| ⑤ | Stock count: draft / submit / confirm, variance, override resolution at count · **status: built — BRIEF-096** | backend | none | R8 · Flow 7 · P2 *Count* · P3 *Override resolution* (count) | ④ |
| ⑥ | Web CD-16: stock list + editor + menu recipe section · **status: built — BRIEF-099** | web | none (UI `screens`) | ui CD-16 boards + action table · S1 S2 S3 · G1 | ①② |
| ⑦ | Web CD-17 (bar): open on POS + undo · bar-staff stock read (DR-048 A1) · **status: built — BRIEF-102** (adjust moved to ⑧ — Field, 2026-12-12) | web | none (UI `screens`) | ui CD-17 `open · POS` · G3 · DR-048 A1 | ④ |
| ⑧ | Web CD-17 (owner): loss list / detail / explanations, adjust, override list + check (2 endpoints), count, history · **status: built — BRIEF-106, BRIEF-108** | web | none (UI `screens`) | ui CD-17 `loss`, `detail`, `adjust`, `override`, `count`, `history`, `phone · 390` · S4 | ④⑤ |
| ⑨ | "ยังมีของ" + out-of-stock state on POS order entry / guest QR · **status: built — BRIEF-114** | web | none | ui **G2** block (rules R1–R15, matrix, action table, strings) · boards CD-04 `journey-g2`, `g2 · menu`, `g2 · ยังมีของ`, `g2 · ยังมีของ · errors`, `g2 · void line` + CD-06 `menu`·12, `cart`·9 · snapshot `design-source/G2/` · P2 *Override* create · DR-048 A3 · placement `ITEM_UNAVAILABLE` `out_of_stock` | ③ |

ui.md S1–S4 and G1, G3, G4 decided (Field, 2026-12-11). **G2 drawn and approved** (Field, in session, 2026-12-12 — "approve g2"); ⑨ is unblocked. The staff-app (CD-14 `g2 · ยังมีของ`) entry points are not in ⑨ — they go with the CD-28 stock brief.

## Not applicable

Feature flag · backfill (no stock data yet) · per-env rollout.
