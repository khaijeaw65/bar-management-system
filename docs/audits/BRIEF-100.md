# Audit — BRIEF-100 Staff bookings: list, book, edit, extend, cancel and "guest arrived" (events slice E②)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-11 |
| **Brief revision** | 1 · **Audited S** `053a49e` · **Lock commit** `bdba127` |
| **Flags** | concurrency/tx · personal data (owner-accepted oversize) → TX-1…6 · SEC-1…6 |
| **Recommendation** | PASS |

Read from the main checkout by ref (`git diff main...feat/BRIEF-100-events-staff-bookings`, `main` @ `097802f`, already merged into the branch as `b862ed2`). Implementer tool: Claude Code — not the auditing tool.

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1–A16 (+5b, 6b, 11b, 14b) | pass | handoff *AC check*: each AC mapped to a named case in `reservations.e2e-spec.ts` / `reservations-arrive.e2e-spec.ts` with outcome assertions (rows, bodies, socket event, purge dates); run proof covers create, list, extend, arrive, `GET /visits`, whole-bar 409 with `overlapping[]` |
| T1 | pass | every §6 row has a test asserting the outcome; failure cases in AC 2, 3, 5, 5b, 7–9, 11, 11b, 13, 14, 14b |
| T2 | pass | lock `bdba127` = first `test(BRIEF-100): acceptance (red)`; red output is assertions (404s / lengths); net diff since lock = one line (`reservations-arrive.e2e-spec.ts:105`, `data.id` → `data.visit.id`) in `df5b02b` with `Approved-by: Field (e2e-change)` + *Owner approvals* row (DR-051 A); no `.skip` / `.only` |
| P1 | pass | protected paths: the brief (seed `4ac6e32`), `events-reservations/design.md` (*Slices* E② + *Code map*; I-1 / P2 lines are Cowork's Field-OK'd edits carried from the seed), `ui.md` (same), `docs/decisions/DR-051…` (`Approved-by: Field (decision)` in `ee3fad2`), handoff |
| P2 | pass | runtime code ↔ `runproof` · contracts / error data ↔ `guard` · no screens |
| P3 | pass | files outside §4 disclosed with reasons (`whole-bar-reservation.service.ts`, `reservation-fields.ts`, `reservation-errors.ts`, `reservation.rows.ts`, night-lock spec, DR-051, spec docs, merged `app/ml/**`) |
| F: TX-1 | pass | per-night advisory lock `hashtextextended('reservation-night:' …)` over every Bangkok date of the window (`reservation-night-lock.typeorm.ts:17-30`), taken before every P-5 check and in `EventService` PS4; AC 6, 6b, 15 race ×5 nights each; idempotent creates (AC 16) |
| F: TX-2 | pass | existing rows loaded `FOR UPDATE OF r` (`reservation.sql.ts:30`) before checks and night locks (`reservation.service.ts:82-96`); `EventService` keeps event row → night locks |
| F: TX-3 | pass | arrive uses the visit insert's `ON CONFLICT DO NOTHING` → `taken` → 409 `SEAT_IN_USE`; no 23505 caught (handoff review) |
| F: TX-4 | pass | `announceOpened` after commit (`reservation.service.ts:66-69`); no external call inside |
| F: TX-5 | pass | creates replay by key (AC 16); arrive / cancel / extend retries per P-12 (owner-accepted) |
| F: TX-6 | pass | handoff *Callers affected*: events e2e 17/17, `venue.e2e`, full run 477/477; frontend + mobile typecheck for the widened error data |
| F: SEC-1 | pass | 9 routes on `@RequirePermissions` (`reservation:write` / `event:manage`); AC 14, 14b (row-scope rules) |
| F: SEC-2 | pass | single venue; seats validated active by SQL; arrive seat ∈ booking (AC 11) |
| F: SEC-3 · SEC-4 · SEC-6 | n/a | no token, money or origin change; `visit.opened` uses the existing staff room |
| F: SEC-5 | pass | phone absent from logs (run proof: 0 hits), `overlapping[]` (run proof) and error data; P-9 notes for Redis replies and cancelled rows |
| R1 | pass | NEST-01 (lock SQL in infrastructure), NEST-02 ports (`IReservationRepository`, `IReservationNightLock`, `IVisitOpener`), NEST-45, NEST-50, NEST-53 (one lock statement), NEST-55, NEST-56, NEST-70 (service split), NEST-71 |
| D1 | pass | design *Slices* E² + *Code map*; I-1 enforcement row now names the per-date lock and its race test (AC 6) |
| D2 | pass | gates with exits on own DB + Redis, lock proof, run proof file, Builder's choices in bounds, 2 questions, callers affected, P-9 E③ dependency restated |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | Arrive and cancel take only the row lock, not the night lock (handoff Q1) — consistent with P-6 ("writes that run P-5"); the P-11 wording listed them too. Behaviour is safe either way. | `reservation.service.ts:66` | accept; tidy P-11 wording in E④'s brief |
| 2 | `risk` | A seat deactivated at the same instant as an arrive gets the visit module's 404 instead of the brief's 400 (handoff Q2). | `visit.service.ts` `openReserved` | accept · or map 404 → 400 in E④ |
| 3 | `risk` | List and `overlapping[]` cap at 500 with no "truncated" signal; if `announceOpened` throws after commit the client sees 500 although the arrive committed (same shape as `VisitService.open`). | handoff *Pre-handoff review* | accept · or add to the checklist |
| 4 | `risk` | Phones on staff bookings persist until E③'s purge job merges (P-9). | brief P-9 | keep E③ next in the events chain before real guest data |
| 5 | `risk` | Cowork-owned: `events-reservations/design.md` *As-is* still "None — new feature" (E① and E② now built). | `design.md:15` | apply on a docs branch after merge |

## Next
▶️ **Next → Claude Code (host)** · model standard · effort low — audit PASS, package the report
```text
ship BRIEF-100
```
