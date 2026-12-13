# Expenses + P&L — design

> Spec-Anchored technical design (`docs/features/expenses-pnl/design.md`). Shared across all briefs for this feature; each brief updates this file in its own PR.
> Drafted 2026-11-15 (Cowork). **P1–P3 rev 2 approved by Field in session, 2026-12-09** (F1–F6; system category, `CATEGORY_IN_USE`, stock port `costByBucket`) — briefs may cite *Contracts* and *Code map*.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Implemented — F① to F⑤ built · P1–P3 rev 2 approved (Field, in session, 2026-12-09) |
| **Requirements** | [requirements.md](requirements.md) · **UI** [ui.md](ui.md) (CD-22 rev 9 approved, 2026-12-11) · **API** [api.md](api.md) · **ER** [er.md](er.md) |
| **Changed by** | DR-031 (#4) · BRIEF-122 (F①) · BRIEF-131 (F②) · BRIEF-134 (F④) · BRIEF-135 (F⑤) · BRIEF-138 (QA) · BRIEF-149 (F③) |

## As-is

Backend F① (`BRIEF-122`, #199) and F② (`BRIEF-131`, #203) and Web F④ (`BRIEF-134`, #210) and F⑤ (`BRIEF-135`, #213) are built and merged; live-stack QA (`BRIEF-138`, #217) passed 26/28 cases with 2 low-severity findings logged (`DEFECT-024`, `DEFECT-025`). **F③** (`BRIEF-149`) adds the other sources: receipt expense lines, performer fees of published events and payroll rows in `GET /expenses?month=` and `/pnl`, and other income (whole-bar fees, forfeited deposits, tickets) in `/pnl`. Ticket rows stay empty until ticketing T③; payroll rows until staff-schedule H④. The web P&L shows only the other-income total (other-income sub-rows are a later web brief).
- Schema: `expense_category`, `expense`, `recurring_expense` (with `deleted_at` / `deleted_by` on `expense_category` and `expense`), `idx_expense_incurred`, 3 `updated_at` triggers, 7 seeded categories (incl. system category `วัตถุดิบไม่นับสต็อก`), and `finance:manage` (Owner policy only) migrated in `1764300000000-FinanceCore.ts` (`docs/schema.sql` §12 `:786-828`); the second system category `ค่านักดนตรี (อีเวนต์)` (sort 8) inserted by `1764600000000-FinanceEventPerformerCategory.ts` (`BRIEF-149` P-2).
- `FinanceModule` serves 13 routes under `/expense-categories`, `/expenses`, `/recurring-expenses`, `/pnl`, `/pnl/items`; reads frozen costs through `InventoryModule`'s exported `StockCostQuery.costByBucket(from, to, linesBefore?)` (`BRIEF-131`); reads `stock_receipt(_line)`, `event`, `reservation(_payment)` and `ticket_hold` by SQL only, importing no other module (`BRIEF-149`).
- Web POS serves `/pos/reports/pnl`, `/items`, `/expenses`, `/recurring`, `/categories` behind `finance:manage`, linked from `/pos/reports` via `PnlEntryLink`.
- Known open defects (`BRIEF-138`): `DEFECT-024` (390 px items table hides menu names), `DEFECT-025` (items footer claims equality with P&L revenue despite O-2 excluding charge items).

## Decisions

| Decision | Why | Instead of | Source |
|---|---|---|---|
| **Line buckets (F2):** each order line is in exactly one bucket — sold → cost sold · comp → comps at cost · void after served → waste · void before made → returned (no cost) | No double count of comps | subtract comps on top of all deducted cost | Field, in session, 2026-12-09 |
| **Cost frozen on the deduction (F3):** cost of a line = Σ its `inventory_transaction` usage rows × `unit_cost_snapshot` (stock P1) — no `order_item.unit_cost_snapshot`; null `unit_cost_snapshot` counts 0 and increments `linesWithoutCost` | Cost is already frozen at deduction; no migration on the built `order_item` table | add a column to `order_item` | Field, in session, 2026-12-09 · null snapshot: BRIEF-131 P-2, 2026-12-13 |
| **Only non-stock receipt lines are expenses (F1):** `stock_receipt_line.is_expense` of a receipt that is not cancelled → system category "วัตถุดิบไม่นับสต็อก", on the business day of `received_at`, paid or not (accrual); stock lines become cost only when sold | Stock bought and sold would count twice | whole receipt total as expense | Field, in session, 2026-12-09 · BRIEF-149 P-6 |
| **Performer fee read live (BRIEF-149 P-1, P-2):** `event.performer_fee` counts while `status = 'published'` and the fee is set, on the business day of `starts_at`, under the system category `ค่านักดนตรี (อีเวนต์)`; no `expense` row is written and `expense` rows with `source = 'event'` are never listed or counted; a missing system category fails the read (500) | The events module stays unchanged and a cancelled event drops out by itself | an `expense` row written by events · making `ค่านักดนตรี` system | Field, in session, 2026-12-13 |
| **Business day of the other sources (BRIEF-149 P-3, P-7):** each timestamp → `((ts AT TIME ZONE 'Asia/Bangkok') − venue.business_day_cutoff)::date` with the current cut-off (no venue row → 06:00); payroll uses `incurred_on`. The P&L counts these sources and other income only up to today's business day; `GET /expenses?month=` lists later days too | Same day rule as stock checks; a booked event is not a cost yet | dating by calendar day | Field, in session, 2026-12-13 |
| **Recurring costs computed on read (F4):** dated templates (`active_from` / `active_until`); no past-month `firstMonth`; `POST .../end` takes no body and sets `active_until` = last day of today's business month (ending an `upcoming` template sets `active_until < active_from`, so it counts in no month); `status` = `'ended'` as soon as `active_until` is set; change amount is UI-only (`end` + `POST` next month) | No scheduled job, no worker dependency, past months stay fixed | monthly BullMQ job · in-place PATCH · end month picker | Field, in session, 2026-12-09 · end/status rules: BRIEF-122 P-4 (2026-12-12) · BRIEF-134 P-5, P-9 (2026-12-13) |
| **Revenue by order line and business day of placement (F6)** | Revenue and cost land in the same month | revenue by payment date | Field, in session, 2026-12-09 |
| Loss at cost = every `loss` row (an undo cancels its open) + `count` shortfalls (a surplus is ignored) + negative manual `adjustment` rows, each on its own business day; container-open missing and unmet ยังมีของ reach the P&L through these rows | One source for loss | estimate | stock L1, L2 · O-1, O-5: Field, in session, 2026-12-13 |
| **P&L counting rules:** charge items count in revenue but are not listed as items · a running day compares with last week's lines placed before the same time (stock checks and expenses stay whole-day) · a partial span carries the whole monthly amount of each month it touches · months after today's business month carry no recurring cost · revenue counts lines when placed, open bills included (accrual) · year figures = sum of its 12 monthly reads · `expenses.byCategory` ordered by amount desc then name (no zero rows) | The figures must match what was ordered, both sides of a comparison count alike, and year totals always match the 12-month chart | cash basis · prorating · recurring in future months | O-2, O-4, O-7, O-8, P-8, P-9, P-10: Field, in session, 2026-12-13 (BRIEF-131) |
| **Signed P&L figures & item rules (BRIEF-131 O-6, P-5):** `loss`, `grossProfit`, `netProfit` (and `months[]`) and item `profit` use `SignedMoneySchema` (may be negative; `marginPct` may start with `-`, `-0.0` normalized to `0.0`); `/pnl/items` lists only menu items with ≥ 1 sold line (no comp/void-only items, no charge items, capped at 500), `hasRecipe` = any variant has a recipe row, ordered by `profit` desc (nulls last) then name | A month with rent or a below-cost item can be negative | unsigned `MoneySchema` · listing comp-only items | Field, in session, 2026-12-13 (BRIEF-131) |
| **Other income** = whole-bar fees `paid` or `forfeited` (kept) on the day of `paid_at` + `forfeited` deposits on the day of the booking's `starts_at` (`events-reservations`; `applied` deposits paid a bill, I-2) + `paid` ticket holds "ค่าตั๋ว" on the day of `paid_at`, even if the event was cancelled later (`ticketing`, T7); `refunded` / `pending` / unresolved deposits / `held` / `rejected` never count; one line per kind above zero, largest first; no buyer or guest column is read | Not order revenue, but the shop earned it | ignore | Field, in session, 2026-12-09 (events M3, DR-039) · forfeited fee + cancelled-event tickets: Field, in session, 2026-12-13 (BRIEF-149 P-5) |
| **Periods: day · month · year (R3)** — day view: gross profit headline, day-dated expenses + other income, no net profit (no prorating of monthly costs); year = sum of months + month chart; comparison = same span of the previous period | Prorating rent per day looks precise but is invented; owners read days for drink margin and months for profit | month only · prorated daily costs | Field, in session, 2026-12-10 (CD-22 review) |
| **Category & manual expense delete = soft delete with PIN + audit (R5, PS2):** confirm lists the category's expenses and active templates; reuses DR-016 PIN throttle & lookup (`422 PIN_INVALID`, `429 PIN_LOCKED`, any staff holding `finance:manage`); `deleted_at` / `deleted_by` set; active templates ended at today's business date; one `audit_log` `UPDATE` row (`deleted_at`, `approved_by`) via `AuditLogService.record`; system category refused (`409 SYSTEM_CATEGORY`) | Past P&L keeps its categories; destructive money action needs a second check | hard delete · block while in use (`CATEGORY_IN_USE`) | Field, in session, 2026-12-10 (CD-22 review) · PIN 422 & audit: BRIEF-122 P-3, P-6 (2026-12-12) |
| **Expense list & uncapped P&L aggregation (BRIEF-122 P-4, BRIEF-131 P-7, BRIEF-149 P-8):** `GET /expenses` requires exactly one of `month` (manual, recurring, receipt, event, payroll) or `categoryId` (all-months manual only); each read `LIMIT 500` (NEST-44) and the merged month list is sliced to 500, ordered `incurredOn` desc, then manual → recurring → receipt → event → payroll, then newest created (a receipt's lines in line order); P&L reads uncapped SQL `manualTotals(bounds)` / `sourcedTotals(bounds)` so a year never truncates | Keep interactive lists bounded without truncating annual P&L | unbounded list · 500-row cap inside P&L | Field, in session, 2026-12-12 / 2026-12-13 |
| No VAT, no general ledger | Scope | accounting module | DR-031 cut |

## Assumed (external / runtime only)

None.

## Flow

```mermaid
sequenceDiagram
    autonumber
    box Client
        participant BO as Back office
    end
    box Our backend
        participant API as api (PnlService)
        participant STK as StockCostQuery (port)
        participant DB as Postgres
    end
    BO->>API: GET /pnl?period=month&date=2026-11-01
    API->>DB: revenue = order lines placed in period (business day, open bills incl., not voided/comped)
    API->>STK: costByBucket(from, to, linesBefore?) → sold · comp · waste · returned · loss · linesWithoutCost · soldByMenuItem
    API->>DB: expenses by category (manualTotals + recurring templates active in period + sourcedTotals: receipt lines, published events' fees, payroll rows up to today)
    API->>DB: other income by month and kind (kept fees, forfeited deposits, paid tickets up to today)
    API-->>BO: 200 Pnl (current + previous span + year months[])
    BO->>API: GET /pnl/items?period=month&date=2026-11-01
    API-->>BO: 200 PnlItem[] (sold menu items, margin per item)
```

Transaction boundary: read-only (separate reads for revenue, cost, expenses and other income). Nothing is scheduled.

## Contracts (approved — P1–P3 rev 2, Field, in session, 2026-12-09; synced to BRIEF-122 / BRIEF-131)

- **P1 schema** (`1764300000000-FinanceCore.ts`, `docs/schema.sql` §12 `:786-828`; `trg_<table>_updated_at` on all 3 tables, DR-023):
  - `expense_category (id, name, sort_order, is_active, is_system BOOLEAN, deleted_at NULL, deleted_by NULL, audit columns)` — 7 seeded defaults (`ค่าเช่า`, `ค่าแรง`, `ค่าน้ำค่าไฟ`, `ค่านักดนตรี`, `ค่าซ่อม`, `วัตถุดิบไม่นับสต็อก` `is_system = true`, `อื่นๆ`) + `ค่านักดนตรี (อีเวนต์)` `is_system = true`, sort 8 (`1764600000000-FinanceEventPerformerCategory.ts`, BRIEF-149 P-2; `ค่านักดนตรี` stays a normal category).
  - `expense (id, category_id, amount NUMERIC(12,2), incurred_on DATE, note NULL, source 'manual'|'event'|'payroll', source_id NULL, deleted_at NULL, deleted_by NULL, audit columns)` + `idx_expense_incurred (incurred_on)` — receipt expense lines are read from `stock_receipt_line` (F③), not copied.
  - `recurring_expense (id, category_id, name, amount NUMERIC(12,2), active_from DATE, active_until DATE NULL, audit columns)` — counted once per month it is active. **No change to `order_item`** (F3).
- **P2 endpoints** (13 routes, all `@RequirePermissions('finance:manage')`, `z.strictObject` input parsing, `requireUuid` → 404 on bad id):
  - Categories: `GET /expense-categories` (200, not-deleted, ordered by `sortOrder, name`) · `POST /expense-categories` `{ name }` (201) · `PATCH /expense-categories/:id` `{ name?, isActive? }` (200) · `DELETE /expense-categories/:id` `{ pin }` (200 `{ ok: true }`, soft delete + ends open templates at today's business date + `audit_log` row; R5).
  - Expenses: `GET /expenses?month=YYYY-MM` (200 `ExpenseRow[]`, manual + recurring; F③ adds receipt/event/payroll; `incurredOn` desc, manual before recurring, `LIMIT 500`) · `GET /expenses?categoryId=<uuid>` (200 manual rows of that category across all months, no recurring; exactly one of `month` / `categoryId` required) · `POST /expenses` `{ categoryId, amount, incurredOn, note }` (201 `ExpenseRow`) · `PATCH /expenses/:id` (same whole form, manual only, 200 `ExpenseRow`) · `DELETE /expenses/:id` `{ pin }` (200 `{ ok: true }`, manual only, soft delete + `audit_log`; PS2).
  - Recurring: `GET /recurring-expenses?categoryId?&active=true?` (200 `RecurringExpense[]`, excludes deleted categories, ordered `activeFrom` desc then name) · `POST /recurring-expenses` `{ categoryId, name, amount, firstMonth }` (201 `RecurringExpense`, `firstMonth` ≥ today's business month) · `POST /recurring-expenses/:id/end` (no body, 200 `RecurringExpense`, sets `activeUntil` = last day of today's business month, `status: 'ended'`).
  - P&L: `GET /pnl?period=day|month|year&date=YYYY-MM-DD` (200 `Pnl`: `from`, `to`, `partial`, `current`, `previous`, `months?`; day omits `netProfit`; `otherIncome: { total, lines: OtherIncomeLine[] }`, `OtherIncomeLine = { kind: 'whole_bar_fee'|'forfeited_deposit'|'ticket', amount }`, BRIEF-149 P-4) · `GET /pnl/items?period=day|month|year&date=YYYY-MM-DD` (200 `PnlItem[]`).
  - Errors: `SYSTEM_CATEGORY 409` · `EXPENSE_NOT_MANUAL 409` · `PIN_INVALID 422` (reuses void/comp check — Field, 2026-12-12, BRIEF-122 P-3) · `PIN_LOCKED 429` · `VALIDATION_ERROR 400` · `NOT_FOUND 404` · `FORBIDDEN 403`. `CATEGORY_IN_USE` dropped (R5).
- **P3 permission** (was the job): `finance:manage` (Owner policy `…0a0001` only; catalog resource `การเงิน` / `จัดการค่าใช้จ่ายและกำไร`) — seeded by `1764300000000-FinanceCore.ts`.
- **Stock port used:** `StockCostQuery.costByBucket(from, to, linesBefore?)` (exported by `InventoryModule`) → `{ sold: { cost, lines }, comp: { cost, lines }, waste: { cost, lines }, returned: { lines }, loss, linesWithoutCost, soldByMenuItem: [{ menuItemId, cost, quantity }] }`; `linesBefore` cuts order lines only (BRIEF-131 P-6).

### Contract additions — CD-22 spec answers (Field, in session, 2026-12-10)
- PS1: answered by R5 (category delete = soft delete + PIN + audit; `CATEGORY_IN_USE` dropped).
- `DELETE /expenses/:id` `{ pin }` — manual entries only (others → 409 `EXPENSE_NOT_MANUAL`); soft delete (`deleted_at` / `deleted_by`) + `audit_log`; `PIN_INVALID` 422 / `PIN_LOCKED` 429 (PS2).
- Recurring templates: month picker (`firstMonth`); `active_from` = 1st, `active_until` = last day of today's business month on `POST .../end` (no body; BRIEF-122 P-4, BRIEF-134 P-5) (PS3).
- Manual expense counts in the month / day of `incurred_on` (default today, editable) (PS4).
- System category: no rename, no deactivate, no delete (`409 SYSTEM_CATEGORY`) (PS5).
- `GET /expenses` returns every source (`manual` · `recurring` · `receipt` · `event` · `payroll`) with `source` + `sourceRef` (receipt → line id, event → event id, payroll → expense id; `label` = line description / event title / note); only `manual` rows are editable (payroll → 409 `EXPENSE_NOT_MANUAL`, receipt-line and event ids → 404); built F① (`manual` + `recurring`) and F③ (`receipt` / `event` / `payroll`) (PS6).
- Item margin = `(revenue − frozen cost) ÷ revenue × 100` (1 dp) for the period; `costPerUnit` = period average frozen cost per sold unit (2 dp) (PS7).
- Period not ended → Δ against the same span of the previous period: day → same weekday last week up to the same time (lines only, BRIEF-131 O-4) · month → same days of last month · year → 1 Jan to the same date last year (29 Feb → 28 Feb) (PS8).

## Code map

| File | Owns |
|---|---|
| `providers/database/migrations/1764300000000-FinanceCore.ts` | P1 tables, `idx_expense_incurred`, 3 `updated_at` triggers, 7 seeded categories, `finance:manage` seed — built BRIEF-122 |
| `modules/finance/finance.module.ts` | module wiring (imports `IamModule`, `VenueModule`, `InventoryModule`) — built BRIEF-122, extended BRIEF-131 |
| `modules/finance/domain/finance.types.ts` · `finance.errors.ts` · `finance-month.ts` · `pnl.types.ts` · `pnl-period.ts` · `pnl-figures.ts` · `pnl-items.ts` | domain types, errors, month / recurring count & status rules, period / previous-span / figure / item math — built BRIEF-122, BRIEF-131 |
| `modules/finance/domain/ports/*` · `infrastructure/persistence/*` | TypeORM entities (`expense-category`, `expense`, `recurring-expense`), repositories, `expense-list.typeorm-query.ts` / `finance.sql.ts` (`manualTotals`, `templatesStartedBy`), `pnl.typeorm-queries.ts` / `pnl.sql.ts` — built BRIEF-122, BRIEF-131; `expense-source.sql.ts` (`sourcedInMonth`, `sourcedTotals`: receipt / event / payroll), `other-income.query.port.ts` · `other-income.{sql,typeorm-query}.ts`, `business-day.sql.ts` (cut-off CTE, business-day range) — built BRIEF-149 |
| `providers/database/migrations/1764600000000-FinanceEventPerformerCategory.ts` | system category `ค่านักดนตรี (อีเวนต์)` — built BRIEF-149 |
| `modules/finance/application/expense.service.ts` · `expense-category.service.ts` · `recurring-expense.service.ts` · `finance-pin.service.ts` · `finance-today.service.ts` · `finance-audit.ts` · `finance-errors.ts` · `finance-responses.ts` | manual expenses, categories (incl. PIN soft delete + audit), recurring templates, business-date today — built BRIEF-122 |
| `modules/finance/application/pnl.service.ts` · `pnl-ledger.service.ts` | P&L summary (`day`/`month`/`year`) + margin per item — built BRIEF-131; the ledger read of one side (revenue, cost, expenses of every source, other income) moved to `PnlLedgerService` — BRIEF-149 |
| `modules/finance/infrastructure/http/{expense-categories,expenses,recurring-expenses,pnl}.controller.ts` · `finance-openapi.ts` | the 13 routes (`finance:manage`) + OpenAPI decorators — built BRIEF-122, BRIEF-131 |
| `modules/inventory/application/stock-cost.query.ts` · `domain/stock-cost.types.ts` · `domain/ports/stock-cost.repository.port.ts` · `infrastructure/persistence/stock-cost.{sql,typeorm-reader}.ts` | exported stock port `costByBucket(from, to, linesBefore?)` — built BRIEF-131 |
| `contracts/src/schemas/finance.ts` · `permissions.ts` · `iam-admin.ts` · `errors.ts` | finance + P&L Zod DTOs, `finance:manage` permission & catalog row, `SYSTEM_CATEGORY` / `EXPENSE_NOT_MANUAL` — built BRIEF-122, extended BRIEF-131 |
| `app/frontend/src/lib/api/finance.ts` · `lib/api/client.ts` (`apiDelete` body) · `mocks/finance.ts` · `mocks/finance-fixture.ts` · `mocks/finance-pnl-fixture.ts` · `mocks/permissions.ts` (`no_finance`) | web API client (13 routes) + MSW mocks & fixtures — built BRIEF-134, extended BRIEF-135 |
| `app/frontend/src/components/ui/PinPadInput.tsx` · `lib/permissions/pos-routes.ts` · `app/pos/reports/_components/PnlEntryLink.tsx` | shared 4-digit PIN pad (moved for FE-08), `/pos/reports/pnl/**` → `finance:manage` route guard, รายงาน entry button → `/pos/reports/pnl` — built BRIEF-134, target updated BRIEF-135 |
| `app/frontend/src/app/pos/reports/pnl/layout.tsx` · `_components/**` · `_hooks/**` · `_lib/**` | shared P&L layout, sub-nav (5 pages, Select at 390), period bar, hero, cards, collapsible statement, buckets, loss card, 12-month recharts bar chart, PIN dialog, bottom-drawer frame — built BRIEF-134, BRIEF-135 |
| `app/frontend/src/app/pos/reports/pnl/{page,items/**,expenses/**,recurring/**,categories/**}` | the 5 pages: P&L · กำไรต่อเมนู · ค่าใช้จ่าย · ค่าใช้จ่ายประจำ · หมวด — built BRIEF-134 (F④), BRIEF-135 (F⑤) |

Packages: none (recharts already installed).

## Rules

- P&L never reads live `average_cost` for past sales — only the cost frozen on the deduction.
- A recurring template is never edited in place.
- Soft-deleted categories and expenses always write one `audit_log` `UPDATE` row via `AuditLogService.record` inside the same transaction (not `AuditSubscriber`).

**Invariant enforcement**

| I | Enforced by |
|---|---|
| I-1 | bucket query (`stock-cost.sql.ts`) assigns each order line once by `cancel_kind` + `waste` tx; expenses read only `is_expense` receipt lines (`expense-source.sql.ts`) — enforced by `app/backend/test/finance-pnl.e2e-spec.ts` (AC 1–3) & `finance-pnl-items.e2e-spec.ts` (`INV-16`) & `finance-other-sources.e2e-spec.ts` (AC 1, 7) |

## Observability

None beyond request logs (read-only P&L reports) and `audit_log` rows for soft-deleted categories and manual expenses.

## Open questions (proposals to approve)

| # | Proposal | Recommended | Blocks |
|---|---|---|---|
| P1 | Tables above (rev 2) — no `order_item` change | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P2 | Endpoints above (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P3 | Permission `finance:manage` (Owner) — replaces the monthly job proposal | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |

## Slices (approved — Field, in session, 2026-12-11)

One flow + one surface each; ≤ 1 hard flag; F① carries the shared spec to `main`. Owner = KJ (back office). **Sources from other features (Q1, Field, in session, 2026-12-11):** one slice (F③) reads their tables from the finance module and waits only for each feature's first migration, not its logic — no other feature edits `pnl.service`; before their logic ships the rows are empty and totals stay correct. Live-stack QA pass over F①/F②/F④/F⑤: `BRIEF-138` ✓ merged (#217; open S3 defects `DEFECT-024`, `DEFECT-025`).

| # | Slice | Surface | Hard flag | Read list seeds | Depends on |
|---|---|---|---|---|---|
| F① ✅ built (BRIEF-122) | Expenses: P1 migration (3 new tables, seeded categories incl. system category), P3 `finance:manage` seed, categories CRUD + soft delete with PIN + audit (R5, PS5), manual expenses CRUD + delete with PIN (PS2, PS4), recurring templates + end (F4, PS3), `GET /expenses` (manual + recurring), `contracts/finance.ts` | backend + contracts | none (new tables only; PIN reuses the DR-016 check) | R1 R5 · Flow 1–2 · Decisions F4, category delete · P1 · P2 expenses / categories / recurring · PS2–PS6 · Errors `SYSTEM_CATEGORY` `PIN_INVALID` `EXPENSE_NOT_MANUAL` | — |
| F② ✅ built (BRIEF-131) | P&L core: `GET /pnl` (day / month / year, PS8), `GET /pnl/items` (PS7), revenue by order line (F6), stock port `costByBucket` (F2 F3), manual + recurring expenses | backend | none (read-only; I-1 test per bucket) | R2 R3 · Flow 4–5 · Decisions F2 F3 F6, periods · Flow diagram · P2 `/pnl*` · PS7 PS8 · Rules · I-1 · stock design Code map row `stock-cost.query.ts` | F① · BRIEF-087 merged |
| F③ ✅ built (BRIEF-149) | Other sources into P&L + `GET /expenses` (PS6): receipt expense lines (F1), event performer fee (events PS8), other income (whole-bar fee, forfeited deposit, tickets — ticketing T7), payroll wages (R4: arrive as `expense` rows `source = 'payroll'` written by staff-schedule H④ through `ExpenseRecorder` — F③ only labels the source) | backend | none | R1 R3 R4 · Flow 3 · Decisions F1, other income · PS6 · staff-schedule Decision Q1 | F② · first migration slice of purchasing (①), events (E①), ticketing (T①) |
| F④ ✅ built (BRIEF-134) | Web: expenses + recurring + categories | web | none (UI `screens`) | boards `expenses`, `recurring + categories`, journeys (expense parts), `phone · 390` expenses / categories / sheets | F① |
| F⑤ ✅ built (BRIEF-135) | Web: P&L + margin per item | web | none (UI `screens`) | boards `pnl`, `items`, `phone · 390` P&L / items | F② · F④ |

## Not applicable

VAT · ledger · multi-branch.
