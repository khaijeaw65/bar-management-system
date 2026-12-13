# BRIEF-141 — Guest holds tickets for 15 minutes without overselling (ticketing slice T②)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: ticketing` → [requirements](../features/ticketing/requirements.md) R1 R2 R3 R5 · I-2 · [design](../features/ticketing/design.md) *Slices* T② · [DR-066](../decisions/DR-066-public-event-ticket-sale-info.md) |
| **Status** | Ready · **Revision** 2 |
| **Depends on** | T① BRIEF-140 (**merged** — PR #221, `origin/main` @ `36676f1`; nothing merged since touches this brief's files) · events E③ BRIEF-101 (merged: Turnstile, public rate limit, phone purge job) · **Unblocks** T③ (BRIEF-142), T⑤ (BRIEF-146) |
| **Sections on** | `e2e` `runproof` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | concurrency/tx (I-2) + personal data (buyer phone, consent, purge) — **owner-accepted oversize** (Field, in session, 2026-12-11: the hold must lock and store the phone in one write) |

## 1. Goal
A guest on the public page asks for N tickets with name, phone and consent. After the bot check and the limits, the server locks the event, checks seats and caps, and stores a hold for 15 minutes with the amount-locked PromptPay QR. Two guests buying the last seats at the same moment can never both get them (I-2). The buyer's phone is wiped 30 days after the event by the existing daily purge (R5). Requirements: R1 (form → QR), R2 (15-min hold, capacity counts paid + unexpired holds), R3 (Turnstile, rate limit, caps), R5.

## 2. Scope
**In:**
- `POST /public/events/:id/holds` (new controller `public-tickets.controller.ts`), `TicketHoldService` (checks outside the transaction) and `TicketHoldWriter` (the transaction), `ITicketHoldRepository` + `TicketHoldEntity`.
- Per-phone hold rate limit (new key family in `PublicRateLimit`), `HOLD_LIMIT` with `reason` / `remaining`, `SOLD_OUT` with `available`, optional `Idempotency-Key`.
- The daily phone purge also clears `ticket_hold.buyer_phone` past `phone_purge_at`.
- **DR-066 (Approved A, built here — Field, in session, 2026-12-13):** every `GET /public/events` row carries `sale` (price, early bird, caps, seats left) or `null`, so the buy page can show them before a hold.
- Regenerated `docs/api/openapi.json`; `design.md` *Slices* T② row.

**Out:**
- Slip, ticket issue, e-ticket — T③ (BRIEF-142). Door, report — T④.
- Screens — T⑤ (BRIEF-146).
- LINE push — not in this slice.
- Screens — T⑤.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Guest `POST /api/public/events/:id/holds` `{ buyerName: 'บี', buyerPhone: '081-234-5678', qty: 2, consent: true, turnstileToken }` on a published ticketed event (price ฿300.00, capacity 80, no early bird) | 201 `{ id, eventId, qty: 2, unitPrice: '300.00', amount: '600.00', qrPayload, expiresAt: now + 15 min, status: 'held' }`; `qrPayload` equals `promptPayPayload(<venue id>, <type>, '600.00')`; the row has `buyer_phone '0812345678'`, `consent_at` = request time, `phone_purge_at` = `starts_at + 30 days`, `created_by NULL` |
| 2 | Same request while `earlyBirdUntil` is in the future (early bird ฿250.00) | 201 `unitPrice '250.00'`, `amount '500.00'` |
| 3 | Turnstile says no / times out | 403 `BOT_CHECK_FAILED`; no row |
| 4 | `qty 7` with `maxPerOrder 6` | 409 `HOLD_LIMIT` `data { reason: 'per_order', remaining: 6 }`; no row |
| 5 | The phone already has a `paid` hold of 6 and an unexpired `held` hold of 3 for this event (`maxPerPhone 10`), asks for 2 — written as `+66 81 234 5678` | 409 `HOLD_LIMIT` `{ reason: 'per_phone', remaining: 1 }` (expired and `rejected` holds do not count) |
| 6 | The same phone sends a 6th hold within 60 minutes (each earlier one passed the bot check) | 409 `HOLD_LIMIT` `{ reason: 'rate', remaining: 0 }` + `Retry-After` header; no row |
| 7 | 6th public POST from one IP within 10 minutes (shared with reservation requests, E③) | 429 `RATE_LIMITED` + `Retry-After`, before the bot check |
| 8 | Capacity 80, 70 tickets issued, unexpired holds of 7, asks for 4 | 409 `SOLD_OUT` `{ available: 3 }`; with 0 left → `{ available: 0 }` |
| 9 | Capacity 5, no sales; 8 different phones and IPs send `qty 1` at the same moment | exactly 5 × 201 and 3 × 409 `SOLD_OUT`; `sum(qty)` of unexpired holds = 5 (I-2) |
| 10 | Event unknown, `draft`, `cancelled`, kind `open`, ticketed with `ticketPrice` or `capacity` null, or `ends_at` ≤ now | 404 `NOT_FOUND` `ไม่พบอีเวนต์ที่เปิดขายตั๋ว`; no row |
| 11 | A confirmed whole-bar booking overlaps the event (inserted by SQL past the publish check) | 409 `RESERVATION_CONFLICT`; no row (events PS4 "checked again at ticket purchase") |
| 12 | Body breaks `CreateTicketHoldSchema` (`consent: false`, blank name, phone `abc`, `qty 0`, unknown key) | 400 `VALIDATION_ERROR`; no counter consumed |
| 13 | The same `Idempotency-Key` sent twice with the same body · with a different body | second call 201 with the same hold id, still 1 row · 409 `IDEMPOTENCY_KEY_REUSED` |
| 14 | Venue has no PromptPay set | 409 `PROMPTPAY_NOT_SET`; no row |
| 15 | The daily purge runs with a hold whose `phone_purge_at` is past and one whose is not | the first hold's `buyer_phone` is `NULL`, the second keeps it; reservation phones purge as before |
| 16 | Guest `GET /api/public/events` with: ticketed E (price ฿300.00, early bird ฿250.00 until tomorrow, capacity 80, caps 6 / 10, 70 tickets, unexpired holds of 7) · ticketed F with `capacity` null · open G · ticketed H capacity 5 with 6 tickets (capacity lowered by SQL) | E `sale { price: '300.00', earlyBirdPrice: '250.00', earlyBirdUntil, maxPerOrder: 6, maxPerPhone: 10, available: 3 }` · F `sale: null` · G `sale: null` · H `sale.available 0`; `Cache-Control` unchanged (`public, max-age=60`) |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/modules/events/application/ticket-hold.service.ts` (+ spec) (new) | design *Code map* `ticket.service.ts` "holds" part, split per NEST-70 / NEST-71: order of checks outside the transaction (P-2), log line |
| `app/backend/src/modules/events/application/ticket-hold-writer.ts` (+ spec) (new) | the transaction (P-3) |
| `app/backend/src/modules/events/application/ticket-errors.ts` (new) | `soldOut(available)`, `holdLimit(reason, remaining)`, `ticketEventNotOnSale()` |
| `app/backend/src/modules/events/application/ticket-hold-fields.ts` (+ spec) (new) | pure: unit price (early bird rule), amount, phone normalising, `phonePurgeAt`, `expiresAt` |
| `app/backend/src/modules/events/application/public-rate-limit.ts` (+ spec) | `hitHoldPhone(phone)` — key `public:hold:phone:<sha256>`, 5 per 3600 s (P-2) |
| `app/backend/src/modules/events/application/phone-purge.service.ts` (+ spec) | also purge `ticket_hold` (P-5) |
| `app/backend/src/modules/events/domain/ports/ticket-hold.repository.port.ts` (new) · `domain/tickets.types.ts` (new) | port + types |
| `app/backend/src/modules/events/infrastructure/persistence/ticket-hold.entity.ts` · `ticket-hold.typeorm-repository.ts` · `ticket.sql.ts` (new) · `events.entities.ts` | entity (extends `BaseEntity`), counts / per-phone SQL, insert, purge |
| `app/backend/src/modules/events/infrastructure/http/public-tickets.controller.ts` (new) | `POST /public/events/:id/holds` |
| `app/backend/src/modules/events/events.module.ts` | wire controller, services, repository |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | add the controller (+ `useValue: {}` stub for `TicketHoldService`); regenerate |
| `app/backend/test/ticket-holds.e2e-spec.ts` · `ticket-holds-concurrency.e2e-spec.ts` (new) · `phone-purge.e2e-spec.ts` | AC 1–8, 10–14 · AC 9 · AC 15 (P-7) |
| `app/packages/contracts/src/schemas/events.ts` · `events.test.ts` | `PublicTicketSaleSchema` + `sale: PublicTicketSaleSchema.nullable()` on `PublicEventSchema` (P-8) |
| `app/backend/src/modules/events/infrastructure/persistence/public-events.query.ts` · `event.sql.ts` · `domain/events.types.ts` (`IPublicEventRow`) · `application/public-events.service.ts` · `public-events.service.spec.ts` (its `MemoryReader` rows gain the new fields — typecheck) | the list SQL reads the sale columns + counts; the service maps `sale` (P-8) |
| `app/backend/test/events-public-sale.e2e-spec.ts` (new) · `events-public.e2e-spec.ts` | AC 16 · the locked edit of P-7 |
| `docs/features/ticketing/design.md` · `docs/features/INVARIANTS.md` · `docs/features/events-reservations/design.md` | last step: *Slices* row T② built; *Code map* row names the split files; the I-2 index row (§9); the DR-066 *Locks* lines |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/ticketing/requirements.md` | Flow step 1 · R1 R2 R3 R5 · I-2 | behaviour |
| `docs/features/ticketing/design.md` | *Decisions* rows T1, T3, anti-bot, phone purge · *Flow* steps 1–6 + "Transaction boundaries" · *Contracts* P2 Public line + Errors · *Contract additions* PS1 PS2 PS6 · *Invariant enforcement* I-2 · *Observability* · *Slices* T② | what to build against |
| `docs/features/ticketing/ui.md` | *Action table* row "Buy (hold)" | error → screen |
| `docs/features/events-reservations/ui.md` · `design.md` | `ui.md` PS4 row (`:100`) · `design.md` rule (`:101`) | whole-bar check at purchase |
| `docs/decisions/DR-040-turnstile-bot-check.md` | *Locks* | fail-closed check |
| `docs/decisions/DR-066-public-event-ticket-sale-info.md` | Option A + *Locks* + *Decision* | the `sale` block |
| `app/backend/src/modules/events/application/reservation-request.service.ts` · `reservation-request-writer.ts` | whole files (≈ 60 lines each) | the order of checks and the split this brief mirrors |
| `app/backend/src/modules/events/application/event.service.ts` | `verifyNoWholeBarConflict` (`:144-149`) | lock order: event row → night lock → overlap |
| `app/packages/contracts/src/schemas/tickets.ts` (from BRIEF-140) | `CreateTicketHoldSchema`, `TicketHoldSchema`, `HoldLimitDataSchema`, `SoldOutDataSchema` | contract |
| `docs/rules/audit.md` | §3 TX-1…TX-6 · SEC-1…SEC-5 | checklists the audit answers |

## 5. Gates
**Setup** (fresh worktree, zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Local gates:**
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test --maxWorkers=50%
pnpm --filter @bar/backend test:e2e test/ticket-holds.e2e-spec.ts test/ticket-holds-concurrency.e2e-spec.ts test/phone-purge.e2e-spec.ts test/reservation-requests.e2e-spec.ts test/events-public-sale.e2e-spec.ts test/events-public.e2e-spec.ts
pnpm --filter @bar/backend openapi:check
```
Run e2e with no dev backend running (the suite flushes Redis DB 0).
**CI:** the full suite, read with `bash scripts/field-kit/ci-wait.sh` after S, each fix and H.

## 6. Acceptance test plan  *(e2e)*
Executor writes the specs at Step 0, runs them red, and commits them as `test(BRIEF-141): acceptance (red)` with trailer `Approved-by: Field (e2e-change)` (P-7 adds cases to the locked `phone-purge.e2e-spec.ts`). Setup: app, migrations, Redis `flushdb` in `beforeEach`, `UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'` (`reservation-payments.e2e-spec.ts:78`), an Owner inserted first; `overrideProvider(ITurnstileVerifier)` with the scripted verifier of `reservation-requests.e2e-spec.ts:22-36` (`next` = `pass` / `fail` / `unavailable`, `calls`). Each call sets its own `X-Forwarded-For` (`reservation-requests.e2e-spec.ts:269`) **and its own phone** unless the case tests that limit. Events are inserted by SQL (`kind 'ticketed'`, `status 'published'`, `title`, `starts_at` = now + 10 days, `ends_at` = + 5 h, plus the sale columns each row names). Issued tickets and the holds that fill seats are inserted by SQL as in BRIEF-140 §6 with `buyer_phone '0899999999'` (never the requester's phone). Expected `qrPayload` is computed with `promptPayPayload` (`reservation-payments.e2e-spec.ts:11`). The concurrency spec runs 8 transactions at once on the default pg pool of 10.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | event E (฿300.00, cap 80) | AC 1 body | 201 body as AC 1; row checked by SQL (phone normalised, `consent_at`, `phone_purge_at`, `expires_at` within 15 min ± 5 s, `created_by` null) | `ticket-holds.e2e-spec.ts` |
| 2 | E with `early_bird_price 250.00`, `early_bird_until` = now + 1 day | AC 1 body | `unitPrice '250.00'`, `amount '500.00'` | same |
| 3 | verifier `next = 'fail'` · then `'unavailable'` (the adapter's timeout result) | AC 1 body ×2 | 403 `BOT_CHECK_FAILED` ×2; `ticket_hold` count 0 | same |
| 4 | E `max_per_order 6` | `qty 7` | 409 `HOLD_LIMIT` `{ reason: 'per_order', remaining: 6 }` | same |
| 5 | holds for phone `0812345678`: paid 6, held 3 (unexpired), held 2 (expired), rejected 4 | `buyerPhone '+66 81 234 5678'`, `qty 2` | 409 `{ reason: 'per_phone', remaining: 1 }` | same |
| 6 | 5 holds of `qty 1` from phone P, each from a new IP | 6th, new IP | 409 `{ reason: 'rate', remaining: 0 }`, header `Retry-After` > 0 | same |
| 7 | 5 POSTs from IP `203.0.113.9` (any outcome) | 6th from the same IP | 429 `RATE_LIMITED`, `Retry-After`; verifier not called on the 6th | same |
| 8 | cap 80, 70 tickets and unexpired holds of 7, all under phone `0899999999` | `qty 4` · then `UPDATE event SET capacity = 77`, `qty 1` | 409 `SOLD_OUT` `{ available: 3 }` · `{ available: 0 }` | same |
| 10 | 6 events: draft · cancelled · open · ticketed price null · ticketed capacity null · `ends_at` = now − 1 min; and a random uuid | AC 1 body each, each call with its own phone `08200000{01..07}` and IP | 404 `NOT_FOUND` ×7 | same |
| 11 | E + SQL `reservation` row `scope 'whole_bar'`, `status 'booked'` over E's window | AC 1 body | 409 `RESERVATION_CONFLICT` | same |
| 12 | E | 5 bad bodies · then a valid body from the same IP | 400 ×5 · the valid one 201 (the bad ones consumed no IP count: 400 is raised before `hitPostIp`) | same |
| 13 | E | same `Idempotency-Key` + body twice in a row · same key, `qty 3` · `Promise.all` of 2 calls with a new key and the same body · same key again with a **different** `turnstileToken` | 201 + 201 with the same `id`, 1 row · 409 `IDEMPOTENCY_KEY_REUSED` · both 201 with one `id`, 1 new row · 201 with the first `id` (the token is not part of the hash, P-1) | same |
| 14 | `UPDATE venue SET promptpay_id = NULL` | AC 1 body | 409 `PROMPTPAY_NOT_SET`, 0 rows | same |
| 9 | E cap 5 · then E2 cap 20, `max_per_phone 10` | `Promise.all` of 8 requests, phones `081000000{1..8}`, IPs `198.51.100.{1..8}`, `qty 1` · `Promise.all` of 3 requests from phone `0811111111` (IPs differ), `qty 4` | statuses sorted = `[201×5, 409×3]`; every 409 is `SOLD_OUT`; `SELECT sum(qty) … status = 'held' AND expires_at > now()` = 5 · `[201×2, 409×1]`, the 409 `HOLD_LIMIT` `per_phone` `remaining 2` | `ticket-holds-concurrency.e2e-spec.ts` |
| 15 | hold A `phone_purge_at` = now − 1 day, hold B = now + 1 day, both with a phone | `app.get(PhonePurgeProcessor).process(new Job(queue, 'purge', {}))` (as `phone-purge.e2e-spec.ts:71-72`) | A `buyer_phone` null, B unchanged; existing reservation cases still green | `phone-purge.e2e-spec.ts` |
| 16 | E, F, G, H as AC 16 (events and holds by SQL, tickets as BRIEF-140 §6) | `GET /api/public/events` | rows as AC 16 (`toMatchObject` per id) · header `cache-control` = `public, max-age=60` | `events-public-sale.e2e-spec.ts` |

Cases already true before the build: none (route absent → 404 for every call, which fails each asserted body; AC 10 asserts the `NOT_FOUND` body message, so it is red too).

## 7. Run proof  *(runproof)*
Set `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA` in `app/backend/.env` (Cloudflare's published test secret that always passes — DR-040 *Assumed*). Run the BRIEF-140 §7 block up to and including the `EV=$(…)` line, without `pnpm seed:staff` (it needs arguments; demo login provisions its own users — BRIEF-140 handoff) (stack, migrations, seeds, `start:dev`, health, owner login, ticketed event with price ฿300.00 / capacity 80, early bird ฿250.00 until now + 5 days — so the first hold below is priced at the early bird). Then:
```bash
curl -s -b /tmp/j -X POST "localhost:3011/api/events/$EV/publish"
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -c "UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'"
curl -s -H 'content-type: application/json' -d '{"buyerName":"บี","buyerPhone":"081-234-5678","qty":2,"consent":true,"turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}' "localhost:3011/api/public/events/$EV/holds"
curl -s -H 'content-type: application/json' -d '{"buyerName":"บี","buyerPhone":"081-234-5678","qty":7,"consent":true,"turnstileToken":"XXXX.DUMMY.TOKEN.XXXX"}' "localhost:3011/api/public/events/$EV/holds"
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -c "SELECT qty, unit_price, amount, status, buyer_phone, expires_at - consent_at AS hold FROM ticket_hold"
```
| Command | Expected |
|---|---|
| publish | 200 `status "published"` |
| first hold | 201, `unitPrice "250.00"`, `amount "500.00"`, `qrPayload` starts `000201` |
| `qty 7` | 409 `HOLD_LIMIT` `reason "per_order"`, `remaining 6` |
| SQL | one row, `0812345678`, hold `00:15:00` |

## 9. Guard — unlocks and pre-decided items
- **Seed commit:** carries `docs/decisions/DR-066-public-event-ticket-sale-info.md` (uncommitted in the main checkout, *Decision* filled from Field's answer) with trailer `Approved-by: Field (decision)` — `check-decisions.sh` needs it.
- **Unlocked protected files:** `docs/features/ticketing/design.md` — *Slices* T② row, *Code map* row names, and the DR-066 *Contract additions* line (DR-066 *Locks*) · `docs/features/events-reservations/design.md:88` — the *Public* `GET /public/events` entry gains "(+ ticket `sale` per DR-066)" (DR-066 *Locks*) · `docs/features/INVARIANTS.md` — one row, numbered after the highest `INV-` in the file when the step runs (INV-16 on 2026-12-13): `| INV-<n> | Tickets sold + unexpired holds never exceed event capacity | [ticketing](ticketing/requirements.md) I-2 | `ticket_hold`, `ticket`, `event.capacity` · `POST /public/events/:id/holds` · `PATCH /events/:id` capacity |` (requirements *Invariants*: a row once the enforcing test exists — `ticket-holds-concurrency.e2e-spec.ts`) · the locked e2e of P-7.
- **P-1 Route** `POST /public/events/:id/holds`, `@Public()`, in a new `PublicTicketsController` (`@Controller('public')`, tag `events`), HTTP only: parse, `requireUuid` (bad id → 404), call `TicketHoldService.create(eventId, input, ip, key)`, set `Retry-After` from any error that carries `retryAfterSeconds` (P-6). 201 `TicketHoldSchema`. Optional `Idempotency-Key` (uuid) handled **in `TicketHoldService`** (its 5th injection, `IdempotencyService`, scope `ticket-hold`): the request hash is `requestHash({ eventId, buyerName, buyerPhone, qty })` — never the single-use `turnstileToken`; the key is checked **first**, so a replay returns the stored 201 body before any counter or bot check; `finish` on success, `cancel` on any throw (as `events.controller.ts:62-71, 120-129`), so a refused attempt can be retried with the same key. Keys are per scope, not per guest; a uuid key with the guest's own phone in the hash makes reuse by someone else harmless (they would get a hold that is not theirs to pay only if they send the same name, phone and qty). Source: design P2 Public line, Field, 2026-12-09 · idempotency: audit TX-5 — approved — Field, in session, 2026-12-13.
- **P-2 Order of checks** (outside any transaction, as `reservation-request.service.ts:44-49`): body parse (400) → idempotency replay (P-1) → `hitPostIp` (429 `RATE_LIMITED`, existing limits P-5 of BRIEF-101) → Turnstile (403 `BOT_CHECK_FAILED`, fail closed) → `hitHoldPhone` (5 holds per phone per 3600 s, key `public:hold:phone:<sha256 of normalised digits>`, fails open like the others; returns `retryAfterSeconds`) → over → 409 `HOLD_LIMIT` `{ reason: 'rate', remaining: 0 }` + `Retry-After` → the writer (P-3). The phone normaliser is one exported function in `ticket-hold-fields.ts`; `PublicRateLimit.phoneHash` (`public-rate-limit.ts:54-57`) calls it, so both use the same rule. `IdempotencyService`, Redis and Turnstile all run outside `@Transactional()`. Source: R3 "rate limit per IP / phone", PS1, PS2, Field 2026-12-09 / 2026-12-10 · 5 per hour and the separate key (so a reservation request does not use a guest's ticket quota): approved — Field, in session, 2026-12-13.
- **P-3 The transaction** (`TicketHoldWriter.insert`, `@Transactional()`), in this order:
  1. `IEventRepository.lockById(eventId)` (`FOR UPDATE`). Not on sale → 404 `NOT_FOUND` `ไม่พบอีเวนต์ที่เปิดขายตั๋ว`: missing · `status ≠ 'published'` · `kind ≠ 'ticketed'` · `ticket_price` or `capacity` null · `ends_at ≤ now()`.
  2. Night lock + whole-bar overlap, as `event.service.ts:146-148` (`nightLock.acquire(event)` then `overlapsWholeBarBooking`) → 409 `RESERVATION_CONFLICT`. Lock order event row → night lock = the order `saveEvent` / `publishLocked` use.
  3. `qty > max_per_order` → 409 `HOLD_LIMIT` `{ reason: 'per_order', remaining: max_per_order }`.
  4. Per-phone use = `COALESCE(sum(qty), 0)` of holds for this event and normalised phone with `status = 'paid'` or (`status = 'held'` and `expires_at > now()`); `use + qty > max_per_phone` → `{ reason: 'per_phone', remaining: max(0, max_per_phone − use) }`.
  5. Seats: `sold` + `held` from the BRIEF-140 count SQL; `sold + held + qty > capacity` → 409 `SOLD_OUT` `{ available: max(0, capacity − sold − held) }`.
  6. Price: `early_bird_price` when `early_bird_until > now()`, else `ticket_price`; `amount = qty × unit` in satang (`common/money.ts` `toSatang`), back to a 2-decimal string.
  7. Lock order is event row → night lock → venue row; the venue row is never taken before the other two (no cycle with `whole-bar-reservation.service.ts`, `reservation-confirm.service.ts`, `venue-settings.service.ts:120-121` — checked by the risk walk). `IPromptPayQr.payloadFor(amount)` (DB only — locks the venue row `FOR SHARE`; 409 `PROMPTPAY_NOT_SET` / `PAYMENT_MODE_UNAVAILABLE` as it throws).
  8. Insert with `save()` on `TicketHoldEntity`: `buyer_name` trimmed, `buyer_phone` normalised (digits only, a leading `66` becomes `0` — the rule of `public-rate-limit.ts:54-57`), `consent_at` = `expires_at − 15 min` = request time (`Clock`), `expires_at` = now + 15 min, `status 'held'`, `phone_purge_at` = `starts_at + 30 days` (as `reservation-fields.ts:74`), `qr_payload`.
  - "now" is one `Clock.now()` read at the start of the writer, used for every comparison and column.
  - Source: design *Flow* 4–5, *Decisions* T1 / T3, I-2 enforcement, PS2, PS6, R2, R5, Field 2026-12-09 / 2026-12-10 · events PS4 · 404 for "not on sale", sales open until `ends_at`, phone normalising: approved — Field, in session, 2026-12-13.
- **P-4 Logging** `ticket.hold eventId=<id> qty=<n> result=<created|sold_out|limit_<reason>|bot>`; never the name or phone (design *Observability*, SEC-5).
- **P-5 Purge**: `PhonePurgeService.purgeDuePhones()` runs the reservation batches as today (its log `reservation.phones_purged count=<n>` unchanged — asserted at `phone-purge.e2e-spec.ts`), then the same batch loop over `ticket_hold` (`buyer_phone IS NOT NULL AND phone_purge_at < now()`, 500 per batch, `save()` so `AuditSubscriber` runs), logs `ticket_hold.phones_purged count=<n>`, and returns the sum of both counts. No new job, no schedule change. Only the phone is purged (R5); `buyer_name` stays (BRIEF-140 Q8, accepted by Field, in session, 2026-12-13). `phone_purge_at` is fixed when the hold is written; moving the event later does not move it (accepted — BRIEF-140 Q8, accepted by Field, in session, 2026-12-13). Source: design *Decisions* "Buyer phone purged 30 days after the event (shared purge job)", R5, Field 2026-12-09.
- **P-6 Error helpers** in `ticket-errors.ts`: `SOLD_OUT` 409 `'ตั๋วไม่พอ'` data `{ available }` · `HOLD_LIMIT` 409 (BRIEF-140 Q1, Field, in session, 2026-12-13) `'เกินจำนวนที่ซื้อได้'` data `{ reason, remaining }` — thrown as `HoldLimitException extends DomainException` with an optional `retryAfterSeconds` field (set only for `reason 'rate'`), the same shape as `RateLimitedException` (`rate-limited.exception.ts:4-8`); the controller sets `Retry-After` for either class · not-on-sale 404 as P-3. Data types are the BRIEF-140 `ErrorData` members. The writer catches nothing: any error rolls the transaction back and goes up (TX-3).
- **P-7 Locked e2e edits** (Step 0, `Approved-by: Field (e2e-change)`): `phone-purge.e2e-spec.ts` gains the AC 15 case (append-only; existing cases untouched) · `events-public.e2e-spec.ts:126-136` — the exact `toEqual` row for the open event gains `sale: null` (DR-066 *Recommendation* named this change). Source: Field, in session, 2026-12-13 (approved the proposed items; DR-066 "Approve A inside BRIEF-141").
- **P-8 Public sale block** (DR-066 A): `PublicTicketSaleSchema = z.object({ price: MoneySchema, earlyBirdPrice: MoneySchema.nullable(), earlyBirdUntil: IsoDateTimeSchema.nullable(), maxPerOrder: int, maxPerPhone: int, available: int ≥ 0 })`; `PublicEventSchema` gains `sale: PublicTicketSaleSchema.nullable()`. `sale` is `null` when `kind ≠ 'ticketed'` or `ticket_price` / `capacity` is null (not on sale, P-3.1). `available = max(0, capacity − sold − held)` with the BRIEF-140 count SQL folded into `EVENTS_SQL` (`public-events.query.ts:17-24`); `event.sql.ts` exports its `soldCount` / `heldCount` fragment builders for that. No lock, no transaction; the 60 s cache stays (`public.controller.ts:20`) — the hold's `SOLD_OUT { available }` corrects a stale count (PS6). Source: DR-066 Option A, Decision Field, in session, 2026-12-13.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief and the repo (`main` @ `66342e0`, BRIEF-140 read as built), 2026-12-13; BR-10 risk walk by a second subagent (strongest tier).
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 2 new specs · `phone-purge.e2e-spec.ts` (locked) | scripted Turnstile `reservation-requests.e2e-spec.ts:22-36` · XFF `:269` · purge call `phone-purge.e2e-spec.ts:71-72` · `promptPayPayload` | wrong setup cite, AC 10 phones hit the rate limit, AC 8 phones trip `per_phone` first, purge call form → **§6 intro + rows 8, 10, 15 rewritten** |
| 1 | types, port, `ticket-hold-fields.ts`, `ticket-errors.ts` (new) | `toSatang` (`common/money.ts:6`), `phonePurgeAt` (`reservation-fields.ts:74`) | `Retry-After` for `HOLD_LIMIT rate` has no carrier → **P-6 `HoldLimitException`** · duplicate phone normaliser → **P-2: one exported function** |
| 2 | entity, repository, `ticket.sql.ts`, `events.entities.ts:10` | `BaseEntity` · `ticket_hold` (BRIEF-140) · seat counts = BRIEF-140 `IEventRepository.ticketCounts` | — |
| 3 | `hitHoldPhone`, writer, service | `lockById`, `overlapsWholeBarBooking` (port `:9,:20`), `IReservationNightLock.acquire`, `IPromptPayQr`, `Clock` | writer = 5 injections (no headroom, fits NEST-71) · whole-bar check is private in `event.service.ts:126` → the writer repeats the two calls (P-3.2) |
| 4 | controller, module, openapi script | `requireUuid`, `requestHash`, `IdempotencyService` (stubbed in the script) | where idempotency lives, `cancel` on failure, Turnstile token in the hash → **P-1 rewritten (service, key first, token not hashed)** |
| 5 | `phone-purge.service.ts` | 1 injection today | return value / existing log → **P-5 states both** |
| 6 | design.md, INVARIANTS.md | highest INV-16 | proof re-run hits limits → §7 note below |

BR-10 risk walk (audit.md §3): TX-1 → AC 13 adds a parallel same-key case · TX-2 same-phone race → AC 9 second case · deadlock → no cycle found; P-3.7 states the order · TX-3 → P-6 "writer catches nothing" · TX-4 → P-2 · TX-5 → P-1 (token not hashed, key checked first) · TX-6 → handoff *Callers affected* names `PublicRateLimit`, `PhonePurgeService` (§11 Step 6) · SEC-1/2/4 covered (P-1, P-3) · SEC-5: no name or phone in logs (P-4), in `TicketHoldSchema` or in the idempotency body; the Redis phone key is an unsalted hash, same as BRIEF-101 today (left as is) · INT-1 → AC 3 now scripts `unavailable` · open for Field: Q7 (PromptPay change while holds are live), Q8 (name kept, purge date fixed) in BRIEF-140.

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | backend `package.json:17-34` | ✅ |
| B | Depends-on · overlap | BRIEF-140 not merged (stated) · BRIEF-101 merged · no open branch touches §4 | ✅ |
| D | Run proof feasible | Cloudflare test secret, compose `postgres` / `bar`, port 3011; re-running within 10 min / 1 h needs `docker compose -f infra/docker-compose.yml exec -T redis redis-cli flushdb` first | ✅ |
| E | Read list sections exist | all present; PS4 cites fixed to `ui.md:100` / `design.md:101` | ✅ |

**Walk of the DR-066 addition (Step 6, self-review, 2026-12-13 — no subagent for this one step):** `EVENTS_SQL` `public-events.query.ts:17-24` · `IPublicEventRow` `events.types.ts:150-160` · mapping `public-events.service.ts:44, :123` · fake `public-events.service.spec.ts:12` → added to §4 · cache `public.controller.ts:20` · locked row `events-public.e2e-spec.ts:126-136` → P-7 · counts from `event.sql.ts` (BRIEF-140) → P-8 exports them. No other caller of `PublicEventSchema` (`app/frontend`, `app/mobile`: none).

**Delta check against the built T① (branch `feat/BRIEF-140-…` @ `766c4cc`, 2026-12-13):** every BRIEF-140 name this brief uses exists as assumed — `IEventRepository.lockById` returns `IEventRecord` with the six sale fields (`events.types.ts:18, :47-53`), `ticketCounts(eventId)` (`event.repository.port.ts:29`, read after the lock), `HoldLimitData` / `SoldOutData` in the `ErrorData` union (`http-exception.types.ts:37-38`), `CreateTicketHoldSchema` / `TicketHoldSchema` / `HoldLimitDataSchema` / `SoldOutDataSchema` in `tickets.ts`, `HOLD_LIMIT` / `SOLD_OUT` in `ErrorCodeSchema`. No gap. The builder's walk at `execute` §1b re-checks against `main` once BRIEF-140 merges.

`Reviewed: subagent · standard · BR gaps 10 closed · 2026-12-13` · `BR-10 risk: subagent · 9 closed, 2 to Field (Q7, Q8)`.

**Builder's choice**
| Item | Bound |
|---|---|
| File split inside `app/backend/src/modules/events/**`, helper names, SQL text | each file ≤ 300 lines, each class ≤ 5 injections (NEST-70, NEST-71); no new exports from `EventsModule` |
| Unit-test structure | `*.spec.ts` beside the file |
| Swagger text | the `RULES` style of `public-requests.controller.ts:16-21` |

## 11. Build steps (ordered steps, never "phases" · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the 3 specs + the P-7 edits from §6 → run → red → lock commit `test(BRIEF-141): acceptance (red)` (trailer `Approved-by: Field (e2e-change)`), push | red assertion output in handoff |
| 1 | Domain + pure helpers: `tickets.types.ts`, port, `ticket-hold-fields.ts` + spec, `ticket-errors.ts` | unit green |
| 2 | Persistence: entity, repository, `ticket.sql.ts` (per-phone use, insert, purge select) | typecheck green |
| 3 | `PublicRateLimit.hitHoldPhone` + spec; `TicketHoldWriter` + spec; `TicketHoldService` + spec | unit green |
| 4 | Controller, module wiring, openapi script + `openapi:export` | `ticket-holds`, `ticket-holds-concurrency` green, `openapi:check` green |
| 5 | Purge extension + spec | `phone-purge` e2e green |
| 6 | DR-066: contracts `PublicTicketSaleSchema` + test, `IPublicEventRow`, `EVENTS_SQL` + counts, service mapping, `openapi:export` | `events-public-sale`, `events-public` e2e green, `openapi:check` green |
| 7 | Gates + run proof (§7) + `design.md` *Slices* T② row + the DR-066 *Locks* lines in both design files + `INVARIANTS.md` row (§9); handoff *Callers affected* names `PublicRateLimit` and `PhonePurgeService` with the `reservation-requests` / `phone-purge` e2e | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (Cowork, from design.md *Slices* T②) |
| 1 | 2026-12-13 | BRIEF-140 Q1–Q9 answered (Field, in session, 2026-12-13, "OK on all recommendations") and applied here; this brief's own *proposed* items are confirmed at its Ready, after its *Depends on* merges |
| 1 | 2026-12-13 | From the BRIEF-140 audit: no `--` before e2e file lists or `--maxWorkers` (with this pnpm it makes vitest run the whole suite); run proof skips `pnpm seed:staff` |
| 1 | 2026-12-13 | Delta check against the built T① — no gap. Field, in session, 2026-12-13: every *proposed* item approved; DR-066 Approved A, built here → Scope, AC 16, §4 rows, P-7 adds the `events-public.e2e-spec.ts` edit, P-8, Step 6. Still **Draft** until BRIEF-140 merges (Ready check: *Depends on* merged) |
| 1 | 2026-12-13 | **Ready** — Field, in session, 2026-12-13 21:39 ("140 merged", after approving every proposed item and DR-066 A inside this brief at 21:2x): BRIEF-140 merged in `36676f1`; Dry Run + BR-10 rows closed, `check-brief.sh` clean |
| 2 | 2026-12-13 | Brief check gaps: DR-066 *Locks* lines unlocked (§4, §9, Step 7); `event.service.ts` cites fixed · Source: Field, session, 2026-12-13 |
