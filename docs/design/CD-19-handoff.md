---
id: CD-19
title: Shift close + reconciliation — open shift · close page · locked summary · history · owner review
revision: 4
status: approved   # Field approved 2026-12-10 23:43 (in session, Cowork) on 1796918187-fcd0 after render check · snapshot taken 2026-12-11 at 1796919596-3a14 (30 files; project/ files identical to approved)
approved_by: Field
approved_on: 2026-12-10
canvas: https://claude.ai/artifact/1GCKTddv4CFdgBTY8hSQ5o
canvas_version: 1796919596-3a14
ds_version: 1791561405-c72e
source: docs/features/shift-cash-close/design-source/CD-19/   # created at approval
surfaces: [web-pos, web-backoffice]
sizes: [1280x800, 1024x768, 390x844]
brief: none yet (sliced at /new-feature stage 4)
drs: [DR-031]
depends_on: [CD-16, CD-17, CD-18]
supersedes: nothing
---

# CD-19 — ปิดกะ + กระทบยอด

Built on The Loft Bar Design System (real DS components; dark/light Theme tweak). **Do not port canvas markup** — HeroUI v3 + tokens. Sample data only. Template `cd-template.md` v2. The behaviour contract is `docs/features/shift-cash-close/design.md` (P1–P2); the screen / state / action tables briefs cite are in `docs/features/shift-cash-close/ui.md`. This file is the canvas record.

## 0. Review items
| # | Item | Drawn (Field to confirm) |
|---|---|---|
| R1 | Close = vertical stepper (4 steps, rail ✓ / ● / ⚠, one step per panel, footer ย้อนกลับ · ถัดไป, ปิดกะ only on ④) — nothing gates the next step (F1) | Field rev 2 |
| R2 | Ticking a hand-confirmed transfer saves at once; unticked ones do not block close and show "ยังไม่ตรวจ" in the owner summary; no ticking after close | Accept |
| R3 | Low-stock checklist has its own "ส่งเข้ารายการต้องสั่ง" button; the confirm dialog warns about ticked-but-unsent items | Accept |
| R4 | POS = open + close only; summary · history · review live in the back office (รายงาน › ประวัติกะ) | Field (spec answer R1) |
PS1–PS8 answered (Field, 2026-12-10, all a) · `SHIFT_NOT_CLOSED` frame dropped (R2). Design gaps PG1–PG3: `ui.md` (end of file).

## 1. Overview
- **Goal:** close the night step by step (no step blocks) — money by method, hand-confirmed transfers checked, low stock sent to ต้องสั่ง — and lock a summary the owner reviews next morning.
- **User + context:** Beam (manager, `shift:manage`) at 02:00 on the POS · owner on a phone the next morning.
- **Entry → exit:** POS rail › กะ → เปิดกะ → ปิดกะ (① ยอดเงิน → ② ตรวจโอน → ③ ของใกล้หมด → ④ สรุป + ปิดกะ) → POS back to "no shift" + Toast → owner opens รายงาน › ประวัติกะ (back office, phone) → ตรวจทาน. Exit: restock requests → CD-18 ต้องสั่ง · staff check-out → CD-24 · open tabs carry over.
- **Out of scope:** cash drawer, alcohol cut-off, multi-branch, the settings toggle `shift_close_enabled` (PG1).
- **Journeys:** J1 close (E1–E4) · J2 owner review on phone (E1–E3).

## 2. Boards
| Board | Type | States |
|---|---|---|
| `overview` | OVERVIEW | goal, user, outcome, stepper, back office, status |
| `journey-1` | JOURNEY | ① money → ② tick T3 → ③ send to ต้องสั่ง → ④ confirm → POS "no shift" + Toast |
| `journey-2` | JOURNEY (390, back office) | history → summary → review sheet → reviewed |
| `open · POS` (+ ต่อ 2) | STATES | 1 none · 2 dialog · 3 opening · 4 SHIFT_ALREADY_OPEN · 5 just closed (Toast) · 6 1024 · 7 390 |
| `close · POS stepper` (+ ต่อ 2) | STATES | 1 ① money · 2 ② ticked · 3 ② tick failed · 4 ③ sent · 5 ④ summary · 6 ④ skipped ② ③ (⚠ ⚠) · 7 all clear · 8 loading · 9 error |
| `close (ต่อ)` (+ ต่อ 2, 3) | STATES | 10 ④ confirm · 11 ④ unsent warning · 12 ④ closing · 13 ④ close failed (alert in the ④ panel) · 14 ④ NO_OPEN_SHIFT (alert in the ④ panel, ปิดกะ disabled) · 15 no permission · 16 1024 ② long text · 17 1024 ④ · 18 1024 ① long · 19 1024 ③ long · 20 1024 ④ long |
| `closed · หลังร้าน` (+ ต่อ 2) | STATES | 1 summary · 2 review dialog · 3 reviewed · 4 history · 5 history empty · 6 history error |
| `phone · 390` | STATES | ① · ② · ④ · confirm sheet · summary (back office) · history (back office) |
| `flow` | FLOW MAP | POS open · POS close stepper · back office lanes |
| `Screen` | shared | screen component every board mounts |

## 3. State coverage
Live copy: `ui.md` → *Screen × State matrix*. Not drawn (decided in ui.md): the `shift_close_enabled` off state (PG1 — rail item simply absent) · midnight-spanning date display (PG2) · carried-tab visibility after close (PG3).

## 4. Action table
Live copy: `ui.md` → *Action table* (aligned to design.md P2: `POST /shifts`, `GET /shifts/current`, `…/payments/:id/check`, `…/restock-checklist`, `…/close`, `POST /shifts/:id/review`, `GET /shifts`, `GET /shifts/:id`; permission `shift:manage`).

## 5. e2e script
- **J1:** E1 tick T3 → "ตรวจแล้ว", unchecked count 2 → 1 · E2 select Jim Beam + Bulleit, send → toast, button "ส่งแล้ว 2 รายการ" · E3 ปิดกะ → dialog warns ยังไม่ตรวจ 1 + บิลค้าง 2 → confirm · E4 locked summary: total ฿20,200.00, ยังไม่ตรวจ 1, hand-off list (2 tabs, 2 restock items, 2 staff checked out).
- **J2 (390):** E1 open 9 ธ.ค. from history → shows ยังไม่ตรวจ 1 · E2 ตรวจทาน → sheet with optional note · E3 reviewed badge, no edit controls.

## 6. Strings & sample data
All in `Screen.dc.html` `renderVals()` (money tiles, manual transfers, tabs, stock, staff, history rows, toasts). Totals: โอนตรวจแล้ว ฿18,400.00 · โอนยืนยันเอง ฿1,200.00 · เงินสด ฿600.00 · รวม ฿20,200.00.

## 7. Layout & tokens
POS shell (rail 88 + header 56). Close = step rail 260 (220 at 1024) + one step panel; footer fixed bottom-right inside the panel; no scroll at 1280×800; ④ two columns from 1000 px · phone = horizontal 4-step strip + panel + bottom bar (ย้อนกลับ · ถัดไป / ปิดกะ). Back office summary / history: long read-only page, rail value รายงาน, header sub-label หลังร้าน (desk + phone), no shift chip. Rail steps are buttons (`aria-current="step"`, focus ring). Loading = rail skeleton + one panel skeleton. Dialogs 520 desk / bottom sheet phone. Tokens only.

## 8. Components → platform
Alert · Badge(dot) · Checkbox · Tag(count) · SegmentedControl · SearchField · StatTile · Toast · Input · Avatar · PosRail → HeroUI v3 equivalents (StatTile = DS custom). Dialogs / bottom sheets drawn from tokens (DS gap). **Toast without an action passes `action` null.**

## 9. Behaviour rules
- Payments belong to a shift by time (`opened_at ≤ completed_at < closed_at`); cash is a total only. I-1 one open shift · I-2 a closed summary never changes.
- Close is allowed with open tabs and unticked transfers. Open tabs carry to the next shift; a later payment counts in the shift that receives it.
- Close checks out staff still in (`out_via='shift_close'`) when staff-schedule is on.
- Steps never block: a skipped step shows ⚠ in the rail; ④ lists what is still open (ยังไม่ตรวจ n รายการ · ของใกล้หมดยังไม่ได้ส่ง · บิลค้าง) with a link back to the step.
- Errors: `SHIFT_ALREADY_OPEN` 409 · `NO_OPEN_SHIFT` 409 · `SHIFT_NOT_CLOSED` 409 (API only, no frame — R2) · `VALIDATION_ERROR` 400.
- **Standard questions:** filters single-select with counts · min sizes 1024 / 390 · names truncate, full text in tooltips/inputs · icon-only buttons have `aria-label` · status never colour only.

## 10. Revisions
| Rev | Date | Change | Authority |
|---|---|---|---|
| 1 | 2026-12-10 | Canvas built (9 boards + shared Screen) · in review | design.md P1–P2; requirements.md Confirmed 2026-12-09 |
| 4 | 2026-12-10 | Cowork render check: F3 the `{{isClose}}` wrapper `<div>` closed (142 `<div>` / 142 `</div>`, every sc-if block balanced) — back-office denied / open dialogs, closed summary, phone, journey-2 now render | Field, in session, 2026-12-10 21:30 (Cowork render check) |
| 3 | 2026-12-10 | Field round 2: every open Should fix (skeleton, step buttons, ④ alerts, long text on every step, back-office header, dead branch) + D2 denied copy · reviewer Must fix | Field, in session, 2026-12-10 18:59; board-convention.md (D2) |
| 2 | 2026-12-10 | Field review: F1 close flow → vertical stepper (all states placed in a step, new ④ summary / skipped / just-closed frames) · F2 summary / history unchanged · R1 summary · history · review → back office (รายงาน › ประวัติกะ) · R2 `SHIFT_NOT_CLOSED` frame dropped · reviewer Must fix | Field, in session, 2026-12-10; design.md › Contract additions |

## 11. Source snapshot
Taken 2026-12-11 at canvas version `1796919596-3a14` (approved as `1796918187-fcd0`, project/ files identical): `docs/features/shift-cash-close/design-source/CD-19/` (30 files). SHA-256 inventory + drift note in `docs/features/shift-cash-close/ui.md`.

## 12. Review result (2026-12-10)
**Rev 2 (Field review round) — fresh subagent reviewer (sonnet, medium), from source, not rendered.**
**Rev 3 (Field review round 2, 18:59) — fresh reviewer (sonnet, medium), from source.** Verdict PASS WITH FIXES — S1–S6 + D2 applied; 1 Must fix (phone back-office header had no หลังร้าน sub-label) fixed. Also done from its Should fix: focus ring on step buttons, dead noShift page + `RV` removed, page-head badge hidden while loading / error, skeleton rail width follows the real rail, ④ hint hidden on NO_OPEN_SHIFT. Still to verify on render: ④ at 1280 with the panel alert (≈ 19 px spare).
- Should fix (rev 2) → rev 3: ✅ loading skeleton fits 800 · ✅ rail steps as buttons + aria-current · ✅ NO_OPEN_SHIFT + close-failed alert inside ④ · ✅ long text on ① ② ③ ④ · ✅ back-office header · ✅ dead reviewErr branch removed · ✅ D2 denied copy "ต้องใช้สิทธิ์ จัดการกะ (shift:manage)".
- Verdict: PASS WITH FIXES — F1, F2, R1, R2 applied; data consistent across states (skipped ⚠ ② ③, confirm ⚠ ② only, clean all ✓); no step overflows at 1280×800 (tallest ≈ 400 / 510 px). Must fix: ④ at 1024 clipped → two columns from 1000 px (fixed) · ui.md board table / matrix stale (fixed in ui.md) · permission name `shift:manage` in the denied copy — **kept**: every CD's denied state names the permission the owner grants (same pattern in CD-16–CD-24); Field to decide if it should be plain Thai everywhere.
- Open Should fix (not done): loading skeleton still the rev-1 card stack (clips at 800) · rail steps as buttons with aria-current · NO_OPEN_SHIFT is a full-page state, close-failed alert sits above the stepper · long text drawn only on ② · back-office frames reuse the POS shell header · dead `reviewErr` branch in renderVals.
- Rev 1 history: 2 passes PASS WITH FIXES, all Must fix fixed; Q-A (surface) and Q-B (SHIFT_NOT_CLOSED) answered by Field as R1 / R2.

## 13. Field review (2026-12-10) — changes for rev 2

| # | Change | Boards | Source |
|---|---|---|---|
| F1 ✅ | **Close flow = vertical stepper, not one long screen.** Left rail: steps with status (✓ done · ● current · ⚠ has open items), tap to go back to a done step. Right panel: one step at a time, no scroll at 1280×800. Steps: ① ยอดเงินกะนี้ (money by method; open-tab warning shown in the rail) · ② ตรวจโอนที่ยืนยันเอง · ③ ของใกล้หมด (checklist) · ④ สรุป + ปิดกะ. Footer buttons fixed bottom-right (ย้อนกลับ · ถัดไป → ; ปิดกะ only on ④). Steps never block: a skipped step shows ⚠ and ④ lists "ยังไม่ตรวจ n รายการ". Keep every existing state (loading, error, tick failed, confirm, unsent warning, closing, close failed, NO_OPEN_SHIFT, no permission, 1024 long text) — place each inside its step. | `close · 1280`, `close (ต่อ)`, journey-1, flow | Field, in session, 2026-12-10 |
| F2 ✅ | **Closed summary / history stay a long read-only page** (back office, phone-friendly) — no change. | `closed · *`, `phone · 390` | Field, in session, 2026-12-10 |
| F3 ✅ | **MUST — back office, denied and open dialogs render empty.** In `Screen.dc.html` the `{{isClose}}` block opens a wrapper `<div>` and never closes it (62 `<div>` / 61 `</div>`), so every block after it (`isSummary`, `isHistory`, `isDenied`, `hasOpenDlg`, `hasReview`) is nested inside `isClose` and never shows. Blank on render: open · 2–3 (dialog / opening), open (ต่อ 2) · 7 (390 sheet), close (ต่อ) (ต่อ 2) · 15 (denied), closed · 1–5, closed (ต่อ 2) · 6, phone · 5–6, journey-2 · 1–4. Fix: add one `</div>` right before the `</sc-if>` that ends `isClose` (just before `<sc-if value="{{isSummary}}"`). Checked on a scratch copy: closed · 1–5 and open · 2–3 / 7 come back. Reviewers read source only, the earlier render check covered ④ only. | `Screen.dc.html`, every board above | Cowork render check, 2026-12-10 21:30 |
