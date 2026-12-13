# Events + reservations — design

> Spec-Anchored technical design (`docs/features/events-reservations/design.md`). Shared across all briefs for this feature; each brief updates this file in its own PR.
> Drafted 2026-11-15 (Cowork). **P1–P4 rev 2 approved by Field in session, 2026-12-09; deposit = DR-039 A; `reservation_payment` + `used_slip` = DR-041 A (2026-12-10)** — briefs may cite *Contracts* and *Code map*.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed — P1–P4 rev 2 approved, DR-039 A approved (Field, in session, 2026-12-09) · DR-041 A (Field, in session, 2026-12-10) · DR-053 A (Field, in session, 2026-12-12) |
| **Requirements** | [requirements.md](requirements.md) · **UI** not yet — CD in the design plan |
| **Changed by** | DR-031 (#6) · DR-039 · DR-041 · DR-053 · BRIEF-089 · 093 · 100 · 101 · 103 · 105 · 109 |

## As-is

Backend built (E①–E⑧, merged 2026-12-11 → 12); screens: W1–W8 built (W1 BRIEF-111, 112 · W2 + W3 BRIEF-150 · W4 BRIEF-116 · W5 BRIEF-129 · W6 BRIEF-136 · W7 BRIEF-137 · W8 BRIEF-115).
- Schema: every §13 table, `payment.reservation_payment_id`, `payment_refund`, the 3 `venue` booking columns (`1764100000000-EventsCore.ts`, BRIEF-093); `used_slip` with back-fill (BRIEF-089).
- Events CMS, categories, venue profile + photos, `GET /public/*` (BRIEF-093) · staff bookings, whole bar by the owner, arrive (BRIEF-100) · public requests with Turnstile, rate limits, daily phone purge (BRIEF-101) · confirm / decline (BRIEF-103) · deposit + fee QR / slip / record / refund / forfeit (BRIEF-105) · checkout applies the deposit + event report (BRIEF-109).
- Payments reach the deposit through `IVisitDeposit` + a payments-owned SQL adapter (no module cycle; BRIEF-109 P-4) — moving `reservation_payment` into a shared module is in `docs/BACKLOG.md`.
- Known gaps (BACKLOG): a `paid` deposit of an arrived booking whose visit closes without checkout has no refund route; a deposit paid after a full-bill checkout (pinned by BRIEF-109 AC 16).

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
| Cloudflare Turnstile site / secret keys available for the public request form (DR-040) | executor | guest-request brief run proof |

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

- **P1 schema** (`trg_<table>_updated_at` on mutable tables, DR-023). Exact DDL: `docs/schema.sql` §13 — synced to this list on 2026-12-11 (Field, in session): `venue_photo` soft delete (`deleted_at`, `deleted_by`, NEST-50), `event_category` unique active name + seed, `venue_profile` single row seeded by the migration from `venue.name`, `event.max_per_order` / `max_per_phone` created here for ticketing:
  - `event (id, kind 'ticketed'|'open'|'private', category_id NULL, title, poster_key NULL, description, starts_at, ends_at, performer NULL, performer_fee NUMERIC(12,2) NULL, ticket_price NULL, capacity NULL, early_bird_price NULL, early_bird_until NULL, status 'draft'|'published'|'cancelled', reservation_id NULL, audit columns)` — `reservation_id` set for ③ private.
  - `venue_profile` (single row: name, tagline, about_text, cover_photo_key NULL, address, map_url, phone NULL, line_oa_url NULL, email NULL, socials JSONB, hours JSONB (per weekday: open, close, closed), getting_here_note NULL, privacy_notice TEXT) + `venue_photo (id, photo_key, sort_order)` ≤ 8 · `event_category (id, name, sort_order, is_active)` seeded Live · DJ · ธีมไนท์ · ดูบอล · `venue` settings + `booking_show_before_min INT DEFAULT 60`, `deposit_per_head NUMERIC(12,2) NULL`, `booking_horizon_months INT DEFAULT 6`.
  - `reservation (id, scope 'seats'|'whole_bar', source 'staff'|'guest', starts_at, release_at NULL, ends_at NULL (whole bar), guest_name, guest_phone NULL, headcount, note NULL, consent_at NULL, status 'requested'|'booked'|'arrived'|'released'|'cancelled'|'declined', visit_id NULL, phone_purge_at NULL, audit columns)` + `reservation_seat (reservation_id, table_seat_id)`.
  - `reservation_payment (id, reservation_id, kind 'deposit'|'fee', amount NUMERIC(12,2), method 'promptpay'|'cash', status 'pending'|'paid'|'applied'|'refunded'|'forfeited', qr_payload NULL, slip_trans_ref NULL, confirmed_via, paid_at NULL, resolved_by NULL, resolved_note NULL, audit columns)` + `UNIQUE (reservation_id, kind)` + `CHECK (status <> 'applied' OR kind = 'deposit')` — DR-039, DR-041 (was `reservation_deposit`; the fee lives here too). Slip spent once via `used_slip` (owned by `payments`, DR-041).
  - `payment` + `reservation_payment_id UUID NULL` (deposit rows only) · new `payment_refund (id, payment_id, amount, method 'transfer'|'cash', note, created_by, created_at)` — DR-039.
- **P2 endpoints:**
  - Events (`event:manage`): `GET/POST/PATCH /events` · `POST /events/:id/publish` · `GET /events/:id/report` · `GET/PUT /venue-profile` · `POST/DELETE /venue-profile/photos` · `PUT /venue-profile/photos/order` (body `{ ids }` = every active photo exactly once; 400 on mismatch; returns the gallery in order — DR-055) · `GET/POST/PATCH /event-categories`
  - Public (no auth, rate-limited, cached reads): `GET /public/venue` · `GET /public/events` (+ ticket `sale` per DR-066) · `GET /public/whole-bar-availability?month` (≤ horizon) · `POST /public/reservation-requests` (Turnstile + consent; scope seats or whole bar)
  - Whole bar entered by the owner (`event:manage`, BRIEF-100): `POST /reservations/whole-bar` · `PATCH /reservations/whole-bar/:id` · `POST /reservations/whole-bar/:id/cancel` — also refused over a published ticketed event (Field, 2026-12-11)
  - Reservations (`reservation:write`): `GET/POST/PATCH /reservations` · `POST /reservations/:id/{confirm|decline|arrive|extend|cancel}` · deposit: `POST /reservations/:id/deposit/qr` · `POST …/deposit/slip` · `POST …/deposit/record`
  - Owner actions (`event:manage`): confirm a whole-bar request with fee + deposit · `POST /reservations/:id/fee/qr|slip|record` · `POST /reservations/:id/deposit/refund|forfeit` · `POST /reservations/:id/fee/refund|forfeit`
  - Errors: `RESERVATION_CONFLICT 409` (overlap with a confirmed whole-bar booking) · `RESERVATION_NOT_OPEN 409` · `DEPOSIT_ALREADY_APPLIED 409` · `SLIP_ALREADY_USED 409` (existing code) · `BOT_CHECK_FAILED` 403` · `VALIDATION_ERROR 400`
- **P3 payments (DR-039, DR-053):** deposit ≥ bill → one completed deposit part (+ `payment_refund` for the remainder). Deposit < bill → the deposit part is held `pending` beside the rest and completes or is cancelled with it in one transaction (DR-053); the deposit becomes `applied` only when the attempt completes.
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
- Performer fee counts as an expense on the business day of `starts_at` while the event is published and the fee is set; finance reads `event` live into its system category `ค่านักดนตรี (อีเวนต์)` and no `expense` row is written (PS8; expenses-pnl BRIEF-149 P-1).
- Public event cards may link to the ticketing page ("ซื้อตั๋ว"); R17 covers reservations and deposits only (PS9).
- `RESERVATION_NOT_OPEN` 409 carries `reason: 'beyond_horizon' | 'not_pending'` — public form: date past `booking_horizon_months` · POS: confirm / decline on a booking that is no longer pending; UI copy per reason (Field, in session, 2026-12-10).
- POS nav: rail item "การจอง" with sub-tabs [การจอง] [อีเวนต์] [ตรวจตั๋ว]; venue profile / public page settings under ตั้งค่า (reviewer R1).

### Contract additions — E① triage (Field, in session, 2026-12-11)
- **Public rate limit lands in E③.** The three public GETs ship in E① with `Cache-Control: public, max-age=60` and no limiter; E③ builds the Redis per-IP limiter (429 `RATE_LIMITED` + `Retry-After`, PS3) and applies it to every `/public/*` route, GETs included.
- **Uploads reuse the menu pattern (DR-020):** one `POST /venue-profile/image-upload-url` (`event:manage`) presigns a `tmp/` slot; the key is sent on save (`PUT /venue-profile` cover, `POST /venue-profile/photos` gallery, events `posterKey`) and copied out of `tmp/` server-side.
- **`venue_profile` row** is seeded by the E① migration from `venue.name`; `GET` always returns it, `PUT` only updates.
- `GET /venue` (`venue:read`) also returns `bookingShowBeforeMin` for the staff POS (DR-058); it is written only through `PUT /venue-profile`.
- `GET /venue` (`venue:read`) also returns `depositPerHead` for the staff confirm dialog (DR-063); it is written only through `PUT /venue-profile`.

## Code map

| File | Owns |
|---|---|
| `providers/database/migrations/1764100000000-EventsCore.ts` | P1 schema (all §13 tables, `payment_refund`, `payment.reservation_payment_id`, the 3 `venue` booking columns), P4 permission seed — E① |
| `modules/events/application/event.service.ts` | events create / PATCH / publish + PS4 whole-bar check (E①) |
| `modules/events/application/event-report.service.ts` · `event-report-math.ts` · `domain/ports/event-report.queries.port.ts` · `infrastructure/persistence/event-report.typeorm-queries.ts` · `events.controller.ts` (`GET /events/:id/report`) | event night report: revenue in the window, 8-week look-back for 4 normal same weekdays, performer fee, open bills (E4, PS8) — E⑧ (BRIEF-109 P-7) |
| `modules/events/application/event-category.service.ts` | event categories (R19) — E① |
| `modules/events/application/venue-profile.service.ts` | venue profile, gallery ≤ 8, upload URL (R18, R21) — E① · + gallery reorder (DR-055) |
| `modules/events/application/event-photo.service.ts` | `tmp/` → `venue/cover` · `venue/gallery` · `events/<id>` copy and cleanup (DR-020) — E① |
| `modules/events/application/public-events.service.ts` · `infrastructure/persistence/public-events.query.ts` | public venue / events / whole-bar availability reads, horizon (R20) — E① |
| `modules/venue/application/venue-settings.service.ts` | `updateBookingSettings()` / `bookingSettings()` — the `venue` booking columns (E① P-9) · `bookingShowBeforeMin` on `get()` (DR-058) · `depositPerHead` on `get()` (DR-063) |
| `packages/contracts/src/schemas/events.ts` | events DTOs, public shapes, `ReservationNotOpenData` — E① |
| `modules/events/application/reservation.service.ts` | seat bookings: list, create, PATCH, extend, cancel, arrive (either scope) — E② (BRIEF-100); requests, confirm (E③–E④) |
| `modules/events/application/whole-bar-reservation.service.ts` · `infrastructure/http/whole-bar-reservations.controller.ts` | owner whole bar: create, PATCH, cancel; refused over blocking bookings (`overlapping[]`) or a published ticketed event — E② (BRIEF-100) |
| `modules/events/application/reservation-confirm.service.ts` · `reservations.controller.ts` (`POST /reservations/:id/confirm`, `/decline`) | seat request → booked with seats, release time and a pending `deposit` row (> ฿0 only); decline of a seat or whole-bar request (status only) — E④ (BRIEF-103 P-1–P-3) |
| `whole-bar-reservation.service.ts` (`confirm`) · `whole-bar-reservations.controller.ts` (`POST /reservations/whole-bar/:id/confirm`) | owner confirms a whole-bar request: pending `fee` + `deposit` rows (> ฿0 only) and a `private` event; the same event is created, moved and cancelled with owner-entered whole bars — E④ (BRIEF-103 P-3, P-4) |
| `modules/events/domain/ports/reservation-payment.repository.port.ts` · `infrastructure/persistence/reservation-payment.entity.ts` · `reservation-payment.typeorm-repository.ts` | `reservation_payment` pending rows (E④); `findForPay`, `lockByReservationKind`, `save()` (E⑥); `reservation.sql.ts` joins `deposit` + `fee` rows into every reservation read (PS7, BRIEF-105 P-7) |
| `modules/events/infrastructure/http/reservations.controller.ts` | `reservation:write` routes — E② (BRIEF-100) |
| `modules/events/domain/ports/reservation-night-lock.port.ts` · `infrastructure/persistence/reservation-night-lock.typeorm.ts` | I-1 per-Bangkok-date advisory lock (BRIEF-100 P-6), shared with the PS4 check |
| `modules/events/infrastructure/persistence/reservation.typeorm-repository.ts` · `reservation.sql.ts` | reservation rows, seats, P-5 overlap reads — E② |
| `modules/events/infrastructure/venue/visit-opener.adapter.ts` → `modules/venue/application/visit.service.ts` `openReserved()` | arrive opens the visit in the caller's transaction, `SEAT_IN_USE` on a live seat (BRIEF-100 P-8) |
| `packages/contracts/src/schemas/reservations.ts` | reservation DTOs, `ReservationConflictData` — E② |
| `modules/events/application/reservation-payment.service.ts` · `reservation-slip.service.ts` · `reservation-slip-completer.ts` · `infrastructure/http/reservation-payments.controller.ts` · `domain/ports/promptpay-qr.port.ts` · `infrastructure/payment/promptpay-qr.adapter.ts` | deposit + fee (`reservation_payment.kind`) QR / slip (`ISlipLedger`, outside-tx EasySlip) / record / refund / forfeit — E⑥ (BRIEF-105) |
| `modules/events/infrastructure/http/public.controller.ts` · `public-rate-limit.guard.ts` · `application/public-rate-limit.ts` | session-less public GETs (cache header — E①) · 120 / IP / min, Redis fixed window, fails open (E③, BRIEF-101 P-5, P-6) |
| `modules/events/infrastructure/http/public-requests.controller.ts` · `application/reservation-request.service.ts` · `reservation-request-writer.ts` | `POST /public/reservation-requests`: IP limit → Turnstile → phone limit → transaction (night lock, horizon, confirmed whole bar) → `requested` row with `consent_at` — E③ (BRIEF-101) |
| `modules/events/domain/ports/turnstile-verifier.port.ts` · `infrastructure/turnstile/cloudflare-turnstile.verifier.ts` · `providers/config/turnstile/` | Cloudflare siteverify, 3 s timeout, fail closed (DR-040) — E③ |
| `modules/events/application/booking-horizon.ts` | horizon month math shared by the availability read and requests (BRIEF-101 P-4) |
| `modules/events/infrastructure/queue/phone-purge.processor.ts` · `phone-purge.scheduler.ts` · `application/phone-purge.service.ts` | daily phone purge (I-3): job scheduler `reservation-phone-purge` 04:00 Bangkok, batches of 500, `save()` — E③ (BRIEF-101 P-7) |
| `modules/payment/application/deposit-checkout.ts` · `payment.service.ts` · `payment-guard.ts` · `bill.service.ts` · `domain/ports/visit-deposit.port.ts` · `infrastructure/persistence/visit-deposit.typeorm-adapter.ts` | checkout applies the deposit: deposit ≥ bill → one completed part + `payment_refund`; deposit < bill → held deposit part paired with the rest (cancel / expire / mark-paid / slip move both); `deposit` on the visit detail; payments-owned port, raw SQL on `reservation_payment` (no `forwardRef`) — E⑦ (BRIEF-109 P-2–P-5, DR-039, DR-053) |
| `app/frontend/src/app/(public)/events/**` | public page + request forms, Turnstile widget `components/turnstile/**` — BRIEF-150 |
| `app/frontend/src/app/pos/reservations/**` | อีเวนต์ list, editor, categories — `events/**`, `lib/api/events.ts` (BRIEF-111) · event report `events/[id]/report` (BRIEF-115) · bookings, requests, POS timers (W4) · bookings list, dialogs, warnings — BRIEF-116 · requests, confirm / decline, whole-bar overlaps — BRIEF-129 · deposit / fee sheet, รอคืน / ริบ — BRIEF-136 |
| `app/frontend/src/app/pos/tables/_components/checkout/**` · `app/frontend/src/app/customer/pay/**` | checkout with a deposit, refund of the rest, guest `DEPOSIT_NEEDS_CASHIER` — BRIEF-137 |

Packages: none (Turnstile is a server-side HTTPS check).

## Rules

- Public endpoints return no guest data and are rate-limited.
- A deposit (`reservation_payment.kind = 'deposit'`) becomes a `payment` only as a completed part of a checkout attempt on the booking's visit (DR-039). A fee is never applied to a bill.
- A slip is spent once across bills, reservation payments and ticket holds — `used_slip` primary key, inserted in the paying transaction (DR-041).

**Invariant enforcement**

| I | Enforced by |
|---|---|
| I-1 | overlap check in every reservation write (create / PATCH / extend / confirm) and in the event PS4 check, inside one transaction holding `pg_advisory_xact_lock(hashtextextended('reservation-night:' || <date>, 0))` for every Bangkok date the window touches (BRIEF-100 P-6; a row lock cannot serialise when no whole-bar row exists yet) — test: a seat booking and an overlapping whole bar sent at once → one 201, one 409 `RESERVATION_CONFLICT` |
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

## Slices (approved — Field, in session, 2026-12-11)

One flow + one surface each; ≤ 1 hard flag unless Field accepted an oversize (E③, E⑤ — Field, in session, 2026-12-11). E① carries every events table to `main`, including `payment.reservation_payment_id` and `payment_refund`, so checkout (E⑦) keeps only the money flag. Owners: backend + back office / POS = KJ; public web pages = Metee (KJ when Metee is busy).

**Backend**

| # | Slice | Hard flag | Read list seeds | Depends on |
|---|---|---|---|---|
| E① | **Built — BRIEF-093 (merged).** CMS + `GET /public/*`: P1 migration (all tables, `venue` setting columns, `payment.reservation_payment_id`, `payment_refund`), P4 permission seed, events CRUD + publish (PS4 conflict check), categories, venue profile + photos (≤ 8, `StorageService`), `GET /public/venue · events · whole-bar-availability`, `contracts/events.ts` | migration (existing `venue` row + `payment` column) | R1 R3 R5 R18–R21 · Flow 1–2 · P1 all · P2 *Events*, *Public* GETs · PS4 PS9 · P4 · Rules (public returns no guest data) | stock ① (merged) |
| E② | **Built — BRIEF-100 (merged).** Staff bookings: list (PS7 fields), create / edit / extend / cancel, arrive → open visit (R10), I-1 overlap lock | concurrency/tx (I-1 · INV-08) | R4 R5 R8–R10 R12 · Flow 3, 8, 9 · P2 *Reservations* · flow steps 8–10 + transaction boundary · I-1 · PS1 | E① |
| E③ | **Built — BRIEF-101 (merged).** Guest request intake: `POST /public/reservation-requests` (Turnstile DR-040, Redis per-IP rate limit 429 on every `/public/*` route incl. E①'s GETs, consent, PS5, horizon `RESERVATION_NOT_OPEN beyond_horizon`) + daily phone purge job (I-3) | external integration + personal data — **accepted oversize** (Field, in session, 2026-12-11: DR-040 fail-closed check and the phone belong to the same form) | R13 R14 R16 R20 · Flow 4, 6 · PS3 PS5 · *Jobs* · I-3 · DR-040 *Locks* · Assumed (Turnstile keys) | E① |
| E④ | **Built — BRIEF-103 (merged).** Confirm / decline: seat requests (deposit pre-fill → pending `reservation_payment`), whole bar (owner sets fee + deposit, PS6 `overlapping[]`), `RESERVATION_NOT_OPEN not_pending` | concurrency/tx (I-1) | R5 R13 R14 · Flow 5, 7 · PS6 · flow steps 3–4 | E② E③ |
| E⑤ | **Built — BRIEF-089 (merged).** Slip ledger (DR-041): `used_slip` + back-fill from `payment.slip_trans_ref`, `PaymentService.verifySlip()` inserts in its transaction, INV-06 row — payments module; ticketing depends on it | migration on existing rows + money — **accepted oversize** (Field, in session, 2026-12-11: a split leaves new bill slips outside the ledger) | DR-041 Option A + *Locks* · payments design I-2 + "Planned (DR-041)" · INV-06 | — |
| E⑥ | **Built — BRIEF-105 (merged).** Deposit + fee: QR / slip / record / refund / forfeit for both kinds, cancel + no-show (R6, R15, PS1) | money | R6 R15 R17 · Flow 5, 7, 11 · P2 deposit / fee rows · Rules (slip once) · DR-039 | E④ E⑤ |
| E⑦ | **Built — BRIEF-109 (merged).** Checkout applies the deposit (DR-039, DR-053 held part): completed part, remainder refund (PS2), `DEPOSIT_ALREADY_APPLIED`, `DEPOSIT_NEEDS_CASHIER`, `BILL_CHANGED` | money (I-2) | R10 R15 · Flow 10 · P3 · PS2 · I-2 · DR-039 | E⑥ |
| E⑧ | **Built — BRIEF-109 (merged).** Event report: last 4 same weekdays baseline, performer fee (PS8) | none | R2 · Flow 12 · Decision E4 · PS8 | E① |

**Web**

| # | Slice | Owner | Read list seeds (ui.md boards) | Depends on |
|---|---|---|---|---|
| W1 | Back office CMS: events / editor / categories + ตั้งค่า › หน้าเว็บร้าน — **W1a built — BRIEF-111** (events, editor, categories; ticket fields built in T⑧ — BRIEF-145) · W1b built — BRIEF-112 | KJ | CD-20/cms (not report) · 1024 / 390 | E① |
| W2 | Public one-page site (hero, events, gallery, contact, 20+ footer) · **built — BRIEF-150** | KJ (moved from Metee — Field, 2026-12-13) | CD-20/public home + 390 · no events | E① |
| W3 | Public request forms (table + whole-bar calendar) + Turnstile widget · **built — BRIEF-150** | KJ (moved from Metee — Field, 2026-12-13) | CD-20/public form states · calendar · 390 | E③ W2 |
| W4 | POS bookings: list + 5-min warning timers + floor tiles + new / edit / extend / cancel + arrive · **built — BRIEF-116** | KJ | CD-21/bookings · journey-5 · pos · 390 | E② |
| W5 | POS requests + confirm / decline + whole-bar overlap · **built — BRIEF-129** | KJ | CD-21/bookings (requests, confirm, overlaps) · journey-4 | E④ W4 |
| W6 | POS deposit / fee: QR, slip, record, refund / forfeit · **built — BRIEF-136** | KJ | CD-21/bookings (deposit QR → paid, cancel, no-show) | E⑥ W5 |
| W7 | Checkout with a deposit · **built — BRIEF-137** | KJ | CD-21/checkout | E⑦ |
| W8 | Event report screen · **built — BRIEF-115** | KJ | CD-20 report states | E⑧ W1 |

## Not applicable

Payment on the public page (later) · zones (rejected).
