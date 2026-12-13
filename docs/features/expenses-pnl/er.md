# Expenses + P&L — Data Model (ER)

> Spec-Anchored entity-relationship diagram and data dictionary (`docs/features/expenses-pnl/er.md`).
> Source of truth: [`docs/schema.sql`](../../schema.sql) §12 (`:786-828`, `:1316`, `:1383-1385`) · Migration: [`1764300000000-FinanceCore.ts`](../../../app/backend/src/providers/database/migrations/1764300000000-FinanceCore.ts) (`BRIEF-122`).
> Related: [design.md](design.md) · [api.md](api.md) · Full ERD: `docs/erd.html`.

---

## 1. ER Diagram

Owns **3 tables** (all 3 built and migrated in `FinanceCore1764300000000`).
Solid lines (`||--o{`) represent enforced SQL foreign keys; dashed lines (`..`) represent logical cross-domain links read by P&L / `GET /expenses` or written to `audit_log` without adding FK coupling across modules. Audit FKs (`created_by`, `updated_by`, `deleted_by` → `staff_user.id`) are declared on every owned table and omitted as separate lines for diagram clarity.

```mermaid
erDiagram
    expense_category {
        uuid id PK
        varchar name
        smallint sort_order
        boolean is_active
        boolean is_system
        timestamptz deleted_at
        uuid deleted_by FK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by FK
        uuid updated_by FK
    }
    expense {
        uuid id PK
        uuid category_id FK
        numeric amount
        date incurred_on
        text note
        varchar source
        uuid source_id
        timestamptz deleted_at
        uuid deleted_by FK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by FK
        uuid updated_by FK
    }
    recurring_expense {
        uuid id PK
        uuid category_id FK
        varchar name
        numeric amount
        date active_from
        date active_until
        timestamptz created_at
        timestamptz updated_at
        uuid created_by FK
        uuid updated_by FK
    }

    staff_user {
        uuid id PK
    }
    audit_log {
        uuid id PK
        varchar entity
        uuid entity_id
    }
    order_record {
        uuid id PK
        date business_date
    }
    order_item {
        uuid id PK
        varchar cancel_kind
    }
    inventory_transaction {
        uuid id PK
        inv_tx_type tx_type
        numeric unit_cost_snapshot
    }
    stock_receipt_line {
        uuid id PK
        boolean is_expense
    }
    event {
        uuid id PK
        numeric performer_fee
    }
    pay_run {
        uuid id PK
    }

    expense_category ||--o{ expense : "category_id"
    expense_category ||--o{ recurring_expense : "category_id"
    staff_user |o--o{ expense_category : "deleted_by / audit"
    staff_user |o--o{ expense : "deleted_by / audit"
    staff_user |o--o{ recurring_expense : "audit"
    event |o..o{ expense : "source_id when source=event (F3)"
    pay_run |o..o{ expense : "source_id when source=payroll (F3)"
    expense_category |o..o{ audit_log : "soft-delete UPDATE log"
    expense |o..o{ audit_log : "soft-delete UPDATE log"
    order_record ||--o{ order_item : "P&L revenue (read-only)"
    order_item |o..o{ inventory_transaction : "P&L frozen cost buckets (read-only)"
    stock_receipt_line |o..o{ expense_category : "is_expense -> system category (F3)"
```

---

## 2. Data Dictionary

### 2.1 `expense_category` — built (`FinanceCore1764300000000`)

Editable list of expense categories used by manual expenses, recurring templates, and P&L grouping. Soft-deleted so historical P&L statements preserve category labels.

| Column | SQL Type | Null | Default | Key | References | Description |
|---|---|---|---|---|---|---|
| `id` | `UUID` | No | `uuid_generate_v4()` | `PK` | — | Unique category identifier. |
| `name` | `VARCHAR(100)` | No | — | — | — | Display name (trimmed, 1–100 chars). Intentionally not unique. |
| `sort_order` | `SMALLINT` | No | `0` | — | — | Display ordering (`1`–`7` for defaults; new rows take `MAX(sort_order) + 1` including deleted rows). |
| `is_active` | `BOOLEAN` | No | `TRUE` | — | — | `FALSE` hides the category from new-entry pickers while keeping it in category management and history. |
| `is_system` | `BOOLEAN` | No | `FALSE` | — | — | `TRUE` only for seeded `วัตถุดิบไม่นับสต็อก`. Blocks rename, deactivate, delete (`409 SYSTEM_CATEGORY`), and manual/recurring writes (`400`). |
| `deleted_at` | `TIMESTAMPTZ` | Yes | `NULL` | — | — | Soft-delete timestamp (R5). Non-null rows are excluded from `GET /expense-categories` and shown as `{name} (ลบแล้ว)` on past expenses/P&L. |
| `deleted_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Staff caller who executed the soft delete (PIN approver is recorded in `audit_log.changed_fields.approved_by`). |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` | — | — | Row creation timestamp (UTC). |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` | — | — | Monotonically maintained by trigger `trg_expense_category_updated_at` (DR-023). |
| `created_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Stamped automatically by `AuditSubscriber` (`NULL` for migration-seeded rows). |
| `updated_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Stamped automatically by `AuditSubscriber` on `save()`. |

#### Seeded Default Rows (`FinanceCore1764300000000`)

| `sort_order` | `name` | `is_system` | Purpose |
|---:|---|---|---|
| 1 | `ค่าเช่า` | `false` | Rent |
| 2 | `ค่าแรง` | `false` | Wages (target for payroll lite in F③ / H④) |
| 3 | `ค่าน้ำค่าไฟ` | `false` | Utilities |
| 4 | `ค่านักดนตรี` | `false` | Performer fees (target for events in F③) |
| 5 | `ค่าซ่อม` | `false` | Repairs & maintenance |
| 6 | `วัตถุดิบไม่นับสต็อก` | `true` | **System category** — non-stock purchasing receipt lines (`stock_receipt_line.is_expense`, F③) |
| 7 | `อื่นๆ` | `false` | Miscellaneous |

---

### 2.2 `expense` — built (`FinanceCore1764300000000`)

One-off expense entries (manual entries today; event performer fees and paid payroll runs in F③). Non-stock purchasing receipt lines are **never** duplicated into this table — F③ reads them directly from `stock_receipt_line`.

| Column | SQL Type | Null | Default | Key | References | Description |
|---|---|---|---|---|---|---|
| `id` | `UUID` | No | `uuid_generate_v4()` | `PK` | — | Unique expense entry identifier. |
| `category_id` | `UUID` | No | — | `FK` | `expense_category(id)` | Expense category (must be active, non-deleted, non-system on write). |
| `amount` | `NUMERIC(12,2)` | No | — | — | — | Expense amount in THB (validated `> 0.00` by contracts). |
| `incurred_on` | `DATE` | No | — | — | — | Business date the expense counts on (determines day, month, and year P&L placement — PS4). |
| `note` | `TEXT` | Yes | `NULL` | — | — | Free-text description (≤ 500 chars via API; rendered as `label` on `ExpenseRow`). |
| `source` | `VARCHAR(10)` | No | `'manual'` | — | — | Origin discriminator: `'manual'` \| `'event'` \| `'payroll'` (`CHECK` constraint). Only `'manual'` is editable/deletable via `/api/expenses`. |
| `source_id` | `UUID` | Yes | `NULL` | — | Logical (`event.id` / `pay_run.id`) | Source record ID for `'event'` or `'payroll'` rows; `NULL` for `'manual'`. No SQL FK to keep modules decoupled. |
| `deleted_at` | `TIMESTAMPTZ` | Yes | `NULL` | — | — | Soft-delete timestamp (PS2). Non-null rows are excluded from lists and P&L calculations. |
| `deleted_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Staff caller who executed the soft delete (PIN approver recorded in `audit_log.changed_fields.approved_by`). |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` | — | — | Row creation timestamp (UTC). |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` | — | — | Monotonically maintained by trigger `trg_expense_updated_at` (DR-023). |
| `created_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Stamped automatically by `AuditSubscriber`. |
| `updated_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Stamped automatically by `AuditSubscriber`. |

---

### 2.3 `recurring_expense` — built (`FinanceCore1764300000000`)

Dated templates for fixed monthly costs (e.g. rent, internet). Never edited in place and never materialized by a cron/BullMQ job — counted dynamically on read for each active calendar month (F4).

| Column | SQL Type | Null | Default | Key | References | Description |
|---|---|---|---|---|---|---|
| `id` | `UUID` | No | `uuid_generate_v4()` | `PK` | — | Unique recurring template identifier. |
| `category_id` | `UUID` | No | — | `FK` | `expense_category(id)` | Expense category. Templates of a soft-deleted category remain in DB and still count for historical months they were active. |
| `name` | `VARCHAR(200)` | No | — | — | — | Recurring item display label (trimmed, 1–200 chars), e.g. `"ค่าเช่า"`. |
| `amount` | `NUMERIC(12,2)` | No | — | — | — | Fixed monthly amount in THB (validated `> 0.00`). Never prorated for partial months (O-7). |
| `active_from` | `DATE` | No | — | — | — | First day the template applies (always 1st of `firstMonth`, `YYYY-MM-01`; must be `>=` current business month on create). |
| `active_until` | `DATE` | Yes | `NULL` | — | — | Last day the template applies (`NULL` = open/ongoing; set to last day of current business month on `POST .../end`; set to today's business date on category soft delete). May be `< active_from` if ended before it starts, causing it to count in zero months. |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` | — | — | Row creation timestamp (UTC). |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` | — | — | Monotonically maintained by trigger `trg_recurring_expense_updated_at` (DR-023). |
| `created_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Stamped automatically by `AuditSubscriber`. |
| `updated_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Stamped automatically by `AuditSubscriber`. |

---

## 3. Indexes

| Index Name | Table | Columns | Type / Predicate | Purpose |
|---|---|---|---|---|
| `expense_category_pkey` | `expense_category` | `(id)` | Primary Key (B-tree, Unique) | Row lookup & FK target for `expense` and `recurring_expense`. |
| `expense_pkey` | `expense` | `(id)` | Primary Key (B-tree, Unique) | Row lookup for `PATCH` / `DELETE /expenses/:id`. |
| `idx_expense_incurred` | `expense` | `(incurred_on)` | B-tree | Range scan for `GET /expenses?month=YYYY-MM` and P&L `manualTotals(from, to)`. |
| `recurring_expense_pkey` | `recurring_expense` | `(id)` | Primary Key (B-tree, Unique) | Row lookup for `POST /recurring-expenses/:id/end`. |

> **Index note (`BRIEF-122` disclosure):** There are currently no secondary indexes on `expense(category_id)` or `recurring_expense(category_id)` (bar-scale row counts are low; can be added later if category-delete impact lookups grow).

---

## 4. Unique Constraints & Check Constraints

### Unique Constraints
| Constraint / Index | Table | Columns | Rule Enforced |
|---|---|---|---|
| `expense_category_pkey` | `expense_category` | `(id)` | Unique category UUID. |
| `expense_pkey` | `expense` | `(id)` | Unique expense UUID. |
| `recurring_expense_pkey` | `recurring_expense` | `(id)` | Unique recurring template UUID. |

- **Intentional absence of unique category name:** `expense_category.name` has **no** unique index (`BRIEF-122` §2), unlike `menu_category` or `supplier`.
- **No partial unique index on `recurring_expense`:** multiple active templates may share the same category or name (e.g. changing rent amount briefly has the old template ending this month and the new template starting next month).

### CHECK Constraints
| Table | Column | Constraint | Purpose |
|---|---|---|---|
| `expense` | `source` | `CHECK (source IN ('manual', 'event', 'payroll'))` | Restricts stored `expense` rows to valid origin types (`recurring` is computed from `recurring_expense`; `receipt` is read from `stock_receipt_line`). |

---

## 5. Foreign Keys & Triggers

### Foreign Keys (all default `ON DELETE NO ACTION` — no cascade deletes)
- `expense.category_id` → `expense_category(id)` (prevents hard-deleting a category that has history; soft delete is mandatory)
- `recurring_expense.category_id` → `expense_category(id)`
- `expense_category.deleted_by`, `created_by`, `updated_by` → `staff_user(id)`
- `expense.deleted_by`, `created_by`, `updated_by` → `staff_user(id)`
- `recurring_expense.created_by`, `updated_by` → `staff_user(id)`

### Triggers (DR-023)
| Trigger Name | Table | Event | Function |
|---|---|---|---|
| `trg_expense_category_updated_at` | `expense_category` | `BEFORE UPDATE` | `set_updated_at()` |
| `trg_expense_updated_at` | `expense` | `BEFORE UPDATE` | `set_updated_at()` |
| `trg_recurring_expense_updated_at` | `recurring_expense` | `BEFORE UPDATE` | `set_updated_at()` |

---

## 6. ER Focus Details (Design & Query Mechanics)

1. **Zero schema changes to `order_item` (Decision F3, INV-16):**
   - COGS is **not** stored on `order_item`. Instead, `StockCostQuery.costByBucket(from, to, linesBefore?)` reads `inventory_transaction` (`usage` / `waste` × `unit_cost_snapshot`, frozen at deduction time by `stock`) joined to `order_item` and `order_record.business_date` in one `GROUPING SETS` query.
   - Each order line maps to **exactly one** bucket (`sold`, `comp`, `waste`, `returned`), enforcing **INV-16** (no double-counting).
2. **Stock purchases are never copied into `expense` (Decision F1, INV-16):**
   - Stock purchases enter P&L only as COGS when sold or as `loss` from stock checks (`loss`, negative `count`, negative manual `adjustment`).
   - Non-stock receipt lines (`stock_receipt_line.is_expense = TRUE`) stay in the purchasing tables and will be read on demand into the system category `วัตถุดิบไม่นับสต็อก` in slice **F③**.
3. **Computed-on-read recurring costs (Decision F4):**
   - A template counts in business month `M` iff `active_from <= lastDay(M)` **and** `(active_until IS NULL OR active_until >= firstDay(M))`, and in P&L only for months `<=` today's business month (`BRIEF-131` P-9).
   - If a category is soft-deleted while it holds an `upcoming` template (`active_from` in a future month), setting `active_until = today` produces an intentionally inverted range (`active_until < active_from`) so the template never counts in any month.
4. **Soft delete & audit trail (R5, PS2, `BRIEF-122` P-6):**
   - Neither `expense_category` nor `expense` is ever hard-deleted (`NEST-50`).
   - Soft deletes run inside `@Transactional()`, set `deleted_at` / `deleted_by` via `save()`, and call `AuditLogService.record()` to append one `audit_log` row (`action = 'UPDATE'`, `changed_fields = { deleted_at: { from: null, to }, approved_by: { from: null, to: pinOwnerId } }`).
   - Ended `recurring_expense` rows triggered by a category delete do not write separate `audit_log` rows.
5. **Permission seed (`FinanceCore1764300000000`):**
   - Inserts `permission ('finance', 'manage')` and grants it solely to the Owner policy (`00000000-0000-4000-8000-0000000a0001`).
