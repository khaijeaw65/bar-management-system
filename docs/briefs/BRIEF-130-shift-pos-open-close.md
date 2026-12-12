# BRIEF-130 — Manager opens and closes the shift on the POS: open dialog + 4-step close stepper (shift-cash-close slice S③)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: shift-cash-close` → [requirements](../features/shift-cash-close/requirements.md) Flow 1–6 · [design](../features/shift-cash-close/design.md) *Slices* S③ · [ui](../features/shift-cash-close/ui.md) CD-19 `open · POS`, `close · POS stepper`, `close (ต่อ)`, `journey-1`, `phone · 390` |
| **Status** | Ready · **Revision** 2 |
| **Depends on** | BRIEF-117 (S① shift API) — merged (`2415ff7`) · BRIEF-128 (S② restock checklist) — merged (`686d236`) · **Unblocks** none (S④ is independent) |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-19 rev 4, approved 2026-12-10, snapshot `docs/features/shift-cash-close/design-source/CD-19/`) |
| **Run with** | build: strongest / high · audit: standard / high |
| **Flags** | none hard (web on the built S① / S② API + one read-only venue field) · **owner-accepted oversize**: backend + web in one brief (Field, in session, 2026-12-13: expose the flag + seed on) |

## 1. Goal
A manager (`shift:manage`) taps กะ on the POS rail, opens the shift, and at the end of the night closes it step by step: ① the money by confirmation method and the open tabs, ② tick the transfers a staff member confirmed by hand, ③ send low-stock items to the reorder list, ④ review what is still open and close. No step blocks. The rail item shows only when the venue has shift close turned on. Requirements: Flow 1–6 (step 6 without the staff check-out) · R1–R5, R7 · PS1–PS4, PS7 · PG1, PG2.

## 2. Scope
**In:**
- **Backend + contract:** `shiftCloseEnabled` (read-only) on `GET /venue` (`VenueSettingsSchema`); `seed:venue` turns it on; `docs/api/openapi.json`.
- **Nav:** rail item กะ → `/pos/shift` (P-2).
- **Open** (`open · POS` ·1–·7): no-shift state, open dialog / sheet, pending, `SHIFT_ALREADY_OPEN`, just-closed Toast, 1024, 390.
- **Close stepper** (`close · POS stepper` ·1–·9, `close (ต่อ)` ·10–·20, `journey-1`, `phone · 390` ① ② ④ + confirm sheet).
- Mocks (`window.__posMock.shift`), unit tests, Playwright spec.

**Out:**
- Staff card + check-out at close (R8, PS6) → staff-schedule.
- Closed summary, history, review → S④ (back office). The "ดูสรุป" / "รายงาน › ประวัติกะ" link targets do not exist yet (P-6).
- The settings toggle for `shift_close_enabled` (PG1) → back-office settings screens.
- Any change to `UpdateVenueSettingsSchema`.
- Board elements the API cannot feed (P-6): verified / cash row counts, the open tabs' staff and amount, the "กะล่าสุด" line, the top-bar shift chip, the ·14 "ปิดเมื่อ … โดย …" line, the history links, every staff check-out line and panel (R8).
- The board's close ·15 copy: staff on `/pos/shift` get the shared `Forbidden` screen unchanged (P-2).

## 3. Acceptance Criteria
Copy, colours, layout and step-rail rules come from `design-source/CD-19/project/Screen.dc.html` (`renderVals()`, the `stp(...)` calls) unless a P-item says otherwise. Money comes from the API as strings; the page never computes totals.

| AC | When | Then |
|---|---|---|
| 1 | `GET /api/venue` after `seed:venue` · after `UPDATE venue SET shift_close_enabled = false` · `PATCH /api/venue/settings {shiftCloseEnabled: true}` alone | 200 with `shiftCloseEnabled: true` · `false` · 400 `VALIDATION_ERROR` "ต้องระบุอย่างน้อยหนึ่งค่า" (the update schema strips the unknown key) and the value is unchanged |
| 2 | Owner / manager open the POS with the venue flag on · flag off · staff (no `shift:manage`) with the flag on · staff opens `/pos/shift` | rail link "กะ" (clock icon) right after สต็อก, before the inert แขก item → `/pos/shift` · no link · no link (and no `GET /venue` from the rail) · the shared `Forbidden` screen (`RequirePermission.tsx`), unchanged |
| 3 | `/pos/shift` with no open shift (`GET /shifts/current` → 409 `NO_OPEN_SHIFT`) | open ·1: the no-shift state with the page button "เปิดกะ" (board copy, without the "กะล่าสุด" line and the "ดูประวัติกะ" link, P-6) |
| 4 | เปิดกะ → dialog (note optional, trimmed, ≤ 500) → the dialog's เปิดกะ (and a double click) · open answers 500 / network | the dialog shows the board's lines: วันทำการ from `businessToday(now, venue.businessDayCutoff)` with the Buddhist year and "(ตัดรอบ HH:mm)", เวลาเปิด now, เปิดโดย `GET /auth/me` `displayName`, the note placeholder · one `POST /shifts` with `{ note? }` (open ·2 → ·3 pending) → the stepper at ① for the new shift · danger Toast, the dialog stays with the note |
| 5 | Open answers 409 `SHIFT_ALREADY_OPEN` with `details` (ต้น, 18:00) | open ·4 (board `OP`): title "มีกะเปิดอยู่แล้ว", text "กะ 18:00 เปิดโดย ต้น · เปิดอยู่ <h> ชม. <m> นาที" from `details` and now, "มีกะเปิดได้ครั้งละหนึ่งกะ", button "ไปที่กะที่เปิดอยู่" → refetches `GET /shifts/current` and shows the stepper |
| 6 | Stepper loads (delayed · 500) | ·8 skeleton · ·9 danger Alert + retry (retry refetches) |
| 7 | ① with the mock shift (opened 18:00, business date 9 ธ.ค., by Beam; clock 02:04; 2 open tabs) | page head "ปิดกะ · กะ 18:00", sub-line "กะ 18:00 · 9 ธ.ค. · เปิดโดย Beam" (PS1, PG2) and the elapsed badge "เปิดอยู่ 8 ชม. 4 นาที", window "18:00 → ตอนนี้ 02:04" (from `windowStart` and now), money rows "โอน (ตรวจสลิปแล้ว)", "โอน (ยืนยันเอง)" with "2 รายการ" (`manualCount`), "เงินสด (ยอดรวมเท่านั้น)", "รวมทั้งกะ" = `summary` values via `formatTHB`; warning "ยังมีบิลค้าง 2 โต๊ะ — ปิดกะได้ บิลยกไปกะถัดไป" + the tab list (table label + opened time only, P-6); the footer hint "ขั้น n / 4 · …". `sumLines` and "ยังค้างอยู่ (ไม่ขวางการปิด)" are ④ only, as the board draws them (AC 11) |
| 8 | ② tick T3 · untick it · a tick that fails (500 / network / 404) · a tick answered 409 `NO_OPEN_SHIFT` · a shift with no hand-confirmed transfers | `POST …/payments/:id/check` with body `{}` → row "ตรวจแล้ว" + `checked.byName` and time (·2) · `DELETE …/check` → "ยังไม่ตรวจ" · row reverts + danger Toast "ติ๊กไม่สำเร็จ" / "T3 ยังไม่ถูกบันทึก — ลองอีกครั้ง" (board `checkErr`, ·3) · the ·14 state (AC 13) · "ไม่มีรายการ" (step ✓) |
| 9 | ③ loads low stock · the inventory load fails · เพิ่มรายการ (search "Aper") · tick 2 · ส่งเข้ารายการต้องสั่ง (2) · send fails (network / 404) · send answered 409 | rows = items with `status` `low` / `out` and `category` ≠ C, from `GET /inventory/items`, each with the board's quantity text (P-10), all unticked (PS7) · an error line in the ③ card "โหลดรายการสต็อกไม่สำเร็จ" + ลองอีกครั้ง, the rest of the page works · the search lists any item from the same list by name substring and adds the chosen one ticked · one `POST /shifts/current/restock-checklist {itemIds}` → success Toast "ส่ง 2 รายการไปหน้า ต้องสั่งแล้ว" (n = `requested.length + alreadyRequested.length`), those rows marked sent (·4, P-9) · danger Toast "ส่งไม่สำเร็จ ลองอีกครั้ง", ticks kept · the ·14 state. No low items → "ไม่มีของถึงเกณฑ์" (step ✓) |
| 10 | Step rail and footer | ① ② ③ ④ per the board's position-based `stp()`: the current step ●; a step before the current one ✓, except ② ⚠ "ยังไม่ตรวจ n รายการ" when unticked transfers remain and ③ ⚠ when items are ticked but not sent or low items exist and nothing was sent; a step after the current one ○ with its "n รายการรอตรวจ"-style hint. Tapping a step opens it; footer ย้อนกลับ · ถัดไป; ปิดกะ only on ④ |
| 11 | ④ with 1 unticked transfer, 2 ticked-not-sent items, 2 open tabs (`step4` / ·6) · nothing ticked and nothing sent (`skipped`) · nothing open (`clean`, ·7) | the board's warning lines (unticked list with table + amount, ticked-not-sent, open tabs) · "ยังไม่ตรวจ 2 รายการ" + "ของใกล้หมด n รายการยังไม่ได้ส่ง" · the board's all-clear copy |
| 12 | ปิดกะ → confirm (·10, ·11 with the not-sent warning) → ปิดกะ (and a double click) · ยังไม่ปิด | dialog "ปิดกะ 18:00?" with the board's lines (no staff line, P-6) and buttons "ยังไม่ปิด" / "ปิดกะ" → one `POST /shifts/current/close` (·12 pending) → back to the no-shift state with the just-closed Toast "ปิดกะแล้ว · กะ 18:00" / "รวม ฿<summary.total> · ยังไม่ตรวจ <manualUnchecked>" from the close answer (the "· ยังไม่ตรวจ" part only when > 0; no history text, P-6) (open ·5) · dialog closes, nothing sent |
| 13 | Close answers 500 / network · 409 `NO_OPEN_SHIFT` (from close, tick or send) | ·13: danger Alert in ④ "ปิดกะไม่สำเร็จ — กะยังเปิดอยู่ ไม่มีข้อมูลถูกบันทึก ลองอีกครั้ง" + action "ลองปิดอีกครั้ง", the stepper stays · ·14: warning Alert "กะนี้ถูกปิดแล้วจากอีกเครื่อง" with body "ยอดด้านล่างเป็นยอดก่อนปิด" (P-6) + action "ไปหน้าเปิดกะ" (refetches → the no-shift state); ปิดกะ, tick and send disabled |
| 14 | 1024 × 768 with long Thai text (·16–·20) · 390 (open ·7 sheet; phone ① ② ④ and the confirm sheet) | layouts per the boards; names truncate with the full text in a tooltip; no horizontal scroll |

## 4. Code map
| File | Owns |
|---|---|
| `app/packages/contracts/src/schemas/menu.ts:96-105` `VenueSettingsSchema` · `schemas/venue-settings.test.ts` (literal `:41-47`) | `shiftCloseEnabled: z.boolean()` (read-only; not added to `UpdateVenueSettingsSchema`) |
| `app/backend/src/modules/venue/domain/venue.types.ts` `VenueRecord` · `infrastructure/persistence/venue.typeorm-repository.ts` `toRecord` · `application/venue-settings.service.ts` `get()` `:42-52` (+ `venue-settings.service.spec.ts` `RECORD` `:24-37`) | the field from `venue.shift_close_enabled` (`venue.entity.ts:56-57`) |
| `app/backend/src/cli/seed-venue.ts:19` | `shiftCloseEnabled: true` |
| `app/backend/test/venue-shift-flag.e2e-spec.ts` (new) · locked `app/backend/test/menu.e2e-spec.ts:136-144` | AC 1 · the `toEqual` gains `shiftCloseEnabled: true` (§9 e2e-change) |
| `docs/api/openapi.json` | regenerated |
| Venue literals parsed by `VenueSettingsSchema`: `app/frontend/src/mocks/handlers.ts:434-442` (`shiftCloseEnabled: false` by default), `app/frontend/src/app/pos/orders/_components/OrdersBoard.test.tsx:58-65`, `app/frontend/src/app/pos/settings/_components/VenueSettingsScreen.test.tsx:50-58`, `app/frontend/src/app/pos/tables/_components/session.fixture.ts:93-101`, `app/mobile/src/mocks/venue.ts:10-19` | + `shiftCloseEnabled` |
| `app/frontend/src/lib/api/shifts.ts` (new) | `getCurrentShift`, `openShift`, `checkPayment`, `uncheckPayment`, `sendRestockChecklist`, `closeShift` (contracts schemas) |
| `app/frontend/src/mocks/shift.ts` (new) · `mocks/handlers.ts` (`posMockControls`, the shift handlers placed **before** `createInventoryHandlers` `:696`, reset in `resetFloor` `:324`; default `GET */api/shifts/current` → 409 `NO_OPEN_SHIFT` so unit tests with `onUnhandledRequest: "error"` stay green) | P-5 |
| `app/frontend/src/app/pos/_components/PosRail.tsx:25-55` (+ `PosRail.test.tsx`) · `app/frontend/src/lib/permissions/pos-routes.ts` (+ `pos-routes.test.ts`) | P-2 |
| `app/frontend/src/app/pos/shift/page.tsx` (new; a stub in Step 5) · `_components/**` · `_hooks/**` · `_lib/**` (+ tests) | open state + dialog / sheet, stepper, the four steps, confirm dialog / sheet; pure rules (step states, warning lines, the shift label, elapsed time). FE-30 sizes: page ≤ 100 lines, each component ≤ 150 |
| `app/frontend/e2e/shift-close.spec.ts` (new) | §6 |
| `docs/features/shift-cash-close/design.md` | last step: *Slices* S③ built + *Code map* rows only |
| `docs/features/shift-cash-close/ui.md` | last step: header *Frontend brief(s)* → BRIEF-130 only |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/features/shift-cash-close/ui.md` | *Overview* · *Screens* rows `open · POS`, `close · POS stepper`, `close (ต่อ)`, `journey-1`, `phone · 390` · *Screen × State matrix* columns Open + Close stepper · *Action table* rows open … close shift (`:64-70`) · *Messages & strings* (`:76-87`) · *Behaviour decisions* (`:89-97`) · PS1–PS4, PS7 · PG1, PG2 | states, copy, rules |
| `docs/features/shift-cash-close/design-source/CD-19/project/` | `Screen.dc.html` (`renderVals()`, `railAll`, `stp(...)`), `Open.dc.html`, `Open2.dc.html`, `Close.dc.html`, `Close2.dc.html`, `CloseMore.dc.html`, `CloseMore2.dc.html`, `Journey1.dc.html`, `Phone.dc.html` — read as text | the approved boards |
| `docs/features/shift-cash-close/requirements.md` | Flow 1–6 · R1–R5, R7 | outcome |
| `docs/features/shift-cash-close/design.md` | *Contracts* P2 · *Contract additions* PS1–PS4, PS7 | API |
| `app/packages/contracts/src/schemas/shift.ts` | whole file | response shapes |
| `app/frontend/src/app/pos/reservations/` | page + `_components` / `_hooks` layout (BRIEF-116) | POS page pattern |
| `app/frontend/src/mocks/handlers.ts` | `posMockControls` `:265-275`, venue mock `:434-442` | mock pattern |
| `app/frontend/e2e/bookings.spec.ts` | role via `sessionStorage "pos-mock-role"`, `window.__posMock` controls, `rail()` | Playwright pattern |
| `app/frontend/src/lib/api/venue.ts` · `OrdersBoard.tsx:29` | `getVenue` and its query key | the rail reads the flag |
| `app/frontend/src/lib/api/inventory.ts` `getInventoryItems` | `:32-35` | ③ data |
| `docs/design-system.md` | tokens, HeroUI v3 | styling |
| `docs/rules/frontend.md` | the pack's `[review]` rules | rules |

## 5. Gates
**Setup** (zsh-safe):
```bash
[ -f app/backend/.env ] || cp app/backend/.env.example app/backend/.env
pnpm install
pnpm --filter @bar/contracts build
docker compose -f infra/docker-compose.yml up -d postgres
```
**Gates** (one at a time; backend e2e with its own DB and a throwaway Redis, run alone):
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
docker rm -f redis130 2>/dev/null; docker run -d --rm --name redis130 -p 6430:6379 redis:7-alpine
REDIS_URL=redis://127.0.0.1:6430 PGDATABASE_TEST=bar_test_brief130 pnpm --filter @bar/backend test:e2e
docker stop redis130
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
pnpm --filter @bar/mobile typecheck
```
The mobile typecheck proves the `VenueSettingsSchema` change breaks no consumer. On macOS a full backend e2e run can fail in specs without `app.listen` (port collision, BRIEF-128 handoff); record each run as BRIEF-128 did.

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits the test files only as `test(BRIEF-130): acceptance (red)`. Locked from then on.
- **Backend** `app/backend/test/venue-shift-flag.e2e-spec.ts`: AC 1 (owner session, `seedVenue`, `app.listen(0, '127.0.0.1')` like `shift.e2e-spec.ts`).
- **Web** `app/frontend/e2e/shift-close.spec.ts`: role via `sessionStorage "pos-mock-role"` (`addInitScript`, as `pos-permissions.spec.ts:4-6`); data and failures via the P-5 controls, set before `page.goto`.

**Mock fixture** (as the board's `renderVals()`): clock `page.clock.setFixedTime` 2026-12-10 02:04 Bangkok; shift opened 2026-12-09 18:00 (`windowStart` = `openedAt`, business date 2026-12-09) by Beam; summary verified 18,400.00 · manual 1,200.00 (`manualCount` 2) · cash 600.00 · total 20,200.00 · `manualUnchecked` 2; hand-confirmed T3 600.00 by ต้น 23:40 "สลิปอ่านไม่ได้" and T9 600.00 by แนน 00:12 "ระบบตรวจสลิปล่มชั่วคราว"; a tick is answered `checked { byName: 'Beam', at: now }`; open tabs T4 (22:10) and T7 (23:05); inventory (served by `mocks/shift.ts` while `state` is `open`): Jim Beam (A, `out`), Bulleit Bourbon (A, `low`), Aperol (A, `ok`, found by search), มะนาว (C, `status: null`, quantity 0 — must not show); conflict `details` = ต้น, 2026-12-09 18:00; close answer = `ShiftDetail` with the fixture summary and `manualUnchecked` 1.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1 | owner session | `GET /venue` · SQL flag off · `GET` · `PATCH {shiftCloseEnabled:true}` | true · false · 400, still false | backend spec |
| 2 | roles owner / manager / staff; flag on / off | open `/pos/tables`, read the rail; staff → `/pos/shift` | link + position · none · none · denied copy | web spec |
| 3–5 | no shift; control `openConflict` | open, dialog, note, double click; conflict path | one POST (write log), states ·1–·4 | web spec |
| 6–7 | shift mock; controls `delay`, `error` | load | ·8, ·9, ① copy and values | web spec |
| 8 | shift mock; controls `tickError`, `tickNoShift`, `noManual` | tick / untick T3 | requests, row states, Toast | web spec |
| 9 | inventory mock; controls `sendError`, `sendNoShift`, `noLowStock` | search, tick, send | body `{itemIds}`, Toast count, sent marks | web spec |
| 10–11 | as above | move through steps, tap back | rail icons and labels, ④ lines | web spec |
| 12–13 | controls `closeError`, `closeNoShift` | ปิดกะ, confirm, double click, cancel | one POST, ·5 Toast, ·13, ·14 | web spec |
| 14 | long-text mock control `longText` | viewports 1024 × 768 and 390 × 844 | no horizontal scroll; truncation + tooltip; sheets at 390 | web spec |

Cases already true before the build: none (no route, no field).

## 7. Run proof  *(runproof)*
As BRIEF-099 §7 with throwaway DB `bar_proof_130` in all four places (create, migrate + seed, API start, drop), API `:3011`, web `:3010`, demo login, `seed:venue` + `seed:menu` on the fresh DB (`seed:venue` skips an existing venue, `seed-venue.ts:46-51`), plus:
```bash
docker rm -f redis130p 2>/dev/null; docker run -d --rm --name redis130p -p 6431:6379 redis:7-alpine
PGPASSWORD=bar psql -h localhost -U bar -d bar_proof_130 -c "UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'"
```
The API start line gets `REDIS_URL=redis://127.0.0.1:6431`. A second role uses a separate browser profile (cookies are per host); the login page's demo buttons are "Demo เจ้าของ" / "Demo ผู้จัดการ".
1. `curl -s -c /tmp/j -H 'content-type: application/json' -d '{"role":"owner"}' localhost:3011/api/auth/demo-login`, then `curl -s -b /tmp/j localhost:3011/api/venue | jq '.data.shiftCloseEnabled'` → `true`.
2. Owner window: สต็อก → add "Run A" and "Run B" (category A, unit ml, container ขวด 700, warning 1 ขวด, no opening stock → `out`).
3. Manager window: rail กะ → เปิดกะ (note "run proof") → ① shows the window and zero totals.
4. Manager, in the UI: open a table, order, pay cash; open a second table, order, promptpay → "ยืนยันด้วยตนเอง" with a reason → reload กะ → the cash and manual totals; ② shows the manual row → tick it.
5. ③: tick Run A and Run B → ส่งเข้ารายการต้องสั่ง → Toast; `curl -s -b /tmp/j localhost:3011/api/purchasing/reorder | jq '.data.items[] | {name, request}'` → both with `request.note`.
6. ④ → ปิดกะ → confirm → the no-shift state + Toast; `PGPASSWORD=bar psql -h localhost -U bar -d bar_proof_130 -c "select total_transfer_manual, total_cash, manual_unchecked, closed_at from shift"`.
7. `PGPASSWORD=bar psql -h localhost -U bar -d bar_proof_130 -c "UPDATE venue SET shift_close_enabled = false"` → reload (wait up to 60 s for the venue query) → no กะ in the rail.
8. Stop the API and web; `docker stop redis130p`; drop `bar_proof_130`.
Screenshots: one per screen AC from the e2e runs at 1280 · 1024 · 390 (mock data), plus the live ones from steps 3–6, in `.field-kit/proof/`.

## 8. UI  *(ui)*
`screens` — CD-19 boards named in §2. HeroUI v3 + DS tokens; copy from `Screen.dc.html` unless a P-item says otherwise. Not on the boards, decided here: the elements dropped for lack of API data (P-6), the refetch rule (P-4), the sent state (P-9), the Toast copy not drawn (AC 4, 9), the ③ load error line (AC 9). Phone layouts use `useMedia(PHONE_QUERY)` (639 px, `hooks/useMedia.ts:19`) and the bottom sheet `Drawer.Content placement="bottom"` (as `CategoriesDialog.tsx`); dialogs use the `Modal` pattern of `ConfirmDialog.tsx`. ③ at 390 has no board: it stacks as ② does. The 88 px rail is the POS layout's and stays as it is at 390.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:**
  - **Locked e2e change** — `app/backend/test/menu.e2e-spec.ts:136-144`: the `toEqual` object gains `shiftCloseEnabled: true` (the seed now turns it on). That line only, in its own commit with `Approved-by: Field (e2e-change)`. *Source: Field, in session, 2026-12-13.*
  - `docs/features/shift-cash-close/design.md` *Slices* / *Code map* rows and the `ui.md` header *Frontend brief(s)* cell are the executor-allowed edits.
- **Pre-decided.** Source: Field, in session — design P2, *Contract additions* PS1–PS8 (2026-12-09 / 2026-12-10), CD-19 approval (2026-12-10), *Slices* (2026-12-11), BRIEF-130 triage (2026-12-13) — unless stated.
  - **P-1 Venue flag.** `VenueSettingsSchema.shiftCloseEnabled: z.boolean()`, read from `venue.shift_close_enabled`; not writable through `PATCH /venue/settings` (the toggle is PG1, later). `seed:venue` sets it `true`. The shift API keeps ignoring it (BRIEF-117 P-10). The `venue.settings_changed` payload embeds `VenueSettingsSchema` and carries the field with no emit change.
  - **P-2 Nav.** Rail item `{ key: 'shift', label: 'กะ', icon: Clock, href: '/pos/shift' }` right after สต็อก, before the inert แขก span (`PosRail.tsx:49`; CD-19 `railAll` has no แขก). Shown when `canOpenPath('/pos/shift', can)` **and** `GET /venue` answers `shiftCloseEnabled: true` (query key `["venue"]`, `staleTime 60_000`, as `OrdersBoard.tsx:29`); the rail's venue query runs only when `canOpenPath('/pos/shift', can)` (`enabled`, as `useReservations.ts:16`), so a holder without `venue:read` sends nothing; hidden while it loads or fails. `pos-routes.ts` rule `/^\/pos\/shift(\/|$)/` → `['shift:manage']`. Not a start page. The page itself does not read the flag. Staff without the code get the shared `Forbidden` (`RequirePermission.tsx`), unchanged; the board's ·15 copy is not built. *Source: Field, in session, 2026-12-13 (shared screen, ·15 copy not built).*
  - **P-3 Data.** One `GET /shifts/current` query, key `["shift", "current"]` (FE-22); 409 `NO_OPEN_SHIFT` = the no-shift state, not an error. ③ reads `getInventoryItems()` (`lib/api/inventory.ts:32`; active items only, ≤ 500, by name) and filters on the client: low list = `status` `low` / `out` and `category` ≠ C, in API order; search = any listed item, case-insensitive name substring. The open dialog reads `GET /venue` (cutoff) and `useMe()` (`hooks/useMe.ts`, `displayName`). `closeShift` returns `ShiftDetail`.
  - **P-4 Refetch.** `GET /shifts/current` refetches after every tick, untick, send and on window focus; no polling.
  - **P-5 Mocks.** `window.__posMock.shift.control({ kind })` with `kind` ∈ `state-none` · `state-open` · `delay` · `error` · `openConflict` · `openError` · `tickError` · `tickNoShift` · `noManual` · `inventoryError` · `sendError` · `sendNoShift` · `noLowStock` · `closeError` · `closeNoShift` · `longText`; `window.__posMock.shift.writes()` → `{ method, url, body }[]` of every POST / DELETE; `window.__posMock.venue.set({ shiftCloseEnabled })` (default `false`, so the rail counts in the locked `pos-permissions.spec.ts:17,70` and `PosRail.test.tsx` stay as they are). State lives in `sessionStorage` keys `pos-mock-shift` / `pos-mock-venue`, read per request (a reload restarts the worker — as `mocks/reservations.ts:14,150`); `resetFloor` clears it. While `state-open`, `mocks/shift.ts` also answers `GET */api/inventory/items` with the §6 items (registered before the inventory handlers), so the shared `stockSeed` and the locked stock specs are untouched.
  - **P-6 Board elements not built** (the API does not return the data, or the target page is S④): verified / cash row counts ("31 รายการ"); the open tabs' staff and amount (`OpenTab` has `tableLabel`, `openedAt` only); the "กะล่าสุด …" line and "ดูประวัติกะ" link on open ·1; the top-bar chip "กะ 18:00 เปิดอยู่"; the ·14 "ปิดเมื่อ … โดย …" line and "สรุปอยู่ที่ รายงาน › ประวัติกะ"; the just-closed Toast's "เจ้าของดูสรุปได้ที่ รายงาน › ประวัติกะ"; every staff check-out line, panel and side-panel row (R8 → staff-schedule). *Source: Field, in session, 2026-12-13.*
  - **P-7 Writes.** Every write button disables while its request runs (one request per double click). Open has no Idempotency-Key (state-guarded, BRIEF-117 P-10); neither does close or the checklist (BRIEF-128 P-2).
  - **P-8 Formatting.** Money via `formatTHB` (`lib/utils/format.ts:6`); times via `formatInstantClock` (`lib/utils/business-date.ts:39`); dates via `formatShortDate` (`:22`); the shift label "กะ HH:mm · d ธ.ค." from `openedAt` + `businessDate` (PS1, PG2); elapsed "<h> ชม. <m> นาที" from `openedAt` to now.
  - **P-9 Sent state.** Client state for this page load: after a send, every id in `requested` ∪ `alreadyRequested` shows as sent and leaves the ticked count; ticking more and sending again sends only the new ticks. A reload starts unsent (the reorder list holds the truth).
  - **P-10 Quantity text.** ③ rows use `baseToTyped` / `trimQuantity` / `UNIT_WORDS` from `@/lib/stock/quantity` (as `listMetaOf`), e.g. "เหลือ 1 ขวด + 100 ml"; status chip ใกล้หมด (`low`) / หมด (`out`).
  - **P-11 Toasts** use `toast.success` / `toast.danger(title, { description })` (as `OpenTableModal.tsx:48`) with the default duration.

## 10. Dry Run — walk the build steps (before Ready)
**Blockers:** none open after Rev 1 — Step 5 typecheck (stub page), the AC 2 denied copy, the ·14 body, the inventory fixture, the mock control contract, the run-proof PromptPay line all closed below. Field approved the three §9 items in session (2026-12-13).

Walked by a fresh subagent on `main` @ `15a5fab` (BR-1…BR-9). No hard flag → no BR-10.

| Step | Touches | Needs → exists? | Would block / guess → resolved by |
|---|---|---|---|
| 0 | two new specs | backend pattern `venue-booking-setting.e2e-spec.ts:14-66`; Playwright role `bookings.spec.ts:56-65`, controls `:97-107`; `playwright.config.ts` port 3100, `reuseExistingServer: false` | control shapes locked here → P-5 exact calls + persistence · fixture (clock, T9 / T7 swap, C item `status: null`) → §6 |
| 1 | contract, backend, literals | `VenueSettingsSchema` in `menu.ts:96-105` · `toRecord` in `venue.typeorm-repository.ts` · `UpdateVenueSettingsSchema` `.partial().refine` (`venue-settings.ts:6-22`) · every `VenueSettings` literal listed (no others found; profile-shaped literals left alone) | unnamed files → §4 · `seed:venue` skips an existing venue (`seed-venue.ts:46-51`) → §7 note · `menu` e2e red between steps 1 and 2 → §11 |
| 2 | `menu.e2e-spec.ts:136-144` | the only whole-body `toEqual` on `GET /venue` | — |
| 3 | OpenAPI | `openapi:check` `backend/package.json:33-34` | — |
| 4 | api client, mocks | schemas in `shift.ts`; `ApiError.data` = envelope data (`client.ts:140-152`); `NO_OPEN_SHIFT`, `SHIFT_ALREADY_OPEN` in `ErrorCodeSchema` | reset hook → `resetFloor` · inventory override + handler order → P-5 · `closeShift` → `ShiftDetail` (P-3) |
| 5 | rail, routes | mock owner / manager hold `shift:manage`, staff does not (`mocks/permissions.ts`) · `VENUE_KEY` `["venue"]` | `typedRoutes: true` (`next.config.ts:7`) → stub `page.tsx` in Step 5 · position vs แขก → P-2 · query gating → P-2 |
| 6–10 | page | gate `RequirePermission` (`pos/layout.tsx:17`) · Toast `OpenTableModal.tsx:48` · `ConfirmDialog.tsx` · bottom `Drawer` · `useMedia(PHONE_QUERY)` · `formatTHB`, `formatInstantClock`, `formatShortDate`, `businessToday` · `@/lib/stock/quantity` · `useMe()` | denied copy → shared screen (P-2, Field approved) · ·14 body / closer → P-6 (Field approved) · data the API lacks → P-6 · step rule → AC 10 (position-based) · `skipped` → AC 11 · alert actions → AC 13 · Toast copy → AC 4, 8, 9, 12 · sent state → P-9 · quantity → P-10 · open dialog lines → AC 4 · sheet / breakpoint → §8 · FE-30 sizes → §4 |
| 11 | gates, proof, docs | gate scripts exist · design / ui.md cells exist | PromptPay `UPDATE` · demo-login curl · Redis line · item values · UI vs API · second role → §7 · `psql` form → §7 |

**Whole-brief checks**
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | frontend `lint typecheck test test:e2e` (`app/frontend/package.json:11-15`) · backend `openapi:check` (`:33-34`) | ✓ |
| B | Depends-on merged · overlap | BRIEF-117 `2415ff7`, BRIEF-128 `686d236` on `main`. BRIEF-124 (draft) also edits `handlers.ts` and `pos-routes.ts` → reconcile at the §3.4 merge if it lands first | ✓ with note |
| C | Design snapshot vs frontend | CD-19 snapshot: same DS bytes as CD-18 / stock (`ui.md` *Repo drift*) | ✓ |
| D | Run proof + screenshots feasible | demo login owner / manager; PromptPay by SQL; screenshots from Playwright at 1280 / 1024 / 390 | ✓ |
| E | Read list rows exist | checked by the walker | ✓ |

`Reviewed: subagent · standard · BR gaps 8 Must + 20 Suggest closed · 2026-12-13`

**Builder's choice**
| Item | Bound |
|---|---|
| Component / hook / file split and names | `app/pos/shift/**`; FE-30 sizes; one component per file |
| Mock internals beyond the P-5 calls | `mocks/shift.ts` |
| Unit-test structure | `*.test.ts(x)` |
| Remapping the board's raw px grids to DS tokens | FE-10 (tokens only) |

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Backend e2e baseline + frontend e2e baseline on the untouched worktree; write the two §6 spec files → red → lock commit (those files only) | baselines + red output in the handoff |
| 1 | Contract P-1 + backend `VenueRecord` / `toRecord` / `get()` + `.spec` literals + `seed-venue.ts`; venue literals in frontend / mobile tests and mocks | contracts + backend unit green; `venue-shift-flag`, `venue-booking-setting` e2e green; `menu` e2e red only on `:136-144` until Step 2 (the one allowed red between commits) |
| 2 | The §9 e2e-change on `menu.e2e-spec.ts:136-144` as its own commit with `Approved-by: Field (e2e-change)` | `menu` e2e green |
| 3 | OpenAPI regenerate; commit `docs/api/openapi.json` | `openapi:check` green |
| 4 | `lib/api/shifts.ts` + `mocks/shift.ts` + handlers (P-5) | frontend unit green |
| 5 | Nav P-2 (rail + route rule + tests) + a stub `app/pos/shift/page.tsx` (typed routes need the page to exist) | AC 2 green; `pos-permissions` e2e green unchanged |
| 6 | Open state + dialog / sheet | AC 3–5 green |
| 7 | Stepper shell + ① + loading / error | AC 6, 7, 10 green |
| 8 | ② and ③ | AC 8, 9 green |
| 9 | ④ + confirm + close + failures | AC 11–13 green |
| 10 | 1024 / 390 polish | AC 14 green |
| 11 | All §5 gates + §7 run proof + screenshots; design / ui.md sync per §9; handoff with *Callers affected* (`VenueSettingsSchema` consumers, `menu` e2e-change, rail) | all recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (Cowork). Field (triage, in session): expose `shiftCloseEnabled` read-only + seed on → owner-accepted oversize (backend + web); number BRIEF-130. |
| 1 | 2026-12-13 | Dry Run: BR walk closed (8 Must, 20 Suggest) — stub page in Step 5, shared denied screen, P-6 dropped elements, fixture per the board (T9 / T7), mock control contract (P-5), sent state (P-9), quantity text (P-10), run-proof PromptPay / login / Redis. Awaiting Field: e2e-change, ·15 copy, P-6. |
| 1 | 2026-12-13 | Field (in session): `menu.e2e-spec.ts:136-144` e2e-change approved · shared `Forbidden` screen (·15 copy not built) · P-6 drops accepted. |
| 1 | 2026-12-13 | Ready — Field, in session ("Accept, Ready"); Implementer Claude Code. |
| 2 | 2026-12-13 | Rev 2 — brief check gaps: AC 7 drops the "sticky side panel" clause — the CD-19 board draws `sumLines` and "ยังค้างอยู่" in ④ only (AC 11). · Source: Field, session, 2026-12-13 |
