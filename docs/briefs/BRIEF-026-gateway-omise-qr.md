# BRIEF-026 — Gateway mode: owner switches to Omise, bills get an Omise PromptPay QR (create side)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: payments` → [requirements](../features/payments/requirements.md) R1 · DR-046 (Omise) · DR-014 #6 · FRD §7 *Gateway webhook* |
| **Status** | **Cancelled — DR-047** (gateway mode dropped, Field 2026-12-11; never Ready, no code) · **Revision** 1 |
| **Depends on** | none (payments core BRIEF-013, PromptPay ID BRIEF-024, slip verify BRIEF-025 — merged) · **Unblocks** BRIEF-085 (Omise webhook → settle) |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | `small` — POS settings *การชำระเงิน*: enable the existing disabled "Gateway · เร็วๆ นี้" radio (`app/frontend/src/app/pos/settings/_components/PaymentSection.tsx:27`). The pending QR screen already renders `qrPayload` (DR-018) — unchanged |
| **Run with** | build: strongest / high · audit: strongest / high (money + integration) |
| **Flags** | **integration** (hard) · **money** (hard) · surfaces backend + contracts + web — **owner-accepted oversize** (Field, in session, 2026-12-11: split create (this) / webhook (BRIEF-085); mode switch included here) · unknowns (Omise `raw_data`) |

## 1. Goal
The owner switches the venue to gateway mode in POS settings; then "จ่ายพร้อมเพย์" on a bill creates an Omise PromptPay charge for the exact remaining amount and shows its QR on the POS / guest phone — instead of `409 PAYMENT_MODE_UNAVAILABLE`. Settlement by webhook is BRIEF-085; until then staff can still confirm by hand.

## 2. Scope
**In:** payment-mode switch (endpoint + settings radio), Omise adapter (create charge, plain `fetch`), Omise config (env + Secrets Manager wiring), gateway branch in `PaymentService.create`, `gateway_tx_id` = Omise charge id, slip verify refused on gateway payments, e2e with a scripted fake gateway, run proof against Omise test mode.
**Out:** webhook endpoint, signature check, settle, late-webhook rule (BRIEF-085) · refunds · per-venue keys.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Venue `payment_mode = 'gateway'`, Omise configured, live visit with a remaining bill; staff `POST /visits/:visitId/payments {method:'promptpay'}` (`payments.controller.ts:35`) | `201`; one payment row `pending`, `amount` = bill remaining, `gateway_tx_id` = Omise charge id (`chrg_…`), `qr_payload` = Omise `scannable_code.raw_data`, `expires_at` = now + `PAYMENT_QR_TTL_SECONDS`; Omise was called once with amount in satang, `currency=THB`, `source[type]=promptpay`, `expires_at` equal to the row's |
| 2 | Same, but the guest phone creates it: `POST /customer/payments` (`customer-payment.controller.ts:44`) | same result as AC 1 (shared `create`) |
| 3 | Gateway mode, Omise returns an error / times out | no payment row; `502 GATEWAY_UNAVAILABLE` (Thai message "ระบบรับชำระไม่พร้อม ลองใหม่หรือรับเงินสด"); cash still works |
| 4 | Gateway mode, `OMISE_SECRET_KEY` not set | `409 PAYMENT_MODE_UNAVAILABLE` (unchanged message); Omise not called |
| 5 | Gateway mode, `method:'cash'` | completes as today; Omise not called |
| 6 | Gateway charge created, but inside the DB transaction the visit already has a pending payment / bill is empty / bill changed | existing `409` (`PAYMENT_IN_FLIGHT` / `NOTHING_TO_PAY`) or `409 BILL_CHANGED`; no row; the orphan Omise charge is left to expire (its `expires_at`) and logged at warn with the charge id |
| 7 | `POST /payments/:id/verify-slip` on a payment with `gateway_tx_id` set | `409 INVALID_STATE_TRANSITION`; EasySlip not called |
| 8 | Staff `POST /payments/:id/mark-paid` on a pending gateway payment | completes as today (`confirmed_via = 'manual'`) |
| 9 | Own-PromptPay mode | every existing payment test still green; Omise never called |
| 10 | Owner `PATCH /venue/payment-mode {paymentMode:'gateway'}` (`venue:update_payment`), Omise key set, no pending payment | `200` `VenuePaymentSettings` with `paymentMode:'gateway'`; one `audit_log` UPDATE row (`payment_mode` from → to) |
| 11 | Same, but `OMISE_SECRET_KEY` not set | `409 PAYMENT_MODE_UNAVAILABLE`; mode unchanged. Switching back to `own_promptpay` is always allowed (PromptPay ID may still be unset — the existing `PROMPTPAY_NOT_SET` covers checkout) |
| 12 | Any switch while a payment is pending | `409 PAYMENT_IN_FLIGHT` (`payment-guard.ts:20`); mode unchanged |
| 13 | POS settings, owner | radio shows the current mode; picking the other mode saves it; on 409 the radio reverts and an alert shows the server message; staff without `venue:update_payment` see the radios disabled; "เร็วๆ นี้" chip removed |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/modules/payment/domain/ports/payment-gateway.port.ts` (new) | `PaymentGateway.createPromptPayCharge({ amountSatang, expiresAt, reference }) → { chargeId, qrPayload } \| { kind:'unavailable' }` |
| `app/backend/src/modules/payment/infrastructure/omise/omise-payment-gateway.ts` (new) + `.spec.ts` | `POST https://api.omise.co/charges`, Basic auth secret key, form body; maps `raw_data`; never logs the key or full response |
| `app/backend/src/providers/config/omise/` (new: `configuration.ts`, `config.service.ts`, `config.module.ts`) | `OMISE_SECRET_KEY` (optional), `OMISE_BASE_URL` (default `https://api.omise.co`) — same shape as `providers/config/easyslip/` |
| `app/backend/src/modules/payment/application/payment.service.ts` | gateway branch: charge first, then `@Transactional` insert with re-check; slip-verify refusal |
| `app/backend/src/modules/payment/payment.module.ts` | bind `PaymentGateway` → Omise adapter; import Omise config |
| `app/backend/src/modules/venue/infrastructure/http/venue.controller.ts` · `application/venue-settings.service.ts` · venue repository | `PATCH /venue/payment-mode`: lock venue, `assertNoPaymentInFlightForVenue`, gateway needs Omise configured, `save()`, audit |
| `app/packages/contracts/src/schemas/venue-payment.ts` | `UpdateVenuePaymentModeSchema = { paymentMode: VenuePaymentModeSchema }` |
| `app/frontend/src/lib/api/venue.ts` · `app/frontend/src/app/pos/settings/_components/PaymentSection.tsx` (+ its test) | `updatePaymentMode()`; radio bound to `settings.data.paymentMode` |
| `app/packages/contracts/src/schemas/errors.ts` | add `GATEWAY_UNAVAILABLE`, `BILL_CHANGED` |
| `app/backend/src/modules/payment/infrastructure/persistence/payment.entity.ts` · `domain/payment.types.ts` (`PaymentRecord`, `NewPayment`) · `payment.typeorm-repository.ts` (toRecord / apply) | map `gateway_tx_id` (column exists: `migrations/1762200000000-Payments.ts:36`; entity does not map it yet) |
| `app/backend/src/modules/venue/application/venue-settings.service.ts` · `domain/venue.repository.ts` · `infrastructure/persistence/venue.typeorm-repository.ts` · `venue.module.ts` | public unlocked `paymentAccount()` for the pre-tx read; `savePaymentMode(id, mode)` with `save()`; import `OmiseConfigModule` |
| `app/backend/test/set-auth-env.ts` | force `OMISE_SECRET_KEY = 'sk_test_e2e'` (precedent: AWS keys forced at line 22) so a local `.env` key never reaches e2e |
| `app/frontend/src/mocks/handlers.ts` | MSW `PATCH /venue/payment-mode` (next to the payment-settings handlers ~line 684) |
| `app/backend/test/payment-gateway.e2e-spec.ts` (new) | ACs 1–12 with a scripted `PaymentGateway` (pattern: `test/payment-slip.e2e-spec.ts:24,45`) |
| `app/backend/.env.example` | `OMISE_SECRET_KEY=`, `OMISE_BASE_URL=https://api.omise.co` |
| `infra/terraform/variables.tf`, `secrets.tf`, `ecs.tf` | `omise_secret_key` variable → Secrets Manager `OMISE_SECRET_KEY` → `app_secret_keys`; `OMISE_BASE_URL` env (pattern: `EASYSLIP_*`) |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/decisions/DR-046-gateway-omise.md` | Context · If Approved — Locks | provider facts, QR + key rules |
| `docs/features/payments/requirements.md` | R1 · I-1 | gateway mode, one tx per gateway id |
| `docs/features/payments/design.md` | Decisions (DR-017, DR-018) · Rules (external calls outside a DB tx) · Invariant enforcement I-1 | where the call sits |
| `app/backend/src/modules/payment/application/payment.service.ts` | `create`, `insertAttempt`, `rejectMode`, `draft`, `verifySlip` | the branch point |
| `app/backend/test/payment-slip.e2e-spec.ts` | lines 1–60 | fake-adapter e2e pattern |

## 5. Gates
```bash
cd app/backend && pnpm lint && pnpm typecheck && pnpm test && pnpm test:e2e
cd app/packages/contracts && pnpm test
cd app/frontend && pnpm lint && pnpm typecheck && pnpm test
terraform -chdir=infra/terraform fmt -check && terraform -chdir=infra/terraform validate   # host only (not installed in the VM)
```

## 6. Acceptance test plan
| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | venue mode `gateway`, fake gateway returns `{chargeId:'chrg_test_1', qrPayload:'000201…'}`, visit with ฿420 remaining | `POST /visits/:id/payments` promptpay | 201; row pending, `gatewayTxId`, `qrPayload`, `expiresAt`; fake saw `amountSatang: 42000` and the same `expiresAt` | `app/backend/test/payment-gateway.e2e-spec.ts` |
| 2 | as AC 1 | `POST /customer/payments` | as AC 1 | same |
| 3 | fake returns `unavailable` | `POST /visits/:id/payments` | 502 `GATEWAY_UNAVAILABLE`; zero rows; cash POST → 201 | same |
| 4 | no secret key (config override) | `POST /visits/:id/payments` | 409 `PAYMENT_MODE_UNAVAILABLE`; fake calls = 0 | same |
| 5 | gateway mode | `POST /visits/:id/payments` cash | 201 completed; fake calls = 0 | same |
| 6 | a pending payment already exists | `POST /visits/:id/payments` promptpay | 409 `PAYMENT_IN_FLIGHT`; one row only | same |
| 6b | fake gateway inserts an order for the visit while `createPromptPayCharge` runs | `POST /visits/:id/payments` promptpay | 409 `BILL_CHANGED`; zero rows | same |
| 7 | gateway payment pending | `POST …/verify-slip` | 409 `INVALID_STATE_TRANSITION`; slip fake calls = 0 | same |
| 8 | gateway payment pending | `POST /payments/:id/mark-paid` | completed, `confirmed_via = manual` | same |
| 9 | own-PromptPay venue | existing payment e2e | all green | existing files |
| 10 | Omise configured, no pending | `PATCH /venue/payment-mode` gateway | 200 + audit row | `app/backend/test/payment-gateway.e2e-spec.ts` |
| 11 | key unset | PATCH gateway → 409; PATCH own_promptpay → 200 | mode as stated | same |
| 12 | pending payment exists | PATCH either mode | 409 `PAYMENT_IN_FLIGHT` | same |
| 13 | MSW: GET returns `own_promptpay` | owner picks Gateway; then a 409 case | PATCH sent, radio = gateway; 409 → reverts + alert; no-permission → disabled | `app/frontend/src/app/pos/settings/_components/VenueSettingsScreen.test.tsx` (replaces the "disabled เร็วๆ นี้" test, line 205) |

## 7. Run proof
```bash
docker compose up -d && cd app/backend && pnpm migration:run && pnpm start:dev   # OMISE_SECRET_KEY=skey_test_… in app/backend/.env
curl -s localhost:3011/api/health
# POS → ตั้งค่า → การชำระเงิน → Gateway  (screenshot: after)
# POS: open a seat, order, จ่ายพร้อมเพย์ → QR shows; scan nothing
# Omise dashboard (test): the charge exists, amount matches, status pending → screenshot
psql "$DATABASE_URL" -c "SELECT status, amount, gateway_tx_id, left(qr_payload, 12) FROM payment ORDER BY created_at DESC LIMIT 1"
# POS → ตั้งค่า → PromptPay ของร้าน (switch back)
```
Step 0 records the real `scannable_code.raw_data` from one test-mode charge. **If it is null → stop, `/new-dr` (DR-046 lock), do not store a URL in `qr_payload`.**

## 8. UI
`small`: POS → ตั้งค่า → *การชำระเงิน*. Before screenshot at Step 0 (`.field-kit/proof/before-settings-payment.png`); after: Gateway selected. Copy: labels unchanged ("PromptPay ของร้าน", "Gateway"); alert = server `message`. No new tokens / components (HeroUI `RadioGroup` already used).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:** `infra/terraform/variables.tf`, `infra/terraform/secrets.tf`, `infra/terraform/ecs.tf` — only the Omise lines named in §4.
- **Pre-decided:**
  - Provider Omise, plain `fetch`, no package — Source: Field, in session, 2026-12-11 (DR-046).
  - Key in Secrets Manager (prod) / `.env` (local) — Source: Field, in session, 2026-12-11.
  - Split create (this) / webhook (BRIEF-085) — Source: Field, in session, 2026-12-11.
  - P1 call order: Omise charge **before** the DB transaction; the transaction re-checks lock / pending / bill and refuses with the existing codes or `BILL_CHANGED`; an orphan charge simply expires — Source: Field, in session, 2026-12-11.
  - P2 new error codes `GATEWAY_UNAVAILABLE` (502, "ระบบรับชำระไม่พร้อม ลองใหม่หรือรับเงินสด") and `BILL_CHANGED` (409) in `@bar/contracts` — Source: Field, in session, 2026-12-11.
  - P3 mode switch **in this brief**, oversize accepted — Source: Field, in session, 2026-12-11. Shape (Cowork, confirm at Ready): `PATCH /venue/payment-mode`, `venue:update_payment`, no switch while a payment is pending, gateway only with Omise configured, audited.
  - P4 slip verify refused on gateway payments; manual confirm allowed — Source: Field, in session, 2026-12-11.
  - `gateway_tx_id` = Omise charge id, written at create — BRIEF-085 looks the payment up by it (CLAUDE.md DB rules: `gateway_tx_id` UNIQUE).
  - Omise `expires_at` = the row's `expires_at` (TTL from `PAYMENT_QR_TTL_SECONDS`, ≤ 24 h).

## 10. Dry Run — walk the build steps
Walked by a fresh subagent (brief + repo only, read-only, `main` @ aa1919d), 2026-12-11.
| Step | Touches (`path:line`, or `new`) | Needs → exists? (`path:line`) | Would block / have to guess → resolved by |
|---|---|---|---|
| 0 | new `test/payment-gateway.e2e-spec.ts`; `VenueSettingsScreen.test.tsx:205` | override pattern `test/payment-slip.e2e-spec.ts:44-47` ✓; `.env` read by `ConfigModule.forRoot` (`app.module.ts:27`) | local key leaks into e2e → **G3**; BILL_CHANGED had no test → §6 row 6b |
| 1 | `contracts/src/schemas/errors.ts:4-46`, `venue-payment.ts:13` | enum ✓, `VenuePaymentModeSchema` ✓ | none |
| 2 | new `providers/config/omise/*`, `backend/.env.example:26` | pattern `providers/config/easyslip/` ✓ (no spec there → copy `config/payment/configuration.spec.ts`) | "configured" undefined → **G2** |
| 3 | new port + adapter | `fetch` + `AbortSignal.timeout(10_000)` (`easyslip-slip-verifier.ts:44`) | timeout / reference field → **G5, G7** |
| 4 | `venue.controller.ts:56`, `venue-settings.service.ts:92-100`, `venue.repository.ts:26`, typeorm repo `:62` | `lockVenue` ✓, `assertNoPaymentInFlightForVenue` (`payment-guard.ts:20`) ✓, audit pattern `:174` ✓, `venue:update_payment` ✓ | Omise-configured source → **G2**; repo method + same-mode → **G6** |
| 5 | `payment.service.ts:71,119-124,149-159,246-274`, entity, types, repo, `payment.module.ts:37-49` | `gateway_tx_id` in migration (`1762200000000-Payments.ts:36`) but **not mapped** → **G1**; 502 passes the error filter (`http-exception.filter.ts:53`) ✓; guest route → `customer-payment.service.ts:79` → `create` ✓ | unlocked venue read, BILL_CHANGED value, `expiresAt` computed inside tx (`:270`), mode flip mid-call → **G4, G5** |
| 6 | `PaymentSection.tsx:19,28-35`, `lib/api/venue.ts:21`, `mocks/handlers.ts:684` | `canEdit` = `can("venue:update_payment")` (`VenueSettingsScreen.tsx:36`) ✓, alert pattern (`PromptPayForm`) ✓ | MSW handler → code map; POS shows generic "failed" for 502 (`useCheckout.ts:17-21`) → **G8** |
| 7 | `infra/terraform/variables.tf:30`, `secrets.tf:22`, `ecs.tf:28,31-35` | EASYSLIP pattern ✓ | variable default → **G9**; `terraform` only on host |
| 8 | `docs/features/payments/design.md` | Rules `:95` ✓ | API port is 3011 (`.env.example:2`) → fixed in §7 |

**Gaps → resolution**
- **G1** map `gateway_tx_id` in entity (`varchar(300)`, nullable, unique), `PaymentRecord`, `NewPayment`, repo; slip refusal = `current.gatewayTxId !== null` at `verifySlip` → code map + AC 7.
- **G2** "Omise configured" = non-empty `OMISE_SECRET_KEY`, exposed as `OmiseConfigService.isConfigured`. `VenueModule` and `PaymentModule` both import `OmiseConfigModule` (a provider config module, like `PaymentConfigModule`) — no feature-module cross import.
- **G3** `test/set-auth-env.ts` forces `OMISE_SECRET_KEY='sk_test_e2e'`; AC 4 / 11 override `OmiseConfigService` with a mutable `isConfigured`.
- **G4** BILL_CHANGED: pre-tx `bills.forVisit()` snapshot is the charged amount; in the tx compare `toSatang(remaining)` **and** the `uncoveredOrderIds` set → mismatch → 409 `BILL_CHANGED`. Mode no longer `gateway` inside the tx → 409 `PAYMENT_MODE_UNAVAILABLE`. Both log the orphan charge id at warn.
- **G5** pre-tx: new public `VenueSettingsService.paymentAccount()` (no lock); generate `attemptId` and `expiresAt` before the charge and pass both into `draft`; Omise `metadata[attempt_id] = attemptId`.
- **G6** `VenueRepository.savePaymentMode(id, mode)` via `save()`; same mode → 200, no audit row.
- **G7** adapter timeout 10 s (same as EasySlip).
- **G8** POS checkout fault for `GATEWAY_UNAVAILABLE` → *owner question (below)*.
- **G9** `omise_secret_key` variable `default = ""`, description "empty → gateway mode refused (409)".

**Builder's choice**
| Item | Bound |
|---|---|
| private helper names, splitting the gateway branch into private methods | inside `payment.service.ts`, no new exports beyond the port |
| adapter form-body encoding helper | inside `infrastructure/omise/` |
| 502 log level in the filter | leave the filter unchanged (error + stack is acceptable) |

**Whole-brief checks**
| # | Check | Evidence | Result |
|---|---|---|---|
| A | Gate scripts exist | backend / contracts / frontend `package.json` scripts ✓; terraform host-only | ✓ (terraform on host) |
| B | Depends-on merged · no overlap | BRIEF-024/025 merged (#94); open 059/060/062/065 touch other files | ✓ |
| C | UI small: before screenshot | `/pos/settings` radio at `PaymentSection.tsx:28` | ✓ |
| D | Run proof feasible | Omise test account exists (Field, 2026-12-11); port fixed to 3011 | ✓ |
| E | Read list rows exist | DR-046 Locks · R1 `:39` · I-1 `:55` · design `:22, :93-95, :103` | ✓ |

**Executor scan:** required (hard flags) — pending: `scan BRIEF-026`.

## 11. Build steps
| # | Step | Done when |
|---|---|---|
| 0 | One real test-mode Omise charge (curl, test key) → record `raw_data` shape (null → stop, DR) · before screenshot · write §6 e2e + AC 13 test → red → lock commit | raw_data recorded; red output in handoff |
| 1 | Contracts: `GATEWAY_UNAVAILABLE`, `BILL_CHANGED`, `UpdateVenuePaymentModeSchema` | contracts tests green |
| 2 | Omise config module + `.env.example` | config unit test green |
| 3 | `PaymentGateway` port + Omise adapter + unit spec (request shape, error/timeout → `unavailable`, no secrets in logs) | spec green |
| 4 | `PATCH /venue/payment-mode` (service, in-flight guard, Omise-configured check, audit) | AC 10–12 green |
| 5 | `PaymentService`: gateway branch (charge → tx insert with re-check), slip-verify refusal; module binding | AC 1–9 green |
| 6 | POS settings radio + `updatePaymentMode()` + test | AC 13 green; after screenshot |
| 7 | Terraform: variable, secret, `app_secret_keys`, `OMISE_BASE_URL` | `fmt -check` + `validate` green |
| 8 | Gates + run proof + update `payments/design.md` (gateway flow, mode switch, rules) | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-11 | Initial draft (triage: split create / webhook, Omise per DR-046, key in Secrets Manager); P1 P2 P4 by Field; P3 mode switch included, oversize accepted |
