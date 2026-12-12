# Purchasing — design

> Spec-Anchored technical design (`docs/features/purchasing/design.md`). Shared across all briefs for this feature; each brief updates this file in its own PR.
> Drafted 2026-11-15 (Cowork). **P1–P3 rev 2 approved by Field in session, 2026-12-09** (incl. `client_key`, PO unsend, `PO_NOT_OPEN`, `restock_request` fulfilled on receive, stock port `receive` / `reverseReceive`) — briefs may cite *Contracts* and *Code map*.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed — P1–P3 rev 2 approved (Field, in session, 2026-12-09) |
| **Requirements** | [requirements.md](requirements.md) · **UI** [ui.md](ui.md) |
| **Changed by** | DR-031 (#2, #11) · CD-18 · DR-049 (line order) |

## As-is

- None — new feature. No supplier / PO / receipt tables in `docs/schema.sql` (domains 1–11, `:33-600`); no purchasing module under `app/backend/src/modules/`.
- Stock side it writes to: `inventory_item.quantity_on_hand`, `cost_per_unit` (`docs/schema.sql:330-344`), `inventory_transaction` with `tx_type 'purchase'` (`:27, :353-363`) — schema only, not migrated (see `stock`).
- Shift table exists in schema only (`docs/schema.sql:539-558`) — not used by purchasing since D4 (2026-12-09).
- Photos: S3 is reached only through `common/storage/StorageService` (DR-020; `app/backend/src/common/storage/`).
- IAM: no `purchasing:manage` permission in `IamCore.ts:57-76`.

## Decisions

| Decision | Why | Instead of | Source |
|---|---|---|---|
| Two intake paths: PO (order → receive) and cash buy without PO | Matches how bars buy | PO only | Topic 3 P1 |
| **No link to the cash drawer (D4):** a receipt records payment method (โอน / PromptPay · เงินสด) and paid / unpaid; it never creates a shift pay-out | Most bars pay suppliers by transfer; purchasing must not wait for `shift-cash-close` | "paid from drawer" → shift pay-out | Field, in session, 2026-12-09 |
| **Receive never touches "ยังมีของ" claims (X1)** — they resolve only at the next เปิดของใหม่ or count | Same rule as `stock` L2 | resolve on receive (CD-18 §9) | Field, in session, 2026-12-09 |
| **Average cost (X3, X4):** stored per base unit on `inventory_item.average_cost`, shown per container; `new = (q_old × avg_old + q_in × c_in) / (q_old + q_in)` when `q_old > 0`, else `new = c_in` | Negative stock (override path) would skew the weighted average | weight a negative quantity | Field, in session, 2026-12-09 |
| **Unit conversion (X3, DR-054):** `qty_base = qty_purchase × units_per_purchase` — `units_per_purchase` is base units per purchase unit, as stored (`schema.sql:358`; the stock editor saves "1 ลัง = 12 ขวด" of 700 ml as 8400); an item without a purchase unit → `qty_base = qty_purchase × (container_size, or 1)`; shown in containers as `units_per_purchase ÷ container_size` | "1 ลัง = 12 ขวด" is how owners think — the editor converts | a per-item free formula · storing containers (DR-054 B) | Field, in session, 2026-12-09 · meaning fixed by DR-054 (Field, 2026-12-12) |
| **Cancel receipt (D2):** allowed only while no later, non-cancelled receipt holds the same item; reverses stock and average cost with the inverse formula; otherwise use a stock adjustment | Reversing cost across later receipts gives a wrong average | free reversal | Field, in session, 2026-12-09 |
| **Category C / untracked lines are expenses (D3):** no stock transaction, cost goes to P&L | C items are not counted but still cost money | skip them | Field, in session, 2026-12-09 |
| **Cash-buy shop = a supplier (PS1):** the cash-buy "ร้าน" field picks a supplier or adds one inline (Makro, ตลาด … with `credit_days` 0); no `shop_name` column | One list of who we buy from; no schema change | `stock_receipt.shop_name` | Field, in session, 2026-12-10 (CD-18 rev 2 review) |
| **Mark paid (PS2):** `POST /purchasing/receipts/:id/mark-paid` `{ paidAt? }` (default now); the payment method stays as saved | Method is chosen at receive time | edit method on payment | Field, in session, 2026-12-10 (CD-18 rev 2 review) |
| **PO after a receipt cancel (PS3):** back to `sent` when the PO has no other active receipt; otherwise recomputed (`received` / `closed_short`) | The PO reflects what actually arrived | leave it closed | Field, in session, 2026-12-10 (CD-18 rev 2 review) |
| **Default supplier (Q1):** set per item from reorder's "ยังไม่มีผู้ขายประจำ" group (supplier picker) via `PUT /purchasing/reorder/items/:itemId/supplier` `{ supplierId }`, written through stock port `setDefaultSupplier(itemId, supplierId)` | Flow step 1 had no endpoint; reorder is where a missing default shows; keeps stock specs untouched | multi-select in the supplier drawer | Field, in session, 2026-12-11 (Stage 4) |
| No approval step; `purchasing` permission + audit log | Small team | approval flow | Topic 3 P2 |
| Receive what arrived; PO closes with shortfall; no backorder | Simple | backorder tracking | Topic 3 P3 |
| Weighted average cost updated on every receipt line | One cost method | FIFO | DR-031 locks · Topic 3 P7 |
| Purchase unit + conversion per stock item | Order in cases, stock in bottles | single unit | Topic 3 P8 |
| PO sent by copy / share text now; LINE OA later on the same builder | No dependency now | LINE OA now | Topic 3 P6 · DR-031 |

## Assumed (external / runtime only)

| Assumption | Who verifies | When |
|---|---|---|
| `navigator.share` works on the POS tablet / owner phone browsers (copy fallback otherwise) | executor | PO brief run proof |

## Flow

```mermaid
sequenceDiagram
    autonumber
    box Client
        participant BO as Back office
    end
    box Our backend
        participant API as api (ReceiptService)
        participant STK as StockService (port)
        participant DB as Postgres
    end
    BO->>API: POST /purchasing/receipts (from PO or cash buy, clientKey)
    Note over API,DB: one transaction
    API->>DB: insert receipt + lines
    API->>STK: receive(lines: base qty, unit cost per base unit)
    STK->>DB: inventory_transaction(purchase, +qty) · quantity_on_hand · average_cost (X3/X4)
    API->>DB: restock_request → fulfilled for received items · PO → received / closed_short
    API-->>BO: 201 Receipt
    API->>STK: afterCommit(changed items)
    STK->>BO: menu.availability_changed when the derived out_of_stock flips (stock P3)
```

Transaction boundary: steps 2–6 in one transaction; 8–9 after commit. No shift, no override resolution (D4, X1). Failure: transaction fails → no receipt, no stock change; a retry with the same `clientKey` returns the first receipt.

## Contracts (approved — P1–P3 rev 2, Field, in session, 2026-12-09)

- **P1 schema** (every mutable table gets `trg_<table>_updated_at`, DR-023):
  - `supplier (id, name UNIQUE among active, contact_name NULL, phone NULL, line_id NULL, credit_days INT NOT NULL DEFAULT 0, note NULL, is_active BOOLEAN NOT NULL DEFAULT TRUE, audit columns)` — archived, never deleted.
  - `purchase_order (id, po_no UNIQUE (PO-0001…), supplier_id, status 'draft'|'sent'|'received'|'closed_short'|'cancelled', sent_at NULL, note NULL, audit columns)` + `purchase_order_line (id, po_id, line_no SMALLINT NOT NULL, inventory_item_id, qty_purchase_units NUMERIC(12,3), expected_unit_cost NUMERIC(12,2) NULL, UNIQUE (po_id, line_no))`. `po_no` from sequence `purchase_order_no_seq` (Field, in session, 2026-12-11, BRIEF-091 P-3).
  - `stock_receipt (id, client_key UUID UNIQUE, source 'po'|'cash_buy', po_id NULL, supplier_id NULL, received_at, total NUMERIC(12,2), payment_method 'transfer'|'cash', paid BOOLEAN, due_date NULL, paid_at NULL, photo_key NULL, cancelled_at NULL, cancelled_by NULL, audit columns)` — no drawer link (D4).
  - **Lines are always read `ORDER BY line_no`; `line_no` = 1…n in request order (DR-049, Field, 2026-12-11).**
  - `stock_receipt_line (id, receipt_id, line_no SMALLINT NOT NULL, inventory_item_id NULL, description, qty_purchase_units NUMERIC(12,3) NULL, qty_base_units NUMERIC(12,3) NULL, line_total NUMERIC(12,2), unit_cost_base NUMERIC(12,4) NULL, is_expense BOOLEAN, over_ordered BOOLEAN, UNIQUE (receipt_id, line_no))` — `is_expense` when no item or a category C item (D3).
  - Reads / updates `restock_request` (schema file, owned by `stock`): open requests feed the reorder list; set `fulfilled` when a receipt holds the item.
- **P2 endpoints** (`purchasing:manage`):
  - Suppliers: `GET/POST/PATCH /purchasing/suppliers` · `POST /purchasing/suppliers/:id/archive`
  - Reorder: `GET /purchasing/reorder` → items with `quantity_on_hand ≤ low_stock_threshold` ∪ open `restock_request`; `suggestedQty` = refill to threshold × 2, rounded up to the purchase unit, min 1 (CD-18 R2) · `POST /purchasing/reorder/po` `{ lines }` → one draft PO per default supplier; items without one come back in `unassigned` · `PUT /purchasing/reorder/items/:itemId/supplier` `{ supplierId }` → sets the item's default supplier (Q1, Field, in session, 2026-12-11)
  - Orders: `GET/POST/PATCH /purchasing/orders` · `POST /purchasing/orders/:id/send` → `{ message }` and marks `sent` (copy = sent, CD-18 R3) · `POST /purchasing/orders/:id/unsend` (Toast undo) · `POST /purchasing/orders/:id/cancel`
  - Receipts: `POST /purchasing/receipts` `{ clientKey, source, poId?, supplierId?, lines, paymentMethod, paid, dueDate?, photoKey? }` — a `draft` PO may be received (marks it sent); over-receive allowed, flagged `over_ordered`; all lines in full → `received`, else `closed_short` · `GET /purchasing/receipts?paid&from&to` (owner dashboard reads `paid=false`) · `POST /purchasing/receipts/:id/mark-paid` `{ paidAt? }` (PS2) · `POST /purchasing/receipts/:id/cancel` (D2) · photo via presigned POST (`StorageService`, DR-020)
  - Errors: `SUPPLIER_NAME_TAKEN 409` · `PO_NOT_OPEN 409` (receive / send on a received, closed or cancelled PO) · `RECEIPT_CANCEL_BLOCKED 409` (a later receipt holds the item — use a stock adjustment) · `VALIDATION_ERROR 400`. Dropped: `PO_NOT_SENT`, `NO_OPEN_SHIFT`.
- **P3 permission:** `purchasing:manage` (Owner, Manager) — migration seeds the code + group grants.
- **Stock port used** (exported by `stock`): `receive(lines)` · `reverseReceive(receiptId)` · `setDefaultSupplier(itemId, supplierId)` (Q1, Field, in session, 2026-12-11; ships with slice ④) — purchasing never writes `inventory_item` itself.

## Code map

```text
app/backend/src/modules/purchasing/
├── application/
├── infrastructure/http/
└── infrastructure/persistence/
app/packages/contracts/src/schemas/purchasing.ts
app/frontend/src/app/pos/stock/purchasing/
```

| File | Owns |
|---|---|
| `modules/purchasing/application/supplier.service.ts` | suppliers |
| `modules/purchasing/application/purchase-order.service.ts` | drafts, send text, reorder → PO |
| `modules/purchasing/application/receipt.service.ts` | receive / cash buy / cancel; calls the stock port only |
| `modules/purchasing/application/po-message.ts` | Thai PO message builder (later reused by LINE OA) |
| `contracts/src/schemas/purchasing.ts` | DTOs |
| `app/frontend/src/app/pos/stock/purchasing/**` | CD-18 screens |

Packages: none.

## Rules

- Purchasing writes stock only through the stock port (`receive()`); never updates `inventory_item` directly.
- Receipts are immutable after save except `paid` / `paid_at` (mark paid).

**Invariant enforcement**

| I | Enforced by |
|---|---|
| I-1 | only `ReceiptService` calls `StockService.receive()`; no PATCH of `quantity_on_hand` exists — test: stock changes only with a receipt |

- DR needed if: flow above changes · contracts above change · new dependency

## Observability

Log `receipt.saved` (receiptId, source, lineCount, total), `po.sent` (poId, supplierId). Never log supplier phone numbers in full.

## Open questions (proposals to approve)

| # | Proposal | Recommended | Blocks |
|---|---|---|---|
| P1 | Tables above (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P2 | Endpoints above (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P3 | Permission `purchasing:manage` (Owner, Manager) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| — | CD-18 R1–R7 | **Decided** — see requirements Q1 (Field, in session, 2026-12-09); CD-18 §9 "receive resolves claims" and "paid from drawer" wording to fix at its next revision | purchasing UI brief |

## Slices (approved — Field, in session, 2026-12-11)

One flow + one surface each; ≤ 1 hard flag; ① carries the shared spec to `main`, later slices depend on it. Owner = KJ (back office, no public page). Not here: R4 "unpaid on owner dashboard" (reports-dashboard reads `GET /purchasing/receipts?paid=false`) · purchase cost → P&L (expenses-pnl).

| # | Slice | Surface | Hard flag | Read list seeds | Depends on |
|---|---|---|---|---|---|
| ① | Suppliers + PO: P1 migration (5 tables + triggers, FK `inventory_item.default_supplier_id → supplier`), P3 permission seed, suppliers CRUD / archive, PO CRUD + send (`po-message.ts`) / unsend / cancel, `contracts/purchasing.ts` DTOs for these · **status: built — BRIEF-091** | backend + contracts | migration (new tables + FK on existing `inventory_item`) | R1 R5 R7 · Flow 1–3 · P1 all · P2 *Suppliers*, *Orders* · Errors `SUPPLIER_NAME_TAKEN` `PO_NOT_OPEN` · P3 · ui action rows PO list/create/edit, cancel PO, send, unsend, suppliers · PG1 PG3 | stock ① (merged) — no overlap with BRIEF-087 |
| ② | Receive + cash buy: `POST /purchasing/receipts` (po + cash_buy, `clientKey`), stock port `receive()` (X3, X4), `restock_request` → fulfilled, PO → received / closed_short, `over_ordered`, D3 expense lines, photo presigned POST (brief names the endpoint), after-commit availability via stock ③ · **status: built — BRIEF-098** | backend | concurrency/tx (I-1, idempotent `clientKey`) | R2–R6 · Flow 4–5 · Decisions D3 D4 X1 X3 X4 PS1 · Flow diagram + transaction boundary · P2 *Receipts* POST · I-1 · ui rows receive a PO, cash buy, photo upload · ui Behaviour decisions 1–4, 6 | ① · stock ③ (Q2, Field, in session, 2026-12-11) |
| ③ | Receipts: list (`paid/from/to`), mark paid (PS2), cancel via `reverseReceive` (D2) + PO recompute (PS3) · **status: built — BRIEF-104** | backend | concurrency/tx (inverse average cost) | R4 · D2 PS2 PS3 · P2 *Receipts* GET / mark-paid / cancel · `RECEIPT_CANCEL_BLOCKED` · ui rows receipts list, mark paid, cancel receipt · PG4 | ② |
| ④ | Reorder → PO (Should): `GET /purchasing/reorder`, `POST /purchasing/reorder/po` (client key per tap), default supplier `PUT …/reorder/items/:itemId/supplier` + stock port `setDefaultSupplier` (Q1) · **status: built — BRIEF-113** | backend | none | R8 · Flow 1, 6 · Decision Q1 · P2 *Reorder* · CD-18 R2 · ui rows reorder list, create POs · PG5 | ① |
| ⑤ | Web: suppliers + PO list / editor + send sheet · **status: built — BRIEF-107** | web | none (UI `screens`) | boards `suppliers`, `po`, `journey-1` steps 2–3, `phone · 390` send sheet · state matrix PO list / editor / Send / Suppliers · strings `MSG` · PG1 PG3 · Assumed `navigator.share` | ① |
| ⑥ | Web: receive + cash buy (+ photo) · **status: built — BRIEF-107** | web | none (UI `screens`) | boards `receive`, `cash-buy`, `journey-1` 4–5, `journey-2`, `phone · 390` receive / cash buy · PG2 · Builder's choice: "+ เพิ่มร้านใหม่" inline form or supplier drawer | ② ⑤ |
| ⑦ | Web: receipts (filter, เลยกำหนด computed in the browser, mark paid, cancel) · **status: built — BRIEF-107** | web | none (UI `screens`) | board `receipts` ·1–6 · PS2 PS3 PG4 | ③ ⑥ |
| ⑧ | Web: reorder → PO + default-supplier picker · **status: built — BRIEF-113** | web | none (UI `screens`) | board `reorder · 1280` ·1–5 · `phone · 390` reorder · PG5 | ④ ⑤ |

## Not applicable

Feature flag · backfill · LINE OA (later).
