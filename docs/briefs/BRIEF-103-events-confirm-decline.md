# BRIEF-103 — Confirm or decline guest requests; deposits and fees start as "pending"; a confirmed whole bar shows as a private event (events slice E④)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork (fallback Codex) |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) · [design](../features/events-reservations/design.md) *Slices* E④ · [DR-039](../decisions/DR-039-reservation-deposit.md) · [DR-041](../decisions/DR-041-slip-ledger-reservation-payment.md) |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | BRIEF-100 (E②) and BRIEF-101 (E③) merged (`63bfcfd`) · **Unblocks** E⑥ (deposit / fee money), W5 (POS requests screen) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: standard / high · audit: strongest / high |
| **Flags** | concurrency/tx (hard: I-1 under BRIEF-100's night locks; two confirms of one request) — one hard flag. Money-adjacent (SEC-4): staff-set amounts on `pending` rows, frozen at confirm; no QR, slip or payment here (E⑥). |

## 1. Goal
Staff turn a guest's table request into a booking: they pick the tables and set a deposit (the POS pre-fills ฿100 × guests; ฿0 allowed). The owner turns a whole-bar request into a booking with a fee and a deposit; a conflicting night lists what is in the way (PS6). Either can decline. A confirmed whole bar, from a request or entered by the owner (BRIEF-100), appears as a private event on the calendar. The bookings list now shows each booking's deposit status (PS7). Requirements: R1 ③, R5, R13, R14; I-1; PS6, PS7; DR-039 step 1.

## 2. Scope
**In:** 3 routes (P-1); pending `reservation_payment` rows (P-3); private event create / move / cancel for both whole-bar paths (P-4); `depositStatus` / `depositAmount` in reservation reads (P-5); contracts.
**Out:** QR, slip, record, refund, forfeit of deposits and fees → E⑥ · checkout applying the deposit → E⑦ · notifying the guest (staff reply by chat) · the POS screens → W5.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Staff `POST /api/reservations/:id/confirm {tableSeatIds: [T1, T2], releaseAt, depositAmount: '600.00'}` on a `requested` seat request | 200: `status 'booked'`, seats T1, T2, `releaseAt` set, `depositStatus 'pending'`, `depositAmount '600.00'`; one `reservation_payment` row `kind 'deposit'`, `method 'promptpay'`, `status 'pending'`, `amount 600.00` |
| 2 | Same with `depositAmount: '0.00'` | 200, `depositStatus null`, `depositAmount null`; no `reservation_payment` row |
| 3 | Confirm a seat request whose window overlaps a confirmed whole bar · with an inactive seat · on a row not `requested` · on a whole-bar request | 409 `RESERVATION_CONFLICT` · 400 `VALIDATION_ERROR` · 409 `RESERVATION_NOT_OPEN` `not_pending` · 409 `INVALID_STATE_TRANSITION`; nothing written |
| 4 | Owner `POST /api/reservations/whole-bar/:id/confirm {feeAmount: '5000.00', depositAmount: '3000.00'}` on a `requested` whole bar, night free | 200 `booked`, `depositStatus 'pending'`, `depositAmount '3000.00'`; two `reservation_payment` rows (`fee` 5000.00, `deposit` 3000.00, both `pending`, `promptpay`); one `event` row `kind 'private'`, `status 'published'`, title `งานส่วนตัว`, times = the booking, `reservation_id` = it |
| 5 | Same with fee 0 and deposit 0 | 200 `booked`; no `reservation_payment` row; the private event exists |
| 6 | Whole-bar confirm while seat bookings overlap · another confirmed whole bar overlaps · a published ticketed event overlaps | 409 `RESERVATION_CONFLICT` with `data.overlapping` = those bookings · = that whole bar · `[]`; nothing written (PS6) |
| 7 | Owner whole-bar confirm on a seat request · Staff on the whole-bar confirm route | 404 `NOT_FOUND` · 403 `FORBIDDEN` |
| 8 | `POST /api/reservations/:id/decline` (Staff) on a `requested` seat or whole-bar request · again · on a `booked` row | 200 `declined` (phone and purge date unchanged) · 409 `not_pending` · 409 `not_pending` |
| 9 | Owner `POST /api/reservations/whole-bar` (BRIEF-100 path) · then `PATCH` its times · then `…/cancel` | private event created (as AC 4) · event times follow the booking · event `status 'cancelled'` |
| 10 | Two staff confirm the same request at once (different seats) · two Owner whole-bar confirms of one request at once | one 200, the other 409 `not_pending`; one set of seats, at most one deposit row · `[200, 409 not_pending]`; 1 private `event` row, ≤ 1 `fee` and ≤ 1 `deposit` row |
| 11 | A whole-bar confirm and a seat booking create on the same night at once (×5 nights) | each pair: one success, the other 409 `RESERVATION_CONFLICT` |
| 12 | `GET /api/reservations?from&to` | rows carry `depositStatus` / `depositAmount` from the `deposit` row (null without one); the fee is not in this list |
| 13 | `GET /api/events` (Owner) · `GET /api/public/events` | the private event is listed for staff · not listed publicly; `PATCH` / publish on it → 409 `INVALID_STATE_TRANSITION` (BRIEF-093 P-17) |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/modules/events/application/reservation-confirm.service.ts` (+ spec) (new) | seat confirm, decline (P-1, P-2) |
| `app/backend/src/modules/events/application/whole-bar-reservation.service.ts` (+ spec) | whole-bar confirm; private event on create / PATCH / cancel (P-4) |
| `app/backend/src/modules/events/domain/ports/reservation-payment.repository.port.ts` · `infrastructure/persistence/reservation-payment.entity.ts` · `reservation-payment.typeorm-repository.ts` (new) | P-3 (`reservation_payment` extends `BaseEntity`) |
| `app/backend/src/modules/events/domain/ports/event.repository.port.ts` · `event.typeorm-repository.ts` · `event.sql.ts` | `insertPrivate`, `lockByReservation`, `moveTimes`, `markCancelled` (P-4) |
| `app/backend/src/modules/events/domain/ports/reservation.repository.port.ts` · `reservation.typeorm-repository.ts` · `reservation.sql.ts` · `reservation.rows.ts` · `application/reservation-fields.ts` | `confirmSeats`, `markBookedWholeBar`, `markDeclined`; deposit join for reads (P-5) |
| `app/backend/src/modules/events/domain/reservations.types.ts` · `domain/events.types.ts` | `IReservationRecord` + `depositStatus` / `depositAmount`; `ILockedReservation` + `endsAt` (lock SELECT `reservation.sql.ts:65-70` and `toLockedReservation` extended); private-event insert shape |
| `app/backend/src/modules/events/infrastructure/persistence/event.entity.ts` | map `reservation_id` (`:46-47` says not mapped) |
| `app/backend/src/modules/events/application/reservation.service.spec.ts` · `whole-bar-reservation.service.spec.ts` · `event.service.spec.ts` | fakes gain the new port methods |
| `app/backend/src/modules/events/infrastructure/http/reservations.controller.ts` · `whole-bar-reservations.controller.ts` | the 3 routes; the list description loses "stay null until deposits ship" (`:52`) |
| `app/backend/src/modules/events/events.module.ts` · `infrastructure/persistence/events.entities.ts` | wiring |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | stubs for new services; regenerated |
| `app/packages/contracts/src/schemas/reservations.ts` (+ test) | `ConfirmSeatRequestSchema`, `ConfirmWholeBarSchema`; `depositStatus` enum = `reservation_payment.status` |
| `app/backend/test/reservations-confirm.e2e-spec.ts` (new) | AC 1–13 |
| `docs/features/events-reservations/design.md` | Step 6: *Slices* E④ + *Code map* rows only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/events-reservations/requirements.md` | Flow 5, 7 · R1 R5 R13 R14 · I-1 | what staff / owner do |
| `docs/features/events-reservations/design.md` | *Flow* steps 3–4 · P1 `reservation_payment`, `event.reservation_id` · P2 *Reservations* (confirm / decline) + owner actions · *Contract additions* PS6, PS7, `RESERVATION_NOT_OPEN` · *Invariant enforcement* I-1 · *Slices* E④ | contract |
| `docs/features/events-reservations/ui.md` | *Action table* rows "Confirm request", "Decline", "Confirm whole bar" · *Behaviour decisions* bullets 2, 7, 9 | errors per action |
| `docs/decisions/DR-039-reservation-deposit.md` | Option A step 1 | pending deposit row |
| `docs/briefs/BRIEF-100-events-staff-bookings.md` | §9 P-5, P-6, P-11 (overlap, night lock, lock order) | reuse unchanged |
| `docs/rules/backend.md` | NEST-02 · NEST-50 · NEST-55 · NEST-56 · NEST-71 | rules |
| `docs/rules/audit.md` | §3 TX-1…TX-6 · SEC-1, SEC-2 | flag checklist |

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
docker rm -f redis103 2>/dev/null; docker run -d --rm --name redis103 -p 6393:6379 redis:7-alpine
REDIS_URL=redis://127.0.0.1:6393 PGDATABASE_TEST=bar_test_brief103 pnpm --filter @bar/backend test:e2e
docker stop redis103
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck
pnpm --filter @bar/mobile typecheck
```

## 6. Acceptance test plan  *(e2e)*
Executor writes the spec at Step 0, runs it red, commits **only the spec** as `test(BRIEF-103): acceptance (red)` (the lock commit holds test files only — BRIEF-101 lesson). Setup mirrors `test/reservations.e2e-spec.ts` (`seedVenue`, `clearStaffAndVenue`, Owner + Staff sessions, own night per test, Bangkok dates). Whole-bar requests and bookings run 19:00 → next day 02:00 Bangkok unless a row says otherwise; requests are created **before** any Owner whole bar on the same night (the public route refuses a night that already has one), through `POST /api/public/reservation-requests` with `.overrideProvider(ITurnstileVerifier)` → always pass, distinct `X-Forwarded-For` and phones `08000000xx` per request (the public limits), or by SQL `INSERT … status 'requested', source 'guest'` where the limit would get in the way.
| AC | Given | When | Then |
|---|---|---|---|
| 1 | seat request D+3 20:00, 6 guests | Staff confirm T1, T2, release 21:00, deposit 600.00 | AC 1 body; `SELECT kind, method, status, amount FROM reservation_payment` = 1 row as AC 1 |
| 2 | seat request | confirm deposit 0.00 | `depositStatus null`; 0 payment rows |
| 3 | seat request D+4 20:00 (created first), then whole bar D+4 (Owner, booked) · T3 inactive (SQL `UPDATE table_seat SET is_active = false`) · a booked seat booking · a whole-bar request | confirm the D+4 request · confirm with T3 · confirm the booked row · Staff confirm on the whole-bar request | 409 `RESERVATION_CONFLICT` · 400 · 409 `not_pending` · 409 `INVALID_STATE_TRANSITION`; 0 payment rows, statuses unchanged |
| 4 | whole-bar request D+5 19:00–02:00 | Owner confirm fee 5000.00 deposit 3000.00 | AC 4 body; 2 payment rows; `SELECT kind, status, title, starts_at, ends_at, reservation_id FROM event` = 1 private row |
| 5 | whole-bar request D+6 | Owner confirm 0 / 0 | `booked`; 0 payment rows; 1 private event |
| 6 | whole-bar requests D+7, D+8, D+9 (created first) · then seat bookings D+7 20:00 (T1) and 20:30 (T2), no release · Owner whole bar D+8 · ticketed event D+9 20:00–23:00 created and published via `POST /events` + publish (helper as `reservations.e2e-spec.ts:518`) | Owner confirm each request | 409 with `overlapping` = the 2 seat bookings (ordered `starts_at, id`) · = the D+8 whole bar · `[]`; nothing written |
| 7 | seat request · whole-bar request | Owner whole-bar confirm on the seat request · Staff on the whole-bar confirm route | 404 · 403 |
| 8 | seat request · whole-bar request · a booked row | decline each, decline the first again | 200 `declined` ×2 (`guest_phone`, `phone_purge_at` unchanged) · 409 ×2 `not_pending` |
| 9 | none | Owner create whole bar D+10 19:00–23:00 · PATCH to 20:00–01:00 · cancel | event created · event `starts_at` / `ends_at` = 20:00 / 01:00 · event `cancelled` |
| 10 | seat request D+11 · whole-bar request D+13 | `Promise.all` two Staff confirms (T1 / T2) · `Promise.all` two Owner confirms (fee 5000.00, deposit 3000.00) | statuses sorted = `[200, 409]`; `reservation_seat` rows = one seat; ≤ 1 deposit row · `[200, 409]`; 1 private event; 1 fee + 1 deposit row |
| 11 | whole-bar request on night D+12+*i*·10 | `Promise.all` Owner confirm + Staff seat booking create that night 21:00 on T1 (×5) | each pair one success, one 409 |
| 12 | this test's own rows: a seat request confirmed with deposit 600.00 · a whole-bar request confirmed 0 / 0 · a staff booking without deposit | `GET /api/reservations` over those nights | AC 1 row `pending` / `600.00`; others `null` / `null` |
| 13 | an Owner-created whole bar (its private event) | Owner `GET /api/events` · `GET /api/public/events` · `PATCH /api/events/:id` with a valid `EventWrite` body (kind `open`) · `POST …/publish` | listed · absent · 409 · 409 |

Cases already true before the build: none — the 3 routes do not exist; AC 9's event and AC 12's deposit fields are new.

## 7. Run proof  *(runproof)*
Own DB `bar_brief103`, port 3103, `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA` (Cloudflare always-pass):
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
PGPASSWORD=bar psql -h localhost -U bar -d postgres -c 'CREATE DATABASE bar_brief103'
(cd app/backend && PGDATABASE=bar_brief103 pnpm migration:run && PGDATABASE=bar_brief103 pnpm seed:venue)
(cd app/backend && PGDATABASE=bar_brief103 PORT=3103 TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA node --env-file=.env dist/main.js > /tmp/api103.log 2>&1 &)
sleep 15
curl -s localhost:3103/api/health
curl -s -c /tmp/j103 -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3103/api/auth/demo-login
```
Then: a public seat request (tomorrow 20:00, 4 guests) and a public whole-bar request (tomorrow 18:00 → day after 02:00) (`+07:00` in the body, phones `0800000001`, `0800000002`) → 201 ×2 · `POST /api/reservations/<seat>/confirm` (2 seats from `/api/tables`, deposit `600.00`) → 200 `pending` · `POST /api/reservations/whole-bar/<whole>/confirm {"feeAmount":"5000.00","depositAmount":"3000.00"}` → 409 `RESERVATION_CONFLICT` listing the seat booking · decline the whole-bar request → 200 · a second whole-bar request for the night after → confirm `{"feeAmount":"5000.00","depositAmount":"3000.00"}` → 200 · `GET /api/events` → the private event · `PGPASSWORD=bar psql -h localhost -U bar -d bar_brief103 -c "select kind, status, amount from reservation_payment"` → 3 pending rows (seat deposit 600.00; second whole bar fee 5000.00 + deposit 3000.00). Write each call as `curl -s -b /tmp/j103 -X POST -H 'content-type: application/json' -d '<json>' localhost:3103/api/…`. Stop: `kill $(lsof -ti tcp:3103)`. Record outputs in the handoff.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** none. No schema, migration, permission or locked e2e change (Dry Run 2026-12-12: no locked spec counts events or reads deposits; `clearStaffAndVenue` already clears `reservation_payment` → `event` → `reservation`). `design.md` *Slices* / *Code map* rows are the executor-allowed edit (`agent-boundaries.md`, as BRIEF-093 / 100 / 101).
- **Pre-decided** (Source: Field, in session, 2026-12-12 — E④ triage answers, and this brief's Ready OK, unless stated):
  - **P-1 Routes.** `POST /reservations/:id/confirm` and `POST /reservations/:id/decline` (`reservation:write`) · `POST /reservations/whole-bar/:id/confirm` (`event:manage`). Seat confirm on a whole-bar row → 409 `INVALID_STATE_TRANSITION`; the owner route on a seat row → 404 (BRIEF-100 P-3 rule). Decline takes any `requested` row (seat or whole bar) under `reservation:write` (design P2 lists decline there): it writes no money and no event, and staff tell the guest by chat. Confirming a whole bar stays `event:manage` because it sets the fee (design P2 owner actions). Any of them on a row that is not `requested` → 409 `RESERVATION_NOT_OPEN` `not_pending`.
  - **P-2 Bodies** (`.strict()`). Seat confirm: `tableSeatIds` 1–20 unique uuids (required) · `releaseAt` ISO or `null` (key required) · `depositAmount` `MoneySchema` (`contracts/common.ts:6`, exactly 2 decimals). Checked in the service against the locked row, in this order: row lock → scope (whole bar → 409 `INVALID_STATE_TRANSITION`) → status (`not_pending`) → `releaseAt ≤ startsAt` → 400 `VALIDATION_ERROR` (new `releaseNotAfterStart`) · `> startsAt + 12 h` → existing `releaseTooLate` → seats active → night locks → whole-bar overlap. Whole-bar confirm: `feeAmount`, `depositAmount` `MoneySchema`, both required. "> 0" is the numeric value (`'0.00'` = 0). The whole-bar window comes from the locked row (`startsAt`, `endsAt`). Decline: no body. The POS pre-fills `deposit_per_head × headcount`; the server takes the value as sent.
  - **P-3 Pending rows (DR-039 step 1).** Amount > 0 → one `reservation_payment` row (`kind`, `amount`, `method 'promptpay'`, `status 'pending'`, everything else null) in the confirm transaction; amount 0 → no row. `UNIQUE (reservation_id, kind)` holds by construction (a request is confirmed once). E⑥'s "record" may switch `method` to `cash`. `amount` is written once at confirm; nothing in E④ changes it — booking PATCH, headcount change, whole-bar PATCH and cancel leave `reservation_payment` as it is (cancel leaves a `pending` row for E⑥ to resolve, PS1). Amounts stay decimal strings from contract to `NUMERIC` and are never converted to a JS float; "> 0" is decided on the decimal value.
  - **P-4 Private event (R1 ③).** In the same transaction as the whole bar becoming `booked` — owner create (BRIEF-100 path) and request confirm — insert `event` (`kind 'private'`, `status 'published'`, `title 'งานส่วนตัว'`, `category_id` NULL, `starts_at` / `ends_at` = the booking, `reservation_id` = it, no category / poster / performer). Whole-bar PATCH moves the event's times; whole-bar cancel sets the event `cancelled` — both through `save()` (AuditSubscriber). Lock order (BRIEF-100 P-11): reservation row → the private event row (`FOR UPDATE`, by `reservation_id`) → night locks → checks → writes. The title carries no guest name (the CMS list is shared with managers). `event.reservation_id` has no UNIQUE index (`schema.sql:916`): the reservation row lock and the one-time `requested → booked` move are the only guard, so the event is inserted only after that status check. A whole-bar PATCH or cancel on a booking with no private event (entered before E④) skips the event step — no backfill, no migration.
  - **P-5 Deposit in reads (PS7).** Every reservation read (`list`, `view`) LEFT JOINs the `kind 'deposit'` row: `depositStatus` = its `status` (`pending | paid | applied | refunded | forfeited`), `depositAmount` = its amount (2 decimals); no row → both `null`. The fee is not in `Reservation` (E⑥ adds fee reads).
  - **P-6 Checks (I-1, PS6).** Seat confirm: reservation row lock → night locks for the new window `[startsAt, COALESCE(releaseAt, startsAt)]` → active seats → overlapping confirmed whole bar → 409 (no data). Whole-bar confirm: BRIEF-100 P-5 whole-bar check unchanged (seat bookings and other whole bars → `overlapping[]`, a published ticketed event → `[]`), own id excluded. Requests (`requested`) never block. Each transaction calls `nightLock.acquire` exactly once, with its full window; a whole-bar PATCH locks the new window only and moves the event times after the checks. No external call inside confirm / decline; P-7 logs go out after commit. A 23505 on `reservation_payment` is not caught (it would mean the row lock failed): it surfaces as a 500 and the transaction rolls back. A retried confirm or decline returns 409 `RESERVATION_NOT_OPEN` `not_pending` and creates nothing (as BRIEF-100 P-12); W5 disables the button while a request is pending.
  - **P-7 Logs.** `reservation.confirmed id scope` · `reservation.declined id scope` · `event.private_created eventId reservationId` — no names or phones.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent on `main` @ 63bfcfd; every row closed in Rev 1.
| Step | Touches | Needs → exists? | Would block / guess → resolved by |
|---|---|---|---|
| 0 | new spec | patterns `reservations.e2e-spec.ts:44-70`, `reservation-requests.e2e-spec.ts:18-40` ✓ · cleanup order ✓ | windows, creation order, inactive seat, `EventWrite` body, race assertion → §6 |
| 1 | contracts | `ReservationDepositStatusSchema` (5 values) ✓ · `MoneySchema` ✓ · error codes ✓ | money regex vs `MoneySchema` → P-2 reuse |
| 2 | payment entity / port / repo; deposit join | `reservation_payment` DDL + trigger ✓ | types + spec fakes → code map · AC 12 split across steps |
| 3 | event repo + entity | `event.reservation_id` exists, unmapped → entity row · private already 409 in `EventService` ✓ | pre-E④ whole bars → P-4 skip |
| 4 | confirm service, routes, OpenAPI | reusable seat / overlap / lock helpers ✓ | release ≤ start check + order → P-2 |
| 5 | whole-bar confirm | NEST-71 4 deps ✓ | `endsAt` not on the lock row → types row |
| 6 | gates, run proof, design | design rows executor-allowed ✓ | psql line, redis cleanup, run-proof bodies → §5, §7 |

**BR-10 risk:** no deadlock (lock orders traced against `whole-bar-reservation.service.ts`, `reservation.service.ts`, `event.service.ts`) · TX-1 two confirms (AC 10 both halves; no UNIQUE on `event.reservation_id` → status check is the guard, P-4) · TX-2 one night-lock acquire per transaction (P-6) · TX-3/4/5 (P-6) · SEC-4 amounts frozen, decimal strings (P-3) · SEC-1 decline vs confirm permissions (P-1, design P2) · SEC-5 no guest name in the event title or logs.

Whole-brief checks: A gates ✓ · B depends-on merged; nothing else in flight on `modules/events` ✓ · D run proof feasible (always-pass Turnstile key) ✓ · E Read list sections exist ✓.

`Reviewed: subagent · standard · BR gaps 14 closed · 2026-12-12` · `BR-10 risk: subagent · strongest · 6 closed`

**Builder's choice**
| Item | Bound |
|---|---|
| File split, helper and SQL constant names inside `modules/events/` | code-map folders; one class per file; NEST-71 (split services when a constructor passes 5) |
| Unit-test fakes | the `.spec.ts` files |
| e2e helper names | the new spec; behaviour exactly §6 |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write `reservations-confirm.e2e-spec.ts` from §6 → run → red → lock commit (spec only) | red assertion output in the handoff |
| 1 | Contracts (P-2, `depositStatus` enum) + build | contracts gates green |
| 2 | `reservation_payment` entity + port + repository (P-3); deposit join in reservation reads (P-5) | AC 12's null rows green; BRIEF-100 e2e green |
| 3 | Event repository: private insert / lock by reservation / move / cancel; wire into the BRIEF-100 whole-bar create / PATCH / cancel (P-4) | AC 9 green; AC 13 green (event from an Owner-created whole bar) |
| 4 | Seat confirm + decline (P-1, P-2, P-6) + routes + OpenAPI | AC 1–3, 8, AC 10 (seat half) green |
| 5 | Whole-bar confirm (fee + deposit + private event) + route | AC 4–7, AC 10 (whole-bar half), 11, AC 12 in full green |
| 6 | All §5 gates + §7 run proof + design *Slices* E④ + *Code map* rows | all green, outputs recorded, handoff written with *Callers affected* (BRIEF-100 whole-bar paths, reservation reads, event repository) |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). E④ triage answered by Field in session: deposit row only if > ฿0, method `promptpay` · private event on both whole-bar paths · fee and deposit both required ≥ 0 · decline = status only. Number 103 (102 taken by another session, not on this checkout). |
| 1 | 2026-12-12 | Dry Run: BR walk (0 blockers, 14 gaps) and BR-10 (6 gaps) closed. |
| 1 | 2026-12-12 | Ready — Field, in session (03:04, "ready"). |
