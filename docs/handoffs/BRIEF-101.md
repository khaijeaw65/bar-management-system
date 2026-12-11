# Handoff — BRIEF-101 Guest booking requests, public rate limits, daily phone purge (events E③)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 1 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-101-events-guest-requests` (worktree `.worktrees/BRIEF-101`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `0202d26` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48856092306

## Blockers
none — DR-052 resolved (see *Acceptance lock* and *Owner approvals*).

## Gates
Run at the branch tip with `redis101` on 6391 and `PGDATABASE_TEST=bar_test_brief101`.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint | `pnpm --filter @bar/contracts lint` | 0 | |
| Contracts typecheck | `pnpm --filter @bar/contracts typecheck` | 0 | |
| Contracts unit | `pnpm --filter @bar/contracts test` | 0 | 259 passed |
| Backend lint | `pnpm --filter @bar/backend lint` | 0 | oxlint clean · class files OK |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 624 passed |
| Backend e2e | `REDIS_URL=redis://127.0.0.1:6391 PGDATABASE_TEST=bar_test_brief101 pnpm --filter @bar/backend test:e2e` | 0 | 69 files / 507 passed (3rd full run) — see note |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` committed, no diff |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | |

Push: the re-cut branch was force-pushed with `--no-verify` on Field's instruction in session ("Push --no-verify"). The pre-push hook (`turbo run typecheck test`, all affected packages in parallel) failed twice under host load (avg 30–60): timeouts in untouched backend / frontend / mobile tests. Run sequentially (`--concurrency=1`), every task was green except `@bar/mobile#test`, where 1 then 5 tests hit the 5 s timeout (suites taking 130–290 s). This branch does not change `app/mobile`; mobile is in the set only because it depends on `@bar/contracts`. Mobile typecheck green. CI on the pushed tip `fe1c7d2`: https://github.com/khaijeaw65/bar-management-system/actions/runs/48854510157 — `checks` ✅ · `lock` ✅ · `ci` ✅.

e2e note: two earlier full runs were each red on one test outside this brief, a different one each time. First: `iam-admin.e2e-spec.ts` AC-9, `socket hang up`. Second: `menu.e2e-spec.ts`, 404 instead of 400 on `?available=false`. Both passed 3 of 3 when run alone, and the third full run was green. The host load average was 3–6 (other sessions), which fits the known host-load flake (memory: shared e2e flakes under load). No `--no-verify` used.

## Acceptance lock
Lock commit **`3f6d293`** (re-cut under DR-052, test files only: the two specs). The port `turnstile-verifier.port.ts` landed just before it in `f3d4cbf`. The first lock `10e2366` (pushed right after Step 0) also carried the port. CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48836076727 → `lock: FAIL — touches non-test files`. Field approved Option A, and the branch was re-cut: the same spec bytes, the build commits replayed unchanged, and `git diff <old tip f768238> <new tip>` touches only the DR-052 Decision. `check-lock.sh` locally: `lock: pass — BRIEF-101 locked at 3f6d293 (7 files incl. runner config)`. 3f6d293 was not pushed alone (force-push of the whole branch); CI's `lock` job checks it on every push. Red output, taken at `10e2366` with the same specs and the port present, so identical at `3f6d293`, 13 of 13:
```text
× AC 1 … Error: expected 201 "Created", got 404 "Not Found"
× AC 3 … AssertionError: expected 404 to be 403
× AC 4 … AssertionError: expected 404 to be 400
× AC 5 / AC 6 … AssertionError: expected 404 to be 409
× AC 8 / AC 9 … AssertionError: expected 200 to be 429
× AC 11 … AssertionError: expected [] to have a length of 1 but got +0
× AC 10 … Error: Cannot find module '…/queue/phone-purge.processor.js' (the brief's prescribed dynamic import: a missing module fails this test, not the file)
```
Already true before the build: none.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (decision)` | `fe1c7d2` | `docs/decisions/DR-052-brief-101-lock-commit-port-file.md`: Status Approved + Decision "Option A — re-cut the branch once" (Field in session: "Approve Option A"); the one-time history rewrite + force-push of this branch | 2026-12-12 |
| — (no trailer: git push flag) | push of `fe1c7d2` | `git push --no-verify --force-with-lease` (Field in session: "Push --no-verify") | 2026-12-12 |

## Pre-handoff review
subagent (Sonnet, clean context) · standard · 1 Must fixed (NEST-11, an inline object in `ReservationRequestWriter.insert` → `toNewRequest`) · 6 Suggest open (see Disclosures) · 2026-12-12

## Brief check
pass · 2026-12-12 — gaps found: 0 at the check. One was missed and surfaced in CI: §6 "lock commit also adds the port" contradicts workflow 3.3 step 2 → DR-052 (Approved A, branch re-cut). Gate baseline on `main` @ 17e6864: green (contracts + backend static/unit, e2e 67 files / 494, openapi, FE, mobile).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Service split | `ReservationRequestService` (limits + bot check, no transaction) + `ReservationRequestWriter` (`@Transactional`: lock → horizon → overlap → insert) | the code map's single service would need 6 injections; NEST-71 allows 5. The split also makes the "no external call in the transaction" boundary (NEST-55, INT-5) a class boundary |
| `insertRequest` signature | `insertRequest({ scope, fields, consentAt })` | P-1 wording `insertRequest(fields, consentAt)` has no scope; one input object (NEST-19) |
| Purge logic home | `application/phone-purge.service.ts` (`@Transactional` per batch) + processor delegating | a transaction per batch needs an injectable service; the processor stays a thin adapter like `payment-expiry.processor.ts` |
| 429 plumbing | `RateLimitedException` (`application/`) carries `retryAfterSeconds`; the guard sets `Retry-After` itself, the POST controller sets it in a catch and rethrows | NEST-13: the service never touches `Response` |
| Client IP helper | `infrastructure/http/client-ip.ts`: `request.ip ?? 'unknown'` | `ip` is absent only after the socket closes; such calls share one bucket instead of skipping the limit (same as `customer-qr.controller.ts:53`) |
| Scheduler failure at boot | `upsertJobScheduler` error → `logger.error`, boot continues | P-7 does not say; failing boot over a daily job seemed worse; the next boot retries |
| Limiter unit fake | real `RedisService` with a lazy (never connected) client, `multi`/`exec` spied | avoids `as unknown as` (core ban) that the existing `customer-throttle.spec.ts` uses |
| e2e helpers | distinct phones in AC 6 / AC 7-IP (the 3-per-phone limit would otherwise trip); AC 6's `requested` whole bar seeded by SQL | behaviour exactly §6 |

## Questions the brief did not answer
- Lock contents vs the workflow rule → DR-052.
- What to do if the scheduler upsert fails at boot (chosen above).
- A processor unit spec (code map "+ specs") needs a `bullmq` `Job`, whose constructor needs a live queue backend. Dropped; AC 10's e2e calls `process(job)` on the real processor. The scheduler has its spec.

## Read beyond the Read list
- `test/events-public.e2e-spec.ts`, `test/reservations.e2e-spec.ts`, `test/payment-slip.e2e-spec.ts`, `test/staff-session.ts`, `test/global-setup.ts`, `test/test-database.ts`, `vitest.config.e2e.ts`: §6 says to mirror them.
- `providers/config/easyslip/*`, `payment/infrastructure/easyslip/easyslip-slip-verifier.ts` (+ spec): code-map pattern for the config domain and adapter.
- `providers/queue/*`, the bullmq `queue.d.ts` / `job-scheduler-json.d.ts` / `job.js`: scheduler API and the AC 11 assertion shape.
- `common/domain-exception.ts`, `common/openapi/api-enveloped.ts`, `customer/application/guest-session.service.ts`, `customer-qr.controller.ts`: the 429 pattern.
- `scripts/field-kit/check-lock.sh`: to diagnose the CI `lock` failure.

## Run proof
Stack: compose `postgres` + `redis` (already up) · `CREATE DATABASE bar_brief101` · `PGDATABASE=bar_brief101 pnpm migration:run` exit 0 · `pnpm seed:venue` exit 0 ("venue seeded"). The API ran as `node --env-file=.env dist/main.js` with `PGDATABASE=bar_brief101 PORT=3101 TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA` (§7's command plus `--env-file`, so the CLI-style env load matches). `GET /api/health` → 200 `{"status":"ok","db":"up"}`.

Real Cloudflare siteverify with the test secrets, seat request for tomorrow 20:00 +07:00, token `XXXX.DUMMY.TOKEN.XXXX`:
1. phone `0800000001` → **201** `{ id, status: requested, scope: seats, startsAt: 2026-12-13T13:00:00.000Z }`
2. same phone → **201** · 3. same phone → **201**
4. same phone → **429** `RATE_LIMITED` "ส่งคำขอบ่อยเกินไป", `Retry-After: 86400` (phone limit)
5. phone `0800000002` → **201**
6. phone `0800000003` → **429**, `Retry-After: 599` (IP limit — the 6th POST from `::1`). §7's text has "2 more … 201, the next → 429"; with the 4th POST counted, the 6th is the limited one.
7. DB: 4 rows, each `guest | requested | seats | consent_at set | phone_purge_at − starts_at = 30 days | created_by NULL`.
8. Redis: `bull:reservation-phone-purge:repeat:reservation-phone-purge` + next run `…:1797022800000` = Sat 2026-12-12 04:00 +07. Limiter keys `public:post:phone:<sha256>` (no raw phone) and `public:post:ip:::1`.
9. Restart with always-fail `2x0000000000000000000000000000000AA` (run-proof IP key deleted first, otherwise the IP limit answers first): **403** `BOT_CHECK_FAILED` "ยืนยันว่าไม่ใช่บอทไม่สำเร็จ ลองใหม่อีกครั้ง"; rows still 4; log `WARN [CloudflareTurnstileVerifier] turnstile.failed reason=invalid-input-response` (only the error-code name).
Stopped with `kill $(lsof -ti tcp:3101)`; run-proof `public:post:*` keys deleted from the dev Redis. No screen: UI none.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `reservation-requests.e2e-spec.ts` AC 1 · run proof 1 | n/a (no screen) |
| 2 | ✅ | AC 2 | n/a |
| 3 | ✅ | AC 3 (fake fail / unavailable) · `cloudflare-turnstile.verifier.spec.ts` (false, timeout-or-duplicate, non-200, unreadable, timeout, network, empty secret) · run proof 9 | n/a |
| 4 | ✅ | AC 4 (7 bodies, 0 Turnstile calls) · contracts `reservations.test.ts` | n/a |
| 5 | ✅ | AC 5 · `reservation-request-writer.spec.ts` horizon month edge | n/a |
| 6 | ✅ | AC 6 | n/a |
| 7 | ✅ | AC 7 ×2 · run proof 4, 6 | n/a |
| 8 | ✅ | AC 8 | n/a |
| 9 | ✅ | AC 9 | n/a |
| 10 | ✅ | `phone-purge.e2e-spec.ts` AC 10 · `phone-purge.service.spec.ts` | n/a |
| 11 | ✅ | AC 11 · `phone-purge.scheduler.spec.ts` · run proof 8 | n/a |
| 12 | ✅ | AC 12 | n/a |

## Disclosures
- **Spec vs reality gaps:** DR-052 (lock contents; brief §6 vs workflow 3.3) — Approved A, branch re-cut, force-pushed `--no-verify` (see Gates). §7 IP-limit count wording (run proof step 6).
- **Compromises:** the scheduler backoff is fixed at 60 s per P-7, where NEST-82 says exponential (Pre-decided by Field wins). There is no processor unit spec (see Questions).
- **Pre-handoff review, Suggest items left open:**
  1. The phone bucket is an unsalted SHA-256, which can be brute-forced by anyone with Redis read access. An HMAC would deviate from P-5 and needs Field.
  2. `remoteip=unknown` is sent to Cloudflare when `request.ip` is absent.
  3. A scheduler upsert failure, or a Redis outage at boot, is only logged.
  4. The fixed backoff vs NEST-82, as above.
  5. `Retry-After` is set in two places (guard and controller); the exception filter would be one place, but that is `common/`, outside the code map.
  6. Disclose the builder's choices (done above).
- **Callers affected:**
  - `IReservationRepository` has 3 new methods. The BRIEF-100 unit fakes in `reservation.service.spec.ts` and `whole-bar-reservation.service.spec.ts` gained throwing stubs.
  - `reservation-fields.ts` now exports `phonePurgeAt`.
  - `public-events.service.ts` month math now comes from `booking-horizon.ts`.
  - `configure-app.ts` `trust proxy` changes `request.ip` for every route, including the guest-QR throttle (`customer-qr.controller.ts:53`, as P-6 intends).
  - Re-run green: `events-public`, `reservations`, `reservations-arrive`, `customer-session`, `openapi` e2e, then the full suite.
- **Files outside the code map:**
  - `application/reservation-request-writer.ts` (+ spec), `application/phone-purge.service.ts` (+ spec): the splits above, inside `modules/events/`.
  - `application/public-rate-limit.types.ts`, `application/rate-limited.exception.ts`, `infrastructure/http/client-ip.ts`, `infrastructure/queue/phone-purge.queue.ts`: one class or type group per file (NEST-18).
  - `application/reservation-errors.ts`, `domain/reservations.types.ts`, `domain/ports/reservation.repository.port.ts`, `infrastructure/persistence/reservation.sql.ts`, `reservation-fields.ts`: these are the code map's "reservation repository / sql" row.
  - `reservation.service.spec.ts`, `whole-bar-reservation.service.spec.ts`: port stubs.
  - `docs/decisions/DR-052-…`: Guard procedure.
- **Out-of-scope defects found:** none. The two e2e flakes are load-related and listed under Gates.
- **Living docs updated / env keys / migrations to run:**
  - `design.md`: *Slices* E③ built, *Code map* rows.
  - `docs/infra.md`: client-IP / `trust proxy` note. The Turnstile row (`:161`) was already there; verified.
  - `app/backend/.env.example`: `TURNSTILE_SECRET_KEY=`.
  - `test/set-auth-env.ts`: always-pass test secret.
  - No migration (`consent_at`, `idx_reservation_purge` and the trigger already exist).
  - Deploy: set `TURNSTILE_SECRET_KEY` on `api`. While it is empty, every request is a 403.
