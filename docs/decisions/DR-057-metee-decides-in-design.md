# DR-057 — Metee decides in-design deviations on his own briefs

| | |
|---|---|
| **Status** | Approved — A |
| **Raised by** | Cowork (Field's planner) · 2026-12-12 |
| **Brief / Feature** | none |
| **Category** | Process (Field Guard) |

## Context
Field is the only decision authority today, so Metee's executor stops on choices that stay inside an approved design (DR-054 dev-client tools button, DR-056 SeatPickTile) and waits for Field. The designs (CD boards / `ui.md`) are approved; these choices do not change what users see or what the system promises.

## Options

### Option A — Delegate (table below) *[new to Field]*
- **Pros / Cons:** removes waits on choices with no user-visible or system-wide effect / Metee's decisions are not reviewed by Field before they land (the audit still sees every `Approved-by: Metee (session)` row).
- **Under the hood:**
  1. Executor hits an in-design deviation → Metee decides in session → records it with the trailer `Approved-by: Metee (session)` in the brief / handoff.
  2. Anything in the right-hand column still follows the normal Field Guard procedure (stop that path → `/new-dr`).
  - **Transaction boundary:** none (process only).
  - **Failure & cleanup:** a delegated decision later found to be outside the table is reverted and re-raised as a DR for Field.

| Metee decides (`Approved-by: Metee (session)`) | Field still decides |
|---|---|
| component names, file split, folder layout | dependency added / removed / upgraded |
| layout details within the approved board | schema, contract, shared enum |
| test fixtures, run-proof method, dev tooling | auth, payment, personal data |
| brief deviations that stay inside the brief's scope | new module, cross-module import, architecture |
| | scope added or cut; any change to an approved design |
| | every locked-e2e change (`e2e-change`) |

### Option B — Keep Field-only *[familiar baseline]*
- **Pros / Cons:** one decision authority, every deviation reviewed / Metee's executor waits on Field for choices with no user-visible effect.
- **Under the hood:**
  1. Executor hits any deviation → stops that path → `/new-dr` → waits for Field.
  - **Transaction boundary:** none (process only).
  - **Failure & cleanup:** none.

## Recommendation
Option A. It removes waits on choices with no user-visible or system-wide effect, and keeps every cross-cutting, money, security and test-lock decision with Field (a builder approving changes to its own locked tests would void the lock). CI already accepts `Approved-by: <name> (session)`.

## If Approved — Locks
- In briefs where Metee is the implementer, Metee decides in-design deviations per the table above; every other Field Guard trigger stays with Field.

---

## Decision — Field only
**Decision:** Approved: A
**Why:** Field wants Metee to own decisions on his own work where the UI is already approved.
**Date:** 2026-12-12 — Field, in session.
