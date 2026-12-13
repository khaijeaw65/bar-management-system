# Shift close + reconciliation — UI

> Screens, states and actions for `docs/features/shift-cash-close/`. Requirements: [requirements.md](requirements.md) · Design: [design.md](design.md). Every row here is an AC source for the frontend brief.
> Written in the `/new-feature` UI stage (2026-12-10) after requirements + design were Confirmed (2026-12-09). The canvas follows this file; the handoff `docs/design/CD-19-handoff.md` is the record of the canvas.

| | |
|---|---|
| **Design** | CD-19 rev 4 — **approved · snapshot taken** · canvas https://claude.ai/artifact/1GCKTddv4CFdgBTY8hSQ5o · version `1796919596-3a14` |
| **Design system** | DS version `1791561405-c72e` (The Loft Bar Design System) · `docs/design-system.md` · web = HeroUI v3 |
| **Approved by** | Field, 2026-12-10 23:43 (in session, Cowork) on `1796918187-fcd0` after render check; snapshot taken 2026-12-11 from live `1796919596-3a14` (project/ files identical) |
| **Snapshot** | `design-source/CD-19/` — 30 files, SHA-256 below, taken at version `1796919596-3a14` |
| **Frontend brief(s)** | BRIEF-130 ✓ built (S③ — POS open + close stepper) · BRIEF-133 ✓ built (S④ — back-office history, closed summary, review) |
| **UI owner** | kj |
| **Open for Field** | none — canvas rev 4 approved (2026-12-10), PS1–PS8 answered, PG1–PG5 closed, S③ & S④ built |

## Overview

- **Goal:** at the end of a shift the manager sees the money by method, checks the transfers a staff member confirmed by hand, and closes the shift step by step (no step blocks); the owner reviews the locked summary later on a phone.
- **User + context:** Beam (manager, `shift:manage`) at 02:00 on the POS, one hand free, dim light · owner on a phone the next morning.
- **Surfaces:** POS web 1280 × 800 and 1024 × 768 (open + close flow, `/pos/shift`) · back-office responsive 1280 / 390 (history `/pos/reports/shifts` + closed summary & review `/pos/reports/shifts/[id]`, entered via `"ประวัติกะ"` on `/pos/reports`, BRIEF-133 P-2). Staff app: none (DR-009 — no new mobile endpoints).
- **Entry → exit:** POS rail › กะ (placed after `สต็อก`, visible with `shift:manage` and only when `GET /venue` `shiftCloseEnabled` is true — queried only for `shift:manage` holders and hidden while loading / failing, BRIEF-130 P-2) → เปิดกะ → ปิดกะ → back-office locked summary → owner ตรวจทาน. Exit: restock requests → purchasing ต้องสั่ง (CD-18) · staff checked out → `staff-schedule` *(R8 / CD-24 — not yet built)* · open tabs carry to the next shift.
- **Out of scope (requirements *Not handled*):** cash drawer (float, pay-in / pay-out, blind count) · alcohol cut-off (compliance-lock) · multi-branch · the settings toggle for `shift_close_enabled` (PG1).
- **Journeys:** J1 Beam closes the night shift: 2 hand-confirmed transfers (tick 1, leave 1), 2 open tabs carry over, 2 low-stock items sent *(staff check-out deferred — R8)* (E1–E4) · J2 the owner opens the closed shift on a phone, sees the "ยังไม่ตรวจ" flag, marks it reviewed (E1–E3).
- **Decided (Field, 2026-12-10, F1) — vertical stepper, steps never block.** Rail ✓ / ● / ⚠ with tap-back; one step per panel (① ยอดเงินกะนี้ · ② ตรวจโอนที่ยืนยันเอง · ③ ของใกล้หมด · ④ สรุป + ปิดกะ); footer ย้อนกลับ · ถัดไป, ปิดกะ only on ④; a skipped step shows ⚠ and ④ lists what is still open. Summary / history / review = back office (R1).

## Screens (boards)

| Board | Type | States |
|---|---|---|
| `overview` | OVERVIEW | goal, user, outcome, stepper, back office, status |
| `journey-1` | JOURNEY | ① money → ② tick T3 → ③ send checklist → ④ confirm dialog → POS "no shift" + Toast |
| `journey-2` | JOURNEY (390, back office) | history → closed summary with flag → ตรวจทาน sheet → reviewed |
| `open · POS` (+ ต่อ 2) | STATES | 1 ไม่มีกะเปิด · 2 เปิดกะ dialog · 3 กำลังเปิด · 4 `SHIFT_ALREADY_OPEN` · 5 เพิ่งปิดกะ (Toast) · 6 1024 · 7 390 (sheet) |
| `close · POS stepper` (+ ต่อ 2) | STATES | 1 ① ยอดเงินกะนี้ · 2 ② ticked · 3 ② tick failed · 4 ③ sent to ต้องสั่ง · 5 ④ สรุป + ปิดกะ · 6 ④ skipped ② ③ (⚠) · 7 all clear · 8 loading · 9 load error |
| `close (ต่อ)` (+ ต่อ 2, 3) | STATES | 10 ④ confirm dialog · 11 ④ ticked but not sent (dialog warns) · 12 ④ closing · 13 ④ close failed (alert in ④) · 14 ④ `NO_OPEN_SHIFT` (alert in ④, ปิดกะ disabled) · 15 no permission *(replaced by shared `Forbidden` — PG4)* · 16 1024 ② long Thai text · 17 1024 ④ · 18–20 1024 ① ③ ④ long Thai text |
| `closed · หลังร้าน` (+ ต่อ 2) | STATES | 1 summary (1 unchecked, not reviewed) · 2 review dialog · 3 reviewed · 4 history · 5 history empty · 6 history error |
| `phone · 390` | STATES | ① · ② · ④ · confirm sheet · closed summary (back office) · history (back office) |
| `flow` | FLOW MAP | POS open · POS close stepper · back office lanes, with endpoints |
| `Screen` | shared | the screen component every board mounts (`renderVals()` = sample data) |

## Screen × State matrix

| State | Open (POS) | Close stepper (POS) | Closed summary (back office) | History (back office) |
|---|---|---|---|---|
| default | ✓ ·1 | ✓ ·1 (①) · ·2 (②) · ·4 (③) · ·5 (④) | ✓ ·1 | ✓ ·4 |
| loading | shared close·8 | ✓ ·8 | `SummarySkeleton` | `HistorySkeleton` |
| empty | ✓ ·1 (no open shift) | ✓ ·7 (all clear, ④ all ✓) | n/a (a closed shift always has totals) | ✓ ·5 |
| error + retry | n/a | ✓ ·9 (`LoadError` + retry) | 404 → `SummaryNotFound` ("ไม่พบกะ", no retry) · open id → `OpenShiftNotice` ("กะนี้ยังเปิดอยู่" + `/pos/shift`) · 500 → `LoadError` + retry (BRIEF-133 AC 11) | ✓ ·6 (`LoadError` + retry) |
| validation | optional note `maxLength={500}` | n/a (no step blocks; skipped steps show ⚠ — ·6) | review note ≤ 500 inline (`"หมายเหตุยาวเกิน 500 ตัวอักษร"`, BRIEF-133 AC 10) | n/a |
| pending | ✓ ·3 | ✓ ·12 | review button spinner | n/a |
| success feedback | ✓ ·5 (just closed, Toast) | → open ·5 | ✓ ·3 + Toast | n/a |
| failure per reason | ✓ ·4 `SHIFT_ALREADY_OPEN` · network Toast | ✓ ·3 tick/untick failed · ③ stock load inline / send Toast · ✓ ·13 close failed · ✓ ·14 `NO_OPEN_SHIFT` | `SHIFT_NOT_CLOSED` → Toast (no frame, R2) · network Toast | ✓ ·6 |
| stale / conflict | ✓ ·4 | ✓ ·14 (closed from another device) | n/a | n/a |
| permission denied | shared `Forbidden` (PG4) | shared `Forbidden` (`RequirePermission.tsx`, PG4 — custom ·15 copy not built) | shared `Forbidden` (PG4) | shared `Forbidden` (PG4) |
| long Thai text | n/a | every step at 1024: ① ·18 · ② ·16 · ③ ·19 · ④ ·20 | names truncate (`title` tooltip) | names truncate (`title` tooltip) |
| smallest size | 1024 ✓ open·6 · 390 ✓ open·7 | 1024 ✓ ·16, ·17 · 390 ✓ phone·1–4 | 390 ✓ | 390 ✓ |

## Action table

API status: **built** (`BRIEF-117` S①, `BRIEF-128` S②, `BRIEF-133` S④; `staffStillIn[]` R8 deferred to `staff-schedule`). Permission for every row: `shift:manage` (P3), enforced client-side by `RequirePermission` (shared `Forbidden`, no request sent) and server-side (`403 FORBIDDEN`).

| Action | API (status) | Success → UI | Failure reason → UI | Idempotency |
|---|---|---|---|---|
| open shift | `POST /shifts` `{ note? }` (built S①) → `201 Shift` | → close stepper ① | `SHIFT_ALREADY_OPEN 409` → open·4 (who opened, elapsed time, `"ไปที่กะที่เปิดอยู่"`) · network/5xx → danger Toast `"เปิดกะไม่สำเร็จ ลองอีกครั้ง"`, dialog stays | second open → 409 (partial unique index, I-1) |
| load current shift | `GET /shifts/current` (built S①) → `200 CurrentShift` | close·1 | `NO_OPEN_SHIFT 409` → open·1 (no open shift) · network/5xx → close·9 (`LoadError` `"โหลดข้อมูลกะไม่สำเร็จ"` + retry) | n/a |
| tick a hand-confirmed transfer | `POST /shifts/current/payments/:paymentId/check` `{}` (built S①) → `200 HandConfirmedItem` | row ✓ + who / time; refetches current shift | `NO_OPEN_SHIFT 409` → close·14 (freezes snapshot & locks actions) · network/404/500 → close·3 (row reverts + danger Toast `"ติ๊กไม่สำเร็จ"`) | repeat tick keeps live tick (DR-059) |
| untick a hand-confirmed transfer | `DELETE /shifts/current/payments/:paymentId/check` (built S①, DR-059) → `200 HandConfirmedItem` (`checked: null`) | row unticked; refetches current shift | `NO_OPEN_SHIFT 409` → close·14 · network/404/500 → danger Toast | repeat-safe (200, soft delete + `audit_log`) |
| load low-stock list / search to add | `GET /inventory/items` (built S②, `shift:manage` allowed) — fetched once and filtered (`low`/`out` non-C + substring search ≤ 8) client-side (BRIEF-130 P-3) | checklist rows (start unticked, PS7) | network → inline error `"โหลดรายการสต็อกไม่สำเร็จ"` + `"ลองอีกครั้ง"`, rest of page works | n/a |
| send checklist | `POST /shifts/current/restock-checklist` `{ itemIds }` (built S②) → `200 { requested, alreadyRequested }` | Toast `"ส่ง <n> รายการไปหน้า ต้องสั่งแล้ว"` + item names; sent rows get `"ส่งแล้ว"` badge & lock for page load (BRIEF-130 P-9) | `NO_OPEN_SHIFT 409` → close·14 · network/404 → danger Toast `"ส่งไม่สำเร็จ ลองอีกครั้ง"`, ticks kept | repeat-safe by state; existing open requests returned in `alreadyRequested` (PS4) |
| close shift | `POST /shifts/current/close` (built S①, extended S④ `openTabCount`) → `200 ShiftDetail` *(staff check-out R8 deferred)* | invalidates current shift → POS open·5 + Toast `"ปิดกะแล้ว · กะ HH:mm"` / `"รวม ฿X · ยังไม่ตรวจ N"` | `NO_OPEN_SHIFT 409` → close·14 (`"กะนี้ถูกปิดแล้วจากอีกเครื่อง"` + link `"รายงาน › ประวัติกะ"` + `"ไปหน้าเปิดกะ"`) · network/5xx → close·13 danger Alert in ④ + `"ลองปิดอีกครั้ง"` (shift stays open) | second tap gets `NO_OPEN_SHIFT` → close·14 |
| shift history | `GET /shifts?from&to` (built S①, extended S④ `openTabCount`; 7 / 30 / 90 วัน, max 92; client filters `closedOnly`) | closed·4 (chips with counts, closed rows) or closed·5 (empty) | network/5xx → closed·6 (`LoadError` `"โหลดประวัติกะไม่สำเร็จ"` + retry) | n/a |
| closed summary | `GET /shifts/:id` (built S①, extended S④ `openTabCount`) → `200 ShiftDetail` | closed·1 (locked summary + carried-over count) | 404 → `SummaryNotFound` (`"ไม่พบกะ"`, link to history) · open shift id → `OpenShiftNotice` (`"กะนี้ยังเปิดอยู่"` + `/pos/shift`) · network/5xx → `LoadError` `"โหลดสรุปกะไม่สำเร็จ"` + retry | n/a |
| review | `POST /shifts/:id/review` `{ note? }` (built S①) → `200 Shift` | closed·3 + Toast `"ตรวจทานกะ <d เดือน> แล้ว"` | `SHIFT_NOT_CLOSED 409` → danger Toast `"ยังไม่ปิดกะนี้ ตรวจทานไม่ได้"` (no frame, R2) · network/5xx → danger Toast `"ตรวจทานไม่สำเร็จ ลองอีกครั้ง"` | first review wins; repeat = 200 no change (PS5) |

## Messages & strings

Key built copy (from CD-19 `Screen.dc.html` + BRIEF-130 / BRIEF-133 updates):

- Page & stepper: `"ปิดกะ · กะ HH:mm"` (or `"ปิดกะ"` in ·14) · `"กะ 18:00 · 9 ธ.ค. · เปิดโดย Beam"` · steps `"① ยอดเงินกะนี้"` · `"② ตรวจโอนที่ยืนยันเอง"` · `"③ ของใกล้หมด"` · `"④ สรุป + ปิดกะ"`.
- Open tabs (①): `"ยังมีบิลค้าง N โต๊ะ"` / `"ปิดกะได้ — บิลยกไปกะถัดไป ลูกค้าจ่ายแล้วนับเข้ากะที่รับเงิน"`.
- Money: `"โอน (ตรวจสลิปแล้ว)"` · `"โอน (ยืนยันเอง)"` · `"เงินสด (ยอดรวมเท่านั้น)"` · `"รวมทั้งกะ"`.
- Hand-confirmed row (②): table label · amount · confirmed by + time · Thai reason (`direct_transfer` → `"ลูกค้าโอนเข้าบัญชีร้านโดยตรง"`, `webhook_missing` → `"ระบบไม่ได้รับการยืนยัน"`, `other` → `"อื่นๆ"`) + payment `note` when present · toggle `"ตรวจแล้ว"` · helper `"ที่ไม่ติ๊กจะขึ้น ยังไม่ตรวจ ในสรุปของเจ้าของ — ปิดกะได้"`.
- Checklist (③): `"ติ๊กรายการที่ต้องสั่ง · ส่งเข้ารายการต้องสั่ง (n)"` · `"เพิ่มรายการ"` (inline search) · sent badge `"ส่งแล้ว"`.
- Staff check-out line (`"จะเช็กเอาท์ให้ตอนปิดกะ (เวลาที่ปิด)"`): *deferred — R8 ships with `staff-schedule`*.
- Close dialog (④): `"ปิดกะ HH:mm?"` · `"ปิดแล้วสรุปถูกล็อก แก้ไขไม่ได้"` · counts for unchecked transfers, open tabs, sent items (`"ส่งเข้ารายการต้องสั่งแล้ว N รายการ"`), or unsent ticks · buttons `"ยังไม่ปิด"` / `"ปิดกะ"`.
- Errors & alerts: `"มีกะเปิดอยู่แล้ว"` / `"กะ HH:mm เปิดโดย <name> · เปิดอยู่ <h> ชม. <m> นาที"` (`SHIFT_ALREADY_OPEN`) · `"ปิดกะไม่สำเร็จ — กะยังเปิดอยู่"` / `"ไม่มีข้อมูลถูกบันทึก ลองอีกครั้ง"` + `"ลองปิดอีกครั้ง"` (·13) · `"กะนี้ถูกปิดแล้วจากอีกเครื่อง"` / `"ยอดด้านล่างเป็นยอดก่อนปิด · สรุปอยู่ที่ รายงาน › ประวัติกะ"` (·14) · `"เปิดกะไม่สำเร็จ ลองอีกครั้ง"` · `"ติ๊กไม่สำเร็จ"` · `"ส่งไม่สำเร็จ ลองอีกครั้ง"` · `"โหลดรายการสต็อกไม่สำเร็จ"` · `"โหลดข้อมูลกะไม่สำเร็จ"` · `"โหลดประวัติกะไม่สำเร็จ"` · `"โหลดสรุปกะไม่สำเร็จ"` · `"ไม่พบกะ"` · `"กะนี้ยังเปิดอยู่"` · `"ยังไม่ปิดกะนี้ ตรวจทานไม่ได้"` · `"ตรวจทานไม่สำเร็จ ลองอีกครั้ง"`.
- Summary & history: `"ปิดโดย Beam 02:10"` · Badge `"รอตรวจทาน"` / `"ตรวจทานแล้ว"` · reviewed card `"ตรวจทานโดย <name> · <date time>"` + `"ล็อกแล้ว — ไม่มีปุ่มแก้ไข"` · `"ยังไม่ตรวจ"` (warning) / `"ตรวจแล้ว ต้น 01:05"`.

## Behaviour decisions

- A payment belongs to the shift whose window holds its `paid_at` (S4; contiguous window starts at the previous shift's close) — POS ① shows the live window `"HH:mm → ตอนนี้ HH:mm"`, while closed summary and history show `"openedAt → closedAt"` (`"18:00 → 02:10"`). `GET /shifts/current` refetches after tick/untick/send/close and on window focus; no polling (BRIEF-130 P-4).
- Totals shown on the close page are live; the closed summary is the snapshot (I-2) — after close no number changes and nobody can tick the unchecked rows (`check` exists only on `/shifts/current`).
- Open tabs and unticked transfers never block the close (R4, design *Decisions*); they are only counted in the confirm dialog (and open-tab count is snapshotted at close — DR-065).
- Cash is a total only — no counted / expected / difference anywhere (requirements *Not handled*).
- The checklist is separate from the close: `"ส่งเข้ารายการต้องสั่ง"` calls `restock-checklist` on its own; sent rows (`requested ∪ alreadyRequested`) stay ticked, disabled, and tagged `"ส่งแล้ว"` for the current page load (reload starts unsent — BRIEF-130 P-9); the confirm dialog warns when ticked items were not sent.
- Staff card & `out_via = 'shift_close'` are **not built yet** (R8 deferred to `staff-schedule`).
- **Intentional board drops (Field-approved — PG4, PG5):**
  - Shared `Forbidden` screen (`RequirePermission.tsx`) replaces CD-19's custom `close·15` denied frame (BRIEF-130 P-2, BRIEF-133 §8).
  - POS drops (`BRIEF-130 P-6` / AC 7 Rev 2): verified/cash payment counts, open tabs' staff & amount, `"กะล่าสุด …"` line on `open·1`, top-bar shift chip, `·14` closer/close-time line, ① sticky side panel, just-closed Toast `"ประวัติกะ"` sentence (kept dropped in BRIEF-133 P-6), and staff check-out elements (R8). Restored in BRIEF-133 P-6: `"ดูประวัติกะ"` link on `open·1` and `"รายงาน › ประวัติกะ"` link in `·14`.
  - Back-office closed summary drops (`BRIEF-133 P-9`): `"ผลตอนปิดกะ"` shows only 2 of 4 board rows — carried-over open-tab count (`openTabCount`, omitted when `null`, `"ไม่มีบิลค้าง"` when `0`) and `"สรุปถูกล็อกแล้ว"` (no carried-tab labels/amounts, restock row, or staff check-out row).
- **Standard questions:** history filters single-select with counts (`ทั้งหมด` stays), closed shifts only (`closedOnly`, BRIEF-133 P-3) · step ③ includes inline client-side search (`RestockSearch.tsx`) to add any active stock item; history/summary have no search · min sizes 1024 / 390 · names truncate with native `title` tooltips · icon-only buttons have `aria-label` · status never colour only (badge text + icon) · every value from the API except fixed copy.

## Spec questions for Field

All 8 answered by Field (2026-12-10) and implemented in S①–S④ (except **PS6** `staffStillIn[]`, deferred to `staff-schedule`).

| # | Question | Options | Recommended (drawn) | Board affected | Why / trade-off |
|---|---|---|---|---|---|
| PS1 | Requirements show "กะกลางคืน", but `shift` has no name / type column | a) time + business date, no label · b) add a name/type column · c) derive day/night from a cut-off | show "กะ 18:00 · 9 ธ.ค." (time + business date), no day / night label | close·*, closed·*, history | a derived label needs a cut-off rule nobody decided |
| PS2 | The hand-confirmed list needs table label, amount, who confirmed, when and the **reason**; P2 only says "hand-confirmed list" and the payments design stores "a reason" without naming a field | a) full item shape below · b) table + amount only | implemented (`shift.ts:42-59`): `{ paymentId, tableLabel, amount, confirmedByName: string \| null, confirmedAt, reason: string \| null, note: string \| null, checked: { byName, at, note } \| null }` in `GET /shifts/current` and `GET /shifts/:id` | close·1–2, closed·1, journey-1 | the owner cannot judge a transfer without the reason |
| PS3 | P2 has `check` but no un-check; a mis-tick is permanent | a) add `DELETE …/check` while open · b) tick is final (checkbox locks) | add `DELETE /shifts/current/payments/:paymentId/check` while the shift is open (built S①, DR-059) | close·2, journey-1 E1 | a real tick is a statement about money; a mis-tick that cannot be undone defeats the review |
| PS4 | Checklist reads items from stock (`GET /inventory/items?status=low`, `inventory:*` permission?) and `requestRestock` for an item that already has an open request | a) shift:manage includes stock view; duplicates ignored · b) separate permission; duplicates allowed | `shift:manage` users read `GET /inventory/items` (cost fields omitted); `requestRestock` ignores items with an open request and returns them as `alreadyRequested` (built S②) | close·1–2, journey-1 E2 | otherwise a second close creates duplicates on the reorder list |
| PS5 | Bodies not in P2: `POST /shifts` (open) and `POST /shifts/:id/review` | a) `{ note? }` on open and review · b) no body | open `{ note? }` · check `{ note? }` · review `{ note? }` (1–500 chars); first review wins (`200 Shift`), repeat = no change (built S①) | open·2, closed·2, journey-2 E2 | one optional field each; no new column |
| PS6 | The "staff still checked in" list (R8) is not in `GET /shifts/current` | a) `staffStillIn[]` in `GET /shifts/current` · b) client calls staff-schedule · c) no card | add `staffStillIn[]` (name, checked-in time) when staff-schedule is on, omitted otherwise — *(deferred to `staff-schedule`)* | close·1, journey-1 | the card needs it before close; the close itself already handles the check-out |
| PS7 | Are the pre-filled low-stock rows ticked or unticked at first? | a) unticked · b) pre-ticked | unticked — a tick is a person saying "order this" (built S③) | close·1 | pre-ticked rows would create a request for everything on the list every night |
| PS8 | Who sees the closed summary and how — requirements say "owner sees it on the phone"; no push in the design | a) back-office page on phone, no push · b) push at close | the back-office page on a phone (`รายงาน › ประวัติกะ`), no push at close (built S④) | journey-2, phone·390 | a push is a new notification type (notifications feature) — later |

**Answered (Field, in session, 2026-12-10):** PS1–PS8 = a (as recommended) · summary / history / review → back office, POS keeps open + close · `SHIFT_NOT_CLOSED` frame dropped. Contract lines: `design.md` › Contract additions.

## Design gaps (UI only — Field decides: draw now / brief reuses a pattern / later)

| # | Gap | Recommended / Decision |
|---|---|---|
| PG1 | Venue with `shift_close_enabled` off: no rail item; the settings toggle that turns it on | **Built (BRIEF-130 P-1, P-2):** rail item hidden when `GET /venue` `shiftCloseEnabled` is false; settings toggle remains deferred to back-office settings (CD-13 family) |
| PG2 | A shift that spans midnight shows two dates (opened 18:00 on the 9th, closed 02:10 on the 10th) | **Built (BRIEF-130, BRIEF-133):** business date in title, real times (`18:00 → 02:10`) in sub-line |
| PG3 | "บิลค้างยกไป" — after the next shift opens, where the owner sees what carried | **Decided & built (DR-065, BRIEF-133):** the next shift's open tabs show on POS tables; the closed summary shows the count only — stored at close as `shift.open_tab_count` |
| PG4 | `close·15` draws a shift-specific permission-denied screen (`"ต้องใช้สิทธิ์ จัดการกะ (shift:manage)"`) | **Decided (Field, 2026-12-13, BRIEF-130 P-2, BRIEF-133 §8) & built:** use the shared `Forbidden` screen (`RequirePermission.tsx`); no shift-specific copy |
| PG5 | Several CD-19 board elements have no backing API field or belong to R8 (`staff-schedule`) | **Decided (Field, 2026-12-13, BRIEF-130 P-6, BRIEF-133 P-6, P-9) & built:** dropped per *Behaviour decisions* (POS counts/chip/closer line/Toast link, closed summary keeps only `openTabCount` + `"สรุปถูกล็อกแล้ว"`; `"ดูประวัติกะ"` & `"รายงาน › ประวัติกะ"` links wired in BRIEF-133) |

## Design input (what goes into Claude Design)

The Flow table in `requirements.md` (steps 1–6) plus the screens above. Sample data: Beam, ต้น, แนน; tables T3, T4, T7, T9; items Jim Beam, Bulleit Bourbon, Aperol; amounts in the strings section. Never the DB schema.

## Design source snapshot

Taken 2026-12-11 from the approved canvas (artifact `021f21b5-8ca2-4abc-b5fc-ca4d6bd101da`, version `1796919596-3a14`, DS `1791561405-c72e`, Claude Design, cd-template §6). Boards were read as text and never opened as HTML. Field approved version `1796918187-fcd0` (2026-12-10 23:43); the live version had moved only by a canvas-type update, and every `project/` file SHA-256 equals the approved version's (checked 2026-12-11 03:15). The `.dc.html` boards + `canvas.json` are byte copies of the artifact files (SHA-256 equal to the artifact's `list_files`). The DS bundle, fonts and tokens are byte-identical to the CD-18 snapshot. The Lucide UMD blob is the same 357796-byte file as CD-18's (SHA-256 `3411692820cb…2210e`), stored under this canvas's blob id.

| File | Bytes | SHA-256 |
|---|---|---|
| `blobs/f4d8f02eb3ebd166606c87e00cdc64b0.js` | 357796 | `3411692820cb8d47543f69496aa25fd603a358f4498046f41c508a5a3342210e` |
| `project/Close.dc.html` | 4678 | `17f51f07232cd68c04a4fe610062b1724fcd150e1a25805c0854d1870c006ab1` |
| `project/Close2.dc.html` | 4192 | `1784ecd0e487e6a2e7cdea6b179b6459eff8797be63a3c51f2f426f5f6a8f504` |
| `project/CloseMore.dc.html` | 4868 | `8190ee2456e470ab85384ee35afebd27557086a1b2b41e22d5ade8bc2f631d55` |
| `project/CloseMore2.dc.html` | 5332 | `6e80c4f920e71be6622314df385a2b1962342285cf7cf20dc6953a1fbd3bc48a` |
| `project/Closed.dc.html` | 4741 | `1f788997c4514a027ec6e4fbcd9c1ee317a9c0d5152057c1c9efbd47fdf18c2b` |
| `project/Closed2.dc.html` | 2551 | `ccd17833f1c49ce0a207694560788317d4c9ec7f0d7934a8b33af01cdf5ae750` |
| `project/Flow.dc.html` | 6788 | `550f8390d0cd342589fe0b0a5798178cde545c57a21bd7ca0587f031a5287aaf` |
| `project/Journey1.dc.html` | 6232 | `f67a64477e1f016c0cd43e040149c2c2808daa2cc5302bb3dc6b39cd5d53b8f6` |
| `project/Journey2.dc.html` | 5219 | `662ff6fc6238d0e071fd1584bf04efa312071664a87a7d655d1c601ca1722b6e` |
| `project/Open.dc.html` | 4603 | `301961fad2cba43f01b5fdcc747e601f6ba1db2fcf3dffd427b5a41abd7fdf11` |
| `project/Open2.dc.html` | 2889 | `7cec19bb907204450e3470af1be9e5dd741581ceb537970cc2f34b1a7b3f0a40` |
| `project/Overview.dc.html` | 7200 | `2745a7d210d4024a3e35b42d8a86ebb0d1571bbe46e35f0424df85bcf19c649f` |
| `project/Phone.dc.html` | 5128 | `4c3ec4fe3fc941db5872946ecb7dd0f4f07340498e99dd89dc2798717480b0e7` |
| `project/Screen.dc.html` | 67241 | `166035089fc757770bbc3d31b28aaeebb6361e71374acb3651b1dad9944ecbfc` |
| `project/canvas.json` | 4379 | `f2c328213e99248b5a0ce773430de1fb8df6c8c3b38df8b6f95de6255b8c3bb5` |
| `project/ds/theloftbardesignsystem_99bbff/_ds_bundle.js` | 334785 | `8dabe62f5f9313829b05ac90564785a94d08e508abbe7b33727de87ec5d83aad` |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Bold.ttf` | 47480 | `0be544f347b3ab6382bdc2b555a783727a4858a3dc140670406924670967d916` |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-Regular.ttf` | 47484 | `9acb585d8662ca4ed1b1cf5889dfa1393f8555103b3986e1ea1e3af4faef70bd` |
| `project/ds/theloftbardesignsystem_99bbff/assets/fonts/NotoSansThai-SemiBold.ttf` | 47552 | `2e0c06600ac07f9e22c9d360d3e3b37651af9aff9d2dd4b418ba9fd6856c51ea` |
| `project/ds/theloftbardesignsystem_99bbff/styles.css` | 311 | `7866bbdf568cd66d45e96b2489b917076ee3e7ab42478f8ef7ef2d1b34f9bc1c` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/base.css` | 852 | `b0dca6d6222bca9864348d20f2d0522d9a428b6b9100d3bba4f434f5d2d917a6` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/colors.css` | 6613 | `99c03da4fee89686b67b4e1ea9a9895d1fa9ab5fdfff6ddb50eb1b4a484be8cf` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/elevation.css` | 1567 | `49d239c658fe4bec8642074191d22011eef872bcefd79f9e8df08120f0f1931e` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/fonts.css` | 691 | `8ab8369728a9af235c3998a3cad388d0c348d802f7e4a9a999cb95e48ce2b30d` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/heroui.css` | 1555 | `7a259174df15534fdab234363690592a165b829732d1724487cd1df4240989cb` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/motion.css` | 415 | `f722b6aff937e6950b8ba19ae2917327f202e3c1b9ebddfbbfde602c1d76b40e` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/radius.css` | 225 | `8a8fa95063c7b34da5520acae8c002430eb799e0b8c913c66a7af97bfb49ee85` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/spacing.css` | 445 | `636c636975a82e319862efceb54e5822da01937eabec0f0b5a1292169b002c52` |
| `project/ds/theloftbardesignsystem_99bbff/tokens/typography.css` | 1727 | `9645fa74a5f12cbea4cfaa7613810ebe4f79db1c5a7b2d93eb5198eb52ec69e2` |

**Dependency closure.** Boards reference only `./support.js` (editor runtime, not a file) · `ds/theloftbardesignsystem_99bbff/styles.css` (+ `tokens/*.css`, fonts) · the Lucide UMD blob · each other (`Screen` is imported by every board). All present above.

**Repo drift.** Same DS bytes as the CD-18 / stock snapshots, so the 2026-12-09 `app/frontend/src/app/globals.css` comparison in `docs/features/stock/ui.md` (D1, D2) applies unchanged.
