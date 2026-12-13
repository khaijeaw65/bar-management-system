# BRIEF-132 — Test runs stop pegging the machine: cap test workers, run packages one at a time, make slow-CI-sensitive web tests tolerant

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Chore |
| **Link** | `standalone` — CI gate G2 (`docs/rules/workflow.md` §6) · CI flake on PR 202 (push run red on `7ebf97e`, `PoliciesScreen.test.tsx` AC-1 timed out at 15 s) |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | BRIEF-130 — not merged (in audit fix round; it edits `PoliciesScreen.test.tsx:30-34` and `VenueSettingsScreen.test.tsx`, both in this code map — seed from `origin/main` after BRIEF-130 merges) · in flight: BRIEF-060 (edits `app/mobile/jest.config.js` `transformIgnorePatterns`, a different line — whichever merges second merges `main`) · **Unblocks** re-enabling CI e2e after the `SKIP_E2E` window (ends 2026-12-14) |
| **Sections on** | `guard` |
| **UI** | none |
| **Run with** | build: standard / low · audit: standard / medium |
| **Flags** | none |

## 1. Goal
A full local test run (and the CI `checks` job) no longer pins the CPU at ~99% and squeezes memory, so web unit tests stop timing out on busy machines and 2-vCPU CI runners. Field can run more than one worktree's tests at once.

Measured on Field's Mac, 2026-12-13 (CLI flags only, no file change): frontend Vitest default workers → CPU ~98%, memory pressure ~65%, ~7.5 GB compressed · `--maxWorkers=2` → much lower load, wall time ~79 s · mobile Jest `--maxWorkers=2 --no-watchman` → CPU ~30% (idle 10–15%).

Why it happens: every test runner starts about one worker per CPU core by default; turbo starts every package's tasks at once (`turbo.json` sets no concurrency; `ci.yml:75` runs `lint typecheck test` in one turbo call); jsdom (web) and jest-expo (mobile) workers each load a large module graph. Mobile Jest also uses watchman, which watches the whole repo including `.worktrees/` and re-scans repeatedly ("Recrawled this watch 173 times").

## 2. Scope
**In:** worker cap for web Vitest and mobile Jest · watchman off for mobile Jest · CI step split so unit tests run one package at a time · root `test` script one package at a time · `userEvent.setup({ delay: null })` in 7 web test files · Testing Library default async wait 5 s · before / after wall-time numbers in the handoff.
**Out:** backend / contracts worker caps (revisit only if §11 step 4 numbers show they still oversubscribe) · jsdom → happy-dom (new dependency → DR) · `isolate: false` · turbo upgrade · CI job split into parallel jobs, push/PR double run, Playwright `next dev` → `next build` (all part of the after-14-Dec CI e2e decision) · `CheckoutModal.test.tsx` "connection lost" real-polling test · `SlipScanner.test.tsx:118` 400 ms sleep · `MenuEditor.test.tsx` (already uses `delay: null`, `:59`).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | `pnpm --filter @bar/frontend test` runs | at most 2 test workers (P-1); all green |
| 2 | `pnpm --filter @bar/mobile test` runs | 2 workers, no watchman (P-2); all green; no "Recrawled this watch" warning |
| 3 | CI `checks` job runs on push and PR | lint + typecheck run as one step, unit tests as a separate step with `--concurrency=1` (P-3); e2e / OpenAPI steps unchanged; push + PR runs on the brief's last commit both green |
| 4 | `pnpm test` runs at the repo root | turbo runs one package's `test` at a time (P-4) |
| 5 | The 7 files of P-5 and `src/test/setup.ts` | every `userEvent.setup()` call carries `{ delay: null }`; PoliciesScreen uses a `user` instance; `asyncUtilTimeout` is 5000 (P-6); no assertion, mock or MSW handler changed; the 7 files green 3 runs in a row |
| 6 | Handoff | records wall time (`real` seconds) before (step 0) and after (step 4) for web and mobile tests, the root `pnpm test` time, and the PoliciesScreen AC-1 test duration (P-7) |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/vitest.config.mts` | web unit runner — `test.maxWorkers` (P-1) |
| `app/mobile/jest.config.js` | mobile unit runner — `maxWorkers`, `watchman` (P-2) |
| `.github/workflows/ci.yml` | `checks` job step `Affected lint, typecheck, test` (`:74-75`) → two steps (P-3) |
| `package.json` (root) | `scripts.test` (P-4) |
| `app/frontend/src/test/setup.ts` | Testing Library `configure` (P-6) |
| `app/frontend/src/app/pos/menu/modifiers/_components/ModifierGroupEditor.test.tsx` | `delay: null` (P-5) |
| `app/frontend/src/app/pos/tables/[visitId]/order/_components/CartPanel.test.tsx` | `delay: null` (P-5) |
| `app/frontend/src/app/pos/settings/_components/VenueSettingsScreen.test.tsx` | `delay: null` (P-5) |
| `app/frontend/src/app/pos/tables/_components/checkout/CheckoutModal.test.tsx` | `delay: null` (P-5) |
| `app/frontend/src/app/pos/menu/_components/categories/CategoriesModal.test.tsx` | `delay: null` (P-5) |
| `app/frontend/src/app/customer/menu/_components/MenuScreen.test.tsx` | `delay: null` (P-5) |
| `app/frontend/src/app/pos/settings/policies/_components/PoliciesScreen.test.tsx` | `user` instance with `delay: null` (P-5); AC-1 `30_000` kept (P-7) |

## Read list
Executor and auditor read **only these sections** (plus this brief). Reading beyond it is allowed — note what and why in the handoff.
| File | Section / rows | Why |
|---|---|---|
| `docs/rules/frontend.md` | *Testing* (`:96-98`) | web test conventions |
| `docs/rules/mobile.md` | *Testing* (`:80-83`) | mobile gate list |
| `docs/rules/core.md` | CORE-03 (`:67`), CORE-07 (`:99`), and the line "Never weaken an assertion…" (`:74`) | what the test edits may not do |
| `docs/rules/agent-boundaries.md` | `:48` (runner config is locked with e2e) · `:64` (protected-file trailer) | why P-8 trailers are needed |
| `scripts/field-kit/check-lock.sh` | `:24` `CONFIG_RE`, `:58-70` net-change loop | how other briefs' lock checks see the config change |
| `app/frontend/src/app/pos/menu/_components/editor/MenuEditor.test.tsx` | `:51`, `:59` | pattern to copy: `ReturnType<typeof userEvent.setup>` helper param, `setup({ delay: null })` |

## 5. Gates
**Setup** (a fresh worktree has nothing installed — run before the baseline, zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Local gates** (one command at a time; heavy runs through `run.sh --heavy`):
```bash
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck
bash scripts/field-kit/run.sh --heavy fe-unit -- pnpm --filter @bar/frontend test
pnpm --filter @bar/mobile lint && pnpm --filter @bar/mobile typecheck
bash scripts/field-kit/run.sh --heavy mobile-unit -- pnpm --filter @bar/mobile test
bash scripts/field-kit/run.sh --heavy mobile-export -- pnpm --filter @bar/mobile export:check
```
No e2e: this brief changes no runtime code and no screen. **CI** (never on the builder's machine): the full suite, read with `ci-wait.sh` after S, each fix and H.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files** (exact edits only):
  - `.github/workflows/ci.yml` — the P-3 step split only; commit trailer `Approved-by: Field (session)`.
  - `package.json` (root) — `scripts.test` per P-4 only; commit trailer `Approved-by: Field (session)`.
- **Pre-decided:**
  - **P-1** `app/frontend/vitest.config.mts`: add `maxWorkers: 2` inside `test` (next to `testTimeout`). A number, not a percentage: a percentage is per process and ignores other runs, so two worktrees at `50%` fill the machine again; CI runners have 2 vCPU, so CI loses nothing. `testTimeout` / `hookTimeout` stay 15 000. — Source: Field, in session, 2026-12-13 ("ตั้ง worker ให้เท่ากันไปเลย", measured ~79 s and accepted).
  - **P-2** `app/mobile/jest.config.js`: add `maxWorkers: 2` and `watchman: false` to the exported object. Fixed 2: 23 test files, each jest-expo worker boots a heavy Babel / React Native transform. `watchman: false` = Jest's own file crawler over `app/mobile` only, replacing a root `.watchmanconfig` (protected) with the same effect. `transformIgnorePatterns` and everything else unchanged. — Source: Field, in session, 2026-12-13 (measured CPU ~30% with `--maxWorkers=2 --no-watchman`).
  - **P-3** `.github/workflows/ci.yml`: replace the step at `:74-75` with exactly these two steps, in this place, nothing else in the file changes (the e2e and OpenAPI steps keep their `turbo run lint typecheck test --dry=json` affected detection):
    ```yaml
          - name: Affected lint, typecheck
            run: pnpm turbo run lint typecheck --filter="...[origin/main]"

          - name: Affected test (one package at a time)
            run: pnpm turbo run test --filter="...[origin/main]" --concurrency=1
    ```
    — Source: Field, in session, 2026-12-13 (queued brief `claude/queued-brief-test-cpu-load.md` item 2, "draft brief แก้ ได้เลย").
  - **P-4** Root `package.json`: `"test": "turbo run test"` → `"test": "turbo run test --concurrency=1"`. No other script or field changes. — Source: Field, in session, 2026-12-13 (same).
  - **P-5** `userEvent` delay. In ModifierGroupEditor, CartPanel, VenueSettingsScreen, CheckoutModal, CategoriesModal, MenuScreen: every `userEvent.setup()` → `userEvent.setup({ delay: null })`; nothing else in those files. In PoliciesScreen (28 direct `userEvent.click / type / clear` calls, no `setup`): each test that interacts starts with `const user = userEvent.setup({ delay: null });` and its `userEvent.<action>(` calls become `user.<action>(`; the helper `openPolicy` (`:14-18`) takes the instance as its first parameter, typed `ReturnType<typeof userEvent.setup>` (pattern `MenuEditor.test.tsx:51`), and its callers (`:53, :76, :92, :106, :118, :137, :149, :177`) pass `user` — so every test that calls `openPolicy` or a `userEvent` action declares `user`, including the two that only call `openPolicy` (`:76`, `:106`). Why: `userEvent` waits one `setTimeout` per action even at the default `delay: 0`; on a busy runner those waits add up past the 15 s test timeout. — Source: Field, 2026-12-12 (queued brief `claude/queued-brief-frontend-test-flake.md`) + PoliciesScreen added in session 2026-12-13.
  - **P-6** `app/frontend/src/test/setup.ts`: add `configure` to the existing import on line 1 (`import { cleanup, configure } from "@testing-library/react";`, v16.3.3 exports it) and call `configure({ asyncUtilTimeout: 5000 });` on its own line directly after the last import and before the first `vi.mock(` (`setup.ts:12`), so every `findBy*` / `waitFor` without its own timeout waits up to 5 s instead of 1 s. Explicit per-call timeouts stay as they are. — Source: Field, 2026-12-12 (queued brief).
  - **P-7** PoliciesScreen AC-1 keeps BRIEF-130's `30_000` test timeout and its comment unchanged. The handoff records that test's duration after this brief (from `--reporter=verbose`, 3 runs), so a later cleanup can remove it with numbers behind it. — Source: Field, in session, 2026-12-13 ("เก็บไว้ + วัด" → "ได้เลย").
  - **P-8** The step 1 commit (both runner configs) carries the trailer `Approved-by: Field (e2e-change)`. Why: `check-lock.sh:24` counts every `vitest*.config.*` / `jest.config.*` as locked runner config for any brief with a lock commit; without this trailer, an in-flight brief (BRIEF-130) that merges `main` after this one would fail its CI `lock` job (`check-lock.sh:58-70` accepts the newest `(e2e-change)` commit as the approved version). BRIEF-132 itself has no lock (no `e2e`). — Source: Field, in session, 2026-12-13 (Cowork proposal at Draft, confirmed by Field at Ready).
  - **P-9** Timing method, same before and after: `FIELD_KIT_NICE=0 bash scripts/field-kit/run.sh --heavy <name> -- <command>` and report the seconds from its `run <name>: exit N · <s>s` line (`run.sh:34`). `FIELD_KIT_NICE=0` turns off the default `nice -n 10` (`run.sh:30-32`) so the numbers compare with Field's unniced ~79 s. Nothing else heavy runs on the machine during a measurement. — Source: Cowork, from the Dry Run (run.sh behaviour), confirmed by Field at Ready, 2026-12-13.
  - **P-10** Checks read from the `run.sh` log (path printed on its last line): mobile no-watchman check = `grep -c "Recrawled this watch" <log>` prints `0`; PoliciesScreen AC-1 duration = the AC-1 line of the `--reporter=verbose` output. YAML check in step 3: `ruby -ryaml -e 'YAML.load_file(".github/workflows/ci.yml")'` when `ruby` is on the builder's machine; otherwise the CI run on S is the parse check (an invalid workflow file fails to start) — report which one was used. — Source: Cowork, from the Dry Run, confirmed by Field at Ready, 2026-12-13.

## 10. Dry Run — walk the build steps (before Ready)
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | none (measure) | `run.sh` usage `run.sh [--heavy] <name> -- <cmd>` (`run.sh:4`), prints `exit N · Ns` (`:34`), `nice -n 10` unless `FIELD_KIT_NICE=0` (`:30-32`) · frontend `test` = `vitest run` (`app/frontend/package.json:13`) · mobile `test` = `jest` (`app/mobile/package.json:55`) · AC-1 `30_000` arrives with BRIEF-130 (`41b1720`), absent on `main` | where `time` goes and niced vs unniced numbers → **P-9** · seed before BRIEF-130 merges → step 0 precondition |
| 1 | `app/frontend/vitest.config.mts:15-16` · `app/mobile/jest.config.js` | Vitest 4.1.11 `maxWorkers?: number \| string` (`vitest/dist/chunks/reporters.d.DtoKVV2s.d.ts:2848`) · Jest 29.7.0 `maxWorkers`, `watchman: boolean` (`@jest/types` `index.d.ts:52`, `:106`) · no `.watchmanconfig` in repo | how to see the Recrawled warning when `run.sh` logs to a file → **P-10** |
| 2 | `app/frontend/src/test/setup.ts:1, :11` · 6 files (45 `userEvent.setup()` calls: ModifierGroupEditor 6, CartPanel 8, VenueSettingsScreen 9, CheckoutModal 9, CategoriesModal 7, MenuScreen 6) · `PoliciesScreen.test.tsx` (28 direct calls, `openPolicy` `:14-18`, callers `:53, :76, :92, :106, :118, :137, :149, :177`) | `@testing-library/react` 16.3.3 exports `configure` (`types/index.d.ts:24`) · `user-event` 14.6.7 supports `delay: null` · no fake timers in the 7 files | `configure` placement → **P-6** · tests that only call `openPolicy` → **P-5** · AC-1 duration source → **P-10** |
| 3 | `.github/workflows/ci.yml:74-75` · root `package.json:8` | `:74-75` match P-3's target · e2e / OpenAPI steps (`:89`, `:101`, `:114`) run their own `--dry=json`, no reference to the step name · root `scripts.test` is exactly `"turbo run test"` | no `yaml` node package in the repo → **P-10** (ruby or the CI run on S) |
| 4 | none (measure) | all §5 scripts exist (`app/frontend/package.json:11-13`, `app/mobile/package.json:53-56`) · root `test` needs `^build`, covered by §5 Setup (contracts build) | AC-1 duration method → **P-10** |

**Builder's choice** — what the executor may decide alone; each one is reported in the handoff.
| Item | Bound |
|---|---|
| PoliciesScreen: where `user` is declared | first line of each test body that declares one (P-5 says which tests) |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `app/frontend/package.json:11-13` · `app/mobile/package.json:53-56` · `scripts/field-kit/run.sh`, `ci-wait.sh` | pass |
| B | Depends-on merged · no code-map overlap with briefs in flight | BRIEF-130 not on `origin/main` (branch tip `042c320`; its brief has `e2e`, lock `ba574a0`) — **seed after it merges** (step 0 precondition) · BRIEF-060 edits `jest.config.js` `transformIgnorePatterns` only (different line, merge on whichever lands second) · BRIEF-065 no overlap · remote refs from the last successful fetch (two `git fetch` attempts timed out on 2026-12-13) — the builder's seed does `git fetch` first (workflow §3.3 step 1) | pass with the stated order |
| E | Every Read list section exists and names the exact rows | `frontend.md:96-98` · `mobile.md:80-83` · `core.md:67` (CORE-03), `:74`, `:99` (CORE-07) · `agent-boundaries.md:48`, `:64` · `check-lock.sh:24`, `:58-70` · `MenuEditor.test.tsx:51`, `:59` | pass |

`Reviewed: subagent · standard · BR gaps 7 closed · 2026-12-13` — gaps: timing method (P-9), Recrawled / AC-1 / YAML read-outs (P-10), PoliciesScreen `openPolicy`-only tests (P-5), `configure` placement (P-6), seed order vs BRIEF-130 (step 0), fetch staleness (check B). BR-8: no shared set a locked test counts is changed.

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Precondition: `grep -n "30_000" app/frontend/src/app/pos/settings/policies/_components/PoliciesScreen.test.tsx` finds the AC-1 timeout (BRIEF-130 merged into the seed) — not found → stop, the seed is too early. Baseline, no file change: `pnpm --filter @bar/frontend test` then `pnpm --filter @bar/mobile test`, one at a time, timed per P-9 | both times in the handoff (green or red noted; a red baseline test is listed, not fixed) |
| 1 | Runner caps: P-1 + P-2. Commit `chore(BRIEF-132): cap web and mobile test workers at 2` with trailer `Approved-by: Field (e2e-change)` (P-8) | web and mobile `test` green; mobile log check per P-10 prints `0` |
| 2 | Slow-CI tolerance: P-6 then P-5. Commit `test(BRIEF-132): make slow-CI-sensitive web tests tolerant (userEvent delay, async timeout)` | `pnpm --filter @bar/frontend exec vitest run ModifierGroupEditor CartPanel VenueSettingsScreen CheckoutModal CategoriesModal MenuScreen PoliciesScreen --reporter=verbose` green 3 runs in a row (each through `run.sh`); PoliciesScreen AC-1 durations per P-10 noted |
| 3 | CI + root script: P-3 + P-4. Commit `ci(BRIEF-132): run unit tests one package at a time` with trailer `Approved-by: Field (session)` | YAML parse check per P-10; `git diff` limited to P-3 / P-4 |
| 4 | Gates + measurement: §5 Local gates; after-times for web and mobile `test` and one root `pnpm test`, timed per P-9 | all green; numbers in the handoff (AC 6) |

**Stop conditions**
- A test fails after `delay: null` → revert that test's change only, report the test name and error; no `waitFor` / timeout padding (CORE-03, `core.md:74`).
- A test passes at default workers but times out at `maxWorkers: 2` → stop and report it; do not raise `testTimeout`.
- Web `test` time (P-9) after step 1 above 120 s on the builder's machine → stop and report the numbers (Field accepted ~79 s).
- Still red after 2 fix attempts → stop (Hard rule 4).

**Lesson** (log with `/lesson` at handoff): "test runners must be capped with a fixed `maxWorkers` and run one package at a time; tests must not depend on runner speed (`userEvent` delay, `findBy` default timeout, real clock)".

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (from `claude/queued-brief-test-cpu-load.md`; P-7 decided in session) |
| 1 | 2026-12-13 | Dry Run (subagent, standard): 7 gaps closed — P-9 timing method, P-10 read-outs, P-5 `openPolicy`-only tests, P-6 placement, step 0 seed precondition, check B fetch note. **Ready** — Field, in session ("ready"); P-8, P-9, P-10 confirmed. Source: Field, session, 2026-12-13 |
