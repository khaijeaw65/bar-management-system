# Events + reservations — design

> Spec-Anchored technical design (`docs/features/events-reservations/design.md`). Shared across all briefs for this feature; each brief updates this file in its own PR.
> Drafted 2026-11-15 (Cowork). **P1–P4 rev 2 approved by Field in session, 2026-12-09; deposit = DR-039 A; `reservation_payment` + `used_slip` = DR-041 A (2026-12-10)** — briefs may cite *Contracts* and *Code map*.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed — P1–P4 rev 2 approved, DR-039 A approved (Field, in session, 2026-12-09) · DR-041 A (Field, in session, 2026-12-10) |
| **Requirements** | [requirements.md](requirements.md) · **UI** not yet — CD in the design plan |
| **Changed by** | DR-031 (#6) · DR-039 · DR-041 |

## As-is

- None — new feature. No event / reservation tables in `docs/schema.sql`.
- Seats and visits exist: `table_seat` (`docs/schema.sql:54`), `visit` with `guest_label`, `opened_by`, `opened_via` (`:95-109`); opening a seat = `POST /visits` (`app/backend/src/modules/venue/infrastructure/http/visits.controller.ts`).
- Amount-locked PromptPay + slip verify already exist for bills (`PaymentService.create()` / `verifySlip()`, `payment.service.ts:71, :119`) — tied to a visit today.
- Promo items (type ② nights) = DR-010 menu items.
- Public pages: guest pages live under `app/frontend/src/app/customer/` behind the guest session (DR-028); no public, session-less page yet.

## Decisions

| Decision | Why | Instead of | Source |
|---|---|---|---|
| Event types ① ticketed · ② live / DJ · ③ private (from a confirmed whole-bar booking) | Real bar nights | one type | Topic 5 |
| Form-based CMS + fixed template public page, no login | Cheap, safe | page builder | Topic 5 C1, V2 |
| Table bookings any day, by staff or guest request; release time; **no auto-release**; no minimum spend | Bars use release times; staff check with the guest | auto-release | Topic 5 · Field, in session, 2026-12-09 (E1) |
| **Deposit optional per booking** — staff decide at confirm; guest requests pre-fill the venue default per head | Friends book free, outside guests pay | no deposit (DR-031) | Field, in session, 2026-12-09 (M1, advisor) — DR-039 |
| **Deposit applied at checkout as a completed part of the attempt** (DR-039 A) | Keeps "every payment has a visit" and "remaining = uncovered orders" | visit-less payment | DR-039 |
| Guest requests are only requests: staff / owner confirm; a pending request blocks nothing; only a **confirmed** whole-bar booking blocks | Bookings always need a human check | instant booking | Field, in session, 2026-12-09 (E1) |
| Whole-bar fee: amount-locked PromptPay + slip; separate revenue (other income), not deducted | Rents the night | minimum spend | Topic 5 F1 · Field, in session, 2026-12-09 (M3) |
| Deposit and whole-bar fee share one table `reservation_payment` (`kind`) | One QR / slip / record / refund path; the fee needs the same evidence as the deposit | `fee_*` columns on `reservation` | DR-041 |
| Warnings are timers on the POS from the loaded bookings list — no server job | The POS is open all night; no worker dependency | BullMQ delayed jobs | Field, in session, 2026-12-09 (E3) |
| Event report baseline = average of the last 4 same weekdays without an event, same time window | Fixed, repeatable number | free comparison | Field, in session, 2026-12-09 (E4) |
| Event attribution = business date + event time window; orders are not tagged | No extra step for staff | tag orders | DR-031 locks |
| **Kind vs category (R19):** `kind` = fixed system enum (`ticketed` · `open` · `private`) drives behaviour; `event_category` = owner-editable label list | Owners name nights their own way; behaviour must stay predictable | editable types that change behaviour | Field, in session, 2026-12-10 (CD-20/21 review) |
| **Public page = one-page venue site, photos, no promotions (R18, R21):** cover, event posters, gallery (≤ 8, `StorageService`, DR-020); no promotions and no public drink menu (alcohol advertising law, ABCA s.32 / 2025 amendment) | An outside guest decides from pictures, events and how to get there; drink promotions would be alcohol advertising | promotions strip / public menu | Field, in session, 2026-12-10 (CD-20/21 review) |
| **Whole-bar calendar months (R20):** month navigation up to `booking_horizon_months` (default 6) | Parties are booked weeks ahead, often next month | current month only | Field, in session, 2026-12-10 (CD-20/21 review) |
| No per-guest no-show count; guest phone deleted 30 days after the booking date | Privacy / PDPA | keep history | Topic 5 Privacy · Field, in session, 2026-12-09 |

## Assumed (external / runtime only)

| Assumption | Who verifies | When |
|---|---|---|
| Cloudflare Turnstile site / secret keys available for the public request form (DR-034) | executor | guest-request brief run proof |

## Flow

```mermaid
sequenceDiagram
    autonumber
    box Client
        participant G as Guest (public page)
        participant POS as POS
    end
    box Our backend
        participant API as api (ReservationService)
        participant PAY as PaymentService (port)
        participant V as VisitService
        participant DB as Postgres
    end
    G->>API: POST /public/reservation-requests (Turnstile token, consent)
    API->>DB: reservation(status requested)
    POS->>API: POST /reservations/:id/confirm {seats, depositAmount?}
    API->>DB: lock the night's whole-bar row · overlap check (I-1) · status booked · reservation_payment(kind deposit, pending)
    POS->>API: POST /reservations/:id/deposit/qr → amount-locked QR · POST …/deposit/slip or …/deposit/record
    API->>DB: used_slip insert + reservation_payment.status = paid (one transaction, DR-041)
    POS->>API: POST /reservations/:id/arrive
    Note over API,DB: one transaction
    API->>V: open visit(seat, guestLabel = name, headcount)
    API->>DB: reservation.status = arrived, visit_id
    POS->>PAY: checkout on the visit
    PAY->>DB: completed deposit part + payment_order (+ payment_refund if deposit > bill) — DR-039
```

Transaction boundaries: confirm (3–4) · arrive (8–10) · deposit application inside the checkout transaction (12, DR-039). Slip verify / QR are outside transactions.

## Contracts (approved — P1–P4 rev 2, Field, in session, 2026-12-09)

- **P1 schema** (`trg_<table>_updated_at` on mutable tables, DR-023):
  - `event (id, kind 'ticketed'|'open'|'private', category_id NULL, title, poster_key NULL, description, starts_at, ends_at, performer NULL, performer_fee NUMERIC(12,2) NULL, ticket_price NULL, capacity NULL, early_bird_price NULL, early_bird_until NULL, status 'draft'|'published'|'cancelled', reservation_id NULL, audit columns)` — `reservation_id` set for ③ private.
  - `venue_profile` (single row: name, tagline, about_text, cover_photo_key NULL, address, map_url, phone NULL, line_oa_url NULL, email NULL, socials JSONB, hours JSONB (per weekday: open, close, closed), getting_here_note NULL, privacy_notice TEXT) + `venue_photo (id, photo_key, sort_order)` ≤ 8 · `event_category (id, name, sort_order, is_active)` seeded Live · DJ · ธีมไนท์ · ดูบอล · `venue` settings + `booking_show_before_min INT DEFAULT 60`, `deposit_per_head NUMERIC(12,2) NULL`, `booking_horizon_months INT DEFAULT 6`.
  - `reservation (id, scope 'seats'|'whole_bar', source 'staff'|'guest', starts_at, release_at NULL, ends_at NULL (whole bar), guest_name, guest_phone NULL, headcount, note NULL, consent_at NULL, status 'requested'|'booked'|'arrived'|'released'|'cancelled'|'declined', visit_id NULL, phone_purge_at NULL, audit columns)` + `reservation_seat (reservation_id, table_seat_id)`.
  - `reservation_payment (id, reservation_id, kind 'deposit'|'fee', amount NUMERIC(12,2), method 'promptpay'|'cash', status 'pending'|'paid'|'applied'|'refunded'|'forfeited', qr_payload NULL, slip_trans_ref NULL, confirmed_via, paid_at NULL, resolved_by NULL, resolved_note NULL, audit columns)` + `UNIQUE (reservation_id, kind)` + `CHECK (status <> 'applied' OR kind = 'deposit')` — DR-039, DR-041 (was `reservation_deposit`; the fee lives here too). Slip spent once via `used_slip` (owned by `payments`, DR-041).
  - `payment` + `reservation_payment_id UUID NULL` (deposit rows only) · new `payment_refund (id, payment_id, amount, method 'transfer'|'cash', note, created_by, created_at)` — DR-039.
- **P2 endpoints:**
  - Events (`event:manage`): `GET/POST/PATCH /events` · `POST /events/:id/publish` · `GET /events/:id/report` · `GET/PUT /venue-profile` · `POST/DELETE /venue-profile/photos` · `GET/POST/PATCH /event-categories`
  - Public (no auth, rate-limited, cached reads): `GET /public/venue` · `GET /public/events` · `GET /public/whole-bar-availability?month` (≤ horizon) · `POST /public/reservation-requests` (Turnstile + consent; scope seats or whole bar)
  - Reservations (`reservation:write`): `GET/POST/PATCH /reservations` · `POST /reservations/:id/{confirm|decline|arrive|extend|cancel}` · deposit: `POST /reservations/:id/deposit/qr` · `POST …/deposit/slip` · `POST …/deposit/record`
  - Owner actions (`event:manage`): confirm a whole-bar request with fee + deposit · `POST /reservations/:id/fee/qr|slip|record` · `POST /reservations/:id/deposit/refund|forfeit` · `POST /reservations/:id/fee/refund|forfeit`
  - Errors: `RESERVATION_CONFLICT 409` (overlap with a confirmed whole-bar booking) · `RESERVATION_NOT_OPEN 409` · `DEPOSIT_ALREADY_APPLIED 409` · `SLIP_ALREADY_USED 409` (existing code) · `BOT_CHECK_FAILED` 403` · `VALIDATION_ERROR 400`
- **P3 payments (DR-039):** checkout applies an unapplied paid deposit as a completed part; refund of the remainder written to `payment_refund`.
- **P4 permissions:** `event:manage` (Owner, Manager) · `reservation:write` (Staff, Manager, Owner).
- **Jobs:** one daily purge of `guest_phone` where `phone_purge_at < now()` (I-3) — runs on `worker` (or inside `api` behind the DR-033 flag).

### Contract additions — CD-20/21 spec answers (Field, in session, 2026-12-10)
- Staff (`reservation:write`) may cancel a booking with a paid deposit; the deposit stays `paid` until an owner refunds or forfeits (PS1).
- Remainder refund at checkout is recorded by the cashier (`reservation:write`); method + note required; written to `payment_refund` inside checkout (DR-039) (PS2).
- Public request rate limit → 429 `RATE_LIMITED` + `Retry-After`; copy "ส่งคำขอบ่อยเกินไป" (PS3).
- Ticketed event on a night with a confirmed whole-bar booking → `RESERVATION_CONFLICT` 409 on save / publish, checked again at ticket purchase (PS4).
- Guest table request for a date with a confirmed whole bar → rejected at submit, `RESERVATION_CONFLICT` 409 (PS5).
- Confirming a whole bar when table bookings exist that night: the confirm call returns 409 `RESERVATION_CONFLICT` with `overlapping[]`; the dialog lists them and the owner cancels or moves each, then confirms. No state ever breaks I-1 (PS6 — b-variant).
- `GET /reservations` rows include `depositStatus`, `depositAmount`, `source`, `seats[]` (labels), `releaseAt` (PS7).
- Performer fee counts as an expense on the event date while the event is published and not cancelled (`source = event`) (PS8).
- Public event cards may link to the ticketing page ("ซื้อตั๋ว"); R17 covers reservations and deposits only (PS9).
- `RESERVATION_NOT_OPEN` 409 carries `reason: 'beyond_horizon' | 'not_pending'` — public form: date past `booking_horizon_months` · POS: confirm / decline on a booking that is no longer pending; UI copy per reason (Field, in session, 2026-12-10).
- POS nav: rail item "การจอง" with sub-tabs [การจอง] [อีเวนต์] [ตรวจตั๋ว]; venue profile / public page settings under ตั้งค่า (reviewer R1).

## Code map

| File | Owns |
|---|---|
| `modules/events/application/event.service.ts` | events, CMS, report (E4 baseline) |
| `modules/events/application/reservation.service.ts` | bookings, requests, confirm, arrive, cancel |
| `modules/events/application/reservation-payment.service.ts` | deposit + fee (`reservation_payment.kind`) QR / slip / record / refund / forfeit |
| `modules/events/infrastructure/http/public.controller.ts` | session-less public endpoints + Turnstile check |
| `modules/events/infrastructure/queue/phone-purge.processor.ts` | daily phone purge (I-3) |
| `modules/payment/application/bill.service.ts` · checkout | apply deposit part (DR-039) |
| `app/frontend/src/app/(public)/events/**` | public page + request form |
| `app/frontend/src/app/pos/reservations/**` | bookings, requests, POS timers |

Packages: none (Turnstile is a server-side HTTPS check).

## Rules

- Public endpoints return no guest data and are rate-limited.
- A deposit (`reservation_payment.kind = 'deposit'`) becomes a `payment` only as a completed part of a checkout attempt on the booking's visit (DR-039). A fee is never applied to a bill.
- A slip is spent once across bills, reservation payments and ticket holds — `used_slip` primary key, inserted in the paying transaction (DR-041).

**Invariant enforcement**

| I | Enforced by |
|---|---|
| I-1 | overlap check in `ReservationService.confirm` inside one transaction with a row lock on the night's whole-bar booking — test: confirming a seat booking that overlaps a confirmed whole-bar booking → 409 `RESERVATION_CONFLICT` |
| I-2 | deposit status moves `paid → applied` in the checkout transaction; P&L reads only forfeits — test: a deposit covering a bill appears once in the shift summary and never as revenue |
| I-3 | daily purge job + `phone_purge_at` set at create — test: a request older than 30 days after its date has `guest_phone` NULL |

## Observability

Log `reservation.created/arrived/cancelled` (id, scope). Guest phone never logged.

## Open questions (proposals to approve)

| # | Proposal | Recommended | Blocks |
|---|---|---|---|
| P1 | Tables above (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P2 | Endpoints above (rev 2, incl. session-less public endpoints) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P3 | Deposit applied at checkout (DR-039 Option A) | approve DR-039 | **Approved** via DR-039 A — Field, in session, 2026-12-09 |
| P4 | Permissions `event:manage`, `reservation:write` | approve | **Approved** — Field, in session, 2026-12-09 |
| P5 | `reservation_payment` (deposit + fee) and the `used_slip` ledger | approve DR-041 | **Approved** via DR-041 A — Field, in session, 2026-12-10 |

## Not applicable

Payment on the public page (later) · zones (rejected).
