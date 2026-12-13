# DR-065 — The closed shift keeps how many tables were still open at close (`shift.open_tab_count`)

| | |
|---|---|
| **Status** | Approved |
| **Raised by** | Cowork (on Field's request in session, BRIEF-133 triage) · 2026-12-13 |
| **Brief / Feature** | `BRIEF-133` (S④) · `docs/features/shift-cash-close/design.md` *Contracts* P1 · `ui.md` PG3 |
| **Category** | Data |

> "Open tab" here means a visit (a table session) still `open` / `active` / `idle` — a bill not yet paid.

## Context
- **What the board shows.** CD-19 `closed · หลังร้าน` ·1 and the summary Toast show "บิลค้าง 2 ยกไปกะถัดไป" on the closed shift (`Screen.dc.html` `TOASTS.summary.justClosed`); `ui.md` PG3 says the closed summary "lists the count only".
- **What the approved schema stores.** Design P1 rev 2 (Field, 2026-12-09) and `docs/schema.sql:742-761`: `shift` has the five money totals, `manual_count`, `manual_unchecked`, no tab count. BRIEF-117 P-7: the open-tab list is read at `GET /shifts/current` only, "not stored at close".
- **What Field asked.** BRIEF-133 triage (2026-12-13): store the count, rather than drop it from the summary.
- **What exists to read.** `VisitRepository.listLive()` (BRIEF-117 P-7, `visit.typeorm-repository.ts`) returns the live visits; the close already runs one transaction under the open-shift lock (BRIEF-117 P-5).

## Options

### Option A — Store the count at close *(familiar baseline — same pattern as `manual_count`)*
**Column:** `shift.open_tab_count INT NULL` (NULL = closed before this column existed, or still open).
- **Pros:**
  - The number is frozen with the other close totals (I-2 style); a later visit change can never move it.
  - One integer, one read the close already has a port for.
- **Cons:**
  - A migration on an existing table (`ALTER TABLE shift ADD COLUMN open_tab_count INT`); shifts closed before it show no count.
  - The close transaction gains one read.
- **Under the hood:**
  1. Migration `ADD COLUMN open_tab_count INT` (nullable, no default, no backfill); `down` drops it.
  2. `POST /shifts/current/close`: inside the existing `@Transactional()`, after the open-shift lock, `VisitService.listLive()` → its length → saved with the totals (`save()`, NEST-50).
  3. `ShiftDetail` (and the list item) carry `openTabCount: number | null`.
  - **Transaction boundary:** the read and the write sit inside the existing close transaction; no external call.
  - **Failure & cleanup:** the read fails → the close rolls back as today (shift stays open, nothing snapshotted).

### Option B — Derive the count when reading *(no schema change)*
- **Pros / Cons:** no migration, and old shifts get a count too / every closed-summary read does an extra visit query, and the number depends on `visit.opened_at` / `closed_at` staying as they are (true today: a visit is never reopened, NEST-92, and only `CLOSE_IF_LIVE` sets `closed_at`, `visit.typeorm-repository.ts:23-29`).
- **Under the hood:**
  1. Venue read `countLiveAt(instant)`: visits with `opened_at < instant` and (`closed_at IS NULL` or `closed_at > instant`).
  2. `GET /shifts/:id` and the list call it with `closed_at`.
  - **Transaction boundary:** read-only.
  - **Failure & cleanup:** a failed read fails the request; nothing is written.

## Recommendation
Option A: it is what Field asked for in triage, and it keeps every closed-summary number a snapshot taken at close, as I-2 does for the money. The cost is one nullable column and one read inside a transaction that already holds the lock; old shifts simply show no count.

## If Approved — Locks
- `shift.open_tab_count INT NULL` — set once at close from `VisitService.listLive().length` inside the close transaction; never updated afterwards; NULL for shifts closed before the column.
- `design.md` *Contracts* P1 gains the column; `ShiftDetail` / `ShiftListItem` gain `openTabCount: number | null`.

---

## Decision — Field only
**Decision:** Approved: A
**By / when:** Field · 2026-12-13, in session (Cowork, BRIEF-133 triage: "Approve A: store"). Recorded by Cowork on Field's explicit statement.
**Trailer:** `Approved-by: Field (decision)` recorded on the BRIEF-133 branch — the seed commit `5d8af71` carried this DR without it (Field OK in session, 2026-12-13).
