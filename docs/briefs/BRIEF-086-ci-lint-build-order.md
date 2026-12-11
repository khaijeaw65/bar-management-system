# BRIEF-086 — CI: lint waits for workspace builds (fix DEFECT-016)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Defect |
| **Link** | `Defect: DEFECT-016` → [DEFECT-016](../defects/DEFECT-016-ci-lint-build-order.md) |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | none (`main` @ `b132e98`) · **Unblocks** none (BRIEF-085's PR #150 was re-run and does not wait for this) |
| **Sections on** | `runproof` `guard` |
| **UI** | none |
| **Run with** | build: standard / low · audit: standard / low |
| **Flags** | none |

## 1. Goal
CI should give the same lint result for the same code. Today `@bar/mobile#lint` can start before `@bar/contracts` has written its `dist/`. Mobile's ESLint rule `import/no-unresolved` then fails at random (DEFECT-016). After this brief, every `lint` task waits for the build of the workspace packages it depends on, the same way `test` and `typecheck` already do.

## 2. Scope
**In:** `turbo.json`: the `lint` task gets `"dependsOn": ["^build"]`.
**Side effect (intended, harmless):** backend, frontend and mobile `lint` now each wait for `@bar/contracts#build` (`tsc -p tsconfig.build.json`). That build is cheap, needs no env vars and is usually a cache hit. Contracts' own `lint` gains no dependency, and no `next build` / `nest build` is pulled in, because nothing depends on frontend or backend. Only mobile's lint result changes (DEFECT-016 §3).
**Out:**
- Mobile ESLint config (DEFECT-016 option B, not chosen).
- `.github/workflows/ci.yml`: unchanged. Its step `pnpm turbo run lint typecheck test --filter="...[origin/main]"` picks up the new dependency by itself.
- The stale mobile `node_modules` in the main checkout. It is a local install gap that `pnpm install` fixes, not a repo defect.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Run proof command 1 (§7) | `@bar/mobile#lint` lists `@bar/contracts#build` in its `dependencies` (before: `[]`) |
| 2 | Run proof command 2 (§7): contracts `dist/` and the mobile ESLint cache removed, then mobile lint through turbo | exit 0, and `dist/` exists again (before: exit 1 with 3 × `import/no-unresolved '@bar/contracts'`) |
| 3 | S is pushed | GitHub Actions `ci` is green on S. A `turbo.json` change marks every package affected, so backend e2e and the OpenAPI check run too. |
| 4 | `git diff origin/main -- turbo.json` | the only change is the `lint` entry, exactly as P-2 |

## 4. Code map
| File | Owns |
|---|---|
| `turbo.json` | task graph: the `lint` entry (`turbo.json:20`) |
| `docs/defects/DEFECT-016-ci-lint-build-order.md` | moved in at the seed with `Status: In progress` and `Fixed by: BRIEF-086` (workflow §3.3 seed step 3). Not edited after that. |
| `docs/handoffs/BRIEF-086.md` | new — the handoff (S) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/defects/DEFECT-016-ci-lint-build-order.md` | all (short) | repro, root cause, option A |
| `turbo.json` | whole file (22 lines) | the line to change; `test` / `typecheck` (`:14-19`) are the layout precedent |
| `app/packages/contracts/package.json` | `:7-21` (`main`, `types`, `exports`, `scripts.build`) | why lint needs `dist/` |
| `.github/workflows/ci.yml` | `:74-75`, `:115-117` | the CI step that runs the graph; `ci` needs `checks` + `lock` |

## 5. Gates
Run from the worktree root. Clear the caches first so that nothing is replayed from the turbo cache, which is shared across worktrees, or from the ESLint cache:
```bash
pnpm install
rm -rf app/packages/contracts/dist app/mobile/.expo/cache/eslint
pnpm turbo run lint typecheck test --force --continue --concurrency=1 --ui=stream
```
`--concurrency=1`: all packages' tests at once overload a laptop, and backend, frontend and mobile tests time out (seed run 2026-12-11: `data-source.spec.ts` 5 s timeout, `OrdersBoard.test.tsx`, `layout-auth-gate.test.tsx`). Run one at a time, they are green (backend 301, frontend 371, mobile 48). `--continue` so one red never hides another.
`test:e2e` is not a local gate: no backend code changes, and `turbo.json` has no `test:e2e` task. CI runs backend e2e on S anyway (AC 3).

**Seed baseline:** run the gates once at the seed. Two reds are expected and are not a stop. Record them in the handoff and go on:
- DEFECT-016 itself: `@bar/mobile#lint` with `import/no-unresolved '@bar/contracts'` (only when the race is lost).
- `@bar/contracts#test`: 1 failure, `enums.test.ts` "matches every CREATE TYPE in docs/schema.sql". This red is already on `main`, and BRIEF-085 fixes it (P-17, PR #150, not merged yet). If BRIEF-085 merges first, `git merge origin/main` before S and this red goes away.

Any other red is a stop.

## 7. Run proof  *(runproof)*
Run both commands **before** Step 1 (on the seed) and **after** Step 1. Record every output in the handoff.

Command 1, the task graph:
```bash
pnpm exec turbo run lint --filter=@bar/mobile --dry=json | jq -c '.tasks[] | select(.taskId=="@bar/mobile#lint") | .dependencies'
```
Before: `[]` · after: `["@bar/contracts#build"]`.

Command 2, mobile lint with no contracts `dist/`. The ESLint cache is cleared too, because `expo lint` caches results, errors included:
```bash
rm -rf app/packages/contracts/dist app/mobile/.expo/cache/eslint
pnpm exec turbo run lint --filter=@bar/mobile --force --ui=stream; echo "exit=$?"
ls app/packages/contracts/dist/index.js
```
- Before: `exit=1` with 3 × `import/no-unresolved '@bar/contracts'` (`src/__tests__/mocks/tickets.test.ts:1:34`, `src/lib/api/auth.ts:6:8`, `src/lib/api/client.ts:2:43`), and `ls` fails.
- After: `exit=0`, and `ls` finds `dist/index.js`, because turbo ran `@bar/contracts#build` first.

After the "before" run, rebuild contracts (`pnpm --filter @bar/contracts build`) so Step 1 starts from a normal tree.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `turbo.json` (root config): the `lint` entry only, exactly as P-2. Nothing else in the file.
  The brief and DEFECT-016 move in at the seed as packaging (`agent-boundaries.md`, *Packaging is not editing*). The DEFECT-016 `Status` / `Fixed by` rows are set in that same seed commit (workflow §3.3 seed step 3), so they need no unlock.
- **Pre-decided:**
  - **P-1** Fix option A, on the shared `lint` task for every package. No per-package `@bar/mobile#lint` override, and no ESLint config change. — Source: Field, in session (DEFECT-016 fix pick), 2026-12-11.
  - **P-2** Exact layout, matching `test` / `typecheck` (`turbo.json:14-19`):
    ```json
        "lint": {
          "dependsOn": ["^build"]
        }
    ```
    — Source: Field, in session (DEFECT-016 option A text), 2026-12-11. Layout follows the file's own precedent.
  - **P-3** No new or upgraded package. — Source: DEFECT-016 option A. A dependency change would need a DR.
  - **P-4** Commit messages: seed `docs(BRIEF-086): Ready — Rev 3` · Step 1 `fix(BRIEF-086): lint waits for workspace builds` · handoff `docs(BRIEF-086): handoff`. — Source: workflow §3.3; `fix` is allowed by `.githooks/commit-msg:13` and fits `Type: Defect`.
  - **P-5** Briefs in flight: this is the third, alongside BRIEF-065 and BRIEF-085 (workflow §3.4 allows two). No code-map overlap (Dry Run check B). — Source: Field, in session ("Ready + exception"), 2026-12-11.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh agent (general-purpose subagent with only this brief and the repo, 2026-12-11, Rev 1). Its rows, with the resolution of each:

| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | new worktree from `origin/main` `b132e98`; brief + defect moved in; DEFECT-016 status rows | `turbo` 2.11.2 (root `package.json:18`), `--dry=json` / `--filter` / `--force` exist, `jq` 1.7.1; repro 1 prints `[]`; the 3 mobile value imports match | `repro` on → CI `lock` needs a test-file lock commit (`check-lock.sh:37-45`) → **Sections on = `runproof` `guard`**; proof moves to §7 · `\|` in table cells breaks the commands → **§7 code blocks** · ESLint cache masks repro 2 (`@expo/cli` lint caches, `.expo/cache/eslint`) → **`rm -rf` the cache in §5 / §7** · the seed gate run may be red because of DEFECT-016 → **§5 seed baseline note** · when the defect status is edited → **seed commit (§9)** |
| 1 | `turbo.json:20` | unlocked; a dry run against a scratch copy shows `@bar/mobile#lint` → `["@bar/contracts#build"]`; backend / frontend / mobile lint gain contracts build, contracts lint gains nothing | layout → **P-2** · commit type → **P-4** · effect on other packages → **§2 side-effect line** |
| 2 | new `docs/handoffs/BRIEF-086.md` | gate scripts exist (root `package.json`); turbo cache is shared across worktrees (`.turbo/cache` of the main checkout) | "from a clean dist" is not a command, and turbo would replay from its cache → **§5 exact commands with `rm -rf` + `--force`** · order vs §3.3 → **Step 2 rewritten: handoff = S, push, CI URL appended** · AC 3 log-order evidence is weak (grouped logs) → **AC 3 = `ci` green on S; AC 1 proves the graph** · CI runs backend e2e and OpenAPI → **noted in AC 3** |

Other Dry Run notes, resolved: §9 listed the brief and defect as "unlocked" (they are packaging) → fixed · defect file named `DEF-16` → renamed `DEFECT-016-ci-lint-build-order.md` (`agent-boundaries.md:52`) · third brief in flight → **P-5**, Field's OK at Ready · `--ui=stream` added so the output can be pasted · repro 2 "after" needs `--force` (else turbo restores `dist/` from cache) → in §7.

**Builder's choice**
| Item | Bound |
|---|---|
| none | — |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | root `package.json` (`turbo` `^2.0.0` at `:18`; turbo 2.11.2 installed) | pass |
| B | Depends-on merged · no code-map overlap with briefs in flight | none of BRIEF-065, 081, 085, `docs-dr-041`, `docs-specs-1209` touches `turbo.json` or DEFECT-016 | pass (third in flight → P-5) |
| D | Run proof feasible | §7 commands run locally; repro 1 checked by the Dry Run, command 2 run as written by the planner in `.worktrees/BRIEF-085`: before → `exit=1`, the 3 errors, no `dist/`; after (fixed config via `--root-turbo-json` on a scratch copy, no repo file changed) → `exit=0`, `dist/index.js` rebuilt | pass |
| E | Every Read list section exists and names the exact rows | `turbo.json` 22 lines · `contracts/package.json:7-21` · `ci.yml:74-75`, `:115-117` | pass |

**Executor scan:** not required — no hard flag.

## 11. Build steps (ordered steps · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Seed: worktree, move this brief and DEFECT-016 in, set DEFECT-016 `Status: In progress` and `Fixed by: BRIEF-086`, `pnpm install`, seed baseline (§5 note). Commit `docs(BRIEF-086): Ready — Rev 3`. Run §7 commands 1 and 2 **before** any change, record the outputs, then rebuild contracts. | command 1 prints `[]`; command 2 shows `exit=1` with the 3 errors |
| 1 | `turbo.json`: replace `"lint": {}` with P-2. Commit P-4 Step 1. | command 1 prints `["@bar/contracts#build"]`; command 2 shows `exit=0` and `dist/index.js` exists |
| 2 | Gates (§5, from clean caches; the `enums.test.ts` red stays until BRIEF-085 merges and is recorded, not fixed here). Write `docs/handoffs/BRIEF-086.md` with the before / after outputs and commit it (= S). Push. Append the CI run URL on S to the handoff, uncommitted. | all gates green; `ci` green on S (AC 3) |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Claude Code, planning in session). Triage confirmed by Field: Type Defect, no hard flag, fix option A. |
| 2 | 2026-12-11 | Dry Run (fresh agent) gaps closed: `repro` → `runproof` (CI lock needs test files), commands in code blocks, ESLint + turbo cache clearing, exact `turbo.json` layout (P-2), commit messages (P-4), seed-baseline exception, AC 3 = `ci` green, defect renamed to `DEFECT-016-…`, §9 unlock list limited to `turbo.json`. |
| 2 | 2026-12-11 | **Ready** — Field, in session, 2026-12-11 ("Ready + exception": third brief in flight accepted, P-5). |
| 3 | 2026-12-11 | Executor's seed baseline stopped before the seed commit: §5 gate command overloads the machine (3 app test suites time out; green with `--concurrency=1`), and `main`'s known `enums.test.ts` red was not listed. §5 + Step 2 updated. Back to Draft for Field's OK. |
| 3 | 2026-12-11 | **Ready** — Field, in session, 2026-12-11 ("Ready Rev 3, continue"). |
