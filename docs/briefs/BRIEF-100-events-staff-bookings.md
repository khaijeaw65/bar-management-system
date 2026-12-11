# BRIEF-100 — Staff bookings: list, book, edit, extend, cancel and "guest arrived" (events slice E②)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork (fallback Codex) |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) · [design](../features/events-reservations/design.md) *Slices* E② · [ui](../features/events-reservations/ui.md) *Action table* |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | BRIEF-093 (E①) — merged (`382bf3d`) · **Unblocks** E④ (confirm / decline), W4 (POS bookings) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high (owner-accepted oversize) |
| **Flags** | concurrency/tx (hard: I-1 overlap lock, INV-08 one live visit per seat on arrive) · personal data (hard: guest name + phone) — **owner-accepted oversize** (Field, in session, 2026-12-11: "One brief, accepted oversize" at E② triage) |

## 1. Goal
Staff enter table bookings from a call or chat, see the night's bookings, change, extend or cancel them, and tap "ลูกค้ามาแล้ว" to open the table with the guest's name. The owner can also enter a whole-bar booking directly. A confirmed whole-bar booking blocks overlapping table bookings (I-1), checked under one lock per business date that event publishing shares. Requirements: R4, R5, R8 (extend), R9 (list window), R10, R12; I-1, I-3 (purge date set); PS1, PS7.

## 2. Scope
**In:** `ReservationService` + reservation persistence in `EventsModule`; 9 routes (P-3); `VisitService.openReserved()` in the venue module (P-8); the per-date lock (P-6) — also taken by `EventService`'s PS4 check (closes BRIEF-093 audit *Outside* 1); contracts `reservations.ts`; `RESERVATION_CONFLICT` data `overlapping[]` (P-7).
**Out:**
- Guest requests (`requested`), confirm / decline → E③ / E④. A `requested` row is never written here.
- Deposits / fees (`reservation_payment`) → E⑥. List rows carry `depositStatus` / `depositAmount` = `null` until then.
- The private event a confirmed whole bar creates (R1 ③) → E④, for both paths.
- The phone purge job → E③ (only `phone_purge_at` is set here).
- Warnings / timers → POS (W4), no server job (design Decisions).
- Status `released`: no route sets it (no auto-release, R8).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Staff `POST /api/reservations` (seats: 2 active seats, guest, phone, headcount, starts, release, note) | 201, status `booked`, `source 'staff'`, `seats` = the 2 labels; `phone_purge_at` = `starts_at + 30 days`; without a phone → `phone_purge_at` null |
| 2 | Same with an inactive / unknown seat, no seats, `releaseAt ≤ startsAt`, `endsAt` given, headcount 0, a bad phone | 400 `VALIDATION_ERROR`, nothing written |
| 3 | A confirmed whole-bar booking (`booked` / `arrived`) overlaps the seat booking's window (P-5) — on create, PATCH or extend | 409 `RESERVATION_CONFLICT`, nothing written. A `cancelled` whole bar does not block. |
| 4 | Owner `POST /api/reservations/whole-bar` (starts, ends, guest, headcount) while no seat booking overlaps | 201, scope `whole_bar`, status `booked`, no seats |
| 5b | Owner whole bar over a published ticketed event's window | 409 `RESERVATION_CONFLICT`, `data.overlapping: []`, nothing written |
| 5 | Same while 2 seat bookings (`booked`) overlap, or another confirmed whole bar overlaps | 409 `RESERVATION_CONFLICT`, `data.overlapping` = those bookings (`id`, `guestName`, `startsAt`, `seats`) for seat overlaps; `[]` + the clash for another whole bar is listed the same way |
| 6 | Two requests at once on the same business date: a seat booking and a whole bar that overlap | exactly one 201; the other 409 `RESERVATION_CONFLICT` |
| 7 | Staff `PATCH /api/reservations/:id` (whole form) on a `booked` seat booking · on a `cancelled` / `arrived` one | 200 updated (purge date recomputed) · 409 `RESERVATION_NOT_OPEN` `data.reason 'not_pending'` |
| 8 | Staff `POST …/:id/extend {minutes: 30}` · release was null · on a whole bar | 200, `releaseAt` + 30 min · 200, `startsAt` + 30 min · 409 `INVALID_STATE_TRANSITION` (staff route on a whole-bar row, P-3) |
| 9 | Staff `POST …/:id/cancel` on `booked` · again | 200 `cancelled` · 409 `RESERVATION_NOT_OPEN` `not_pending` |
| 10 | Staff `POST …/:id/arrive {tableSeatId}` (one of the booked seats, seat free) | 200: a visit opened on that seat with `guest_label` = guest name, `opened_via 'pos'`; reservation `arrived`, `visit_id` set; body carries `visitId` and `headcount`; `visit.opened` emitted after commit |
| 11 | Arrive with a seat not in the booking · the seat already has a live visit · the booking not `booked` | 400 `VALIDATION_ERROR` · 409 `SEAT_IN_USE` (booking stays `booked`, no visit created) · 409 `RESERVATION_NOT_OPEN` `not_pending` |
| 12 | Whole-bar arrive `{tableSeatId}` any active seat | 200 as AC 10 |
| 13 | Staff `GET /api/reservations?from&to` | rows with `startsAt` in `[from, to)`, ordered by `startsAt`, all statuses, PS7 fields (`source`, `seats[]` labels, `releaseAt`, `depositStatus` null, `depositAmount` null), plus `guestPhone` |
| 14 | A Staff session on `POST/PATCH …/whole-bar…` · a session without `reservation:write` on any route · unknown id | 403 `FORBIDDEN` · 403 · 404 `NOT_FOUND` |
| 16 | Owner `PATCH /reservations/whole-bar/:id` · `…/whole-bar/:id/cancel` · a replayed `Idempotency-Key` on both POSTs | 200 updated (overlap re-checked, own id excluded) · 200 `cancelled` · same body, one row (scopes `reservation-create`, `reservation-whole-bar-create`) |
| 15 | A ticketed event publish and a whole-bar create on the same night at once | one succeeds, the other 409 `RESERVATION_CONFLICT` (shared lock, P-6) |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/modules/events/domain/ports/reservation.repository.port.ts` (new) | `IReservationRepository` (NEST-02) |
| `app/backend/src/modules/events/domain/reservations.types.ts` (new) | domain types |
| `app/backend/src/modules/events/application/reservation.service.ts` (+ `.spec.ts`) (new) | list, create (seats / whole bar), update, extend, cancel, arrive; I-1 |
| `app/backend/src/modules/events/domain/ports/reservation-night-lock.port.ts` · `infrastructure/persistence/reservation-night-lock.typeorm.ts` (new) | P-6 lock (`acquire(window)`), bound in `events.module.ts` (NEST-01: SQL stays in infrastructure) |
| `app/backend/src/modules/events/domain/ports/visit-opener.port.ts` · `infrastructure/venue/visit-opener.adapter.ts` (new) | `IVisitOpener` → `VisitService.openReserved` / `announceOpened` (same shape as BRIEF-093's `IVenueBookingSettings` adapter) |
| `app/backend/src/modules/events/infrastructure/persistence/reservation.entity.ts` · `reservation-seat.entity.ts` · `reservation.typeorm-repository.ts` · `reservation.sql.ts` (new) | persistence; `reservation` extends `BaseEntity`, `reservation_seat` plain |
| `app/backend/src/modules/events/infrastructure/http/reservations.controller.ts` · `whole-bar-reservations.controller.ts` (new) | P-3 routes |
| `app/backend/src/modules/events/events.module.ts` · `infrastructure/persistence/events.entities.ts` | wiring; `VenueModule` already imported |
| `app/backend/src/modules/events/application/event.service.ts` (+ `event.service.spec.ts:118` constructor) | PS4 takes the P-6 lock first (inside `verifyNoWholeBarConflict`, ticketed only — create, PATCH, publish) |
| `app/backend/src/modules/venue/application/visit.service.ts` · `visit.types.ts` (+ spec) | `openReserved()` (P-8) |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | + 2 controllers + `ReservationService` stub; regenerated |
| `app/packages/contracts/src/schemas/reservations.ts` (+ `.test.ts`) (new) · `index.ts` · `api-error.ts` · `app/backend/src/common/filters/http-exception/http-exception.types.ts` | DTOs; `ReservationConflictData` |
| `app/backend/test/reservations.e2e-spec.ts` · `reservations-arrive.e2e-spec.ts` (new) | AC 1–9, 13–15 · AC 10–12 |
| `docs/features/events-reservations/design.md` | Step 7: *Slices* E② status + *Code map* rows only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/events-reservations/requirements.md` | Flow 3, 8, 9 · R4 R5 R8 R9 R10 R12 · I-1, I-3 | what staff do |
| `docs/features/events-reservations/design.md` | *Flow* steps 8–10 + transaction boundaries · P1 `reservation`, `reservation_seat` · P2 *Reservations* · *Contract additions* PS1, PS6, PS7, `RESERVATION_NOT_OPEN` · *Invariant enforcement* I-1 · *Observability* · *Slices* E② | what to build against |
| `docs/features/events-reservations/ui.md` | *Action table* rows "List bookings + warnings", "New booking (staff)", "Arrive", "Extend release", "Cancel / no-show", "Confirm whole bar" (409 shape only) · *Behaviour decisions* bullets 3, 5 | errors per action |
| `docs/schema.sql` | `reservation`, `reservation_seat` (§13) · `uq_visit_live_per_seat` | DDL |
| `app/backend/src/modules/events/application/event.service.ts` · `infrastructure/persistence/event.sql.ts` | PS4 path | shared lock |
| `app/backend/src/modules/venue/application/visit.service.ts` | `open`, `insertOrAttach`, `announceOpened` | P-8 |
| `app/backend/src/modules/order/infrastructure/persistence/order.typeorm-repository.ts:55-58` · `common/business-date.ts` | advisory lock pattern, `businessDateLockKey` | P-6 |
| `docs/rules/backend.md` | NEST-02 · NEST-45 · NEST-50 · NEST-55 · NEST-56 · NEST-71 | rules |
| `docs/rules/audit.md` | §3 TX-1…TX-6 · SEC-1, SEC-2, SEC-5 | flag checklists |

## 5. Gates
**Setup** (fresh worktree, zsh-safe):
```bash
[ -f app/backend/.env ] || cp app/backend/.env.example app/backend/.env
pnpm install
pnpm --filter @bar/contracts build
```
**Gates:**
```bash
pnpm --filter @bar/contracts lint
pnpm --filter @bar/contracts typecheck
pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint
pnpm --filter @bar/backend typecheck
pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck
pnpm --filter @bar/mobile typecheck
```
e2e on the worktree's **own** database and Redis (the shared ones flaked in BRIEF-089 / 093):
```bash
docker run -d --rm --name redis100 -p 6390:6379 redis:7-alpine
REDIS_URL=redis://127.0.0.1:6390 PGDATABASE_TEST=bar_test_brief100 pnpm --filter @bar/backend test:e2e
docker stop redis100
``` Frontend / mobile typecheck: `api-error.ts` widens.

## 6. Acceptance test plan  *(e2e)*
Executor writes both specs at Step 0, runs them red, commits them as `test(BRIEF-100): acceptance (red)`. Setup mirrors `test/events-cms.e2e-spec.ts` (BRIEF-093): `AppModule`, `configureApp`, `listen(0, '127.0.0.1')`, `runMigrations`, `seedVenue` + `seedMenu` in `beforeEach`, `clearStaffAndVenue`, Owner (`insertStaff(…, 'เจ้าของ')`) and Staff (`'พนักงาน'`) sessions. Times relative to `Date.now()`; "D" = a Bangkok calendar date N days ahead, times given in Bangkok local (`+07:00`). Whole-bar rows for AC 3 are created through `POST /reservations/whole-bar` (Owner), not SQL, except AC 3's `cancelled` / `arrived` states (SQL `UPDATE`).
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | seats T1, T2 | create with phone `081-234-5678` · create without phone | 201 body as AC 1; `SELECT phone_purge_at` = starts + 30 d · null | `reservations.e2e-spec.ts` |
| 2 | seat T3 set inactive by SQL | 7 bodies of AC 2 + `releaseAt` = starts + 13 h | each 400; `reservation` count unchanged | same |
| 3 | whole bar D 19:00–02:00 local (`booked`) | seat booking D 20:00 · PATCH a D+1 booking to D 21:00 · extend a D 18:00 / release 18:30 booking by 60 · set the whole bar `cancelled`, create the D 20:00 seat booking again · set the whole bar `arrived`, create it once more | 409 · 409 · 409 · 201 · 409 | same |
| 4 | none | Owner whole bar D+2 19:00–02:00 | 201 as AC 4 | same |
| 5 | seat bookings D+3 20:00 and D+3 20:30 · whole bar D+4 | Owner whole bar D+3 18:00–23:00 · whole bar D+4 overlapping | 409, `data.overlapping` has the 2 ids sorted by `startsAt` · 409, `data.overlapping` = the D+4 whole bar | same |
| 5b | published ticketed event D+12 20:00–23:00 | Owner whole bar D+12 18:00–02:00 | 409, `data.overlapping` `[]` | `reservations.e2e-spec.ts` |
| 6 | none | `Promise.all` seat booking D+5 20:00 + whole bar D+5 18:00–23:00 (×5 repeats, repeat *i* on its own night D+5+*i*·10) | each pair: one 201, one 409 | same |
| 7 | booked seat booking · cancelled one · arrived one (SQL) | PATCH each | 200 with new values + purge date recomputed · 409 `not_pending` ×2 | same |
| 8 | booking with release · without release · whole bar | extend 30 · extend 15 · extend 30 on the whole bar | 200 release +30 · 200 release = starts +15 · 409 `INVALID_STATE_TRANSITION` | same |
| 9 | booked | cancel ×2 | 200 `cancelled` · 409 `not_pending` | same |
| 10 | booking on T4, T5 | arrive `{tableSeatId: T5}` | 200; `visit` row on T5 `guest_label` = name, `opened_via 'pos'`; reservation `arrived`, `visit_id` = that visit; body `visitId`, `headcount`; a socket client in the staff room receives `visit.opened` (pattern `test/venue.e2e-spec.ts:82-84` `once(socket, 'visit.opened')`, helper `connectStaff` `:300-315`) | `reservations-arrive.e2e-spec.ts` |
| 11 | booking on T4, T6 · T6 has a live visit (open by `POST /visits`) and is booked · cancelled booking | arrive T1 · arrive T6 · arrive on cancelled | 400 · 409 `SEAT_IN_USE`, booking `booked`, only the walk-in's visit on T6 · 409 `not_pending` | same |
| 12 | whole bar | arrive `{tableSeatId: C1}` | 200, visit on C1 | same |
| 13 | bookings D 20:00, D+1 20:00 (cancelled), D+2 00:00, D+8 20:00 | `GET ?from=D&to=D+2` (ISO; D+2 00:00 excluded — `[from, to)`) · `?from=bad` · range > 31 days | 2 rows ordered, PS7 fields, `depositStatus: null` · 400 · 400 | `reservations.e2e-spec.ts` |
| 14 | Staff · a staff user with no group (`insertStaff(ds, 'x', null)`, as `iam-staff.e2e-spec.ts:244`) · Owner + random uuid | whole-bar routes · each route · PATCH / extend / cancel / arrive | 403 · 403 · 404 | same |
| 14b | whole bar · seat booking | Staff PATCH / extend / cancel on the whole bar · Owner `PATCH /reservations/whole-bar/:id` on the seat booking · Staff arrive on the whole bar | 409 `INVALID_STATE_TRANSITION`, row unchanged ×3 · 404 · 200 | same |
| 11b | booking on T4, then T4 set inactive by SQL | arrive T4 | 400 `VALIDATION_ERROR`, no visit | `reservations-arrive.e2e-spec.ts` |
| 6b | seat booking D+7 20:00 · nothing on D+9 | `Promise.all` PATCH it onto D+9 20:00 + Owner whole bar D+9 18:00–23:00 (×5, repeat *i* on its own night D+9+*i*·10) | each pair: one success, the other 409 | `reservations.e2e-spec.ts` |
| 15 | ticketed draft event D+6 20:00–23:00 | `Promise.all` publish + Owner whole bar D+6 18:00–02:00 (×5) | each pair: exactly one success; the other 409 `RESERVATION_CONFLICT` | same |
| 16 | whole bar D+30 · seat booking D+31 | Owner PATCH the whole bar (new end) · Owner cancel it · POST seat booking twice with one key · POST whole bar twice with one key | 200 · 200 `cancelled` · same body, one row · same body, one row | `reservations.e2e-spec.ts` |

Cases already true before the build: none — no reservation routes exist.

## 7. Run proof  *(runproof)*
From the repo root (`app/backend/.env` from §5, `NODE_ENV=local`, own DB `bar_brief100`, port 3100):
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
PGPASSWORD=bar psql -h localhost -U bar -d postgres -c 'CREATE DATABASE bar_brief100'
(cd app/backend && PGDATABASE=bar_brief100 pnpm migration:run && PGDATABASE=bar_brief100 pnpm seed:venue)
(cd app/backend && PGDATABASE=bar_brief100 PORT=3100 node dist/main.js > /tmp/api100.log 2>&1 &)
sleep 15
curl -s localhost:3100/api/health
curl -s -c /tmp/j100 -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3100/api/auth/demo-login
curl -s -b /tmp/j100 localhost:3100/api/tables
```
Then, with two seat ids from `/api/tables` and times tomorrow 20:00 (+07:00): `POST /api/reservations` on seat A (4 guests) → 201 · a second booking on seat B → 201 · `GET /api/reservations?from=…&to=…` → both listed · `POST …/<A>/extend {"minutes":30}` → 200 · `POST …/<A>/arrive {"tableSeatId":"<A>"}` → 200 with `visitId` · `GET /api/visits/<visitId>` → `guestLabel` = name · `POST /api/reservations/whole-bar` over that night → 409 `RESERVATION_CONFLICT` with `overlapping` listing both bookings. Write each call as `curl -s -b /tmp/j100 -X POST -H 'content-type: application/json' -d '<json>' localhost:3100/api/…`; send query times as `Z` or `%2B07:00` (a literal `+` decodes to a space). Stop: `lsof -ti tcp:3100 | xargs kill`. Record each output in the handoff.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** none (no `app.module.ts`, schema, root config or locked e2e change; the Dry Run lists any locked spec that would change).
- **Pre-decided** (Source: Field, in session, 2026-12-11 — E② triage answers and this brief's Ready OK, unless stated):
  - **P-1 Scope rules.** Staff routes write `scope 'seats'` only; whole bar only through P-3's owner routes (Field: "Yes, owner only"). E② writes status `booked`, `arrived`, `cancelled` only; `source 'staff'`.
  - **P-2 Bodies** (`.strict()`). Seats create / PATCH (whole form): `tableSeatIds` 1–20 unique uuids of **active** seats · `startsAt` ISO (a past time is allowed — staff may record a booking late) · `releaseAt` ISO `> startsAt` and `≤ startsAt + 12 h`, or `null` · `guestName` trim 1–100 · `guestPhone` `/^[0-9+\- ]{6,20}$/` or `null` (key required; blank → 400) · `headcount` int 1–500 · `note` trim ≤ 1000 or `null` (blank → null). Whole bar: same without `tableSeatIds` / `releaseAt`, plus `endsAt` ISO `> startsAt`, ≤ 24 h after. Extend: `{ minutes: 15 | 30 | 60 }`; a result past `startsAt + 12 h` → 400. Arrive: `{ tableSeatId: uuid }`. List query: `from`, `to` ISO, `to > from`, ≤ 31 days.
  - **P-3 Routes** (`/api`, `PermissionsGuard` only): `reservation:write` — `GET /reservations?from&to` · `POST /reservations` · `PATCH /reservations/:id` · `POST /reservations/:id/extend` · `POST /reservations/:id/cancel` · `POST /reservations/:id/arrive`. `event:manage` — `POST /reservations/whole-bar` · `PATCH /reservations/whole-bar/:id` · `POST /reservations/whole-bar/:id/cancel`. A staff route on a whole-bar row (PATCH / extend / cancel) → 409 `INVALID_STATE_TRANSITION`; an owner whole-bar route on a seat row → 404 (`arrive` takes both). `POST /reservations` and `POST /reservations/whole-bar` take an optional `Idempotency-Key` (NEST-45, as `events.controller.ts`).
  - **P-4 Responses.** `Reservation { id, scope, source, status, startsAt, releaseAt, endsAt, guestName, guestPhone, headcount, note, seats: { id, label }[], visitId, depositStatus: null, depositAmount: null, createdAt, updatedAt }` (deposit fields typed nullable for E⑥). Arrive → `{ reservation, visitId, headcount }`. List → `Reservation[]`, ≤ 500 rows.
  - **P-5 Overlap (I-1).** Seat window = `[startsAt, COALESCE(releaseAt, startsAt)]`; whole-bar window = `[startsAt, endsAt]`; overlap = `tstzrange(a,'[]') && tstzrange(b,'[]')`. Blocking statuses: `booked`, `arrived`. Seat create / PATCH / extend → any overlapping whole bar → 409 (no data). Whole-bar create / PATCH → overlapping seat bookings → 409 with `overlapping[]` (PS6 b-variant); overlapping whole bar → 409 with that row in `overlapping[]`. Whole-bar PATCH excludes its own id. `overlapping[]` and list order: `starts_at, id`. Whole-bar create / PATCH also → 409 `RESERVATION_CONFLICT` (`overlapping: []`) when a `published` ticketed event overlaps the window (Field, in session, 2026-12-11: "block both ways"); T③ still re-checks at purchase.
  - **P-6 Lock.** Every reservation write that runs P-5, and `EventService`'s PS4 check, takes `pg_advisory_xact_lock(hashtextextended('reservation-night:' || <date>, 0))` for **every Bangkok calendar date the window touches**, ascending (pattern `inventory/infrastructure/persistence/recipe.sql.ts:4`); no cutoff needed, so any two overlapping windows share a key. Never `businessDateLockKey` — that key belongs to order numbering (`order.typeorm-repository.ts:56-58`). PS4 locks every date of the event window. A PATCH locks the new window's dates (moving away only removes conflicts). Design I-1, P2 (owner whole-bar routes) and `ui.md` confirm-whole-bar row were edited to match by Cowork (Field OK, in session, 2026-12-11).
  - **P-7 Error data.** `ReservationConflictDataSchema = z.object({ overlapping: z.array(z.object({ id, guestName, startsAt, seats: z.array(z.string()) })) })` in `reservations.ts`, added to `ApiErrorDataSchema` and `ErrorData` (`RESERVATION_CONFLICT` from seat writes and PS4 keeps `data: null`). `RESERVATION_NOT_OPEN` uses E①'s `reason: 'not_pending'` for any write on a row that is not `booked`.
  - **P-8 Arrive** (one transaction, design flow 8–10). Lock the reservation (`FOR UPDATE`), require `booked`, require `tableSeatId` ∈ its seats (seats scope) or any seat (whole bar), and the seat active (checked before `openReserved`, so a seat deactivated since → 400, not the 404 of `requireActiveSeat`) → else 400 `VALIDATION_ERROR`; then `VisitService.openReserved({ tableSeatId, guestLabel: guestName, via: 'pos', staffId })` — a new `@Transactional()` method that joins the caller's transaction, uses the existing `visitRepository.insert` (`ON CONFLICT DO NOTHING` → `taken`; never catches 23505, never calls `insertOrAttach` / `attachedVisit`) and, when the seat already has a live visit (`uq_visit_live_per_seat` / insert `taken`), throws 409 `SEAT_IN_USE` "มีแขกอยู่ที่โต๊ะนี้" (no attach, Field). Then reservation `arrived`, `visit_id`. After commit: `VisitService.announceOpened(seatId, visitId)`. Headcount is returned, not stored (no visit column).
  - **P-9 Personal data.** `phone_purge_at = startsAt + interval '30 days'` when a phone is set, else `NULL`, on create and PATCH (Field: same rule for staff-entered phones). Phones never in logs, error data or `overlapping[]`. Idempotency replies (with `guestPhone`) live 24 h in Redis (`idempotency.service.ts`) — accepted, shorter than the purge window. `overlapping[]` carries guest names (staff / owner only). Phones stay on cancelled rows until `phone_purge_at`; the purge job ships in E③, which must merge before real guest data. The guest name copied into `visit.guest_label` is not purged (I-3 covers the phone). Log `reservation.created / arrived / cancelled` (`id`, `scope`) via the Nest `Logger` (design *Observability*).
  - **P-10a Seats.** `IReservationRepository` reads `table_seat` by SQL (`id`, `label`, `is_active`, `sort_order`); unknown or inactive ids → 400. Seats in responses: `{ id, label }[]` ordered by `sort_order, label`; `overlapping[].seats` = labels (`string[]`). Visit opening goes through `IVisitOpener` (code map).
  - **P-10 Entities.** `reservation` extends `BaseEntity` (`created_by` from `AuditSubscriber`); `reservation_seat` is a plain entity; `save()` only (NEST-50); seat set replaced on PATCH (delete + insert of `reservation_seat` rows — a join table, not an audited entity).
  - **P-12 Retries (TX-5).** A retried arrive or cancel returns 409 `RESERVATION_NOT_OPEN` `not_pending` (the POS refetches); extend is not idempotent — a retry adds the minutes again. Accepted; W4 disables the button while a request is pending (Field, in session, 2026-12-11).
  - **P-11 Lock order (TX-2).** Every write on an existing reservation (PATCH, extend, cancel, arrive, whole-bar PATCH / cancel) first loads the row `FOR UPDATE`, checks status / scope, then takes the P-6 date lock(s) ascending. Overlap reads are plain `SELECT`s (no `FOR UPDATE` / `FOR SHARE`). No transaction takes a row lock after a date lock — except `EventService`, which keeps its order: event row (`getEditableEvent`) → date locks → PS4 (no reservation row lock). E④ confirm follows the same order.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent on `main` @ 382bf3d; all rows closed in Rev 1.
| Step | Touches | Needs → exists? | Would block / guess → resolved by |
|---|---|---|---|
| 0 | 2 new specs | setup `events-cms.e2e-spec.ts:1-60` ✓ · seats C1–C8, T1–T6 (`seed-venue.ts:6-25`) ✓ · `clearStaffAndVenue` already clears reservations (`staff-session.ts:55-58`) ✓ | repeats on one night → own night per repeat · AC 5 tie → 20:30 · socket pattern → `venue.e2e-spec.ts:82-84` · no-group staff → `insertStaff(ds,'x',null)` · Bangkok date base stated |
| 1 | contracts `reservations.ts`, `api-error.ts`, `http-exception.types.ts` | `ReservationNotOpenDataSchema` (`events.ts:220`) ✓ · error codes ✓ | `seats` shape → P-10a |
| 2 | lock port + infra impl; `event.service.ts` + spec `:118` | `hashtextextended` pattern `recipe.sql.ts:4` ✓ | key collided with order numbering → P-6 named key · lock home (NEST-01) → infrastructure · spec ctor in code map |
| 3 | reservation entities / port / repo | `BaseEntity`, `AuditSubscriber` ✓ | seat reads → P-10a |
| 4 | service + 2 controllers + OpenAPI export | idempotency pattern `events.controller.ts:61-110` ✓ | AC 8 vs P-3 contradiction → AC 8 409 · owner routes + replays untested → AC 16 |
| 5 | `visit.service.ts` `openReserved`; arrive | `VisitService` exported, `insert` → `taken` via `ON CONFLICT` (`visit.typeorm-repository.ts:41-46`) ✓ · nested `@Transactional` joins ✓ | inactive seat 404 vs 400 → P-8 pre-check · adapter → `IVisitOpener` |
| 6 | gates · run proof · design | `/api/tables`, `/api/visits/:id`, `demo-login` ✓ | own DB / Redis commands, `+` in query → §5, §7 · design edits → done by Cowork with Field's OK |

**BR-10 risk:** TX-1 lock-key collision (P-6) · TX-2 lock order (P-11) · TX-3 visit insert never raises 23505 ✓ · TX-4 emit after commit ✓ · TX-5 retries accepted (P-12) · TX-6 order callers unaffected after P-6 · SEC-1 row-scope routes (AC 14b) · SEC-2 single venue ✓ · SEC-5 phone copies (P-9) · multi-date windows (P-6, 12 h cap) · ticketed vs whole bar both ways (P-5, Field).

Whole-brief checks: A gates exist ✓ · B BRIEF-093 merged; BRIEF-098 (purchasing) in flight, no shared file; BRIEF-099 owned by another session (unknown scope — the builder checks overlap at seed) · D run proof feasible (own DB, port 3100) ✓ · E Read list sections exist ✓.

`Reviewed: subagent · standard · BR gaps 16 closed · 2026-12-11` · `BR-10 risk: subagent · strongest · 8 closed`

**Builder's choice**
| Item | Bound |
|---|---|
| File split, helper and SQL constant names inside `modules/events/` | code-map folders; one class per file |
| Unit-test fakes | the `.spec.ts` files |
| e2e helper names | the 2 new specs; behaviour exactly §6 |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the 2 e2e specs from §6 → run → red → lock commit | red assertion output in the handoff |
| 1 | Contracts `reservations.ts` (+ test), `ReservationConflictData` in `api-error.ts` + `ErrorData`; build | contracts gates green |
| 2 | P-6 lock port + implementation; `EventService` PS4 takes it | BRIEF-093 events e2e still green; AC 15 green after Step 4 |
| 3 | Reservation entities, port, repository (P-5 queries) | typecheck green |
| 4 | `ReservationService` list / create / PATCH / extend / cancel + 2 controllers + OpenAPI export | AC 1–9, 13–15 green |
| 5 | `VisitService.openReserved()` + arrive | AC 10–12 green |
| 6 | §7 run proof + design *Slices* E② status + *Code map* rows | outputs recorded, handoff written |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork). E② triage answered by Field in session: one brief, accepted oversize · same purge rule for staff phones · arrive opens one visit on a chosen booked seat · busy seat → 409 `SEAT_IN_USE` · owner may enter a whole bar directly. Number 100 (099 taken by another session). |
| 1 | 2026-12-11 | Dry Run: BR walk (2 blockers + 14 gaps) and BR-10 (3 blockers + 5 gaps) closed. Field: whole bar also blocked by a published ticketed event · retries accepted (P-12) · spec edits OK. |
| 1 | 2026-12-11 | Ready — Field, in session (22:02, "ready"). |
