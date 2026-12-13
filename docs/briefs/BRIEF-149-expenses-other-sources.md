# BRIEF-149 — Expenses & P&L: other sources (receipt lines, performer fees, other income, payroll label)

| | |
|---|---|
| **Owner** | Field · **Implementer** <id> (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: expenses-pnl` → [requirements](../features/expenses-pnl/requirements.md) · slice **F③** ([design → Slices](../features/expenses-pnl/design.md)) |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-131 (F②) merged #203 · BRIEF-091 (purchasing ①) merged #159 · BRIEF-093 (events E①) merged #165 · BRIEF-140 (ticketing T①) merged #221 · **Unblocks** staff-schedule H④ (payroll rows show up with no finance change) · ticketing T③ income in P&L |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: standard / high · audit: standard / high |
| **Flags** | money (read-only figures) · contract (`/pnl` `otherIncome.lines` typed) — hard flags: 1 (money). The migration only inserts one new row; no existing row changes. |

## 1. Goal
The owner's P&L and expense list show every cost and earning the shop already records, with nothing typed in twice: non-stock lines on purchase receipts, performer fees of published events, wage rows that payroll writes later, and other income (whole-bar fees, forfeited deposits, ticket sales). Requirements: R1 (automatic sources), R3 (other income), R4 (payroll label only) · design PS6 · Decisions F1, *Other income* · staff-schedule Decision Q1.

## 2. Scope
**In:**
- `GET /expenses?month=` adds `receipt`, `event` and `payroll` rows to the existing `manual` + `recurring` rows. **`ExpenseRowSchema` does not change** (`app/packages/contracts/src/schemas/finance.ts:53-62` already lists all five sources). `?categoryId=` stays manual only.
- `GET /pnl` (day, month, year, and the previous span) counts the same three expense sources in `expenses.total` / `byCategory` / `netProfit`, and fills `otherIncome { total, lines }`.
- Contract: type `otherIncome.lines` (P-4).
- Migration: insert one new system category `ค่านักดนตรี (อีเวนต์)` for performer fees (P-2). The existing `ค่านักดนตรี` is untouched and stays usable for manual entries.
- Payroll: rows with `expense.source = 'payroll'` that payroll writes later are listed and counted. **F③ writes no payroll rows** and does not build `ExpenseRecorder`.
- Locked e2e changes approved by Field (§9 *e2e-change*).

**Out:**
- `ExpenseRecorder` port and pay-run writes → staff-schedule H④.
- Ticket rows: they stay empty until ticketing T③ (BRIEF-142) merges. The query is built and tested against inserted fixture rows.
- Web: no screen change. Other-income sub-rows on the P&L screen are a later web brief. F⑤ shows the total only (BRIEF-135 P-9).
- No edits in `events`, `purchasing`, `ticketing` or `staff-schedule` modules. Finance reads their tables (slice Q1).
- No new index (P-9).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Month with a receipt that has 1 `is_expense` line and 1 stock line | `GET /expenses` lists 1 `receipt` row (system category `วัตถุดิบไม่นับสต็อก`, `sourceRef` = line id, `label` = line description, `incurredOn` = business day of `received_at`). The stock line is not listed. `/pnl` expenses include that line only (F1, I-1). |
| 2 | Receipt cancelled (`cancelled_at` set) | Its lines are in neither `/expenses` nor `/pnl`. |
| 3 | Published event with `performer_fee`; a cancelled one and a draft one with fees in the same month; a published one with fee NULL; plus an `expense` row with `source = 'event'` | Only the published one with a fee shows: 1 `event` row (category `ค่านักดนตรี (อีเวนต์)`, `sourceRef` = event id, `label` = event title, `incurredOn` = business day of `starts_at`), counted once in `/pnl`. The `expense` row with `source = 'event'` is neither listed nor counted (P-6). |
| 4 | `expense` row with `source = 'payroll'` (inserted by the test), not deleted | Listed as `payroll` and counted in `/pnl` under its category. Soft-deleted → not shown. |
| 5 | Month with fees `paid` 5000 and `forfeited` 2000, fee `refunded` 4000, fee `pending`, deposit `forfeited` 500, deposit `applied` 700, deposit `paid` (unresolved), hold `paid` 900, holds `held` and `rejected` | `otherIncome.lines` = `[whole_bar_fee 7000.00, ticket 900.00, forfeited_deposit 500.00]`, total 8400.00. `netProfit` = grossProfit + otherIncome − expenses. The refunded / pending / applied / unresolved / held / rejected rows count nowhere. A non-finance user gets 403 on `/pnl`. |
| 6 | Rows on two business days, and rows 1 s before and at the venue cutoff, and a row at 1 Dec 05:59 Bangkok (cutoff 06:00) | Day view shows only that business day's rows (no `netProfit`). The row 1 s before the cutoff belongs to the previous business day. The 1 Dec 05:59 row lands in November on the month and year views. |
| 7 | **No rows** in any new source (empty receipt, event, payroll and ticket tables) for day, month and year | Every figure equals the BRIEF-131 result. `otherIncome = { total: '0.00', lines: [] }`. Every bucket stays exact (I-1 per bucket). |
| 8 | Rows in Oct and Nov; a published event and a paid fee dated after today's business day in the current month | `months[]` and `previous` include the new sources by their own business days. Year total = Σ its 12 months. Rows dated after today's business day do not count yet (P-7). |
| 9 | `PATCH` / `DELETE /expenses/:id` on a payroll id, a receipt-line id, an event id | 409 `EXPENSE_NOT_MANUAL` · 404 · 404, as today (`expense.service.ts:87-109`; the payroll case is already green, `finance-expenses.e2e-spec.ts:205-227`). |
| 10 | After the migration | `ค่านักดนตรี (อีเวนต์)` exists once, `is_system = true`. `PATCH` / `DELETE` on it → 409 `SYSTEM_CATEGORY`. A manual `POST /expenses` into the existing `ค่านักดนตรี` still → 201. The migration's `down` removes only the row it added. |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/providers/database/migrations/1764600000000-FinanceEventPerformerCategory.ts` (new) | P-2 insert / delete — class `FinanceEventPerformerCategory1764600000000` |
| `app/backend/src/providers/database/migrations.ts` | register the new migration after `TicketingCore1764500000000` |
| `app/backend/src/modules/finance/domain/ports/expense-list.query.port.ts` | new read methods: other-source rows in a month (list) · other-source totals per month and category (P&L, uncapped) |
| `app/backend/src/modules/finance/domain/ports/other-income.query.port.ts` (new) | other income per month and kind |
| `app/backend/src/modules/finance/infrastructure/persistence/finance.sql.ts` · `expense-list.typeorm-query.ts` | SQL for receipt / event / payroll rows (reads `stock_receipt(_line)`, `event`, `expense`) |
| `app/backend/src/modules/finance/infrastructure/persistence/other-income.sql.ts` · `other-income.typeorm-query.ts` (new) | SQL for `reservation_payment` (+ `reservation.starts_at`) and `ticket_hold` |
| `app/backend/src/modules/finance/application/expense.service.ts` · `finance-responses.ts` (`monthRows` / `compareRows`, `:38-72`) | `GET /expenses?month=` merges all sources, order and the 500 cap (P-8) |
| `app/backend/src/modules/finance/application/pnl.service.ts` · `pnl.service.types.ts` (`ILedger`) · `domain/pnl-figures.ts` (`:23-26`) · `domain/pnl.types.ts` (`IFiguresInput`) | expenses + other income in figures, day / month / year / previous |
| `app/backend/src/modules/finance/finance.module.ts` (`:35-41`) | binds the new query port |
| `app/packages/contracts/src/schemas/finance.ts` (`:144`) | `OtherIncomeLineSchema` and the `otherIncome.lines` type (P-4) |
| `docs/api/openapi.json` | regenerated |
| `app/backend/test/finance-other-sources.e2e-spec.ts` (new) | acceptance e2e |
| locked: `test/finance-pnl.e2e-spec.ts` · `test/finance-schema.e2e-spec.ts` · `test/finance-categories.e2e-spec.ts` · `test/staff-session.ts` | only the e2e-change lines in §9 |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/expenses-pnl/requirements.md` | R1 · R3 · R4 | sources and counting rules |
| `docs/features/expenses-pnl/design.md` | Decisions: F1 · *Other income* · *P&L counting rules* · *Periods* · *Expense list & uncapped P&L aggregation* · Flow diagram · Contracts P1 (`expense`), P2 Expenses + P&L, CD-22 PS6 · Rules: Invariant I-1 · Slices row F③ | what to build against |
| `docs/features/staff-schedule/design.md` | Decision **Q1** (*Wages expense through a finance port*) | payroll rows arrive as `expense.source = 'payroll'` |
| `docs/features/events-reservations/design.md` | Contracts `event` (`:81`), `reservation_payment` (`:84`) · PS8 (`:105`) · I-2 (`:164`) | performer fee rule · fee / deposit statuses |
| `docs/features/purchasing/design.md` | Contracts `stock_receipt`, `stock_receipt_line` (`:79-81`) | receipt columns, `is_expense` |
| `docs/features/ticketing/design.md` | Contracts `ticket_hold` (`:76`) · requirements R6 | ticket income |
| `docs/briefs/BRIEF-131-*.md` | §9 P-4, P-7 · §7 run proof | placeholder and uncapped-totals rules · run-proof base |
| `app/backend/src/modules/inventory/infrastructure/persistence/stock-cost.sql.ts` | `:44-51` (venue CTE, business-day expression) | pattern for P-3 |

## 5. Gates
**Setup:**
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Local gates** (affected checks + this brief's e2e only):
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test -- src/modules/finance
bash scripts/field-kit/run.sh --heavy be-e2e-finance -- pnpm --filter @bar/backend test:e2e -- test/finance-other-sources.e2e-spec.ts test/finance-pnl.e2e-spec.ts test/finance-pnl-items.e2e-spec.ts test/finance-expenses.e2e-spec.ts test/finance-schema.e2e-spec.ts test/finance-categories.e2e-spec.ts
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck
```
**CI:** the full suite, read with `scripts/field-kit/ci-wait.sh` after S, each fix and H.

## 6. Acceptance test plan  *(e2e)*
Written at Step 0, run red, committed as `test(BRIEF-149): acceptance (red)`. Fixtures insert rows straight into `stock_receipt(_line)` (`insertStockReceipt`, `test/finance-pnl-fixtures.ts:247`), `event`, `reservation` + `reservation_payment`, `ticket_hold`, `expense` (`insertExpense`, `:225`). Notes for fixtures: `reservation_payment` is `UNIQUE (reservation_id, kind)` → one reservation per fee / deposit row. A `ticket_hold` needs a parent event: make it a draft or `performer_fee` NULL so it adds no expense. `ticket_hold` needs `consent_at`, `qr_payload`, `expires_at`, `phone_purge_at`, and a made-up `buyer_name`.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | receipt in Nov: line A `is_expense` 120.00, line B stock 300.00 | `GET /expenses?month=2026-11` · `GET /pnl?period=month&date=2026-11-01` | 1 `receipt` row 120.00 in `วัตถุดิบไม่นับสต็อก`. `/pnl` expenses +120.00, never +300.00 | `test/finance-other-sources.e2e-spec.ts` |
| 2 | same receipt with `cancelled_at` set | both calls | no receipt row, expenses unchanged | same |
| 3 | events in Nov: published fee 3000, cancelled 2000, draft 1000, published NULL · `expense` source `event` 3000 | both calls | one `event` row 3000.00 in `ค่านักดนตรี (อีเวนต์)`. `/pnl` +3000.00 (not 6000.00) | same |
| 4 | `expense` payroll 9000 (+ a soft-deleted payroll row) | both calls | one `payroll` row 9000.00, counted once | same |
| 5 | AC 5 rows | `GET /pnl?period=month` as owner · as manager without `finance:manage` | lines + total 8400.00 + netProfit formula · 403 | same |
| 6 | receipts at cutoff −1 s and at the cutoff, a fee paid 1 Dec 05:59 Bangkok, rows on two days | `/pnl` day both days · month Nov · year 2026 | each row on its business day; 05:59 row in Nov; no `netProfit` on day | same |
| 7 | no rows in any new source | `/pnl` day, month, year | same figures as the BRIEF-131 fixture (`buildNovember`). `otherIncome {'0.00', []}`. sold / comp / waste / returned / loss unchanged (I-1) | same |
| 8 | rows in Oct and Nov · a published event and a paid fee dated on tomorrow's business day (real clock; if tomorrow is next month, assert it is absent from the current month all the same) | `/pnl?period=year` · month `previous` · current month | `months[]` per month · year = Σ months · `previous` has Oct rows · future-dated rows absent | same |
| 9 | payroll id · receipt-line id · event id | `PATCH` + `DELETE /expenses/:id` | 409 `EXPENSE_NOT_MANUAL` · 404 · 404 (already green — kept as a guard) | same |
| 10 | migrated DB | `PATCH` / `DELETE /expense-categories/<new id>` · `POST /expenses` into `ค่านักดนตรี` · migration `down` then `up` (pattern `test/events-schema.e2e-spec.ts:87`, own copy of its `registeredMigration` helper `:277-281`) | 409 `SYSTEM_CATEGORY` · 201 · down removes exactly that row, up adds it once | same |

## 7. Run proof  *(runproof)*
Fresh dev DB, repo root, `app/backend/.env` from `.env.example` (`PORT=3011`, `NODE_ENV=local`). Lines 1–11 are BRIEF-087 §7 unchanged (stack, seeds, owner demo login into `/tmp/j`, `API` / `PSQL`). Other modules' rows are inserted with `PSQL`, because this proof is about finance reads. Then:
```bash
pnpm --filter @bar/backend migration:run
eval "$PSQL \"select name, is_system from expense_category where is_system order by sort_order\""
TODAY=$(eval "$PSQL \"select ((now() at time zone 'Asia/Bangkok') - business_day_cutoff)::date from venue limit 1\"")
AT="((select ('$TODAY'::date + business_day_cutoff + interval '1 hour') from venue limit 1) at time zone 'Asia/Bangkok')"   # 1 h after today's cutoff: every row lands on TODAY
eval "$PSQL \"insert into event (kind, title, starts_at, ends_at, performer, performer_fee, status) values ('open', 'Proof Live', $AT, $AT + interval '3 hour', 'Band', 3000, 'published')\""
eval "$PSQL \"with r as (insert into stock_receipt (client_key, source, received_at, total, payment_method, paid) values (gen_random_uuid(), 'cash_buy', $AT, 450, 'cash', true) returning id) insert into stock_receipt_line (receipt_id, line_no, description, line_total, is_expense, over_ordered) select id, 1, 'Ice', 150, true, false from r union all select id, 2, 'Stock line', 300, false, false from r\""
eval "$PSQL \"with r as (insert into reservation (scope, source, starts_at, guest_name, headcount, status) values ('seats', 'staff', $AT, 'Test Guest', 2, 'cancelled') returning id) insert into reservation_payment (reservation_id, kind, amount, method, status, confirmed_via, paid_at) select id, 'deposit', 500, 'cash', 'forfeited', 'cash', $AT from r\""
curl -s -b /tmp/j "$API/expenses?month=${TODAY%-*}" | jq '[.data[] | .source] | group_by(.) | map({(.[0]): length}) | add'
curl -s -b /tmp/j "$API/pnl?period=day&date=$TODAY" | jq '.data.current.otherIncome, .data.current.expenses'
curl -s -b /tmp/j "$API/pnl?period=month&date=$TODAY" | jq '.data.current.otherIncome, .data.current.expenses.total, .data.current.netProfit'
pkill -f 'nest start'
```
Expected (recorded in the handoff): 2 system categories (`วัตถุดิบไม่นับสต็อก`, `ค่านักดนตรี (อีเวนต์)`) · the list has 1 `receipt` (150.00, not 300.00) and 1 `event` (3000.00) · other income `[{ kind: 'forfeited_deposit', amount: '500.00' }]` · expenses include 3150.00 from these rows. If an insert fails on a NOT NULL column, add that column's value from the migration and note it. If a `jq` path returns `null`, read the raw response and use the matching path.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `app/packages/contracts/src/schemas/finance.ts` (P-4 only) · `docs/api/openapi.json` (regenerated) · new migration `1764600000000-FinanceEventPerformerCategory.ts` + its line in `migrations.ts`.
- **e2e-change** — `Approved-by: Field (e2e-change)`, Field, in session, 2026-12-13. Only these lines, only this change:
  - `app/backend/test/finance-pnl.e2e-spec.ts:157-164` — "a stock receipt changes no figure": the `is_expense` 240.00 line now counts as an expense (F1). Assert month expenses +240.00 and every bucket unchanged.
  - `app/backend/test/finance-schema.e2e-spec.ts:23-30` — add `ค่านักดนตรี (อีเวนต์)` (`sort_order 8`, `is_system true`) to `SEEDED_CATEGORIES`. `:67-80` — after FinanceCore `up`, re-apply `FinanceEventPerformerCategory` `up` (and `down` it first on the way down).
  - `app/backend/test/finance-categories.e2e-spec.ts:15,64-69` — `isSystem` is true on both system categories. `:74,78` — the next created category's `sortOrder` 8 → 9 (the new system row takes 8; `MAX(sort_order)+1`, `expense-category.typeorm-repository.ts:67-70`). Field, in session, 2026-12-13.
  - `app/backend/test/staff-session.ts:72-73` — the reset seed adds `('ค่านักดนตรี (อีเวนต์)', 8, true)`.
- **Pre-decided**
  - **P-1 Performer fee is read live.** `event.performer_fee` counts while `status = 'published'` and `performer_fee IS NOT NULL`, on the business day of `starts_at`. Finance SQL reads `event`. No `expense` row is written, and the events module is unchanged. events PS8's "`source = event` row" wording is synced to this in step 7. Source: Field, in session, 2026-12-13.
  - **P-2 New system category for performer fees.** The migration inserts `('ค่านักดนตรี (อีเวนต์)', sort_order 8, is_active true, is_system true)`. `down` deletes that row by its name **and** `is_system = true` (system rows cannot be renamed or deleted, so the pair is unique). Performer-fee rows use the id found by `is_system = true AND name = 'ค่านักดนตรี (อีเวนต์)'`. If that row is missing, the read throws (a 500, never a silent drop). The existing `ค่านักดนตรี` is unchanged and stays usable for manual and recurring entries. Source: Field, in session, 2026-12-13 (replaces Rev 1's "make ค่านักดนตรี system", after the Dry Run found the `requireUsable` side effects).
  - **P-3 Business day of each source.** Receipt line → `stock_receipt.received_at`. Performer fee → `event.starts_at`. Whole-bar fee → `reservation_payment.paid_at`. Ticket → `ticket_hold.paid_at`. Forfeited deposit → `reservation.starts_at` (there is no forfeit timestamp). SQL uses the `stock-cost.sql.ts:44-51` pattern: `((ts AT TIME ZONE 'Asia/Bangkok') - venue.business_day_cutoff)::date`, with the current cutoff (a cutoff change re-dates history: accepted). No venue row → default cutoff `'06:00:00'` (as `reports.typeorm-queries.ts` `DEFAULT_CUTOFF`). Payroll → `expense.incurred_on`. Source: Field, in session, 2026-12-13.
  - **P-4 `otherIncome.lines` contract.** `OtherIncomeLineSchema = z.object({ kind: z.enum(['whole_bar_fee', 'forfeited_deposit', 'ticket']), amount: MoneySchema })`. One row per kind with amount > 0, ordered by amount desc (ties by kind). `total` = the sum. This replaces `z.array(z.unknown())` (`finance.ts:144`). Consumers: web F⑤ (BRIEF-135), which reads only `total` (P-9), and fixtures that use `lines: []` (`mocks/finance-pnl-fixture.ts:81`, contracts `finance.test.ts:123`), which still typecheck. No consumer breaks. Source: Field, in session, 2026-12-13.
  - **P-5 What counts as other income.** `reservation_payment.kind = 'fee'` with status `paid` or `forfeited` (kept) → `whole_bar_fee`. `kind = 'deposit'` with status `forfeited` → `forfeited_deposit` (`applied` deposits are bill payments, events I-2). `ticket_hold.status = 'paid'` → `ticket` (amount = `amount`), even if the event was cancelled later (refunds happen outside the system). `refunded`, `pending`, `applied`, unresolved `paid` deposits, `held`, `rejected` never count. No `buyer_*` or `guest_*` column is selected. Source: design *Other income* (Field, 2026-12-09) · forfeited fee + cancelled-event tickets: Field, in session, 2026-12-13.
  - **P-6 Expense rows.** Receipt: `stock_receipt_line.is_expense = true`, receipt `cancelled_at IS NULL`, category = system `วัตถุดิบไม่นับสต็อก`, `label` = `description`, `sourceRef` = line id, amount = `line_total`. Paid or unpaid does not matter (accrual). Payroll: `expense.source = 'payroll' AND deleted_at IS NULL`, `label` = `note`. Event: `label` = `title`. `expense` rows with `source = 'event'` are never listed or counted (P-1 reads events live). Source: design F1 · PS6 · events PS8 · Field, in session, 2026-12-13.
  - **P-7 Periods.** The day view counts the new expense sources and other income on their own day. Recurring stays month/year only. A running day's `previous` counts the new sources whole-day (as expenses do today, `finance-pnl.e2e-spec.ts:281`). Rows dated after today's business day do not count yet, like recurring months that have not started. `GET /expenses?month=` lists rows on every day of the month, future days included, as recurring and manual rows are listed today; only the P&L waits for the day. Source: design *Periods* · Field, in session, 2026-12-13 · list: Field, in session, 2026-12-13 (brief check).
  - **P-8 List order and cap.** `incurredOn` desc, then `manual` → `recurring` → `receipt` → `event` → `payroll`, then receipt `created_at` + `line_no` for receipt rows. The merged month list is sliced to 500 (new; today only each SQL is capped). The P&L reads uncapped totals (BRIEF-131 P-7). Source: design *Expense list & uncapped P&L aggregation*.
  - **P-9 No new index.** Small single-venue tables. SQL filters on the raw timestamp range `businessDayStart(from)` … `businessDayStart(to + 1)` and groups by the business-day expression. Source: Field, in session, 2026-12-13.
  - **P-10 No payroll writes.** F③ does not add `ExpenseRecorder` and does not change the `expense.source` CHECK. Source: Field, brief request, 2026-12-13 · staff-schedule Q1.

## 10. Dry Run — walk the build steps (before Ready)
Walked on Rev 1 by a fresh subagent (code at `origin/main` 36676f1) + a BR-10 risk subagent. Rev 2 closes every row below.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | `test/finance-other-sources.e2e-spec.ts` (new) · `test/finance-pnl-fixtures.ts:225,247` · `test/staff-session.ts:37-73` | All source tables exist (PurchasingCore:80-106, EventsCore:192-240, TicketingCore:15-34). `clearStaffAndVenue` already clears them | `UNIQUE(reservation_id, kind)` · ticket parent event · reset seed would undo the category → §6 fixture notes · e2e-change `staff-session.ts:72-73` · AC 9 already green → stated |
| 1 | `contracts/src/schemas/finance.ts:144` | `MoneySchema` imported `:2`. `lines: []` fixtures still typecheck | Rev 1 line ref wrong → fixed (`:53-62`) |
| 2 | new migration + `migrations.ts` (last `TicketingCore1764500000000`) | Next timestamp free. No open branch adds a migration | Registry missing from code map → added · Rev 1 P-2 side effects (`expense-category.service.ts:98-101`, `expense.service.ts:35,82`, `recurring-expense.service.ts:41`) and name-match risks → **P-2 replaced** by a new system row · locked schema / categories specs → e2e-change |
| 3 | `finance.sql.ts` · `expense-list.typeorm-query.ts` · port | Columns verified (PurchasingCore:80,87,101-106 · EventsCore:196-209 · FinanceCore:44-47). Business-day pattern `stock-cost.sql.ts:44-51` | SQL cutoff "unit test" impossible → e2e rows (AC 6) · no venue row → P-3 default · receipt tie-break → P-8 · `expense.source='event'` rows → P-6 |
| 4 | new other-income port / SQL · `finance.module.ts:35-41` | `reservation_payment` (EventsCore:223-231) · forfeit keeps `paid_at` (`reservation-payment.service.ts:93-97,191`) · `ticket_hold` (TicketingCore:23-29) | running-day previous · future-dated rows · cancelled-event tickets → P-7, P-5 |
| 5 | `expense.service.ts:66-71` · `finance-responses.ts:38-72` | order / rank live in `finance-responses.ts` | missing from code map → added · "capped as today" wrong → P-8 reworded |
| 6 | `pnl.service.ts:68-83,120-136` · `pnl.service.types.ts` · `pnl-figures.ts:23-26` · `pnl.types.ts:35-39` | year built per month → other income needs a month key | `finance-pnl.e2e-spec.ts:157-164` (receipt changes no figure) goes red → e2e-change · `pnl.service.types.ts` → code map |
| 7 | design.md, requirements.md | — | run.sh syntax, envelope `.data`, cookie auth, quoting → §5 / §7 rewritten from BRIEF-131 §7 |

**Builder's choice**
| Item | Bound |
|---|---|
| Private helper / SQL file split, method names on the new ports | inside `modules/finance/`; no new exports outside the module |
| One SQL per source or a `UNION ALL` | the result rows and the uncapped-totals rule are the same |
| NOT NULL column values in run-proof inserts | taken from the migrations; noted in the handoff |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | backend `package.json:23,34` (`test:e2e`, `openapi:check`), `migration:run`; contracts build/lint/typecheck/test; `scripts/field-kit/run.sh:4,12-14` usage `[--heavy] <name> -- <cmd>` | pass (Rev 2 syntax) |
| B | Depends-on merged · no overlap | BRIEF-131 #203 · 091 #159 · 093 #165 · 140 #221 on `origin/main`. Unmerged BRIEF-065, 076, 141-ticketing-hold touch no finance file or migration (watch: if BRIEF-141 adds a migration, the timestamps collide) | pass |
| D | Run proof feasible | routes and tables exist; BRIEF-087 §7 base; cookie auth `/tmp/j`; `migrationsRun: false` (`database-options.ts:18`) → explicit `migration:run` | pass (Rev 2) |
| E | Read list exact | origin/main lines verified; staff-schedule Q1 cited by name (line numbers differ in the working tree) | pass |

`Reviewed: subagent · standard · BR gaps 14 closed · 2026-12-13` · `BR-10 risk: subagent · 3 blockers + 6 gaps closed (P-2 replaced, e2e-change, P-3/P-5/P-6/P-9)`

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write §6 e2e (new file) → run red → lock commit | red output in handoff |
| 1 | Contracts: `OtherIncomeLineSchema` + type `otherIncome.lines` (P-4). Build contracts | contracts tests + frontend typecheck green |
| 2 | Migration `1764600000000-FinanceEventPerformerCategory` + `migrations.ts` + the e2e-change lines in `finance-schema`, `finance-categories`, `staff-session.ts` (commit trailer `Approved-by: Field (e2e-change)`) | AC 10 + `finance-schema` + `finance-categories` green |
| 3 | Expense-source SQL + port methods: receipt / event / payroll rows for a month, and uncapped totals per month and category (P-1, P-3, P-6, P-9) | unit green |
| 4 | Other-income SQL + port + module binding (P-3, P-5, P-9) | unit green |
| 5 | `expense.service` + `finance-responses`: `GET /expenses?month=` merges, orders, slices to 500 (P-8) | AC 1–4, 9 green |
| 6 | `pnl.service` / types / `pnl-figures`: new expenses in `readExpenses` (day included), other income in figures, `months[]` and `previous` (P-7) + the e2e-change in `finance-pnl.e2e-spec.ts:157-164` (same trailer) | AC 5–8 green; `finance-pnl*.e2e-spec.ts` green |
| 7 | Gates + run proof + sync `design.md` (Status, As-is, Flow note, Decisions *Other income* incl. forfeited fee, Contracts `otherIncome` line + new system category, Code map, I-1 row, Slices F③ ✅), `requirements.md` R1 / R3 *pending* notes, events `design.md` PS8 wording (P-1). `docs/schema.sql` is not touched | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (planning session) — owner answers P-1–P-4 in session |
| 2 | 2026-12-13 | e2e-change extended to `finance-categories.e2e-spec.ts:74,78` (Field) |
| 2 | 2026-12-13 | Delta re-walk: run-proof `confirmed_via 'cash'` (enum `Payments.ts:11`), timestamps pinned to today's business day, AC 8 real-clock wording, migration class name |
| 2 | 2026-12-13 | Dry Run (walk + BR-10): P-2 replaced by a new system category (Field) · e2e-change approved for 4 locked files (Field) · forfeited fee counts + edge rules P-5/P-7/P-9 (Field) · code map + run proof + gate syntax fixed |
| 2 | 2026-12-13 | Ready — Field OK in session; re-checked against `main` 0c07c44 (BRIEF-141 merge touches no finance file) |
| 3 | 2026-12-13 | Rev 3 — brief check gaps · P-7: the month list shows future-dated receipt / event / payroll rows · Source: Field, session, 2026-12-13 |
