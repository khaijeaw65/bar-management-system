# Audit — BRIEF-103 Confirm or decline guest requests; pending deposits and fees; private event for a whole bar (events slice E④)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header) · **Date** 2026-12-12 |
| **Brief revision** | 1 · **Audited S** `953a575` · **Lock commit** `aa34a6a` |
| **Flags** | concurrency/tx (money-adjacent SEC-4) → TX-1…6 · SEC-1, SEC-2, SEC-4, SEC-5 |
| **Recommendation** | PASS |

Read from the main checkout by ref (`main` @ `63bfcfd` is an ancestor of the branch). Implementer tool: Claude Code — not the auditing tool.

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1–A13 | pass | handoff *AC check*: each AC → a named case in `reservations-confirm.e2e-spec.ts` (13/13) + unit specs; run proof: seat confirm 200 `pending 600.00` · whole-bar confirm 409 listing the seat booking · decline 200 · second whole bar 200 + private event `งานส่วนตัว` · 3 pending `reservation_payment` rows |
| T1 | pass | every §6 row asserts rows / bodies / statuses; races sorted `[200, 409]`; failure cases AC 3, 6, 7, 8, 10, 11, 13 |
| T2 | pass | lock `aa34a6a` = first `test(BRIEF-103): acceptance (red)`, spec only; red output assertions; net diff since lock = two lines in AC 3 (`booked` → `booked.id`) in `db6c85a` with `Approved-by: Field (e2e-change)` + *Owner approvals* row; no `.skip` / `.only` |
| P1 | pass | protected paths: the brief (seed `8c36ed7`), `design.md` (*Slices* E④ + *Code map* only, `78512da`), handoff; the e2e-change trailer as above |
| P2 | pass | runtime ↔ `runproof` · contracts ↔ `guard` · no screens, no schema |
| P3 | pass | outside §4: `reservation-errors.ts` (`releaseNotAfterStart`, named by P-2) — disclosed |
| F: TX-1 | pass | row `FOR UPDATE` then the one-time `requested → booked` check; AC 10 both halves (one seat set, one private event, ≤ 1 fee / deposit row); `UNIQUE (reservation_id, kind)` backstop |
| F: TX-2 | pass | seat confirm order: lock → scope → status → release → seats → night locks → overlap → write (`reservation-confirm.service.ts:47-56`, pre-handoff fix `82f21a8`); whole-bar PATCH / cancel: reservation row → private event row → night locks (`whole-bar-reservation.service.ts:84-100`); AC 11 race ×5 nights |
| F: TX-3 | pass | no constraint error caught (P-6) |
| F: TX-4 | pass | no external call; logs after commit (`reservation-confirm.service.ts:34-44`) |
| F: TX-5 | pass | retry → 409 `not_pending` (AC 8, AC 10), accepted per P-6 |
| F: TX-6 | pass | handoff *Callers affected*: `RESERVATION_SELECT` deposit join (all reservation reads), `markCancelled` via `setStatus`, 4 new event-repository methods; full e2e 70 / 520 green |
| F: SEC-1 | pass | confirm seat / decline `reservation:write`, whole-bar confirm `event:manage`; AC 7 (403 / 404) |
| F: SEC-2 | pass | seats validated active; reservation loaded by id + scope check |
| F: SEC-4 | pass | amounts written once in the confirm transaction (`writePendingDeposit`, `insertPending`); "> 0" decided on the decimal string (`/[1-9]/` over `MoneySchema`), never a JS number; nothing in E④ edits them |
| F: SEC-5 | pass | private event title fixed `งานส่วนตัว`, no guest name; logs carry ids + scope; public list excludes `private` (AC 13) |
| R1 | pass | NEST-02 (`IReservationPaymentRepository`), NEST-18, NEST-19, NEST-50 (`save()` for event move / cancel), NEST-55, NEST-71 (new `ReservationConfirmService`, 3 deps) |
| D1 | pass | design *Slices* E④ + *Code map*; I-1 still enforced on every new write path (night locks + overlap) |
| D2 | pass | gates with exits, lock story, run proof, Builder's choices in bounds, disclosures, callers affected |

## Findings
None.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | The e2e baseline on untouched `main` was not recorded (the run was stopped once the tree was being edited). The tip is green 70 / 520 twice, so nothing is hidden — but the "red on main" comparison is missing. | handoff *Brief check* | accept |
| 2 | `taste` | `verifySeats` / `verifyNightFree` are copied between `ReservationService` and `ReservationConfirmService` (a few lines each). | `reservation-confirm.service.ts` | accept · or extract when E⑥ touches them |
| 3 | `taste` | A whole-bar row without `ends_at` throws a plain `Error` (500) in `requestWindow` — every writer sets it, so it is an invariant guard. | `whole-bar-reservation.service.ts` | accept |
| 4 | `risk` | Brief §4 `path:line` pointers had drifted (`reservation.sql.ts:65-70` → `:25-30`; `event.entity.ts:46-47` → `:7`). Planner error (Cowork); no effect on the work. | brief §4 | none — note for the next brief |
| 5 | `risk` | Cowork-owned: `events-reservations/design.md` *As-is* still says no events built (E①–E④ now built). | `design.md:15` | apply on a docs branch after merge |

## Next
▶️ **Next → Claude Code (host)** · model standard · effort low — audit PASS, package the report
```text
ship BRIEF-103
```
