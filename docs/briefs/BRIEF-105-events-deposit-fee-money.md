# BRIEF-105 — Taking and resolving booking deposits and whole-bar fees: QR, slip check, hand record, refund, forfeit (events slice E⑥)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Antigravity) · **Auditor** Cowork (fallback Codex) |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) · [design](../features/events-reservations/design.md) *Slices* E⑥ · [DR-039](../decisions/DR-039-reservation-deposit.md) · [DR-041](../decisions/DR-041-slip-ledger-reservation-payment.md) |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | BRIEF-089 (slip ledger, E⑤) · BRIEF-103 (E④) — merged (`afbf107`) · **Unblocks** E⑦ (checkout applies the deposit), W6 (POS deposit / fee screens) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | money (hard: amount-locked QR, slip check, a slip spends once across bills / deposits / fees via `used_slip`, refund / forfeit) — the slip-once race is part of the money flow, as in BRIEF-089. External call: the existing EasySlip adapter, reused unchanged (outside every transaction). |

## 1. Goal
Staff show the guest an amount-locked PromptPay QR for a booking's deposit, check the transfer slip the guest sends back (the same EasySlip check bills use), or record a transfer / cash payment by hand. The owner does the same for a whole-bar fee. When a booking is cancelled — a no-show is a staff cancel (PS1) — the owner refunds or forfeits what was paid. A slip that paid a bill can never pay a deposit and the other way round. Requirements: R6, R15, R17; PS1; DR-039 steps 1–2, 5; DR-041.

## 2. Scope
**In:** 10 routes (P-1); `ReservationPaymentService` (design code map); the events side of the slip ledger (`ownerType 'reservation_payment'`); fee status in reservation reads; `PaymentModule` exports (P-6).
**Out:** applying the deposit at checkout, `payment_refund` → E⑦ · P&L of forfeits / fees → expenses F③ · screens → W6 · late slips after cancel: the `REJECT` audit row (P-3) is the evidence; the owner refunds outside the system (no E⑥ route).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Staff `POST /api/reservations/:id/deposit/qr` on a booked booking with a `pending` deposit 600.00 · again | 200 `{ qrPayload, amount: '600.00', kind: 'deposit' }` — the EMVCo payload for the venue's PromptPay at 600.00, stored in `qr_payload` · the same payload, no new row · after the venue's PromptPay changes, the next call returns the new account's payload |
| 2 | QR with no PromptPay set on the venue · on a booking with no deposit row · on a `paid` deposit · on a cancelled booking | 409 `PROMPTPAY_NOT_SET` · 404 `NOT_FOUND` · 409 `INVALID_STATE_TRANSITION` · 409 `RESERVATION_NOT_OPEN` `not_pending` |
| 3 | Staff `POST …/deposit/slip {payload}` — EasySlip: verified, receiver matched, amount ≥ 600.00 | 200: deposit `paid`, `confirmed_via 'slip_verify'`, `slip_trans_ref`, `paid_at`; one `used_slip` row `owner_type 'reservation_payment'`, `owner_id` = the deposit row |
| 4 | Slip whose reference already paid a bill (or another deposit / fee) | 409 `SLIP_ALREADY_USED`, deposit stays `pending`, one `REJECT` audit row; the `used_slip` row unchanged |
| 5 | Slip: wrong receiver · receiver unclear · amount short · invalid · pending at the bank · EasySlip down | 422 `SLIP_WRONG_RECEIVER` · 422 `SLIP_RECEIVER_UNCLEAR` · 422 `SLIP_AMOUNT_SHORT` · 422 `SLIP_INVALID` · 409 `SLIP_PENDING` · 503 `SLIP_SERVICE_UNAVAILABLE`; deposit `pending`, no `used_slip` row |
| 6 | Two scans of one slip at once — two bookings' deposits (×3) · a deposit and a bill · one pending deposit: slip and cash record at once · record twice | each pair: one 200, one 409 `SLIP_ALREADY_USED`; one `used_slip` row · sorted `[200, 409 INVALID_STATE_TRANSITION]` (0 `used_slip` rows when the record wins) · 200 then 409 `INVALID_STATE_TRANSITION` |
| 7 | Staff `POST …/deposit/record {method: 'cash', note}` · `{method: 'promptpay'}` on another | 200 `paid`, `method 'cash'`, `confirmed_via 'cash'` · `method 'promptpay'`, `confirmed_via 'manual'`; no `used_slip` row; one `UPDATE` audit row whose `changed_fields` carry `status`, `method`, `note` |
| 8 | Owner `POST …/fee/qr`, `…/fee/slip`, `…/fee/record` on a whole bar with a `pending` fee 5000.00 · Staff on any fee route | as AC 1, 3, 7 for `kind 'fee'` · 403 `FORBIDDEN` · Staff deposit QR / record on the whole bar → 200 |
| 9 | Owner `POST …/deposit/refund {method: 'transfer', note}` on a **cancelled** booking with a `paid` deposit · `…/deposit/forfeit {note}` on another · the same on the fee | 200 `refunded` / `forfeited`, `resolved_by` = owner, `resolved_note` = note; one `UPDATE` audit row (`changed_fields`: `status`, `note`, and `refundMethod` for a refund); `reservation_payment.method` unchanged |
| 10 | Refund / forfeit on a **booked** booking · on a `pending` row · twice · by Staff | 409 `RESERVATION_NOT_OPEN` `not_pending` · 409 `INVALID_STATE_TRANSITION` · 409 `INVALID_STATE_TRANSITION` · 403 |
| 11 | `GET /api/reservations` | rows carry `depositStatus` / `depositAmount` (as E④) and `feeStatus` / `feeAmount` (null without a fee row) |
| 12 | Slip or record on an `arrived` booking's pending deposit | 200 (paid on arrival is allowed); on `cancelled` / `declined` → 409 `not_pending` |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/modules/events/application/reservation-payment.service.ts` (+ spec) (new) | QR, record, refund, forfeit (P-2…P-5) |
| `app/backend/src/modules/events/application/reservation-slip.service.ts` (+ spec) (new) | slip verify outside the transaction, completion inside (P-3) — split for NEST-71 / NEST-55 |
| `app/backend/src/modules/events/domain/ports/reservation-payment.repository.port.ts` · `infrastructure/persistence/reservation-payment.typeorm-repository.ts` · `reservation-payment.entity.ts` | `findForPay(reservationId, kind)` (no lock: row + booking status, for the outside-transaction slip read) · `lockByReservationKind(reservationId, kind)` (`FOR UPDATE`) · `save(row)` (entity `save()`, never `update()`) |
| `app/backend/src/modules/events/domain/ports/promptpay-qr.port.ts` · `infrastructure/payment/promptpay-qr.adapter.ts` (new) | `IPromptPayQr.payloadFor(amount)` → venue account + `promptPayPayload` (pattern: BRIEF-093 `IVenueBookingSettings` adapter) |
| `app/backend/src/modules/payment/payment.module.ts` | export `SlipVerifier`, `ISlipLedger` (BRIEF-089 P-1: "E⑥ adds the export") |
| `app/backend/src/modules/events/events.module.ts` | import `PaymentModule` (no `forwardRef` needed: nothing imports `EventsModule` but `AppModule`); providers incl. `AuditLogService` (not global, as `payment.module.ts:50`) |
| `app/backend/src/modules/events/infrastructure/http/reservation-payments.controller.ts` (new) | the 10 routes |
| `app/backend/src/modules/events/infrastructure/persistence/reservation.sql.ts` · `reservation.rows.ts` · `domain/reservations.types.ts` · `application/reservation-fields.ts` | fee join in reads (P-7) |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | controller + service stubs; regenerated |
| `app/packages/contracts/src/schemas/reservations.ts` (+ test) | bodies, `ReservationPaymentView`, `Reservation.feeStatus` / `feeAmount` |
| `app/backend/test/reservation-payments.e2e-spec.ts` (new) | AC 1–12 |
| `reservation.service.spec.ts` · `reservation-confirm.service.spec.ts` · `whole-bar-reservation.service.spec.ts` · `packages/contracts/src/schemas/reservations.test.ts` | `Reservation` fixtures gain the fee fields (P-7) |
| `app/backend/src/modules/events/infrastructure/persistence/reservation-payment.entity.ts` | map `qr_payload`, `slip_trans_ref`, `confirmed_via` (enum), `paid_at`, `resolved_by`, `resolved_note` (today only id, reservation, kind, amount, method, status) |
| `docs/features/events-reservations/design.md` | Step 7: *Slices* E⑥ + *Code map* rows only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/events-reservations/requirements.md` | Flow 5, 7, 11 · R6 R15 R17 | money steps |
| `docs/features/events-reservations/design.md` | *Flow* steps 5–6 · P1 `reservation_payment` · P2 deposit / fee rows + owner actions · *Contract additions* PS1 · *Rules* (slip once) · *Slices* E⑥ | contract |
| `docs/features/events-reservations/ui.md` | *Action table* rows "Deposit QR / slip / record", "Refund / forfeit deposit", "Confirm whole bar" (fee) · *Behaviour decisions* bullet 9 | errors per action |
| `docs/decisions/DR-039-reservation-deposit.md` · `DR-041-slip-ledger-reservation-payment.md` | Option A under the hood · *Locks* | the money rules |
| `app/backend/src/modules/payment/application/payment.service.ts` | `verifySlip`, `completeFromSlip`, `recordRejection`, `REJECTION_CODES`, `qr`, `rejectMode` | the bill pattern to mirror |
| `docs/rules/backend.md` | NEST-02 · NEST-45 · NEST-50 · NEST-55 · NEST-56 · NEST-71 | rules |
| `docs/rules/audit.md` | §3 SEC-1…SEC-5 · TX-1…TX-6 · INT-1, INT-3, INT-5 | flag checklists |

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
docker rm -f redis105 2>/dev/null; docker run -d --rm --name redis105 -p 6395:6379 redis:7-alpine
REDIS_URL=redis://127.0.0.1:6395 PGDATABASE_TEST=bar_test_brief105 pnpm --filter @bar/backend test:e2e
docker stop redis105
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck
pnpm --filter @bar/mobile typecheck
```
Record an e2e baseline on the untouched worktree **before** Step 0 (BRIEF-103 audit note).

## 6. Acceptance test plan  *(e2e)*
Executor writes the spec at Step 0, runs it red, commits it — with the §9 one-line edit to `reservations.e2e-spec.ts` and nothing else that is not a test file — as `test(BRIEF-105): acceptance (red)` + `Approved-by: Field (e2e-change)`. Setup mirrors `test/reservations-confirm.e2e-spec.ts` (requests via the public route with an always-pass `ITurnstileVerifier`, Owner + Staff sessions, `seedVenue` + `UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'`) and `test/payment-slip.e2e-spec.ts` (`.overrideProvider(SlipVerifier).useClass(ScriptedSlipVerifier)`, its `verified(amount, receiverMatch, transRef)` helper — copied, never imported). Bookings with deposits / fees are made by confirming requests (BRIEF-103 routes); "cancelled" via the existing cancel routes. Slip refs `DEP-…` unique per test. `ScriptedSlipVerifier.next` is shared: in AC 4 pay the bill (priced 90.00) with `DEP-BILL`, then set `next` again before the deposit slip; in the AC 6 bill + deposit race price the bill ≤ 600.00 so one result fits both. Each booking / whole bar sits on its own night (no overlaps, no events). The second record in AC 7 sends no note → `changed_fields` has no `note` key. Expected QR payloads are computed in the spec with `promptPayPayload('0812345678', 'mobile', '600.00')` (import the pure function from `src/`).
| AC | Given | When | Then |
|---|---|---|---|
| 1 | seat booking, deposit 600.00 | QR ×2 · `UPDATE venue SET promptpay_id = '0899999999'` · QR | 200, `qrPayload` = expected, same both times; `SELECT qr_payload` = it; 1 payment row · new payload = `promptPayPayload('0899999999','mobile','600.00')`, stored |
| 2 | `UPDATE venue SET promptpay_id = NULL` · a booking confirmed with 0.00 · a paid deposit · a cancelled booking's pending deposit | QR each | 409 `PROMPTPAY_NOT_SET` · 404 · 409 `INVALID_STATE_TRANSITION` · 409 `not_pending` |
| 3 | pending deposit 600.00 · another pending deposit 600.00 | slip `verified('600.00','matched','DEP-1')` · slip `verified('1000.00','matched','DEP-OVER')` | 200 `paid`; row as AC 3; `used_slip` (`DEP-1`, `reservation_payment`, deposit id); audit `UPDATE` with `slipAmount '600.00'` · 200 `paid`, audit `slipAmount '1000.00'` |
| 4 | a bill paid with `DEP-BILL` (`payment-slip` helpers `pendingBill` + verify) · pending deposit | deposit slip with `DEP-BILL` | 409 `SLIP_ALREADY_USED`; deposit `pending`; `audit_log` 1 `REJECT` for the deposit id (`entity 'reservation_payment'`, `changed_fields` `reason`, `transRef`, `amount` as `payment.service.ts:197-212`); `used_slip` owner still the bill |
| 5 | pending deposit 600.00 | 6 verifier results (`not_matched`, `unknown`, amount 500.00, `invalid`, `pending`, `unavailable`) | the 6 codes of AC 5; deposit `pending`; 0 `used_slip` rows for those refs |
| 6 | 2 bookings' pending deposits, 3 nights · a pending bill + a pending deposit | `Promise.all` slip with one ref (×3) · bill verify + deposit slip with one ref | each pair: sorted `[200, 409]`; 1 `used_slip` row per ref · plus: `Promise.all` [slip `DEP-R`, record cash] on one pending deposit → sorted `[200, 409]` · record twice → 200, 409 `INVALID_STATE_TRANSITION` · two different slip refs on one pending deposit at once → sorted `[200, 409 INVALID_STATE_TRANSITION]` (the loser's `REJECT` row written) · two refunds of one paid deposit at once → `[200, 409]` |
| 7 | 2 pending deposits | record `{method:'cash', note:'จ่ายหน้าร้าน'}` · `{method:'promptpay'}` | AC 7 rows; `audit_log` action `UPDATE`, `changed_fields.note` = the note on the first |
| 8 | whole bar confirmed fee 5000.00 deposit 3000.00 | Owner fee QR, fee slip `FEE-1`, a second whole bar's fee record · Staff fee QR · Staff deposit QR + record on the first whole bar | AC 8 |
| 9 | cancelled bookings with paid deposits ×2 · a cancelled whole bar with a paid fee | Owner refund `{method:'transfer', note:'คืนผ่านโอน'}` · forfeit `{note:'ไม่มา'}` · fee refund `{method:'cash', note}` | AC 9 rows + audit rows |
| 10 | booked booking with paid deposit · pending deposit on a cancelled booking · a refunded deposit · Staff | refund / forfeit each | AC 10 codes |
| 11 | booking with deposit + whole bar with fee + booking without either | `GET /api/reservations` | AC 11 fields |
| 12 | arrived booking's pending deposit · declined request | slip / record | 200 · 409 `not_pending` |

Cases already true before the build: none — the 10 routes do not exist.

## 7. Run proof  *(runproof)*
**Narrowed:** the live EasySlip call is not exercised (it needs a real key and a real slip; this brief reuses the verifier unchanged) — slip paths are proven by AC 3–6 with the scripted verifier, as BRIEF-089. Own DB `bar_brief105`, port 3105, always-pass Turnstile:
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
PGPASSWORD=bar psql -h localhost -U bar -d postgres -c 'CREATE DATABASE bar_brief105'
(cd app/backend && PGDATABASE=bar_brief105 pnpm migration:run && PGDATABASE=bar_brief105 pnpm seed:venue)
PGPASSWORD=bar psql -h localhost -U bar -d bar_brief105 -c "UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'"
(cd app/backend && PGDATABASE=bar_brief105 PORT=3105 TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA node --env-file=.env dist/main.js > /tmp/api105.log 2>&1 &)
sleep 15
curl -s localhost:3105/api/health
curl -s -c /tmp/j105 -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3105/api/auth/demo-login
```
Then: public seat request (tomorrow 20:00) → confirm with deposit `600.00` → `POST …/deposit/qr` → 200 payload (decode it with any PromptPay reader or compare to the spec's expected value) · `…/deposit/record {"method":"cash","note":"ทดสอบ"}` → 200 `paid` · `…/cancel` → 200 · `…/deposit/forfeit {"note":"ไม่มา"}` → 200 `forfeited` · `PGPASSWORD=bar psql -h localhost -U bar -d bar_brief105 -c "select kind, status, method, confirmed_via, resolved_note from reservation_payment"` · `… -c "select action from audit_log where entity = 'reservation_payment'"`. Write calls as `curl -s -b /tmp/j105 -X POST -H 'content-type: application/json' -d '<json>' localhost:3105/api/…`. Stop: `pid=$(lsof -ti tcp:3105) && [ -n "$pid" ] && kill $pid`.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** `app/backend/test/reservations.e2e-spec.ts` — only the `toEqual` at `:75-95` gains `feeStatus: null, feeAmount: null` (the Reservation body grows, P-7), in the Step 0 lock commit with trailer `Approved-by: Field (e2e-change)` (Field, in session, 2026-12-12). No schema, migration or permission change. `design.md` *Slices* / *Code map* rows are the executor-allowed edit.
- **Pre-decided** (Source: Field, in session, 2026-12-12 — E⑥ triage answers, and this brief's Ready OK, unless stated):
  - **P-1 Routes** (`/api`, `PermissionsGuard`): `reservation:write` — `POST /reservations/:id/deposit/qr` · `…/deposit/slip` · `…/deposit/record`. `event:manage` — `POST /reservations/:id/fee/qr` · `…/fee/slip` · `…/fee/record` · `…/deposit/refund` · `…/deposit/forfeit` · `…/fee/refund` · `…/fee/forfeit` (design P2). Unknown reservation or no row of that kind → 404 `NOT_FOUND`. Deposit routes work on both scopes: staff may take a whole bar's deposit; only the fee is owner-only (Field, 2026-12-12).
  - **P-2 QR** (no expiry; rebuilt every call — Field, 2026-12-12). One `@Transactional()`: lock the reservation row → booking `booked` / `arrived` else `not_pending` → lock the payment row → `pending` else `INVALID_STATE_TRANSITION` → `IPromptPayQr.payloadFor(amount)` (venue `FOR SHARE` last, via `lockedPaymentAccount()`; returns the payload string; throws 409 `PAYMENT_MODE_UNAVAILABLE` in gateway mode and 409 `PROMPTPAY_NOT_SET` without PromptPay, as `payment.service.ts:247-252`) → save `qr_payload` only when it differs from the stored one. The payload is deterministic, so the same PromptPay gives the same payload; after the owner changes PromptPay the next call returns the new one. A screenshot the guest saved earlier is not covered (owner handles it by hand). Response `{ qrPayload, amount, kind }`.
  - **P-3 Slip** (mirror `PaymentService.verifySlip`). Outside any transaction: load the row (pending, booking open) → `SlipVerifier.verify(slip, { expectedAmount: amount })` → provider rejection → 422 / 409 / 503 as bills (`providerRejection`) + `REJECT` audit row. Inside one `@Transactional()`: lock the reservation row (`FOR UPDATE`) → booking `booked` / `arrived` else `not_pending` → lock the payment row → still `pending` else `INVALID_STATE_TRANSITION` → receiver `not_matched` / `unknown` → 422 → `amount(slip) < amount` (satang, `toSatang`) → 422 `SLIP_AMOUNT_SHORT` → `ISlipLedger.spend({ transRef, ownerType: 'reservation_payment', ownerId })` → row `paid`, `slip_trans_ref`, `confirmed_via 'slip_verify'`, `paid_at`, `method 'promptpay'`, and one `audit_log` row (`UPDATE`, `changed_fields` `status` pending→paid, `transRef`, `slipAmount`) in the same transaction. A slip above `amount` is accepted; the difference is visible only in that row (the owner settles it by hand). A `SLIP_*` rejection from inside the transaction is audited in a separate transaction (as `recordRejection`, `payment.service.ts:136-140`); after a **verified** slip, an in-transaction `RESERVATION_NOT_OPEN` or `INVALID_STATE_TRANSITION` (cancelled meanwhile, or recorded by hand) also writes a `REJECT` row with `reason`, `transRef`, `amount` — real money arrived and must leave a trace. Lock order for every E⑥ write: reservation row → `reservation_payment` row → (`used_slip` | venue `FOR SHARE`); no night lock, no overlap check. E⑦ checkout must lock the reservation row before the `reservation_payment` row. `ReservationSlipService.verify` itself is not `@Transactional` (TX-3). Body = the bill's slip body (`{ payload }` or `{ image }`).
  - **P-4 Record** (Field: โอน or เงินสด + note). Body `{ method: 'promptpay' | 'cash', note?: string ≤ 500 }`; same locks and states as P-3; `method` as sent, `confirmed_via` = `'manual'` (promptpay) / `'cash'`, `paid_at`; no slip ref, no ledger row. The note goes to an `audit_log` row (`entity 'reservation_payment'`, action `UPDATE`, `changed_fields` `{ status: {from:'pending', to:'paid'}, method: {…}, note: {from:null, to:note} }`) — the table has no column for it.
  - **P-5 Refund / forfeit** (Field: only after cancel; `cancelled` only — a no-show is a cancel, `released` is never set). Booking `cancelled` else 409 `not_pending`; row `paid` else 409 `INVALID_STATE_TRANSITION`. Refund body `{ method: 'transfer' | 'cash', note: 1–500 }` → `refunded` — always the full `amount` (no partial refund; `payment_refund` is E⑦ checkout only). The refund method is **not** stored in `reservation_payment.method` (that column keeps how the money came in, `CHECK IN ('promptpay','cash')`); it goes only to the audit row as `changed_fields.refundMethod`; forfeit body `{ note?: ≤ 500 }` → `forfeited`; both set `resolved_by` = the session's staff user id (CLS `userId`, as `AuditLogService` reads it; never from the body), `resolved_note`; one `audit_log` row (action `UPDATE`, `changed_fields` status + note, and `refundMethod` for a refund). No money leaves the system here — the owner transfers or hands cash themselves. Locks: reservation row → payment row.
  - **P-6 Cross-module.** `PaymentModule` exports `SlipVerifier` and `ISlipLedger`; `EventsModule` imports `PaymentModule` (plain import — `CustomerModule` already imports `PaymentModule` the same way). The QR goes through `IPromptPayQr` (events port) + adapter calling `VenueSettingsService.lockedPaymentAccount()` / `promptPayPayload` — no events code imports `payment/application/*` directly except through the adapter. The slip error mapping (`providerRejection`, the rejection-code set `SLIP_WRONG_RECEIVER`, `SLIP_RECEIVER_UNCLEAR`, `SLIP_AMOUNT_SHORT`, `SLIP_ALREADY_USED`) is copied into `modules/events/application/reservation-slip-errors.ts` (same codes and messages as `present-payment.ts:100-108`); `SlipCheck` / `SlipVerifyResult` come from `payment/domain/ports/slip-verifier.port.ts`; the slip body is `VerifySlipSchema` (`contracts/schemas/payments.ts:88`); `toSatang` comes from `common/money`.
  - **P-7 Reads.** Reservation reads LEFT JOIN the `fee` row too: `feeStatus`, `feeAmount` (null without one). Slip / record / refund responses return `ReservationPaymentView { id, kind, amount, method, status, confirmedVia, paidAt, resolvedNote }`.
  - **P-8 Audit actions.** `audit_action` is an enum `CREATE | UPDATE | REJECT` (`schema.sql:33`, contracts `enums.ts:100`) — no new value: record / refund / forfeit write `UPDATE` rows whose `changed_fields` say what happened; slip rejections write `REJECT` as bills do. No schema change.
  - **P-9 Logs.** `reservation_payment.paid id kind via` · `…refunded` / `…forfeited` — ids and kind only, never phone, name or slip payload.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent on `main` @ 10bca34; every row closed in Rev 1.
| Step | Touches | Needs → exists? | Would block / guess → resolved by |
|---|---|---|---|
| 0 | spec + baseline | `payment-slip.e2e-spec.ts:18-33`, `:208-262` helpers ✓ · `promptPayPayload` `promptpay-payload.ts:7` ✓ | locked `reservations.e2e-spec.ts:75` `toEqual` → §9 e2e-change (Field) · shared scripted verifier, nights → §6 notes |
| 1 | contracts | `VerifySlipSchema` `payments.ts:88`, `MoneySchema` ✓ | names → P-6 |
| 2 | exports, QR port, payment repo, fee join | `payment.module.ts:45` exports 3 services only → P-6 export · entity maps few columns → code map | spec fixtures → code map |
| 3 | QR / record / refund / forfeit | `lockedPaymentAccount` needs a tx → P-2 | refund method vs column CHECK → P-5 audit only |
| 4 | slip | ledger `spend` ✓ · `toSatang` ✓ | `providerRejection` in `payment/application` → copied (P-6) |
| 5 | OpenAPI | script controller list + stubs ✓ | — |
| 6–7 | gates, run proof, docs | scripts ✓ · `demo-login` ✓ | `kill` on a free port → §7 |

**BR-10 risk:** SEC-4 stale QR → rebuilt every call (Field) · refund method never in the `method` column · overpay recorded in the success audit row · SEC-1 staff deposit on a whole bar allowed, fee owner-only (Field) · TX-1/TX-5 races: slip × slip, slip × record, record × record, refund × refund, two refs on one deposit · TX-2 lock order reservation → payment row → ledger / venue · TX-3 rejection audits in a separate tx · late verified slips leave a `REJECT` trace · `resolved_by` from the session · `AuditLogService` provided · no module cycle (only `AppModule` imports `EventsModule`).

Whole-brief checks: A gates ✓ · B depends-on merged; nothing else in flight on `modules/events` / `modules/payment` ✓ · D run proof feasible (EasySlip narrowed, as BRIEF-089) ✓ · E Read list ✓.

`Reviewed: subagent · standard · BR gaps 10 closed · 2026-12-12` · `BR-10 risk: subagent · strongest · 10 closed`

**Builder's choice**
| Item | Bound |
|---|---|
| File split, helper and SQL constant names inside `modules/events/` | code-map folders; one class per file; NEST-71 |
| Unit-test fakes | the `.spec.ts` files |
| e2e helper names | the new spec; behaviour exactly §6 |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | e2e baseline on the untouched worktree; write the spec from §6 → red → lock commit (spec only) | baseline + red output in the handoff |
| 1 | Contracts (bodies, view, fee fields) + build | contracts gates green |
| 2 | `PaymentModule` exports; `IPromptPayQr` port + adapter; payment repository lock / save methods; fee join (P-7) | AC 11 green; BRIEF-089 / 103 e2e green |
| 3 | QR + record + refund / forfeit (`ReservationPaymentService`) + routes | AC 1, 2, 7, 8 (QR / record), 9, 10, 12 (record) green |
| 4 | Slip (`ReservationSlipService`) + routes | AC 3–6, 8 (slip), 12 (slip) green |
| 5 | OpenAPI export + regenerate | `openapi:check` green |
| 6 | All §5 gates + §7 run proof | all green, outputs recorded |
| 7 | design *Slices* E⑥ + *Code map* rows; handoff with *Callers affected* (`PaymentModule` exports, reservation reads, ledger) | handoff written |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). E⑥ triage answered by Field in session: refund / forfeit only after cancel · QR without expiry · record = โอน or เงินสด + note · pay only while booked or arrived. Number 105 (102, 104 taken). |
| 1 | 2026-12-12 | Dry Run: BR walk (1 blocker + 9) and BR-10 (10) closed. Field: QR rebuilt every call · fee fields in Reservation with a one-line e2e-change in `reservations.e2e-spec.ts:75` · staff may take a whole bar's deposit · refund / forfeit on `cancelled` only. |
| 1 | 2026-12-12 | Ready — Field, in session (03:51, "ready agy as executor"); Implementer → Antigravity. |
