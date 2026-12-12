# DR-051 — BRIEF-100: fix one wrong field path in the locked arrive test (AC 11)

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork (on the builder's report, Claude Code) · 2026-12-11 |
| **Brief / Feature** | `BRIEF-100` · `docs/features/events-reservations/design.md` |
| **Category** | Brief deviation (locked acceptance test) |

## Context
The acceptance test for "guest arrived on a seat that already has a walk-in" (AC 11) is locked since the red commit `bdba127`. One assertion reads the walk-in's visit id from the wrong place.

- `app/backend/test/reservations-arrive.e2e-spec.ts:105`: `expect((await visitsOn(t6)).map((visit) => visit.id)).toEqual([walkIn.body.data.id]);`
- `POST /api/visits` (staff "open table") answers `{ visit, attached }` (`app/packages/contracts/src/schemas/visits.ts:96-104`, `attached` at `:102`). So the id is `walkIn.body.data.visit.id`; `walkIn.body.data.id` is `undefined`.
- Result: the assertion compares `[<real id>]` with `[undefined]` and fails, although the behaviour it checks is right. The same test's other checks pass: 409 `SEAT_IN_USE`, the booking stays `booked`, and exactly one visit (the walk-in's) is on T6. The builder reports 476 of 477 e2e green, this line being the only red.

A locked acceptance test changes only with Field's OK and a commit trailer `Approved-by: Field (e2e-change)` (`docs/rules/agent-boundaries.md`).

## Options

### Option A — Fix the field path in the locked test *[familiar baseline]*
- **Pros / Cons:** the test then checks what AC 11 says (the only visit on T6 is the walk-in's); a one-token change, no behaviour change / touches a locked file (audited as a net diff since the lock).
- **Under the hood:**
  1. Builder edits `:105` to `[walkIn.body.data.visit.id]` — nothing else in the file.
  2. Commits it alone as `test(BRIEF-100): AC 11 reads the walk-in visit id from { visit } (DR-051)` with trailer `Approved-by: Field (e2e-change)`, and adds an *Owner approvals* row in the handoff.
  3. Re-runs the full e2e; `check-lock.sh` accepts the trailer.
  - **Transaction boundary:** n/a (test code only).
  - **Failure & cleanup:** if the line still fails after the fix, the behaviour is wrong after all — the builder stops (2-attempt rule) and reports; the edit stays as a correct test.

### Option B — Leave the test, change the API answer
- **Pros / Cons:** no locked-file edit / changes a built, shared contract (`POST /visits` is used by the POS and mobile) to fit one test line — a contract change for a test bug.
- **Under the hood:**
  1. Flatten `OpenVisitResult` to put `id` at the top level → contracts, controller, frontend and mobile callers change.
  - **Transaction boundary:** unchanged.
  - **Failure & cleanup:** every consumer of `{ visit, attached }` breaks until updated.

## Recommendation
Option A. The behaviour AC 11 describes already holds; only the assertion's field path is wrong. Changing a shared contract to fit a test (B) is the wrong way round.

## If Approved — Locks
none — a one-line correction in `app/backend/test/reservations-arrive.e2e-spec.ts:105`, committed with `Approved-by: Field (e2e-change)` and listed in the BRIEF-100 handoff *Owner approvals*.

---

## Decision — Field only
**Decision:** Approved: A — fix `reservations-arrive.e2e-spec.ts:105` to `walkIn.body.data.visit.id`, nothing else.
**Why:** the behaviour AC 11 checks already holds; only the assertion's field path is wrong.
**Date:** 2026-12-11 · recorded by Cowork on Field's explicit instruction in session ("option A", 22:33)
