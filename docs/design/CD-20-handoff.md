---
id: CD-20
title: Events — public page · event CMS · event report
revision: 6
status: approved   # Field approved 2026-12-10 23:43 (in session, Cowork) on 1796918245-0493 after render check · snapshot taken 2026-12-11 at 1796921559-bcfd (41 files; project/ files identical to approved)
approved_by: Field
canvas: https://claude.ai/artifact/XwyBy6eRDTqJSo6jKq7rK8   # shared canvas CD-20 / CD-21
canvas_version: 1796921559-bcfd
ds_version: 1791561405-c72e
source: docs/features/events-reservations/design-source/CD-20/   # created at approval
surfaces: [web-public, web-backoffice]
sizes: [1280x800, 1024x768, 390x844]
drs: [DR-031, DR-034, DR-039, DR-040, DR-041]
---

# CD-20 — Events — public page · event CMS · event report

One canvas holds CD-20 and CD-21 (boards are prefixed). Built on The Loft Bar Design System; **do not port canvas markup** — HeroUI v3 + tokens. Behaviour contract: `docs/features/events-reservations/design.md` (P1–P4 rev 2). Screens / states / actions: `docs/features/events-reservations/ui.md`.

## 0. Review items (stickies, orange)
R1 public page = one-page venue site (cover · events with posters · gallery · booking · contact · 20+), no promotions / drink menu, requests only · R2 deposit defaults (web ฿100 × head, staff ฿0), QR / slip / record, applied at checkout; cashier records any remainder refund · R3 POS warnings live on the row + table tile, top-bar counter → drawer, one Toast at a time, no auto-release · R4 whole bar: month navigation ≤ 6 months; confirm only after overlapping bookings are cancelled / moved; refund / forfeit = `event:manage`.

## 1. Boards
CD-20/journey-2 (390 one-page → form → sent) · journey-3 (whole bar, desk) · public (+2, +3: home, no events, form errors incl. BOT_CHECK_FAILED / RESERVATION_CONFLICT / RATE_LIMITED / RESERVATION_NOT_OPEN, calendar Dec / Jan / Jun) · public · 390 · cms + report (+2, +3: events, editor open / ticketed / seats error / conflict, categories dialog, ตั้งค่า › หน้าเว็บร้าน, report) · flow · Screen (shared).

## 2. State coverage
`ui.md` → *Screen × State matrix*. Not drawn: PG1–PG4.

## 3. Action table
`ui.md` → *Action table* (rev 2: `BOT_CHECK_FAILED` 403 shared · `RATE_LIMITED` 429 + Retry-After · `RESERVATION_CONFLICT` 409 + `overlapping[]` on whole-bar confirm · `RESERVATION_NOT_OPEN` 409 drawn on the public form) — every P2 error: `RESERVATION_CONFLICT`, `RESERVATION_NOT_OPEN`, `DEPOSIT_ALREADY_APPLIED`, `SLIP_ALREADY_USED` (409) · `BOT_CHECK_FAILED` 403, `VALIDATION_ERROR` (400) · rate limit (PS3).

## 4. e2e script
- **J2:** E1 public home → จองโต๊ะ · E2 send (consent + Turnstile) → "ส่งคำขอแล้ว — รอยืนยัน"; no payment.
- **J3:** E1 whole-bar request on ส. 26 ธ.ค. (19 ธ.ค. struck Private) · E2 owner confirms fee ฿5,000 + deposit ฿3,000 · E3 public home shows "ปิดรับลูกค้าทั่วไป" on that date.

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


## 13. Field review (2026-12-10) — changes for rev 2

| # | Change | Boards | Source |
|---|---|---|---|
| F1 ✅ | **Fix:** CD-21 journey-1 payment card — button text is broken; redraw the card buttons with full labels. | journey-1 (payment card) | Field, in session, 2026-12-10 |
| F2 ✅ | **Public page = one-page venue site (spec R18, R21)** — sections: ① hero (cover photo, name, tagline, "เปิดอยู่ · ปิด 02:00", จองโต๊ะ) ② คืนนี้ / อีเวนต์ที่จะมาถึง — event cards lead with the **poster** (4:5; fallback = category colour + title) ③ เกี่ยวกับร้าน + gallery (≤ 8, swipe on 390) ④ booking: ขอจองโต๊ะ · ขอเหมาร้าน ⑤ ติดต่อ & เดินทาง (address + เปิดแผนที่, tap-to-call, LINE OA, IG / FB, hours per weekday, parking note) ⑥ footer ("สำหรับผู้มีอายุ 20 ปีขึ้นไป", นโยบายความเป็นส่วนตัว). **No promotions strip and no drink menu** (alcohol advertising law). CMS: cover + poster upload, gallery manager with the note "หลีกเลี่ยงภาพขวด / ฉลากเครื่องดื่มแอลกอฮอล์", venue profile form for the new fields. Feel: a night out, not a form. | `public · *`, `public 390`, `cms · *` | Field, in session, 2026-12-10 |
| F3 ✅ | **Whole-bar request calendar moves between months (R20)** — ‹ › month navigation up to 6 months ahead (venue setting), booked dates disabled per month, the request can start in another month than today. | `public · 6`, J2 | Field, in session, 2026-12-10 |
| F4 ✅ | **Event categories are editable (R19)** — CMS: category picker + "จัดการหมวดอีเวนต์" (add · rename · deactivate, drag to sort); kind (ขายตั๋ว · เปิดปกติ · ส่วนตัว) stays a fixed choice that controls tickets / private. Public cards show the category as a chip. | `cms · *`, `public · 1` | Field, in session, 2026-12-10 |
| F5 ✅ | **Booking warnings never push the layout.** No stacked banners. (a) The warning lives **on the booking row and the table tile**: badge "อีก 5 นาที" (warning) / "เลยเวลาปล่อย" (danger), word + icon, never colour only; warned rows sort to the top of the list. (b) One **counter in the POS top bar** ("การจอง ⚠ 2") opens a drawer listing every warned booking with its actions. (c) A **Toast once per booking** when it enters a state, auto-dismiss, at most 1 on screen — more collapse into "+2 การจองต้องดู" (opens the drawer); one sound per state change, same cue style as the call-staff bell (BRIEF-051). Draw the 3-bookings-at-once case. | `bookings · *`, `pos 390`, floor tile | Field, in session, 2026-12-10 |
| F6 ✅ | **Booking row actions in one fixed group, right-aligned:** [ลูกค้ามาแล้ว] (primary) · [ขยายเวลา ▾] (+15 · +30 · +60 นาที) · [⋯] (แก้ไข · ยกเลิก). In the "เลยเวลาปล่อย" state the group stays in the same place; ขยายเวลา becomes the highlighted button. The same group appears in the warning drawer (F5). Replaces the loose "+30 นาที" button. | `bookings · *`, drawer | Field, in session, 2026-12-10 |
| F7 ✅ | **Ticket sale settings in the event editor (from CD-23 F5).** `cms · editor ticketed` gets a section "ขายตั๋ว": ราคา · ราคา early bird + วันสิ้นสุด · จำนวนที่นั่ง · สูงสุดต่อครั้ง (default 6) · สูงสุดต่อเบอร์ (default 10). Saved with the event (`PATCH /events/:id`). After sales start: seats cannot go below tickets sold + active holds (inline error), price changes apply to new purchases only (hint). Shown only when kind = ขายตั๋ว. | `cms · editor ticketed` | Field, in session, 2026-12-10 |
| F8 ✅ | **Whole-bar confirm with overlapping table bookings (PS6).** The confirm dialog lists each overlapping booking (time · name · seats · deposit) with [ยกเลิก] / [ย้ายวัน] per row; ยืนยันเหมาร้าน is disabled until the list is empty. Draw: 2 overlaps → resolve 1 → resolve 2 → confirm enabled. | `bookings · 19` | Field, in session, 2026-12-10 |
| F9 ✅ | **Navigation (reviewer R1).** POS rail "การจอง" opens sub-tabs [การจอง] [อีเวนต์] [ตรวจตั๋ว]; the events CMS lives under อีเวนต์; venue profile + public page settings move under ตั้งค่า. CD-23 door / report use the same sub-tabs. | `cms · *`, `bookings · *`, venue | Field, in session, 2026-12-10 |
| F10 ✅ | **Draw `RESERVATION_NOT_OPEN`** on the public booking form (date beyond the booking horizon / bookings closed) — one frame, copy only. | `public · *` | Field, in session, 2026-12-10 |
| F11 ✅ | **MUST — booking warning badges render empty.** `Screen.dc.html` has a leftover template placeholder `{{%s.wl}}` (4 places: row, drawer card, tile, phone) instead of `{{r.wl}}` / `{{t.wl}}`, so "อีก 5 นาที" / "เลยเวลาปล่อย" never shows — only an empty coloured pill. F5's warning is invisible on every bookings frame and journey-5. | `bookings · *`, journey-5, drawer, `pos 390` | Cowork render check, 2026-12-10 |
| F12 ✅ | Public site sample copy: hero tagline / about text say "ค็อกเทลคลาสสิก" — drop alcohol words from the sample (e.g. "บาร์เคาน์เตอร์เล็ก ๆ ในซอยอารีย์ · ดนตรีสดคืนพฤหัสถึงเสาร์") and add a hint under the CMS tagline / about fields: "ห้ามโฆษณาเครื่องดื่มแอลกอฮอล์บนหน้าเว็บ (พ.ร.บ.ควบคุมเครื่องดื่มแอลกอฮอล์ ม.32)" — keeps R18 consistent. | `public · *`, `cms · venue` | Cowork render check, 2026-12-10 |
| F13 ✅ | Toast (top-right, 72 px) covers the page-head primary button "จองโต๊ะ" on bookings frames — move toasts below the page head or to bottom-right on POS. | `bookings · *`, journey-5 | Cowork render check, 2026-12-10 |
| F14 ✅ | Small (optional): public · 390 footer "© THE LOFT BAR · 88/12 ซ.อารีย์ 4" runs past the right edge — wrap or drop the address on 390. | `public · 390 · 1` | Cowork render check, 2026-12-10 21:30 |

## 14. Source snapshot
Taken 2026-12-11 at canvas version `1796921559-bcfd` (approved as `1796918245-0493`, project/ files identical): `docs/features/events-reservations/design-source/CD-20/` (41 files). SHA-256 inventory + drift note in `docs/features/events-reservations/ui.md`.
