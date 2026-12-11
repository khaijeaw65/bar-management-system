# Ticketing — requirements

> Spec-Anchored feature requirements (`docs/features/ticketing/requirements.md`). Updated in the same PR whenever a brief or DR changes requirements or ACs.

| | |
|---|---|
| **Owner** | Field |
| **Status** | Confirmed (Field, in session, 2026-12-09) — Turnstile per DR-040 |
| **Backlog item** | DR-031 Should #9 |
| **Design** | [design.md](design.md) — Confirmed 2026-12-09 · Turnstile → [DR-040](../../decisions/DR-040-turnstile-bot-check.md) (Approved) |
| **FRD** | [`docs/FRD.md`](../../FRD.md) → Ticketing |
| **UI** | not yet — CD-20 in the design plan · owner: kj |
| **Briefs** | sliced T①–T⑧ — [design.md → Slices](design.md) (Field, in session, 2026-12-11); no brief yet |
| **Sources** | DR-031 #9 · notes Topic 5 T1–T2 |

## Why / who

Ticketed concerts need online sales that bots cannot grab and a door check that stops copied tickets. New; Should tier — cut first if time runs short.

## Flow (user steps)

Business words only — no tables, columns or endpoints. Tech (`design.md`) and UI (`ui.md`, Claude Design) both read this table.

| Step | User does | Sees / enters (business words + example value) | Rule |
|---|---|---|---|
| 1 | Guest opens the event page and buys | "ชื่อ · เบอร์ · 2 ใบ" → PromptPay QR (฿600 = 2 × ฿300, ถือที่ 15 นาที) | Hold expires after 15 min; capacity per event |
| 2 | Guest pays; slip is verified | e-ticket page with a QR | LINE push only if the venue enabled LINE OA |
| 3 | Staff check the ticket at the door on the POS | type the 6-character code "K7Q2MD" → "ใช้ได้" / "ใช้แล้ว" / "ผิดงาน" | One use only; search by name / phone as a fallback; staff-app scan later |
| 4 | Owner checks sold vs checked in | "ขาย 120 · เข้างาน 112" | — |

## Requirements

Every line has a **Source**.

| R | Requirement | Source |
|---|---|---|
| R1 | Web-first sale: event page → name + phone + qty + consent → amount-locked PromptPay QR → slip verify → e-ticket page with a QR and a 6-character code (+ LINE push if the venue enabled LINE OA) | Field, interview, 2026-11-08 (notes Topic 5 T1) · code + consent: Field, in session, 2026-12-09 (T4, T5) |
| R2 | 15-min hold while paying; capacity per event counts paid tickets + unexpired holds; a slip after the hold expired is accepted only if seats are still free, otherwise rejected with "ติดต่อร้านเพื่อคืนเงิน"; one price + optional early-bird; refunds manual outside the system | Field, interview, 2026-11-08 (notes Topic 5 T1) · late slip: Field, in session, 2026-12-09 (T3) |
| R3 | Anti-bot, all five: Cloudflare Turnstile before a hold (DR-040) · rate limit per IP / phone · caps per order (default 6) and per phone per event (default 10), set per event · hold expiry · payment + slip check as the final gate | Field, interview, 2026-11-08 (notes Topic 5 T1a) · caps: Field, in session, 2026-12-09 (T6) |
| R4 | Door check-in: staff app scans the e-ticket QR (primary); POS door page with the 6-character code or name / phone search (fallback) → valid / already used / wrong event; one use; report sold vs checked in | Field, interview, 2026-11-08 (notes Topic 5 T2) · POS first: Field, in session, 2026-12-09 (T4) · staff-app scan + POS fallback: Field, in session, 2026-12-10 (DR-042 B) |
| R5 | Buyer phone is deleted 30 days after the event date (same purge as `events-reservations` I-3) | Field, in session, 2026-12-09 (T5) |
| R6 | Ticket revenue shows in P&L as "ค่าตั๋ว" under other income | Field, in session, 2026-12-09 (T7) |

## Invariants

Business rules that must never break. Each one gets an index row in `docs/features/INVARIANTS.md` once `design.md` names its enforcing test or constraint.

| I | Invariant | Why | Source |
|---|---|---|---|
| I-1 | A ticket can be checked in once | Copied tickets must fail | Topic 5 T2 |
| I-2 | Tickets sold + unexpired holds never exceed event capacity | No overselling | Topic 5 T1 |
| I-3 | One bank slip pays once — across bills, deposits and tickets | A reused slip must fail everywhere | Field, in session, 2026-12-09 (T1, DR-039) |

## Acceptance criteria

Written when the feature is sliced into briefs (`/new-feature` stage 4), grouped by endpoint, screen or flow.

## Not handled (on purpose)

- Refunds through the system — manual
- Cover charge — dropped (T3)
- Virtual waiting room / queue — not needed at this capacity; Cloudflare Waiting Room (no code) if ever needed (Field, in session, 2026-12-09)

## Open questions

Unanswered questions block the listed brief from `Ready`.

| # | Question | Recommended | Blocks |
|---|---|---|---|
| Q1 | Turnstile dependency DR (DR-034 is taken) | — | **Raised:** DR-040 (Field, in session, 2026-12-09) |
