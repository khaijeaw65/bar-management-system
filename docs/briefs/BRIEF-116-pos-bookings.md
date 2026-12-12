# BRIEF-116 — Staff run tonight's table bookings on the POS: list, new / edit, arrive, extend, cancel, release warnings and floor badges (events W4)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: events-reservations` → [requirements](../features/events-reservations/requirements.md) R4, R8, R9, R10, R12 · [design](../features/events-reservations/design.md) *Slices* W4 · [ui](../features/events-reservations/ui.md) CD-21 `bookings` (+ ต่อ 2–6), `journey-5`, `pos · 390` · [DR-058](../decisions/DR-058-venue-settings-booking-show-before.md) |
| **Status** | Ready · **Revision** 3 |
| **Depends on** | BRIEF-100 (E② bookings API, merged) · BRIEF-111 (การจอง rail + sub-tab bar, merged) · **Unblocks** W5 (requests / confirm), W6 (deposit / fee) |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-20 / CD-21 rev 6, approved 2026-12-10, snapshot `docs/features/events-reservations/design-source/CD-20/`) |
| **Run with** | build: strongest / high · audit: standard / high |
| **Flags** | none hard (web on the built E② API + one read-only field, DR-058) · **owner-accepted oversize**: two flows (manage bookings + release warnings) and backend + web in one brief (Field, in session, 2026-12-12: "One brief, oversize") |

## 1. Goal
Staff (`reservation:write`) open การจอง and run tonight's bookings: see them with their tables, release time and deposit state, take a phone or chat booking, edit it, mark the guest arrived (which opens the table with the name and headcount), extend the release time, or cancel. The POS warns 5 minutes before a booking and before its release time, and shows "เลยเวลาปล่อย" after it — on the row, as a top-bar counter with a drawer, as one Toast with one chime per change, and on the floor tiles. It never releases a table by itself. Requirements: R4, R8, R9, R10, R12.

## 2. Scope
**In:**
- **Backend + contract (DR-058):** `bookingShowBeforeMin` on `GET /venue` (`VenueSettingsSchema`), `docs/api/openapi.json`.
- **Nav:** การจอง rail → `/pos/reservations` (bookings); sub-tabs [การจอง] (`reservation:write`) and [อีเวนต์] (`event:manage`), each shown only to people who may open it (P-1).
- **Bookings page** (`bk` ·1, ·9, ·10, long, ·30, ·31; `pos390` ·1–2): range วันนี้ / 7 วัน / เดือนนี้, filter chips, rows / cards, empty, error, skeleton.
- **New / edit booking dialog** (`bk` new): table chips with busy warning, `RESERVATION_CONFLICT`.
- **Row actions** (`bk` ·5, ·6, ·32; `pos390` ·8, ·9): ลูกค้ามาแล้ว (with a table chooser for several tables), ขยายเวลา ▾ +15 / +30 / +60, ⋯ แก้ไขการจอง / ยกเลิกการจอง (staff cancel, `bk` ·23).
- **Warnings** (`bk` ·1, ·6, ·31, `journey-5`; `pos390` ·2–3): row badges, warned rows first, top-bar counter + drawer, one Toast per change (more collapse to "+n"), one chime per change.
- **Floor tiles** (`bk` ·7, `pos390` ·4): booking line + warning badge on `/pos/tables` tiles.
- Guest requests (`requested`) shown read-only with their chip (Field, in session, 2026-12-12).
- Mocks (incl. the staff mock role getting `reservation:write`, P4), unit tests, Playwright specs.

**Out:** confirm / decline requests and whole-bar confirm (W5) · deposit / fee QR, slip, record, refund, forfeit and the owner cancel / no-show money choice (W6) · checkout with a deposit (W7) · editing, extending or cancelling whole-bar rows (owner routes, W5) · any change to `UpdateVenueSettingsSchema` or to when `venue.settings_changed` is emitted (its payload embeds `VenueSettingsSchema`, `contracts/src/events/venue.ts:7-9`, so it carries the new field with no emit change) · renaming seat labels (P-3: labels show as the tables API gives them).

## 3. Acceptance Criteria
| AC | When | Then |
|---|---|---|
| 1 | `GET /venue` (owner · staff) · `PATCH /venue/settings {bookingShowBeforeMin: 45}` alone | 200 with `bookingShowBeforeMin` (default 60; 45 after the owner saved 45 via `PUT /venue-profile`) · 400 "ต้องระบุอย่างน้อยหนึ่งค่า" (the update schema strips the unknown key, `venue-settings.ts:6-20`) and the setting is unchanged |
| 2 | Owner / staff open the POS · click การจอง · staff opens `/pos/reservations/events` | rail link → `/pos/reservations`; owner lands on bookings with sub-tabs การจอง (selected) + อีเวนต์, staff sees การจอง only; staff on the events URL → shared denied screen (P-1). Unit: an `event:manage`-only holder sees the rail link and `/pos/reservations` sends them to `/pos/reservations/events` |
| 3 | Bookings page loads (clock พฤ. 10 ธ.ค. 19:56) · delayed · 500 · no bookings | header "การจอง · พฤ. 10 ธ.ค." + "จองโต๊ะ"; range วันนี้ selected; chips ทั้งหมด · รอยืนยัน · จองแล้ว · มาแล้ว with counts; rows per P-3 with warned rows on top · skeleton · danger Alert "โหลดการจองไม่สำเร็จ" + "การเตือน 5 นาทีหยุดจนกว่าจะโหลดได้ — ลองอีกครั้ง" + retry · empty "วันนี้ยังไม่มีการจอง" + "ลูกค้าโทร / แชทมา → กด จองโต๊ะ · คำขอจากหน้าเว็บจะขึ้นที่นี่ให้ยืนยัน" + จองโต๊ะ (`bk` ·1, ·9, ·10) |
| 4 | Range 7 วัน · เดือนนี้ | one `GET /reservations?from&to` per range per P-2; rows grouped by business day with the date in each row's time cell |
| 5 | A guest request (`requested`) | row with "จากเว็บ", "ยังไม่จัดโต๊ะ", chip "รอยืนยัน" (whole bar: "เหมาร้าน", "รอเจ้าของติดต่อกลับ"), no action buttons; counted under รอยืนยัน |
| 6 | จองโต๊ะ → คุณเค 4 คน, today 21:00, ปล่อย 22:30, T6 → บันทึกการจอง (and a double click on บันทึก) | one `POST /reservations` with `Idempotency-Key` and the P-4 body → dialog closes, Toast "จองแล้ว · คุณเค 21:00", row "จองแล้ว" |
| 7 | Form: name empty · headcount 0 · no table · release before start (same value) · a busy table chosen (live visit or overlapping booking) · server 409 `RESERVATION_CONFLICT` | inline contract messages; Alert "ยังบันทึกไม่ได้ — แก้ n จุด"; no request · chip "(มีลูกค้า)" and a warning line, still saves · danger Alert "จองไม่ได้ — ช่วงเวลานี้มีงานเหมาร้าน" + "เลือกวันอื่น หรือแจ้งลูกค้า", form kept |
| 8 | ⋯ → แก้ไขการจอง on คุณเอ → change table to T6 → บันทึก | dialog "แก้ไขการจอง · คุณเอ 4 คน" prefilled (incl. note); one whole-form `PATCH /reservations/:id` → Toast "บันทึกแล้ว" |
| 9 | ลูกค้ามาแล้ว on คุณเอ (one table) · on คุณบี (T2 + T3) · seat in use (409 `SEAT_IN_USE`) · row changed elsewhere (409 `RESERVATION_NOT_OPEN`) | one `POST …/arrive {tableSeatId}` → Toast "เปิด T5 · คุณเอ 4 คน", row "มาแล้ว", tables refetched · chooser "เปิดโต๊ะไหน" with T2 preselected → arrive on the picked seat · chooser stays open with "T2 มีลูกค้าอยู่ — เลือกโต๊ะอื่น" · Toast "การจองนี้เปลี่ยนสถานะแล้ว" + list refetched (P-6) |
| 10 | ขยายเวลา ▾ on คุณเอฟ (late) → +30 นาที · server 400 (past 12 h) | menu items "+15 นาที ถึง 20:00" · "+30 นาที ถึง 20:15" · "+60 นาที ถึง 20:45" (from the current `releaseAt`); one `POST …/extend {minutes:30}` → row "ปล่อย 20:15", warning cleared, Toast "ขยายเวลาแล้ว · ปล่อย 20:15" · Toast with the server message (`bk` ·5, ·6) |
| 11 | ⋯ → ยกเลิกการจอง on คุณบี (deposit ฿600 paid) · on คุณเอ (no deposit) | dialog "ยกเลิกการจอง · คุณบี 6 คน" with note "มัดจำ ฿600.00 จ่ายแล้ว — เจ้าของคืนหรือริบได้ภายหลัง" (PS1) and button ยกเลิกการจอง → `POST …/cancel` → row leaves the list, Toast "ยกเลิกการจองแล้ว" · same without the note (`bk` ·23) |
| 12 | Row action group | booked seat rows: [ลูกค้ามาแล้ว] primary · [ขยายเวลา ▾] · [⋯] (แก้ไข · ยกเลิก); a late row swaps the variants (ขยายเวลา primary); booked whole-bar rows: ลูกค้ามาแล้ว only (chooser over all active tables); arrived / requested rows: none (P-5) |
| 13 | Warnings at 19:56: คุณเอฟ released 19:45 (late), คุณบี starts 20:00 (soon) | rows carry badges "เลยเวลาปล่อย" (danger) / "อีก 5 นาที" (warning) with the left accent and sort to the top (late first); top-bar counter "การจอง 2" (P-7) |
| 14 | First evaluation after load · then (after one click on the page, which unlocks audio) a row enters "อีก 5 นาที" at 20:25 · three rows change in the same tick · sound muted | one Toast "เลยเวลาปล่อย · T7 คุณเอฟ" + "+1 การจองต้องดู" (no chime: audio is still locked until a gesture, `chime.ts:36`) · one Toast "อีก 5 นาที · C3 + C4 คุณซี" and one chime · one Toast for the most urgent + "+2 การจองต้องดู", one chime · no chime, Toasts still (P-8; `journey-5`) |
| 15 | Counter click · drawer actions | drawer "การจองต้องดู · n", hint "เรียงตามความเร่ง · เสียงเตือน 1 ครั้งต่อการเปลี่ยนสถานะ (แบบเดียวกับกระดิ่งเรียกพนักงาน)", the warned rows with the same action group; an extend there updates the list and the counter (`bk` ·4) |
| 16 | Floor `/pos/tables` at 19:56 with `bookingShowBeforeMin` 60 (bookings seat layout, §6) | T2 and T3 show "จอง 20:00 · คุณบี 6 คน (รวม T3)" / "(รวม T2)" + "อีก 5 นาที"; T7 "จอง 19:00 · คุณเอฟ · ปล่อย 19:45" + "เลยเวลาปล่อย"; T5 "จอง 19:30 · คุณเอ 4 คน" (started, not arrived); C3 and C4 "จอง 20:30 · คุณซี 2 คน (รวม C4)" / "(รวม C3)" (within 60 min); C1 / C2 (21:00) show nothing; the tile button's name is still the seat label and it opens as before (P-9, `bk` ·7) |
| 17 | Staff without `reservation:write` (mock role menu_writer) | no การจอง rail link, no counter, no floor lines; `/pos/reservations` → denied screen (`bk` ·29) |
| 18 | 1024 · 390 | 1024: deposit text joins the ที่นั่ง column (`bk` ·30, ·31) · 390: cards with the same action group, extend and ⋯ menus as sheets, drawer as a bottom sheet, floor 2 columns (`pos390` ·1–4, ·8, ·9); `main` fits |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/menu.ts:96-103` (+ `venue-settings.test.ts`) | `VenueSettingsSchema` + `bookingShowBeforeMin: z.number().int()` (DR-058) |
| `app/backend/src/modules/venue/application/venue-settings.service.ts:44-54` (+ `.spec` literals) | `get()` maps `bookingShowBeforeMin` (already on `VenueRecord`, `venue.types.ts:9` — no change there); the PATCH reply follows because `updateSettings` → `storeSettings` → `get()`; `UpdateVenueSettingsSchema` unchanged |
| `app/backend/test/venue-booking-setting.e2e-spec.ts` (new) · locked `app/backend/test/menu.e2e-spec.ts:136-143` | AC 1 · the 6-key `toEqual` gains `bookingShowBeforeMin: 60` (§9 unlock) |
| `docs/api/openapi.json` | regenerated |
| `app/mobile/src/mocks/venue.ts:10-18` | typed `VenueSettings` literal + `bookingShowBeforeMin: 60` (mobile typecheck) |
| Venue literals parsed by `VenueSettingsSchema` in unit tests: `app/frontend/src/app/pos/orders/**/OrdersBoard.test.tsx:58`, `app/mobile/**/VenueSettingsScreen.test.tsx:51`, `app/frontend/src/app/pos/tables/_components/session.fixture.ts:93` (`venueOn`) | + `bookingShowBeforeMin: 60` (paths from `git grep`; none is an e2e file) |
| `app/frontend/src/lib/api/reservations.ts` (new) | `GET /reservations`, `POST`, `PATCH`, `…/arrive`, `…/extend`, `…/cancel` |
| `app/frontend/src/mocks/reservations.ts` (new) · `mocks/handlers.ts` (`posMockControls` :263-271, venue mock :430-437 + `bookingShowBeforeMin: 60`, default `GET */api/reservations` → `[]` so unit tests with `onUnhandledRequest: "error"` stay green, tables mock gains the `bookings` layout) · `mocks/permissions.ts:22-29` (P-1) · `mocks/iam.ts:42` follows | fixtures (§6), controls, API rules (P-11) |
| `app/frontend/src/app/pos/_components/PosRail.tsx:25-45` (+ `PosRail.test.tsx:47,67,78`) · `lib/permissions/pos-routes.ts:19-20` (+ `pos-routes.test.ts:20`) · `app/frontend/src/app/pos/settings/**/PoliciesScreen.test.tsx:39` ("13 สิทธิ์" → "14 สิทธิ์") | P-1 |
| `app/frontend/src/app/pos/reservations/page.tsx` · `layout.tsx` · `_components/ReservationsSubTabs.tsx` | bookings page replaces the redirect; tabs per permission (tablist keeps `aria-label="การจอง"`) |
| `app/frontend/src/app/pos/reservations/_components/**` · `_hooks/**` · `_lib/**` (+ tests) (new) | list, rows / cards, booking dialog, arrive chooser, extend / ⋯ menus, cancel dialog; pure rules: range (incl. a helper business date + cutoff → ISO instant with `+07:00`; `lib/utils/business-date.ts` has only `businessToday`:7 and `addDays`:13), filters, sort, warning state, row text; a 30 s clock hook (the events `useNow` ticks 60 s) |
| `app/frontend/src/hooks/useBookingWarnings.ts` (new) mounted in `app/frontend/src/app/pos/_components/BoardEvents.tsx` beside `usePosAlerts` (:10) · `app/frontend/src/app/pos/_components/BookingCounter.tsx` (new, client) in `PosTopBar.tsx` · drawer | P-7, P-8 |
| `app/frontend/src/app/pos/tables/_components/TableCard.tsx:14-28` · `SeatSection.tsx` (forwards props) · `TableGrid.tsx` | floor booking line + badge (P-9); `TableGrid.test.tsx:72`, `TableGrid.permissions.test.tsx:36,43,45` stay green unchanged |
| `app/frontend/e2e/bookings.spec.ts` · `booking-warnings.spec.ts` (new) · locked `events-cms.spec.ts:88-94,164-205` · locked `pos-permissions.spec.ts:17` | §6; §9 unlocks |
| `docs/features/events-reservations/design.md` (§9) | Step 10 sync |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/decisions/DR-058-…` | Option A, Locks | the field |
| `docs/features/events-reservations/requirements.md` | R4, R8, R9, R10, R12 · Flow rows 3, 8, 9 | rules |
| `docs/features/events-reservations/design.md` | Decisions: table bookings / no auto-release, warnings are POS timers · P2 *Reservations* row · Contract additions PS1, PS7, "POS nav" · Code map rows `reservation.service.ts`, `reservations.controller.ts`, `visit-opener.adapter.ts` · *Slices* W4 | API + rules |
| `docs/features/events-reservations/ui.md` | Screen × State rows *Bookings*, *Warnings*, *Extend menu*, *⋯ menu*, *Floor tiles*, *Cancel / no-show* (staff part) · Action table rows *List bookings + warnings*, *New booking*, *Arrive*, *Extend release*, *Cancel / no-show* · Behaviour decisions (chips busy, warnings, action group, PS1 note) · Messages: POS line | behaviour + copy |
| `docs/features/events-reservations/design-source/CD-20/project/` | `Bookings*.dc.html` (states named in §2), `Journey5.dc.html`, `PosPhone.dc.html` · `Screen.dc.html` blocks `W`, `row`, `BK`, `FT` / `FL`, `TB`, `CX` (staff), `hasNew`, `hasDrawer`, `PAGES.bookings` | look + copy |
| `app/packages/contracts/src/schemas/reservations.ts` | `ReservationSeatsWriteSchema`, `ReservationSchema`, `ReservationListQuerySchema`, `ReservationExtendSchema`, `ReservationArriveSchema`, `ReservationArriveResultSchema` | shapes + messages |
| `app/backend/src/modules/events/infrastructure/http/reservations.controller.ts` | list, create, PATCH, extend, cancel, arrive + `SEATS_RULE`, `ROW_RULE` | mock rules |
| `app/frontend/src/hooks/usePosAlerts.ts` · `lib/sound/chime.ts` · `hooks/useSoundState.ts` | Toast + chime + mute pattern | P-8 |
| `app/frontend/src/app/pos/tables/_components/TableCard.tsx`, `TableGrid.tsx` · `lib/api/tables.ts` | floor + busy tables | P-4, P-9 |
| `app/frontend/src/app/pos/reservations/**` (BRIEF-111), `stock/purchasing/**` (BRIEF-107) | tabs, dialogs, menus, mock controls | precedent |
| `docs/handoffs/BRIEF-111.md`, `BRIEF-112.md`, `BRIEF-115.md` | *Questions the brief did not answer* · e2e notes | lessons (alert filter, 390 `main`, clock per page, switch track, shared Redis) |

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
PGDATABASE_TEST=bar_test_116 pnpm --filter @bar/backend test:e2e
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
pnpm --filter @bar/mobile typecheck
```
The mobile typecheck proves the `VenueSettingsSchema` change breaks no consumer.

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits the test files only as `test(BRIEF-116): acceptance (red)`. Locked from then on. Specs drive mocks through `window.__posMock.reservations` controls and the role through `sessionStorage "pos-mock-role"`. **Clock:** `bookings.spec.ts` sets `page.clock.setFixedTime(...)` before each `page.goto`; `booking-warnings.spec.ts` uses `page.clock.install({ time })` before `page.goto` and moves time with `page.clock.fastForward(...)` (fixed time never advances — precedent `customer-pay.spec.ts:33,46`). **Chime:** an `addInitScript` wraps `AudioContext.prototype.createOscillator` with a counter on `window`; the spec asserts the count grew by one chime's oscillators (the builder records how many one bell uses, `chime.ts:92`) after a page click has unlocked audio; mute = `addInitScript` setting `localStorage "bar.pos.sound" = "off"` (`chime.ts:8`). Alerts are found with `getByRole("alert").filter({ hasText })`; at 390 layout checks measure `main`.

**Seat layout:** control `reservations.layout = "bookings"` swaps the tables mock to T1–T7 (table) and C1–C4 (counter), T1 holding คุณอี's live visit, every other seat free. Only the booking specs turn it on; the default layout (`handlers.ts:165-183`) and `tables.spec.ts` stay untouched.

**Fixtures** (business day พฤ. 10 ธ.ค. 2569, cutoff `06:00`, clock 19:56 Bangkok = `2026-12-10T12:56:00Z`):
| Guest | Status / scope / source | Start → release | Seats | Deposit | Expected at 19:56 |
|---|---|---|---|---|---|
| คุณอี 2 คน | arrived, seats, staff | 18:30 → — | T1 | — | "มาแล้ว", no actions |
| คุณเอฟ 4 คน | booked, seats, staff | 19:00 → 19:45 | T7 | — | late |
| คุณเอ 4 คน | booked, seats, staff | 19:30 → 21:00 | T5 | — | none |
| คุณบี 6 คน | booked, seats, guest | 20:00 → 21:30 | T2, T3 | 600.00 paid | soon |
| คุณซี 2 คน | booked, seats, staff | 20:30 → 22:00 | C3, C4 | 200.00 pending | none (soon at 20:25) |
| คุณจี 2 คน | booked, seats, staff | 21:00 → 22:30 | C1, C2 | — | none (outside 60 min on the floor) |
| คุณดี 6 คน | requested, seats, guest | 21:00 → — | — | — | "รอยืนยัน", read-only |
| คุณเอช 25 คน | requested, whole_bar, guest | ส. 26 ธ.ค. 19:00 → 02:00 | — | — | only in เดือนนี้ |
| คุณไอ 4 คน | cancelled, seats, staff | 22:00 → — | T4 | — | not listed |
Chip counts for วันนี้: ทั้งหมด 7 · รอยืนยัน 1 · จองแล้ว 5 · มาแล้ว 1. Venue mock `bookingShowBeforeMin` 60. Mock answers follow P-11.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | owner + staff sessions, `seed:venue` | `GET /venue`; owner `PUT /venue-profile` 45 (body helper as `events-cms.e2e-spec.ts:215`) then `GET /venue`; `PATCH /venue/settings {bookingShowBeforeMin: 45}` | 60 · 45 · 400 + still 45 | `app/backend/test/venue-booking-setting.e2e-spec.ts` |
| 2 | roles owner / staff / menu_writer | open `/pos/tables`, click การจอง, open `/pos/reservations/events` | URL, tab sets, denied (AC 2, 17) | `app/frontend/e2e/bookings.spec.ts` |
| 3–5 | fixtures; list controls delay / error / empty | open `/pos/reservations`; switch ranges and chips | header, counts, order (late, soon, then by start), request rows without buttons, query `from` / `to` per P-2 | same |
| 6–8 | fixtures | create (+ double click → one booking), invalid, busy chip (T1), conflict, edit | bodies (write log), messages, Toasts | same |
| 9–12 | fixtures | arrive ×4, extend ×2, cancel ×2, action group per row kind | requests, Toasts, row states | same |
| 13–15 | fixtures, `clock.install` 19:56 | load; click the page; `fastForward` to 20:25; control `extraSoonAt2025` adds two more rows starting 20:30 for the "+2" case; mute via localStorage | badges, order, counter, Toast texts and count, oscillator counter per the §6 chime rule | `app/frontend/e2e/booking-warnings.spec.ts` |
| 16 | fixtures, layout `bookings`, clock 19:56 | open `/pos/tables` | tile lines / badges per AC 16; `getByRole("button", { name: "T5" })` still resolves | same |
| 18 | 1024 · 390 | bookings, drawer, floor | layouts per AC 18 | same |

## 7. Run proof  *(runproof)*
As BRIEF-099 §7 (throwaway DB `bar_proof_116` in all four places, health polling, web `:3010`, API `:3011`, demo login) + `seed:venue`, `seed:menu`, `seed:staff`, and the throwaway Redis container line from the BRIEF-115 handoff (never the shared Redis). Owner (normal window): ตั้งค่า › หน้าเว็บร้าน → แสดงการจองบน POS ล่วงหน้า 30 → บันทึก. Staff: demo login in a **private window** (cookies on `localhost` are shared across ports, so a second tab would replace the owner session); open the POS only after the owner saved, or reload it (the profile save emits no venue event and `["venue"]` is cached 60 s). The staff API check uses its own cookie jar; the value printed should be 30:
```bash
curl -s -c /tmp/s -H 'content-type: application/json' -d '{"role":"staff"}' localhost:3011/api/auth/demo-login
curl -s -b /tmp/s localhost:3011/api/venue | jq '.data.bookingShowBeforeMin'
```
In the staff window: การจอง → จองโต๊ะ: a guest starting now + 6 min, ปล่อย 4 min after the start, one free table → the row shows "อีก 5 นาที" within a minute (Toast + chime after any click on the page, counter 1); `/pos/tables` shows the booking line on that table. After the start time passes the row stays warned (release is 4 min away); ขยายเวลา +15 → the warning clears and the counter hides. ลูกค้ามาแล้ว → the table opens with the guest name and headcount (screenshot of the floor + the session drawer). Then list today's bookings, with the `+` in the offset encoded by curl:
```bash
curl -s -G -b /tmp/s localhost:3011/api/reservations --data-urlencode "from=$(date +%Y-%m-%d)T06:00:00+07:00" --data-urlencode "to=$(date -v+1d +%Y-%m-%d)T06:00:00+07:00" | jq '.data[] | {guestName, status, releaseAt, visitId}'
```
Expected: the booking `arrived`, `releaseAt` moved by 15 min, `visitId` set. Record raw output when a path returns `null`. Screenshots: one per screen AC from the e2e runs at 1280 / 1024 / 390, plus the live ones.

## 8. UI  *(ui)*
`screens` — CD-21 `bookings` (+ ต่อ 2–6) states named in §2, `journey-5`, `pos · 390` ·1–4, ·8, ·9. HeroUI v3 + DS tokens; copy from `Screen.dc.html` unless a P-item says otherwise. Not on the boards, decided here: the arrive chooser (AC 9), the deposit field left out of the booking dialog (W6), the note field (P-4), range grouping (P-2), first-load Toast (P-8), the staff-only cancel dialog for everyone until W6 (AC 11). Token drift `docs/features/stock/ui.md` D1 / D2 applies (FE-10). Denied = shared `RequirePermission`.

## 9. Guard — unlocks and pre-decided items
- **Unlocked protected files:**
  - `app/frontend/e2e/pos-permissions.spec.ts:17` `toHaveCount(5)` → `toHaveCount(6)` (staff gets การจอง), own commit, `Approved-by: Field (e2e-change)`. *Source: Field, in session, 2026-12-12 ("Approve e2e-change").*
  - `app/frontend/e2e/events-cms.spec.ts` — BRIEF-111's temporary nav, which BRIEF-111 P-1 said W4 would change; nothing else in the file. Own commit, `Approved-by: Field (e2e-change)`:
    - `:88-94` `openListWith`: after the rail click, expect `/pos/reservations$`, click tab อีเวนต์ in tablist "การจอง", then expect `/events$`.
    - `:164-184` owner nav test: href list `["/pos/payment", "/pos/reservations", "/pos/menu"]`; after the click expect `/pos/reservations$`; tabs count 2 with texts `["การจอง", "อีเวนต์"]`, การจอง selected; click อีเวนต์ → heading อีเวนต์, that tab selected, rail link still `aria-current="page"`.
    - `:186-190` redirect test → "/pos/reservations opens bookings": heading starts with "การจอง", URL stays.
    - `:192-205` staff test: the rail link การจอง is visible with href `/pos/reservations` (was count 0); the events URL still shows the denied screen and no `/api/event` call.
    *Source: Field, in session, 2026-12-12 ("Approve e2e-change").*
  - `app/backend/test/menu.e2e-spec.ts:136-143` — the `GET /venue` `toEqual` gains `bookingShowBeforeMin: 60`; nothing else. Own commit, `Approved-by: Field (e2e-change)`. *Source: Field, in session, 2026-12-12 ("Approve e2e-change").*
  - `docs/features/events-reservations/design.md` — Step 10 only: DR-058 *Locks* line (Contract additions) and the Code map row `venue-settings.service.ts`; Code map row `app/frontend/src/app/pos/reservations/**` (+ "bookings list, dialogs, warnings — BRIEF-116"); *Slices* W4 cell " · **built — BRIEF-116**"; As-is line → "W1, W4, W8 built".
  - `docs/decisions/DR-058-…` rides in the seed commit with `Approved-by: Field (decision)` (lesson L-005).
- **Pre-decided:**
  - **P-1 nav** — rail item href `/pos/reservations` (replaces `/pos/reservations/events` in the `RailItem.href` union). `pos-routes.ts` replaces the `:19-20` rule with two, in this order: `/^\/pos\/reservations\/events(\/|$)/` → `["event:manage"]`, then `/^\/pos\/reservations\/?$/` → `["reservation:write", "event:manage"]` (any one opens it, `canOpenPath`), so the rail link shows for either code. The bookings page renders for `reservation:write`; a person with only `event:manage` is sent to `/pos/reservations/events` (`router.replace`). `ReservationsSubTabs` shows การจอง (href `/pos/reservations`) when `can("reservation:write")` and อีเวนต์ (href `/pos/reservations/events`) when `can("event:manage")`, selected by pathname. Mock role: add `"reservation:write"` to the `staff:` entry only (`[...STAFF_CODES, "inventory:open_container", "reservation:write"]`) — never to `STAFF_CODES`, which `menu_writer` spreads (AC 17). *Source: design "POS nav" line; BRIEF-111 P-1; Field, in session, 2026-12-12 (e2e-change); rule shape: Cowork proposal.*
  - **P-2 ranges** — business day by `businessDayCutoff` (existing util `lib/utils/business-date.ts`): วันนี้ = [today's business-day start, +1 day) · 7 วัน = [today's start, +7 days) · เดือนนี้ = [business-day start of the 1st of this month, of the 1st of next month) (≤ 31 days, API limit). One query per range, key `["reservations", from, to]`, `refetchInterval` 60 s and on window focus (other devices' changes). Header "การจอง · {weekday short} {d MMM}" for วันนี้; for 7 วัน / เดือนนี้ each row's time cell shows "{d MMM} HH:MM". The warnings hook always reads today's range on its own query (same key as วันนี้, so it is shared). *Source: board `BK.ranges`; Cowork proposal.*
  - **P-3 rows** — columns เวลา · ปล่อย ("19:00" / "ปล่อย 19:45"; whole bar "ถึง 02:00") · ลูกค้า · ที่นั่ง ("คุณบี · 6 คน", badges "จากเว็บ" for `source guest` and "เหมาร้าน" for `whole_bar`; seat labels exactly as the API gives them (`T2`, `C3`), joined " + " — "T2 + T3"; the board's "โต๊ะ 2 + 3" is sample copy (Field, in session, 2026-12-12: "As named") — or "ยังไม่จัดโต๊ะ" for a seat request with no seats, `note` or "ทั้งร้าน" for whole bar) · มัดจำ ("ไม่เก็บมัดจำ" when null; "มัดจำ ฿600 จ่ายแล้ว" / "รอสลิป" for pending / "คืนแล้ว" / "ริบแล้ว" / "ใช้แล้ว" by `depositStatus`; amounts without satang when whole) · สถานะ chip (booked "จองแล้ว" info · arrived "มาแล้ว" success · requested "รอยืนยัน" warning — whole bar "รอเจ้าของติดต่อกลับ") + warning badge · actions. Filter chips: ทั้งหมด (all listed) · รอยืนยัน (requested) · จองแล้ว (booked) · มาแล้ว (arrived); `cancelled`, `declined`, `released` are not listed in W4. Sort: late, then soon, then `startsAt`, then id. Footer hint from the board. At < 1100 px the deposit joins the ที่นั่ง column (board `BK.cols`). *Source: board `row` / `BK`; status mapping: Cowork proposal.*
  - **P-4 booking form** — dialog "จองโต๊ะ (โทร / แชท)" / "แก้ไขการจอง · {name} {head} คน": ชื่อลูกค้า · เบอร์โทร (ไม่บังคับ) · จำนวนคน · วัน · เวลา · ปล่อยโต๊ะ (time, may be empty = no release; an earlier clock time is the next day; equal → "เวลาปล่อยโต๊ะต้องหลังเวลาจอง") · หมายเหตุ (optional textarea, so editing a guest note never wipes it) · โต๊ะ chips from `GET /tables` (label + seat count; "(มีลูกค้า)" when `currentVisit !== null` or another booked row on that seat overlaps [start, release ?? start + 2 h]; picking one shows "โต๊ะนี้มีลูกค้าหรือจองช่วงนั้นแล้ว — บันทึกได้ แต่ตรวจกับลูกค้าก่อน" and never blocks). New form defaults: today, the next full half hour, ปล่อย = start + 90 min, headcount 2. No deposit field (W6). Body = `ReservationSeatsWriteSchema` whole form (`releaseAt` null when empty). `Idempotency-Key` = one UUID per dialog open. *Source: board `hasNew`, ui.md behaviour (chips); defaults + note: Cowork proposal.*
  - **P-5 actions** — action group per board `row`: booked seat rows [ลูกค้ามาแล้ว] · [ขยายเวลา ▾] · [⋯]; late → ขยายเวลา primary, ลูกค้ามาแล้ว secondary; booked whole-bar rows [ลูกค้ามาแล้ว] only (ROW_RULE: edit / extend / cancel are owner routes, W5); arrived / requested rows none. Extend menu items "+15 นาที / +30 / +60" with "ถึง HH:MM" computed from `releaseAt ?? startsAt`. Cancel dialog = the board's staff variant for everyone in W4 (W6 adds the owner money choice): no kind radio, the PS1 note when `depositStatus` is `paid`. *Source: board `BK.more`, `BK.ext`, `CX` staff; ROW_RULE.*
  - **P-6 arrive** — one seat → call at once; several → chooser "เปิดโต๊ะไหน · {name} {head} คน" listing the booking's seats (whole bar: every active table), first preselected, [ยกเลิก] [เปิดโต๊ะ]. Success → Toast "เปิด {label} · {name} {head} คน" (e.g. "เปิด T5 · คุณเอ 4 คน"), refetch reservations and `TABLES_KEY`; stay on the page. `SEAT_IN_USE` → inline in the chooser (one-seat bookings open the chooser to show it); `RESERVATION_NOT_OPEN` → Toast + refetch. *Source: Field, in session, 2026-12-12 (pick the table); copy: Cowork proposal.*
  - **P-7 warning state** — for `status booked` only, with the clock re-read every 30 s: **late** when `releaseAt ≤ now`; **soon** when `now ∈ [startsAt − 5 min, startsAt)` or `now ∈ [releaseAt − 5 min, releaseAt)`; else none (no `releaseAt` → never late). Badges: soon "อีก 5 นาที" (warning, bell icon), late "เลยเวลาปล่อย" (danger, clock-alert), left accent per board `W`. Counter "การจอง n" in `PosTopBar` (n = warned rows today), hidden at 0 and for people without `reservation:write`; below 640 px it shows the bell icon + n only, with `aria-label "การจองต้องดู n"`; click → drawer (`bk` ·4). *Source: R8, board `W`; 30 s tick and the narrow counter: Cowork proposal.*
  - **P-8 Toast + chime** — a "change" = a row entering soon or late (or soon → late). Each tick collects the rows that changed: one Toast titled "{อีก 5 นาที | เลยเวลาปล่อย} · {seats} {name}" for the most urgent (late first), description "+n การจองต้องดู" when more changed, at most one booking Toast on screen (`toast.close(previousId)` before the new `toast.warning` / `toast.danger`); one `playChime("bell")` per tick with changes — `chime.ts` itself skips it when muted or before a user gesture unlocked audio. The first evaluation after the page loads counts as a change for rows already warned. Runs in the POS shell (mounted beside `usePosAlerts`) for anyone with `reservation:write`, so it works on every POS page. The list error stops warnings and shows the AC 3 Alert text on the bookings page. *Source: ui.md behaviour decisions (one Toast, +n, one sound per change); first-load rule: Cowork proposal.*
  - **P-9 floor** — a tile shows the earliest booked row on its seat with `startsAt − bookingShowBeforeMin ≤ now` (from `GET /venue`, DR-058) or any warning: line "จอง HH:MM · {name} {head} คน" (+ " (รวม{other seats})" when the booking spans several), late rows "จอง HH:MM · {name} · ปล่อย HH:MM", plus the P-7 badge (" (รวม{other labels})", e.g. "(รวม T3)"). The line sits outside the tile's `<button>` so the button's accessible name stays the seat label; bookings come from the shared today query (`TableSummary` has no booking data). Walk-ins are never blocked: the tile's tap behaviour is unchanged. *Source: R9, board `FT`; DR-058; placement: Cowork proposal.*
  - **P-10 errors** — `VALIDATION_ERROR` / other 4xx in the dialog → danger Alert with the server message, form kept; network → "บันทึกไม่สำเร็จ — ลองอีกครั้ง"; 403 → the global permission Toast; `RESERVATION_CONFLICT` → the AC 7 Alert copy (not the server message). *Source: BRIEF-111 P-10 precedent.*
  - **P-11 mock rules** (copied from `reservations.controller.ts` / `reservation-errors.ts`): unknown or inactive seat → 400 "ไม่พบโต๊ะ หรือโต๊ะนี้ปิดใช้แล้ว" · create / PATCH dated ส. 19 ธ.ค. → 409 `RESERVATION_CONFLICT` "ช่วงเวลานี้มีการเหมาร้านแล้ว" · extend past start + 12 h → 400 "ขยายเวลาปล่อยโต๊ะได้ไม่เกิน 12 ชั่วโมงหลังเวลาจอง" · any action on a non-booked row → 409 `RESERVATION_NOT_OPEN` "การจองนี้ไม่ได้อยู่ในสถานะจองแล้ว" `{reason: "not_pending"}` · edit / extend / cancel on a whole-bar row → 409 `INVALID_STATE_TRANSITION` "การเหมาร้านแก้ไขได้จากเมนูเหมาร้านเท่านั้น" · arrive on a seat outside the booking → 400 "โต๊ะนี้ไม่ได้อยู่ในการจอง หรือปิดใช้แล้ว" · arrive on T2 with control `arriveSeatInUse` → 409 `SEAT_IN_USE` · extend / cancel return the full `Reservation`; arrive returns `{reservation, visitId, headcount}` and gives the seat a live visit · a repeated `Idempotency-Key` returns the first answer without a second row. *Source: E② code (BRIEF-100).*

## 10. Dry Run — walk the build steps (before Ready)
Walk by a fresh subagent on `origin/main` c62eddd (2026-12-12). Every gap closed in Rev 2:
| Step | Gap found | Closed by |
|---|---|---|
| 0 | `setFixedTime` + `fastForward` cannot reach 20:25 · chime not observable (audio locked before a gesture, 2 s throttle) · mock seats T7 / C2 / C3 missing | §6 Clock + Chime rules; AC 14 (no chime before a click); §6 Seat layout control |
| 1 | `app/mobile/src/mocks/venue.ts`, venue literals in 3 unit tests, locked `menu.e2e-spec.ts:136-143` not listed · WS payload *does* carry the field · `venue.types.ts` needs no change · PATCH with the field alone = 400 "ต้องระบุอย่างน้อยหนึ่งค่า" (schema strips, not strict) | code map; §9 unlock; §2 Out + DR-058 Context wording; AC 1 |
| 2 | seat labels + controller rules to copy · staff code goes on the `staff:` entry, not `STAFF_CODES` (menu_writer spreads it) · `iam.ts:42` follows · default `/api/reservations` handler for unit tests | P-3, P-11, P-1, code map |
| 3 | no helper for business date → ISO instant; `useNow` ticks 60 s | code map (`_lib`, 30 s hook) |
| 4 | rail rule hides the link from `event:manage`-only holders · locked `events-cms.spec.ts:88-94,164-205` (incl. the staff "no rail link" test) · `PosRail.test.tsx:47,67,78`, `PoliciesScreen.test.tsx:39` | P-1; §9 exact edits; code map |
| 7 | arrive Toast would read "เปิดโต๊ะ โต๊ะ 5" | P-6 "เปิด {label}"; AC 9 |
| 8 | `usePosAlerts` mounts in `BoardEvents.tsx` (not in map) · one-Toast replacement API | code map; P-8 (`toast.close`) |
| 9 | AC 16 omitted T5 (คุณเอ qualifies) · a line inside the tile button breaks `name: "C1"` tests · `SeatSection.tsx` forwards props | AC 16; P-9 placement; code map |
| 10 | run proof: `+07:00` unencoded, `#` comment under zsh, extend did not clear the start warning, shared cookies, no Redis line, cached venue | §7 rewritten |
Whole-brief: **A** gates exist (`openapi:check`, mobile `typecheck`, frontend e2e), `check-brief.sh` / `check-docs.sh` pass · **B** BRIEF-100, 111 merged; open `feat/BRIEF-114` touches `mocks/handlers.ts` and `mocks/permissions.ts` (textual merge only) · **C** CD-20 snapshot hashes match `ui.md:124,141,143,148`; all Screen blocks present · **D** run proof feasible after the §7 fixes · **E** every Read list section exists.
`Reviewed: subagent · standard · BR gaps 22 closed · 2026-12-12`

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Write §6 specs (backend e2e + two web specs) → run red (assertions) → lock commit, spec files only | red output in handoff |
| 1 | Contract + backend: `bookingShowBeforeMin` on `VenueSettingsSchema` and `get()`; unit spec + the venue literals (web, mobile mock, unit fixtures); `openapi.json` regenerated; then the `menu.e2e-spec.ts` edit in its own commit (§9) | AC 1 e2e, `menu.e2e-spec.ts`, `openapi:check`, mobile typecheck green |
| 2 | Web API + mocks: `lib/api/reservations.ts`, `mocks/reservations.ts` (§6 fixtures, seat layout, controls, P-11), default handler, venue mock field, staff mock role (+ `PoliciesScreen.test.tsx`) | typecheck + unit green |
| 3 | Pure rules with unit tests: ranges (P-2), row text + filters + sort (P-3), warning state (P-7), form ↔ body (P-4) | unit green |
| 4 | Nav (P-1): rail href, route rules, tabs per permission, bookings page in place of the redirect (+ `PosRail.test.tsx`, `pos-routes.test.ts`); then the `events-cms.spec.ts` and `pos-permissions.spec.ts:17` edits, each in its own commit (§9) | AC 2, 17 green; `events-cms` + `pos-permissions` green |
| 5 | Bookings list: ranges, chips, rows / cards, request rows, empty / error / skeleton | AC 3–5 green |
| 6 | Booking dialog: new + edit, busy chips, validation, conflict | AC 6–8 green |
| 7 | Actions: arrive (+ chooser), extend menu, ⋯ menu, cancel dialog | AC 9–12 green |
| 8 | Warnings: badges + sort, counter + drawer, Toast + chime hook in the POS shell | AC 13–15 green |
| 9 | Floor tiles on `/pos/tables`; 1024 / 390 layouts | AC 16, 18 green |
| 10 | Gates + run proof + screenshots; `design.md` sync per §9 | all green, proof recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-12 | Initial draft (Cowork) — one brief oversize, requests read-only, arrive chooser, staff mock + `pos-permissions` e2e-change, DR-058 A (Field, in session) |
| 3 | 2026-12-12 | Ready (Field, in session): seat names as given, `events-cms` + `menu.e2e-spec` e2e-change approved |
| 2 | 2026-12-12 | Dry Run gaps closed (§10): seat labels as given, bookings seat layout, clock / chime test rules, P-1 rail rule for either code, exact `events-cms` edits + `menu.e2e-spec` unlock, P-11 mock rules, code map additions, run proof fixes |
