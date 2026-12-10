# Staff schedule + payroll lite — UI

> Screens, states and actions for `docs/features/staff-schedule/`. Requirements: [requirements.md](requirements.md) · Design: [design.md](design.md) (P1–P3 rev 2). Every row is an AC source for the frontend / mobile briefs.
> Written 2026-12-10 (unattended run). Record: `docs/design/CD-24-handoff.md`.

| | |
|---|---|
| **Design** | CD-24 rev 5 — **approved · snapshot taken** · canvas https://claude.ai/artifact/BQ44NJAHCYpivBGoyZ8co6 · version `1796919768-898f` |
| **Design system** | DS `1791561405-c72e` · web = HeroUI v3 · staff app = HeroUI Native (drawn with the same tokens) |
| **Approved by** | Field, 2026-12-10 23:43 (in session, Cowork) on `1796918228-c520` after render check; snapshot taken 2026-12-11 from live `1796919768-898f` (project/ files identical) |
| **Snapshot** | `design-source/CD-24/` — 28 files, SHA-256 below, taken at version `1796919768-898f` |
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

Taken 2026-12-11 from the approved canvas (artifact `543360be-40c4-4b81-bb6a-16ada94c5f75`, version `1796919768-898f`, DS `1791561405-c72e`, Claude Design, cd-template §6). Boards were read as text and never opened as HTML. Field approved version `1796918228-c520` (2026-12-10 23:43); the live version had moved only by a canvas-type update, and every `project/` file SHA-256 equals the approved version's (checked 2026-12-11 03:15). The `.dc.html` boards + `canvas.json` are byte copies of the artifact files (SHA-256 equal to the artifact's `list_files`). The DS bundle, fonts and tokens are byte-identical to the CD-18 snapshot. The Lucide UMD blob is the same 357796-byte file as CD-18's (SHA-256 `3411692820cb…2210e`), stored under this canvas's blob id.

| File | Bytes | SHA-256 |
|---|---|---|
| `blobs/8f52df378da42d3336c329773023bada.js` | 357796 | `3411692820cb8d47543f69496aa25fd603a358f4498046f41c508a5a3342210e` |
| `project/App.dc.html` | 9223 | `bc8fa9d5109c0c00f2b6a1b0284116b06bc5b99d417245b1a78b9b903d71a900` |
| `project/Flow.dc.html` | 7328 | `3b123b08d6546a01890b62e5b72aedf8e815afd201cb557d16fb1d8f7baca624` |
| `project/Journey1.dc.html` | 5008 | `70f003476c92e76b64ad91233adb5f82a43d10a14dea41bb565fd335afe76b53` |
| `project/Journey2.dc.html` | 5937 | `8e58816b8f86f8183166142f1f015962049a94ed66c53970058f3cc9c7c1e49f` |
| `project/Overview.dc.html` | 7365 | `3131cd0531bd085ee6089bbd34d02a355ff7bf5c61304513598aa7017a6572c9` |
| `project/Pay.dc.html` | 4602 | `bcd72bf8d71c521d1488f50521442ceaa25bd40e89e3e381a027636158aa1216` |
| `project/Pay2.dc.html` | 4629 | `e423cc78a6fb82208206c78ca5b13b6c0f9ee6e45005a6f39993998091b0ef2c` |
| `project/Pay3.dc.html` | 5843 | `c93477127fb3826ede0ce6fc1d3e874ecd5d55a5bd21f757dcb1bc8232c2643b` |
| `project/Roster.dc.html` | 4768 | `77ac4a28a94f8cba101c96f253f742da3252e32277ed50a3c0e2541cbb50d108` |
| `project/Roster2.dc.html` | 4748 | `e9fbd6563c6126ef7a43fb6cffd63227102120f00fdf7f746818c7cd315b5ddf` |
| `project/Roster3.dc.html` | 4194 | `db32fcdd95903eaf438acb029ae5ef22a8dfdd1039cc12b85784cac59d938bac` |
| `project/Screen.dc.html` | 69902 | `ae3eeec710c8f78e52ede0e2243096fa81c6bd8711a05e8b6ba26048fa701bfc` |
| `project/canvas.json` | 3721 | `62dad39410d5b3f64b55e64d818fa252b8ae5987fb81222b617e37bebfc85b1f` |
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
