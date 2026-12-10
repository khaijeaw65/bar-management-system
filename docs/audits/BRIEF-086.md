# Audit — BRIEF-086 CI: lint waits for workspace builds (fix DEFECT-016)

| | |
|---|---|
| **Auditor** | Cowork (separate tool; assigned by brief header `Auditor Cowork`) · **Date** 2026-12-11 |
| **Brief revision** | 3 · **Audited S** `bc0844b` · **Lock commit** none (`Sections on` = `runproof` `guard`; `scripts/field-kit/check-lock.sh:40` passes with no e2e/repro section) |
| **Flags** | none — no flag checklist applies |
| **Recommendation** | BLOCKED — the work is correct; only AC 3 (`ci` green on S) is not met, because `main`'s `enums.test.ts` red is fixed by BRIEF-085 (PR #150), not merged (`origin/main` = `b132e98`) |

## Rows
| Row | Result | Evidence |
|---|---|---|
| A1 | pass | Handoff *Run proof* command 1: before `[]` (seed `d095618`) → after `["@bar/contracts#build"]` (`854b132`). Consistent with the diff: `@bar/mobile` depends on `@bar/contracts` (`app/mobile/package.json:6`), so `^build` resolves to that task. |
| A2 | pass | Handoff *Run proof* command 2: before `exit=1`, `ls` fails, 3 × `import/no-unresolved '@bar/contracts'` → after `exit=0`, `dist/index.js` present, `@bar/contracts:build` runs before `@bar/mobile:lint`. |
| A3 | **not met (blocked)** | Handoff *Work commit* `bc0844b` · CI run 48666599011, recorded by the executor as red on `@bar/contracts#test` (`enums.test.ts`), the known `main` red from brief §5. Auditor could not open the run (no GitHub API access in this session); the executor's own record says not green. Not run green = not pass (CLAUDE.md hard rule 3). |
| A4 | pass | `git diff main...fix/BRIEF-086-ci-lint-build-order -- turbo.json`: only `"lint": {}` → the 3-line block, byte-identical to P-2, same layout as `test` / `typecheck` (`turbo.json:14-19`). Merge base = `b132e98` = `origin/main`. |
| T1 · T2 | n/a | No `e2e` / `repro` section, no acceptance tests; proof is the §7 run proof (A1, A2). No test files in the diff. |
| P1 | pass | Protected paths in the diff: `turbo.json` → §9 unlock (`lint` entry only, exactly P-2) ✓ · `docs/briefs/BRIEF-086-…md` and `docs/defects/DEFECT-016-…md` → seed packaging (`agent-boundaries.md` *Packaging is not editing*); DEFECT-016 `Status` / `Fixed by` set in the same seed commit per §9 ✓ · brief not edited after the seed (`git log d095618..bc0844b -- docs/briefs/` empty) ✓. No `Approved-by` trailers, none needed. |
| P2 | pass | Config-only change affecting CI behaviour ↔ `runproof`; protected root config ↔ `guard`; no screens ↔ UI none. |
| P3 | pass | `git diff --name-only main...S` = `turbo.json`, the brief, DEFECT-016, `docs/handoffs/BRIEF-086.md` — all in Code map §4. |
| F | n/a | `Flags: none`. |
| U1 · U2 | n/a | `UI: none`. |
| R1 | pass | No TS/test code in the diff; CORE-01…07 have nothing to apply to. No new / upgraded package (P-3). |
| D1 | pass | No living docs or invariants named by the brief; DEFECT-016 status rows set at the seed. |
| D2 | pass | Gates with command + exit and the expected baseline red explained; seed baseline recorded; run proof before/after; Owner approvals none; Builder's choices none; disclosures incl. *Callers affected* (all `lint` tasks) and *Files outside the code map* none; *Work commit* + CI run appended uncommitted. See Suggest #1. |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | D2 | brief §7 ("Record every output") | Suggest | `docs/handoffs/BRIEF-086.md` *Run proof* "After" block | Current: labelled "recorded verbatim", but the *After* block is condensed (`…`, a parenthetical "(runs after the build; 0 problems)"). → Updated: label it "excerpt" or paste the two turbo lines as printed. Does not change the result. |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | Brief header says `Depends on: none`, but AC 3 cannot pass until `main` is green: any `turbo.json` change marks every package affected, so CI runs `@bar/contracts#test`. The Dry Run did not catch that an AC of the form "`ci` green on S" inherits `main`'s known reds. | brief header · §3 AC 3 · §5 seed-baseline note | fix now · accept · add to `docs/rules/audit.md` / brief template (e.g. Dry Run check: "AC = CI green → is `main` green for every affected package?") |

## Unblock — decision needed (Field)
Pick one:
- **(a) Recommended — wait for BRIEF-085.** Merge PR #150 (it fixes `enums.test.ts`). Then the executor runs `git merge origin/main` in `.worktrees/BRIEF-086`, pushes (new S), appends the green CI run to the handoff, and asks for a re-audit of **A3 + the merge diff only**. Why: keeps AC 3 honest and costs one CI run; this brief has no deadline pressure.
- **(b) Accept AC 3 as is.** Field records in session that AC 3 is met by "`ci` red only on `@bar/contracts#test` `enums.test.ts` (known `main` red)". This changes an AC's wording → per Field Guard it is a brief deviation and needs a DR or a Field-approved brief Rev 4. More paperwork than (a) for no gain.

## Next
▶️ **Next → Field** — merge PR #150 (BRIEF-085), or pick (b). After (a): **Next → kj (Claude Code)** · standard · low — merge `origin/main`, push, record the green `ci` run, then:
```
audit BRIEF-086
```

## Re-audit — 2026-12-11 · `29164fe` · round 2
Auditor: Cowork (separate tool; assigned by brief header)
Scope: A3 and the merge of `main` (option (a) above). Rows that passed in round 1 are not re-opened (`docs/rules/audit.md` §4).

| Row | Result | Evidence |
|---|---|---|
| A3 | pass | GitHub Actions run 48667548245 on `29164fe` (`fix/BRIEF-086-ci-lint-build-order`, push): `lock` success · `checks` success (*Affected lint, typecheck, test* ✓, *Backend e2e when affected* ✓, *OpenAPI spec matches contracts* ✓) · `ci` success. Checked by the auditor through the public GitHub API, 2026-12-11. |
| Merge diff | pass | `baa67af` = merge of `9d11837` (PR #150) into `bc0844b`. `git diff 9d11837 baa67af --name-only` = only the 4 BRIEF-086 files, so the merge added nothing of its own. `git diff bc0844b baa67af -- docs/briefs/BRIEF-086-ci-lint-build-order.md docs/defects/DEFECT-016-ci-lint-build-order.md turbo.json` is empty: brief, DEFECT-016 and `turbo.json` unchanged from round 1 (the only other change from `main` in those folders is BRIEF-085's own brief). Net `turbo.json` vs new `main` is still exactly P-2. |
| D2 (handoff) | pass | *Merge of main* section added at `29164fe`; *Work commit* + *CI run* updated (uncommitted); Status no longer BLOCKED. |

Findings: none new. Round 1 Suggest #1 and Outside-the-checklist #1 stand as written (neither blocks).

**Recommendation: PASS**

▶️ **Next → kj (Claude Code)** · standard · low — ship: commit this report unchanged and the handoff (H), push, open the PR.
```
ship BRIEF-086
```
