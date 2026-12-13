# Shift Close + Reconciliation — Data Model (ER)

> Spec-Anchored entity-relationship diagram and data dictionary (`docs/features/shift-cash-close/er.md`).
> Source of truth: [`docs/schema.sql`](../../schema.sql) §11 (`:742-778`, `:1311-1313`, `:1381-1382`) & `venue` (`:52`) · Migrations: [`1764200000000-ShiftCore.ts`](../../../app/backend/src/providers/database/migrations/1764200000000-ShiftCore.ts) (`BRIEF-117`), [`1764400000000-ShiftOpenTabCount.ts`](../../../app/backend/src/providers/database/migrations/1764400000000-ShiftOpenTabCount.ts) (`BRIEF-133`), `1762000000000-VenueAndMenu.ts` (`venue.shift_close_enabled`).
> Related: [design.md](design.md) · [api.md](api.md) · Full ERD: `docs/erd.html`.

---

## 1. ER Diagram

Owns **2 tables** (`shift`, `shift_payment_check`, both built and migrated) plus one feature-gate column on `venue` (`shift_close_enabled`).
Solid lines (`||--o{`) represent enforced SQL foreign keys; dashed lines (`..`) represent logical cross-domain links (time-window payment reads, live visit counts, restock requests, and un-tick `audit_log` writes). Generic audit FKs (`created_by`, `updated_by` → `staff_user.id`) are declared on both tables and folded into the `staff_user` relationship for diagram readability.

```mermaid
erDiagram
    shift {
        uuid id PK
        date business_date
        uuid opened_by FK
        timestamptz opened_at
        uuid closed_by FK
        timestamptz closed_at
        numeric total_transfer_verified
        numeric total_transfer_manual
        numeric total_cash
        int manual_count
        int manual_unchecked
        int open_tab_count
        uuid reviewed_by FK
        timestamptz reviewed_at
        text note
        timestamptz created_at
        timestamptz updated_at
        uuid created_by FK
        uuid updated_by FK
    }
    shift_payment_check {
        uuid id PK
        uuid shift_id FK
        uuid payment_id FK
        uuid checked_by FK
        timestamptz checked_at
        text note
        timestamptz deleted_at
        uuid deleted_by FK
        timestamptz created_at
        timestamptz updated_at
        uuid created_by FK
        uuid updated_by FK
    }

    staff_user {
        uuid id PK
    }
    payment {
        uuid id PK
        payment_confirmed_via confirmed_via
        timestamptz paid_at
        numeric amount
    }
    venue {
        uuid id PK
        boolean shift_close_enabled
        time business_day_cutoff
    }
    visit {
        uuid id PK
        timestamptz closed_at
    }
    restock_request {
        uuid id PK
        uuid inventory_item_id FK
        varchar status
    }
    audit_log {
        uuid id PK
        varchar entity
        uuid entity_id
    }

    shift ||--o{ shift_payment_check : "shift_id"
    payment ||--o{ shift_payment_check : "payment_id"
    staff_user ||--o{ shift : "opened_by"
    staff_user |o--o{ shift : "closed_by / reviewed_by"
    staff_user ||--o{ shift_payment_check : "checked_by"
    staff_user |o--o{ shift_payment_check : "deleted_by"
    shift |o..o{ payment : "paid_at in [windowStart, closed_at)"
    shift |o..o{ visit : "live visits counted at close -> open_tab_count"
    shift |o..o{ restock_request : "restock-checklist via inventory port"
    shift_payment_check |o..o{ audit_log : "un-tick UPDATE audit row (DR-059)"
```

---

## 2. Data Dictionary

### 2.1 `shift` — built (`ShiftCore1764200000000` + `ShiftOpenTabCount1764400000000`)

Sequential shift lifecycle and immutable close-time reconciliation snapshot (**INV-14**, **INV-15**). Legacy cash-drawer columns (`opening_float`, `counted_cash`, `expected_cash`) were dropped before migration (Decision S2/S5).

| Column | SQL Type | Null | Default | Key | References | Description |
|---|---|---|---|---|---|---|
| `id` | `UUID` | No | `uuid_generate_v4()` | `PK` | — | Unique shift identifier. |
| `business_date` | `DATE` | No | — | — | — | Venue business date when opened (computed via `VenueSettingsService` cut-off, indexed by `idx_shift_business_date`). |
| `opened_by` | `UUID` | No | — | `FK` | `staff_user(id)` | Manager/owner who opened the shift. |
| `opened_at` | `TIMESTAMPTZ` | No | `NOW()` | — | — | UTC timestamp when the shift opened. Used as `windowStart` only for the first-ever shift. |
| `closed_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Staff member who closed the shift (`NULL` while open). |
| `closed_at` | `TIMESTAMPTZ` | Yes | `NULL` | — | — | UTC close timestamp (`NULL` = open shift; enforced unique-null by `uq_shift_one_open`). Also acts as the exclusive upper bound of this shift's payment window and inclusive `windowStart` of the next shift. |
| `total_transfer_verified` | `NUMERIC(12,2)` | Yes | `NULL` | — | — | Close snapshot (I-2): sum of completed payments in `[windowStart, closed_at)` with `confirmed_via IN ('slip_verify', 'webhook')`. `NULL` while open. |
| `total_transfer_manual` | `NUMERIC(12,2)` | Yes | `NULL` | — | — | Close snapshot (I-2): sum of completed payments with `confirmed_via = 'manual'`. `NULL` while open. |
| `total_cash` | `NUMERIC(12,2)` | Yes | `NULL` | — | — | Close snapshot (I-2): sum of completed payments with `confirmed_via = 'cash'` (total only, no drawer tracking). `NULL` while open. |
| `manual_count` | `INT` | Yes | `NULL` | — | — | Close snapshot (I-2): total number of hand-confirmed (`manual`) transfers in the shift window. `NULL` while open. |
| `manual_unchecked` | `INT` | Yes | `NULL` | — | — | Close snapshot (I-2): number of hand-confirmed transfers without a live `shift_payment_check` row at close. `NULL` while open. |
| `open_tab_count` | `INT` | Yes | `NULL` | — | — | Close snapshot (**DR-065**, `BRIEF-133`): live visit count captured inside the close transaction. `NULL` while open or for historical shifts closed before `ShiftOpenTabCount1764400000000` (never backfilled). |
| `reviewed_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Owner/manager who first marked the closed shift reviewed (first review wins — PS5). |
| `reviewed_at` | `TIMESTAMPTZ` | Yes | `NULL` | — | — | UTC timestamp of the first review (`NULL` until reviewed). |
| `note` | `TEXT` | Yes | `NULL` | — | — | Shared optional note (1–500 chars via API): set at open, replaced if `note` is provided on the first review, never changed by repeat reviews. |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` | — | — | Row creation timestamp (UTC). |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` | — | — | Monotonically maintained by trigger `trg_shift_updated_at` (DR-023). |
| `created_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Stamped automatically by `AuditSubscriber`. |
| `updated_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Stamped automatically by `AuditSubscriber` on `save()`. |

---

### 2.2 `shift_payment_check` — built (`ShiftCore1764200000000`, DR-059)

Manager verification ticks on hand-confirmed (`confirmed_via = 'manual'`) transfers during an open shift. Never hard-deleted: un-ticking soft-deletes the live row (`deleted_at`, `deleted_by`) and logs an `audit_log` `UPDATE` row; re-ticking inserts a new row (**DR-059**).

| Column | SQL Type | Null | Default | Key | References | Description |
|---|---|---|---|---|---|---|
| `id` | `UUID` | No | `uuid_generate_v4()` | `PK` | — | Own UUID primary key (allows multiple historical tick/un-tick rows for the same `(shift_id, payment_id)` pair — DR-059). |
| `shift_id` | `UUID` | No | — | `FK` | `shift(id)` | Open shift during which the transfer was checked. |
| `payment_id` | `UUID` | No | — | `FK` | `payment(id)` | Hand-confirmed payment being checked. |
| `checked_by` | `UUID` | No | — | `FK` | `staff_user(id)` | Staff member who ticked the payment. |
| `checked_at` | `TIMESTAMPTZ` | No | `NOW()` | — | — | UTC timestamp when ticked. |
| `note` | `TEXT` | Yes | `NULL` | — | — | Optional check note (1–500 chars via API). |
| `deleted_at` | `TIMESTAMPTZ` | Yes | `NULL` | — | — | Soft-delete timestamp set on `DELETE .../check` (un-tick). `NULL` = currently active live tick. |
| `deleted_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Staff member who removed the tick (`NULL` while live). |
| `created_at` | `TIMESTAMPTZ` | No | `NOW()` | — | — | Row creation timestamp (UTC). |
| `updated_at` | `TIMESTAMPTZ` | No | `NOW()` | — | — | Monotonically maintained by trigger `trg_shift_payment_check_updated_at` (DR-023). |
| `created_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Stamped automatically by `AuditSubscriber`. |
| `updated_by` | `UUID` | Yes | `NULL` | `FK` | `staff_user(id)` | Stamped automatically by `AuditSubscriber`. |

---

### 2.3 Cross-Domain Feature-Gate Column on `venue`

| Table.Column | SQL Type | Null | Default | Migration | Description |
|---|---|---|---|---|---|
| `venue.shift_close_enabled` | `BOOLEAN` | No | `FALSE` | `1762000000000-VenueAndMenu.ts:33` | Optional per-venue toggle (DR-014 #7). Exposed read-only on `GET /api/venue` as `shiftCloseEnabled` (`BRIEF-130`); enabled by `seed:venue`; hides the POS `กะ` rail item when `false`. |

---

## 3. Indexes

| Index Name | Table | Columns | Type / Predicate | Purpose |
|---|---|---|---|---|
| `shift_pkey` | `shift` | `(id)` | Primary Key (B-tree, Unique) | Row lookup for `GET /shifts/:id`, `POST /shifts/:id/review`, and FK target for `shift_payment_check`. |
| `idx_shift_business_date` | `shift` | `(business_date)` | B-tree | Date-range filter for `GET /shifts?from&to` (≤ 92-day span, `LIMIT 500`). |
| `uq_shift_one_open` | `shift` | `((TRUE))` | **Partial Unique** `WHERE closed_at IS NULL` | Enforces **INV-14 (I-1)**: at most one open shift per venue; turns concurrent `POST /shifts` races into PostgreSQL `23505` → `409 SHIFT_ALREADY_OPEN`. |
| `shift_payment_check_pkey` | `shift_payment_check` | `(id)` | Primary Key (B-tree, Unique) | Row identity for `save()` updates during un-tick soft delete and `audit_log.entity_id`. |
| `uq_shift_payment_check_live` | `shift_payment_check` | `(shift_id, payment_id)` | **Partial Unique** `WHERE deleted_at IS NULL` | Enforces **DR-059**: at most one active tick per `(shift_id, payment_id)` while allowing unlimited soft-deleted history rows and re-ticks; turns concurrent double-ticks into `23505` → idempotent keep-first-tick. |

---

## 4. Unique Constraints & Invariant Mapping

| Unique Index | Table | Columns & Predicate | Invariant / Decision | Conflict Behaviour |
|---|---|---|---|---|
| `uq_shift_one_open` | `shift` | `((TRUE)) WHERE closed_at IS NULL` | **INV-14 (I-1)** — One open shift per venue | `23505` → `ShiftAlreadyOpenError` → transaction rolls back → re-reads open shift → `409 SHIFT_ALREADY_OPEN` with `data.details` (`shiftId`, `openedByName`, `openedAt`). |
| `uq_shift_payment_check_live` | `shift_payment_check` | `(shift_id, payment_id) WHERE deleted_at IS NULL` | **DR-059** — One live tick per shift + payment | `23505` → `ShiftCheckTakenError` → returns the existing live tick (`200`, first tick wins). |

- **No CHECK constraints** on `shift` or `shift_payment_check` (non-negative counts and valid notes are enforced at the Zod/service layer).

---

## 5. Foreign Keys & Triggers

### Foreign Keys (all default `ON DELETE NO ACTION` — no cascade deletes)
- `shift.opened_by`, `closed_by`, `reviewed_by`, `created_by`, `updated_by` → `staff_user(id)`
- `shift_payment_check.shift_id` → `shift(id)`
- `shift_payment_check.payment_id` → `payment(id)`
- `shift_payment_check.checked_by`, `deleted_by`, `created_by`, `updated_by` → `staff_user(id)`

### Triggers (DR-023)
| Trigger Name | Table | Event | Function |
|---|---|---|---|
| `trg_shift_updated_at` | `shift` | `BEFORE UPDATE` | `set_updated_at()` |
| `trg_shift_payment_check_updated_at` | `shift_payment_check` | `BEFORE UPDATE` | `set_updated_at()` |

---

## 6. ER Focus Details (Design & Concurrency Mechanics)

1. **Why `payment` has NO `shift_id` column (Decision S4 — Contiguous Time Windows):**
   - Because shifts are strictly sequential (`uq_shift_one_open`), every payment maps unambiguously to one shift by time: `payment.paid_at >= windowStart AND payment.paid_at < closed_at` (or `< now()` while open).
   - `windowStart` is computed in SQL (`shift.sql.ts`) as the immediately preceding shift's `closed_at` (falling back to this shift's `opened_at` for the first-ever shift). Any payment completed during a gap between a close and the next open automatically rolls into the next shift — zero money is dropped and zero migration was needed on `payment`.
   - Booking deposit parts applied at checkout carry `paid_at = checkout time` and their `confirmed_via`, so they are naturally included in the checkout shift without coupling `shift` to `reservation_payment` (`BRIEF-117` P-6).
2. **Immutable Close Snapshot — INV-15 (I-2) + DR-065:**
   - Inside `ShiftService.closeLocked()`, the open `shift` row is locked (`FOR UPDATE`), totals by `confirmed_via` (`slip_verify`/`webhook`, `manual`, `cash`), `manual_count`, `manual_unchecked`, and `open_tab_count` (`VisitService.listLive().length`) are written **once**, and `closed_at` / `closed_by` are set.
   - No endpoint ever updates those 6 snapshot columns after close. On `GET /shifts/:id` for a closed shift, money totals always come from the snapshot columns (never recomputed from `payment`), while `handConfirmed` reads payments in `[windowStart, closed_at)` across **any** current status so a post-close refund cannot erase a transfer from the historical list (`shift.snapshot_drift` warns if counts diverge).
3. **Soft-Delete Ticks & Audit Trail (DR-059):**
   - `shift_payment_check` uses its own UUID `id` rather than a composite PK `(shift_id, payment_id)` specifically so un-ticking (`deleted_at = NOW()`, `deleted_by = caller`) preserves the old row and re-ticking inserts a brand-new live row without colliding with `uq_shift_payment_check_live`.
   - Because `AuditSubscriber` only stamps `created_by` / `updated_by`, `ShiftCheckService.uncheck` explicitly writes an `audit_log` `UPDATE` row via `AuditLogService.record()` inside the same transaction.
4. **Concurrency Locking Order (`BRIEF-117`, `BRIEF-128`):**
   - `check`, `uncheck`, `restock-checklist`, and `close` all lock the open `shift` row (`SELECT ... FROM shift WHERE closed_at IS NULL FOR UPDATE`) before reading or writing, preventing a tick or restock submission from racing with close.
   - `restock-checklist` then calls `RestockRequestService.requestRestock({ itemIds, note })` inside the same transaction, which locks active `inventory_item` rows in `ORDER BY id FOR KEY SHARE` (deadlock-free with order stock deductions).
5. **Zero-Downtime Migration Pattern (`ShiftOpenTabCount1764400000000`, DR-065):**
   - `ALTER TABLE shift ADD COLUMN open_tab_count INT` is nullable with no default and no backfill, touching only the PostgreSQL catalog (`infra/deployment-plan/README.md` runs migration before API deploy).
6. **Permission Seed (`ShiftCore1764200000000`):**
   - Inserts `permission ('shift', 'manage')` and grants it to Owner (`00000000-0000-4000-8000-0000000a0001`) and Manager (`00000000-0000-4000-8000-0000000a0002`) policies.
