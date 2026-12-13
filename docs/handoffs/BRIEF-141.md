# Handoff — BRIEF-141 Guest holds tickets for 15 minutes without overselling (ticketing T②)

| | |
|---|---|
| **Implementer** | kj (Claude Code · Opus 5.5) · **Brief revision** 2 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-141-ticketing-hold` (worktree `.claude/worktrees/brief-141-7bdeda` — see *Disclosures*) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `ee34869` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49126083276 — green; e2e skipped by `SKIP_E2E` (see *Gates*)

## Gates
All through `scripts/field-kit/run.sh` from the worktree at `5966666` (`origin/main` @ `36676f1`, unchanged since the seed). After the review fix `5a398e2`, the backend lint · typecheck · unit, the brief's 6 e2e files and `openapi:check` were run again on the final tree, with the same results; logs in `app/backend/.field-kit/logs/` and `.field-kit/logs/`. Backend e2e ran on its own database `bar_test_brief141` (dropped `WITH (FORCE)` before the gate run) and its own Redis (`redis141`, `:6441`), with no dev backend running.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint · typecheck · unit | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 25 files · 360 passed |
| Backend lint · typecheck · unit | `pnpm --filter @bar/backend lint && … typecheck && … test --maxWorkers=50%` | 0 | 155 files · 878 passed |
| Backend e2e (brief §5, 6 files) | `PGDATABASE_TEST=bar_test_brief141 REDIS_URL=redis://127.0.0.1:6441 pnpm --filter @bar/backend test:e2e test/ticket-holds.e2e-spec.ts test/ticket-holds-concurrency.e2e-spec.ts test/phone-purge.e2e-spec.ts test/reservation-requests.e2e-spec.ts test/events-public-sale.e2e-spec.ts test/events-public.e2e-spec.ts` | 0 | 6 files · 33 passed |
| Backend e2e (affected, extra) | same env, `test:e2e test/events- test/reservation test/ticket test/event-report test/venue- test/phone-purge test/slip-ledger test/route-permissions test/openapi` | 0 | 27 files · 156 passed |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` unchanged after export |

**CI does not run e2e right now** (repo variable `SKIP_E2E=TRUE`, compared case-insensitively by Actions; the workflow says "TEMP until 2026-12-14"). So the full backend e2e suite has **not** run on this branch anywhere. To narrow the gap, the extra row above ran every events / reservations / tickets / venue spec plus `route-permissions` and `openapi` (every route and the document). Every spec boots `AppModule`, so a wiring break would fail them all. No frontend or mobile file changed, and nothing outside `app/backend` reads `PublicEventSchema` (grep of `app/frontend/src`, `app/mobile`: no hit). No `--no-verify`.

## Acceptance lock
Lock commit `9d8b9fe` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49123924816 — green, but e2e skipped (above). Local red run (log copied to `../../../.field-kit/state/BRIEF-141-step0-red.log`). Every failure is an assertion about the missing behaviour:
```text
ticket-holds        AC 1,2,6,12,13   Error: expected 201 "Created", got 404 "Not Found"
ticket-holds        AC 3             Error: expected 403 "Forbidden", got 404 "Not Found"
ticket-holds        AC 4,5,8,11,14   Error: expected 409 "Conflict", got 404 "Not Found"
ticket-holds        AC 7             Error: expected 429 "Too Many Requests", got 404 "Not Found"
ticket-holds        AC 10            expected 'Cannot POST /api/public/events/…/holds' to be 'ไม่พบอีเวนต์ที่เปิดขายตั๋ว'
ticket-holds-conc.  AC 9 ×2          expected [ 404, 404, … ] to deeply equal [ 201, 201, 201, 201, 201, 409, … ]
phone-purge         AC 15            expected '0810000141' to be null
events-public-sale  AC 16            expected { …(9) } to match object { sale: { price: '300.00', …(5) } }
events-public       AC 12 (locked)   expected [ { …(9) }, … ] to deeply equal [ { …(10) }, … ]   (the new `sale: null`)
```
Already true before the build: none. The existing `phone-purge` AC 10 / 11 and `events-public` AC 11 / 13 stayed green. Two fixture bugs were fixed before the lock (Postgres "inconsistent types deduced for parameter" in seed SQL: `$3` as qty and in `$3 * 300.00`; `$1` as uuid and text). Neither touched an assertion.

Names used (never guessed):
- `ticket_hold` columns (`buyer_name`, `buyer_phone`, `consent_at`, `qty`, `unit_price`, `amount`, `qr_payload`, `expires_at`, `status`, `phone_purge_at`, `created_by`) → `docs/schema.sql:966-985`, migration `1764500000000-TicketingCore.ts:15-30`; `ticket (event_id, hold_id, code_hash, short_code)` → `schema.sql:988-996`
- `event` sale columns → `1764100000000-EventsCore.ts:203-208` (via BRIEF-140); `kind` / `status` values → `EventsCore.ts:194, 209`
- `reservation (scope, source, starts_at, ends_at, guest_name, headcount, status)` → `test/events-public.e2e-spec.ts:148`; `venue.promptpay_id` / `promptpay_id_type` → `test/reservation-payments.e2e-spec.ts:78`
- request body → `CreateTicketHoldSchema` `contracts/src/schemas/tickets.ts:18-24`; 201 body → `TicketHoldSchema` `:27-36`; `HOLD_LIMIT` / `SOLD_OUT` data → `:40-49`
- error envelope `code` / `message` / `data` → `http-exception.filter.ts:53-60`; `RATE_LIMITED` + `Retry-After` assertions → `test/reservation-requests.e2e-spec.ts:221-222`
- scripted Turnstile verifier → `test/reservation-requests.e2e-spec.ts:22-36`; `X-Forwarded-For` → `:269`; purge processor call → `test/phone-purge.e2e-spec.ts:71-72`; `promptPayPayload` → `test/reservation-payments.e2e-spec.ts:11`
- issued-ticket fixture SQL → `test/events-sale-settings.e2e-spec.ts:218-238` (BRIEF-140 §6); `clearStaffAndVenue` clears `ticket` / `ticket_hold` → `test/staff-session.ts:59-60`
- `sale` block keys → brief P-8 (DR-066 A); `Cache-Control` value → `test/events-public.e2e-spec.ts:17`

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (decision)` | `41924e3` | seed: DR-066 (Approved A, built inside BRIEF-141) and the brief at Rev 2. Rev 2 = brief check gaps (DR-066 *Locks* lines unlocked in §4 / §9 / Step 7; `event.service.ts` line numbers fixed), OK'd by Field in session ("Approve Rev 2") | 2026-12-13 |
| `Approved-by: Field (e2e-change)` | `9d8b9fe` | the lock, incl. the P-7 edits: AC 15 case appended to `phone-purge.e2e-spec.ts` (existing cases untouched); `sale: null` added to the exact open-event row at `events-public.e2e-spec.ts:126-136` | 2026-12-13 |

## Pre-handoff review
`Reviewed: subagent · sonnet (builder: opus) · 0 Must · 6 Suggest, 2 fixed · 2026-12-13`. Fixed in `5a398e2`: #13 the writer priced the hold twice (now once, carried in `IHoldDraft.unitPrice`), and #14 a WHY note on `PHONE_USE` using the writer's clock while `heldCount` uses `now()`. Left open (a note, not a change, per the reviewer): #15 if `IdempotencyService.finish` throws after the commit, the key is cancelled and a retry may hold twice (the same pattern as `EventsController.createNew`); #16 a reservation-purge failure skips that day's hold purge (bounded by the daily retry, as P-5 orders the loops); #17 the hash uses the phone as sent (under *Questions*); #18 fill this line (done). CODE-1 rows A, T (TX-1…TX-6), P (SEC-1…SEC-5), F (no locked file changed after `9d8b9fe`), U, R; CODE-2 (no screen); CODE-3 (only `hold-limit.exception.ts` outside §4, disclosed); CODE-4 (no migration): nothing to fix.

## Brief check
`pass · 2026-12-13 · gaps 2 (closed in session, Rev 2)` (execute §1b). (1) DR-066 *Locks* asked for doc lines in `ticketing/design.md` and `events-reservations/design.md:88`, but §9 did not unlock them → unlocked in §4 / §9 / Step 7. (2) The cites `event.service.ts:122-131` / `:126-130` were stale → `:144-149` / `:146-148`. Both were shown as an exact diff and OK'd by Field in session. Gate baseline on `main`: green (`ci-wait.sh origin/main --no-wait` → green on `36676f1`).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| File split | `ticket-hold.service.ts` (137 lines, 4 injections), `ticket-hold-writer.ts` (94 lines, 5 injections), `ticket-hold-fields.ts` (pure: normaliser, on-sale rule, price, amount, times, seats), `ticket-errors.ts` (functions), **`hold-limit.exception.ts`** (the class) | NEST-18 allows one class per file and nothing else in it, so `HoldLimitException` cannot share `ticket-errors.ts` with the helper functions |
| `TicketHoldService` injections | 4: Turnstile, `PublicRateLimit`, writer, `IdempotencyService` (no `Clock`) | the one `Clock.now()` is read inside the writer (P-3); the service has no time rule |
| On-sale rule | `onSaleEvent(record, now)` returns an `IOnSaleEvent` (price and capacity non-null) or null | one rule, unit-tested per case; the type then carries the non-null price and capacity |
| Per-phone SQL | `PHONE_USE` in `ticket.sql.ts`: `paid` + (`held` and `expires_at > $3`) with `$3` = the writer's `now` | P-3 "one now for every comparison"; the seat count reuses the BRIEF-140 SQL as P-3.5 says (Postgres `now()` = transaction start, same transaction) |
| Log on refusals | P-4's results only: `created`, `sold_out`, `limit_per_order` / `limit_per_phone` / `limit_rate`, `bot`; 404, IP limit, whole bar and PromptPay refusals log nothing | P-4 lists exactly those results |
| `IPublicEventRow` | `extends IEventSaleFields` + `ticketCounts`; the list SQL adds the six columns and `soldCount` / `heldCount` (exported from `event.sql.ts`, P-8) aliased `sold` / `held` so `toTicketCounts` reads them | the BRIEF-140 count fragments written once |
| `sale` rule | null unless `kind = 'ticketed'` and price and capacity are set; `available = seatsAvailable(capacity, sold, held)` (the writer's own helper) | P-8: the same rule as a hold |
| Swagger text | `RULES` in the `public-requests.controller.ts` style: order of checks, every code | bound |
| Unit tests | beside each file: `ticket-hold-fields.spec.ts` (19), `ticket-hold-writer.spec.ts` (12), `ticket-hold.service.spec.ts` (8), new cases in `public-rate-limit.spec.ts`, `phone-purge.service.spec.ts`, `public-events.service.spec.ts`, contracts `events.test.ts` | `*.spec.ts` beside the file |

## Questions the brief did not answer
- **Idempotency hash uses the phone as sent.** P-1 says `requestHash({ eventId, buyerName, buyerPhone, qty })`. I hash the parsed body values, so `081-234-5678` and `0812345678` under one key count as different bodies and give `409 IDEMPOTENCY_KEY_REUSED`. A client retry sends the same body, so this only matters for a hand-edited retry. Hashing the normalised phone instead is a one-line change if Field prefers it.
- **A replay returns the stored 201 for 24 h** (`IdempotencyService` TTL), even after the hold has expired, so it still says `status: 'held'`. T③ (slip) re-checks expiry; T⑤ should not trust a replayed `expiresAt` as live.
- **Order of 400 vs 404:** the controller parses the body before checking the path id. A bad body on a bad id → 400; a valid body on a bad id → 404 `ไม่พบอีเวนต์ที่เปิดขายตั๋ว`. A malformed `Idempotency-Key` → 400 `VALIDATION_ERROR` (the existing `idempotencyKey()` helper), raised before any counter.
- **No index on `ticket_hold (event_id, buyer_phone)`:** the per-phone sum filters by `event_id` with no index (the table has only its PK). That's fine at bar scale. Adding one would need a migration, which is out of scope.

## Read beyond the Read list
- `docs/rules/reviews.md` §5, `docs/handoffs/_TEMPLATE.md`, `docs/handoffs/BRIEF-140.md` — review and handoff format, the BRIEF-140 run-proof stack.
- `docs/briefs/BRIEF-140-…md` §7 — the run-proof block this brief's §7 builds on.
- `app/backend/test/events-public.e2e-spec.ts`, `reservation-payments.e2e-spec.ts`, `events-sale-settings.e2e-spec.ts`, `staff-session.ts` — the setups §6 names.
- `common/idempotency/idempotency.service.ts`, `events.controller.ts:62-71, 120-129` — the begin / finish / cancel pattern P-1 names; `infrastructure/payment/promptpay-qr.adapter.ts` — the errors `payloadFor` throws.
- `.github/workflows/ci.yml:80-101` + `gh variable list` — the `SKIP_E2E` state.

## Run proof
Stack: the running `infra-postgres-1` with a throwaway database `bar_brief141` (created, then dropped `WITH (FORCE)`), own Redis `redis141` `:6441`, API = `node --env-file=.env dist/main.js` (built at `5966666`; the only later code commit, `5a398e2`, is a behaviour-free refactor, covered by the re-run e2e) with `PGDATABASE=bar_brief141`, `PORT=3011`, `NODE_ENV=local`, `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA` passed in the environment (it wins over `.env`, so `.env` was not edited). `migration:run` + `seed:venue` ok; health 200. Brief §7 requests, results match every expected row:
- owner demo login → `POST /api/events` ticketed ฿300.00 / cap 80 / early bird ฿250.00 until now + 5 days → `POST /events/$EV/publish` → 200 `status published`.
- `UPDATE venue SET promptpay_id …` → first hold → **201** `unitPrice "250.00"`, `amount "500.00"`, `qrPayload "000201…"`, `expiresAt` = now + 15 min, `status "held"`.
- `qty 7` → **409** `HOLD_LIMIT` `{ reason: "per_order", remaining: 6 }`.
- SQL → one row: `2 · 250.00 · 500.00 · held · 0812345678 · 00:15:00`, `created_by` empty.
- Extra: `GET /api/public/events` → `Cache-Control: public, max-age=60`, the row's `sale { price "300.00", earlyBirdPrice "250.00", earlyBirdUntil, maxPerOrder 6, maxPerPhone 10, available 78 }` (80 − the hold of 2). API log `ticket.hold eventId=… qty=2 result=created` / `qty=7 result=limit_per_order`; 0 matches of the phone in the log.
- A first try (transcript `…-first-try.txt`) never ran the venue `UPDATE` (a shell quoting slip), so its first hold came back 409 `PROMPTPAY_NOT_SET` — AC 14 seen live. The event was deleted and Redis flushed before the run above.
API stopped right after (`:3011` free), database dropped. Transcripts: `.field-kit/proof/runproof-BRIEF-141.txt`, `.field-kit/proof/runproof-BRIEF-141-first-try.txt` (untracked). No screen (UI none).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `ticket-holds.e2e-spec.ts` AC 1 (201 body with `promptPayPayload(…, '600.00')`, `expiresAt` within 15 min ± 5 s; row: phone `0812345678`, 900 s hold, `phone_purge_at = starts_at + 30 days`, `created_by` null) · `ticket-hold-writer.spec.ts` · run proof | n/a (no screen) |
| 2 | ✅ | `ticket-holds.e2e-spec.ts` AC 2 · `ticket-hold-fields.spec.ts` `unitPriceAt` · run proof (early bird) | n/a |
| 3 | ✅ | `ticket-holds.e2e-spec.ts` AC 3 (`fail` and `unavailable`, 0 rows) · `ticket-hold.service.spec.ts` "fails closed" | n/a |
| 4 | ✅ | `ticket-holds.e2e-spec.ts` AC 4 · `ticket-hold-writer.spec.ts` per order · run proof (`qty 7`) | n/a |
| 5 | ✅ | `ticket-holds.e2e-spec.ts` AC 5 (paid 6 + held 3 count; expired 2 and rejected 4 do not; `+66 81 234 5678`) | n/a |
| 6 | ✅ | `ticket-holds.e2e-spec.ts` AC 6 (`Retry-After` > 0, 5 rows) · `public-rate-limit.spec.ts` hold key / window | n/a |
| 7 | ✅ | `ticket-holds.e2e-spec.ts` AC 7 (verifier call count unchanged on the 6th) · `ticket-hold.service.spec.ts` IP limit | n/a |
| 8 | ✅ | `ticket-holds.e2e-spec.ts` AC 8 (`available 3`, then `0` after capacity 77) · `ticket-hold-writer.spec.ts` | n/a |
| 9 | ✅ | `ticket-holds-concurrency.e2e-spec.ts` ×2 (`[201×5, 409×3]` all `SOLD_OUT`, held sum 5 · same phone `[201, 201, 409]` `per_phone remaining 2`) | n/a |
| 10 | ✅ | `ticket-holds.e2e-spec.ts` AC 10 (7 calls, exact message, 0 rows) · `ticket-hold-fields.spec.ts` `onSaleEvent` | n/a |
| 11 | ✅ | `ticket-holds.e2e-spec.ts` AC 11 · `ticket-hold-writer.spec.ts` whole bar | n/a |
| 12 | ✅ | `ticket-holds.e2e-spec.ts` AC 12 (5 × 400, verifier never called, then 201 from the same IP) | n/a |
| 13 | ✅ | `ticket-holds.e2e-spec.ts` AC 13 (replay, reuse 409, parallel same key, other token → first id) · `ticket-hold.service.spec.ts` hash / replay | n/a |
| 14 | ✅ | `ticket-holds.e2e-spec.ts` AC 14 · run proof first try | n/a |
| 15 | ✅ | `phone-purge.e2e-spec.ts` BRIEF-141 AC 15 (due hold nulled, future kept, reservation purged, no digits in logs) · `phone-purge.service.spec.ts` | n/a |
| 16 | ✅ | `events-public-sale.e2e-spec.ts` AC 16 · `events-public.e2e-spec.ts` AC 12 (`sale: null`) · `public-events.service.spec.ts` · contracts `events.test.ts` · run proof | n/a |

## Disclosures
- **Spec vs reality gaps:** 2, closed at the brief check as Rev 2 (*Brief check*). Brief §5 expects CI to run the full e2e suite, but CI skips it (`SKIP_E2E`), see *Gates*.
- **Worktree path:** this session runs in `.claude/worktrees/brief-141-7bdeda`, the same arrangement as BRIEF-140, instead of `.worktrees/BRIEF-141`. Its branch was renamed to `feat/BRIEF-141-ticketing-hold` and created with no upstream from `origin/main` @ `36676f1`. The audit reads the branch by ref, and the report goes into this worktree.
- **Callers affected** (TX-6): `PublicRateLimit.phoneHash` now calls `normalisePhone` (same rule, one function); `hitPostPhone` unchanged. `reservation-requests.e2e-spec.ts` (in the gate) + `public-rate-limit.spec.ts` green. `PhonePurgeService` gains a second injection and a second loop, its reservation log line and warning text unchanged; `phone-purge.e2e-spec.ts` AC 10 / 11 + unit spec green. `IPublicEventRow` / `EVENTS_SQL` / `PublicEventSchema` gain fields. The only reader is `PublicEventsService.events()`, and nothing in `app/frontend` / `app/mobile` uses the schema. `events-public.e2e-spec.ts` green. `event.sql.ts` now exports `soldCount`, `heldCount`, `readInt` (no behaviour change; `events-sale-settings` e2e green). No transaction boundary moved: the hold is a new `@Transactional()` method; the purge batches keep theirs.
- **Lock order (TX deadlock check):** event row `FOR UPDATE` → night advisory locks → venue row `FOR SHARE` (`payloadFor`), the order P-3.7 sets. `whole-bar-reservation.service.ts`, `reservation-confirm.service.ts` and `venue-settings.service.ts` were not changed.
- **Files outside the code map** (brief §4 / §9): `app/backend/src/modules/events/application/hold-limit.exception.ts` — split from `ticket-errors.ts` because of NEST-18 (*Builder's choices*). `docs/briefs/BRIEF-141-…md`, `docs/decisions/DR-066-…md` — the seed.
- **Out-of-scope defects found:** `docs/features/events-reservations/design.md:163` — `check-docs.sh` reports "table row has 4 columns, header 2". The same warning appears on `origin/main`, and this brief only touched line 88. Not fixed.
- **Living docs updated / env keys / migrations to run:** `docs/features/ticketing/design.md` (T② ✅ built, *Code map* row names the split files, *Contract additions — DR-066*); `docs/features/events-reservations/design.md:88` (`+ ticket sale per DR-066`); `docs/features/INVARIANTS.md` INV-17 (the exact §9 row); `docs/api/openapi.json` regenerated. No migration, no env key (`TURNSTILE_SECRET_KEY` already exists, from BRIEF-101).
