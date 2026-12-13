# Handoff — BRIEF-132 Test runs stop pegging the machine

| | |
|---|---|
| **Implementer** | kj (Claude Code) · **Brief revision** 1 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-132-test-cpu-load` (worktree `.worktrees/BRIEF-132`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `80be9b6` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49085721681 (green)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Lint (web) | `pnpm --filter @bar/frontend lint` | 0 | clean |
| Typecheck (web) | `pnpm --filter @bar/frontend typecheck` | 0 | clean |
| Lint / typecheck (mobile) | `pnpm --filter @bar/mobile lint` · `typecheck` | 0 · 0 | clean |
| Unit (web) | `pnpm --filter @bar/frontend test` | 0 | 127 files · 647 passed |
| Unit (mobile) | `pnpm --filter @bar/mobile test` | 0 | 33 suites · 170 passed |
| Export (mobile) | `pnpm --filter @bar/mobile export:check` | 0 | pass |
| Root | `pnpm test` | 0 | 5 tasks successful (backend 813, mobile 170, web 647) |
| e2e | not run — brief §5: no runtime code, no screen | — | — |

## Acceptance lock
No lock (no `e2e` section on this brief).

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `c440ea6` | `app/frontend/vitest.config.mts` `maxWorkers: 2`; `app/mobile/jest.config.js` `maxWorkers: 2`, `watchman: false` (brief P-1, P-2, P-8). Field also approved this exact commit command in session when the auto-mode classifier first blocked it. | 2026-12-13 |
| `Approved-by: Field (session)` | `9d576e9` | `.github/workflows/ci.yml` step split (P-3); root `package.json` `scripts.test` (P-4) — unlocks in brief §9 | 2026-12-13 |

## Pre-handoff review
subagent · standard (sonnet) · 0 Must fixed · 0 Suggest open · 2026-12-13 — "no findings": P-1…P-7 diffs exact, trailers match §9.

## Brief check
pass · 2026-12-13 (execute §1b) — gaps found: 0 · nothing to close. Notes: BRIEF-130 had merged by seed time, so the "Depends on" row is satisfied; `openPolicy` caller line numbers in P-5 are off by one after BRIEF-130 (`:54, :77, …`), harmless (callers identified by name). Gate baseline on `main`: green (CI run on `84dcf6c`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| PoliciesScreen `user` declaration | first line of the test body in the 9 tests that click / type / call `openPolicy`; none in "a list row shows…" (no interaction) | P-5 |

## Questions the brief did not answer
none

## Read beyond the Read list
none

## Run proof
No stack: no runtime code or screen changed. YAML parse check (P-10): `ruby -ryaml` on `.github/workflows/ci.yml` → ok. Mobile watchman (P-10): `grep -c "Recrawled this watch"` on the mobile run logs → `0`. The CI run on S is the proof for AC 3.

## AC check
| AC | Met? | Evidence |
|---|---|---|
| 1 | ✅ | `vitest.config.mts` `maxWorkers: 2`; web run 647/647 green |
| 2 | ✅ | `jest.config.js` `maxWorkers: 2`, `watchman: false`; 170/170 green; Recrawled count 0 |
| 3 | ⏳ | `ci.yml` diff = P-3 exactly; push + PR CI on last commit — see CI run below |
| 4 | ✅ | root `pnpm test` ran 5 packages one at a time (`--concurrency=1`), all green |
| 5 | ✅ | 7 files + `setup.ts` edited per P-5/P-6; the 7 files green 3 runs in a row (62 tests each) |
| 6 | ⚠️ | after numbers complete; before numbers partial — see below |

### AC 6 numbers (`FIELD_KIT_NICE=0`, `run.sh --heavy`, P-9)
| Measure | Before (default workers) | After (2 workers) |
|---|---|---|
| Web `test` | 989 s, **failed** — 126 "Failed to start forks worker" timeouts; 1 file ran | 95 s (first run) · 94 s (final), 647/647 green |
| Mobile `test` | not finished — stopped by hand at 39 min with 9 workers (it printed only 2 suites) | 24 s (first run) · 18 s (final), 170/170 green |
| Root `pnpm test` | not measured | 126 s (`real` 2m4.8s), 5 tasks |
| PoliciesScreen AC-1 (`30_000` kept, P-7) | n/a | 1198 ms · 987 ms · 979 ms (3 runs) |

## Disclosures
- **Spec vs reality gaps:** the "before" runs were taken while the Mac was already swapping (load ~53, swap 5 → 8 GB before and during), so they are an upper bound shaped by memory pressure, not a clean comparison with Field's ~79 s figure. Field stopped other heavy processes afterwards; the "after" numbers were taken at load 8–15.
- **Compromises:** AC 6 "before" for mobile and root is missing. It can be re-measured on a quiet machine by running the old config (`git stash`-free: checkout `origin/main` configs in a temp worktree). Left for the auditor / Field to decide.
- **Callers affected:** none (test config and test files only).
- **Files outside the code map:** none.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** none. `/lesson` row from brief §11 (cap workers fixed, one package at a time, tests must not depend on runner speed) not logged yet — `docs/lessons.md` has uncommitted changes in the main checkout.
