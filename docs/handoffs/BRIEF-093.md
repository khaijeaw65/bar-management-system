# Handoff — BRIEF-093 Events foundation: events schema, event setup, venue profile and the public read endpoints (events slice E①)

| | |
|---|---|
| **Implementer** | kj (Claude Code · Opus 5.5) · **Brief revision** 2 · **Date** 2026-12-11 |
| **Branch** | `feat/BRIEF-093-events-cms-public` (worktree `.worktrees/BRIEF-093`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `bbb0157` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48799342490

## Gates
`main` @ `eddb00a` had not moved at handoff, so no merge was needed. All gates ran on `c3e1622` (after the pre-handoff review fixes) through one script, one command at a time, in brief §5 order. They also passed on `8a415c6`, before the review fixes.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint · typecheck · unit | `pnpm --filter @bar/contracts lint` · `… typecheck` · `… test` | 0 · 0 · 0 | lint clean · typecheck passed · 21 files, 224 tests passed |
| Backend lint · typecheck · unit | `pnpm --filter @bar/backend lint` · `… typecheck` · `… test` | 0 · 0 · 0 | lint clean, `class files OK` · typecheck passed · 97 files, 510 tests passed |
| Backend e2e (full) | `PGDATABASE_TEST=bar_test_brief093 pnpm --filter @bar/backend test:e2e` | 0 | 61 files, 433 tests passed (second run on `c3e1622`). The first run on the same commit exited 1: 432/433, with `push-delivery.e2e-spec.ts` AC-5 getting 400 on `POST /api/visits` at host load average 37. That file is outside this diff; it passed 3/3 twice on its own, and the full re-run was green. Recorded as a load flake |
| OpenAPI check | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` matches the export |
| Frontend typecheck · unit | `pnpm --filter @bar/frontend typecheck` · `… test` | 0 · 0 | typecheck passed · 79 files, 371 tests passed |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | passed |
| Acceptance lock | `bash scripts/field-kit/check-lock.sh` | 0 | `lock: pass — BRIEF-093 locked at 4533394 (12 files incl. runner config)` |

e2e isolation: this branch adds a migration, so e2e ran on its own database `bar_test_brief093` (dropped `WITH (FORCE)` before the gate run). BRIEF-096 was in flight, but it ran on its own `bar_test_096` and Redis `:6382`. No other e2e ran on the shared Redis during the gate run. No `--no-verify` used.

## Acceptance lock
Lock commit `4533394` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48792040631 — `lock` job success. `checks` is red only because the new cases fail before the build. Local red output: 24 failed, 34 passed. Every failure was a test assertion or the missing schema; none was an import or syntax error.
```text
FAIL test/events-schema.e2e-spec.ts   AC 1 → expected [] to deeply equal [ 'event', 'event_category', …(6) ] · down/up → "EventsCore1764100000000 is registered in migrations.ts" · AC 2 → expected [] to deeply equal [5 grants] / arrayContaining
FAIL test/events-cms.e2e-spec.ts      AC 3–10 → expected 201 / 200 "OK", got 404 "Not Found" (or relation "event_category" / "reservation" does not exist in the spec's own setup query) · AC 14 → [ '/events', 404, 'NOT_FOUND' ] ≠ [ '/events', 403, 'FORBIDDEN' ]
FAIL test/events-public.e2e-spec.ts   AC 11–13 → expected 200 "OK", got 404 "Not Found" (AC 13 setup: relation "reservation" does not exist)
FAIL test/updated-at-trigger.e2e-spec.ts  expected [ …(23) ] to deeply equal [ …(29) ] · EventsCore not registered
FAIL test/iam-guard / iam-staff / iam-seed  expected … to have a length of 14 / 25 / 27 but got 13 / 23 / 25 · staff list missing reservation:write
Tests  24 failed | 34 passed (58)
```
Already true before the build: none that the brief needed. The AC 14 case "404 for an unknown event, category or photo" passed red-phase by accident: Nest's own 404 for a missing route has the same code.

Changes to locked files after the lock: none (`check-lock.sh` pass).

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `4533394` | P-12 count edits in the locked `updated-at-trigger.e2e-spec.ts` (6 tables → 29, both titles, EventsCore reverted first / restored last), `iam-guard.e2e-spec.ts` (Manager 25, Owner 27), `iam-staff.e2e-spec.ts` (Staff 14 ×4, Owner 27), `iam-seed.e2e-spec.ts` (`reservation:write` in the Staff list) — exactly brief §9 / P-12 | 2026-12-11 (brief Rev 1–2, Field) |

The brief Rev 2 itself was edited by the planner (Cowork) and OK'd by Field (20:17, "ready"). The builder committed it as the seed commit `1e1aba5`.

## Pre-handoff review
`subagent · general-purpose (Sonnet, a different tier from the builder's Opus) · 1 Must fixed · 10 Suggest (4 fixed, 6 open) · 2026-12-11`. CODE-1…4 ran on `git diff main...HEAD`. The fixes are in `c3e1622`, then the gates re-ran (above).
- **Must #1 (CORE-01) — fixed:** two unit specs passed a `vi.fn` stand-in `as unknown as VenueSettingsService`. Fix: events now depend on a port, `IVenueBookingSettings` (`domain/ports/venue-booking-settings.port.ts`), bound to `VenueBookingSettingsAdapter` (`infrastructure/venue/`). The adapter delegates to `VenueSettingsService` and is checked at compile time. The specs use typed in-memory subclasses, and no `as unknown as` remains in `modules/events/**`.
- **Fixed Suggests:** #6, the profile's optional text is now `blankToNull` like events. #8 NEST-16, the upload-URL response is mapped explicitly. #9 NEST-15, the release loop no longer packs an `if`. #10 NEST-20, dependencies are named by role. #5, the whole-bar read cap went from 100 to 1000; the read is bounded by the month and I-1 allows one confirmed whole-bar booking at a time.
- **Open Suggests (disclosed):**
  - #2: AC 5's 400 bodies go through `POST` only in e2e. The PATCH path's checks share the same `EventWriteSchema` and are unit-tested. Adding PATCH cases needs an e2e-change on the locked spec.
  - #3, #4: in *Questions* below, for Field.
  - #11: the `driverError` assertion in `events.sql.ts`. It mirrors `supplier.sql.ts`, and CORE-01 does not name a plain `as`.
  - #12: the PS4 race. The check reads `reservation` without a lock, so an E② booking confirmed between the check and the commit is not seen. E② / E④ own the reservation locks (I-1). Note for the E② brief.

## Brief check
`pass · 2026-12-11 · gaps 2 (sent back → closed in Rev 2)` (execute §1b). `check-brief.sh` passed, and every Read-list section exists. The P-12 line numbers matched `main` @ `eddb00a`. The BR walk found 2 gaps, both sent back to the planner (Field chose "raise back to planner") and closed in Rev 2 (Field 20:17):
1. P-9 asked for `updateSettings`'s WebSocket emit from inside `put()`'s transaction, which conflicts with NEST-55 (`venue-settings.service.ts:62-73` emits after commit). Rev 2: no emit.
2. PATCH / publish of a stored `private` or `cancelled` event was undefined. Rev 2 / P-17: 409 `INVALID_STATE_TRANSITION`.

Gate baseline on `main` @ `eddb00a`, untouched worktree: green. Contracts 204 tests · backend unit 477 · backend e2e 416 · openapi:check · frontend 371 · mobile typecheck.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split inside `modules/events/` | one `domain/events.types.ts` (all domain shapes) + `events.errors.ts`; 4 ports (`event-category.repository`, `event.repository`, `venue-profile.repository`, `public-events.reader`); SQL constants and row mappers in `event.sql.ts` / `events.sql.ts`; `events.entities.ts` lists the 4 entities | inside the code-map folders, one class per file (NEST-18) |
| Where the PS4 query lives | `IEventRepository.overlapsWholeBarBooking()` (SQL in `event.sql.ts`), not `public-events.query.ts` | the PS4 check runs inside the event write transaction, on the event repository's transaction host. `public-events.query.ts` holds the public reads only |
| Unit-test fakes | in-memory port implementations per spec; `test/fake-storage.ts` reused for storage | the module's `.spec.ts` files |
| e2e helper names | `dayAhead`, `at`, `businessMonth`, `keysOf`, `call`, `staff`, `uploadedKey`, `profileBody`, `openEventBody`, `completedCashPayment` | inside the 3 new specs; behaviour exactly §6 |

## Questions the brief did not answer
1. **Blank optional text.** P-5 / P-6 allow an empty string after trim. Events (`description`, `performer`) and the profile (`tagline`, `aboutText`, `address`, `gettingHereNote`, `privacyNotice`) store `''` as `null` (`blankToNull`), so the public page never shows an empty line.
2. **Photo URL when signing fails — Field to confirm.** P-6 / P-10 give `photos[] { id, url, sortOrder }` without saying what happens if signing fails. I mirrored the menu's `photoUrl` (`menu-catalog.service.ts:195-203`): staff `VenuePhoto.url` is `string | null`, and the public list leaves out a photo it cannot sign (`PublicVenue.photos[].url` stays a string). `coverPhotoUrl` and `posterUrl` are nullable as the brief says. The reviewer flagged the nullable staff `url` as a contract-shape choice the brief did not spell out.
3. **Where `app.module.ts` gets its import.** The code map puts the `EventsModule` import in Step 7, but Step 4's done-when ("AC 3 green") needs the module registered. I added it in Step 4 (`89b14a0`): the same one-line unlock, just earlier.
4. **List limits.** The brief caps `GET /events` (200) and public events (50). Other reads had no limit, so I set: categories 200; public gallery read 8 (the gallery max); staff gallery read 50; whole-bar starts per month 1000, bounded by the month window (NEST-44 / NEST-53).
5. **P-15 deploy window — new finding.** Between the migration running and the new `api` tasks being live, an old task's contracts don't know `event:manage` / `reservation:write`. `PermissionResolver.read()` then fails `MyPermissionsSchema.safeParse` on any cached set holding them, so every request recomputes from the database. Permissions stay correct with a real clock; the cost is lost caching until the roll-out finishes. I found it while debugging Step 2: `stock-availability.e2e-spec.ts` AC-10 stubs the clock, so its recompute ran at the fake time and returned 403. It went green as soon as the Step 3 contracts landed.
6. **Where the PS4 check and the venue settings live — Field to confirm.** §4 lists the PS4 raw read under `public-events.query.ts` and four ports. I put PS4 on `IEventRepository.overlapsWholeBarBooking()`, because it must run on the event write's transaction host. The review fix added a fifth port, `IVenueBookingSettings`, plus its adapter in a new `infrastructure/venue/` folder, so the events services no longer hold `VenueSettingsService` directly. P-8 / P-9 still go through `VenueSettingsService` (`businessDayRule().cutoff`, `bookingSettings()`, `updateBookingSettings()`).

## Read beyond the Read list
- `app/backend/test/staff-session.ts`, `fake-storage.ts`, `stock-schema.e2e-spec.ts`, `inventory-items.e2e-spec.ts`, `payment-slip.e2e-spec.ts`, `route-coverage.ts`, every `.down(` e2e: to mirror setup and check that no locked spec breaks on the new migration.
- `modules/purchasing/**` (supplier port / repo / service / controller) and `modules/inventory/inventory.module.ts`: module pattern.
- `modules/venue/**` (`venue.types.ts`, `venue.typeorm-repository.ts`, `venue.entity.ts`, `venue-settings.service.spec.ts`): P-9 implementation.
- `modules/iam/application/permission-resolver.service.ts`, `iam-admin.service.ts` (`onApplicationBootstrap`), `iam-enforcement.service.ts`, `modules/order/application/approval.service.ts`: Step 2 debugging (question 5).
- `common/business-date.ts`, `common/idempotency/*`, `common/openapi/api-enveloped.ts`, `common/persistence/row-values.ts`, `scripts/create-openapi-document.ts`.

## Run proof
Brief §7 on the Docker Compose `postgres` + `redis` (`infra-postgres-1`, `infra-redis-1`, already up). Two deviations, both for isolation:
1. **Database:** the throwaway `bar_brief093`, not the dev `bar`. The dev database is shared with `main` and the other worktrees, which don't know `EventsCore`, so their `migration:revert` would stumble on it.
2. **Port and process:** port 3093, running `node dist/main.js` from the `nest build` that `migration:run` / `seed:venue` produce (same code as `start:dev`, no watcher). Port 3011 was held by a process that isn't mine (a Claude app network helper), and I left it alone.

Outputs (files kept in the session scratchpad):
- `migration:run` → exit 0 (EventsCore applied; re-run: "No migrations are pending") · `seed:venue` → exit 0.
- `GET /api/health` → `{"status":200,…,"data":{"status":"ok","db":"up"}}`.
- `POST /api/auth/demo-login {"role":"owner"}` → 200 `{"ok":true}`.
- `GET /api/event-categories` → 200, 4 rows Live · DJ · ธีมไนท์ · ดูบอล, sort 1–4.
- `POST /api/events` (open, "Live jazz", fee `3000.00`) → 201 `status: draft`.
- `POST /api/events/<id>/publish` → 200 `status: published`.
- `GET /api/public/events` (no cookie) → 200, header `Cache-Control: public, max-age=60`, the event listed with no `performerFee` and no audit fields.
- `GET /api/public/venue` → 200, same header, `bookingHorizonMonths: 6`, no keys or staff-only settings. The name is the P-2 fallback `ร้านของฉัน`, because the throwaway database had no venue when the migration ran. AC 1 covers the "first venue's name" path.
- `GET /api/public/whole-bar-availability?month=2027-01` → 200 `{"month":"2027-01","closedDates":[]}`, same header.
- Extra check: `?month=2026-01` → 400 `VALIDATION_ERROR` "เดือนนี้ผ่านไปแล้ว", with **no** `Cache-Control` header.
- API stopped · `migration:revert` → exit 0 ("EventsCore1764100000000 has been reverted successfully", with event rows present) · `migration:run` → exit 0.

S3 is narrowed as the brief says: uploads, cover and gallery are proven by AC 8–10 with the fake storage. No screen work (UI none), so no screenshots.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `events-schema.e2e-spec.ts` "creates the 8 tables …" + "down removes all of it and keeps payment rows; up …" · run proof revert / run | n/a (no screen) |
| 2 | ✅ | `events-schema.e2e-spec.ts` AC 2 ×2 · locked `iam-guard` / `iam-staff` / `iam-seed` counts | n/a |
| 3 | ✅ | `events-cms.e2e-spec.ts` AC 3 · `event-category.service.spec.ts` | n/a |
| 4 | ✅ | `events-cms.e2e-spec.ts` AC 4 (replay, `IDEMPOTENCY_KEY_REUSED`) · run proof create | n/a |
| 5 | ✅ | `events-cms.e2e-spec.ts` AC 5 (7 bodies, count unchanged) · `event.service.spec.ts` | n/a |
| 6 | ✅ | `events-cms.e2e-spec.ts` AC 6 · run proof publish | n/a |
| 7 | ✅ | `events-cms.e2e-spec.ts` AC 7 · `event.service.spec.ts` PS4 case | n/a |
| 8 | ✅ | `events-cms.e2e-spec.ts` AC 8 | n/a |
| 9 | ✅ | `events-cms.e2e-spec.ts` AC 9 (cover copy, `venue` columns 4 / 90 / 100.00, 400 ×2) · `venue-settings.service.spec.ts` P-9 cases | n/a |
| 10 | ✅ | `events-cms.e2e-spec.ts` AC 10 (replay, 8 + 409, soft delete with `deleted_by`, sort 9) · `venue-profile.service.spec.ts` | n/a |
| 11 | ✅ | `events-public.e2e-spec.ts` AC 11 · run proof | n/a |
| 12 | ✅ | `events-public.e2e-spec.ts` AC 12 · run proof | n/a |
| 13 | ✅ | `events-public.e2e-spec.ts` AC 13 · `public-events.service.spec.ts` · run proof (incl. 400 without cache header) | n/a |
| 14 | ✅ | `events-cms.e2e-spec.ts` AC 14 ×2 (12 staff routes → 403 · 4 unknown ids → 404) | n/a |

## Disclosures
- **Spec vs reality gaps:** none left open. The 2 brief-check gaps were closed in Rev 2. Questions 1–5 above are builder decisions inside behaviour bounds.
- **Compromises:** none. The unit specs' stand-in cast was removed in the review fix. The only remaining `as unknown as` in reach is the existing `test/fake-storage.ts` `asStorage` helper, which is not changed by this brief.
- **Callers affected:**
  - `VenueSettingsService` / venue repository (P-9: entity, `LockedVenueSettings`, `VenueRecord`): `venue-settings`, `venue`, `venue-seed`, `venue-payment-settings` e2e passed 23/23 on their own, and pass in the full run.
  - `clearStaffAndVenue` (P-13): every e2e spec, full run 433/433.
  - Events now reach `VenueSettingsService` through `VenueBookingSettingsAdapter`: re-ran the events e2e and `venue-settings` e2e, 25/25.
  - One flake: on the Step 2 run, `menu-photos.e2e-spec.ts` returned 501 twice. It passed alone and in the full gate run.
- **Files outside the code map** (brief §4 / §9):
  - `app/backend/src/modules/venue/application/venue-settings.service.spec.ts`: its fixtures gain the 3 new `LockedVenueSettings` / `VenueRecord` fields (typecheck) and 3 P-9 cases.
  - `app/backend/src/modules/events/domain/ports/venue-booking-settings.port.ts`: a fifth port; §4 lists four. Added in the review fix for CORE-01; see question 6.
  - `app/backend/src/modules/events/infrastructure/venue/venue-booking-settings.adapter.ts`: new folder under `infrastructure/`; same reason.
  - The rest of `modules/events/**` is inside the code-map folders.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:**
  - `docs/features/events-reservations/design.md`: *Slices* E① marked built (audit pending), plus *Code map* rows (Step 8). *As-is* is left to Cowork.
  - `docs/api/openapi.json` regenerated: +12 paths; permission-code enums and `ApiError` widened; no path removed.
  - Migration to run: `EventsCore1764100000000`. No new env keys.
  - P-15: the IAM cache may hold an Owner's old permission set for up to 15 min after deploy. Accepted as for BRIEF-085; see also question 5.

### Fix round 1 — `838fe71`
- Implementer: kj (Claude Code · Opus 5.5)
- Audit report: PASS, no `## FIX` items. This round is `ship` §1: `main` changed shared files during the audit (BRIEF-096, PR #164 → `3c39e84`), so `main` is merged as a fix commit before H. A compact re-audit is needed.
- `[merge] ✓` `git merge origin/main`: `app/backend/scripts/create-openapi-document.ts` and `docs/api/openapi.json` auto-merged with no textual conflict. `openapi:export` regenerated the spec byte-identical to the auto-merged file, so the merge commit carries both files as merged (`StockCountsController` and `EventsController` both exported). `openapi:check` exit 0.
- Found, not fixed (outside the FIX list): none.
- Gates re-run on `838fe71`, brief §5 order:
  - Contracts: lint 0 · typecheck 0 · test 0, 21 files / 227 tests.
  - Backend: lint 0 · typecheck 0 · unit 0, 99 files / 534 tests.
  - `openapi:check` 0.
  - Frontend: typecheck 0 · test 0, 79 / 371.
  - Mobile typecheck 0.
  - `check-lock.sh` pass (locked at `4533394`).
- Backend e2e:
  - First run on shared Redis `:6379`: exit 1, 20 failed / 457, mostly 401s in auth, venue and iam-admin. A concurrent run flushed the shared Redis.
  - Re-run on a throwaway Redis `:6383` (`docker run --rm redis-brief093`) with `PGDATABASE_TEST=bar_test_brief093` dropped first: exit 1, 1 failed / 457. `auth-mobile` "login_failed when an m. state has expired" is a timing test outside both diffs; it passed 9/9 alone, twice.
  - Third run, same isolation: exit 0, 62 files / 457 tests.
- Push: the first `git push` was refused by the pre-push hook. Two frontend tests hit the 15 s `testTimeout` at host load average 26 (`MenuEditor.test.tsx`, `PoliciesScreen.test.tsx`). The frontend suite passed 371/371 alone, and the second push passed the hook (9/9 tasks). No `--no-verify` used.
- Run proof: not re-run. The merge adds BRIEF-096's count routes and touches no BRIEF-093 runtime file; the events e2e (AC 1–14) are green in the full run above.
- CI run on `838fe71`: https://github.com/khaijeaw65/bar-management-system/actions/runs/48802599900
