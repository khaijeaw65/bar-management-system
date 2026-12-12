# BRIEF-101 — Guest booking requests from the public page, rate limits on public routes, and the daily phone purge (events slice E③)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork (fallback Codex) |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) · [design](../features/events-reservations/design.md) *Slices* E③ · [DR-040](../decisions/DR-040-turnstile-bot-check.md) (Turnstile) |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | BRIEF-093 (E①) merged · BRIEF-100 (E②) merged (`9d23bba`) · **Unblocks** E④ (confirm / decline), W3 (public request forms), ticketing T② (reuses the Turnstile check + limiter) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high (owner-accepted oversize) |
| **Flags** | external integration (hard: Cloudflare Turnstile verify, fail closed) · personal data (hard: guest name + phone from an anonymous form, PDPA consent, purge) · new pattern (scheduled BullMQ job; `trust proxy`) — **owner-accepted oversize** (Field, in session, 2026-12-11: E③ slice row) |

## 1. Goal
A guest on the public page asks for a table, or for the whole bar, without signing in: name, phone, headcount, time, note and a consent tick. The request lands as "รอยืนยัน" for staff (E④ confirms). A Cloudflare Turnstile check (a free, usually invisible bot check) runs first and rejects on any doubt. Every `/public/*` route gets a per-IP limit. A daily job deletes guest phone numbers 30 days after the booking date. Requirements: R13, R14, R16, R20; I-3; PS3, PS5; DR-040.

## 2. Scope
**In:** `POST /public/reservation-requests`; `ITurnstileVerifier` port + Cloudflare adapter + config; `PublicRateLimitGuard` on every `/public/*` route (E①'s 3 GETs + this POST); `app.set('trust proxy', 1)`; the daily phone-purge scheduler + processor; contracts; error code `BOT_CHECK_FAILED`; `.env.example` key; `docs/infra.md` Turnstile row (DR-040 Locks).
**Out:** confirm / decline and seat assignment → E④ · the web form + Turnstile widget → W3 · ticket holds → T② (reuses this brief's verifier and limiter) · e-mail / LINE notification of a new request (not in the spec).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | No session: `POST /api/public/reservation-requests` scope `seats` with a passing token, consent `true`, a date inside the horizon | 201 `{ id, status: 'requested', scope, startsAt }` (nothing else); row: `source 'guest'`, `status 'requested'`, no seats, `consent_at` set, `phone_purge_at = startsAt + 30 days`, `created_by` null |
| 2 | Same with scope `whole_bar` (+ `endsAt`) | 201; row `whole_bar`, `requested` |
| 3 | Turnstile says no · Cloudflare times out (3 s) or errors · the secret is empty | 403 `BOT_CHECK_FAILED`, nothing written (fail closed, DR-040) |
| 4 | Body breaks P-2 (consent missing / false, no phone, headcount 0, past time, bad phone, `endsAt` on a seat request, …) | 400 `VALIDATION_ERROR`, nothing written; the Turnstile call is not made |
| 5 | The date is past the venue's horizon (P-4 of BRIEF-093 / P-8) | 409 `RESERVATION_NOT_OPEN` `data.reason 'beyond_horizon'`, nothing written |
| 6 | A confirmed whole bar (`booked` / `arrived`) overlaps the request's window — seat or whole-bar request | 409 `RESERVATION_CONFLICT` (`data: null`), nothing written (PS5, R14). A `requested` whole bar blocks nothing. |
| 7 | 6th request from one IP within 10 min · 4th Turnstile-passed request for one phone within 24 h | 429 `RATE_LIMITED` + `Retry-After` (seconds), nothing written · for the IP limit no Turnstile call |
| 8 | 121st public GET from one IP within a minute | 429 `RATE_LIMITED` + `Retry-After`; no `Cache-Control: public` on it |
| 9 | Behind one proxy hop: two requests with different `X-Forwarded-For` | counted per forwarded address (trust proxy 1) |
| 10 | Rows: guest phone with `phone_purge_at` in the past (requested, booked, cancelled; guest- and staff-sourced) · one in the future · one without phone · then the purge runs | past rows: `guest_phone` NULL, every other column except `updated_at` unchanged (`updated_by` unchanged); future row keeps its phone; the run logs `reservation.phones_purged count=<n>` without numbers |
| 11 | App boots twice | exactly one job scheduler `reservation-phone-purge` (pattern `0 4 * * *`, `tz Asia/Bangkok`, template `opts.attempts = 3`) exists in Redis |
| 12 | A staff POS list after a guest request | `GET /api/reservations` shows the row with `source 'guest'`, `status 'requested'`, `seats []` |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/providers/config/turnstile/` (new: `configuration.ts`, `config.module.ts`, `config.service.ts`) | `TURNSTILE_SECRET_KEY` (may be empty → every check fails), `TURNSTILE_VERIFY_URL` default `https://challenges.cloudflare.com/turnstile/v0/siteverify` — pattern `providers/config/easyslip/` |
| `app/backend/src/modules/events/domain/ports/turnstile-verifier.port.ts` · `infrastructure/turnstile/cloudflare-turnstile.verifier.ts` (+ spec) (new) | `export abstract class ITurnstileVerifier { public abstract verify(token: string, ip: string): Promise<boolean> }` (NEST-02); the adapter returns `false` on every failure (P-3) — never throws |
| `app/backend/src/modules/events/infrastructure/http/public-rate-limit.guard.ts` (+ spec) · `application/public-rate-limit.ts` (new) | GET limit guard (P-6) · the limiter class (P-5) |
| `app/backend/src/modules/events/application/reservation-request.service.ts` (+ spec) (new) | P-1…P-5 — injects the repository, night lock, `ITurnstileVerifier`, the limiter, `IVenueBookingSettings` (cutoff + horizon), `Clock` |
| `app/backend/src/modules/events/application/booking-horizon.ts` (+ spec) (new) · `public-events.service.ts` | shared month-horizon helper (F-2) |
| `app/backend/src/modules/events/infrastructure/http/public-requests.controller.ts` (new) · `public.controller.ts` | POST route · guard on the 3 GETs |
| `app/backend/src/modules/events/infrastructure/queue/phone-purge.processor.ts` · `phone-purge.scheduler.ts` (+ specs) (new) | P-7 (design code map names `phone-purge.processor.ts`) |
| `app/backend/src/modules/events/infrastructure/persistence/reservation.entity.ts` | map `consent_at` (`consentAt: Date | null`); update the "not mapped here" comment (`:5`) |
| `app/backend/src/modules/events/events.module.ts` · reservation repository / sql | `BullModule.registerQueue`, config module, providers; `insertRequest`, overlap read, purge batch |
| `app/backend/src/bootstrap/configure-app.ts` | `app.set('trust proxy', 1)` (P-6) |
| `app/backend/.env.example` · `app/backend/test/set-auth-env.ts` | `TURNSTILE_SECRET_KEY=` · e2e default = Cloudflare's always-pass test secret `1x0000000000000000000000000000000AA` (overridden by the fake in specs) |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | + `PublicRequestsController`; `{ provide: X, useValue: {} }` stubs for `ReservationRequestService`, the limiter class and anything `PublicRateLimitGuard` injects; regenerated |
| `app/packages/contracts/src/schemas/reservations.ts` (+ test) · `errors.ts` | `ReservationRequestWrite`, `ReservationRequestReceipt`; `BOT_CHECK_FAILED` |
| `app/backend/test/reservation-requests.e2e-spec.ts` · `phone-purge.e2e-spec.ts` (new) | AC 1–9, 12 · AC 10–11 |
| `docs/infra.md` · `docs/features/events-reservations/design.md` | DR-040 Turnstile row · Step 7: *Slices* E③ + *Code map* rows |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/events-reservations/requirements.md` | Flow 4, 6 · R13 R14 R16 R20 · I-3 | what the guest does |
| `docs/features/events-reservations/design.md` | P1 `reservation` · P2 *Public* POST + *Errors* · *Jobs* · *Contract additions* PS3, PS5, `RESERVATION_NOT_OPEN`, *E① triage* (rate limit lands here) · *Rules* bullet 1 · *Invariant enforcement* I-3 · *Slices* E③ | contract |
| `docs/features/events-reservations/ui.md` | *State matrix* rows "Table request", "Whole-bar request" · *Messages & strings* (Public) · PS3, PS5 | errors the form shows |
| `docs/decisions/DR-040-turnstile-bot-check.md` | Option A *Under the hood* · *Locks* · the 2026-12-10 note (`BOT_CHECK_FAILED` 403) | bot check |
| `app/backend/src/modules/customer/application/customer-throttle.ts` | whole | limiter pattern (fails open) |
| `app/backend/src/modules/events/application/reservation.service.ts` · `public-events.service.ts` | overlap check + night lock · horizon (`openMonth`) | reuse |
| `app/backend/src/modules/payment/infrastructure/queue/payment-expiry.processor.ts` · `payment.module.ts` | BullMQ processor + `registerQueue` | job pattern |
| `docs/rules/backend.md` | NEST-02 · NEST-45 · NEST-50 · NEST-55 · NEST-56 · NEST-71 | rules |
| `docs/rules/audit.md` | §3 INT-1…INT-5 · SEC-1, SEC-2, SEC-5, SEC-6 · TX-1, TX-4, TX-5 | flag checklists |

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
docker run -d --rm --name redis101 -p 6391:6379 redis:7-alpine
REDIS_URL=redis://127.0.0.1:6391 PGDATABASE_TEST=bar_test_brief101 pnpm --filter @bar/backend test:e2e
docker stop redis101
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck
pnpm --filter @bar/mobile typecheck
```

## 6. Acceptance test plan  *(e2e)*
Executor writes both specs at Step 0, runs them red, commits them as `test(BRIEF-101): acceptance (red)`. Setup mirrors `test/events-public.e2e-spec.ts` + `test/reservations.e2e-spec.ts` (`seedVenue`, `clearStaffAndVenue`, Redis `flushdb` per test). `.overrideProvider(ITurnstileVerifier)` with a scripted fake (`next: 'pass' | 'fail' | 'unavailable'` — `unavailable` resolves `false` like the adapter on a timeout; `calls`, `lastIp`), as `payment-slip.e2e-spec.ts` scripts `SlipVerifier`. Times relative to `Date.now()`, Bangkok dates.
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | fake `pass` | seat request D+3 20:00, 4 guests, phone `0800000001`, note, consent | 201 body keys exactly `id, status, scope, startsAt`; row as AC 1 (`consent_at` set); fake called once with the token and `expect.any(String)` as IP | `reservation-requests.e2e-spec.ts` |
| 2 | fake `pass` | whole-bar request D+4 19:00 → D+5 02:00 | 201; row `whole_bar` | same |
| 3 | fake `fail` · `unavailable` | seat request ×2 | 403 `BOT_CHECK_FAILED` ×2; 0 rows | same |
| 4 | fake `pass` | 7 bad bodies (consent false, consent missing, no phone, headcount 0, `startsAt` yesterday, phone `abc`, `endsAt` on scope `seats`) | each 400; 0 rows; fake `calls` 0 | same |
| 5 | fake `pass` · `seedVenue` default horizon 6 (`EventsCore.ts:22`) | request 7 months ahead | 409 `RESERVATION_NOT_OPEN` `{ reason: 'beyond_horizon' }`; 0 rows | same |
| 6 | fake `pass` · Owner session: whole bar D+6 18:00–23:00 (`booked`, `POST /reservations/whole-bar`) · a guest whole-bar request D+7 19:00–23:00 (`requested`) | seat request D+6 20:00 · whole-bar request D+6 19:00–22:00 · seat request D+7 20:00 | 409 `RESERVATION_CONFLICT` · 409 · 201 | same |
| 7 | fake `pass` | 6 requests from one IP (distinct phones) · 4 from distinct IPs (`X-Forwarded-For`) with one phone | 5×201 then 429 with `retry-after` > 0, fake not called for the 6th · 3×201 then 429; fake `calls` = 4 (the 4th passes the check, then the phone limit rejects it) | same |
| 8 | — | 121 × `GET /api/public/events` from one IP | first 120 → 200, 121st → 429 with `retry-after`, its `cache-control` does not contain `public` | same |
| 9 | — | `GET /api/public/events` ×121 with `X-Forwarded-For: 203.0.113.1`, then 1 with `203.0.113.2` | 429 for .1 · 200 for .2 | same |
| 12 | AC 1 row | Staff `GET /api/reservations?from&to` | row with `source 'guest'`, `status 'requested'`, `seats []` | same |
| 10 | rows by SQL (phones `0800000001`…): 3 past rows — `requested`/guest, `booked`/staff, `cancelled`/guest — with `phone_purge_at` = now − 1 day; 1 row purging now + 1 day; 1 row without a phone | `app.get(PhonePurgeProcessor).process(job)` (one direct call) | the 3 past rows: phone NULL; `phone_purge_at`, `status`, `source`, `guest_name`, `created_by`, `updated_by` equal the seeded values (only `updated_at` may move); future row keeps its phone; logger spy sees `count=3` and none of the digits | `phone-purge.e2e-spec.ts` |
| 11 | — | close and re-create the app (second `Test.createTestingModule` on the same Redis) | `queue.getJobSchedulers()` → exactly one `reservation-phone-purge`, pattern `0 4 * * *`, tz `Asia/Bangkok` | same |

Cases already true before the build: none — the route, guard and job do not exist. So every red is an assertion, the lock commit also adds `domain/ports/turnstile-verifier.port.ts` (the abstract class only, no behaviour), and `phone-purge.e2e-spec.ts` loads the processor with `await import(…)` inside each test, so a missing module fails that test, not the file. AC 8–9 fail red on the missing limiter.

## 7. Run proof  *(runproof)*
Real Cloudflare call with its published test keys (no account needed): always-pass secret `1x0000000000000000000000000000000AA`, always-fail `2x0000000000000000000000000000000AA`; any token string is accepted by the test secrets. Own DB `bar_brief101`, port 3101:
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
PGPASSWORD=bar psql -h localhost -U bar -d postgres -c 'CREATE DATABASE bar_brief101'
(cd app/backend && PGDATABASE=bar_brief101 pnpm migration:run && PGDATABASE=bar_brief101 pnpm seed:venue)
(cd app/backend && PGDATABASE=bar_brief101 PORT=3101 TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA node dist/main.js > /tmp/api101.log 2>&1 &)
sleep 15
curl -s localhost:3101/api/health
```
Then (date: `date -v+1d +%Y-%m-%d` on macOS): `POST /api/public/reservation-requests` (seat, tomorrow 20:00 `+07:00` in the JSON body, phone `0800000001`, `turnstileToken: "XXXX.DUMMY.TOKEN.XXXX"`) → 201 · 2 more with the same phone → 201, the 4th → 429 (phone) · 2 more with new phones → 201, the next → 429 (IP, 6th POST) with `Retry-After` · restart with the always-fail secret → 403 `BOT_CHECK_FAILED` · `docker compose -f infra/docker-compose.yml exec -T redis redis-cli --scan --pattern 'bull:reservation-phone-purge*'` shows the scheduler. Write each call as `curl -s -i -X POST -H 'content-type: application/json' -d '<json>' localhost:3101/api/public/reservation-requests`. Stop: `kill $(lsof -ti tcp:3101)`. Record outputs in the handoff; the request IP in the log is the socket address (no proxy locally).

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** none (Dry Run 2026-12-12: `configure-app.ts`, `.env.example`, `set-auth-env.ts`, `create-openapi-document.ts`, `docs/infra.md` are not protected; no locked e2e changes — `events-public.e2e-spec.ts` flushes Redis per test and stays far under the GET limit). `events-reservations/design.md` is edited only in the rows Step 6 names.
- **Pre-decided** (Source: Field, in session, 2026-12-12 — E③ triage answers, and this brief's Ready OK, unless stated):
  - **P-1 Request row.** New port method `insertRequest(fields, consentAt)` (the existing `insert` hard-codes `staff` / `booked`, `reservation.typeorm-repository.ts:59`) writes `source 'guest'`, `status 'requested'`, `consent_at = clock.now()`, `phone_purge_at = startsAt + interval '30 days'`, no `reservation_seat` rows, `created_by` NULL (no session — `AuditSubscriber` leaves it null). `reservation` entity `save()` (NEST-50). Log `reservation.requested id=<id> scope=<scope>` — never name or phone.
  - **P-2 Body** (`.strict()`): `scope 'seats' | 'whole_bar'` · `startsAt` ISO, in the future · `endsAt` ISO, required for `whole_bar` (`> startsAt`, ≤ 24 h), forbidden for `seats` · `guestName` trim 1–100 · `guestPhone` `/^[0-9+\- ]{6,20}$/` (required) · `headcount` int 1–500 · `note` trim ≤ 1000 or `null` (blank → null via `blankToNull`, as `reservation-fields.ts`; `phonePurgeAt` there is exported and reused) · `consent` literal `true` · `turnstileToken` string 1–2048. Validation runs first: a bad body costs no quota (IP or phone) and makes no external call.
  - **P-3 Turnstile (DR-040 A).** Order (all in `ReservationRequestService`): validate (P-2) → POST IP limit (P-5) → `ITurnstileVerifier.verify(token, ip)` → phone limit (P-5; counts only requests that passed Turnstile, so a caller without a valid token cannot burn a guest's quota) → transaction. The adapter `POST`s `secret`, `response`, `remoteip` as form data to `TURNSTILE_VERIFY_URL` with `AbortSignal.timeout(3000)`; `success === true` → pass; anything else (false, non-200, timeout, network error, empty secret, unparsable body) → 403 `BOT_CHECK_FAILED` "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ ลองใหม่อีกครั้ง". The raw Cloudflare response is never returned or logged (only `error-codes` names at `warn`). Outside any transaction (INT-5, NEST-55).
  - **P-4 Checks inside the transaction.** Take BRIEF-100's night lock (`IReservationNightLock.acquire(window)`) — request window = `[startsAt, startsAt]` for seats, `[startsAt, endsAt]` for whole bar; horizon = `monthIndex(businessDate(startsAt, cutoff)) − monthIndex(businessDate(now, cutoff)) ≤ booking_horizon_months` (the whole horizon month is open — identical to `openMonth`; extract the month math from `public-events.service.ts:46-55` into an exported pure helper `application/booking-horizon.ts` used by both) → else 409 `RESERVATION_NOT_OPEN` `beyond_horizon`; `startsAt ≤ now` is a 400 in P-2 (zod refine against the request time is not possible, so the service checks it right after parsing, before any counter); a confirmed whole bar overlapping (`booked` / `arrived`, BRIEF-100 P-5 SQL) → 409 `RESERVATION_CONFLICT` `data: null`. A `requested` row blocks nothing (R14). A whole-bar request is **not** checked against published ticketed events here — E④'s confirm checks that (BRIEF-100 P-5).
  - **P-5 Limits** (`CustomerThrottle.allow` pattern, fixed window, Redis keys `public:post:ip:<ip>`, `public:post:phone:<digits only>`, `public:get:ip:<ip>`): POST 5 per IP per 600 s and 3 per phone per 86 400 s; public GETs 120 per IP per 60 s. Over the limit → 429 `RATE_LIMITED` "ส่งคำขอบ่อยเกินไป" with `Retry-After` = the key's remaining TTL (≥ 1). Redis down → allow (fails open, as `CustomerThrottle`); Turnstile still fails closed. A request rejected later (403 / 409) still counts. The phone key is a hash: `sha256(normalised)` hex — normalised = digits only, a leading `66` becomes `0` (`+66 81…` and `081…` share one bucket); no raw phone in Redis. The limiter is a new class (`application/public-rate-limit.ts`; `CustomerThrottle` unchanged): one MULTI of `SET NX EX` + `INCR` + `TTL` → `{ allowed, retryAfterSeconds: max(1, ttl) }`; Redis error → allowed, no `Retry-After`.
  - **P-6 Where the limit runs.** `PublicRateLimitGuard` (`@UseGuards` on `PublicController` only, after the global guards, which early-return for `@Public`) handles the GET limit; it sets `Retry-After` on the response, then throws `DomainException('RATE_LIMITED', …, 429)` (pattern `guest-session.service.ts:39`). The POST IP limit and the phone limit run in `ReservationRequestService` (P-3 order), which sets `Retry-After` through the controller's `@Res({ passthrough: true })`. Client IP = `request.ip` with `app.set('trust proxy', 1)` in `configure-app.ts` (one hop: the ALB, `docs/infra.md:16`, `:33`; ALB `X-Forwarded-For` mode default `append`, so the right-most address — the one the ALB added — is used and a spoofed left part is ignored). This also fixes the guest-QR throttle's IP (`customer-qr.controller.ts:53`). `docs/infra.md` gets the note: "Adding CloudFront or another proxy, or changing the ALB's X-Forwarded-For mode, requires changing `trust proxy` in `configure-app.ts`." The ALB is IPv4 only today (`alb.tf`).
  - **P-7 Purge job.** Queue `reservation-phone-purge` registered in `EventsModule`. `PhonePurgeScheduler` (`OnApplicationBootstrap`) calls `queue.upsertJobScheduler('reservation-phone-purge', { pattern: '0 4 * * *', tz: 'Asia/Bangkok' }, { name: 'purge', opts: { attempts: 3, backoff: { type: 'fixed', delay: 60000 }, removeOnComplete: true, removeOnFail: { count: 30 } } })` — idempotent across boots and tasks. `PhonePurgeProcessor` runs in `api` (DR-033 fallback, as `payment-expiry.processor.ts`): loops `SELECT id FROM reservation WHERE guest_phone IS NOT NULL AND phone_purge_at < now() ORDER BY id LIMIT 500`, loads those entities, sets `guestPhone = null`, `save()` (NEST-50), until a batch returns 0 ids (if a batch clears fewer rows than it selected: warn and stop — no endless loop); each batch in its own transaction; logs the total. `updated_by` stays as it was (no CLS user, `audit.subscriber.ts:41-44`); `updated_at` moves by the trigger (DR-023).
  - **P-8 Contracts.** `ReservationRequestWriteSchema` (P-2), `ReservationRequestReceiptSchema { id, status, scope, startsAt }`; `BOT_CHECK_FAILED` appended to `ErrorCodeSchema`.
  - **P-9 Env (DR-040 Locks).** `TURNSTILE_SECRET_KEY=` (empty) in `app/backend/.env.example` with a comment naming Cloudflare's test secrets; `docs/infra.md` already has the Turnstile row (`:161`) — verify only. `TURNSTILE_SITE_KEY` (web) lands with W3.
  - **P-10 Duplicates (TX-1, TX-5).** No idempotency key. Turnstile tokens are single-use, so a resubmit with the same token gets 403 `BOT_CHECK_FAILED` (Cloudflare `timeout-or-duplicate`) and writes nothing; a resubmit with a fresh token creates a second `requested` row, which staff decline in E④ — accepted, a request blocks nothing (R14). W3 disables submit while a request is in flight. Step 2's unit spec includes `timeout-or-duplicate` → fail.
  - **P-11 Test data (SEC-5).** Contract / OpenAPI examples, unit specs and e2e fixtures use made-up phones `0800000001`–`0800000009` and the name "ทดสอบ"; AC 10's log check asserts those digits are absent.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent on `main` @ 17e6864 (BRIEF-093, 100 merged); every row closed in Rev 1.
| Step | Touches | Needs → exists? | Would block / guess → resolved by |
|---|---|---|---|
| 0 | 2 new specs | `seedVenue` (horizon 6, `EventsCore.ts:22`), `clearStaffAndVenue`, `overrideProvider` pattern ✓ | missing-import red → port file in lock + dynamic import · AC 4 vs guard → F-1 move · AC 5/6/10 fixtures pinned |
| 1 | contracts | `ErrorCodeSchema` `errors.ts:4-56` ✓ · existing `GuestPhoneSchema` nullable → new required one | "future" check placement → P-4 |
| 2 | turnstile config / port / adapter | easyslip config pattern ✓ · native `fetch` + `AbortSignal.timeout` ✓ | port contract → code map (`ITurnstileVerifier`, `Promise<boolean>`) · wiring → Step 2 |
| 3 | `configure-app.ts`, limiter, GET guard | `NestExpressApplication` cast ✓ · filter keeps headers ✓ · `events-public` e2e flushes Redis ✓ | `Retry-After` TTL → P-5 limiter class |
| 4 | request service / controller / repo / horizon helper | night lock + overlap SQL ✓ · `openMonth` private → shared helper · `insert` hard-codes staff/booked → `insertRequest` · `consent_at` unmapped → entity row | openapi stubs → code map |
| 5 | scheduler / processor | bullmq 6.3.11 `upsertJobScheduler` (`queue.d.ts:205`), `getJobSchedulers` (`:262`) ✓ · `@Transactional` outside HTTP ✓ | `updated_at` moves → AC 10 wording |
| 6 | env, infra, gates, run proof, design | none protected ✓ · `docs/infra.md:161` row exists | run-proof counts by phone vs IP, date, `redis-cli`, `kill` → §7 |

**BR-10 risk:** INT-1…5 covered (P-3, P-7) · SEC-1/2/3/4/6 n/a or covered · SEC-5 (P-1, P-5 hash, P-11) · TX-1/TX-5 (P-10) · TX-2 (P-4 lock, limiter MULTI) · TX-6 (Step 6 callers) · phone-quota abuse closed by counting the phone after Turnstile · proxy hop 1 verified against `docs/infra.md:16`, `:33`, `alb.tf` (append mode, IPv4).

Whole-brief checks: A gates ✓ · B depends-on merged; in flight: none touching `modules/events` (BRIEF-099 merged) · D run proof needs outbound HTTPS to `challenges.cloudflare.com` from the host ✓ · E Read list sections exist ✓.

Notes for Field (no action): guests on one Wi-Fi or a carrier NAT share an IP bucket · Turnstile receives the guest IP — W3's privacy text may name Cloudflare · `Retry-After` is not in CORS `exposedHeaders` — W3 will need it.

`Reviewed: subagent · standard · BR gaps 13 closed · 2026-12-12` · `BR-10 risk: subagent · strongest · 6 closed`

**Builder's choice**
| Item | Bound |
|---|---|
| File split, helper and SQL constant names inside `modules/events/` and `providers/config/turnstile/` | code-map folders; one class per file |
| Unit-test fakes | the `.spec.ts` files |
| e2e helper names | the 2 new specs; behaviour exactly §6 |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the 2 e2e specs from §6 → run → red → lock commit | red assertion output in the handoff |
| 1 | Contracts (P-8) + build | contracts gates green |
| 2 | Turnstile config + port + Cloudflare adapter + `events.module.ts` wiring (+ spec: pass, false, non-200, timeout, empty secret) | unit green |
| 3 | `trust proxy` + limiter + `PublicRateLimitGuard` on the public GETs (+ wiring; `public.controller.ts` `NO_AUTH` text updated) | AC 8, 9 green; events-public e2e still green |
| 4 | booking-horizon helper + `ReservationRequestService` + `PublicRequestsController` + repository insert / checks + OpenAPI export | AC 1–7, 12 green |
| 5 | Purge scheduler + processor (+ `BullModule.registerQueue` wiring) | AC 10, 11 green |
| 6 | `.env.example`, `set-auth-env.ts`, `docs/infra.md` row; all §5 gates; §7 run proof; design *Slices* E③ + *Code map* rows | all green, outputs recorded, handoff written with *Callers affected* for any change to the shared overlap SQL / reservation repository (BRIEF-100 seat and whole-bar paths) |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). E③ triage answered by Field in session: `trust proxy` 1 hop · limits POST 5 / IP / 10 min + 3 / phone / day, GETs 120 / IP / min · BullMQ scheduler daily 04:00 Bangkok. |
| 1 | 2026-12-12 | Dry Run: BR walk (1 blocker + 12) and BR-10 (6) closed — POST limits move into the service after validation; phone counted after Turnstile; shared horizon helper; `ITurnstileVerifier` contract. |
| 1 | 2026-12-12 | Ready — Field, in session (00:17, "ready"). |
