# DR-054 — `units_per_purchase` means base units per purchase unit, in purchasing too

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork · 2026-12-12 (from DEFECT-018, found in the BRIEF-107 run proof) |
| **Brief / Feature** | `docs/features/purchasing/design.md` X3 · fix brief BRIEF-110 · DEFECT-018 |
| **Category** | Data |

## Context
`inventory_item.units_per_purchase` is stored by the stock editor as **base units per purchase unit** (`schema.sql:358`, P8 — "1 ลัง = 12 ขวด" of 700 ml is saved as `8400`). Purchasing (design X3, BRIEF-098 receive, the PO message, BRIEF-107 web) reads the same column as **containers** and multiplies by `container_size` again, so a container item received in purchase units lands ×`container_size` too high (1 ลัง Gin → 5,880,000 ml). One column, two readings; it needs one meaning.

## Options

### Option A — Base units everywhere; purchasing reads it as stored *[familiar baseline]*
- **Pros / Cons:** matches the locked schema and every stored row; no migration; the stock API keeps its meaning / purchasing code, the PO line contract (one additive field) and BRIEF-107 helpers change.
- **Under the hood:**
  1. Receive: `qty_base = qty_purchase × (units_per_purchase ?? 1)` when the item has a purchase unit; without one, `qty_base = qty_purchase × (container_size ?? 1)` (a purchase "unit" is then the container, or the base unit with no container) — unchanged for items without a purchase unit.
  2. `unit_cost_base = line_total ÷ qty_base` (unchanged formula).
  3. Display (PO message, web "=", meta, effect line): containers per purchase unit = `units_per_purchase ÷ container_size` (no container → base units).
  - **Transaction boundary:** unchanged — the receive transaction is the same; only the arithmetic inside `computeQtyBaseUnits` changes.
  - **Failure & cleanup:** no stored data changes. Receipts already recorded under the old reading (demo / test data only) stay wrong until cancelled and received again.

### Option B — Containers everywhere; change the stock side
- **Pros / Cons:** the stored number reads like the owner's words ("12") / migration on existing rows (hard flag), schema comment change, stock editor and stock API meaning change, contradicts the approved P8.
- **Under the hood:**
  1. Migration: `UPDATE inventory_item SET units_per_purchase = units_per_purchase / container_size WHERE container_size IS NOT NULL AND units_per_purchase IS NOT NULL`, with a `down` that multiplies back.
  2. Stock editor saves containers; stock e2e fixtures change.
  - **Transaction boundary:** the migration runs in its own transaction.
  - **Failure & cleanup:** a failed migration rolls back; rounding on `÷` must be exact or `down` is lossy.

## Recommendation
Option A. The stored data and the locked schema already agree; only one reader disagrees, so fix the reader. No migration, no data risk, and the change is confined to purchasing (backend 2 files + an additive `containerSize` on the PO line response, web helpers from BRIEF-107).

## If Approved — Locks
- `docs/features/purchasing/design.md` X3 row (`:29`) → "`qty_base = qty_purchase × units_per_purchase` (base units per purchase unit, as stored — `schema.sql:358`); no purchase unit → `qty_purchase × (container_size, or 1)`; shown in containers as `units_per_purchase ÷ container_size`" (done in the planning session with this DR).
- `docs/features/purchasing/ui.md:97` — same formula (done with this DR).
- Grep of protected docs for the replaced wording (DOC-7): only those two lines; `CLAUDE.md`, `AGENTS.md`, `docs/rules/**` do not mention it. Historical briefs (BRIEF-098, BRIEF-107) are not edited.

---

## Decision — Field only
**Decision:** Approved: A — recorded by Cowork from Field's explicit statement in session, 2026-12-12 12:09 ("go A"). The commit that carries this file needs `Approved-by: Field (decision)`.
