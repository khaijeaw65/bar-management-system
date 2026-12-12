# DR-059 — Un-ticking a checked transfer keeps the tick as history (soft delete on `shift_payment_check`)

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork (on Field's request in session) · 2026-12-12 |
| **Brief / Feature** | `BRIEF-117` (P-2, P-10) · `docs/features/shift-cash-close/design.md` *Contracts* P1 |
| **Category** | Data |

> In this DR, "soft delete" means a row is marked removed (`deleted_at` / `deleted_by` set) instead of being erased with SQL `DELETE`.

## Context
- **What the approved schema allows today.** Design P1 rev 2 (Field, 2026-12-09) defines `shift_payment_check (shift_id, payment_id, checked_by, checked_at, note, PRIMARY KEY (shift_id, payment_id))`. It has no `deleted_at` and no audit columns. `docs/schema.sql:764-771` holds the same.
- **What PS3 added.** PS3 (2026-12-10) added `DELETE /shifts/current/payments/:paymentId/check` (un-tick while the shift is open). With the approved table, un-tick can only erase the row.
- **Why that clashes.** Erasing breaks NEST-50 (`docs/rules/backend.md:611`, "soft delete only"). It also loses the "ticked, then un-ticked" history. That history matters for the money review: the tick is a manager's statement that a hand-confirmed transfer was checked. It is also an input the planned anomaly model can use.
- **What happened in BRIEF-117.** BRIEF-117's Dry Run first proposed a NEST-50 exception (P-10). Field declined it in session on 2026-12-12 ("new DR bring deleted_at back").

## Options

### Option A — Own id + soft delete + one live tick per payment *(familiar baseline — the `venue_photo` pattern, `schema.sql:846-856`, `:1309`, `:1374`)*
**Table:** `shift_payment_check (id UUID PK, shift_id, payment_id, checked_by, checked_at, note NULL, deleted_at NULL, deleted_by NULL, created_at, updated_at, created_by, updated_by)`.
- Partial unique index `uq_shift_payment_check_live ON shift_payment_check (shift_id, payment_id) WHERE deleted_at IS NULL`.
- `trg_shift_payment_check_updated_at` (DR-023).
- The entity extends `BaseEntity`, so `AuditSubscriber` fills `created_by` / `updated_by` and writes `audit_log`.

- **Pros:**
  - Every tick and un-tick is kept: a re-tick is a new row, and the old row stays deleted.
  - Follows NEST-50 and the existing pattern exactly.
  - `audit_log` gets the update rows.
- **Cons:**
  - Three more columns, plus the audit columns.
  - Every read must filter `deleted_at IS NULL`.
- **Under the hood:**
  1. **Tick.** Inside the close-lock transaction (BRIEF-117 P-5), the service locks the open `shift` row. It checks that the payment is in the hand-confirmed list. It looks for a live tick:
     - found → returns it unchanged (the first tick is kept);
     - none → `save()` a new row.
  2. **Un-tick.** Same lock, same membership check. It finds the live tick:
     - found → sets `deleted_at = Clock.now()` and `deleted_by = staff`, then `save()` (`AuditSubscriber` writes the `UPDATE` audit row);
     - none → 200, nothing written.
  3. **Re-tick after un-tick.** Same as step 1: a new row. The deleted row stays.
  4. **Close and reads.** Count and show only live ticks: `manual_unchecked` = manual payments − live ticks. A closed shift shows the live ticks as they stood at close. No tick route works on a closed shift, so the rows cannot change after close (I-2).
  - **Transaction boundary:** steps 1–4 each run in one transaction, after the `shift` row lock. No external call.
  - **Failure & cleanup:** any step fails → rollback, nothing left behind. Two ticks at once are serialized by the `shift` row lock. The partial unique index is the last guard: a 23505 (Postgres "unique violation") is mapped to "already ticked" and the request is answered with a fresh read, never by reusing the failed transaction.

### Option B — Keep the composite key, add `deleted_at` / `deleted_by` only
**Table:** `PRIMARY KEY (shift_id, payment_id)` stays, plus `deleted_at` and `deleted_by`.
- **Un-tick:** sets `deleted_at`.
- **Re-tick:** clears `deleted_at` on the same row and overwrites `checked_by` / `checked_at` / `note`.

- **Pros:**
  - Smallest change to the approved P1.
  - Still one row per payment.
- **Cons:**
  - A re-tick overwrites the first tick, so history is lost after one un-tick/re-tick cycle.
  - The row has no `id`, so it cannot extend `BaseEntity`. `AuditSubscriber` and `audit_log` would not cover it, so the overwrite leaves no trace.
  - NEST-50 is met only in form.
- **Under the hood:**
  1. Tick: `INSERT … ON CONFLICT (shift_id, payment_id) DO UPDATE SET deleted_at = NULL, checked_by = …, checked_at = …, note = …`.
  2. Un-tick: `UPDATE … SET deleted_at = now, deleted_by = …` through `save()` on a non-`BaseEntity` entity.
  3. Close and reads: filter `deleted_at IS NULL`.
  - **Transaction boundary:** the same as A.
  - **Failure & cleanup:** the same as A. The upsert needs no 23505 handling.

### Option C — Keep the hard delete, as a NEST-50 exception *(BRIEF-117 Rev 1 proposal — declined by Field in session)*
- **Pros:** none beyond fewer columns.
- **Cons:**
  - No history.
  - Breaks NEST-50.
- **Under the hood:** un-tick runs `DELETE FROM shift_payment_check WHERE shift_id = $1 AND payment_id = $2` under the `shift` lock.

## Recommendation
**Option A.** It is the only option that keeps every tick and un-tick, which is the reason for bringing `deleted_at` back. It reuses the `venue_photo` soft-delete pattern the repo already has, and `audit_log` records who un-ticked what. The cost is a few columns and one `deleted_at IS NULL` filter on reads — both inside BRIEF-117's own files. The table is new (no rows exist), so the migration is still "new tables only", not a migration on existing rows.

## If Approved — Locks
- **`docs/features/shift-cash-close/design.md` → *Contracts* P1:** replace the `shift_payment_check` bullet with:
  `shift_payment_check (id, shift_id, payment_id, checked_by, checked_at, note NULL, deleted_at NULL, deleted_by NULL, audit columns)` + partial unique index `(shift_id, payment_id) WHERE deleted_at IS NULL` + `trg_shift_payment_check_updated_at` — ticks for hand-confirmed transfers; un-tick = soft delete (DR-059).
- **`docs/features/shift-cash-close/design.md` → *Rules*:** add:
  "A tick is never erased: un-tick sets `deleted_at` / `deleted_by`; at most one live tick per (shift, payment); a re-tick is a new row (DR-059)."
- **`docs/schema.sql:764-771`:** the table above. Add index `uq_shift_payment_check_live` next to `uq_shift_one_open` (`:1301`) and the trigger next to `trg_shift_updated_at` (`:1369`). Unlocked for BRIEF-117 in its §9 with this exact hunk. `docs/erd.html` is regenerated by `scripts/schema/gen_erd.py`.
- **`docs/features/shift-cash-close/ui.md:66`:** change "repeat tick = same row (PK `shift_id, payment_id`)" to "repeat tick = the live tick is kept (DR-059)".
- **DOC-7 hits for the replaced term** (composite primary key `(shift_id, payment_id)`):
  - `design.md:69`
  - `schema.sql:770`
  - `ui.md:66`
  - None in `CLAUDE.md`, `AGENTS.md` or `docs/rules/**`.

---

## Decision — Field only
**Decision:** Approved: A (Field, in session, 18:12 — "approve option A"; recorded by Cowork)
**Why:** keep every tick and un-tick as history (NEST-50 soft delete), with the repo's existing `venue_photo` pattern.
**Date:** 2026-12-12
