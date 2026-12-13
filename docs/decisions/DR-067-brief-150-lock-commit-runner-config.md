# DR-067 — BRIEF-150: the acceptance-lock commit carries the Playwright config, so the CI lock check fails

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | kj (Claude Code, executor) · 2026-12-14 |
| **Brief / Feature** | `BRIEF-150` · `docs/features/events-reservations/design.md` *Slices* W2, W3 |
| **Category** | Brief deviation (acceptance lock) |

## Context
The "acceptance lock" is the first commit `test(BRIEF-150): acceptance (red)`: the e2e tests written before the build, frozen so later work cannot weaken them. The workflow (`docs/rules/workflow.md` 3.3) says that commit holds **test files only**. CI enforces it with `scripts/field-kit/check-lock.sh` (its `TEST_RE` pattern accepts only `*.spec.*`, `*.test.*` and files under `test/`, `e2e/`).

BRIEF-150 §9 *Guard — unlocks* says the opposite for one file: "`app/frontend/playwright.config.ts` — in the Step 0 lock commit only: `webServer.env` gains `NEXT_PUBLIC_TURNSTILE_SITE_KEY`". The executor followed the brief. The lock commit `7a8455c` therefore contains:
- `app/frontend/e2e/public-site.spec.ts`
- `app/backend/test/cors-expose-headers.e2e-spec.ts`
- `app/frontend/playwright.config.ts` ← the Playwright runner config, not a test file

CI run https://github.com/khaijeaw65/bar-management-system/actions/runs/49139233139 → job `lock`: `lock: FAIL — lock commit 7a8455c touches non-test files: app/frontend/playwright.config.ts`; the required `ci` check fails with it (the `checks` job passed). The script always takes the *first* lock commit, so no later commit can fix this: the branch cannot pass `ci` as it stands.

Why the line was there: the public forms render the Cloudflare Turnstile widget only when the site key is set, and the e2e runner must start the web app with that key. The config already counts as locked from the lock onwards (the script locks "the test-runner configs present at the lock"), so the key only has to exist by the lock — it does not have to be *in* the lock commit.

This is the same problem as DR-052 (BRIEF-101, a DI port file in the lock commit), approved there as Option A. Nothing else is affected: every local gate is green at the branch tip (web unit 801, `public-site.spec.ts` 22/22, backend unit 933, `cors-expose-headers.e2e-spec.ts`, bans) and the run proof passed.

## Options

### Option A — Re-cut the branch once: the config line in its own commit just before a test-only lock *[familiar baseline: DR-052's approved fix]*
- **Pros / Cons:** the lock is test-only, so CI's `lock` job passes with every check still on. The key exists before the lock, so the config is locked with it and the red run stays valid (it ran with the key set). The final tree is byte-identical. / It rewrites the brief branch's history once with a force-push to `feat/BRIEF-150-public-site` (never `main`), which the workflow normally forbids. Every SHA after the base changes, so the handoff records old and new SHAs. BRIEF-150 §9's wording "in the Step 0 lock commit only" is not followed literally (the line moves one commit earlier).
- **Under the hood:**
  1. New base `origin/main` (today `2115d82`; the old branch already merged it at `d818863`). Cherry-pick the seed `5e83e52` (`docs(BRIEF-150): Ready — Rev 2`).
  2. Commit only the `playwright.config.ts` line as `test(BRIEF-150): Turnstile test site key in the e2e runner (before the lock, DR-067)`.
  3. Commit the two specs exactly as in `7a8455c` as `test(BRIEF-150): acceptance (red)`: the new lock.
  4. Cherry-pick, unchanged and in order, `96b6801 … d0c6fe4` (the Retry-After, client, mock, rules, home, Turnstile, Rev 3 brief `Approved-by: Field (session)`, demo images, the e2e-change `Approved-by: Field (e2e-change)`, table form, whole-bar form, docs commits) plus this DR's commit; the merge `d818863` is not replayed (the new base already holds `main`).
  5. Check `git diff <old tip> <new tip>` is empty; run `bash scripts/field-kit/check-lock.sh` locally (expect "lock: pass"); then `git push --force-with-lease origin feat/BRIEF-150-public-site`.
  6. The handoff records the old and new lock SHAs, this DR, and the CI run on the new lock.
  - **Transaction boundary:** n/a (git history only).
  - **Failure & cleanup:** if step 5's diff is not empty or the lock check fails, nothing is pushed; the old branch stays on the remote unchanged. A local tag `brief-150-pre-recut` keeps the old tip reachable. No audit has read the old SHAs.

### Option B — Keep the history; list BRIEF-150 in `LEGACY_BRIEFS` in `.github/workflows/ci.yml`
- **Pros / Cons:** no history rewrite, one line of CI config. / It turns off the whole lock check for this brief — the check against later edits to the locked spec (this branch has one approved e2e-change) and the `.only` / `.skip` scan included. The list is meant for briefs seeded before the lock existed. `.github/**` is protected, so Field must OK the exact diff (`Approved-by: Field (session)`), and someone must remove the entry after merge.
- **Under the hood:**
  1. Field OKs a one-line edit to `ci.yml:130` adding `BRIEF-150`.
  2. The executor commits it with the trailer; CI `lock` prints "skip".
  3. After merge, a follow-up removes the ID.
  - **Transaction boundary:** n/a.
  - **Failure & cleanup:** if the entry is never removed, the check stays off for any later branch named BRIEF-150.

### Option C — Let `check-lock.sh` accept a runner config in the lock commit *[new to Field]*
- **Pros / Cons:** fixes the rule for every future brief whose e2e needs a runner setting. / `scripts/field-kit/**` is kit enforcement, never unlockable by a brief: it goes through a field-kit plugin session and `/sync-rules`, and the branch stays red until then.
- **Under the hood:**
  1. A field-kit session lets `CONFIG_RE` files pass the lock commit's test-only check.
  2. `/sync-rules` brings the script into this repo; the brief branch merges `main`.
  - **Transaction boundary:** n/a.
  - **Failure & cleanup:** until it lands, `ci` stays red on this branch.

## Recommendation
Option A, as DR-052 chose. It keeps every part of CI's lock check on for BRIEF-150 and changes no file content; the cost is one force-push to an unaudited feature branch. Option B switches the check off instead of satisfying it. Option C is the lasting question (the Dry Run did not flag "lock commit adds a non-test file" although DR-052 had shown it), so it goes to `/lesson` rather than blocking this brief: briefs should place any runner or DI file the e2e needs in a commit before the lock.

## If Approved — Locks
none. The rule "lock commit = test files only" (`docs/rules/workflow.md` 3.3 step 2, `scripts/field-kit/check-lock.sh` `TEST_RE`) stays as is; under A nothing in a protected doc changes. Hits for the term: `docs/rules/workflow.md` (3.3 step 2), `scripts/field-kit/check-lock.sh:6,48,55-56`.

---

## Decision — Field only
**Decision:** Approved: A — re-cut the BRIEF-150 branch once: the `playwright.config.ts` line in its own commit before a test-only lock, every other commit replayed unchanged on `origin/main`, force-push to the brief branch only.
**Why:** keeps CI's lock check fully on for BRIEF-150 and changes no file content (as DR-052).
**Date:** 2026-12-14 · recorded by the executor (Claude Code) on Field's explicit choice in session ("A: re-cut once")
