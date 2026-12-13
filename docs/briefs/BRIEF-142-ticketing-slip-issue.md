# BRIEF-142 — Guest's slip pays the hold once and issues the tickets (ticketing slice T③)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: ticketing` → [requirements](../features/ticketing/requirements.md) R1 R2 · I-2 I-3 · [design](../features/ticketing/design.md) *Slices* T③ |
| **Status** | Ready · **Revision** 2 |
| **Depends on** | T② BRIEF-141 (**merged** — reported by Field, in session, 2026-12-13 22:31; audit PASS on S `ee34869`) · events E⑤ BRIEF-089 (merged: `used_slip`, `ISlipLedger` exported at `payment.module.ts:62`) · **Unblocks** T⑤ (BRIEF-146) |
| **Sections on** | `e2e` `runproof` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | money (slip → paid, spent once) + concurrency/tx (I-2 late slip, I-3) — **owner-accepted oversize** (Field, in session, 2026-12-11: tickets must issue in the transaction that spends the slip, DR-041) |

## 1. Goal
The guest sends the transfer slip for a hold. The slip is verified with EasySlip **outside** any transaction; then one transaction locks the event and the hold, checks the receiver and the exact amount, spends the slip in the shared ledger (a slip already used on a bill, a deposit or another hold fails — I-3), and issues one ticket per seat, each with a 6-character door code and an e-ticket link token stored only as a hash. A slip that arrives after the 15 minutes still issues tickets when seats are free; otherwise the hold is marked rejected and the guest is told to contact the venue for a refund (R2). Ticket money never creates a `payment` row (T1). The guest opens the e-ticket page with the link token. Requirements: R1 (slip → e-ticket QR + code), R2 (late slip).

## 2. Scope
**In:**
- `POST /public/holds/:id/slip` and `GET /public/tickets/:token` (added to `PublicTicketsController` from BRIEF-141).
- `TicketSlipService` (verify outside the transaction, rejection audits), `TicketIssueWriter` (the transaction), ticket code + token helpers, `ITicketRepository` + `TicketEntity`.
- Audit rows for paid and rejected slips; per-IP limit for slip posts.
- Regenerated `docs/api/openapi.json`; `design.md` *Slices* T③ row. (I-3 is already indexed as INV-06, which lists the ticket slip endpoint; I-2's row comes with BRIEF-141.)

**Out:**
- Door check-in, search, report — T④ (BRIEF-143). Screens — T⑤.
- LINE push of the e-ticket (R1 "if the venue enabled LINE OA") — `ui.md` PG2 belongs to the notifications CD; not built here.
- Ticket income in P&L (R6) — expenses F③.
- Refunds — manual, outside the system (R2).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Guest `POST /api/public/holds/:id/slip` `{ payload }` on an unexpired `held` hold (qty 2, ฿600.00); EasySlip: verified, ฿600.00, receiver matched, `transRef 'RT-1'` | 200 `{ holdId, eTicketToken, tickets: [{ shortCode, checkedInAt: null } ×2] }`; hold `paid` with `slip_trans_ref 'RT-1'`, `slip_amount 600.00`, `paid_at`; 2 `ticket` rows, codes from the 32-symbol alphabet, unique in the event, `code_hash` = SHA-256 hex of each token; 1 `used_slip` row `('RT-1', 'ticket_hold', hold id)`; `payment` count unchanged; one `audit_log` row `entity 'ticket_hold'` `held → paid` |
| 2 | Slip amount ฿500.00, ฿700.00 or ฿600.01 for a ฿600.00 hold | 422 `SLIP_AMOUNT_MISMATCH` `ยอดในสลิปไม่ตรง — ติดต่อร้าน`; hold unchanged, no `used_slip`, no ticket; one `REJECT` audit row with the slip's ref and amount per attempt |
| 3 | Receiver `not_matched` · `unknown` | 422 `SLIP_WRONG_RECEIVER` · 422 `SLIP_RECEIVER_UNCLEAR`; hold unchanged; `REJECT` audit row |
| 4 | EasySlip `invalid` · `pending` · `unavailable` | 422 `SLIP_INVALID` · 409 `SLIP_PENDING` · 503 `SLIP_SERVICE_UNAVAILABLE` (same codes and copy as `providerRejection`, `reservation-slip-errors.ts:20-28`); nothing written |
| 5 | `transRef` already in `used_slip` (owner `payment` — a bill) | 409 `SLIP_ALREADY_USED`; hold unchanged, no ticket (I-3); `REJECT` audit row |
| 6 | Hold expired 5 min ago, seats still free (capacity 80, 70 sold, other unexpired holds 6, this hold qty 2) | 200, tickets issued as AC 1 |
| 7 | Hold expired, seats gone (capacity 80, 79 sold, this hold qty 2) · then the same expired, sold-out case with a slip ref already in `used_slip` | 409 `HOLD_EXPIRED_SOLD_OUT` `ที่เต็มแล้ว — ออกตั๋วไม่ได้ กรุณาติดต่อร้านเพื่อคืนเงิน`; hold `rejected` with `slip_trans_ref` and `slip_amount` set, no `paid_at`; `used_slip` row written (the money arrived — the slip cannot pay anything else); exactly one `REJECT` audit row (reason `HOLD_EXPIRED_SOLD_OUT`); no ticket · 409 `SLIP_ALREADY_USED`, hold still `held` with no `slip_trans_ref` (the whole transaction rolled back) |
| 8 | The same slip sent again for the hold it already paid | 200 with the same hold id, the same `shortCode`s, new tokens (the old e-ticket link now returns 404); still 2 tickets, 1 `used_slip` row |
| 9 | Hold unknown · hold `rejected` (late, sold out) gets any slip again · hold `paid` by slip `RT-X` and now a verified slip `RT-Y` · hold `paid` and now an unreadable slip (`invalid`) | 404 `NOT_FOUND`, nothing written · 409 `HOLD_EXPIRED_SOLD_OUT` with the AC 7 message, EasySlip not called, nothing written · 409 `INVALID_STATE_TRANSITION`, `RT-Y` not spent, one `REJECT` audit row · 422 `SLIP_INVALID`, tokens unchanged (the old e-ticket link still opens) |
| 10 | Two different slips for the same unexpired hold at the same moment | one 200, one 409 `INVALID_STATE_TRANSITION` (with one `REJECT` audit row); tickets = hold qty; 1 `used_slip` row for the hold |
| 11 | Capacity 80, 78 sold; two expired holds of qty 2 each send valid slips at the same moment | one 200 (2 tickets) and one 409 `HOLD_EXPIRED_SOLD_OUT`; `count(ticket)` = 80 (I-2) |
| 12 | `GET /api/public/tickets/:token` with the AC 1 token · again after one ticket was checked in (SQL) | 200 `{ event: { id, title, startsAt, endsAt, posterUrl }, buyerName, tickets: [ {shortCode, checkedInAt} ×2 ] }` ordered by `shortCode`, no phone · that ticket's `checkedInAt` set, the other `null` |
| 13 | `GET /api/public/tickets/x` · a well-formed unknown token | 404 `NOT_FOUND` (`ui.md` PG3) |
| 14 | 11th slip POST from one IP within 10 minutes | 429 `RATE_LIMITED` + `Retry-After`; EasySlip not called |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/modules/events/application/ticket-slip.service.ts` (+ spec) (new) | design *Code map* `ticket.service.ts` "slip → issue" part: load, IP limit, verify outside the transaction, rejection audits after rollback, log |
| `app/backend/src/modules/events/application/ticket-issue-writer.ts` (+ spec) (new) | the transaction (P-3) |
| `app/backend/src/modules/events/application/ticket-codes.ts` (+ spec) (new) | pure: `newShortCode()` (`crypto.randomInt` over the 32 symbols), `newTicketToken()` (32 random bytes base64url, as `customer/application/guest-token.ts:4`), `tokenHash()` (SHA-256 hex) |
| `app/backend/src/modules/events/application/e-ticket.service.ts` (+ spec) (new) | `GET /public/tickets/:token` |
| `app/backend/src/modules/events/application/ticket-errors.ts` | + `holdExpiredSoldOut()`, `slipAmountMismatch()` |
| `app/backend/src/modules/events/application/public-rate-limit.ts` (+ spec) | `hitSlipIp(ip)` — key `public:slip:ip:<ip>`, 10 per 600 s |
| `app/backend/src/modules/events/domain/ports/ticket.repository.port.ts` (new) · `ticket-hold.repository.port.ts` · `domain/tickets.types.ts` | `lockHold`, `savePaid`, `saveRejected`, `insertTickets`, `existingCodes`, `rotateTokens`, `findPurchaseByTokenHash` |
| `app/backend/src/modules/events/infrastructure/persistence/ticket.typeorm-repository.ts` (new) · `ticket-hold.typeorm-repository.ts` · `ticket.sql.ts` | ticket rows by raw SQL through `TransactionHost` (`txHost.tx.query`, as `event-report.typeorm-queries.ts`) — **no `TicketEntity`**: `ticket` has no audit columns (`schema.sql:987-996`), so it cannot extend `BaseEntity`; the hold stays on BRIEF-141's `TicketHoldEntity` with `save()` |
| `app/backend/src/modules/events/infrastructure/http/public-tickets.controller.ts` | the 2 routes; `GET` under `@UseGuards(PublicRateLimitGuard)` (method level) |
| `app/backend/src/modules/events/events.module.ts` | wiring (`PaymentModule` is already imported for `SlipVerifier` / `ISlipLedger`, `events.module.ts:75`) |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | stubs for the new services; regenerate |
| `app/backend/test/ticket-slip.e2e-spec.ts` · `ticket-slip-concurrency.e2e-spec.ts` · `e-ticket.e2e-spec.ts` (new) | AC 1–9, 14 · AC 10–11 · AC 12–13 |
| `docs/features/ticketing/design.md` | last step (§9) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/ticketing/requirements.md` | Flow step 2 · R1 · R2 · I-2 · I-3 | behaviour |
| `docs/features/ticketing/design.md` | *Decisions* T1, T3 · *Flow* steps 7–9 + "Transaction boundaries" · *Contracts* P1 `ticket` / `ticket_hold` bullets, P2 Public lines + Errors · *Contract additions* PS3, code alphabet · *Rules* (both bullets) · *Invariant enforcement* I-2, I-3 · *Slices* T③ | what to build against |
| `docs/features/ticketing/ui.md` | *Action table* rows "Send slip", "Open e-ticket" · *Messages* (the two refund lines) · *Design gaps* PG3 | copy, errors |
| `docs/decisions/DR-041-slip-ledger-reservation-payment.md` | Option A + *Locks* | spend-once rule, lock order |
| `app/backend/src/modules/events/application/reservation-slip.service.ts` · `reservation-slip-completer.ts` · `reservation-slip-errors.ts` | whole files | the pattern this brief mirrors (verify outside, complete inside, audit rejections after rollback) |
| `app/backend/src/modules/payment/domain/ports/slip-ledger.port.ts` · `slip-verifier.port.ts` | whole files | ports |
| `app/packages/contracts/src/schemas/tickets.ts` (BRIEF-140) | `TicketSlipSchema`, `TicketPurchaseSchema`, `PublicETicketSchema`, `TicketViewSchema` | contract |
| `docs/rules/audit.md` | §3 TX-1…TX-6 · SEC-1…SEC-5 · INT-1, INT-3, INT-5 | checklists the audit answers |

## 5. Gates
**Setup** (fresh worktree, zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Local gates:**
```bash
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test --maxWorkers=50%
pnpm --filter @bar/backend test:e2e test/ticket-slip.e2e-spec.ts test/ticket-slip-concurrency.e2e-spec.ts test/e-ticket.e2e-spec.ts test/slip-ledger.e2e-spec.ts test/ticket-holds.e2e-spec.ts
pnpm --filter @bar/backend openapi:check
```
**CI:** the full suite, read with `bash scripts/field-kit/ci-wait.sh` after S, each fix and H.

## 6. Acceptance test plan  *(e2e)*
Executor writes the 3 specs at Step 0, runs them red, commits them as `test(BRIEF-142): acceptance (red)` (no locked file changes). Setup: `overrideProvider(SlipVerifier)` with a file-local `ScriptedSlipVerifier` copied from `test/reservation-payments.e2e-spec.ts:36-47` (result per call, call count), venue PromptPay set (`:78`), Redis `flushdb`, an Owner inserted first; each call sets its own `X-Forwarded-For` (trust proxy 1, `reservation-requests.e2e-spec.ts:269`). Holds are inserted by SQL with every NOT NULL column (`event_id`, `buyer_name`, `buyer_phone '0899999999'`, `consent_at`, `qty`, `unit_price`, `amount` = qty × unit, `qr_payload 'x'`, `expires_at` relative to now, `status`, `phone_purge_at` = now + 30 days); issued tickets for capacity cases hang off a `paid` hold as in BRIEF-140 §6. A bill slip for AC 5 = `INSERT INTO used_slip (slip_trans_ref, owner_type, owner_id) VALUES ('RT-BILL', 'payment', uuid_generate_v4())` (`slip-ledger.e2e-spec.ts` pattern). Concurrency cases use `Promise.all` (`slip-ledger.e2e-spec.ts:192`).

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | event E cap 80 · hold H qty 2 ฿600.00 expires now + 10 min · verifier → verified ฿600.00 matched `RT-1` | `POST /api/public/holds/H/slip` `{ payload: 'slip-qr' }` | 200 body as AC 1; SQL: hold, 2 tickets (`short_code ~ '^[A-HJ-NP-Z2-9]{6}$'`), `encode(sha256(convert_to(<returned token>, 'UTF8')), 'hex')` equals the first ticket's `code_hash`, `used_slip` row, `payment` count before = after, 1 audit row | `ticket-slip.e2e-spec.ts` |
| 2 | H · verifier → verified ฿500.00 · ฿700.00 · ฿600.01 | slip ×3 | 422 `SLIP_AMOUNT_MISMATCH` ×3 with the AC 2 message; hold `held`, 0 tickets, 0 `used_slip`; 3 `REJECT` audit rows | same |
| 3 | H · verifier → `not_matched` · `unknown` | slip ×2 | 422 `SLIP_WRONG_RECEIVER` · 422 `SLIP_RECEIVER_UNCLEAR`; hold unchanged | same |
| 4 | H · verifier → `invalid` · `pending` · `unavailable` | slip ×3 | 422 `SLIP_INVALID` · 409 `SLIP_PENDING` · 503 `SLIP_SERVICE_UNAVAILABLE`; no audit row | same |
| 5 | `used_slip` `RT-BILL` (payment) · verifier → `RT-BILL` ฿600.00 matched | slip | 409 `SLIP_ALREADY_USED`; hold unchanged; 1 `REJECT` audit row | same |
| 6 | E cap 80, 70 tickets, unexpired holds 6, H qty 2 expired 5 min ago | slip (valid) | 200, 2 tickets | same |
| 7 | E cap 80, 79 tickets, H qty 2 expired · then H2 the same with `used_slip` `RT-7B` already present (owner `payment`) | slip (valid, `RT-7`) · slip on H2 (valid, `RT-7B`) | 409 `HOLD_EXPIRED_SOLD_OUT` with the AC 7 message; hold `rejected`, `slip_trans_ref 'RT-7'`, `paid_at` null; `used_slip` `RT-7`; 0 new tickets; `SELECT count(*) FROM audit_log WHERE entity_id = H AND action = 'REJECT'` = 1 · 409 `SLIP_ALREADY_USED`; H2 `held`, `slip_trans_ref` null | same |
| 8 | AC 1 done (token T1) | same slip again (`RT-1`) · `GET /api/public/tickets/T1` | 200, same hold id and codes, new token T2 ≠ T1 · 404 | same |
| 9 | random uuid · hold `rejected` · hold `paid` with `RT-X`, verifier → `RT-Y` · AC 1 done (token T1), verifier → `invalid` | slip ×4 · then `GET /api/public/tickets/T1` | 404 · 409 `HOLD_EXPIRED_SOLD_OUT`, verifier call count unchanged · 409 `INVALID_STATE_TRANSITION`, `RT-Y` not in `used_slip`, 1 `REJECT` row · 422 `SLIP_INVALID` · 200 | same |
| 14 | verifier `next` = `invalid` for every call (the hold stays `held`); 10 slip POSTs with `X-Forwarded-For: 203.0.113.7` | 11th from the same IP | 429 `RATE_LIMITED`, `Retry-After`; verifier call count = 10 | same |
| 10 | H qty 2 unexpired · verifier → `RT-A` for call 1, `RT-B` for call 2 | `Promise.all` of 2 slips | statuses `[200, 409]`; 2 tickets; 1 `used_slip` for H; 1 `REJECT` audit row | `ticket-slip-concurrency.e2e-spec.ts` |
| 11 | E cap 80, 78 tickets; H1, H2 qty 2 both expired · verifier → `RT-1` / `RT-2` | `Promise.all` | statuses `[200, 409 HOLD_EXPIRED_SOLD_OUT]`; `count(ticket)` = 80; the loser `rejected` | same |
| 12 | AC 1 flow run inside this spec (token T1 from the 200 body) | `GET /api/public/tickets/T1` · SQL `UPDATE ticket SET checked_in_at = now()` on the second code · `GET` again | 200 bodies as AC 12; `Object.keys(body.data).sort()` = `['buyerName', 'event', 'tickets']` | `e-ticket.e2e-spec.ts` |
| 13 | — | `GET /api/public/tickets/x` · `'A'.repeat(43)` (well-formed, never issued) | 404 ×2 | same |

Cases already true before the build: none.

## 7. Run proof  *(runproof)*
**Narrowed:** the live EasySlip call is not exercised (it needs a real key and a real slip; the verifier is reused unchanged) — the slip paths are proven by AC 1–11 with the scripted verifier, as BRIEF-089 / BRIEF-105. **Executor-owned *Assumed* row (verify at Step 0):** EasySlip, called with `matchAmount` (`easyslip-slip-verifier.ts:62`), returns the slip with its real amount when the amount differs — not an error code that the verifier maps to `unavailable` (`:89-92`); check EasySlip's API docs and the verifier spec fixtures, and record the answer in the handoff (if it returns an error, AC 2 is reached only with the scripted verifier and Field decides). The run proof shows both routes are wired and refuse safely without EasySlip: run the BRIEF-141 §7 block in the same shell (it sets `$EV` and the owner cookie; flush Redis first when re-running within the hour), keep `EASYSLIP_API_KEY` empty, then:
```bash
HOLD=$(docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -At -c "SELECT id FROM ticket_hold ORDER BY created_at DESC LIMIT 1")
curl -s -H 'content-type: application/json' -d '{"payload":"0041000600000101030040220014232173402EXAMPLE"}' "localhost:3011/api/public/holds/$HOLD/slip"
curl -s localhost:3011/api/public/tickets/not-a-token
docker compose -f infra/docker-compose.yml exec -T postgres psql -U bar bar -c "SELECT status FROM ticket_hold WHERE id = '$HOLD'"
```
| Command | Expected |
|---|---|
| slip | 503 `SLIP_SERVICE_UNAVAILABLE` (no key) |
| e-ticket | 404 `NOT_FOUND` |
| SQL | `held` (unchanged) |

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `docs/features/ticketing/design.md` — *Slices* T③ row, *Code map* row names, and *Invariant enforcement* I-2 gains "late slip re-check — e2e `ticket-slip-concurrency.e2e-spec.ts`".
- **Pre-decided:**
  - **P-1 Routes** in `PublicTicketsController`: `POST /public/holds/:id/slip` `@Public()`, body `TicketSlipSchema`, 200 `TicketPurchaseSchema` · `GET /public/tickets/:token` `@Public()` + `PublicRateLimitGuard` (120 GETs per IP per minute, E③), 200 `PublicETicketSchema`, `Cache-Control: no-store`. Bad `:id` → 404. Token format check `^[A-Za-z0-9_-]{43}$`, else 404. 404 copy: unknown or malformed hold `ไม่พบรายการซื้อตั๋ว` · unknown or malformed e-ticket token `ไม่พบตั๋ว` (Rev 2). Source: design P2 Public lines, Field, 2026-12-09 · slip IP key 10 per 10 min (a guest may rescan a few times, and the hold POST keeps its own 5 per 10 min): approved — Field, in session, 2026-12-13.
  - **P-2 Outside the transaction** (`TicketSlipService.submit`, not `@Transactional()`): parse → `hitSlipIp` (429) → load the hold without a lock (404 missing; `rejected` → 409 `HOLD_EXPIRED_SOLD_OUT` with the refund message, no EasySlip call — a rejected hold only comes from a late sold-out slip, P-3.4) → `SlipVerifier.verify(slip, { expectedAmount: hold.amount })` → not `verified` → `providerRejection(result)` thrown **with no audit row** (deliberately unlike `reservation-slip.service.ts:72-77`, which audits provider rejections: nothing about the hold changed and no slip ref is known) → the writer. If the writer throws a code in `{SLIP_WRONG_RECEIVER, SLIP_RECEIVER_UNCLEAR, SLIP_AMOUNT_MISMATCH, SLIP_ALREADY_USED, INVALID_STATE_TRANSITION}`, write one `REJECT` audit row (`entity 'ticket_hold'`, `buildSlipRejectAuditFields(reason, { transRef, amount })`) in its own `@Transactional()` after the rollback, then rethrow (TX-3, as `reservation-slip.service.ts:83-113`). Source: design *Flow* "verify (outside transaction)", DR-041, Field 2026-12-09 / 2026-12-10 · no audit on provider rejection, `rejected` answered without EasySlip: approved — Field, in session, 2026-12-13.
  - **P-3 The transaction** (`TicketIssueWriter.issue`, `@Transactional()`), lock order event row → hold row → `used_slip` (DR-041 *Locks* order, extended with the event first for I-2):
    1. `IEventRepository.lockById(hold.event_id)` (`FOR UPDATE`).
    2. Lock the hold `FOR UPDATE`. `paid` with the same `transRef` → the P-4 repeat path. `paid` with another `transRef` or `rejected` → 409 `INVALID_STATE_TRANSITION`.
    3. Receiver: `not_matched` → `SLIP_WRONG_RECEIVER` 422 · `unknown` → `SLIP_RECEIVER_UNCLEAR` 422 (helpers of `reservation-slip-errors.ts:31-37`). Amount: `toSatang(slip) ≠ toSatang(hold.amount)` → `SLIP_AMOUNT_MISMATCH` 422 `ยอดในสลิปไม่ตรง — ติดต่อร้าน` (PS3: reject, hold unchanged).
    4. `expires_at ≤ now`: seats = `sold + held` from the BRIEF-140 count SQL (this hold is expired, so it is not in `held`); `sold + held + qty > capacity` — a NULL `capacity` (the event was switched to `open` after holds, `event-sale-fields.ts:58`) counts as no free seat (Rev 2) → mark the hold `rejected`, set `slip_trans_ref`, `slip_amount`, spend the slip (`ISlipLedger.spend({ transRef, ownerType: 'ticket_hold', ownerId })`), write the `REJECT` audit row (reason `HOLD_EXPIRED_SOLD_OUT`), **commit**, and the service then throws 409 `HOLD_EXPIRED_SOLD_OUT` `ที่เต็มแล้ว — ออกตั๋วไม่ได้ กรุณาติดต่อร้านเพื่อคืนเงิน` (the writer returns `{ kind: 'rejected' }`; throwing inside would roll the record back).
    5. `ISlipLedger.spend({ transRef, ownerType: 'ticket_hold', ownerId: hold.id })` — a spent ref throws `SLIP_ALREADY_USED` 409 and rolls back.
    6. Hold → `status 'paid'`, `slip_trans_ref`, `slip_amount`, `paid_at = now`, `save()`; audit row `changedFields { status: { from: 'held', to: 'paid' }, transRef: { from: null, to }, slipAmount: { from: null, to } }` from a new helper in `ticket-errors.ts` (`buildSlipPaidAuditFields`, `reservation-slip-errors.ts:42-51`, hard-codes `pending` — not reused as is).
    7. Tickets: `qty` rows, ids `randomUUID()`, `short_code` from `newShortCode()`; collisions with the event's existing codes are found with one `SELECT short_code FROM ticket WHERE event_id = $1 AND short_code = ANY($2)` and regenerated (at most 5 rounds, then `INTERNAL_ERROR`) — safe because the event row is locked, so no other issue for this event runs in parallel. `code_hash` = `tokenHash(newTicketToken())`.
    8. Return the tickets ordered by `short_code` with the plain tokens (held in memory only); `eTicketToken` = the token of the first ticket by `short_code`.
    - Seat counts in step 4 come from BRIEF-140's `IEventRepository.ticketCounts(eventId)`.
    - Ticket money never writes `payment` (design *Rules*). The event's status is not re-checked here (refunds are manual — R2).
    - Source: design *Flow* 7–9, *Decisions* T1 T3, I-2 / I-3 enforcement, PS3, *Rules*, R2, DR-041, Field 2026-12-09 / 2026-12-10 · recording the slip on a rejected late hold, the repeat path, code collision handling: approved — Field, in session, 2026-12-13.
  - **P-4 Repeat of the same slip** (TX-5): reached only after EasySlip verified the slip again (P-2), so knowing the hold id alone gives nothing. The hold is already `paid` with this `transRef` (expired or not — the same path) → in the same transaction give **every** ticket of the hold a fresh token (`UPDATE ticket SET code_hash = $2 WHERE id = $1`), return 200 with the same hold id and codes and the first ticket's new token; no new `used_slip`, no audit row. The old link stops working; the door is not affected, because the door reads the 6-character `short_code` (the e-ticket QR holds the code — design *Decisions* T4), never the token. The token travels in the URL path; no app code logs request URLs (and `infra/terraform` has no ALB `access_logs` block, so the load balancer keeps none). Source: BRIEF-140 Q5, Field, in session, 2026-12-13.
  - **P-5 E-ticket read**: `tokenHash(token)` → the ticket → all tickets of its hold ordered by `short_code` + event (`title`, `starts_at`, `ends_at`, poster URL via `EventPhotoService.urlFor`) + `buyer_name`. No phone, no amount. Source: design P2 `GET /public/tickets/:token`, *Rules* "only the hash is stored", Field 2026-12-09.
  - **P-6 Logging** `ticket.issued holdId=<id> qty=<n>` · `ticket.slip_rejected holdId=<id> code=<code>`; never name, phone or slip ref (SEC-5).

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent with only this brief and the repo (`main` @ `66342e0`, BRIEF-140 / 141 read as built), 2026-12-13; BR-10 risk walk by a second subagent (strongest tier).
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | 3 new specs | `ScriptedSlipVerifier` file-local (`reservation-payments.e2e-spec.ts:36-47`) · `Promise.all` (`slip-ledger.e2e-spec.ts:192`) · `clientIp` = `request.ip` | AC 14 verifier script and IP header, hold fixture NOT NULL columns, audit expectations of AC 9 / 10 → **§6 intro + rows rewritten** |
| 1 | `ticket-codes.ts`, error helpers, types, ports | `guest-token.ts:4` · `providerRejection` / `wrongReceiver` / `receiverUnclear` / `buildSlipRejectAuditFields` exported (`reservation-slip-errors.ts:20-51`) · `audit_action` has `REJECT` (`schema.sql:33`) · `SlipOwnerType` has `ticket_hold` | `buildSlipPaidAuditFields` hard-codes `pending → paid` → **P-3.6 new helper** |
| 2 | repositories, SQL | `ticket` has no audit columns (`schema.sql:987-996`) | `TicketEntity` cannot extend `BaseEntity` → **raw SQL, no entity (§4)** · seat count method → **`IEventRepository.ticketCounts` (P-3)** |
| 3 | writer, slip service, `hitSlipIp` | `ISlipLedger` 23505 → `SLIP_ALREADY_USED` (`slip-ledger.typeorm-repository.ts:17-21`) · `toSatang` · `Clock` | first ticket for the token → **P-3.8 by `short_code`** · `rejected` resend answer → **P-2** |
| 4 | e-ticket service, controller, module, openapi | `EventPhotoService.urlFor` (`event-photo.service.ts:54`) · stubs `useValue: {}` (`create-openapi-document.ts:231`) · `PaymentModule` import `events.module.ts:75` | stubs for `TicketSlipService`, `TicketIssueWriter`, `ETicketService` — named in §4 row |
| 5 | gates, proof | `EasySlipSlipVerifier` maps a missing key to `unavailable` → 503 | proof runs after the BRIEF-141 §7 block in the same shell → **§7 says so** |

BR-10 risk walk (audit.md §3): TX-1 / TX-2 covered (P-3.1-2, AC 10-11) · deadlock with a bill or deposit slip on the same ref → none (`used_slip` always last; `payment.service.ts:217-221`, `reservation-slip-completer.ts:43-45`) · TX-3 → AC 7 second case (spend fails on the late path → full rollback) · TX-5 → P-4, only after a fresh EasySlip check; AC 9 last case · SEC-4 → AC 2 adds ฿600.01 · SEC-5 → P-6 logs; token in the URL path, no URL logging (P-4) · INT-1 → verifier timeout 10 s → `unavailable` (`easyslip-slip-verifier.ts:44-48`), AC 4 · INT-4 → `hitSlipIp` fails open when Redis is down, like every public limit today (accepted) · live EasySlip amount behaviour → executor *Assumed* row (§7).

Whole-brief checks:
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | backend `package.json:17-34` | ✅ |
| B | Depends-on · overlap | BRIEF-141 not merged (stated); BRIEF-089 merged; it shares `PublicRateLimit`, `events.module.ts`, `ticket.sql.ts`, the openapi script with BRIEF-141 → runs after 141 merges | ✅ |
| D | Run proof feasible | no key → 503; `not-a-token` → 404; hold stays `held` | ✅ (narrowed) |
| E | Read list sections exist | all present | ✅ |

**Delta check against the built T② (branch `feat/BRIEF-141-ticketing-hold` @ `944a6be`, 2026-12-13):** no gap — `ITicketHoldRepository` (`phoneUse`, `insert`, `findPhonesDueForPurge`, `clearPhones`; this brief adds `lockHold`, `savePaid`, `saveRejected`) · `TicketHoldEntity` already maps `status`, `slip_trans_ref`, `slip_amount`, `paid_at` (`ticket-hold.entity.ts:37-46`) · `ticket-errors.ts` holds functions only (`HoldLimitException` sits in its own file per NEST-18, so this brief's new helpers stay functions) · `PublicTicketsController` with `setRetryAfter` (`public-tickets.controller.ts:40-75`) · `PublicRateLimit` key constants (`public-rate-limit.ts:8-12`) for the new slip key · `event.sql.ts` exports `soldCount` / `heldCount` / `readInt` · `IEventRepository.ticketCounts`. The builder's walk at `execute` §1b re-checks against `origin/main`.

`Reviewed: subagent · standard · BR gaps 13 closed · 2026-12-13` · `BR-10 risk: subagent · 8 closed, 1 executor Assumed row`.

**Builder's choice**
| Item | Bound |
|---|---|
| File split inside `app/backend/src/modules/events/**`, helper names, SQL text | each file ≤ 300 lines, each class ≤ 5 injections; no exports beyond the code-map files |
| Unit-test structure | `*.spec.ts` beside the file |

## 11. Build steps (ordered steps, never "phases" · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write the 3 specs from §6 → run → red → lock commit `test(BRIEF-142): acceptance (red)`, push | red assertion output in handoff |
| 1 | `ticket-codes.ts` + spec, error helpers, types, ports | unit green |
| 2 | Repositories + SQL (lock hold, save paid / rejected, existing codes, insert tickets, rotate tokens, purchase by hash) — raw SQL for `ticket`, no entity | typecheck green |
| 3 | `TicketIssueWriter` + spec · `TicketSlipService` + spec · `hitSlipIp` + spec | unit green |
| 4 | `ETicketService` + spec · controller routes · module · openapi script + `openapi:export` | the 3 e2e files green, `openapi:check` green |
| 5 | Gates + run proof (§7) + `design.md` lines (§9) | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (Cowork, from design.md *Slices* T③) |
| 1 | 2026-12-13 | BRIEF-140 Q1–Q9 answered (Field, in session, 2026-12-13, "OK on all recommendations") and applied here; this brief's own *proposed* items are confirmed at its Ready, after its *Depends on* merges |
| 1 | 2026-12-13 | From the BRIEF-140 audit: no `--` before e2e file lists or `--maxWorkers` (with this pnpm it makes vitest run the whole suite); run proof skips `pnpm seed:staff` |
| 1 | 2026-12-13 | **Ready** — Field, in session, 2026-12-13 22:3x ("Approve all"): slip IP limit 10 / 10 min, no audit on provider rejection, rejected hold answered without EasySlip, late sold-out slip recorded and spent, repeat slip → fresh tokens after re-verification, code collision regenerated (5 tries) · delta check against the built T② — no gap · BRIEF-141 merged (reported by Field, 22:31) |
| 2 | 2026-12-13 | Rev 2 — brief check gaps: NULL capacity on a late slip takes the rejected path (P-3.4), 404 copy for an unknown hold / token (P-1) · Source: Field, session, 2026-12-13 |
