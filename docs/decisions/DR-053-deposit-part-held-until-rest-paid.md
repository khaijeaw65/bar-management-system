# DR-053 — Checkout with a deposit smaller than the bill: hold the deposit part until the rest is paid (amends DR-039 step 4)

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork (planning BRIEF-109) · 2026-12-12 |
| **Brief / Feature** | BRIEF-109 / `docs/features/events-reservations/design.md` P3 · DR-039 |
| **Category** | Sensitive (payment behaviour) · Brief deviation (DR-039 wording) |

## Context
DR-039 step 4 makes the deposit a **completed** part 1 of the checkout attempt at once; when the deposit is smaller than the bill, part 2 is a normal pending payment for the rest. Its *Failure & cleanup* line says: "the guest cancels part 2 → the completed deposit part stays and still covers its orders".

In the built bill code an order counts as paid when **any completed** payment is linked to it through `payment_order` (`payment.typeorm-repository.ts` `COVERED_ORDERS`: `p.status = 'completed'`), and `remaining` is the total of the uncovered orders (`bill.service.ts` `snapshot`). The deposit part links every uncovered order (DR-039: "like any part"). So when part 2 is cancelled or its QR expires (15 min), every order is covered by the deposit part, `remaining` = ฿0, and the visit can be closed without the rest being paid (example: deposit ฿600, bill ฿2,450 → ฿1,850 never collected).

## Options

### Option A — Hold the deposit part until the rest is paid *(recommended)*
- **Pros / Cons:** `COVERED_ORDERS` and `remaining` stay as built and stay true; a cancelled / expired rest leaves the bill exactly as before checkout, so a retry just works / the deposit part needs a pending state and the cancel, expire, mark-paid and slip paths must act on the two parts together.
- **Under the hood:**
  1. Checkout, deposit `D` < uncovered total `R` → one attempt, `part_count 2`: part 1 = deposit part (`amount D`, `reservation_payment_id` set, `status 'pending'`, no QR, no expiry), part 2 = the rest (`R − D`, method from the request). Both link the uncovered orders. The deposit row stays `paid`.
  2. Part 2 completes (cash at once, or mark-paid, or slip verify) → in the same transaction part 1 becomes `completed` (`method` / `confirmed_via` copied from the deposit row, `paid_at` now) and the deposit row becomes `applied`.
  3. Part 2 cancelled (staff / guest) or expired → in the same transaction part 1 is `cancelled` with the same reason; the deposit stays `paid` and is applied again by the next checkout.
  4. Part 1 is never acted on directly: cancel / mark-paid / verify-slip on it → 409 `INVALID_STATE_TRANSITION`.
  - Deposit `D` ≥ `R` → unchanged from DR-039: one completed part (`amount R`) + `payment_refund` for `D − R` when `D > R`, deposit `applied`, one transaction.
  - **Transaction boundary:** each of steps 1, 2, 3 is one DB transaction (visit / payment rows locked, then the deposit row). Slip verification (EasySlip) stays outside, as today.
  - **Failure & cleanup:** any step fails → nothing written; the deposit stays `paid`.

### Option B — DR-039 as written *(familiar baseline)*
- **Pros / Cons:** no pending deposit part / a cancelled or expired rest leaves `remaining = ฿0` with the rest unpaid (the hole above).
- **Under the hood:** part 1 completed + deposit `applied` at checkout; part 2 pending; part 2 cancel / expiry touches only part 2.
  - **Transaction boundary:** checkout. **Failure & cleanup:** the unpaid rest is invisible to the bill; only a person noticing can recover it.

## Recommendation
Option A. It is the only option under which "remaining = orders not yet covered" stays correct after a cancelled or expired QR. The cost is pairing the two parts in the four existing pending-payment paths.

## If Approved — Locks
- `docs/features/events-reservations/design.md → Contracts P3`: "Deposit ≥ bill → one completed deposit part (+ `payment_refund` for the remainder). Deposit < bill → the deposit part is held `pending` beside the rest and completes or is cancelled with it in one transaction (DR-053); the deposit becomes `applied` only when the attempt completes."
- DR-039 step 4 bullet "Deposit < uncovered total" and the *Failure & cleanup* sentence "the completed deposit part stays and still covers its orders" → superseded by this DR.

---

## Decision — Field only
**Decision:** Approved: A
**Why:** a cancelled or expired QR for the rest must never leave the bill at ฿0.
**Date:** 2026-12-12 · recorded by Cowork on Field's explicit choice in session ("Hold the deposit part (Recommended)", BRIEF-109 triage)
**Committed:** BRIEF-109 seed `ee9852c` — Field confirmed in session, 2026-12-12
