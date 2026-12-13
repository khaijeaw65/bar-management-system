# BRIEF-129 — Staff confirm or decline guest table requests on the POS, and the owner confirms whole-bar requests after clearing the night (events W5)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) R5, R13, R14 · flow step 5 · [design](../features/events-reservations/design.md) *Slices* W5 · [ui](../features/events-reservations/ui.md) CD-21 `bookings` (confirm, `RESERVATION_CONFLICT`, not_pending, whole-bar confirm, overlaps 2 → 1 → 0, whole-bar conflict), `journey-4`, `pos · 390` ·5, ·10 · [DR-063](../decisions/DR-063-venue-settings-deposit-per-head.md) |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-103 (E④ confirm / decline API, merged) · BRIEF-116 (W4 bookings list, dialogs, mocks, merged #197) · **Unblocks** W6 (deposit / fee QR, slip, record) |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-20 / CD-21 rev 6, approved 2026-12-10, snapshot `docs/features/events-reservations/design-source/CD-20/`) |
| **Run with** | build: strongest / high · audit: standard / high |
| **Flags** | none hard (web on the built E④ API + one read-only field, DR-063) · **owner-accepted oversize**: two flows (seat requests + whole-bar confirm with overlaps) and backend + web in one brief (Field, in session, 2026-12-12: "One brief, oversize") |

## 1. Goal
Guest requests that W4 shows read-only become actionable. Staff (`reservation:write`) open a table request, pick the tables, the release time and the deposit (pre-filled from the venue default per head), and confirm it or decline it. The owner (`event:manage`) opens a whole-bar request, sets the fee and the deposit, sees every table booking on that night, cancels or moves each one, and only then confirms. A confirmed booking with a deposit shows "รอสลิป"; sending the QR is W6. Requirements: R5, R13, R14.

## 2. Scope
**In:**
- **Backend + contract (DR-063):** `depositPerHead` on `GET /venue` (`VenueSettingsSchema`), `docs/api/openapi.json`.
- **Request rows** (`bk` requests): a seat request shows "ค่าเริ่ม ฿{per head × headcount}" and [ยืนยัน]; a whole-bar request shows "—" and [ยืนยันเหมาร้าน] for `event:manage` only.
- **Confirm request dialog** (`bk` confirm, `RESERVATION_CONFLICT`, not_pending; `pos390` ·5): table chips with the busy warning, ปล่อยโต๊ะ, มัดจำ, [ยกเลิก] [ปฏิเสธ] [ยืนยัน].
- **Whole-bar confirm dialog** (`bk` whole-bar confirm, overlaps 2 → 1 → 0, whole-bar conflict, `journey-4`; `pos390` ·10): ค่าเหมาร้าน, มัดจำ, the night's table bookings with [ยกเลิก] (W4 cancel dialog) and [ย้ายวัน] (W4 edit dialog), confirm disabled until the list is empty, [ปฏิเสธ].
- Mocks (confirm / decline / whole-bar confirm rules, W5 fixtures), unit tests, Playwright specs.

**Out:** sending the deposit / fee QR, slip, record, refund, forfeit (W6) · owner-entered whole-bar rows — create, edit, cancel through `/reservations/whole-bar` (no approved board; Field, in session, 2026-12-12) · the owner cancel / no-show money choice (W6) · notifying the guest (staff tell them by phone / chat, ui.md PG4) · any change to `UpdateVenueSettingsSchema` or to when `venue.settings_changed` is emitted.

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | `GET /venue` (owner · staff) · after the owner saves ค่ามัดจำต่อคน 100 via `PUT /venue-profile` · `PATCH /venue/settings {depositPerHead: "50.00"}` alone | 200 with `depositPerHead` `null` (e2e database default) · `"100.00"` · 400 "ต้องระบุอย่างน้อยหนึ่งค่า" (the update schema strips the unknown key) and the value stays `"100.00"` |
| 2 | Bookings วันนี้ (clock พฤ. 10 ธ.ค. 19:56, venue `depositPerHead` 100.00) as owner · as staff; เดือนนี้ | คุณดี (request, 6 คน) shows "ค่าเริ่ม ฿600" and one button [ยืนยัน] for both roles · คุณเอช (whole-bar request) shows "—", [ยืนยันเหมาร้าน] for the owner, no button for staff |
| 3 | ยืนยัน on คุณดี | dialog "ยืนยันคำขอ · คุณดี 6 คน", info "คำขอจากเว็บ · วันนี้ 21:00 · 081-222-3333"; table chips with "(มีลูกค้า)" on T1, T2, T3, C1, C2, C3, C4 for 21:00–22:30; ปล่อยโต๊ะ 22:30; มัดจำ 600.00 with hint "ค่าเริ่ม ฿100 × 6 คน = ฿600.00 · ใส่ 0 ได้ (เพื่อน / ลูกค้าประจำ)" |
| 4 | pick T6 → ยืนยัน (and a double click) | one `POST /reservations/:id/confirm` `{tableSeatIds: [T6], releaseAt: "2026-12-10T22:30:00+07:00", depositAmount: "600.00"}` → dialog closes, Toast "ยืนยันแล้ว · คุณดี 21:00", row "จองแล้ว" with "มัดจำ ฿600 รอสลิป", chips รอยืนยัน 0 · จองแล้ว 6 |
| 5 | มัดจำ 0 → ยืนยัน · no table · มัดจำ "abc" · ปล่อยโต๊ะ equal to the start · server 400 (release past 12 h) | body `depositAmount "0.00"`, row "ไม่เก็บมัดจำ" · inline "กรุณาเลือกโต๊ะอย่างน้อย 1 โต๊ะ" / "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง" / "เวลาปล่อยโต๊ะต้องหลังเวลาจอง", Alert "ยังยืนยันไม่ได้ — แก้ n จุด", no request · danger Alert with the server message, form kept |
| 6 | ปฏิเสธ in the dialog (คุณดี) | one `POST /reservations/:id/decline` → dialog closes, Toast "ปฏิเสธคำขอแล้ว · คุณดี" + "แจ้งลูกค้าทางโทรศัพท์ / แชท", the row leaves the list, รอยืนยัน 0 |
| 7 | ยืนยัน on คุณยู (request on ส. 19 ธ.ค., a booked whole-bar night) → 409 `RESERVATION_CONFLICT` · on คุณดี when another device already answered (409 `RESERVATION_NOT_OPEN` not_pending) | danger Alert "ยืนยันไม่ได้ — ช่วงเวลานี้มีงานเหมาร้าน" + "ส. 19 ธ.ค. ยืนยันเหมาร้านแล้ว · กด ปฏิเสธ แล้วแจ้งลูกค้าให้เลือกวันอื่น", form kept, ปฏิเสธ works · warning Alert "คำขอนี้ไม่ได้รอยืนยันแล้ว" + "มีคนยืนยันหรือปฏิเสธไปแล้วจากอีกเครื่อง — กด ยกเลิก แล้วดูสถานะล่าสุดในรายการ", ยืนยัน and ปฏิเสธ disabled, the list refetched |
| 8 | Owner: ยืนยันเหมาร้าน on คุณเอช (no table bookings that night) → ค่าเหมาร้าน 5000, มัดจำ 3000 → ยืนยันเหมาร้าน | dialog "ยืนยันเหมาร้าน · ส. 26 ธ.ค.", info "คุณเอช · งานเลี้ยงบริษัท 25 คน · 19:00–02:00 · คำขอจากเว็บ", note "ยืนยันแล้ว: ปิดรับจองโต๊ะ + ขายตั๋วที่ทับช่วงนี้ · หน้าเว็บขึ้น ปิดรับลูกค้าทั่วไป · ปฏิทินขึ้น Private"; one `POST /reservations/whole-bar/:id/confirm {feeAmount: "5000.00", depositAmount: "3000.00"}` → Toast "ยืนยันเหมาร้านแล้ว · ส. 26 ธ.ค. คุณเอช", row "จองแล้ว" · empty ค่าเหมาร้าน / มัดจำ → inline "ใส่จำนวนเงิน (0 ได้)", no request |
| 9 | Same with two table bookings that night (control `w5`: คุณพี 19:30 T4 มัดจำ ฿400 จ่ายแล้ว · คุณคิว 21:00 C1 + C2) | warning Alert "มีการจองโต๊ะ 2 รายการในคืนนั้น" + "ยกเลิกหรือย้ายวันทุกรายการก่อน แล้วจึงยืนยันเหมาร้าน · ลูกค้าที่จ่ายมัดจำแล้วจะไปขั้นคืน / ริบมัดจำ"; list header "การจองโต๊ะคืนนั้น (เวลา · ชื่อ · ที่นั่ง · มัดจำ)", rows "19:30 · คุณพี" "T4 · มัดจำ ฿400 จ่ายแล้ว" and "21:00 · คุณคิว" "C1 + C2 · ไม่เก็บมัดจำ", each [ยกเลิก] [ย้ายวัน]; button "ยืนยันเหมาร้าน (เหลือ 2 รายการ)" disabled |
| 10 | ยกเลิก on คุณพี → W4 cancel dialog → ยกเลิกการจอง · then ย้ายวัน on คุณคิว → W4 edit dialog → วัน ศ. 25 ธ.ค. → บันทึก | back in the whole-bar dialog: "ยกเลิก คุณพี แล้ว · เหลือ 1 รายการ", button "(เหลือ 1 รายการ)" · then "จัดการครบแล้ว: ยกเลิก คุณพี · ย้าย คุณคิว — ยืนยันเหมาร้านได้", no list, button "ยืนยันเหมาร้าน" enabled → confirm as AC 8 (`journey-4`) |
| 11 | Owner opens คุณวี (whole-bar request on ส. 19 ธ.ค., the night of คุณเจ's booked whole bar) · ยืนยันเหมาร้าน on คุณเอช with control `ticketedOn2612` (409, `overlapping: []`) · with control `overlapLate` (a booking made after the dialog opened → 409) | danger Alert "มีงานเหมาร้านที่ยืนยันแล้วในช่วงนี้" + "ปฏิเสธคำขอนี้ หรือคุยกับลูกค้าเปลี่ยนวัน", confirm disabled, ปฏิเสธ works · danger Alert "ยืนยันไม่ได้ — มีอีเวนต์ขายตั๋วในช่วงนี้" + "ปฏิเสธคำขอนี้ หรือเลื่อนอีเวนต์ก่อน", form kept · the list shows คุณพี with [ยกเลิก] [ย้ายวัน], button "ยืนยันเหมาร้าน (เหลือ 1 รายการ)" disabled |
| 12 | ปฏิเสธ in the whole-bar dialog (คุณเอช) | one `POST /reservations/:id/decline` → Toast "ปฏิเสธคำขอแล้ว · คุณเอช" + "แจ้งลูกค้าทางโทรศัพท์ / แชท", the row leaves เดือนนี้ |
| 13 | 390 | confirm dialog and whole-bar dialog as bottom sheets; overlap rows stack their buttons under the text (`pos390` ·5, ·10); `main` fits |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/menu.ts:96-106` (+ `venue-settings.test.ts`: the DR-058 literal at :39-47 gains `depositPerHead`, and one test for the new field) | `VenueSettingsSchema` + `depositPerHead: MoneySchema.nullable()` (DR-063) |
| `app/backend/src/modules/venue/application/venue-settings.service.ts:44-55` (+ `.spec` literals and the DR-058 `toEqual` at :157-169) | `get()` maps `depositPerHead` (already on `VenueRecord`, `venue.types.ts:11`); `UpdateVenueSettingsSchema` unchanged |
| `app/backend/test/venue-deposit-setting.e2e-spec.ts` (new) · locked `app/backend/test/menu.e2e-spec.ts:136-144` | AC 1 · the `toEqual` gains `depositPerHead: null` (§9 unlock) |
| `docs/api/openapi.json` | regenerated |
| `app/mobile/src/mocks/venue.ts:10-19` | typed `VenueSettings` literal + `depositPerHead: null` |
| Venue literals parsed by `VenueSettingsSchema`: `app/frontend/src/app/pos/orders/_components/OrdersBoard.test.tsx:57-65`, `app/frontend/src/app/pos/settings/_components/VenueSettingsScreen.test.tsx:50-58`, `app/frontend/src/app/pos/tables/_components/session.fixture.ts:93-101` | + `depositPerHead: null` |
| `app/frontend/src/lib/api/reservations.ts` | + `confirmReservation(id, body)`, `declineReservation(id)`, `confirmWholeBar(id, body)` (Zod-parsed replies) |
| `app/frontend/src/mocks/handlers.ts:434-442` (venue mock `initialVenue` + `depositPerHead: "100.00"`) · `app/frontend/src/mocks/reservations.ts` (+ `.test.ts`) | P-9 rules, W5 fixtures and controls (§6) |
| `app/frontend/src/components/reservations/RowActions.tsx:27-29` · `StatusCell.tsx` / `DepositBadge.tsx` · `app/frontend/src/lib/reservations/rows.ts:67-70` (+ test) | request actions (P-2), "ค่าเริ่ม" / "—" deposit text (P-2) |
| `app/frontend/src/components/reservations/CancelDialog.tsx` · `dialog/BookingDialog.tsx` · `hooks/useSaveBooking.ts` · `dialog/TableChips.tsx:19` · `GuestCell.tsx:16` | optional `onDone` success callback (P-6); `TableChips` label prop (P-3); one deposit text for table, cards and drawer (P-2) |
| `app/frontend/src/app/pos/reservations/_lib/day.ts` → `app/frontend/src/lib/reservations/day.ts` | `dayTitle` moves to `lib/` so the shared dialogs can use it; the route imports it from there (FE-08) |
| `app/frontend/src/components/reservations/confirm/**` (new: `ConfirmRequestDialog`, `WholeBarConfirmDialog`, `NightBookings`, field parts) · `BookingActionsHost.tsx` | the two dialogs; the host opens them and the W4 cancel / edit dialogs from the overlap list (P-6) |
| `app/frontend/src/hooks/useRequestActions.ts` · `useWholeBarNight.ts` (new) · `useBookingActions.ts` (`OpenAction` union) | confirm / decline / whole-bar confirm mutations and failures (P-7); the night query (P-5) |
| `app/frontend/src/lib/reservations/confirm.ts` (new, + test) | pure rules: deposit default, money text → `"x.xx"`, confirm form ↔ body, night overlap filter, failure → Alert (P-3, P-4, P-5, P-7) |
| `app/frontend/e2e/requests.spec.ts` (new) · locked `app/frontend/e2e/bookings.spec.ts:244-256, 448` | §6; §9 unlock |
| `docs/features/events-reservations/design.md` (§9) | Step 10 sync |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/decisions/DR-063-…` | Option A, Locks | the field |
| `docs/features/events-reservations/requirements.md` | R5, R13, R14 · Flow rows 5, 7 | rules |
| `docs/features/events-reservations/design.md` | Contract additions (CD-20/21 answers: PS1, PS6, PS7; E① triage) · P2 *Reservations* confirm / decline + whole bar rows · *Slices* W5 | API + rules |
| `docs/features/events-reservations/ui.md` | Screen × State rows *Bookings* (conflict), *Confirm request*, *Whole-bar confirm* · Action table rows *Confirm request*, *Decline*, *Confirm whole bar* · Behaviour decisions (deposit pre-fill, busy chips, PS6) · Design gaps PG2, PG4 | behaviour + copy |
| `docs/features/events-reservations/design-source/CD-20/project/` | `Screen.dc.html` dialogs `aria-label="ยืนยันคำขอจอง"` and `"ยืนยันเหมาร้าน"`, objects `CF`, `WB`, `OV`, the request rows (`act: 'ยืนยัน'`, `'ยืนยันเหมาร้าน'`) · `Journey4.dc.html` · `PosPhone.dc.html` (·5, ·10) · `Bookings*.dc.html` states named in §2 | look + copy |
| `app/packages/contracts/src/schemas/reservations.ts` | `ConfirmSeatRequestSchema` :104, `ConfirmWholeBarSchema` :112, `ReservationConflictDataSchema` :173, `ReservationSchema`, `TableSeatIdsSchema` :49 | shapes + messages |
| `app/backend/src/modules/events/infrastructure/http/reservations.controller.ts` :105-136 · `whole-bar-reservations.controller.ts` :24-31, :75-93 · `application/reservation-errors.ts` · `infrastructure/persistence/reservation.sql.ts` :10-13, :46-55 | `REQUEST_RULE`, `NIGHT_RULE`, error copy, overlap window | mock rules |
| `app/frontend/src/components/reservations/**`, `hooks/useBookingActions.ts`, `lib/reservations/{form,rows,failure}.ts`, `mocks/reservations.ts` (BRIEF-116) | dialogs, busy chips, row actions, mock pattern | precedent to extend |
| `docs/handoffs/BRIEF-116.md` | *Builder's choices*, *Questions the brief did not answer*, fix rounds 1–2 | lessons (shared components outside the route, radios, settled screenshots, full gates on the final S) |

## 5. Gates
**Setup** (zsh-safe):
```bash
pnpm install
pnpm --filter @bar/contracts build
```
**Gates** (one at a time; backend e2e with this brief's own `PGDATABASE_TEST` and a throwaway Redis, run alone):
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
PGDATABASE_TEST=bar_test_129 pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
pnpm --filter @bar/mobile typecheck
```
Every gate runs on the final S (BRIEF-116 audit #4); proof screenshots are taken after the Toasts and dialogs settle (BRIEF-116 audit #1, #2).

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits the test files only as `test(BRIEF-129): acceptance (red)`. Locked from then on. Specs reuse the BRIEF-116 mock: `window.__posMock.reservations` controls in `sessionStorage "pos-mock-reservations"` (set before load with `addInitScript`), layout `bookings`, role through `sessionStorage "pos-mock-role"`, `page.clock.setFixedTime(2026-12-10T12:56:00Z)` before each `page.goto`, writes read from the mock's write log. Alerts found with `getByRole("alert").filter({ hasText })`; at 390 layout checks measure `main`.

**Fixtures:** the BRIEF-116 §6 set (คุณดี seat request today 21:00 6 คน 081-222-3333 · คุณเอช whole-bar request ส. 26 ธ.ค. 19:00–02:00 25 คน "งานเลี้ยงบริษัท" · คุณเจ booked whole bar ส. 19 ธ.ค. 19:00–02:00 …) + venue mock `depositPerHead "100.00"`. Control `{ kind: "w5" }` adds rows n 13–16 (ids `reservationId(13…16)`):
| Guest | Status / scope / source | Start → release / end | Seats | Deposit | Used by |
|---|---|---|---|---|---|
| คุณพี 4 คน | booked, seats, staff | ส. 26 ธ.ค. 19:30 → 21:00 | T4 | 400.00 paid | AC 9, 10 |
| คุณคิว 2 คน | booked, seats, staff | ส. 26 ธ.ค. 21:00 → 22:30 | C1, C2 | — | AC 9, 10 |
| คุณยู 4 คน · 081-444-5555 · "ขอนั่งใกล้เวที" | requested, seats, guest | ส. 19 ธ.ค. 20:00 → — | — | — | AC 7 (conflict) |
| คุณวี 40 คน · 081-666-7777 · "งานวันเกิด" | requested, whole_bar, guest | ส. 19 ธ.ค. 18:00 → 23:00 | — | — | AC 11 |
Controls `{ kind: "requestTakenElsewhere"; id }` (the next confirm / decline on that id → 409 not_pending, and the row turns `booked` on T6, release start + 90 min, no deposit), `{ kind: "ticketedOn2612" }` (whole-bar confirm on 26 ธ.ค. → 409 `RESERVATION_CONFLICT` `overlapping: []`), `{ kind: "overlapLate" }` (คุณพี — the `w5` row — is created server-side only at the first whole-bar confirm on 26 ธ.ค., which answers 409 listing it; from then on the night query returns it too), `{ kind: "refuseConfirmRelease" }` (next seat confirm → 400 "ขยายเวลาปล่อยโต๊ะได้ไม่เกิน 12 ชั่วโมงหลังเวลาจอง"). Without `w5` the BRIEF-116 specs see exactly their own fixtures.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | owner + staff sessions, `seed:venue` | `GET /venue`; owner `PUT /venue-profile` with `depositPerHead "100.00"` (body helper as `venue-booking-setting.e2e-spec.ts:83-103`) then `GET /venue`; `PATCH /venue/settings {depositPerHead: "50.00"}` | `null` · `"100.00"` · 400 + still `"100.00"` (DB row too) | `app/backend/test/venue-deposit-setting.e2e-spec.ts` |
| 2 | owner / staff, วันนี้ and เดือนนี้ | open `/pos/reservations` | deposit text and buttons per row and role | `app/frontend/e2e/requests.spec.ts` |
| 3–6 | fixtures | open, confirm (+ double click → one POST), invalid ×4, `refuseConfirmRelease`, decline | dialog texts, chips, bodies (write log), Toasts, rows, counts | same |
| 7 | `w5` (เดือนนี้) · `requestTakenElsewhere` | confirm คุณยู · confirm คุณดี | Alerts, disabled buttons, list refetched (คุณดี "จองแล้ว") | same |
| 8–12 | owner, เดือนนี้, with / without `w5`, `ticketedOn2612`, `overlapLate` | whole-bar confirm, cancel + move, conflicts, decline | dialog texts, button labels and state, bodies, Toasts | same |
| 13 | 390 | both dialogs | sheet layout, `main` fits | same |

## 7. Run proof  *(runproof)*
As BRIEF-116 §7: throwaway DB `bar_proof_129` in all four places, health polling, web `:3010` with mocks off, API `:3011` with demo login and `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA` (Cloudflare's always-pass test secret, as the BRIEF-103 run proof), `seed:venue`, `seed:menu`, the throwaway Redis container line from the BRIEF-115 handoff (never the shared Redis). Owner (normal window): ตั้งค่า › หน้าเว็บร้าน → มัดจำต่อคน 100 → บันทึก. Staff API check in its own cookie jar — the value printed should be `"100.00"`:
```bash
curl -s -c /tmp/s129 -H 'content-type: application/json' -d '{"role":"staff"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/s129 localhost:3011/api/venue | jq '.data.depositPerHead'
```
Then two guest requests (body per `ReservationRequestWriteSchema`, `contracts/schemas/reservations.ts:189`: `guestPhone` required, `note` key present, `consent: true`, any `turnstileToken` with the test secret) and one staff booking on the whole-bar night, all zsh-safe:
```bash
D1=$(date -v+1d +%Y-%m-%d); D2=$(date -v+2d +%Y-%m-%d); D3=$(date -v+3d +%Y-%m-%d)
curl -s -H 'content-type: application/json' localhost:3011/api/public/reservation-requests -d "{\"scope\":\"seats\",\"startsAt\":\"${D1}T20:00:00+07:00\",\"guestName\":\"คุณพรูฟ\",\"guestPhone\":\"0811111111\",\"headcount\":4,\"note\":null,\"consent\":true,\"turnstileToken\":\"proof\"}" | jq '.data.status'
curl -s -H 'content-type: application/json' localhost:3011/api/public/reservation-requests -d "{\"scope\":\"whole_bar\",\"startsAt\":\"${D2}T18:00:00+07:00\",\"endsAt\":\"${D2}T23:00:00+07:00\",\"guestName\":\"คุณเหมา\",\"guestPhone\":\"0822222222\",\"headcount\":30,\"note\":\"งานพรูฟ\",\"consent\":true,\"turnstileToken\":\"proof\"}" | jq '.data.status'
SEAT=$(curl -s -b /tmp/s129 localhost:3011/api/tables | jq -r '.data.items[0].id')
curl -s -b /tmp/s129 -H 'content-type: application/json' localhost:3011/api/reservations -d "{\"tableSeatIds\":[\"${SEAT}\"],\"startsAt\":\"${D2}T19:00:00+07:00\",\"releaseAt\":\"${D2}T20:30:00+07:00\",\"guestName\":\"คุณย้าย\",\"guestPhone\":null,\"headcount\":2,\"note\":null}" | jq '.data.status'
```
Expected `"requested"`, `"requested"`, `"booked"`; if a body is refused, record the raw reply and fix the body from the schema before going on. Staff window (private): การจอง → 7 วัน → the seat request shows "ค่าเริ่ม ฿400" → ยืนยัน, one table, มัดจำ as pre-filled → row "จองแล้ว · มัดจำ ฿400 รอสลิป". Owner window: ยืนยันเหมาร้าน on the whole-bar request → the list shows the staff booking → ย้ายวัน คุณย้าย to `${D3}` (inside the 7-day list below) → ยืนยันเหมาร้าน with 5000 / 3000 → Toast. Then:
```bash
curl -s -G -b /tmp/s129 localhost:3011/api/reservations --data-urlencode "from=$(date +%Y-%m-%d)T06:00:00+07:00" --data-urlencode "to=$(date -v+7d +%Y-%m-%d)T06:00:00+07:00" | jq '.data[] | {guestName, scope, status, depositStatus, depositAmount, feeStatus, feeAmount}'
```
Expected: the seat request `booked` with deposit `400.00 pending`; the whole bar `booked` with deposit `3000.00 pending`, fee `5000.00 pending`; the moved booking on its new day. Record raw output. Screenshots: one per screen AC from the e2e runs at 1280 / 390, plus the live ones, all settled.

## 8. UI  *(ui)*
`screens` — CD-21 `bookings` states named in §2, `journey-4`, `pos · 390` ·5, ·10. HeroUI v3 + DS tokens; copy from `Screen.dc.html` unless a P-item says otherwise. Not on the boards, decided here: the confirm buttons without "+ ส่ง QR" (W6 adds the QR, P-3, P-4), the ticketed-event conflict copy (AC 11), the decline Toast (P-7), the cleared-list text naming what was done (P-6). Token drift `docs/features/stock/ui.md` D1 / D2 applies (FE-10).

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:**
  - `app/backend/test/menu.e2e-spec.ts:136-144` — the `GET /venue` `toEqual` gains `depositPerHead: null`; nothing else. Own commit, `Approved-by: Field (e2e-change)`. *Source: Field, in session, 2026-12-12 ("Ready + approve both").*
  - `app/frontend/e2e/bookings.spec.ts` — BRIEF-116 locked "requested rows: none" because W5 had not been built (BRIEF-116 P-5); nothing else in the file. Own commit, `Approved-by: Field (e2e-change)`:
    - `:244` title → `"AC 5: guest requests are counted under รอยืนยัน and carry their confirm action (W5)"`.
    - `:248` `await expect(d.getByRole("button")).toHaveCount(0);` → `await expect(d.getByRole("button")).toHaveText(["ยืนยัน"]);`
    - `:255` `await expect(h.getByRole("button")).toHaveCount(0);` → `await expect(h.getByRole("button")).toHaveText(["ยืนยันเหมาร้าน"]);` (default role owner)
    - `:448` `await expect(row(page, "คุณดี").getByRole("button")).toHaveCount(0);` → `… .toHaveText(["ยืนยัน"]);`
    *Source: Field, in session, 2026-12-12 ("Ready + approve both").*
  - `docs/features/events-reservations/design.md` — Step 10 only: the DR-063 *Locks* line (Contract additions, after DR-058's) and the Code map row `venue-settings.service.ts`; Code map row `app/frontend/src/app/pos/reservations/**` gains " · requests, confirm / decline, whole-bar overlaps — BRIEF-129"; *Slices* W5 cell " · **built — BRIEF-129**"; As-is line → "screens: W1, W4, W5, W8 built (W1 BRIEF-111, 112 · W4 BRIEF-116 · W5 BRIEF-129 · W8 BRIEF-115); W2, W3, W6, W7 not yet."
  - `docs/decisions/DR-063-…` rides in the seed commit with `Approved-by: Field (decision)` (lesson L-005).
- **Pre-decided:**
  - **P-1 venue field** — `VenueSettingsSchema.depositPerHead: MoneySchema.nullable()`; `get()` maps `venue.depositPerHead`. Web reads it from the existing venue query (`VENUE_KEY`, `getVenue`). *Source: DR-063 Approved A.*
  - **P-2 request rows** — requested seat row: deposit cell "ค่าเริ่ม ฿{shortBaht(perHead × headcount)}" (P-3 of BRIEF-116 amount style), or "ไม่เก็บมัดจำ" when `depositPerHead` is null; requested whole-bar row: "—". Actions: seat request [ยืนยัน] (primary, icon check) for `reservation:write` · whole-bar request [ยืนยันเหมาร้าน] (primary, icon party-popper) only when `can("event:manage")`, else none. One function gives the deposit text for every row kind; table, cards (`GuestCell`) and drawer show the same text. Decline lives inside the dialogs (board). All other rows keep BRIEF-116 P-5. *Source: board request rows (`act`), `CF`, `WB`; role split: Cowork proposal (the fee is the owner's decision, R14).*
  - **P-3 confirm request dialog** — title "ยืนยันคำขอ · {name} {head} คน"; info "คำขอจากเว็บ · {วันนี้ | d MMM} HH:MM · {phone}" + ` · "{note}"` when present (no phone → omitted); table chips = BRIEF-116 `TableChips` + `busySeatIds` over [start, release ?? start + 2 h], label "เลือกโต๊ะ / ที่นั่ง" (new `label` prop on `TableChips`, default "โต๊ะ" so W4 is unchanged), hint "(มีลูกค้า) = มีลูกค้าหรือจองช่วงนั้นแล้ว — เลือกได้ แต่จะเตือน" (chips carry no seat count — `GET /tables` has no capacity, BRIEF-116 handoff); ปล่อยโต๊ะ (time, default start + 90 min, may be emptied = no release; an earlier clock = next day; equal → "เวลาปล่อยโต๊ะต้องหลังเวลาจอง"); มัดจำ (บาท) default `(perHead × headcount).toFixed(2)` or `"0.00"` when null, hint "ค่าเริ่ม ฿{perHead, no satang when whole} × {head} คน = ฿{total, 2 decimals with thousands comma} · ใส่ 0 ได้ (เพื่อน / ลูกค้าประจำ)" or "ร้านยังไม่ได้ตั้งมัดจำต่อคน · ใส่ 0 ได้" when null. Buttons [ยกเลิก] · [ปฏิเสธ] (danger) · [ยืนยัน] (primary, icon check) — "+ ส่ง QR มัดจำ" waits for W6. Body = `ConfirmSeatRequestSchema` (`releaseAt` null when empty). Form errors as BRIEF-116: each under its field, title-only Alert "ยังยืนยันไม่ได้ — แก้ n จุด". The confirm button is disabled while a confirm or decline is in flight (no Idempotency-Key on this route; a retry answers not_pending). Decline sends `{}` like `cancelReservation` (`lib/api/reservations.ts:34`). *Source: board `CF` + dialog labels; defaults: requirements step 5, BRIEF-116 P-4; button copy: Cowork proposal (W6 scope).*
  - **P-4 money fields** — accept digits with an optional `.` and ≤ 2 decimals, commas ignored (`"5,000"` ok); sent as `Number(text).toFixed(2)`; empty → "ใส่จำนวนเงิน (0 ได้)"; anything else → "จำนวนเงินต้องเป็นตัวเลข ทศนิยมไม่เกิน 2 ตำแหน่ง" (the contracts' `MoneyInputSchema` wording, `events.ts:7`). *Source: Cowork proposal.*
  - **P-5 whole-bar night** — on open the dialog reads `GET /reservations?from={startsAt − 12 h}&to={endsAt + 1 min}` (the list is `[from, to)`; +1 min keeps a booking starting exactly at `endsAt`, which the server counts) (12 h = the longest release after a start, `reservation.sql.ts` / `releaseTooLate`), key `["reservations", from, to]`, and keeps rows with `status` booked or arrived, `id` ≠ the request, whose window overlaps [startsAt, endsAt] inclusive — window = [startsAt, endsAt] for a whole bar, [startsAt, releaseAt ?? startsAt] for seats (the server's `BOOKING_WINDOW`). A whole-bar row among them → the whole-bar conflict Alert (AC 11), no list; seat rows → the overlap list (AC 9). Arrived rows are listed without buttons and still count. A 409 `RESERVATION_CONFLICT` reply is the truth: `data` parsed with `ReservationConflictDataSchema`; `overlapping: []` → the ticketed-event Alert; entries with `seats: []` → the whole-bar conflict Alert; others → the night query is refetched and the list becomes the server's entries, each matched by id to the refetched row (deposit text and [ยกเลิก] [ย้ายวัน]); an entry with no matching row is listed without buttons and still counts. *Source: design PS6 (b-variant), `NIGHT_RULE`, ui.md Action table; client pre-check + window: Cowork proposal.*
  - **P-6 whole-bar dialog** — title "ยืนยันเหมาร้าน · {weekday short} {d MMM}"; info "{name} · {note} {head} คน · HH:MM–HH:MM · คำขอจากเว็บ" (no note → "{name} · {head} คน · …"); money fields ค่าเหมาร้าน (รายได้อื่น ไม่หักจากบิล) and มัดจำ (หักจากบิลงาน), both empty and required (P-4), side by side ≥ 640 px. Overlap rows: "{HH:MM} · {name}" over "{seat labels joined ' + '} · {BRIEF-116 depositText}", [ยกเลิก] (icon x) opens the BRIEF-116 `CancelDialog` for that row, [ย้ายวัน] (icon calendar-arrow-up) opens the BRIEF-116 `BookingDialog` in edit mode; after either closes with success, the night query refetches and the whole-bar dialog shows again with "{ยกเลิก | ย้าย} {name} แล้ว · เหลือ n รายการ", or at 0 "จัดการครบแล้ว: {actions joined ' · '} — ยืนยันเหมาร้านได้" (actions in order done, e.g. "ยกเลิก คุณพี · ย้าย คุณคิว"). Button "ยืนยันเหมาร้าน (เหลือ n รายการ)" disabled while n > 0 or a whole-bar / ticketed conflict shows, else "ยืนยันเหมาร้าน" (icon check; "+ ส่ง QR" waits for W6). [ปฏิเสธ] (secondary) always enabled except after not_pending. Below 640 px the money fields stack. The cancel / edit dialog opens in place of the whole-bar dialog (one dialog on screen); the typed amounts live in the host's state and survive the round trip. Success is reported by a new optional `onDone` prop on `CancelDialog` and `BookingDialog` (called by the cancel mutation's `onSuccess` and by `useSaveBooking` on success only); their W4 Toasts ("ยกเลิกการจองแล้ว", "บันทึกแล้ว") still show. Dismissing either returns to the whole-bar dialog with nothing recorded. "ย้าย {name}" is recorded on any successful edit; whether the row stays listed is decided by the night refetch. The edit dialog's busy hint reads the night query's rows. The whole-bar form uses the same title-only Alert "ยังยืนยันไม่ได้ — แก้ n จุด"; its confirm button is disabled while a confirm or decline is in flight; below 640 px it reads "ยืนยัน (เหลือ n)" while n > 0, else "ยืนยันเหมาร้าน". *Source: board `WB`, `OV`, `journey-4`; one-dialog rule and action text: Cowork proposal.*
  - **P-7 outcomes** — seat confirm → Toast success "ยืนยันแล้ว · {name} HH:MM" · whole-bar confirm → "ยืนยันเหมาร้านแล้ว · {weekday short} {d MMM} {name}" · decline → Toast "ปฏิเสธคำขอแล้ว · {name}" with description "แจ้งลูกค้าทางโทรศัพท์ / แชท" (ui.md PG4); each closes the dialog and invalidates `RESERVATIONS_KEY` (list, night and warnings queries share the prefix). Errors in the dialog: `RESERVATION_NOT_OPEN` → the AC 7 warning Alert, both action buttons disabled, `RESERVATIONS_KEY` invalidated, [ยกเลิก] closes · seat `RESERVATION_CONFLICT` → the AC 7 danger Alert (date from the request) · `VALIDATION_ERROR` / other 4xx → danger Alert with the server message · network → "บันทึกไม่สำเร็จ — ลองอีกครั้ง" · 403 → the global permission Toast. *Source: ui.md Action table rows; Toast copy: Cowork proposal; error mapping: BRIEF-116 P-10.*
  - **P-8 phone** — below 640 px both dialogs are bottom sheets (BRIEF-116's `Drawer` sheet pattern, `BookingsDrawer.tsx:30`); the W4 edit dialog opened from the overlap list keeps its own phone layout; overlap rows put [ยกเลิก] [ย้ายวัน] on their own line. *Source: `PosPhone.dc.html` ·5, ·10.*
  - **P-9 mock rules** (copied from `reservations.controller.ts` / `whole-bar-reservations.controller.ts` / `reservation-errors.ts`): seat confirm on a non-requested row → 409 `RESERVATION_NOT_OPEN` "การจองนี้ไม่ได้อยู่ในสถานะจองแล้ว" `{reason: "not_pending"}` · seat confirm on a whole-bar row → 409 `INVALID_STATE_TRANSITION` "การเหมาร้านแก้ไขได้จากเมนูเหมาร้านเท่านั้น" · release ≤ start → 400 "เวลาปล่อยโต๊ะต้องหลังเวลาจอง" · unknown or inactive seat → 400 "ไม่พบโต๊ะ หรือโต๊ะนี้ปิดใช้แล้ว" · a seat confirm whose window meets a booked whole bar → 409 `RESERVATION_CONFLICT` "ช่วงเวลานี้มีการเหมาร้านแล้ว" data `null` · success → `booked`, seats set, `depositAmount` / `depositStatus "pending"` when > 0, else both `null` · decline → `declined` (leaves the list) for either scope; non-requested → not_pending · whole-bar confirm on a seat row → 404 `NOT_FOUND` "ไม่พบการจอง"; non-requested → not_pending; booked / arrived rows overlapping [startsAt, endsAt] → 409 `RESERVATION_CONFLICT` "ช่วงเวลานี้มีการจองหรืออีเวนต์อยู่แล้ว" `{overlapping: [{id, guestName, startsAt, seats: labels}]}` (a whole bar with `seats: []`); success → `booked`, deposit and fee `pending` when > 0. *Source: E④ code (BRIEF-103).*

## 10. Dry Run — walk the build steps (before Ready)
Walk by a fresh subagent on `main` ad746fd (2026-12-12). Every gap closed in Rev 2:
| Step | Gap found | Closed by |
|---|---|---|
| — | brief number taken: `feat/BRIEF-128-shift-restock-checklist` (+ worktree) was created by another session during drafting | renumbered BRIEF-129 (free on every branch, worktree and in BACKLOG); DR-063 free |
| 0 | `w5` row ids / control shape; phones and notes of คุณยู, คุณวี | §6 (n 13–16, `{ kind: "w5" }`, phones, notes) |
| 1 | contracts `venue-settings.test.ts:39-47` DR-058 literal throws on `parse()` · `OrdersBoard.test.tsx` literal starts at :57 | code map rows |
| 2 | `handlers.ts` venue mock is :434-442 · decline has no body (the mock's `request.json()` throws on empty) · what `requestTakenElsewhere` leaves · `overlapLate` rows when `w5` is off | code map; P-3 (decline sends `{}` like `cancelReservation`); §6 controls |
| 3 | `busySeatIds` takes `BookingValues` | builder adapts (pure rule in `confirm.ts`); no gap in behaviour |
| 4 | `depositText(row)` has no per-head input and feeds `GuestCell` / drawer; cards for a whole-bar request undecided | P-2 (one deposit text for table, cards, drawer); code map `GuestCell.tsx:16` |
| 5 | `TableChips` hard-codes "โต๊ะ" (`TableChips.tsx:19`) · chip hint not quoted · amount format in the hint | P-3 (`label` prop, hint text, amount format); code map |
| 6 | no success-vs-dismiss signal from `CancelDialog` / `BookingDialog` (`useSaveBooking.ts:24-28`, `useBookingActions.ts:67-73`) · server-only overlap entries lack a full `Reservation` · `dayTitle` in route-only `_lib/day.ts` · dismiss, W4 Toasts, "ย้าย" on the same night, edit busy rows, in-flight disable, whole-bar Alert, phone label at n = 0 | P-6 (`onDone`, dismiss, Toasts, rules); P-5 (refetch + match by id, no-button fallback); `overlapLate` reworked to a booking made late; code map (`day.ts` → `lib/`, shared files) |
| 7 | BookingDialog on a phone is a full-screen modal, not a sheet | P-8 (keeps its own phone layout) |
| 8 | As-is line also says "W5–W7 not yet" | §9 As-is line rewritten whole |
| §7 | `PublicReservationRequestSchema` does not exist (it is `ReservationRequestWriteSchema`) · staff booking needed a seat id and cookie jar · ย้ายวัน target outside the curl window | §7 rewritten with exact zsh-safe commands, `D3` inside the 7-day list |
| P-5 | list `to` is exclusive, server overlap inclusive | `to = endsAt + 1 min` |
Verified by the walk (no change): fixtures for AC 3 (busy T1, T2, T3, C1–C4; T5 free at 21:00), AC 4 counts 0 / 6, AC 7, 9, 10, 11 windows; P-9 rules match the E④ code (decline `reservation:write` for both scopes, whole-bar confirm `event:manage` → staff 403, seat confirm 0.00 → deposit `null`); every `GET /venue` `toEqual` is in §4 / §9; OpenAPI regenerated by `openapi:check`; `date -v` is BSD and zsh-safe.
Whole-brief: **A** gates exist (`openapi:check`, mobile `typecheck`, frontend e2e), `check-brief.sh` pass · **B** BRIEF-103 (#172) and BRIEF-116 (#197) merged; open `feat/BRIEF-128-shift-restock-checklist` also regenerates `docs/api/openapi.json` (whichever merges second regenerates it; no other shared file); BRIEF-122, 060, 074 and the uncommitted 123–125 do not touch these files · **C** CD-20 snapshot unchanged since BRIEF-116's check · **D** run proof feasible with the test Turnstile secret (BRIEF-103 precedent) · **E** every Read list section exists.
`Reviewed: subagent · standard · BR gaps 17 closed · 2026-12-12`

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write §6 specs (backend e2e + `requests.spec.ts`) → run red (assertions) → lock commit, spec files only | red output in handoff |
| 1 | Contract + backend: `depositPerHead` on `VenueSettingsSchema` and `get()`; unit spec + the venue literals (web unit fixtures, mobile mock); `openapi.json` regenerated; then the `menu.e2e-spec.ts` edit in its own commit (§9) | AC 1 e2e, `menu.e2e-spec.ts`, `openapi:check`, mobile typecheck green |
| 2 | Web API + mocks: three wrappers in `lib/api/reservations.ts`; venue mock field; P-9 rules, `w5` fixtures and controls in `mocks/reservations.ts` (+ test against `ReservationSchema`) | typecheck + unit green |
| 3 | Pure rules with unit tests in `lib/reservations/confirm.ts`: deposit default, money text (P-4), confirm form ↔ body (P-3), night window + filter (P-5), failure → Alert (P-5, P-7) | unit green |
| 4 | Request rows: deposit text + actions (P-2); then the `bookings.spec.ts` edit in its own commit (§9) | AC 2 green; `bookings.spec.ts` green |
| 5 | Confirm request dialog + `useRequestActions` (confirm, decline, failures) | AC 3–7 green |
| 6 | Whole-bar dialog + `useWholeBarNight`, overlap list wired to the W4 cancel / edit dialogs | AC 8–12 green |
| 7 | 390 sheets | AC 13 green |
| 8 | Gates on the final S + run proof + settled screenshots; `design.md` sync per §9 | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork) — DR-063 A, owner whole-bar entry out of W5, one brief oversize (Field, in session) |
| 3a | 2026-12-13 | DR number only: DR-060 → DR-063 (DR-060–062 were taken on `feat/BRIEF-074` after drafting); no other change |
| 3 | 2026-12-12 | Ready (Field, in session): both e2e-changes approved (`menu.e2e-spec.ts`, `bookings.spec.ts`) |
| 2 | 2026-12-12 | Dry Run gaps closed (§10): renumbered BRIEF-128 → 129, `onDone` success callback on the W4 dialogs, `TableChips` label, one deposit text, late-overlap refetch, exact §6 controls, §7 commands |
