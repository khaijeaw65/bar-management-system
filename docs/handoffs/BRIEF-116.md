# Handoff — BRIEF-116 Staff run tonight's table bookings on the POS (events W4)

| | |
|---|---|
| **Implementer** | kj (Claude Code, Opus 5.5) · **Brief revision** 3 · **Date** 2026-12-12 |
| **Branch** | `feat/BRIEF-116-pos-bookings` (worktree `.worktrees/BRIEF-116`) |
| **Status** | Audit PASS |

> Committed as S. After the push, append **Work commit** and **CI run** below (uncommitted — they land in the ship commit H).

**Work commit:** `bff78f6` (fix round 2; earlier S `004f7be`, `a8abdf5`) · **CI run:** https://github.com/khaijeaw65/bar-management-system/actions/runs/48978979319 (green)


## Gates
| Gate | Command | Exit | Result |
|---|---|---|---|
| Contracts | `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 289 passed |
| Backend lint · typecheck · unit | `pnpm --filter @bar/backend lint && … typecheck && … test` | 0 | 729 passed |
| Backend e2e | `PGDATABASE_TEST=bar_test_116 REDIS_URL=redis://127.0.0.1:6392 pnpm --filter @bar/backend test:e2e` (own DB, throwaway Redis) | 0 | 82 files · 595 passed |
| OpenAPI | `pnpm --filter @bar/backend openapi:check` | 0 | no diff |
| Web lint · typecheck · unit | `pnpm --filter @bar/frontend lint && … typecheck && … test` | 0 | 588 passed |
| Web e2e | `pnpm --filter @bar/frontend test:e2e` (`playwright test --workers=2`) | 0 | 317 passed |
| Mobile typecheck | `pnpm --filter @bar/mobile typecheck` | 0 | pass |

All through `run.sh`, on the merge `bbf5a2b` (`origin/main` with BRIEF-113 / 114 merged in). The review-fix commit `06204e3` touches only web booking files; after it: web lint + typecheck, the booking / tables unit tests (146 passed) and `bookings` + `booking-warnings` + `events-cms` + `pos-permissions` + `tables` specs (66 passed). No `--no-verify`.

Runs that went red and why, none in this brief's files:
- Backend e2e at load 20+ with another worktree's vitest running: once `venue-payment-settings` "race" (201 expected, 404), once `demo-login` 501 + `menu-photos` ECONNRESET. Each file passed alone (7/7, 28/28); the full suite passed once the other runs were done.
- The first push's pre-push hook (turbo typecheck + unit) was rejected under the same load; the next push passed all 9 tasks unchanged.

## Acceptance lock
Lock commit `51e49c3` (pushed right after Step 0) · CI run on it: https://github.com/khaijeaw65/bar-management-system/actions/runs/48965962300 (green: CI runs neither e2e suite on it). Local red runs, all on assertions:
```text
backend  venue-booking-setting.e2e-spec.ts   3 of 3 failed — "expected undefined to be 60" / "to be 45" / toMatchObject without bookingShowBeforeMin
web      bookings.spec.ts + booking-warnings.spec.ts   31 failed, 1 passed
         e.g. AC 2 owner: Expected "/pos/reservations", Received "/pos/reservations/events"
              AC 3–18: getByRole('heading' | 'table' | 'banner' button …) element(s) not found
```
Already true at the lock: `bookings.spec.ts` AC 2, 17 "menu_writer … denied page, no bookings call" (the role never held the codes).

## Owner approvals
| Trailer | Commit | What the owner OK'd (file + change) | Date |
|---|---|---|---|
| `Approved-by: Field (decision)` | `8690d14` | DR-058 rides in the seed (brief §9, lesson L-005) | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `70667aa` | `app/backend/test/menu.e2e-spec.ts` — the `GET /venue` `toEqual` gains `bookingShowBeforeMin: 60` (brief §9 unlock) | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `b2b6f6f` | `app/frontend/e2e/events-cms.spec.ts` — `:88-94`, `:164-184`, `:186-190`, `:192-205` exactly as brief §9 (rail → bookings, อีเวนต์ by sub-tab, staff sees the rail link) | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `e2fdde8` | `app/frontend/e2e/pos-permissions.spec.ts:17` `toHaveCount(5)` → `toHaveCount(6)` (brief §9 unlock) | 2026-12-12 |
| `Approved-by: Field (e2e-change)` | `06ff0e0` | `app/frontend/e2e/booking-warnings.spec.ts` AC 15 (locked by me at Step 0): +15 → +30 on 3 lines (menuitem `ถึง 20:15`, Toast `ขยายเวลาแล้ว · ปล่อย 20:15`, row `ปล่อย 20:15`). +15 gave release 20:00, inside P-7's 5-minute window at 19:56, so the counter correctly stayed 2. Field, in session: "Approve e2e-change" | 2026-12-12 |

## Pre-handoff review
`subagent (Sonnet, fresh context) · standard · 2 Must fixed · 15 Suggest (6 fixed, 9 open) · 2026-12-12` — Must: `AC15-drawer.png` (Toast over the drawer title) and `AC14-soon-toast.png` (Toast still sliding in) retaken from the running build after the Toasts settled. Fixed Suggests (`06204e3`): no placeholder instant in `toBody`, no `?? ""` in the query key, typed editor state (no `as`), ลูกค้ามาแล้ว disabled when there is no seat to open, the unneeded "ขยายเวลาแล้ว" copy branch dropped, AC 8 shot added (live). Open Suggests: one 30 s clock per caller (counter / Toast / floor can differ ≤ 30 s), `mocks/reservations.ts` 370 lines (not a component), `JSON.parse` cast of the mock's own sessionStorage (role-mock pattern), ⋯ wraps to its own line on 390 cards, stale proof files from other briefs share `.field-kit/proof/`.

## Brief check
`pass · 2026-12-12` (execute §1b) — gaps found: 0 before the seed (`check-brief.sh` pass; every AC has a §6 row; cited lines matched `origin/main` c62eddd). Gate baseline on `main`: green (CI run 48962909894 on c62eddd). Gaps met while building are under *Questions the brief did not answer*.

## Builder's choices
| Item | Chosen | Why (inside the bound) |
|---|---|---|
| Mock switches (§6 "controls") | `window.__posMock.reservations.control(...)`, stored in `sessionStorage "pos-mock-reservations"` and read on every request; specs can also set them before load (`addInitScript`) | the shell's warnings hook reads the list on every POS page, so a switch applied after load would come too late (the role mock uses the same storage trick) |
| Default list | `GET */api/reservations` answers `[]` until any control is set; then the §6 fixtures | brief code map: default `[]` so unit tests stay green — it also keeps booking Toasts out of every other e2e spec |
| Extra mock rows | คุณเจ 30 คน, booked whole bar, ส. 19 ธ.ค. 19:00–02:00 (only in เดือนนี้; it is the booked night P-11's `RESERVATION_CONFLICT` refers to) · `extraSoonAt2025` adds คุณแอล (T4) and คุณเอ็ม (T6), 20:30–22:00 · controls `refuseExtend` (next extend → the P-11 12-h 400) and `arriveElsewhere` (flips a row to arrived server-side) | AC 12 needs a booked whole-bar row and AC 9 / 10 need the 409 / 400 answers; none changes a §6 expectation for วันนี้ |
| Chime count (§6) | one bell = 3 oscillators (`chime.ts` `TUNES.bell`) | §6 asks the builder to record it |
| Breakpoints | phone (cards, sheets, icon-only counter) below 640 px; deposit column at ≥ 1100 px via `matchMedia` | P-3 says 1100; the lint rule bans arbitrary Tailwind breakpoints (`min-[1100px]`), so the switch is in JS like `useIsPhone` |
| Copy not on the boards | "ยังไม่มีการจองในช่วงนี้" (empty 7 วัน / เดือนนี้) · "ไม่มีการจองในตัวกรองนี้" · "ใส่วันที่" / "ใส่เวลา" (missing date / time) · legend "โต๊ะที่จะเปิด" · cancel dialog's back button "ไม่ยกเลิก" | events CMS wording pattern |
| Form Alert | title only ("ยังบันทึกไม่ได้ — แก้ n จุด"); each message sits under its field | AC 7 reads every message once |
| Arrive with no seat to open | ลูกค้ามาแล้ว disabled (a whole bar before the tables load) | nothing to choose; avoids a silent click |
| Arrive chooser radios | native radios inside labels (`ChoiceRadios` precedent) | HeroUI `Radio` hides its input under the label, so `check()` cannot click it |
| Warned accent | a 4 px bar drawn over the left edge of tiles / cards / drawer rows (table rows keep a cell border) | a real border shifted warned tiles 4 px, breaking the floor grid at 390 |

## Questions the brief did not answer
- **Seat count on table chips (P-4 "label + seat count"):** `TableSummary` (`GET /tables`) has no capacity field; chips show the label only (+ "(มีลูกค้า)").
- **Code-map path:** `app/mobile/**/VenueSettingsScreen.test.tsx:51` is `app/frontend/src/app/pos/settings/_components/VenueSettingsScreen.test.tsx:51`; there is no mobile file of that name.
- **`PoliciesScreen.test.tsx:69`** also counts the staff policy's codes (14 → 15), beside the listed `:39` (13 → 14 สิทธิ์). Same cause, same file.
- **The drawer needs the list's action group (AC 15)** but lives in the POS top bar, outside `/pos/reservations`. The dialogs, row cells, menus and their rules therefore sit in `components/reservations/`, `lib/reservations/` and `hooks/` instead of the route's `_components` / `_lib` / `_hooks` (FE-08).
- **My own AC 15 test** expected the counter to drop after +15; P-7 keeps it (release 20:00 is soon at 19:56). Fixed by the approved e2e-change above.
- **`origin/main` moved during the build** (BRIEF-113, BRIEF-114 merged): merged into the branch as `bbf5a2b`, no conflicts; every gate re-run after it.

## Read beyond the Read list
- `lib/utils/business-date.ts`, `lib/api/{client,errors}.ts`, `components/ui/LoadError.tsx` — range helpers, error shapes.
- `pos/_components/StaffAccount.tsx` (Dropdown), `events/_components/categories/CategoriesDialog.tsx` (Drawer bottom sheet), `stock/loss/_components/ChoiceRadios.tsx`, `stock/_hooks/useIsPhone.ts` — patterns for menus, sheets, radios, phone checks.
- `hooks/useStaffCalls.ts`, `pos/layout.tsx`, `RequirePermission.tsx`, `mocks/handlers.ts` floor / venue mocks, `mocks/permissions.ts` (`onlyPermissions`) — tables query, guard, mocks.
- `app/frontend/eslint.config.mjs` — the arbitrary-value rule (why 1100 px is in JS).
- HeroUI `dropdown` / `menu` typings — how a `Button` triggers a menu.
- `docs/rules/reviews.md` §5, `docs/handoffs/_TEMPLATE.md`.

## Run proof
Run on `bbf5a2b` (before the review-fix commit `06204e3`, which changes no path the walk exercised beyond the edit form's missing-time case). Throwaway database `bar_proof_116` (migrations, `seed:venue`, `seed:menu`; `seed:staff` needs a LINE id and the demo login creates its own staff), throwaway Redis container on `:6393`, API `:3011` with demo login, web `:3010` with mocks off. `GET /api/health` 200. A throwaway Playwright script (not committed) drove two browser contexts — owner and staff, separate cookie jars, as the brief's private window.
- Owner: ตั้งค่า › หน้าเว็บร้าน → แสดงการจองบน POS ล่วงหน้า 30 → บันทึก (`live-owner-show-before-30.png`).
- Staff, own cookie jar: `curl … /api/venue | jq '.data.bookingShowBeforeMin'` → `30`.
- Staff window, 18:55: การจอง → จองโต๊ะ: คุณพรูฟ 3 คน, 19:01, ปล่อย 19:05, T4 → Toast "จองแล้ว · คุณพรูฟ 19:01" (`live-AC6-new-booking.png`). Within 30 s the row showed "อีก 5 นาที" and the counter "การจอง 1" (`live-AC13-soon-counter.png`); `/pos/tables` showed "จอง 19:01 · คุณพรูฟ 3 คน" on T4 (`live-AC16-floor-line.png`). After 19:01 the row stayed warned (release 4 min away; `live-after-start-still-warned.png`). ขยายเวลา +15 → Toast, warning gone, counter hidden (`live-AC10-extended-cleared.png`). ⋯ → แก้ไขการจอง opened prefilled (`AC8-booking-edit.png`). ลูกค้ามาแล้ว → Toast "เปิด T4 · คุณพรูฟ 3 คน"; the floor shows T4 เปิดแล้ว · คุณพรูฟ with the session drawer (`live-AC9-arrived-floor-drawer.png`).
- Today's list (`from` / `to` with `+07:00`, encoded by curl):
```text
{"guestName":"คุณพรูฟ","status":"arrived","startsAt":"2026-12-12T12:01:00.000Z","releaseAt":"2026-12-12T12:20:00.000Z","visitId":"1eb5f1f5-8a07-4507-ad21-a73437c9cd8a","seats":["T4"]}
```
  `arrived`, release moved 19:05 → 19:20 (+15), `visitId` set — as §7 expects.
- Stopped both servers by PID, dropped `bar_proof_116`, removed the proof Redis container.
- Chime: not audible in a script; the e2e oscillator counter covers it (AC 14).

## AC check
| AC | Met? | Evidence (test / step) | Screenshot *(screen ACs — mandatory)* |
|---|---|---|---|
| 1 | ✅ | `venue-booking-setting.e2e-spec.ts` (3) + `menu.e2e-spec.ts` · run proof curl | n/a (no screen) |
| 2 | ✅ | `bookings.spec.ts` AC 2, 17 owner / staff · `events-cms.spec.ts` AC 1 · units `PosRail.test.tsx` (event:manage-only sees the link), `reservations/page.test.tsx` (sent on to อีเวนต์) | `.field-kit/proof/AC2-bookings-owner.png` — bookings with sub-tabs การจอง (selected) + อีเวนต์ |
| 3 | ✅ | `bookings.spec.ts` AC 3–5 loaded / delayed / 500 / empty | `AC3-bookings-loaded.png` · `AC3-bookings-skeleton.png` · `AC3-bookings-error.png` · `AC3-bookings-empty.png` |
| 4 | ✅ | `bookings.spec.ts` AC 4 (one query per range, `+07:00` bounds, dates in the time cell) · `range.test.ts` | `AC4-bookings-month.png` — เดือนนี้ with คุณเอช "26 ธ.ค. 19:00 · ถึง 02:00" |
| 5 | ✅ | `bookings.spec.ts` AC 5 | `AC3-bookings-loaded.png` — คุณดี "จากเว็บ · ยังไม่จัดโต๊ะ · รอยืนยัน", no buttons |
| 6 | ✅ | `bookings.spec.ts` AC 6 (double click → one POST, Idempotency-Key, P-4 body) | `AC6-booking-saved.png` — dialog closed, Toast "จองแล้ว · คุณเค 21:00", row คุณเค "จองแล้ว" · `AC6-booking-new.png` — the filled form before saving |
| 7 | ✅ | `bookings.spec.ts` AC 7 ×3 · `form.test.ts`, `failure.test.ts` | `AC7-booking-invalid.png` · `AC7-booking-busy.png` · `AC7-booking-conflict.png` |
| 8 | ✅ | `bookings.spec.ts` AC 8 (prefilled incl. note, one whole-form PATCH) | `AC8-booking-edit.png` — "แก้ไขการจอง · คุณเอ 4 คน" prefilled incl. note "ขอโต๊ะริมหน้าต่าง", T5 selected · `AC8-booking-saved.png` — Toast "บันทึกแล้ว", row คุณเอ on T6 |
| 9 | ✅ | `bookings.spec.ts` AC 9 ×4 | `AC9-arrive-chooser.png` · `AC9-arrive-seat-in-use.png` |
| 10 | ✅ | `bookings.spec.ts` AC 10 ×2 | `AC10-extend-menu.png` — "+15 นาที ถึง 20:00 · +30 ถึง 20:15 · +60 ถึง 20:45" |
| 11 | ✅ | `bookings.spec.ts` AC 11 | `AC11-cancel-deposit.png` — PS1 note "มัดจำ ฿600.00 จ่ายแล้ว — …" |
| 12 | ✅ | `bookings.spec.ts` AC 12 | `AC12-action-groups.png` — whole bar arrive only, chooser of 11 tables |
| 13 | ✅ | `booking-warnings.spec.ts` AC 13 · `warning.test.ts` | `AC13-warnings-rows.png` — เอฟ late, บี soon on top, counter "การจอง 2" |
| 14 | ✅ | `booking-warnings.spec.ts` AC 14 ×4 (oscillator counter: 0 before a gesture, +3 per change, 0 muted) | `AC14-first-load-toast.png` · `AC14-soon-toast.png` |
| 15 | ✅ | `booking-warnings.spec.ts` AC 15 | `AC15-drawer.png` |
| 16 | ✅ | `booking-warnings.spec.ts` AC 16 · `floor.test.ts` | `AC16-floor-tiles.png` |
| 17 | ✅ | `bookings.spec.ts` AC 2, 17 menu_writer | `AC17-bookings-denied.png` |
| 18 | ✅ | `booking-warnings.spec.ts` AC 18 ×3 (1024 / 1280 / 390, `main` fits) | `AC18-bookings-1024.png` · `AC18-bookings-390.png` · `AC18-extend-sheet-390.png` · `AC18-more-sheet-390.png` · `AC18-drawer-390.png` · `AC18-floor-390.png` |

## Disclosures
- **Spec vs reality gaps:** chips without seat counts (no capacity on `GET /tables`); see *Questions*.
- **Compromises:** at 390 the POS top bar was already wider than the screen (theme toggle, clock, account) before this brief; the counter adds one more item there. `main` itself fits (AC 18). Not changed here.
- **Callers affected:** `VenueSettingsSchema` gained a required field → every consumer typechecked (contracts, backend, web, mobile) and the venue literals in unit fixtures updated; `TableCard` / `SeatSection` gained a `booking` prop (only `TableGrid` renders them) — `TableGrid.test.tsx`, `TableGrid.permissions.test.tsx` green unchanged.
- **Files outside the code map** (brief §4 / §9) — each with why:
  - `app/frontend/src/components/reservations/**` (row cells, badges, `ActionMenu`, `RowActions`, `ArriveChooser`, `CancelDialog`, `BookingActionsHost`, `dialog/**`) — shared by the bookings page and the top-bar drawer (AC 15); the map put them under the route's `_components/**`.
  - `app/frontend/src/lib/reservations/**` (range, rows, warning, floor, form, failure + tests) — used by the page, the shell hook and the floor; the map put the pure rules under `_lib/**`.
  - `app/frontend/src/hooks/{useBookingActions,useBookingEditor,useSaveBooking,useBookingClock,useReservations,useTodayBookings,useFloorBookings,useMedia}.ts` — same reason (map: `_hooks/**`, "a 30 s clock hook").
  - `app/frontend/src/app/pos/_components/BookingsDrawer.tsx`, `BookingsDrawerRow.tsx` — the map's "· drawer" beside `BookingCounter.tsx`.
  - `app/frontend/src/mocks/reservations.test.ts` — fixtures checked against `ReservationSchema` (mock rule in `frontend.md`).
  - `app/frontend/src/app/pos/settings/policies/_components/PoliciesScreen.test.tsx:69` — see *Questions*.
- **Out-of-scope defects found:** none.
- **Living docs updated / env keys / migrations to run:** `docs/features/events-reservations/design.md` per §9 (DR-058 lock line, code map rows, W4 built, As-is) · `docs/api/openapi.json` regenerated · no env keys · no migrations.

### Fix round 1 — `e5f0429` (fix) · S = the handoff commit on top
- Implementer: kj (Claude Code, Opus 5.5)
- `#1 [U2] ✓` the AC 6 shots both showed the form before saving → `AC6-booking-saved.png` (mock build, throwaway spec, not committed): dialog closed, Toast "จองแล้ว · คุณเค 21:00", row "จองแล้ว"; AC check row 6 names it.
- `#2 [U2] ✓` `AC8-booking-edit.png` was taken mid-transition → retaken settled (prefilled "แก้ไขการจอง · คุณเอ 4 คน", note, T5) + `AC8-booking-saved.png` (Toast "บันทึกแล้ว", row on T6).
- `#3 [R1 · CORE-02] ✓` reproduced with `range.test.ts` "throws on a malformed business date instead of inventing a month" — red (`"2026"` became `2026-02-01`) → `firstOfNextMonth` parses the date and throws `RangeError` on a malformed one (`e5f0429`); `src/lib/reservations` 26 passed.
- `#4 [D2 · §5] ✓` on `e5f0429`: `pnpm --filter @bar/frontend lint && … typecheck` exit 0 · `pnpm --filter @bar/frontend test` exit 0, 122 files · 590 passed · `pnpm --filter @bar/frontend test:e2e` (`playwright test --workers=2`) exit 0, 317 passed. A first unit run at load 14–40 failed one customer-menu case (`MenuScreen.test.tsx` AC-6, outside this brief); it passed alone twice (6/6) and in the full run above, started below load 8.
- Also retaken after the full e2e run (it rewrites them with the Toast still moving): `AC10-extend-menu.png` (settled, audit Suggest #5), `AC14-soon-toast.png`, `AC15-drawer.png`.
- `origin/main` moved to `cef6892` (BRIEF-118: four docs files, none on this branch) — not merged; no shared file.
- Found, not fixed (outside the FIX list): audit Suggests #6 (`TableCard` JSX length, pre-existing), #7 (mock `JSON.parse` cast); *Outside* #1 (AC 15 e2e-change) is for Field to confirm — approved in session on 2026-12-12, commit `06ff0e0`.
- Gates re-run: web as above · backend, contracts, mobile untouched since the last full run (only `app/frontend/src/lib/reservations/range*.ts` changed) · Run proof: unchanged paths, not re-run · Caller tests: `rangeBounds` callers covered by `range.test.ts` and the `bookings.spec.ts` AC 4 range queries.

### Fix round 2 — `483c2e7` (merge of `origin/main` `2415ff7`) · S = the handoff commit on top
- Implementer: kj (Claude Code, Opus 5.5)
- `#8 [workflow §3.4] ✓` `origin/main` `2415ff7` (BRIEF-118 #193, BRIEF-117 #194) merged as `483c2e7`, no conflicts. `docs/api/openapi.json`: git merged it textually; `pnpm --filter @bar/backend openapi:export` then regenerated it byte-identical (no diff) — it holds both `bookingShowBeforeMin` (DR-058) and BRIEF-117's `/api/shifts…` routes. Gates on `483c2e7`, all through `run.sh`:

| Gate | Exit | Result |
|---|---|---|
| `pnpm --filter @bar/backend openapi:check` | 0 | no diff |
| `pnpm --filter @bar/contracts lint && … typecheck && … test` | 0 | 23 files · 295 passed |
| `pnpm --filter @bar/backend lint && … typecheck && … test` | 0 | 140 files · 764 passed |
| `pnpm --filter @bar/frontend lint && … typecheck && … test` | 0 | 122 files · 590 passed |
| `pnpm --filter @bar/frontend test:e2e` (`playwright test --workers=2`) | 0 | 317 passed |
| `pnpm --filter @bar/mobile typecheck` | 0 | pass |

- `shift:manage`: added to `PERMISSION_CODES`, so only the owner (all codes) and the manager (all but two) mock roles gain it; the `staff` / `menu_writer` entries this brief changed or asserts on do not. No count this branch asserts moves — web unit stays 590, `pos-permissions` staff rail stays 6, `PoliciesScreen` staff policy stays 14 สิทธิ์ (the new contracts / backend counts are BRIEF-117's own tests). BRIEF-117 changed none of `PosRail.tsx`, `pos-routes.ts`, `mocks/permissions.ts`, `pos-permissions.spec.ts`.
- Locked files untouched: `git diff a8abdf5 483c2e7` on `bookings.spec.ts`, `booking-warnings.spec.ts`, `events-cms.spec.ts`, `pos-permissions.spec.ts`, `venue-booking-setting.e2e-spec.ts`, `menu.e2e-spec.ts` is empty.
- Not re-run (not in the round-2 list): backend e2e — this branch's backend change is one field on `get()`, unchanged since the green full run (595 passed); run proof — no changed path.
- Proof shots `AC14-soon-toast.png`, `AC15-drawer.png` (and `AC6-booking-saved.png`, `AC8-*`, `AC10-extend-menu.png`) retaken after the e2e run with the same throwaway spec as round 1 (not committed), since the full run rewrites them with the Toast still moving.
- Found, not fixed: none new.
