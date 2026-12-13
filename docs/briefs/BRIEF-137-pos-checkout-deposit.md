# BRIEF-137 — Checkout takes a booking's paid deposit off the bill: staff collect the rest, or record the refund of what is left over; a guest who tries to self-pay is sent to the cashier (events W7)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) R10, R15 · flow row 10 · [design](../features/events-reservations/design.md) *Contracts* P3 + PS2 line · *Slices* W7 / E⑦ · [ui](../features/events-reservations/ui.md) Screen × State row *Checkout* (co·1 – co·4, pos390·7) · Action table row *Checkout with deposit* · PS2 |
| **Status** | Ready · **Revision** 4 |
| **Depends on** | BRIEF-109 (E⑦ checkout-with-deposit API, merged) · BRIEF-136 (W6, merged #209) |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-21 `checkout` rev 6, approved 2026-12-10, snapshot `docs/features/events-reservations/design-source/CD-20/`) |
| **Run with** | build: strongest / high · audit: standard / high |
| **Flags** | none hard (web on the built E⑦ API; the server computes the change, checks the refund amount and applies the deposit in its own transaction) · **owner-accepted oversize**: two surfaces — POS checkout + one AC on the guest pay page (Field, in session, 2026-12-13: "Include it") |

## 1. Goal
A guest whose booking deposit was paid arrives, the visit opens from the booking, and at checkout the bill shows "หักมัดจำ −฿600.00". If the deposit is less than what is left, staff collect only the rest ("ชำระเพิ่ม ฿640.00") by the usual QR or cash. If the deposit covers the bill, staff close the bill and — when the deposit is larger — record how the change goes back to the guest (โอนคืน / คืนเงินสด + a required note). A stale deposit or a bill that changed under the cashier is refused by the server and the screen reloads the bill. A guest who taps "สร้าง QR พร้อมเพย์" on their phone for such a bill is told to call staff. Requirements: R10, R15; design P3 / PS2; DR-039, DR-053.

## 2. Scope
**In:**
- **Deposit lines** in the POS checkout summary when `visit.deposit` is `paid` and above ฿0 (co·1, co·2).
- **Deposit < what is left:** pay the rest with the existing methods (QR PromptPay · เงินสด; manual confirm stays reachable from the QR screen as today); the request carries `reservationPaymentId`; the held deposit part is never shown or acted on (P-3).
- **Deposit ≥ what is left:** no method cards; close the bill with one request; when the deposit is larger, the refund panel (method + required note, amount = the change) (co·2, PS2).
- **Refusals:** `DEPOSIT_ALREADY_APPLIED` (co·3), `BILL_CHANGED`, the refund `VALIDATION_ERROR` — each reloads the bill (P-6).
- **Guest pay page:** `DEPOSIT_NEEDS_CASHIER` shows the server's message and a call-staff button instead of the QR button (P-8).
- Mocks (E⑦ rules, controls), unit tests, Playwright spec, 390 (pos390·7), 1024 (co·4).

**Out:** the board's header "บิล · โต๊ะ 2+3 · คุณบี 6 คน · เปิด 20:02 จากการจอง" — the visit carries no booking name or link, so the header stays "ชำระเงิน — {seatLabel}" · the deposit's paid time and method "(QR · 19:12)" — `VisitDeposit` has neither (same as BRIEF-136 P-8) · the board's third method card "โอน (ยืนยันเอง)" on the choose step — manual confirm stays after the QR, as the locked `payment.spec.ts` drives it · the arrival Toast from the board · how the payments centre (`/pos/payment`) lists a held deposit part · any backend, contract or schema change.

## 3. Acceptance Criteria
Fixture: the mock floor's T3 visit (`20000000-0000-4000-8000-000000000003`, one order, bill total ฿1,240.00, nothing paid). Deposit set by the control in §6.
| AC | When | Then |
|---|---|---|
| 1 | No deposit (default) → T3 → ชำระเงิน | the summary is today's (โต๊ะ · รายการ · ยอดรวม · ชำระแล้ว · คงเหลือ ฿1,240.00), no row named หักมัดจำ, method cards and [สร้าง QR] as today |
| 2 | Deposit ฿600.00 paid → ชำระเงิน | the line "มัดจำหักจากบิลนี้" under the h2; rows … คงเหลือ ฿1,240.00 · หักมัดจำ −฿600.00 · ชำระเพิ่ม ฿640.00 (accent); "ชำระส่วนที่เหลือด้วย" above the method cards; no refund panel |
| 3 | AC 2 → [สร้าง QR] | one `POST /visits/:id/payments` with body `{method: "promptpay", mode: "merge", reservationPaymentId: "e7000000-0000-4000-8000-000000000001"}` and an Idempotency-Key; the QR screen shows ฿640.00 (never the ฿600.00 held part); Escape closes the dialog; reopen ชำระเงิน → the same ฿640.00 QR screen (resume, P-3); ยืนยันด้วยตนเอง → ลูกค้าโอนเข้าบัญชีร้านโดยตรง → ยืนยันว่าชำระแล้ว → "ชำระแล้ว ฿640.00"; ไปที่สรุป → drawer "ชำระครบแล้ว" |
| 4 | AC 2 → เงินสด, "รับเงินมา (ไม่บังคับ)" 600 · then 700 → [รับเงินสด] | 600: [รับเงินสด] disabled (short against ฿640.00) · 700: "เงินทอน ฿60.00"; one POST with `{method: "cash", mode: "merge", reservationPaymentId: …}` → dialog closes, drawer "ชำระครบแล้ว" |
| 5 | Deposit ฿1,360.00 → ชำระเงิน | the line "บิลต่ำกว่ามัดจำ → คืนส่วนที่เหลือ" under the h2; rows … หักมัดจำ −฿1,360.00 · คืนลูกค้า ฿120.00 (accent); no method cards; refund panel "คืนเงินส่วนที่เหลือ ฿120.00", radios โอนคืน (selected) · คืนเงินสด, field "หมายเหตุการคืน (ต้องใส่)", hint "แคชเชียร์บันทึกได้ · เลือกวิธีและใส่หมายเหตุก่อนปิดบิล", buttons [ยกเลิก] [ปิดบิล + บันทึกการคืน] |
| 6 | AC 5 → [ปิดบิล + บันทึกการคืน] with an empty note · then note "โอนคืน KBank x1234" → press | inline "ระบุวิธีคืนเงินและหมายเหตุ", no request · one POST with `{method: "cash", mode: "merge", reservationPaymentId: …, refund: {method: "transfer", note: "โอนคืน KBank x1234", amount: "120.00"}}` → Toast "ปิดบิลแล้ว · คืนลูกค้า ฿120.00", dialog closes, drawer "ชำระครบแล้ว" |
| 7 | Deposit ฿1,240.00 → ชำระเงิน → [ปิดบิล (หักมัดจำ)] | rows … หักมัดจำ −฿1,240.00 · ชำระเพิ่ม ฿0.00; no method cards, no refund panel; one POST with `{method: "cash", mode: "merge", reservationPaymentId: …}` (no `refund`) → Toast "ปิดบิลแล้ว · หักมัดจำ ฿1,240.00", dialog closes |
| 8 | Deposit ฿600.00 + control `staleDeposit` → [สร้าง QR] | 409 → warning Alert "มัดจำนี้หักไปแล้ว" + "โหลดบิลใหม่แล้ว — ตรวจยอดก่อนชำระอีกครั้ง"; the bill is refetched: ชำระแล้ว ฿600.00, คงเหลือ ฿640.00 and no หักมัดจำ row (the deposit is `applied`); still on the choose step |
| 9 | Deposit ฿1,360.00 + control `billChanged` → note "คืนเงินสดแล้ว", คืนเงินสด → press · press again | 409 → warning Alert "ยอดเปลี่ยนแล้ว — โหลดบิลใหม่" + "ตรวจยอดคืนใหม่แล้วกดปิดบิลอีกครั้ง"; the refetched bill shows คืนลูกค้า ฿100.00 and "คืนเงินส่วนที่เหลือ ฿100.00", คืนเงินสด and the note kept · second POST has `refund: {method: "cash", note: "คืนเงินสดแล้ว", amount: "100.00"}` and a different Idempotency-Key → Toast "ปิดบิลแล้ว · คืนลูกค้า ฿100.00" |
| 10 | Guest phone, control `needsCashier` → order one item → ชำระเงิน → [สร้าง QR พร้อมเพย์] | inside `main`: alert "มีมัดจำ — เรียกพนักงานเพื่อชำระ"; no "สร้าง QR ไม่สำเร็จ ลองอีกครั้ง"; [สร้าง QR พร้อมเพย์] and [จ่ายเงินสด] gone; [เรียกพนักงานมาชำระ] → the call-staff sheet "เรียกพนักงาน" opens (the header's icon button "เรียกพนักงาน", `CallStaffButton.tsx:15`, is outside `main` and unchanged) |
| 11 | 390 and 1024 with deposit ฿1,360.00 | the checkout dialog with the refund panel lies inside the viewport width and has no horizontal scroll of its own; [ปิดบิล + บันทึกการคืน] is in the viewport (pos390·7, co·4). The page width is not checked (DEFECT-023, the POS top bar at 390) |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/src/app/pos/tables/_components/checkout/deposit.ts` (new, + test) | pure rules: `depositView(visit)` (P-2), `actingPart(attempt)` (P-3), refund form check (P-5), Toast and Alert copy |
| `checkout/payment.ts:6-13` (+ test cases in `deposit.test.ts`) | `pendingPayment` returns only an acting part (P-3) — also used by `SessionBody.tsx:35` |
| `checkout/CheckoutSummary.tsx` | deposit rows (P-2) |
| `checkout/CheckoutChoose.tsx` · `checkout/RefundPanel.tsx` (new) · `checkout/CashPanel.tsx` (prop only) | heading line, "ชำระส่วนที่เหลือด้วย", cash against the rest, refund panel, close-bill buttons (P-4, P-5) |
| `checkout/CheckoutNotice.tsx` · `checkout/useCheckout.ts` · `checkout/checkout-phase.ts` | request body, acting part, refusals, key clearing, Toasts (P-3 – P-7) |
| `app/frontend/src/lib/api/payments.ts:17-19` | `createPayment(visitId, body: CreatePayment, key)` — the one caller is `useCheckout.ts` |
| `app/frontend/src/mocks/checkout-deposit.ts` (new, + test) · `app/frontend/src/mocks/handlers.ts` (`resetFloor` :332, `billFor` :495-501, `detailFor` :582-599, `attemptOf` :619, `attemptsFor` :629-644, POST payments :812-836, cancel / mark-paid / verify-slip :885-935) | P-9 |
| `app/frontend/src/mocks/customer.ts` (`customerMockControls` :185, POST :251) | `needsCashier()` (P-9) |
| `app/frontend/src/app/customer/_hooks/usePayActions.ts` · `app/frontend/src/app/customer/pay/_components/{IntentView,PayScreen}.tsx` | P-8 |
| `app/frontend/e2e/checkout-deposit.spec.ts` (new) | §6 |
| `docs/features/events-reservations/design.md` (§9) | last step sync |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/events-reservations/requirements.md` | R10, R15 · Flow row 10 | rules |
| `docs/features/events-reservations/design.md` | *Contracts* P3 + the PS2 line · *Rules* (deposit becomes a payment only at checkout) · I-2 · *Slices* E⑦, W7 | API + rules |
| `docs/features/events-reservations/ui.md` | Screen × State row *Checkout* · Action table row *Checkout with deposit* · Behaviour decisions PS2 | behaviour |
| `docs/features/events-reservations/design-source/CD-20/project/Screen.dc.html` | object `CO` (checkout lines, refund block, applied alert) · `PosPhone.dc.html` ·7 · `Checkout.dc.html` (state list) | look + copy |
| `app/backend/src/modules/payment/application/deposit-checkout.ts` (whole file) · `payment.service.ts:160-192` · `infrastructure/http/payments.controller.ts:35-58` | parts, order of checks, error codes and copy, `payments:create` | mock rules |
| `app/packages/contracts/src/schemas/payments.ts:20-40, 62-76` · `visits.ts:77-89` | `Payment`, `CheckoutRefundSchema`, `CreatePaymentSchema`, `VisitDepositSchema` | bodies |
| `app/frontend/src/app/pos/tables/_components/checkout/**` · `SessionBody.tsx:30-80` | today's checkout | extend |
| `app/frontend/e2e/payment.spec.ts` · `customer-pay.spec.ts:1-40` | how specs open checkout and the guest pay page | spec pattern |
| `docs/handoffs/BRIEF-136.md` | *Builder's choices*, *Questions* | lessons |

## 5. Gates
**Setup** (zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Local gates** (affected checks + this brief's acceptance e2e, workers capped, heavy runs through `run.sh --heavy`):
```bash
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend exec playwright test e2e/checkout-deposit.spec.ts e2e/payment.spec.ts e2e/payment-slip.spec.ts e2e/customer-pay.spec.ts --workers=2
bash scripts/field-kit/check-bans.sh origin/main
```
**CI** (full suite on every push, read with `ci-wait.sh`): contracts, backend, web unit and e2e, OpenAPI, mobile typecheck, lock, bans. No backend or contract file changes in this brief.

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits the test file only as `test(BRIEF-137): acceptance (red)`. Locked from then on. Open checkout as `payment.spec.ts:3-8` does (`/pos/tables` → T3 → drawer "โต๊ะ T3" → ชำระเงิน → `getByRole("dialog").last()`). Controls in `sessionStorage "pos-mock-checkout"` set before load with `addInitScript`. Request bodies and headers from `page.waitForRequest` on `POST …/visits/…/payments` (`request.postDataJSON()`); "no request" by counting those requests. AC 10 red at Step 0 is the missing `needsCashier` control (a TypeError) — record it in the handoff as the expected red. Summary rows by `getByRole("term")` / `getByRole("definition")` pairs or by row text — exact strings as in §3. Locators `exact: true` where a name is a prefix of another (FE-52: "ปิดบิล (หักมัดจำ)" vs "ปิดบิล + บันทึกการคืน", "ชำระเงิน" vs the dialog name). Toasts via `getByRole("alertdialog", { name, exact: true })` (`bookings.spec.ts:98`); Alerts via `getByRole("alert").filter({ hasText })`. Guest test as `customer-pay.spec.ts:16-24` (`orderOne`), then `page.evaluate(() => window.__customerMock.needsCashier())` before tapping; AC 10 locators scoped to `page.getByRole("main")`. Close the checkout dialog with `page.keyboard.press("Escape")`. The h2 lines are `<p>`, asserted with `getByText(…, { exact: true })`. 390 / 1024: `page.setViewportSize`; measure the checkout dialog, not the document: its `boundingBox()` has `x >= 0` and `x + width <= viewport width`, `scrollWidth <= clientWidth` on the dialog node, and [ปิดบิล + บันทึกการคืน] `toBeInViewport()`. The document width is not asserted: the POS top bar makes every `/pos` page wider than 390 (DEFECT-023, not this brief); the dialog renders outside `main`, so it takes the role `main` has in BRIEF-107 / 112 / 113 / 136.

**Control** `sessionStorage "pos-mock-checkout"` = JSON `{ deposit: "600.00" | "1240.00" | "1360.00"; staleDeposit?: true; billChanged?: true }` — puts a `paid` deposit (`reservationPaymentId "e7000000-0000-4000-8000-000000000001"`) on T3's visit; no key → no deposit (every earlier spec unchanged). Guest: `customerMockControls.needsCashier()`.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | no control | open checkout | today's summary, no หักมัดจำ | `app/frontend/e2e/checkout-deposit.spec.ts` |
| 2–4 | deposit 600.00 | summary; QR → close → reopen → manual confirm; cash short / enough | rows, body, ฿640.00 QR on resume, change, drawer | same |
| 5–7 | deposit 1360.00 / 1240.00 | refund panel; empty note; refund; equal deposit | rows, inline error with 0 requests, bodies, Toasts | same |
| 8–9 | `staleDeposit` · `billChanged` | submit · submit twice | Alerts, refetched rows, kept fields, second body + new key | same |
| 10 | guest, `needsCashier` | สร้าง QR พร้อมเพย์ | alert, buttons, sheet | same |
| 11 | 390 · 1024, deposit 1360.00 | open checkout | dialog box inside the viewport, no inner horizontal scroll, button in viewport | same |

## 7. Run proof  *(runproof)*
As BRIEF-136 §7 (throwaway DB `bar_proof_137`, throwaway Redis, API `:3011` with demo login and `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA`, web `:3010` with mocks off, `seed:venue`, `seed:menu`; owner sets PromptPay and มัดจำต่อคน 100). One public seat request for **today**, 2 guests, about one hour ahead (BRIEF-129 §7 form) → staff confirm with the pre-filled ฿200 → deposit sheet → บันทึกเอง → เงินสด → "จ่ายแล้ว" → [ลูกค้ามาแล้ว] (the visit opens on the booked seat) → order one menu item under ฿200 on that seat → ชำระเงิน: screenshot the deposit rows and refund panel → คืนเงินสด, note "ทดสอบคืนเงิน" → ปิดบิล + บันทึกการคืน. Then:
```bash
curl -s -c /tmp/s137 -H 'content-type: application/json' -d '{"role":"staff"}' localhost:3011/api/auth/demo-login >/dev/null
VISIT_ID=…   # the visit id from the network tab or GET /api/tables
curl -s -b /tmp/s137 "localhost:3011/api/visits/$VISIT_ID" | jq '{deposit: .data.deposit, bill: .data.bill, parts: [.data.payments[].parts[] | {amount, status, method}]}'
psql bar_proof_137 -c "select amount, method, note from payment_refund;"
```
Expected: `deposit.status "applied"`, `bill.remaining "0.00"`, one completed part of the bill amount, one `payment_refund` row (200.00 − item price, `cash`, "ทดสอบคืนเงิน"). **Narrowing allowed:** if the request form refuses a same-day time, create the request with the public API for today and record the command; if the arrive is refused, stop and report (no workaround in the DB). The deposit < bill path is proven by the e2e mocks (AC 2–4). Record raw output. Screenshots: one per screen AC from the e2e run, plus the live ones, all settled.

## 8. UI  *(ui)*
`screens` — CD-21 `checkout` (co·1 deposit < bill, co·2 refund ฿120, co·3 `DEPOSIT_ALREADY_APPLIED`, co·4 1024), `pos · 390` ·7. HeroUI v3 + DS tokens; copy from `Screen.dc.html` `CO` unless a P-item says otherwise. Not on the boards, decided here: the summary keeps today's rows and adds the deposit rows below them (P-2), the close-bill button when the deposit equals the bill (P-4), the `BILL_CHANGED` Alert (P-6), the guest message (P-8). Token drift `docs/features/stock/ui.md` D1 / D2 applies (FE-10).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:**
  - `docs/features/events-reservations/design.md` — last step only: Code map gains a row "| `app/frontend/src/app/pos/tables/_components/checkout/**` · `app/frontend/src/app/customer/pay/**` | checkout with a deposit, refund of the rest, guest `DEPOSIT_NEEDS_CASHIER` — BRIEF-137 |" after the `app/frontend/src/app/pos/reservations/**` row; *Slices* W7 cell "Checkout with a deposit" → "Checkout with a deposit · **built — BRIEF-137**"; As-is line (`design.md:15`): replace from `screens:` to the end of the line with "screens: W1, W4, W5, W6, W7, W8 built (W1 BRIEF-111, 112 · W4 BRIEF-116 · W5 BRIEF-129 · W6 BRIEF-136 · W7 BRIEF-137 · W8 BRIEF-115); W2, W3 not yet."
  - No e2e file changes: `payment.spec.ts`, `payment-slip.spec.ts`, `customer-pay.spec.ts` run with no deposit and must stay green as they are.
- **Pre-decided:**
  - **P-1 request** — `createPayment(visitId, body, key)` posts `CreatePayment`. No usable deposit → `{method, mode: "merge"}` exactly as today. Usable deposit → `reservationPaymentId: visit.deposit.reservationPaymentId` always; deposit < what is left → `method` from the method cards; deposit ≥ what is left → `method: "cash"` (the server makes no QR and skips the PromptPay check on this path, `payment.service.ts:182-187`; the stored method is the deposit's) plus `refund: {method, note: note.trim(), amount: change}` only when change > 0. *Source: E⑦ contract + code (BRIEF-109).*
  - **P-2 deposit rows** — usable deposit = `visit.deposit` with `status "paid"` and amount > 0; `status "applied"` or null → today's checkout, unchanged (an applied deposit is already in `bill.paid`). `left` = `bill.remaining` (the server does not subtract the deposit). Summary: today's five rows (คงเหลือ loses its accent), then "หักมัดจำ" "−{formatTHB(deposit)}", then the accent row: "ชำระเพิ่ม" `left − deposit` when deposit ≤ left (฿0.00 when equal), else "คืนลูกค้า" `deposit − left`. A line under the h2: "มัดจำหักจากบิลนี้" when deposit ≤ left, "บิลต่ำกว่ามัดจำ → คืนส่วนที่เหลือ" when deposit > left. Satang math with `lib/utils/money` (as `payment.ts`). *Source: board `CO` lines; keeping the existing rows: Cowork proposal (the locked specs read the dialog by its name only).*
  - **P-3 acting part** — the part staff act on is the attempt's part with `partNo === partCount` (part 2 of a held pair; part 1 of every other attempt). `actingPart` is used for the create reply (today `parts[0]`, `useCheckout.ts:100`), the `PAYMENT_IN_FLIGHT` details (`:83`) and `pendingPayment` (resume, and `SessionBody.tsx:35`). The held deposit part (part 1 of 2) is never shown, cancelled or confirmed — the server refuses it (`deposit-checkout.ts:76-79`) and moves it with part 2. A held pair whose part 2 is `completed` means the whole bill is paid (cash). **Resume:** when a create reply's acting part is `pending`, invalidate `["visits", visitId]` and `["tables"]` (today only a completed reply refreshes, `useCheckout.ts:109-113`, so a reopened checkout boots on the cached visit with no payments and shows the choose step instead of the QR); unit case in `useCheckout` or `CheckoutModal.test.tsx` style. *Source: E⑦ code (DR-053); resume fix: Dry Run finding, Cowork proposal.*
  - **P-4 choose step** — deposit < left: label "ชำระส่วนที่เหลือด้วย" above today's `MethodCards`; `CashPanel` and `cashShort` use the rest (`left − deposit`), so change is against ฿640.00; buttons as today. Deposit ≥ left: no method cards and no cash panel; deposit > left → `RefundPanel` + [ยกเลิก] [ปิดบิล + บันทึกการคืน]; deposit = left → [ยกเลิก] [ปิดบิล (หักมัดจำ)]. *Source: board `CO`; equal-case button: Cowork proposal.*
  - **P-5 refund panel** — heading "คืนเงินส่วนที่เหลือ {formatTHB(change)}"; `RadioGroup` aria-label "วิธีคืนเงิน": "โอนคืน" → `transfer` (default) · "คืนเงินสด" → `cash`; `TextField` label "หมายเหตุการคืน (ต้องใส่)", placeholder "เช่น โอนคืน KBank xxx-x-x1234", max 500; hint "แคชเชียร์บันทึกได้ · เลือกวิธีและใส่หมายเหตุก่อนปิดบิล". Press with a blank note (after trim) → inline field error "ระบุวิธีคืนเงินและหมายเหตุ" (the contract's message), no request; over 500 → "หมายเหตุยาวเกิน 500 ตัวอักษร". Method and note survive a bill reload (P-6). Permission: none beyond `payments:create`, which opening checkout already needs (the route's only gate, `payments.controller.ts:36`; ui.md PS2 says "cashier"). *Source: board `CO.refund`, PS2 (Field, 2026-12-10), contract messages.*
  - **P-6 refusals** — `DEPOSIT_ALREADY_APPLIED` 409 → warning Alert title "มัดจำนี้หักไปแล้ว", description "โหลดบิลใหม่แล้ว — ตรวจยอดก่อนชำระอีกครั้ง". `BILL_CHANGED` 409 → warning Alert title "ยอดเปลี่ยนแล้ว — โหลดบิลใหม่", description "ตรวจยอดคืนใหม่แล้วกดปิดบิลอีกครั้ง". Both: invalidate `["visits", visitId]` and `["tables"]`, stay on (or return to) the choose step, the Alert stays until the next submit. Every `CheckoutNotice` Alert carries `role="alert"` (HeroUI `Alert` sets none; precedent `SessionBody.tsx:61`). `VALIDATION_ERROR` 400 → danger Alert with the server message. `PAYMENT_IN_FLIGHT`, `NOTHING_TO_PAY`, `PROMPTPAY_NOT_SET`, network → as today. *Source: board `CO` applied alert (title); descriptions: Cowork proposal (no applied time on the visit).*
  - **P-7 key and success** — the Idempotency-Key is kept only to retry the identical body after a network fault; it is cleared on any server answer other than success-or-network, and on any change of method, refund method or note (a changed body under an old key is `IDEMPOTENCY_KEY_REUSED`). Deposit ≥ left, completed reply → Toast success "ปิดบิลแล้ว · คืนลูกค้า {change}" (change > 0) or "ปิดบิลแล้ว · หักมัดจำ {deposit}", then today's refresh + close. Deposit < left → today's paths (QR screen, cash closes, `PaymentResult` shows part 2's amount). *Source: Cowork proposal; key rule from today's `useCheckout.ts:75-78` + the server's idempotency check.*
  - **P-8 guest** — `usePayActions` keeps `needsCashier` (true after `create` fails with `DEPOSIT_NEEDS_CASHIER`; not counted as `failed`). `IntentView` with `needsCashier`: `<p role="alert">` "มีมัดจำ — เรียกพนักงานเพื่อชำระ" and one button "เรียกพนักงานมาชำระ" (own name — the header already has an icon button "เรียกพนักงาน"; opens the same `CallStaffSheet` as จ่ายเงินสด, `initialReason "bill"`) in place of [สร้าง QR พร้อมเพย์] and [จ่ายเงินสด]. Lasts until the page reloads. *Source: E⑦ error copy; Field, in session, 2026-12-13 ("Include it"); layout: Cowork proposal.*
  - **P-9 mock rules** (from `deposit-checkout.ts` / `payment.service.ts`), state and controls in `mocks/checkout-deposit.ts`, read from `sessionStorage "pos-mock-checkout"` when a handler runs (so `addInitScript` before `goto` is enough, as `reservations.ts:30, 52, 445`); a used one-shot flag is written back without it; `resetCheckoutDeposit()` (clears the state and that key) is called from `resetFloor`. Only T3's visit carries the deposit (`method "promptpay"`, `confirmedVia "slip_verify"`). `detailFor` returns `deposit: {reservationPaymentId, amount, status}` while `paid` / `applied`, else null. `POST /visits/:id/payments` (the idempotency body string now includes `reservationPaymentId` and `refund`), after today's in-flight and nothing-to-pay checks: `staleDeposit` → 409 `DEPOSIT_ALREADY_APPLIED` "มัดจำนี้ถูกใช้ไปแล้ว — โหลดบิลใหม่", the deposit becomes `applied` and the bill's paid rises by the deposit (remaining falls by it), flag used; a given `reservationPaymentId` that is not the paid deposit → the same 409. Deposit ≥ remaining: change = deposit − remaining; change > 0 and no `refund` → 400 `VALIDATION_ERROR` "ระบุวิธีคืนเงินและหมายเหตุ"; `billChanged` → the visit's bill total and remaining rise by 20.00 (a per-visit extra amount added in `billFor`), 409 `BILL_CHANGED` "ยอดเปลี่ยนแล้ว — โหลดบิลใหม่", flag used; `refund.amount` ≠ change → the same 409; else one completed part (partNo 1 of 1, amount = remaining, the deposit's method and `confirmedVia`), bill paid, deposit `applied`. Deposit < remaining: one attempt of two parts — part 1 (amount = deposit, the deposit's method, `pending`, no QR) and part 2 (remaining − deposit, the requested method; cash → both `completed` and the deposit `applied`; promptpay → `pending` with today's QR payload and expiry). `attemptOf` / `attemptsFor` return every part ordered by `partNo`, attempt `total` = the sum of the parts (today `parts[0].amount`, :641). On part 2: cancel → both `cancelled` with the same reason; mark-paid / verify-slip → both `completed`, the deposit `applied`; the bill's paid = deposit + part 2 and remaining 0.00. Acting on part 1 → 409 `INVALID_STATE_TRANSITION`. A cancel puts back the full remaining (today's `settle(…, payment.amount, …)` at :891 would put back only part 2). Guest: `customerMockControls.needsCashier()` → every `POST /customer/payments`, after the nothing-to-pay and in-flight checks (server order, `payment.service.ts:162-166`), answers 409 `DEPOSIT_NEEDS_CASHIER` "มีมัดจำ — เรียกพนักงานเพื่อชำระ" until `resetCustomer`. *Source: E⑦ code (BRIEF-109).*

## 10. Dry Run — walk the build steps (before Ready)
Walk by a fresh subagent on `origin/main` 47cf661 (2026-12-13), read-only. Every gap closed in Rev 2:
| Step | Gap found | Closed by |
|---|---|---|
| 0 | AC 10 red is a TypeError (control added at Step 1) · "เรียกพนักงาน" already names the header's icon button (`CallStaffButton.tsx:15`) · AC 4 label is "รับเงินมา (ไม่บังคับ)" (`CashPanel.tsx:19`) · the QR screen has no close button (only ยกเลิก QR, which cancels) · the h2 line's role | §6 (expected red recorded; Escape; `<p>` + exact text); AC 10 + P-8 own name "เรียกพนักงานมาชำระ", scoped to `main`; AC 4 label; AC 2, 5 wording |
| 1 | `billFor` computes the total from orders · deposit state never reset (`resetFloor`) · `posMockControls :267` unexplained · pair `total` · guest check order · `staleDeposit` left `paid` at 0 | P-9 (extra in `billFor`, `resetCheckoutDeposit`, total = sum, check order, paid rises); §4 mock row; AC 8 rows |
| 2 | `createPayment` signature breaks typecheck without its call site | Step 2 names `useCheckout.ts:98` |
| 3 | **resume fails today**: a pending create reply refreshes nothing (`useCheckout.ts:109-113`), the drawer keeps the cached visit (`useSession.ts:31`), so reopen boots to choose | P-3 resume refresh + unit case; Step 3 |
| 5 | HeroUI `Alert` has no role; `getByRole("alert")` needs one | P-6 `role="alert"` (precedent `SessionBody.tsx:61`) |
| 8 | unquoted `<visitId>` in §7 · As-is line partly replaced | §7 `$VISIT_ID` quoted; §9 "from `screens:` to the end" |
Verified by the walk (no change): T3 visit id, bill ฿1,240.00 and its drawer ชำระเงิน (`handlers.ts:179, 316-325`, `BillFooter.tsx:41-44`); every other §3 string exists as written (`SessionBody.tsx:74`, `CheckoutChoose.tsx:44`, `CashPanel.tsx:21`, `PromptPayPending.tsx:35, 49`, `ManualConfirm.tsx:10, 74`, `PaymentResult.tsx:11, 14`, `IntentView.tsx:38, 42, 47-49`, `CallStaffSheet.tsx:68`); locked `payment`, `payment-slip`, `customer-pay` specs and `CheckoutModal.test.tsx` / `PayScreen.test.tsx` stay green with no deposit key; one POS caller of `createPayment`; per-request sessionStorage reads work in MSW browser handlers; Toast locator pattern; server error codes, copy, check order and the `payments:create`-only gate match P-1, P-5, P-9; fixture arithmetic (640, 120, 100, change 60, 600 short).
Whole-brief: **A** gates exist, `check-brief.sh` pass · **B** BRIEF-109 and BRIEF-136 (#209) merged; no open `feat/` / `fix/BRIEF-*` branch touches these files · **C** CD-20 snapshot unchanged since BRIEF-136 · **D** run proof feasible (same-day request narrowing allowed and reported) · **E** every Read list section exists.
`Reviewed: subagent · standard · BR gaps 17 closed · 2026-12-13`
**Rev 4 (builder brief check, 2026-12-13):** AC 11 / §6 asked for `document.documentElement.scrollWidth <= innerWidth` at 390, which no `/pos` page meets (top bar 522 px, page 610–668 px — DEFECT-023). Closed by measuring the checkout dialog (Field, in session: "pick A"); fixing the top bar stays with DEFECT-023.

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write `checkout-deposit.spec.ts` from §6 → run red (assertions) → lock commit, spec only | red output in handoff |
| 1 | Mock rules and controls (P-9) in `mocks/checkout-deposit.ts` + handler wiring + `customerMockControls.needsCashier` (+ mock test against the contracts) | unit green; `payment.spec.ts`, `payment-slip.spec.ts`, `customer-pay.spec.ts` green |
| 2 | `createPayment` body signature (P-1) with its one call site `useCheckout.ts:98` in the same commit + pure rules `deposit.ts`, `pendingPayment` / `actingPart` (P-2, P-3, P-5) with unit tests | typecheck + unit green |
| 3 | Summary rows + choose step for deposit < left (P-2 – P-4), the acting part and the resume refresh in `useCheckout` (P-3) | AC 1–4 green |
| 4 | Refund panel, close-bill buttons, Toasts, key rule (P-4, P-5, P-7) | AC 5–7 green |
| 5 | Refusals (P-6) | AC 8–9 green |
| 6 | Guest message (P-8) | AC 10 green |
| 7 | 390 / 1024 | AC 11 green |
| 8 | Local gates + run proof + settled screenshots; `design.md` sync per §9 | all green, CI green on S, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 4 | 2026-12-13 | Builder brief check gap: AC 11 / §6 measure the checkout dialog, not the document (DEFECT-023); Ready (Field, in session: "pick A") |
| 3 | 2026-12-13 | Ready (Field, in session: "ready") — accepts the Cowork proposals in P-2, P-4, P-6, P-7, P-8 (equal-deposit button, refusal copy, two method cards, guest button name) |
| 2 | 2026-12-13 | Dry Run gaps closed (§10): resume refresh, guest button name, cash label, Alert role, mock reset / bill extra / pair total, §7 quoting |
| 1 | 2026-12-13 | Initial draft (Cowork) — guest page included, one brief oversize (Field, in session) |
