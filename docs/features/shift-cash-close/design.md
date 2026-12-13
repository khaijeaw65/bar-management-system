# Shift close + reconciliation — design

> Spec-Anchored technical design (`docs/features/shift-cash-close/design.md`). Shared across all briefs for this feature; each brief updates this file in its own PR.
> Drafted 2026-11-15 (Cowork). **P1–P3 rev 2 approved by Field in session, 2026-12-09** (reconciliation scope; close allowed with unticked hand-confirmed transfers; one permission; I-2 snapshot) — briefs may cite *Contracts* and *Code map*.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed — P1–P3 rev 2 approved (Field, in session, 2026-12-09) |
| **Requirements** | [requirements.md](requirements.md) · **UI** not yet — CD in the design plan |
| **Changed by** | DR-031 (#3) · DR-014 #7 · DR-059 |

## As-is

- `shift` table in schema only (`docs/schema.sql:539-558`): `business_date`, `opened_by/at`, `opening_float`, `closed_by/at`, `counted_cash`, `expected_cash`, `reviewed_by/at`, `note`. Not migrated (no shift migration in `providers/database/migrations/`).
- `venue.shift_close_enabled BOOLEAN DEFAULT FALSE` (`docs/schema.sql:47`, DR-014 #7) — not migrated either (`VenueAndMenu` migration predates it; verify in the brief Dry Run).
- Payments carry method + confirmation (`payment_method`, `payment_confirmed_via` enums `docs/schema.sql:19, :24`); `PaymentService.getToday()` already sums today's payments by business day (`app/backend/src/modules/payment/application/payment.service.ts:88`).
- Business day rule: `VenueSettingsService.businessDayRule()` (`app/backend/src/modules/venue/application/venue-settings.service.ts:54`).

## Decisions

| Decision | Why | Instead of | Source |
|---|---|---|---|
| One open shift per venue, sequential | A payment belongs to exactly one shift | parallel shifts | Topic 2 S1 |
| **Reconciliation, not a cash drawer (S2, S5):** no opening float, pay-in / pay-out, blind count or expected cash | Bars rarely take cash; the risk is hand-confirmed transfers | drawer management | Field, in session, 2026-12-09 |
| **A payment belongs to the shift by time (S4):** window `[windowStart, closed_at)` on `payment.paid_at` (status `completed`) — `windowStart` = the previous shift's `closed_at`, or `opened_at` for the first shift (contiguous: money paid between a close and the next open belongs to the next shift) — no `payment.shift_id` | Shifts are sequential, so time is exact; no change to the built `payment` table; no money falls between shifts | add a column to `payment` (migration on existing rows) · a gap between shifts | Field, in session, 2026-12-09 · contiguous window + `paid_at` wording: Field, BRIEF-117 Dry Run, 2026-12-12 |
| **Booking deposit parts count in the checkout shift:** a deposit applied at checkout is a `payment` part with `paid_at` = checkout time and the deposit's `confirmed_via` — it counts there like any payment (a hand-confirmed deposit is listed and checked that night); `reservation_payment` is not read | Same numbers as the Today report; no new port; a hand-confirmed deposit gets checked once | count it on the night the deposit was taken (new events → shift port) | Field, BRIEF-117 triage, 2026-12-12 (option A; revisit → BACKLOG) |
| **Hand-confirmed transfers are checked at close (S1):** `payment_confirmed_via = 'manual'` listed; manager ticks each; unticked stay flagged | Fake-slip risk; feeds ML anomaly later | no review | Field, in session, 2026-12-09 |
| Close allowed with open tabs; payment counts in the shift that takes the money | Bars run late tabs | block close | Topic 2 S4 |
| Three separate cut-offs (business day, sale hours, shift) | Different purposes | one cut-off | Topic 2 |
| **Low-stock checklist → `restock_request` through the stock port (S6)** | One reorder list in purchasing | a separate list | Field, in session, 2026-12-09 |

## Assumed (external / runtime only)

None.

## Flow

```mermaid
sequenceDiagram
    autonumber
    box Client
        participant POS as POS
    end
    box Our backend
        participant API as api (ShiftService)
        participant STK as StockService (port)
        participant DB as Postgres
    end
    POS->>API: GET /shifts/current (live summary + open tabs + hand-confirmed list)
    POS->>API: POST /shifts/current/payments/:id/check (per hand-confirmed transfer)
    POS->>API: POST /shifts/current/restock-checklist {itemIds}
    API->>STK: requestRestock(itemIds, staffId)
    POS->>API: POST /shifts/current/close
    Note over API,DB: one transaction
    API->>DB: totals by confirmed_via for payments with paid_at in [windowStart, now) → shift snapshot columns
    API->>DB: shift.closed_by / closed_at
    API->>DB: check out staff still checked in (if staff-schedule on)
    API-->>POS: 200 summary {verified, manual, cash, manualUnchecked}
    POS->>API: POST /shifts/:id/review (manager)
```

Transaction boundary: steps 6–8. A payment completing after `closed_at` falls into the next shift. Failure: close fails → shift stays open, nothing snapshotted.

## Contracts (approved — P1–P3 rev 2, Field, in session, 2026-12-09)

- **P1 schema** (`trg_<table>_updated_at` on mutable tables, DR-023):
  - `shift (id, business_date, opened_by, opened_at, closed_by NULL, closed_at NULL, total_transfer_verified NUMERIC(12,2) NULL, total_transfer_manual NUMERIC(12,2) NULL, total_cash NUMERIC(12,2) NULL, manual_count INT NULL, manual_unchecked INT NULL, open_tab_count INT NULL, reviewed_by NULL, reviewed_at NULL, note NULL, audit columns)` + partial unique index `WHERE closed_at IS NULL` (I-1). Totals are the snapshot at close (I-2). Dropped from the schema file: `opening_float`, `counted_cash`, `expected_cash`.
  - `shift.open_tab_count` — live visits counted inside the close transaction, written once, never updated; NULL while open or for a shift closed before the column (DR-065 Approved A, Field, 2026-12-13 — BRIEF-133). `ShiftDetail` (top level) and `ShiftListItem` (flat) carry `openTabCount: number | null`.
  - `shift_payment_check (id, shift_id, payment_id, checked_by, checked_at, note NULL, deleted_at NULL, deleted_by NULL, audit columns)` + partial unique index `(shift_id, payment_id) WHERE deleted_at IS NULL` + `trg_shift_payment_check_updated_at` — ticks for hand-confirmed transfers; un-tick = soft delete (DR-059).
  - `venue.shift_close_enabled BOOLEAN NOT NULL DEFAULT FALSE` (keep, DR-014 #7).
  - No change to `payment` (S4). No `shift_cash_entry` (S5).
- **P2 endpoints** (`shift:manage` unless noted):
  - `POST /shifts` (open) · `GET /shifts/current` → live summary, open tabs, hand-confirmed list · `POST /shifts/current/payments/:paymentId/check` `{ note? }` · `POST /shifts/current/restock-checklist` `{ itemIds }` · `POST /shifts/current/close` · `POST /shifts/:id/review` · `GET /shifts?from&to` · `GET /shifts/:id`
  - Errors: `SHIFT_ALREADY_OPEN 409` · `NO_OPEN_SHIFT 409` · `SHIFT_NOT_CLOSED 409` (review an open shift) · `VALIDATION_ERROR 400`
- **P3 permission:** `shift:manage` (Owner, Manager) — one code; the checklist step runs on the manager's POS screen during close. `shift:cash` dropped with the drawer.
- **Stock port used:** `requestRestock({ itemIds, note })` → open `restock_request` rows (owned by `stock`); `created_by` comes from `AuditSubscriber`, so no `staffId` (Field, in session, 2026-12-12 — BRIEF-128).

### Contract additions — CD-19 spec answers (Field, in session, 2026-12-10)
- Shift label = open time + business date ("กะ 18:00 · 9 ธ.ค."); no name / type column (PS1).
- Hand-confirmed item in `GET /shifts/current` and `GET /shifts/:id`: `{ paymentId, tableLabel, amount, confirmedByName, confirmedAt, reason, checked?: { by, at, note } }` (PS2).
- `DELETE /shifts/current/payments/:paymentId/check` — un-tick while the shift is open (PS3).
- `shift:manage` holders also read low stock (`GET /inventory/items?status=low`); `requestRestock` skips items with an open request and returns them as `alreadyRequested` (PS4). Checklist rows start unticked (PS7).
- `POST /shifts` `{ note? }` · `POST /shifts/:id/review` `{ note? }`; repeat review = 200, no change (PS5).
- `GET /shifts/current` adds `staffStillIn[]` (`name`, `checkedInAt`) when staff-schedule is on, omitted otherwise (PS6).
- Owner sees the closed summary in the back office on a phone; no push at close (PS8).
- Surfaces: POS = open + close only; summary · history · review live in the back office (reviewer R1). `SHIFT_NOT_CLOSED` stays an API error; no frame drawn (R2).

## Code map

| File | Owns |
|---|---|
| `modules/shift/application/shift.service.ts` | open (I-1, 409 details after rollback), close (snapshot I-2), review (first wins) — built BRIEF-117 |
| `modules/shift/application/shift-check.service.ts` | tick / un-tick under the open-row lock; un-tick = soft delete + `audit_log` row (DR-059) — built BRIEF-117 |
| `modules/shift/application/shift-restock.service.ts` | restock checklist: lock the open shift, PS1 note, `requestRestock` (inventory port), log after commit — built BRIEF-128 |
| `modules/shift/application/shift-read.service.ts` | `GET /shifts/current`, `/shifts/:id`, `/shifts` — live for open, snapshot for closed — built BRIEF-117 |
| `modules/shift/application/shift-summary.query.ts` · `shift-money.ts` | window → buckets by `confirmed_via` + hand-confirmed list (reads `payment` only through `PaymentWindowQuery`) — built BRIEF-117 |
| `modules/shift/infrastructure/persistence/shift.typeorm-repository.ts` · `shift.sql.ts` | `window_start` in SQL (contiguous windows), `FOR UPDATE` locks, 23505 → typed errors — built BRIEF-117 |
| `modules/shift/infrastructure/http/shifts.controller.ts` | the 8 routes, `shift:manage` each — built BRIEF-117 · `POST current/restock-checklist` — built BRIEF-128 |
| `modules/inventory/application/restock-request.service.ts` | stock port `requestRestock({ itemIds, note })`: active items locked in id order, open requests skipped (`alreadyRequested`) — built BRIEF-128 |
| `modules/payment/application/payment-window.query.ts` | payments with `paid_at` in a window, any status (exported by `PaymentModule`) — built BRIEF-117 |
| `modules/venue/application/visit.service.ts` `listLive()` | open tabs for the close — built BRIEF-117; its length is stored as `shift.open_tab_count` at close (DR-065) — BRIEF-133 |
| `migrations/1764400000000-ShiftOpenTabCount.ts` · `common/persistence/row-values.ts` `readOptionalInt` | `shift.open_tab_count INT NULL` (DR-065) and its nullable reader — built BRIEF-133 |
| `migrations/1764200000000-ShiftCore.ts` | `shift`, `shift_payment_check` (DR-059), indexes, triggers, `shift:manage` seed — built BRIEF-117 |
| `contracts/src/schemas/shift.ts` | DTOs — built BRIEF-117 |
| `app/frontend/src/app/pos/shift/**` | open dialog / sheet + close stepper ①–④ (`_lib/steps.ts` position-based step states, ④ / confirm lines) — built BRIEF-130 |
| `app/frontend/src/lib/api/shifts.ts` · `mocks/shift.ts` · `mocks/shift-fixture.ts` | the shift API client (`["shift", "current"]`) and its MSW mock — built BRIEF-130 · `getShifts` / `getShift` / `reviewShift` (`["shift", "list", from, to]`, `["shift", "detail", id]`) and the history fixture — built BRIEF-133 |
| `app/frontend/src/app/pos/reports/shifts/**` · `app/pos/reports/_components/ShiftHistoryLink.tsx` | รายงาน › ประวัติกะ: history (7 / 30 / 90 วัน, chips), closed summary, review dialog / sheet; `pos-routes.ts` `/pos/reports/shifts` → `shift:manage` — built BRIEF-133 |
| `app/frontend/src/app/pos/_components/PosRail.tsx` · `lib/permissions/pos-routes.ts` | rail กะ: `shift:manage` and `GET /venue` `shiftCloseEnabled` (read only by a `shift:manage` holder) — built BRIEF-130 |
| `contracts/src/schemas/menu.ts` `VenueSettingsSchema.shiftCloseEnabled` · `modules/venue/application/venue-settings.service.ts` | the venue flag, read-only on `GET /venue`; `seed:venue` turns it on — built BRIEF-130 |

Packages: none.

## Rules

- A closed shift's totals are a snapshot; later payment changes never alter it (I-2).
- Shift never writes `payment`; it reads through the payment module's port.
- A tick is never erased: un-tick sets `deleted_at` / `deleted_by`; at most one live tick per (shift, payment); a re-tick is a new row (DR-059).

**Invariant enforcement**

| I | Enforced by |
|---|---|
| I-1 | partial unique index on `shift (closed_at IS NULL)` + `SHIFT_ALREADY_OPEN` — test: second open returns 409 |
| I-2 | totals written once at close; no endpoint updates them — test: a refund after close leaves the summary unchanged |

## Observability

Log `shift.closed` (shiftId, verified, manual, cash, manualUnchecked). No staff ranking views.

## Open questions (proposals to approve)

| # | Proposal | Recommended | Blocks |
|---|---|---|---|
| P1 | Schema above (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P2 | Endpoints above (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P3 | Permission `shift:manage` only | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| Q | Keep `venue.shift_close_enabled` (DR-014 #7 optional per venue) | keep — default off | **Decided:** keep, default off — Field, in session, 2026-12-09 |

## Slices (approved — Field, in session, 2026-12-11)

One flow + one surface each; ≤ 1 hard flag; S① carries the shared spec to `main`. Owner = KJ (POS + back office). **R8 / PS6 (check out staff still in at close, `staffStillIn[]`) ship with the staff-schedule check-in slice, not here** — shift close works without staff-schedule (Field, in session, 2026-12-11).

| # | Slice | Surface | Hard flag | Read list seeds | Depends on |
|---|---|---|---|---|---|
| S① ✓ built (BRIEF-117) | Open → check → close → review: P1 migration (`shift`, `shift_payment_check`, I-1 partial unique index — new tables only; `venue.shift_close_enabled` already migrated), P3 permission seed, `POST /shifts`, `GET /shifts/current` (summary by method + open tabs + hand-confirmed list PS2), check / un-check (PS3), close (snapshot I-2), review (PS5), `GET /shifts` / `:id`, payment-module port "payments in a time window", `contracts/shift.ts` | backend + contracts | concurrency/tx (I-1 open, I-2 close snapshot — reads money, never writes it) | R1–R6 · Flow 1–4, 6 · Decisions S1 S2 S4 · P1 · P2 (except restock-checklist) · PS1 PS2 PS3 PS5 PS8 · I-1 I-2 · flow steps 6–8 + transaction boundary | — |
| S② ✓ built (BRIEF-128) | Low-stock checklist: `POST /shifts/current/restock-checklist`, stock port `requestRestock` (`alreadyRequested`, PS4), `shift:manage` read of `GET /inventory/items?status=low` | backend | none | R7 · Flow 5 · Decision S6 · PS4 PS7 · stock design Code map row `restock-request.service.ts` | S① · BRIEF-087 merged (inventory module overlap) |
| S③ ✓ built (BRIEF-130) | Web POS: open shift + close stepper ①–④ | web | none (UI `screens`) | boards `open · POS`, `close · POS stepper`, `close (ต่อ)`, `journey-1`, `phone · 390` ① ② ④ + confirm sheet | S① S② |
| S④ ✓ built (BRIEF-133) | Web back office: closed summary + review + history (phone first); the close stores the carried-over table count (DR-065) | web | none (UI `screens`) | boards `closed · หลังร้าน`, `journey-2`, `phone · 390` closed summary / history · PS8 | S① |

## Not applicable

Cash drawer (dropped) · multi-drawer · backfill.
