---
id: CD-24
title: Staff schedule — roster · QR check-in · corrections · advances · pay runs · staff app
revision: 5
status: approved   # Field approved 2026-12-10 23:43 (in session, Cowork) on 1796918228-c520 after render check · snapshot taken 2026-12-11 at 1796919768-898f (28 files; project/ files identical to approved)
approved_by: Field
canvas: https://claude.ai/artifact/BQ44NJAHCYpivBGoyZ8co6
canvas_version: 1796919768-898f
ds_version: 1791561405-c72e
source: docs/features/staff-schedule/design-source/CD-24/   # created at approval
surfaces: [web-pos, web-backoffice, mobile-staff]
sizes: [1280x800, 1024x768, 390x844]
drs: [DR-009, DR-031]
depends_on: [CD-19, CD-22]
---

# CD-24 — ตารางงาน + เวลาเข้าออก + ค่าจ้าง

Built on The Loft Bar Design System; **do not port canvas markup** — web HeroUI v3, staff app HeroUI Native (drawn with the same tokens). Contract: `docs/features/staff-schedule/design.md` (P1–P3 rev 2). Screens / states / actions: `docs/features/staff-schedule/ui.md`.

## 0. Review items (stickies, orange)
R1 no scores / ranking / "late" badge · R2 corrections need a reason and are logged · R3 days from attendance, bonus editable while draft, paid = locked → wages in P&L.

## 1. Boards
overview · journey-1 (staff app: push → กะของฉัน → scan) · journey-2 (owner) · roster + check-in (+ ต่อ 2, 3: roster with "วันนี้" column + เช็กอินแทน row action, QR board = QR + count, QR load error) · attendance + pay (+ ต่อ 2, 3: incl. pay-profile edit) · staff app + phone (tab bar ออเดอร์ · โต๊ะ · กะของฉัน · อื่นๆ) · flow · Screen.

## 2. State coverage
`ui.md` → *Screen × State matrix*. Not drawn: PG1 GPS, PG3 payslip.

## 3. Action table
`ui.md` → *Action table* — every P2 error: `QR_EXPIRED` 409 · `ALREADY_CHECKED_IN` 409 · `PAY_RUN_PAID` 409 · `VALIDATION_ERROR` 400; plus `GET /pay-profiles` · `PUT /pay-profiles/:staffId` (PS6).

## 4. e2e script
- **J1 (app):** E1 push "อีก 2 ชั่วโมงเข้ากะ 18:00" opens กะของฉัน → เข้างาน · E2 scan the POS QR (rotates every 30 s; board shows "เข้างานแล้ว 0 / 5") · E3 "เข้างาน 17:52".
- **J2 (owner):** E1 ซี out "ยังไม่ออก (ปิดกะ 02:31)" → 02:10, reason "ลืมสแกนออก" → log row · E2 advance บี ฿1,000.00 โอน · E3 run 1–15 ธ.ค.: บี 6 × ฿500 + ฿200 − ฿1,000 = ฿2,200.00; total ฿10,050.00 · E4 paid → locked, toast "ลงค่าแรง ฿10,050.00 ใน P&L ธ.ค.".

## 5. Layout & components
POS shell, rail พนักงาน, SegmentedControl sub-nav · roster = week grid (7 columns; phone shows start hour only) · QR board = QR + "เข้างานแล้ว n / m" only (no names, no times) · app = header + 4-tab bar (ออเดอร์ · โต๊ะ · กะของฉัน · อื่นๆ) · Badge, Tag(count), Input, Select, SegmentedControl, Avatar, Toast (action null) → HeroUI v3 / Native.

## 6. Review result
**Rev 4 (Field review round 3, 20:02) — fresh reviewer (sonnet, medium), from source, not rendered. Verdict PASS WITH FIXES (pay·12–16 + every rev-3 change).** 1 Must fix, fixed once: pay·13–14 clipped the log card by ≈ 50–70 px at 1024 × 800 → both frames are now 900 tall (Field to confirm on render). Should fix done: profile columns at 390 widened to แบบ 88 px · อัตรา 108 px (zero slack on "รายเดือน" / "฿15,000.00" before). Diff vs rev 3 = only AT.tblFlex · nowrap · PF.cols · sheet copy · rev strings. Not re-reviewed after the 900 px change.
- Open Should fix (not changed): edit IconButton in the 44 px last column touches the rate text on phone grids (pay·15, attendance 390) · raw codes PAY_RUN_PAID / ALREADY_CHECKED_IN / QR_EXPIRED in alert bodies outside pay·12–16 — Field to say if the no-raw-code rule applies there.
- ✅ F5 `pay · 13–14`: attendance table is back above the correction log at 1024 (cause: table wrapper `flex: 1 1 0` in a column container collapsed to 0 height; now `0 0 auto` when stacked, `1 1 0` only side by side at ≥ 1100) · ✅ F6 `pay · 15`: แบบ column 80 px + no-wrap, rate column 100 px · ✅ F7 `pay · 16`: sheet copy "ใช้กับรอบร่างที่เปิดอยู่และรอบถัดไป · รอบที่จ่ายแล้วไม่เปลี่ยน" (rule: staff-schedule design.md › Contract additions) · ✅ permission names: checked against board-convention.md › Thai permission names — จัดตารางพนักงาน / จัดการค่าจ้าง already match, no denied frame changed; `inventory:open_container` (เปิดของใหม่) is not used in any CD-24 frame.
**Rev 3 (Field review round 2, 18:59) — fresh reviewer (sonnet, medium), from source.** Verdict **FAIL** on the first pass (S3, S4 layout) → both Must fix fixed once: attendance at 1024 stacks the correction-log card under a full-width table (name column ≈ 330 px) · pay profiles at 390 hide the period column (4 tracks for 4 cells, rate no-wrap) and the edit sheet stacks to one column. Also: app load-error copy no longer says to scan at the POS. Rev 3 fix was not re-reviewed; Field found F5 on render → rev 4.
- Should fix (rev 2) → rev 3: ✅ กะของฉัน day off / no shift (app·1c) + roster load error (app·1d) · ✅ "ยังไม่ได้เข้างาน" when ออกงาน is pressed first (app·5b, PS3) · ✅ attendance at 1024 (pay·13–14) · ✅ pay profiles at 390 (pay·15–16) · ✅ D2 "ต้องใช้สิทธิ์ จัดตารางพนักงาน (staff:schedule)" / "จัดการค่าจ้าง (payroll:manage)". Shared: web sub-nav (5 pages) is a Select at 390.
**Rev 2 (2026-12-10) — fresh subagent (sonnet, medium), reviewed from source, not rendered: PASS WITH FIXES.** F1–F4 verified applied. 7 Must fix, all fixed once and republished: raw code left in the reason-required field error · roster chips overflow at 1024 (now "18–02") · phone roster "วันนี้" column overlapped (hidden on 390; manager check-in is a POS/desk action) · QR board clipped at 1280 × 800 (QR 220 px) · J1·3 count now 0 / 5 before anyone scans · pay-profile period picker drawn as a visible 3-option SegmentedControl · shift count updates after a save.
Open Should fix (not drawn): กะของฉัน day-off / no-shift and roster load error · "ยังไม่ได้เข้างาน" mismatch frame when pressing ออกงาน first (PS3) · attendance at 1024 · pay profiles at 390.
Rev 1: two passes, every Must fix fixed (details in the rev 1 commit).

## 7. Spec questions / gaps
PS1–PS7, PG1–PG3: `ui.md` (end of file).

## 8. Revisions
| Rev | Date | Change | Authority |
|---|---|---|---|
| 1 | 2026-12-10 | Canvas built (11 boards + Screen) · in-review | design.md P1–P3 rev 2; requirements Confirmed 2026-12-09 |
| 5 | 2026-12-10 | Cowork render check: F8 pay run 390 "หักเบิก −฿…" line under the rate (only when > 0; desk keeps the column) · F9 รวมจ่าย row padding · F10 roster 390 "6 กะ" · F11 Toast bottom-right / bottom | Field, in session, 2026-12-10 21:30 (Cowork render check) |
| 4 | 2026-12-10 | Field round 3: F5 attendance table at 1024 (collapsed flex basis; frames 13–14 now 900 tall) · F6 "รายเดือน" no-wrap at 390 (columns 88 / 108 px) · F7 pay-profile sheet copy · permission names checked (no change) | Field, in session, 2026-12-10 20:02; board-convention.md (Thai permission names) |
| 3 | 2026-12-10 | Field round 2: app day off / load error · ยังไม่ได้เข้างาน (PS3) · attendance 1024 · pay profiles 390 · D2 denied copy · reviewer Must fix ×2 (layout) | Field, in session, 2026-12-10 18:59; board-convention.md (D2) |
| 2 | 2026-12-10 | Field review: F1 QR board count only + เช็กอินแทน on the roster row · F2 period ครึ่งเดือน + pay-profile edit · F3 overnight copy, shift count, QR load error frame · F4 app tab bar ออเดอร์ · โต๊ะ · กะของฉัน · อื่นๆ + กะของฉัน today card · PS1–PS7 answers drawn · reviewer fixes | Field, in session, 2026-12-10 |

## 13. Field review — changes (2026-12-10)

| # | Change | Boards | Source |
|---|---|---|---|
| F1 ✅ | **QR board = QR + "เข้างานแล้ว 4 / 5" only** — remove names and check-in times; manager check-in moves to the roster (row action "เช็กอินแทน"). | `ro · 8–12` | Field, in session, 2026-12-10 |
| F2 ✅ | Pay run sample stays "1–15 ธ.ค." — period enum is now weekly · ครึ่งเดือน (semimonthly) · monthly; pay profile period picker shows those 3. | `pay · 7–11` | Field, in session, 2026-12-10 |
| F3 ✅ | Small: overnight shift copy "เลิกงานวันถัดไป 02:00" · shift count per person on the roster · draw the QR load error frame. | `ro · *` | Field, in session, 2026-12-10 |
| F4 ✅ | **Staff app tab bar = 4 tabs: ออเดอร์ · โต๊ะ · กะของฉัน · อื่นๆ** (CD-08's 3 tabs kept, one added). กะของฉัน: today card (shift time · status "เข้างานแล้ว 17:52" · [เข้างาน] / [ออกงาน] → scan) + my roster this week. Push reminder opens this tab. ตรวจตั๋ว is NOT here — it sits in อื่นๆ (see CD-23 F2). Replace the drawn tab bar (ตาราง · เช็กอิน · โต๊ะ · ฉัน) on every app frame. | `app · *`, J1 | Field, in session, 2026-12-10 |
| F5 ✅ | **Must fix — attendance grid missing at 1024** (`pay · 13` บันทึกเวลา): only chips, info bar, a hairline and the correction log render; the attendance table collapsed after the rev-3 overlap fix. Draw the full table (scheduled vs actual per person-day, badges ออกโดยปิดกะ / แก้ไขแล้ว) above the log. Found on render, Cowork. | `pay · 13` | Field, in session, 2026-12-10 |
| F6 ✅ | Pay profiles 390 (`pay · 15`): "รายเดือน" wraps to two lines in the แบบ column — widen the column or no-wrap the badge. | `pay · 15` | Field, in session, 2026-12-10 |
| F7 ✅ | Pay profile sheet copy (`pay · 16`): replace "มีผลกับรอบจ่ายถัดไป (16–31 ธ.ค.) · รอบร่างที่เปิดอยู่คำนวณใหม่" with "ใช้กับรอบร่างที่เปิดอยู่และรอบถัดไป · รอบที่จ่ายแล้วไม่เปลี่ยน" (rule in staff-schedule design.md). | `pay · 16` | Field, in session, 2026-12-10 |
| F8 ✅ | **MUST — pay run 390 does not add up** (`app · 8` รอบจ่าย): the เบิกล่วงหน้า column is hidden on 390, so บี shows 6 วัน × ฿500 + 200 = ฿2,200.00 and ดี 5 × ฿500 = ฿2,000.00 (data deducts ฿1,000 / ฿500). Show "หักเบิก −฿1,000.00" as a line under the rate in the name cell (only when > 0). Money on screen must reconcile. | `app · 8` | Cowork render check, 2026-12-10 21:30 |
| F9 ✅ | Pay run 390 total row "รวมจ่าย ฿10,050.00" has no side padding (flush with the card edges) — same padding as the rows. | `app · 8` | Cowork render check, 2026-12-10 21:30 |
| F10 ✅ | Roster 390 (`app · 7`): sub-label "6 กะ / สัปดา" is cut with no ellipsis and touches the first chip — show "6 กะ" on 390. | `app · 7` | Cowork render check, 2026-12-10 21:30 |
| F11 ✅ | Toast top-right covers "เพิ่มกะ" on roster (ต่อ 2) · 6 — same rule as CD-20 F13 (bottom-right desk / bottom phone). | `ro (ต่อ 2) · 6` | Cowork render check, 2026-12-10 21:30 |

## 14. Source snapshot
Taken 2026-12-11 at canvas version `1796919768-898f` (approved as `1796918228-c520`, project/ files identical): `docs/features/staff-schedule/design-source/CD-24/` (28 files). SHA-256 inventory + drift note in `docs/features/staff-schedule/ui.md`.
