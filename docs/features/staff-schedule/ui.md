# Staff schedule + payroll lite — UI

> Screens, states and actions for `docs/features/staff-schedule/`. Requirements: [requirements.md](requirements.md) · Design: [design.md](design.md) (P1–P3 rev 2). Every row is an AC source for the frontend / mobile briefs.
> Written 2026-12-10 (unattended run). Record: `docs/design/CD-24-handoff.md`.

| | |
|---|---|
| **Design** | CD-24 rev 4 — **in-review** (Field review round 3 applied 2026-12-10; Field renders before approval) · canvas https://claude.ai/artifact/BQ44NJAHCYpivBGoyZ8co6 · version `1796908172-2b46` |
| **Design system** | DS `1791561405-c72e` · web = HeroUI v3 · staff app = HeroUI Native (drawn with the same tokens) |
| **Approved by** | pending — Field |
| **Snapshot** | pending approval → `design-source/CD-24/` |
| **Open for Field** | PS1–PS7 · PG1–PG3 (end of file) |

## Overview
- **Goal:** weekly roster, check-in / out by scanning a rotating QR, corrections with a reason, advances, pay runs that post wages to P&L — attendance for pay only (no scores, no ranking).
- **Users:** manager `staff:schedule` · owner `payroll:manage` · staff (staff app).
- **Surfaces:** POS / back office (1280 / 1024 / 390), rail พนักงาน, sub-nav ตารางงาน · เช็กอิน · บันทึกเวลา · เบิกล่วงหน้า · รอบจ่าย · staff app (390, HeroUI Native).
- **Journeys:** J1 staff: push 2 h before → app → scan the POS QR → "เข้างาน 17:52" (E1–E3) · J2 owner: correct ซี's forgotten check-out → advance ฿1,000 → pay run 1–15 ธ.ค. → paid → wages in P&L (E1–E4).
- **Out of scope:** performance scores / ranking (cut) · OT / half days · tax / SSO · shift swaps · GPS (PG1).

## Screens (boards)
| Board | Screens | States |
|---|---|---|
| roster + check-in (+ ต่อ 2, 3) | roster (with "วันนี้" column), QR board, denied | ro·1 week · 2 empty · 3 error · 4 add shift ("เลิกงานวันถัดไป 02:00") · 5 end = start · 6 saved (push) · 7 long name · 8 เช็กอินแทน from the row · 9 ALREADY_CHECKED_IN · 10 checked in by manager · 11 QR board (count only) · 12 QR load error · 13 denied `staff:schedule` · 14 1024 |
| attendance + pay (+ ต่อ 2, 3) | attendance, advances, pay run, pay profiles, denied | pay·1 attendance · 2 correct · 3 no reason · 4 corrected · 5 advances · 6 no advances · 7 pay run draft (ครึ่งเดือน) · 8 paid · 9 run already paid · 10 pay profiles · 10b edit (period รายสัปดาห์ / ครึ่งเดือน / รายเดือน) · 11 denied `payroll:manage` · 12 1024 |
| staff app + phone | กะของฉัน, scan, result; web 390 | app·1 กะของฉัน (not in) · 1b (checked in) · 2 QR expired · 3 already checked in · 4 camera denied · 5 check-out · 6 checked out · 7 roster 390 · 8 pay run 390 · 9 attendance 390 — tab bar ออเดอร์ · โต๊ะ · กะของฉัน · อื่นๆ |

## Screen × State matrix
| Screen | default | loading | empty | error | validation | in progress | success | denied | 1024 | 390 |
|---|---|---|---|---|---|---|---|---|---|---|
| Roster | ro·1 | (as error retry) | ro·2 | ro·3 | ro·5 | — | ro·6 | ro·13 | ro·14 | app·7 |
| Manager check-in (roster row) | ro·8 | — | — | ro·9 | — | — | ro·10 | ro·13 | — | — (desk action) |
| QR board | ro·11 | — | — | ro·12 | — | — | — | ro·13 | — | — |
| Attendance | pay·1 | — | — | — | pay·3 | — | pay·4 | ro·12 | pay·13–14 | app·9 |
| Advances | pay·5 | — | pay·6 | — | — | — | J2·2 | pay·11 | — | — |
| Pay run | pay·7 | — | — | pay·9 | — | J2·4 | pay·8 | pay·11 | pay·12 | app·8 |
| Pay profiles | pay·10 · edit pay·10b | | | | | | | pay·11 | | pay·15–16 |
| App กะของฉัน / scan | app·1, app·1b | — | app·1c (day off / no shift) | app·1d (load error) · app·2–4 · app·5b ยังไม่ได้เข้างาน (PS3) | — | app·5 | J1·4, app·6 | — | — | all |

## Action table
| UI action | Endpoint (P2) | Success | Errors → UI |
|---|---|---|---|
| Load / save roster | `GET/PUT /roster?week` | grid + "n กะ / สัปดาห์" per person; Toast "แจ้งในแอปพนักงานแล้ว" | `VALIDATION_ERROR` 400 (end = start; end < start = เลิกงานวันถัดไป) |
| กะของฉัน (app) | `GET /roster/me` + push 2 h before (opens this tab) | today card (status + เข้างาน / ออกงาน) + my week | — |
| Show QR (POS) | `GET /attendance/qr` (rotates ~30 s) | QR + countdown + "เข้างานแล้ว n / m" (no names) | load error → Alert + retry (ro·12) |
| Scan in / out (app) | `POST /attendance/check-in` · `/check-out` | "เข้างาน 17:52" / "ออกงาน 02:08" | `QR_EXPIRED` 409 · `ALREADY_CHECKED_IN` 409 · camera permission denied (device) |
| Manager check-in (roster row action "เช็กอินแทน") | `POST /attendance/manual` | "วันนี้" badge "เข้างาน 19:58 · โดยผู้จัดการ" | `ALREADY_CHECKED_IN` 409 |
| Correct a time | `PATCH /attendance/:id {inAt?, outAt?, reason}` | badge "แก้ไขแล้ว", log row | `VALIDATION_ERROR` 400 (reason required) |
| Attendance list | `GET /attendance?from&to` | table + correction log | 403 → denied |
| Advances | `GET/POST /pay-advances` | row "รอหัก · รอบ …" | 400 |
| Pay profiles | `GET /pay-profiles` · `PUT /pay-profiles/:staffId` `{ kind, rate, period }` | list; edit dialog · copy "ใช้กับรอบร่างที่เปิดอยู่และรอบถัดไป · รอบที่จ่ายแล้วไม่เปลี่ยน" | 400 |
| Pay run | `GET/POST /pay-runs` · edit bonus while draft | draft lines | `PAY_RUN_PAID` 409 on edit after paid |
| Mark paid | `POST /pay-runs/:id/paid` | locked; Toast "ลงค่าแรง ฿10,050.00 ใน P&L" | `PAY_RUN_PAID` 409 |

## Messages & strings (samples)
"ข้อมูลเวลาเข้า-ออกใช้คำนวณค่าจ้างเท่านั้น — ไม่มีคะแนน ไม่มีจัดอันดับ" · "QR เปลี่ยนทุก 30 วินาที — ถ่ายรูปไว้ใช้ทีหลังไม่ได้" · "เช็กอินโดยผู้จัดการ (Beam)" · "ทุกการแก้ไขถูกบันทึก: ใคร · เมื่อไร · ก่อน → หลัง · เหตุผล" · pay line "บี 6 วัน × ฿500 + โบนัส ฿200 − เบิก ฿1,000 = ฿2,200.00" · "จ่ายแล้วแก้รอบนี้ไม่ได้ — ผิดให้ปรับในรอบถัดไป".

## Behaviour decisions
- No "late" badge, no totals per person beyond pay — scheduled and actual times are shown side by side, neutrally.
- Days in a pay run come from attendance (not editable in the run); only the bonus is editable while draft.
- Advances show "รอหัก" until a paid run deducts them, then "หักแล้ว · รอบ …".
- The POS QR board shows only the QR, countdown and "เข้างานแล้ว n / m" — no names or times on a shared screen. Manager check-in is a row action "เช็กอินแทน" on the roster (time = now; fix later through a correction).
- Staff app is HeroUI Native; drawn with the same tokens. The scanner is a camera viewfinder placeholder (expo-camera is a Guard item).

## Spec questions for Field
No spec file was edited. Recommended option is drawn.

| # | Question | Options | Recommended (drawn) | Board affected | Why |
|---|---|---|---|---|---|
| PS1 | When does the push reminder go out? | a) 2 h before each shift (venue setting) + one push when the roster is saved · b) only on save | a | J1·1, ro·6 | "push reminder" means before the shift; a save-only push is easy to miss |
| PS2 | Manager check-in — reason or time? | a) time = now, optional note, logged "by manager"; wrong time → correction with reason · b) free time + required reason | a | ro·9 | keeps one path for back-dated times (corrections) |
| PS3 | One scan or two buttons for in / out? | a) explicit เข้างาน / ออกงาน toggle before scanning · b) server decides by state | a | app·5 | a mis-scan at 02:00 should not check someone in again |
| PS4 | Who sees attendance? | a) owner + `staff:schedule` (correction needs it) · b) owner only (R4) | a — **check R4**: requirements say owner-only, but corrections are a manager action | pay·1 | the manager can't fix a time they can't see |
| PS5 | An advance given after a draft run exists for that period | a) draft recalculates on open until paid · b) goes to the next run | a | pay·7 | drafts are not final; fewer surprises at payday |
| PS6 | Pay profile editing — where and who | a) a sub-screen of รอบจ่าย, `payroll:manage` · b) staff settings (CD-13) | a | pay·10 | money settings stay with the owner's money screens |
| PS7 | Can staff see their own days / pay in the app? | a) no — roster and today's status only · b) own days this period | a | app·1 | R4 keeps the record owner-side; b is a later nice-to-have |

**Answered (Field, in session, 2026-12-10):** PS1–PS7 = a (R4 amended) · pay-profile endpoints added · period enum weekly / semimonthly / monthly · QR board count only · overnight copy, shift count, QR load error frame. Tab bar (reviewer R3): 4 tabs ออเดอร์ · โต๊ะ · กะของฉัน · อื่นๆ — Field chose A, Field, in session, 2026-12-10. Contract lines: `design.md` › Contract additions.

## Design gaps
| # | Gap | Recommended |
|---|---|---|
| PG1 | GPS check | not drawn — only if the advisor asks (R2) |
| PG2 | "คัดลอกจากสัปดาห์ก่อน" in the empty roster | mentioned in the empty state text; not in the spec — Field decides (small helper, no new endpoint: client copies then `PUT`) |
| PG3 | Printable payslip | later |

## Design source snapshot
Pending Field's approval.
