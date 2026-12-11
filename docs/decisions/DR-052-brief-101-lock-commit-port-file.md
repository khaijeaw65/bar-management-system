# DR-052 — BRIEF-101: the acceptance-lock commit carries one non-test file, so the CI lock check fails

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | kj (Claude Code, executor) · 2026-12-12 |
| **Brief / Feature** | `BRIEF-101` · `docs/features/events-reservations/design.md` *Slices* E③ |
| **Category** | Brief deviation (acceptance lock) |

## Context
The "acceptance lock" is the first commit `test(BRIEF-101): acceptance (red)`: the e2e tests written before the build, frozen so later work cannot weaken them. The workflow (`docs/rules/workflow.md:89`, step 2) says that commit holds **test files only**. CI enforces it with `scripts/field-kit/check-lock.sh`.

The brief says otherwise in §6: "the lock commit also adds `domain/ports/turnstile-verifier.port.ts` (the abstract class only, no behaviour)". The executor followed the brief. The lock commit `10e2366` therefore contains:
- `app/backend/test/reservation-requests.e2e-spec.ts`
- `app/backend/test/phone-purge.e2e-spec.ts`
- `app/backend/src/modules/events/domain/ports/turnstile-verifier.port.ts` ← not a test file

CI run https://github.com/khaijeaw65/bar-management-system/actions/runs/48836076727 → job `lock`: `lock: FAIL — lock commit 10e2366 touches non-test files: …/turnstile-verifier.port.ts`. The check always takes the *first* lock commit, so no later commit can fix this. The branch cannot pass the required `ci` check as it stands.

Why the port was there: the request spec overrides the bot check with a fake through the `ITurnstileVerifier` class token. Without that class, the spec fails on a missing import, not on an assertion, and the workflow asks for red on assertions.

Nothing else is affected. Every gate is green at the branch tip (full e2e 69 files / 507 tests), and the run proof passed.

## Options

### Option A — Re-cut the branch once: port in its own commit just before the lock *[familiar baseline: the normal commit order]*
- **Pros / Cons:** the lock is test-only, so CI's `lock` job passes with no exception. The port still exists before the lock, so every red stays an assertion and the brief's intent holds. The final code is byte-identical. / It rewrites the brief branch's history once with a force-push to `feat/BRIEF-101-events-guest-requests` (never `main`), which the workflow normally forbids. All commit SHAs after the seed change, so the lock SHA in the handoff changes too.
- **Under the hood:**
  1. From the seed `5998f1c`: commit `feat(BRIEF-101): ITurnstileVerifier port (before the lock, DR-052)`, containing only the port file.
  2. Commit the two specs, unchanged, as `test(BRIEF-101): acceptance (red)`: the new lock.
  3. Cherry-pick the build commits in order (contracts → Turnstile → limiter → requests → purge → docs). No content changes.
  4. Check `git diff <old tip> <new tip>` is empty. Run `bash scripts/field-kit/check-lock.sh` locally, then `git push --force-with-lease`.
  5. In the handoff, record the old and new lock SHAs, this DR, and the CI run on the new lock.
  - **Transaction boundary:** n/a (git history only).
  - **Failure & cleanup:** if the diff in step 4 is not empty, do not push; the old branch is still on the remote. The old SHAs stay reachable by reflog until GC. No audit has read them yet.

### Option B — Keep the history; list BRIEF-101 in `LEGACY_BRIEFS` in `.github/workflows/ci.yml`
- **Pros / Cons:** no history rewrite, one line in CI config. / This turns off the entire lock check for this brief, including the check against later edits to locked tests and the `.only` / `.skip` scan. It uses a list that exists for briefs seeded before the lock existed, which this brief is not. `.github/**` is protected, so it needs Field's OK on the exact diff (`Approved-by: Field (session)`). Someone must also remember to remove the entry after merge.
- **Under the hood:**
  1. Field OKs a one-line edit to `ci.yml:119` that adds `BRIEF-101`.
  2. The executor commits it with the trailer. CI `lock` then prints "skip".
  3. After merge, a follow-up removes the ID (workflow.md:234).
  - **Transaction boundary:** n/a.
  - **Failure & cleanup:** if the entry is never removed, the check stays off for any future branch named BRIEF-101.

### Option C — Allow a port stub in the lock commit inside `check-lock.sh` *[new to Field]*
- **Pros / Cons:** fixes the rule for every future brief that needs a DI token in its lock. / `scripts/field-kit/**` is kit enforcement and can never be unlocked by a brief, so this goes through a field-kit plugin session and `/sync-rules`. That is slow, and it weakens a check that is simple today.
- **Under the hood:**
  1. A field-kit session widens `TEST_RE` (or adds an allow-list for `domain/ports/*.port.ts` holding only an abstract class).
  2. `/sync-rules` brings the new script into this repo, and the brief branch merges `main`.
  - **Transaction boundary:** n/a.
  - **Failure & cleanup:** until it lands, the branch stays red.

## Recommendation
Option A. It is the only option that leaves CI's lock check fully on for BRIEF-101, and it changes no code. The cost is one force-push to an unaudited feature branch. Option B switches the check off rather than satisfying it. Option C is the right long-term question for the kit, so it is logged as a lesson rather than blocking this brief. Future briefs should put a DI token the e2e needs in a commit before the lock. The Dry Run (BR walk) should flag "lock commit adds non-test files".

## If Approved — Locks
none. The workflow rule "lock commit = test files only" (`docs/rules/workflow.md:89`, `scripts/field-kit/check-lock.sh` `TEST_RE`) stays as is. Hits for the term in protected docs: `docs/rules/workflow.md:89`, `scripts/field-kit/check-lock.sh:6,48`. No change under A.

---

## Decision — Field only
**Decision:** Approved: A — re-cut the BRIEF-101 branch once: the port in its own commit before a test-only lock, the build commits replayed unchanged, force-push to the brief branch only.
**Why:** keeps CI's lock check fully on for BRIEF-101 and changes no code.
**Date:** 2026-12-12 · recorded by the executor (Claude Code) on Field's explicit instruction in session ("Approve Option A")
