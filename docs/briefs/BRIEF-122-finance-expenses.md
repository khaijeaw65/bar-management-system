# BRIEF-122 — Owner records expenses, recurring costs and categories (expenses-pnl slice F①)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: expenses-pnl` → [requirements](../features/expenses-pnl/requirements.md) R1 R5 · [design](../features/expenses-pnl/design.md) *Slices* F① |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | none in code · `docs/features/expenses-pnl/design.md` (*Slices*, 2026-12-11) and `requirements.md` (*Briefs* row) are uncommitted in the main checkout — **they ride in the seed commit** · **Unblocks** F② (BRIEF-123), F④ (BRIEF-124) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: standard / high · audit: standard / medium |
| **Flags** | migration — new tables + a permission seed only (not hard: no existing row is changed). Not flags: the PIN check reuses the void / comp parts unchanged (P-6); soft delete is an ordinary `save()` in one transaction. |

## 1. Goal
The owner (`finance:manage`) keeps expense categories, records one-off expenses, and sets recurring monthly costs that count by themselves for every month they are active. Deleting a manual expense or a category needs a 4-digit PIN, keeps history (soft delete) and writes an audit row. This brief builds the backend + contracts only; the screens are F④. Requirements: R1 (without performer fees and receipt lines — F③), R5 · design PS2–PS6 · Decisions F4 and *Category delete*.

## 2. Scope
**In:**
- One migration: tables `expense_category`, `expense`, `recurring_expense` (P-1), index `idx_expense_incurred`, 3 `updated_at` triggers, 7 seeded categories incl. the system category, and the `finance:manage` seed for the Owner policy only (P-2).
- `docs/schema.sql` + `docs/erd.html`: the `deleted_at` / `deleted_by` columns P1 names but the schema file lacks (§9).
- Permission code `finance:manage`, its catalog row, 2 new error codes (P-3), new contracts schema `finance.ts` (P-5).
- A new `FinanceModule` with 11 routes (P-4): categories (list, add, rename / deactivate, delete with PIN), manual expenses (add, edit, delete with PIN), `GET /expenses` (manual rows + recurring months), recurring templates (list, add, end).
- The regenerated `docs/api/openapi.json`.

**Out:**
- `GET /pnl`, `GET /pnl/items`, stock port `costByBucket` → F② (BRIEF-123).
- **F③ — other sources** (receipt expense lines, event performer fee, other income, payroll rows labelled `payroll`): out of scope for now; it waits for the ticketing T① migration. `GET /expenses` here returns only `manual` and `recurring` rows; the contract enum already lists all five sources (P-5) so F③ adds rows, not a contract change.
- Web screens → F④ (BRIEF-124).
- Reordering categories (no board action), category name uniqueness (not in P2 — no error code), restoring a deleted category or expense, audit rows for create / edit.
- Any edit under `app/backend/src/modules/inventory/**`, `purchasing/**`, `events/**`, `order/**`.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Migrations run on a database at `main` | The 3 tables (with `deleted_at` / `deleted_by` on `expense_category` and `expense`), `idx_expense_incurred` and the 3 triggers exist; `expense_category` holds exactly the 7 P-1 rows, only `วัตถุดิบไม่นับสต็อก` with `is_system = true`. `down` removes all of it and the `finance:manage` permission and grant; `up` runs again cleanly. |
| 2 | Migrations run | `finance:manage` is granted to the ทั้งหมด (Owner) policy only. Owner `GET /api/me/permissions` lists it; a Manager's does not. |
| 3 | Owner `GET /api/expense-categories` | 200: the 7 seeded categories, by `sortOrder` then name, each `{ id, name, sortOrder, isActive, isSystem }`; deleted categories never appear. |
| 4 | Owner `POST /api/expense-categories` `{ name: '  ค่าโฆษณา ' }` · `PATCH …/:id` `{ name: 'ค่าการตลาด' }` · `PATCH` `{ isActive: false }` | 201 `{ name: 'ค่าโฆษณา', sortOrder: 8, isActive: true, isSystem: false }` · 200 renamed · 200 `isActive false` (still listed) |
| 5 | `PATCH` or `DELETE` the system category | 409 `SYSTEM_CATEGORY`, row unchanged (PS5) |
| 6 | Owner `POST /api/expenses` `{ categoryId: <ค่าน้ำค่าไฟ>, amount: '2800.00', incurredOn: '2026-11-30', note: 'ค่าน้ำ พ.ย.' }` · `PATCH /api/expenses/:id` whole form with `amount: '2900.00'` | 201 / 200 with the given values, `source 'manual'`, `deletedAt` absent from the body |
| 7 | A create / edit body breaks a P-5 rule (amount `0`, `-1.00`, `12.345`, `100`; bad date; unknown, deleted, inactive or system category; note over 500 chars) | 400 `VALIDATION_ERROR`, nothing written |
| 8 | `GET /api/expenses?month=2026-11` with 2 manual expenses in Nov, 1 in Oct, 1 deleted in Nov, and recurring templates active from Jan 2026 (no end), from Dec 2026, and ended Oct 2026 | 200: the 2 Nov manual rows + 1 row for the Jan template dated `2026-11-01`; newest `incurredOn` first; each row `{ source, sourceRef, categoryId, categoryName, categoryDeleted, amount, incurredOn, label }` |
| 9 | `GET /api/expenses?categoryId=<id>` · with both `month` and `categoryId` · with neither | 200: every not-deleted manual expense of that category (all months), newest first, no recurring rows · 400 · 400 |
| 10 | `DELETE /api/expenses/:id` `{ pin }` with the PIN of a staff member who holds `finance:manage` | 200; the row has `deleted_at` / `deleted_by` set and leaves `GET /expenses`; one `audit_log` row `entity 'expense'`, action `UPDATE`, `changed_fields` with `deleted_at` (null → time) and `approved_by` (null → PIN owner id) |
| 11 | `DELETE /api/expenses/:id` with a wrong PIN · with the PIN of someone without `finance:manage` · on an `event` / `payroll` row inserted by SQL · on an unknown or already deleted id | 422 `PIN_INVALID`, nothing changed (throttle counts the failure) · 422 `PIN_INVALID` · 409 `EXPENSE_NOT_MANUAL` · 404 `NOT_FOUND` |
| 12 | Owner `POST /api/recurring-expenses` `{ categoryId, name: 'ค่าเช่า', amount: '25000.00', firstMonth: '2027-01' }` (today in business days is in Dec 2026) · with `firstMonth: '2026-11'` | 201 `{ activeFrom: '2027-01-01', activeUntil: null, status: 'upcoming' }` · 400 `VALIDATION_ERROR` (a past month would change past P&L — R1) |
| 13 | `POST /api/recurring-expenses/:id/end` on an open template · again on the same template · on an unknown id | 200 `activeUntil` = last day of the current business month, `status 'ended'` · 400 `VALIDATION_ERROR` · 404 |
| 14 | `GET /api/recurring-expenses` · `?categoryId=<id>&active=true` | 200 all templates of not-deleted categories (status per P-4) · only that category's templates with `activeUntil null` |
| 15 | `DELETE /api/expense-categories/:id` `{ pin }` (valid PIN) on ค่าซ่อม with 2 manual expenses and 1 open template | 200; category leaves `GET /expense-categories`; its expenses still appear in `GET /expenses?month` with `categoryDeleted true` and their name; the open template gets `activeUntil` = today's business date; one `audit_log` row `entity 'expense_category'`; wrong PIN → 422 `PIN_INVALID` and nothing changes |
| 16 | A Manager or Staff session calls any of the 11 routes (an Owner exists) · Owner on a random uuid or `'abc'` id for each `:id` route | 403 `FORBIDDEN` · 404 `NOT_FOUND` |

## 4. Code map
| File | Owns |
|---|---|
| `docs/schema.sql` · `docs/erd.html` | §9 diff (2 × 2 columns); ERD regenerated with `python3 scripts/schema/gen_erd.py` |
| `app/backend/src/providers/database/migrations/1764300000000-FinanceCore.ts` (new) | P-1, P-2 DDL + seeds, `up` / `down` |
| `app/backend/src/providers/database/migrations.ts` | import + register `FinanceCore1764300000000` last |
| `app/backend/test/staff-session.ts` | `clearStaffAndVenue`: delete `expense`, `recurring_expense`, then `expense_category` and re-insert the 7 P-1 rows (same way as `event_category`) |
| `app/backend/src/modules/finance/domain/finance.types.ts` · `finance.errors.ts` (new) | domain types; `SystemCategoryError`, `ExpenseNotManualError` |
| `app/backend/src/modules/finance/domain/ports/expense-category.repository.port.ts` · `expense.repository.port.ts` · `recurring-expense.repository.port.ts` · `expense-list.query.port.ts` (new) | ports (NEST-02) |
| `app/backend/src/modules/finance/domain/finance-month.ts` (+ `.spec.ts`) (new) | pure: month bounds, "template counts in month" rule, status rule (P-4) |
| `app/backend/src/modules/finance/infrastructure/persistence/*.entity.ts` · `finance.entities.ts` · `*.typeorm-repository.ts` · `expense-list.typeorm-query.ts` · `finance.sql.ts` (new) | entities, writes, the P-4 list SQL; every file ≤ 300 lines (NEST-70) |
| `app/backend/src/modules/finance/application/expense.service.ts` (+ spec) (new) | design *Code map* row: manual expenses + list |
| `app/backend/src/modules/finance/application/expense-category.service.ts` · `recurring-expense.service.ts` (+ specs) (new) | categories (incl. delete) · templates; split from `expense.service.ts` to stay under NEST-70 (Builder's choice row 1) |
| `app/backend/src/modules/finance/application/finance-pin.service.ts` (+ spec) (new) | P-6 PIN check |
| `app/backend/src/modules/finance/application/finance-today.service.ts` (new) | today's business date (P-7) |
| `app/backend/src/modules/finance/infrastructure/http/expense-categories.controller.ts` · `expenses.controller.ts` · `recurring-expenses.controller.ts` (new) | the 11 routes (P-4) |
| `app/backend/src/modules/finance/finance.module.ts` (new) | wiring; imports `IamModule`, `VenueModule`; exports nothing (F② adds exports) |
| `app/backend/src/app.module.ts` | import `FinanceModule` (after `EventsModule`) |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | add the 3 controllers + `useValue: {}` stubs for the 3 services; regenerate |
| `app/packages/contracts/src/schemas/finance.ts` + `finance.test.ts` (new) · `src/index.ts` (after `events.js`) | P-5 |
| `app/packages/contracts/src/schemas/permissions.ts` · `permissions.test.ts` | + `finance:manage` (length 28 → 29) |
| `app/packages/contracts/src/schemas/iam-admin.ts` | catalog row (P-2) |
| `app/packages/contracts/src/schemas/errors.ts` | + `SYSTEM_CATEGORY`, `EXPENSE_NOT_MANUAL` |
| `app/backend/test/finance-schema.e2e-spec.ts` · `finance-categories.e2e-spec.ts` · `finance-expenses.e2e-spec.ts` · `finance-recurring.e2e-spec.ts` (new) | AC 1–2 · 3–5, 15 · 6–11 · 12–14; AC 16 split by route family |
| `app/backend/test/updated-at-trigger.e2e-spec.ts` · `iam-seed.e2e-spec.ts` · `iam-guard.e2e-spec.ts` · `iam-staff.e2e-spec.ts` | locked e2e edits (P-8) |
| `docs/features/expenses-pnl/design.md` | last step: *Slices* row F① marked built + the PIN status fix (§9) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/expenses-pnl/requirements.md` | Flow steps 1–2 · R1 · R5 | what the owner does |
| `docs/features/expenses-pnl/design.md` | *Decisions* rows F4, *Category delete* · *Contracts* P1, P2 (expenses / categories / recurring lines + Errors), P3 · *Contract additions* PS2–PS6 · *Code map* · *Rules* · *Slices* row F① | what to build against |
| `docs/features/expenses-pnl/ui.md` | *Action table* rows from "List expenses" to "Delete manual expense" · *Behaviour decisions* bullets 3–7 | error → screen, what F④ will call |
| `docs/schema.sql` | §12 `:785-823` · `:1311` · `:1378-1380` · `:1419` | exact DDL to copy |
| `app/backend/src/modules/events/**` (event categories) | `event-category.service.ts`, `infrastructure/http/event-categories.controller.ts`, `persistence/event-category.*` | the CRUD pattern to mirror |
| `app/backend/src/modules/order/application/approval.service.ts` | `resolvePinApproval` … `failPin` (`:32-65`) | the PIN check P-6 mirrors |
| `app/backend/src/common/audit/audit-log.service.ts` | `record` | the audit write (ambient transaction, `changed_by` from cls) |
| `app/backend/src/providers/database/migrations/1763900000000-PurchasingCore.ts` | `:10-22` (seed) and `down` | seed / down pattern |
| `docs/rules/backend.md` | NEST-02, NEST-50–56, NEST-70, NEST-71 | rules the P items apply |
| `docs/rules/audit.md` | §3 MIG rows · SEC rows | checklists the audit answers |

## 5. Gates
**Setup** (fresh worktree, zsh-safe):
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
pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/mobile typecheck
```
Run `test:e2e` with no dev backend running (the suite flushes Redis DB 0). If the first e2e run fails, rerun once and record both outputs.

**In flight:** none — BRIEF-117 (`feat/BRIEF-117-shift-core`) merged to `main` (#194, `2415ff7`), so `permissions.ts` is at 28 and `ShiftCore1764200000000` is the last migration. Before S: `git fetch && git merge origin/main`; if a shared file moved, keep both sides of each append, set `permissions.test.ts` to the merged total, then rerun `openapi:export` and `python3 scripts/schema/gen_erd.py` (never hand-merge `openapi.json` or `erd.html`).

## 6. Acceptance test plan  *(e2e)*
Executor writes the 4 new specs and the P-8 edits at Step 0, runs them red, and commits them as `test(BRIEF-122): acceptance (red)` with trailer `Approved-by: Field (e2e-change)` (P-8 edits two locked specs). `staff-session.ts` is **not** in the lock (Step 2). Setup mirrors `test/purchasing-schema.e2e-spec.ts` / `purchasing-suppliers.e2e-spec.ts` (app, `runMigrations`, `insertStaff` / `staffSession`, Redis `flushdb`); `finance-schema` copies the file-local `registeredMigration` helper. **Every spec inserts an Owner first** (`insertStaff(ds, 'Beam', 'เจ้าของ')`) — `PermissionsGuard` enforces only once an Owner exists. Each spec deletes its own `expense` / `recurring_expense` rows and non-seeded categories in `beforeEach` / `afterAll` before `clearStaffAndVenue`. Venue row: `INSERT INTO venue (name, slug) VALUES ('เดอะ ลอฟท์ บาร์', 'loft')` after `clearStaffAndVenue` (P-7 reads its cut-off). PINs: each staff sets its own with `PUT /api/me/pin` `{ pin }` from its session, as `void-comp.e2e-spec.ts:66-75` does — Owner `1234`, a Manager (`ผู้จัดการ`) `5678`. "Today" in AC 12–15: the test computes it with `businessDate(new Date(), '06:00:00')` (seed cut-off), never a fixed date.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | migrated test DB | query `information_schema.columns`, `pg_indexes`, `pg_trigger`, `expense_category` | 3 tables; `deleted_at`, `deleted_by` on `expense_category` + `expense`; `idx_expense_incurred`; `trg_expense_category_updated_at`, `trg_expense_updated_at`, `trg_recurring_expense_updated_at`; the 7 P-1 rows in order, `is_system` only on row 6 | `finance-schema.e2e-spec.ts` |
| 1 | migrated | `registeredMigration('FinanceCore1764300000000')`: `down` in `try`, assert gone, `up` in `finally` | after `down`: no tables, no `finance:manage` permission or grant · after `up`: row-1 assertions pass | same |
| 2 | migrated · Owner · Manager (`ผู้จัดการ`) | `policy_permission` ⨝ `permission` by fixed policy ids · `GET /api/me/permissions` for each | `finance:manage` only on `…a0001` · Owner lists it, Manager does not | same |
| 3 | migrated | Owner `GET /api/expense-categories` | the 7 rows, `sortOrder` 1–7, `isSystem` only on วัตถุดิบไม่นับสต็อก | `finance-categories.e2e-spec.ts` |
| 4 | Owner | `POST` `'  ค่าโฆษณา '` · `PATCH` name `'ค่าการตลาด'` · `PATCH` `isActive false` · `POST` `{ name: '' }` and 101 chars | 201 trimmed, `sortOrder 8` · 200 · 200, still in `GET` · 400 ×2 | same |
| 5 | system category id | `PATCH` `{ name: 'x' }` · `PATCH` `{ isActive: false }` · `DELETE` `{ pin: '1234' }` | 409 `SYSTEM_CATEGORY` ×3; row unchanged | same |
| 15 | ค่าซ่อม with 2 manual expenses (Nov) + 1 open template (from 2026-01) + 1 template already ended (2026-10-31) | `DELETE` `{ pin: '9999' }` · then `{ pin: '1234' }` · `GET /api/expense-categories` · `GET /api/expenses?month=2026-11` · `SELECT … FROM recurring_expense` · `SELECT … FROM audit_log WHERE entity = 'expense_category'` | 422 `PIN_INVALID`, nothing changed · 200 · ค่าซ่อม absent · both Nov rows with `categoryName 'ค่าซ่อม'`, `categoryDeleted true` · open template `active_until` = today, ended one unchanged · 1 row, action `UPDATE`, `changed_fields.deleted_at.from` null | same |
| 16 | Owner exists · Manager · Staff (`พนักงาน`) | each category route as Manager and as Staff · Owner `PATCH` / `DELETE` random uuid and `'abc'` | 403 `FORBIDDEN` · 404 `NOT_FOUND` | same |
| 6 | Owner · ค่าน้ำค่าไฟ | `POST /api/expenses` (AC 6 body) · `PATCH` whole form `amount '2900.00'` | 201 `{ source: 'manual', sourceRef: <id>, categoryName: 'ค่าน้ำค่าไฟ', categoryDeleted: false, amount: '2800.00', incurredOn: '2026-11-30', label: 'ค่าน้ำ พ.ย.' }` · 200 `amount '2900.00'` | `finance-expenses.e2e-spec.ts` |
| 7 | Owner · a deleted category (SQL `deleted_at = NOW()`) · an inactive category · system category | 11 bodies: amount `'0'`, `'0.00'`, `'-1.00'`, `'12.345'`, `'100'` · `incurredOn '2026-02-30'` · random uuid · deleted · inactive · system · note 501 chars — on `POST` and on `PATCH` of an existing row | 400 `VALIDATION_ERROR` each; `expense` count and the patched row unchanged | same |
| 8 | manual: Nov 30 ฿2,800, Nov 8 ฿15,600, Oct 31 ฿900, Nov 15 deleted · templates: A from 2026-01-01 open ฿25,000 · B from 2026-12-01 · C 2026-01-01 → 2026-10-31 | `GET /api/expenses?month=2026-11` | `[ manual 11-30, manual 11-08, recurring A 11-01 ]` in that order; recurring row `sourceRef` = A id, `label` = A name, `amount '25000.00'` | same |
| 9 | as AC 8 | `?categoryId=<ค่าน้ำค่าไฟ>` · `?month=2026-11&categoryId=…` · no query · `?month=2026-13` | manual rows of that category only, all months, newest first · 400 · 400 · 400 | same |
| 10 | manual expense E · Manager holds PIN `5678` but not `finance:manage` · Owner PIN `1234` | Owner `DELETE /api/expenses/E` `{ pin: '1234' }` · `GET ?month` · `audit_log` | 200 · E absent · 1 row `entity 'expense'`, `entity_id` E, action `UPDATE`, `changed_fields.approved_by.to` = Owner id | same |
| 11 | E2 manual · `event` row + `payroll` row inserted by SQL: `INSERT INTO expense (category_id, amount, incurred_on, source, source_id) VALUES (<ค่านักดนตรี>, 3000.00, '2026-11-28', 'event', uuid_generate_v4()), (<ค่าแรง>, 12000.00, '2026-11-15', 'payroll', uuid_generate_v4())` | `DELETE` E2 `{ pin: '0000' }` · `{ pin: '5678' }` (Manager's) · `DELETE` the event row and the payroll row with `'1234'` · `DELETE` random uuid and E (deleted) · body `{ pin: '12' }` | 422 `PIN_INVALID` ×2, E2 unchanged · 409 `EXPENSE_NOT_MANUAL` ×2 · 404 ×2 · 400 | same |
| 16 | Owner exists · Manager · Staff | each expense route as Manager and as Staff · Owner `PATCH` / `DELETE` random uuid and `'abc'` | 403 · 404 | same |
| 12 | Owner · today's business month M | `POST /api/recurring-expenses` with `firstMonth` = M + 1 · = M · = M − 1 · amount `'0.00'` · name `''` · system category | 201 `status 'upcoming'`, `activeFrom` = 1st of M + 1 · 201 `status 'active'` · 400 ×4 | `finance-recurring.e2e-spec.ts` |
| 13 | open template T · ended template | `POST …/T/end` · again · `…/<random uuid>/end` · `…/abc/end` | 200 `activeUntil` = last day of M, `status 'ended'` · 400 · 404 ×2 | same |
| 14 | templates in 2 categories (one ended), plus 1 in a deleted category | `GET /api/recurring-expenses` · `?categoryId=<c1>&active=true` · `?active=yes` | all but the deleted-category one, ordered `activeFrom` desc then name · c1's open templates only · 400 | same |
| 16 | Owner exists · Manager · Staff | each recurring route as Manager and as Staff | 403 | same |

Cases already true before the build: none (no tables, codes or routes). `updated-at-trigger` and `iam-seed` go red on the missing triggers / permission.

## 7. Run proof  *(runproof)*
From the repo root, with `app/backend/.env` from `.env.example` (`PORT=3011`, `NODE_ENV=local` → demo login on). Expected results in the table below (no trailing `#` comments, zsh-safe).
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
(cd app/backend && pnpm migration:run && pnpm seed:venue && pnpm seed:staff)
(cd app/backend && pnpm start:dev > /tmp/api.log 2>&1 &)
until curl -sf localhost:3011/api/health > /dev/null; do sleep 2; done
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
CAT=$(curl -s -b /tmp/j localhost:3011/api/expense-categories | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.find((c) => c.name === "ค่าน้ำค่าไฟ").id')
EXP=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"categoryId\":\"$CAT\",\"amount\":\"2800.00\",\"incurredOn\":\"2026-11-30\",\"note\":\"ค่าน้ำ พ.ย.\"}" localhost:3011/api/expenses | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.sourceRef')
curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"categoryId\":\"$CAT\",\"name\":\"ค่าเช่า\",\"amount\":\"25000.00\",\"firstMonth\":\"2027-01\"}" localhost:3011/api/recurring-expenses
curl -s -b /tmp/j 'localhost:3011/api/expenses?month=2026-11'
curl -s -b /tmp/j -X DELETE -H 'content-type: application/json' -d '{"pin":"0000"}' "localhost:3011/api/expenses/$EXP"
```
| Command | Expected |
|---|---|
| categories | 7 rows |
| POST expense | 201, `source "manual"` |
| POST recurring | 201, `status "upcoming"` |
| GET `?month=2026-11` | the ฿2,800.00 row |
| DELETE with `0000` | 422 `PIN_INVALID`; then `curl -s -b /tmp/j -X PUT -H 'content-type: application/json' -d '{"pin":"1234"}' localhost:3011/api/me/pin` and the DELETE with `1234` → 200, and `GET ?month=2026-11` no longer lists it |

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/schema.sql` and `docs/erd.html` — exactly the diff below, ERD regenerated by `scripts/schema/gen_erd.py` (never hand-edited) · `docs/features/expenses-pnl/design.md` — *Slices* row F① status and the P2 *Errors* fix `PIN_INVALID 403` → `PIN_INVALID 422` · the locked e2e files in P-8.
  `docs/schema.sql` §12: in `expense_category` after `is_system …` and in `expense` after `source_id …` add
  ```sql
    deleted_at   TIMESTAMPTZ,                        -- soft delete (R5 / PS2)
    deleted_by   UUID REFERENCES staff_user(id),
  ```
- **Pre-decided:**
  - **P-1 Migration** `1764300000000-FinanceCore.ts` creates the 3 tables exactly as `docs/schema.sql` §12 after the §9 diff, `idx_expense_incurred`, the 3 triggers, and seeds `expense_category (name, sort_order, is_system)`: `('ค่าเช่า',1,false) ('ค่าแรง',2,false) ('ค่าน้ำค่าไฟ',3,false) ('ค่านักดนตรี',4,false) ('ค่าซ่อม',5,false) ('วัตถุดิบไม่นับสต็อก',6,true) ('อื่นๆ',7,false)`. No CHECK constraints beyond the schema file. `down` drops the 3 tables (they cascade their triggers and index) and deletes the grant and the permission. Source: Field, R1 categories, in session, 2026-11-15 · names = CD-22 `Screen.dc.html:218` (approved 2026-12-11).
  - **P-2 Permission** `finance:manage`: `INSERT INTO permission ('finance','manage') ON CONFLICT DO NOTHING`; grant to policy `00000000-0000-4000-8000-0000000a0001` (ทั้งหมด / Owner) only. Contracts: append `'finance:manage'` last, after `'shift:manage'`; catalog row `{ resource: 'finance', label: 'การเงิน', actions: [{ code: 'finance:manage', label: 'จัดการค่าใช้จ่ายและกำไร' }] }` after the `shift` row (label from `ui.md` rec·12). Source: Field, P3, in session, 2026-12-09 · resource label: Field, at Ready, 2026-12-12.
  - **P-3 Errors:** add `SYSTEM_CATEGORY` (409) and `EXPENSE_NOT_MANUAL` (409) to `ErrorCodeSchema`; reuse `PIN_INVALID` **422** and `PIN_LOCKED` as the void / comp check returns them (`approval.service.ts:64`, `pin-throttle.service.ts`). Source: Field, in session, 2026-12-12 (422 over the design's 403).
  - **P-4 Routes** — all `@RequirePermissions('finance:manage')`, bodies parsed with the P-5 schemas (`z.strictObject`), ids with `requireUuid` (bad id → 404 as the events routes do). Order of checks on every route: body / query parse (400) → id (404) → state (409) → PIN (422) → write. Status: `POST` create → 201 (`ApiEnvelopedCreated`); every other route → 200. Entities extend `BaseEntity` as `event-category.entity.ts:6`; the service sets `deletedAt` / `deletedBy` itself (`AuditSubscriber` sets only `updated_by`). `DELETE` with a JSON body is new in this repo (no `@Delete` reads `@Body` today): Express parses it, the e2e sends it with `.delete(…).send({ pin })`, the openapi entry carries `@ApiBody`.
    - `GET /expense-categories` → not-deleted categories, `ORDER BY sort_order, name`. `POST` `{ name }` → `sort_order` = max + 1 over all rows (deleted included). `PATCH /:id` `{ name?, isActive? }` (at least one key) → system → 409 `SYSTEM_CATEGORY`; deleted / unknown → 404. `DELETE /:id` `{ pin }` → order of checks: 404 (unknown or deleted) → 409 `SYSTEM_CATEGORY` → P-6 PIN → in one `@Transactional()`: set `deleted_at = NOW()`, `deleted_by` = caller; every template of the category with `active_until IS NULL` gets `active_until` = today (P-7); one `audit_log` row (P-6). Returns `{ ok: true }`.
    - `GET /expenses?month=YYYY-MM` → (a) manual rows: `expense` with `source = 'manual'`, `deleted_at IS NULL`, `incurred_on` in the month; (b) recurring rows: one per `recurring_expense` that counts in the month (P-4 rule below), `incurredOn` = the month's 1st, `label` = template name. Templates of deleted categories still count for months they were active. Order: `incurredOn` desc, then manual before recurring, then `created_at` desc. `GET /expenses?categoryId=<uuid>` → manual not-deleted rows of that category, all months, same order, no recurring rows. Exactly one of `month` / `categoryId`, else 400. No paging (a month is tens of rows).
    - `POST /expenses` `{ categoryId, amount, incurredOn, note }` → 201 row. `PATCH /expenses/:id` same whole form → 404 unknown / deleted · 409 `EXPENSE_NOT_MANUAL` when `source <> 'manual'` · 200 row. `DELETE /expenses/:id` `{ pin }` → 404 → 409 `EXPENSE_NOT_MANUAL` → P-6 PIN → soft delete + audit in one transaction → `{ ok: true }`.
    - `GET /recurring-expenses?categoryId?&active?` (`active` only `'true'`) → templates whose category is not deleted; `active=true` keeps `active_until IS NULL`; order `active_from` desc, then name. `POST /recurring-expenses` `{ categoryId, name, amount, firstMonth }` → `active_from` = 1st of `firstMonth`, `active_until NULL`; `firstMonth` earlier than today's business month → 400. `POST /recurring-expenses/:id/end` (no body) → 404 unknown · 400 when `active_until` is already set · else `active_until` = last day of today's business month (PS3; board "นับถึง ธ.ค. 2569 แล้วหยุด"). Ending an `upcoming` template is allowed: `active_until` then falls before `active_from`, so by the counts-in-month rule it counts in no month (the same as a category delete ending it).
    - **Counts-in-month rule** (`finance-month.ts`): a template counts in month M when `active_from ≤ last day of M` and (`active_until IS NULL` or `active_until ≥ 1st of M`). **Status:** `ended` when `active_until` is set · `upcoming` when `active_from` > today · else `active`.
    - Category, expense and template writes reject (400) a category that is deleted, inactive or `is_system`. Source: design P2 + PS2–PS6, Field, in session, 2026-12-09 / 2026-12-10 · end without a picker + past-month rule: CD-22 recurring boards + R1, approved 2026-12-11.
  - **P-5 Contracts** `finance.ts`: `ExpenseCategorySchema { id, name, sortOrder: int, isActive, isSystem }` · `ExpenseCategoryListSchema = z.array(…)` · `CreateExpenseCategorySchema { name }` · `UpdateExpenseCategorySchema { name?, isActive? }` (refine: at least one) — `name` = trimmed string 1–100 · `FinancePinSchema { pin: /^\d{4}$/ }` (message `'PIN ต้องเป็นตัวเลข 4 หลัก'`) · `ExpenseSourceSchema = z.enum(['manual','recurring','receipt','event','payroll'])` · `ExpenseRowSchema { source, sourceRef: UuidSchema, categoryId, categoryName, categoryDeleted: boolean, amount: MoneySchema, incurredOn: z.iso.date() (message `'วันที่ต้องเป็นรูปแบบ YYYY-MM-DD'`, as `reports.ts:8`), label: string | null }` · `ExpenseListSchema = z.array(ExpenseRowSchema)` · `ExpenseListQuerySchema { month?: /^\d{4}-(0[1-9]|1[0-2])$/, categoryId?: UuidSchema }` (refine: exactly one) · `ExpenseWriteSchema { categoryId, amount, incurredOn, note: string (trimmed, ≤ 500) | null }` — every key required, `note` may be `null` (whole form on `POST` and `PATCH`) — `amount` = `/^\d{1,10}\.\d{2}$/` and > 0 · `RecurringExpenseSchema { id, categoryId, categoryName, name, amount, activeFrom, activeUntil: date | null, status: 'active'|'upcoming'|'ended' }` · `RecurringExpenseListSchema` · `CreateRecurringExpenseSchema { categoryId, name: trimmed 1–200, amount, firstMonth: /^\d{4}-(0[1-9]|1[0-2])$/ }` · `RecurringExpenseListQuerySchema { categoryId?, active?: 'true' }` · deletes return the existing `OkSchema` (`menu-write.ts:182`). `z.iso.date()` already rejects `2026-02-30`. Source: design P2 / PS6, Field, 2026-12-09 / 2026-12-10.
  - **P-6 PIN check** (`finance-pin.service.ts`): `PinThrottleService.assertNotLocked(callerId)` → `StaffPinService.findActiveStaffByPin(pin)` → no match, or the match lacks `finance:manage` (`PermissionResolver.effectiveFor(id, clock.now())`) → `throttle.recordFailure(callerId)` and `DomainException('PIN_INVALID', 'PIN ไม่ถูกต้อง', 422)` → else `throttle.reset(callerId)` and return the PIN owner's id. The caller's own PIN counts like anyone else's. The soft delete's `audit_log` row is written with `AuditLogService.record(…)` (`common/audit/audit-log.service.ts`) inside the same `@Transactional()` (pattern `supplier.service.ts:34`): `entity` = table name, `entityId` = row id, `action 'UPDATE'` (the `audit_action` enum has no DELETE; no enum change), `changedFields { deleted_at: { from: null, to: <ISO time> }, approved_by: { from: null, to: <PIN owner id> } }`. One audit row per soft-deleted record; ended templates get none. Source: Field, in session, 2026-12-12 (any staff with `finance:manage`; reuse the void / comp parts) · R5.
  - **P-7 Today** = `businessDate(clock.now(), (await venueSettings.get()).businessDayCutoff)` (`common/business-date.ts`, `VenueSettingsService` exported by `VenueModule`). Months are calendar months of business dates. Source: design *Decisions* (business days), Field, 2026-12-09.
  - **P-8 Locked e2e edits** (Step 0, `Approved-by: Field (e2e-change)`): `updated-at-trigger.e2e-spec.ts` `TRIGGERED_TABLES` + `'expense_category'`, `'expense'`, `'recurring_expense'`, and its down / up chain gains `FinanceCore1764300000000` (found through the registry, as `ShiftCore`): `down` first, `up` last — `UpdatedAtTrigger.down` drops `set_updated_at()` without CASCADE (`1762500000000-UpdatedAtTrigger.ts:16`) · `iam-seed.e2e-spec.ts:55` manager expectation also filters out `'finance:manage'` (Owner-only, like `staff:manage`) · `iam-guard.e2e-spec.ts:186` and `iam-staff.e2e-spec.ts:419` replace the literal `toHaveLength(27)` with `toHaveLength(PERMISSION_CODES.length)` (so BRIEF-117 and later permissions need no further e2e change). Source: Field, at Ready, 2026-12-12.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief and the repo (`main` @ `eefea4d`, BRIEF-117 read by ref), 2026-12-12.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 4 new specs · `updated-at-trigger.e2e-spec.ts:25` · `iam-seed.e2e-spec.ts:55` | `registeredMigration` file-local (`events-schema.e2e-spec.ts:272`) · `insertStaff` / `staffSession` (`staff-session.ts:7,27`) · `PUT /api/me/pin` (`me.controller.ts:32`, `void-comp.e2e-spec.ts:66-75`) · prefix `api` (`bootstrap/configure-app.ts:18`) | `iam-guard.e2e-spec.ts:186`, `iam-staff.e2e-spec.ts:419` hard-code 27 → **P-8 + §4 extended** · event / payroll fixture columns → **AC 11 row now gives the SQL** |
| 1 | `docs/schema.sql:774-819` · contracts `finance.ts` (new), `permissions.ts:32`, `permissions.test.ts:5`, `iam-admin.ts:88`, `errors.ts`, `index.ts:16` | `gen_erd.py` (`scripts/schema/`) · `MoneySchema` / `UuidSchema` (`common.ts:3,6`) · `OkSchema` (`menu-write.ts:182`) · `reports.ts:8` message | ERD command → **§4 names it** · month query regex, `note` required-nullable → **P-5 states them** |
| 2 | migration (new) · `migrations.ts` (last `EventsCore1764100000000`) · `staff-session.ts` | policy ids `…a0001` / `…a0002` (`IamCore`:96,104) · seed pattern `PurchasingCore:10-22` · `schema.sql:1411` | timestamp after BRIEF-117's `1764200000000` ✅ |
| 3 | `finance/domain/*` (new) | `addDays`, `businessDate` (`business-date.ts:19-41`) | month helpers live in `finance-month.ts` (§4) ✅ |
| 4 | persistence (new) | `BaseEntity` · `AuditSubscriber` | entity base + who sets `deletedBy` → **P-4 states it** |
| 5 | services (new) | `PinThrottleService` (`pin-throttle.service.ts:14,27,40`) · `findActiveStaffByPin` (`staff-pin.service.ts:37`) · `effectiveFor` (`approval.service.ts:25-48`) · `VenueSettingsService.get()` (`venue-settings.service.ts:50`, exported `venue.module.ts:52`) · `AuditLogService.record` | audit service unnamed → **P-6 + Read list name it** · `@Transactional()` pattern `supplier.service.ts:34` |
| 6 | 3 controllers (new) · `finance.module.ts` · `app.module.ts:44` · `create-openapi-document.ts:76-77` · `openapi.json` | `requireUuid` (`http-input.ts:4`) | DELETE with a body has no precedent → **P-4 states how** · check order (400 vs 404) and status codes → **P-4 states them** · ending an upcoming template → **P-4 states it** |
| 7 | `design.md:64` (P2 PIN line), *Slices* F① row | demo login `{"role":"owner"}` | — |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | `package.json` scripts: contracts lint/typecheck/test · backend lint/typecheck/test/`test:e2e`/`openapi:check` · frontend lint/typecheck/test · mobile typecheck | ✅ |
| B | Depends-on merged · no code-map overlap with briefs in flight | no code dependency · BRIEF-117 shares append-only files only (§5 *In flight* lists all 14) · BRIEF-118 (stock QA) touches none of the §4 files | ✅ |
| D | Run proof feasible | demo login, `PUT /api/me/pin`, port from `.env.example` | ✅ |
| E | Read list sections exist | `schema.sql:774-819,1304,1370-1372,1411` · `approval.service.ts:32-65` · `PurchasingCore:10-22` · design / ui sections named | ✅ |

`Reviewed: subagent · standard · BR gaps 11 closed · 2026-12-12` — no hard flag, so no BR-10 run. The reviewer suggested treating the PIN check + permission seed as a `sec` area for the audit; the slice table (Field, 2026-12-11) records no hard flag, and §4 Read list already sends the auditor to the `audit.md` §3 SEC rows.

**Builder's choice**
| Item | Bound |
|---|---|
| File split inside `app/backend/src/modules/finance/**`, private helper names, SQL text | inside the module; the 3 application services stay as in §4; no new exports |
| Unit-test structure and fixtures | `*.spec.ts` beside the file |
| Swagger summaries / descriptions | follow `event-categories.controller.ts` style |

## 11. Build steps (ordered steps, never "phases" · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the 4 specs + P-8 edits from §6 → run → red → lock commit `test(BRIEF-122): acceptance (red)` (trailer `Approved-by: Field (e2e-change)`), push | red assertion output in handoff |
| 1 | `docs/schema.sql` §9 diff + regenerate `docs/erd.html`; contracts: `finance.ts` + test, barrel, `finance:manage` + count, catalog row, 2 error codes | contracts lint / typecheck / test green |
| 2 | Migration `FinanceCore1764300000000` + register in `migrations.ts`; `staff-session.ts` clear + re-seed | `finance-schema`, `updated-at-trigger`, `iam-seed` green |
| 3 | Domain: types, errors, ports, `finance-month.ts` + spec | unit green |
| 4 | Persistence: entities, repositories, list query | unit green, typecheck |
| 5 | Application: `finance-today`, `finance-pin`, `expense-category`, `expense`, `recurring-expense` services + specs | unit green |
| 6 | HTTP: 3 controllers, `finance.module.ts`, `app.module.ts`, openapi script + `openapi:export` | `finance-*` e2e green, `openapi:check` green |
| 7 | Gates + run proof (§7) + `design.md` *Slices* F① row and P2 PIN fix | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork, from design.md *Slices* F①; numbers 122–125 per Field, leaving 119–121 for shift close); Dry Run recorded, 11 gaps closed |
| 1 | 2026-12-12 | **Ready** — Field, in session, 2026-12-12 19:11: OK on P-2 label การเงิน, P-8 locked e2e edits (4 files), audit `UPDATE` for soft delete, ending an upcoming template |
| 2 | 2026-12-12 | Rev 2 — brief check gaps (BRIEF-117 merged after the Dry Run): permission count 28 → 29 and `finance:manage` / catalog row placed after `shift`; Read list `schema.sql` lines; §5 *In flight* · Source: Field, session, 2026-12-12 |
| 3 | 2026-12-12 | Rev 3 — Step 0 gap: P-8 also names the `FinanceCore` entry in `updated-at-trigger.e2e-spec.ts`'s down / up chain (same pattern as BRIEF-117 `417cba7`) · Source: Field, session, 2026-12-12 (e2e-change) |
