# Handoff — BRIEF-131 Owner sees profit and loss for a day, month or year, and margin per item

| | |
|---|---|
| **Implementer** | kj (Claude Code) · **Brief revision** 3 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-131-finance-pnl-core` (worktree `.worktrees/BRIEF-131`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `4f2b715df0e83e5d6256f65c38e0d7aa5ebb4cc6` (fix round 1) · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49067194251 (green, e2e skipped)

## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts | `pnpm --filter @bar/contracts lint && … typecheck && … test` (+ build) | 0 | 311 passed |
| Lint | `pnpm --filter @bar/backend lint` | 0 | |
| Typecheck | `pnpm --filter @bar/backend typecheck` | 0 | |
| Unit | `pnpm --filter @bar/backend test` | 0 | 811 passed |
| e2e (full) | `PGDATABASE_TEST=bar_test_brief131 pnpm --filter @bar/backend test:e2e` | **1** | 655 of 657 passed; 2 port-collision failures (below) |
| e2e (those 2 specs alone) | `… vitest run --config vitest.config.e2e.ts test/customer-session test/menu-recipe-read` | 0 | 17 passed |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | |

**CI does not run e2e right now** (repo variable `SKIP_E2E=true`, temporary until 2026-12-14), so the full backend e2e was run on this machine; a green CI run on this branch is not e2e proof.

**The full run has not exited 0.** Two full runs on this machine each had random failures in specs that never call `app.listen`, where supertest can reach another local app on 127.0.0.1 (macOS only): final run `customer-session` (socket hang up) and `menu-recipe-read` (404 for 200); the run before the review fixes `iam-staff` (404 for 403, 656 of 657). Every one passed when run alone (17/17, 16/16). Neither the diff nor the two new specs are involved (both new specs listen on 127.0.0.1).

## Acceptance lock
Lock commit `76cfc63` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49025486554 (green with e2e skipped, so the red proof is the local run) — 13 of 13 red:
```text
× AC 1, 2 … AC 10 (finance-pnl.e2e-spec.ts, 12 cases) · AC 7 (finance-pnl-items.e2e-spec.ts)
AssertionError: expected 404 to be 200      (AC 9: expected 404 to be 403; AC 8: 404 against 400 VALIDATION_ERROR)
      Tests  13 failed (13)
```
Already true today: none.

*Names used:* `order_record` / `order_ticket` / `order_item` / `order_item_modifier` / `visit` / `menu_*` / `inventory_*` / `stock_receipt*` / `expense` / `recurring_expense` columns — `docs/schema.sql` · fixture style — `test/reports.e2e-spec.ts:180-330` · `clearStaffAndVenue`, `insertStaff`, `staffSession` — `test/staff-session.ts` · routes and response fields — brief P-1 … P-10.

**Fixtures** (`test/finance-pnl-fixtures.ts`, November 2026; expected figures are hand-written in the specs): highball single and double (whisky 0.80, soda 0.10 per ml) · nuts (no recipe) · gimlet · charge item · modifier delta +20 · comp · void after served · void while pending · void of a recipe-less line · open-bill line with no cost snapshot · container loss · loss with undo · count shortfall and surplus · negative and positive manual adjustment · negative receipt adjustment (ignored) · a loss row before the 06:00 cut-off on each month edge · stock receipt · manual, deleted and recurring expenses · one October line.

## Owner approvals
none (no commit carries `Approved-by:`). Brief Rev 3 (P-5 … P-10, AC changes) was approved by Field in session, 2026-12-13, in the brief check, before any code.

## Pre-handoff review
subagent · Opus (builder: Sonnet) · 0 Must fixed · 6 Suggest: 3 fixed (last year totalled by month as this year; unit tests for cost per month and for rent in a running year), 3 open · 2026-12-13

Open: a `0.00` category is not filtered (the API refuses a 0 amount) · a margin exactly halfway below zero rounds toward zero · past 500 sold menu items the list is cut by name, not by profit.

## Brief check
pass · 2026-12-13 (execute §1b) — gaps found: 7 · closed in session (brief Rev 3). Gate baseline on `main`: green (`15a5fab`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| SQL text and split | `stock-cost.sql.ts`: one query for bucket totals and per-item rows (`GROUPING SETS`) + one for stock-check loss · `pnl.sql.ts`: revenue by month, item sales · `finance.sql.ts`: manual totals | one query per figure group, no N+1; each total rounded once by the database |
| File split | `domain/pnl-period.ts`, `pnl-figures.ts`, `pnl-items.ts`, `pnl.types.ts`, `application/pnl.service.types.ts`, `domain/ports/pnl.query.port.ts` | size and one-class-per-file rules; `StockCostQuery` is the only new export |
| Year-to-date on 29 Feb | 28 Feb of the previous year | as the brief's bound |
| e2e fixtures | one shared file for both specs | one row per P-2 / P-3 rule, listed above |

## Questions the brief did not answer
- The element shape of `otherIncome.lines` (P-4 says `[]`): typed `z.array(z.unknown())` so F③ adds rows without breaking readers. F③ should name the shape.
- A margin that rounds to zero from below prints `0.0`, not `-0.0`.

## Read beyond the Read list
The `finance/**` files of BRIEF-122 (code map) · `stock-loss.sql.ts` (cited by P-2) · `test/staff-session.ts`, `reports.e2e-spec.ts` (fixtures) · `common/money.ts`, `contracts` `stock.ts` `SignedMoneySchema` · `.github/workflows/ci.yml` (to learn e2e is skipped).

## Run proof
Own database `bar_brief131` and own Redis container; migrations, `seed:venue`, `seed:menu`; the built API on :3011; `health` ok; requests of brief §7 through the API; then API stopped, database dropped, container removed. Result: 1 sold line in `revenue` (120.00) and `costSold` (50.14 = 45 ml × 1.1143), 1 in `comps`, 1 in `waste` (voided after accept), 1 `returnedLines` (voided while pending); day view has no `netProfit`; items lists ช้างดราฟต์ with `hasRecipe true`, margin 58.2. Output: `.field-kit/proof/runproof.txt` (untracked). No screen changed.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `finance-pnl.e2e-spec.ts` AC 1, 2 | n/a (no screen) |
| 2 | ✅ | same — comped line in `comps` only | n/a |
| 3 | ✅ | AC 3 (before / after a receipt) | n/a |
| 4 | ✅ | AC 4 | n/a |
| 5 | ✅ | three AC 5 cases (12 months · over 500 rows · months not started) | n/a |
| 6 | ✅ | three AC 6 cases (month · day · year) · `pnl-period.spec.ts` | n/a |
| 7 | ✅ | `finance-pnl-items.e2e-spec.ts` | n/a |
| 8 | ✅ | AC 8 | n/a |
| 9 | ✅ | AC 9 | n/a |
| 10 | ✅ | AC 10 | n/a |

## Disclosures
- **Spec vs reality gaps:** CI skips e2e (above).
- **Compromises:** revenue, cost and expenses are separate reads, not one snapshot: an order placed between them can show in one figure and not yet another until the next request. The items list is capped at 500 menu items. Each month is rounded to 2 decimals before a year is summed.
- **Callers affected:** `IExpenseListQuery.templatesStartedBy` takes `firstDay` too → `ExpenseService.list` passes it; finance e2e re-run. `InventoryModule` exports `StockCostQuery`; stock and order e2e re-run.
- **Files outside the code map:** `test/finance-pnl-fixtures.ts` — shared fixtures of the two specs · `finance/application/expense.service.ts` — the new argument · the finance files listed under *File split* and their specs · `docs/lessons.md` — L-007 (written as L-006, renumbered in fix round 1), on Field's request in session.
- **Out-of-scope defects found:** none new. Known: e2e specs without `app.listen` can answer from another local app on macOS.
- **Living docs updated / env keys / migrations to run:** `expenses-pnl/design.md` (Slices F②, stock port, loss rule, counting rules), `stock/design.md` (port row), `INVARIANTS.md` INV-16. No env keys, no migration. P-5, P-8 and P-9 live in the brief only; the F⑤ brief should read them.

## Fix rounds

### Fix round 1 — `e23eea8` (merge commit)
Audit round 1 on S `03c4628` (CI: https://github.com/khaijeaw65/bar-management-system/actions/runs/49029463301, green, e2e skipped) · 2026-12-13.

#2 [D2] ✓ Before: `git merge-tree --write-tree HEAD origin/main` exit 1, the only conflict `docs/lessons.md` (two L-006 rows). After: `origin/main` (`2dcd7db`) merged, no conflict markers, and `git diff origin/main -- docs/lessons.md` is one added line:
```text
 | L-005 | …                                  (unchanged, main)
 | L-006 | 2026-12-12 | BRIEF-074 Step 0 …    (unchanged, main)
+| L-007 | 2026-12-13 | BRIEF-131 §3 …        (this brief's lesson, only the ID changed)
```
**Merge diff:** `git diff 03c4628 e23eea8` is main's commits (#180, #200, #201: mobile, kit rules and scripts, docs) plus that line. `app/backend`, `app/packages` and `app/frontend` have the same tree hash before and after.

| Check after the merge | Exit | Result |
|---|---|---|
| Contracts lint, typecheck, test (+ build) | 0 | 311 passed |
| Backend lint, typecheck | 0 | |
| Backend unit | 0 | 811 passed |
| OpenAPI check | 0 | |
| Frontend typecheck | 0 | |
| e2e `test/finance*` (`PGDATABASE_TEST=bar_test_brief131`) | 0 | 6 files, 32 passed |
| `check-bans.sh` (new from main) | 0 | pass |
| Run proof (own database and Redis, port 3011, removed afterwards) | 0 | brief §7 figures again: 1 sold, 1 comp, 1 waste, 1 returned; revenue 120.00, costSold 50.14; `.field-kit/proof/runproof.txt` (replaced) |

**Not re-run:** the full backend e2e. `workflow.md` Rev 26, which arrived with this merge, keeps the full suite off this machine; CI still skips e2e (`SKIP_E2E`), and the backend tree is the one the full run in *Gates* covered. The new run proof prints all 12 `months` in the year view (the first saved output showed December only; the service code is the same, and AC 5 asserts 12).

**Found, not fixed:** none.

**Pre-push gate:** passed on S with `TURBO_CONCURRENCY=1` (every task, none skipped, no `--no-verify`): frontend 591, mobile 170, backend 811. The two earlier pushes, with the packages' tests side by side under load average 15–24, failed on frontend and mobile tests (the mobile ones on the 5 s timeout), different frontend files each time; `app/frontend` and `app/mobile` are identical to `main`.
