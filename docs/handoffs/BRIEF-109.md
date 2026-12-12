# Handoff — BRIEF-109 Checkout takes the booking deposit off the bill, and the event night report (events slices E⑦ + E⑧)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5; Fable 5.2 for part of the brief check / seed) · **Brief revision** 1 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-109-events-checkout-deposit-report` (worktree `.worktrees/BRIEF-109`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `f692339` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48931096914 (green)

## Gates
All through `scripts/field-kit/run.sh` from the worktree root; logs in `.field-kit/logs/`. e2e ran alone (no other gate in parallel), `redis109` on 6399, `PGDATABASE_TEST=bar_test_brief109`.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts lint | `pnpm --filter @bar/contracts lint` | 0 | clean |
| Contracts typecheck | `pnpm --filter @bar/contracts typecheck` | 0 | clean |
| Contracts unit | `pnpm --filter @bar/contracts test` | 0 | 22 files / 275 passed |
| Backend lint | `pnpm --filter @bar/backend lint` | 0 | oxlint clean · `check-class-files` OK |
| Backend typecheck | `pnpm --filter @bar/backend typecheck` | 0 | clean |
| Backend unit | `pnpm --filter @bar/backend test` | 0 | 129 files / 697 passed (new: `deposit-checkout.spec.ts` 10, `event-report.service.spec.ts` 4, `event-report-math.spec.ts` 3) |
| Backend e2e | `REDIS_URL=redis://127.0.0.1:6399 PGDATABASE_TEST=bar_test_brief109 pnpm --filter @bar/backend test:e2e` | 0 | 76 files / 576 passed (`e2e-gate2.log`, after the review fix `443e36d`) — new: `checkout-deposit` 22, `event-report` 6 |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | `docs/api/openapi.json` committed (step 6), no diff — re-run after `443e36d` |
| Frontend typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | clean |

e2e baseline on the untouched worktree (before Step 0): 74 files / 548 passed, exit 0 (`e2e-baseline.log`).

First full gate run (`e2e-gate.log`, before the review fix): exit 1 — 575 / 576, the one red was `iam-admin.e2e-spec.ts` AC-6 "refuses detaching that policy from the group" with `read ECONNRESET` (a socket reset in a suite this brief does not touch; the review subagent was loading the host at the time — the known host-load false-red). The re-run alone (`e2e-gate2.log`) is the gate of record: 76 / 76 files, 576 passed, exit 0. Unit / lint / typecheck re-run after `443e36d` too (same counts).

## Acceptance lock
Lock commit **`078e4df`** (test files only: `app/backend/test/checkout-deposit.e2e-spec.ts`, `app/backend/test/event-report.e2e-spec.ts`), pushed right after Step 0 · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48895435769 (red on the new assertions, e.g. `expected [ Array(1) ] to have a length of 2 but got 1`). Local red (`e2e-step0.log`): 26 of 28 new cases failing on assertions, none on import / syntax:
```text
× AC 1 … AssertionError: expected undefined to deeply equal { …(3) }          (no `deposit` on the visit detail)
× AC 2 … AssertionError: expected null to be '6852750e-…'                     (reservation_payment_id not set)
× AC 3 … AssertionError: expected 201 to be 400  ·  expected 'paid' to be 'applied'  ·  expected 201 "Created", got 409
× AC 4–7, 9 (GET / close), 10 … expected [ … ] to have a length of 2 but got 1
× AC 8 … expected 201 to be 409 · AC 9 … expected 201 to be 409 · AC 15 … expected [] to have a length of 1 but got +0
× AC 12–13 … expected 200 "OK", got 404 "Not Found" · AC 14 … expected 404 to be 409
```
Already true before the build (passing at Step 0): **AC 11** (today's code also charged the 450.00 cash bill, so the cash total matched — it now proves the applied part counts once) and **AC 16** (pins today's behaviour on purpose). AC 9's walk-in leg also passed inside its (failing) case, as §6 expected. Guest joining an arrived seat's live visit through `startGuest` was confirmed at Step 0 (AC 9 guest leg reached `POST /customer/payments`).

## Owner approvals
| Commit | Trailer | What | Given |
|---|---|---|---|
| `6f37b71` | `Approved-by: Field (decision)` | DR-053 — one `**Committed:**` line under the Decision block; the CI `decisions` check needs the owner trailer on a commit touching a DR whose Decision section is new on the branch (CI red on the first S `8ee3d4a`, run 48899405514) | Field, in session, 2026-12-12, on the exact diff |

## Pre-handoff review
subagent (Sonnet 5.5, clean context, `reviews.md` §5 CODE-1…4) · 1 Must fixed (`443e36d`: dead `PaymentRepository.lockById` + `firstId` removed — CORE-04, P-3.2) · 1 Suggest fixed (same commit: `releaseHeld` now requires the held part `pending`, symmetric with completion) · 6 Suggest open (move more out of `payment.service.ts` — it sits at 299 effective lines; drop the duplicate `findById` / part-1 re-check in `expirePending` / `toPair` — kept, P-3 step 2 asks for the re-check after the lock; assert `confirmedVia` non-null on a paid deposit; parse instead of cast raw enum values in the adapter; share the CLS `staffId()` helper; `openBills` NaN guard) · 2026-12-12

## Brief check
pass · 2026-12-12 · gaps 0 (no brief edit). Two notes, neither blocks a build step: (1) DR-053 *Locks* asks for new wording in `design.md` *Contracts P3*; that row is outside the executor-allowed *Slices* / *Code map* edit, so it is left for the planner; (2) code map `errors.ts` row names 3 codes while P-1 pre-decides 4 (`BILL_CHANGED` too) — built per P-1. Baseline: `ci-wait.sh origin/main --no-wait` green on `8d60034` (https://github.com/khaijeaw65/bar-management-system/actions/runs/48890518115).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| `SignedMoneySchema` | imported from `schemas/stock.ts` into `schemas/events.ts`; not moved | no import cycle (`stock.ts` imports only `common` / `enums`); smallest diff |
| Baseline candidates | one SQL statement with `generate_series(1, 8)` (event overlap, first-sale and revenue per week as sub-selects) | one round trip; the service walks rows newest first and stops at the 4th used week |
| Precedence when a week is both | `event` before `before_first_sale` | P-7 lists `event` first |
| `findPendingByVisit` preference | `ORDER BY reservation_payment_id NULLS FIRST, part_no DESC` | the non-deposit part first, exactly P-3 step 5 |
| Deposit logic placement | `DepositCheckout` holds lock-for-checkout, whole / held payment, `lockPair`, complete / release of the held part, the part-1 refusal; `PaymentService` only calls it (P-6) | 4 injections (`IVisitDeposit`, `PaymentRepository`, `AuditLogService`, `Clock`) |
| NEST-70 headroom in `payment.service.ts` (was exactly 300 effective lines) | `draft` / `qr` / `rejectMode` moved unchanged to `payment-draft.ts` (function-only); slip receiver / amount checks moved unchanged to `present-payment.ts` `rejectSlipMismatch` | refactor inside the brief's own file; behaviour unchanged (existing payment / slip e2e green) |
| Report error data typing | `EventReportUnavailableData` added to the `ErrorData` union | same pattern as `ReservationNotOpenData` |
| e2e helper names / amounts | as in the two new specs | §6 behaviour exactly |

## Questions the brief did not answer
- `expire()` on the held part 1: P-3 says every part action refuses part 1 with 409; the expiry job only exists for part 2, so `expire(part1)` returns quietly (no throw) like today's `expire()` on a missing / settled payment.
- `DEPOSIT_ALREADY_APPLIED` copy: none in `ui.md`; used "มัดจำนี้ถูกใช้ไปแล้ว — โหลดบิลใหม่". `EVENT_REPORT_UNAVAILABLE` message: "ยังดูรายงานอีเวนต์นี้ไม่ได้".

## Read beyond the Read list
- `docs/schema.sql` (`payment`, `payment_refund`, `reservation_payment`, `visit_state`, `uq_visit_live_per_seat`): column names, refund method CHECK, live-visit index for the report fixtures.
- `app/backend/src/providers/database/migrations/1763200000000-IamCore.ts`, `1764100000000-EventsCore.ts`: which default groups hold `payments:mark_paid`, `event:manage` (AC 14 Staff 403, e2e tokens).
- `app/backend/src/modules/payment/**` (whole module), `customer/application/customer-payment.service.ts`, `customer-payment-view.ts`, `venue/infrastructure/http/visits.controller.ts`, `common/audit/*`, `common/domain-exception.ts`, `common/filters/http-exception/http-exception.types.ts`, `common/money.ts`, `common/business-date.ts`: every file the code map touches or calls.
- `app/backend/test/{payment,payment-slip,reports,customer-payment,events-cms,payments-today}.e2e-spec.ts`, `customer-fixtures.ts`, `staff-session.ts`, `test-database.ts`, `vitest.config.e2e.ts`: helpers the §6 plan points at.
- `app/backend/oxlint.json`: NEST-70 limits (`payment.service.ts` was at exactly 300).

## Run proof
Stack: compose `postgres` + `redis` · `CREATE DATABASE bar_brief109` · `migration:run` (25 migrations, exit 0) · `seed:venue` · `seed:menu` · PromptPay `0812345678` set. API `PGDATABASE=bar_brief109 PORT=3109 TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA node --env-file=.env dist/main.js` (dist from the step-6 build). Script: `/private/tmp/…/scratchpad/runproof.sh` (bodies from `reservation-payments.e2e-spec.ts`).
1. `GET /api/health` → **200** `{"status":"ok","db":"up"}` · `POST /api/auth/demo-login {"role":"owner"}` → **200**.
2. Booking 1 (today, now + 1 h, 4 people, seat C1): request → confirm deposit `600.00` (**200** booked, pending) → `deposit/record {"method":"cash"}` (**200** paid) → arrive → order 6 × ช้างดราฟต์ (**201**). `GET /api/visits/:id` → `deposit {reservationPaymentId, amount "600.00", status "paid"}`, bill `720.00`.
3. Checkout `{"method":"cash","mode":"merge"}` → **201**, 2 parts both `completed` (`600.00` cash / cash, `120.00` cash / cash). `psql`: `1|600.00|completed|t` · `2|120.00|completed|f`; `reservation_payment.status` = `applied`.
4. Booking 2 (seat C2), order 3 × ช้างดราฟต์ (฿360): checkout without `refund` → **400** `VALIDATION_ERROR` "ระบุวิธีคืนเงินและหมายเหตุ"; with `refund {"method":"cash","note":"ทอน","amount":"240.00"}` → **201**, one part `360.00` completed cash. `payment_refund`: `240.00|cash|ทอน`.
5. `POST /api/events` (start 5 h ago, end 1 h ago, fee `1000.00`) + publish (**200**) → `GET /api/events/:id/report` → **200** `revenue "0.00"`, `performerFee "1000.00"`, 8 weeks all `before_first_sale` (first sale is tonight), `average` / `vsBaseline` / `vsBaselinePercent` / `netAfterPerformer` null, `openBills 0`, `final true`.
6. API logs (P-8): `payment.deposit_applied paymentId=… reservationPaymentId=… refund=0` and `… refund=240.00` — ids and amounts only. `kill` by PID; port 3109 free.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot |
|---|---|---|---|
| 1 | ✅ | `checkout-deposit` AC 1 · run proof step 2 | n/a (no screen, UI none) |
| 2 | ✅ | AC 2 (payment, `payment_order`, `payment_refund`, deposit, audit rows) · run proof step 4 | n/a |
| 3 | ✅ | AC 3 ×3 cases (400 / 409 `BILL_CHANGED` write nothing; exact bill; promptpay with PromptPay unset) | n/a |
| 4 | ✅ | AC 4 (2 parts, QR for 1850.00, expiry job only on part 2) | n/a |
| 5 | ✅ | AC 5 ×3 (slip `CO-1` in `used_slip`, mark-paid, cash rest) · run proof step 3 | n/a |
| 6 | ✅ | AC 6 ×2 (staff cancel, expiry; re-checkout new `attempt_id`) | n/a |
| 7 | ✅ | AC 7 (4 × 409, verifier calls 0, no bell) | n/a |
| 8 | ✅ | AC 8 | n/a |
| 9 | ✅ | AC 9 ×2 | n/a |
| 10 | ✅ | AC 10 ×4 races, each 3× on fresh visits | n/a |
| 11 | ✅ | AC 11 (today + summary + SQL sum) | n/a |
| 12 | ✅ | `event-report` AC 12 ×2 (exact body; negative figures, `-4.2`) | n/a |
| 13 | ✅ | AC 13 ×3 | n/a |
| 14 | ✅ | AC 14 | n/a |
| 15 | ✅ | AC 15 | n/a |
| 16 | ✅ | AC 16 (already true; pinned) | n/a |

## Disclosures
- **Spec vs reality gaps:** `payment.reservation_payment_id` was not mapped on the `Payment` entity (as the brief said); mapped now. `PaymentService` was at the NEST-70 limit — see Builder's choices.
- **Compromises:** build steps 3 and 4 landed in one commit (`96355e8`): both live in `DepositCheckout` and the same `PaymentService` restructure, and step 3 alone would not have compiled against the paired `lockPair` changes without throwaway code. Every other step is its own commit. One unexplained red during step 5: the first run of `event-report` + `events-cms` + `route-permissions` saw AC 14's draft leg return 404; it did not reproduce in 4 later runs (alone, with a debug copy, and the trio twice) nor in the full gate.
- **Callers affected** (re-run): `PaymentService.create / cancel / markPaid / verifySlip / expire` (lock moved from `lockById` to `lockAttemptParts`; create returns every part) → `payment`, `payment-slip`, `payments-today`, `customer-payment`, `customer-payment-follow-ups`, `slip-ledger`, `reports` e2e green · `PaymentGuard` + visit close → `payment` e2e (close 409) green · `CustomerPaymentService` get / write / notify → `customer-payment*` e2e green · `BillService` (new `IVisitDeposit` dependency) + visit detail + frontend fixtures (`deposit: null`) → `venue*`, `tables-admin`, frontend typecheck green · `CreatePaymentSchema` (optional fields only; hash unchanged for old bodies) → `payment` idempotency case green · whole suite in the gate.
- **Files outside the code map** (brief §4 / §9):
  - `app/backend/src/modules/payment/application/payment-draft.ts` (new) — `draft` / `qr` / `rejectMode` moved out of `payment.service.ts` unchanged (NEST-70).
  - `app/backend/src/modules/payment/application/present-payment.ts` — `rejectSlipMismatch`, the slip checks moved out of `payment.service.ts` unchanged (NEST-70).
  - `app/backend/src/modules/payment/application/deposit-checkout.types.ts`, `app/backend/src/modules/events/application/event-report.types.ts` (new) — interfaces for the new classes (NEST-18: no types in class files).
  - `app/backend/src/common/filters/http-exception/http-exception.types.ts` — `EventReportUnavailableData` in the `ErrorData` union so `DomainException` can carry `data.reason` (P-1).
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/events-reservations/design.md` *Slices* E⑦ E⑧ + *Code map* rows (`cc093b3`); `docs/api/openapi.json`. No env keys, no migrations.
