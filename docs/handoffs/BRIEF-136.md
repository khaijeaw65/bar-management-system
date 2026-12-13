# Handoff — BRIEF-136 Staff take a booking's deposit on the POS (QR, slip or by hand), the owner takes the whole-bar fee, and the owner refunds or forfeits a cancelled booking's money (events W6)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 5 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-136-pos-deposit-fee` (worktree `.worktrees/BRIEF-136`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `9ee6532` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49093196538 — green (full suite).

## Gates
All through `scripts/field-kit/run.sh` (e2e with `--heavy`) on `f54a202` (last code commit `6348e07`; `f54a202` is the `design.md` sync). `origin/main` had not moved since the seed (691c752), so no merge. No backend, contract or schema file changed — the backend, contracts, OpenAPI and mobile jobs are CI's (full suite on every push).

| Gate | Command | Exit | Result |
|---|---|---|---|
| Web lint / type / unit | `pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test` | 0 | 128 files · 668 passed |
| Web e2e (brief §5) | `pnpm --filter @bar/frontend exec playwright test e2e/payments-booking.spec.ts e2e/bookings.spec.ts e2e/requests.spec.ts e2e/booking-warnings.spec.ts e2e/payment.spec.ts e2e/payment-slip.spec.ts e2e/customer-pay.spec.ts --workers=2` | 0 | 82 passed |
| Bans | `bash scripts/field-kit/check-bans.sh origin/main` | 0 | pass |
`--no-verify`: not used.

## Acceptance lock
Lock commit `cf84fdd` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49090485783 (green — CI's e2e jobs run after the lock check; the red run is the local one below). Local red run `e2e/payments-booking.spec.ts`: 22 failed, 2 passed. Every failure is on the new behaviour, none on an import or a test bug:
```text
AC 1      getByRole('button', { name: 'รับมัดจำ คุณซี ฿200.00', exact: true }) — Expected: "มัดจำ ฿200 รอสลิป" · element(s) not found
AC 2–8    locator.click (the deposit badge button) — timeout, no such button
AC 7, 13, 14  row(page, "คุณพลอย") — Expected: visible · element(s) not found (no w6 fixture yet)
AC 9, 10  getByRole('button', { name: /^รอคืน \/ ริบ\s*1$/ }) — Expected: visible · element(s) not found
AC 11, 12 locator.click (the รอคืน / ริบ chip / badge) — timeout
```
Already true (passed red): "menu_writer: the bookings page stays denied" (W4 behaviour) and "AC 9: staff see no รอคืน / ริบ chip" (no chip exists yet for anyone).

Names used (never guessed):
- Routes `POST /api/reservations/:id/{deposit|fee}/{qr|slip|record|refund|forfeit}` → `app/backend/src/modules/events/infrastructure/http/reservation-payments.controller.ts:47-196`; `POST /api/reservations/whole-bar/:id/cancel` → `whole-bar-reservations.controller.ts:95-106`.
- Bodies `{method, note?}` / `{method: "transfer"|"cash", note}` / `{note?}` → `app/packages/contracts/src/schemas/reservations.ts:256-275`; slip `{image}` → `payments.ts:100-117`; `PaymentMethodSchema` `promptpay | cash` → `enums.ts:41`.
- Booking ids `b0000000-0000-4000-8000-<n>` → `app/frontend/src/mocks/reservations.ts:39`; fixtures n 17–19 → brief §6.
- Mock harness: `sessionStorage "pos-mock-reservations"`, `"pos-mock-role"`, `window.__posMock.reservations.{control, writes}` → `app/frontend/e2e/bookings.spec.ts:24-83`; Toast locator `alertdialog` by name → `bookings.spec.ts:98`; row / chip / card helpers → `requests.spec.ts:73-86`; 390 sheet check → `requests.spec.ts:426-433`.
- Copy and accessible names → brief AC 1–14, P-2 (badge labels), P-3, P-8, P-11.

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (e2e-change)` | `59f11c5` | `app/frontend/e2e/bookings.spec.ts:453` — `toHaveText(["ลูกค้ามาแล้ว"])` → `toHaveText(["ลูกค้ามาแล้ว", ""])` (booked whole bar carries the owner's [⋯], P-11); exactly the brief §9 unlock, nothing else | 2026-12-13 (brief Rev 4, Field in session: "Ready + approve") |

## Pre-handoff review
`subagent · Sonnet (builder Opus) · 1 Must fixed (handoff: files list) · 4 Suggest — 1 taken (canvas row), 3 answered below · 2026-12-13`. The Must asked for the six `components/reservations/payment/` parts by name; they sit under the code map's `payment/**` row ("field parts") and are now named under *Files outside the code map*. Suggests answered: the duplicate `moneyOf` in `mocks/reservations.ts` stays — the mock mirrors the server's rules on its own rather than importing app logic it is meant to test; `mocks/reservations.ts` grew to 727 lines (no `max-lines` rule; FE-30 names components and pages; it was 524 before); the new and edited unit tests sit under the code map's "(+ test)" rows. CODE-2: the reviewer checked that every named file exists; the builder viewed each AC shot (AC 1–14) and the live shots, and each shows its AC's result.

## Brief check
`pass · 2026-12-13` (execute §1b) — gaps found: 1 · sent back to the planner on Rev 4 (AC 13's "row buttons" `["ลูกค้ามาแล้ว", ""]` vs P-2's badge buttons in the same row, `BookingsTable.tsx:46`); the planner closed it in Rev 5 (AC 13 checks the action buttons by name). Gate baseline on `main`: green (CI on 691c752, run 49086919689, read with `ci-wait.sh --no-wait`).

## Builder's choices
The brief has no *Builder's choice* list; these are the small calls the build needed, each inside a Pre-decided item.

| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Badge button look (P-2 "same tone and text") | HeroUI `Button` (ghost, sm) with the badge's tone classes (`BADGE_TONES`, now exported from `BookingBadge.tsx`) and a dotted underline | same tone and text as the badge; the underline is the only cue that it can be pressed |
| Sheet / dialog shell (P-3, P-8, AC 12) | reused BRIEF-129's `confirm/RequestShell` (Modal ≥ 640 px, bottom Drawer below) | one bottom-sheet pattern for the bookings screen; footers `w-full` as BRIEF-129 P-8 |
| Tabs (P-3) | HeroUI `Tabs` list only, content switched below it | AC 2 asserts `role=tab`; the board's SegmentedControl has no tab semantics |
| QR query and list refresh (P-4, P-9) | QR query under `[...RESERVATIONS_KEY, "qr", id, kind]` as pre-decided; the success / changed refresh invalidates `RESERVATIONS_KEY` **with a predicate that skips the `"qr"` keys** (`useRefreshBookings`) | invalidating the QR query while the sheet is still mounted would POST a second QR; an amount-locked QR stays valid while the money is pending |
| QR answering 409 not-open / invalid-state / 404 (P-9) | handled once in the query function's `catch` (Toast, refresh, close), then rethrown | an effect on `qr.error` would run twice under StrictMode; P-9 asks for one Toast |
| A chosen file that is not a readable image | slip tab Alert with `SLIP_COPY.SLIP_INVALID` ("อ่านสลิปไม่ได้ — สแกนใหม่หรือถ่ายรูป") + the P-5 body | the existing slip copy for an unreadable slip; not a server call |
| Paste (P-5) | a `paste` listener on `document` while the slip tab is open | paste works without focusing the drop zone |
| Copy / share image (P-4) | the visible QR stays the shared SVG `PromptPayQr` (FE-41); a hidden `QRCodeCanvas` (480 px) draws the same payload with `--qr-bg` / `--qr-ink` read once from `getComputedStyle`, and its PNG goes to the clipboard or the share sheet | P-4 pre-decides the canvas; reading the tokens once keeps the colours in step with the design system |
| [แชร์] check (P-4) | `navigator.canShare({ files: [new File([], "qr.png", { type: "image/png" })] })` at mount; share title "QR มัดจำ" / "QR ค่าเหมาร้าน"; a failed (not cancelled) share → Toast "แชร์ไม่ได้ — คัดลอกรูป หรือให้ลูกค้าสแกนจากจอ" | the visibility rule needs no rendered PNG; P-4 names only the deposit title and the cancelled-share case |
| Resolve dialog labels (P-8) | radio legends "ทำอะไรกับเงินนี้" · "เหตุ" · "วิธีคืน"; record tab legend "วิธีรับ" (board `DP.rec`); the forfeit button uses the `danger` variant | P-8 fixes the options and button text, not the legends |
| Resolve rows order (P-7) | by start, then id | cancelled rows carry no warning to sort by urgency |
| Filter back to ทั้งหมด (P-7) | state adjusted during render in `BookingsScreen` once loaded data has no resolve rows | no effect, no extra render pass after the last resolve |
| Mock slip delay | 800 ms on the slip route | AC 4 asserts "กำลังตรวจสลิป…"; frontend.md "loading states are real" |
| Mock 403s (P-10) | fee routes **and** deposit refund / forfeit and whole-bar cancel answer 403 without `event:manage` | the controller guards (`reservation-payments.controller.ts:133-196`); P-10 names the fee routes and whole-bar cancel |
| Whole-bar cancel day in the title (P-11) | `dayTitle(businessToday(new Date(startsAt), "00:00"))` — the Bangkok calendar day of the start | "อา. 27 ธ.ค." for an 18:00 start; reuses the two existing helpers |
| `cancelWholeBar` wrapper + its mock | written in step 2 with the other P-10 mock rules (used from step 7) | the mock test of step 2 covers every P-10 rule in one place |

## Questions the brief did not answer
- P-10 says a slip settles with `confirmedVia: "slip"`; the contract enum (`PaymentConfirmedViaSchema`, `contracts/src/schemas/enums.ts:66`) and the server (`reservation-slip-completer.ts:89`) use `"slip_verify"`. The mock follows the contract (typecheck refused `"slip"`).
- P-9 says "invalidate `RESERVATIONS_KEY`" while P-4 puts the QR query under that key — see the refresh predicate above.

## Read beyond the Read list
- `docs/handoffs/BRIEF-129.md` *Run proof* and `docs/briefs/BRIEF-116-pos-bookings.md` / `BRIEF-129-pos-requests-confirm.md` §7 — the stack and request commands brief §7 refers to.
- `app/backend/src/modules/events/application/reservation-payment-fields.ts`, `reservation-slip-completer.ts`, `modules/payment/infrastructure/persistence/payment.typeorm-repository.ts:131` — the INVALID_STATE_TRANSITION message, `slip_verify`, the `SLIP_ALREADY_USED` message for the mock.
- `app/packages/contracts/src/schemas/payments.ts:119-140` (`slipImageProblem`) — why the mock test needs a real PNG; `venue-payment.ts`, `events.ts:130-137`, `venue-profile.controller.ts` — the run proof's settings calls.
- `app/frontend/src/app/pos/stock/loss/_components/ChoiceRadios.tsx`, `pos/menu/_components/editor/PhotoField.tsx`, `pos/stock/purchasing/orders/_hooks/useSendPo.ts:76-82`, `lib/utils/business-date.ts`, `lib/permissions/usePermissions.ts`, `lib/api/client.ts`, `lib/api/errors.ts` — radio, drop zone, share-cancel precedents, date helpers, the permission hook and the error shape.
- `docs/features/events-reservations/design-source/CD-20/project/Screen.dc.html` deposit dialog markup (in the Read list) and `docs/rules/bans.md`.

## Run proof
Run on `6348e07`. Throwaway database `bar_proof_136` (27 migrations, `seed:venue`, `seed:menu`), throwaway Redis container `redis-brief136` on `:6396`, API `:3011` (`pnpm start`, `DEMO_LOGIN_ENABLED=true`, `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA`, `FRONTEND_URL=http://localhost:3010`), web `:3010` (`next dev`, `NEXT_PUBLIC_API_URL=http://localhost:3011/api`, mocks off). `GET /api/health` 200.
- Owner settings through the API with the owner's own cookie jar (the settings screens are not part of this brief): `PUT /api/venue-profile` with the profile as read and `depositPerHead "100.00"` → 200; `PATCH /api/venue/payment-settings {"promptpayId":"0812345678","promptpayIdType":"mobile"}` → 200 `{"paymentMode":"own_promptpay","promptpayIdType":"mobile","promptpayIdMasked":"XXX-XXX-5678"}`. Staff cookie jar (`demo-login {"role":"staff"}`, jar in the session scratchpad rather than `/tmp`): `GET /api/venue` → `depositPerHead "100.00"`.
- Guest request: `POST /api/public/reservation-requests` (seats, 2026-12-14 20:00, คุณพรูฟ, 4 คน) → `"requested"`.
- A throwaway Playwright script (scratchpad, untracked, deleted) drove separate staff and owner browser contexts at 1280:
  - Staff, 7 วัน: ยืนยัน on คุณพรูฟ, first table, มัดจำ pre-filled `400.00` → row badge button "มัดจำ ฿400 รอสลิป" (name "รับมัดจำ คุณพรูฟ ฿400.00") → the sheet with the server's QR and "฿400.00 (ล็อกยอด)" (`.field-kit/proof/live-staff-qr.png`) → บันทึกเอง → เงินสด → บันทึกว่าจ่ายแล้ว → Toast "รับมัดจำแล้ว · คุณพรูฟ ฿400.00", row "มัดจำ ฿400 จ่ายแล้ว" (`.field-kit/proof/live-staff-paid.png`).
  - Staff cancel (W4 dialog): note "มัดจำ ฿400.00 จ่ายแล้ว — เจ้าของคืนหรือริบได้ภายหลัง" → Toast "ยกเลิกการจองแล้ว", row gone; staff see 0 รอคืน / ริบ chips.
  - Owner, 7 วัน: chip "รอคืน / ริบ 1" → [คืน / ริบมัดจำ] → "มัดจำ ฿400.00 · คุณพรูฟ 4 คน (ยกเลิกแล้ว)", คืนมัดจำ · ลูกค้ายกเลิก · โอน, note "โอนคืนแล้ว" (`.field-kit/proof/live-owner-resolve.png`) → [คืนมัดจำ ฿400.00] → Toast "คืนมัดจำแล้ว · คุณพรูฟ ฿400.00", chip gone (`.field-kit/proof/live-owner-refunded.png`).
- The week's list, raw (`from` / `to` with `+07:00`, encoded by curl):
```text
{"guestName":"คุณพรูฟ","status":"cancelled","depositStatus":"refunded","depositAmount":"400.00"}
```
  As §7 expects: `cancelled`, `refunded`, `400.00`.
- **Narrowed (brief §7):** the live slip check needs a real EasySlip key and a real transfer — not run; the slip path is proven by the e2e mocks (AC 4, 5).
- Stopped both servers (background tasks stopped, ports `:3010` / `:3011` / `:6396` free), dropped `bar_proof_136` (`WITH (FORCE)`), removed `redis-brief136`. Nothing of this brief is left running.
- e2e screenshots (mock build, clock พฤ. 10 ธ.ค. 19:56) per screen AC are listed under *AC check*. Two result shots the locked spec does not take (AC 7 paid fee badge, AC 10 chip after the cancel) came from a throwaway spec run once and deleted (untracked, never committed). The warnings Toast "เลยเวลาปล่อย · T7 คุณเอฟ" is part of the fixture clock and shows in the 1280 shots.

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `payments-booking.spec.ts` AC 1 ×3 (owner, staff, menu_writer); `bookings`, `requests`, `booking-warnings` specs green (51) | `.field-kit/proof/AC1-badges-owner.png` — คุณซี badge button, คุณบี plain · `.field-kit/proof/AC1-wholebar-badges-owner.png` — คุณพลอย มัดจำ ฿3,000 + ค่าเหมา ฿5,000 buttons · `.field-kit/proof/AC1-wholebar-badges-staff.png` — staff: deposit button, fee plain |
| 2 | ✅ | AC 2 (tabs, QR image, copy, one QR POST) | `.field-kit/proof/AC2-deposit-qr.png` — "มัดจำ ฿200.00 · คุณซี 2 คน", QR, ฿200.00 (ล็อกยอด), [คัดลอกรูป QR], [ปิด] [รอสลิป] |
| 3 | ✅ | AC 3 ×2 (PROMPTPAY_NOT_SET + record still works; PAYMENT_MODE_UNAVAILABLE) | `.field-kit/proof/AC3-qr-not-set.png` — danger Alert + hint on the QR tab |
| 4 | ✅ | AC 4 (disabled until chosen, checking text, one slip POST with `image`, Toast, row paid) | `.field-kit/proof/AC4-slip-chosen.png` — thumbnail in the drop zone · `.field-kit/proof/AC4-deposit-paid.png` — Toast, row "มัดจำ ฿200 จ่ายแล้ว" |
| 5 | ✅ | AC 5 (three codes in turn, 3 slip POSTs, image cleared, tab stays) | `.field-kit/proof/AC5-slip-already-used.png` — "สลิปนี้ใช้แล้ว" + body, drop zone empty |
| 6 | ✅ | AC 6 ×3 (body `{method:"promptpay"}`; `{method:"cash",note:"จ่ายหน้าร้าน"}`; reason required, no request) | `.field-kit/proof/AC6-record.png` — record tab, โอน (ยืนยันเอง) checked · `.field-kit/proof/AC6-record-reason-required.png` — "ใส่เหตุผลที่บันทึกเอง" |
| 7 | ✅ | AC 7 (fee QR path only, record, Toast, badge) | `.field-kit/proof/AC7-fee-sheet.png` — "ค่าเหมาร้าน ฿5,000.00 · คุณพลอย 40 คน" · `.field-kit/proof/AC7-fee-paid.png` — Toast "รับค่าเหมาร้านแล้ว · คุณพลอย ฿5,000.00", "ค่าเหมา ฿5,000 จ่ายแล้ว" |
| 8 | ✅ | AC 8 (paidElsewhere → Toast, closed, refetched row paid) | `.field-kit/proof/AC8-paid-elsewhere.png` — Toast "มัดจำนี้เปลี่ยนสถานะแล้ว", row paid |
| 9 | ✅ | AC 9 ×2 (chip 5th, counts unchanged, คุณคิม row; staff no chip) | `.field-kit/proof/AC9-resolve-chip.png` — chip selected, คุณคิม 22:30 T4 "มัดจำ ฿400 จ่ายแล้ว" "ยกเลิกแล้ว" [คืน / ริบมัดจำ] |
| 10 | ✅ | AC 10 (owner cancel of คุณบี → chip 1 with คุณบี) | `.field-kit/proof/AC10-resolve-after-cancel.png` — chip "รอคืน / ริบ 1", คุณบี ยกเลิกแล้ว [คืน / ริบมัดจำ] |
| 11 | ✅ | AC 11 ×3 (refund body + chip hides + ทั้งหมด pressed; forfeit body `{note:"ไม่มา"}`; empty refund note, no request) | `.field-kit/proof/AC11-resolve-refund.png` — dialog, defaults, note · `.field-kit/proof/AC11-resolve-forfeit.png` — ริบมัดจำ · ไม่มา |
| 12 | ✅ | AC 12 ×2 (bottom sheets ≥ 388 px wide at the bottom, tablist fits, `main` fits) | `.field-kit/proof/AC12-deposit-sheet-390.png` · `.field-kit/proof/AC12-resolve-390.png` — bottom sheets, footers span |
| 13 | ✅ | AC 13 ×2 (owner [⋯] → dialog → one whole-bar cancel POST → Toast, row gone, chip 2; staff no [⋯]); `bookings.spec.ts:453` (e2e-change) | `.field-kit/proof/AC13-wholebar-cancel.png` — "ยกเลิกเหมาร้าน · อา. 27 ธ.ค. คุณพลอย 40 คน", info, [ไม่ยกเลิก] [ยกเลิกเหมาร้าน] |
| 14 | ✅ | AC 14 (fee forfeit body `{note:"ลูกค้ายกเลิก"}`, Toast, คุณนก keeps only [คืน / ริบมัดจำ], chip 2) | `.field-kit/proof/AC14-fee-forfeit.png` — chip 2, คุณนก with one resolve button |

## Disclosures
- **Spec vs reality gaps:** P-10 `confirmedVia: "slip"` → the contract's `"slip_verify"` (see *Questions*).
- **Compromises:** the run proof sets the owner's PromptPay and deposit per head through the API, not the settings screens (unchanged by this brief); the live slip check is narrowed out as brief §7 says.
- **Callers affected:** the moved checkout files (`PromptPayQr`, `resize-slip-image`, `slip-copy`) — `PromptPayPending`, `SlipScanner` and both unit tests' `vi.mock` paths updated; checkout unit tests (3 files · 18) and `payment`, `payment-slip`, `customer-pay` e2e green. `useBookingActions` cancel now routes whole bars to `cancelWholeBar` — the W4 cancel test (`bookings.spec.ts` AC 11) and the whole-bar dialog's inner cancel (`requests.spec.ts`, seat bookings) green.
- **Files outside the code map** (brief §4 / §9):
  - `app/frontend/src/components/reservations/BookingBadge.tsx` — exports its tone classes (`BADGE_TONES`) so the badge button keeps the badge's tone (P-2).
  - `app/frontend/src/components/reservations/MoneyBadge.tsx` (new) — one money badge, button or text (P-2), shared by the deposit and fee badges.
  - `app/frontend/src/components/reservations/ResolveActions.tsx` (new) — the [คืน / ริบ…] buttons of a รอคืน / ริบ row, rendered by `RowActions` (P-7).
  - Under the code map's `components/reservations/payment/**` row ("field parts"), named for the audit: `QrShare.tsx` (copy / share, P-4), `PaymentTabs.tsx` (P-3 tabs), `PaymentRadios.tsx` and `NoteField.tsx` (the record and resolve fields, P-6 / P-8), `PaymentAlert.tsx` (the danger Alert, AC 3 / 5 / P-9), `ResolveFields.tsx` (P-8 fields) — split out so `PaymentSheet` / `ResolveDialog` keep within FE-30 / FE-31.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/events-reservations/design.md` per §9 (code map row, W6 built, As-is line) in `f54a202`. No env keys, no migrations.
