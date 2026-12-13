# Ticketing — design

> Spec-Anchored technical design (`docs/features/ticketing/design.md`). Shared across all briefs for this feature; each brief updates this file in its own PR.
> Drafted 2026-11-15 (Cowork). **P1–P2 rev 2 approved by Field in session, 2026-12-09; Turnstile = DR-040 A; slip ledger = DR-041 A (2026-12-10)** — briefs may cite *Contracts* and *Code map*.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed — P1–P2 rev 2 approved, DR-040 A approved (Field, in session, 2026-12-09) · DR-041 A (2026-12-10) |
| **Requirements** | [requirements.md](requirements.md) · **UI** not yet — CD in the design plan |
| **Changed by** | DR-031 (#9) · DR-040 · DR-041 |

## As-is

- None — new feature (Should tier). Builds on `events-reservations` (`event.ticket_price`, `capacity` — proposals).
- Payment pieces exist: amount-locked PromptPay QR + 15-min expiry job (`PaymentService.create()` / `expire()`, `payment.service.ts:71, :143`; queue registered at `app/backend/src/modules/payment/payment.module.ts:29`) and slip verify (`:119`) — all tied to a visit.
- Rate limiting exists only for guest actions (`app/backend/src/modules/customer/application/customer-throttle.ts`).
- No Turnstile / bot check anywhere.

## Decisions

| Decision | Why | Instead of | Source |
|---|---|---|---|
| Web-first: name + phone + qty → locked PromptPay → slip verify → e-ticket QR + 6-char code | No app install for guests | app-only | Topic 5 T1 |
| **Ticket money lives on `ticket_hold`, not `payment` (T1)** — QR, slip ref, paid time on the hold | Keeps DR-039 "every payment has a visit" | payment owned by a hold | Field, in session, 2026-12-09 |
| **No expiry job (T3)** — capacity counts holds with `expires_at > now()`; a late slip issues tickets only if seats are free | No worker dependency, no stuck jobs | BullMQ release job | Field, in session, 2026-12-09 |
| **Door check-in (T4, rev 2026-12-10)** — staff app scans the e-ticket QR (`expo-camera`, DR-042) — primary; POS door page (6-char code or name / phone search) — fallback. QR = the 6-char code; same `POST /tickets/check-in { code }` | POS tablet stays at the counter; the typed path covers a camera / app failure | typing only (2026-12-09) · web camera scan (`qr-scanner`) | Field, in session, 2026-12-09 · scan: Field, in session, 2026-12-10 (DR-042 B) |
| Five anti-bot layers; Turnstile via DR-040; caps per order 6 / per phone 10 (per event) | Concert tickets attract bots | none | Topic 5 T1a · Field, in session, 2026-12-09 (T6) |
| Buyer phone purged 30 days after the event (shared purge job with `events-reservations`) | PDPA | keep | Field, in session, 2026-12-09 (T5) |
| No waiting-room queue | Row lock gives correctness; traffic is small | virtual queue | Field, in session, 2026-12-09 |

## Assumed (external / runtime only)

| Assumption | Who verifies | When |
|---|---|---|
| Cloudflare Turnstile free tier covers the volume; site key works on the public host | executor | DR-040 / first ticketing brief run proof |

## Flow

```mermaid
sequenceDiagram
    autonumber
    box Client
        participant G as Guest browser
        participant POS as POS (door)
    end
    box External
        participant T as Turnstile
        participant SV as Slip verify (EasySlip)
    end
    box Our backend
        participant API as api (TicketService)
        participant DB as Postgres
    end
    G->>T: challenge
    G->>API: POST /public/events/:id/holds {name, phone, qty, consent, turnstileToken}
    API->>T: verify token (outside transaction)
    Note over API,DB: one transaction
    API->>DB: lock event row · paid + unexpired holds + qty ≤ capacity · caps · no confirmed whole-bar booking
    API->>DB: insert hold (expires +15 min, amount-locked QR payload)
    API-->>G: QR
    G->>API: POST /public/holds/:id/slip
    API->>SV: verify (outside transaction)
    Note over API,DB: one transaction
    API->>DB: used_slip insert (spent once, DR-041) · re-check capacity if expired · tickets issued
    POS->>API: POST /tickets/check-in {code}
    API->>DB: UPDATE … WHERE checked_in_at IS NULL
```

Transaction boundaries: hold (4–5) and issue (9) each with the event row locked; Turnstile and slip calls stay outside.

## Contracts (approved — P1–P2 rev 2, Field, in session, 2026-12-09)

- **P1 schema** (`trg_<table>_updated_at` on mutable tables):
  - `event` + `max_per_order INT NOT NULL DEFAULT 6`, `max_per_phone INT NOT NULL DEFAULT 10` (fields from `events-reservations` P1 otherwise) — created by the events E① migration (Field, in session, 2026-12-11).
  - `ticket_hold (id, event_id, buyer_name, buyer_phone NULL, consent_at, qty, unit_price, amount, qr_payload, expires_at, status 'held'|'paid'|'rejected', slip_trans_ref NULL (spent once via `used_slip`, DR-041), slip_amount NUMERIC(12,2) NULL, paid_at NULL, phone_purge_at, audit columns)`.
  - `ticket (id, event_id, hold_id, code_hash UNIQUE, short_code CHAR(6) UNIQUE per event, checked_in_at NULL, checked_in_by NULL)`.
- **P2 endpoints:**
  - Public (rate-limited): `POST /public/events/:id/holds` · `POST /public/holds/:id/slip` · `GET /public/tickets/:token` (e-ticket page)
  - Staff (`ticket:check_in`): `POST /tickets/check-in` `{ code }` · `GET /tickets/search?eventId&q` · `GET /tickets/door-summary?eventId` (DR-068)
  - Owner (`event:manage`): `GET /events/:id/tickets/report` → `TicketReportSchema` (BRIEF-143 P-5)
  - Errors: `SOLD_OUT 409` · `HOLD_LIMIT 429` · `BOT_CHECK_FAILED 403` · `SLIP_ALREADY_USED 409` · `HOLD_EXPIRED_SOLD_OUT 409` · `TICKET_USED 409` · `TICKET_WRONG_EVENT 409`
- **P3 dependency:** Cloudflare Turnstile — DR-040.
- **Permission:** `ticket:check_in` (Staff, Manager, Owner).

### Contract additions — CD-23 spec answers (Field, in session, 2026-12-10)
- Failed bot check on any public form → 403 `BOT_CHECK_FAILED` (shared with reservation requests; `TURNSTILE_FAILED` retired) (PS1).
- `HOLD_LIMIT` 409 body `{ reason: 'per_order' | 'per_phone' | 'rate', remaining }` (PS2).
- Slip amount ≠ hold amount → reject; hold unchanged; copy "ยอดในสลิปไม่ตรง — ติดต่อร้าน" (PS3).
- Unknown code at the door → 404 `TICKET_NOT_FOUND` (PS4).
- Check-in response includes `otherUnused[]` (codes of the same hold not yet checked in) → "ใบถัดไป" on POS and staff app (PS5).
- `SOLD_OUT` 409 body `{ available }` when fewer seats remain than asked; UI caps the quantity (PS6).
- Buyer list in the report: `event:manage` only, phone last 4 digits (PS7).
- Ticket code alphabet: A–Z and 2–9 without I, O, 0, 1 (32 symbols), 6 characters; input upper-cases (reviewer R1).
- Sale settings (price, early bird, seats, max per order / phone) edited in the event editor via `PATCH /events/:id`; the report is read-only (CD-23 F5, CD-20 F7).

### Contract additions — BRIEF-140 answers (Field, in session, 2026-12-13)
- `HOLD_LIMIT` is **409** (PS2 and `ui.md`), not the 429 in P2 *Errors*; the per-IP limiter keeps its own `RATE_LIMITED` 429 (Q1).
- Sale keys on `POST` / `PATCH /events` are optional (absent on PATCH = keep, on create = none / caps 6 · 10); caps 1–50, `maxPerOrder ≤ maxPerPhone`, early bird price and date both or neither, early bird price below the price and its date before `startsAt`, an `open` event carries no price / early bird / seats; seats below sold + unexpired held seats → 400 `VALIDATION_ERROR` `{ field: 'capacity', minimum, sold, held }`. `EventSchema` carries the six sale fields plus `ticketsSold` / `ticketsHeld` (Q2).
- Slip amount ≠ hold amount → 422 `SLIP_AMOUNT_MISMATCH` (PS3's code) (Q3).
- Check-in body is `{ eventId, code }`: codes are unique per event only, and `TICKET_WRONG_EVENT` needs the door's event (Q4).
- One random e-ticket token per ticket (SHA-256 hex in `code_hash`); the slip response returns the first ticket's token and any ticket's token opens the purchase's page (Q5).

### Contract additions — DR-066 (Field, in session, 2026-12-13)
- `GET /public/events` rows carry `sale: { price, earlyBirdPrice, earlyBirdUntil, maxPerOrder, maxPerPhone, available } | null` (DR-066); `available` may be up to 60 s old — the hold is the seat check (PS6).

### Contract additions — DR-068 (Field, in session, 2026-12-14)
- `GET /tickets/door-summary?eventId` (`ticket:check_in`) → `{ sold, checkedIn }`, same door window as search; `TICKET_WRONG_EVENT` 409 carries `data { eventTitle, startsAt }` of the latest other event with that code (DR-068).

## Code map

| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/tickets.ts` | shared ticket shapes: code, hold, purchase, e-ticket, check-in, search, error data (T①, BRIEF-140 P-5) |
| `modules/events/application/ticket-hold.service.ts` + `ticket-hold-writer.ts` (holds, built split per NEST-70 / NEST-71 — BRIEF-141) · `ticket-slip.service.ts` + `ticket-issue-writer.ts` (+ `ticket-hold-settler.ts`, `ticket-issuer.ts`, `ticket-codes.ts`) and `e-ticket.service.ts` (slip → issue and the e-ticket page, built split per NEST-71 — BRIEF-142) · `ticket-door.service.ts` (check-in, search) and `ticket-report.service.ts` (report), routes in `ticket-door.controller.ts` (`TicketDoorController` — `TicketsController` is the kitchen's — BRIEF-143) | holds (checks outside the transaction · the transaction), slip → issue, check-in, report |
| `modules/events/infrastructure/turnstile/turnstile-verify.service.ts` | vendor adapter (shared with reservation requests, DR-040) |
| `modules/payment/domain/ports/slip-ledger.port.ts` (`ISlipLedger`, built and exported from `PaymentModule` by events E⑤ / BRIEF-089; used by T③) | insert `used_slip` in the caller's transaction; primary-key violation → `SLIP_ALREADY_USED` (I-3, DR-041) |
| `app/frontend/src/app/(public)/events/[id]/tickets/**` | buy + pay (one page, two steps: `_components` / `_hooks` / `_lib`) and the e-ticket page `[token]/` (built — BRIEF-146); the public not-found block is `(public)/events/_components/PublicNotFound.tsx` |
| `app/frontend/src/app/pos/reservations/door/**` | door check-in fallback (code / search) — BRIEF-147 |
| `app/frontend/src/app/pos/reservations/events/[id]/tickets/**` | ticket report (sold vs checked in, buyers, holds) — BRIEF-147 |
| `app/mobile/app/(staff)/door/**` (exact route set by the brief) | door scan (QR → code) + typed-code fallback; same endpoint |
| `app/frontend/src/app/(public)/events/[id]/tickets/**` e-ticket | shows a QR of each 6-char code next to the code (`[token]/_components/TicketCard.tsx` — BRIEF-146) |

Packages: none on npm for Turnstile (HTTPS call + script tag) — DR-040 · `expo-camera` in `app/mobile` — DR-042 · e-ticket QR image: the brief picks an existing QR generator in the repo (PromptPay QR) — no new package without a DR.

## Rules

- Ticket codes are signed random tokens; only the hash is stored (like `guest_session.token_hash`, `docs/schema.sql:113`); the 6-char code is for the door only.
- Ticket money never creates a `payment` row (T1).

**Invariant enforcement**

| I | Enforced by |
|---|---|
| I-1 | `UPDATE ticket SET checked_in_at … WHERE checked_in_at IS NULL` returning 0 rows → `TICKET_USED` — e2e: second check-in fails |
| I-2 | capacity check under `SELECT … FOR UPDATE` on the event, counting `expires_at > now()` holds — e2e: parallel holds never exceed capacity · late slip re-check — e2e `ticket-slip-concurrency.e2e-spec.ts` |
| I-3 | `used_slip` primary key, inserted inside the issuing transaction (DR-041) — e2e: a slip used on a bill is rejected for a ticket |

## Observability

Log `ticket.hold` (eventId, qty), `ticket.check_in` (eventId, result). Buyer phone masked.

## Open questions (proposals to approve)

| # | Proposal | Recommended | Blocks |
|---|---|---|---|
| P1 | Tables above (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P2 | Endpoints + `ticket:check_in` (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P3 | Turnstile | approve DR-040 | **Approved** via DR-040 A — Field, in session, 2026-12-09 |

## Slices (approved — Field, in session, 2026-12-11)

One flow + one surface each; ≤ 1 hard flag unless Field accepted an oversize (T②, T③ — Field, in session, 2026-12-11: the hold must lock and store the phone in one write; tickets must issue in the transaction that spends the slip, DR-041). T① carries the shared spec to `main`. Reused, built elsewhere: Turnstile adapter + phone purge job (events E③), `ISlipLedger` / `used_slip` (events E⑤), `expo-camera` (whichever of staff-schedule H⑨ / T⑦ lands first, DR-042). Ticket income in P&L = expenses F③. Owners: backend + POS / back office = KJ; public web + staff app = Metee (public web: KJ if Metee is busy). Should tier — cut first if time runs short.

| # | Slice | Surface | Hard flag | Read list seeds | Depends on |
|---|---|---|---|---|---|
| T① ✅ built (BRIEF-140) | Schema + sale settings: migration (`ticket_hold`, `ticket` — `event.max_per_order` / `max_per_phone` are created by events E①, Field, in session, 2026-12-11), `ticket:check_in` seed, `PATCH /events/:id` sale fields + seats ≥ sold + unexpired holds, `contracts/tickets.ts` | backend + contracts | none (new tables only) | P1 · Permission · sale-settings line (CD-23 F5, CD-20 F7) · R3 caps | events E① |
| T② ✅ built (BRIEF-141) | Hold: `POST /public/events/:id/holds` (Turnstile reuse, rate limit, caps → `HOLD_LIMIT` reason PS2, `SOLD_OUT { available }` PS6, whole-bar check), I-2 lock, consent + `phone_purge_at` + purge job extended to `ticket_hold` | backend | concurrency/tx + personal data — **accepted oversize** | R1 R2 R3 R5 · Flow 1 · flow steps 1–6 + transaction boundary · I-2 · PS1 PS2 PS6 · events PS4 · DR-040 *Locks* | T① · events E③ |
| T③ ✅ built (BRIEF-142) | Slip → issue: `POST /public/holds/:id/slip` (verify outside the transaction, `used_slip` insert, late slip re-checks capacity, amount mismatch PS3, `HOLD_EXPIRED_SOLD_OUT`), code hash + 6-char code (alphabet R1), `GET /public/tickets/:token` | backend | money + concurrency/tx — **accepted oversize** | R1 R2 R6 · Flow 2 · flow steps 7–9 · Decisions T1 T3 · Rules (hash only, no `payment` row) · I-2 I-3 · PS3 · code alphabet | T② · events E⑤ |
| T④ ✅ built (BRIEF-143) | Door + report: `POST /tickets/check-in` (I-1 conditional update, `otherUnused[]` PS5, `TICKET_NOT_FOUND` PS4), `GET /tickets/search`, `GET /events/:id/tickets/report` (PS7, phone last 4) | backend | concurrency/tx (I-1) | R4 · Flow 3–4 · Decision T4 · flow step 10 · I-1 · PS4 PS5 PS7 | T① |
| T⑤ ✅ built (BRIEF-146) | Web public: buy + pay + e-ticket | web | none (UI `screens`) | board `buy + pay` (all states) · Assumed (Turnstile key) | T③ · events W2 |
| T⑥ ✅ built (BRIEF-147) | Web POS: door fallback (code / search) + report | web | none (UI `screens`) | board `door (POS · สำรอง) + report` | T④ |
| T⑦ | Staff app: door scan + typed code (adds `expo-camera` under DR-042 unless H⑨ did) | mobile | none | boards `door · app (390)`, `journey-2-app` | T④ |
| T⑧ ✅ built (BRIEF-145) | Web: ขายตั๋ว section in the event editor (max per order / phone, seats below sold) | web | none (UI `screens`) | CD-20/cms "editor ticketed" + "seats below sold + holds" | T① · events W1 |

## Not applicable

Seat maps · refunds in system.
