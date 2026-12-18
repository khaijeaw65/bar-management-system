# DR-070 — Metee merges his own frontend / mobile briefs

| | |
|---|---|
| **Status** | Approved — A |
| **Raised by** | Cowork · 2026-12-18 |
| **Brief / Feature** | none — Semester 2 work split |
| **Category** | Process (Field Guard) |

Extends DR-064 (Metee owns his briefs). Decision scope from DR-064 is unchanged; only the merge step moves.

## Context
Semester 2 split (Field, in session, 2026-12-18): Metee builds the frontend (web + staff app) — BRIEF-065, 095, 148 and the Semester 2 features' screens. Field keeps backend, contracts, schema, ML, QA, the thesis and review, and has little review time in January (two presales projects + one IP project). Under DR-064 every merge to `main` still waits for Field's `approve merge`, so Metee's finished, audited frontend work would queue on Field.

## Options

### Option A — Metee approves the merge of his own frontend-only briefs
- **Pros / Cons:** Metee's work lands without waiting on Field / Field no longer sees each frontend PR before it merges (the independent audit and CI still gate every merge).
- **Under the hood:**
  1. Metee's brief reaches audit PASS (independent audit, unchanged — Hard rule 2) and the check named `ci` is green on the PR head.
  2. `pr-review` confirms the diff touches only `app/mobile/**`, `app/frontend/**` and that brief's own docs (brief, audit report, handoff, its feature `ui.md` / `design.md` rows).
  3. Field clicks Approve on GitHub (the `main-review` ruleset requires it and GitHub refuses self-approval) on the `pr-review` verdict — no code re-review.
  4. Metee types `approve merge BRIEF-###`; merge commit only, as today.
  - **Transaction boundary:** none (process only).
  - **Failure & cleanup:** a diff that touches any other path (backend, contracts, schema, `.github`, root config, protected paths) → merge refused, the PR waits for Field's `approve merge`. A merged change later found outside the boundary is reverted and raised as a DR for Field.

### Option B — Keep DR-064 as is *[familiar baseline]*
- **Pros / Cons:** Field sees every PR before it merges / Metee's merges wait on Field's review time.
- **Under the hood:**
  1. Every merge to `main` needs Field's `approve merge`.
  - **Transaction boundary:** none (process only).
  - **Failure & cleanup:** none.

## Recommendation
Option A. Safety on Metee's work already comes from the independent audit and CI, not from Field re-reading each PR; the path check keeps backend, contracts and schema with Field automatically. Field skims merged PRs and new DRs about 15 minutes a week instead of gating each one.

## If Approved — Locks
- Metee may `approve merge` his own briefs when audit is PASS, `ci` is green and the diff stays inside `app/mobile/**`, `app/frontend/**` and that brief's own docs; any other path → Field approves the merge. GitHub's `main-review` ruleset stays (Field's approval click remains the last gate a mistaken agent cannot skip). DR-064's decision scope is unchanged. CLAUDE.md / AGENTS.md *Hard rules* 8 and the `pr-review` skill text follow in a later rules PR (protected paths) — done in the same PR as this DR (Field, in session, 2026-12-18).

---

## Decision — Field only
**Decision:** Approved: A
**Why:** Metee builds the frontend in Semester 2 and Field has little review time in January; audit + CI stay the gate, the path check keeps backend / contracts / schema with Field ("approve"). GitHub ruleset kept: Field gives the approval click only ("A").
**Date:** 2026-12-18 — Field, in session.
