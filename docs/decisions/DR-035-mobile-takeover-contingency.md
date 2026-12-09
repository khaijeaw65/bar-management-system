# DR-035 — Contingency: when mobile briefs fall behind, KJ's executor builds them and Metee follows up

| | |
|---|---|
| **Status** | Pending |
| **Raised by** | Field via Cowork · 2026-12-01 |
| **Brief / Feature** | Mobile briefs in flight: BRIEF-059 (14 commits, last push 2026-11-20), BRIEF-060 / 062 / 065 (seed only, last push 2026-11-16) · Drafts BRIEF-074–077 (`features/staff-order-entry`) · amends DR-008, DR-030 |
| **Category** | Flow/Architecture (team ownership) |

## Context
DR-008 gives `app/mobile/` to Metee; DR-030 lets him build at executor speed with Cowork auditing. Capacity is the constraint: Metee is available evenings only (~10 h/week, 1–4 Dec not yet confirmed), while the mobile queue holds 4 Ready briefs not yet at handoff plus 4 Drafts, and Semester 2 adds staff-app parts of the new modules (CD-23: low stock, เปิดของใหม่, check-in scan, ticket scan, guest intelligence).
When a brief stalls today there is no defined way to move it: nobody else may push to a branch another executor owns, and waiting has no deadline. A stall on a brief another feature depends on becomes a stall on that feature.
This DR defines the trigger, the handover and the roles in advance, so a switch is a routine step instead of a renegotiation.

## Options

### Option A — Keep DR-008 / DR-030 as they are *(familiar baseline)*
- **Pros / Cons:** no process change; Metee keeps full ownership / no deadline on a stalled brief; a switch needs a new discussion each time; delays surface late (at demo prep).
- **Under the hood:**
  1. Metee's executor builds the brief → handoff (S) → Cowork audits → Field `approve merge`.
  2. A stalled brief stays on Metee's branch until he resumes.
  - **Transaction boundary:** one executor per branch (Metee).
  - **Failure & cleanup:** a stalled branch drifts from `main`; whoever resumes merges `origin/main` and resolves conflicts.

### Option B — Pre-agreed trigger → KJ's executor takes the brief, Metee follows up *(recommended)*
- **Pros / Cons:** stalls have a clock; the switch is mechanical; Metee stays in the loop on the surface he knows / adds review + audit load on Field (the same bottleneck as the 9 demo features); Metee's own coding share drops for switched briefs.
- **Trigger (any one):**
  1. A Ready mobile brief has no push for **5 days** while it blocks another brief or a dated milestone.
  2. A mobile brief named in a milestone (e.g. a demo) is not at handoff (S) **5 days before** that milestone.
  3. Metee says he cannot take it (any time, no reason needed).
- **Under the hood (the switch):**
  1. Field states the switch in session for the exact brief(s) → Cowork records it in the brief changelog (`Implementer: kj (<tool>) from <date> — DR-035`).
  2. Metee pushes whatever he has to the brief branch and stops pushing to it. Nothing is lost; history is never rewritten.
  3. KJ's executor resumes in a worktree on the **same branch** (`git fetch` → `git worktree add .worktrees/BRIEF-### feat/BRIEF-###-…`), merges `origin/main`, continues from the last green step. No re-seed, no new lock if the lock commit exists.
  4. Handoff keeps every builder line (Metee's tool and KJ's tool) so `check-audit.sh` sees both.
  5. **Metee follows up:** (a) run proof on his physical device (Android / iOS build he uses) with screenshots in the handoff, (b) reads the diff and leaves a short note in the handoff (*Follow-up review*: what he checked, questions), (c) owns device-specific fixes found in (a) as a small fix round if he has time — otherwise KJ's executor takes them.
  6. Cowork audits as usual (separate tool from both builders, or a declared subagent / fresh session); Field `approve merge`.
  - **Transaction boundary:** one executor per branch at a time — the switch moves the branch from Metee's executor to KJ's; never two pushers on one branch.
  - **Failure & cleanup:** Metee pushes after the switch → KJ's executor merges it as a normal commit (no force-push) and notes it under *Disclosures*. Metee has uncommitted local work → he pushes it to `wip/BRIEF-###-metee` and KJ's executor cherry-picks what it needs. Switch back: same procedure in reverse, on Field's word.

### Option C — Switch all mobile briefs to KJ now
- **Pros / Cons:** no trigger to watch / Field takes the whole mobile queue on top of the 9 demo features right before 14 Dec; Metee loses the surface DR-008 gave him; nothing is stalled on a milestone yet.
- **Under the hood:** steps 1–6 of Option B, applied to every open mobile brief at once.

## Recommendation
Option B. It keeps Metee as owner while his briefs move, and gives a stalled brief a clock (5 days) instead of an open-ended wait. The switch reuses the same branch, worktree, lock and audit rules, so it needs no new tooling. The cost is review and audit load on Field. Mobile is not among the 9 features for 14 Dec, so a switch before the demo should only happen when trigger 3 fires or a mobile brief blocks one of those features. Otherwise it waits until after 14 Dec.

## If Approved — Locks
- `docs/rules/workflow.md` §7 (protected — Field edits), new line: "**Brief takeover (DR-035):** a mobile brief moves to KJ's executor on a trigger (5 days without a push while it blocks a brief or milestone · not at S 5 days before its milestone · Metee asks); same branch, no history rewrite, one pusher at a time; Metee follows up with device run proof + a *Follow-up review* note in the handoff."
- `docs/handoffs/_TEMPLATE.md` (kit template — propose upstream, not a local edit): optional *Follow-up review* section.
- DR-008 rules unchanged otherwise (Metee owns `app/mobile/` decisions; Field reviews every mobile PR).

---

## Decision — Field only
**Decision:** <Approved: A · Approved: B · Approved: C · Approved with change: …>
**Why:** <one or two lines>
**Date:** YYYY-MM-DD
