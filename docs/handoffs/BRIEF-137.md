# Handoff — BRIEF-137 Checkout takes a booking's paid deposit off the bill: staff collect the rest, or record the refund of what is left over; a guest who tries to self-pay is sent to the cashier (events W7)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 4 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-137-pos-checkout-deposit` (worktree `.worktrees/BRIEF-137`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `3b4f879` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49111061677 — green (full suite).

## Gates
All through `scripts/field-kit/run.sh` (e2e with `--heavy`) on `500bede`, the tree the rebuilt branch carries unchanged at `c7260f4` (`git diff 500bede c7260f4` is empty — see *Disclosures*, branch rebuild). `origin/main` moved during the build (BRIEF-075 mobile, the check-lock fix); merged before the gates, no shared file touched. No backend, contract or schema file changed — the backend, contracts, OpenAPI and mobile jobs are CI's.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Web lint | `pnpm --filter @bar/frontend lint` | 0 | clean |
| Web typecheck | `pnpm --filter @bar/frontend typecheck` | 0 | clean |
| Web unit | `pnpm --filter @bar/frontend test` | 0 | 136 files · 716 passed |
| Web e2e (brief §5) | `pnpm --filter @bar/frontend exec playwright test e2e/checkout-deposit.spec.ts e2e/payment.spec.ts e2e/payment-slip.spec.ts e2e/customer-pay.spec.ts --workers=2` | 0 | 19 passed |
| Bans | `bash scripts/field-kit/check-bans.sh origin/main` | 0 | pass |
| Lock (local) | `bash scripts/field-kit/check-lock.sh` | 0 | "pass — BRIEF-137 locked at f88009e (6 files incl. runner config)" |
`--no-verify`: not used.

## Acceptance lock
Lock commit `f88009e` (rebuilt from the original lock `f2f667a`, same file, same content — see *Disclosures*). The original lock was pushed right after Step 0; its CI run failed only on the `lock` job's brief-trailer check (`b90e823 edits docs/briefs/BRIEF-137-… without 'Approved-by: <owner> (session)'`), which the rebuild removed. The rebuilt branch was pushed at its head; the lock commit has no CI run of its own. Local red run of `e2e/checkout-deposit.spec.ts` before any code (log `.field-kit/state/BRIEF-137-step0-red.log` in the main checkout): 11 failed, 1 passed. Every failure is on the new behaviour:
```text
AC 2   getByText('มัดจำหักจากบิลนี้', { exact: true }) — Expected: visible · element(s) not found
AC 3   expect(request.postDataJSON()).toEqual({ method: "promptpay", mode: "merge", reservationPaymentId: … }) — reservationPaymentId missing
AC 4   getByText('เงินทอน ฿60.00', { exact: true }) — Expected: visible · element(s) not found (change still measured against ฿1,240.00)
AC 5   getByText('บิลต่ำกว่ามัดจำ → คืนส่วนที่เหลือ', { exact: true }) — element(s) not found
AC 6   click 'ปิดบิล + บันทึกการคืน' — timeout, no such button
AC 7   term /^หักมัดจำ$/ — Expected: 1 · Received: 0
AC 8   term /^หักมัดจำ$/ — Expected: 1 · Received: 0 (no deposit row before the refusal)
AC 9   fill textbox 'หมายเหตุการคืน (ต้องใส่)' — timeout, no such field
AC 10  page.evaluate: TypeError: window.__customerMock.needsCashier is not a function   ← the expected red (brief §6)
AC 11  getByText('คืนเงินส่วนที่เหลือ ฿120.00', { exact: true }) — element(s) not found (390 and 1024)
```
Already true (passed red): AC 1 (no deposit → today's checkout).
One test bug fixed before the lock: AC 4's `.check()` on the HeroUI radio waited forever on React Aria's hidden input although the เงินสด card exists today; the spec now presses the visible label (`pick`) and asserts `toBeChecked()` (AC 9's refund radio likewise). Re-run of AC 4 alone: red on "เงินทอน ฿60.00".

Names used (never guessed):
- `POST /visits/:visitId/payments`, body `CreatePayment {method, mode, refund?, reservationPaymentId?}`, `CheckoutRefund {method: transfer|cash, note, amount}` → `app/packages/contracts/src/schemas/payments.ts:62-76`; `Payment.partNo / partCount` → `payments.ts:20-40`; `VisitDetail.deposit {reservationPaymentId, amount, status: paid|applied}` → `visits.ts:77-89`.
- Error codes and copy `DEPOSIT_ALREADY_APPLIED` "มัดจำนี้ถูกใช้ไปแล้ว — โหลดบิลใหม่", `VALIDATION_ERROR` "ระบุวิธีคืนเงินและหมายเหตุ", `BILL_CHANGED` "ยอดเปลี่ยนแล้ว — โหลดบิลใหม่", `DEPOSIT_NEEDS_CASHIER` "มีมัดจำ — เรียกพนักงานเพื่อชำระ", `INVALID_STATE_TRANSITION` → `app/backend/src/modules/payment/application/deposit-checkout.ts:98, 109, 115, 125, 127`.
- T3 visit `20000000-0000-4000-8000-000000000003`, bill ฿1,240.00 → `app/frontend/src/mocks/handlers.ts` (`buildSeats`, `seedInitialOrders`); deposit id `e7000000-0000-4000-8000-000000000001` and the control key `pos-mock-checkout` → brief §6.
- Open checkout, manual confirm steps, drawer "ชำระครบแล้ว" → `e2e/payment.spec.ts:3-25`; guest `orderOne` steps and `window.__customerMock` → `e2e/customer-pay.spec.ts:16-24`; Toast `alertdialog` by name → `e2e/bookings.spec.ts:98`; `addInitScript` preset → `bookings.spec.ts:44-49`.
- Labels: "รับเงินมา (ไม่บังคับ)", "เงินทอน" → `CashPanel.tsx:19-21`; radiogroup "วิธีชำระ" → `MethodCards.tsx:14`; call-staff sheet heading "เรียกพนักงาน" → `CallStaffSheet.tsx:68`; every other copy → brief §3 / P-2 – P-8.

## Owner approvals
none — no commit carries an `Approved-by:` trailer. Owner decisions in session, recorded here: brief Rev 4 (Field: "pick A", committed by the planner session in the worktree, `d8bbd71` seed); the branch rebuild + force-push (Field: "Rebuild + force-push", 2026-12-13).

## Pre-handoff review
`subagent · Sonnet (builder Opus) · 0 Must · 5 Suggest — none open: answered below · 2026-12-13`. (1) `useCheckout.ts` grew from 214 to 261 lines and `mocks/handlers.ts` from 938 to 1007; there is no `max-lines` rule, and FE-30 names components and pages. Both are code-map files, disclosed under *Disclosures*; splitting the refund / key helpers out of the hook is left for the next brief that touches it. (2) `VALIDATION_ERROR` shows the danger Alert without a bill reload. That is P-6's own wording; §2 lists it with the reloads, but the client blocks an empty note first. Recorded under *Builder's choices*. (3) The guest text is the literal P-8 copy, which matches the server's `DEPOSIT_NEEDS_CASHIER` message (`deposit-checkout.ts:115`). Recorded under *Builder's choices*. (4) The mock's `JSON.parse(…) as CheckoutControl` follows the `mocks/reservations.ts:250` control precedent and is mock-only. (5) The `Modal.Body` reach is added under *Callers affected*. CODE-2: the reviewer checked that all 26 proof files exist and viewed two. The builder viewed each AC shot and the live shots, and each shows its AC's result.

## Brief check
`pass · 2026-12-13` (execute §1b) — gaps found: 1 · sent back to the planner on Rev 3 (AC 11 / §6 asserted `document.documentElement.scrollWidth <= innerWidth` at 390; every `/pos` page is wider at 390 because of the top bar, DEFECT-023, `PosTopBar.tsx`, FE-52); the planner closed it in Rev 4 (measure the checkout dialog). Gate baseline on `main`: green (CI on 47cf661, run 49096368053, read with `ci-wait.sh --no-wait`). Process slip: the worktree was seeded before the gap was found, which left two Ready commits on the branch — fixed by the rebuild (see *Disclosures*).

## Builder's choices
The brief has no *Builder's choice* list; these are the small calls the build needed, each inside a Pre-decided item.

| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Refund radios (P-5) | HeroUI `RadioGroup` + `Radio` like `MethodCards`, values `transfer` / `cash` | P-5 names `RadioGroup`; same look as the method cards beside it |
| Note field length (P-5) | `maxLength={500}` on the input plus the 500 check in `refundNoteError` | the `NoteField` precedent caps the input; the check keeps the contract's message for a trimmed value |
| Note error clearing | typing in the note clears the inline error; pressing again re-checks | the error names the field; a typed note answers it |
| Refusal Alert lifetime (P-6) | stays through a method change, cleared by the next submit | P-6 "the Alert stays until the next submit"; today `setMethod` cleared every fault, so it now keeps the two refusals |
| `VALIDATION_ERROR` Alert (P-6) | danger Alert with the server message, no title | P-6 gives only "danger Alert with the server message" |
| Choose step props | `CheckoutChoose` takes the controller and the narrowed `ChoosePhase` instead of nine props | the refund fields would have taken it past a dozen props; FE-31 keeps the JSX split into `PayBody` / `CoveredBody` |
| Guest button icon (P-8) | lucide `Bell`, as the header's call-staff button (`CallStaffButton.tsx:4`) | one icon for calling staff |
| `VALIDATION_ERROR` reload (P-6 vs §2) | Alert only, no bill reload | P-6 lists the reloads for `DEPOSIT_ALREADY_APPLIED` / `BILL_CHANGED` and "danger Alert with the server message" for this one; the client refuses a blank note before any request |
| Guest message text (P-8) | the literal P-8 copy "มีมัดจำ — เรียกพนักงานเพื่อชำระ" | P-8 fixes the text; it equals the server's message (`deposit-checkout.ts:115`) |
| Mock bill moves (P-9) | a pending attempt locks the bill and leaves paid / remaining as they were; completion adds the attempt total to `paid` | today's handlers assumed nothing was paid before (`settle(…, payment.amount, …)`); with a stale deposit already in `paid` that would lose it. Same results as before for every earlier spec |

## Questions the brief did not answer
- The checkout dialog put its content straight into `Modal.Dialog` (`CheckoutModal.tsx`), which HeroUI clips (`modal__dialog--scroll-inside` = `max-h-full overflow-clip`, only `Modal.Body` scrolls). With the refund panel and a refusal Alert the dialog outgrew a 720 px viewport and the bottom button sat under the backdrop (AC 9's second press timed out). The content now sits in `Modal.Body`, as `RequestShell.tsx:40` does. `CheckoutModal.tsx` is not named in the code map.
- P-5 asks for an "over 500" error while `NoteField` caps inputs at 500 — both kept (see *Builder's choices*).

## Read beyond the Read list
- `docs/handoffs/BRIEF-136.md` *Run proof* and `BRIEF-129.md` *Run proof* — the stack and request commands brief §7 refers to.
- `e2e/requests.spec.ts`, `e2e/payments-booking.spec.ts`, `e2e/bookings.spec.ts`, `e2e/order-entry.spec.ts` — locators for the run proof's confirm, deposit, arrive and order steps.
- `app/packages/contracts/src/schemas/reservations.ts:189-218` (`ReservationRequestWriteSchema`) and `public-requests.controller.ts` — the public request body.
- `node_modules/@heroui/styles/dist/components/modal.css` and `components/reservations/confirm/RequestShell.tsx` — why the dialog clipped.
- `scripts/field-kit/check-lock.sh` — why the lock job refused `b90e823`.
- `docs/defects/DEFECT-023-pos-header-overflows-390.md` (main checkout, untracked) — the 390 gap.

## Run proof
Run on `500bede` (tree = `c7260f4`). Throwaway database `bar_proof_137` (27 migrations, `seed:venue`, `seed:menu`; 66 tables, 11 menu items), throwaway Redis container `redis-brief137` on `:6397`, API `:3011` (`pnpm start`, `DEMO_LOGIN_ENABLED=true`, `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA`, `FRONTEND_URL=http://localhost:3010`), web `:3010` (`next dev`, `NEXT_PUBLIC_API_URL=http://localhost:3011/api`, `NEXT_PUBLIC_API_MOCKING=disabled`). `GET /api/health` 200.
- Owner settings through the API with the owner's cookie jar (the settings screens are not this brief's): `PUT /api/venue-profile` with the profile as read (minus the read-only `coverPhotoUrl`, `photos`) and `depositPerHead "100.00"` → 200; `PATCH /api/venue/payment-settings {"promptpayId":"0812345678","promptpayIdType":"mobile"}` → 200 `own_promptpay`. Staff jar: `GET /api/venue` → `"100.00"`. Jars in the session scratchpad, not `/tmp`.
- Guest request for **today**: `POST /api/public/reservation-requests` (seats, `2026-12-13T20:36:00+07:00`, คุณพรูฟ, 2 คน) → 201 `"requested"`. No narrowing needed — the same-day time was accepted.
- A throwaway Playwright script (scratchpad, untracked) drove the staff context at 1280 (server answers in brackets):
  - การจอง → คุณพรูฟ [ยืนยัน] → "ยืนยันคำขอ · คุณพรูฟ 2 คน", first table, มัดจำ pre-filled `200.00` (`.field-kit/proof/live-confirm-dialog.png`) → ยืนยัน [confirm 200].
  - Badge "รับมัดจำ คุณพรูฟ ฿200.00" → sheet → บันทึกเอง → เงินสด → บันทึกว่าจ่ายแล้ว [deposit/record 200] → Toast "รับมัดจำแล้ว · คุณพรูฟ ฿200.00" (`.field-kit/proof/live-deposit-paid.png`).
  - [ลูกค้ามาแล้ว] [arrive 200] → Toast "เปิด C1 · คุณพรูฟ 2 คน".
  - โต๊ะ → C1 → สั่งแทนลูกค้า → ลีโอขวด (฿100) → ส่งออเดอร์ [orders 201].
  - ชำระเงิน → "บิลต่ำกว่ามัดจำ → คืนส่วนที่เหลือ", คงเหลือ ฿100.00 · หักมัดจำ −฿200.00 · คืนลูกค้า ฿100.00, refund panel "คืนเงินส่วนที่เหลือ ฿100.00" (`.field-kit/proof/live-checkout-refund-panel.png` — the order Toast from the step before still shows top right) → คืนเงินสด, note "ทดสอบคืนเงิน" (`.field-kit/proof/live-checkout-refund-filled.png`) → ปิดบิล + บันทึกการคืน [payments 201] → Toast "ปิดบิลแล้ว · คืนลูกค้า ฿100.00" (`.field-kit/proof/live-checkout-closed.png`).
- Then, raw (`VISIT_ID=a34fb2ca-6c29-4a13-aeda-4801e66698a9`):
```text
$ curl -s -b <staff jar> "localhost:3011/api/visits/$VISIT_ID" | jq -c '{deposit: .data.deposit, bill: .data.bill, parts: [.data.payments[].parts[] | {amount, status, method}]}'
{"deposit":{"reservationPaymentId":"beb7a18c-1c28-496c-9fec-3633f8c62731","amount":"200.00","status":"applied"},"bill":{"total":"100.00","paid":"100.00","remaining":"0.00","locked":false},"parts":[{"amount":"100.00","status":"completed","method":"cash"}]}
$ psql bar_proof_137 -c "select amount, method, note from payment_refund;"
 amount | method |    note
--------+--------+------------
 100.00 | cash   | ทดสอบคืนเงิน
(1 row)
```
  As §7 expects: deposit `applied`, `remaining "0.00"`, one completed part of the bill amount (method `cash` — the deposit's method, recorded as cash), one `payment_refund` row of 200.00 − 100.00 = 100.00, `cash`, "ทดสอบคืนเงิน".
- The deposit < bill path is proven by the e2e mocks (AC 2–4), as §7 says.
- Stopped both servers (background tasks stopped; `:3010`, `:3011`, `:6397` free), dropped `bar_proof_137` (`WITH (FORCE)`), removed `redis-brief137`. Nothing of this brief is left running.
- Mock-build screenshots per screen AC (below) came from a throwaway script (scratchpad, untracked) against `next dev` on `:3199` with mocks on, at this commit's tree; every one taken after the result settled.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `checkout-deposit.spec.ts` AC 1; locked `payment`, `payment-slip`, `customer-pay` specs green with no deposit key | `.field-kit/proof/AC1-checkout-no-deposit.png` — today's five rows, method cards, [สร้าง QR] |
| 2 | ✅ | AC 2 (line, rows, accent, label, no refund panel) | `.field-kit/proof/AC2-checkout-deposit-600.png` — "มัดจำหักจากบิลนี้", หักมัดจำ −฿600.00, ชำระเพิ่ม ฿640.00, "ชำระส่วนที่เหลือด้วย" |
| 3 | ✅ | AC 3 (body + key, ฿640.00 QR, Escape, resume, manual confirm, drawer); unit `CheckoutModal.test.tsx` P-3 case (part 2 shown, visit refetched) | `.field-kit/proof/AC3-checkout-qr-640.png` · `.field-kit/proof/AC3-checkout-qr-resumed.png` — ฿640.00 QR after reopen · `.field-kit/proof/AC3-checkout-paid-640.png` — "ชำระแล้ว ฿640.00" · `.field-kit/proof/AC3-drawer-settled.png` — "ชำระครบแล้ว" |
| 4 | ✅ | AC 4 (600 disabled, 700 → change ฿60.00, cash body, closes, drawer) | `.field-kit/proof/AC4-cash-short.png` — [รับเงินสด] disabled · `.field-kit/proof/AC4-cash-change-60.png` — "เงินทอน ฿60.00" |
| 5 | ✅ | AC 5 (line, rows, no method cards, refund panel, defaults, hint, buttons) | `.field-kit/proof/AC5-refund-panel.png` — คืนลูกค้า ฿120.00, "คืนเงินส่วนที่เหลือ ฿120.00", โอนคืน selected |
| 6 | ✅ | AC 6 (inline error with 0 requests; refund body; Toast; closes; drawer; 1 request) | `.field-kit/proof/AC6-refund-note-required.png` — "ระบุวิธีคืนเงินและหมายเหตุ" · `.field-kit/proof/AC6-toast-refund-120.png` — Toast "ปิดบิลแล้ว · คืนลูกค้า ฿120.00", drawer ชำระครบแล้ว |
| 7 | ✅ | AC 7 (rows, no cards / panel, body without refund, Toast, closes) | `.field-kit/proof/AC7-deposit-equals-bill.png` — ชำระเพิ่ม ฿0.00, [ปิดบิล (หักมัดจำ)] · `.field-kit/proof/AC7-toast-deposit-taken.png` — "ปิดบิลแล้ว · หักมัดจำ ฿1,240.00" |
| 8 | ✅ | AC 8 (warning Alert, refetched ชำระแล้ว ฿600.00 / คงเหลือ ฿640.00, no หักมัดจำ, still choose) | `.field-kit/proof/AC8-deposit-already-applied.png` — Alert "มัดจำนี้หักไปแล้ว" + description, method cards |
| 9 | ✅ | AC 9 (Alert, คืนลูกค้า ฿100.00, fields kept, second body with amount 100.00 and a new key, Toast) | `.field-kit/proof/AC9-bill-changed-100.png` — ยอดรวม ฿1,260.00, คืนลูกค้า ฿100.00, คืนเงินสด + note kept, Alert "ยอดเปลี่ยนแล้ว — โหลดบิลใหม่" |
| 10 | ✅ | AC 10 (alert in `main`, no failure line, buttons gone, sheet opens); unit `PayScreen.test.tsx` P-8 case | `.field-kit/proof/AC10-guest-needs-cashier.png` — "มีมัดจำ — เรียกพนักงานเพื่อชำระ", [เรียกพนักงานมาชำระ] · `.field-kit/proof/AC10-guest-call-staff-sheet.png` — sheet "เรียกพนักงาน" |
| 11 | ✅ | AC 11 ×2 (dialog box inside 390 / 1024, no inner horizontal scroll, button in viewport) | `.field-kit/proof/AC11-refund-390-top.png` · `.field-kit/proof/AC11-refund-390-button.png` · `.field-kit/proof/AC11-refund-1024-top.png` · `.field-kit/proof/AC11-refund-1024-button.png` |

## Disclosures
- **Spec vs reality gaps:** the checkout dialog clipped tall content (see *Questions*); fixed with `Modal.Body`. Brief §11 step 7 (390 / 1024) needed no code of its own: AC 11 went green with step 5's scroll fix, so there is no step 7 commit.
- **Compromises:** owner settings set through the API in the run proof (not this brief's screens), as BRIEF-136 did. The live refund-panel shot still shows the order Toast from the step before; the settled reference is the mock-build `AC5-refund-panel.png`.
- **Branch rebuild (Field OK in session, "Rebuild + force-push"):** the worktree had been seeded at Rev 3 before the brief check gap was found; the planner's Rev 4 then landed as a second Ready commit (`b90e823`) without `Approved-by: <owner> (session)`, which `check-lock.sh` refuses per commit. The branch was rebuilt from `47cf661`: one seed `d8bbd71 docs(BRIEF-137): Ready — Rev 4`, then the same lock, step and `design.md` commits cherry-picked, then the same `main` merge, and pushed with `--force-with-lease`. `git diff` between the old head `500bede` and the new head `c7260f4` is empty. Old → new: lock `f2f667a` → `f88009e`, steps `ce25f28 fca7c15 8a4cf36 96bfbd5 48b5079 85c9192` → `67fdab4 5f62501 dcbd9ee 69a42bd 831cff3 f1c45a1`, `design.md` `a0f9430` → `167b706`. The old history is kept locally on branch `brief137-backup`.
- **Callers affected:** `createPayment` (one POS caller, `useCheckout.ts`); `pendingPayment` (also `SessionBody.tsx:35` — unchanged behaviour for single-part attempts, unit-tested); the mock payment handlers (POST / cancel / mark-paid / verify-slip) — `payment.spec.ts`, `payment-slip.spec.ts`, `customer-pay.spec.ts`, every web unit test green; `CheckoutNotice` gains `role="alert"` on today's Alerts too (P-6) — no locked spec counts alerts in the checkout; the `Modal.Body` wrap in `CheckoutModal.tsx` applies to every checkout phase (choose, QR, manual confirm, paid), and those phases are covered by `payment.spec.ts`, `payment-slip.spec.ts` and `CheckoutModal.test.tsx`, all green.
- **Files outside the code map** (brief §4 / §9):
  - `app/frontend/src/app/pos/tables/_components/checkout/CheckoutModal.tsx` — passes the controller to `CheckoutChoose` and wraps the body in `Modal.Body` (the clipping fix above).
  - `app/frontend/src/app/pos/tables/_components/checkout/CheckoutModal.test.tsx` — the P-3 resume unit case P-3 asks for ("`CheckoutModal.test.tsx` style").
  - `app/frontend/src/app/customer/pay/_components/PayScreen.test.tsx` — the P-8 unit case.
  - Sizes: `checkout/useCheckout.ts` 214 → 261 lines and `mocks/handlers.ts` 938 → 1007 (both in the code map; no `max-lines` rule; FE-30 names components / pages).
  - `checkout/CashPanel.tsx` (code map: "prop only") was not edited — it already takes `remaining`; `CheckoutChoose` passes the rest.
- **Out-of-scope defects found:** none new (DEFECT-023 was already logged).
- **Living docs updated / env keys / migrations to run:** `docs/features/events-reservations/design.md` per §9 (code map row, W7 built, As-is line) in `167b706`. No env keys, no migrations.
