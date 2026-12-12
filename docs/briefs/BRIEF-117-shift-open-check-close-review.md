# BRIEF-117 — Shift open → check → close → review (shift-cash-close slice S①)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: shift-cash-close` → [requirements](../features/shift-cash-close/requirements.md) · [design](../features/shift-cash-close/design.md) *Slices* S① |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | payments core — merged · stock ① (BRIEF-085) — merged (`9d11837`) · DR-059 — Approved A (Field, 2026-12-12) · **Unblocks** S② (restock checklist), S③ (POS open + close), S④ (back-office summary + review) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | concurrency/tx (hard: I-1 one open shift, I-2 close snapshot, tick × close race) · money (hard: shift totals by confirmation method) · migration — new tables only (not hard) — **owner-accepted oversize** (Field, in session, 2026-12-12) |

## 1. Goal
A manager opens one shift. The shift's money shows split three ways: verified transfers, hand-confirmed transfers and cash. The manager ticks each hand-confirmed transfer as checked, then closes the shift, which freezes the totals. The owner reviews the closed shift and browses past shifts. Requirements: R1–R6 (R5 without the checklist step) · I-1 · I-2 · PS1 PS2 PS3 PS5 PS8.

## 2. Scope
**In:**
- Migration of `shift` + `shift_payment_check` (new tables only), with the I-1 unique index and the `shift:manage` permission seed.
- Routes: `POST /shifts` · `GET /shifts/current` · `POST|DELETE /shifts/current/payments/:paymentId/check` · `POST /shifts/current/close` · `POST /shifts/:id/review` · `GET /shifts` · `GET /shifts/:id`.
- A payment-module read of payments in a time window.
- A venue-module read of live visits.
- `@bar/contracts` `shift.ts`.

**Out:**
- `POST /shifts/current/restock-checklist` + `requestRestock` (PS4, PS7) → S②.
- `staffStillIn[]` and the check-out at close (R8, PS6) → staff-schedule H③.
- Screens → S③ (POS) and S④ (back office).
- `venue.shift_close_enabled` gating (P-10).
- The open-tab count on a closed shift (ui.md PG3) → S④.
- ERD tags + `CLAUDE.md` / `AGENTS.md` table counts (`shift`, `shift_payment_check` → built) → Cowork docs branch after merge.
- Revisiting deposit parts in a shift (P-6) → `docs/BACKLOG.md`.

## 3. Acceptance Criteria
All routes need `shift:manage`. Amounts are strings with 2 decimals; times are ISO strings. "Window" = P-3.

| AC | When | Then |
|---|---|---|
| 1 | Manager `POST /api/shifts {note:'กะดึก'}`, no shift ever, Clock 2026-12-09 18:00 Bangkok | 201 `Shift` (P-1): `status 'open'`, `businessDate '2026-12-09'`, `openedAt` = `windowStart` = Clock now, `openedByName` = the manager, `note 'กะดึก'`, `closedAt null`. One `shift` row, `created_by` = the manager. |
| 2 | `POST /api/shifts` while a shift is open · two `POST /api/shifts` at once, none open (3× on a clean table) | 409 `SHIFT_ALREADY_OPEN`, `details { shiftId, openedByName, openedAt }` of the open shift, nothing written · sorted statuses `[201, 409]`, exactly one open row, the 409 carries `details` |
| 3 | `GET /api/shifts/current` · `POST` check · `DELETE` check · close — no open shift | 409 `NO_OPEN_SHIFT` on each |
| 4 | `GET /api/shifts/current` at Clock 22:30. Shift opened 18:00 (first ever). Completed payments by `paid_at`: 17:59 cash 100.00 · 18:00 `slip_verify` 1000.00 · 19:00 `slip_verify` 200.00 · 20:00 `manual` 600.00 (`status_reason 'direct_transfer'`, `updated_by` = staff ต้น) · 21:00 method promptpay confirmed `cash` 300.00 · 21:30 cash 50.00 · created 17:00, completed 22:00 cash 70.00. Also one `pending` and one `cancelled` at 19:30. | 200 `summary { transferVerified '1200.00', transferManual '600.00', cash '420.00', total '2220.00', manualCount 1, manualUnchecked 1 }`. 17:59 is before the window. 18:00 is in. Pending and cancelled rows are out. The 17:00→22:00 row counts (by `paid_at`). The promptpay row confirmed `cash` counts as cash (P-3). |
| 5 | Same `GET` | `handConfirmed` = one item `{ paymentId, tableLabel, amount '600.00', confirmedByName 'ต้น', confirmedAt '…20:00…', reason 'direct_transfer', note null, checked null }`. `openTabs` = every live visit `{ visitId, tableLabel, openedAt }` ordered by `openedAt`; a closed visit is not listed. |
| 6 | `POST …/payments/:id/check {note:'ตรวจกับแอปธนาคาร'}` on the AC 5 payment · the same again · on a payment not in this shift's hand-confirmed list (a `slip_verify` one · the 17:59 one · an unknown uuid · `not-a-uuid`) | 200 item with `checked { byName, at, note }`; the next `GET` shows `manualUnchecked 0` · 200, same `checked` (first tick kept, one live row) · 404 `NOT_FOUND` on each, nothing written |
| 7 | `DELETE …/payments/:id/check` on the ticked payment · again (not ticked) · on a payment not in the list · unknown uuid | 200 item with `checked null`; the row stays with `deleted_at` / `deleted_by` set and one `audit_log` `UPDATE` row (DR-059) · 200 same, nothing written · 404 `NOT_FOUND` · 404 `NOT_FOUND`. Then tick again → 200, a **new** live row; the deleted row is unchanged (2 rows for that payment, 1 live). |
| 8 | Add a second `manual` 600.00 at 23:00. AC 5 payment ticked. `POST /api/shifts/current/close` at Clock 02:10 | 200 `ShiftDetail` (P-1): `status 'closed'`, `closedAt` 02:10, `closedByName`, `summary { transferVerified '1200.00', transferManual '1200.00', cash '420.00', total '2820.00', manualCount 2, manualUnchecked 1 }`, `handConfirmed` = both, one `checked`. Row: `total_transfer_verified 1200.00`, `total_transfer_manual 1200.00`, `total_cash 420.00`, `manual_count 2`, `manual_unchecked 1`, `closed_by`, `closed_at`. Log `shift.closed` with ids and amounts only. |
| 9 | I-2, right after AC 8 (no shift open): `UPDATE payment SET status = 'refunded'` on the 19:00 row (test-only state — no app path sets it on `payment`) · `GET /api/shifts/:id` · `POST …/check` on the 23:00 payment | same `summary` and the same `handConfirmed` items as AC 8 · 409 `NO_OPEN_SHIFT` |
| 10 | Contiguous window (P-3): after AC 9, a cash 80.00 payment completes at 02:15 · Manager opens at Clock 02:20 · `GET /api/shifts/current` at 02:30 · `GET /api/shifts/:id` of the AC 8 shift | new `Shift.windowStart` = 02:10 (the AC 8 `closedAt`), `openedAt` 02:20; its `summary.cash '80.00'`, `total '80.00'` · the AC 8 shift unchanged |
| 11 | Races, each 3× on fresh shifts: two closes at once · two ticks at once on one payment · `POST` check and close at once on an unticked manual payment · two reviews at once on a closed shift | sorted `[200, 409 NO_OPEN_SHIFT]`, totals written once · both 200, one live row · either the tick lands first and `manual_unchecked` counts it as checked, or the check gets 409 `NO_OPEN_SHIFT`; always `manual_unchecked` = `manual_count` − live tick rows of that shift · both 200, one reviewer stored |
| 12 | Owner `POST /api/shifts/:id/review {note:'ok'}` on a closed shift · again by the manager `{note:'x'}` · on the open shift · unknown uuid · `not-a-uuid` | 200 `reviewedByName` = owner, `reviewedAt`, `note 'ok'` · 200 unchanged (first review kept) · 409 `SHIFT_NOT_CLOSED` · 404 `NOT_FOUND` · 404 `NOT_FOUND` |
| 13 | `GET /api/shifts?from=2026-12-01&to=2026-12-31` · `from` after `to` · missing `to` · range over 92 days · `GET /api/shifts/:id` unknown | 200 `{ items }` newest `openedAt` first, each `Shift` + `summary` (an open shift: live summary) · 400 `VALIDATION_ERROR` ×3 · 404 `NOT_FOUND` |
| 14 | Staff (no `shift:manage`) on each of the 8 routes · Manager and Owner | 403 · allowed (P-2 seed) |
| 15 | Booking deposits (P-6), checkout inside an open shift: a deposit recorded `{method:'promptpay'}` (`confirmed_via 'manual'`) 600.00 on a bill of 450.00 (whole part, change 150.00 in `payment_refund`) · a cash deposit 600.00 on a bill of 2450.00 paid in cash (held part 600.00 + rest 1850.00) | first: `transferManual` +450.00 and one `handConfirmed` item with `amount '450.00'`, `confirmedByName` = the checkout cashier, `reason null`; the refund changes nothing · second: `cash` +2450.00 (600.00 + 1850.00). The `reservation_payment` rows add nothing. |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/shift.ts` (new, + `shift.test.ts`) | P-1 schemas, `ShiftAlreadyOpenDataSchema` |
| `app/packages/contracts/src/schemas/errors.ts` | `SHIFT_ALREADY_OPEN`, `NO_OPEN_SHIFT`, `SHIFT_NOT_CLOSED` |
| `app/packages/contracts/src/schemas/api-error.ts` | `ApiErrorDataSchema` gains the `SHIFT_ALREADY_OPEN` data member (+ comment block `:10-15`) |
| `app/packages/contracts/src/schemas/permissions.ts` · `permissions.test.ts` · `iam-admin.ts` | `shift:manage` · length 27 → 28 · catalog row label `จัดการกะ` |
| `app/packages/contracts/src/index.ts` | export `shift.ts` |
| `app/backend/src/common/filters/http-exception/http-exception.types.ts` | `ErrorData` union gains the shift-open member |
| `app/backend/src/providers/database/migrations/1764200000000-ShiftCore.ts` (new) · `migrations.ts` | P-2 |
| `app/backend/test/staff-session.ts` | `clearStaffAndVenue`: `DELETE FROM shift_payment_check`, `DELETE FROM shift` before `payment` and `staff_user` (Step 2 — precedent `42443e8`, `0e48d48`) |
| `app/backend/src/modules/payment/domain/ports/payment.repository.port.ts` · `domain/payment.types.ts` · `infrastructure/persistence/payment.typeorm-repository.ts` | `findPaidBetween(from, toExclusive)` (P-4) |
| `app/backend/src/modules/payment/application/payment-window.query.ts` (new, + spec) · `payment.module.ts` | the exported read for shift (P-4) |
| `app/backend/src/modules/payment/application/payment.service.spec.ts` · `deposit-checkout.spec.ts` | `MemoryPayments` fakes gain `findPaidBetween` |
| `app/backend/src/modules/venue/domain/visit.repository.ts` · `infrastructure/persistence/visit.typeorm-repository.ts` · `application/visit.service.ts` (+ `visit.service.spec.ts` fake) | `listLive()` (P-7) |
| `app/backend/src/modules/shift/shift.module.ts` (new) · `app.module.ts` | imports `PaymentModule`, `VenueModule`, `IamModule`; provides `{ provide: Clock, useClass: SystemClock }` and `AuditLogService` (as `venue.module.ts:49`) |
| `app/backend/src/modules/shift/domain/shift.types.ts` · `shift.errors.ts` · `ports/shift.repository.port.ts` (`abstract class IShiftRepository`, NEST-02) (new) | records, errors, port |
| `app/backend/src/modules/shift/infrastructure/persistence/shift.entity.ts` (extends `BaseEntity`) · `shift-payment-check.entity.ts` (extends `BaseEntity` + `deletedAt` / `deletedBy` — DR-059 A, the `venue-photo.entity.ts` pattern) · `shift.typeorm-repository.ts` (new) | persistence, row locks, 23505 mapping (P-5) |
| `app/backend/src/modules/shift/application/shift.service.ts` (new, + spec) | open, check / un-check, close (snapshot), review, reads |
| `app/backend/src/modules/shift/application/shift-summary.query.ts` (new, + spec) | window → buckets, hand-confirmed list (P-3) |
| `app/backend/src/modules/shift/infrastructure/http/shifts.controller.ts` (new) | 8 routes, `@RequirePermissions('shift:manage')` each; `GET current` declared before `GET :id`; `@HttpCode(200)` on check, close, review; `requireUuid` on `:id` / `:paymentId` |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | controller import + `ShiftService` stub; regenerate and commit |
| `app/backend/test/shift.e2e-spec.ts` (new) | AC 1–15 |
| `docs/schema.sql` · `docs/erd.html` | DR-059 A hunk on `shift_payment_check` (§9 unlock) · regenerate with `python3 scripts/schema/gen_erd.py` |
| `docs/features/shift-cash-close/design.md` | last step: *Slices* S① marked built + *Code map* rows only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/shift-cash-close/requirements.md` | Flow 1–4, 6 · R1–R6 · Invariants I-1 I-2 | outcomes |
| `docs/features/shift-cash-close/design.md` | *Decisions* rows S1 S2 S4 + booking-deposit row · *Flow* steps 6–8 + transaction boundary · *Contracts* P1, P2 (not restock-checklist), P3 · *Contract additions* PS1 PS2 PS3 PS5 PS8 · *Rules* · *Invariant enforcement* · *Observability* · *Slices* S① | contract |
| `docs/features/shift-cash-close/ui.md` | *Action table* rows open, load current, tick, close, history, closed summary, review · *Messages & strings* "Errors" line | error copy |
| `docs/schema.sql` | `shift` `:742-761` · `shift_payment_check` `:764-771` · `idx_shift_business_date` `:1257` · `uq_shift_one_open` `:1301` · `trg_shift_updated_at` `:1369` | the migration copies these exactly |
| `app/backend/src/providers/database/migrations/1763900000000-PurchasingCore.ts` | permission seed `:11-22`, down `:153-158` | P-2 pattern |
| `app/backend/src/modules/payment/infrastructure/persistence/payment.typeorm-repository.ts` | `TODAY_PAYMENTS` `:48-68`, `findToday` `:150-154`, 23505 mapping `:107-111` | P-4, P-5 patterns |
| `app/backend/src/modules/payment/application/present-payment.ts` · `deposit-checkout.ts` | `completedRecord` `:107-117` · whole part `:143-161`, held part `:183-196` | P-3, P-6 |
| `app/backend/test/reports.e2e-spec.ts` · `checkout-deposit.e2e-spec.ts` | `bkk()` `:17-19`, `Clock` override `:30-33`, payment insert `:295-304` · `arrivedWithDeposit` `:619`, `openSeat` `:659`, `placeBeer` `:664` | e2e fixtures |
| `docs/rules/backend.md` | NEST-02 · NEST-18 · NEST-45 · NEST-50 · NEST-52 · NEST-53 · NEST-55 · NEST-71 | rules |
| `docs/rules/audit.md` | §3 TX-1…TX-6 · SEC-1 SEC-2 SEC-4 SEC-5 | flag checklists |

## 5. Gates
**Setup** (fresh worktree, zsh-safe):
```bash
[ -f app/backend/.env ] || cp app/backend/.env.example app/backend/.env
pnpm install
pnpm --filter @bar/contracts build
docker compose -f infra/docker-compose.yml up -d postgres
```
**Gates:**
```bash
pnpm --filter @bar/contracts lint
pnpm --filter @bar/contracts typecheck
pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint
pnpm --filter @bar/backend typecheck
pnpm --filter @bar/backend test
docker rm -f redis117 2>/dev/null; docker run -d --rm --name redis117 -p 6417:6379 redis:7-alpine
REDIS_URL=redis://127.0.0.1:6417 PGDATABASE_TEST=bar_test_brief117 pnpm --filter @bar/backend test:e2e
docker stop redis117
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck
pnpm --filter @bar/mobile typecheck
```
Run e2e alone (no other gate in parallel). Record an e2e baseline on the untouched worktree before Step 0. `openapi:check` diffs against HEAD — run it after the Step 5 commit.

## 6. Acceptance test plan  *(e2e)*
At Step 0 the executor writes `app/backend/test/shift.e2e-spec.ts`, runs it red, and commits **only that file** as `test(BRIEF-117): acceptance (red)`.

Setup:
- Mirror `test/reports.e2e-spec.ts`: `bkk()` (`:17-19`) and the `Clock` override (`:30-33`), but **settable** — a local `class TestClock extends Clock` with `set(date)`.
- Sessions: Owner, Manager and Staff through `insertStaff` / `staffSession` (`test/staff-session.ts`; groups `เจ้าของ`, `ผู้จัดการ`, `พนักงาน`), plus one extra staff "ต้น" as a confirmer. `seedVenue`.
- Payment rows: inserted at fixed Bangkok times on visits of seeded seats, using the `reports.e2e-spec.ts:295-304` shape **plus** `updated_by`, `status_reason`, `status_note` and `created_at`.
- AC 15: copy `arrivedWithDeposit`, `openSeat` and `placeBeer` locally from `checkout-deposit.e2e-spec.ts` (they are not shared), with booking dates built from the test Clock and the Clock set inside the shift.
- Races: `Promise.all` + sorted statuses.
- Order in the file: AC 1–8, then 9, then 10 (AC 9 needs no shift open).

| AC | Given | When | Then |
|---|---|---|---|
| 1 | empty shift table, Clock 2026-12-09 18:00 | Manager open with note | AC 1 body + row |
| 2 | open shift · empty table | open · 2 opens at once (3×) | AC 2 |
| 3 | no open shift | GET current, POST check, DELETE check, close | 409 ×4 |
| 4–5 | AC 4 rows, two live visits + one closed, Clock 22:30 | GET current | AC 4 summary · AC 5 items |
| 6–7 | AC 4 state | tick / repeat / 4 wrong targets · un-tick / repeat / 2 wrong targets · re-tick | AC 6 · AC 7; `shift_payment_check` live / deleted row counts, `audit_log` row |
| 8 | AC 4 + 23:00 manual, one ticked, Clock 02:10 | close | AC 8 body + `shift` row columns |
| 9 | right after AC 8 | SQL refund on 19:00 row; GET `:id`; check | AC 9 |
| 10 | after AC 9 | insert 02:15 payment; Clock 02:20 open; Clock 02:30 GET current; GET `:id` | AC 10 |
| 11 | fresh shifts | the three race pairs, 3× each | AC 11 |
| 12 | closed + open shift | review ×2, review open, unknown, non-uuid | AC 12 |
| 13 | 3 closed + 1 open shift across Dec | list, bad ranges, unknown id | AC 13 |
| 14 | Staff, Manager, Owner sessions | each route | AC 14 |
| 15 | two bookings with deposits, shift open | checkout inside the shift; GET current | AC 15 |

Cases already true before the build: none (no `shift` routes exist).

## 7. Run proof  *(runproof)*
Own DB `bar_brief117`, port 3117. No `seed:staff` needed (`demo-login` provisions users).
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
PGPASSWORD=bar psql -h localhost -U bar -d postgres -c 'CREATE DATABASE bar_brief117'
(cd app/backend && PGDATABASE=bar_brief117 pnpm migration:run && PGDATABASE=bar_brief117 pnpm seed:venue && PGDATABASE=bar_brief117 pnpm seed:menu)
PGPASSWORD=bar psql -h localhost -U bar -d bar_brief117 -c "UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'"
cd app/backend && PGDATABASE=bar_brief117 PORT=3117 node --env-file=.env dist/main.js > /tmp/api117.log 2>&1 &
echo $! > /tmp/api117.pid; cd -
sleep 15
curl -s localhost:3117/api/health
curl -s -c /tmp/j117 -H 'content-type: application/json' -d '{"role":"manager"}' localhost:3117/api/auth/demo-login
```
Every later call uses `-b /tmp/j117 -H 'content-type: application/json'`.

1. `POST /api/shifts {"note":"run proof"}` → 201.
2. `GET /api/tables` (seat ids) · `GET /api/menu` (the ช้างดราฟต์ variant id).
3. `POST /api/visits {"tableSeatId":"<seat 1>"}` → `data.visit.id`.
4. `POST /api/visits/<visit>/orders {"items":[{"variantId":"<id>","quantity":2}]}`.
5. `POST /api/visits/<visit>/payments {"method":"cash","mode":"merge"}` → completed.
6. Seat 2: same visit + order, then `{"method":"promptpay","mode":"merge"}` → pending → `POST /api/payments/<id>/mark-paid {"via":"manual","reason":"direct_transfer"}`.
7. `GET /api/shifts/current` → cash and manual totals, one hand-confirmed item. Tick it → `manualUnchecked 0`.
8. `POST /api/shifts/current/close` → 200. Then `psql`: `select total_transfer_verified, total_transfer_manual, total_cash, manual_count, manual_unchecked, closed_at from shift`.
9. Owner session (`-c /tmp/o117`, `demo-login {"role":"owner"}`): `POST /api/shifts/<id>/review` → 200 · `GET /api/shifts?from=<today>&to=<today>` → one item.
10. `kill $(cat /tmp/api117.pid)`; port 3117 is free.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files** (DR-059 Approved A, Field, 2026-12-12):
  - `docs/schema.sql` — exactly: `shift_payment_check` (`:764-771`) becomes the DR-059 A table; `uq_shift_payment_check_live` added after `uq_shift_one_open` (`:1301`); `trg_shift_payment_check_updated_at` added after `trg_shift_updated_at` (`:1369`). Nothing else.
  - `docs/erd.html` — regenerated only, by `scripts/schema/gen_erd.py`.
  - `shift` stays as `schema.sql:742-761`, `:1257`, `:1301`, `:1369`.
  - `design.md` *Slices* / *Code map* rows are the executor-allowed edit.
  - `test/staff-session.ts` is a shared helper, not a locked e2e file. Earlier migration briefs edited it the same way.
- **Pre-decided.** Source: Field, in session — design P1–P3 rev 2 (2026-12-09), *Contract additions* (2026-12-10), *Slices* (2026-12-11), BRIEF-117 triage + Dry Run answers (2026-12-12) — unless stated.
  - **P-1 Contracts** (`shift.ts`):
    - `ShiftStatus = 'open' | 'closed'`.
    - `Shift = { id, businessDate (YYYY-MM-DD), windowStart, openedAt, openedByName, closedAt|null, closedByName|null, reviewedAt|null, reviewedByName|null, note|null, status }`.
    - `ShiftSummary = { transferVerified, transferManual, cash, total: Money, manualCount, manualUnchecked: int ≥ 0 }`.
    - `HandConfirmedItem = { paymentId, tableLabel, amount: Money, confirmedByName|null, confirmedAt, reason|null, note|null, checked: { byName, at, note|null } | null }` (PS2).
    - `OpenTab = { visitId, tableLabel, openedAt }`.
    - `CurrentShift = { shift, summary, handConfirmed[], openTabs[] }`.
    - `ShiftDetail = { shift, summary, handConfirmed[] }` — returned by close and by `GET /shifts/:id`.
    - `POST /shifts/:id/review` returns `Shift` (Field, session, 2026-12-12 — Rev 3).
    - `ShiftListItem = Shift & { summary }`; the list is `{ items }`.
    - Bodies `OpenShift`, `CheckPayment`, `ReviewShift` = `{ note?: string trimmed 1–500 }` (PS5).
    - Query `{ from, to }`: both required `YYYY-MM-DD` (`z.iso.date`, the shape of the unexported `BusinessDateSchema` `reports.ts:8` — a local schema in `shift.ts`), `from ≤ to`, span ≤ 92 days (NEST-53).
    - `ShiftAlreadyOpenData = { details: { shiftId, openedByName, openedAt } }`.
  - **P-2 Migration** `1764200000000-ShiftCore.ts`:
    - `shift` exactly as `schema.sql:742-761`, plus `idx_shift_business_date`, `uq_shift_one_open ON shift ((TRUE)) WHERE closed_at IS NULL` (I-1) and `trg_shift_updated_at`.
    - `shift_payment_check` as DR-059 A: `id` PK, `shift_id`, `payment_id`, `checked_by`, `checked_at`, `note`, `deleted_at`, `deleted_by`, audit columns, `uq_shift_payment_check_live (shift_id, payment_id) WHERE deleted_at IS NULL`, `trg_shift_payment_check_updated_at`.
    - Permission `('shift','manage')` granted to the default policies `…0a0001` (Owner) and `…0a0002` (Manager), with the `PurchasingCore.ts:11-22` pattern.
    - `down` drops everything in reverse order.
    - No change to `payment`, `venue` or any existing row.
  - **P-3 Money rule** (design S1 S4 as amended; R2):
    - **Window.** `windowStart` = `closed_at` of the latest shift closed at or before this shift's `opened_at`; if there is none, this shift's `opened_at` (contiguous — Field, Dry Run, 2026-12-12; design S4 row amended). `windowEnd` = `closed_at` for a closed shift, else the `now` of the request.
    - **In the window.** A payment counts when `windowStart ≤ paid_at < windowEnd` and, on an open shift, `status = 'completed'`.
    - **Buckets — by `confirmed_via`, never by `method`:** `slip_verify` / `webhook` → `transferVerified` · `manual` → `transferManual` + the hand-confirmed list · `cash` → `cash`. (A promptpay payment marked paid `via 'cash'` keeps `method 'promptpay'` — `present-payment.ts:107-117`.)
    - **Unclassified.** A completed row with `confirmed_via` NULL goes in no bucket and logs `shift.unclassified_payment paymentId` at warn. No current path writes one; a unit spec covers it.
    - **Arithmetic.** Sums in satang (`common/money.ts` `toSatang` / `fromSatang`). `total` = the three buckets.
    - **Closed shift.** `summary` = the snapshot columns. `handConfirmed` = payments with `confirmed_via = 'manual'` and `paid_at` in the window, **any current status** (I-2).
    - **Why the closed list stays stable.** No app path changes `paid_at`, `confirmed_via` or `updated_by` of a completed payment — every save requires `pending` (`payment.service.ts:259-262`, `deposit-checkout.ts:231-234`). A future path that edits a completed payment needs a DR.
    - **Drift.** A payment committed within milliseconds after the close read, with `paid_at < closed_at`, is outside the snapshot (accepted). `GET /shifts/:id` logs `shift.snapshot_drift shiftId` at warn when the live manual-list count ≠ `manual_count`.
    - **Hand-confirmed fields.** `confirmedByName` = the `payment.updated_by` staff name (on mark-paid, the confirmer); `confirmedAt` = `paid_at`; `reason` / `note` = `status_reason` / `status_note`.
  - **P-4 Payment read** (design *Rules*: shift reads `payment` only through the payment module):
    - `PaymentRepository.findPaidBetween(from, toExclusive)`: raw SQL like `TODAY_PAYMENTS` — rows with `paid_at` in the window, any status, joined to the table label (`COALESCE(ts.label,'')`) and the `updated_by` display name.
    - `PaymentWindowQuery` (payment `application/`) wraps it and is added to `PaymentModule.exports`.
    - Shift never writes `payment`.
  - **P-5 Writes, locks, time** (TX-1 TX-2 TX-3 TX-4):
    - **Time.** `opened_at`, `closed_at`, `checked_at` and `reviewed_at` are set from `Clock.now()` — DB defaults are never relied on. `business_date` = `businessDate(now, (await venues.businessDayRule()).cutoff)` (`common/business-date.ts:19`, as `payment.service.ts:98-100`).
    - **Open.** A private `@Transactional()` insert. The repository maps 23505 on `uq_shift_one_open` to `ShiftAlreadyOpenError` (NEST-52). The public `open()` catches it **after** rollback and loads the open shift in a new statement for `details`. If none is found (it closed in between), it retries the insert once; else 409 with `details`. A pre-check read is allowed but is not the guard.
    - **Check, un-check, close.** Each runs in one `@Transactional()` that first locks the open row: `SELECT … FROM shift WHERE closed_at IS NULL FOR UPDATE`. No row → 409 `NO_OPEN_SHIFT`.
      - Check / un-check: membership is tested against the hand-confirmed list of `[windowStart, now)` under that lock; not a member → 404 `NOT_FOUND`. A repeat tick keeps the live row (check-first under the lock). Un-tick sets `deleted_at = now`, `deleted_by` with `save()` (NEST-50) and writes one `audit_log` `UPDATE` row through `AuditLogService.record` in the same transaction (`AuditSubscriber` only stamps `created_by` / `updated_by` — `audit.subscriber.ts:32-45`; precedent `deposit-checkout.ts` `applyDeposit`); a re-tick inserts a new row. Every tick read filters `deleted_at IS NULL`. A 23505 on `uq_shift_payment_check_live` is mapped, never reused (TX-3).
      - Close: takes one `now`, does **one** `findPaidBetween` read and **one** live-tick read under the lock, and writes the five totals, `manual_count`, `manual_unchecked`, `closed_by` and `closed_at = now` with `save()`.
    - **Review.** Locks the shift by id (`FOR UPDATE`).
    - **Logging and external calls.** Logs are written by the public methods after commit. No external call inside any transaction.
  - **P-6 Booking deposits** (Field, BRIEF-117 triage, option A):
    - A deposit part applied at checkout counts in the shift where checkout happens, bucketed by its own `confirmed_via`.
    - For a hand-confirmed deposit part: `confirmedByName` = the checkout cashier, `confirmedAt` = checkout time, `reason` / `note` null.
    - Amounts: the whole part = the bill (the change sits in `payment_refund` and is neither added nor subtracted); the held part = the full deposit.
    - A refunded or forfeited deposit lands in no shift. No `reservation_payment` read. → BACKLOG row.
  - **P-7 Open tabs.** `VisitRepository.listLive(): { id, seatLabel, openedAt }[]` — `state IN ('open','active','idle')`, one join to `table_seat`, ordered by `opened_at`. Exposed as `VisitService.listLive()` (`VisitService` is already exported, `venue.module.ts:52`). Read at `GET /shifts/current` only; not stored at close.
  - **P-8 Review.** First review wins: a later call returns 200 with the stored reviewer and writes nothing. A `note` on the first review replaces `shift.note`; no `note` → unchanged.
  - **P-9 Logs.** `shift.opened shiftId` · `shift.closed shiftId verified manual cash manualUnchecked` · the two warn lines in P-3. Ids and amounts only, never notes.
  - **P-10 Rule exceptions and scope:**
    - **No Idempotency-Key (NEST-45 exception).** Every write is guarded by state — one open row, the PK, first review wins. A retried close writes nothing and answers 409 `NO_OPEN_SHIFT`; the client reloads `GET /shifts/:id`. A retried open answers 409 with `details`.
    - **Un-tick is a soft delete** (NEST-50, DR-059 A) — no exception.
    - **The API does not read `venue.shift_close_enabled`.** The UI hides the rail (ui.md PG1).

## 10. Dry Run — walk the build steps (before Ready)
**Blockers:** none — DR-059 Approved A (Field, in session, 2026-12-12 18:12).

Walked by a fresh subagent on `origin/main` @ `11ef078` (BR-1…BR-9), and by a second one for BR-10 (concurrency/tx + money). The rows below are closed in Rev 1.

| Step | Touches | Needs → exists? | Would block / guess → resolved by |
|---|---|---|---|
| 0 | `test/shift.e2e-spec.ts` (new) | static Clock `reports.e2e-spec.ts:30-33` · insert shape `:295-304` lacks `updated_by` / `status_reason` · deposit helpers local to `checkout-deposit.e2e-spec.ts:619-664` | settable Clock, fixture columns, Clock at each GET, local helper copies, AC order → §6 · AC 10 contradicting P-3 (live list) → AC 9 keeps only the refund; stability premise in P-3 |
| 1 | contracts | `MoneySchema` `common.ts:6` · `BusinessDateSchema` in `reports.ts` · `permissions.test.ts:5` asserts 27 · `ApiErrorDataSchema` / `ErrorData` unions have no `details` member | length test, both unions → code map |
| 2 | migration + `migrations.ts` + `staff-session.ts` | `schema.sql` lines verified · `PurchasingCore.ts:11-22` uses policy ids `…0a0001` / `…0a0002` · `1764200000000` free | cleanup FK failure in every spec → `staff-session.ts` in Step 2 · revert check database → Step 2 done-when names it |
| 3 | payment read | pattern `payment.typeorm-repository.ts:48-68` · `payment.updated_by` `schema.sql:657` · 2 `MemoryPayments` fakes | fakes → code map + done-when |
| 4 | shift module, `listLive` | `VisitService` exported · `businessDayRule()` exported · `Clock` per module · `@Transactional` + `FOR UPDATE` precedent `order.sql.ts:97` · one class per file (`check-class-files.mjs`) | `listLive` home → code map (3 venue files) · 201 vs 200 → `@HttpCode` · route order, `requireUuid` → code map · 23505 then read (TX-3) → P-5 · one read per close (TX-2) → P-5 · business date helper → P-5 · port naming → `IShiftRepository` |
| 5 | OpenAPI | stub pattern `create-openapi-document.ts` · `openapi:check` diffs HEAD | run after commit → §5 |
| 6 | gates + proof | scripts ✓ · `seed-venue` leaves PromptPay unset → promptpay checkout 409 | PromptPay `UPDATE venue` → §7 · exact calls → §7 |
| 7 | design + handoff | — | *Callers affected* list → Step 7 |

**BR-10 risk (tx + money):**
- TX-1: I-1 index + open-row lock; review race added to AC 11.
- TX-2: one window read + one tick read + one `now` per close (P-5).
- TX-3: 409 `details` read after rollback (P-5).
- TX-4: logs after commit; no external call.
- TX-5: the Idempotency-Key exception is stated (P-10).
- TX-6: fakes and callers → code map, Step 7.
- SEC-1: AC 14.
- SEC-2: membership under the lock, 404 on DELETE, `requireUuid` (AC 6, 7, 12).
- SEC-4: buckets complete for every completed-row writer. No path writes `webhook` today. NULL rule in P-3.
- SEC-5: P-9.
- SEC-3, SEC-6: n/a — no token, session, CORS or socket change.
- **Gap money:** contiguous windows (Field), AC 10.
- **Late commit across close:** accepted, with a drift log (P-3).
- **Deposit consequences:** stated in P-6 + AC 15.

**Whole-brief checks**
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | contracts `lint typecheck test` · backend `lint typecheck test test:e2e openapi:check` (`app/backend/package.json:17-34`) · frontend / mobile `typecheck` | ✓ |
| B | Depends-on merged · no code-map overlap with briefs in flight | payments core + BRIEF-085 (`9d11837`) on `origin/main`. In flight: BRIEF-113 touches `create-openapi-document.ts` + `docs/api/openapi.json` (generated) — reconcile by hand at the §3.4 merge before S. No other overlap (060, 065, 074, 116: mobile / web / docs). | ✓ with note |
| D | Run proof feasible — no external key (EasySlip not called), PromptPay set by SQL, `demo-login` roles `owner` / `manager` | `demo-user.service.ts:22-45` | ✓ |
| E | Every Read list section exists and names exact rows. The design *Slices* row and the S4 / deposit rows are uncommitted on the main checkout — the seed carries the `design.md`, `requirements.md`, `INVARIANTS.md` and `BACKLOG.md` hunks (workflow §3.3 step 1). | `git show origin/main:docs/features/shift-cash-close/design.md` has no *Slices* | ✓ via seed |

`Reviewed: subagent · standard · BR gaps 28 closed · 2026-12-12` · `BR-10 risk: subagent · strongest · 18 closed (4 blockers, 7 gaps, 7 notes)`

**Builder's choice**
| Item | Bound |
|---|---|
| File split, helper, SQL constant and private method names | code-map folders; one class per file (NEST-18, `check-class-files.mjs`) |
| Unit-test fakes and spec structure | `.spec.ts` files |
| e2e helper names and fixture seat / item choices | `shift.e2e-spec.ts`; behaviour exactly §6 |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | e2e baseline on the untouched worktree; write `shift.e2e-spec.ts` from §6 → red → lock commit (that file only) | baseline + red output in the handoff |
| 1 | Contracts P-1 (schemas, 3 error codes, `ApiErrorDataSchema` member, `shift:manage` + length test, catalog row, export) + build | contracts gates green |
| 2 | `docs/schema.sql` DR-059 hunk + `gen_erd.py` · migration P-2 + `migrations.ts` + `staff-session.ts` cleanup lines | `CREATE DATABASE bar_mig117`, then `PGDATABASE=bar_mig117 pnpm --filter @bar/backend migration:run`, `migration:revert`, `migration:run` — all clean; `iam-seed` e2e green |
| 3 | Payment read P-4 (`findPaidBetween`, `PaymentWindowQuery`, export) + unit spec + the two `MemoryPayments` fakes | backend unit green; `payment`, `payments-today`, `checkout-deposit` e2e green |
| 4 | `listLive` (P-7) + fake · shift module: entities, `IShiftRepository` + locks + 23505 mapping (P-5), `ShiftSummaryQuery` (P-3; unit spec on buckets, boundaries, NULL row), `ShiftService` (+ spec), controller, `ErrorData` member, `app.module.ts` | AC 1–15 green; `venue`, `tables-admin`, `route-permissions` e2e green |
| 5 | OpenAPI import + stub + export; commit `docs/api/openapi.json` | `openapi:check` green |
| 6 | All §5 gates + §7 run proof | all green, outputs recorded |
| 7 | design *Slices* S① + *Code map* rows; handoff with *Callers affected* (`PaymentRepository` + fakes, `PaymentModule` exports, `VisitRepository` / `VisitService` + fake, `ErrorData` / `ApiErrorDataSchema`, `clearStaffAndVenue`, `PERMISSION_CODES`) | handoff written |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). Field: owner-accepted oversize (tx + money) · booking deposit parts count in the checkout shift as-is (P-6, option A). |
| 1 | 2026-12-12 | Dry Run: BR walk (28) and BR-10 (4 blockers, 7 gaps, 7 notes) closed. Field: contiguous shift windows (gap money → next shift; AC 10, P-3). P-3 money rules, P-7 / P-8 / P-10 and the 92-day range await Field's OK at Ready. |
| 1 | 2026-12-12 | Field (18:09, in session): P-3, P-7, P-8, P-10 (no Idempotency-Key, API ignores `shift_close_enabled`), 92-day range — OK. Hard-delete un-tick declined → DR-059 raised (soft delete, `deleted_at` back); brief written for Option A pending the Decision. |
| 1 | 2026-12-12 | DR-059 Approved A (Field, in session, 18:12). Blocker cleared; design P1 / *Rules* and ui.md:66 updated per DR-059 *Locks*. |
| 1 | 2026-12-12 | Ready — Field, in session (18:14, "ready"); Implementer Claude Code. |
| 2 | 2026-12-12 | Rev 2 — brief check gaps (1): un-tick writes its `audit_log` row through `AuditLogService.record`; `ShiftModule` provides it · Source: Field, session, 2026-12-12 |
| 3 | 2026-12-12 | Rev 3 — brief check gap (Step 0): `POST /shifts/:id/review` returns `Shift` · Source: Field, session, 2026-12-12 |
