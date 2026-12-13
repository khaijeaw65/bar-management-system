# BRIEF-133 — Owner looks back at closed shifts and marks them reviewed: history + closed summary in the back office (shift-cash-close slice S④)

| | |
|---|---|
| **Owner** | Field · **Implementer** kj (Claude Code) · **Auditor** Cowork |
| **Type** | Feature |
| **Link** | `Feature: shift-cash-close` → [requirements](../features/shift-cash-close/requirements.md) Flow 6 · R6 · [design](../features/shift-cash-close/design.md) *Slices* S④ · [ui](../features/shift-cash-close/ui.md) CD-19 `closed · หลังร้าน` ·1–·6, `journey-2`, `phone · 390` closed summary / history · [DR-065](../decisions/DR-065-shift-open-tab-count.md) |
| **Status** | Ready · **Revision** 1 |
| **Depends on** | BRIEF-117 (S①) — merged · BRIEF-130 (S③) — merged (`84dcf6c`) · DR-065 — Approved A (Field, 2026-12-13) · **Unblocks** none (last shift-close slice) |
| **Sections on** | `e2e` `runproof` `ui` `guard` |
| **UI** | screens (CD-19 rev 4, approved 2026-12-10, snapshot `docs/features/shift-cash-close/design-source/CD-19/`) |
| **Run with** | build: strongest / high · audit: strongest / high |
| **Flags** | migration on existing rows (hard: `ADD COLUMN` on `shift`) · concurrency/tx (hard: one read added inside the locked close) — **owner-accepted oversize** (two hard flags, backend + web — Field, in session, 2026-12-13) |

## 1. Goal
The owner (or a manager) opens รายงาน › ประวัติกะ, sees the closed shifts of the last 7 / 30 / 90 days with their totals and review state, opens one, sees the locked summary — money by method, the hand-confirmed transfers with the ones never checked flagged, how many tables carried over — and marks it reviewed. The close now stores the carried-over table count (DR-065). The S③ history links become real links. Requirements: Flow 6 · R6 · PS5 · PS8 · PG3 (DR-065).

## 2. Scope
**In:**
- **Backend + contract (DR-065):** migration `shift.open_tab_count INT NULL`; the close writes it; `ShiftDetail` and `ShiftListItem` carry `openTabCount`; `docs/schema.sql` + `docs/erd.html`; `docs/api/openapi.json`.
- **History** `/pos/reports/shifts` (`closed · หลังร้าน` ·4 ·5 ·6, `phone · 390` history).
- **Closed summary + review** `/pos/reports/shifts/[id]` (·1 ·2 ·3, `journey-2`, `phone · 390` summary, review sheet).
- **Entry:** a "ประวัติกะ" link on รายงาน for `shift:manage` holders.
- **S③ links (P-6 of BRIEF-130 lifted):** "ดูประวัติกะ" on the no-shift page and "สรุปอยู่ที่ รายงาน › ประวัติกะ" in the closed-elsewhere alert. The just-closed Toast stays as it is (the locked `shift-close.spec.ts:582` asserts it has no "ประวัติกะ").
- Mocks, unit tests, Playwright spec, backend e2e.

**Out:**
- The open shift in the history (it lives on POS กะ — Field, triage, 2026-12-13).
- A count for shifts closed before the migration (NULL → not shown).
- Push / notification at close (PS8).
- Any change to how money, ticks or review work (S① rules stand).
- Board elements with no data (P-9): the carried tables' labels and amounts, the restock row and the staff check-out row of "ผลตอนปิดกะ", the "กะล่าสุด" line on the no-shift page (locked `shift-close.spec.ts:218`).

## 3. Acceptance Criteria
Copy and layout come from `design-source/CD-19/project/Screen.dc.html` (`HI`, `PAGES.summary`, `TOASTS.summary`, `histRows`, the `closed` boards) unless a P-item says otherwise.

| AC | When | Then |
|---|---|---|
| 1 | Migration up on a DB with closed shifts · down · up | `shift.open_tab_count` added nullable, existing rows NULL, nothing else changed · column gone · back (MIG-1, MIG-2) |
| 2 | Shift open with live visits C3 (open) and C4 (active) and a closed visit C1 → `POST /api/shifts/current/close` · `GET /api/shifts/:id` · `GET /api/shifts?from&to` | close 200 with `openTabCount: 2`; the row `open_tab_count = 2` · same 2 · the list item has `openTabCount: 2`. A shift closed with no live visit → `0`. An open shift → `null`. A row closed before the migration (`open_tab_count` NULL by SQL) → `null` |
| 3 | Close racing a visit close (3×; each round opens a shift and inserts a fresh live visit on C3's seat by SQL, C4 stays live): `POST /api/shifts/current/close` and `POST /api/visits/<C3>/close` (manager, no payment in flight) at once | both 200; C3 closed; the close answer's `openTabCount` equals the stored `open_tab_count` and is 1 or 2 (P-1: the count is what the close's read saw) |
| 4 | Owner on รายงาน · manager · a user with `reports:read` but no `shift:manage` · staff opens `/pos/reports/shifts` | a "ประวัติกะ" link → `/pos/reports/shifts` · same · no link · the shared `Forbidden` screen |
| 5 | History loads (default 30 วัน, the board's `SegmentedControl` value) · 7 วัน · 90 วัน | one `GET /shifts?from&to` per range: `to` = today's business date (`businessToday(now, venue cutoff)`), `from` = `addDays(to, −(n − 1))`; closed shifts only, newest first; each row: date "9 ธ.ค." (`formatShortDate(businessDate)`) with "กะ 18:00" under it, "18:00 → 02:10 · ปิดโดย Beam" (`openedAt` → `closedAt`), the total, the badge "รอตรวจทาน" / "ตรวจทานแล้ว" and its sub-line: "ยังไม่ตรวจ n" when not reviewed and `manualUnchecked` > 0, "โดย <reviewedByName> <d ธ.ค.>" when reviewed (Bangkok calendar date of `reviewedAt`), empty otherwise. Changing the range resets the chip to ทั้งหมด |
| 6 | Filter chips (fixture, 30 วัน) | ทั้งหมด 5 · รอตรวจทาน 2 (`reviewedAt` null) · มีรายการยังไม่ตรวจ 1 (`manualUnchecked` > 0), counts over the loaded closed shifts; single-select; ทั้งหมด stays visible at 0 |
| 7 | No closed shift in range · 500 / network · loading | ·5: "ยังไม่มีกะที่ปิดแล้ว" / "ปิดกะครั้งแรกแล้วสรุปจะมาอยู่ที่นี่ — เจ้าของดูและตรวจทานได้จากโทรศัพท์" (chips at 0) · ·6: danger Alert "โหลดประวัติกะไม่สำเร็จ" / "ตรวจการเชื่อมต่อแล้วลองอีกครั้ง" + ลองอีกครั้ง; the chip bar and range are hidden (board `HI.bar`) · skeleton rows |
| 8 | Click a row | `/pos/reports/shifts/<id>` |
| 9 | Summary of the fixture shift (9 ธ.ค., not reviewed, T3 checked by Beam 02:01, T9 unchecked, 2 tabs carried) | crumb "รายงาน › ประวัติกะ › กะ 9 ธ.ค.", title "สรุปกะ · 9 ธ.ค.", badge "รอตรวจทาน", back to the history; the money tiles (`summary`, `formatTHB`, window "18:00 → 02:10"); hand-confirmed card ("2 รายการ · ยังไม่ตรวจ 1"; T3 "ตรวจแล้ว" + "Beam 02:01", T9 warning "ยังไม่ตรวจ") + hint "ปิดกะแล้วติ๊กเพิ่มไม่ได้ — รายการที่ยังไม่ตรวจคงสถานะนี้ (สรุปถูกล็อก)"; card "ผลตอนปิดกะ" small "ปิดโดย Beam 02:10" with rows "บิลค้าง 2 โต๊ะ ยกไปกะถัดไป" (omitted when `openTabCount` is null; "0 โต๊ะ" shows as "ไม่มีบิลค้าง") and "สรุปถูกล็อกแล้ว" / "ตัวเลขไม่เปลี่ยนแม้มีการคืนเงินหลังปิด" (P-9); card "ตรวจทานโดยเจ้าของ" with "ดูสรุปแล้วกดตรวจทาน — บันทึกว่าเจ้าของเห็นรายการที่ยังไม่ตรวจแล้ว", the warning "มีโอนที่ยังไม่ตรวจ 1 รายการ — ตรวจทานได้ รายการนั้นยังคงสถานะ ยังไม่ตรวจ" (only when > 0) and the button "ตรวจทานกะนี้" |
| 10 | ตรวจทานกะนี้ → dialog / sheet (·2): heading "ตรวจทานกะ 9 ธ.ค.?", one warning row per unchecked transfer listed together "ยังไม่ตรวจ 1 รายการ (T9 ฿600.00) — ตรวจทานแล้วรายการนี้ยังคงสถานะ ยังไม่ตรวจ" (only when > 0), label "บันทึกของเจ้าของ (ไม่บังคับ)", placeholder "เช่น ถามแนนแล้ว สลิปจริง", buttons ยกเลิก / ตรวจทาน → ตรวจทาน (and a double click) · note over 500 · fails (500 / network) · 409 `SHIFT_NOT_CLOSED` | one `POST /shifts/:id/review` with `{ note }` trimmed (no `note` key when empty) → ·3: badge "ตรวจทานแล้ว", the card shows "ตรวจทานโดย <reviewedByName> · <formatShortDateTime(reviewedAt)>", "บันทึก: <note>" when a note exists, hint "ล็อกแล้ว — ไม่มีปุ่มแก้ไข", button gone; Toast "ตรวจทานกะ 9 ธ.ค. แล้ว" / "ล็อกแล้ว — ยังมี 1 รายการที่ยังไม่ตรวจ" (second line only when unchecked > 0) · inline "หมายเหตุยาวเกิน 500 ตัวอักษร" (the contract message), no request · danger Toast "ตรวจทานไม่สำเร็จ ลองอีกครั้ง", dialog stays · danger Toast "ยังไม่ปิดกะนี้ ตรวจทานไม่ได้" (`ui.md` errors line) |
| 11 | Summary of an already reviewed shift (8 ธ.ค.) · `GET /shifts/:id` 404 · 500 · the open shift's id | ·3 without the button · `LoadError` (`components/ui/LoadError.tsx`) titled "ไม่พบกะ" with a link back to the history, no retry · `LoadError` "โหลดสรุปกะไม่สำเร็จ" + retry · an info Alert "กะนี้ยังเปิดอยู่" + link "ไปที่หน้ากะ" (`/pos/shift`), no money, no review |
| 12 | S③ pages: no-shift state · closed-elsewhere alert (·14) | a secondary link "ดูประวัติกะ" (history icon) → `/pos/reports/shifts` · the body reads "ยอดด้านล่างเป็นยอดก่อนปิด · สรุปอยู่ที่ รายงาน › ประวัติกะ" with "รายงาน › ประวัติกะ" a link. The just-closed Toast is unchanged |
| 13 | 390 × 844 (history cards, summary, review sheet — `phone · 390`) · 1280 · 1024 | layouts per the boards; no horizontal scroll; names truncate with the full text in a tooltip |

## 4. Code map
| File | Owns |
|---|---|
| `app/backend/src/providers/database/migrations/1764400000000-ShiftOpenTabCount.ts` (new) · `migrations.ts` | DR-065 column |
| `docs/schema.sql` (`shift` `:742-761`) · `docs/erd.html` | `open_tab_count INT` line (§9 unlock) · regenerate with `scripts/schema/gen_erd.py` |
| `app/backend/src/modules/shift/infrastructure/persistence/shift.entity.ts` · `shift.sql.ts` `SHIFT_SELECT` · `shift-row.mapper.ts` · `shift.typeorm-repository.ts` `close()` | column, read, write |
| `app/backend/src/modules/shift/domain/shift.types.ts` (`IShiftRecord`, `IShiftClose`) | `openTabCount: number \| null` as a top-level field (not in `IShiftTotals`) |
| `app/backend/src/common/persistence/row-values.ts` | a nullable int reader (`readOptionalInt`: NULL → null, else a safe integer or throw) |
| `app/backend/src/modules/shift/application/shift.service.ts` (+ `shift.service.spec.ts`, incl. `:207` constructor and the fake repo `close()`) | `closeLocked` reads `VisitService.listLive()` after the lock (5th injection, NEST-71 limit; `ShiftModule` already imports `VenueModule`) |
| `app/backend/src/modules/venue/application/visit.service.ts:100` | comment only: "read only, never stored" → "read at `GET /shifts/current`; its length is stored at close (DR-065)" |
| `app/backend/src/modules/shift/application/shift-read.service.ts` (`:78-88`, `:106-109`) · `shift-presenter.ts` | `ShiftDetail.openTabCount` (top level, beside `summary`), the list item's flat `openTabCount` |
| `app/packages/contracts/src/schemas/shift.ts:76-84` (+ `shift.test.ts`, new Detail / ListItem cases) | `ShiftDetailSchema` gains top-level `openTabCount`; `ShiftListItemSchema = ShiftSchema.extend({ summary, openTabCount })` — `z.number().int().min(0).nullable()`. `ShiftSchema`, `CurrentShift` unchanged |
| `app/backend/test/shift-open-tab-count.e2e-spec.ts` (new) · locked `app/backend/test/shift.e2e-spec.ts:288-323` · locked `app/backend/test/updated-at-trigger.e2e-spec.ts:213-257` (AC-5) | AC 1–3 · `closedA` gains `openTabCount: 2` · AC-5 reverts / restores the new migration (§9 e2e-changes) |
| `docs/api/openapi.json` | regenerated |
| `app/frontend/src/lib/api/shifts.ts` | `getShifts(from, to)`, `getShift(id)`, `reviewShift(id, body)` |
| `app/frontend/src/mocks/shift.ts` (`close()` `:99-103` adds `openTabCount: current.openTabs.length`; new `GET /shifts`, `GET /shifts/:id`, `POST /shifts/:id/review` handlers) · `mocks/shift-fixture.ts` (history fixture, P-5) · `mocks/shift.test.ts` (`:69` and new cases) | P-5; keeps the locked `shift-close.spec.ts` close flows parsing |
| `app/frontend/src/lib/permissions/pos-routes.ts` (+ test) | `/^\/pos\/reports\/shifts(\/|$)/` → `['shift:manage']`, before the reports rule |
| `app/frontend/src/app/pos/reports/page.tsx` · `_components/ShiftHistoryLink.tsx` (new, client) | the "ประวัติกะ" link (P-2) |
| `app/frontend/src/app/pos/reports/shifts/page.tsx` · `[id]/page.tsx` (new; stubs in Step 6, typed routes) · `_components/**` · `_hooks/**` · `_lib/**` (+ tests) | history, summary, review dialog / sheet (`ShiftDialogFrame` from `app/pos/shift`); pure rules (range → from / to, filter counts, row copy, review-dialog lines) |
| `app/frontend/src/app/pos/shift/_components/NoShiftState.tsx` · `CloseStepper.tsx:64` · `PanelAlert.tsx:7` (`body: ReactNode`) (+ tests) | AC 12 links |
| `app/frontend/e2e/shift-history.spec.ts` (new) | §6 |
| `docs/features/shift-cash-close/design.md` · `ui.md` | last step: *Contracts* P1 gains the column (DR-065 lock), *Slices* S④ built, *Code map* rows; `ui.md` *Frontend brief(s)* + PG3 → DR-065 |

## Read list
| File | Section / rows | Why |
|---|---|---|
| `docs/decisions/DR-065-shift-open-tab-count.md` | Option A · Locks | the column |
| `docs/features/shift-cash-close/ui.md` | *Screens* rows `closed · หลังร้าน`, `journey-2`, `phone · 390` · *Screen × State matrix* columns Closed summary + History · *Action table* rows shift history, closed summary, review (`:71-73`) · *Messages & strings* Summary / Errors lines · *Behaviour decisions* "Standard questions" · PS5, PS8, PG2, PG3 | states, copy |
| `docs/features/shift-cash-close/design-source/CD-19/project/` | `Screen.dc.html` (`HI`, `histRows`, `PAGES.summary`, `TOASTS`), `Closed.dc.html`, `Closed2.dc.html`, `Journey2.dc.html`, `Phone.dc.html` — read as text | boards |
| `app/backend/src/modules/shift/application/shift.service.ts` | `closeLocked` | where the count is read |
| `app/backend/src/modules/venue/application/visit.service.ts` | `listLive()` | the count source |
| `app/backend/src/providers/database/migrations/1764200000000-ShiftCore.ts` · `1764300000000-FinanceCore.ts` | whole files | migration pattern, the latest timestamp |
| `app/backend/test/shift.e2e-spec.ts` | setup, AC 8, AC 13 | fixtures, the locked object |
| `app/frontend/src/app/pos/shift/**` (BRIEF-130) | `ShiftScreen`, `useCurrentShift`, `ShiftDialogFrame`, `_lib/shift-format.ts` | patterns to reuse |
| `app/frontend/e2e/shift-close.spec.ts` | P-5 controls, `:217`, `:383`, `:581`, `:630` | mock pattern; the locked lines AC 12 must keep green |
| `docs/rules/backend.md` NEST-50 · NEST-54 · NEST-55 · NEST-71 · `docs/rules/frontend.md` | rules | |
| `docs/rules/audit.md` | §3 MIG-1…MIG-4 · TX-1, TX-2, TX-6 | flag checklists |

## 5. Gates
As BRIEF-130 §5, with `PGDATABASE_TEST=bar_test_brief133` and throwaway Redis `redis133` on port 6433:
```bash
pnpm --filter @bar/contracts lint && pnpm --filter @bar/contracts typecheck && pnpm --filter @bar/contracts test
pnpm --filter @bar/backend lint && pnpm --filter @bar/backend typecheck && pnpm --filter @bar/backend test
docker rm -f redis133 2>/dev/null; docker run -d --rm --name redis133 -p 6433:6379 redis:7-alpine
REDIS_URL=redis://127.0.0.1:6433 PGDATABASE_TEST=bar_test_brief133 pnpm --filter @bar/backend test:e2e
docker stop redis133
pnpm --filter @bar/backend openapi:check
pnpm --filter @bar/frontend lint && pnpm --filter @bar/frontend typecheck && pnpm --filter @bar/frontend test
pnpm --filter @bar/frontend test:e2e
pnpm --filter @bar/mobile typecheck
```
Migration check (Step 2): `CREATE DATABASE bar_mig133`, then `PGDATABASE=bar_mig133 pnpm --filter @bar/backend migration:run`, `migration:revert`, `migration:run` — all clean. On macOS a full backend e2e run can fail in specs without `app.listen` (BRIEF-128 handoff); record each run as BRIEF-130 did.

## 6. Acceptance test plan  *(e2e)*
Executor writes these at Step 0, runs them red, commits the test files only as `test(BRIEF-133): acceptance (red)`.
- **Backend** `app/backend/test/shift-open-tab-count.e2e-spec.ts`: AC 1 — find the migration with `migrations.find((m) => m.name === 'ShiftOpenTabCount1764400000000')` and `assert` it (so Step 0 compiles and fails red), run down / up inside `try / finally` so the column is always restored; "nothing else changed" = the `information_schema.columns` rows for `shift` apart from `open_tab_count` (`integer`, nullable, no default) and the existing rows' values are identical before and after. AC 2 — `DELETE` live visits first, then visits by SQL as `shift.e2e-spec.ts` AC 4–5; the pre-migration row by `UPDATE shift SET open_tab_count = NULL`. AC 3 — race with `POST /api/visits/<C3>/close`; 3×. Settable `TestClock`, sessions, `insertVisit` and `app.listen(0, '127.0.0.1')` as `shift.e2e-spec.ts`.
- **Web** `app/frontend/e2e/shift-history.spec.ts`: role via `sessionStorage "pos-mock-role"`; P-5 controls; clock `page.clock.setFixedTime` 2026-12-10 09:20 Bangkok (board `owner` clock).

**Mock fixture** (as `histRows`; ids are fixed uuids exported from `mocks/shift-fixture.ts` as `HISTORY_IDS`): closed shifts 9 ธ.ค. (Beam, 18:00 → 02:10, ฿20,200.00, not reviewed, `manualUnchecked` 1, `openTabCount` 2), 8 ธ.ค. (แนน, 18:00 → 01:40, ฿16,950.00, reviewed by เจ้าของ 2026-12-09 09:14), 7 ธ.ค. (Beam, 18:00 → 02:30, ฿22,400.00, not reviewed, 0 unchecked), 6 ธ.ค. (ต้น, 18:00 → 01:15, ฿14,300.00, reviewed), 5 ธ.ค. (Beam, 18:00 → 01:50, ฿18,100.00, reviewed); plus one open shift (must not show). The 9 ธ.ค. detail is a new object: the BRIEF-130 money fixture, closed 02:10 by Beam, T3 checked by Beam 02:01, T9 unchecked, `openTabCount` 2. Review in the mock sets `reviewedAt` = clock now, `reviewedByName` "เจ้าของร้าน" and, when given, the note. `detailNotFound` answers 404 for any id; `reviewNotClosed` answers 409.

| AC | Given | When | Then | File |
|---|---|---|---|---|
| 1–3 | test DB | migration / close / race | AC 1–3 | backend spec |
| 4 | roles owner / manager / `reports:read`-only / staff | open รายงาน; staff → `/pos/reports/shifts` | link · none · Forbidden | web spec |
| 5–8 | fixture; controls `delay`, `historyError`, `historyEmpty` | load, switch ranges, chips, click | queries (write log of GETs with `from` / `to`), rows, counts, states | web spec |
| 9–11 | fixture; controls `reviewError`, `reviewNotClosed`, `detailNotFound`, `detailError` | open the 9 ธ.ค. summary, review, reviewed shift, open id | copy, one POST, Toasts, states | web spec |
| 12 | BRIEF-130 controls | no-shift page, `closeNoShift` | the two links; the locked `shift-close.spec.ts` stays green unchanged | web spec |
| 13 | viewports 1280, 1024, 390 | history, summary, sheet | no horizontal scroll, tooltips | web spec |

Cases already true before the build: AC 4 "staff → Forbidden" only if `/pos/reports/shifts` already falls under the reports rule (staff lack `reports:read`) — record it.

## 7. Run proof  *(runproof)*
As BRIEF-130 §7: fresh `bar_proof_133` (create → `migration:run` → `seed:venue` → `seed:menu` → drop), Redis `redis133p` on 6434 with `REDIS_URL=redis://127.0.0.1:6434` on the API, API `:3011` (`DEMO_LOGIN_ENABLED=true`), web `:3010`, PromptPay `UPDATE venue SET promptpay_id = '0812345678', promptpay_id_type = 'mobile'`, demo login, separate browser profiles per role:
1. Owner `GET /api/venue` → `shiftCloseEnabled: true`.
2. Manager: open a shift; open three tables (one paid and closed, two left open); a promptpay paid by hand; close the shift in the UI with the transfer unticked.
3. `PGPASSWORD=bar psql -h localhost -U bar -d bar_proof_133 -c "select open_tab_count, manual_unchecked, reviewed_at from shift"` → `2`, `1`, NULL.
4. Owner: รายงาน → ประวัติกะ → the row (รอตรวจทาน, ยังไม่ตรวจ 1) → summary shows "บิลค้าง 2 โต๊ะ ยกไปกะถัดไป" → ตรวจทานกะนี้ → ตรวจทาน → Toast; badge ตรวจทานแล้ว; `psql` → `reviewed_at` set.
5. Manager: the no-shift page → "ดูประวัติกะ" opens the history.
6. Stop everything; drop `bar_proof_133`.
Screenshots: one per screen AC from the e2e runs at 1280 · 1024 · 390, plus the live steps 4–5, in `.field-kit/proof/`.

## 8. UI  *(ui)*
`screens` — the boards in §2. Patterns from BRIEF-130: `ShiftDialogFrame` (Modal / bottom Drawer at `PHONE_QUERY`), `formatTHB`, `formatInstantClock`, `formatShortDate`, Toasts. Not on the boards, decided here: the รายงาน entry link (P-2), the open-shift notice and the not-found card (AC 11), the review failure Toast (AC 10), "ไม่มีบิลค้าง" for a count of 0 (AC 9). The board's own denied copy ("ไม่มีสิทธิ์จัดการกะ …") is not built: the shared `Forbidden` screen, as BRIEF-130 P-2. Truncated names use HeroUI `Tooltip`.

## 9. Guard — unlocks and pre-decided items  *(guard)*
- **Unlocked protected files:**
  - `docs/schema.sql` — exactly: in `shift` (`:742-761`) add `open_tab_count INT,` after `manual_unchecked` (`:754`) with the comment `-- live visits at close (DR-065); NULL = closed before the column`, and the header's `Updated:` date. Nothing else. `docs/erd.html` regenerated only (`python3 scripts/schema/gen_erd.py --date "<d Mon yyyy>" --iso <yyyy-mm-dd>` of the build day).
  - **Locked e2e changes** (each its own commit, `Approved-by: Field (e2e-change)`): `app/backend/test/shift.e2e-spec.ts:288-323` — the `closedA` object gains top-level `openTabCount: 2` (C3 `open` and C4 `active` are live at the AC 8 close, C5 `closed`); `app/backend/test/updated-at-trigger.e2e-spec.ts:213-257` — AC-5 finds `ShiftOpenTabCount1764400000000` through `migrations.find` (as `:221-238`), calls its `down` before `financeCore.down` and its `up` after `financeCore.up` (`ShiftCore.up` recreates `shift` without the column). *Source: Field, in session, 2026-12-13.*
  - `design.md` *Contracts* P1 (the DR-065 lock line), *Slices* S④, *Code map* rows, and the `ui.md` header / PG3 cells are the executor-allowed edits.
- **Pre-decided.** Source: Field, in session — design P1–P3, PS5, PS8 (2026-12-09 / 2026-12-10), CD-19 approval (2026-12-10), *Slices* (2026-12-11), DR-065 A and BRIEF-133 triage (2026-12-13) — unless stated.
  - **P-1 Column (DR-065 A).** Migration `1764400000000-ShiftOpenTabCount`: up `ALTER TABLE shift ADD COLUMN open_tab_count INT` (no default, no backfill); down `ALTER TABLE shift DROP COLUMN open_tab_count`. MIG-4 n/a (no existing column changes). `closeLocked`: after `lockOpenShift()`, `VisitService.listLive()` → length → `IShiftClose.openTabCount` → saved with the totals in the one `save()` (NEST-50); never written again. `listLive()` is bounded by seats (one live visit per seat, partial unique) and is the DR-065 lock — no new query (NEST-53). The mapper reads `open_tab_count` with `readOptionalInt` (NULL → null; never `Number()` or `?? 0`, CORE-02).
    - **What the count means (TX-2).** The live visits committed when the `listLive()` statement runs inside the close transaction (READ COMMITTED). The shift lock does not cover `visit`, so a visit opened or closed at that same moment may or may not be counted. Accepted: a display count, not money (DR-065).
    - **Lock order (TX-1, TX-2).** Unchanged: the close locks only the `shift` row; the visit read takes no lock; no visit or payment path locks `shift` — no wait, no deadlock (AC 3).
    - `ShiftDetailSchema` (top level) and `ShiftListItemSchema` (flat) gain `openTabCount: z.number().int().min(0).nullable()` — null while open or for shifts closed before the column.
  - **P-2 Routes and entry.** `/pos/reports/shifts` and `/pos/reports/shifts/[id]`; `pos-routes.ts` rule `/^\/pos\/reports\/shifts(\/|$)/` → `['shift:manage']` placed before `/^\/pos\/reports(\/|$)/` (`:18`, first match wins). `reports/page.tsx` stays a server component; its head gets a client `ShiftHistoryLink` (history icon, "ประวัติกะ") rendered only when `usePermissions().can('shift:manage')`; the reports tabs stay as they are. Both new routes exist as stub pages from Step 6 so typed routes (`next.config.ts:7`) typecheck.
  - **P-3 Data.** History: one `GET /shifts?from&to` per range, query key `["shift", "list", from, to]`; `from` / `to` from `businessToday(now, venue.businessDayCutoff)` (`lib/utils/business-date.ts:7`) and `addDays` (`:13`), range 7 · 30 · 90 (default 30, the board's value; ≤ 92 per S① P-1); open shifts (`closedAt` null) dropped on the client; chips and counts computed on the client from the closed list. Summary: `GET /shifts/:id`, key `["shift", "detail", id]`; review invalidates both keys. The reviewer note and the shift note are the same field (`review` replaces `shift.note` when a note is sent, S① P-8).
  - **P-4 Review.** `POST /shifts/:id/review {note?}` (note trimmed, 1–500 when given); first review wins (S① P-8), so a repeat shows the stored reviewer; the button disables while the request runs (one request per double click).
  - **P-5 Mocks.** Extend `window.__posMock.shift.control({ kind })` with `history-ok` (default) · `historyEmpty` · `historyError` · `detailNotFound` · `detailError` · `reviewError` · `reviewNotClosed`; `writes()` also logs GETs to `/shifts?…` with their query. Same `sessionStorage` key `pos-mock-shift`; `resetFloor` clears it.
  - **P-6 S③ links.** "ดูประวัติกะ" is a link (`<Link>`), not a button, so the locked `shift-close.spec.ts:217` (`getByRole("button", { name: "ดูประวัติกะ" })` count 0) stays green; no "กะล่าสุด" line (`:218`). The ·14 body keeps "ยอดด้านล่างเป็นยอดก่อนปิด" first (`:383`, `:630` match by regex) and appends " · สรุปอยู่ที่ รายงาน › ประวัติกะ"; `PanelAlert.body` becomes `ReactNode` for the link. The just-closed Toast is not changed (`:582` asserts it has no "ประวัติกะ").
  - **P-8 Deploy (MIG-3).** Run the migration `ops` task (`infra/terraform/README.md:54`; `migrationsRun: false`) before `redeploy.sh api`. Old api tasks keep working once the column exists (explicit columns in `shift.entity.ts` and `SHIFT_SELECT`); new tasks need the column first. A shift closed by an old task in that window keeps NULL (no count shown) — accepted. A nullable `ADD COLUMN` with no default changes only the catalog.
  - **P-9 Summary cards built.** "ผลตอนปิดกะ" keeps two of the board's four rows: the carried-tables count and the lock row. The carried tables' labels and amounts, the restock row and the staff check-out row have no stored data (DR-065 stores a count; R8 is staff-schedule). *Source: Field, in session, 2026-12-13.*
  - **P-7 Formatting** as BRIEF-130 P-8; row date `formatShortDate(businessDate)`; times "HH:mm → HH:mm".

## 10. Dry Run — walk the build steps (before Ready)
**Blockers:** none open after Rev 1 — AC 3's race path, the locked `shift-close.spec.ts:582` and the mock `close()` parse closed below. Field approved oversize, the two e2e-changes and P-9 in session (2026-12-13).

Walked by a fresh subagent on `main` @ `691c752` (BR-1…BR-9) and by a second one for BR-10 (migration + concurrency/tx).

| Step | Touches | Needs → exists? | Would block / guess → resolved by |
|---|---|---|---|
| 0 | two new specs | patterns `shift.e2e-spec.ts:53,103,671`, `shift-close.spec.ts:25`, P-5 controls | migration class not yet there → `migrations.find` + `assert` · leftover live visits → `DELETE` first · fixture ids → `HISTORY_IDS` |
| 1 | contract | `ShiftDetailSchema` `:76`, `ShiftListItemSchema` `:83` | key position → top level / flat (§4, P-1) · steps 1–3 break typecheck between them → commit each, push after Step 3 (pre-push runs turbo typecheck) |
| 2 | migration, schema, ERD | latest `1764300000000-FinanceCore`; registration = import + array; `schema.sql:754` | `gen_erd.py` args, header date → §9 · `updated-at-trigger` change moves into Step 2 → §11 |
| 3 | backend | 4 injections today; `VenueModule` exports `VisitService` (`venue.module.ts:52`); `listLive` plain SELECT (`visit.typeorm-repository.ts:66-72`) | `IShiftRecord` position → top level · nullable int reader → `readOptionalInt` · `shift.service.spec.ts:207` → §4 |
| 4 | locked e2e | `closedA` `:288-323` the only whole-body compare; AC-5 `:213-257` drops / recreates `shift` | placement vs `financeCore` → §9 |
| 5 | OpenAPI | `openapi:check` | — |
| 6–8 | web | rule order `pos-routes.ts:18`; `typedRoutes: true`; `reports/page.tsx` server; `ShiftDialogFrame.tsx:16-48`; `LoadError`; `businessToday`, `addDays`, `formatShortDate`, `formatShortDateTime` | stub pages → P-2 · client link gate → P-2 · not-found / open-shift / error cards → AC 11 · board copy (default 30, labels, dialog, reviewed card, empty / error) → AC 5–11 · fixture (T3 checked, counts 5 / 2 / 1) → §6 |
| 9 | S③ links | `NoShiftState.tsx`, `CloseStepper.tsx:64`, `PanelAlert.tsx:7` (`body: string`) | `:582` asserts no "ประวัติกะ" in the Toast → Toast unchanged (P-6) · `PanelAlert.body` → `ReactNode` |
| 10 | polish | `PHONE_QUERY`, HeroUI `Tooltip` | — |
| 11 | gates, proof, docs | all scripts exist | §7 ports / seeds inline · callers list → §11 |

**BR-10 risk (migration + tx):**
- AC 3 race path: **blocker → closed** (a checkout never closes a visit, `payment.service.ts:160-170`; the race uses `POST /visits/:id/close`, `visit.service.ts:111-117`).
- TX-2 count meaning and lock scope: P-1 (READ COMMITTED read, display count, accepted). Lock order: P-1 (no wait, no cycle).
- TX-1, TX-3, TX-4, TX-5: closed (S① paths unchanged; no catch; no external call; repeat close 409).
- TX-6: `shift-restock.e2e-spec.ts` AC 11, `lib/api/shifts.ts:36` close parse, the mock `close()` → §4, §11.
- MIG-1, MIG-2, MIG-4: P-1, AC 1, §5 check. MIG-3: P-8 deploy order.
- Migration-touching e2e: `updated-at-trigger` AC-5 → §9 + Step 2; no other spec reverts `ShiftCore` or counts migrations; no CI schema / ERD check.
- NEST-50, NEST-53, NEST-54, NEST-55, NEST-71, CORE-02: P-1.

**Whole-brief checks**
| # | Check | `path:line` evidence | Result |
|---|---|---|---|
| A | Gate scripts in §5 exist | contracts / backend / frontend / mobile scripts; `migration:run` / `revert` | ✓ |
| B | Depends-on merged · overlap | BRIEF-117, BRIEF-130 (`84dcf6c`) on `main`; no `feat/BRIEF-*` in flight touches `modules/shift`, `pos/shift`, `pos/reports` | ✓ |
| C | Design snapshot vs frontend | CD-19 snapshot, DS bytes as BRIEF-130 | ✓ |
| D | Run proof feasible | demo login owner / manager; PromptPay by SQL; ports and seeds inline (§7) | ✓ |
| E | Read list rows exist | checked by the walker | ✓ |

`Reviewed: subagent · standard · BR gaps 3 Must + 12 Suggest closed · 2026-12-13` · `BR-10 risk: subagent · strongest · 1 blocker, 4 gaps, 9 notes closed · 2026-12-13`

**Builder's choice**
| Item | Bound |
|---|---|
| Component / hook / file split and names | `app/pos/reports/shifts/**`; FE-30 sizes; one component per file |
| Mock internals beyond the P-5 kinds | `mocks/shift.ts`, `mocks/shift-fixture.ts` |
| Unit-test and e2e helper structure | `*.test.ts(x)`, the two new specs; behaviour exactly §6 |
| Board px grids → DS tokens | FE-10 |

## 11. Build steps (ordered · inside → out · 1 step = 1 commit · stop after 2 failed fixes)
| # | Step | Done when |
|---|---|---|
| 0 | Backend + web e2e baselines; write the two §6 specs → red → lock commit (those files only) | baselines + red output in the handoff |
| 1 | Contract P-1 (`shift.ts` + test) + build | contracts gates green (steps 1–3 are local commits; push after Step 3, since the backend typecheck is red between them) |
| 2 | Migration + `migrations.ts` + `schema.sql` hunk + ERD; then the §9 `updated-at-trigger` e2e-change as its own commit | migration check (§5) clean; `updated-at-trigger` e2e green |
| 3 | Backend: entity, SQL, mapper, repository, types, `closeLocked`, read service, presenter (+ specs) | backend unit green; AC 1–3 green |
| 4 | The §9 `shift.e2e-spec.ts` e2e-change as its own commit | `shift`, `shift-restock` e2e green |
| 5 | OpenAPI regenerate + commit | `openapi:check` green |
| 6 | Web API + mocks (P-5, incl. `close()` `openTabCount`) + route rule + stub pages for both routes + รายงาน link | AC 4 green; `shift-close` e2e green unchanged |
| 7 | History page | AC 5–8 green |
| 8 | Summary + review | AC 9–11 green |
| 9 | S③ links (P-6) | AC 12 green; `shift-close` e2e green unchanged |
| 10 | 390 / 1024 polish | AC 13 green |
| 11 | All §5 gates + §7 run proof + screenshots; design / ui.md sync per §9; handoff with *Callers affected* (`ShiftDetail` / `ShiftListItem` consumers: backend presenter / read service, `mocks/shift.ts` `close()`, `mocks/shift.test.ts`, `lib/api/shifts.ts:36`; `ShiftService` constructor + `shift.service.spec.ts`; `shift-restock.e2e-spec.ts` AC 11; the two locked e2e) | all recorded |

## Changelog
| Rev | Date | Change |
|---|---|---|
| 1 | 2026-12-13 | Initial draft (Cowork). Field (triage, in session): routes under รายงาน · store the open-tab count → DR-065 Approved A · history = closed shifts only · wire the S③ links. |
| 1 | 2026-12-13 | Dry Run: BR walk (3 Must, 12 Suggest) and BR-10 (1 blocker, 4 gaps, 9 notes) closed — AC 3 races a visit close, TX-2 count meaning, P-8 deploy order, `updated-at-trigger` change in Step 2, locked `:582` → Toast unchanged, mock `close()`, board copy (default 30 วัน, ตรวจทานกะนี้, dialog, reviewed card), stub pages, `PanelAlert` body. Awaiting Field: oversize, two e2e-changes, P-9. |
| 1 | 2026-12-13 | Field (in session): owner-accepted oversize · `shift.e2e-spec.ts:288-323` and `updated-at-trigger.e2e-spec.ts:213-257` e2e-changes approved · P-9 two rows. |
| 1 | 2026-12-13 | Ready — Field, in session ("Two rows, Ready"); Implementer Claude Code. |
