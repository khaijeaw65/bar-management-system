# Handoff — BRIEF-103 Confirm or decline guest requests; pending deposits and fees; private event for a whole bar (events E④)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Sonnet 5.5) · **Brief revision** 1 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-103-events-confirm-decline` (worktree `.worktrees/BRIEF-103`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `953a575` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48868715337

## Gates
Run at the branch tip (before this handoff commit) with `redis103` on 6393 and `PGDATABASE_TEST=bar_test_brief103`.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint | `pnpm --filter @bar/contracts lint` | 0 | |
| Contracts typecheck | `pnpm --filter @bar/contracts typecheck` | 0 | |
| Contracts unit | `pnpm --filter @bar/contracts test` | 0 | 262 passed |
| Backend lint | `pnpm --filter @bar/backend lint` | 0 | oxlint clean · class files OK |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 640 passed |
| Backend e2e | `REDIS_URL=redis://127.0.0.1:6393 PGDATABASE_TEST=bar_test_brief103 pnpm exec vitest run --config ./vitest.config.e2e.ts` (the `test:e2e` script) | 0 | 70 files / 520 passed — the new spec 13 of 13 |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` committed (`be02325`), no diff |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | |

The full e2e ran twice: once at `db6c85a` (70 / 520 green) and again after the last runtime fix (`82f21a8`) and the regenerated OpenAPI — the table above is the second run, 70 / 520 green. No `--no-verify`. The first push of the build commits stopped in the pre-push hook; the second attempt passed (turbo, 9 of 9 tasks) and pushed.

## Acceptance lock
Lock commit **`aa34a6a`** (spec only, pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48865605977 — `lock` ✅ · `checks` ❌ (the two typecheck errors in my own spec, see *Owner approvals*) · `ci` ❌ (follows `checks`). Red output, 13 of 13, all on assertions (setup incl. the public request route works):
```text
× AC 1, 2, 4, 5, 8, 12 … Error: expected 200 "OK", got 404 "Not Found"   (the 3 routes do not exist)
× AC 3, 6 … AssertionError: expected 404 to be 409
× AC 7 … AssertionError: expected 404 to be 403
× AC 9 … AssertionError: expected [] to deeply equal [ { kind: 'private', … } ]   (no private event)
× AC 10 … AssertionError: expected [ 404, 404 ] to deeply equal [ 200, 409 ]
× AC 11 … AssertionError: expected [] to have a length of 1 but got +0
× AC 13 … AssertionError: expected '' not to be ''   (no private event row)
```
Already true before the build: none.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `db6c85a` | `app/backend/test/reservations-confirm.e2e-spec.ts` AC 3: `confirmSeats(booked, …)` → `confirmSeats(booked.id, …)` and `statusOf(booked)` → `statusOf(booked.id)` (two lines). My lock passed `createSeatBooking`'s `{ id }` where a string id was expected: backend typecheck failed (CI `checks` on the lock commit) and the "booked row → `not_pending`" check would have posted to `/reservations/[object Object]/confirm`. Asked in session; Field answered "Approve e2e-change". | 2026-12-12 |

## Pre-handoff review
subagent (Opus, clean context) · strongest · 1 Must fixed (scope was checked after status on the seat confirm → P-2 order, `82f21a8`, new unit case) · 3 Suggest handled in this handoff / Step 6 (OpenAPI regenerated `be02325`, design.md committed `78512da`, disclosures below) · 2026-12-12

## Brief check
pass · 2026-12-12 — gaps found: 0 blocking. Stale `path:line` pointers only (the lock SELECT is `reservation.sql.ts:25-30`, not `:65-70`; the `reservation_id` note in `event.entity.ts` is at `:7`, not `:46-47`) — no effect on the work. Gate baseline on `main` @ 63bfcfd, untouched worktree: contracts lint / typecheck / unit and backend lint / typecheck / unit green. **The e2e baseline on the untouched tree was not recorded**: I started it after the lock commit and stopped it when it was running against a source tree I was already editing (a contaminated run says nothing about `main`). The full e2e at the branch tip is green (above), so nothing in the suite was red at S.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Seat confirm / decline home | new `ReservationConfirmService` (3 injections) | code map names it; `ReservationService` already has 3 and the controller keeps one service per concern |
| Seat checks (`verifySeats`, `verifyNightFree`) | two small private helpers copied into the new service, not shared | NEST-18 allows no module-level functions next to a class; a shared injectable for ~10 lines is more than "simple before complex" |
| `insertPrivate` return | returns the new event id | P-7 needs `eventId` in the after-commit log |
| Whole-bar create / confirm result | `IPrivateBooking { reservationId, eventId }` in `reservations.types.ts` | one named shape for the log (NEST-19, NEST-18) |
| "> 0" test | `isPositiveAmount(amount) = /[1-9]/.test(amount)` in `reservation-fields.ts` | P-3: the decision stays on the decimal string, never a JS number; the contract already guarantees `\d+\.\d{2}` |
| Seat confirm lock | `lockExisting` (404) → scope → `verifyRequested` (not_pending) | P-2 order (scope before status); decline reuses `lockRequested` for both scopes |
| Whole-bar confirm lock | row lock only, then night locks; no event-row lock | a `requested` row has no private event yet, so the P-4 order has nothing to lock there |
| Missing `ends_at` on a whole-bar row | `requestWindow` throws a plain `Error` (500) | the schema does not force it, but every writer sets it; a loud invariant guard, not an invented fallback |
| e2e race / helper names | as §6 | public request creation with `X-Forwarded-For` + phone `08000000NN` per request, always-pass Turnstile override |

## Questions the brief did not answer
- The §6 spec text was clear; the one slip was mine (AC 3's helper return type, above).
- §4 gives some `path:line` pointers that no longer match (see *Brief check*).
- Whether a whole-bar confirm should lock a private event row: left out (nothing to lock), see Builder's choices.

## Read beyond the Read list
- `test/staff-session.ts`, `test/reservation-requests.e2e-spec.ts` (setup, public request helpers, rate-limit keys): §6 says to mirror them.
- `application/event.service.ts`, `domain/ports/event.repository.port.ts`, `event.sql.ts`: the event repository gets four methods; `EventService` is the other caller of that port.
- `infrastructure/http/events.controller.ts`, `packages/contracts/src/schemas/events.ts`: the `EventWrite` body AC 13 sends.
- `scripts/create-openapi-document.ts`: the OpenAPI export needs a stub for each new service.

## Run proof
Stack: compose `postgres` + `redis` (already up) · `CREATE DATABASE bar_brief103` · `PGDATABASE=bar_brief103 pnpm migration:run` exit 0 · `pnpm seed:venue` ("venue seeded"). API: `node --env-file=.env dist/main.js` with `PGDATABASE=bar_brief103 PORT=3103 TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA`. `GET /api/health` → 200 `{"status":"ok","db":"up"}`; owner via `/api/auth/demo-login`. Script and output kept by me outside the repo; the calls, in order (dates D+1 … D+3, Bangkok times):
1. public seat request (D+1 20:00, 4 guests) → **201** `requested`; public whole-bar request (D+1 18:00 → D+2 02:00) → **201** `requested`.
2. `POST /reservations/<seat>/confirm` (2 seats C1, C2, release 21:00, deposit `600.00`) → **200** `booked`, seats C1 + C2, `depositStatus "pending"`, `depositAmount "600.00"`.
3. `POST /reservations/whole-bar/<whole>/confirm {"feeAmount":"5000.00","depositAmount":"3000.00"}` → **409** `RESERVATION_CONFLICT`, `data.overlapping` = the seat booking (id, name, start, seats `["C1","C2"]`).
4. `POST /reservations/<whole>/decline` → **200** `declined`.
5. a second whole-bar request for the night after (D+2 18:00 → D+3 02:00) → **201**; confirm with `5000.00` / `3000.00` → **200** `booked`, `depositStatus "pending"`, `depositAmount "3000.00"`.
6. `GET /api/events` → one `private`, `published` event titled `งานส่วนตัว` with the booking's times.
7. `select kind, status, amount from reservation_payment` → 3 rows, all `pending`: `deposit 600.00` (seat booking), `deposit 3000.00` and `fee 5000.00` (second whole bar).
The API was stopped with `kill $(lsof -ti tcp:3103)` (nothing left on 3103). No screen: UI none.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | e2e AC 1 · `reservation-confirm.service.spec.ts` · run proof 2, 7 | n/a (no screen) |
| 2 | ✅ | e2e AC 2 · unit "no payment for ฿0" | n/a |
| 3 | ✅ | e2e AC 3 (conflict / inactive seat / not_pending / whole-bar request) · unit incl. scope-before-status on a booked whole bar | n/a |
| 4 | ✅ | e2e AC 4 · `whole-bar-reservation.service.spec.ts` confirm · run proof 5–7 | n/a |
| 5 | ✅ | e2e AC 5 · unit | n/a |
| 6 | ✅ | e2e AC 6 (seat bookings ordered, another whole bar, ticketed → `[]`) · run proof 3 | n/a |
| 7 | ✅ | e2e AC 7 | n/a |
| 8 | ✅ | e2e AC 8 (phone and purge date unchanged) · run proof 4 | n/a |
| 9 | ✅ | e2e AC 9 · unit "moves the private event … cancels it" | n/a |
| 10 | ✅ | e2e AC 10, both halves (`[200, 409]`, 1 seat set / 1 event / ≤ 1 fee / ≤ 1 deposit) | n/a |
| 11 | ✅ | e2e AC 11 (5 nights, one 2xx, one 409 `RESERVATION_CONFLICT`) | n/a |
| 12 | ✅ | e2e AC 12 (deposit status / amount; null without; fee never shown) | n/a |
| 13 | ✅ | e2e AC 13 (listed for Owner, absent publicly, PATCH / publish → 409) | n/a |

## Disclosures
- **Spec vs reality gaps:** the locked spec's AC 3 helper bug (fixed with Field's OK, `db6c85a`); stale `path:line` pointers in §4.
- **Compromises:** the two seat helpers are duplicated across `ReservationService` and `ReservationConfirmService` (a few lines each). A booking entered before E④ has no private event, so its PATCH / cancel skip the event step (P-4, no backfill).
- **Callers affected** (shared repositories changed → caller tests re-run): `RESERVATION_SELECT` now LEFT JOINs the `deposit` row, so every reservation read changes shape (`list`, `findById`: `ReservationService`, `ReservationRequestService`, arrive, both whole-bar paths); `markCancelled` now goes through a private `setStatus`; `IEventRepository` gains four methods (`EventService` is the other caller). The full e2e (70 files) is green, including `reservations`, `reservations-arrive`, `reservation-requests`, `events*` and the new spec.
- **Files outside the code map** (brief §4 / §9): `app/backend/src/modules/events/application/reservation-errors.ts` — `releaseNotAfterStart()` (P-2 names the error, §4 does not name the file). The brief file itself is in the diff only through the `docs(BRIEF-103): Ready — Rev 1` commit.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/events-reservations/design.md` (*Slices* E④ → Built, three *Code map* rows) · `docs/api/openapi.json` regenerated · no env keys · no migrations (the tables and columns exist since E①).
