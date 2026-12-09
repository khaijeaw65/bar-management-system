# DR-041 — One slip ledger, one reservation-payment table, bottle keep without levels

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork · 2026-12-10 (DB gap review of the rev 2 specs, for the thesis data dictionary) |
| **Brief / Feature** | `events-reservations` · `ticketing` · `payments` (built) · `bottle-keep` · `ml-insight` · amends DR-039 |
| **Category** | Data · Sensitive (payment) |

## Context
A review of every feature's P1 schema (2026-12-10) found four gaps:

1. **Whole-bar fee has nowhere to keep its payment evidence.** `reservation` carries only `fee_amount` / `fee_status`, but the approved endpoints `POST /reservations/:id/fee/qr|slip|record` need a QR payload, slip reference, paid time and who confirmed it. The deposit already has all of these in `reservation_deposit`.
2. **One slip can still pay twice across features.** `slip_trans_ref UNIQUE` lives separately on `payment`, `reservation_deposit` and `ticket_hold`. DR-039 checks payment + deposit; ticketing plans an app-level `slip-ref.guard` over three tables. An app-level read-then-write check across tables can race (two requests read "unused" at the same time), and the fee would add a fourth place. Fake / reused slips are the headline fraud this project fixes.
3. **Bottle keep P1 left a choice open:** drop `quantity_registered` / `remaining_quantity` or keep them unused.
4. **ML anomaly input is stale.** `ml-insight` R2 lists "cash over / short", but shift close rev 2 (2026-12-09) dropped the cash drawer (`counted_cash`, `expected_cash` removed).

## Options

### Option A — Shared slip ledger + `reservation_payment` with a `kind` *(recommended)*
- **Pros / Cons:** the database itself guarantees "one slip pays once" everywhere, now and for any future slip owner; deposit and fee share one QR / slip / record / refund / forfeit path / one new table (`used_slip`) and a rename of the not-yet-built `reservation_deposit`.
- **Under the hood (any slip confirmation — bill, deposit, fee, ticket hold):**
  1. EasySlip verify (external HTTP, outside any transaction) → `transRef`, amount, receiver.
  2. Owner's transaction: `INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id)` → primary-key violation → `409 SLIP_ALREADY_USED`.
  3. Same transaction: owner status → paid (`payment` completed · `reservation_payment` paid · `ticket_hold` paid + tickets issued).
  - **Transaction boundary:** steps 2–3 together; step 1 outside.
  - **Failure & cleanup:** transaction fails → no `used_slip` row, the guest can retry the same slip. A paid owner later refunded / cancelled → the `used_slip` row stays (a slip is spent once, forever).
- **Migration:** `used_slip` is created by the first brief that adds a second slip owner (deposit or ticket), back-filled from `payment.slip_trans_ref`; from then on `PaymentService.verifySlip()` also inserts into it. The built `payment.slip_trans_ref UNIQUE` stays unchanged.

### Option B — Keep per-table uniqueness + app guard, add `fee_*` evidence columns to `reservation` *[familiar baseline]*
- **Pros / Cons:** no new table / race window between tables; four places to keep in sync; `reservation` grows six payment columns that duplicate the deposit's.
- **Under the hood:** 1. read `payment`, `reservation_deposit`, `ticket_hold`, `reservation.fee_slip_trans_ref` for the ref → 2. none found → write the owner row. **Transaction boundary:** per owner table only. **Failure & cleanup:** two concurrent requests both pass step 1 → the same slip is accepted twice; nothing cleans it up.

## Recommendation
Option A. The slip check is the project's main anti-fraud promise, so it belongs in a database constraint, not in code that every new feature must remember to call. Bottle keep drops the level columns (DR-014: no level tracking). ML R2 swaps "cash over / short" for "hand-confirmed transfers left unticked at shift close" (`shift.manual_unchecked`), which shift close rev 2 already stores.

## If Approved — Locks
- `payments` → new table `used_slip (slip_trans_ref VARCHAR(100) PRIMARY KEY, owner_type 'payment'|'reservation_payment'|'ticket_hold', owner_id UUID, used_at TIMESTAMPTZ NOT NULL DEFAULT NOW())`, append-only; inserted in the owner's transaction. INV-06 = "a slip is spent once across bills, reservation payments and ticket holds".
- `events-reservations` → `reservation_deposit` becomes `reservation_payment (… kind 'deposit'|'fee' …)`, `UNIQUE (reservation_id, kind)`, `applied` only for `kind = 'deposit'`; `reservation` drops `fee_amount`, `fee_status`; `payment.reservation_deposit_id` → `payment.reservation_payment_id` (deposit rows only). DR-039 flow unchanged otherwise.
- `ticketing` → `ticket_hold.slip_trans_ref` without its own UNIQUE; `slip-ref.guard` replaced by the `used_slip` insert (I-3).
- `bottle-keep` P1 → drop `quantity_registered`, `remaining_quantity`; keep `remaining_note` (free text).
- `ml-insight` R2 → "cash over / short" replaced by unticked hand-confirmed transfers per shift.

---

## Decision — Field only
**Decision:** Approved: A — all five locks above.
**Why:** one slip pays once is enforced by the database for every feature; the fee gets the same evidence as the deposit; no level tracking for bottle keep.
**Date:** 2026-12-10 · recorded by Cowork on Field's explicit instruction in session ("ok 1-3 และ approve แก้เอกสารให้ด้วยเลย")
