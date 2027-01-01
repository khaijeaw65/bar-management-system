# DR-071 — Metee takes his work from spec to PR

| | |
|---|---|
| **Status** | Approved — A |
| **Raised by** | Cowork · 2027-01-01 |
| **Brief / Feature** | none |
| **Category** | Process (Field Guard) |

Amends DR-064. Replaces the merge step of DR-070. Revised before merge (Field, 2027-01-02).

## Context
Under DR-064 Field writes both the brief and the first design for Metee's work. The brief step now waits on Field while the remaining work for Metee is frontend web and mobile with its own specs.

## Selected (by KJ)
| Question | Selected |
|---|---|
| Who writes Metee's briefs | Metee, from the spec — his frontend web and remaining mobile work only |
| Field's part | The spec, with CD as part of it; Metee may change the design during implementation |
| Execution | Metee: brief, build, audit |
| Audit | Metee, in a fresh session / subagent |
| Before merge | Field's side pulls the branch and reviews it like a tech lead reviewing a junior's work — not a spot-check |
| Field review before Ready | Not needed unless a blocker applies |
| Dependencies that need Field | Version / peer conflicts, or effects outside his app |
| Backend, contracts, schema, auth / payment / personal data, FRD scope | Field, as before |

## Options

### Option A — Metee writes and readies his own briefs
- **Pros / Cons:** no wait on Field / a brief that drifts from the spec is caught only at audit, after the code exists.
- **Under the hood:**
  1. Metee drafts the brief from the feature spec and CD in a planning session.
  2. Dry Run; Metee marks it Ready (proposed: Metee runs the Dry Run).
  3. A blocker stops that path only and goes to Field.
  - **Transaction boundary:** none (process only).
  - **Failure & cleanup:** scope drift found at audit → Metee fixes the brief and code; a change outside his boundary is reverted and raised as a DR.

### Option B — Metee drafts, Field approves Ready *[familiar baseline]*
- **Pros / Cons:** drift is caught before code / Metee waits on Field.
- **Under the hood:**
  1. Metee drafts → Field reads → Ready.
  - **Transaction boundary:** none.
  - **Failure & cleanup:** none.

## Recommendation
Option A. Metee's fresh-session audit, Field's code review before merge and the existing boundary are the checks.

## If Approved — Locks
- (added 2027-01-02) Metee audits his own briefs in a fresh session or subagent; Field's side pulls the branch and reviews it before merge as a tech lead reviews a junior's work — whole diff, tests, every AC, boundary and trailers; Field gives `approve merge` (proposed). DR-070's merge step no longer applies. An accepted oversize and an unlock of a protected file outside his app stay with Field (proposed).
Field unlocks `CLAUDE.md` and `AGENTS.md`; in both, in the "Metee owns his briefs" paragraph:

- Replace "Field writes the brief and the first design (CD board / `ui.md`) for briefs where Metee is the implementer." with:
  "For his frontend web and mobile work, Metee writes his own briefs from the feature spec and marks them Ready without Field review; Field still writes the first design (CD board / `ui.md`), which Metee may change during implementation, recording the change in the brief."
- Add: "Blockers that go to Field: a change to `app/packages/contracts/**`, `app/backend/**` or `docs/schema.sql`; a dependency with a version or peer conflict or an effect outside his app; server-side auth / payment / personal data; architecture; FRD scope."
- In "dependencies there", read: "dependencies there that have no conflict and no effect outside his app".
- In "**Approved** =", (a): a Ready brief written by Metee counts for decisions inside his boundary; anything outside it still traces to Field.

(proposed) Also:
- A brief needs a Confirmed spec; a Draft spec goes back to Field.
- A `pnpm-lock.yaml` change from adding a non-conflicting package inside his app is not by itself a blocker.
- Design source snapshots stay untouched (protected); changes are recorded in the brief / `ui.md`.
- Check `docs/rules/agent-boundaries.md` (Metee's briefs) and `workflow.md` for the same wording in the same docs PR.

---

## Decision — Field only
**Decision:** Approved: A (including the items marked proposed)
**Why:** Metee briefs his own frontend and mobile work from the spec; important blockers still come to Field.
**Date:** 2027-01-01 — Field, in session.
**Revision 2027-01-02:** Metee audits on his side; Field's side does a full code review before merge.
