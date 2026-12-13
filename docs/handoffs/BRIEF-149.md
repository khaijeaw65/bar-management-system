# Handoff — BRIEF-149 Expenses & P&L: other sources (receipt lines, performer fees, other income, payroll label)

| | |
|---|---|
| **Implementer** | kj (Claude Code · Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-149-expenses-other-sources` (worktree `.claude/worktrees/brief-149-b34c94`; see *Disclosures*) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `1fa16fd` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49134544158 — green; e2e skipped by `SKIP_E2E` (see *Gates*)

## Gates
Every command ran through `scripts/field-kit/run.sh` from the worktree root, on the final tree except where a row says otherwise. Logs are in `.field-kit/logs/`. Backend e2e used its own database, `bar_test_brief149`, which was dropped `WITH (FORCE)` before the affected-set run, and its own Redis, `redis149` on `:6449`. The memory note on new-migration branches asks for both.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint · typecheck · unit (+ build) | `pnpm --filter @bar/contracts lint && … typecheck && … test && … build` | 0 | 25 files · 360 passed (after step 1, the only contracts change) |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean (after step 1) |
| Backend lint · typecheck · unit | `pnpm --filter @bar/backend lint && … typecheck && … test src/modules/finance` | 0 | 10 files · 45 passed |
| Backend e2e (brief §5, 6 files) | `PGDATABASE_TEST=bar_test_brief149 REDIS_URL=redis://127.0.0.1:6449 pnpm --filter @bar/backend test:e2e test/finance-other-sources.e2e-spec.ts test/finance-pnl.e2e-spec.ts test/finance-pnl-items.e2e-spec.ts test/finance-expenses.e2e-spec.ts test/finance-schema.e2e-spec.ts test/finance-categories.e2e-spec.ts` | 0 | 6 files · 38 passed |
| Backend e2e (affected, extra) | same env, `test:e2e test/finance test/updated-at-trigger test/events-schema test/tickets-schema test/purchasing-schema test/purchasing-receipts test/route-permissions test/openapi` | 0 | 15 files · 94 passed (fresh DB) |
| Lock spec after the CORE-02 fix | same env, `test:e2e test/finance-other-sources.e2e-spec.ts` | 0 | 10 passed (`2a6c241`) |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` unchanged after export |

**Gate syntax.** The brief's §5 e2e line passes `-- <files>`. Through pnpm, vitest receives the `--` and runs **the whole suite**. That happened once, on the Step 0 red run (99 files, 703 tests). Every later run named the files with no `--`. That one full run also counts as a pre-build baseline: 695 passed, my 7 new reds failed, and `menu-recipe-read.e2e-spec.ts` AC-1 failed (`expected 201, got 404` in `createItem`). That spec is outside this diff, and `main` CI is green on it.

**CI does not run e2e** (repo variable `SKIP_E2E=TRUE`, "TEMP until 2026-12-14" in `ci.yml:80`). So the full backend e2e suite has **not** run on the built branch anywhere. To narrow the gap, the *affected* row covers:
- every finance spec;
- every migration down/up chain that touches finance or the source tables (`updated-at-trigger`, `events-schema`, `tickets-schema`, `purchasing-schema`);
- the receipt write paths;
- `route-permissions` and `openapi`.

Every spec boots `AppModule`, so a wiring break would fail them all. No `--no-verify`.

## Acceptance lock
Lock commit `558a716` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49132068310 — green, but e2e was skipped (see above). Local red run (log `.field-kit/logs/e2e-red.log`). Every failure is an assertion about the missing behaviour:
```text
AC 1   AssertionError: expected [] to deeply equal [ { source: 'receipt', …(7) } ]
AC 3   AssertionError: expected [] to deeply equal [ { source: 'event', …(7) } ]
AC 4   AssertionError: expected [] to deeply equal [ { source: 'payroll', …(7) } ]
AC 5   AssertionError: expected { total: '0.00', lines: [] } to deeply equal { total: '8400.00', …(1) }
AC 6   AssertionError: expected [] to deeply equal [ [ …(2) ], [ …(2) ] ]
AC 8   AssertionError: expected { '2026-01': '0.00', …(11) } to match object { '2026-10': '-2040.00', …(2) }
AC 10  AssertionError: expected [] to deeply equal [ { sort_order: 8, …(2) } ]
```
**Already true before the build:**
- AC 2: a cancelled receipt was counted nowhere, because nothing was counted.
- AC 7: there were no new sources, so the figures equal BRIEF-131's. The year figures are worked out by hand in the spec comment.
- AC 9: the brief says it is already green and keeps it as a guard.

No test bug was found before the lock. After the lock, one e2e-change fixed a CORE-02 fallback (*Owner approvals*).

Names used (never guessed):
- `stock_receipt (client_key, source, received_at, total, payment_method, paid, cancelled_at)` → `1763900000000-PurchasingCore.ts:74-93`; `stock_receipt_line (receipt_id, line_no, inventory_item_id, description, line_total, is_expense)` → `:96-108`
- `event (kind, title, starts_at, ends_at, performer, performer_fee, status)` → `1764100000000-EventsCore.ts:192-215`
- `reservation (scope, source, starts_at, guest_name, headcount, status)` → `EventsCore.ts:162-182`; `reservation_payment (reservation_id, kind, amount, method, status, paid_at)` + `UNIQUE (reservation_id, kind)` → `:220-240`
- `ticket_hold (event_id, buyer_name, consent_at, qty, unit_price, amount, qr_payload, expires_at, status, paid_at, phone_purge_at)` → `1764500000000-TicketingCore.ts:15-34`
- `expense (category_id, amount, incurred_on, note, source, source_id, deleted_at)` → `1764300000000-FinanceCore.ts:39-53`; `venue.business_day_cutoff` default `06:00` → `1762000000000-VenueAndMenu.ts:28`
- `ExpenseRowSchema` fields → `contracts/src/schemas/finance.ts:53-62`; `otherIncome { total, lines }` → `:151`; `OtherIncomeLine` → brief P-4
- `SYSTEM_CATEGORY` / `EXPENSE_NOT_MANUAL` codes → `contracts/src/schemas/errors.ts:65-66`; system-category refusal calls → `test/finance-categories.e2e-spec.ts:99-112`
- Fixtures: `insertStockItem`, `buildCatalog`, `buildNovember` → `test/finance-pnl-fixtures.ts:67,111,273`; BRIEF-131 figures for AC 7 → `test/finance-pnl.e2e-spec.ts:112-132,174-185`; `registeredMigration` pattern → `test/events-schema.e2e-spec.ts:276-281`
- `clearStaffAndVenue` clears `reservation_payment` / `ticket_hold` / `event` → `test/staff-session.ts:57-62`

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `e3f40ee` | brief §9 e2e-change, approved in the planning session: `finance-schema.e2e-spec.ts` (new seeded row; down/up order with the new migration), `finance-categories.e2e-spec.ts` (two system categories; next `sortOrder` 9), `staff-session.ts` reset seed | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `101ff20` | brief §9 e2e-change: `finance-pnl.e2e-spec.ts:157-164`. The receipt's `is_expense` 240.00 line now counts: month expenses 2240.00, net −1554.00, every bucket and `previous` unchanged | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `2a6c241` | locked `finance-other-sources.e2e-spec.ts:385,412`: fixture ids read with `assert(…)` instead of the `''` fallbacks (CORE-02, pre-handoff review). No assertion changed. Field OK'd it in this session ("Approve the fix") | 2026-12-13 |

## Pre-handoff review
`Reviewed: subagent · sonnet (builder: opus) · 0 Must · 1 Should fixed · 7 Notes open · 2026-12-13`.

**Fixed:** the Should, CORE-02 `?? ''` / `= ''` in the lock spec, in `2a6c241` with Field's e2e-change OK.

**Notes left open:**
1. The venue-less 06:00 default has no test, because every e2e seeds a venue. The SQL `COALESCE` is checked by reading it.
2. The SQL row-reader unit specs are thin; the SQL itself is covered by e2e, as the brief plans.
3. `readFlag` is now exported inside the module.
4. Files outside the code map are disclosed below.
5. Migration `down` would fail on the FK if an expense ever referenced the system row. System rows refuse manual and recurring use, so this should not happen.
6. Migration `up` is not idempotent, the same as FinanceCore.
7. AC / P-# / I-1 / rule checks found nothing to fix.

## Brief check
`pass · 2026-12-13 · gaps 1 (closed in session, Rev 3)` (execute §1b). P-7 said rows dated after today don't count in `/pnl`, but said nothing about `GET /expenses?month=`. Field chose "list them" (as recurring and future manual rows are listed today); P-7 gained one sentence. Two more checks were walked and needed no change:
- `updated-at-trigger.e2e-spec.ts` runs FinanceCore down/up without the new migration. The reset seed in `staff-session.ts` restores the row for the next spec.
- `finance-expenses` cleanup deletes non-seeded categories; the reseed covers that too.

Gate baseline on `main`: green (`ci-wait.sh origin/main --no-wait` → green on `0c07c44`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| SQL file split | `business-day.sql.ts` (cut-off CTE with the 06:00 default, `businessDayOf`, `inBusinessDays` raw range), `expense-source.sql.ts` (receipt / event / payroll list + totals, row reader), `other-income.sql.ts` | the "SQL file split" bound; one fragment for P-3 / P-9, used by both reads |
| One SQL per source or `UNION ALL` | expenses: one SQL per source, run in parallel; other income: one `UNION ALL` grouped by month and kind | same rows and the same uncapped-totals rule either way |
| Port method names | `IExpenseListQuery.sourcedInMonth(bounds)` / `sourcedTotals(bounds)`; `IOtherIncomeQuery.totalsByMonth(span)` | inside `modules/finance/`, no new export |
| System category lookup | one query, `is_system AND name = ANY(…)`, for both system rows; a missing one throws `Error` (500) | P-2 "never a silent drop"; the receipt category uses the same lookup |
| `PnlLedgerService` (new provider) | the ledger read (revenue, cost, expenses of every source, other income) moved out of `PnlService` | `PnlService` already had 5 injections (NEST-71), and the new port would have made 6; a private helper inside the module |
| P-7 cap | `spanUntil(span, today)` (domain, unit-tested): new expense sources and other income are read up to today; a span that has not started reads nothing | one rule for day, month, year, `previous` and `months[]` |
| Receipt tie-break (P-8) | after `incurredOn` and source rank: newest `created_at` first (as manual rows), then `line_no` ascending | DR-049 "lines are always read ORDER BY line_no"; existing `compareRows` sorts newest first |
| Run-proof NOT NULL values | none needed: every §7 insert ran as written | — |

## Questions the brief did not answer
- The list's handling of future-dated rows was settled at the brief check (Rev 3).
- `OtherIncomeLineSchema` keeps the enum inline, exactly as P-4 wrote it. I first extracted an `OtherIncomeKindSchema` export, then reverted it before the commit, because a second shared export goes beyond P-4's wording. The backend reads the kind type as `OtherIncomeLine['kind']`.

## Read beyond the Read list
- `docs/rules/reviews.md` §5, `docs/handoffs/_TEMPLATE.md`, `docs/handoffs/BRIEF-141.md` — review and handoff format, the throwaway-DB run-proof stack, the `SKIP_E2E` note.
- `docs/briefs/BRIEF-087-…md` §7 — the base lines §7 builds on.
- `test/finance-pnl.e2e-spec.ts`, `finance-expenses.e2e-spec.ts`, `finance-categories.e2e-spec.ts`, `finance-schema.e2e-spec.ts`, `updated-at-trigger.e2e-spec.ts`, `staff-session.ts` — what the new migration and reset seed touch.
- `expense-category.service.ts:45-70` — the system check runs before the PIN, so AC 10's DELETE needs no PIN set.
- `common/business-date.ts`, `common/persistence/row-values.ts`, `reports.typeorm-queries.ts:28-37` — the business-day helpers, row readers and `DEFAULT_CUTOFF`.

## Run proof
**Stack:** the running `infra-postgres-1` with a throwaway database `bar_brief149` (created, then dropped `WITH (FORCE)`), own Redis `redis149` on `:6449`. The API was `node --env-file=.env dist/main.js`, built at `f80d0d6`. The only later code change is the test-only `2a6c241`. Environment: `PGDATABASE=bar_brief149`, `PORT=3011`, `NODE_ENV=local`, `TURNSTILE_SECRET_KEY` (environment values win over `.env`, so `.env` was not edited).

`migration:run` applied `FinanceEventPerformerCategory1764600000000`; `seed:venue` ok; health 200; owner demo login. Brief §7 commands, with each result against the expected row:
- System categories: `วัตถุดิบไม่นับสต็อก|t`, `ค่านักดนตรี (อีเวนต์)|t` — **2, as expected**.
- `TODAY` = 2026-12-13; event, receipt (Ice 150 expense + Stock line 300) and forfeited deposit 500 inserted 1 h after today's cut-off. No NOT NULL gaps.
- `GET /expenses?month=2026-12` → `{"event":1,"receipt":1}`. Rows: receipt `วัตถุดิบไม่นับสต็อก` **150.00** "Ice" (not 300.00); event `ค่านักดนตรี (อีเวนต์)` **3000.00** "Proof Live"; both dated 2026-12-13.
- `GET /pnl?period=day` → otherIncome `{"total":"500.00","lines":[{"kind":"forfeited_deposit","amount":"500.00"}]}`; expenses **3150.00** (3000.00 + 150.00); `netProfit` absent.
- `GET /pnl?period=month` → the same other income; expenses `3150.00`; gross `0.00`; net **−2650.00** (= 500 − 3150).

API stopped by its own PID; `:3011` free; database dropped. Transcript: `.field-kit/proof/runproof.txt` (untracked). No screen (UI none).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `finance-other-sources.e2e-spec.ts` AC 1 · `finance-pnl.e2e-spec.ts` AC 3 (e2e-change) · `expense-source.sql.spec.ts` · run proof (150.00, not 300.00) | n/a (no screen) |
| 2 | ✅ | `finance-other-sources.e2e-spec.ts` AC 2 | n/a |
| 3 | ✅ | `finance-other-sources.e2e-spec.ts` AC 3 (cancelled / draft / NULL fee and the `source = 'event'` expense row excluded) · run proof (event 3000.00) | n/a |
| 4 | ✅ | `finance-other-sources.e2e-spec.ts` AC 4 (soft-deleted payroll excluded) | n/a |
| 5 | ✅ | `finance-other-sources.e2e-spec.ts` AC 5 (lines, total 8400.00, net 8400.00, manager 403) · `pnl.service.spec.ts` other-income case · run proof | n/a |
| 6 | ✅ | `finance-other-sources.e2e-spec.ts` AC 6 (05:59:59 → previous day, 06:00 → same day, 1 Dec 05:59 → November on month and year, no `netProfit` on day) | n/a |
| 7 | ✅ | `finance-other-sources.e2e-spec.ts` AC 7 (day, month, year equal BRIEF-131; `otherIncome {'0.00', []}`; buckets unchanged) · `finance-pnl*.e2e-spec.ts` green | n/a |
| 8 | ✅ | `finance-other-sources.e2e-spec.ts` AC 8 (`months[]`, year = Σ months, `previous` Oct, tomorrow's rows absent from month and day but listed) · `pnl.service.spec.ts` today cut · `pnl-period.spec.ts` `spanUntil` | n/a |
| 9 | ✅ | `finance-other-sources.e2e-spec.ts` AC 9 · `finance-expenses.e2e-spec.ts` AC 11 | n/a |
| 10 | ✅ | `finance-other-sources.e2e-spec.ts` AC 10 (once, `is_system`, sort 8; 409 `SYSTEM_CATEGORY` ×3; manual POST into `ค่านักดนตรี` 201; `down` removes only it, `up` restores it) · `finance-schema` / `finance-categories` green · run proof | n/a |

## Disclosures
- **Spec vs reality gaps:**
  - 1, closed at the brief check as Rev 3.
  - Brief §5's `test:e2e -- <files>` runs the full suite (*Gates*).
  - Brief §5 expects CI to run the full e2e suite, but CI skips it (`SKIP_E2E`).
- **Worktree path:** this session runs in `.claude/worktrees/brief-149-b34c94`, the same arrangement as BRIEF-140 and BRIEF-141, instead of `.worktrees/BRIEF-149`. Its branch was renamed to `feat/BRIEF-149-expenses-other-sources`, starting from `origin/main` @ `0c07c44` with no upstream until the first push. The brief was moved in from the main checkout, where it was untracked, and committed at Rev 3 (`b56a734`).
- **Compromises:** none.
- **Callers affected:**
  - `IExpenseListQuery` gained two methods. `ExpenseService.listMonth` and the P&L ledger call them; `finance-expenses` and `finance-pnl*` e2e are green.
  - `monthRows` now takes one `IMonthExpenseSources` input instead of three parameters (NEST-19). Its only caller is `ExpenseService`.
  - The ledger move left `PnlService`'s public methods unchanged.
  - The reset seed in `staff-session.ts` adds one category for every e2e spec. Only the finance specs read category lists, and the affected set is green.
  - No transaction boundary moved: everything here is read-only.
- **Files outside the code map** (brief §4 / §9), each with why:
  - `infrastructure/persistence/business-day.sql.ts`, `expense-source.sql.ts` (+ `.spec.ts`), `other-income.sql.spec.ts` — SQL file split (Builder's choice).
  - `application/pnl-ledger.service.ts` — NEST-71 split (Builder's choice).
  - `application/finance-service.types.ts` (`IMonthExpenseSources`), `domain/finance.types.ts` (`ISourcedExpenseRow`), `domain/pnl-period.ts` + spec (`spanUntil`) — types and the P-7 rule.
  - `application/expense.service.spec.ts`, `pnl.service.spec.ts` — unit tests of the changed services.
  - `infrastructure/http/expenses.controller.ts:34-40`, `pnl.controller.ts:27-31` — OpenAPI description text only (NEST-41: the old text said "manual + recurring" and nothing about other income); `openapi.json` regenerated.
  - `docs/briefs/BRIEF-149-…md` — the seed.
- **Out-of-scope defects found:** none logged. The `menu-recipe-read.e2e-spec.ts` AC-1 404 seen in the one accidental full local run is outside this diff and green on `main` CI.
- **Living docs updated / env keys / migrations to run:**
  - `docs/features/expenses-pnl/design.md` — Status, As-is, Decisions F1, performer fee, business day, *Other income*, list order, Flow, Contracts P1 / P2 / PS6, Code map, I-1, Slices F③ ✅.
  - `docs/features/expenses-pnl/requirements.md` — R1 / R3 / R4 notes.
  - `docs/features/events-reservations/design.md` — PS8 wording, P-1.
  - `docs/api/openapi.json`.
  - **Migration to run:** `1764600000000-FinanceEventPerformerCategory` (one inserted row). No env key. `docs/schema.sql` not touched (brief step 7).
- **Local resources:** the `redis149` container (`:6449`) and the `bar_test_brief149` test database stay up for audit fix rounds. Remove both after merge: `docker rm -f redis149` and drop the database.
