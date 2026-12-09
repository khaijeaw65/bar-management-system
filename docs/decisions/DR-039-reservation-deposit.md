# DR-039 — Reservation deposit: optional per booking, taken off the bill at checkout, remainder refunded

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Field via Cowork · 2026-12-09 (advisor feedback) |
| **Brief / Feature** | `docs/features/events-reservations/` (R4, R10, R15, I-2) · touches `payments` (built) · `expenses-pnl` (other income) · amends DR-031 |
| **Category** | Sensitive (payment) · Data (change to the built `payment` table) |

> **Amended by DR-041 (2026-12-10):** `reservation_deposit` → `reservation_payment` (`kind 'deposit'|'fee'`), `payment.reservation_deposit_id` → `reservation_payment_id`, slip uniqueness → the `used_slip` ledger. The deposit flow below is otherwise unchanged.

## Context
DR-031 locked table bookings as "no deposit" (interview, 2026-11-08). An advisor has now asked for an optional deposit. The bill is reduced by the deposit: if the bill is higher the guest pays the rest, and if it is lower the remainder is refunded. The owner also confirmed how bars work in practice: friends of the owner book without a deposit, and outside guests pay one.
How the bill works today (`app/backend/src/modules/payment/application/bill.service.ts:16-47`): every `payment` belongs to a `visit` (`docs/schema.sql:455`, `visit_id NOT NULL`). `remaining` is the total of orders **not yet linked** to a payment through `payment_order`. It is not "total − paid". A checkout is one *attempt* with parts (`attempt_id`, `part_no`, `part_count`). Reused slips are rejected by `payment.slip_trans_ref UNIQUE`. A deposit is paid **before a visit exists**, so it cannot be a `payment` row at that point.

## Options

### Option A — Deposit held on the booking, applied as a part of the checkout attempt *(recommended)*
- **Pros / Cons:** the built payment rules stay true: every payment has a visit, and `remaining` is still "orders not yet covered" / adds one table (`reservation_deposit`), one nullable column on `payment` and one table for partial refunds; the checkout must create one extra part.
- **Under the hood:**
  1. Staff confirm a booking with a deposit → `reservation_deposit (status 'pending')`. Staff then either show an amount-locked PromptPay QR (same payload builder as bills) or record "received" by hand (`method` โอน / เงินสด).
  2. Slip verify (same EasySlip path) → `reservation_deposit.status = 'paid'`. Its `slip_trans_ref` is checked against **both** `reservation_deposit` and `payment`, so one slip can never pay twice.
  3. "ลูกค้ามาแล้ว" → visit opened, `reservation.visit_id` set. The deposit stays on the booking.
  4. Checkout on that visit → `BillService` reports an unapplied paid deposit → the checkout attempt gets a **completed part 1** (`payment` row: `amount = min(deposit, uncovered total)`, `method` / `confirmed_via` copied from the deposit, `reservation_deposit_id` set) linked to the uncovered orders through `payment_order`, like any part.
     - Deposit ≥ uncovered total → the attempt is complete with that one part; the remainder `deposit − total` is written to `payment_refund` (amount, method, note, by, at) and the deposit becomes `applied`.
     - Deposit < uncovered total → part 2 is a normal pending payment (QR / cash) for the rest; the deposit becomes `applied`.
  5. Cancel / no-show → owner chooses `refunded` (recorded) or `forfeited` (P&L "รายได้อื่น").
  - **Transaction boundary:** step 4 — the deposit part, its `payment_order` rows, the optional `payment_refund` and the deposit status change are one DB transaction. The QR payload and slip check (external HTTP) run outside any transaction (backend rule).
  - **Failure & cleanup:** step 4 fails → nothing is written, the deposit stays `paid`, checkout can retry (`clientKey` on the attempt). The guest cancels part 2 → the existing cancel path; the completed deposit part stays and still covers its orders. A booking is cancelled after arrival → not allowed once the deposit is `applied` (409).

### Option B — Deposit is a `payment` without a visit *(not recommended)*
- **Pros / Cons:** no new deposit table / `payment.visit_id` becomes nullable, so every visit-based query, guard and report (`listByVisit`, `pendingVisitIds`, shift summary, reports) needs a null check. It breaks a rule the built code relies on.
- **Under the hood:** 1. booking → `payment (visit_id NULL, reservation_id)` → 2. arrival → set `visit_id` → 3. checkout counts it as paid. **Transaction boundary:** arrival update. **Failure & cleanup:** a no-show leaves a completed visit-less payment that every report must filter out.

### Option C — No deposit *(familiar baseline, DR-031 as is)*
- **Pros / Cons:** nothing to build / does not match the advisor request or how outside guests book.

## Recommendation
Option A. A deposit is "money held for a booking", and it becomes a normal payment part only when there is a bill to put it on. All the built payment rules keep working: a payment has a visit, `remaining` means orders not yet covered, and one slip pays once. The cost is one table (`reservation_deposit`), one nullable column (`payment.reservation_deposit_id`, no backfill, existing rows stay NULL) and one table (`payment_refund`). The checkout gets one new branch, so the deposit brief carries the money hard flag on its own.

## If Approved — Locks
- `docs/features/events-reservations/design.md → Rules`: "A deposit becomes a `payment` only as a completed part of a checkout attempt on the booking's visit; until then it lives in `reservation_deposit`. Slip references are unique across `payment` and `reservation_deposit`."
- Invariant `events-reservations` I-2 (deposit counted once) → `INVARIANTS.md` row once the design names its test.
- DR-031 "table bookings: no deposit" → superseded by this DR (deposit optional per booking).
- `expenses-pnl` R3: forfeited deposits and whole-bar fees are "รายได้อื่น" (other income).

---

## Decision — Field only
**Decision:** Approved: A — deposit held in `reservation_deposit`, applied as a completed part of the checkout attempt; remainder refunded via `payment_refund`.
**Why:** keeps every built payment rule (payment has a visit, remaining = uncovered orders, one slip pays once) while meeting the advisor request.
**Date:** 2026-12-09 · recorded by Cowork on Field's explicit instruction in session ("Dr-036 -> A" — raised as DR-036, renumbered to DR-039 on 2026-12-09 after a number clash with main)
