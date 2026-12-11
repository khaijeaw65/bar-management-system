# Handoff — BRIEF-100 Staff bookings: list, book, edit, extend, cancel and "guest arrived" (events slice E②)

| | |
|---|---|
| **Implementer** | kj (Claude Code · Opus 5.5) · **Brief revision** 1 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-100-events-staff-bookings` (worktree `.worktrees/BRIEF-100`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `053a49e` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48815638068

## Gates
`main` moved during the build (BRIEF-097, PR #166 → `097802f`). It was merged as `b862ed2`; it touches only `app/ml/**` and docs, and no file on this branch, so no reconcile was needed. The gates below ran in brief §5 order.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint · typecheck · unit | `pnpm --filter @bar/contracts lint` · `… typecheck` · `… test` | 0 · 0 · 0 | lint clean · typecheck passed · 234 tests passed |
| Backend lint · typecheck · unit | `pnpm --filter @bar/backend lint` · `… typecheck` · `… test` | 0 · 0 · 0 | lint clean, `class files OK` · typecheck passed · 556 tests passed |
| Backend e2e (full) | `REDIS_URL=redis://127.0.0.1:6390 PGDATABASE_TEST=bar_test_brief100 pnpm --filter @bar/backend test:e2e` | 0 | 64 files, 477 tests passed (run on `ee3fad2`, after the DR-051 line). Before DR-051 the same command on `660c0f4` gave 476/477, the one red line being the locked-test field path |
| OpenAPI check | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` matches the export |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | passed (`api-error.ts` widened) |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | passed |
| Acceptance lock | `bash scripts/field-kit/check-lock.sh` | 0 | `lock: pass — BRIEF-100 locked at bdba127 (7 files incl. runner config)`; `reservations-arrive.e2e-spec.ts` matches approved `df5b02b` |

e2e isolation, as brief §5: own database `bar_test_brief100` and own Redis (`docker run --rm --name redis100 -p 6390:6379 redis:7-alpine`). Static and unit gates ran on `660c0f4`; after that the branch gained only the DR-051 test line (`df5b02b`), the DR file and the `app/ml` / docs merge, so the e2e is the gate that re-ran. No `--no-verify` used.

## Acceptance lock
Lock commit `bdba127` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48810514217 — red, as expected before the build. Local red output: 20 failed, 0 passed. Every failure was an assertion (the routes did not exist), none an import or syntax error.
```text
FAIL test/reservations.e2e-spec.ts        AC 1–5, 6b, 7–9, 13, 14b, 16 → expected 201 "Created" / 400 / 409, got 404 "Not Found"
                                          AC 6, AC 15 → AssertionError: expected [] to have a length of 1 but got +0
                                          AC 14 → AssertionError: expected 404 to be 403
FAIL test/reservations-arrive.e2e-spec.ts AC 10, 11, 11b, 12 → expected 201 "Created", got 404 "Not Found"
Tests  20 failed (20)
```
Already true before the build: none.

Changes to locked files after the lock: one line, approved — see *Owner approvals*.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `df5b02b` | `app/backend/test/reservations-arrive.e2e-spec.ts:105` (AC 11): `walkIn.body.data.id` → `walkIn.body.data.visit.id` — `POST /visits` answers `{ visit, attached }`; nothing else (DR-051 Option A) | 2026-12-11 |
| `Approved-by: Field (decision)` | `ee3fad2` | `docs/decisions/DR-051-brief-100-arrive-test-visit-id.md` (written by Cowork, decision by Field 22:33) | 2026-12-11 |

How it came up: after the build, the full e2e was 476/477. The one red line compared `[<walk-in visit id>]` with `[undefined]`; the other checks of the same case (409 `SEAT_IN_USE`, booking still `booked`, exactly one visit on T6) passed. Raised to the planner (Field: "raise to planner"), decided as DR-051 A.

## Pre-handoff review
`subagent · general-purpose (Sonnet, a different tier from the builder's Opus) · 0 Must · 2 Should (both handoff disclosures, done below) · 12 Note · 2026-12-11`. CODE-1…4 ran on `git diff main...HEAD` at `660c0f4`. No code change came out of it.
- **Should #12 (CODE-3):** files outside the §4 code map → listed under *Disclosures*.
- **Should #14:** run-proof outputs and the AC 11 test-line explanation → *Run proof* and *Owner approvals*.
- **Notes carried here:**
  - The list and the `overlapping[]` read are capped at 500 (P-4) and do not say when they hit the cap.
  - If `announceOpened` throws after commit, the client gets a 500 although the arrive committed. This is the same after-commit shape as `VisitService.open`.
  - Seat activity on create / PATCH is a plain read. A seat deactivated in the same instant could still be booked. Arrive re-checks the seat under `FOR SHARE` inside `openReserved`.
  - Confirmed: lock order (row → night locks; EventService: event row → night locks), no 23505 caught, no emit inside a transaction, all 9 routes on `@RequirePermissions`, phone kept out of logs and conflict data, no migration.

## Brief check
`pass · 2026-12-11 · gaps 0` (execute §1b). `check-brief.sh` passed and every Read-list section exists. Walking the steps against BR-1…BR-10 left nothing to guess. Two places were settled by existing patterns, not by guessing: body keys are required-nullable as in `EventWriteSchema`, and arrive / cancel take no night lock because P-6 locks writes that run P-5. Gate baseline on `main` @ `382bf3d`, untouched worktree: green. Contracts 227 · backend unit 534 · backend e2e 62 files / 457 · openapi:check · frontend + mobile typecheck.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split inside `modules/events/` | `ReservationService` (seat routes + arrive) and `WholeBarReservationService` (owner routes); pure helpers in `application/reservation-fields.ts`; the shared `DomainException`s in `application/reservation-errors.ts`; row mappers in `infrastructure/persistence/reservation.rows.ts`; SQL in `reservation.sql.ts` | one class per file (NEST-18); one service would pass 300 lines (NEST-70) |
| Night-lock statement | one `SELECT count(pg_advisory_xact_lock(…)) FROM unnest($1::text[])` over the ascending date list | NEST-53 (no query per date); a function scan keeps the array order, so the order is the same in every transaction |
| `overlapping[]` read limit | 500, the list cap | NEST-53; bounded anyway by the ≤ 24 h whole-bar window |
| Unit-test fakes | in-memory port subclasses in each `.spec.ts`; one extra spec for the night-lock date list | the module's `.spec.ts` files |
| e2e helper names | `bangkokDay`, `local`, `plus`, `as` / `asOwner` / `asStaff`, `seatBody`, `wholeBarBody`, `expectOneWinner`, `visitsOn`, `reservationRow` | inside the 2 new specs; behaviour exactly §6 |

## Questions the brief did not answer
1. **Night locks on arrive and cancel.** P-11 lists arrive and cancel among the writes that "then take the P-6 date lock(s)". P-6 itself says the lock is taken by "every reservation write that runs P-5". Arrive and cancel run no overlap check, so they take only the row lock. A cancel racing a seat create still gives a consistent answer either way: the seat create sees the whole bar as booked (409), or cancelled (201).
2. **`openReserved` seat lock.** P-8 checks the seat in the reservation service first (400). `openReserved` still calls the existing `requireActiveSeat` (`FOR SHARE`), so a deactivation racing the arrive cannot slip between the check and the insert. In that race it answers the visit module's 404.

## Read beyond the Read list
- `events.controller.ts` (Idempotency-Key pattern), `visits.controller.ts` (`@CurrentUser`, the `{ visit, attached }` response), `visit.typeorm-repository.ts` (`INSERT … ON CONFLICT`), `table-seat` reads: P-8 / P-3 wiring.
- `test/staff-session.ts`, `test/route-coverage.ts`, `test/route-permissions.e2e-spec.ts`, `test/venue.e2e-spec.ts` (socket helpers): e2e setup, and to confirm that no route registry needs a new row.
- `scripts/create-openapi-document.ts`, `common/openapi/api-enveloped.ts`, `common/persistence/row-values.ts`, `common/time-label.ts`.

## Run proof
Brief §7 on the Docker Compose `postgres` + `redis` (already up), own database `bar_brief100`, port 3100, `node dist/main.js` built by `openapi:export` at `21631e8` (same runtime code as HEAD). `migration:run` → all migrations applied · `seed:venue` → "venue seeded". Outputs are saved in `.field-kit/proof/runproof-BRIEF-100.txt` (untracked):
- `GET /api/health` → 200 `{"status":"ok","db":"up"}`.
- `POST /api/auth/demo-login {"role":"owner"}` → 200 `{"ok":true}`.
- `GET /api/tables` → 14 seats (C1–C8, T1–T6). A = T1, B = T2.
- `POST /api/reservations` on T1 for 2026-12-12 20:00–21:00 +07:00, 4 guests, with a phone → 201: `booked`, `source staff`, `seats [{T1}]`, `depositStatus null`, `depositAmount null`.
- `POST /api/reservations` on T2 at 20:30, no release, no phone → 201.
- `GET /api/reservations?from=2026-12-12T00:00:00%2B07:00&to=2026-12-13T00:00:00%2B07:00` → 200, both rows ordered by `startsAt`.
- `POST …/<T1 booking>/extend {"minutes":30}` → 200, `releaseAt` 21:00 → 21:30 (`14:30Z`).
- `POST …/<T1 booking>/arrive {"tableSeatId":"<T1>"}` → 200, `reservation.status arrived`, `visitId` set, `headcount 4`.
- `GET /api/visits/<visitId>` → 200, `guestLabel "คุณเอ"`, `openedVia "pos"`, `state open`, opener "Demo เจ้าของ".
- `POST /api/reservations/whole-bar` 2026-12-12 19:00 → 2026-12-13 02:00 → 409 `RESERVATION_CONFLICT`, `data.overlapping` = both bookings (`id`, `guestName`, `startsAt`, `seats ["T1"]` / `["T2"]`), no phone.
- API log: `reservation.created id=… scope=seats` ×2 and `reservation.arrived id=… scope=seats`; the test phone appears 0 times in the log.
- API stopped (`lsof -ti tcp:3100 | xargs kill`).

No screen work (UI none), so no screenshots.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `reservations.e2e-spec.ts` AC 1 (body, `phone_purge_at` = start + 30 d / null) · `reservation.service.spec.ts` · run proof create | n/a (no screen) |
| 2 | ✅ | `reservations.e2e-spec.ts` AC 2 (8 bodies, count 0) · `reservations.test.ts` (contracts) | n/a |
| 3 | ✅ | `reservations.e2e-spec.ts` AC 3 (create · PATCH · extend 409; cancelled 201; arrived 409) · `reservation.service.spec.ts` | n/a |
| 4 | ✅ | `reservations.e2e-spec.ts` AC 4 · `whole-bar-reservation.service.spec.ts` | n/a |
| 5 | ✅ | `reservations.e2e-spec.ts` AC 5 (two seat bookings listed in order; another whole bar listed) · run proof | n/a |
| 5b | ✅ | `reservations.e2e-spec.ts` AC 5b (`overlapping: []`, count 0) | n/a |
| 6 | ✅ | `reservations.e2e-spec.ts` AC 6 (×5 nights, one 201 + one 409) and AC 6b (PATCH vs whole bar, ×5) | n/a |
| 7 | ✅ | `reservations.e2e-spec.ts` AC 7 (seat set replaced, purge recomputed, note blank → null; cancelled / arrived → `not_pending`) | n/a |
| 8 | ✅ | `reservations.e2e-spec.ts` AC 8 (+30 · from start +15 · whole bar 409 `INVALID_STATE_TRANSITION`) · run proof extend | n/a |
| 9 | ✅ | `reservations.e2e-spec.ts` AC 9 | n/a |
| 10 | ✅ | `reservations-arrive.e2e-spec.ts` AC 10 (visit row, reservation `arrived` + `visit_id`, `visit.opened` on the staff socket) · run proof arrive + `GET /visits` | n/a |
| 11 | ✅ | `reservations-arrive.e2e-spec.ts` AC 11 (400 · 409 `SEAT_IN_USE`, booking `booked`, only the walk-in's visit · `not_pending`) and AC 11b (deactivated seat → 400, no visit) · `visit.service.spec.ts` `openReserved` | n/a |
| 12 | ✅ | `reservations-arrive.e2e-spec.ts` AC 12 (whole bar on C1); `reservations.e2e-spec.ts` AC 14b staff arrive on a whole bar | n/a |
| 13 | ✅ | `reservations.e2e-spec.ts` AC 13 (`[from, to)`, cancelled included, PS7 fields + phone; bad date and > 31 days → 400) · run proof list | n/a |
| 14 | ✅ | `reservations.e2e-spec.ts` AC 14 (Staff on whole-bar routes 403 ×3; no-group user 403 ×9; unknown id 404 ×6) and AC 14b (staff writes on whole bar 409 ×3, row unchanged; owner route on a seat row 404) | n/a |
| 15 | ✅ | `reservations.e2e-spec.ts` AC 15 (publish vs whole bar, ×5 nights) · `event.service.spec.ts` night-lock case | n/a |
| 16 | ✅ | `reservations.e2e-spec.ts` AC 16 (owner PATCH / cancel; replay on both POSTs returns the same body, one row each) | n/a |

## Disclosures
- **Spec vs reality gaps:** none open. The one locked-test line was fixed under DR-051.
- **Compromises:** none. The 500-row caps and the after-commit announce are noted under *Pre-handoff review*.
- **Callers affected:**
  - `EventService` (PS4 now takes the night locks inside its transaction): `events-cms`, `events-public` and `events-schema` e2e re-ran, 17/17, and they pass in the full run.
  - `VisitService` (new `openReserved`; `open`, `insertOrAttach` and `announceOpened` unchanged): `venue.e2e-spec.ts` re-ran and passes in the full run.
  - `ErrorData` / `ApiErrorDataSchema` widened: frontend and mobile typecheck green.
- **Files outside the code map** (brief §4 / §9):
  - `app/backend/src/modules/events/application/whole-bar-reservation.service.ts` (+ `.spec.ts`): owner routes split out of `ReservationService` (NEST-70). Listed in the design.md code map.
  - `app/backend/src/modules/events/application/reservation-fields.ts`, `reservation-errors.ts`: pure helpers and `DomainException` factories shared by both services (Builder's choice: file split).
  - `app/backend/src/modules/events/infrastructure/persistence/reservation.rows.ts`: row mappers (same).
  - `app/backend/src/modules/events/infrastructure/persistence/reservation-night-lock.typeorm.spec.ts`: unit test for the Bangkok date list.
  - `docs/decisions/DR-051-brief-100-arrive-test-visit-id.md`: the approved decision (Owner approvals).
  - `docs/features/events-reservations/ui.md` (confirm-whole-bar row) and `design.md` I-1 / P2 rows: Cowork's edits with Field's OK (brief P-6), carried from `main` in the seed commit `4ac6e32`.
  - `app/ml/**`, `docs/**/BRIEF-097*`, `docs/features/ml-insight/design.md`: arrived through the `origin/main` merge `b862ed2`, not this brief's work.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:**
  - `docs/features/events-reservations/design.md`: *Slices* E② marked built (audit pending), plus *Code map* rows.
  - `docs/api/openapi.json` regenerated: 9 new operations, `ApiError` data widened, nothing removed.
  - No migration and no env key.
  - Before real guest data: E③ (phone purge job) must merge, as P-9 says.
