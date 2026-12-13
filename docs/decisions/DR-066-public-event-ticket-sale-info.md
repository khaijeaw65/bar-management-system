# DR-066 — Show ticket price, early bird, caps and seats left on the public event list (for the buy page)

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork (planning session) · 2026-12-13 |
| **Brief / Feature** | `docs/features/ticketing/design.md` · BRIEF-140 Q6 (answered: "add it, through a DR" — Field, in session, 2026-12-13) · built by BRIEF-141 · read by BRIEF-146 |
| **Category** | Flow/Architecture (shared contract change: `PublicEventSchema`) |

## Context
The guest buy page (ticketing T⑤, `ui.md` board *buy + pay*, state buy·1) shows the ticket price, the early-bird price and its end, and the caps written under the quantity stepper ("6 ต่อครั้ง · 10 ต่อเบอร์") **before** the guest asks for a hold. The few-left and sold-out states (buy·6, buy·7) also show how many seats are left. None of the approved public endpoints returns these values: `GET /public/events` (events E①, `PublicEventSchema`, `app/packages/contracts/src/schemas/events.ts:200-210`) carries title, times, poster and performer only, and the ticketing P2 endpoints are writes (hold, slip) plus the e-ticket read. A field on a shared public contract is a Guard trigger, so the shape and the endpoint are decided here.

## Options

### Option A — Add the sale fields to `GET /public/events` *(familiar baseline: the endpoint the public page already calls)*
- **Pros / Cons:** one call the public site already makes (W2's event cards and the buy page read the same row); no new route, no new rate-limit rule / the list is cached for 60 s (`public.controller.ts:20`, `Cache-Control: public, max-age=60`), so `available` can be up to a minute old — the hold answer `SOLD_OUT { available }` (PS6) corrects the stepper when it is.
- **Under the hood:**
  1. Browser → `GET /public/events` (existing guard: 120 GETs per IP per minute).
  2. `PublicEventsService.events()` → the list query gains `ticket_price`, `early_bird_price`, `early_bird_until`, `max_per_order`, `max_per_phone`, and `available` = `capacity − tickets sold − seats in unexpired holds` (the BRIEF-140 count SQL, folded into the list query as a lateral subquery).
  3. Each `PublicEventSchema` row gains `sale: { price, earlyBirdPrice, earlyBirdUntil, maxPerOrder, maxPerPhone, available } | null` — `null` for open events and for ticketed events without price or capacity (not on sale, BRIEF-141 P-3.1).
  - **Transaction boundary:** a read with no transaction and no lock; the hold write (BRIEF-141) is still the only place seats are reserved.
  - **Failure & cleanup:** read-only — a failure leaves nothing behind; a stale `available` is fixed by the next read or by the hold's `SOLD_OUT` answer.

### Option B — A new uncached endpoint `GET /public/events/:id/tickets`
- **Pros / Cons:** `available` is live on every page load / a new public route, a new contract and its own openapi entry; the buy page makes two calls (event + sale); the price is not on the event cards without a third change.
- **Under the hood:**
  1. Browser → `GET /public/events/:id/tickets` (`PublicRateLimitGuard`, `Cache-Control: no-store`).
  2. New service method reads the event (published, ticketed, not ended) and the BRIEF-140 counts.
  3. Returns `{ price, earlyBirdPrice, earlyBirdUntil, maxPerOrder, maxPerPhone, available }` or 404.
  - **Transaction boundary:** a read, no transaction.
  - **Failure & cleanup:** read-only; nothing left behind.

## Recommendation
**Option A.** The values the buy page needs are fixed per event except `available`, and the design already treats the hold as the real seat check (PS6 caps the stepper from the `SOLD_OUT` answer), so a 60-second-old count costs at most one extra tap. It keeps one public read for both the event cards and the buy page and adds no route. Cost: `test/events-public.e2e-spec.ts:126` asserts the exact list body with `toEqual`, so BRIEF-141 needs a locked-e2e change (`Approved-by: Field (e2e-change)`) to add `sale` to its expected rows.

## If Approved — Locks
- `docs/features/ticketing/design.md` → *Contract additions*: "`GET /public/events` rows carry `sale: { price, earlyBirdPrice, earlyBirdUntil, maxPerOrder, maxPerPhone, available } | null` (DR-066); `available` may be up to 60 s old — the hold is the seat check (PS6)."
- `docs/features/events-reservations/design.md:88` (the *Public* GET line) gains "(+ ticket `sale` per DR-066)".
- Grep for the term being changed (`PublicEventSchema`, `/public/events`) in protected docs: `docs/features/events-reservations/design.md:88` (above) · `docs/features/ticketing/design.md:79` (P2 Public line — unchanged: it lists ticketing's own routes) · no hit in `CLAUDE.md`, `AGENTS.md` or `docs/rules/**`.

---

## Decision — Field only
**Decision:** Approved: A — built inside BRIEF-141 (not a separate brief). Recorded by Cowork from Field's explicit answer in session.
**Why:** one public read for event cards and the buy page; the hold stays the seat check (PS6). Field chose "Approve A inside BRIEF-141" over a separate small brief.
**Date:** 2026-12-13
