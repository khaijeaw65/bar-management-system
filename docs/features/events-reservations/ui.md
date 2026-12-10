# Events + reservations — UI

> Screens, states and actions for `docs/features/events-reservations/`. Requirements: [requirements.md](requirements.md) · Design: [design.md](design.md) (P1–P4 rev 2, DR-039, DR-041). Every row is an AC source for the frontend briefs.
> Written 2026-12-10 (unattended run); rev 2 after Field review 2026-12-10 (F1–F10). One canvas holds both CD ids: **CD-20** = public page + event CMS + event report · **CD-21** = POS bookings + deposit + checkout. Records: `docs/design/CD-20-handoff.md`, `docs/design/CD-21-handoff.md`.

| | |
|---|---|
| **Design** | CD-20 / CD-21 rev 4 — **in-review** (Field render check applied 2026-12-10; Field renders before approval) · canvas https://claude.ai/artifact/XwyBy6eRDTqJSo6jKq7rK8 · version `1796909316-48d3` |
| **Design system** | DS `1791561405-c72e` · web = HeroUI v3 (public page uses the same tokens) |
| **Approved by** | pending — Field |
| **Snapshot** | pending approval → `design-source/CD-20-21/` |
| **Open for Field** | none — PS1–PS9 answered · PG2, PG4 remain (Design gaps) |

## Overview
- **Goal:** guests ask for a table or the whole bar from a public page; staff confirm, seat and take deposits at the POS; the deposit is counted once (I-2); the owner runs events and sees whether an event night paid off.
- **Users:** guest (phone, no login) · staff `reservation:write` · owner / manager `event:manage`.
- **Surfaces:** public one-page venue site (1280 / 390) · CMS under POS rail การจอง › อีเวนต์ + venue profile under ตั้งค่า › หน้าเว็บร้าน + report (1280 / 390) · POS bookings, floor tiles + checkout (1280 / 1024 / 390). No staff-app screens (DR-009).
- **Journeys:** CD-21 J1 web request (คุณบี 6 คน, วันนี้ 20:00) → confirm โต๊ะ 2 + 3 + deposit ฿600 → QR by chat → row badge "อีก 5 นาที" → arrive → checkout หักมัดจำ (E1–E4) · CD-20 J2 guest opens the one-page site on phone → table request (E1–E2) · CD-20 J3 whole-bar request ส. 26 ธ.ค. → owner confirms fee ฿5,000 + deposit ฿3,000 → public page "ปิดรับลูกค้าทั่วไป" (E1–E3) · CD-21 J4 whole-bar confirm with 2 overlapping table bookings → cancel 1 → move 1 → confirm (E1–E2) · CD-21 J5 three bookings warn at once → one Toast "+2" → counter → drawer → ขยายเวลา +30 (E1–E3).
- **Out of scope:** payment on the public page (R17) · ticket purchase (CD-23) · per-guest no-show history (R12).

## Screens (boards)
| Board | Screens | States |
|---|---|---|
| CD-20/public (+ ต่อ 2, 3) | public one-page home, table request, whole-bar request | home (hero · events + posters · about + gallery · booking · contact & getting there · 20+ footer) · no events · form · invalid · `BOT_CHECK_FAILED` · date taken (`RESERVATION_CONFLICT`) · `RATE_LIMITED` · `RESERVATION_NOT_OPEN` beyond_horizon · sending · whole-bar calendar ธ.ค. (‹ off) · ม.ค. · มิ.ย. (› off, last month) · 1024 home · 1024 whole-bar form |
| CD-20/public · 390 | same | home · invalid · whole-bar calendar (ธ.ค., ม.ค.) · `RESERVATION_NOT_OPEN` beyond_horizon · sent |
| CD-20/cms + report (+ ต่อ 2, 3) | events, editor, categories, ตั้งค่า › หน้าเว็บร้าน, event report | list (category + kind) · empty · editor open kind · editor ticketed (ขายตั๋ว section) · seats below sold + holds · invalid · ticketed on whole-bar night · published · จัดการหมวดอีเวนต์ · venue (cover, gallery ≤ 8, profile fields, hours per weekday, booking settings incl. 6-month horizon) · report · 2-week baseline · not ended · denied `event:manage` · report 390 · 1024 events / ticketed editor / venue · 390 events + categories sheet |
| CD-21/bookings (+ ต่อ 2–6) | bookings, floor tiles, drawer, dialogs | today: warned rows on top · enters "อีก 5 นาที" (Toast) · 3 at once (one Toast +2) · drawer · extend menu · extended · floor tiles · requests · empty · error · long · new (staff, ฿0) · confirm · `RESERVATION_CONFLICT` · deposit QR · checking · `SLIP_ALREADY_USED` · record · paid · arrived · cancel (refund / forfeit) · no-show · staff without `event:manage` · whole-bar confirm · overlaps 2 → 1 → 0 · whole-bar conflict · denied `reservation:write` · 1024 · 1024 three at once · ⋯ menu open (แก้ไข · ยกเลิก) · `RESERVATION_NOT_OPEN` not_pending on confirm |
| CD-21/journey-4, journey-5 | whole-bar overlap sequence · warning sequence | see Journeys |
| CD-21/checkout | checkout | deposit < bill → pay rest · deposit > bill → cashier refund ฿120 (method + note) · `DEPOSIT_ALREADY_APPLIED` · 1024 |
| CD-21/pos · 390 | bookings cards, drawer sheet, floor, confirm, QR, checkout, extend menu, ⋯ menu, F8 overlap sheet | phone |

## Screen × State matrix
| Screen | default | loading | empty | error | validation | in progress | success | conflict | denied | 1024 | 390 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Public home | public·1 | — | public·2 | — | — | — | — | J3·4 (private banner) | — | public·13 | public390·1, J2·1 |
| Table request | public·3 | — | — | public·5, ·7, ·8 (beyond_horizon) | public·4 | public·9 | J2·3 | public·6 | — | — | public390·2, ·4 |
| Whole-bar request | public·10 | — | — | (as table) | (as table) | (as table) | public390·5 | taken dates struck · months public·11–12 | — | public·14 | public390·3, ·4b |
| Events CMS | cms·1 | — | cms·2 | — | cms·6 | — | cms·8 | cms·7 | cms·14 | cms·16 | cms·19 |
| Event editor | cms·3, ·4 | — | — | — | cms·5, ·6 | — | cms·8 | cms·7 | cms·14 | cms·17 | — |
| Categories | cms·9 | — | — | — | — | — | — | — | cms·14 | — | cms·20 |
| ตั้งค่า › หน้าเว็บร้าน | cms·10 | — | — | — | — | — | — | — | cms·14 | cms·18 | — |
| Event report | cms·11 | — | cms·12 (few weeks) | — | — | cms·13 | — | — | cms·14 | — | cms·15 |
| Bookings | bk·1 | (as bk·10 retry) | bk·9 | bk·10 | — | — | bk·19–20 | bk·14, bk·28 | bk·29 | bk·30, ·31 | pos390·1–2 |
| Warnings (row · counter · drawer · Toast) | bk·1 | — | — | — | — | — | bk·6 | — | — | bk·31 | pos390·2–3 |
| Extend menu | bk·5 | — | — | — | — | — | bk·6 | — | — | — | pos390·8 |
| ⋯ menu (แก้ไข · ยกเลิก) | bk·32 | — | — | — | — | — | — | — | — | — | pos390·9 |
| Confirm request | bk·13 | — | — | — | — | — | — | bk·14 (conflict) · bk·33 (not_pending) | — | — | pos390·5 |
| Floor tiles | bk·7 | — | — | — | — | — | — | — | — | — | pos390·4 |
| Deposit sheet | bk·15 | bk·16 | — | bk·17 | — | bk·16 | bk·19 | — | — | — | pos390·6 |
| Cancel / no-show | bk·21–22 | — | — | — | — | — | — | — | bk·23 (partial) | — | — |
| Whole-bar confirm | bk·24 | — | — | bk·28 | — | — | — | bk·25–27 (overlaps) | — | — | pos390·10 |
| Checkout | co·1 | — | — | co·3 | — | — | co·2 | — | — | co·4 | pos390·7 |

## Action table
| UI action | Endpoint (P2) | Success | Errors → UI |
|---|---|---|---|
| Public page load | `GET /public/venue` · `/public/events` | home | — |
| Whole-bar calendar | `GET /public/whole-bar-availability?month` (‹ › up to `booking_horizon_months`, default 6) | taken dates struck "Private"; past-horizon days "ปิดรับ" | — |
| Send request | `POST /public/reservation-requests` | "ส่งคำขอแล้ว — รอยืนยัน / รอเจ้าของติดต่อกลับ" | `BOT_CHECK_FAILED` 403 (shared, DR-040) → Turnstile reset · `VALIDATION_ERROR` 400 · `RESERVATION_CONFLICT` 409 → "วันที่เลือกร้านปิดรับลูกค้าทั่วไป" (PS5) · `RATE_LIMITED` 429 + Retry-After → "ส่งคำขอบ่อยเกินไป" (PS3) · `RESERVATION_NOT_OPEN` 409 reason `beyond_horizon` → "ยังไม่เปิดรับจองวันนั้น" (D1) |
| List bookings + warnings | `GET /reservations?from&to` (rows carry depositStatus, depositAmount, source, seats[], releaseAt — PS7; timers on POS) | rows sorted warned-first, badges on row + floor tile, top-bar counter → drawer, one Toast per state change | network → Alert "การเตือนหยุดจนกว่าจะโหลดได้" |
| New booking (staff) | `POST /reservations` | row "จองแล้ว" | 400 · 409 |
| Confirm request | `POST /reservations/:id/confirm {seats, depositAmount}` | Toast + QR next | `RESERVATION_CONFLICT` 409 · `RESERVATION_NOT_OPEN` 409 reason `not_pending` → "คำขอนี้ไม่ได้รอยืนยันแล้ว", ยืนยัน + ปฏิเสธ disabled |
| Decline | `POST /reservations/:id/decline` | row removed from "รอยืนยัน" | 409 `RESERVATION_NOT_OPEN` reason `not_pending` (same copy) |
| Deposit QR / slip / record | `POST …/deposit/qr` · `…/deposit/slip` · `…/deposit/record` | badge "มัดจำ จ่ายแล้ว" | `SLIP_ALREADY_USED` 409 · 400 |
| Arrive | `POST …/arrive` | visit opens, deposit on the bill | `RESERVATION_NOT_OPEN` 409 |
| Extend release | `POST …/extend` (+15 · +30 · +60 นาที from the ขยายเวลา ▾ menu) | Toast, next warning time | 409 NOT_OPEN |
| Cancel / no-show | `POST …/cancel` | status cancelled | 409 NOT_OPEN |
| Refund / forfeit deposit (`event:manage`) | `POST …/deposit/refund` · `…/forfeit` | badge | `DEPOSIT_ALREADY_APPLIED` 409 |
| Confirm whole bar (`event:manage`) | confirm with fee + deposit · `POST …/fee/qr|slip|record` | calendar Private, public banner | `RESERVATION_CONFLICT` 409 with `overlapping[]` → dialog lists each booking [ยกเลิก] / [ย้ายวัน]; confirm disabled until empty (PS6) · `RESERVATION_CONFLICT` 409 (another confirmed whole bar) |
| Checkout with deposit | payments checkout (DR-039) | pay rest / cashier records remainder refund, method + note required (`payment_refund`, PS2) | `DEPOSIT_ALREADY_APPLIED` 409 |
| Public event card "ซื้อตั๋ว" | navigate to the CD-23 buy page — no payment on this page (PS9) | buy page | — |
| Events CRUD / publish | `GET/POST/PATCH /events` (kind ticketed · open · private; category; poster; ticket price, early bird + end, seats, max per order 6, max per phone 10) · `POST /events/:id/publish` | Toast | 400 (seats below sold + holds → inline) · `RESERVATION_CONFLICT` 409 (ticketed on whole-bar night — PS4) |
| Event categories | `GET/POST/PATCH /event-categories` (add · rename · deactivate · sort) | list saved | 400 |
| Venue profile | `GET/PUT /venue-profile` (name, tagline, about, cover, gallery ≤ 8, address, map, phone, LINE OA, socials, hours per weekday, getting-here note, privacy notice) + venue `deposit_per_head`, `booking_show_before_min`, `booking_horizon_months` | saved | 400 |
| Event report | `GET /events/:id/report` | tiles + baseline table | — |

## Messages & strings (samples)
Public: "ขอจองโต๊ะ" · "ยังไม่ต้องจ่ายเงิน — ร้านส่ง QR มัดจำทางแชทถ้าต้องใช้" · consent "ยินยอมให้ร้านเก็บชื่อและเบอร์โทรเพื่อติดต่อเรื่องการจองนี้ · ลบเบอร์โทรภายใน 30 วันหลังวันจอง" · "ส่งคำขอแล้ว — รอยืนยัน" / "— รอเจ้าของติดต่อกลับ" · "ส. 19 ธ.ค. — ปิดรับลูกค้าทั่วไป (Private)". Public footer: "สำหรับผู้มีอายุ 20 ปีขึ้นไป" · นโยบายความเป็นส่วนตัว · CMS: "หลีกเลี่ยงภาพขวด / ฉลากเครื่องดื่มแอลกอฮอล์". POS: row badges "อีก 5 นาที" / "เลยเวลาปล่อย" · counter "การจอง 3" · Toast "เลยเวลาปล่อย · โต๊ะ 7 คุณเอฟ" + "+2 การจองต้องดู" · "ยืนยันเหมาร้าน (เหลือ 2 รายการ)" · "ยอด ฿2,450.00 · หักมัดจำ −฿600.00 · ชำระเพิ่ม ฿1,850.00" · "คืนลูกค้า ฿120.00". Report: "+32.0 % · หลังหักค่านักดนตรี ฿6,300.00".

## Behaviour decisions
- Public forms are requests only; no payment field anywhere on the public page.
- Guest-request deposit pre-fills `deposit_per_head × headcount` (฿100 × 6 = ฿600), editable, ฿0 allowed; staff-entered bookings start at ฿0 (requirements step 3).
- Table chips show seat count and "(มีลูกค้า)" for busy tables — picking a busy one warns, never blocks (walk-ins never blocked).
- Warnings never push the layout: badge (word + icon) on the booking row and the floor tile, warned rows sorted to the top; one top-bar counter "การจอง n" opens a drawer with every warned booking; one Toast per state change, at most one on screen (more collapse into "+n การจองต้องดู"); one sound per state change — no auto-release.
- Booking row actions are one fixed group: [ลูกค้ามาแล้ว] primary · [ขยายเวลา ▾] (+15 · +30 · +60) · [⋯] (แก้ไข · ยกเลิก); past release → ขยายเวลา becomes primary; the same group appears in the drawer and on phone cards.
- Public page = one-page venue site; no promotions and no public drink menu (R18); event cards lead with a 4:5 poster or the category colour + title.
- Event kind (ขายตั๋ว · เปิดปกติ · ส่วนตัว) is fixed and drives tickets / private; categories are owner-editable labels (R19).
- Whole-bar confirm lists overlapping table bookings; confirm stays disabled until each is cancelled or moved (PS6).
- Refund / forfeit buttons only for `event:manage`; staff see a locked note and can still cancel (PS1).
- Event "Private" rows come from confirmed whole-bar bookings and are read-only in the CMS.

## Spec questions for Field
No spec file was edited. Recommended option is drawn.

| # | Question | Options | Recommended (drawn) | Board affected | Why |
|---|---|---|---|---|---|
| PS1 | Staff (`reservation:write`) cancels a booking with a paid deposit — what happens to the deposit? | a) cancel allowed; deposit stays `paid` until an owner refunds / forfeits · b) cancel blocked until an owner decides | a | bookings·18 | the guest is on the phone now; money decision can wait for the owner |
| PS2 | Bill below the deposit: who records the refund of the remainder? | a) the cashier at checkout (`reservation:write`), method + note required · b) owner only | a | checkout·2 | the guest is at the counter; DR-039 writes `payment_refund` inside checkout |
| PS3 | Rate limit on public requests has no error code in P2 | a) 429 `RATE_LIMITED` + retry-after → "ส่งคำขอบ่อยเกินไป" · b) reuse `BOT_CHECK_FAILED` 403 | a | public·7 | a distinct message stops guests retrying the captcha |
| PS4 | A ticketed event on a night with a confirmed whole-bar booking — where is it blocked? | a) on save / publish (`RESERVATION_CONFLICT`) and again at ticket purchase · b) only at purchase | a | cms·6 | the owner learns at once, not when the first guest fails to buy |
| PS5 | A guest table request for a date with a confirmed whole bar | a) rejected at submit (`RESERVATION_CONFLICT`) · b) accepted as a request | a | public·6 | I-1 blocks table bookings; accepting gives a false hope |
| PS6 | Owner confirms a whole bar when table bookings already exist that night | a) allowed; POS lists the overlapping bookings to call · b) refused until they are cancelled | a | bookings·19 | the owner decides with the guests; b forces cancelling first with no context |
| PS7 | `GET /reservations` row shape for the list | a) include `depositStatus`, `depositAmount`, `source`, `seats[]` labels, `releaseAt` · b) separate calls | a | bookings·1 | one call drives the list and the timers |
| PS8 | Event performer fee → expenses (CD-22 shows source "อีเวนต์") | a) counted on the event date while the event is published (not cancelled) · b) owner records it by hand | a | cms·3, CD-22 expenses | matches CD-22's read-only "อีเวนต์" rows |
| PS9 | Event cards on the public page link to ticket purchase ("ซื้อตั๋ว") — does R17 ("no payment on the public page") cover ticket sales? | a) R17 is about reservations and deposits; the button only links to the ticketing page (CD-23, its own spec) · b) no ticket link on the events page | a | public·1, J2·1 | ticketing R1 is web-first purchase; hiding the link makes tickets hard to find |

**Answered (Field, in session, 2026-12-10):** PS1–PS5, PS7–PS9 = a · PS6 = b-variant (dialog resolves overlapping bookings before confirm) · nav = การจอง sub-tabs · draw `RESERVATION_NOT_OPEN`. Contract lines: `design.md` › Contract additions.

## Design gaps
| # | Gap | Recommended |
|---|---|---|
| PG1 | Poster / cover / gallery upload (S3, DR-020) | drawn in rev 2 (editor + ตั้งค่า › หน้าเว็บร้าน); brief reuses the upload pattern |
| PG2 | Whole-bar fee QR / slip | reuse the deposit sheet with kind = ค่าเหมาร้าน; not drawn separately |
| PG3 | ~~Extend release: only +30~~ | **Closed** — menu +15 · +30 · +60 (F6) |
| PG4 | Telling a guest their request was declined | staff tell by phone / chat (no notification channel) |

## Design source snapshot
Pending Field's approval.
