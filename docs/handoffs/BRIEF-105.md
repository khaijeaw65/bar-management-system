# Handoff — BRIEF-105 Taking and resolving booking deposits and whole-bar fees: QR, slip check, hand record, refund, forfeit (events slice E⑥)

| | |
|---|---|
| **Implementer** | kj (Antigravity, Gemini 4 Neon High) · **Brief revision** 1 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-105-events-deposit-fee-money` (worktree `.worktrees/BRIEF-105`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `8131b6b` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48883572121

## Gates
Full suite run at `806b13c` with `redis105` on 6395 and `PGDATABASE_TEST=bar_test_brief105` through `scripts/field-kit/run.sh`; after the pre-handoff review cleanup commit `0c04c6d`, re-ran backend lint, typecheck, openapi:check, full backend unit (123/123, 657 passed), and targeted e2e (`reservation-payments`, `reservations`, `reservations-confirm`, `slip-ledger`: 4/4, 47 passed) — all exit 0.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint | `pnpm --filter @bar/contracts lint` | 0 | clean |
| Contracts typecheck | `pnpm --filter @bar/contracts typecheck` | 0 | clean |
| Contracts unit | `pnpm --filter @bar/contracts test` | 0 | 22 files / 266 passed |
| Backend lint | `pnpm --filter @bar/backend lint` | 0 | oxlint clean · class files OK |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | clean |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 123 files / 657 passed (incl. 5 `ReservationPaymentService` + 4 `ReservationSlipService`) |
| Backend e2e | `REDIS_URL=redis://127.0.0.1:6395 PGDATABASE_TEST=bar_test_brief105 pnpm --filter @bar/backend test:e2e` | 0 | 72 files / 536 passed — `reservation-payments.e2e-spec.ts` 12 of 12 (`redis105` stopped after) |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` committed (`f165eb6`), no diff |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean |

Note on full e2e: the first full e2e run overlapped with the concurrent sandboxed gate run and saw one transient 404 in unrelated `test/stock-bar-read.e2e-spec.ts` AC 4; running `stock-bar-read.e2e-spec.ts` in isolation (4/4) and then re-running the full e2e suite cleanly by itself passed 72/72 files (536/536 tests) with exit 0.

## Acceptance lock
Lock commit **`633b4ea`** (test files only: new `app/backend/test/reservation-payments.e2e-spec.ts` + the §9 unlocked 2-line addition of `feeStatus: null, feeAmount: null` to `app/backend/test/reservations.e2e-spec.ts`, pushed right after Step 0) · CI run on lock: https://github.com/khaijeaw65/bar-management-system/actions/runs/48876289881 (`lock` ✅, lint/typecheck/unit ✅, e2e red on the new assertions). Red output locally (`run.sh step0-red`, 12 of 12 failing on assertions):
```text
× AC 1, 2, 3, 7, 8, 9, 10, 12 … Error: expected 200 "OK", got 404 "Not Found"   (the 10 routes do not exist)
× AC 4 … AssertionError: expected 404 to be 409
× AC 5 … AssertionError: expected 404 to be 422
× AC 6 … AssertionError: expected [ 404, 404 ] to deeply equal [ 200, 409 ]
× AC 11 … AssertionError: expected { …(17) } to match object { depositStatus: 'pending', …(3) }
```
Already true before the build: none.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `633b4ea` | `app/backend/test/reservations.e2e-spec.ts:91-96`: added `feeStatus: null, feeAmount: null` to the strict `toEqual` (pre-unlocked in brief §9). | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `ec04c8c` | `app/backend/test/reservation-payments.e2e-spec.ts:875`: `ORDER BY created_at, id` → `ORDER BY changed_at, id` in test helper `auditRowsFor` (`audit_log` uses `changed_at`, `docs/schema.sql:734`). Approved by Field in session ("approve"). | 2026-12-12 |

## Pre-handoff review
subagent (pro, clean context) · 7 Must fixed (`0c04c6d`: CORE-01 specs switched to `Test.createTestingModule` with zero casts, CORE-02 `parseSlip` throws `DomainException` instead of `?? ''`, CORE-04 deduplicated PromptPay check via `IReadyPromptPay`, NEST-11 extracted `toReservationPaymentQr` and `spendSlip`) · 1 Suggest fixed (`recordPayment` uses `this.target`) · re-review `0 Must · 0 Suggest` · 2026-12-12

## Brief check
pass · 2026-12-12 · gaps 0 · baseline: `ci-wait.sh origin/main --no-wait` green on `eb31dff` (https://github.com/khaijeaw65/bar-management-system/actions/runs/48875133947).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Slip completion split | `ReservationSlipService` (4 injections, outside tx) + `ReservationSlipCompleter` (5 injections, `@Transactional()`) | Matches `ReservationRequestService` / `ReservationRequestWriter` and keeps both classes within NEST-71's ≤ 5 constructor injections while keeping EasySlip strictly outside any DB transaction (TX-4 / NEST-55) |
| Shared payment helpers & types | `reservation-payment-fields.ts` (pure functions) + `reservation-payment.types.ts` (command/target interfaces) | Keeps class files strictly single-class with no inline interfaces or helper functions (NEST-18) and every method ≤ 3 parameters (NEST-19) |
| `resolved_by` source | Passed from `@CurrentUser() user.sub` in `ReservationPaymentsController` (same as `ReservationsController.arrive`) | Comes strictly from the verified JWT session (never from the body) while keeping `ReservationPaymentService` at 5 constructor injections (NEST-71); `AuditLogService` reads CLS `userId` for `audit_log.changed_by` |
| Forfeit `note` in audit | `note` included in `changed_fields` when non-null; omitted when blank/absent | Mirrors P-4 record's optional `note` audit shape (AC 7) while recording `note` whenever provided (AC 9) |
| `ScriptedSlipVerifier` queue | Added `queue: SlipVerifyResult[]` fallback to `next` in `reservation-payments.e2e-spec.ts` | Deterministically delivers two distinct slip refs (`DEP-TWO-A`, `DEP-TWO-B`) for AC 6's concurrent two-ref race while keeping `next` for single/shared-ref tests |

## Questions the brief did not answer
- None blocking; whether `forfeit` without a note writes `note: { from: null, to: null }` or omits the `note` key in `audit_log.changed_fields` — omitted when null to match AC 7's record convention.

## Read beyond the Read list
- `docs/schema.sql` (`reservation_payment`, `used_slip`, `audit_log` DDL): verified exact column names and `payment_confirmed_via` enum.
- `app/backend/test/reservations-confirm.e2e-spec.ts`, `app/backend/test/payment-slip.e2e-spec.ts`, `app/backend/test/reservations.e2e-spec.ts`: §6 specifies mirroring their setup and updating `:75-95`.
- `app/backend/src/modules/payment/infrastructure/persistence/payment.entity.ts`, `slip-ledger.typeorm-repository.ts`, `payments.controller.ts`: verified TypeORM enum mapping, `ISlipLedger.spend` error behavior, and slip route OpenAPI decorators.
- `app/backend/src/modules/events/infrastructure/http/reservations.controller.ts`, `whole-bar-reservations.controller.ts`, `application/reservation-confirm.service.ts`, `reservation-request.service.ts`, `reservation-errors.ts`: mirrored existing events module conventions.
- `app/backend/src/providers/database/subscribers/audit.subscriber.ts`, `common/audit/audit-log.service.ts`, `common/domain-exception.ts`: confirmed `AuditSubscriber` only sets `createdBy`/`updatedBy` and does not duplicate `audit_log` rows.
- `app/backend/src/modules/venue/application/venue-settings.service.ts`: verified `lockedPaymentAccount()` signature for `PromptPayQrAdapter`.

## Run proof
**Narrowed** (per §7): live EasySlip call is not exercised; slip verification paths are proven by AC 3–6 with the scripted verifier.
Stack: compose `postgres` + `redis` · `CREATE DATABASE bar_brief105` · `PGDATABASE=bar_brief105 pnpm migration:run` (25 migrations, exit 0) · `PGDATABASE=bar_brief105 pnpm seed:venue` ("venue seeded") · `UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'` (`UPDATE 1`). API: `PGDATABASE=bar_brief105 PORT=3105 TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA node --env-file=.env dist/main.js`. Calls in order:
1. `GET /api/health` → **200** `{"status":"ok","db":"up"}`
2. `POST /api/auth/demo-login {"role":"owner"}` → **200** `{"ok":true}`
3. `POST /api/public/reservation-requests` (tomorrow 20:00 Bangkok, 6 guests) → **201** `requested` (`d69e82bd-8f07-4cf8-958c-d9defe6a8223`)
4. `POST /api/reservations/:id/confirm` (seat `C1`, deposit `600.00`) → **200** `booked`, `depositStatus: "pending"`, `depositAmount: "600.00"`, `feeStatus: null`, `feeAmount: null`
5. `POST /api/reservations/:id/deposit/qr` → **200** `qrPayload: "00020101021229370016A000000677010111011300668123456785802TH53037645406600.006304A770"` (matches `promptPayPayload('0812345678', 'mobile', '600.00')`: YES)
6. `POST /api/reservations/:id/deposit/record {"method":"cash","note":"ทดสอบ"}` → **200** `paid`, `method: "cash"`, `confirmedVia: "cash"`
7. `POST /api/reservations/:id/cancel` → **200** `cancelled`, `depositStatus: "paid"`
8. `POST /api/reservations/:id/deposit/forfeit {"note":"ไม่มา"}` → **200** `forfeited`, `method: "cash"`, `resolvedNote: "ไม่มา"`
9. `psql`: `reservation_payment` = 1 row (`deposit | forfeited | cash | cash | ไม่มา`); `audit_log` for `reservation_payment` = 2 `UPDATE` rows (`pending→paid` with `method` + `note: "ทดสอบ"`, `paid→forfeited` with `note: "ไม่มา"`).
API stopped cleanly on script exit (nothing left on port 3105). No screen: UI none.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | e2e AC 1 · `reservation-payment.service.spec.ts` · run proof step 5 | n/a (UI none) |
| 2 | ✅ | e2e AC 2 · `reservation-payment.service.spec.ts` | n/a |
| 3 | ✅ | e2e AC 3 (exact + overpay) · `reservation-slip.service.spec.ts` | n/a |
| 4 | ✅ | e2e AC 4 (cross-feature bill → deposit `SLIP_ALREADY_USED` + `REJECT` audit) · unit | n/a |
| 5 | ✅ | e2e AC 5 (all 6 slip rejection codes, 0 `used_slip`, 6 `REJECT` audits) · unit | n/a |
| 6 | ✅ | e2e AC 6 (3× deposit-deposit, bill-deposit, slip-record, double-record, two-ref, double-refund) | n/a |
| 7 | ✅ | e2e AC 7 (cash + note, promptpay without note) · unit · run proof step 6, 9 | n/a |
| 8 | ✅ | e2e AC 8 (owner fee QR/slip/record, staff fee 403, staff whole-bar deposit QR/record 200) | n/a |
| 9 | ✅ | e2e AC 9 (deposit & fee refund/forfeit, `method` unchanged, `resolved_by`, audits) · unit · run proof step 8, 9 | n/a |
| 10 | ✅ | e2e AC 10 (booked, pending, twice, staff 403) · unit | n/a |
| 11 | ✅ | e2e AC 11 (`GET /api/reservations` with deposit, fee+deposit, neither) · run proof step 4 | n/a |
| 12 | ✅ | e2e AC 12 (arrived slip/record 200; cancelled/declined 409 `not_pending`) · unit | n/a |

## Disclosures
- **Spec vs reality gaps:** my Step 0 test helper `auditRowsFor` used `created_at` instead of `audit_log.changed_at` — fixed with Field's explicit `e2e-change` approval (`ec04c8c`).
- **Compromises:** none.
- **Callers affected** (shared modules/repositories changed → caller tests re-run):
  - `PaymentModule` now exports `SlipVerifier` and `ISlipLedger` (additive export; all existing payment/customer/slip-ledger tests green: `payment-slip.e2e-spec.ts`, `slip-ledger.e2e-spec.ts`).
  - `RESERVATION_SELECT` / `Reservation` contract now includes `feeStatus` and `feeAmount` (affects `ReservationService`, `ReservationConfirmService`, `WholeBarReservationService`, `ReservationRequestService`; all reservation unit + e2e specs green, including `reservations`, `reservations-arrive`, `reservations-confirm`, `reservation-requests`, and `reservation-payments`, plus frontend & mobile typecheck).
  - `ISlipLedger` is now also called by `ReservationSlipCompleter` with `ownerType: 'reservation_payment'`; cross-feature race tested in AC 4 and AC 6.
  - Full backend e2e suite (72 files / 536 tests) and unit suite (123 files / 657 tests) green.
- **Files outside the code map** (brief §4 / §9):
  - `app/backend/src/modules/events/application/reservation-slip-errors.ts` — named in §9 P-6, not listed in §4 table.
  - `app/backend/src/modules/events/application/reservation-slip-completer.ts` — split inside `modules/events/application/` per Builder's choice for NEST-71 (≤ 5 constructor injections).
  - `app/backend/src/modules/events/application/reservation-payment-fields.ts` — pure helper functions inside `modules/events/application/` per Builder's choice (NEST-18).
  - `app/backend/src/modules/events/application/reservation-payment.types.ts` — command/target interfaces inside `modules/events/application/` per Builder's choice (NEST-18, NEST-19).
  - `app/backend/src/modules/events/infrastructure/http/reservations.controller.ts` — updated `GET /reservations` OpenAPI description to include `feeStatus` / `feeAmount`.
  - `docs/briefs/BRIEF-105-events-deposit-fee-money.md` — moved into worktree in seed commit `344a057`.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/events-reservations/design.md` (*Slices* E⑥ → Built, *Code map* rows updated) · `docs/api/openapi.json` regenerated · no new env keys · no new migrations (`reservation_payment` and `used_slip` already exist).
