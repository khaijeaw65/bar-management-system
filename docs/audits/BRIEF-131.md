# Audit — BRIEF-131 Owner sees profit and loss for a day, month or year, and margin per item (expenses-pnl slice F②)

| | |
|---|---|
| **Auditor** | Cowork (separate tool — the implementer is Claude Code; assigned by the brief header *Auditor Cowork*) · **Date** 2026-12-13 |
| **Brief revision** | 3 · **Audited S** `03c4628` · **Lock commit** `76cfc63` |
| **Flags** | none (read-only reports, no migration) — no flag checklist applies |
| **Recommendation** | CHANGES REQUIRED — only finding #2 (Field: fix now, in session, 2026-12-13 11:23); the work itself passed every row · **re-audit round 1: PASS** (below) |

Read from the main checkout on `main` against `feat/BRIEF-131-finance-pnl-core` by ref (local = `origin/…` = `03c4628`, merge base `15a5fab`). CI on S not re-checked from here (no network); the handoff records run 49029463301 green with e2e skipped (`SKIP_E2E`), and the local full e2e run at 655 / 657 with the 2 failures (`customer-session`, `menu-recipe-read`, neither touched) green alone.

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `finance-pnl.e2e-spec.ts` "AC 1, 2" (`:105`): every figure an exact hand-written string (revenue 1080.00 · costSold 174.00 · comps 46.00 · waste 46.00 · loss 128.00 · gross 686.00 · net −1314.00 · buckets 5 / 1 / 1 / 2 · `byCategory` amount desc) and the October `previous`; run proof month view |
| A2 | pass | same test: the comped line only in `comps` / `compLines`; `stock-cost.sql.ts` `LINE_COSTS_SQL` puts each line in one bucket by `cancel_kind` + waste rows |
| A3 | pass | "AC 3" (`:157`): figures equal before and after a stock receipt |
| A4 | pass | "AC 4" (`:166`): no `netProfit`, no recurring cost; `pnl-figures.ts` `dayFigures`, `pnl.service.ts` `readExpenses` |
| A5 | pass | three "AC 5" cases (`:195`, `:220`, `:230`): 12 `months` summing to the year (P-8), > 500 manual expenses counted in full (P-7, `MANUAL_TOTALS_SQL` has no limit), no recurring cost after today's month (P-9) |
| A6 | pass | three "AC 6" cases (`:243`, `:268`, `:299`); `pnl-period.ts` `previousSpan`; partial day cuts lines at now − 7 days via `linesBefore` (`pnl.service.ts` `previousRead`), stock-check rows and expenses whole-day (P-6) |
| A7 | pass | `finance-pnl-items.e2e-spec.ts`; `pnl-items.ts` (null cost / profit / margin without a recipe, signed values, profit desc, nulls last, then name); `ITEM_SALES_SQL` leaves out charge items |
| A8 | pass | "AC 8" (`:323`): 400 `VALIDATION_ERROR` on both routes |
| A9 | pass | "AC 9" (`:343`): Manager and Staff 403 on both routes; `pnl.controller.ts:24,40` `@RequirePermissions('finance:manage')` |
| A10 | pass | "AC 10" (`:352`): all zeros, `items []` |
| T1 | pass | each §6 row has a test asserting exact figures, not status alone; the shared fixture file covers every P-2 / P-3 rule (handoff *Fixtures*: charge, modifier delta, comp, void after / while pending, recipe-less void, null snapshot, loss + undo, count shortfall + surplus, manual adjustment ±, receipt, cut-off edges, deleted and recurring expenses) |
| T2 | pass | lock = first `test(BRIEF-131): acceptance (red)` in `main..03c4628` = `76cfc63`; 13 / 13 red on assertions (handoff); `git diff 76cfc63 03c4628` on the 3 locked files: empty; no `.skip` / `.only` / `xit` |
| P1 | pass | protected paths in the diff: `docs/features/expenses-pnl/design.md`, `docs/features/stock/design.md`, `docs/features/INVARIANTS.md` (all in §9 unlocks: port line, Loss row, counting-rules row, F② row, stock *Code map* row, I-1 → INV-16) · `docs/briefs/BRIEF-131…` Rev 3 (brief check, Field in session, changelog row) |
| P2 | pass | runtime code ↔ `runproof` (done) · contracts ↔ `guard` (§9 P-4 … P-10) · no screen files |
| P3 | pass | every path in §4 / §9 / a test path / brief docs, or under handoff *Files outside the code map* (`test/finance-pnl-fixtures.ts`, `expense.service.ts` new argument, finance helper files, `docs/lessons.md` L-006 on Field's request) |
| F | n/a | no flag on the brief |
| R1 | pass | no type cheats, silent catches or `?? ''` (CORE-01, CORE-02); SQL-only read of order tables from `inventory`, no new module import (P-2, `stock-cost.sql.ts:1`); `StockCostQuery` the only new export (`inventory.module.ts:109`); port bound in the module (`:81`, NEST-02); lists bounded (`PNL_ITEM_LIMIT`, NEST-44); money summed in satang (`common/money.ts`) |
| D1 | pass | `expenses-pnl/design.md` (F② ✅, port shape, Loss rule, counting-rules row), `stock/design.md` port row, `INVARIANTS.md` INV-16 naming `finance-pnl.e2e-spec.ts`; `openapi.json` regenerated |
| D2 | pass | gates with exits (full e2e exit 1 disclosed with the two unrelated specs re-run green), run proof with figures, lock red output, *Builder's choices* inside their bounds, disclosures (separate reads, item cap, month rounding), callers affected, Work commit + CI line |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| 1 | A1 | P-10 | Suggest | `app/backend/src/modules/finance/domain/pnl-figures.ts` `expensesByCategory` | categories are not filtered by amount → drop entries whose total is `0.00` (unreachable today: every manual and recurring amount is > 0, so AC 1 holds; F③ sources may change that) |

| 2 | D2 | Field's decision on *Outside the checklist* #1 (fix now, in session, 2026-12-13 11:23) · workflow §3.4 | Must fix | `docs/lessons.md:12` | the branch adds an L-006 that clashes with `main`'s L-006 (BRIEF-074, #180) → `git fetch && git merge origin/main` into the branch, keep `main`'s L-006, renumber this branch's lesson **L-007**; no other change |

`Suggest` never blocks PASS.

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| 1 | `risk` | `docs/lessons.md` conflicts with `origin/main`: `main` gained its own **L-006** (BRIEF-074, merged after S in #180); this branch adds a different L-006. The PR will not merge cleanly. Fix: merge `origin/main` into the branch, keep main's L-006 and renumber this one **L-007**; per workflow §3.4 that merge is a fix commit and gets a compact re-audit of its diff. | `docs/lessons.md:12` | **fix now** — Field, in session, 2026-12-13 11:23 → finding #2 |
| 2 | `taste` | A margin exactly halfway below zero rounds toward zero (`Math.round`), e.g. −0.05 → `0.0`. | `pnl-items.ts` `toItem` | — |
| 3 | `taste` | Past 500 sold menu items the list is cut by name, not by profit (disclosed). | `pnl.sql.ts` `ITEM_SALES_SQL` | — |
| 4 | `taste` | `otherIncome.lines` is typed `z.array(z.unknown())` until F③ names its shape (handoff *Questions*). | `contracts/src/schemas/finance.ts` | F③ brief names it |

## FIX
- #2 [D2] The branch contains `origin/main` (merge commit) and `docs/lessons.md` holds `main`'s L-006 unchanged plus this brief's lesson as **L-007**; the gates still pass after the merge and the handoff gets a fix-round entry with the merge diff.

## Next
▶️ **Next → Claude Code** · model standard · effort high — fix round 1 (as the brief): merge `origin/main`, renumber the lesson; then a compact re-audit of the merge diff, then `ship BRIEF-131`
```text
fix BRIEF-131 — audit round 1
```

## Re-audit — 2026-12-13 · `4f2b715` · round 1
Auditor: Cowork (separate tool)
Scope: finding #2 and the fix commits' diff only (`docs/rules/audit.md` §4).

| # | Row | Result | Evidence |
|---|---|---|---|
| 2 | D2 | fixed | `e23eea8` merges `origin/main` @ `2dcd7db` into S `03c4628`; the combined diff (`git show --cc e23eea8`) resolves only `docs/lessons.md`: main's L-006 (BRIEF-074) unchanged, this brief's lesson now **L-007** (`4f2b715:docs/lessons.md:12-13`). Every other file the brief changed has the same diff against the new base as against the old one (checked per file: `15a5fab..03c4628` vs `2dcd7db..e23eea8`), so nothing of the brief's work moved. Handoff *Fix round 1*: before (conflict on `lessons.md`) → after (no markers, one added line), gates after the merge green (contracts 311, unit 811, openapi, `finance*` e2e 32, `check-bans.sh`), run proof repeated with the §7 figures. |

`origin/main` has since moved to `bd75520` (BRIEF-129, #202); `git merge-tree` of it with `4f2b715` shows no conflict, so no further merge is needed for the PR.

**Recommendation: PASS.**

▶️ **Next → Claude Code** · model standard · effort low — PASS; commit this report and the final handoff as H, open the PR
```text
ship BRIEF-131
```

