# BRIEF-128 — Restock checklist at shift close (shift-cash-close slice S②)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: shift-cash-close` → [requirements](../features/shift-cash-close/requirements.md) · [design](../features/shift-cash-close/design.md) *Slices* S② |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | BRIEF-117 (S①) — merged (`2415ff7`) · BRIEF-087 (stock recipe deduction, inventory module) — merged (`3e141dd`) · **Unblocks** S③ (POS open + close screens) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | concurrency/tx (hard: "skip items with an open request" is a read-then-insert) · auth (hard: `shift:manage` added to `GET /inventory/items`, PS4) — **owner-accepted oversize** (Field, in session, 2026-12-12) |

## 1. Goal
During close, the manager ticks low-stock items and sends them to the purchasing reorder list ("ต้องสั่ง") in one call. An item that already has an open request is not requested twice; the answer says which items were sent and which were already on the list. Requirements: R7 · Flow step 5 · Decision S6 · PS4 · PS7.

## 2. Scope
**In:**
- `POST /shifts/current/restock-checklist` `{ itemIds }` → `{ requested, alreadyRequested }`.
- Inventory port `RestockRequestService.requestRestock(...)` (stock design *Code map* row `restock-request.service.ts`), exported by `InventoryModule`.
- `GET /inventory/items` also allowed for `shift:manage` (PS4).
- `@bar/contracts` `shift.ts`: body + result schemas.

**Out:**
- Screens (the checklist step ③ of the close stepper) → S③.
- Notifications or push for a restock request — the reorder list already shows open requests (`reorder.sql.ts:17-50`).
- Skipping items already on a draft / sent PO — the reorder list hides those (`reorder.sql.ts:17`); a request for one is fulfilled at receive (`stock-receive.service.ts:68`).
- `staffStillIn[]` / check-out at close (R8, PS6) → staff-schedule.
- Any schema change: `restock_request` exists (`1763700000000-StockCore.ts:84`).

## 3. Acceptance Criteria
All checklist calls need `shift:manage` and an open shift. "Open request" = `restock_request.status IN ('pending','acknowledged')` (`restock-request.typeorm-repository.ts:8`). Item lists in the answer keep the order of `itemIds`.

| AC | When | Then |
|---|---|---|
| 1 | Shift opened at Clock 2026-12-09 18:00 Bangkok (business date 2026-12-09). Manager `POST /api/shifts/current/restock-checklist {itemIds:[A,B]}`; A and B are active, no request ever | 200 `{ requested:[A,B], alreadyRequested:[] }`. Two `restock_request` rows: `status 'pending'`, `inventory_item_id` A / B, `created_by` = the manager, `notes 'ปิดกะ 18:00 · 9 ธ.ค.'`. `GET /api/purchasing/reorder` (owner) lists A and B, each with `request.requestedByName` = the manager and `request.note 'ปิดกะ 18:00 · 9 ธ.ค.'` (`reorder.controller.ts:173-177`) |
| 2 | The same body again (also the retry case, P-2) · then `{itemIds:[C,A]}` (C active, no request) · then `{itemIds:[D]}` where D has only a `fulfilled` request | 200 `{ requested:[], alreadyRequested:[A,B] }`, still 2 rows · 200 `{ requested:[C], alreadyRequested:[A] }`, one new row for C · 200 `{ requested:[D], alreadyRequested:[] }`, a new pending row for D; the fulfilled row is unchanged |
| 3 | `{itemIds:[E]}` — E active, category C (untracked) · `{itemIds:[F]}` — F active with an `acknowledged` request | 200 `{ requested:[E] }` (any active item, Field 2026-12-12) · 200 `{ alreadyRequested:[F] }`, no new row |
| 4 | `{itemIds:[G, X]}` — G active and free, X archived (`is_active false`) · `{itemIds:[G, <unknown uuid>]}` | 404 `NOT_FOUND` `'ไม่พบรายการสต็อก'` on each; no row written, G included |
| 5 | Bodies: `{itemIds:[]}` · 201 ids · `[G, G]` · `['not-a-uuid']` · `{}` · no body | 400 `VALIDATION_ERROR` on each; nothing written |
| 6 | Any checklist call with no open shift | 409 `NO_OPEN_SHIFT`; nothing written |
| 7 | Race, 3× (each round a new free item H1, H2, H3; the shift stays open): two checklist calls at once with the same item (manager + owner) | both 200; exactly one open row for the item; one answer has `requested:[H]`, the other `alreadyRequested:[H]` |
| 8 | Staff (cashier, no `shift:manage`) `POST …/restock-checklist` · Manager, Owner | 403 · allowed |
| 9 | `GET /api/inventory/items?status=low` (A and B are low): a user whose only permission is `shift:manage` · a user with no permission · Manager · Cashier (`inventory:open_container`) | 200, A and B listed, no row has `averageCost` (DR-048 A1 unchanged) · 403 `FORBIDDEN`, `data.missing` = `['inventory:manage','inventory:open_container','shift:manage']` · 200, rows carry `averageCost` · 200 (unchanged) |
| 10 | Lock order (TX-2), 3×: a checklist `[I2, I1]` (I1 < I2 by id, both free) and a stock count or receive that locks `[I1, I2]` at once | both succeed — no deadlock (`40P01`) and no 500; one open row each for I1, I2 |
| 11 | Close race (TX-1), 3×: a checklist `[J]` (J free) and `POST /api/shifts/current/close` at once | close 200 always; either the checklist answers 200 and J has one open row, or it answers 409 `NO_OPEN_SHIFT` and J has no row |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/shift.ts` (+ `shift.test.ts`) | `RestockChecklistBodySchema` `{ itemIds }` (1–200 uuids, unique) · `RestockChecklistResultSchema` `{ requested, alreadyRequested }` |
| `app/backend/src/modules/inventory/domain/ports/restock-request.repository.port.ts` · `infrastructure/persistence/restock-request.typeorm-repository.ts` | new reads / insert for P-3 (active item ids, open item ids, insert pending rows) |
| `app/backend/src/modules/inventory/application/stock-receive.service.spec.ts` (`:101`) · `app/backend/src/modules/purchasing/application/receipt-admin.service.spec.ts` (`:150`) · `receipt-canceller.service.spec.ts` (`:193`) · `receipt-recorder.service.spec.ts` (`:325`) · `receipt.service.spec.ts` (`:198`) | the five `IRestockRequestRepository` fakes gain the new methods |
| `app/backend/src/modules/inventory/application/restock-request.service.ts` (new, + spec) · `inventory.module.ts` (provider + export) | `requestRestock` (P-3) |
| `app/backend/src/modules/inventory/domain/restock-request.types.ts` (new) | `IRestockRequestInput`, `IRestockRequestResult` (P-3) |
| `app/backend/src/modules/inventory/infrastructure/http/stock-items.controller.ts` | `GET /inventory/items`: `shift:manage` added to `@RequireAnyPermission` and to `staffAccessAnyOf` in the description (`:40`, `:44`) |
| `app/backend/src/modules/shift/application/shift-restock.service.ts` (new, + spec) · `shift.module.ts` (imports `InventoryModule`) | lock the open shift, build the note (P-4), call `requestRestock`, log after commit |
| `app/backend/src/modules/shift/infrastructure/http/shifts.controller.ts` | the route, `@RequirePermissions('shift:manage')`, `@HttpCode(200)` |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | import `ShiftRestockService` from `../dist/modules/shift/application/shift-restock.service.js` (next to `:101-103`) and add `{ provide: ShiftRestockService, useValue: {} }` (next to `:232`); regenerate and commit |
| `app/backend/test/shift-restock.e2e-spec.ts` (new) | AC 1–11 |
| `app/backend/test/stock-bar-read.e2e-spec.ts` | `:120` only — the expected `missing` list gains `'shift:manage'` (locked e2e, §9 `e2e-change`) |
| `docs/features/shift-cash-close/design.md` | last step: *Slices* S② built + *Code map* rows only (the `:76` port wording ships in the seed, §9) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/shift-cash-close/requirements.md` | Flow step 5 · R7 | outcome |
| `docs/features/shift-cash-close/design.md` | *Decisions* S6 row · *Flow* (restock-checklist line) · *Contracts* P2 `restock-checklist` + *Stock port used* · *Contract additions* PS1, PS4, PS7 | contract |
| `docs/features/shift-cash-close/ui.md` | *Action table* rows "load low-stock list / search to add", "send checklist" · `:95` (checklist is separate from close) · PS4 row `:108` | behaviour |
| `docs/features/stock/design.md` | *Code map* row `restock-request.service.ts` (`:129`) · `:80` | port home |
| `app/backend/src/modules/inventory/infrastructure/persistence/restock-request.typeorm-repository.ts` | whole file (28 lines) | open statuses, pattern |
| `app/backend/src/modules/purchasing/infrastructure/persistence/reorder.sql.ts` | `:17-50` | how open requests reach the reorder list |
| `app/backend/src/modules/shift/application/shift-check.service.ts` | `lockTarget` · `tickLocked` | open-shift lock pattern (S①) |
| `app/backend/src/modules/shift/application/shift.service.ts` | `close` / `closeLocked` / `logClosed` | public method → private `@Transactional()` → log after commit |
| `app/backend/src/modules/purchasing/infrastructure/persistence/reorder.sql.ts` | `LOCK_REORDER_ITEMS_SQL` `:65-76` | item lock in id order, `FOR KEY SHARE` |
| `app/backend/src/modules/inventory/infrastructure/persistence/stock-ledger.query.ts` | `:4-10` | inventory locks items in id order (P-9) |
| `app/backend/src/modules/inventory/application/stock-availability.service.ts` | `:81-84` | a service that joins the caller's transaction (no `@Transactional`) |
| `app/backend/src/modules/shift/infrastructure/persistence/shift.sql.ts` | `LOCK_OPEN_SHIFT` `:44` | the lock |
| `app/backend/src/modules/inventory/infrastructure/http/stock-items.controller.ts` | `:36-58` | the permission change |
| `app/backend/test/shift.e2e-spec.ts` | `TestClock`, `bkk()`, sessions setup | e2e fixtures |
| `app/backend/test/iam-staff.e2e-spec.ts` | `:284-291` (custom policy + `user_policy`) | AC 9 fixture |
| `app/backend/test/inventory-items.e2e-spec.ts` | `BULLEIT` body `:38-50` | item fixtures |
| `app/packages/contracts/src/schemas/stock.ts` | `checkOpening` `:70-84` | which opening fields an item body may carry |
| `docs/rules/backend.md` | NEST-05 · NEST-11 · NEST-14 · NEST-18 · NEST-45 · NEST-51 · NEST-53 · NEST-55 · NEST-71 · NEST-80 | rules |
| `docs/rules/audit.md` | §3 TX-1…TX-6 · SEC-1, SEC-2 | flag checklists |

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
docker rm -f redis128 2>/dev/null; docker run -d --rm --name redis128 -p 6428:6379 redis:7-alpine
REDIS_URL=redis://127.0.0.1:6428 PGDATABASE_TEST=bar_test_brief128 pnpm --filter @bar/backend test:e2e
docker stop redis128
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck
pnpm --filter @bar/mobile typecheck
```
Run e2e alone (no other gate in parallel). Record an e2e baseline on the untouched worktree before Step 0. `openapi:check` diffs against HEAD — run it after the Step 4 commit.

## 6. Acceptance test plan  *(e2e)*
At Step 0 the executor writes `app/backend/test/shift-restock.e2e-spec.ts`, runs it red, and commits **only that file** as `test(BRIEF-128): acceptance (red)`.

Setup:
- Copy from `test/shift.e2e-spec.ts`: the settable `TestClock`, `bkk()`, the `Clock` override and the Owner / Manager / Cashier sessions (`insertStaff`, `staffSession`, `seedVenue`).
- Items: created through `POST /api/inventory/items` as the manager with the `BULLEIT` shape (`inventory-items.e2e-spec.ts:38-50`) **without `openingQty` and `openingUnitCost`** (stock 0 ≤ threshold → low; `stock.ts:78-80` rejects a cost without a quantity), distinct names. E: `category 'C'`, no opening fields (`stock.ts:81-83`). X archived with `POST /api/inventory/items/:id/archive` (`stock-items.controller.ts:96-107`). Request rows of other statuses (D `fulfilled`, F `acknowledged`) inserted by SQL. Unknown id = `randomUUID()`.
- AC 9 user with only `shift:manage`: `insertStaff(dataSource, name, null)` + a policy, its `policy_permission` and `user_policy` by SQL, as `iam-staff.e2e-spec.ts:284-291`. The user with no permission: `insertStaff(dataSource, name, null)` alone.
- Races: `Promise.all` + sorted statuses. AC 10: the competing transaction is an existing inventory write that locks items in id order — a stock count submit or a purchasing receive on `[I1, I2]` (the executor picks the one with the simplest fixture; Builder's choice); I1 / I2 ordered by id after creation.
- AC 1 date: the Clock is set to `bkk('2026-12-09 18:00')` before `POST /api/shifts`, as `shift.e2e-spec.ts` AC 1 (same `seedVenue` cut-off).

| AC | Given | When | Then |
|---|---|---|---|
| 1 | open shift at 2026-12-09 18:00, items A B | send `[A,B]` | AC 1 body, rows, reorder list |
| 2 | after AC 1, C free, D with a fulfilled row | send `[A,B]` · `[C,A]` · `[D]` | AC 2 bodies and row counts |
| 3 | E (category C), F with an acknowledged row | send `[E]` · `[F]` | AC 3 |
| 4 | G free, X archived | send `[G,X]` · `[G,<uuid>]` | 404 ×2, G has no row |
| 5 | open shift | the 6 bad bodies | 400 ×6, row count unchanged |
| 6 | no open shift | send `[G]` | 409, no row |
| 7 | fresh items, open shift | two sends at once (3×) | AC 7 |
| 8 | sessions | cashier / manager / owner send | 403 · allowed |
| 9 | the 4 users, A and B low | `GET /inventory/items?status=low` | AC 9 |
| 10 | I1, I2 free | checklist `[I2,I1]` + count/receive `[I1,I2]` at once (3×) | AC 10 |
| 11 | J free, open shift | checklist `[J]` + close at once (3×, reopen between rounds) | AC 11 |

Cases already true before the build: AC 9 rows "Manager 200 with `averageCost`" and "Cashier 200" (existing route). The "only `shift:manage`" row and the 3-code `missing` row are red. Everything else is red (no route).

## 7. Run proof  *(runproof)*
Own DB `bar_brief128`, port 3128.
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
PGPASSWORD=bar psql -h localhost -U bar -d postgres -c 'DROP DATABASE IF EXISTS bar_brief128'
PGPASSWORD=bar psql -h localhost -U bar -d postgres -c 'CREATE DATABASE bar_brief128'
(cd app/backend && PGDATABASE=bar_brief128 pnpm migration:run && PGDATABASE=bar_brief128 pnpm seed:venue)
(cd app/backend && PGDATABASE=bar_brief128 PORT=3128 exec node --env-file=.env dist/main.js > /tmp/api128.log 2>&1) &
echo $! > /tmp/api128.pid
sleep 15
curl -s localhost:3128/api/health
curl -s -c /tmp/j128 -H 'content-type: application/json' -d '{"role":"manager"}' localhost:3128/api/auth/demo-login
```
Every later call uses `-b /tmp/j128 -H 'content-type: application/json'`.
1. `POST /api/inventory/items` twice (the `BULLEIT` shape without `openingQty` / `openingUnitCost`, names "Run A" / "Run B") → two ids.
2. `GET /api/inventory/items?status=low` → both listed.
3. `POST /api/shifts {}` → 201.
4. `POST /api/shifts/current/restock-checklist {"itemIds":["<A>","<B>"]}` → 200 `requested` both.
5. Same call → 200 `alreadyRequested` both.
6. `psql`: `select inventory_item_id, status, notes, created_by from restock_request` → 2 rows, the shift note.
7. Owner session (`-c /tmp/o128`, `demo-login {"role":"owner"}`): `GET /api/purchasing/reorder` → A and B with `request.note` = the shift note.
8. `kill $(cat /tmp/api128.pid)`; port 3128 is free.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:**
  - **Locked e2e change** — `app/backend/test/stock-bar-read.e2e-spec.ts:120`: the expected `missing` becomes `['inventory:manage', 'inventory:open_container', 'shift:manage']`. That line only, in its own commit with `Approved-by: Field (e2e-change)` (P-5 makes the guard list three codes, `permissions.guard.ts:47-55`). *Source: Field, in session, 2026-12-12.*
  - No other locked e2e changes: `route-permissions` checks decorators only, `iam-*` count permission codes (none added), `stock-schema.e2e-spec.ts:132` uses `arrayContaining`, `inventory-items` / `openapi` do not assert this list (Dry Run).
  - `docs/features/shift-cash-close/design.md` *Slices* / *Code map* rows are the executor-allowed edit. The `:76` port wording and `docs/features/stock/design.md:129` (port signature without `staffId`) ship as planner hunks in the seed.
- **Pre-decided.** Source: Field, in session — design P2 + *Contract additions* PS1 PS4 PS7 (2026-12-09 / 2026-12-10), *Slices* (2026-12-11), BRIEF-128 triage answers (2026-12-12) — unless stated.
  - **P-1 Contracts** (`shift.ts`):
    - `RestockChecklistBody = { itemIds: Uuid[] }` — `z.array(UuidSchema).min(1, 'เลือกอย่างน้อย 1 รายการ').max(200, 'เลือกได้ไม่เกิน 200 รายการ')` + a refine `'มีรายการซ้ำ'` on duplicates → 400 `VALIDATION_ERROR`.
    - `RestockChecklistResult = { requested: Uuid[], alreadyRequested: Uuid[] }` — ids only, in `itemIds` order (Field, triage, 2026-12-12).
  - **P-2 Route.** `POST /shifts/current/restock-checklist`, `@RequirePermissions('shift:manage')`, `@HttpCode(200)`, declared with the other `current/…` routes before `:id`. No Idempotency-Key (NEST-45 exception, as S① P-10): a repeat is safe by state — items with an open request are skipped and reported. A retry after a lost answer returns 200 with the same ids under `alreadyRequested` (or 409 `NO_OPEN_SHIFT` if the shift closed meanwhile); S③ treats `requested ∪ alreadyRequested` as "on the list". TX-5 "same result" is met as "same state". *Source: Field, in session, 2026-12-12.*
  - **P-3 Inventory port** `RestockRequestService.requestRestock(input: IRestockRequestInput): Promise<IRestockRequestResult>` in `application/`, exported by `InventoryModule` (stock design *Code map*). `IRestockRequestInput = { itemIds: readonly string[]; note: string }`, `IRestockRequestResult = { requested: string[]; alreadyRequested: string[] }` (`domain/restock-request.types.ts`). **No `staffId`**: `created_by` / `updated_by` come from `AuditSubscriber` (`audit.subscriber.ts:34-40`, CLS `userId`), so the design's `requestRestock(itemIds, staffId)` drops the parameter (no dead parameter, CORE-04). *Source: Field, in session, 2026-12-12.* No `@Transactional` on the service: it joins the caller's transaction (as `stock-availability.service.ts:81-84`). Steps, one query each (NEST-53):
    1. **Lock the active items in id order:** `SELECT id FROM inventory_item WHERE id = ANY($1::uuid[]) AND is_active = TRUE ORDER BY id FOR KEY SHARE` (the `reorder.sql.ts:65-76` pattern; id order matches `stock-ledger.query.ts:4-10`, so a checklist and an order-send / receive / count never cross — AC 10). Fewer rows than `itemIds` → `throw new DomainException('NOT_FOUND', 'ไม่พบรายการสต็อก', 404)` (message as `stock-item.service.ts:157`; no new error class), nothing written. Any category (Field, triage, 2026-12-12). The lock also keeps an item from being archived before the insert.
    2. **Read the open requests** (`status IN ('pending','acknowledged')`) of those items → `alreadyRequested`.
    3. **Insert** one `pending` row per remaining item **in id order**, `notes` = `input.note`, with one `save()` of an entity list (NEST-50 / NEST-51). No unique index on `restock_request` (`StockCore.ts:84-93`, `:167-168`) → no 23505 path, no catch inside the transaction (TX-3).
    4. Both answer lists are re-ordered in memory to `itemIds` order.
  - **P-4 Shift side** (`ShiftRestockService`):
    - The public `send(input)` calls a private `@Transactional()` method, then logs (the `shift.service.ts` `close` → `closeLocked` → `logClosed` shape). Inside: lock the open shift (`IShiftRepository.lockOpen()`, `SELECT … WHERE closed_at IS NULL FOR UPDATE`); no row → `DomainException('NO_OPEN_SHIFT', 'ไม่มีกะที่เปิดอยู่', 409)`. Then `requestRestock`. Every checklist call serializes on this lock, so P-3 step 2 → step 3 is atomic between checklist calls (TX-1, TX-2); a close that commits first makes a waiting checklist answer 409 (AC 11). Today no other path creates `restock_request` rows; purchasing only fulfils them (`restock-request.typeorm-repository.ts:15-23`). While P-3 step 1 waits on item locks held by an order-send or receive, ticks and close wait on the shift lock too — accepted (short).
    - **Note** = `ปิดกะ HH:mm · d <เดือนย่อ>`: `HH:mm` = the shift's `opened_at` + 7 h read with `getUTCHours` / `getUTCMinutes`, each zero-padded to 2 digits (Asia/Bangkok, no DST); `d` = the `business_date` day without padding; month from `business_date`; Thai month abbreviations `ม.ค. ก.พ. มี.ค. เม.ย. พ.ค. มิ.ย. ก.ค. ส.ค. ก.ย. ต.ค. พ.ย. ธ.ค.` — e.g. `ปิดกะ 18:00 · 9 ธ.ค.` (PS1 label; Field, triage, 2026-12-12). No `Intl` / ICU dependency.
    - Log after commit with `new Logger(ShiftRestockService.name).log(...)`: `shift.restock_requested shiftId=<id> requested=<n> alreadyRequested=<m>` — ids and counts only.
    - `staffId` is not passed anywhere (P-3); the controller needs no `@CurrentUser()` on this route.
  - **P-5 Permission (PS4).** `GET /inventory/items` becomes `@RequireAnyPermission('inventory:manage', 'inventory:open_container', 'shift:manage')`; the description's `staffAccessAnyOf` lists the same three. `averageCost` stays for `inventory:manage` holders only (DR-048 A1). No new permission code, no migration.
  - **P-6 Accepted edges.** A receive that commits just before P-3 step 2 can leave a new pending row for a just-received item; a receive right after the checklist fulfils the new row although the answer said `requested`; a receive between step 2 and the answer leaves an item reported `alreadyRequested` with no open row — all accepted (stock just moved). The close does not read or change restock requests (ui.md `:95`).

## 10. Dry Run — walk the build steps (before Ready)
**Blockers:** none open. Two found by BR-10 and closed in Rev 1 (lock order → P-3 step 1 + AC 10; locked `stock-bar-read:120` → §9 e2e-change, Field approved in session).

Walked by a fresh subagent on `main` @ `ad746fd` (BR-1…BR-9), and by a second one for BR-10 (concurrency/tx + auth). Rows closed in Rev 1:

| Step | Touches | Needs → exists? | Would block / guess → resolved by |
|---|---|---|---|
| 0 | `test/shift-restock.e2e-spec.ts` (new) | `TestClock` / `bkk()` / Clock override / sessions in `shift.e2e-spec.ts:44-112` · `clearStaffAndVenue` deletes `restock_request` before `inventory_item` (`staff-session.ts:46-49`) · archive route `stock-items.controller.ts:96-107` · reorder body `items[].request` (`reorder.controller.ts:173-177`) | reorder field names wrong → AC 1 · `BULLEIT` is not low → items without opening fields (§6) · E body (C, no opening) → §6 · unknown uuid → `randomUUID()` · AC 7 rounds → H1–H3 |
| 1 | contracts | `UuidSchema = z.uuid()` · note body schema `shift.ts:89-99` | 400 messages → P-1 |
| 2 | inventory port, repo, service | port `restock-request.repository.port.ts:1-5` · repo `:8` · entity extends `BaseEntity` · `AuditSubscriber` stamps `created_by` (`audit.subscriber.ts:34-40`, global `ClsUserInterceptor` `app.module.ts:55`) · 5 fakes (not 3) | fakes → §4 · error class vs `DomainException` → P-3 (direct, `stock-item.service.ts:157`) · `staffId` unused → dropped (P-3, Field approved) · types home → §4 · lock order → P-3 step 1 |
| 3 | shift service, route, module, permission | no circular import (`InventoryModule` imports TypeORM, `RedisModule`, `IamModule`; nothing imports `modules/shift`) · `RequireAnyPermission` takes 3 codes · `canSeeCost` = `inventory:manage` only (`stock-item.service.ts:62-66`) | note padding → P-4 · log pattern → P-4 · `stock-bar-read:120` strict `missing` list → §9 e2e-change |
| 4 | OpenAPI | stub list `create-openapi-document.ts:101-104`, `:230-232` · `openapi:check` `package.json:34` | import + stub line → §4 |
| 5 | gates + proof | `seed:venue`, `demo-login` owner / manager | proof item body 400 (cost without qty) → §7 · `$!` / `cd -` bug → §7 subshell `exec` · re-run → `DROP DATABASE IF EXISTS` |
| 6 | design + handoff | shift design `:76`, stock design `:129` say `(itemIds, staffId)` | → planner hunks in the seed (§9) |

**BR-10 risk (tx + auth):**
- TX-1: open-shift lock + AC 7; close race AC 11.
- TX-2: **blocker → closed.** FK inserts take `FOR KEY SHARE` on `inventory_item` in insert order, while order-send / receive / cancel / count lock `FOR UPDATE` in id order (`stock-ledger.query.ts:4-10`; `stock-deduction.service.ts:101`, `receipt-recorder.service.ts:74`, `receipt-canceller.service.ts:45`, `stock-count.service.ts:202`) → deadlock risk. Fixed by P-3 step 1 (lock in id order first) + insert in id order + AC 10.
- TX-3: no unique index → no 23505 path.
- TX-4: log after commit; no external call; no notification listener for `restock_request` (enum value only, `notification.entity.ts:23`).
- TX-5: "same state" wording in P-2 (Field approved); AC 2 first row is the retry.
- TX-6: 5 fakes; e2e lists in §11 steps 2–3; handoff *Callers affected*.
- SEC-1: AC 8 (POST), AC 9 (GET widening; cost gate unchanged). **Blocker → closed:** `stock-bar-read.e2e-spec.ts:120` asserts the exact `missing` list → §9 e2e-change.
- SEC-2: single venue (`inventory_item` has no venue column); items reloaded and locked server-side; no client shift id.
- SEC-5: note = time + date; log = ids + counts.
- SEC-3, SEC-4, SEC-6: n/a.
- Notes accepted: shift-lock wait while item locks are busy (P-4); receive timing edges (P-6).

**Whole-brief checks**
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | contracts `lint typecheck test` · backend `lint typecheck test test:e2e openapi:check` (`app/backend/package.json:19-34`) · frontend / mobile `typecheck` | ✓ |
| B | Depends-on merged · no code-map overlap with briefs in flight | BRIEF-117 `2415ff7`, BRIEF-087 `3e141dd` ancestors of `main`. In flight: none touch `inventory` port / `shift` module files (checked `feat/BRIEF-*` worktrees) | ✓ |
| C | Design snapshot vs frontend | n/a — UI none | n/a |
| D | Run proof feasible — no external key; `demo-login` roles owner / manager (`demo-user.service.ts:22-45`) | §7 fixed (item body, pid, re-run) | ✓ |
| E | Every Read list section exists with exact rows | line refs re-checked by the walker (`stock-items.controller.ts:40,44` · `reorder.sql.ts:17-50,65-76` · `shift.sql.ts:44` · `iam-staff.e2e-spec.ts:284-291` · `inventory-items.e2e-spec.ts:38-50` · stock design `:80,:129` · ui.md `:95,:108`) | ✓ |

`Reviewed: subagent · standard · BR gaps 13 closed · 2026-12-12` · `BR-10 risk: subagent · strongest · 2 blockers, 2 gaps, 5 notes closed · 2026-12-12`

**Builder's choice**
| Item | Bound |
|---|---|
| File split, helper, SQL constant and private method names | code-map folders; one class per file (NEST-18, `check-class-files.mjs`) |
| Unit-test fakes and spec structure | `.spec.ts` files |
| e2e helper names, fixture item names, the AC 10 competing write (count submit or receive) | `shift-restock.e2e-spec.ts`; behaviour exactly §6 |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | e2e baseline on the untouched worktree; write `shift-restock.e2e-spec.ts` from §6 → red → lock commit (that file only) | baseline + red output in the handoff |
| 1 | Contracts P-1 + `shift.test.ts` cases (empty, 201, duplicate, non-uuid) + build | contracts gates green |
| 2 | Inventory: `restock-request.types.ts`, port + repository methods (lock in id order, open read, list insert), the five fakes, `RestockRequestService` (+ spec: unknown / archived → 404, open skipped, answer in `itemIds` order, insert in id order), export from `InventoryModule` | backend unit green; `inventory-items`, `purchasing-reorder`, `purchasing-receipts`, `purchasing-receipts-admin`, `stock-deduction` e2e green |
| 3 | Shift: `ShiftRestockService` (+ spec: no open shift, note text incl. `09:05` padding, call order lock → request, log after commit), route, `ShiftModule` imports `InventoryModule`; stock-items permission P-5; then the §9 e2e-change on `stock-bar-read.e2e-spec.ts:120` as its own commit with `Approved-by: Field (e2e-change)` | AC 1–11 green; `shift`, `route-permissions`, `stock-bar-read`, `stock-schema` e2e green |
| 4 | OpenAPI stub + regenerate; commit `docs/api/openapi.json` | `openapi:check` green |
| 5 | All §5 gates + §7 run proof | all green, outputs recorded |
| 6 | design *Slices* S② + *Code map* rows; handoff with *Callers affected* (`IRestockRequestRepository` + 5 fakes, `InventoryModule` exports, `ShiftModule` imports, `GET /inventory/items` permission + `stock-bar-read` e2e-change) | handoff written |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). Field (triage, in session): owner-accepted oversize (tx + auth) · any active item · ids-only result · auto note. |
| 1 | 2026-12-12 | Dry Run: BR walk (13 gaps) and BR-10 (2 blockers, 2 gaps, 5 notes) closed — 5 fakes, reorder field names, item lock in id order (AC 10), close race (AC 11), `stock-bar-read:120` e2e-change, `staffId` dropped from the port, TX-5 wording, §7 fixes. Awaiting Field: e2e-change, `staffId` drop, TX-5 "same state". |
| 1 | 2026-12-12 | Field (in session): `stock-bar-read:120` e2e-change approved · `staffId` dropped from the port (shift design `:76`, stock design `:129` updated, carried by the seed) · TX-5 "same state" accepted. |
| 1 | 2026-12-12 | Ready — Field, in session ("Ready"); Implementer Claude Code. |
