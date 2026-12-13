# Shift close + reconciliation — design

> Spec-Anchored technical design (`docs/features/shift-cash-close/design.md`). Shared across all briefs for this feature; each brief updates this file in its own PR.
> Drafted 2026-11-15 (Cowork). **P1–P3 rev 2 approved by Field in session, 2026-12-09** (reconciliation scope; close allowed with unticked hand-confirmed transfers; one permission; I-2 snapshot) — briefs may cite *Contracts* and *Code map*.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Implemented (S①–S④ built; R8 / PS6 deferred to `staff-schedule`) — P1–P3 rev 2 approved (Field, in session, 2026-12-09) · DR-059 · DR-065 |
| **Requirements** | [requirements.md](requirements.md) · **UI** [ui.md](ui.md) (CD-19 rev 4 approved, 2026-12-10) · **API** [api.md](api.md) · **ER** [er.md](er.md) |
| **Changed by** | DR-031 (#3) · DR-014 #7 · DR-059 · DR-065 · BRIEF-117 (S①) · BRIEF-128 (S②) · BRIEF-130 (S③) · BRIEF-133 (S④) |

## As-is

All four slices are built and merged: **S①** `BRIEF-117` (#194), **S②** `BRIEF-128` (#198), **S③** `BRIEF-130` (#205), **S④** `BRIEF-133` (#215).
- Schema: `shift` and `shift_payment_check` (`docs/schema.sql:742-778`) migrated in `1764200000000-ShiftCore.ts` (`BRIEF-117`) and `1764400000000-ShiftOpenTabCount.ts` (`BRIEF-133`, `open_tab_count`, DR-065). Legacy cash-drawer columns (`opening_float`, `counted_cash`, `expected_cash`) are dropped.
- `venue.shift_close_enabled BOOLEAN NOT NULL DEFAULT FALSE` (`docs/schema.sql:52`, migrated in `1762000000000-VenueAndMenu.ts:33`) is exposed read-only on `GET /venue` (`VenueSettingsSchema.shiftCloseEnabled`, `BRIEF-130`), enabled by `seed:venue` (`seed-venue.ts:19`), and controls POS rail visibility (back-office settings toggle deferred — PG1).
- `ShiftModule` serves 9 routes under `/shifts`, wired to `PaymentWindowQuery` (`payment`), `VisitService.listLive()` (`venue`), and `RestockRequestService.requestRestock()` (`inventory`).
- Web serves POS `/pos/shift` (open + 4-step close stepper, `BRIEF-130`) and back-office `/pos/reports/shifts` + `/pos/reports/shifts/[id]` (history, closed summary, review, `BRIEF-133`), entered via `"ประวัติกะ"` on `/pos/reports`.
- Remaining: **R8 / PS6** (check out staff still in at close + `staffStillIn[]`) ships with `staff-schedule`.

## Decisions

| Decision | Why | Instead of | Source |
|---|---|---|---|
| One open shift per venue, sequential | A payment belongs to exactly one shift | parallel shifts | Topic 2 S1 |
| **Reconciliation, not a cash drawer (S2, S5):** no opening float, pay-in / pay-out, blind count or expected cash | Bars rarely take cash; the risk is hand-confirmed transfers | drawer management | Field, in session, 2026-12-09 |
| **A payment belongs to the shift by time (S4):** window `[windowStart, closed_at)` on `payment.paid_at` (status `completed`) — `windowStart` = the previous shift's `closed_at`, or `opened_at` for the first shift (contiguous: money paid between a close and the next open belongs to the next shift) — no `payment.shift_id` | Shifts are sequential, so time is exact; no change to the built `payment` table; no money falls between shifts | add a column to `payment` (migration on existing rows) · a gap between shifts | Field, in session, 2026-12-09 · contiguous window + `paid_at` wording: Field, BRIEF-117 Dry Run, 2026-12-12 |
| **Money bucketing by `confirmed_via` (never `method`) & satang math:** `slip_verify`/`webhook` → `transferVerified`; `manual` → `transferManual` + `handConfirmed`; `cash` → `cash` (a PromptPay bill marked paid via cash counts as cash); NULL `confirmed_via` ignored + warned (`shift.unclassified_payment`); closed `handConfirmed` includes any current status in `[windowStart, closed_at)` | Matches how money was actually verified and preserves closed-shift history even after later refunds | bucket by `payment.method` | Field, BRIEF-117 P-3, 2026-12-12 |
| **Booking deposit parts count in the checkout shift:** a deposit applied at checkout is a `payment` part with `paid_at` = checkout time and the deposit's `confirmed_via` — it counts there like any payment (a hand-confirmed deposit is listed and checked that night); `reservation_payment` is not read | Same numbers as the Today report; no new port; a hand-confirmed deposit gets checked once | count it on the night the deposit was taken (new events → shift port) | Field, BRIEF-117 triage, 2026-12-12 (option A; revisit → BACKLOG) |
| **Hand-confirmed transfers are checked at close (S1) & un-tick = soft delete + audit (DR-059):** `payment_confirmed_via = 'manual'` listed; manager ticks or unticks while open; unticked stay flagged; `shift_payment_check` has its own UUID `id`, `deleted_at`/`deleted_by`, partial unique index `uq_shift_payment_check_live`, and writes an `audit_log` `UPDATE` row via `AuditLogService.record` | Fake-slip risk; keeps tick/un-tick audit trail without erasing rows | hard delete · permanent tick | Field, in session, 2026-12-09 · DR-059 A + BRIEF-117 Rev 2, 2026-12-12 |
| **Close allowed with open tabs + carried-over count snapshotted (DR-065):** `shift.open_tab_count INT NULL` is written once inside `closeLocked` from `VisitService.listLive().length` (NULL while open or on pre-migration closed shifts); open tabs carry over and payments count in the shift that takes the money | Bars run late tabs; closed summary shows how many tabs carried over | block close · derive count after close | Topic 2 S4 · DR-065 A, Field, 2026-12-13 (BRIEF-133 P-1) |
| **First review wins & shared `shift.note`:** repeat `POST /shifts/:id/review` returns 200 `Shift` with stored reviewer and writes nothing; a `note` on the first review replaces `shift.note`, absent `note` leaves it unchanged | One authoritative owner review without an extra column | overwrite reviewer · second note column | PS5, Field 2026-12-10 · BRIEF-117 P-8 / Rev 3, 2026-12-12 |
| **No `Idempotency-Key` on shift writes (NEST-45 exception):** open, close, check, un-check, review, and restock-checklist are state-guarded (TX-5) | State constraints already prevent duplicates | idempotency header table | Field, BRIEF-117 P-10 & BRIEF-128 P-2, 2026-12-12 |
| **Shift API ignores `venue.shift_close_enabled`:** flag is read-only on `GET /venue` (not in `UpdateVenueSettingsSchema`); POS hides the `กะ` rail item when off; `seed:venue` sets it `true` | Simple feature gating at the surface without coupling every shift route to a settings read | enforce flag on every shift route | Field, BRIEF-117 P-10 & BRIEF-130 P-1/P-2, 2026-12-12 / 2026-12-13 |
| **History window & closed-only UI:** `GET /shifts?from&to` requires both dates (≤ 92-day inclusive span, `LIMIT 500`), returns open + closed; back-office history UI filters out open shifts (`closedOnly`) | Keeps list bounded and back-office focused on locked records | unbounded history · separate closed-only endpoint | Field, BRIEF-117 P-1 & BRIEF-133 P-3, 2026-12-12 / 2026-12-13 |
| Three separate cut-offs (business day, sale hours, shift) | Different purposes | one cut-off | Topic 2 |
| **Low-stock checklist → `restock_request` through the stock port (S6):** accepts any active item (incl. category C), returns ids-only `{ requested, alreadyRequested }` in input order, auto-builds PS1 note (`ปิดกะ HH:mm · d <เดือนย่อ>`), locks active items `ORDER BY id FOR KEY SHARE`, no `staffId` (`AuditSubscriber` sets `created_by`) | One reorder list in purchasing; deadlock-free with stock deductions | a separate list · explicit `staffId` | Field, in session, 2026-12-09 · BRIEF-128 P-1..P-4, 2026-12-12 |

## Assumed (external / runtime only)

None.

## Flow

```mermaid
sequenceDiagram
    autonumber
    box Client
        participant POS as POS
        participant BO as Back office
    end
    box Our backend
        participant API as api (ShiftService)
        participant STK as RestockRequestService (port)
        participant DB as Postgres
    end
    POS->>API: POST /shifts { note? } → 201 Shift (or 409 SHIFT_ALREADY_OPEN)
    POS->>API: GET /shifts/current → 200 CurrentShift (or 409 NO_OPEN_SHIFT)
    POS->>API: POST / DELETE /shifts/current/payments/:id/check → 200 HandConfirmedItem
    POS->>API: POST /shifts/current/restock-checklist { itemIds }
    API->>STK: requestRestock({ itemIds, note }) → { requested, alreadyRequested }
    POS->>API: POST /shifts/current/close
    Note over API,DB: one transaction
    API->>DB: totals by confirmed_via for paid_at in [windowStart, now) + VisitService.listLive().length → shift snapshot columns (incl. open_tab_count)
    API->>DB: shift.closed_by / closed_at
    API->>DB: check out staff still checked in (planned: staff-schedule R8)
    API-->>POS: 200 ShiftDetail { shift, summary, handConfirmed, openTabCount }
    BO->>API: GET /shifts?from&to · GET /shifts/:id · POST /shifts/:id/review { note? } → 200 Shift
```

Transaction boundary: steps 7–9 (close) and step 5 (open-shift lock + restock request). A payment completing after `closed_at` falls into the next shift. Failure: close fails → shift stays open, nothing snapshotted.

## Contracts (approved — P1–P3 rev 2, Field, in session, 2026-12-09; synced to BRIEF-117, 128, 130, 133)

- **P1 schema** (`1764200000000-ShiftCore.ts`, `1764400000000-ShiftOpenTabCount.ts`, `docs/schema.sql:742-778`; `trg_<table>_updated_at` on mutable tables, DR-023):
  - `shift (id, business_date, opened_by, opened_at, closed_by NULL, closed_at NULL, total_transfer_verified NUMERIC(12,2) NULL, total_transfer_manual NUMERIC(12,2) NULL, total_cash NUMERIC(12,2) NULL, manual_count INT NULL, manual_unchecked INT NULL, open_tab_count INT NULL, reviewed_by NULL, reviewed_at NULL, note NULL, audit columns)` + `idx_shift_business_date (business_date)` + `uq_shift_one_open ON shift ((TRUE)) WHERE closed_at IS NULL` (I-1) + `trg_shift_updated_at`. Totals are the snapshot at close (I-2). Dropped from the schema file: `opening_float`, `counted_cash`, `expected_cash`.
  - `shift.open_tab_count` — live visits counted inside the close transaction, written once, never updated; NULL while open or for a shift closed before the column (DR-065 Approved A, Field, 2026-12-13 — BRIEF-133). `ShiftDetail` (top level) and `ShiftListItem` (flat) carry `openTabCount: number | null`.
  - `shift_payment_check (id, shift_id, payment_id, checked_by, checked_at, note NULL, deleted_at NULL, deleted_by NULL, audit columns)` + `uq_shift_payment_check_live ON (shift_id, payment_id) WHERE deleted_at IS NULL` + `trg_shift_payment_check_updated_at` — ticks for hand-confirmed transfers; un-tick = soft delete + `audit_log` `UPDATE` row (DR-059).
  - `venue.shift_close_enabled BOOLEAN NOT NULL DEFAULT FALSE` (migrated in `VenueAndMenu`, DR-014 #7; read-only on `GET /venue` as `shiftCloseEnabled`, BRIEF-130).
  - No change to `payment` (S4). No `shift_cash_entry` (S5).
- **P2 endpoints** (9 routes, all `@RequirePermissions('shift:manage')`; `POST /shifts` → 201, all others → 200):
  - `POST /shifts` `{ note?: string (1–500) }` → `201 Shift`
  - `GET /shifts/current` → `200 CurrentShift` (`{ shift, summary, handConfirmed, openTabs }`) · `409 NO_OPEN_SHIFT` when none open
  - `POST /shifts/current/payments/:paymentId/check` `{ note?: string (1–500) }` → `200 HandConfirmedItem` (repeat keeps first tick)
  - `DELETE /shifts/current/payments/:paymentId/check` → `200 HandConfirmedItem` (`checked: null`; repeat-safe soft delete + `audit_log` — PS3, DR-059)
  - `POST /shifts/current/restock-checklist` `{ itemIds: Uuid[] (1–200, unique) }` → `200 RestockChecklistResult` (`{ requested, alreadyRequested }`)
  - `POST /shifts/current/close` (no body) → `200 ShiftDetail` (`{ shift, summary, handConfirmed, openTabCount }`)
  - `POST /shifts/:id/review` `{ note?: string (1–500) }` → `200 Shift` (first review wins; repeat = 200 unchanged)
  - `GET /shifts?from=YYYY-MM-DD&to=YYYY-MM-DD` (both required, `from <= to`, inclusive span ≤ 92 days, `LIMIT 500`, newest first) → `200 ShiftList` (`{ items: ShiftListItem[] }`, open + closed)
  - `GET /shifts/:id` → `200 ShiftDetail` (snapshot for closed, live for open)
  - Errors: `SHIFT_ALREADY_OPEN 409` (with `data.details: { shiftId, openedByName, openedAt }`) · `NO_OPEN_SHIFT 409` · `SHIFT_NOT_CLOSED 409` · `CONFLICT 409` (double-open race fallback) · `NOT_FOUND 404` (non-UUID, unknown shift, payment outside shift list, unknown/archived inventory item) · `VALIDATION_ERROR 400` · `FORBIDDEN 403`
- **P3 permission:** `shift:manage` (Owner `…0a0001`, Manager `…0a0002`; catalog `กะ` / `จัดการกะ`) — one code; the checklist step runs on the manager's POS screen during close. `shift:cash` dropped with the drawer. `GET /inventory/items` allows `@RequireAnyPermission('inventory:manage', 'inventory:open_container', 'shift:manage')` with cost fields restricted to `inventory:manage` (DR-048 A1, BRIEF-128 P-5).
- **Stock port used:** `RestockRequestService.requestRestock({ itemIds, note })` → `Promise<{ requested: string[]; alreadyRequested: string[] }>` (owned by `inventory`; joins caller's tx, locks active items `ORDER BY id FOR KEY SHARE`, skips items with open requests; `created_by` comes from `AuditSubscriber`, so no `staffId` — Field, in session, 2026-12-12, BRIEF-128 P-3).

### Contract additions — CD-19 spec answers (Field, in session, 2026-12-10; synced to built schemas)
- Shift label = open time + business date ("กะ 18:00 · 9 ธ.ค."); no name / type column (PS1).
- Hand-confirmed item in `GET /shifts/current` and `GET /shifts/:id` (`HandConfirmedItemSchema`, `shift.ts:42-59`): `{ paymentId, tableLabel, amount, confirmedByName: string | null, confirmedAt, reason: string | null, note: string | null, checked: { byName, at, note } | null }` (PS2).
- `DELETE /shifts/current/payments/:paymentId/check` — un-tick while the shift is open (PS3, DR-059).
- `shift:manage` holders read `GET /inventory/items` (POS fetches once and filters `low`/`out` + search client-side — BRIEF-130 P-3); `requestRestock` skips items with an open request and returns them as `alreadyRequested` (PS4). Checklist rows start unticked (PS7).
- `POST /shifts` `{ note? }`, `POST .../check` `{ note? }`, `POST /shifts/:id/review` `{ note? }` (all trimmed 1–500); repeat review = 200 `Shift`, no change; first review `note` replaces `shift.note` (PS5, BRIEF-117 P-8 / Rev 3).
- `GET /shifts/current` adds `staffStillIn[]` (`name`, `checkedInAt`) when staff-schedule is on, omitted otherwise — *(not yet built; ships with `staff-schedule`)* (PS6).
- Owner sees the closed summary in the back office on a phone; no push at close (PS8).
- Surfaces: POS = open + close only (`/pos/shift`); summary · history · review live in the back office (`/pos/reports/shifts`, `/[id]`, reviewer R1). `SHIFT_NOT_CLOSED` stays an API error; no frame drawn (R2).

## Code map

| File | Owns |
|---|---|
| `modules/shift/shift.module.ts` | module wiring (imports `IamModule`, `PaymentModule`, `VenueModule`, `InventoryModule`) — built BRIEF-117, extended BRIEF-128 |
| `modules/shift/domain/shift.types.ts` · `shift.errors.ts` · `ports/shift.repository.port.ts` | domain types, typed shift errors, repository port — built BRIEF-117 |
| `modules/shift/application/shift.service.ts` · `shift-presenter.ts` · `shift.types.ts` | open (I-1, 409 details after rollback), close (snapshot I-2 + `open_tab_count` DR-065), review (first wins), response presenter — built BRIEF-117, extended BRIEF-133 |
| `modules/shift/application/shift-check.service.ts` | tick / un-tick under the open-row lock; un-tick = soft delete + `audit_log` row via `AuditLogService.record` (DR-059) — built BRIEF-117 |
| `modules/shift/application/shift-restock.service.ts` | restock checklist: lock the open shift, PS1 note, `requestRestock` (inventory port), log after commit — built BRIEF-128 |
| `modules/shift/application/shift-read.service.ts` | `GET /shifts/current`, `/shifts/:id`, `/shifts` — live for open, snapshot for closed — built BRIEF-117, extended BRIEF-133 |
| `modules/shift/application/shift-summary.query.ts` · `shift-money.ts` | window → buckets by `confirmed_via` (satang math) + hand-confirmed list (reads `payment` only through `PaymentWindowQuery`) — built BRIEF-117 |
| `modules/shift/infrastructure/persistence/{shift,shift-payment-check}.entity.ts` · `shift.typeorm-repository.ts` · `shift-row.mapper.ts` · `shift.sql.ts` | entities, `window_start` in SQL (contiguous windows), `FOR UPDATE` locks, `LIMIT 500`, 23505 → typed errors — built BRIEF-117, extended BRIEF-133 |
| `modules/shift/infrastructure/http/shifts.controller.ts` · `shifts.openapi.ts` | the 9 routes, `shift:manage` each + OpenAPI decorators (8 built BRIEF-117 · `POST current/restock-checklist` built BRIEF-128) |
| `modules/inventory/application/restock-request.service.ts` · `domain/restock-request.types.ts` · `domain/ports/restock-request.repository.port.ts` · `infrastructure/persistence/restock-request.typeorm-repository.ts` · `infrastructure/http/stock-items.controller.ts` | stock port `requestRestock({ itemIds, note })` (`FOR KEY SHARE`, `alreadyRequested`) + `shift:manage` read on `GET /inventory/items` — built BRIEF-128 |
| `modules/payment/application/payment-window.query.ts` · `domain/ports/payment.repository.port.ts` · `infrastructure/persistence/payment.typeorm-repository.ts` | `findPaidBetween` — payments with `paid_at` in a window, any status (exported by `PaymentModule`) — built BRIEF-117 |
| `modules/venue/application/visit.service.ts` (`listLive`) · `domain/visit.{types,repository}.ts` · `infrastructure/persistence/visit.typeorm-repository.ts` | live visits for close warning & `shift.open_tab_count` snapshot (DR-065) — built BRIEF-117, extended BRIEF-133 |
| `modules/venue/application/venue-settings.service.ts` · `domain/venue.types.ts` · `infrastructure/persistence/venue.typeorm-repository.ts` · `cli/seed-venue.ts` | `venue.shift_close_enabled` exposed read-only on `GET /venue`; `seed:venue` turns it on — built BRIEF-130 |
| `common/filters/http-exception/http-exception.types.ts` · `common/persistence/row-values.ts` (`readOptionalInt`) · `scripts/create-openapi-document.ts` · `docs/api/openapi.json` | `ShiftAlreadyOpenData`, nullable int reader (DR-065), OpenAPI wiring — built BRIEF-117, 128, 130, 133 |
| `migrations/1764200000000-ShiftCore.ts` · `migrations/1764400000000-ShiftOpenTabCount.ts` | `shift`, `shift_payment_check` (DR-059), indexes, triggers, `shift:manage` seed (BRIEF-117) · `shift.open_tab_count` (DR-065, BRIEF-133) |
| `contracts/src/schemas/shift.ts` · `menu.ts` (`shiftCloseEnabled`) · `errors.ts` · `api-error.ts` · `permissions.ts` · `iam-admin.ts` | shift DTOs, error codes, `ShiftAlreadyOpenDataSchema`, `shift:manage` permission & catalog — built BRIEF-117, extended BRIEF-128, 130, 133 |
| `app/frontend/src/app/pos/shift/**` | open dialog / sheet + close stepper ①–④ (`_lib/steps.ts` position-based step states, ④ / confirm lines) — built BRIEF-130, S③ links wired BRIEF-133 |
| `app/frontend/src/lib/api/shifts.ts` · `mocks/shift.ts` · `mocks/shift-fixture.ts` · `mocks/handlers.ts` · `mocks/permissions.ts` (`reports_reader`) | shift API client (`["shift", "current"]`, `["shift", "list", from, to]`, `["shift", "detail", id]`) and MSW mocks — built BRIEF-130, extended BRIEF-133 |
| `app/frontend/src/app/pos/reports/shifts/**` · `app/pos/reports/page.tsx` · `app/pos/reports/_components/ShiftHistoryLink.tsx` · `components/ui/LoadError.tsx` | รายงาน › ประวัติกะ: history (7 / 30 / 90 วัน, chips, closed-only), closed summary, review dialog / sheet; `pos-routes.ts` `/pos/reports/shifts` → `shift:manage` — built BRIEF-133 |
| `app/frontend/src/app/pos/_components/PosRail.tsx` · `lib/permissions/pos-routes.ts` | rail กะ: `shift:manage` and `GET /venue` `shiftCloseEnabled` (read only by a `shift:manage` holder) — built BRIEF-130 |

Packages: none.

## Rules

- A closed shift's totals and `open_tab_count` are a snapshot; later payment or visit changes never alter it (I-2, DR-065).
- Shift never writes `payment`; it reads through `PaymentWindowQuery`.
- A tick is never erased: un-tick sets `deleted_at` / `deleted_by` and writes one `audit_log` `UPDATE` row via `AuditLogService.record` (not `AuditSubscriber`); at most one live tick per (shift, payment); a re-tick is a new row (DR-059).

**Invariant enforcement**

| I | Enforced by |
|---|---|
| I-1 | partial unique index `uq_shift_one_open` on `shift ((TRUE)) WHERE closed_at IS NULL` + `SHIFT_ALREADY_OPEN` — enforced by `app/backend/test/shift.e2e-spec.ts` (AC 2: sequential + 3× concurrent open race) & `shift.service.spec.ts` (`INV-14`) |
| I-2 | snapshot columns (`total_transfer_*`, `total_cash`, `manual_*`, `open_tab_count`) written once in `ShiftService.closeLocked`; no endpoint updates them — enforced by `app/backend/test/shift.e2e-spec.ts` (AC 8, 9, 11) & `shift-open-tab-count.e2e-spec.ts` (AC 2–3) (`INV-15`) |

## Observability

Structured logs (ids, amounts, and counts only — never free-text notes; no staff ranking views):
- `shift.opened` (`shiftId`) — info, after commit (`shift.service.ts`)
- `shift.closed` (`shiftId`, `verified`, `manual`, `cash`, `manualUnchecked`) — info, after commit (`shift.service.ts`)
- `shift.unclassified_payment` (`paymentId`) — warn, after commit when a completed payment in the window has `confirmed_via IS NULL` (`shift.service.ts`)
- `shift.snapshot_drift` (`shiftId`) — warn, on `GET /shifts/:id` if the closed manual list length differs from `manual_count` (`shift-read.service.ts`)
- `shift.restock_requested` (`shiftId`, `requested`, `alreadyRequested`) — info, after commit (`shift-restock.service.ts`)

## Open questions (proposals to approve)

| # | Proposal | Recommended | Blocks |
|---|---|---|---|
| P1 | Schema above (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P2 | Endpoints above (rev 2) | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| P3 | Permission `shift:manage` only | approve | **Approved** (rev 2) — Field, in session, 2026-12-09 |
| Q | Keep `venue.shift_close_enabled` (DR-014 #7 optional per venue) | keep — default off | **Decided:** keep, default off — Field, in session, 2026-12-09 |

## Slices (approved — Field, in session, 2026-12-11)

One flow + one surface each; S① carries the shared spec to `main`. Owner = KJ (POS + back office). **R8 / PS6 (check out staff still in at close, `staffStillIn[]`) ship with the `staff-schedule` check-in slice, not here** — shift close works without `staff-schedule` (Field, in session, 2026-12-11). The settings toggle for `venue.shift_close_enabled` belongs to back-office settings (PG1).

| # | Slice | Surface | Hard flag | Read list seeds | Depends on |
|---|---|---|---|---|---|
| S① ✓ built (BRIEF-117) | Open → check → close → review: P1 migration (`shift`, `shift_payment_check`, I-1 partial unique index — new tables only; `venue.shift_close_enabled` already migrated), P3 permission seed, `POST /shifts`, `GET /shifts/current` (summary by method + open tabs + hand-confirmed list PS2), check / un-check (PS3, DR-059), close (snapshot I-2), review (PS5), `GET /shifts` / `:id`, payment-module port `PaymentWindowQuery`, `contracts/shift.ts` | backend + contracts | `concurrency/tx`, `money` (owner-accepted oversize) | R1–R6 · Flow 1–4, 6 · Decisions S1 S2 S4 · P1 · P2 (except restock-checklist) · PS1 PS2 PS3 PS5 PS8 · I-1 I-2 · flow steps 6–8 + transaction boundary | — |
| S② ✓ built (BRIEF-128) | Low-stock checklist: `POST /shifts/current/restock-checklist`, stock port `requestRestock` (`alreadyRequested`, PS4), `shift:manage` read of `GET /inventory/items` | backend | `concurrency/tx`, `auth` (owner-accepted oversize) | R7 · Flow 5 · Decision S6 · PS4 PS7 · stock design Code map row `restock-request.service.ts` | S① · BRIEF-087 merged (inventory module overlap) |
| S③ ✓ built (BRIEF-130) | Web POS: open shift + close stepper ①–④ + read-only `shiftCloseEnabled` on `GET /venue` | backend + web | none (UI `screens`) | boards `open · POS`, `close · POS stepper`, `close (ต่อ)`, `journey-1`, `phone · 390` ① ② ④ + confirm sheet | S① S② |
| S④ ✓ built (BRIEF-133) | Web back office: closed summary + review + history (phone first); the close stores the carried-over table count (DR-065) | backend + web | `migration` (existing rows), `concurrency/tx` (DR-065; owner-accepted oversize) | boards `closed · หลังร้าน`, `journey-2`, `phone · 390` closed summary / history · PS8 | S① · S③ |

## Not applicable

Cash drawer (dropped) · multi-drawer · backfill.
