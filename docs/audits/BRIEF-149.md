# Audit — BRIEF-149 Expenses & P&L: other sources (receipt lines, performer fees, other income, payroll label)

| | |
|---|---|
| **Auditor** | Cowork — Claude app planning session on the main checkout (separate tool; assigned by the brief header "Auditor Cowork") · **Date** 2026-12-13 |
| **Brief revision** | 3 · **Audited S** `1fa16fd` · **Lock commit** `558a716` |
| **Flags** | money (SEC checklist) · contract (`otherIncome.lines`; no separate checklist — covered by §9 P-4) |
| **Recommendation** | **PASS** — one `risk` for Field (full backend e2e not run anywhere, O-1) |

## Rows
| Row | Result | Evidence (`path:line` · test name · screenshot) |
|---|---|---|
| A1 | pass | `finance-other-sources.e2e-spec.ts:96` AC 1. `expense-source.sql.ts` `RECEIPT_ROWS` filters `l.is_expense AND r.cancelled_at IS NULL`. `finance-pnl.e2e-spec.ts:157-170` (240.00 counts, buckets unchanged). Run proof: receipt 150.00, not 300.00 |
| A2 | pass | `:123` AC 2 (`cancelled_at IS NULL` in `RECEIPT_ROWS`) |
| A3 | pass | `:137` AC 3. `EVENT_ROWS` reads `event` with `status = 'published' AND performer_fee IS NOT NULL`. `expense.source='event'` rows are read by no SQL (only `'payroll'` and `'manual'` are). Run proof: event 3000.00 |
| A4 | pass | `:163` AC 4. `PAYROLL_*_SQL`: `x.source = 'payroll' AND x.deleted_at IS NULL` |
| A5 | pass | `:192` AC 5 (lines, total 8400.00, manager 403 at `:218`). `other-income.sql.ts`: fee `paid`/`forfeited`, deposit `forfeited` on `reservation.starts_at`, hold `paid`. `pnl-figures.ts` `netProfit = gross + otherIncome − expenses` |
| A6 | pass | `:221` AC 6. `business-day.sql.ts` `businessDayOf` / `inBusinessDays` (cut-off CTE, Asia/Bangkok) |
| A7 | pass | `:268` AC 7. `otherIncomeOf` returns `{ total: '0.00', lines: [] }` when nothing is above zero |
| A8 | pass | `:343` AC 8. `pnl-ledger.service.ts` `readSourced` / `readOtherIncome` use `spanUntil(span, today)` (`pnl-period.ts`). The year view is built per month from the same ledger |
| A9 | pass | `:383` AC 9. Behaviour unchanged (`expense.service.ts`, already green per brief) |
| A10 | pass | `:404` AC 10. Migration `1764600000000-FinanceEventPerformerCategory.ts` (insert / delete by name + `is_system`). `migrations.ts` registered. Run proof: 2 system categories |
| T1 | pass | 10 `it` blocks, one per AC, with outcome assertions (47 `expect`). Failure cases present: 403, 409, 404, excluded statuses |
| T2 | pass | Lock `558a716` is the first `test(BRIEF-149): acceptance (red)`. The red output in the handoff is assertions. Net diff since the lock on `finance-other-sources.e2e-spec.ts`: two `''` fallbacks replaced by `assert(...)` (`2a6c241`, `Approved-by: Field (e2e-change)` + *Owner approvals* row), nothing weakened. No `.skip` / `.only` in the diff |
| P1 | pass | Protected paths in the diff: `contracts/.../finance.ts` (P-4 shape only, matches §9), `docs/api/openapi.json` (regenerated), new migration + `migrations.ts` (§9), `docs/features/**` (step 7 sync), `docs/briefs/BRIEF-149` (the brief), locked e2e: `finance-categories:15,64-69,74,78` · `finance-schema:31,70-83` · `finance-pnl:157-170` · `staff-session.ts:73` — all inside the §9 e2e-change list. Trailers on `e3f40ee`, `101ff20`, `2a6c241`, each with an *Owner approvals* row |
| P2 | pass | Runtime code ↔ `runproof` (done) · migration + contract ↔ `guard` (§9) · no screen files (UI none) |
| P3 | pass | Files outside the §4 code map (`business-day.sql.ts`, `expense-source.sql.ts` + spec, `other-income.sql.spec.ts`, `pnl-ledger.service.ts`, `finance-service.types.ts`, `finance.types.ts`, `pnl-period.ts` + spec, service specs, two controllers' OpenAPI text) are each listed with a reason in the handoff *Disclosures* |
| F: SEC-1 | pass | No new or changed route. `/expenses` and `/pnl` keep `@RequirePermissions('finance:manage')`. Manager 403 asserted (`:218`) |
| F: SEC-2 | n/a | No client-sent id is used for ownership. The only id parameter is the server-looked-up system category (`SYSTEM_CATEGORIES_SQL`) |
| F: SEC-3 | n/a | No token or session change |
| F: SEC-4 | pass | Every figure is summed on the server from stored NUMERIC amounts (`line_total`, `performer_fee`, `reservation_payment.amount`, `ticket_hold.amount`, `expense.amount`) in satang (`pnl-figures.ts`) |
| F: SEC-5 | pass | No `buyer_*` / `guest_*` column is selected (`other-income.sql.ts`, header comment). Fixtures use made-up names (`finance-other-sources.e2e-spec.ts:531,551`). No personal data in labels or `lines` |
| F: SEC-6 | n/a | No CORS or socket change |
| U1 · U2 | n/a | UI none |
| R1 | pass | Read on the diff. No type cheats, silent catch or `?? ''` (the one fallback was removed in `2a6c241`). Row readers throw on unknown values (`readSource`, `readKind`, `readInt`). The NEST-71 split into `PnlLedgerService` is inside the module and within the Builder's-choice bound. Merged list sliced to 500 (`finance-responses.ts` `MONTH_LIST_LIMIT`). Each source query is capped at 500 before the merge, which keeps the global first 500 correct because each source is pre-sorted in the same order |
| D1 | pass | `expenses-pnl/design.md` (Status, As-is, Decisions F1 / performer fee / business day / *Other income* incl. forfeited fee / list order, Flow, Contracts, Code map, I-1, Slices F③ ✅) · `requirements.md` R1 / R3 / R4 · events `design.md` PS8 (P-1). I-1 is still enforced (`finance-pnl.e2e-spec.ts` AC 3 buckets unchanged, AC 7). `docs/schema.sql` untouched as briefed |
| D2 | pass | Gates with exits, run proof with results against every expected value, Builder's choices inside bounds, Owner approvals, disclosures (CI `SKIP_E2E`, worktree path, gate-syntax note), Rev 3 brief-check gap with Source |

## Findings
| # | Row | Reference | Must fix / Suggest | `path:line` | Current → Updated |
|---|---|---|---|---|---|
| — | — | — | — | — | No findings |

## Outside the checklist (never blocks by itself)
| # | Type | What | `path:line` | Owner decision |
|---|---|---|---|---|
| O-1 | `risk` | **The full backend e2e suite has not run on this branch anywhere.** CI skips e2e (`SKIP_E2E=TRUE`, "TEMP until 2026-12-14", `ci.yml:80`), but brief §5 says CI runs the full suite. The builder ran the 6 brief files plus a 15-file affected set (green). The one accidental full local run (before the build) showed `menu-recipe-read.e2e-spec.ts` AC-1 red, outside this diff. The reset seed in `staff-session.ts` adds a row for every spec, so a spec that counts categories outside finance would only show up in a full run. The executor's search found none (`git grep` over `app/backend/test`). | `ci.yml:80` · `staff-session.ts:73` | Recommended: **fix now**. Run the full backend e2e once on H (locally through `run.sh --heavy`, or in CI once `SKIP_E2E` is lifted on 2026-12-14) and record it in the ship handoff. Or **accept**. |
| O-2 | `taste` | Worktree is `.claude/worktrees/brief-149-b34c94`, not `.worktrees/BRIEF-149` (CLAUDE.md hard rule 7). Disclosed, and the same arrangement as BRIEF-140 / 141 | handoff *Disclosures* | — |
| O-3 | `taste` | The no-venue-row 06:00 default (`business-day.sql.ts` `COALESCE`) has no test; every e2e seeds a venue | `business-day.sql.ts:4-6` | — |
| O-4 | `taste` | Migration `down` would fail on the FK if an expense ever pointed at the new system row. System rows refuse manual and recurring use, so this should not happen | migration `down` | — |

## FIX
*(none — PASS)*

## Next
▶️ **Next → Claude Code (executor)** · model standard · effort low. PASS. If Field picks O-1 "fix now", run the full backend e2e on H before the ship handoff.
```
ship BRIEF-149
```
