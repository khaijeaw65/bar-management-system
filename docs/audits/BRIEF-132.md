# Audit — BRIEF-132 Test runs stop pegging the machine

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header "Auditor Cowork") · **Date** 2026-12-13 |
| **Brief revision** | 1 · **Audited S** `80be9b6` · **Lock commit** none (no `e2e` / `repro` section) |
| **Flags** | none — no flag checklist applies |
| **Recommendation** | PASS |

Read from the main checkout by ref (`git diff origin/main...feat/BRIEF-132-test-cpu-load`, merge base `84dcf6c` = BRIEF-130 merge). CI on S: run #605 `https://github.com/khaijeaw65/bar-management-system/actions/runs/49085721681` — `checks` succeeded 3m 37s (new steps "Affected lint, typecheck" and "Affected test (one package at a time)" ran), `lock` 6s, `ci` 3s.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `app/frontend/vitest.config.mts:17` `maxWorkers: 2` inside `test`, `testTimeout`/`hookTimeout` unchanged (P-1) · handoff *Gates*: web unit 127 files · 647 passed, exit 0 |
| A2 | pass | `app/mobile/jest.config.js:3-4` `maxWorkers: 2`, `watchman: false`, rest unchanged (P-2) · handoff: 33 suites · 170 passed; `grep -c "Recrawled this watch"` → 0 (P-10) |
| A3 | pass (S scope) | `.github/workflows/ci.yml:74-78` = P-3 text exactly; e2e / OpenAPI steps untouched · push run #605 on S green with both new steps. The PR run exists only after ship (PR opens at H) — `pr-review` checks it on H |
| A4 | pass | root `package.json:8` `"test": "turbo run test --concurrency=1"` (P-4) · handoff: root `pnpm test` exit 0, 5 tasks, 126 s |
| A5 | pass | 6 files: every changed line is `userEvent.setup()` → `userEvent.setup({ delay: null })` and nothing else (ModifierGroupEditor 6, CartPanel 8, VenueSettingsScreen 9, CheckoutModal 9, CategoriesModal 7, MenuScreen 6; 0 `setup()` left) · PoliciesScreen: 9 `user` declarations, all 28 `userEvent.<action>` → `user.<action>`, `openPolicy(user, name)` `:14`, callers `:56, :80, :97, :112, :125, :145, :158, :187`; after mapping `user.`→`userEvent.` the only other differences are the `openPolicy` signature and call sites — no assertion, mock or MSW change · `src/test/setup.ts:1` `configure` import, `:12` `configure({ asyncUtilTimeout: 5000 })` after the last import, before `vi.mock` (P-6) · 3 green runs of the 7 files (handoff *AC check*) |
| A6 | pass | handoff *AC 6 numbers*: before web 989 s failed (126 "Failed to start forks worker") · before mobile not finished at 39 min · after web 95 s / 94 s · after mobile 24 s / 18 s · root after 126 s · AC-1 1198 / 987 / 979 ms with `30_000` kept (`PoliciesScreen.test.tsx:35`, P-7). Method P-9 stated. Before values are recorded as failed / not finished — see Outside #1 |
| T1 · T2 | n/a | no `e2e` / `repro` section, no lock. CORE-07 scan of the 7 changed test files: no `.only` / `.skip` / `xit` / `fit` (manual — `check-lock.sh:41` exits before its focused-test scan on briefs without e2e) |
| P1 · P2 · P3 | pass | P1: `.github/workflows/ci.yml` and root `package.json` — §9 unlocks, commit `9d576e9` trailer `Approved-by: Field (session)`, *Owner approvals* row · runner configs (not protected) in `c440ea6` with `Approved-by: Field (e2e-change)` per P-8, *Owner approvals* row. P2: no runtime code, schema or screen in the diff — `guard` only matches. P3: all 14 files are code map (11), the brief, or the handoff |
| R1 | pass | CORE-03 / CORE-07 / `core.md:74`: no assertion weakened, no timeout raised (AC-1 `30_000` pre-existing from BRIEF-130, kept per P-7) · no type cheats in the diff (`as any` / `as unknown as` / `@ts-ignore` scan clean) · `ReturnType<typeof userEvent.setup>` as in `MenuEditor.test.tsx:51` · web lint / typecheck exit 0 |
| D1 · D2 | pass | D1: no living doc or invariant named by the brief. D2: gates with exits, run proof (YAML `ruby -ryaml` ok, Recrawled 0), Builder's choice inside its bound, disclosures present — two bookkeeping gaps as Suggest #1, #2 |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | D2 | handoff template header note · workflow §3.3 step 5 | Suggest | `docs/handoffs/BRIEF-132.md` (header, *Builder's choices*) | Current: no **Work commit** / **CI run** lines; *Builder's choices* says "the 8 tests" → Updated: append `Work commit: 80be9b6` and run #605 URL before H; "8" → "9" (9 of the 10 tests declare `user`; only "a list row shows…" has none) |
| 2 | D2 | brief §11 *Lesson* | Suggest | `docs/lessons.md` | Current: lesson not logged (disclosed: main checkout `docs/lessons.md` has uncommitted edits) → Updated: log the §11 lesson with `/lesson` at ship, or Field / Cowork logs it in the main checkout |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `taste` | The "before" numbers were taken while the Mac was swapping (handoff *Disclosures*), so they show the failure mode rather than a clean before/after ratio. AC 6 asks for the numbers to be recorded, which they are; a clean re-measure on a quiet machine is optional | handoff *AC 6 numbers* | — |
| 2 | `taste` | CI run #605 still shows the "E2E skipped" notice (`SKIP_E2E=true`, window ends 2026-12-14) — this green is not e2e proof, consistent with the brief having no e2e | `ci.yml:80-84` | — |

## FIX
none

## Next
▶️ **Next → Claude Code** · model standard · effort low — PASS; ship commits this report + final handoff (apply Suggest #1, #2 there)
```text
ship BRIEF-132
```
