# BRIEF-136 — Staff take a booking's deposit on the POS (QR, slip or by hand), the owner takes the whole-bar fee, and the owner refunds or forfeits a cancelled booking's money (events W6)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) R6, R15, R17 · flow rows 5, 7, 11 · [design](../features/events-reservations/design.md) *Slices* W6 · [ui](../features/events-reservations/ui.md) CD-21 `bookings` (deposit QR, checking, `SLIP_ALREADY_USED`, record, paid, cancel refund / forfeit, no-show, staff without `event:manage`), `pos · 390` ·6 · design gap PG2 |
| **Status** | Ready · **Revision** 5 |
| **Depends on** | BRIEF-105 (E⑥ deposit / fee API, merged) · BRIEF-116 (W4, merged #197) · BRIEF-129 (W5, merged) · **Unblocks** W7 (checkout with a deposit) |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-20 / CD-21 rev 6, approved 2026-12-10, snapshot `docs/features/events-reservations/design-source/CD-20/`) |
| **Run with** | build: strongest / high · audit: standard / high |
| **Flags** | none hard (web on the built E⑥ API; amounts, slip checks and state changes stay on the server) · **owner-accepted oversize**: two flows (collect deposit / fee + resolve a cancelled booking's money) in one brief (Field, in session, 2026-12-13: "One brief, oversize") |

## 1. Goal
A booking confirmed with a deposit shows "มัดจำ ฿600 รอสลิป". Staff tap that badge and get the deposit sheet: an amount-locked PromptPay QR to send by chat, a slip check, or a by-hand record (transfer or cash). The owner does the same for a whole bar's fee. The owner can also cancel a booked whole bar. When a booking with paid money is cancelled — by staff or by the owner, seat or whole bar — it waits under a "รอคืน / ริบ" chip until an owner refunds or forfeits it. Requirements: R6, R15, R17 (no payment on the public page — all of this is POS).

## 2. Scope
**In:**
- **Deposit / fee badge as a button** on rows, cards and the warnings drawer when that money is `pending` and the person may act on it (deposit: `reservation:write`; fee: `event:manage`); a booked whole bar shows its fee badge beside the deposit badge.
- **Deposit sheet** (`bk` deposit QR, checking, `SLIP_ALREADY_USED`, record, paid; `pos390` ·6; PG2 for the fee): tabs QR PromptPay · ตรวจสลิป · บันทึกเอง.
- **"รอคืน / ริบ" chip** (owner only): cancelled bookings in the range whose deposit or fee is `paid`, each with [คืน / ริบ…] opening the **resolve dialog** (refund with method + note, or forfeit) (`bk` cancel refund / forfeit, no-show — money part).
- **Whole-bar cancel** (owner): booked whole-bar rows gain [⋯] → ยกเลิกเหมาร้าน for `event:manage`; a cancel dialog → `POST /reservations/whole-bar/:id/cancel` (Field, in session, 2026-12-13: "whole-bar cancel add it").
- Mocks (E⑥ rules, W6 fixtures, controls), unit tests, Playwright specs.

**Out:** the board's one-step owner cancel with the money choice inside (`CX` owner variant) — the W4 cancel dialog stays for everyone and the money is resolved from the chip (P-7; one path for staff- and owner-cancelled bookings, no change to BRIEF-116's locked cancel test) · editing a whole bar (owner `PATCH /reservations/whole-bar/:id`, no board) · opening the deposit sheet straight after confirm (Field, in session, 2026-12-13: the badge opens it; W5's locked confirm test stays as is) · checkout applying the deposit (W7) · any backend, contract or schema change.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | Bookings วันนี้ (clock พฤ. 10 ธ.ค. 19:56) as owner · as staff · as menu_writer is denied (W4) | คุณซี's "มัดจำ ฿200 รอสลิป" is a button for owner and staff; คุณบี's "มัดจำ ฿600 จ่ายแล้ว" is plain text; with control `w6`, คุณพลอย (booked whole bar อา. 27 ธ.ค., เดือนนี้) shows two buttons "มัดจำ ฿3,000 รอสลิป" and "ค่าเหมา ฿5,000 รอสลิป" for the owner, and for staff the deposit button plus plain fee text |
| 2 | Tap คุณซี's deposit badge | dialog "มัดจำ ฿200.00 · คุณซี 2 คน", tabs QR PromptPay (selected) · ตรวจสลิป · บันทึกเอง; one `POST /reservations/:id/deposit/qr`; a QR image named "พร้อมเพย์", "฿200.00 (ล็อกยอด)", "ส่งรูป QR ให้ลูกค้าทางแชท แล้วรอสลิป", [คัดลอกรูป QR], [ปิด] [รอสลิป] (and [แชร์] where the browser can share a file) |
| 3 | QR answers 409 `PROMPTPAY_NOT_SET` · `PAYMENT_MODE_UNAVAILABLE` | QR tab shows danger Alert "ยังไม่ได้ตั้งพร้อมเพย์ของร้าน" + "ให้เจ้าของตั้งใน ตั้งค่า › ร้าน › การชำระเงิน · ระหว่างนี้ใช้ บันทึกเอง" · "โหมดการชำระเงินนี้ยังไม่พร้อม" + the same hint; the other tabs still work |
| 4 | [รอสลิป] → ตรวจสลิป tab → choose a slip image → ตรวจสลิป | drop zone "วางรูปสลิป หรือแตะเพื่อเลือก" (click, paste or drop); "กำลังตรวจสลิป…" while checking; one `POST …/deposit/slip {image}` → dialog closes, Toast "รับมัดจำแล้ว · คุณซี ฿200.00", row "มัดจำ ฿200 จ่ายแล้ว" (no longer a button) |
| 5 | Slip refused: `SLIP_ALREADY_USED` · `SLIP_AMOUNT_SHORT` · `SLIP_SERVICE_UNAVAILABLE` | danger Alert "สลิปนี้ใช้แล้ว" · "ยอดในสลิปน้อยกว่ายอดที่ล็อก" · "ตรวจสลิปไม่ได้ชั่วคราว", each + "ขอสลิปใหม่จากลูกค้า หรือบันทึกเอง (ต้องใส่เหตุผล)"; the image is cleared, the tab stays |
| 6 | บันทึกเอง tab → โอน (ยืนยันเอง) → บันทึกว่าจ่ายแล้ว · เงินสด + note "จ่ายหน้าร้าน" · after a refused slip with an empty note | one `POST …/deposit/record {method: "promptpay"}` → Toast "รับมัดจำแล้ว · คุณซี ฿200.00", badge "จ่ายแล้ว" · body `{method: "cash", note: "จ่ายหน้าร้าน"}` · inline "ใส่เหตุผลที่บันทึกเอง", no request |
| 7 | Owner taps คุณพลอย's fee badge (`w6`) | dialog "ค่าเหมาร้าน ฿5,000.00 · คุณพลอย 40 คน", same three tabs on `…/fee/qr`, `…/fee/slip`, `…/fee/record`; a record → Toast "รับค่าเหมาร้านแล้ว · คุณพลอย ฿5,000.00", badge "ค่าเหมา ฿5,000 จ่ายแล้ว" |
| 8 | Any write answers 409 `RESERVATION_NOT_OPEN` or `INVALID_STATE_TRANSITION` (control `paidElsewhere`) | Toast "มัดจำนี้เปลี่ยนสถานะแล้ว" (fee: "ค่าเหมาร้านนี้เปลี่ยนสถานะแล้ว"), dialog closes, list refetched |
| 9 | Owner, `w6`, วันนี้ | chip "รอคืน / ริบ 1" after มาแล้ว; selecting it lists คุณคิม (cancelled 22:30, T4, "มัดจำ ฿400 จ่ายแล้ว", status "ยกเลิกแล้ว") with [คืน / ริบมัดจำ]; ทั้งหมด and the other counts are unchanged; staff see no such chip |
| 10 | Cancel คุณบี (W4 dialog, paid ฿600) as owner | row leaves the list; chip "รอคืน / ริบ 1" appears with คุณบี (no `w6` needed) |
| 11 | [คืน / ริบมัดจำ] on คุณคิม → resolve dialog → คืนมัดจำ, โอน, note "โอนคืนแล้ว" → [คืนมัดจำ ฿400.00] · (separate test) ริบมัดจำ (รายได้อื่น), เหตุ ไม่มา, no note → [ริบมัดจำ ฿400.00] · คืนมัดจำ with an empty note | dialog "มัดจำ ฿400.00 · คุณคิม 4 คน (ยกเลิกแล้ว)", info "จ่ายแล้ว — เลือกว่าจะทำอะไรกับมัดจำ"; one `POST …/deposit/refund {method: "transfer", note: "ลูกค้ายกเลิก · โอนคืนแล้ว"}` → Toast "คืนมัดจำแล้ว · คุณคิม ฿400.00", the row leaves the chip, chip hides at 0 · `POST …/deposit/forfeit {note: "ไม่มา"}` → Toast "ริบมัดจำแล้ว · คุณคิม ฿400.00" · inline "กรุณาระบุหมายเหตุการคืนเงิน", no request |
| 13 | Owner, `w6`, เดือนนี้: [⋯] on คุณพลอย → ยกเลิกเหมาร้าน · staff | the row's action buttons (by name, not the whole row — its deposit and fee badges are buttons too, P-2): [ลูกค้ามาแล้ว] and [⋯] named "เพิ่มเติม คุณพลอย (ยกเลิกเหมาร้าน)" visible; dialog "ยกเลิกเหมาร้าน · อา. 27 ธ.ค. คุณพลอย 40 คน", info "งานส่วนตัวในปฏิทินจะถูกยกเลิกด้วย", buttons [ไม่ยกเลิก] [ยกเลิกเหมาร้าน] → one `POST /reservations/whole-bar/:id/cancel` → Toast "ยกเลิกเหมาร้านแล้ว · คุณพลอย", the row leaves (its money was pending, so no chip row) · staff: [ลูกค้ามาแล้ว] visible and no button named "เพิ่มเติม คุณพลอย (ยกเลิกเหมาร้าน)" (count 0) |
| 14 | Owner, `w6`, เดือนนี้: chip → คุณนก (cancelled whole bar จ. 28 ธ.ค., deposit ฿2,000 and fee ฿5,000 paid) → [คืน / ริบค่าเหมา] → ริบค่าเหมาร้าน (รายได้อื่น) → [ริบค่าเหมาร้าน ฿5,000.00] | chip "รอคืน / ริบ 2" (คุณคิม + คุณนก); dialog "ค่าเหมาร้าน ฿5,000.00 · คุณนก 30 คน (ยกเลิกแล้ว)"; one `POST …/fee/forfeit {note: "ลูกค้ายกเลิก"}` → Toast "ริบค่าเหมาร้านแล้ว · คุณนก ฿5,000.00"; คุณนก stays with only [คืน / ริบมัดจำ], chip "รอคืน / ริบ 2" |
| 12 | 390 | the deposit sheet and the resolve dialog are bottom sheets; tabs fit; `main` fits (`pos390` ·6) |

## 4. Code map
| File | Owns |
|---|---|
| `app/frontend/src/lib/api/reservations.ts` | + `paymentQr(id, kind)`, `paymentSlip(id, kind, body)`, `paymentRecord(id, kind, body)`, `paymentRefund(id, kind, body)`, `paymentForfeit(id, kind, body)` — `kind` = `deposit` · `fee` → path segment; replies parsed with `ReservationPaymentQrSchema` / `ReservationPaymentViewSchema` |
| `app/frontend/src/mocks/reservations.ts` (+ `.test.ts`) | P-10 rules; `SeedRow` gains `fee?: {amount, status}` and `fromSeed` maps it (today `feeStatus: null`, :177); `reservationSeed` gains a separate `w6` parameter (callers at :26, :41 of the test stay valid); the QR POST has no body, so its write-log path skips `readJson` (:447); `w6` fixtures and controls (§6). `mocks/handlers.ts` untouched (BRIEF-134 draft edits it) |
| `app/frontend/src/lib/reservations/payment.ts` (new, + test) | pure rules: which badge is actionable for whom, sheet title, slip / QR / refusal copy, record and resolve form ↔ body, the "รอคืน / ริบ" filter (P-2 – P-9) |
| `app/frontend/src/lib/reservations/rows.ts:6-30, 50, 82-88` (+ test) | `BookingFilter` + `"resolve"` (`rows.test.ts:17` `filterCounts` `toEqual` gains the key); `LISTED` stays; `visibleRows` gets a resolve branch (cancelled rows bypass `listedRows`); `resolveRows`; `DEPOSIT_WORD` exported; `ChipTone` + `neutral`; `statusChip` for cancelled "ยกเลิกแล้ว" (neutral) |
| `app/frontend/src/app/pos/reservations/_components/BookingsToolbar.tsx:20-40` · `BookingsBody.tsx` | the chip (owner only, count > 0) and its rows |
| `app/frontend/src/components/reservations/DepositBadge.tsx` · `GuestCell.tsx` · `RowActions.tsx` · `BookingActionsHost.tsx` · `hooks/useBookingActions.ts` (`OpenAction`) | badge buttons; fee badge; resolve action on chip rows; the host opens the sheet / resolve dialog |
| `app/frontend/src/components/reservations/payment/**` (new: `PaymentSheet`, `QrTab`, `SlipTab`, `RecordTab`, `ResolveDialog`, field parts) | the deposit / fee sheet and the resolve dialog |
| `app/frontend/src/hooks/usePaymentSheet.ts` · `useResolvePayment.ts` (new) | QR fetch, slip / record / refund / forfeit mutations, refusals (P-4 – P-9) |
| `app/frontend/src/app/pos/tables/_components/checkout/{PromptPayQr.tsx, resize-slip-image.ts, slip-copy.ts}` → `app/frontend/src/components/payment/` and `app/frontend/src/lib/payment/` | moved so the bookings sheet and checkout share them (FE-08); checkout imports updated, behaviour unchanged |
| `app/frontend/src/app/pos/reservations/_components/{BookingsTable,BookingCards,BookingsScreen}.tsx` · `app/frontend/src/app/pos/_components/BookingsDrawerRow.tsx` · `components/reservations/StatusCell.tsx` | thread the actions to the badges (table, cards, drawer); "ยกเลิกแล้ว" chip tone |
| `app/frontend/src/app/pos/tables/_components/checkout/{PromptPayPending.tsx:8, SlipScanner.tsx:8-9, SlipScanner.test.tsx:12,31, manual-confirm-permission.test.tsx:5}` | imports and `vi.mock` paths follow the move (behaviour unchanged) |
| `app/frontend/src/components/reservations/CancelDialog.tsx` · `RowActions.tsx` · `ActionMenu.tsx` (reused) · `lib/api/reservations.ts` + `cancelWholeBar(id)` | whole-bar cancel (P-11) |
| `app/frontend/e2e/payments-booking.spec.ts` (new) · locked `app/frontend/e2e/bookings.spec.ts:453` | §6; §9 unlock |
| `docs/features/events-reservations/design.md` (§9) | Step 10 sync |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/events-reservations/requirements.md` | R6, R15, R17 · Flow rows 5, 7, 11 | rules |
| `docs/features/events-reservations/design.md` | Contract additions PS1 · P2 deposit / fee rows · Rules (slip once) · *Slices* W6 · DR-039 line | API + rules |
| `docs/features/events-reservations/ui.md` | Screen × State rows *Deposit sheet*, *Cancel / no-show* · Action table rows *Deposit QR / slip / record*, *Refund / forfeit deposit* · Behaviour decisions (refund / forfeit only for `event:manage`) · Design gaps PG2 | behaviour + copy |
| `docs/features/events-reservations/design-source/CD-20/project/` | `Screen.dc.html` deposit dialog ("มัดจำ ฿600.00 · คุณบี 6 คน"), objects `DP`, `CX`, rows with `depAct` · `PosPhone.dc.html` ·6 · `Bookings*.dc.html` states named in §2 | look + copy |
| `app/backend/src/modules/events/infrastructure/http/reservation-payments.controller.ts` :27-37, :47-196 · `application/reservation-slip-errors.ts` · `modules/payment/application/payment-draft.ts` :12-15 | routes, permissions, `PAY_ERRORS` / `QR_ERRORS` / `SLIP_ERRORS` / `RESOLVE_ERRORS`, error copy | mock rules |
| `app/packages/contracts/src/schemas/reservations.ts` :20-30, :229-265 · `payments.ts` :100-112 (`VerifySlipSchema`) · `enums.ts` :41 (`PaymentMethodSchema`) | shapes + messages | bodies |
| `app/frontend/src/app/pos/tables/_components/checkout/{PromptPayQr.tsx, SlipScanner.tsx, resize-slip-image.ts, slip-copy.ts}` | QR (FE-41), slip image, slip copy | reuse |
| `app/frontend/src/components/reservations/**`, `hooks/useBookingActions.ts`, `lib/reservations/rows.ts`, `mocks/reservations.ts` (BRIEF-116 / 129) | badges, host, mock pattern | extend |
| `docs/handoffs/BRIEF-129.md` | *Builder's choices*, *Questions* | lessons (inner dialogs, venue hook, settled shots) |

## 5. Gates
**Setup** (zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Local gates** (affected checks + this brief's acceptance e2e, workers capped, heavy runs through `run.sh --heavy`):
```bash
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend exec playwright test e2e/payments-booking.spec.ts e2e/bookings.spec.ts e2e/requests.spec.ts e2e/booking-warnings.spec.ts e2e/payment.spec.ts e2e/payment-slip.spec.ts e2e/customer-pay.spec.ts --workers=2
bash scripts/field-kit/check-bans.sh origin/main
```
**CI** (full suite on every push, read with `ci-wait.sh`): contracts, backend, web unit and e2e, OpenAPI, mobile typecheck, lock, bans. No backend or contract file changes in this brief.

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits the test file only as `test(BRIEF-136): acceptance (red)`. Locked from then on. The spec reuses the BRIEF-116 / 129 mock: controls in `sessionStorage "pos-mock-reservations"` set before load with `addInitScript`, layout `bookings`, role via `sessionStorage "pos-mock-role"`, `page.clock.setFixedTime(2026-12-10T12:56:00Z)` before each `page.goto`, writes from the mock's write log. Locators `exact: true` where a name is a prefix of another (FE-52). Slip image: `setInputFiles({ name: "slip.png", mimeType: "image/png", buffer })` with a small valid PNG built in the spec (base64 constant), so `resizeSlipImage` can decode it. Alerts via `getByRole("alert").filter({ hasText })`, Toasts via `getByRole("alertdialog", { name, exact: true })` (`bookings.spec.ts:98`); badge buttons by their aria-label (P-2); at 390 checks measure `main`.

**Fixtures:** the BRIEF-116 / 129 set (คุณซี booked today 20:30, C3 + C4, deposit 200.00 pending · คุณบี booked 20:00, T2 + T3, deposit 600.00 paid · …). Control `{ kind: "w6" }` adds:
| Guest | Status / scope | Start → end / release | Seats | Deposit | Fee | Used by |
|---|---|---|---|---|---|---|
| คุณพลอย 40 คน · 081-777-8888 · "งานแต่ง" (n 17) | booked, whole_bar, guest | อา. 27 ธ.ค. 18:00 → 23:00 | — | 3000.00 pending | 5000.00 pending | AC 1, 7 |
| คุณคิม 4 คน (n 18) | cancelled, seats, staff | today 22:30 → 23:59 | T4 | 400.00 paid | — | AC 9, 11 |
| คุณนก 30 คน (n 19) | cancelled, whole_bar, guest | จ. 28 ธ.ค. 18:00 → 23:00 | — | 2000.00 paid | 5000.00 paid | AC 14 |
Controls: `{ kind: "qrRefusal"; code: "PROMPTPAY_NOT_SET" | "PAYMENT_MODE_UNAVAILABLE" }` (every QR call while set) · `{ kind: "slipRefusal"; code: "SLIP_ALREADY_USED" | "SLIP_AMOUNT_SHORT" | "SLIP_SERVICE_UNAVAILABLE" }` (next slip check only) · `{ kind: "paidElsewhere" }` (the next slip / record / refund / forfeit — never the QR — → 409 `INVALID_STATE_TRANSITION`, and that money becomes `paid`). Without them the earlier specs see their own fixtures; an owner cancel of a paid booking inside those specs (`bookings.spec.ts:422-432`, `requests.spec.ts` AC 9–10) now shows "รอคืน / ริบ 1", which none of them asserts against.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | owner / staff, วันนี้ + เดือนนี้, with / without `w6` | open `/pos/reservations` | which badges are buttons per role | `app/frontend/e2e/payments-booking.spec.ts` |
| 2–6 | fixtures, `qrRefusal`, `slipRefusal` | open คุณซี's sheet; QR; slip ok / refused ×3; record ×2 + empty reason | dialog texts, one request each (write log), Toasts, badge after | same |
| 7 | owner, `w6`, เดือนนี้ | คุณพลอย's fee sheet → record | fee paths and copy | same |
| 8 | `paidElsewhere` | record on คุณซี | Toast, dialog closed, list refetched | same |
| 9–11 | owner, `w6` / none | chip; cancel คุณบี; refund, forfeit and the empty refund note — each in its own test (one booking cannot be both refunded and forfeited) | chip count and rows, bodies, Toasts, chip hides and the filter returns to ทั้งหมด | same |
| 13–14 | owner / staff, `w6`, เดือนนี้ | whole-bar cancel; fee forfeit from the chip | action buttons by name per role (never a whole-row button list on a row with money badges), dialog texts, bodies, Toasts, chip count | same |
| 12 | 390 | sheet + resolve dialog | sheet layout, `main` fits | same |

## 7. Run proof  *(runproof)*
As BRIEF-129 §7 (throwaway DB `bar_proof_136`, throwaway Redis, API `:3011` with demo login and `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA`, web `:3010` with mocks off, `seed:venue`, `seed:menu`). The owner first sets PromptPay in ตั้งค่า › ร้าน › การชำระเงิน (`own_promptpay` is the default mode, `schema.sql:48`; any test mobile number) and มัดจำต่อคน 100 in ตั้งค่า › หน้าเว็บร้าน. Staff cookie jar for the curl below: `curl -s -c /tmp/s136 -H 'content-type: application/json' -d '{"role":"staff"}' localhost:3011/api/auth/demo-login`. One seat request (§7 of BRIEF-129, tomorrow 20:00, 4 guests) confirmed by staff with the pre-filled ฿400. Staff window, range 7 วัน (the booking is tomorrow): tap "มัดจำ ฿400 รอสลิป" → the QR shows with "฿400.00 (ล็อกยอด)" (screenshot) → บันทึกเอง → เงินสด → บันทึกว่าจ่ายแล้ว → badge "จ่ายแล้ว". Then staff cancel that booking (W4 dialog). Owner window, 7 วัน: chip "รอคืน / ริบ 1" → คืนมัดจำ, โอน, note → ยืนยัน. Then:
```bash
curl -s -G -b /tmp/s136 localhost:3011/api/reservations --data-urlencode "from=$(date +%Y-%m-%d)T06:00:00+07:00" --data-urlencode "to=$(date -v+7d +%Y-%m-%d)T06:00:00+07:00" | jq '.data[] | {guestName, status, depositStatus, depositAmount}'
```
Expected: `cancelled`, `refunded`, `400.00`. **Narrowed:** the live slip check needs a real EasySlip key and a real transfer — not run; the slip path is proven by the e2e mocks (AC 4, 5). Record raw output. Screenshots: one per screen AC from the e2e run, plus the live ones, all settled.

## 8. UI  *(ui)*
`screens` — CD-21 `bookings` deposit / cancel states named in §2, `pos · 390` ·6. HeroUI v3 + DS tokens; copy from `Screen.dc.html` unless a P-item says otherwise. Not on the boards, decided here: the badge as the sheet's entry (P-2), the fee sheet copy (PG2, P-3), the "รอคืน / ริบ" chip and its rows (P-7), the resolve dialog's method and reason fields (P-8), the QR-not-set copy (AC 3). Token drift `docs/features/stock/ui.md` D1 / D2 applies (FE-10).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:**
  - `docs/features/events-reservations/design.md` — Step 10 only: Code map row `app/frontend/src/app/pos/reservations/**` gains " · deposit / fee sheet, รอคืน / ริบ — BRIEF-136"; *Slices* W6 cell " · **built — BRIEF-136**"; As-is line → "screens: W1, W4, W5, W6, W8 built (W1 BRIEF-111, 112 · W4 BRIEF-116 · W5 BRIEF-129 · W6 BRIEF-136 · W8 BRIEF-115); W2, W3, W7 not yet."
  - `app/frontend/e2e/bookings.spec.ts:453` — the booked whole bar now carries the owner's [⋯] (P-11): `await expect(wholeBar.getByRole("button")).toHaveText(["ลูกค้ามาแล้ว"]);` → `await expect(wholeBar.getByRole("button")).toHaveText(["ลูกค้ามาแล้ว", ""]);` (the icon-only ⋯ has no text, as `:443` for คุณเอ); nothing else. Own commit, `Approved-by: Field (e2e-change)`. *Source: Field, in session, 2026-12-13 ("Ready + approve").*
  - No other e2e file changes (P-2, P-7 keep every other BRIEF-116 / 129 locked assertion true).
- **Pre-decided:**
  - **P-1 API wrappers** — one function per action with `kind: "deposit" | "fee"` in the path (`/reservations/:id/{kind}/{qr|slip|record|refund|forfeit}`); slip body `{ image: <base64 from resizeSlipImage> }` (`VerifySlipSchema`); forfeit body `{ note? }`; record body `{ method, note? }`; refund body `{ method, note }`. *Source: controller + contracts.*
  - **P-2 badges** — the deposit badge is a `Button` (same tone and text, `aria-label "รับมัดจำ {name} ฿{amount}"` with the amount as 2 decimals and a thousands comma, e.g. "รับมัดจำ คุณซี ฿200.00") only when `depositStatus === "pending"` and `status` is booked or arrived; else the BRIEF-116 badge. A whole bar shows a second badge "ค่าเหมา ฿{shortBaht(feeAmount)} {DEPOSIT_WORD[feeStatus]}" when `feeStatus` is not null; it is a button (`aria-label "รับค่าเหมาร้าน {name} ฿{amount}"`, e.g. "รับค่าเหมาร้าน คุณพลอย ฿5,000.00") only for `event:manage` and `feeStatus === "pending"`. The same badges in the table, cards (`GuestCell`) and the drawer. In `GuestCell`'s second line the text stays "{where} · {deposit text}" (e.g. "T2 + T3 · มัดจำ ฿600 จ่ายแล้ว", asserted by `booking-warnings.spec.ts:178`): the deposit part is the badge (button or text) inline after "{where} · ", the fee badge after another " · ", the line wraps instead of truncating the money part; `main` still fits at 390. The confirm dialogs do not open the sheet (W5 unchanged). *Source: Field, in session, 2026-12-13 (badge entry); board rows `depAct`; fee badge: PG2 + Cowork proposal.*
  - **P-3 sheet** — title "มัดจำ ฿{amount 2 decimals} · {name} {head} คน" / "ค่าเหมาร้าน ฿{amount} · {name} {head} คน"; tabs QR PromptPay · ตรวจสลิป · บันทึกเอง (QR first). Footer: [ปิด] + per tab [รอสลิป] (switches to ตรวจสลิป) · [ตรวจสลิป] (disabled until an image is chosen) · [บันทึกว่าจ่ายแล้ว]. One write in flight at a time. *Source: board `DP`.*
  - **P-4 QR tab** — `POST …/{kind}/qr` once when the sheet opens, as a query (key `[...RESERVATIONS_KEY, "qr", id, kind]`, `staleTime: Infinity`, `retry: false` — deduped under StrictMode, so one POST), not on every tab switch; the shared `PromptPayQr` (FE-41) with `aria-label "พร้อมเพย์"`, "฿{amount} (ล็อกยอด)", "ส่งรูป QR ให้ลูกค้าทางแชท แล้วรอสลิป". [คัดลอกรูป QR]: a hidden `QRCodeCanvas` (qrcode.react ^4.2) drawn with the colours read from `getComputedStyle` (`--qr-bg`, `--qr-ink` — CSS variables do not survive an SVG → image copy) → PNG → `navigator.clipboard.write([new ClipboardItem({"image/png": blob})])` → Toast "คัดลอกรูป QR แล้ว"; a refusal → Toast "คัดลอกไม่ได้ — ใช้ แชร์ หรือให้ลูกค้าสแกนจากจอ". [แชร์] only when `navigator.canShare?.({ files: [file] })` is true → `navigator.share({ files: [file], title: "QR มัดจำ" })`; a cancelled share (`AbortError`) is silent (precedent `useSendPo.ts:73`). The e2e does not assert [แชร์] (headless Chromium has no file share). QR refusals per AC 3; other refusals → P-9. *Source: board `DP.qr`; copy / share mechanics: Cowork proposal.*
  - **P-5 slip tab** — drop zone (a label wrapping a hidden `<input type="file" accept="image/*">`, plus paste and drop) "วางรูปสลิป หรือแตะเพื่อเลือก", the chosen image's thumbnail; [ตรวจสลิป] → "กำลังตรวจสลิป…" → `POST …/{kind}/slip`. Refusals: the shared slip copy, except `SLIP_AMOUNT_SHORT` → "ยอดในสลิปน้อยกว่ายอดที่ล็อก"; each with the body "ขอสลิปใหม่จากลูกค้า หรือบันทึกเอง (ต้องใส่เหตุผล)"; the image is cleared and the sheet remembers that a slip was refused. Every `SLIP_*` code is handled here first, whatever its status (409 `SLIP_ALREADY_USED` / `SLIP_PENDING`, 422, 503); only `RESERVATION_NOT_OPEN` / `INVALID_STATE_TRANSITION` / 404 go to P-9. *Source: board `DP.slip`, `slip-copy.ts`; amount copy: Cowork proposal.*
  - **P-6 record tab** — radios โอน (ยืนยันเอง) → `promptpay` · เงินสด → `cash` (default โอน); หมายเหตุ (optional, ≤ 500); after a refused slip in this sheet the note is required: "ใส่เหตุผลที่บันทึกเอง". *Source: board `DP.rec`, `methods`; required-after-refusal: board copy "ต้องใส่เหตุผล".*
  - **P-7 รอคืน / ริบ** — a fifth chip "รอคืน / ริบ {n}" after มาแล้ว, shown only for `event:manage` and only when n > 0 in the loaded range; n = rows with `status cancelled` and (`depositStatus paid` or `feeStatus paid`). Selecting it lists only those rows (time · guest · seats · money badges · status "ยกเลิกแล้ว"), each with [คืน / ริบมัดจำ] and / or [คืน / ริบค่าเหมา]. ทั้งหมด and the other chips keep counting only listed rows (BRIEF-116 P-3). Both a staff cancel (PS1) and an owner cancel go through the W4 cancel dialog; the money is decided here. With the resolve filter on, `BookingsBody` skips its empty state (`BookingsBody.tsx:43`, which today shows when "all" has 0 rows). When the resolve count reaches 0 (after the last resolve, or a range change), the filter returns to ทั้งหมด. The chip sees only cancelled bookings whose start is inside the loaded range (the list query is by range) — accepted. *Source: Field, in session, 2026-12-13 (chip); one path: Cowork proposal (keeps BRIEF-116's locked cancel test).*
  - **P-8 resolve dialog** — title "{มัดจำ | ค่าเหมาร้าน} ฿{amount} · {name} {head} คน (ยกเลิกแล้ว)"; info "จ่ายแล้ว — เลือกว่าจะทำอะไรกับ{มัดจำ | ค่าเหมาร้าน}" (`Reservation` carries no paid time or method, so the board's "(QR · 19:12)" is left out); choice คืน{มัดจำ | ค่าเหมาร้าน} (icon arrow-left-right) · ริบ{…} (รายได้อื่น) (icon hand-coins), default คืน; เหตุ radios ลูกค้ายกเลิก · ไม่มา (default ลูกค้ายกเลิก); for คืน: วิธีคืน radios โอน · เงินสด → `transfer` · `cash` (default โอน) and หมายเหตุ required ("กรุณาระบุหมายเหตุการคืนเงิน"); for ริบ: หมายเหตุ optional. Sent note = "{เหตุ}" or "{เหตุ} · {typed note}". Button "คืน{มัดจำ | ค่าเหมาร้าน} ฿{amount 2 decimals}" / "ริบ{…} ฿{amount}" (e.g. "คืนมัดจำ ฿400.00"), with [ยกเลิก]. *Source: board `CX` (owner money part, kinds); method field: Field, in session, 2026-12-13 ("Add โอน / เงินสด"); note prefix: Cowork proposal.*
  - **P-9 outcomes** — success Toasts: "รับมัดจำแล้ว · {name} ฿{amount}", "รับค่าเหมาร้านแล้ว · {name} ฿{amount}", "คืนมัดจำแล้ว · …", "ริบมัดจำแล้ว · …", "คืนค่าเหมาร้านแล้ว · …", "ริบค่าเหมาร้านแล้ว · …"; each closes the dialog and invalidates `RESERVATIONS_KEY`. 409 `RESERVATION_NOT_OPEN` / `INVALID_STATE_TRANSITION` → Toast "{มัดจำนี้ | ค่าเหมาร้านนี้}เปลี่ยนสถานะแล้ว", close, invalidate; 404 (`NOT_FOUND` "ไม่พบรายการชำระเงินของการจองนี้") → same; `VALIDATION_ERROR` / other 4xx → danger Alert with the server message; network → "บันทึกไม่สำเร็จ — ลองอีกครั้ง"; 403 → the global permission Toast. *Source: ui.md Action table rows; BRIEF-116 P-10 / BRIEF-129 P-7 pattern.*
  - **P-11 whole-bar cancel** — booked whole-bar rows: [ลูกค้ามาแล้ว] + [⋯] (`ActionMenu`, icon-only, `triggerLabel "เพิ่มเติม {name} (ยกเลิกเหมาร้าน)"`, one item ยกเลิกเหมาร้าน, danger) only when `can("event:manage")`; staff keep [ลูกค้ามาแล้ว] only (BRIEF-116 P-5). The W4 `CancelDialog` gains a whole-bar variant: title "ยกเลิกเหมาร้าน · {weekday short} {d MMM} {name} {head} คน", info "งานส่วนตัวในปฏิทินจะถูกยกเลิกด้วย" (the server cancels the private event, `whole-bar-reservation.service.ts:95-100`), plus — when deposit or fee is `paid` — "{มัดจำ ฿x · ค่าเหมาร้าน ฿y} จ่ายแล้ว — คืนหรือริบได้ที่ รอคืน / ริบ"; buttons [ไม่ยกเลิก] [ยกเลิกเหมาร้าน] → `POST /reservations/whole-bar/:id/cancel` → Toast "ยกเลิกเหมาร้านแล้ว · {name}", invalidate `RESERVATIONS_KEY`, close. Refusals as BRIEF-116 (`RESERVATION_NOT_OPEN` → Toast "การจองนี้เปลี่ยนสถานะแล้ว" + refetch). Pending money stays pending on the server (the cancel does not touch payment rows); the cancelled row is not listed. *Source: Field, in session, 2026-12-13 ("whole-bar cancel add it"); board `CX` staff variant shape; copy: Cowork proposal.*
  - **P-10 mock rules** (from `reservation-payments.controller.ts` / `reservation-slip-errors.ts` / `payment-draft.ts`): QR / slip / record on a booking not booked or arrived → 409 `RESERVATION_NOT_OPEN` "การจองนี้ไม่ได้อยู่ในสถานะจองแล้ว" `{reason: "not_pending"}`; no payment row of that kind → 404 `NOT_FOUND` "ไม่พบรายการชำระเงินของการจองนี้" (`reservation-payment-fields.ts:16`; "ไม่พบการจอง" only for an unknown booking); payment not `pending` → 409 `INVALID_STATE_TRANSITION`; QR → `{qrPayload: "00020101021229370016A000000677010111", amount, kind}` (the payload `handlers.ts:659` already uses); slip / record → `ReservationPaymentViewSchema` with `status "paid"`, `paidAt`, `confirmedVia` (`slip` for a slip, `cash` / `manual` for a record, `reservation-payment.service.ts:168`); the row's `{kind}Status` becomes `paid`. Refund / forfeit on a booking not cancelled → 409 not_pending; payment not `paid` → 409 `INVALID_STATE_TRANSITION`; refund → `refunded`, forfeit → `forfeited`. Fee routes answer 403 to roles without `event:manage`. Whole-bar cancel: a seat booking or unknown id → 404 "ไม่พบการจอง"; not booked → 409 not_pending; success → `cancelled` (payments untouched); 403 without `event:manage`. Slip refusals copy and status as `reservation-slip-errors.ts`: `SLIP_ALREADY_USED` 409, `SLIP_PENDING` 409, `SLIP_AMOUNT_SHORT` / `SLIP_INVALID` / `SLIP_WRONG_RECEIVER` / `SLIP_RECEIVER_UNCLEAR` 422, `SLIP_SERVICE_UNAVAILABLE` 503. `PROMPTPAY_NOT_SET` "ยังไม่ได้ตั้งพร้อมเพย์" 409 · `PAYMENT_MODE_UNAVAILABLE` "โหมดการชำระเงินนี้ยังไม่พร้อม" 409. *Source: E⑥ code (BRIEF-105).*

## 10. Dry Run — walk the build steps (before Ready)
Walk by a fresh subagent on `origin/main` 691c752 (2026-12-13). Every gap closed in Rev 2:
| Step | Gap found | Closed by |
|---|---|---|
| 0 | Toast locator · badge accessible name and amount format · [แชร์] in headless | §6 locators; P-2 aria-labels with format; P-4 (not asserted) |
| 1 | `e2e/checkout*.spec.ts` matches no file · two unit tests `vi.mock` the moved files · callers missing from §4 | Step 1 *Done when* names `payment`, `payment-slip`, `customer-pay` specs; §4 row for the callers; §5 runs them |
| 2 | `SeedRow` has no fee · `fromSeed` hard-codes `feeStatus: null` · `reservationSeed` callers · empty QR body breaks `readJson` · mock `qrPayload` · `paidElsewhere` / `qrRefusal` scope | §4 mock row; P-10 payload; §6 control scopes |
| 3 | `rows.test.ts:17` `toEqual` · `visibleRows` drops cancelled rows · `DEPOSIT_WORD` not exported · `ChipTone` lacks `neutral` | §4 `rows.ts` row |
| 4 | actions must reach badges through `BookingsTable`, `BookingCards`, `BookingsScreen`, `BookingsDrawerRow`; `StatusCell` tone; `GuestCell` text and 390 fit | §4 row; P-2 `GuestCell` layout |
| 5 | SVG with CSS variables does not rasterize · cancelled share · QR "one POST" under StrictMode · slip 409s vs P-9 | P-4 (`QRCodeCanvas`, query, silent cancel); P-5 order |
| 6 | `BookingsBody.tsx:43` empty state hides resolve rows · filter after count 0 · resolve button name · info line (no paid time on `Reservation`) | P-7; P-8; AC 11 |
| §6 | refund and forfeit of one booking in one test · "ส. 27 ธ.ค." is a Sunday | separate tests; "อา. 27 ธ.ค." |
| P-10 | 404 copy for a missing payment row · slip status codes · `confirmedVia` · `PAYMENT_MODE_UNAVAILABLE` copy | P-10, AC 3 |
| §7 | no staff cookie jar · settings path · range 7 วัน | §7 rewritten |
Verified by the walk (no change): no locked assertion in `bookings`, `booking-warnings`, `requests` specs changes (every row-button count is on a row without pending money; pending texts stay as button text; chip locators match by name, nothing counts the group); ids n 17 / 18 free; คุณคิม collides with nothing; contracts and permissions as P-1 / P-10 say (fee and refund / forfeit need `event:manage` → staff 403). Accepted: no AC exercises a drawer badge (the warned fixtures have no pending money).
Whole-brief: **A** gates exist, `check-brief.sh` pass · **B** BRIEF-105 (#174), 116 (#197), 129 (#202) merged; no open `feat/BRIEF-*` branch touches these files; the uncommitted BRIEF-134 draft edits `mocks/handlers.ts` / `mocks/permissions.ts`, which this brief leaves alone · **C** CD-20 snapshot unchanged · **D** run proof feasible (live slip check narrowed out) · **E** every Read list section exists.
`Reviewed: subagent · standard · BR gaps 19 closed · 2026-12-13`
**Rev 3 addition (whole-bar cancel, Field 2026-12-13)** — checked by Cowork against the code, not by a fresh subagent: route `whole-bar-reservations.controller.ts:95-106` (`event:manage`, 404 / not_pending), `whole-bar-reservation.service.ts:54-58, 95-100` (cancels the private event, leaves payment rows), the one locked assertion it changes `bookings.spec.ts:453` (§9), no other locked count on a booked whole-bar row (`requests.spec.ts:301` is `toContainText`); fixture n 19 free (W5 13–16, W6 17–18); 28 ธ.ค. 2026 is a Monday. The builder re-walks this step at `execute` §1b.

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write `payments-booking.spec.ts` from §6 → run red (assertions) → lock commit, spec only | red output in handoff |
| 1 | Move `PromptPayQr`, `resize-slip-image`, `slip-copy` to shared homes; checkout imports updated | checkout unit tests (with the two `vi.mock` paths updated) + `e2e/payment.spec.ts`, `e2e/payment-slip.spec.ts`, `e2e/customer-pay.spec.ts` green |
| 2 | API wrappers (P-1) + mock rules, `w6` fixtures and controls (P-10) (+ mock test against the contracts) | typecheck + unit green |
| 3 | Pure rules in `lib/reservations/payment.ts` + `rows.ts` changes (P-2, P-5 – P-9) with unit tests | unit green |
| 4 | Badges as buttons + fee badge (P-2) in table, cards, drawer | AC 1 green; `bookings`, `requests`, `booking-warnings` specs green |
| 5 | Deposit / fee sheet: QR, slip, record tabs + `usePaymentSheet` (P-3 – P-6, P-9) | AC 2–8 green |
| 6 | "รอคืน / ริบ" chip + resolve dialog + `useResolvePayment` (P-7 – P-9) | AC 9–11 green |
| 7 | Whole-bar cancel (P-11): row [⋯] for owners, `CancelDialog` variant, `cancelWholeBar`; then the `bookings.spec.ts:453` edit in its own commit (§9) | AC 13–14 green; `bookings.spec.ts` green |
| 8 | 390 sheets | AC 12 green |
| 9 | Local gates + run proof + settled screenshots; `design.md` sync per §9 | all green, CI green on S, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 5 | 2026-12-13 | Builder brief check gap (Field, in session): AC 13 checks the action buttons by name — a whole-bar row with pending money also has badge buttons (P-2, `BookingsTable.tsx:46`); Ready |
| 4 | 2026-12-13 | Ready (Field, in session): `bookings.spec.ts:453` e2e-change approved; owner two-step seat cancel and the narrowed slip run proof accepted |
| 3 | 2026-12-13 | Whole-bar cancel added (Field, in session: "whole-bar cancel add it") — P-11, AC 13–14, fixture คุณนก, `bookings.spec.ts:453` e2e-change pending OK |
| 2 | 2026-12-13 | Dry Run gaps closed (§10): callers of the moved checkout files, badge threading and labels, QR via `QRCodeCanvas` + query, resolve-filter empty state and reset, P-10 copy / codes, §6 scopes, §7 login and paths |
| 1 | 2026-12-13 | Initial draft (Cowork) — one brief oversize, badge entry, "รอคืน / ริบ" chip, refund method field (Field, in session) |
