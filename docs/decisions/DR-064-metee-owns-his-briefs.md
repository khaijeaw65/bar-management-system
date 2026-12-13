# DR-064 — Metee owns his briefs

| | |
|---|---|
| **Status** | Approved — A |
| **Raised by** | Cowork · 2026-12-13 |
| **Brief / Feature** | none |
| **Category** | Process (Field Guard) |

Replaces DR-057.

## Context
Field writes the brief and the first design; waiting on Field for every mobile/web decision slows Metee.

## Options

### Option A — Metee decides everything on his briefs
- **Pros / Cons:** removes waits on Field for mobile / web decisions / Field does not review those decisions before they land (the independent audit still checks every `Approved-by: Metee` trailer).
- **Under the hood:**
  1. Metee decides everything on his briefs inside `app/mobile/**` and `app/frontend/**`: dependencies, design, scope / AC within the brief, brief edits, locked-e2e changes.
  2. Field keeps `app/backend/**`, `app/packages/contracts/**`, `docs/schema.sql`, server-side auth / payment / personal data, architecture, FRD scope and every merge to `main`.
  - **Transaction boundary:** none (process only).
  - **Failure & cleanup:** a decision found outside the boundary is reverted and raised as a DR for Field.

### Option B — Keep DR-057 (in-design only) *[familiar baseline]*
- **Pros / Cons:** Field sees every design, dependency and e2e change first / Metee keeps waiting on Field.
- **Under the hood:**
  1. Anything outside the approved design stops → `/new-dr` → waits for Field.
  - **Transaction boundary:** none (process only).
  - **Failure & cleanup:** none.

## Recommendation
Option A. Field's job on Metee's work becomes brief + design + merge; the independent Cowork audit stays the check.

## If Approved — Locks
- From Ready, Metee decides every Field Guard trigger on his own briefs that stays inside `app/mobile/**` and `app/frontend/**`; backend, contracts, schema, server-side auth / payment / personal data, architecture, FRD scope and merges to `main` stay with Field.

---

## Decision — Field only
**Decision:** Approved: A
**Why:** Field's job on Metee's work becomes brief + design + merge; independent Cowork audit stays the check ("ให้เค้าตัดสินใจงานเองเลย Field แค่ทำ brief กับ design").
**Date:** 2026-12-13 — Field, in session.
