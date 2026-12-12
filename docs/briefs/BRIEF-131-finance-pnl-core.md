# BRIEF-131 — Owner sees profit and loss for a day, month or year, and margin per item (expenses-pnl slice F②)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: expenses-pnl` → [requirements](../features/expenses-pnl/requirements.md) R2 R3 · [design](../features/expenses-pnl/design.md) *Slices* F② |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-122 (F①) — merged (#199, `main` @ `15a5fab`) · BRIEF-087 (stock deduction, frozen cost) — merged (#155) · **Unblocks** F⑤ (BRIEF-125), F③ (later) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: standard / high · audit: standard / medium |
| **Flags** | none hard — read-only reports, no migration. Not flags: the new stock port is a read-only query exported by `InventoryModule` (design *Code map* + stock design row `stock-cost.query.ts`). |

## 1. Goal
The owner (`finance:manage`) opens P&L for a business day, month or year and sees revenue, cost sold, comps at cost, waste at cost, loss at cost, gross profit, expenses by category and net profit (not on the day view), with the same span of the previous period beside it; and margin per menu item for the same period. Every order line is in exactly one bucket (I-1). Requirements: R2, R3 (without other income and the F③ expense sources) · design F2, F3, F6, *Periods*, PS7, PS8 · I-1.

## 2. Scope
**In:**
- Stock port `StockCostQuery` in `inventory` (`costByBucket`, P-2), exported by `InventoryModule`.
- `PnlService` + `GET /api/pnl?period&date` and `GET /api/pnl/items?period&date` (P-3), reading revenue from order lines (F6), cost from the port, expenses from F①'s tables (manual + recurring).
- Contracts `finance.ts`: P&L query / response schemas (P-4).
- The regenerated `docs/api/openapi.json`.

**Out:**
- **F③ — other sources** (receipt expense lines, event performer fees, other income: whole-bar fees, forfeited deposits, tickets "ค่าตั๋ว", payroll rows): out of scope for now; it waits for the ticketing T① migration. The response carries `otherIncome` with total `'0.00'` and no lines until F③ fills it (P-4), so F③ adds rows, not a contract change.
- Screens → F⑤ (BRIEF-125).
- Export CSV / PDF (PG2), VAT, ledger.
- Any write to any table; any edit to `reports/**`.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Owner `GET /api/pnl?period=month&date=2026-11-15` with fixture lines placed in Nov (sold, comped, voided after served, voided before made) and expenses | 200: `revenue` = active lines only; `costSold`, `comps`, `waste` per P-2 buckets; the returned line has no cost; `grossProfit` = revenue − costSold − comps − waste − loss; `expenses.byCategory` = manual + recurring of Nov; `netProfit` = grossProfit + otherIncome − expenses; `loss`, `grossProfit`, `netProfit` may be negative (P-5); `buckets` holds the line count per bucket (P-6); `byCategory` by amount desc, then name, no zero categories (P-10) |
| 2 | I-1: a comped line | appears once, in `comps` at cost; never in `costSold`; its price is not in `revenue` |
| 3 | A stock receipt exists in Nov | it changes no figure (stock purchases are cost only when sold — F1) |
| 4 | `period=day&date=2026-11-30` | `netProfit` absent; `expenses` = only manual expenses dated that day (no recurring); headline figure is `grossProfit` |
| 5 | `period=year&date=2026-06-01` | totals Jan–Dec 2026 and `months` = 12 rows `{ month, revenue, grossProfit, netProfit }`, `month` = `YYYY-MM`; totals = sum of the 12 months (P-8); a month after today's business month carries no recurring cost (P-9); manual expenses are complete however many rows (P-7) |
| 6 | The period has not ended (today inside it) | `partial true`; `previous` = the same span of the previous period (P-1 PS8 rule); a partial day cuts order lines at now − 7 days, stock-check rows and expenses stay whole-day (P-6) |
| 7 | `GET /api/pnl/items?period=month&date=2026-11-15` | rows per menu item sold in Nov: `quantity`, `revenue`, `cost`, `profit`, `marginPct` (PS7); an item without a recipe has `hasRecipe false` and `cost`, `profit`, `marginPct` null; `profit` and `marginPct` may be negative (P-5) |
| 8 | Bad `period`, bad `date`, missing either | 400 `VALIDATION_ERROR` |
| 9 | Manager or Staff session (an Owner exists) | 403 on both routes |
| 10 | No orders and no expenses in the period | 200 with every figure `'0.00'`, `items []` |

**AC changes, Rev 3** (brief check, 2026-12-13)
| AC | Added | Cause | Reason |
|---|---|---|---|
| 1 | signed `loss` / `grossProfit` / `netProfit` | P-4 said `MoneySchema`, which rejects "-" (`contracts/src/schemas/common.ts:6`) | a month with rent and few sales has a negative net profit |
| 1 | line counts in `buckets` | the P-2 port shape returned no counts, P-4 needs them | the bucket rules live in `inventory`, so the port counts the lines |
| 1 | `byCategory` order | no order was stated | a response list needs a stable order |
| 5 | totals = sum of months | the port returns one total per range, `months[]` needs one per month | 12 fixed calls keep the port shape |
| 5 | no recurring cost in months not started | not stated; all 12 months of rent would be compared with a previous span of fewer months (O-7) | both sides of the comparison cover the same months |
| 5 | manual expenses complete | `manualInMonth` stops at 500 rows (`finance.sql.ts:18-21`) | a year could be silently short |
| 6 | partial-day cut | `costByBucket(from, to)` could not express P-1's time cut | O-4 cuts order lines only |
| 7 | negative `profit` / `marginPct` | same as AC 1 | an item can sell below cost |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/modules/inventory/application/stock-cost.query.ts` (+ spec) (new) | port `costByBucket(from, to)` (stock design *Code map* row) |
| `app/backend/src/modules/inventory/infrastructure/persistence/stock-cost.sql.ts` · `stock-cost.typeorm-reader.ts` (new) | the P-2 SQL |
| `app/backend/src/modules/inventory/domain/stock-cost.types.ts` · `domain/ports/stock-cost.repository.port.ts` (new) | result type · `IStockCostRepository` (NEST-02, as `inventory.module.ts:46-55`) |
| `app/backend/src/modules/inventory/inventory.module.ts` | `{ provide: IStockCostRepository, useClass: StockCostTypeormReader }` + `StockCostQuery` provider + export (first query export; exports today `:97-104`) |
| `app/backend/src/modules/finance/application/pnl.service.ts` (+ spec) (new) | design *Code map* row: P&L math |
| `app/backend/src/modules/finance/domain/pnl-period.ts` (+ spec) (new) | pure: period bounds, previous span (PS8), month list |
| `app/backend/src/modules/finance/infrastructure/persistence/pnl.sql.ts` · `pnl.typeorm-queries.ts` (new) | revenue + items SQL |
| `app/backend/src/modules/finance/infrastructure/persistence/finance.sql.ts` · `expense-list.typeorm-query.ts` · `domain/ports/expense-list.query.port.ts` | `templatesStartedBy(lastDay, firstDay)` narrows in SQL (step 4) · `manualTotals(bounds)` (P-7) |
| `app/backend/src/modules/finance/infrastructure/http/pnl.controller.ts` (new) | the 2 routes |
| `app/backend/src/modules/finance/finance.module.ts` | + `InventoryModule` import, `PnlService`, controller |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | + `PnlController` + stub; regenerate |
| `app/packages/contracts/src/schemas/finance.ts` + test | P-4 schemas |
| `app/backend/test/finance-pnl.e2e-spec.ts` · `finance-pnl-items.e2e-spec.ts` (new) | §6 |
| `docs/features/expenses-pnl/design.md` · `docs/features/INVARIANTS.md` | last step: *Slices* row F② · I-1 index row naming the e2e test |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/expenses-pnl/requirements.md` | Flow steps 4–5 · R2 · R3 · I-1 | the rule |
| `docs/features/expenses-pnl/design.md` | *Decisions* F2, F3, F6, Loss row, *Periods* · Flow diagram · P2 `/pnl*` · PS7, PS8 · *Rules* · *Invariant enforcement* I-1 · *Slices* F② | what to build |
| `docs/features/stock/design.md` | *Code map* row `stock-cost.query.ts` (`:130`) · `inv_tx_type` bullet (`:82`) | the port |
| `app/backend/src/modules/inventory/application/stock-deduction.service.ts` | `buildReturnEntries` (`:193-210`) | how void-before-made (`cancel`) and void-after-served (`usage` + `waste`) are written |
| `app/backend/src/modules/reports/infrastructure/persistence/reports.sql.ts` | `ITEM_SALES` (`:63-78`), `OPEN_SEATS_SQL` modifier join (`:114-140`) | revenue by `order_record.business_date` + modifier deltas |
| `app/backend/src/common/business-date.ts` | `businessDate`, `addDays` | business days |

## 5. Gates
**Setup:**
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates:**
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck
```

## 6. Acceptance test plan  *(e2e)*
Setup mirrors BRIEF-122's specs (Owner first, venue row, `clearStaffAndVenue`). Fixtures are inserted by SQL: menu items with variants (one with a `menu_variant_ingredient` recipe, one without), orders with `order_record.business_date` set explicitly, `order_item` rows with `cancel_kind` NULL / `comp` / `void`, `order_item_modifier` deltas, and the `inventory_transaction` rows BRIEF-087 would write for each (`usage` −q with `unit_cost_snapshot`; void-before-made + `cancel` +q; void-after-served + `usage` +q and `waste` −q), plus `loss` / `count` rows per P-2 and F① expense rows. Exact numbers live in the spec; every figure is asserted as an exact string.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1–3 | Nov fixtures above + a stock receipt | `GET /api/pnl?period=month&date=2026-11-15` | every figure equals the hand total in the spec | `finance-pnl.e2e-spec.ts` |
| 4 | same | `period=day` on a fixture date | `netProfit` key absent; recurring not in `expenses` | same |
| 5 | fixtures in 2 months of 2026 | `period=year` | 12 `months`, 10 of them zero | same |
| 6 | lines placed today (business date) and last month | `period=month&date=<today>` | `partial true`, `previous` from the P-3 rule | same |
| 8–9 | — | bad queries · Manager / Staff | 400 · 403 | same |
| 10 | empty DB | month | zeros | same |
| 7 | Nov fixtures | `GET /api/pnl/items?period=month&date=2026-11-15` | rows, null cost on the no-recipe item | `finance-pnl-items.e2e-spec.ts` |

## 7. Run proof  *(runproof)*
Fresh dev DB, repo root, `app/backend/.env` from `.env.example` (`PORT=3011`, `NODE_ENV=local`). `seed:demo-history` writes orders only, no stock rows (`src/cli/demo-history.ts:27`), so orders go through the API. Lines 1–11 are BRIEF-087 §7 unchanged (stack, `seed:venue` + `seed:menu`, owner demo login, `API` / `PSQL`, Jameson item with opening cost, recipe `PUT /menu/variants/$VARIANT/ingredients`, `VISIT`); then:
```bash
ORDER=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"items\":[{\"variantId\":\"$VARIANT\",\"quantity\":1},{\"variantId\":\"$VARIANT\",\"quantity\":1},{\"variantId\":\"$VARIANT\",\"quantity\":1}]}" "$API/visits/$VISIT/orders")
TICKET=$(printf '%s' "$ORDER" | jq -r '.data.tickets[0].id')
L1=$(printf '%s' "$ORDER" | jq -r '.data.tickets[0].items[1].id')
L2=$(printf '%s' "$ORDER" | jq -r '.data.tickets[0].items[2].id')
curl -s -b /tmp/j -X POST "$API/tickets/$TICKET/accept"
curl -s -b /tmp/j -H 'content-type: application/json' -d '{"reason":"special_service"}' "$API/order-items/$L1/comp"
curl -s -b /tmp/j -H 'content-type: application/json' -d '{"reason":"wrong_order"}' "$API/order-items/$L2/void"
PENDING=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"items\":[{\"variantId\":\"$VARIANT\",\"quantity\":1}]}" "$API/visits/$VISIT/orders" | jq -r '.data.tickets[0].items[0].id')
curl -s -b /tmp/j -H 'content-type: application/json' -d '{"reason":"wrong_order"}' "$API/order-items/$PENDING/void"
TODAY=$(eval "$PSQL \"select business_date from order_record order by created_at desc limit 1\"")
curl -s -b /tmp/j "$API/pnl?period=day&date=$TODAY"
curl -s -b /tmp/j "$API/pnl?period=month&date=$TODAY"
curl -s -b /tmp/j "$API/pnl?period=year&date=$TODAY"
curl -s -b /tmp/j "$API/pnl/items?period=month&date=$TODAY"
pkill -f 'nest start'
```
Expected (recorded in the handoff): 1 sold line in `revenue` and `costSold` (45 ml × the opening cost), 1 line in `comps`, 1 in `waste` (voided after `accept`), 1 `returnedLines` (voided while `pending`); day view has no `netProfit`; items lists the variant's menu item with `hasRecipe true`. Comp / void bodies are `AdjustItemRequestSchema` (`contracts/src/schemas/orders.ts:72-80`, reasons `:61-69`); the owner self-approves, so no PIN. If a `jq` path returns `null`, read the raw response and use the matching path.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/features/expenses-pnl/design.md` (*Slices* F② row · *Contracts* line "Stock port used" → `costByBucket(from, to, linesBefore?)` returning the P-6 shape · *Decisions* Loss row → the P-2 loss rule · one *Decisions* row recording O-2, O-4, O-7, O-8) · `docs/features/stock/design.md` (*Code map* row `stock-cost.query.ts`: the result shape) · `docs/features/INVARIANTS.md` (I-1 row).
- **Pre-decided:**
  - **P-1 Period** (`pnl-period.ts`): `period=day` → [date, date] · `month` → the calendar month of `date` · `year` → its calendar year; all business dates. `partial` = today (BRIEF-122 P-7) inside the period. Previous span (PS8): day → same weekday 7 days earlier, and when the day is partial only lines whose `order_item.created_at` is before now − 7 days (O-4; month / year compare by business date only); month → previous month, days 1 … min(today's day, its length) when partial, whole month otherwise; year → previous year, Jan 1 … the same month-day when partial. Source: design PS8, Field, 2026-12-10 · O-4: Field, in session, 2026-12-13.
  - **P-2 Buckets** (`costByBucket(from, to)`, business dates inclusive; a line belongs to the business date of its `order_record`): **sold** = lines with `cancel_kind IS NULL`, cost = −Σ(`delta_quantity` × `unit_cost_snapshot`) of their `usage` rows · **comp** = `cancel_kind = 'comp'`, same sum · **waste** = `cancel_kind = 'void'` lines that have a `waste` row (voided after the ticket left `pending` — `order-adjustment.service.ts:142-147`), cost = −Σ of their `waste` rows · **returned** = `void` lines with no `waste` row (voided while `pending`, sold-out auto-void `sold-out.service.ts:94`, or a recipe-less line), cost 0. Line counts per bucket are by these rules, not by ticket status. The inventory SQL reads `order_item` / `order_ticket` / `order_record` by SQL only and imports no order module (same rule as `stock-loss.sql.ts:1`; `reports.sql.ts` is the other precedent). Rows not tied to an order line (`loss`, `count`) belong to the business date of their `created_at` = `((created_at AT TIME ZONE 'Asia/Bangkok') − venue.business_day_cutoff)::date`, cut-off read by SQL from `venue` as `stock-loss.sql.ts:2-7`. A null `unit_cost_snapshot` counts 0 and the line is counted in `linesWithoutCost`. **loss** (O-1, O-5) = −Σ(`delta_quantity` × `unit_cost_snapshot`) over: every `loss` row (an undo's +q cancels its open) + `count` rows with `delta_quantity < 0` (shortfall; a surplus is ignored) + `adjustment` rows with `reference_type = 'manual'` and `delta_quantity < 0` (`stock-adjustment.service.ts:70-75`); each row by its business date. Returns `{ sold, comp, waste, loss, linesWithoutCost, soldByMenuItem: [{ menuItemId, cost, quantity }] }` — `soldByMenuItem` (O-3) is the sold bucket grouped by `menu_item_variant.menu_item_id` in the same query. Decimal strings / ints. Source: design F2, F3, Field, 2026-12-09 · O-1, O-3, O-5: Field, in session, 2026-12-13.
  - **P-3 Revenue** = Σ `quantity × (unit_price_snapshot + Σ order_item_modifier.price_delta_snapshot)` over lines with `cancel_kind IS NULL` whose `order_record.business_date` is in the period (F6; modifier join as `reports.sql.ts` `OPEN_SEATS_SQL`), charge items (`item_type = 'charge'`) included (O-2) and lines on bills not yet paid included — accrual by placement (O-8). Expenses = BRIEF-122 manual rows by `incurred_on` + recurring templates counting in each month (month / year only), through BRIEF-122's `IExpenseListQuery` and `finance-month.ts` `countsInMonth` — no second copy of the rule. A partial `previous` span counts the whole monthly amount for every month it touches, the same as the current partial month (O-7). `netProfit` omitted when `period=day`. Source: design F6, *Periods*, Field, 2026-12-09 / 2026-12-10 · O-2, O-7, O-8: Field, in session, 2026-12-13.
  - **P-4 Contracts:** `PnlQuerySchema { period: 'day'|'month'|'year', date: z.iso.date() }` · `PnlFiguresSchema { revenue, costSold, comps, waste, loss, grossProfit, otherIncome: { total, lines: [] }, expenses: { total, byCategory: [{ categoryId, name, deleted, amount }] }, netProfit?: Money, buckets: { soldLines, compLines, wasteLines, returnedLines: int }, linesWithoutCost: int }` · `PnlSchema { period, from, to, partial, current: PnlFigures, previous: PnlFigures & { from, to }, months?: [{ month, revenue, grossProfit, netProfit }] }` · `PnlItemSchema { menuItemId, name, quantity: int, revenue, cost | null, profit | null, marginPct: string (1 dp) | null, costPerUnit | null, hasRecipe }` · `PnlItemListSchema`. Money = `MoneySchema`. Items (O-6): menu items with at least one sold line in the period (items with only comps or voids are not listed; charge items never); `cost` / `costPerUnit` from `soldByMenuItem` (sold lines only; `costPerUnit` = cost ÷ sold quantity, 2 dp); `hasRecipe` = a `menu_variant_ingredient` row exists for any variant of the item; `cost`, `profit`, `marginPct`, `costPerUnit` null when `hasRecipe` is false; `marginPct` = (revenue − cost) ÷ revenue × 100, 1 dp, null when revenue is 0; order `profit` desc (nulls last), then name. Source: design P2 + PS7, Field, 2026-12-09 / 2026-12-10 · O-6: Field, in session, 2026-12-13.
  - **P-5 Signed values:** `loss`, `grossProfit`, `netProfit` (figures and `months[]`) and item `profit` use `SignedMoneySchema` (`contracts/src/schemas/stock.ts:399`); `marginPct` may start with `-`. All other money stays `MoneySchema`.
  - **P-6 Port (replaces the P-2 return shape):** `costByBucket(from, to, linesBefore?: Date)` returns `{ sold: { cost, lines }, comp: { cost, lines }, waste: { cost, lines }, returned: { lines }, loss, linesWithoutCost, soldByMenuItem: [{ menuItemId, cost, quantity }] }`. `linesBefore` is only for the partial-day previous span (P-1): it cuts order lines; `loss` / `count` / `adjustment` rows and expenses stay whole-day.
  - **P-7 Manual expense totals:** `IExpenseListQuery` gains `manualTotals(bounds)` → sums of manual, not-deleted expenses per month and category, with no row limit. P&L uses it instead of `manualInMonth`.
  - **P-8 Year view:** `costByBucket` is called once per month (12 calls); year figures = the sum of the months. `months[].month` is `YYYY-MM`.
  - **P-9 Months not started:** recurring templates count only in months up to today's business month; later months in the period carry no recurring cost.
  - **P-10 Order:** `expenses.byCategory` is sorted by amount descending, then name; categories with no amount are left out.
  - Source (P-5 … P-10): Field, in session, 2026-12-13 (brief check).

## Open questions — answered
O-1…O-8 answered by Field in session, 2026-12-13 (all as recommended) and folded into P-1…P-4 above: O-1 net `loss` + count shortfall · O-2 charge items in revenue, not in items · O-3 `soldByMenuItem` on the port result · O-4 partial day cut at now − 7 days · O-5 negative manual `adjustment` rows into loss · O-6 item rules · O-7 whole recurring amount in partial spans · O-8 accrual by placement.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief, BRIEF-122 and the repo (2026-12-12). BRIEF-122's promises (finance module, `finance.ts`, `finance-month.ts`, `FinanceTodayService`, `finance:manage`) were checked and count as existing after it merges.
| Step | Touches | Needs → exists? | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 2 new specs | `insertStaff`, `clearStaffAndVenue` (BRIEF-122 extends) · order fixtures by SQL → `reports.e2e-spec.ts:270-295`, modifiers `:234` · `inventory_transaction` by SQL → no precedent, table simple (`schema.sql:377-389`, `reference_id` no FK) | hand totals and the fixture table → **Builder's choice row 3** (fixture covers every P-2 / P-3 rule; expected figures are hand-written constants, never computed by the code under test; the handoff lists the fixture table) · "today" = `businessDate(new Date(), '06:00:00')` as BRIEF-122 §6 |
| 1 | `finance.ts` | file from BRIEF-122 · `MoneySchema` (`common.ts:6`) | `marginPct` format → O-6 |
| 2 | stock-cost files, `inventory.module.ts` | port file was missing → **added to §4** · cut-off for non-line rows → **P-2 now says** (venue by SQL) | O-1, O-3, O-5 |
| 3 | `pnl-period.ts` | `addDays`, `businessDate` (`business-date.ts:21-45`) | 29 Feb in a partial year → **Builder's choice row 3** · recurring in partial `previous` → O-7 |
| 4 | SQL, service | revenue join `reports.sql.ts:114-140` (not `ITEM_SALES :63`, which drops modifiers) · expense months → reuse BRIEF-122 `finance-month.ts` (no second copy of the rule) | items rules → O-6 · open bills → O-8 |
| 5 | controller, module, openapi | `InventoryModule` imports only TypeORM, Redis, Iam → no cycle | — |
| 6 | docs, run proof | `seed:demo-history` has no deductions → **§7 rewritten** to place orders through the API | — |

Whole-brief checks: A gate scripts exist (`package.json` scripts: contracts lint/typecheck/test, backend + `test:e2e`, `openapi:check`, frontend typecheck) ✅ · B depends-on BRIEF-122 merged (#199) ✅; no code-map overlap with briefs in flight (2026-12-13: BRIEF-060, 065, 074 — mobile only; BRIEF-124 Draft) ✅ · D run proof feasible through the API ✅ · E Read list sections exist ✅ (`stock/design.md:82,130`, `stock-deduction.service.ts:193-210`, `reports.sql.ts:63-78,114-140`).

`Reviewed: subagent · standard · BR gaps 9 closed (5 at the walk · 4 by Field's O-1…O-8 answers, 2026-12-13) · 2026-12-12`

**Builder's choice**
| Item | Bound |
|---|---|
| SQL text and split between `pnl.sql.ts` / `stock-cost.sql.ts` | figures exactly per P-2 / P-3; one query per figure group, no N+1 |
| File split inside `finance/**` and the new `inventory` stock-cost files | no new exports beyond `StockCostQuery` |
| Previous year span when today is 29 Feb | 28 Feb of the previous year; reported in the handoff |
| e2e fixture values (§6) | one line or row per P-2 / P-3 rule (sold, comp, waste, returned, recipe-less, charge, modifier delta, loss undo, count surplus + shortfall, manual adjustment, stock receipt, open bill); expected figures hand-written in the spec |

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 0 | Write the 2 specs from §6 → red → lock commit `test(BRIEF-131): acceptance (red)`, push | red output in handoff |
| 1 | Contracts P-4 + test | contracts gates green |
| 2 | `stock-cost.types.ts`, SQL, reader, `StockCostQuery` + spec; export from `InventoryModule` | unit green |
| 3 | `pnl-period.ts` + spec | unit green |
| 4 | `pnl.sql.ts`, queries, `PnlService` + spec; `finance.sql.ts` `TEMPLATES_STARTED_BY_SQL` gains `AND (r.active_until IS NULL OR r.active_until >= $2)` with the month's first day (BRIEF-122 audit Suggest #1, NEST-44) | unit green; `finance-expenses` e2e still green |
| 5 | `pnl.controller.ts`, module wiring, openapi | `finance-pnl*` e2e green, `openapi:check` green |
| 6 | Gates + run proof + design *Slices* F② row + INVARIANTS I-1 row | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork, from design.md *Slices* F②); Dry Run recorded — open questions O-1…O-8 for Field |
| 2 | 2026-12-13 | O-1…O-8 answered (Field, in session, all as recommended) → P-1…P-4; BRIEF-122 merged (#199); BRIEF-122 audit Suggest #1 added to step 4 |
| 2 | 2026-12-13 | Renumbered BRIEF-123 → BRIEF-131 (Field, in session, 2026-12-13); the merged BRIEF-122 and its audit still say BRIEF-123 for F② — history, not edited |
| 2 | 2026-12-13 | **Ready** — Field, in session, 2026-12-13 03:48 |
| 3 | 2026-12-13 | Rev 3 — brief check gaps (P-5 … P-10); ACs 1, 5, 6, 7 updated with cause and reason · Source: Field, session, 2026-12-13 |
