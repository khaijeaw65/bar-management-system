# DEFECT-018 — Purchasing reads `units_per_purchase` as containers; stock stores it as base units

| | |
|---|---|
| **Status** | In progress |
| **Fixed by** | BRIEF-110 |
| **Surface** | backend purchasing (receive, cash buy, PO message) · web purchasing (BRIEF-107 helpers) · **Severity** High (stock quantity and average cost wrong ×container_size on every receive of a container item) |
| **Found** | 2026-12-12 · BRIEF-107 executor (Claude Code) · run proof; confirmed in the BRIEF-107 audit (Outside #1) |
| **Should have been caught at** | DOC-1 — the purchasing `design.md` review (Stage 2, 2026-12-09) wrote X3 with a meaning for `units_per_purchase` that differs from `schema.sql:358` and nobody compared the two; second chance BR-6 at BRIEF-098 — its fixtures inserted `units_per_purchase` by SQL (`12`) instead of through the stock editor, so they matched X3, not the stored meaning |

## 1. Summary
Expected: an item saved in the stock editor as "1 ลัง = 12 ขวด" (ขวด 700 ml) gains 12 × 700 = 8,400 ml when 1 ลัง is received, and the receipt cost is spread over 8,400 ml.
Actual: purchasing multiplies the stored value by `container_size` a second time — 1 ลัง becomes 5,880,000 ml, average cost ฿0.0014 / ml, and the PO message says "1 ลัง (8400 ขวด)".

## 2. Steps to reproduce
1. สต็อก › เพิ่มรายการ "Gin" — A, ml, ขวด 700, opening 0, หน่วยซื้อ ลัง = 12 ขวด (stored `units_per_purchase = 8400.000`).
2. Create a PO for Gin 1 ลัง @ 8,400.00, send it (message shows "(8400 ขวด)"), receive 1 ลัง at 8,400.00.
3. `GET /api/inventory/items?q=gin` → `quantityOnHand "5880000.000"`, `averageCost "0.0014"` (expected `8400.000`, `1.0000`).

## 3. Evidence
BRIEF-107 handoff *Run proof* (steps 3–5, raw output) · screenshots `RP-send-sheet-live.png` ("(8400 ขวด)"), `RP-receive-live.png` ("ลัง = 8400 ขวด", "Gin +8400 ขวด").

## 4. Root cause
- Stored meaning = base units per purchase unit: `docs/schema.sql:358` (P8); the stock editor converts typed containers to base units before saving (`app/frontend/src/app/pos/stock/_lib/draft.ts:69, :119-123`); stock e2e stores `4200` for "6 ขวด × 700" (`app/backend/test/inventory-items.e2e-spec.ts:47, :98`).
- Purchasing meaning = containers: `docs/features/purchasing/design.md:29` (X3) and `ui.md:97`; implemented in `app/backend/src/modules/purchasing/domain/receipt-math.ts:59-80` (`qty × upp × container_size`) and `application/po-message.ts:38-39` (`qty × upp` shown as containers); repeated by the BRIEF-107 web helpers (`_lib/money.ts:32-37` prefill, `_lib/receipt-copy.ts:19`, `ReceiveLineCard.tsx:28`, `PoLineRow.tsx:19`).
- Only items **with a container** are affected; without a container both readings give base units.
- The value is stored once (`inventory_item`); results that carry the error: `stock_receipt_line.qty_base_units` / `unit_cost_base`, `inventory_transaction` purchase rows, `inventory_item.quantity_on_hand` / `average_cost`.

## 5. Fix options
- **A (chosen by Field, in session, 2026-12-12 12:09 "go A"):** `units_per_purchase` = base units everywhere. Purchasing stops multiplying by `container_size`; containers per purchase unit for display = `units_per_purchase ÷ container_size`. Code only, no migration; `schema.sql` stays true. DR-054.
- **B:** `units_per_purchase` = containers. Change the stock editor and the schema comment, and migrate existing rows (÷ `container_size`) — a migration on existing rows (hard flag) and a changed stock API meaning.
