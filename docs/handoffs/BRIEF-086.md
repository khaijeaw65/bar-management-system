# Handoff — BRIEF-086 CI: lint waits for workspace builds (fix DEFECT-016)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-11 |
| **Branch** | `fix/BRIEF-086-ci-lint-build-order` (worktree `.worktrees/BRIEF-086`) |
| **Status** | Audit PASS (Cowork, re-audit round 2 on S `29164fe`, 2026-12-11 — `docs/audits/BRIEF-086.md`). Round 1 on `bc0844b` was BLOCKED only on AC 3, cleared by merging `main` after BRIEF-085. |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `29164fe` (after merging `main`; first S was `bc0844b`, CI run 48666599011 red on `enums.test.ts` as expected) · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48667548245


## Gates
From clean caches, per §5 (Rev 3): `rm -rf app/packages/contracts/dist app/mobile/.expo/cache/eslint` then the command below. `--no-verify` was not used.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Install | `pnpm install` | 0 | |
| Lint · typecheck · test (all packages) | `pnpm turbo run lint typecheck test --force --continue --concurrency=1 --ui=stream` | 1 | 12 / 13 tasks green. Every `lint` and `typecheck` passes, with 0 `import/no-unresolved`. Tests: backend 301 · frontend 371 · mobile 48 · contracts 145 passed + **1 failed** (`enums.test.ts` "matches every CREATE TYPE in docs/schema.sql"), the expected `main` red from §5. BRIEF-085 P-17 fixes it. |

**Seed baseline** (`b132e98`, before Rev 3): the Rev 2 gate command (`--force`, full parallel) failed on 4 test tasks. `contracts` failed on the known `enums.test.ts` red. Backend, frontend and mobile tests timed out under the load (`data-source.spec.ts` 5 s timeout, `OrdersBoard.test.tsx`, `GroupsScreen.test.tsx`, `layout-auth-gate.test.tsx` 56 s). Run one at a time, the same three were green (backend 301 · frontend 371 · mobile 48). That run was not a code red, so I stopped before the seed commit and Field set Rev 3 Ready with `--concurrency=1 --continue` and the `enums.test.ts` baseline exception. Mobile lint passed in that baseline run: DEFECT-016 is a race, and this time it was won.

## Acceptance lock
none — `Sections on` = `runproof` `guard` (no `e2e` / `repro`), so CI `lock` passes with "no e2e/repro section" (`scripts/field-kit/check-lock.sh:37-38`).

## Owner approvals
none — `turbo.json` is unlocked by brief §9 (P-2). The brief and DEFECT-016 moved in at the seed as packaging.

## Pre-handoff review
self-review · 0 Must / 0 Suggest. The diff is one 3-line block in `turbo.json`, identical to P-2 (`git diff origin/main -- turbo.json`). No subagent: there is no code to review beyond the pre-decided line.

## Brief check
`pass · 2026-12-11` — Rev 2 Dry Run by a fresh agent, gaps closed. Rev 3 after the seed baseline (see Gates), Field OK "Ready Rev 3, continue".

## Builder's choices
none

## Questions the brief did not answer
- **AC 3 depends on BRIEF-085 in practice.** A `turbo.json` change marks every package as affected, so CI runs `@bar/contracts#test`, which is red on `main` until BRIEF-085 merges. Rev 3 noted the local red but still lists AC 3 as reachable now. It isn't.
- **The §5 gate needed `--concurrency=1`**: running the whole workspace at once with `--force` times tests out on a laptop. Future briefs with an all-package gate should say so up front.

## Read beyond the Read list
- `scripts/field-kit/check-lock.sh` — whether `repro` forces a lock commit (it does), during the Dry Run fix.
- `docs/rules/agent-boundaries.md:45-82` — defect file naming, packaging vs unlock.

## Run proof
§7, recorded verbatim.

**Before** (seed `d095618`, `turbo.json` unchanged):
```text
$ command 1
[]
$ command 2
exit=1
ls: app/packages/contracts/dist/index.js: No such file or directory
  1:34  error  Unable to resolve path to module '@bar/contracts'  import/no-unresolved
  6:8  error  Unable to resolve path to module '@bar/contracts'  import/no-unresolved
  2:43  error  Unable to resolve path to module '@bar/contracts'  import/no-unresolved
✖ 3 problems (3 errors, 0 warnings)
```
**After** (Step 1 `854b132`):
```text
$ command 1
["@bar/contracts#build"]
$ command 2
exit=0
app/packages/contracts/dist/index.js
@bar/contracts:build: cache bypass, force executing …  → tsc -p tsconfig.build.json
@bar/mobile:lint: cache bypass, force executing …       (runs after the build; 0 problems)
```

## AC check
| AC | Met? | Evidence | Screenshot |
|---|---|---|---|
| 1 | ✅ | command 1: `[]` → `["@bar/contracts#build"]` | n/a (no screen) |
| 2 | ✅ | command 2: `exit=1` + 3 × `import/no-unresolved`, no `dist/` → `exit=0`, `dist/index.js` rebuilt by turbo first | n/a |
| 3 | ⛔ blocked | `ci` on S runs `@bar/contracts#test`, which fails on `main`'s `enums.test.ts` until BRIEF-085 merges. To unblock: merge PR #150, then `git merge origin/main` here, push, and record the green run. | n/a |
| 4 | ✅ | `git diff origin/main -- turbo.json`: only `"lint": {}` → the 3-line P-2 block | n/a |

## Disclosures
- **Spec vs reality gaps:** AC 3 vs `main`'s red (above).
- **Compromises:** none.
- **Callers affected:** every `lint` task (backend, frontend, mobile) now waits for `@bar/contracts#build`. All lints green in the gate run. Contracts' own lint is unchanged.
- **Files outside the code map:** none (`turbo.json`, DEFECT-016 status rows at the seed, this handoff).
- **Out-of-scope defects found:** none new. The local `main` checkout has a stale mobile `node_modules` (brief §2 Out); `pnpm install` fixes it.
- **Living docs updated / env keys / migrations to run:** none.

### Merge of main — new S (audit option (a))
- PR #150 (BRIEF-085) merged to `main` as `9d11837`, 2026-12-11. It fixes `enums.test.ts` (BRIEF-085 P-17).
- `git fetch && git merge origin/main` → merge commit `baa67af`, no conflicts. `main` touches no BRIEF-086 file (`turbo.json`, DEFECT-016, brief, handoff).
- Gates re-run from clean caches (§5 command): exit 0, **13 / 13 tasks green**. Tests: contracts 167 · backend 321 · frontend 371 · mobile 48. 0 `import/no-unresolved`. Command 1 still prints `["@bar/contracts#build"]`.
- AC 3: the CI run on the new S is linked in the *Work commit* line above.
- Re-audit scope (per the audit's option (a)): A3 and the merge diff only.
