---
id: CD-21
title: Reservations — POS bookings · deposit · arrive · checkout
revision: 6
status: approved   # Field approved 2026-12-10 23:43 (in session, Cowork) on 1796918245-0493 after render check · snapshot taken 2026-12-11 at 1796921559-bcfd (41 files; project/ files identical to approved)
approved_by: Field
canvas: https://claude.ai/artifact/XwyBy6eRDTqJSo6jKq7rK8   # shared canvas CD-20 / CD-21
canvas_version: 1796921559-bcfd
ds_version: 1791561405-c72e
source: docs/features/events-reservations/design-source/CD-20/   # created at approval
surfaces: [web-pos]
sizes: [1280x800, 1024x768, 390x844]
drs: [DR-031, DR-034, DR-039, DR-040, DR-041]
---

# CD-21 — Reservations — POS bookings · deposit · arrive · checkout

One canvas holds CD-20 and CD-21 (boards are prefixed). Built on The Loft Bar Design System; **do not port canvas markup** — HeroUI v3 + tokens. Behaviour contract: `docs/features/events-reservations/design.md` (P1–P4 rev 2). Screens / states / actions: `docs/features/events-reservations/ui.md`.

## 0. Review items (stickies, orange)
R1 public page = one-page venue site (cover · events with posters · gallery · booking · contact · 20+), no promotions / drink menu, requests only · R2 deposit defaults (web ฿100 × head, staff ฿0), QR / slip / record, applied at checkout; cashier records any remainder refund · R3 POS warnings live on the row + table tile, top-bar counter → drawer, one Toast at a time, no auto-release · R4 whole bar: month navigation ≤ 6 months; confirm only after overlapping bookings are cancelled / moved; refund / forfeit = `event:manage`.

## 1. Boards
CD-21/journey-1 · journey-4 (F8 overlap 2 → 1 → 0) · journey-5 (F5 + F6: 3 warnings at once → drawer → extend) · bookings (+2–6: warnings, drawer, extend menu, floor tiles, requests, deposit, cancel, whole bar + overlaps, 1024) · checkout · pos · 390 · flow · Screen (shared).

## 2. State coverage
`ui.md` → *Screen × State matrix*. Not drawn: PG1–PG4.

## 3. Action table
`ui.md` → *Action table* (rev 2: `BOT_CHECK_FAILED` 403 shared · `RATE_LIMITED` 429 + Retry-After · `RESERVATION_CONFLICT` 409 + `overlapping[]` on whole-bar confirm · `RESERVATION_NOT_OPEN` 409 drawn on the public form) lists every P2 error (`RESERVATION_NOT_OPEN` is listed but not drawn as a frame — see review): `RESERVATION_CONFLICT`, `RESERVATION_NOT_OPEN`, `DEPOSIT_ALREADY_APPLIED`, `SLIP_ALREADY_USED` (409) · `BOT_CHECK_FAILED` 403, `VALIDATION_ERROR` (400) · rate limit (PS3).

## 4. e2e script
- **J1:** E1 filter รอยืนยัน → ยืนยัน คุณบี (6 คน, วันนี้ 20:00) · E2 โต๊ะ 2 + 3, deposit ฿600.00 → confirmed · E3 QR copied to chat → slip verified → badge paid · E4 warning "อีก 5 นาที" → ลูกค้ามาแล้ว → checkout: ฿2,450.00 − ฿600.00 = ฿1,850.00.
- **Refund case:** bill ฿480.00, deposit ฿600.00 → refund ฿120.00 recorded with method + note.

## 5. Layout & components
Public: own header (no rail), one-page site in a 1080 column (hero 380 / 320, event cards with 4:5 poster or category-colour fallback, gallery grid / swipe row, contact card + hours card, footer) · forms 720 column; whole-bar calendar with ‹ › month nav + weekday header on desk and 390 · POS: rail การจอง → sub-tabs [การจอง] [อีเวนต์] [ตรวจตั๋ว]; venue profile under ตั้งค่า · bookings table: warned rows first with an inset edge + icon + word badge; action column = [ลูกค้ามาแล้ว] [ขยายเวลา ▾] [⋯]; phone = cards with the same group · top-bar Button "การจอง n" → right drawer 440 (bottom sheet on 390) · floor tiles carry the booking line + warning badge · dialogs 520 / 640, bottom sheet on phone · QR placeholder grid in QR tokens · Alert, Badge, Tag(count), SegmentedControl, Select, Switch, Input, Checkbox, StatTile, Toast (action null) → HeroUI v3.

## 6. Review result
**Rev 4 (Field render check, 20:30) — fresh reviewer (sonnet, medium) on RENDERED frames (screenshots; icons do not draw in the check viewer and the design-system script was a local copy, so icon-only buttons look empty). Verdict PASS, no Must fix.** ✅ F11 root cause: one missing `% v` in the shared warning-badge helper left the literal `{{%s.wl}}` in 4 places (row · drawer card · floor tile · phone) → badge text "อีก 5 นาที" / "เลยเวลาปล่อย" now renders on bookings · 1–2, ต่อ 2 · 6–7, drawer, journey-5, pos 390 · 1–4 / 8 · ✅ F12 hero tagline "บาร์เคาน์เตอร์เล็ก ๆ ในซอยอารีย์ · ดนตรีสดคืนพฤหัสถึงเสาร์"; public about drops "ฝากขวดได้" too; the ม.32 hint sits under คำโปรย and เกี่ยวกับร้าน (CMS venue 1280 + 1024) · ✅ F13 toasts moved to bottom-right on desk / bottom full-width on phone — never over "จองโต๊ะ". Grep of all 5 Screen.dc.html for `{{%` / `%s`: none. Not rendered by the reviewer (source grep only): public 390 / ต่อ 2–3, bookings ต่อ 3–7, CMS boards 1 and 3.
- Open Should fix (not changed, not in F11–F13): bookings ต่อ 2 · 6 / journey-5 · 4 toast sits on the table card's bottom border (≈ 20 px) · pos 390 · 10 button "ยืนยันเหมาร้าน (เหลือ 2 รายการ)" label clipped at the sheet edge · CMS ต่อ 2 · 10 last card ≈ 6 px from the frame bottom.
**Rev 3 (Field review round 2, 18:59) — fresh reviewer (sonnet, medium), from source.** Verdict PASS WITH FIXES — S1–S3 + D1 applied; D2 missed one line. 2 Must fix fixed: cancel-dialog staff note now "ต้องใช้สิทธิ์ จัดการอีเวนต์ (event:manage)" · ปฏิเสธ also disabled on `not_pending`. Also done: not_pending copy says "กด ยกเลิก", row-menu clock 19:55, phone ⋯ menu anchored to its button, category hint shortened, F8 money fields stacked on phone, event filter count.
- Should fix (rev 2) → rev 3: ✅ 1024 frames — public one-page + whole-bar form (public·13–14), CMS events / ticketed editor / venue (cms·16–18) · ✅ 390 — category dialog (cms·20), F8 overlap dialog (pos390·10), extend menu (pos390·8) · ✅ ⋯ menu open (bookings·32, pos390·9) · ✅ D1 `RESERVATION_NOT_OPEN` copy per reason — beyond_horizon (public·8, public390·4) · not_pending (bookings·33) · ✅ D2 denied copy (Thai name + small code).
**Rev 2 (Field review round, 2026-12-10) — fresh subagent reviewer (sonnet, medium), from source, not rendered.**
- Verdict: PASS WITH FIXES — F1–F10 all applied; copy matches design.md (RATE_LIMITED "ส่งคำขอบ่อยเกินไป", shared BOT_CHECK_FAILED, PS6 overlap list). 6 Must fix, all fixed once: phone one-page frame height (3000) and desk / private heights · ticketed-editor sample moved off the whole-bar night (ศ. 18 ธ.ค.) + early-bird date in the future · filter counts computed from rows · top-bar counter stays on every frame after 19:55 (early frames use earlier clocks) · public conflict copy "วันที่เลือกร้านปิดรับลูกค้าทั่วไป". Also done: 1024 column widths, phone counter aria-label, ticket stock 8 (holds counted), venue / phone-bookings frame heights.
- Open Should fix (not done): 1024 frames for the public site and CMS (editor, venue) · category dialog, F8 dialog, extend menu at 390 · ⋯ menu (แก้ไข · ยกเลิก) open state · `RESERVATION_NOT_OPEN` meaning on the public form (booking horizon) vs POS (already confirmed / declined) — one code, two cases; ui.md action table lists both.
- Rev 1 history: 2 passes PASS WITH FIXES, all Must fix fixed (one booking in J1, owner-only actions, conflict date, POS 390 row).

## 7. Spec questions / gaps
PS1–PS9 answered (Field, 2026-12-10); PG1–PG4 in `ui.md` (end of file).

## 8. Revisions
| Rev | Date | Change | Authority |
|---|---|---|---|
| 1 | 2026-12-10 | Canvas built (shared CD-20 / CD-21, 18 boards + Screen) · in-review | design.md P1–P4 rev 2; DR-039, DR-041; requirements Confirmed 2026-12-09 |
| 6 | 2026-12-10 | Cowork render check: F14 public 390 footer address wraps (CD-20) | Field, in session, 2026-12-10 21:30 (Cowork render check) |
| 5 | 2026-12-10 | Field round 4: pos 390 · 10 button label → "ยืนยัน (เหลือ 2)" (phone only; desk keeps the full label) · toast on the table border kept as is · "ฝากขวดได้" stays out of the public about text (R18) | Field, in session, 2026-12-10 20:45 (round 4) |
| 4 | 2026-12-10 | Field render check: F11 warning badge text restored (template placeholder) · F12 public sample copy without alcohol words + CMS ม.32 hint · F13 toast bottom-right / bottom | Field, in session, 2026-12-10 20:30 (Cowork render check) |
| 3 | 2026-12-10 | Field round 2: 1024 public + CMS frames · 390 category / F8 / extend-menu frames · ⋯ menu open · D1 RESERVATION_NOT_OPEN per reason · D2 denied copy · reviewer Must fix ×2 | Field, in session, 2026-12-10 18:59; design.md › Contract additions (D1); board-convention.md (D2) |
| 2 | 2026-12-10 | Field review F1–F10 (shared canvas): F1 checkout buttons stacked, full labels · F2 one-page public site + CMS photos / venue fields · F3 whole-bar month nav ≤ 6 · F4 editable categories + fixed kind · F5 warnings on row / tile + counter + drawer + one Toast (3-at-once drawn) · F6 fixed action group + extend menu · F7 ขายตั๋ว section in the editor · F8 overlap dialog 2 → 1 → 0 · F9 การจอง sub-tabs, venue under ตั้งค่า · F10 RESERVATION_NOT_OPEN frame · PS answers · reviewer Must fix ×6 | Field, in session, 2026-12-10; requirements R18–R21; design.md › Contract additions |

## 13. Field review (2026-12-10)
Changes for the shared canvas are listed in `CD-20-handoff.md` §13. CD-21 boards: F1 ✅ checkout card · F5 ✅ warnings / counter / drawer / Toast · F6 ✅ action group · F8 ✅ whole-bar overlap dialog · F9 ✅ sub-tabs. Rev 4: F11 ✅ (badge text on rows · tiles · drawer) · F13 ✅ (toast bottom-right).

## 14. Source snapshot
Taken 2026-12-11 at canvas version `1796921559-bcfd` (approved as `1796918245-0493`, project/ files identical): `docs/features/events-reservations/design-source/CD-20/` (41 files). SHA-256 inventory + drift note in `docs/features/events-reservations/ui.md`.
