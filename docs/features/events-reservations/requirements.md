# Events + reservations — requirements

> Spec-Anchored feature requirements (`docs/features/events-reservations/requirements.md`). Updated in the same PR whenever a brief or DR changes requirements or ACs.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed (Field, in session, 2026-12-09) — deposit per DR-039 (Approved) |
| **Backlog item** | DR-031 Must #6 |
| **Design** | [design.md](design.md) — Confirmed 2026-12-09 · deposit → [DR-039](../../decisions/DR-039-reservation-deposit.md) (Approved) |
| **FRD** | [`docs/FRD.md`](../../FRD.md) → Events + reservations |
| **UI** | not yet — CD-20 (events + CMS + public page) and CD-21 (reservations on the POS floor) in the design plan · owner: kj |
| **Briefs** | sliced E①–E⑧ + W1–W8 — [design.md → Slices](design.md) (Field, in session, 2026-12-11); no brief yet |
| **Sources** | DR-031 #6 · notes Topic 5 |

## Why / who

Event nights and private bookings are a big part of bar revenue; the owner wants to run them, promote them and see whether each event was worth it. Bookings today live in chat. Friends of the owner book without a deposit; outside guests usually pay one (advisor feedback, 2026-12-09). New.

## Flow (user steps)

Business words only — no tables, columns or endpoints. Tech (`design.md`) and UI (`ui.md`, Claude Design) both read this table.

| Step | User does | Sees / enters (business words + example value) | Rule |
|---|---|---|---|
| 1 | Owner creates an event | "Live jazz · ศ. 21 พ.ย. 21:00 · ประเภท live / DJ · นักดนตรี ฿3,000" | Types: ticketed concert · live / DJ night · private (auto from a confirmed whole-bar booking) |
| 2 | Owner edits the public page | venue profile + upcoming events + booking form; link to share | Form-based, fixed template, no login for guests |
| 3 | Staff enter a table booking from a call / chat | "โต๊ะ 5 · คุณเอ · 4 คน · 20:00 · ปล่อย 21:00 · ไม่เก็บมัดจำ" | Any day; deposit optional (default none) |
| 4 | Guest requests a table on the public page | "คุณบี · 6 คน · ส. 20:30 · 08x-xxx-xxxx" → "รอยืนยัน" | Any day; consent tick; staff confirm and assign tables |
| 5 | Staff confirm the request and ask for a deposit | "มัดจำ ฿600 (฿100 × 6)" → QR sent by chat → slip checked | Deposit pre-filled from the venue default per head; staff may set ฿0 |
| 6 | Guest asks to book the whole bar | "งานวันเกิด · ส. 29 พ.ย. 19:00–02:00 · 30 คน" → "รอเจ้าของติดต่อกลับ" | Only dates without a confirmed whole-bar booking; a request blocks nothing |
| 7 | Owner confirms the whole-bar booking | "ค่าเหมาร้าน ฿5,000 · มัดจำ ฿3,000 · ยืนยันแล้ว" | Fee is separate revenue; blocks overlapping bookings and ticket sales |
| 8 | POS shows upcoming bookings; warns 5 min before booking / release time | "จอง 20:00 · คุณเอ · 4 คน · ปล่อย 21:00" | Walk-ins warned, never blocked; no auto-release |
| 9 | Guest arrives; staff tap "ลูกค้ามาแล้ว" | seat opens with name + headcount | — |
| 10 | Checkout | "ยอด ฿2,450 · หักมัดจำ ฿600 · ชำระเพิ่ม ฿1,850" or "ยอด ฿480 · หักมัดจำ ฿600 · คืน ฿120" | Bill above deposit → pay the rest; below → refund recorded |
| 11 | Booking cancelled or no-show | owner picks คืนมัดจำ or ริบมัดจำ | Forfeit = other income |
| 12 | Owner looks at the event report | "ยอดคืนนี้ vs ศุกร์ปกติ (4 สัปดาห์) +32 % · หักค่านักดนตรี" | — |

## Requirements

Every line has a **Source**.

| R | Requirement | Source |
|---|---|---|
| R1 | Event types: ① ticketed concert · ② live / DJ night (no ticket, linked DR-010 promo) · ③ private (auto from a confirmed whole-bar booking; calendar only) | Field, interview, 2026-11-08 (notes Topic 5) |
| R2 | Event report: compared with the average of the last 4 same weekdays without an event, same time window, minus the performer fee; fewer weeks → use what exists and show the count | Field, interview, 2026-11-08 (notes Topic 5 Goal) · baseline: Field, in session, 2026-12-09 (E4) |
| R3 | Form-based CMS: event (title, poster, description, date / time, type, ticket price + capacity, performer) + venue profile block; public page from a fixed template, no login | Field, interview, 2026-11-08 (notes Topic 5 C1, V2) · public page with photos + promotions, editable event categories: Field, in session, 2026-12-10 (CD-20/21 review) |
| R4 | Table / seat bookings on any day, entered by staff or requested by the guest; held until a release time; no minimum spend; deposit optional per booking | Field, interview, 2026-11-08 (notes Topic 5 V3) · any day + deposit: Field, in session, 2026-12-09 (E1, M1; advisor feedback) |
| R5 | Reservation scope = whole bar or selected tables / seats (no zones); a **confirmed** whole bar shows "Private" on the calendar and "ปิดรับลูกค้าทั่วไป" on the public page, and blocks overlapping table bookings + ticket sales | Field, interview, 2026-11-08 (notes Topic 5 P-1) |
| R6 | Whole-bar booking fee per booking via amount-locked PromptPay + slip verify; separate revenue, not deducted from the party bill; cancel → owner chooses refund (recorded) or forfeit | Field, interview, 2026-11-08 (notes Topic 5 F1) · Field, in session, 2026-12-09 (M3) |
| R7 | One host bill for the party; no minimum spend | Field, interview, 2026-11-08 (notes Topic 5 F2 / P-3) |
| R8 | No auto-release; the POS warns 5 min before the booking time and 5 min before the release time; staff extend or cancel; past release shows "เลยเวลาปล่อย" | Field, interview, 2026-11-08 (notes Topic 5 R1) · POS-side warning: Field, in session, 2026-12-09 (E3) |
| R9 | POS shows bookings from X min before (venue setting); walk-ins warned, never blocked | Field, interview, 2026-11-08 (notes Topic 5 R2) |
| R10 | "ลูกค้ามาแล้ว" opens the seat with name + headcount pre-filled; a paid deposit follows the booking to that bill | Field, interview, 2026-11-08 (notes Topic 5 R3) · deposit: Field, in session, 2026-12-09 |
| R11 | IAM: `event:manage` (owner / manager — events, tickets, CMS, whole-bar bookings, deposit refund / forfeit) · `reservation:write` (staff default — table bookings, confirm guest requests, take deposits) | Field, interview, 2026-11-08 (notes Topic 5 F3) |
| R12 | A reservation records only its own status — no per-guest no-show count | Field, interview, 2026-11-08 (notes Topic 5 Privacy) |
| R13 | Guest table request on the public page, any day: name, phone, headcount, time, note → "รอยืนยัน"; staff assign tables and confirm; deposit pre-filled from the venue default per head (editable, ฿0 allowed) | Field, in session, 2026-12-09 (E1, M1) |
| R14 | Guest whole-bar request on dates without a confirmed whole-bar booking → "รอเจ้าของติดต่อกลับ"; the owner sets fee + deposit when confirming; a pending request blocks nothing | Field, in session, 2026-12-09 (E1) |
| R15 | Deposit: taken by amount-locked PromptPay + slip verify or recorded by staff (โอน / เงินสด); at checkout the bill is reduced by the deposit — bill above → pay the rest, bill below → the remainder is refunded and recorded; cancel or no-show → owner refunds or forfeits; a forfeited deposit is other income | Field, in session, 2026-12-09 (M1, M4; advisor feedback) — DR-039 |
| R16 | Public requests: rate limit + Turnstile (DR-040); PDPA consent tick; the guest phone is deleted 30 days after the booking date | Field, in session, 2026-12-09 (E1) |
| R17 | No payment on the public page; staff send the deposit QR by chat | Field, in session, 2026-12-09 (M2) |
| R18 | Public page shows photos — a cover photo, event posters and a venue gallery (up to 8; no alcohol bottle or label in focus) — and **no promotions and no public drink menu** (Thai Alcoholic Beverage Control Act s.32; drink promotions go out through LINE OA later, under the same rule) | Field, in session, 2026-12-10 (CD-20/21 review) |
| R21 | The public page is a one-page venue site: hero (cover photo, name, tagline, open now / closing time, book button) · tonight + upcoming events · about + gallery · booking forms (table, whole bar) · contact & getting there (address + map link, tap-to-call phone, LINE OA, Instagram / Facebook, hours per weekday, parking / transport note) · footer (20+ notice, privacy notice for the phone numbers we collect) | Field, in session, 2026-12-10 (CD-20/21 review) |
| R19 | Event categories (Live, DJ, ธีมไนท์, ดูบอล …) are a list the owner adds, renames and deactivates; the category is a label only — ticketing and private behaviour come from the event kind (ticketed · open · private), which stays fixed | Field, in session, 2026-12-10 (CD-20/21 review) |
| R20 | Whole-bar request calendar can move between months, up to 6 months ahead (venue setting `booking_horizon_months`, default 6) | Field, in session, 2026-12-10 (CD-20/21 review) |

## Invariants

Business rules that must never break. Each one gets an index row in `docs/features/INVARIANTS.md` once `design.md` names its enforcing test or constraint.

| I | Invariant | Why | Source |
|---|---|---|---|
| I-1 | A confirmed whole-bar booking blocks overlapping table bookings and ticket sales for that time | No double-selling the venue | Topic 5 P-1 |
| I-2 | A deposit is counted once: held on the booking until checkout, then part of that bill's payment; never revenue by itself (only a forfeit is other income) | Money must not appear twice in P&L or the shift summary | Field, in session, 2026-12-09 |
| I-3 | A guest phone from a public request is gone 30 days after the booking date | PDPA — keep personal data no longer than needed | Field, in session, 2026-12-09 |

## Acceptance criteria

Written when the feature is sliced into briefs (`/new-feature` stage 4), grouped by endpoint, screen or flow.

## Not handled (on purpose)

- Ticket sales and door check-in → `ticketing`
- Payment on the public page (deposit is paid by QR sent in chat) — later
- Automatic deposit / refund rules by time — the owner decides each case
- Open bar / per-head packages, cover charge, zones — rejected
- Orders are not tagged to events (attribution = business date + event time window, DR-031)

## Open questions

Unanswered questions block the listed brief from `Ready`.

None open — functional decisions locked in the 2026-11-08 interview.
