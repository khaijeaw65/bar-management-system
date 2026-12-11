# BRIEF-093 — Events foundation: events schema, event setup, venue profile and the public read endpoints (events slice E①)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork (fallback Codex) |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) · [design](../features/events-reservations/design.md) *Slices* E① · [ui](../features/events-reservations/ui.md) *Action table* |
| **Status** | Ready · **Revision** 2 |
| **Depends on** | BRIEF-091 (purchasing ①) and BRIEF-092 (ML schema) — **both must be merged before the seed**: they edit the same migration registry, permission list, IAM catalog, error list, OpenAPI export and locked e2e counts. Every count below assumes both are merged. Also before the seed: the planning commit (this brief, `docs/schema.sql` §13 sync, `events-reservations/design.md`, `ticketing/design.md`, `erd.html`, `CLAUDE.md`, `AGENTS.md`) is on `main` (host tool, docs branch, `Approved-by: Field (session)`), and BRIEF-090 is merged or the seed rebases on it (shared: `create-openapi-document.ts`, `docs/api/openapi.json`, contracts `index.ts`, `api-error.ts`). · **Unblocks** E② E③ E⑧ · W1 W2 · ticketing T① |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high (owner-accepted oversize) |
| **Flags** | migration on existing rows (hard: `venue` column, `payment` column + FK) · auth (hard: two permission codes seeded; three session-less public routes) · new pattern (public, cached, session-less reads) — **owner-accepted oversize** (Field, in session, 2026-12-11: "One brief, accepted oversize" at E① triage) |

## 1. Goal
The owner (or a manager) sets up event nights, event categories and the venue's public profile, with photos. A guest's browser can read the venue profile, upcoming events and which nights are closed for a private booking, without signing in. The migration creates every events table, so later slices (bookings, requests, deposits, tickets) add code only. Requirements: R1, R3, R5 (public side), R18, R19, R20, R21; P4.

## 2. Scope
**In:**
- Migration `1764100000000-EventsCore.ts`: everything in `docs/schema.sql` §13 (`venue_profile`, `venue_photo`, `event_category`, `reservation`, `reservation_seat`, `event`, `reservation_payment`), `payment_refund`, `payment.reservation_payment_id` + its FK, the three `venue` booking columns (`booking_show_before_min`, `deposit_per_head`, `booking_horizon_months` — none exists on `main` yet), their indexes and `updated_at` triggers, the `event_category` seed, the `venue_profile` seed row, and the P4 permission seed (P-1…P-3).
- New `EventsModule` with 12 staff routes and 3 public routes (P-4).
- `VenueSettingsService.updateBookingSettings()` (the venue module owns the `venue` table; P-9).
- Contracts `events.ts`, 2 permission codes, an IAM catalog row, 4 error codes.
- `docs/api/openapi.json` regenerated (the export script lists the new controllers).

**Out:**
- Ticket sale fields on events (`ticket_price`, `capacity`, early bird, `max_per_order`, `max_per_phone` in the API) → ticketing T①. The columns are created here.
- Bookings, requests, confirm, arrive, deposits, fees → E②–E⑦. Their tables are created here and stay empty.
- Event report (`GET /events/:id/report`) → E⑧.
- Rate limiting of `/public/*` → E③ (Contract additions — E① triage).
- **Event cancel and unpublish:** not in P2 → logged as a spec gap in §10; status `cancelled` exists in the schema only.
- Gallery reorder: no P2 endpoint; new photos go last.
- All web screens → W1 (CMS), W2 (public page).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Migrations run on a database at `main` | Every table, index and `updated_at` trigger of P-1 exists with the DDL of `schema.sql` §13; `payment.reservation_payment_id` exists with FK `payment_reservation_payment_fk`; a `venue` row that existed before has `booking_show_before_min = 60`, `deposit_per_head` null, `booking_horizon_months = 6`; `event_category` holds Live · DJ · ธีมไนท์ · ดูบอล (sort 1–4); `venue_profile` holds one row named like the first venue. `down` removes all of it (existing `payment` rows keep their data); `up` runs again cleanly. |
| 2 | Migrations run | `event:manage` is granted to ทั้งหมด and จัดการร้าน; `reservation:write` to ทั้งหมด, จัดการร้าน and งานพนักงาน. An Owner's `GET /api/me/permissions` lists both. |
| 3 | Owner `POST /api/event-categories` · `PATCH` rename · `PATCH {isActive:false}` · `GET` | 201 · 200 · 200 · all categories, active and inactive, ordered by `sortOrder`, then name. A name an active category already uses (case and outer spaces ignored) → 409 `EVENT_CATEGORY_NAME_TAKEN`; an inactive category's name can be reused. |
| 4 | Owner `POST /api/events` with kind `open`, an active category, title, times, performer + fee (+ optional `Idempotency-Key`) | 201, status `draft`, fields echoed; a replay with the same key returns the same body and creates no second row. |
| 5 | Create / PATCH with `endsAt ≤ startsAt`, kind `private`, an inactive or unknown category, or a body that breaks P-5 | 400 `VALIDATION_ERROR`, nothing written |
| 6 | `POST /api/events/:id/publish` on a draft · again | 200 status `published` · 200 same body. `PATCH` on a published event keeps it published; changing `kind` of a published event → 409 `INVALID_STATE_TRANSITION`. |
| 7 | A confirmed whole-bar booking (`reservation` scope `whole_bar`, status `booked` or `arrived`) overlaps a **ticketed** event's time, and the event is created, patched or published | 409 `RESERVATION_CONFLICT`, nothing written. An `open` event on the same night → 201 / 200 (PS4 covers ticket sales only). |
| 8 | Owner `POST /api/venue-profile/image-upload-url {contentType}` | 200 `{ url, fields, key }` with a `tmp/` key (same shape as the menu upload) |
| 9 | Owner `PUT /api/venue-profile` with the whole form incl. a `tmp/` cover key, hours for 7 days, socials and the 3 booking settings | 200; profile saved, cover copied out of `tmp/` (`venue/cover/…`), `venue.deposit_per_head`, `booking_show_before_min` and `booking_horizon_months` updated; `GET` returns the same. A cover key that was never uploaded → 400. |
| 10 | Owner `POST /api/venue-profile/photos {key}` 8 times · a 9th · `DELETE …/photos/:id` · `POST` again | 201 ×8 (sort 1…8) · 409 `VENUE_PHOTO_LIMIT` · 200 (soft-deleted, gone from `GET`) · 201 (sort 9) |
| 11 | No session: `GET /api/public/venue` | 200 with the profile, cover URL, active photo URLs in sort order and `bookingHorizonMonths`; header `Cache-Control: public, max-age=60`. No staff ids, no audit fields. |
| 12 | No session: `GET /api/public/events` | 200: published `ticketed` / `open` events with `endsAt` in the future, ordered by `startsAt`, ≤ 50, with category name and poster URL; no `performerFee`, no drafts, no `private`, no audit fields; same cache header. |
| 13 | No session: `GET /api/public/whole-bar-availability?month=YYYY-MM` | 200 `{ month, closedDates }` = business dates (venue cut-off) in that month of whole-bar bookings with status `booked` or `arrived`; same cache header. A past month or a bad format → 400; a month past the horizon (P-8) → 409 `RESERVATION_NOT_OPEN` with `data.reason = 'beyond_horizon'`. |
| 14 | A Staff session calls any staff route · an unknown id | 403 `FORBIDDEN` · 404 `NOT_FOUND` (PATCH event / category, publish, DELETE photo) |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/providers/database/migrations/1764100000000-EventsCore.ts` (new) | P-1…P-3, `up` / `down` |
| `app/backend/src/providers/database/migrations.ts` | register `EventsCore1764100000000` (last) |
| `app/backend/src/modules/events/events.module.ts` (new) | wiring: `TypeOrmModule.forFeature`, `RedisModule` + `IdempotencyService` (as `inventory.module.ts`), `StorageModule`, `VenueModule` (P-9); ports bound with `useClass` |
| `app/backend/src/modules/events/domain/ports/*.port.ts` (new) | `IEventRepository`, `IEventCategoryRepository`, `IVenueProfileRepository`, `IPublicEventsReader` (NEST-02) |
| `app/backend/src/modules/events/domain/*.types.ts` · `*.errors.ts` (new) | domain types, error factories |
| `app/backend/src/modules/events/application/event.service.ts` (+ `.spec.ts`) | create, update, publish, list, PS4 check |
| `app/backend/src/modules/events/application/event-category.service.ts` (+ `.spec.ts`) | list, create, update |
| `app/backend/src/modules/events/application/venue-profile.service.ts` (+ `.spec.ts`) | get, put (+ booking settings), photos add / remove, upload URL |
| `app/backend/src/modules/events/application/event-photo.service.ts` (+ `.spec.ts`) | P-10 (mirror of `menu/application/menu-photo.service.ts`) |
| `app/backend/src/modules/events/application/public-events.service.ts` (+ `.spec.ts`) | the 3 public reads, horizon (P-8) |
| `app/backend/src/modules/events/infrastructure/persistence/*.entity.ts` · `*.typeorm-repository.ts` · `public-events.query.ts` (new) | entities for `event`, `event_category`, `venue_profile`, `venue_photo` (extend `BaseEntity`); raw reads for public + PS4 |
| `app/backend/src/modules/events/infrastructure/http/events.controller.ts` · `event-categories.controller.ts` · `venue-profile.controller.ts` · `public.controller.ts` (new) | routes (P-4) |
| `app/backend/src/modules/venue/application/venue-settings.service.ts` · `domain/venue.repository.ts` · `domain/venue.types.ts` · `infrastructure/persistence/venue.entity.ts` · `infrastructure/persistence/venue*.typeorm-repository.ts` | `updateBookingSettings()` + read of the 3 columns (P-9) |
| `app/backend/src/app.module.ts` | import `EventsModule` (after `InventoryModule`) — protected, unlocked in §9 |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | + the 4 controllers and a `{ provide: <Service>, useValue: {} }` stub for each injected service (`EventService`, `EventCategoryService`, `VenueProfileService`, `PublicEventsService`); commit the regenerated file |
| `app/packages/contracts/src/schemas/events.ts` (+ `events.test.ts`) (new) · `index.ts` | DTOs (P-5…P-7) |
| `app/packages/contracts/src/schemas/permissions.ts` · `permissions.test.ts` | + `event:manage`, `reservation:write` |
| `app/packages/contracts/src/schemas/iam-admin.ts` | catalog rows (P-3) |
| `app/packages/contracts/src/schemas/errors.ts` | + 4 codes (P-11) |
| `app/packages/contracts/src/schemas/api-error.ts` · `app/backend/src/common/filters/http-exception/http-exception.types.ts` | `ReservationNotOpenData` in `ApiErrorDataSchema` and `ErrorData` (P-11) |
| `app/backend/test/events-schema.e2e-spec.ts` · `events-cms.e2e-spec.ts` · `events-public.e2e-spec.ts` (new) | AC 1–2 · AC 3–10, 14 · AC 11–13 |
| locked e2e files listed in §9 | count edits (P-12) |
| `app/backend/test/staff-session.ts` | `clearStaffAndVenue` (P-13) |
| `docs/features/events-reservations/design.md` | Step 8: *Slices* E① status + *Code map* rows only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/events-reservations/requirements.md` | Flow 1–2 · R1 R3 R5 R18–R21 | what the owner and the guest do |
| `docs/features/events-reservations/design.md` | *Decisions* (kind vs category, public page, calendar months) · P1 (all) · P2 *Events*, *Public* GETs, *Errors* · P4 · *Contract additions* PS4 PS9 `RESERVATION_NOT_OPEN` · *Contract additions — E① triage* · *Rules* bullet 1 · *Slices* E① | what to build against |
| `docs/features/events-reservations/ui.md` | *Action table* rows "Events CRUD / publish", "Event categories", "Venue profile" · *Messages & strings* (public, CMS) · *Behaviour decisions* bullets 6, 7, 10 | errors per action, copy |
| `docs/schema.sql` | `:44-60` (venue) · `:640-679` (payment column, `payment_refund`) · §13 (`:813-…`) · indexes "Events + reservations + ticketing" · triggers for the §13 tables · permission seed `:1361-1371` · `event_category` seed (end of file) | exact DDL |
| `app/backend/src/modules/menu/application/menu-photo.service.ts` · `menu/infrastructure/http/menu-item-write.controller.ts:33` · `common/storage/storage.service.ts` | whole · `image-upload-url` · `presignUpload`, `presignRead`, `head`, `copy` | upload pattern (P-10) |
| `docs/rules/backend.md` | NEST-02 · NEST-45 · NEST-50 · NEST-54 · NEST-55 · NEST-56 · NEST-70 · NEST-71 | rules P-x apply |
| `docs/rules/audit.md` | §3 SEC-1, SEC-2, SEC-5 · MIG-1…MIG-4 · TX-1, TX-5 | flag checklists |

## 5. Gates
**Setup** (fresh worktree, zsh-safe):
```bash
[ -f app/backend/.env ] || cp app/backend/.env.example app/backend/.env
pnpm install
pnpm --filter @bar/contracts build
```
**Gates:**
```bash
pnpm --filter @bar/contracts lint
pnpm --filter @bar/contracts typecheck
pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint
pnpm --filter @bar/backend typecheck
pnpm --filter @bar/backend test
pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck
pnpm --filter @bar/frontend test
pnpm --filter @bar/mobile typecheck
```
Run `test:e2e` with no dev backend and **no other worktree's e2e** running (one shared `bar_test` DB — BRIEF-089 handoff; BRIEF-096 is in flight). Frontend and mobile run because `PERMISSION_CODES` widens. Baseline: recorded at seed on `main` with BRIEF-091 and 092 merged.

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, and commits them with the P-12 edits as `test(BRIEF-093): acceptance (red)` + trailer `Approved-by: Field (e2e-change)`. `staff-session.ts` is not in the lock (Step 2). Setup mirrors `test/stock-schema.e2e-spec.ts` (schema) and `test/inventory-items.e2e-spec.ts` (routes): `AppModule`, `configureApp`, `listen(0, '127.0.0.1')`, `runMigrations`, `insertStaff` / `staffSession`, Redis `flushdb`. Uploads: `.overrideProvider(StorageService)` with a fake as `test/menu-photos.e2e-spec.ts` does. Copy `registeredMigration` from `stock-schema.e2e-spec.ts:191-196` and the bill helpers `openSeat`, `placeBeer`, `priceAt`, `pay` from `payment-slip.e2e-spec.ts:259-298` with their imports; never import from a locked spec. Every spec runs `seedVenue` + `seedMenu` (`src/cli/`) in `beforeEach`. Event and reservation times are relative to `Date.now()` (e.g. now + 30 days), not fixed dates; the strings in rows 4 and 7 show the shape only.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | migrated DB | `information_schema.tables`, `information_schema.columns` (venue, payment), `pg_constraint`, `pg_indexes`, `pg_trigger` | tables `venue_profile`, `venue_photo`, `event_category`, `reservation`, `reservation_seat`, `event`, `reservation_payment`, `payment_refund`; `venue.booking_show_before_min` int default 60, `deposit_per_head` numeric(12,2) null, `booking_horizon_months` int default 6; `payment.reservation_payment_id` uuid null + FK `payment_reservation_payment_fk`; indexes `uq_venue_profile_single`, `uq_event_category_name_active`, `idx_venue_photo_active`, `idx_reservation_starts`, `idx_reservation_purge`, `idx_event_starts`; triggers `trg_<t>_updated_at` for `venue_profile`, `venue_photo`, `event_category`, `reservation`, `event`, `reservation_payment`; 4 categories in seed order; 1 `venue_profile` row | `events-schema.e2e-spec.ts` |
| 1 | a completed cash `payment` row exists (seed bill + mark-paid, pattern `payment-slip.e2e-spec.ts:195-200`) | `EventsCore.down` (in `try`) → assert gone, `INSERT` a venue named `Events down test` → `finally` `up` | after `down`: none of the 8 tables, none of the 3 `venue` booking columns, no `reservation_payment_id`, no `event:manage` / `reservation:write`; the payment row still there, unchanged amount / status. After `up`: the inserted venue has `booking_show_before_min = 60`, `deposit_per_head` null, `booking_horizon_months = 6`; the profile row's name = the first venue's name (P-2); first row's checks pass again. Clean up the inserted venue. | same |
| 2 | migrated | `policy_permission` ⋈ `permission` for the fixed policy ids · Owner `GET /api/me/permissions` | grants exactly as AC 2; both codes listed | same |
| 3 | Owner | create `Acoustic` · rename it ` acoustic night ` · deactivate · create `ACOUSTIC NIGHT` · create `live` · reactivate the first (`PATCH {isActive:true}`) · `GET` | 201 · 200 (trimmed) · 200 · 201 · 409 `EVENT_CATEGORY_NAME_TAKEN` (seed `Live` active) · 409 `EVENT_CATEGORY_NAME_TAKEN` · list of 6 ordered by sortOrder then name | `events-cms.e2e-spec.ts` |
| 4 | Owner, category `DJ` | `POST /api/events` `{ kind:'open', categoryId, title:'DJ Night', posterKey:null, description:'…', startsAt:'2027-01-15T14:00:00.000Z', endsAt:'2027-01-15T19:00:00.000Z', performer:'DJ A', performerFee:'3000.00' }` with `Idempotency-Key` · same again · same key other title | 201 status `draft`, `performerFee '3000.00'` · same body, 1 row · 409 `IDEMPOTENCY_KEY_REUSED` | same |
| 5 | Owner | one request each: ends = starts · kind `private` · deactivated category · random category id · title `'  '` · `performerFee '-1'` · `posterKey` = another event's `events/<otherId>/x.jpg` | each 400 `VALIDATION_ERROR`; event count unchanged | same |
| 6 | the AC 4 event | publish · publish · PATCH whole form (title changed) · PATCH with `kind:'ticketed'` | 200 `published` · 200 same · 200 still `published` · 409 `INVALID_STATE_TRANSITION` | same |
| 7 | `INSERT INTO reservation (scope, source, starts_at, ends_at, guest_name, headcount, status) VALUES ('whole_bar','staff','2027-02-20T12:00Z','2027-02-20T19:00Z','งานวันเกิด',30,'booked')` | create a ticketed draft the next day · create a ticketed event 13:00–16:00Z on the booked day · create an open event at that time · PATCH the ticketed draft into that window · set the reservation to `cancelled`, PATCH the draft into the window, publish it | 201 · 409 `RESERVATION_CONFLICT` · 201 · 409 · 200, 200 | same |
| 8 | Owner | `POST /api/venue-profile/image-upload-url {contentType:'image/jpeg'}` | 200; `key` matches `^tmp/` | same |
| 9 | fake storage holds a jpeg at the AC 8 key | `PUT /api/venue-profile` whole form (P-6) with `coverPhotoKey` = that key, hours for all 7 days, `socials {instagram:'https://instagram.com/bar'}`, `depositPerHead:'100.00'`, `bookingShowBeforeMin:90`, `bookingHorizonMonths:4` · `GET` · PUT with `coverPhotoKey:'tmp/<never-uploaded>.jpg'` · PUT with `coverPhotoKey:'venue/cover/other.jpg'` | 200; `coverPhotoKey` starts `venue/cover/`; `GET` equal; `SELECT booking_horizon_months, booking_show_before_min, deposit_per_head FROM venue` = 4, 90, 100.00 · 400 · 400 | same |
| 10 | 8 uploaded tmp keys | POST photo ×8 (the first with an `Idempotency-Key`, sent twice) · 9th · DELETE first · POST again | the replay returns the same body and adds no row; then as AC 10; deleted row has `deleted_at` and `deleted_by` = caller | same |
| 11 | profile from AC 9 shape, 2 photos | `GET /api/public/venue` (no auth header) | 200, body fields per P-7, `photos` 2 in order, URLs from the fake `presignRead`; `cache-control: public, max-age=60`; body has no key named `depositPerHead`, `bookingShowBeforeMin`, `coverPhotoKey`, `photoKey`, `createdBy`, `updatedBy`, `deletedBy` | `events-public.e2e-spec.ts` |
| 12 | events: published open (future) · published ticketed (future) · draft (future) · published open (ended) · private row inserted by SQL (published, future) | `GET /api/public/events` | exactly the 2 future published ticketed / open, ordered by `startsAt`; no `performerFee` key; cache header | same |
| 13 | venue cut-off `06:00`, horizon 6; whole-bar `booked` starting 2 months ahead 13:00Z · `arrived` same month · `cancelled` same month | `?month=` that month · current month · last month · `2026-13` · month = today + 7 months | `closedDates` = the 2 dates (business date, sorted) · 200 · 400 · 400 · 409 `RESERVATION_NOT_OPEN`, `data.reason 'beyond_horizon'`; the 200 body's keys are exactly `month`, `closedDates`; the 400 reply's `cache-control` does not contain `public` | same |
| 14 | Staff session (`insertStaff(…, 'พนักงาน')`) · Owner + random uuid | each staff route · PATCH event / PATCH category / publish / DELETE photo on unknown id | 403 `FORBIDDEN` · 404 `NOT_FOUND` | `events-cms.e2e-spec.ts` |

Cases already true before the build: none — no tables, codes or routes. The P-12 files fail red on counts and on the missing migration.

## 7. Run proof  *(runproof)*
**Narrowed:** S3 is not exercised locally (`S3_BUCKET=replace-me` in `.env.example`); uploads, cover and gallery are proven by AC 8–10 with the fake storage. From the repo root (`app/backend/.env` from §5, `NODE_ENV=local`, `PORT=3011`):
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
(cd app/backend && pnpm migration:run)
(cd app/backend && pnpm seed:venue)
(cd app/backend && pnpm start:dev > /tmp/api.log 2>&1 &)
sleep 20
curl -s localhost:3011/api/health
curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/j localhost:3011/api/event-categories
curl -s -b /tmp/j -H 'content-type: application/json' -d '{"kind":"open","categoryId":null,"title":"Live jazz","posterKey":null,"description":null,"startsAt":"2027-01-15T14:00:00.000Z","endsAt":"2027-01-15T18:00:00.000Z","performer":"Trio","performerFee":"3000.00"}' localhost:3011/api/events
curl -s -b /tmp/j -X POST localhost:3011/api/events/EVENT_ID/publish
curl -s -i localhost:3011/api/public/events
curl -s -i localhost:3011/api/public/venue
curl -s -i 'localhost:3011/api/public/whole-bar-availability?month=2027-01'
lsof -ti tcp:3011 | xargs kill
(cd app/backend && pnpm migration:revert && pnpm migration:run)
```
Expected: health 200 · 4 categories · 201 draft (replace `EVENT_ID` with its id) · 200 published · the event listed with `cache-control: public, max-age=60` and no `performerFee` · venue 200 · `{ "month":"2027-01", "closedDates":[] }` · revert + run succeed. Record each output in the handoff.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:**
  - `app/backend/src/app.module.ts` — one import + one `imports` entry for `EventsModule`.
  - Locked e2e files, P-12 edits only, in the Step 0 lock commit with `Approved-by: Field (e2e-change)`: `app/backend/test/updated-at-trigger.e2e-spec.ts` · `app/backend/test/iam-guard.e2e-spec.ts` · `app/backend/test/iam-staff.e2e-spec.ts` · `app/backend/test/iam-seed.e2e-spec.ts` — exact lines in P-12.
  - `docs/schema.sql` — **not** unlocked: it already holds the target DDL (synced 2026-12-11).
- **Pre-decided** (Source for all: Field, in session, 2026-12-11 — E① triage answers and this brief's Ready OK, unless stated):
  - **P-1 Migration `EventsCore1764100000000`.** `up` in this order: permission seed (P-3) · `ALTER TABLE venue` add `booking_show_before_min INT NOT NULL DEFAULT 60`, `deposit_per_head NUMERIC(12,2)`, `booking_horizon_months INT NOT NULL DEFAULT 6` (verbatim `schema.sql:54-56`; existing rows take the defaults — MIG-2) · `CREATE TABLE` `venue_profile`, `venue_photo`, `event_category`, `reservation`, `reservation_seat`, `event` (incl. `max_per_order`, `max_per_phone`), `reservation_payment`, `payment_refund`, each verbatim from `schema.sql` · `ALTER TABLE payment ADD COLUMN reservation_payment_id UUID` + `payment_reservation_payment_fk` · the 6 indexes of AC 1 · the 6 triggers · seeds (P-2). `down` is the exact reverse; it drops only what `up` added, so existing `payment` rows keep their data (MIG-1), and uses no `CASCADE` — a later migration with an FK into these tables (ticketing T①) is reverted first, and that brief extends the P-12 revert chain. No `CHECK`, default or column beyond `schema.sql`.
  - **P-2 Seeds.** `INSERT INTO event_category (name, sort_order) VALUES ('Live',1),('DJ',2),('ธีมไนท์',3),('ดูบอล',4)`. `INSERT INTO venue_profile (name) SELECT COALESCE((SELECT name FROM venue ORDER BY created_at, id LIMIT 1), 'ร้านของฉัน')` — the fallback name is used only on a database with no venue (CI).
  - **P-3 Permissions.** `event:manage` → `…0a0001` (ทั้งหมด), `…0a0002` (จัดการร้าน); `reservation:write` → `…0a0001`, `…0a0002`, `…0a0003` (งานพนักงาน); `ON CONFLICT DO NOTHING`, as `1763700000000-StockCore.ts:11-27`; `down` deletes every `policy_permission` row for those permissions, then the permission rows. Contracts: both codes appended to `PERMISSION_CODES`; IAM catalog rows `{ resource:'event', label:'อีเวนต์และหน้าเว็บร้าน', actions:[{ code:'event:manage', label:'จัดการอีเวนต์ หน้าเว็บร้าน และการเหมาร้าน' }] }` and `{ resource:'reservation', label:'การจอง', actions:[{ code:'reservation:write', label:'รับจองและยืนยันคำขอ' }] }`, appended after the last row.
  - **P-4 Routes** (global prefix `/api`; staff routes `@RequirePermissions('event:manage')` through `PermissionsGuard`; public routes `@Public()`; the header `Cache-Control: public, max-age=60` is set in the handler only after the service returns (`@Res({ passthrough: true })` → `res.setHeader(…)`) — not `@Header`, which Nest sets before the handler runs, so error replies would carry it):
    `GET /events?status=draft|published|cancelled` (optional; ordered `starts_at DESC, id DESC`, ≤ 200) · `POST /events` (optional `Idempotency-Key`, as `stock-items.controller.ts:57-63`) · `PATCH /events/:id` (whole form) · `POST /events/:id/publish` · `GET /event-categories` · `POST /event-categories {name}` (trim 1–50; `sort_order` = max + 1; 201 `EventCategory { id, name, sortOrder, isActive }`) · `PATCH /event-categories/:id` (`.strict()`, partial: `name` trim 1–50, `sortOrder` int 0–999, `isActive`; reactivating onto a taken active name → 409) · `GET /venue-profile` · `PUT /venue-profile` · `POST /venue-profile/image-upload-url` · `POST /venue-profile/photos` (optional `Idempotency-Key`) · `DELETE /venue-profile/photos/:id` · `GET /public/venue` · `GET /public/events` · `GET /public/whole-bar-availability?month=YYYY-MM`.
  - **P-5 Event write body** (create and PATCH, whole form, `.strict()`): `kind` `'ticketed' | 'open'` (writing `private` → 400; `private` rows come from E④) · `categoryId` uuid of an **active** category or `null` (on PATCH, the event's unchanged `categoryId` is accepted even if that category was deactivated since) · `title` trim 1–200 · `posterKey` `tmp/…` (attach, P-10) · exactly the event's stored key (keep — compared with the row locked in the same transaction, P-17) · `null` (remove); any other key → 400 `VALIDATION_ERROR` (pattern `menu-write.service.ts:52` `foreignImageKey`) · `description` trim ≤ 2000 or `null` · `startsAt`, `endsAt` ISO datetimes, `endsAt > startsAt` · `performer` trim ≤ 200 or `null` · `performerFee` money string (`/^\d{1,10}(\.\d{1,2})?$/`) or `null`. Response `Event`: all fields + `id`, `status`, `categoryName` (or null), `posterUrl` (presigned or null), `createdAt`, `updatedAt`. Money as 2-decimal strings.
  - **P-6 Venue profile body** (`PUT`, whole form, `.strict()`): `name` trim 1–200 · `tagline` ≤ 200 · `aboutText` ≤ 2000 · `coverPhotoKey` (same three cases and the same 400 rule as `posterKey`) · `address` ≤ 500 · `mapUrl` URL ≤ 500 · `phone` `/^[0-9+\- ]{6,20}$/` · `lineOaUrl` URL ≤ 500 · `email` ≤ 200 email · `socials` `{ instagram?: URL, facebook?: URL }` · `hours` `{ mon…sun: { open:'HH:MM', close:'HH:MM', closed: boolean } }` (all 7 keys) · `gettingHereNote` ≤ 1000 · `privacyNotice` ≤ 5000 — every key is required; all except `name` may be `null`; `hours.*.open` / `close` are required even when `closed` is true · `depositPerHead` money string or `null` · `bookingShowBeforeMin` int 0–720 · `bookingHorizonMonths` int 1–12. Response = the stored profile + `coverPhotoUrl` + `photos[] { id, url, sortOrder }` + the 3 settings.
  - **P-7 Public shapes.** `PublicVenue` = P-6 fields except the keys and the two staff-only settings (`depositPerHead`, `bookingShowBeforeMin`), plus `coverPhotoUrl`, `photos[] { id, url }`, `bookingHorizonMonths`. `PublicEvent` = `id`, `kind`, `categoryName`, `title`, `posterUrl`, `description`, `startsAt`, `endsAt`, `performer`. `WholeBarAvailability` = `{ month: 'YYYY-MM', closedDates: 'YYYY-MM-DD'[] }`. Public reads go through `IPublicEventsReader` (raw SQL, explicit column lists — no entity serialised).
  - **P-8 Horizon.** `today` = `businessDate(clock.now(), cutoff)` with `cutoff` from `VenueSettingsService.businessDayRule()` and `Clock` provided in `EventsModule` (`{ provide: Clock, useClass: SystemClock }`). `month` must match `^\d{4}-(0[1-9]|1[0-2])$` (missing / bad → 400). With `diff = (y*12+m)(month) − (y*12+m)(today)`, the month is open when `0 ≤ diff ≤ bookingHorizonMonths`. Earlier → 400 `VALIDATION_ERROR`; later → 409 `RESERVATION_NOT_OPEN` with `errorData { reason: 'beyond_horizon' }`. `closedDates`: rows with `scope = 'whole_bar'`, `status IN ('booked','arrived')`, `starts_at >= businessDayStart(<month>-01, cutoff)` and `< businessDayStart(<next month>-01, cutoff)`, each mapped with `businessDate(starts_at, cutoff)`, distinct, ascending.
  - **P-9 Booking settings.** `VenueSettingsService.updateBookingSettings({ depositPerHead, bookingShowBeforeMin, bookingHorizonMonths })` + a repository method in the venue module, called from the private `@Transactional()` save of `VenueProfileService.put()` (shape in P-10); implemented by extending the existing settings write: the `Venue` entity maps the 3 columns, `VenueSettingsPatch` gains them so `settingsChangeOf` writes the same `audit_log` row as `updateSettings` (`venue-settings.service.ts:111`), under `lockTheVenueSettings()`; **no WebSocket emit** (the `VenueSettings` payload clients refetch carries no booking settings, and an emit inside the transaction would break NEST-55 — E② decides how the POS reads them); `VenueSettingsService.bookingSettings()` reads them for `GET /venue-profile`; `VenueSettingsService` is already exported (`venue.module.ts:52`). `EventsModule` imports `VenueModule` (approved cross-module import).
  - **P-10 Photos.** `EventPhotoService` mirrors `menu-photo.service.ts` (`attach` → `head` checks → `copy` out of `tmp/` before the DB write; `discard` on failure; `release` after commit), with folder `venue/cover`, `venue/gallery` or `events/<eventId>`. `POST /venue-profile/image-upload-url` = `StorageService.presignUpload`, reusing `CreateImageUploadUrlSchema` / `ImageUploadUrlSchema` (`contracts/schemas/menu-write.ts:28`, `:31`) and the menu route's `@HttpCode(200)` (`menu-item-write.controller.ts:33`). `POST /venue-profile/photos {key}` → 201 `{ id, url, sortOrder }`; `DELETE /venue-profile/photos/:id` → 200 `{ id }`. Gallery: ≤ 8 rows with `deleted_at IS NULL` (checked under `SELECT … FOR UPDATE` on the `venue_profile` row, so two parallel adds cannot pass 8 — TX-1) → else 409 `VENUE_PHOTO_LIMIT`; `sort_order` = max active + 1. DELETE = soft delete (`deleted_at = now()`, `deleted_by` = caller); the S3 object stays. **Transaction shape (TX-4, INT-5):** `put()`, event create / PATCH and photo POST are not transactional themselves: they run `attach` (S3 `head` / `copy`), then a private `@Transactional()` method (lock, checks, saves), then `discard` on error or `release` after commit — pattern `menu-write.service.ts:50-62`, `:110`.
  - **P-11 Error codes** (after the last code in `ErrorCodeSchema`): `RESERVATION_CONFLICT` 409 "คืนนั้นมีการเหมาร้านแล้ว — ขายตั๋วไม่ได้" · `RESERVATION_NOT_OPEN` 409 "ยังไม่เปิดรับจองช่วงนั้น" · `EVENT_CATEGORY_NAME_TAKEN` 409 "มีหมวดชื่อนี้แล้ว" · `VENUE_PHOTO_LIMIT` 409 "ใส่รูปได้ไม่เกิน 8 รูป". Unknown id → existing `NOT_FOUND`. `EVENT_CATEGORY_NAME_TAKEN` comes from catching 23505 on `uq_event_category_name_active` (pattern `menu-write.typeorm-repository.ts:243`), never from a pre-check alone; the transaction is not used after the catch (NEST-55). `RESERVATION_NOT_OPEN` carries `errorData { reason }`: `ReservationNotOpenDataSchema = z.object({ reason: z.enum(['beyond_horizon', 'not_pending']) })` in `contracts/schemas/events.ts` (both reasons now — design `:105`; E④ uses `not_pending`), added to `ApiErrorDataSchema` (`api-error.ts:13-30`) and to the `ErrorData` union (`http-exception.types.ts:3-15`). `RESERVATION_CONFLICT` carries no data in E①.
  - **P-12 Locked e2e edits** (Step 0 lock, `Approved-by: Field (e2e-change)`; values assume BRIEF-091 merged — Owner 25, Manager 23, Staff 13, triggers 23):
    - `updated-at-trigger.e2e-spec.ts`: add `venue_profile`, `venue_photo`, `event_category`, `reservation`, `event`, `reservation_payment` to `TRIGGERED_TABLES` (`:25-49`, 23 → 29); both titles (`:81`, `:202`) to 29; in the down/up test find `EventsCore1764100000000` as `:216-217` does for `MlInsightCore`, revert it first (before `mlInsightCore.down`, `:222`) and restore it last.
    - `iam-guard.e2e-spec.ts`: Manager `:181` 23 → 25 · Owner `:186` 25 → 27.
    - `iam-staff.e2e-spec.ts`: Staff `:149`, `:228`, `:232`, `:414` 13 → 14 · Owner `:419` 25 → 27.
    - `iam-seed.e2e-spec.ts`: add `'reservation:write'` to the Staff list (`:57-62`).
    - Contracts `permissions.test.ts:4-6` (not locked, Step 3): title and length 25 → 27.
    Line numbers re-checked on `main` @ de346f7 (091 + 092 merged) — Cowork, 2026-12-11 20:10.
  - **P-13 Test cleanup** (`clearStaffAndVenue`, Step 2): `DELETE FROM payment_refund` right before `DELETE FROM payment`; after `DELETE FROM payment`: `DELETE FROM reservation_payment`, `reservation_seat`, `event`, `reservation`, `venue_photo`; then `DELETE FROM event_category` + re-insert the 4 seed rows; `DELETE FROM venue_profile` + `INSERT INTO venue_profile (name) VALUES ('ร้านทดสอบ')`. All before staff rows are deleted (their `created_by` / `updated_by` FKs).
  - **P-14 Entities and audit.** `event`, `event_category`, `venue_profile`, `venue_photo` extend `BaseEntity` (NEST-56); `save()` only (NEST-50). No entities for the reservation tables in E①. No `audit_log` rows for events, categories or the profile (booking settings: P-9); log `event.published` (`eventId`) once per draft → published through the Nest `Logger`.

  - **P-15 Deploy (MIG-3).** The migration task runs before the new `api` tasks; the new columns are nullable or defaulted and no code reads `payment` / `venue` with `SELECT *` (`payment.entity.ts` maps columns), so old tasks keep working. The IAM cache may hold an Owner's old permission set for up to 15 min (`effective-access.ts:3`) — accepted, as for BRIEF-085; record it in the handoff.
  - **P-16 CORS (SEC-6).** No CORS change: the public page is served by the same web app (`FRONTEND_URL`, `configure-app.ts:55-75`); public routes set no cookie.
  - **P-17 Locks (TX-2).** `PATCH /events/:id` and `publish` load the event `SELECT … FOR UPDATE` and check status / kind / stored poster key on the locked row. A stored `kind = 'private'` or `status = 'cancelled'` → 409 `INVALID_STATE_TRANSITION`, nothing written (neither can be created in E①; the guard is for E④ / a later cancel). `PUT /venue-profile` and photo POST lock the `venue_profile` row (`SELECT … FOR UPDATE`) before reading the stored cover key or counting photos. PS4 runs inside the same transaction, only when the resulting kind is `ticketed` (create, PATCH, publish); time overlap is the chosen reading of design PS4's "night": overlap = `tstzrange(r.starts_at, COALESCE(r.ends_at, r.starts_at), '[]') && tstzrange(:startsAt, :endsAt, '[)')`, `scope = 'whole_bar'`, `status IN ('booked','arrived')`.
  - **P-18 Idempotent replays (TX-5).** A replay returns the stored body (24 h, `idempotency.service.ts`); its `posterUrl` may be past the 1-h presign — accepted (the next `GET` gives a fresh one).

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent (`main` @ a9a1f23; BRIEF-091 / 092 not merged — their deltas read from their briefs). All rows closed in Rev 1.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 3 new specs · P-12 files | `registeredMigration` `stock-schema.e2e-spec.ts:191-196` ✓ · bill helpers `payment-slip.e2e-spec.ts:259-298` ✓ · fake storage as `menu-photos.e2e-spec.ts` ✓ · `seedVenue` / `seedMenu` ✓ | `iam-seed.e2e-spec.ts:57-63` Staff list not unlocked → P-12 · AC 7 sequence not buildable → §6 row 7 rewritten · fixed 2027 dates rot → relative times · venue row needed → `seedVenue` in every spec |
| 1 | `1764100000000-EventsCore.ts` (new) · `migrations.ts` | §13 DDL ✓ · `payment_confirmed_via` enum (`1762200000000-Payments.ts:11`) ✓ · seed pattern `StockCore.ts:12-27` ✓ | `booking_show_before_min`, `deposit_per_head` in no migration → P-1 adds all 3 venue columns · no `CASCADE` → P-1 |
| 2 | `staff-session.ts` `clearStaffAndVenue` | not locked ✓ | `payment_refund` FK → P-13 deletes it first |
| 3 | contracts `events.ts` (new), `permissions.ts`, `iam-admin.ts`, `errors.ts`, `api-error.ts`, `index.ts` | `ErrorCodeSchema` ends `:48` ✓ · `CreateImageUploadUrlSchema` `menu-write.ts:28` ✓ | `errorData { reason }` had no type → P-11 + code map · `permissions.test.ts` count → P-12 note |
| 4 | categories port / entity / repo / service / controller (new) | `BaseEntity`, `IdempotencyService`, `RedisModule` as `inventory.module.ts` ✓ | body, `sortOrder` default, name length, 23505 mapping, reactivation → P-4, P-11, §6 row 3 |
| 5 | events port / entity / repo / service / `EventPhotoService` / controller (new) | `menu-photo.service.ts` ✓ · idempotency `stock-items.controller.ts:57-63` ✓ | PS4 predicate → P-17 · deactivated category on PATCH → P-5 · poster key from another row → P-5 (`foreignImageKey`) · `Clock` not exported by `VenueModule` → P-8 |
| 6 | venue entity / repo / `venue-settings.service.ts` · profile service / controller (new) | `VenueSettingsService` exported `venue.module.ts:52` ✓ · `lockTheVenueSettings` ✓ | settings write shape and audit → P-9 · upload route status 200 vs 201 → P-10 / AC 8 · photo POST / DELETE responses → P-10 · required vs nullable keys → P-6 · S3 calls vs transaction → P-10 shape |
| 7 | `public.controller.ts`, query, service (new) · `app.module.ts` · `create-openapi-document.ts` · `openapi.json` | `@Public()` (`common/decorators/public.decorator.ts`) ✓ · prefix `api` (`configure-app.ts:15`) ✓ · `businessDate`, `businessDayStart` ✓ | `@Header` also tags errors → P-4 `res.setHeader` after success · no month helper → P-8 integer diff · month range → P-8 · service stubs in the export → code map |
| 8 | gates · §7 · `design.md` | scripts ✓ · `demo-login` `auth.controller.ts:117` ✓ · `seed:venue` (`package.json:30`) ✓ | missing venue row in run proof → `seed:venue` · `design.md` *As-is* is Cowork's → Step 8 limited |

**BR-10 risk** (second subagent, MIG · SEC · TX · INT): MIG-2 blocker (2 venue columns) closed in P-1. Closed with wording: MIG-1 no `CASCADE` · MIG-3 deploy + IAM cache lag (P-15) · SEC-2 foreign image keys (P-5, P-6, §6 rows 5, 9) · SEC-5 public bodies pinned (§6 rows 11, 13) · SEC-6 no CORS change (P-16) · cache header on errors (P-4, §6 row 13) · TX-1 category 23505 → 409, photo replay (P-11, §6 rows 3, 10) · TX-2 row locks (P-17) · TX-3 NEST-55 in Read list · TX-4 / INT-5 S3 outside transactions (P-10) · TX-5 replay body (P-18) · TX-6 `payment_refund` + callers affected (P-13, Step 8). Covered as written: SEC-1 (`@Public()` skips both guards, `jwt-auth.guard.ts:24`, `permissions.guard.ts:35`), SEC-4, MIG-4 n/a, SEC-3 n/a, INT-2 n/a.

**Spec notes for later slices (not this brief):** W1's ticketed editor needs T①'s sale fields (design *Slices* lists W1 ← E① only) · ui.md shows a category colour on public cards; `PublicEvent` carries the name only.

**Spec gap logged:** event cancel / unpublish have no P2 endpoint (status `cancelled` exists) — Field to decide before E⑧ / W1.

**Builder's choice**
| Item | Bound |
|---|---|
| File split, private helper and SQL constant names inside `modules/events/` | inside the code map folders; one class per file |
| Unit-test structure and fakes | the module's `.spec.ts` files |
| Helper names in the 3 new e2e specs | those files; behaviour exactly §6 |

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | backend `package.json:17-34`; contracts, frontend, mobile scripts as BRIEF-085 §5 | pass |
| B | Depends-on merged · no overlap in flight | BRIEF-090, 091, 092 merged (`main` @ de346f7); P-12 counts and lines verified there | pass — planning commit `5396f6d` on `main` via PR #163 (`eddb00a`) |
| D | Run proof feasible | dev compose + `seed:venue` + `demo-login`; S3 narrowed to AC 8–10 | pass (narrowed) |
| E | Read list sections exist | design P1 / P2 / Contract additions / *Slices* ✓ · ui.md action rows ✓ · schema §13 ✓ · menu upload files ✓ | pass |

`Reviewed: subagent · standard · BR gaps 18 closed · 2026-12-11` · `BR-10 risk: subagent · strongest · 12 closed`

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the 3 e2e specs from §6 + P-12 edits → run → red → lock commit | red assertion output in the handoff |
| 1 | Migration `EventsCore` (P-1…P-3) + registry; `migration:run` → `revert` → `run` | AC 1 green |
| 2 | `clearStaffAndVenue` (P-13) | existing e2e green |
| 3 | Contracts: `events.ts` + test, permissions + test, IAM catalog, 4 error codes; build | contracts gates green; AC 2 green |
| 4 | Event categories: port, entity, repository, service, controller | AC 3 green (+ AC 14 rows for categories) |
| 5 | Events: port, entity, repository, `event.service` (P-5, PS4), `EventPhotoService` (P-10) for posters, controller | AC 4–7 green |
| 6 | Venue profile: `updateBookingSettings` (P-9), profile + photos service, upload URL, controller | AC 8–10, 14 green |
| 7 | Public: `IPublicEventsReader`, `PublicEventsService` (P-7, P-8), `public.controller.ts`; `app.module.ts`; OpenAPI export script + regenerate | AC 11–13 green; `openapi:check` green |
| 8 | All §5 gates + §7 run proof + `events-reservations/design.md` *Slices* E① status and *Code map* rows only (*As-is* is Cowork's at audit, `agent-boundaries.md:45`) | all green, outputs recorded, handoff written with *Callers affected*: `VenueSettingsService` / venue repository (venue settings e2e), `clearStaffAndVenue` (all e2e) |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (Cowork; E① triage answered by Field in session: one brief with accepted oversize · schema sync · rate limit in E③ · seeded profile row · one presign endpoint) · Dry Run: BR walk (4 blockers + 14 gaps) and BR-10 (1 blocker + 11 gaps) closed in this revision |
| 1 | 2026-12-11 | Field, in session (16:02, "ok and set executor agy"): P-2 fallback name, P-3 catalog labels and P-11 messages OK'd as written · P-9 booking-settings audit row OK · P-17 PS4 blocks on `booked` and `arrived` OK · Implementer → Antigravity. Status stays Draft until BRIEF-091 + 092 merge and the planning commit lands (check B). |
| 1 | 2026-12-11 | Field, in session (19:47, "change executor to claude code"): Implementer → Claude Code. |
| 1 | 2026-12-11 | Ready — Field, in session (20:11, after PR #163 merged; Ready requested in the Claude Code hand-back pasted by Field). Check B closed. |
| 2 | 2026-12-11 | Builder's brief check (Claude Code, 2 gaps sent back): P-9 no emit from `updateBookingSettings()`; P-17 `private` / `cancelled` stored event → 409 `INVALID_STATE_TRANSITION`; code map + `venue.entity.ts`, `venue.types.ts`; §5 BRIEF-096 e2e note. Cowork proposal. |
| 2 | 2026-12-11 | Ready — Field, in session (20:17, "ready"): Rev 2 changes OK'd. |
