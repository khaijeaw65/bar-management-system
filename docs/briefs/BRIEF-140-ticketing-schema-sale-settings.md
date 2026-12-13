# BRIEF-140 — Ticket tables, door permission and sale settings on the event (ticketing slice T①)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: ticketing` → [requirements](../features/ticketing/requirements.md) R2 R3 · [design](../features/ticketing/design.md) *Slices* T① |
| **Status** | Ready · **Revision** 2 |
| **Depends on** | events E① — BRIEF-093 (merged, `event.max_per_order` / `max_per_phone` exist: `1764100000000-EventsCore.ts:207-208`) · **Unblocks** T② (BRIEF-141), T④ (BRIEF-143), T⑧ (BRIEF-145) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: standard / high (4 e2e files) · audit: standard / medium |
| **Flags** | new tables + a permission seed (not hard: no existing row changes) · shared contract (`tickets.ts`, used by T②–T⑧) |

## 1. Goal
The database gets the two ticket tables, door staff get the `ticket:check_in` permission, and the owner can set a ticketed event's sale settings — price, early bird, seats, max per order, max per phone — through the existing event edit (`PATCH /events/:id`). Seats can never be set below tickets sold plus seats held right now. It also puts the shared ticket contract (`@bar/contracts` `tickets.ts`) on `main` so the hold, slip, door and screen briefs build against one file. Requirements: R2 (capacity, one price + early bird), R3 (caps per order / per phone, set per event).

## 2. Scope
**In:**
- One migration: `ticket_hold`, `ticket` exactly as `docs/schema.sql` §14 (`:965-996`), the `trg_ticket_hold_updated_at` trigger, and the `ticket:check_in` seed for Owner, Manager and Staff (P-1, P-2).
- `EventWriteSchema` / `EventSchema` gain the six sale fields and two counts; `PATCH /events/:id` and `POST /events` save them with the P-4 rules; the capacity check runs under the event row lock the edit already takes.
- New contracts file `tickets.ts` (P-5), 7 error codes (P-3), the permission code and its catalog row (P-2), the new error data shapes in the backend `ErrorData` union.
- Test helper cleanup (`staff-session.ts`), frontend event mocks gain the new `Event` fields (typecheck only), regenerated `docs/api/openapi.json`.

**Out:**
- Any ticket endpoint — holds T② (BRIEF-141), slip → issue T③ (BRIEF-142), door + report T④ (BRIEF-143).
- `PublicEventSchema` (the public event list) — unchanged here; Field approved adding it (Q6) — raised as DR-066 (Pending); BRIEF-141 builds it once DR-066 is approved.
- The editor's ขายตั๋ว section on the web — T⑧ (BRIEF-145).
- `docs/schema.sql` / `docs/erd.html` — the tables are already in §14; the *Built* tag is flipped by the docs ERD pass, not by this brief.
- Phone purge of `ticket_hold` — T② (it writes the first phone).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Migrations run on a database at `main` | `ticket_hold` and `ticket` exist with the §14 columns, checks and unique constraints (`ticket.code_hash` unique, `(event_id, short_code)` unique); `trg_ticket_hold_updated_at` exists; `ticket` has no trigger (no `updated_at`). `down` removes both tables and the `ticket:check_in` permission and grants; `up` runs again cleanly. |
| 2 | Migrations run · Owner, Manager and Staff sessions | `ticket:check_in` is granted to the policies `…a0001`, `…a0002`, `…a0003`; each `GET /api/me/permissions` lists it. |
| 3 | Owner `POST /api/events` kind `ticketed` with `ticketPrice '300.00'`, `earlyBirdPrice '250.00'`, `earlyBirdUntil` (before `startsAt`), `capacity 80`, `maxPerOrder 6`, `maxPerPhone 10` | 201; the body carries those six values plus `ticketsSold 0`, `ticketsHeld 0` |
| 4 | Owner `PATCH /api/events/:id` (whole form as today) **without** any sale key on an event that has sale values | 200; stored sale values unchanged (absent key = keep, P-4) |
| 5 | Owner `PATCH` with `capacity 60` on a ticketed event with 68 `ticket` rows and unexpired `held` holds totalling 4 seats (plus 1 expired hold of 3 and 1 `rejected` hold of 2) | 400 `VALIDATION_ERROR`, message `ต้องไม่น้อยกว่า 72 (ขายแล้ว 68 + ถือที่อยู่ 4)`, `data { field: 'capacity', minimum: 72, sold: 68, held: 4 }`; nothing saved · same with `capacity 72` → 200 |
| 6 | A create / edit body breaks a P-4 rule (early bird price without date or the reverse; early bird price ≥ price; early bird date not before `startsAt`; `maxPerOrder` > `maxPerPhone`; caps 0 or 51; capacity 0; `open` event with a price / capacity / early bird) | 400 `VALIDATION_ERROR`, nothing written |
| 7 | `GET /api/events` with the AC 5 event | the event carries the sale fields, `ticketsSold 68`, `ticketsHeld 4`; an `open` event carries `null` price / early bird / capacity, its stored caps, and `0` / `0` |
| 8 | `@bar/contracts` builds | `tickets.ts` exports every P-5 schema; the P-3 codes parse in `ErrorCodeSchema`; `PERMISSION_CODES` has 30 entries |

**AC changes, Rev 2**
| AC | Was | Now | Cause | Reason |
|---|---|---|---|---|
| 7 | `GET /api/events` **and `GET /api/events/:id`** | `GET /api/events` only | No `GET /events/:id` route exists (`events.controller.ts` has `GET /events` and `GET /events/:id/report` only), and §4 says "no route change" — found at Step 5 when the case answered 404 | Field chose option A in session, 2026-12-13: drop the detail half; one event's body with the sale fields and counts is already proven by the `POST` / `PATCH` 200 bodies (AC 3, AC 5). No new endpoint. Lesson `BRIEF-140-L-1` |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/providers/database/migrations/1764500000000-TicketingCore.ts` (new) | P-1 DDL, P-2 seed, `up` / `down` |
| `app/backend/src/providers/database/migrations.ts` | import + register `TicketingCore1764500000000` last |
| `app/backend/test/staff-session.ts` | `clearStaffAndVenue`: `DELETE FROM ticket`, then `DELETE FROM ticket_hold`, both before `DELETE FROM event` (`:59`) |
| `app/packages/contracts/src/schemas/tickets.ts` + `tickets.test.ts` (new) · `src/index.ts` (after `stock.js`) | P-5 |
| `app/packages/contracts/src/schemas/events.ts` · `events.test.ts` | P-4 sale fields on `EventWriteSchema` / `EventSchema`, `CapacityBelowSoldDataSchema` |
| `app/packages/contracts/src/schemas/errors.ts` | P-3 codes, appended after `EXPENSE_NOT_MANUAL` |
| `app/packages/contracts/src/schemas/permissions.ts` · `permissions.test.ts` | + `ticket:check_in` last (29 → 30) |
| `app/packages/contracts/src/schemas/iam-admin.ts` | catalog row (P-2) |
| `app/backend/src/common/filters/http-exception/http-exception.types.ts` | `ErrorData` union + `CapacityBelowSoldData`, `HoldLimitData`, `SoldOutData`, `TicketUsedData` (P-5) |
| `app/backend/src/modules/events/domain/events.types.ts` · `domain/ports/event.repository.port.ts` | sale fields on `IEventFields` / `IEventRecord`; new port method `ticketCounts(eventId): Promise<{ sold: number; held: number }>` |
| `app/backend/src/modules/events/infrastructure/persistence/event.sql.ts` · `event.typeorm-repository.ts` · `event.entity.ts` | select / insert / update the six columns (`EVENT_SELECT` `:9`), the P-4 count SQL, entity columns (the comment at `event.entity.ts:5-8` goes) |
| `app/backend/src/modules/events/application/event.service.ts` · `event-sale-fields.ts` (new, + spec) | P-4 merge + rules + capacity check inside `saveEvent` (`:68`) after `getEditableEvent`; `present` adds the counts |
| `app/backend/src/modules/events/infrastructure/http/events.controller.ts` | `ApiOperation` text of create / PATCH names the sale rules (no route change) |
| `app/backend/scripts/create-openapi-document.ts` (only if a stub needs the new port) · `docs/api/openapi.json` | regenerate with `pnpm --filter @bar/backend openapi:export` |
| `app/frontend/src/mocks/events.ts` | mock `Event` objects gain the 8 new fields (typecheck) — no screen change |
| `app/backend/test/tickets-schema.e2e-spec.ts` · `events-sale-settings.e2e-spec.ts` (new) | AC 1–2 · AC 3–7 |
| `app/backend/test/iam-seed.e2e-spec.ts` · `updated-at-trigger.e2e-spec.ts` · `iam-guard.e2e-spec.ts` · `iam-staff.e2e-spec.ts` · `events-schema.e2e-spec.ts` | locked e2e edits (P-6) |
| `app/backend/src/modules/events/application/event.service.spec.ts` (`:19-40`) · `whole-bar-reservation.service.spec.ts` (`:190-229`) | `IEventRepository` fakes gain `ticketCounts` (typecheck) |
| `app/packages/contracts/src/schemas/api-error.ts` | `ApiErrorDataSchema` union (`:18`) gains the 4 new data schemas |
| `docs/features/ticketing/design.md` | last step: *Slices* row T① marked built; *Code map* contracts row names `schemas/tickets.ts`; Q-answers that change Contracts (§9 unlock) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/ticketing/requirements.md` | R2 · R3 · I-2 | sale rules, caps |
| `docs/features/ticketing/design.md` | *Contracts* P1 (all three bullets), P2 (endpoint + Errors lines), *Permission* · *Contract additions* (all bullets) · *Rules* · *Slices* row T① | what to build against |
| `docs/features/events-reservations/ui.md` | *Action table* row "Events CRUD / publish" (`:72`) | the 400 inline seats error |
| `docs/features/events-reservations/design-source/CD-20/project/Screen.dc.html` | the `ED = {…}` block (`seatsErr`, `tkHint`) and the ขายตั๋ว section | field names, seats error copy |
| `docs/schema.sql` | §14 `:960-996` | exact DDL to copy |
| `app/backend/src/providers/database/migrations/1764100000000-EventsCore.ts` | `seedPermissions` `:91-108`, `down` `:80-89` | seed / down pattern |
| `app/backend/src/modules/events/application/event.service.ts` | `saveEvent` `:66-75`, `getEditableEvent`, `toFields`, `present` | where the rules go |
| `docs/rules/backend.md` | NEST-50–56, NEST-70, NEST-71 | file size, injections, SQL |

## 5. Gates
**Setup** (fresh worktree, zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Local gates** (affected checks + this brief's e2e files only):
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test -- --maxWorkers=50%
pnpm --filter @bar/backend test:e2e -- test/tickets-schema.e2e-spec.ts test/events-sale-settings.e2e-spec.ts test/iam-seed.e2e-spec.ts test/updated-at-trigger.e2e-spec.ts test/events-cms.e2e-spec.ts test/iam-guard.e2e-spec.ts test/iam-staff.e2e-spec.ts test/events-schema.e2e-spec.ts
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/mobile typecheck
```
Run e2e with no dev backend running (the suite flushes Redis DB 0).
**CI:** the full suite, read with `bash scripts/field-kit/ci-wait.sh` after S, each fix and H.

**In flight:** none in code — BRIEF-133 and BRIEF-137 are merged (`main` @ `66342e0`); `ShiftOpenTabCount1764400000000` is the last migration and is already in the `updated-at-trigger` chain, so `TicketingCore1764500000000` goes after it. Other sessions append to the same shared files (shift, staff app). Before S: `git fetch && git merge origin/main`; keep both sides of each append in `migrations.ts`, `errors.ts`, `permissions.ts` (set `permissions.test.ts` to the merged total) and the `updated-at-trigger` chain; rerun `openapi:export` (never hand-merge `openapi.json`).

## 6. Acceptance test plan  *(e2e)*
Executor writes the 2 new specs and the P-6 edits at Step 0, runs them red, and commits them as `test(BRIEF-140): acceptance (red)` with trailer `Approved-by: Field (e2e-change)` (P-6 edits two locked specs). `staff-session.ts` is **not** in the lock (Step 2). Setup mirrors `test/finance-schema.e2e-spec.ts` (app, `runMigrations`, `insertStaff` / `staffSession`, Redis `flushdb`, file-local `registeredMigration`). Every spec inserts an Owner first (`insertStaff(ds, 'Beam', 'เจ้าของ')`) — `PermissionsGuard` enforces only once an Owner exists. Ticket rows in AC 5 are inserted by SQL: one `ticket_hold` row `status 'paid'` qty 68 with 68 `ticket` rows (`code_hash` = 64 hex chars from `md5(i::text) || md5((i + 1000)::text)`, `short_code` = `'T' || lpad(i::text, 5, '0')`), one `held` hold qty 4 `expires_at = now() + interval '10 minutes'`, one `held` qty 3 `expires_at = now() - interval '1 minute'`, one `rejected` qty 2 `expires_at = now() + interval '10 minutes'`; every hold `phone_purge_at = now() + interval '30 days'`, `qr_payload 'x'`, `unit_price 300.00`, `amount` = qty × 300.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | migrated test DB | query `information_schema.columns`, `pg_constraint`, `pg_trigger` | both tables with the §14 columns and nullability; `ticket_hold_status_check`, `ticket_hold_qty_check`; unique on `ticket.code_hash` and `(event_id, short_code)`; `trg_ticket_hold_updated_at` only | `tickets-schema.e2e-spec.ts` |
| 1 | migrated | `registeredMigration('TicketingCore1764500000000')`: `down` in `try`, assert gone, `up` in `finally` | after `down`: no tables, no `ticket:check_in` permission or grant · after `up`: row-1 assertions pass | same |
| 2 | Owner · Manager (`ผู้จัดการ`) · Staff (`พนักงาน`) | `policy_permission` ⨝ `permission` by fixed policy ids · `GET /api/me/permissions` for each | `ticket:check_in` on `…a0001`, `…a0002`, `…a0003` · listed for all three | same |
| 3 | Owner · category `DJ` | `POST /api/events` AC 3 body (`startsAt` = now + 10 days 20:00, `earlyBirdUntil` = now + 5 days) | 201 with the six values, `ticketsSold 0`, `ticketsHeld 0`; `SELECT … FROM event` shows them | `events-sale-settings.e2e-spec.ts` |
| 4 | the AC 3 event | `PATCH` whole form with no sale keys, `title 'Vinyl Night vol.4 (แก้)'` | 200; title changed; six sale values unchanged | same |
| 5 | the AC 3 event + the SQL fixture above | `PATCH` `capacity 60` · then `capacity 72` | 400 `VALIDATION_ERROR` with the exact message and `data` · 200 `capacity 72` | same |
| 6 | Owner · for the `PATCH` half a **fresh** ticketed event with every sale field null (so nothing stored fills a gap) | 9 bodies on `POST` and the same on `PATCH`: early bird price only · date only · `earlyBirdPrice '300.00'` with price `'300.00'` · `earlyBirdUntil` = `startsAt` · `maxPerOrder 11, maxPerPhone 10` · `maxPerOrder 0` · `maxPerPhone 51` · `capacity 0` · kind `open` with `ticketPrice '100.00'` | 400 `VALIDATION_ERROR` each; `event` row count / patched row unchanged | same |
| 7 | AC 5 event (capacity 72) · one `open` event | `GET /api/events` | sale fields as stored, `ticketsSold 68`, `ticketsHeld 4` · open: `ticketPrice null`, `earlyBirdPrice null`, `earlyBirdUntil null`, `capacity null`, `maxPerOrder 6`, `maxPerPhone 10`, `0` / `0` | same |

AC 8 is proven by `tickets.test.ts` / `permissions.test.ts` (unit, Step 1), not e2e. Cases already true before the build: none (no tables, no permission, no sale keys — `strictObject` refuses them). `iam-seed` and `updated-at-trigger` go red on the missing permission / trigger.

## 7. Run proof  *(runproof)*
From the repo root, with `app/backend/.env` from `.env.example` (`PORT=3011`, `NODE_ENV=local` → demo login on). Expected results in the table below.
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
(cd app/backend && pnpm migration:run && pnpm seed:venue && pnpm seed:staff)
(cd app/backend && { pnpm start:dev > /tmp/api.log 2>&1 & echo $! > /tmp/api.pid; })
until curl -sf localhost:3011/api/health > /dev/null; do sleep 2; done
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
START=$(node -pe 'new Date(Date.now() + 10 * 864e5).toISOString()')
END=$(node -pe 'new Date(Date.now() + 10 * 864e5 + 5 * 36e5).toISOString()')
EB=$(node -pe 'new Date(Date.now() + 5 * 864e5).toISOString()')
EV=$(curl -s -b /tmp/j -H 'content-type: application/json' -d "{\"kind\":\"ticketed\",\"categoryId\":null,\"title\":\"Vinyl Night vol.4\",\"posterKey\":null,\"description\":null,\"startsAt\":\"$START\",\"endsAt\":\"$END\",\"performer\":\"DJ Mod\",\"performerFee\":null,\"ticketPrice\":\"300.00\",\"earlyBirdPrice\":\"250.00\",\"earlyBirdUntil\":\"$EB\",\"capacity\":80,\"maxPerOrder\":6,\"maxPerPhone\":10}" localhost:3011/api/events | node -pe 'JSON.parse(require("fs").readFileSync(0)).data.id')
test -n "$EV"
curl -s -b /tmp/j localhost:3011/api/events | node -pe "JSON.stringify(JSON.parse(require('fs').readFileSync(0)).data.find((e) => e.id === '$EV'))"
curl -s -b /tmp/j -X PATCH -H 'content-type: application/json' -d "{\"kind\":\"ticketed\",\"categoryId\":null,\"title\":\"Vinyl Night vol.4\",\"posterKey\":null,\"description\":null,\"startsAt\":\"$START\",\"endsAt\":\"$END\",\"performer\":\"DJ Mod\",\"performerFee\":null,\"maxPerOrder\":11}" "localhost:3011/api/events/$EV"
curl -s -c /tmp/s -H 'content-type: application/json' -d '{"role":"staff"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/s localhost:3011/api/me/permissions
```
| Command | Expected |
|---|---|
| `GET /events` (the `$EV` row) | `ticketPrice "300.00"`, `capacity 80`, `ticketsSold 0`, `ticketsHeld 0` |
| `PATCH` `maxPerOrder 11` | 400 `VALIDATION_ERROR` (11 > stored `maxPerPhone 10`) |
| staff `GET /me/permissions` | lists `ticket:check_in` (demo roles: `DemoLoginRoleSchema` `auth.ts:42`) |

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `docs/features/ticketing/design.md` — *Slices* row T①, *Code map* contracts row, and the *Contract additions* lines Field's answers to Q1–Q5 change · the locked e2e files in P-6.
- **Pre-decided:**
  - **P-1 Migration** `1764500000000-TicketingCore.ts`: `CREATE TABLE ticket_hold` and `CREATE TABLE ticket` copied from `docs/schema.sql:965-996` (columns, checks, `UNIQUE`, FKs, defaults), no other index; trigger `trg_ticket_hold_updated_at` on `ticket_hold` the way `EventsCore` attaches `EVENTS_TRIGGERS` (`1764100000000-EventsCore.ts:3`). `down`: drop `ticket`, then `ticket_hold` (the trigger goes with the table), then delete the grants and the permission. Source: design P1 rev 2, Field, in session, 2026-12-09.
  - **P-2 Permission** `ticket:check_in`: `INSERT INTO permission ('ticket','check_in') ON CONFLICT DO NOTHING`; grant to `00000000-0000-4000-8000-0000000a0001`, `…a0002`, `…a0003` (pattern `EventsCore.ts:96-108`). Contracts: append `'ticket:check_in'` last, after `'finance:manage'`; catalog row `{ resource: 'ticket', label: 'ตั๋ว', actions: [{ code: 'ticket:check_in', label: 'ตรวจตั๋ว' }] }` after the `finance` row. Source: design *Permission* (Staff, Manager, Owner), Field, in session, 2026-12-09 · action label = `ui.md` *Messages* "ต้องใช้สิทธิ์ ตรวจตั๋ว (ticket:check_in)" (CD-23 approved 2026-12-11) · resource label `ตั๋ว`: approved — Field, in session, 2026-12-13 ("OK on all recommendations").
  - **P-3 Error codes** appended to `ErrorCodeSchema`: `SOLD_OUT` (409) · `HOLD_LIMIT` (409 — Q1) · `HOLD_EXPIRED_SOLD_OUT` (409) · `TICKET_USED` (409) · `TICKET_WRONG_EVENT` (409) · `TICKET_NOT_FOUND` (404) · `SLIP_AMOUNT_MISMATCH` (422 — Q3). `SLIP_ALREADY_USED` and `BOT_CHECK_FAILED` exist (`errors.ts:29,56`). This brief only adds the codes; T②–T④ throw them. Source: design P2 *Errors* + *Contract additions* PS1, PS2, PS4, Field, 2026-12-09 / 2026-12-10.
  - **P-4 Sale fields** (Q2):
    - `EventWriteSchema` gains **optional** keys: `ticketPrice` (`MoneyInputSchema` nullable) · `earlyBirdPrice` (`MoneyInputSchema` nullable) · `earlyBirdUntil` (`IsoDateTimeSchema` nullable) · `capacity` (int 1–10000, nullable) · `maxPerOrder` (int 1–50) · `maxPerPhone` (int 1–50). Absent on `PATCH` = keep the stored value; absent on `POST` = `null` (price, early bird, capacity) or the DB default (6 / 10). Optional so the current web editor (BRIEF-111, `app/frontend/src/app/pos/reservations/events/_lib/form.ts`) keeps working until T⑧.
    - Rules on the merged values (stored + body), checked in `event-sale-fields.ts` in **both** `insertEvent` (`:57`) and `saveEvent`, all 400 `VALIDATION_ERROR` with these messages: `earlyBirdPrice` and `earlyBirdUntil` both null or both set (`ใส่ราคา early bird และวันสิ้นสุดให้ครบ`) · `earlyBirdPrice` < `ticketPrice` (`ราคา early bird ต้องน้อยกว่าราคาปกติ`) · `earlyBirdUntil` < `startsAt` (`early bird ต้องจบก่อนวันงาน`) · `maxPerOrder` ≤ `maxPerPhone` (`สูงสุดต่อครั้งต้องไม่เกินสูงสุดต่อเบอร์`) · kind `open` with a **non-null** price / early bird / capacity in the body → `อีเวนต์เปิดปกติไม่มีการขายตั๋ว`; a body with kind `open` and those keys absent saves them as `null` whatever is stored (a ticketed draft switched to เปิดปกติ drops its sale values; caps are kept, unused). Range messages on the schema: caps `ใส่ได้ 1–50 ใบ`, capacity `จำนวนที่นั่งต้องเป็น 1–10000`. On `POST` an absent cap is taken as 6 / 10 for the check (the DB defaults). A `ticketed` event may be saved and published without price or capacity; T② treats such an event as not on sale.
    - **Capacity check** in `saveEvent` after `getEditableEvent` (row already `FOR UPDATE`, the lock T② takes — I-2): when the merged `capacity` is not null and `capacity < sold + held` → 400 `VALIDATION_ERROR`, message `ต้องไม่น้อยกว่า {sold + held} (ขายแล้ว {sold} + ถือที่อยู่ {held})` (CD-20 `Screen.dc.html` `seatsErr`), `data { field: 'capacity', minimum, sold, held }` (`CapacityBelowSoldDataSchema`). `sold` = `count(*) FROM ticket WHERE event_id = $1`; `held` = `COALESCE(sum(qty), 0) FROM ticket_hold WHERE event_id = $1 AND status = 'held' AND expires_at > now()` — one SQL with two scalar subqueries in `event.sql.ts`.
    - `EventSchema` gains `ticketPrice` (`MoneySchema` nullable) · `earlyBirdPrice` · `earlyBirdUntil` (`IsoDateTimeSchema` nullable) · `capacity` (int nullable) · `maxPerOrder` · `maxPerPhone` (int) · `ticketsSold` · `ticketsHeld` (int ≥ 0, same SQL). `GET /events` computes the counts in the list SQL (one `LEFT JOIN LATERAL` or scalar subqueries — Builder's choice), not one query per event.
    - Source: design *Contract additions* "Sale settings … via `PATCH /events/:id`" (CD-23 F5, CD-20 F7) and *Slices* T① "seats ≥ sold + unexpired holds", Field, 2026-12-10 / 2026-12-11 · events `ui.md:72` "400 (seats below sold + holds → inline)" · ranges, the both-or-neither and `open` rules, optional keys, `data` shape: approved with Q2 — Field, in session, 2026-12-13 ("OK on all recommendations").
  - **P-5 Contract `tickets.ts`** (codes and fields come from the design lines named; shapes, `eventId` in the check-in body and the token rule approved with Q4 / Q5):
    - `TicketCodeSchema` = `z.string().trim().toUpperCase().regex(/^[A-HJ-NP-Z2-9]{6}$/, 'รหัสตั๋วต้องมี 6 ตัว')` (alphabet R1: 24 letters without I / O + digits 2–9 = 32).
    - `CreateTicketHoldSchema` (`POST /public/events/:id/holds`) = `z.strictObject({ buyerName: trimmed 1–100 ('กรุณากรอกชื่อ'), buyerPhone: trimmed /^[0-9+\- ]{6,20}$/ ('เบอร์โทรไม่ถูกต้อง', same as `RequestPhoneSchema` `reservations.ts:41`), qty: int 1–50, consent: z.literal(true), turnstileToken: string 1–2048 })`.
    - `TicketHoldSchema` (201 body) = `{ id, eventId, qty, unitPrice: MoneySchema, amount: MoneySchema, qrPayload: string, expiresAt: IsoDateTimeSchema, status: 'held'|'paid'|'rejected' }`.
    - `HoldLimitDataSchema` = `{ reason: z.enum(['per_order','per_phone','rate']), remaining: int ≥ 0 }` (PS2) · `SoldOutDataSchema` = `{ available: int ≥ 0 }` (PS6).
    - `TicketSlipSchema` = the existing `VerifySlipSchema` (`payments.ts:100`), re-exported under this name.
    - `TicketPurchaseSchema` (slip 200 body) = `{ holdId, eTicketToken: string, tickets: TicketViewSchema[] }` (**Q5**).
    - `TicketViewSchema` = `{ shortCode: string, checkedInAt: IsoDateTimeSchema | null }` · `PublicETicketSchema` (`GET /public/tickets/:token`) = `{ event: { id, title, startsAt, endsAt, posterUrl: string | null }, buyerName, tickets: TicketViewSchema[] }` — no phone.
    - `TicketCheckInSchema` (body) = `z.strictObject({ eventId: UuidSchema, code: TicketCodeSchema })` (**Q4**) · `TicketCheckInResultSchema` = `{ shortCode, buyerName, position: int, holdQty: int, checkedInAt, otherUnused: string[] }` (PS5; "ใบที่ 1 / 2" = `position` / `holdQty`) · `TicketUsedDataSchema` = `{ checkedInAt, checkedInByName: string | null }` ("เช็กอิน 20:14 โดย แนน").
    - `TicketSearchQuerySchema` = `{ eventId: UuidSchema, q: trimmed 2–50 }` · `TicketSearchRowSchema` = `{ shortCode, buyerName, phoneLast4: string | null, checkedInAt: IsoDateTimeSchema | null }` · `TicketSearchListSchema` = array.
    - The report schema is added by T④ (only T⑥ reads it).
    - Source: design P2 endpoints + *Contract additions* PS2, PS4–PS6, code alphabet, Field, 2026-12-09 / 2026-12-10 · `ui.md` *Messages* (door copy) · token per ticket and `eventId` in the check-in body: approved with Q4, Q5 — Field, in session, 2026-12-13 ("OK on all recommendations").
  - **P-6 Locked e2e edits** (Step 0, `Approved-by: Field (e2e-change)`): `iam-seed.e2e-spec.ts:59-65` Staff expectation + `'ticket:check_in'` (Manager's is a filter of `PERMISSION_CODES` and needs no edit) · `iam-guard.e2e-spec.ts:182` Manager count `toHaveLength(26)` → `27` · `iam-staff.e2e-spec.ts:150, :229, :233, :415` Staff count `toHaveLength(14)` → `15` · `events-schema.e2e-spec.ts:84-100` runs `EventsCore.down` (bare `DROP TABLE event`, `EventsCore.ts:68`) while `ticket_hold` / `ticket` point at `event` → it gains `TicketingCore1764500000000` from the registry: its `down` before `EventsCore.down`, its `up` after `EventsCore.up` · `updated-at-trigger.e2e-spec.ts` `TRIGGERED_TABLES` (`:25-59`) + `'ticket_hold'`, and its down / up chain (`:218-250`) gains `TicketingCore1764500000000` found through the registry: `down` first, `up` last. Source: approved — Field, in session, 2026-12-13 ("OK on all recommendations") (same kind as BRIEF-122 P-8).

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief and the repo (`main` @ `66342e0`), 2026-12-13.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 2 new specs · `iam-seed.e2e-spec.ts:59-65` · `updated-at-trigger.e2e-spec.ts:25-59, :206-250` | `registeredMigration` (`finance-schema.e2e-spec.ts:184`) · `insertStaff` / `staffSession` (`staff-session.ts:7,24`) | `iam-guard.e2e-spec.ts:182` (26), `iam-staff.e2e-spec.ts:150,229,233,415` (14), `events-schema.e2e-spec.ts:84-100` (`EventsCore.down` with FK tables) → **P-6 + §4 + §5 extended** · AC 6 `PATCH` half merged with stored values → **§6 row says a fresh event** |
| 1 | `tickets.ts` (new) · `index.ts` · `events.ts:49-85` · `errors.ts:66` · `permissions.ts:34` · `iam-admin.ts:93` | `MoneySchema`, `IsoDateTimeSchema`, `UuidSchema`, `VerifySlipSchema` (`payments.ts:100`) ✅ · `MoneyInputSchema` is file-local (`events.ts:7`) — same file, fine | `ApiErrorDataSchema` union (`api-error.ts:18`) → **§4 row added** |
| 2 | migration (new) · `migrations.ts` (tail `ShiftOpenTabCount1764400000000`) · `staff-session.ts:59` | trigger pattern `EventsCore.ts:3`, seed `:91-108`, schema `:965-996` ✅ | — |
| 3 | `events.types.ts` · port · `event.sql.ts:9,23` · `event.typeorm-repository.ts:63` · `event.entity.ts` | `lockById` uses `FOR UPDATE OF e` → counts in a separate query ✅ (P-4 says one SQL with two subqueries, separate from the lock) | fakes `event.service.spec.ts:19-40`, `whole-bar-reservation.service.spec.ts:190-229` → **§4 row added** |
| 4 | `event-sale-fields.ts` (new) · `event.service.ts:57,66-75,137,157` · `http-exception.types.ts:14-27` | `DomainException(…, errorData)` ✅ · 176 lines, 4 injections (NEST-70/71 room) ✅ | POST path, kind change to open, absent caps on POST → **P-4 states all three** · messages → **P-4 gives them** |
| 5 | controller text · `openapi.json` · `frontend/src/mocks/events.ts:60-82` | `EventService` stubbed `{}` (`create-openapi-document.ts:221`) — no script edit ✅ · `mocks/events.test.ts:7` parses `EventSchema` | mock needs all 8 fields → in §4 already · frontend `test` → **added to §5** |
| 6 | gates · §7 · design.md | all scripts exist ✅ | dev server left running, empty `$EV` → **§7 stores the pid, `test -n "$EV"`, Step 6 kills it** |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | contracts / backend / frontend / mobile `package.json` · backend `test:e2e`, `openapi:export`, `openapi:check` (`:23,:33-34`) | ✅ |
| B | Depends-on merged · no overlap in flight | BRIEF-093 merged · 133 / 137 merged · open 134–136 / 138 touch none of §4 | ✅ |
| D | Run proof feasible | demo login roles (`auth.ts:42`), port `.env.example` | ✅ |
| E | Read list sections exist | all named sections present; `Screen.dc.html` is one long line — read the `ED = {…}` block with `grep -o` | ✅ |

`Reviewed: subagent · standard · BR gaps 9 closed · 2026-12-13` — no hard flag, no BR-10 run. Q1–Q9 and every item that was marked *proposed* answered by Field on 2026-12-13.

**Builder's choice**
| Item | Bound |
|---|---|
| File split inside `app/backend/src/modules/events/**`, private helper names, SQL text of the counts | inside the module; `event.service.ts` stays ≤ 300 lines and ≤ 5 injections (NEST-70, NEST-71); no new exports |
| How `GET /events` computes the counts | one SQL statement for the list |
| Unit-test structure | `*.spec.ts` beside the file |

## 11. Build steps (ordered steps, never "phases" · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the 2 specs + P-6 edits from §6 → run → red → lock commit `test(BRIEF-140): acceptance (red)` (trailer `Approved-by: Field (e2e-change)`), push | red assertion output in handoff |
| 1 | Contracts: `tickets.ts` + test, barrel, sale fields + `CapacityBelowSoldDataSchema` in `events.ts` + test, 7 error codes, `ticket:check_in` + count 30, catalog row | contracts lint / typecheck / test green |
| 2 | Migration `TicketingCore1764500000000` + register in `migrations.ts`; `staff-session.ts` delete lines | `tickets-schema`, `updated-at-trigger`, `iam-seed` green |
| 3 | Domain + persistence: types, port `ticketCounts`, `event.sql.ts` select / insert / update / counts, entity columns | backend unit + typecheck green |
| 4 | Application: `event-sale-fields.ts` + spec, `event.service.ts` merge + rules + capacity check + `present`; `ErrorData` union | unit green |
| 5 | HTTP text + `openapi:export`; `app/frontend/src/mocks/events.ts` new fields | `events-sale-settings`, `events-cms` e2e green, `openapi:check`, frontend typecheck green |
| 6 | Gates + run proof (§7; end with `kill $(cat /tmp/api.pid)`) + `design.md` (§9 lines) | all green, proof recorded |

## Answered by Field (before Ready)
All nine answered with the recommended option — Field, in session, 2026-12-13 ("OK on all recommendations"). Q6 and Q7 lead to DRs (Q6 now, Q7 after the demo); Q9 is built by BRIEF-143.
| # | Question | Recommended |
|---|---|---|
| Q1 | `HOLD_LIMIT` status: design P2 says 429, *Contract additions* PS2 and `ui.md` say 409 | **409** — the later, approved CD-23 answer; the per-IP limiter keeps its own `RATE_LIMITED` 429 |
| Q2 | P-4 sale rules: optional keys (absent = keep), caps 1–50, `maxPerOrder ≤ maxPerPhone`, early bird both-or-neither and before the start, `open` events carry no price / seats, ticketed can be saved without price | approve as written |
| Q3 | Code for "slip amount ≠ hold amount" (PS3 gives the behaviour, not a code) | new `SLIP_AMOUNT_MISMATCH` 422 — `SLIP_AMOUNT_SHORT` is wrong when the guest paid more |
| Q4 | Check-in body: P2 says `{ code }`, but codes are unique per event only and `TICKET_WRONG_EVENT` needs the door's event | `{ eventId, code }` — the POS door page and the app's "pick event" step both know the event |
| Q5 | E-ticket link token: `ticket.code_hash` is per ticket, the page shows the whole purchase, and only hashes are stored (so a lost response cannot be re-sent) | one random token per ticket (32 bytes base64url as `guest-token.ts:4`, SHA-256 hex in `code_hash`); the slip response returns the first ticket's token; any ticket's token opens the purchase's page; re-sending the same slip for a paid hold gives the same tickets and codes with fresh tokens (old link stops working) — BRIEF-142 P-4 |
| Q6 | The buy page needs price, early bird and caps before a hold; no P2 endpoint returns them | add sale fields + `available` to `PublicEventSchema` (`GET /public/events`) in T② — a contract change beyond the slice wording, so it goes through `/new-dr` |
| Q7 | Changing the venue's PromptPay while ticket holds are unexpired: today's guard (`payment-guard.ts:22-25`) counts bill payments only, so a hold's QR can point at the old account and BRIEF-142 would reject the guest's slip as wrong receiver | accept for now (rare; the owner refunds by hand); counting unexpired holds in the guard is a venue-module change beyond the slice → `/new-dr` after the demo |
| Q8 | R5 purges only the phone: the buyer's name stays, and `phone_purge_at` is fixed at hold time (moving the event later does not move it) | accept both as written (R5 names the phone only) |
| Q9 | Door search (BRIEF-143) takes any `eventId`, so door staff could page through past buyers 50 at a time; PS7 meant door staff to get search, not the list | limit search to events whose `ends_at` is after now − 12 h (tonight's door), else 404 — or accept as written |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (Cowork, from design.md *Slices* T①); numbered 140 after BRIEF-139 was taken; Dry Run recorded, 9 gaps closed |
| 1 | 2026-12-13 | **Ready** — Field, in session, 2026-12-13 ("OK on all recommendations"): Q1 `HOLD_LIMIT` 409 · Q2 sale rules · Q3 `SLIP_AMOUNT_MISMATCH` 422 · Q4 check-in body `{ eventId, code }` · Q5 one token per ticket · Q6 public sale info via DR · Q7 accepted for now, DR after the demo · Q8 accepted · Q9 door search limited to recent events; every item marked *proposed* (P-2 resource label `ตั๋ว`, P-5 shapes, P-6 locked e2e edits) |
| 2 | 2026-12-13 | Build gap at Step 5 — AC 7, §6 row AC 7 and §7 run proof read the list instead of a `GET /events/:id` route that does not exist (*AC changes, Rev 2*); locked e2e change `baed8c2` · Source: Field, session, 2026-12-13 (option A) |
