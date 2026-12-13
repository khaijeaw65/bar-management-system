# Handoff — BRIEF-129 Staff confirm or decline guest table requests on the POS; the owner confirms whole-bar requests after clearing the night (events W5)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-13 |
| **Branch** | `feat/BRIEF-129-pos-requests-confirm` (worktree `.worktrees/BRIEF-129`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `936ae5c` · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/49029964687 — green on attempt 2. Attempt 1 failed one test, `PoliciesScreen.test.tsx` "AC-1 a new policy 'รับเงิน'…" (timed out at 15 s; untouched by this brief; 10/10 locally and green in the pre-push hook); the failed job was re-run unchanged and passed (checks · lock · ci success).

## Gates
All through `scripts/field-kit/run.sh` (heavy ones with `--heavy`), after the `origin/main` merge `5211eac`. Web and both e2e gates ran on `ce2316f` (the last code commit); contracts, backend, OpenAPI and mobile ran on `d724139` — `ce2316f` changes only `app/frontend/src`.

| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 24 files · 311 passed |
| Backend lint / type / unit | `pnpm --filter @bar/backend lint && … typecheck && … test` | 0 | 148 files · 795 passed |
| Backend e2e | `PGDATABASE_TEST=bar_test_129 REDIS_URL=redis://127.0.0.1:6399 pnpm --filter @bar/backend test:e2e` (throwaway Redis container) | 1 → 0 | 644 / 646 passed; the 2 failures were `auth.e2e-spec.ts` "rotates refresh cookies…" and `customer-session.e2e-spec.ts` "trims, clears and bounds the nickname" — both "expected …, got 404", both specs without `app.listen` (the macOS wrong-server collision); re-run alone: exit 0, 2 files · 23 passed. Neither file is touched by this brief; CI on S is the full-suite truth |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | no diff (regenerated in `8e7009f`) |
| Web lint / type / unit | `pnpm --filter @bar/frontend lint && … typecheck && … test` | 0 | 123 files · 619 passed (a first run at load 45–68 timed out 3 tests in untouched files — `CloseConfirmModal`, `MenuScreen`, `StockTabs`; alone 13/13; the final full run above is green) |
| Web e2e | `pnpm --filter @bar/frontend test:e2e` | 0 | 343 passed |
| Mobile | `pnpm --filter @bar/mobile typecheck` | 0 | pass |
| Bans / lock | `bash scripts/field-kit/check-bans.sh origin/main` · `check-lock.sh` | 0 | bans: pass · lock: pass (3cbd0d5) |
`--no-verify`: not used.

## Acceptance lock
Lock commit `3cbd0d5` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/49025833047 (green: CI's e2e jobs run after the lock check; the red run is the local one below). Local red runs, every case red on an assertion about the new behaviour, none on an import or a test bug:
```text
backend  test/venue-deposit-setting.e2e-spec.ts — 2 failed (2)
  × returns null to owner and staff while the owner has not set it
    AssertionError: expected { name: 'The Loft Bar', …(6) } to have property "depositPerHead" with value null
  × follows the owner profile save, and PATCH /venue/settings never writes it
    AssertionError: expected undefined to be '100.00'
web      e2e/requests.spec.ts — 19 failed (19)
  AC 2   expect(locator).toContainText("ค่าเริ่ม ฿600") failed            (no starting deposit text)
  AC 3–7 row(page, "คุณดี").getByRole("button", { name: "ยืนยัน" }).click() — no such button
  AC 7   row(page, "คุณยู")… — no w5 row yet (§6 fixture)
  AC 8–12 row(page, "คุณเอช").getByRole("button", { name: "ยืนยันเหมาร้าน" }) — no such button
  AC 13  card(page, "คุณดี" / "คุณเอช")… confirm buttons — none
```
Already true at the lock: none.

Names used (never guessed):
- `venue.deposit_per_head` → `app/backend/src/providers/database/migrations/1764100000000-EventsCore.ts:21` · `VenueRecord.depositPerHead` → `app/backend/src/modules/venue/domain/venue.types.ts:11` · `depositPerHead` on `GET /venue` → DR-063 Option A
- `PUT /venue-profile` body → `app/backend/test/venue-booking-setting.e2e-spec.ts:83-103` (profileBody) · 400 copy "ต้องระบุอย่างน้อยหนึ่งค่า" → same file :63
- `POST /reservations/:id/confirm` · `/decline` → `reservations.controller.ts:105`, `:124` · `POST /reservations/whole-bar/:id/confirm` → `whole-bar-reservations.controller.ts:75`
- Bodies `ConfirmSeatRequestSchema` `{tableSeatIds, releaseAt, depositAmount}` → `contracts/src/schemas/reservations.ts:104` · `ConfirmWholeBarSchema` `{feeAmount, depositAmount}` → `:112` · 409 data `ReservationConflictDataSchema` → `:173`
- Mock hooks `window.__posMock.reservations.{control, writes}`, `sessionStorage "pos-mock-reservations"`, `"pos-mock-role"`, ids `bookingId(n)` / seat ids → `app/frontend/e2e/bookings.spec.ts` (BRIEF-116 precedent) and `src/mocks/reservations.ts:33-40`
- Locators: dialog names, labels and copy → brief §3 / P-3 / P-6, board `Screen.dc.html` (`ยืนยันคำขอจอง`, `ยืนยันเหมาร้าน` dialogs: "เลือกโต๊ะ / ที่นั่ง", "มัดจำ", "ปล่อยโต๊ะ", "ค่าเหมาร้าน (รายได้อื่น ไม่หักจากบิล)", "มัดจำ (หักจากบิลงาน)", the list header); table / list / chip / range groups → `bookings.spec.ts`; 390 `main` width → `booking-warnings.spec.ts:197`

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (decision)` | `6e2c0bb` | DR-063 Approved A rides in the seed commit (brief §9, lesson L-005) | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `4432d09` | `app/backend/test/menu.e2e-spec.ts:136-144` — the `GET /venue` `toEqual` gains `depositPerHead: null`; nothing else (brief §9) | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `ac74f15` | `app/frontend/e2e/bookings.spec.ts` :244 title, :248 / :255 / :448 expect `["ยืนยัน"]` / `["ยืนยันเหมาร้าน"]`; nothing else (brief §9) | 2026-12-12 |

## Pre-handoff review
subagent · Sonnet (other tier than the builder) · 0 Must · 8 Suggest: 5 fixed in `ce2316f` (conflict data `safeParse` → server message instead of a throw in `onError`; money messages module-private; hook calls hoisted out of JSX; venue mock typed `VenueSettings` instead of an `as` assertion; settled AC 13 shots retaken without the warnings Toast + AC 12 shot added) · 3 open as notes (Bangkok offset re-declared beside `business-date.ts`, which does not export it; server-only overlap entries persist until the refetch carries them — P-5 allows it; files outside the code map — listed under *Disclosures*) · 2026-12-13

## Brief check
`pass · 2026-12-13` (execute §1b) — gaps found: 0 (`check-brief.sh` pass; every AC has a §6 row; cited lines matched `origin/main` 15a5fab; the walk met nothing to guess). Gate baseline on `main`: green (CI run 49021933563 on 15a5fab).

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Where `perHead` reaches the row cells | a `useDepositPerHead()` hook over the existing venue query (`VENUE_KEY`, same staleness as `useReservations`), called by `GuestCell` and `DepositBadge` | P-1 says "web reads it from the existing venue query"; the drawer (outside the route) shares those cells, so a hook avoids threading a prop through the drawer |
| One deposit text (P-2) | `rowDepositText(row, perHead)` in `lib/reservations/rows.ts` (code map row) — requested seat → "ค่าเริ่ม ฿…" or "ไม่เก็บมัดจำ", requested whole bar → "—", others the W4 `depositText` | P-2 |
| Overlap-list round trip (P-6) | `OpenAction` `wholeBar` carries `inner: cancel / edit`; `close()` pops `inner` (back to the whole-bar dialog), `closeAll()` ends it. `WholeBarFlow` stays mounted while the whole bar is open, so the amounts, the actions done and a 409's entries survive | P-6 "one dialog on screen", "the typed amounts live in the host's state" |
| `WholeBarConfirmDialog` (code map name) | realised as `WholeBarFlow` (host piece + footer) + `WholeBarFields` + `NightBookings` | FE-30/31 size limits; names are the builder's |
| Confirm disabled while the night query loads | yes | the client pre-check (P-5) must have run before a confirm; the server stays the truth |
| `refuseConfirmRelease` | one-shot: answers once, then clears itself | §6 says "next seat confirm" |
| Labels | confirm: "มัดจำ (บาท)" (board "มัดจำ" + suffix บาท); whole bar: the board's full labels | board `CF`, `WB` |
| Whole-bar dialog has no [ยกเลิก] | as the board — backdrop / Escape dismiss | board `WB` buttons: ปฏิเสธ + confirm only |
| Venue mock `depositPerHead "100.00"` in Step 1 | moved from Step 2 to Step 1 | without it every web unit test reading `GET /venue` fails its parse once the schema requires the field |

## Questions the brief did not answer
- **"วันนี้" in the confirm info line (P-3):** decided by the business date (venue cut-off) of the request against now — a 01:00 request on tonight's business day still reads "วันนี้".
- **Whole-bar dialog's `RESERVATION_CONFLICT` without PS6 data:** shows the server's message (the review's Suggest; the API always sends data, so this is a guard only).
- **`origin/main` moved during the build** (BRIEF-074 #180, field-kit 0.2.0 sync #200, ERD built tags #201): merged as `5211eac`, no shared file; every gate below ran after it.

## Read beyond the Read list
- `docs/handoffs/BRIEF-116.md` run proof section and `docs/briefs/BRIEF-099*.md` §7 — the stack commands brief §7 refers to ("as BRIEF-116 §7").
- `app/frontend/src/lib/permissions/usePermissions.ts`, `hooks/useReservations.ts`, `hooks/useBookingEditor.ts`, `pos/_components/BookingsDrawer*.tsx`, `lib/utils/business-date.ts`, `lib/api/errors.ts` — permission check for P-2, the venue query, the edit hook that needed `onDone`, the drawer that shares the row cells, date helpers, the error shape.
- `docs/rules/bans.md`, `scripts/field-kit/check-bans.sh` — new with the merged field-kit 0.2.0.

## Run proof
Run on `ce2316f`. Throwaway database `bar_proof_129` (migrations, `seed:venue`, `seed:menu`), throwaway Redis container `redis-brief129` on `:6399`, API `:3011` (`pnpm start`, `DEMO_LOGIN_ENABLED=true`, `TURNSTILE_SECRET_KEY=1x0000000000000000000000000000000AA`), web `:3010` (`NEXT_PUBLIC_API_URL=http://localhost:3011/api`, mocks off). `GET /api/health` 200. A throwaway Playwright script (untracked, deleted) drove separate owner and staff browser contexts.
- Owner: ตั้งค่า › หน้าเว็บร้าน → มัดจำต่อคน 100 → บันทึก → Toast "บันทึกแล้ว" (`.field-kit/proof/live-owner-deposit-100.png`).
- Staff, own cookie jar: `curl … /api/venue | jq '.data.depositPerHead'` → `"100.00"`.
- Bodies of §7: `"requested"` (คุณพรูฟ, seats, 14 ธ.ค. 20:00), `"requested"` (คุณเหมา, whole bar, 15 ธ.ค. 18:00–23:00), `"booked"` (คุณย้าย, 15 ธ.ค. 19:00, first table) — no body refused.
- Staff window, 7 วัน: คุณพรูฟ "ค่าเริ่ม ฿400" with [ยืนยัน]; คุณเหมา "—" and no button (`.field-kit/proof/live-staff-requests.png`) → ยืนยัน: มัดจำ pre-filled 400.00, one table (`.field-kit/proof/live-staff-confirm-dialog.png`) → Toast "ยืนยันแล้ว · คุณพรูฟ 20:00", row จองแล้ว · มัดจำ ฿400 รอสลิป (`.field-kit/proof/live-staff-confirmed.png`).
- Owner window: ยืนยันเหมาร้าน on คุณเหมา → "ยืนยันเหมาร้าน · อ. 15 ธ.ค.", warning "มีการจองโต๊ะ 1 รายการในคืนนั้น", list "19:00 · คุณย้าย" / "C1 · ไม่เก็บมัดจำ", button "(เหลือ 1 รายการ)" disabled (`.field-kit/proof/live-owner-wholebar-overlap.png`) → ย้ายวัน → edit dialog, วัน 16 ธ.ค. → บันทึก → back: "จัดการครบแล้ว: ย้าย คุณย้าย — ยืนยันเหมาร้านได้", 5000 / 3000 (`.field-kit/proof/live-owner-wholebar-cleared.png`) → Toast "ยืนยันเหมาร้านแล้ว · อ. 15 ธ.ค. คุณเหมา" (`.field-kit/proof/live-owner-wholebar-confirmed.png`).
- The week's list (`from` / `to` with `+07:00`, encoded by curl), raw:
```text
{"guestName":"คุณพรูฟ","scope":"seats","status":"booked","startsAt":"2026-12-14T13:00:00.000Z","depositStatus":"pending","depositAmount":"400.00","feeStatus":null,"feeAmount":null}
{"guestName":"คุณเหมา","scope":"whole_bar","status":"booked","startsAt":"2026-12-15T11:00:00.000Z","depositStatus":"pending","depositAmount":"3000.00","feeStatus":"pending","feeAmount":"5000.00"}
{"guestName":"คุณย้าย","scope":"seats","status":"booked","startsAt":"2026-12-16T12:00:00.000Z","depositStatus":null,"depositAmount":null,"feeStatus":null,"feeAmount":null}
```
  As §7 expects: the seat request booked with deposit 400.00 pending; the whole bar booked with deposit 3000.00 and fee 5000.00 pending; the moved booking on its new day.
- Stopped both servers by PID, dropped `bar_proof_129` (`WITH (FORCE)`), removed `redis-brief129`. Nothing of this brief is left running.
- e2e screenshots (mock build) per screen AC are listed under *AC check*; AC 12 and both AC 13 shots were retaken settled by a throwaway spec (warnings Toast dismissed).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `venue-deposit-setting.e2e-spec.ts` (2) · `menu.e2e-spec.ts` · contracts `venue-settings.test.ts` · service spec · run proof staff `curl` | n/a (no screen) |
| 2 | ✅ | `requests.spec.ts` AC 2 owner / staff; `bookings.spec.ts` AC 5 / AC 12 (e2e-change) | `.field-kit/proof/AC2-requests-owner.png` — เดือนนี้: คุณดี "ค่าเริ่ม ฿600" [ยืนยัน], คุณเอช "—" [ยืนยันเหมาร้าน] · `.field-kit/proof/AC2-requests-staff.png` — staff: คุณเอช "—", no button |
| 3 | ✅ | AC 3 | `.field-kit/proof/AC3-confirm-request.png` — title, info, busy chips, ปล่อยโต๊ะ 22:30, มัดจำ 600.00, hint |
| 4 | ✅ | AC 4 (double click → one POST, body keys exact) | `.field-kit/proof/AC4-confirm-saved.png` — Toast "ยืนยันแล้ว · คุณดี 21:00", row จองแล้ว · มัดจำ ฿600 รอสลิป, chips 0 / 6 |
| 5 | ✅ | AC 5 ×3 (0.00 body, three inline messages + count, server 400 kept form) | `.field-kit/proof/AC5-confirm-invalid.png` — "ยังยืนยันไม่ได้ — แก้ 3 จุด" and the three messages |
| 6 | ✅ | AC 6 | `.field-kit/proof/AC6-request-declined.png` — Toast "ปฏิเสธคำขอแล้ว · คุณดี" + hint, row gone, รอยืนยัน 0 |
| 7 | ✅ | AC 7 ×2 | `.field-kit/proof/AC7-confirm-conflict.png` — danger Alert for ส. 19 ธ.ค. · `.field-kit/proof/AC7-confirm-not-pending.png` — warning Alert, both actions disabled |
| 8 | ✅ | AC 8 ×2 (double click → one POST; empty → 2 inline + count) | `.field-kit/proof/AC8-wholebar-confirm.png` — dialog with 5000 / 3000 · `.field-kit/proof/AC8-wholebar-saved.png` — Toast "ยืนยันเหมาร้านแล้ว · ส. 26 ธ.ค. คุณเอช", row จองแล้ว |
| 9 | ✅ | AC 9–10 journey | `.field-kit/proof/AC9-wholebar-overlaps-2.png` — warning Alert, list header, คุณพี / คุณคิว rows, "(เหลือ 2 รายการ)" disabled |
| 10 | ✅ | AC 9–10 journey (amounts survive the round trip; PATCH to 25 ธ.ค.; one cancel; confirm body) | `.field-kit/proof/AC10-wholebar-overlaps-1.png` — "ยกเลิก คุณพี แล้ว · เหลือ 1 รายการ" · `.field-kit/proof/AC10-wholebar-overlaps-0.png` — "จัดการครบแล้ว: ยกเลิก คุณพี · ย้าย คุณคิว — ยืนยันเหมาร้านได้", confirm enabled |
| 11 | ✅ | AC 11 ×3 | `.field-kit/proof/AC11-wholebar-conflict.png` — คุณวี: whole-bar Alert, confirm disabled · `.field-kit/proof/AC11-wholebar-ticketed.png` — ticketed Alert, form kept · `.field-kit/proof/AC11-wholebar-overlap-late.png` — คุณพี listed after the 409, "(เหลือ 1 รายการ)" disabled |
| 12 | ✅ | AC 12 | `.field-kit/proof/AC12-wholebar-declined.png` — Toast "ปฏิเสธคำขอแล้ว · คุณเอช", row gone (throwaway spec, settled) |
| 13 | ✅ | AC 13 ×2 (sheet geometry, `main` fits, buttons under the text) | `.field-kit/proof/AC13-confirm-request-390.png` · `.field-kit/proof/AC13-wholebar-390.png` — bottom sheets, "ยืนยัน (เหลือ 2)" (retaken settled, warnings Toast dismissed) |

## Disclosures
- **Spec vs reality gaps:** none.
- **Compromises:** none.
- **Callers affected:** `CancelDialog`, `BookingDialog`, `useBookingEditor`, `useSaveBooking`, `TableChips` gained optional props with W4 defaults; `useBookingActions.close()` pops an inner dialog only inside a whole bar. Callers covered by `bookings.spec.ts` + `booking-warnings.spec.ts` (32 passed after the change) and the full web e2e below.
- **Files outside the code map** (brief §4 / §9) — each with why:
  - `components/reservations/confirm/{RequestShell,RequestAlert,ConfirmRequestFields,WholeBarFields,WholeBarFlow}.tsx`, `components/reservations/RequestAction.tsx` — the code map's `confirm/**` "field parts" and `RowActions` split for FE-30/31.
  - `hooks/useConfirmRequest.ts`, `hooks/useWholeBarConfirm.ts`, `hooks/useVenueSettings.ts`, `hooks/useDepositPerHead.ts` — form state out of the components (FE-32); the venue query P-1 names.
  - `hooks/useBookingEditor.ts` — passes the P-6 `onDone` from `BookingDialog` to `useSaveBooking` (both in the code map).
  - `components/reservations/dialog/TextInput.tsx` — `inputMode="decimal"` for the money fields.
  - `app/mobile/src/mocks/venue.ts`, `…/VenueSettingsScreen.test.tsx`, `…/session.fixture.ts`, `OrdersBoard.test.tsx` — the venue literals the code map lists (mobile mock named there too).
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/events-reservations/design.md` (§9 lines) · `docs/api/openapi.json` regenerated · no env keys · no migration.
