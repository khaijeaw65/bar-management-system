# BRIEF-109 — Checkout takes the booking deposit off the bill, and the event night report (events slices E⑦ + E⑧)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) · [design](../features/events-reservations/design.md) *Slices* E⑦, E⑧ · [DR-039](../decisions/DR-039-reservation-deposit.md) · [DR-053](../decisions/DR-053-deposit-part-held-until-rest-paid.md) |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | BRIEF-105 (E⑥) — merged (`8d60034`) · BRIEF-093 (E①) — merged · **Unblocks** W7 (POS checkout with a deposit), W8 (event report screen) |
| **Sections on** | `e2e` `runproof` `guard` |
| **UI** | none |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | money (hard: E⑦ — the deposit becomes a payment part, remainder refund, paired completion of two parts) · E⑧ none (read-only report) — **owner-accepted oversize** (Field, in session, 2026-12-12: "make it big brief", one overnight run) |

## 1. Goal
When a guest who paid a booking deposit checks out, the POS takes the deposit off the bill: a deposit at least the bill pays it in full and the cashier records the change returned to the guest; a smaller deposit leaves the rest to pay by QR or cash, and the deposit counts only when the rest is paid (DR-053). The owner opens an event and sees takings in the event window against the average of the last 4 normal same weekdays, minus the performer fee. Requirements: R2, R10, R15; PS2, PS8 (report part); I-2; DR-039 step 4 as amended by DR-053.

## 2. Scope
**In:** checkout with a deposit on `POST /api/visits/:visitId/payments` (P-2…P-4); the paired cancel / expire / mark-paid / slip paths (P-3); `deposit` on the staff visit detail (P-1); guest phone refusal (P-5); `payment_refund` rows; `GET /api/events/:id/report` (P-7).
**Out:** screens → W7, W8 · P&L of performer fees / forfeits → expenses F③ · shift cash close treatment of a cash deposit applied on a later night → `shift-cash-close` spec (outside the checklist note) · ticket revenue in the report (ticketing not built) · `reservation_payment` module ownership (option B) → `docs/BACKLOG.md` (Field, 2026-12-12) · refunding a `paid` deposit of an arrived booking whose visit closes without checkout, and a deposit paid after a full-bill checkout (AC 16 pins today's behaviour) → BACKLOG.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Staff `GET /api/visits/:id` for the visit of an arrived booking with a `paid` deposit 600.00 · after checkout applied it · a walk-in visit · an arrived booking whose deposit is `pending` | `deposit: { reservationPaymentId, amount: '600.00', status: 'paid' }` · `status: 'applied'` · `deposit: null` · `deposit: null` |
| 2 | Checkout `{method:'cash', mode:'merge', refund:{method:'cash', note:'ทอนเงินสด', amount:'150.00'}}` — bill 450.00, deposit 600.00 | 201 attempt with 1 part: `amount '450.00'`, `status 'completed'`, `method` / `confirmed_via` copied from the deposit, `paid_at` set, `payment.reservation_payment_id` = deposit, `slip_trans_ref` null; `payment_order` links every uncovered order; one `payment_refund` (`amount '150.00'`, `method 'cash'`, `note`, `created_by` = staff); deposit `applied`; one `UPDATE` audit row on `reservation_payment` (`status paid→applied`, `paymentId`, `refundAmount '150.00'`); bill `remaining '0.00'`, `locked false` |
| 3 | As AC 2 without `refund` · with `refund.amount '200.00'` (screen older than the bill) · bill exactly 600.00 without `refund` · `{method:'promptpay'}`, bill 450.00, deposit 600.00, venue PromptPay unset | 400 `VALIDATION_ERROR` · 409 `BILL_CHANGED` — both write nothing, deposit `paid` · 201, one completed part 600.00, no `payment_refund` · 201, part `method` = the deposit's (no QR made, PromptPay not checked) |
| 4 | Checkout `{method:'promptpay'}` — bill 2450.00, deposit 600.00 recorded as promptpay | 201 attempt, `partCount 2`: part 1 `600.00` `pending`, `method` = the deposit's, `confirmed_via` null, `reservation_payment_id` set, `qr_payload` / `expires_at` null · part 2 `1850.00` `pending` with the QR payload for 1850.00 and `expires_at`; deposit still `paid`; bill `locked true` |
| 5 | Part 2 of AC 4 completes — slip verify `verified('1850.00')` · on another visit: `mark-paid {via:'manual', reason:'direct_transfer'}` · on another: checkout `{method:'cash'}` (rest paid at once) | part 2 `completed`, part 1 `completed` (`confirmed_via` from the deposit, `paid_at` set), deposit `applied` + audit row (no `refundAmount`); bill `remaining '0.00'` |
| 6 | Part 2 of AC 4 — staff cancel · QR expiry (expire job run) | part 2 `cancelled` `staff_cancel` / `expired`; part 1 `cancelled` with the same reason; deposit `paid`; bill `remaining '2450.00'`, `locked false`; a new checkout applies the deposit again (AC 4 shape, new `attempt_id`) |
| 7 | Staff cancel / mark-paid / verify-slip on part 1 · the guest's "แจ้งโอนแล้ว" (`notifyTransfer`) on part 1 | 409 `INVALID_STATE_TRANSITION`, nothing changes; the slip verifier is called 0 times · 409 `INVALID_STATE_TRANSITION`, no staff bell |
| 8 | Checkout with `reservationPaymentId` of a deposit already `applied` (stale POS) · with no `reservationPaymentId` while a `paid` deposit exists | 409 `DEPOSIT_ALREADY_APPLIED` · the deposit is applied anyway (AC 2 / AC 4 shape) |
| 9 | The guest phone `POST /api/customer/payments` on a visit with a `paid` deposit · on a walk-in · guest `GET` of an AC 4 visit · staff close of an AC 4 visit | 409 `DEPOSIT_NEEDS_CASHIER`, nothing written · 201 as today · shows part 2 (1850.00 with its QR), never part 1 · 409 `PAYMENT_IN_FLIGHT` whose `details` is the whole attempt (both parts) |
| 10 | Races, each pair 3× on fresh visits — two checkouts at once on a deposit visit (bill ≤ deposit) · slip verify × staff cancel on part 2 · mark-paid × expiry on part 2 · cancel on part 1 × expiry on part 2 | sorted `[201, 409 NOTHING_TO_PAY]`, one `payment_refund`, deposit `applied` once · either both parts `completed` + deposit `applied`, or both `cancelled` + deposit `paid` — never a mix · same · part 1 cancel 409; both parts `cancelled` `expired`, deposit `paid` |
| 11 | `GET /api/payments/today` and `GET /api/reports/summary` on the AC 2 night | the 450.00 part counts once as a completed payment, in the total of the deposit's method (`cashTotal` / `cash_amount` for a cash deposit — taken tonight even if the deposit was taken another day; pinned on purpose); the `reservation_payment` row and the refund add nothing (I-2) |
| 12 | Owner `GET /api/events/:id/report` — a published event Fri 21:00–02:00 that has ended; Fridays −1…−5 have payments, Friday −3 has another published event · a second event whose night took less than the baseline | 200: `revenue` = completed payments with `paid_at` in the window; `baseline.weeks` = 5 rows newest first (−3 `skipped: 'event'`), `weeksUsed 4`, `average` = mean of the 4; `performerFee`; `vsBaseline` = revenue − average; `vsBaselinePercent` one decimal; `netAfterPerformer` = revenue − average − fee; `openBills 0`, `final true` · negative `vsBaseline` / `vsBaselinePercent` / `netAfterPerformer` (e.g. `'-1200.00'`, `'-4.1'`) |
| 13 | Report with only 2 usable weeks (earliest completed payment between the −3 and −2 moved starts) · with none · a live visit opened in the window · an `abandoned` visit and a visit opened 3 days before the event still open | `weeksUsed 2`, older rows `skipped: 'before_first_sale'` · `average`, `vsBaseline`, `vsBaselinePercent`, `netAfterPerformer` null · `openBills 1`, `final false` · not counted |
| 14 | Report on a draft · a cancelled event · a published event not started · unknown id · Staff | 409 `EVENT_REPORT_UNAVAILABLE` `reason 'draft'` · `'cancelled'` · `'not_started'` · 404 · 403 |
| 15 | Checkout replayed with the same Idempotency-Key and body (AC 2 body) · same key, different `refund.note` | same `attemptId`, still 1 `payment_refund` and 1 audit row · today's key-reuse error (`IDEMPOTENCY_KEY_REUSED`) |
| 16 | Accepted risk, pinned (Field, 2026-12-12): checkout on an arrived booking whose deposit is still `pending` · then staff `POST …/deposit/record` on it | 201, the full bill charged, deposit untouched · 200 `paid` (the double payment stays possible; BACKLOG) |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/payments.ts` (+ test) | `CreatePaymentSchema` gains optional `refund`, `reservationPaymentId` (P-1) |
| `app/packages/contracts/src/schemas/visits.ts` (+ test) | `VisitDepositSchema`; `VisitDetailSchema.deposit` (P-1) |
| `app/packages/contracts/src/schemas/errors.ts` | `DEPOSIT_ALREADY_APPLIED`, `DEPOSIT_NEEDS_CASHIER`, `EVENT_REPORT_UNAVAILABLE` |
| `app/packages/contracts/src/schemas/events.ts` (+ test) | `EventReportSchema`, `EventReportUnavailableDataSchema` (P-7) |
| `app/backend/src/modules/payment/domain/ports/visit-deposit.port.ts` (new) | `abstract class IVisitDeposit` (P-4) |
| `app/backend/src/modules/payment/infrastructure/persistence/visit-deposit.typeorm-adapter.ts` (new) | SQL on `reservation_payment` / `reservation` (P-4) |
| `app/backend/src/modules/payment/application/deposit-checkout.ts` (new, + spec) | building the deposit part(s), refund row, apply / release on pairing (P-2, P-3) |
| `app/backend/src/modules/payment/application/payment.service.ts` (+ spec) | checkout branch, paired cancel / expire / mark-paid / slip, part-1 guard, guest refusal |
| `app/backend/src/modules/payment/application/bill.service.ts` · `payment.types.ts` | `BillSnapshot.deposit` |
| `app/backend/src/modules/payment/domain/payment.types.ts` · `ports/payment.repository.port.ts` · `infrastructure/persistence/payment.typeorm-repository.ts` · `payment.entity.ts` | map `reservation_payment_id` on the entity (today unmapped — `insert` would drop it) and records; `lockAttemptParts(attemptId)`; `listAttempt(attemptId)`; `insertRefund` (`created_by` from `ClsService` key `'userId'`); `findPendingByVisit` prefers the non-deposit part |
| `app/backend/src/modules/payment/infrastructure/http/payments.controller.ts` · `payments.types.ts` | pass `refund` / `reservationPaymentId` (`CreatePaymentHttp`, `NewPaymentHttp`); request hash includes them |
| `app/backend/src/modules/payment/application/payment-guard.ts` | `PAYMENT_IN_FLIGHT` details = the whole pending attempt |
| `app/backend/src/modules/customer/application/customer-payment.service.ts` | `notifyTransfer` refuses part 1; `get` shows part 2 (via `findPendingByVisit`) |
| `app/backend/src/modules/payment/payment.module.ts` | providers for the port + adapter + `DepositCheckout` |
| `app/backend/src/modules/venue/infrastructure/http/visits.controller.ts` | `deposit` in the visit detail |
| `app/backend/src/modules/events/application/event-report.service.ts` (new, + spec) · `domain/ports/event-report.queries.port.ts` (new) · `infrastructure/persistence/event-report.typeorm-queries.ts` (new) | the report (P-7) |
| `app/backend/src/modules/events/application/event-report-math.ts` (new, + spec) | satang mean half-up, percent half away from zero (P-7) |
| `app/backend/src/modules/events/infrastructure/http/events.controller.ts` · `events.module.ts` | `GET /events/:id/report` |
| `app/frontend/src/app/pos/tables/_components/session.fixture.ts` · `app/frontend/src/mocks/handlers.ts` | `deposit: null` in visit-detail fixtures (required key) — nothing else |
| `app/backend/scripts/create-openapi-document.ts` · `docs/api/openapi.json` | stub `{ provide: EventReportService, useValue: {} }` + its dist import; regenerate, commit, then check |
| `app/backend/test/checkout-deposit.e2e-spec.ts` (new) | AC 1–11 |
| `app/backend/test/event-report.e2e-spec.ts` (new) | AC 12–14 |
| `docs/features/events-reservations/design.md` | last step: *Slices* E⑦ E⑧ + *Code map* rows only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/events-reservations/requirements.md` | Flow 10, 12 · R2 R10 R15 | outcomes |
| `docs/features/events-reservations/design.md` | *Decisions* rows deposit-at-checkout + report baseline · *Flow* step 12 · P1 `reservation_payment`, `payment` + `payment_refund` · P2 Events `GET /events/:id/report` · P3 · *Contract additions* PS2, PS8 · *Rules* bullet 2 · *Invariant enforcement* I-2 | contract |
| `docs/features/events-reservations/ui.md` | *Action table* rows "Checkout with deposit", "Event report" · *Copy* (checkout + report lines) | errors and figures |
| `docs/decisions/DR-039-reservation-deposit.md` · `DR-053-deposit-part-held-until-rest-paid.md` | DR-039 Option A step 4 · DR-053 whole | the money rule (DR-053 wins where they differ) |
| `app/backend/src/modules/payment/application/payment.service.ts` | `insertAttempt`, `draft`, `cancelPending`, `completePending`, `completeFromSlip`, `expirePending`, `rejectPending`, `emitChanged` | where the pairing goes |
| `app/backend/src/modules/payment/infrastructure/persistence/payment.typeorm-repository.ts` · `slip-ledger.typeorm-repository.ts` | `COVERED_ORDERS`, `insert`, `lockById` · the raw-SQL pattern | bill semantics; adapter pattern |
| `app/backend/src/modules/reports/infrastructure/persistence/reports.sql.ts` | revenue definition (`:11`) | report revenue matches |
| `docs/rules/backend.md` | NEST-02 · NEST-18 · NEST-50 · NEST-55 · NEST-56 · NEST-71 | rules |
| `app/backend/src/modules/events/application/reservation-payment.service.ts` · `reservation-slip-completer.ts` | lock order (reservation → `reservation_payment` → venue / `used_slip`) | checkout must never lock back across it |
| `docs/rules/audit.md` | §3 SEC-1…SEC-5 · TX-1…TX-6 | flag checklists |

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
docker rm -f redis109 2>/dev/null; docker run -d --rm --name redis109 -p 6399:6379 redis:7-alpine
REDIS_URL=redis://127.0.0.1:6399 PGDATABASE_TEST=bar_test_brief109 pnpm --filter @bar/backend test:e2e
docker stop redis109
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend typecheck
pnpm --filter @bar/mobile typecheck
```
Record an e2e baseline on the untouched worktree **before** Step 0. Run e2e alone (no other gate in parallel — BRIEF-105 overlap flake).

## 6. Acceptance test plan  *(e2e)*
Executor writes both specs at Step 0, runs them red, commits **test files only** as `test(BRIEF-109): acceptance (red)`. `checkout-deposit.e2e-spec.ts` setup:
- Copy (not import — it is local) `ScriptedSlipVerifier` with `queue` and `verified()` from `test/reservation-payments.e2e-spec.ts:35-55`; override pattern `:74-79`; always-pass `ITurnstileVerifier`; Owner + Staff sessions; `seedVenue` + `seedMenu` + PromptPay `0812345678`.
- Booking → arrive: `bookedSeatWithDeposit(day, amount, label)` (`reservation-payments.e2e-spec.ts:761-767`) → `…/deposit/record {method:'cash'}` (`confirmed_via 'cash'`) or `{method:'promptpay'}` (`'manual'`) → `POST /api/reservations/:id/arrive {tableSeatId}` (`:667`).
- Bill amounts: order with `placeBeer` and set the line to the wanted total with `priceAt(orderId, amount)` (`test/payment.e2e-spec.ts:~352`, `:370`) — one bare line, no modifiers.
- Expiry: `UPDATE payment SET expires_at = now() - interval '1 second'`, remove the BullMQ job, call `PaymentService.expire(id)` (`payment.e2e-spec.ts:~311-321`, queue helper `:338`).
- Guest: `startGuest(app, qr)` / `asGuest(app, 'post', '/payments', cookie)` (`test/customer-fixtures.ts:33-47`) with the arrived seat's QR so the guest joins the live visit — no existing test does this; confirm it at Step 0.
- Races: `Promise.all` + sorted statuses (`payment.e2e-spec.ts:~140-192`).
`event-report.e2e-spec.ts` mirrors `test/reports.e2e-spec.ts` (`bkk()` `:17-19`, `Clock` override `:31-33`, row inserts `:252-300`): inserts `visit` / `payment` rows at fixed Bangkok times; events via `POST /api/events` (past dates are accepted) + publish.
| AC | Given | When | Then |
|---|---|---|---|
| 1 | arrived booking, deposit recorded cash 600.00 · same after AC 2 checkout · walk-in · arrived booking with a `pending` deposit | `GET /api/visits/:id` | AC 1 values |
| 2 | arrived booking, deposit 600.00 cash, orders 450.00 | checkout cash + `refund {cash,'ทอนเงินสด','150.00'}` | AC 2 rows (`payment`, `payment_order`, `payment_refund`, `reservation_payment`, `audit_log`) |
| 3 | as AC 2 · as AC 2 · orders exactly 600.00 · as AC 2 + `UPDATE venue SET promptpay_id = NULL` | without `refund` · `refund.amount '200.00'` · without `refund` · promptpay with refund 150.00 | AC 3, row counts checked |
| 4 | deposit 600.00 promptpay-recorded, orders 2450.00 | checkout promptpay | AC 4 parts; `qr_payload` of part 2 = `promptPayPayload('0812345678','mobile','1850.00')` |
| 5 | three AC 4 visits | slip `verified('1850.00','matched','CO-1')` on part 2 · mark-paid part 2 · checkout cash on a third (orders 2450.00, deposit 600.00) | AC 5 rows; `used_slip` (`CO-1`, `payment`, part 2 id) |
| 6 | two AC 4 visits | `POST /api/payments/:part2/cancel` · expire part 2 | AC 6 rows; then checkout again → AC 4 shape, new `attempt_id` |
| 7 | AC 4 visit (+ a guest on it) | cancel / mark-paid / verify-slip on part 1 · guest notify-transfer on part 1 | 409 ×4; rows unchanged; scripted verifier call count 0 |
| 8 | visit after AC 2 checkout + a new order · visit with a paid deposit | checkout with the old `reservationPaymentId` · checkout without it | 409 `DEPOSIT_ALREADY_APPLIED` · applied |
| 9 | guest on a deposit visit · on a walk-in · guest on an AC 4 visit · AC 4 visit | guest create · guest create · guest `GET /api/customer/payments` · `POST /api/visits/:id/close` | AC 9 |
| 10 | deposit visits as stated | `Promise.all` pairs of AC 10 | AC 10; repeat each pair 3× on fresh visits |
| 11 | AC 2 night | today + summary | AC 11; totals equal the sum of completed `payment` rows by method |
| 12–14 | `event-report.e2e-spec.ts` fixtures as stated | `GET /api/events/:id/report` | AC 12–14 values; amounts as strings to 2 dp, percent to 1 dp |
| 15 | AC 2 setup | the AC 15 replays | AC 15 |
| 16 | arrived booking, `pending` deposit, orders 450.00 | checkout cash · then deposit record | AC 16 |

Cases already true before the build: AC 9 second half (walk-in guest payment) — kept as a guard.

## 7. Run proof  *(runproof)*
Own DB `bar_brief109`, port 3109, always-pass Turnstile:
```bash
docker compose -f infra/docker-compose.yml up -d postgres redis
PGPASSWORD=bar psql -h localhost -U bar -d postgres -c 'CREATE DATABASE bar_brief109'
(cd app/backend && PGDATABASE=bar_brief109 pnpm migration:run && PGDATABASE=bar_brief109 pnpm seed:venue && PGDATABASE=bar_brief109 pnpm seed:menu)
PGPASSWORD=bar psql -h localhost -U bar -d bar_brief109 -c "UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'"
cd app/backend && PGDATABASE=bar_brief109 PORT=3109 TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA node --env-file=.env dist/main.js > /tmp/api109.log 2>&1 &
echo $! > /tmp/api109.pid; cd -
sleep 15
curl -s localhost:3109/api/health
curl -s -c /tmp/j109 -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3109/api/auth/demo-login
```
Every later call: `-b /tmp/j109 -H 'content-type: application/json'`. The public request, confirm, record and arrive bodies are the ones in `test/reservation-payments.e2e-spec.ts:731-767` (Turnstile token any string, an `X-Forwarded-For` value). Steps:
1. Public seat request (today, now + 1 h, 4 people) → confirm with deposit `600.00` → `…/deposit/record {"method":"cash"}` → `…/arrive {tableSeatId}`.
2. One order of 6 × ช้างดราฟต์ (seed price 120.00 → ฿720) → `GET /api/visits/:id` shows `deposit` `paid`.
3. Checkout `{"method":"cash","mode":"merge"}` → 201, 2 parts both `completed` → `psql`: `select part_no, amount, status, reservation_payment_id is not null from payment` · `select status from reservation_payment`.
4. Second booking, deposit 600.00, order 3 × ช้างดราฟต์ (฿360) → checkout with `refund {"method":"cash","note":"ทอน","amount":"240.00"}` → `select amount, method, note from payment_refund`.
5. Report: `POST /api/events` (start 5 h ago, end 1 h ago, performer fee 1000.00) + publish → `GET /api/events/:id/report` → 200 body recorded.
6. `kill $(cat /tmp/api109.pid)`; port 3109 free.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:** none. No schema, migration or permission change (`payment.reservation_payment_id`, `payment_refund` exist since BRIEF-093). `design.md` *Slices* / *Code map* rows are the executor-allowed edit. No locked e2e is edited — if one asserts the visit detail or the create-payment body strictly and breaks, stop and raise a DR.
- **Pre-decided** (Source: Field, in session, 2026-12-12 — BRIEF-109 triage answers and DR-053, unless stated):
  - **P-1 Contracts.** `CreatePaymentSchema` + `refund?: { method: 'transfer' | 'cash', note: string trimmed 1–500, amount: Money }` + `reservationPaymentId?: Uuid`. `VisitDepositSchema = { reservationPaymentId: Uuid, amount: Money, status: 'paid' | 'applied' }`; `VisitDetailSchema.deposit: VisitDepositSchema.nullable()` (required key; the two frontend fixtures get `deposit: null`) — the `kind 'deposit'` row of the booking whose `reservation.visit_id` = this visit, only when `paid` or `applied` and amount > 0. `BillSchema` and `PaymentSchema` unchanged (the guest payment e2e asserts `bill` strictly). Error codes appended: `DEPOSIT_ALREADY_APPLIED` (409), `DEPOSIT_NEEDS_CASHIER` (409, copy "มีมัดจำ — เรียกพนักงานเพื่อชำระ"), `BILL_CHANGED` (409, copy "ยอดเปลี่ยนแล้ว — โหลดบิลใหม่"; Field, 2026-12-12), `EVENT_REPORT_UNAVAILABLE` (409, `data.reason: 'draft' | 'cancelled' | 'not_started'`). Report: `vsBaseline`, `netAfterPerformer` use `SignedMoneySchema` (`schemas/stock.ts:399` — move it to `common.ts` and re-export from `stock.ts` if the import would cross schema files awkwardly; builder's choice); `vsBaselinePercent` a string `^-?\d+\.\d$`; the rest `MoneySchema`.
  - **P-2 Checkout** (`POST /visits/:visitId/payments`, `payments:create`, Idempotency-Key as today; the request hash adds `refund` and `reservationPaymentId` — `requestHash` drops `undefined`, so old hashes stay stable). One `@Transactional()` in this order: `visits.lockLive` → `rejectPending` (`PAYMENT_IN_FLIGHT`, `details` = the whole pending attempt built with `groupAttempts` from `listAttempt`; `PaymentGuard` uses the same shape) → bill snapshot → `rejectEmpty` (`NOTHING_TO_PAY`) → `IVisitDeposit.lockForVisit(visitId)` → more than one deposit row for the visit → 409 `CONFLICT` → if `reservationPaymentId` was sent and it is not this visit's `paid` deposit → 409 `DEPOSIT_ALREADY_APPLIED` → a `paid` deposit with amount > 0 and `guestSessionId` set → 409 `DEPOSIT_NEEDS_CASHIER` → no `paid` deposit with amount > 0: today's path unchanged. `D` and its status come **only** from the locked row; `BillSnapshot.deposit` is display only. With deposit `D` and remaining `R` (satang compare):
    - `D ≥ R`: one part, `amount R`, `status 'completed'`, `method` / `confirmed_via` = the deposit's, `paid_at` now, `reservation_payment_id`, `slip_trans_ref` null (the slip already sits in `used_slip` for the deposit — never copied), links all uncovered orders. `D > R` → `refund` required else 400 `VALIDATION_ERROR` ("ระบุวิธีคืนเงินและหมายเหตุ"); `refund.amount` ≠ `D − R` → 409 `BILL_CHANGED`, nothing written; insert `payment_refund (payment_id = that part, amount D − R, method, note, created_by = CLS 'userId')`. `D = R` → `refund` ignored. Deposit `paid → applied`. `rejectMode` / PromptPay checks are skipped (no QR made).
    - `D < R`: DR-053 step 1 — part 1 deposit part `pending`, `method` = the deposit's, `confirmed_via` null, `amount D`, `reservation_payment_id`, no QR, no `expires_at`; part 2 `R − D` by the request method exactly as `draft()` builds a part today (`rejectMode`, QR, expiry, or cash `completed` at once). Both link all uncovered orders; `part_count 2`, `part_no` 1 / 2. Cash rest → part 1 completes in the same transaction (P-3 step 3). `refund` ignored.
    - `create` returns every part of the attempt (`toAttempt(parts)`), schedules expiry for the pending non-deposit part only, emits `payment.status_changed` for every part.
    - Audit: deposit `applied` → `audit_log` `entity 'reservation_payment'`, action `UPDATE`, `changed_fields { status: {from:'paid', to:'applied'}, paymentId: {from:null, to:<deposit part id>}, refundAmount: {from:null, to:'150.00'} (only when > 0) }`.
  - **P-3 Paired paths** (DR-053). An attempt is *paired* when one of its parts has `reservation_payment_id`. Every part action (staff cancel, guest cancel, mark-paid, verify-slip, expire, guest `notifyTransfer`):
    1. Reads the target **without a lock**; `reservationPaymentId !== null` → 409 `INVALID_STATE_TRANSITION` — for verify-slip this runs **before** `SlipVerifier.verify` (EasySlip never called).
    2. Locks with `lockAttemptParts(attemptId)` — one `SELECT … FROM payment WHERE attempt_id = $1 ORDER BY part_no DESC FOR UPDATE` (part 2, then part 1) — replacing `lockById` for that action; then re-checks the target state and the part-1 rule; then, for a paired attempt, `IVisitDeposit.lockById(depositId)`; then `used_slip` for a slip. Never `lockById` on one part followed by a lock on the other.
    3. Part 2 completes → part 1: `status 'completed'`, `confirmed_via` = the deposit's, `paid_at` now (`method` was set at insert; `apply()` does not write `method`) → `markApplied` + audit row. Deposit not `paid` → 409 `INVALID_STATE_TRANSITION`, nothing written.
    4. Part 2 cancelled (`staff_cancel` / `guest_cancel`) or expired → part 1 `cancelled` with the same `status_reason`; deposit untouched.
    5. `findPendingByVisit` returns the non-deposit part when both are pending (guest view, `PaymentGuard`); `bill.locked` stays "any pending part".
  - **P-4 Wiring — no `forwardRef`** (Field: anti-pattern; option A). `payment/domain/ports/visit-deposit.port.ts`: `abstract class IVisitDeposit { findForVisit(visitId) /* no lock; 'paid' | 'applied', amount > 0 */; lockForVisit(visitId) /* FOR UPDATE OF rp; every deposit row of the visit, any status */; lockById(id); markApplied(id) }` returning `{ id, amount, method, confirmedVia, status }`. Implemented in `payment/infrastructure/persistence/visit-deposit.typeorm-adapter.ts` with raw SQL through `TransactionHost` (the `slip-ledger.typeorm-repository.ts` pattern): `SELECT rp.… FROM reservation_payment rp JOIN reservation r ON r.id = rp.reservation_id WHERE r.visit_id = $1 AND rp.kind = 'deposit' [FOR UPDATE OF rp]`. The adapter locks `reservation_payment` only — never `reservation`; no new code locks `visit` or `payment` after `reservation_payment` (events paths lock reservation → `reservation_payment` → venue / `used_slip`; no cycle). `markApplied` = `UPDATE reservation_payment SET status = 'applied', updated_by = $2 WHERE id = $1 AND status = 'paid'`; row count must be 1, else 409 `INVALID_STATE_TRANSITION` — a WHY comment says this check is the only guard against a double apply (no unique index on `payment.reservation_payment_id`). `updated_by` from `ClsService` `'userId'` (what `AuditLogService` reads, `audit-log.service.ts:31`); `updated_at` by the trigger. This raw `UPDATE` is the approved exception to NEST-50 for `markApplied` only (payments has no entity for an events table; option B, a shared module, is in BACKLOG). `payment_refund` insert is raw SQL in `PaymentRepository.insertRefund` (append-only, no `updated_*`). `EventsModule` and `PaymentModule` imports unchanged.
  - **P-5 Guest phone** (Field): the customer route reaches `PaymentService.create` with `guestSessionId` → `DEPOSIT_NEEDS_CASHIER` when a `paid` deposit exists. The remainder refund at checkout rides on `payments:create` (default Staff / Manager / Owner groups also hold `reservation:write`) — no second permission check (PS2 intent; Field, 2026-12-12).
  - **P-6 Injections.** `PaymentService` has 12 constructor injections today (over NEST-71, pre-existing). It gains exactly one: `DepositCheckout` (≤ 5 injections: `IVisitDeposit`, `PaymentRepository`, `AuditLogService`, `Clock`). All deposit logic lives in `DepositCheckout`; `PaymentService` only calls it. `BillService` gains `IVisitDeposit` for `findForVisit`. (Cowork recommendation, Field Ready OK.)
  - **P-7 Report** (Field: 8 weeks). `GET /api/events/:id/report`, `event:manage`; any `kind` (private included). Unknown → 404 `NOT_FOUND`; `draft` / `cancelled` → 409 `EVENT_REPORT_UNAVAILABLE` with that reason; `published` and `starts_at > Clock.now()` → `not_started` (a running event is reportable, `final false`). Window `[starts_at, ends_at)`. `revenue` = `SUM(payment.amount)` where `status = 'completed'` and `paid_at >= start AND paid_at < end` (`reports.sql.ts:11-17`; deposit parts count on the checkout night; fees, forfeits, tickets do not). Candidates k = 1…8 (one query with `generate_series(1, 8)` or 8 — builder's choice): the window moved back 7·k days (Bangkok has no DST); newest first; stop once 4 are used. `skipped: 'event'` when `e.id <> :id AND e.status = 'published' AND e.starts_at < moved_end AND e.ends_at > moved_start`; `skipped: 'before_first_sale'` when moved start < `MIN(paid_at) WHERE status = 'completed'` (strict), or no completed payment exists; else used with its revenue. `date` = Bangkok **calendar** date of the moved start (`businessDate(d, '00:00')` — an event at 00:30 gets that day). `average` = integer mean in satang, half-up, to 2 dp (null when 0 used). `performerFee` = `event.performer_fee` or `'0.00'`. `vsBaseline` = revenue − average; `vsBaselinePercent` = (revenue − average) × 100 / average on integers, 1 dp, half away from zero (null when average null or 0); `netAfterPerformer` = revenue − average − performerFee. `openBills` = visits with `state IN ('open','active','idle')` and `opened_at >= starts_at − 12 h` and `opened_at < ends_at`; `final` = `Clock.now() >= ends_at` and `openBills = 0`. Shape: `{ eventId, startsAt, endsAt, revenue, performerFee, baseline: { average, weeksUsed, weeks: [{ date, revenue | null, skipped: null | 'event' | 'before_first_sale' }] }, vsBaseline, vsBaselinePercent, netAfterPerformer, openBills, final }`. Math in `event-report-math.ts` (integer satang; `common/money.ts` truncates and has no division). Queries in `events/infrastructure/persistence/event-report.typeorm-queries.ts` (read-only SQL, `public-events.query.ts` pattern).
  - **P-8 Logs.** `payment.deposit_applied paymentId reservationPaymentId refund=<amount|0>` · `payment.deposit_released attemptId` — ids and amounts only.

## 10. Dry Run — walk the build steps (before Ready)
Walked by a fresh subagent on `origin/main` @ `8d60034` (BR-1…BR-9) and a second for BR-10 (money); every row closed in Rev 1.
| Step | Touches | Needs → exists? | Would block / guess → resolved by |
|---|---|---|---|
| 0 | 2 new specs | scripted verifier local `reservation-payments.e2e-spec.ts:35-55` · arrive `:667`, `bookedSeatWithDeposit` `:761-767` · `placeBeer` / `priceAt` `payment.e2e-spec.ts:~352/370` · guest `customer-fixtures.ts:33-47` · `PGDATABASE_TEST` `test-database.ts:12` | wrong menu-insert pointer → §6 names the helpers · Postgres not started → §5 · no strict `toEqual` on visit detail / attempt body (only `customer-payment.e2e-spec.ts:70` on `bill`, unchanged) → no e2e-change · guest on an arrived seat untested → confirm at Step 0 |
| 1 | contracts | `MoneySchema` `common.ts:6` rejects negatives · `SignedMoneySchema` `stock.ts:399` | negative report fields → P-1 · required `deposit` breaks 2 frontend fixtures → code map |
| 2 | port, adapter, repo, entity, bill, visit detail | `payment_refund`, `payment.reservation_payment_id` `EventsCore.ts:243-256` · entity does **not** map the column · CLS `'userId'` `audit-log.service.ts:31` | mapping → code map · `created_by` source → P-4 · find vs lock statuses → P-4 · AC 1 "applied" leg needs Step 3 → step 3 done-when |
| 3 | checkout | `insertAttempt` `payment.service.ts:148-158`, `draft` `:256-275`, `rejectPending` `:234-239` · `requestHash` drops `undefined` | 2-part return / expiry / emits → P-2 · part 1 method → P-2 · D = 0 → P-2 · >1 deposit row → P-2 `CONFLICT` · `http/payments.types.ts` → code map · refund amount (B1) → Field: `refund.amount` + 409 `BILL_CHANGED` |
| 4 | paired paths | `lockById` `payment.typeorm-repository.ts:68-72`; `requirePending` locks the target first `:225-232`; `verifySlip` pre-check `:119-123`; `apply` skips `method` `:128-136` | lock order + part-1 check before EasySlip → P-3 1–2 · `notifyTransfer` on part 1 `customer-payment.service.ts:65-75` → P-3 + AC 7 · E⑥ refund / forfeit vs a held deposit: not reachable — they need a `cancelled` booking (`reservation-payment.service.ts:111-120`) and an arrived booking cannot be cancelled (`reservation.service.ts:118-127`) |
| 5 | report | event columns `event.entity.ts:26-39` · no `GET :id` route clash · `Clock` provided `events.module.ts:97` · `money.ts` truncates | rounding, date, overlap, first-sale boundary, private events, open bills (G7) → P-7 |
| 6 | OpenAPI | `create-openapi-document.ts` stubs every provider | `EventReportService` stub → code map; commit `openapi.json` then check |
| 7 | gates + proof | scripts ✓ · `demo-login` ✓ | PID lost in a subshell, cookies, bodies, ฿720 order → §7 |

**BR-10 risk (money):** SEC-4 refund figure from the server only (B1 → `refund.amount` + `BILL_CHANGED`, Field) · TX-2 lock order parts (part 2 → part 1) → deposit row → `used_slip`, target read unlocked first (G1, G2) · stale deposit from the unlocked bill read never decides (G3) · TX-5 idempotent replay with the new body → AC 15 (G4) · TX-6 callers `PaymentGuard`, `CustomerPaymentService` → code map, AC 9 (G5) · pending deposit at checkout → accepted risk pinned by AC 16 + BACKLOG (Field, G6) · open bills only live visits near the window (G7) · double apply guarded by the 1-row `markApplied` (N4) · D ≥ R skips PromptPay checks → AC 3 (N3) · cash deposit counted in tonight's cash total → AC 11 pins it; shift close is out (N2) · no lock cycle with E⑥ (N5) · `CONFLICT` on two deposit rows for one visit (N6).

Whole-brief checks: A gate scripts ✓ (`package.json:17-34`) · B depends-on merged (`8d60034`); in flight: BRIEF-065 / 090 worktrees, no `modules/payment` / `modules/events` overlap ✓ · D run proof feasible, no external key (EasySlip not called) ✓ · E Read list rows exist ✓.

`Reviewed: subagent · standard · BR gaps 22 closed · 2026-12-12` · `BR-10 risk: subagent · strongest · 15 closed (1 blocker, 7 gaps, 7 notes)`

**Builder's choice**
| Item | Bound |
|---|---|
| File split, helper and SQL constant names | code-map folders; one class per file; NEST-18/19 |
| Unit-test fakes | `.spec.ts` files |
| e2e helper names and fixture amounts | the two new specs; behaviour exactly §6 |

## 11. Build steps (ordered steps · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | e2e baseline on the untouched worktree; write both specs from §6 → red → lock commit (test files only) | baseline + red output in the handoff |
| 1 | Contracts (P-1, P-7 schemas, error codes) + build | contracts gates green |
| 2 | `IVisitDeposit` port + adapter; entity mapping; repository `reservationPaymentId`, `lockAttemptParts`, `listAttempt`, `insertRefund`, `findPendingByVisit`; `BillSnapshot.deposit`; visit detail `deposit`; frontend fixtures | AC 1 legs paid / null green; `payment`, `payment-slip`, `payments-today`, `customer-payment`, `customer-payment-follow-ups`, `venue` e2e green |
| 3 | `DepositCheckout` + checkout branch (P-2, P-5) | AC 1 (applied leg), 2, 3, 4, 8, 9 (create legs), 11, 15, 16 green |
| 4 | Paired paths (P-3), `PaymentGuard` / guest view / `notifyTransfer` | AC 5, 6, 7, 9 (GET + close legs), 10 green |
| 5 | Event report (P-7) + route | AC 12–14 green |
| 6 | OpenAPI stub + export; commit `docs/api/openapi.json` | `openapi:check` green |
| 7 | All §5 gates + §7 run proof | all green, outputs recorded |
| 8 | design *Slices* E⑦ E⑧ + *Code map* rows; handoff with *Callers affected* (`PaymentService` paths, `PaymentGuard` + visit close, `CustomerPaymentService` get / write / notify, `BillService`, visit detail + frontend fixtures, `CreatePaymentSchema`) | handoff written |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork). Field: one big brief E⑦ + E⑧ (oversize) · DR-053 A (hold the deposit part) · no `forwardRef` → payments-owned port + SQL adapter (option B to BACKLOG) · guest phone refused + refund on `payments:create` · report looks back 8 weeks. Number 109 (Field). |
| 1 | 2026-12-12 | Dry Run: BR walk (22) and BR-10 (1 blocker, 7 gaps, 7 notes) closed. Field: refund carries the amount the cashier sees → 409 `BILL_CHANGED` on mismatch · unpaid deposit at checkout = accepted risk, pinned (AC 16) + BACKLOG. ACs 15–16 added. |
| 1 | 2026-12-12 | Ready — Field, in session (05:56, "ready"); Implementer Claude Code. |
