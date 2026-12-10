# Expenses + P&L — design

> Spec-Anchored technical design (`docs/features/expenses-pnl/design.md`). Shared across all briefs for this feature; each brief updates this file in its own PR.
> Drafted 2026-11-15 (Cowork). **P1–P3 rev 2 approved by Field in session, 2026-12-09** (F1–F6; system category, `CATEGORY_IN_USE`, stock port `costByBucket`) — briefs may cite *Contracts* and *Code map*.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed — P1–P3 rev 2 approved (Field, in session, 2026-12-09) |
| **Requirements** | [requirements.md](requirements.md) · **UI** not yet — CD in the design plan |
| **Changed by** | DR-031 (#4) |

## As-is

- None for expenses — no expense table in `docs/schema.sql`.
- Revenue already computed: `ReportsService.summary()` / `daily()` / `items()` (`app/backend/src/modules/reports/application/reports.service.ts:33-62`), periods by business day (`report-period.ts`).
- Voids / comps on the line: `order_item.cancel_kind ('void'|'comp')` (`docs/schema.sql:430-432`, DR-016).
- Cost inputs come from `stock` (approved 2026-11-22: `inventory_transaction.unit_cost_snapshot`, waste / loss tx types) and `purchasing` (approved 2026-12-09: `stock_receipt_line.is_expense`) — not built.

## Decisions

| Decision | Why | Instead of | Source |
|---|---|---|---|
| **Line buckets (F2):** each order line is in exactly one bucket — sold → cost sold · comp → comps at cost · void after served → waste · void before made → returned (no cost) | No double count of comps | subtract comps on top of all deducted cost | Field, in session, 2026-12-09 |
| **Cost frozen on the deduction (F3):** cost of a line = Σ its `inventory_transaction` usage rows × `unit_cost_snapshot` (stock P1) — no `order_item.unit_cost_snapshot` | Cost is already frozen at deduction; no migration on the built `order_item` table | add a column to `order_item` | Field, in session, 2026-12-09 |
| **Only non-stock receipt lines are expenses (F1):** `stock_receipt_line.is_expense` → category "วัตถุดิบไม่นับสต็อก"; stock lines become cost only when sold | Stock bought and sold would count twice | whole receipt total as expense | Field, in session, 2026-12-09 |
| **Recurring costs computed on read (F4):** dated templates (`active_from` / `active_until`); an edit ends the old template and starts a new one | No scheduled job, no worker dependency, past months stay fixed | monthly BullMQ job | Field, in session, 2026-12-09 |
| **Revenue by order line and business day of placement (F6)** | Revenue and cost land in the same month | revenue by payment date | Field, in session, 2026-12-09 |
| Loss at cost = container-open missing + unmet ยังมีของ + count shortfall (stock transactions `loss` / `count`) | One source for loss | estimate | stock L1, L2 |
| **Other income** = paid whole-bar fees + forfeited deposits (`events-reservations`) + paid tickets "ค่าตั๋ว" (`ticketing`, T7) | Not order revenue, but the shop earned it | ignore | Field, in session, 2026-12-09 (events M3, DR-039) |
| **Periods: day · month · year (R3)** — day view: gross profit headline, day-dated expenses + other income, no net profit (no prorating of monthly costs); year = sum of months + month chart; comparison = same span of the previous period | Prorating rent per day looks precise but is invented; owners read days for drink margin and months for profit | month only · prorated daily costs | Field, in session, 2026-12-10 (CD-22 review) |
| **Category delete = soft delete with PIN + audit (R5)** — confirm lists the category's expenses and active templates; `deleted_at / deleted_by` set; active templates ended that day; `audit_log` row; system category refused | Past P&L keeps its categories; a destructive money action needs a second check (same 4-digit PIN as void / comp, DR-016) | hard delete · block while in use (`CATEGORY_IN_USE`) | Field, in session, 2026-12-10 (CD-22 review) |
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
        participant STK as StockService (port)
        participant DB as Postgres
    end
    BO->>API: GET /pnl?month=2026-11
    API->>DB: revenue = order lines placed in the month (business day), not voided / comped
    API->>STK: costByBucket(month) → sold · comp · waste · loss (from inventory_transaction × unit_cost_snapshot)
    API->>DB: expenses by category (manual + receipt is_expense lines + recurring templates active in the month + event fees + payroll)
    API-->>BO: P&L + last month + margin per item
```

Transaction boundary: read-only. Nothing is scheduled.

## Contracts (approved — P1–P3 rev 2, Field, in session, 2026-12-09)

- **P1 schema:** `expense_category (id, name, sort_order, is_active, is_system BOOLEAN, deleted_at NULL, deleted_by NULL)` — seeded defaults incl. system category "วัตถุดิบไม่นับสต็อก" · `expense (id, category_id, amount NUMERIC(12,2), incurred_on DATE, note NULL, source 'manual'|'event'|'payroll', source_id NULL, created_by, audit columns)` — receipt expense lines are read from `stock_receipt_line`, not copied · `recurring_expense (id, category_id, name, amount NUMERIC(12,2), active_from DATE, active_until DATE NULL, audit columns)` — counted once per month it is active. **No change to `order_item`** (F3).
- **P2 endpoints** (`finance:manage`): `GET/POST/PATCH /expenses` · `GET/POST/PATCH /expense-categories` · `GET/POST /recurring-expenses` + `POST /recurring-expenses/:id/end` (edit = end + create) · `GET /pnl?period=day|month|year&date=YYYY-MM-DD` (day: `netProfit` omitted) · `GET /pnl/items?period&date`. `DELETE /expense-categories/:id` `{ pin }` → soft delete (R5; `GET /expenses?categoryId=` + `GET /recurring-expenses?categoryId=&active=true` feed the confirm) · Errors: `SYSTEM_CATEGORY 409` · `PIN_INVALID 403` (existing void / comp PIN check) · `VALIDATION_ERROR 400`. `CATEGORY_IN_USE` dropped (R5).
- **P3 permission** (was the job): `finance:manage` (Owner) — migration seeds the code + grant.
- **Stock port used:** `costByBucket(from, to)` (exported by `stock`).

### Contract additions — CD-22 spec answers (Field, in session, 2026-12-10)
- PS1: answered by R5 (category delete = soft delete + PIN + audit; `CATEGORY_IN_USE` dropped).
- `DELETE /expenses/:id` `{ pin }` — manual entries only (others → 409 `EXPENSE_NOT_MANUAL`); soft delete (`deleted_at` / `deleted_by`) + `audit_log`; `PIN_INVALID` as for categories (PS2).
- Recurring templates: month picker; `active_from` = 1st, `active_until` = last day of the month (PS3).
- Manual expense counts in the month / day of `incurred_on` (default today, editable) (PS4).
- System category: no rename, no deactivate, no delete (PS5).
- `GET /expenses` returns every source (manual · receipt line · recurring month · event fee · payroll) with `source` + `sourceRef`; only `manual` rows are editable (PS6).
- Item margin = (revenue − frozen cost) ÷ revenue for the period; cost per glass = period average of `unit_cost_snapshot` (PS7).
- Period not ended → Δ against the same span of the previous period: day → same weekday last week up to the same time · month → same days of last month · year → 1 Jan to the same date last year (PS8).

## Code map

| File | Owns |
|---|---|
| `modules/finance/application/expense.service.ts` | expenses, categories, recurring templates |
| `modules/finance/application/pnl.service.ts` | P&L math (revenue from order lines, cost via the stock port, expenses) |
| `contracts/src/schemas/finance.ts` | DTOs |
| `app/frontend/src/app/pos/reports/pnl/**` | P&L screens |

Packages: none.

## Rules

- P&L never reads live `average_cost` for past sales — only the cost frozen on the deduction.
- A recurring template is never edited in place.

**Invariant enforcement**

| I | Enforced by |
|---|---|
| I-1 | bucket query assigns each order line once by status; expenses read only `is_expense` receipt lines — tests: a comped line appears once (comps), a stock receipt never appears in expenses |

## Observability

None beyond request logs (read-only reports).

## Open questions (proposals to approve)

| # | Proposal | Recommended | Blocks |
|---|---|---|---|
| P1 | Tables above (rev 2) — no `order_item` change | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P2 | Endpoints above (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P3 | Permission `finance:manage` (Owner) — replaces the monthly job proposal | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |

## Not applicable

VAT · ledger · multi-branch.
