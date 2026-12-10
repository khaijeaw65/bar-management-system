---
id: CD-23
title: Ticketing — public buy · hold + pay · e-ticket · POS door check-in · report
revision: 3
status: approved   # Field approved 2026-12-11 00:05 on 1796922265-c40c · snapshot taken 2026-12-11 (28 files)
approved_by: Field
canvas: https://claude.ai/artifact/X4HxxjTdBZLWzJnWLjesFy
canvas_version: 1796922265-c40c
ds_version: 1791561405-c72e
source: docs/features/ticketing/design-source/CD-23/   # created at approval
surfaces: [web-public, web-pos, web-backoffice, mobile-staff]
sizes: [1280x800, 1024x768, 390x844]
drs: [DR-031, DR-040, DR-041, DR-042]
depends_on: [CD-20, CD-24]
---

# CD-23 — ขายตั๋ว + ตรวจตั๋วที่ประตู

Built on The Loft Bar Design System; **do not port canvas markup** — HeroUI v3 + tokens. Contract: `docs/features/ticketing/design.md` (P1–P2 rev 2). Screens / states / actions: `docs/features/ticketing/ui.md`.

## 0. Review items (stickies, orange)
R1 15-min hold with visible timer; late slip accepted if seats free, else "ติดต่อร้านเพื่อคืนเงิน" · R2 door = staff app scans the QR (DR-042); POS is the fallback: one column [ตรวจรหัส] [ค้นชื่อ / เบอร์], result card with border + badge · R3 one purchase = several tickets, each its own code + QR.

## 1. Boards
overview · journey-1 (buy, 390) · journey-2 (POS door) · journey-2-app (staff app scan, 390) · buy + pay (+ ต่อ 2) · door (POS · สำรอง) + report (+ ต่อ 2, 3) · door · app (10 frames, 390) · flow · Screen.

## 2. State coverage
`ui.md` → *Screen × State matrix*. Not drawn: PG2 LINE message, PG3 invalid ticket link.

## 3. Action table
`ui.md` → *Action table* — every P2 error plus the CD-23 spec answers: `SOLD_OUT` 409 {available} · `HOLD_LIMIT` 409 {reason, remaining} · `BOT_CHECK_FAILED` 403 (shared, DR-040) · `SLIP_ALREADY_USED` 409 · `HOLD_EXPIRED_SOLD_OUT` 409 · slip amount mismatch · `TICKET_USED` 409 · `TICKET_WRONG_EVENT` 409 · `TICKET_NOT_FOUND` 404.

## 4. e2e script
- **J1 (390):** E1 คุณบี, 2 tickets, consent, Turnstile → hold, timer 14:32, QR ฿600.00 · E2 slip uploaded → checking · E3 e-ticket: K7Q2MD + K7Q2ME "ใช้ได้".
- **J2 (POS, 1280):** E1 type K7Q2MD → "ใช้ได้ · คุณบี · ใบที่ 1 / 2", counter 72 → 73 / 80 · E2 same code → `TICKET_USED` "เช็กอิน 20:14 โดย แนน" · E3 switch to [ค้นชื่อ / เบอร์], search "บี" → K7Q2ME check-in button.
- **J2-app (390):** E1 scan K7Q2MD → ใช้ได้ + "ใบถัดไป" K7Q2ME · E2 scan the same QR → ใช้แล้ว.

## 5. Layout & components
Public: own header, centred 720 column; e-ticket = one card per ticket with its own QR + code · POS: rail การจอง, sub-tabs [การจอง] [อีเวนต์] [ตรวจตั๋ว]; door = one column (max 720, centred) — event select + counter, SegmentedControl, one card; search results = stacked rows · Report: read-only (tiles · buyers · hold + slip summary) · Staff app (HeroUI Native): tab bar ออเดอร์ · โต๊ะ · กะของฉัน · อื่นๆ (CD-24 F4); อื่นๆ › ตรวจตั๋ว; camera frame + counter + bottom result sheet · QR drawn as a placeholder grid · Input, IconButton, Checkbox, Badge, Alert, SearchField, Select, SegmentedControl, StatTile, Toast → HeroUI v3 / HeroUI Native.

## 6. Review result
**Rev 3 (Field review round 2, 18:59) — fresh reviewer (sonnet, medium), from source.** Verdict PASS WITH FIXES — S1, S3–S5 + D2 ✅; S2 needed a guarantee: page-head badge now in a no-wrap, no-shrink wrapper (shared helper) — fixed. Also: app denied header title "ตรวจตั๋ว". Kept on purpose: the app denied screen has both the header back chevron and "กลับไปหน้าอื่นๆ" (thumb reach). Open: report error frame shows only the alert (no dimmed skeleton) — Field to say if that reads as broken.
- Should fix (rev 2) → rev 3: ✅ few-left copy "ตั๋วเหลือ 3 ใบ" + "ขอ 4 ใบไม่ได้ — ลดเหลือ 3 ใบ" (header "เหลือ n ใบ") · ✅ door badge at 390 = "กำลังดำเนินการ", no wrap · ✅ app denied = app wording ("คุณยังตรวจตั๋วไม่ได้ · บอกผู้จัดการให้เพิ่มสิทธิ์ แล้วเปิดแอปใหม่") + D2 · ✅ back control on app screens below the tab level · ✅ report loading / error frames (door·16–17) · ✅ D2 "ต้องใช้สิทธิ์ ตรวจตั๋ว (ticket:check_in)".
**Rev 2 (Field review round, 2026-12-10) — fresh subagent reviewer (sonnet, medium), from source, not rendered.**
- Verdict: PASS WITH FIXES — F1–F7 all applied. 7 Must fix, all fixed once: ui.md rows for door · app + journey-2-app, e-ticket string, settings-card line, PG1 · `HOLD_LIMIT` 409 (not 429) in the action table · per-order frame: plus button disabled at 6 · mismatch copy "ยอดในสลิปไม่ตรง — ติดต่อร้าน" · app not-found body no longer mentions name search · Overview / sticky / handoff refreshed · app result sheet sits on the bottom edge.
- Open Should fix (not done): few-left hint copy could name the count more plainly · long door badge wraps on 390 · app denied copy still reads like the POS one · app screens have no back control drawn · report loading / error frames (from rev 1).
- Rev 1 history: 2 passes PASS WITH FIXES, all Must fix fixed (capacity 80, revenue ฿22,500.00, hold stats, big code input).

## 7. Spec questions / gaps
PS1–PS7, PG1–PG3: `ui.md` (end of file).

## 8. Revisions
| Rev | Date | Change | Authority |
|---|---|---|---|
| 1 | 2026-12-10 | Canvas built (9 boards + Screen) · in-review | design.md P1–P2 rev 2; DR-040; requirements Confirmed 2026-12-09 |
| 3 | 2026-12-10 | Field round 2: few-left copy · door badge 390 · app denied wording + back control · report loading / error · D2 denied copy · reviewer Must fix (badge no-wrap) | Field, in session, 2026-12-10 18:59; board-convention.md (D2) |
| 2 | 2026-12-10 | Field review: F1 QR per ticket · F2 staff app door scan (door · app, journey-2-app) · F3 POS door = fallback line · F4 one-column door, two modes · F5 settings off the report · F6 การจอง sub-tabs + crumbs · F7 อื่นๆ entry + shortcut card · PS answers: `HOLD_LIMIT` 409 {reason, remaining} + per-order frame, `SOLD_OUT` {available}, `TICKET_NOT_FOUND` 404, mismatch copy · reviewer Must fix ×7 | Field, in session, 2026-12-10; DR-042 B; design.md › Contract additions |

## 13. Field review — changes (2026-12-10)

| # | Change | Boards | Source |
|---|---|---|---|
| F1 ✅ | **E-ticket shows a QR per ticket** next to its 6-char code (QR content = the code). Copy: "แสดง QR นี้ที่ประตู · สแกนไม่ได้ให้บอกรหัส 6 ตัว". Both tickets of a 2-ticket purchase, swipe or stacked. | `buy · e-ticket`, J1·E3 | Field, in session, 2026-12-10 (DR-042 B) |
| F2 ✅ | **New: staff app door scan (mobile, HeroUI Native, 390).** Screens: pick event → camera view with a frame + live counter "เข้างาน 72 / 80" → result sheet (same states as the POS door: ใช้ได้ · ใช้แล้ว (เวลา + คนเช็กอิน) · ผิดงาน · ไม่พบ), border colour **and** badge, auto-return to camera after ~2 s on ใช้ได้ · "ใบถัดไป" from the same purchase (PS5) · button "พิมพ์รหัส" → 6-char input (fallback inside the app) · camera permission denied → explain + "พิมพ์รหัสแทน" · no permission `ticket:check_in` → denied. Draw a J2-app journey: scan K7Q2MD → ใช้ได้ → scan again → ใช้แล้ว. | new `door · app` board | Field, in session, 2026-12-10 (DR-042 B) |
| F3 ✅ | **POS door page = fallback.** Keep all current door frames; add one line in the idle state: "สแกนผ่านแอปพนักงาน · หน้านี้สำหรับพิมพ์รหัสหรือค้นชื่อ". | `door · idle` | Field, in session, 2026-12-10 |
| F4 ✅ | **POS door = one column, two modes — no side-by-side panels.** Top row stays: event select + counter "เข้างาน / ขาย 72 / 80". Under it a SegmentedControl **[ตรวจรหัส] [ค้นชื่อ / เบอร์]**, then one full-width card for the chosen mode (max-width ~720 px, centred on 1280). ตรวจรหัส = big code input + ตรวจ + result card (unchanged). ค้นชื่อ / เบอร์ = search field + results as **stacked rows**: line 1 name + phone last 4, line 2 code + status badge, เช็กอิน button on the right (no 4-column grid). Not-found result card links "ค้นชื่อแทน" → switches mode with nothing retyped. Same layout at 1280 / 1024 / 390. Replaces the right-hand search card (it squeezed the columns at 400 px and 320 px). | `door · *` (ต่อ 1, 2), J2·E3 | Field, in session, 2026-12-10 |
| F5 ✅ | **Sale settings leave the report.** Remove the "ตั้งค่าการขาย" card from `report · *`; the report is read-only: tiles · buyer table · hold + slip summary (side card at 1280, below the table at 390). The settings (price, early-bird price + end date, seats, max per order, max per phone) live in the event editor, ticketed section — CD-20 F7. Also closes reviewer PG1 (Save with no endpoint). | `report · *` (ต่อ 2, 3) | Field, in session, 2026-12-10 |
| F6 ✅ | Door and report pages sit under POS rail "การจอง" sub-tabs [การจอง] [อีเวนต์] [ตรวจตั๋ว] (CD-20 F9); breadcrumb follows. | `door · *`, `report · *` | Field, in session, 2026-12-10 |
| F7 ✅ | **Entry to the app door scan (CD-23 F2):** tab อื่นๆ → list item "ตรวจตั๋ว" (only with `ticket:check_in`); on a night with a ticketed event a shortcut card "ตรวจตั๋ว · Vinyl Night vol.3" sits at the top of อื่นๆ. Tab bar = ออเดอร์ · โต๊ะ · กะของฉัน · อื่นๆ (CD-24 F4). | `door · app` | Field, in session, 2026-12-10 |

## 14. Source snapshot
Taken 2026-12-11 at canvas version `1796922265-c40c`: `docs/features/ticketing/design-source/CD-23/` (28 files). SHA-256 inventory + drift note in `docs/features/ticketing/ui.md`.
